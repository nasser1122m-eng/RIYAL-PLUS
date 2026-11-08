import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { createReadStream } from 'fs';
import { mkdir, readFile, rm, stat, writeFile } from 'fs/promises';
import path from 'path';
import { Readable } from 'stream';
import type { File as GcsFile } from '@google-cloud/storage';

import {
  canAccessObject,
  getObjectAclPolicy,
  ObjectAclPolicy,
  ObjectPermission,
  setObjectAclPolicy,
} from './objectAcl';

/**
 * Object storage with three interchangeable back-ends, chosen from the environment:
 *
 * 1. `STORAGE_DRIVER=local` (or nothing configured at all): files live on disk under
 *    `STORAGE_DIR` (default `./storage`). Uploads go through a signed, short-lived PUT URL
 *    served by this API (`/api/storage/direct-upload/:token`), so the browser code is the
 *    same as with a cloud bucket. Put `STORAGE_DIR` on a persistent volume in production.
 * 2. Google Cloud Storage with your own service-account key (`GCS_SERVICE_ACCOUNT_JSON` or
 *    `GOOGLE_APPLICATION_CREDENTIALS`): signed URLs are produced by the GCS library.
 * 3. Replit App Storage (`REPL_ID` set and no key configured): the Replit sidecar mints
 *    tokens and signs URLs. Kept only so the Replit deployment keeps working during the move.
 *
 * `PUBLIC_OBJECT_SEARCH_PATHS` and `PRIVATE_OBJECT_DIR` keep their bucket-style form
 * (`/bucket/folder`); for the local driver the "bucket" is simply the first folder under
 * `STORAGE_DIR`, and both default to `/riyalplus/public` and `/riyalplus/private`.
 */

const REPLIT_SIDECAR_ENDPOINT = 'http://127.0.0.1:1106';

const serviceAccountJson = process.env.GCS_SERVICE_ACCOUNT_JSON?.trim();
const hasOwnGcsCredentials = !!serviceAccountJson || !!process.env.GOOGLE_APPLICATION_CREDENTIALS;
const explicitDriver = process.env.STORAGE_DRIVER?.trim().toLowerCase();

export type StorageDriver = 'local' | 'gcs' | 'replit';

export const storageDriver: StorageDriver =
  explicitDriver === 'local' || explicitDriver === 'gcs' || explicitDriver === 'replit'
    ? explicitDriver
    : hasOwnGcsCredentials
      ? 'gcs'
      : process.env.REPL_ID
        ? 'replit'
        : 'local';

export const usingReplitSidecar = storageDriver === 'replit';

export const LOCAL_STORAGE_DIR = path.resolve(process.env.STORAGE_DIR?.trim() || './storage');
export const DIRECT_UPLOAD_PATH = '/api/storage/direct-upload';

/** The subset of the GCS `File` API the rest of the server relies on. */
export interface ObjectMetadata {
  size?: number | string;
  contentType?: string;
  cacheControl?: string;
  metadata?: Record<string, string | undefined> | null;
}

export interface StoredObject {
  readonly name: string;
  exists(): Promise<[boolean]>;
  getMetadata(): Promise<[ObjectMetadata]>;
  setMetadata(update: { metadata?: Record<string, string> }): Promise<unknown>;
  download(): Promise<[Buffer]>;
  createReadStream(): Readable;
  delete(options?: { ignoreNotFound?: boolean }): Promise<unknown>;
}

/* ---------------------------------------------------------------- local driver */

function localPathFor(bucketName: string, objectName: string): string {
  const safeBucket = bucketName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const full = path.resolve(LOCAL_STORAGE_DIR, safeBucket, objectName);
  const root = path.resolve(LOCAL_STORAGE_DIR, safeBucket);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error('Invalid object path');
  }
  return full;
}

class LocalFile implements StoredObject {
  readonly name: string;
  private readonly filePath: string;
  private readonly metaPath: string;

