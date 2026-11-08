/**
 * In-memory cache for small public objects (card photos, logos, article
 * images). A cold read from object storage takes several round trips (exists,
 * metadata, ACL, stream) and was measured at ~3.5 s per image, which left blank
 * boxes on the homepage and card pages. Bodies are kept for a bounded time and
 * total size, oldest entry evicted first.
 */
export type CachedObject = { body: Buffer; contentType: string; storedAt: number };

export class PublicObjectCache {
  private readonly entries = new Map<string, CachedObject>();
  private totalBytes = 0;

  constructor(
    private readonly options: { maxEntryBytes: number; maxTotalBytes: number; ttlMs: number },
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string): CachedObject | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (this.now() - entry.storedAt > this.options.ttlMs) {
      this.delete(key);
      return undefined;
    }
    // Refresh recency so frequently used images survive eviction.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry;
  }

  set(key: string, body: Buffer, contentType: string): boolean {
    if (body.byteLength > this.options.maxEntryBytes) return false;
    this.delete(key);
    while (this.totalBytes + body.byteLength > this.options.maxTotalBytes && this.entries.size) {
      const oldest = this.entries.keys().next().value as string;
      this.delete(oldest);
    }
    this.entries.set(key, { body, contentType, storedAt: this.now() });
    this.totalBytes += body.byteLength;
    return true;
  }

  get size(): number {
    return this.entries.size;
  }

  get bytes(): number {
    return this.totalBytes;
  }

  private delete(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.totalBytes -= entry.body.byteLength;
  }
}

/** Uploaded content images get a fresh random name per upload, so a URL never changes content. */
export function isImmutablePublicPath(filePath: string): boolean {
  return /^content-images\/[0-9a-f-]{36}\.[a-z0-9]+$/i.test(filePath);
}
