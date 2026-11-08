import { Readable } from 'stream';
import {
  RequestContentImageUploadUrlBody,
  RequestContentImageUploadUrlResponse,
} from '@workspace/api-zod';
import { Router, raw, type IRouter, type Request, type Response } from 'express';

import {
  DIRECT_UPLOAD_PATH,
  ObjectNotFoundError,
  ObjectStorageService,
  type StoredObject,
  storageDriver,
  storeLocalUpload,
  verifyLocalUploadToken,
} from '../lib/objectStorage';
import { sql } from 'drizzle-orm';
import { db } from '@workspace/db';
import { requireAdmin } from '../lib/auth';
import { logger } from '../lib/logger';
import {
  type CachedObject,
  PublicObjectCache,
  isImmutablePublicPath,
} from '../lib/publicObjectCache';

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

const PUBLIC_OBJECT_MAX_ENTRY_BYTES = 2 * 1024 * 1024;
const publicObjectCache = new PublicObjectCache({
  maxEntryBytes: PUBLIC_OBJECT_MAX_ENTRY_BYTES,
  maxTotalBytes: 64 * 1024 * 1024,
  ttlMs: 60 * 60 * 1000,
});

type LoadedPublicObject =
  | 'missing'
  | { kind: 'cached'; object: CachedObject }
  | { kind: 'large'; file: StoredObject };

/** Read a public object through the memory cache; files over the entry limit are streamed instead. */
async function loadSmallPublicObject(filePath: string): Promise<LoadedPublicObject> {
  const cached = publicObjectCache.get(filePath);
  if (cached) return { kind: 'cached', object: cached };

  const file = await objectStorageService.searchPublicObject(filePath);
  if (!file) return 'missing';

  const [metadata] = await file.getMetadata();
  const size = Number(metadata.size ?? Number.POSITIVE_INFINITY);
  if (size > PUBLIC_OBJECT_MAX_ENTRY_BYTES) return { kind: 'large', file };

  const [body] = await file.download();
  const contentType = (metadata.contentType as string) || 'application/octet-stream';
  publicObjectCache.set(filePath, body, contentType);
  return { kind: 'cached', object: { body, contentType, storedAt: Date.now() } };
}

const PUBLIC_OBJECT_URL_PREFIX = '/api/storage/public-objects/';

/**
 * Load the catalogue's uploaded images into memory after start-up so the first
 * visitor does not wait on cold storage reads. Failures are logged, never fatal.
 */
export async function warmPublicObjectCache(): Promise<number> {
  const result = await db.execute<{ url: string }>(sql`
    select image_url as url from credit_cards where image_url like ${PUBLIC_OBJECT_URL_PREFIX + '%'}
    union select logo_url from banks where logo_url like ${PUBLIC_OBJECT_URL_PREFIX + '%'}
    union select logo_url from companies where logo_url like ${PUBLIC_OBJECT_URL_PREFIX + '%'}
    union select image_url from offers where image_url like ${PUBLIC_OBJECT_URL_PREFIX + '%'}
    union select logo_url from investment_platforms where logo_url like ${PUBLIC_OBJECT_URL_PREFIX + '%'}
    limit 300
  `);
  let warmed = 0;
  for (const row of result.rows) {
    const filePath = decodeURIComponent(row.url.slice(PUBLIC_OBJECT_URL_PREFIX.length).split('?')[0]!);
    try {
      const loaded = await loadSmallPublicObject(filePath);
      if (loaded !== 'missing' && loaded.kind === 'cached') warmed += 1;
    } catch (err) {
      logger.warn({ err, filePath }, 'Could not pre-load public image');
    }
  }
  return warmed;
}

function sendCachedObject(res: Response, object: CachedObject, cacheControl: string): void {
  res.status(200);
  res.setHeader('Content-Type', object.contentType);
  res.setHeader('Content-Length', String(object.body.byteLength));
  res.setHeader('Cache-Control', cacheControl);
  res.end(object.body);
}

/**
 * POST /storage/uploads/request-url
 *
 * Request a presigned URL for file upload.
 * The client sends JSON metadata (name, size, contentType) — NOT the file.
 * Then uploads the file directly to the returned presigned URL.
 * Requires auth middleware so public callers cannot mint write-capable URLs.
 */