  constructor(bucketName: string, objectName: string) {
    this.name = objectName;
    this.filePath = localPathFor(bucketName, objectName);
    this.metaPath = `${this.filePath}.meta.json`;
  }

  private async readMeta(): Promise<ObjectMetadata> {
    try {
      return JSON.parse(await readFile(this.metaPath, 'utf8')) as ObjectMetadata;
    } catch {
      return {};
    }
  }

  async exists(): Promise<[boolean]> {
    try {
      await stat(this.filePath);
      return [true];
    } catch {
      return [false];
    }
  }

  async getMetadata(): Promise<[ObjectMetadata]> {
    const info = await stat(this.filePath);
    const meta = await this.readMeta();
    return [{ ...meta, size: info.size }];
  }

  async setMetadata(update: { metadata?: Record<string, string> }): Promise<void> {
    const meta = await this.readMeta();
    meta.metadata = { ...(meta.metadata ?? {}), ...(update.metadata ?? {}) };
    await writeFile(this.metaPath, JSON.stringify(meta));
  }

  async download(): Promise<[Buffer]> {
    return [await readFile(this.filePath)];
  }

  createReadStream(): Readable {
    return createReadStream(this.filePath);
  }

  async delete(): Promise<void> {
    await rm(this.filePath, { force: true });
    await rm(this.metaPath, { force: true });
  }

  async save(data: Buffer, meta: { contentType: string; cacheControl?: string }): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, data);
    await writeFile(
      this.metaPath,
      JSON.stringify({ contentType: meta.contentType, cacheControl: meta.cacheControl, metadata: {} }),
    );
  }
}

const uploadSecret = (): string => {
  const secret = process.env.SESSION_SECRET?.trim() || process.env.CLERK_SECRET_KEY?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET must be set to sign local upload URLs');
  }
  return 'riyalplus-dev-upload-secret';
};

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

/** A short-lived, HMAC-signed token that authorises exactly one PUT to one object path. */
function signLocalUploadToken(bucketName: string, objectName: string, ttlSec: number): string {
  const payload = base64url(
    JSON.stringify({ b: bucketName, o: objectName, e: Date.now() + ttlSec * 1000 }),
  );
  const signature = createHmac('sha256', uploadSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyLocalUploadToken(
  token: string,
): { bucketName: string; objectName: string } | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = createHmac('sha256', uploadSecret()).update(payload).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      b?: string;
      o?: string;
      e?: number;
    };
    if (!data.b || !data.o || typeof data.e !== 'number' || data.e < Date.now()) return null;
    return { bucketName: data.b, objectName: data.o };
  } catch {
    return null;
  }
}

/** Write the bytes of a direct upload (local driver only). */
export async function storeLocalUpload(
  bucketName: string,
  objectName: string,
  data: Buffer,
  contentType: string,
): Promise<void> {
  await new LocalFile(bucketName, objectName).save(data, { contentType });
}

/* ------------------------------------------------------------------ gcs driver */

type GcsStorage = import('@google-cloud/storage').Storage;
let gcsClient: GcsStorage | null = null;

async function getGcsClient(): Promise<GcsStorage> {
  if (gcsClient) return gcsClient;
  const { Storage } = await import('@google-cloud/storage');
  if (serviceAccountJson) {
    const credentials = JSON.parse(serviceAccountJson) as { project_id?: string };
    gcsClient = new Storage({ credentials, projectId: credentials.project_id });
  } else if (hasOwnGcsCredentials) {
    gcsClient = new Storage();
  } else {
    gcsClient = new Storage({
      credentials: {
        audience: 'replit',
        subject_token_type: 'access_token',
        token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
        type: 'external_account',
        credential_source: {
          url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
          format: { type: 'json', subject_token_field_name: 'access_token' },
        },
        universe_domain: 'googleapis.com',
      },
      projectId: '',
    });
  }
  return gcsClient;
}

