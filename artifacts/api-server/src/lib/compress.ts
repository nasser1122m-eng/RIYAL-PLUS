import type { NextFunction, Request, RequestHandler, Response } from "express";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

/**
 * Smaller answers for phones on mobile data (function round 4, 15 Nov 2026). The server sent everything as it
 * is: the site's script at 1.9 MB, its styles at 0.6 MB, the offers at 0.4 MB. Text shrinks to about a fifth.
 *
 *  - `compressReplies`: JSON and other text sent with res.send / res.json, when the browser accepts it.
 *  - `compressedAssets`: the built script and style files, shrunk once on first request and kept in memory.
 *
 * Nothing changes for a browser that does not ask for it, and a reply that is already encoded is left alone.
 */
type Encoding = "br" | "gzip";

function wanted(req: Request): Encoding | null {
  const accept = String(req.headers["accept-encoding"] ?? "");
  if (/\bbr\b/.test(accept)) return "br";
  if (/\bgzip\b/.test(accept)) return "gzip";
  return null;
}

function shrink(body: Buffer, encoding: Encoding, quality: number): Buffer {
  return encoding === "br"
    ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: quality, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } })
    : zlib.gzipSync(body, { level: 6 });
}

const TEXT = /^(application\/(json|javascript|xml|manifest\+json)|text\/|image\/svg\+xml)/i;

export const compressReplies: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const send = res.send.bind(res);
  res.send = ((body?: unknown) => {
    try {
      const encoding = wanted(req);
      const isText = typeof body === "string" || Buffer.isBuffer(body);
      if (encoding && isText && !res.headersSent && !res.getHeader("Content-Encoding") && req.method !== "HEAD") {
        const raw = Buffer.isBuffer(body) ? body : Buffer.from(body as string, "utf8");
        const type = String(res.getHeader("Content-Type") ?? "");
        if (raw.length >= 1024 && TEXT.test(type)) {
          const small = shrink(raw, encoding, 4);
          res.setHeader("Content-Encoding", encoding);
          res.vary("Accept-Encoding");
          res.removeHeader("Content-Length");
          return send(small);
        }
      }
    } catch {
      // Any trouble: send it as it is.
    }
    return send(body as never);
  }) as Response["send"];
  next();
};

// «.mjs»: the PDF reader's worker («ارفع كشف حسابك»), a megabyte of script a phone should not fetch uncompressed.
const TYPES: Record<string, string> = { ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml" };

export function compressedAssets(root: string): RequestHandler {
  const kept = new Map<string, Promise<Buffer | null>>();
  const assets = path.join(root, "assets") + path.sep;
  return (req, res, next) => {
    const ext = path.extname(req.path);
    const encoding = wanted(req);
    if (!encoding || !TYPES[ext] || (req.method !== "GET" && req.method !== "HEAD")) return next();
    const file = path.join(root, decodeURIComponent(req.path));
    // Only the built files under /assets, whose names change when their content does.
    if (!file.startsWith(assets) || file.startsWith(assets + "cards" + path.sep) || file.startsWith(assets + "brands" + path.sep)) return next();
    const key = `${encoding}:${file}`;
    if (!kept.has(key)) {
      kept.set(
        key,
        fs
          .readFile(file)
          // Off the main thread, so the first visitor after a deploy does not hold up everyone else.
          .then((raw) =>
            raw.length < 1024
              ? null
              : encoding === "br"
                ? // Quality 5, not 9 (19 Dec 2026): the first visitor after the server wakes waits for this, and 9 took
                  // four seconds for the site's script on the small server. 5 is several times quicker for a slightly larger file.
                  brotli(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } })
                : gzip(raw, { level: 6 }),
          )
          .catch(() => null),
      );
    }
    void kept.get(key)!.then((small) => {
      if (!small) return next();
      res.setHeader("Content-Type", TYPES[ext]);
      res.setHeader("Content-Encoding", encoding);
      res.setHeader("Vary", "Accept-Encoding");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Content-Length", String(small.length));
      if (req.method === "HEAD") return void res.end();
      res.end(small);
    });
  };
}
