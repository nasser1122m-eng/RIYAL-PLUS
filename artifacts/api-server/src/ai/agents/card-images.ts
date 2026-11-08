import { createHash } from "node:crypto";
import { resolve4, resolve6 } from "node:dns/promises";
import { isIP } from "node:net";
import http from "node:http";
import https from "node:https";
import { eq } from "drizzle-orm";
import { cardAgentImagesTable, db, offerAgentAssetsTable } from "@workspace/db";
import { ObjectStorageService } from "../../lib/objectStorage";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const DOWNLOAD_TIMEOUT_MS = 15_000;

function ipv4FromIpv6(address: string): string | null {
  const input = address.toLowerCase().split("%", 1)[0]!;
  const pieces = input.split("::");
  if (pieces.length > 2) return null;
  const left = pieces[0] ? pieces[0].split(":") : [];
  const right = pieces[1] ? pieces[1].split(":") : [];
  const expand = (part: string[]) => part.flatMap((item) => item.includes(".")
    ? (() => { const octets = item.split(".").map(Number); return octets.length === 4 && octets.every((n) => n >= 0 && n <= 255)
      ? [(octets[0]! << 8) | octets[1]!, (octets[2]! << 8) | octets[3]!] : []; })()
    : [Number.parseInt(item || "0", 16)]);
  const l = expand(left);
  const r = expand(right);
  if (l.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff) || r.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;
  const missing = 8 - l.length - r.length;
  if (missing < 0 || missing > 7 || (pieces.length === 1 && missing !== 0)) return null;
  const groups = [...l, ...Array.from({ length: missing }, () => 0), ...r];
  const embedded = groups.length === 8 &&
    groups.slice(0, 5).every((n) => n === 0) &&
    (groups[5] === 0 || groups[5] === 0xffff);
  if (!embedded) return null;
  const value = groups.slice(6).map((n) => `${(n >> 8) & 255}.${n & 255}`);
  return value.join(".");
}

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 6) {
    const value = address.toLowerCase();
    const embedded = ipv4FromIpv6(value);
    if (embedded) return isPublicAddress(embedded);
    const groups = value.split("::").length === 2
      ? (() => {
        const [left, right = ""] = value.split("::");
        const l = left ? left.split(":").map((x) => parseInt(x, 16)) : [];
        const r = right ? right.split(":").map((x) => parseInt(x, 16)) : [];
        return [...l, ...Array(8 - l.length - r.length).fill(0), ...r];
      })()
      : value.split(":").map((x) => parseInt(x, 16));
    if (groups.length !== 8 || groups.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return false;
    const number = groups.reduce((n, g) => (n << 16n) | BigInt(g), 0n);
    const cidr = (start: bigint, bits: number) => {
      const size = 1n << BigInt(128 - bits);
      return number >= start && number < start + size;
    };
    // Only global unicast space is eligible; this excludes multicast, ULA,
    // link-local, site-local, documentation, discard, benchmarking, etc.
    if (!cidr(0x20000000000000000000000000000000n, 3)) return false; // 2000::/3
    return !(
      cidr(0x20010db8000000000000000000000000n, 32) || // 2001:db8::/32
      cidr(0x20010000000200000000000000000000n, 48) || // 2001:2::/48
      cidr(0x20010010000000000000000000000000n, 48) || // 2001:10::/48
      cidr(0x20010020000000000000000000000000n, 48) || // 2001:20::/48
      cidr(0x01000000000000000000000000000000n, 64) // 100::/64
    );
  }
  if (isIP(address) !== 4) return false;
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const number = octets.reduce((n, x) => n * 256 + x, 0);
  const inRange = (start: number, bits: number) => {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (number & mask) === (start & mask);
  };
  return number < 0xe0000000 &&
    ![
      [0, 8], [0x0a000000, 8], [0x64400000, 10], [0x7f000000, 8],
      [0xa9fe0000, 16], [0xac100000, 12], [0xc0000000, 24],
      [0xc0000200, 24], [0xc0586300, 24], [0xc0a80000, 16],
      [0xc6120000, 15], [0xc6336400, 24], [0xcb007100, 24],
    ].some(([start, bits]) => inRange(start, bits));
}