async function gcsFile(bucketName: string, objectName: string): Promise<GcsFile> {
  const client = await getGcsClient();
  return client.bucket(bucketName).file(objectName);
}

/* -------------------------------------------------------------- shared helpers */

async function objectFor(bucketName: string, objectName: string): Promise<StoredObject> {
  if (storageDriver === 'local') return new LocalFile(bucketName, objectName);
  return (await gcsFile(bucketName, objectName)) as unknown as StoredObject;
}

async function saveObject(
  bucketName: string,
  objectName: string,
  data: Buffer,
  meta: { contentType: string; cacheControl: string },
): Promise<void> {
  if (storageDriver === 'local') {
    await new LocalFile(bucketName, objectName).save(data, meta);
    return;
  }
  const file = await gcsFile(bucketName, objectName);
  await file.save(data, {
    resumable: false,
    metadata: { contentType: meta.contentType, cacheControl: meta.cacheControl },
  });
}

export class ObjectNotFoundError extends Error {
  constructor() {
    super('Object not found');
    this.name = 'ObjectNotFoundError';
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

export class ObjectStorageService {
  constructor() {}

  getPublicObjectSearchPaths(): Array<string> {
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || (storageDriver === 'local' ? '/riyalplus/public' : '');
    const paths = Array.from(
      new Set(
        pathsStr
          .split(',')
          .map((p) => p.trim())
          .filter((p) => p.length > 0),
      ),
    );
    if (paths.length === 0) {
      throw new Error(
        'PUBLIC_OBJECT_SEARCH_PATHS not set. Set it to a bucket path such as /my-bucket/public ' +
          '(comma-separated when there are several).',
      );
    }
    return paths;
  }

  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || (storageDriver === 'local' ? '/riyalplus/private' : '');
    if (!dir) {
      throw new Error('PRIVATE_OBJECT_DIR not set. Set it to a bucket path such as /my-bucket/private.');
    }
    return dir;
  }

  async searchPublicObject(filePath: string): Promise<StoredObject | null> {
    for (const searchPath of this.getPublicObjectSearchPaths()) {
      const { bucketName, objectName } = parseObjectPath(`${searchPath}/${filePath}`);
      const file = await objectFor(bucketName, objectName);
      const [exists] = await file.exists();
      if (exists) return file;
    }
    return null;
  }

  async downloadObject(file: StoredObject, cacheTtlSec: number = 3600): Promise<Response> {
    const [metadata] = await file.getMetadata();
    const aclPolicy = await getObjectAclPolicy(file);
    const isPublic = aclPolicy?.visibility === 'public';

    const nodeStream = file.createReadStream();
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    const headers: Record<string, string> = {
      'Content-Type': (metadata.contentType as string) || 'application/octet-stream',
      'Cache-Control': `${isPublic ? 'public' : 'private'}, max-age=${cacheTtlSec}`,
    };
    if (metadata.size) headers['Content-Length'] = String(metadata.size);

    return new Response(webStream, { headers });
  }

  async getObjectEntityUploadURL(): Promise<string> {
    const privateObjectDir = this.getPrivateObjectDir();
    const { bucketName, objectName } = parseObjectPath(`${privateObjectDir}/uploads/${randomUUID()}`);
    return signObjectURL({ bucketName, objectName, method: 'PUT', ttlSec: 900 });
  }

  /** Create a private import object path and a short-lived direct upload URL. */
  async getImportUploadURL(extension: string): Promise<{ uploadURL: string; objectPath: string }> {
    const objectName = `uploads/imports/${randomUUID()}.${extension}`;
    const { bucketName, objectName: fullObjectName } = parseObjectPath(`${this.getPrivateObjectDir()}/${objectName}`);
    return {
      uploadURL: await signObjectURL({ bucketName, objectName: fullObjectName, method: 'PUT', ttlSec: 900 }),
      objectPath: `/objects/${objectName}`,
    };
  }

  /**
   * Persist an extracted image below the configured public root. Import
   * extraction runs on the server, so a direct signed URL is not appropriate
   * here: the bytes must be written before the import transaction completes.
   */
  async savePublicContentImage(data: Buffer, extension: string, contentType: string): Promise<string> {
    const publicRoot = this.getPublicObjectSearchPaths()[0];
    const objectName = `content-images/${randomUUID()}.${extension}`;
    const { bucketName, objectName: fullObjectName } = parseObjectPath(`${publicRoot}/${objectName}`);
    await saveObject(bucketName, fullObjectName, data, {
      contentType,
      cacheControl: 'public, max-age=31536000, immutable',
    });
    return `/api/storage/public-objects/${objectName}`;
  }

  async savePrivateImportImage(data: Buffer, extension: string, contentType: string): Promise<string> {
    const objectName = `imports/staged/${randomUUID()}.${extension}`;
    const { bucketName, objectName: fullObjectName } = parseObjectPath(`${this.getPrivateObjectDir()}/${objectName}`);
    await saveObject(bucketName, fullObjectName, data, { contentType, cacheControl: 'private, no-store' });
    return `/objects/${objectName}`;
  }

  /**
   * Direct-upload URL for a replacement image in an import preview. The object
   * lands in the same private staged area as extracted images, so it is served
   * to admins only and promoted to public storage solely when the import runs.
   */
  async getStagedImportImageUploadURL(extension: string): Promise<{ uploadURL: string; objectPath: string }> {
    const objectName = `imports/staged/${randomUUID()}.${extension}`;
    const { bucketName, objectName: fullObjectName } = parseObjectPath(`${this.getPrivateObjectDir()}/${objectName}`);
    return {
      uploadURL: await signObjectURL({ bucketName, objectName: fullObjectName, method: 'PUT', ttlSec: 900 }),
      objectPath: `/objects/${objectName}`,
    };
  }

  /**
   * Direct-upload URL for one points-claim proof. Each member's proofs live
   * under their own private folder, so a claim can only reference that
   * member's uploads; the files are served to admins only.
   */
  async getLoyaltyProofUploadURL(userId: number, extension: string): Promise<{ uploadURL: string; objectPath: string }> {
    const objectName = `loyalty-proofs/u${userId}/${randomUUID()}.${extension}`;
    const { bucketName, objectName: fullObjectName } = parseObjectPath(`${this.getPrivateObjectDir()}/${objectName}`);
    return {
      uploadURL: await signObjectURL({ bucketName, objectName: fullObjectName, method: 'PUT', ttlSec: 900 }),
      objectPath: `/objects/${objectName}`,
    };
  }

  async promotePrivateImportImage(objectPath: string): Promise<string> {
    const file = await this.getObjectEntityFile(objectPath);
    const [metadata] = await file.getMetadata();
    const [data] = await file.download();
    const extension = objectPath.split('.').pop()?.toLowerCase() || 'bin';
    return this.savePublicContentImage(data, extension, String(metadata.contentType || 'application/octet-stream'));
  }

  async deletePrivateObject(objectPath: string): Promise<void> {
    const file = await this.getObjectEntityFile(objectPath);
    await file.delete({ ignoreNotFound: true });
  }

  async deletePublicContentImage(imageUrl: string): Promise<void> {
    const prefix = '/api/storage/public-objects/';
    if (!imageUrl.startsWith(prefix)) return;
    const publicRoot = this.getPublicObjectSearchPaths()[0];
    const { bucketName, objectName } = parseObjectPath(`${publicRoot}/${imageUrl.slice(prefix.length)}`);
    const file = await objectFor(bucketName, objectName);
    await file.delete({ ignoreNotFound: true });
  }

  /**
   * Generate a direct-upload URL for a public catalog image. The object is
   * deliberately placed below the first configured public search path so the
   * public-objects route can serve it without an ACL or session.
   */
  async getContentImageUploadURL(extension: string): Promise<{ uploadURL: string; objectPath: string }> {
    const publicRoot = this.getPublicObjectSearchPaths()[0];
    const objectName = `content-images/${randomUUID()}.${extension}`;
    const { bucketName, objectName: fullObjectName } = parseObjectPath(`${publicRoot}/${objectName}`);
    return {
      uploadURL: await signObjectURL({ bucketName, objectName: fullObjectName, method: 'PUT', ttlSec: 900 }),
      objectPath: `/public-objects/${objectName}`,
    };
  }

  async getObjectEntityFile(objectPath: string): Promise<StoredObject> {
    if (!objectPath.startsWith('/objects/')) throw new ObjectNotFoundError();
    const parts = objectPath.slice(1).split('/');
    if (parts.length < 2) throw new ObjectNotFoundError();

    const entityId = parts.slice(1).join('/');
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith('/')) entityDir = `${entityDir}/`;
    const { bucketName, objectName } = parseObjectPath(`${entityDir}${entityId}`);
    const objectFile = await objectFor(bucketName, objectName);
    const [exists] = await objectFile.exists();
    if (!exists) throw new ObjectNotFoundError();
    return objectFile;
  }