router.post(
  '/storage/uploads/request-url',
  requireAdmin,
  async (req: Request, res: Response) => {
    const parsed = RequestContentImageUploadUrlBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'الصور يجب أن تكون JPEG أو PNG أو WebP وبحجم لا يتجاوز 5 ميغابايت',
      });
      return;
    }

    try {
      const { name, size, contentType } = parsed.data;

      const extension =
        contentType === 'image/jpeg'
          ? 'jpg'
          : contentType === 'image/png'
            ? 'png'
            : 'webp';
      const { uploadURL, objectPath } =
        await objectStorageService.getContentImageUploadURL(extension);

      res.json(
        RequestContentImageUploadUrlResponse.parse({
          uploadURL,
          objectPath,
          imageUrl: `/api/storage${objectPath}`,
          metadata: { name, size, contentType },
        }),
      );
    } catch (error) {
      req.log.error({ err: error }, 'Error generating upload URL');
      res.status(500).json({ error: 'Failed to generate upload URL' });
    }
  },
);

/**
 * PUT /storage/direct-upload/:token  (local storage driver only)
 *
 * The browser uploads to whatever URL `request-url` returned. With a cloud bucket
 * that is a signed bucket URL; with local storage it is this endpoint, where the
 * token is an HMAC-signed, short-lived grant for exactly one object path. The
 * token is the authorisation, as with a signed URL, so no session is required.
 */
const DIRECT_UPLOAD_MAX_BYTES = 50 * 1024 * 1024;
router.put(
  `${DIRECT_UPLOAD_PATH.replace(/^\/api/, '')}/:token`,
  raw({ type: () => true, limit: DIRECT_UPLOAD_MAX_BYTES }),
  async (req: Request, res: Response) => {
    if (storageDriver !== 'local') {
      res.status(404).json({ error: 'Direct uploads are only served by local storage' });
      return;
    }
    const grant = verifyLocalUploadToken(String(req.params.token ?? ''));
    if (!grant) {
      res.status(403).json({ error: 'رابط الرفع غير صالح أو انتهت صلاحيته' });
      return;
    }
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.byteLength === 0) {
      res.status(400).json({ error: 'الملف فارغ' });
      return;
    }
    try {
      const contentType = String(req.headers['content-type'] || 'application/octet-stream').split(';')[0]!.trim();
      await storeLocalUpload(grant.bucketName, grant.objectName, body, contentType);
      res.status(200).end();
    } catch (error) {
      req.log.error({ err: error }, 'Error storing direct upload');
      res.status(500).json({ error: 'Failed to store upload' });
    }
  },
);

/**
 * GET /storage/public-objects/*
 *
 * Serve public assets from PUBLIC_OBJECT_SEARCH_PATHS.
 * These are unconditionally public — no authentication or ACL checks.
 * IMPORTANT: Always provide this endpoint when object storage is set up.
 */
router.get(
  '/storage/public-objects/*filePath',
  async (req: Request, res: Response) => {
    try {
      const raw = req.params.filePath;
      const filePath = Array.isArray(raw) ? raw.join('/') : raw;
      const cacheControl = isImmutablePublicPath(filePath)
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600';

      const loaded = await loadSmallPublicObject(filePath);
      if (loaded === 'missing') {
        res.status(404).json({ error: 'File not found' });
        return;
      }
      if (loaded.kind === 'cached') {
        sendCachedObject(res, loaded.object, cacheControl);
        return;
      }

      const response = await objectStorageService.downloadObject(loaded.file);

      res.status(response.status);
      response.headers.forEach((value, key) => res.setHeader(key, value));

      if (response.body) {
        const nodeStream = Readable.fromWeb(
          response.body as ReadableStream<Uint8Array>,
        );
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      req.log.error({ err: error }, 'Error serving public object');
      res.status(500).json({ error: 'Failed to serve public object' });
    }
  },
);

/**
 * GET /storage/objects/*
 *
 * Serve object entities from PRIVATE_OBJECT_DIR.
 * These are served from a separate path from /public-objects and can optionally
 * be protected with authentication or ACL checks based on the use case.
 */
router.get('/storage/objects/*path', requireAdmin, async (req: Request, res: Response) => {
  try {
    const raw = req.params.path;
    const wildcardPath = Array.isArray(raw) ? raw.join('/') : raw;
    const objectPath = `/objects/${wildcardPath}`;
    const objectFile =
      await objectStorageService.getObjectEntityFile(objectPath);

    const response = await objectStorageService.downloadObject(objectFile);

    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));

    if (response.body) {
      const nodeStream = Readable.fromWeb(
        response.body as ReadableStream<Uint8Array>,
      );
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    if (error instanceof ObjectNotFoundError) {
      req.log.warn({ err: error }, 'Object not found');
      res.status(404).json({ error: 'Object not found' });
      return;
    }
    req.log.error({ err: error }, 'Error serving object');
    res.status(500).json({ error: 'Failed to serve object' });
  }
});

export default router;