/**
 * A `lookup` that always answers with the validated address. Node's socket
 * connect calls it with `{ all: true }` (happy eyeballs) and then expects an
 * array of `{ address, family }`; older call sites expect `(address, family)`.
 * Returning the wrong shape makes every connection fail with
 * "Invalid IP address: undefined".
 */
export function pinnedLookup(address: string) {
  const family = isIP(address) as 4 | 6;
  return (_host: string, opts: unknown, callback: (...args: any[]) => void): void => {
    const all = typeof opts === "object" && opts !== null && (opts as { all?: boolean }).all === true;
    if (all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  };
}

function privateAddress(address: string): boolean {
  return !isPublicAddress(address);
}

type ImageDownloadOptions = {
  deadlineMs?: number;
  resolve?: (hostname: string) => Promise<string[]>;
};

async function resolvePublicAddresses(hostname: string, deadline: number, resolver: (hostname: string) => Promise<string[]>): Promise<string[]> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error("انتهت المهلة المطلقة لتنزيل الصورة.");
  const result = await Promise.race([
    resolver(hostname),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("انتهت مهلة DNS.")), remaining)),
  ]);
  if (Date.now() >= deadline) throw new Error("انتهت المهلة المطلقة لتنزيل الصورة.");
  return result.filter(isPublicAddress);
}

async function defaultResolve(hostname: string): Promise<string[]> {
  if (isIP(hostname)) return [hostname];
  return [...await Promise.allSettled([resolve4(hostname), resolve6(hostname)])]
    .flatMap((r) => r.status === "fulfilled" ? r.value : []);
}

async function assertPublicUrl(raw: string, deadline: number, resolver: (hostname: string) => Promise<string[]>): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("رابط الصورة غير آمن.");
  if (url.username || url.password || !url.hostname) throw new Error("رابط الصورة غير صالح.");
  const addresses = await resolvePublicAddresses(url.hostname.replace(/^\[|\]$/g, ""), deadline, resolver);
  if (!addresses.length) throw new Error("تم رفض رابط صورة يشير إلى شبكة داخلية.");
  return url;
}