  normalizeObjectEntityPath(rawPath: string): string {
    if (!rawPath.startsWith('https://storage.googleapis.com/')) return rawPath;

    const rawObjectPath = new URL(rawPath).pathname;
    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith('/')) objectEntityDir = `${objectEntityDir}/`;
    if (!rawObjectPath.startsWith(objectEntityDir)) return rawObjectPath;
    return `/objects/${rawObjectPath.slice(objectEntityDir.length)}`;
  }

  async trySetObjectEntityAclPolicy(rawPath: string, aclPolicy: ObjectAclPolicy): Promise<string> {
    const normalizedPath = this.normalizeObjectEntityPath(rawPath);
    if (!normalizedPath.startsWith('/')) return normalizedPath;
    const objectFile = await this.getObjectEntityFile(normalizedPath);
    await setObjectAclPolicy(objectFile, aclPolicy);
    return normalizedPath;
  }

  async canAccessObjectEntity({
    userId,
    objectFile,
    requestedPermission,
  }: {
    userId?: string;
    objectFile: StoredObject;
    requestedPermission?: ObjectPermission;
  }): Promise<boolean> {
    return canAccessObject({ userId, objectFile, requestedPermission: requestedPermission ?? ObjectPermission.READ });
  }
}

function parseObjectPath(p: string): { bucketName: string; objectName: string } {
  if (!p.startsWith('/')) p = `/${p}`;
  const pathParts = p.split('/');
  if (pathParts.length < 3) throw new Error('Invalid path: must contain at least a bucket name');
  return { bucketName: pathParts[1], objectName: pathParts.slice(2).join('/') };
}

async function signObjectURL({
  bucketName,
  objectName,
  method,
  ttlSec,
}: {
  bucketName: string;
  objectName: string;
  method: 'GET' | 'PUT' | 'DELETE' | 'HEAD';
  ttlSec: number;
}): Promise<string> {
  if (storageDriver === 'local') {
    if (method !== 'PUT') throw new Error('Only upload URLs are signed for local storage');
    return `${DIRECT_UPLOAD_PATH}/${signLocalUploadToken(bucketName, objectName, ttlSec)}`;
  }

  if (storageDriver === 'gcs') {
    const file = await gcsFile(bucketName, objectName);
    const action = method === 'PUT' ? 'write' : method === 'DELETE' ? 'delete' : 'read';
    const [url] = await file.getSignedUrl({
      version: 'v4',
      action,
      expires: Date.now() + ttlSec * 1000,
    });
    return url;
  }

  const response = await fetch(`${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      bucket_name: bucketName,
      object_name: objectName,
      method,
      expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`Failed to sign object URL, errorcode: ${response.status}, make sure you're running on Replit`);
  }
  const { signed_url: signedURL } = (await response.json()) as { signed_url: string };
  return signedURL;
}
