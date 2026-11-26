import type { NextFunction, Request, Response } from "express";

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 600;
const buckets = new Map<string, { count: number; resetAt: number }>();

function configuredOrigins(): Set<string> {
  return new Set(
    (process.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

export function isAllowedOrigin(origin: string | undefined, host = ""): boolean {
  if (!origin) return true;

  try {
    const url = new URL(origin);
    if (host && url.host === host) return true;
    if (process.env.NODE_ENV !== "production") {
      return (
        url.hostname === "localhost" ||
        url.hostname === "127.0.0.1" ||
        url.hostname.endsWith(".replit.dev")
      );
    }
    return configuredOrigins().has(url.origin);
  } catch {
    return false;
  }
}

export function publicRateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const current = buckets.get(key);
  const bucket =
    !current || current.resetAt <= now
      ? { count: 0, resetAt: now + WINDOW_MS }
      : current;

  bucket.count += 1;
  buckets.set(key, bucket);
  res.setHeader("RateLimit-Limit", String(MAX_REQUESTS_PER_WINDOW));
  res.setHeader(
    "RateLimit-Remaining",
    String(Math.max(0, MAX_REQUESTS_PER_WINDOW - bucket.count)),
  );
  res.setHeader(
    "RateLimit-Reset",
    String(Math.ceil(bucket.resetAt / 1000)),
  );

  if (bucket.count > MAX_REQUESTS_PER_WINDOW) {
    res.status(429).json({
      error: "Too many requests",
      message: "طلبات كثيرة خلال وقت قصير. حاول مرة أخرى بعد دقيقة.",
    });
    return;
  }

  if (buckets.size > 10_000) {
    for (const [bucketKey, value] of buckets) {
      if (value.resetAt <= now) buckets.delete(bucketKey);
    }
  }

  next();
}

export function securityHeaders(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  // «عروضي» (/deals, 26 Nov 2026, with the owner's word) may ask where he is, to sort shops by the nearest: the
  // browser still asks him, and the answer never leaves the page. Every other page keeps all three closed. The
  // camera stays closed everywhere: an invoice is photographed through the phone's own picker, which needs no
  // permission from the site.
  res.setHeader("Permissions-Policy", req.path === "/deals" ? "camera=(), microphone=(), geolocation=(self)" : "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  // The temporary friends' link (riyal-plus-share.command, a Cloudflare quick tunnel) stays out of search engines.
  if (/\.(trycloudflare\.com|onrender\.com)$/i.test(req.hostname ?? "")) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
  }
  next();
}