export async function downloadOfficialImage(rawUrl: string, options: ImageDownloadOptions = {}): Promise<{ data: Buffer; contentType: string; finalUrl: string }> {
  const deadline = Date.now() + (options.deadlineMs ?? DOWNLOAD_TIMEOUT_MS);
  const resolver = options.resolve ?? defaultResolve;
  let url = await assertPublicUrl(rawUrl, deadline, resolver);
  let currentRequest: { destroy: (error?: Error) => void } | null = null;
  const deadlineTimer = setTimeout(() => currentRequest?.destroy(new Error("انتهت المهلة المطلقة لتنزيل الصورة.")), Math.max(1, deadline - Date.now()));
  try {
   for (let redirect = 0; redirect < 4; redirect++) {
    const addresses = await resolvePublicAddresses(url.hostname.replace(/^\[|\]$/g, ""), deadline, resolver);
    if (!addresses.length) throw new Error("تعذر تثبيت عنوان عام لمصدر الصورة.");
    const address = addresses[0]!;
    const response = await new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }>((resolve, reject) => {
      const transport = url.protocol === "https:" ? https : http;
      const request = transport.request({
        hostname: url.hostname, port: url.port ? Number(url.port) : undefined, path: `${url.pathname}${url.search}`,
        method: "GET", headers: { Host: url.host },
        ...(url.protocol === "https:" ? { servername: url.hostname } : {}),
        lookup: pinnedLookup(address) as any,
      }, (res) => {
        const chunks: Buffer[] = [];
        let received = 0;
        res.on("data", (chunk) => {
          received += chunk.length;
          if (received > MAX_BYTES) {
            request.destroy(new Error("حجم الصورة يتجاوز الحد المسموح."));
            return;
          }
          chunks.push(Buffer.from(chunk));
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      currentRequest = request;
      request.setTimeout(Math.max(1, deadline - Date.now()), () => request.destroy(new Error("انتهت مهلة تنزيل الصورة.")));
      request.on("error", reject);
      request.end();
    });
    if (response.status >= 300 && response.status < 400) {
      const location = Array.isArray(response.headers.location) ? response.headers.location[0] : response.headers.location;
      if (!location) throw new Error("تحويل الصورة بلا وجهة.");
      url = await assertPublicUrl(new URL(location, url).toString(), deadline, resolver);
      continue;
    }
    if (response.status < 200 || response.status >= 300) throw new Error(`تعذر تنزيل الصورة (HTTP ${response.status}).`);
    const length = Number(response.headers["content-length"] ?? 0);
    if (length > MAX_BYTES) throw new Error("حجم الصورة يتجاوز الحد المسموح.");
    const data = response.body;
    if (data.length > MAX_BYTES) throw new Error("حجم الصورة يتجاوز الحد المسموح.");
    const contentType = String(response.headers["content-type"] ?? "").split(";")[0].toLowerCase();
    const magic = data.subarray(0, 12);
    const detected = magic[0] === 0xff && magic[1] === 0xd8 && magic[2] === 0xff
      ? "image/jpeg"
      : magic.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
        ? "image/png"
        : magic.subarray(0, 4).toString("ascii") === "RIFF" && magic.subarray(8, 12).toString("ascii") === "WEBP"
          ? "image/webp"
          : "";
    if (!TYPES.has(contentType) || detected !== contentType) throw new Error("نوع ملف الصورة لا يطابق محتواها.");
    return { data, contentType, finalUrl: url.toString() };
   }
  } finally {
    clearTimeout(deadlineTimer);
  }
  throw new Error("تجاوز رابط الصورة عدد التحويلات المسموح.");
}

export async function persistOfficialCardImage(input: {
  data: Buffer;
  contentType: string;
  sourceUrl: string;
  cardId?: number;
  bankId?: number;
}): Promise<{ objectPath: string; sha256: string }> {
  if (!TYPES.has(input.contentType)) throw new Error("صور البطاقات المسموح بها JPEG أو PNG أو WEBP فقط.");
  if (!input.data.length || input.data.length > MAX_BYTES) throw new Error("حجم صورة البطاقة يتجاوز الحد المسموح.");
  if (!/^https?:\/\//i.test(input.sourceUrl)) throw new Error("مصدر صورة البطاقة يجب أن يكون رابطاً رسمياً.");
  const sha256 = createHash("sha256").update(input.data).digest("hex");
  const [existing] = await db.select().from(cardAgentImagesTable).where(eq(cardAgentImagesTable.sha256, sha256)).limit(1);
  if (existing) return { objectPath: existing.objectPath, sha256 };
  const extension = input.contentType === "image/jpeg" ? "jpg" : input.contentType.slice(6);
  const objectPath = await new ObjectStorageService().savePublicContentImage(input.data, extension, input.contentType);
  await db.insert(cardAgentImagesTable).values({
    sha256, objectPath, sourceUrl: input.sourceUrl, contentType: input.contentType,
    byteSize: input.data.length, cardId: input.cardId ?? null, bankId: input.bankId ?? null,
  });
  return { objectPath, sha256 };
}

export async function persistOfficialOfferAsset(input: {
  data: Buffer;
  contentType: string;
  sourceUrl: string;
  companyId?: number;
  offerId?: number;
}): Promise<{ objectPath: string; sha256: string }> {
  if (!TYPES.has(input.contentType) || !input.data.length || input.data.length > MAX_BYTES)
    throw new Error("أصل العرض الرسمي ليس صورة صالحة.");
  const sha256 = createHash("sha256").update(input.data).digest("hex");
  const [existing] = await db.select().from(offerAgentAssetsTable)
    .where(eq(offerAgentAssetsTable.sha256, sha256)).limit(1);
  if (existing) return { objectPath: existing.objectPath, sha256 };
  const extension = input.contentType === "image/jpeg" ? "jpg" : input.contentType.slice(6);
  const objectPath = await new ObjectStorageService().savePublicContentImage(input.data, extension, input.contentType);
  await db.insert(offerAgentAssetsTable).values({
    sha256, objectPath, sourceUrl: input.sourceUrl, contentType: input.contentType,
    byteSize: input.data.length, companyId: input.companyId ?? null, offerId: input.offerId ?? null,
  });
  return { objectPath, sha256 };
}