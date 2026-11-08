/**
 * Polite page fetching for the research agents.
 *
 *  - honours robots.txt (basic Disallow rules for * and our UA);
 *  - at most one request per host every few seconds, hard timeout, size cap;
 *  - HTML → readable text (scripts/styles/nav noise removed);
 *  - content hash so "unchanged since last time" is cheap to detect.
 *
 * No third-party scraping services are involved: sources are the official
 * pages the admin registered, fetched directly.
 */
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { eq } from "drizzle-orm";
import {
  db,
  sourcesTable,
  type FetchStatus,
  type SourceRow,
} from "@workspace/db";
import { logger } from "../../lib/logger";

export const USER_AGENT =
  "RiyalPlusBot/1.0 (+https://riyalplus.sa; data verification for a Saudi financial comparison site)";
const MIN_INTERVAL_MS = 4000;
const TIMEOUT_MS = 20_000;
const MAX_BYTES = 2_500_000;
const MAX_REDIRECTS = 5;
export const MAX_TEXT_CHARS = 60_000;

const lastHit = new Map<string, number>();
const robotsCache = new Map<
  string,
  { fetchedAt: number; disallow: string[] }
>();

export interface FetchedPage {
  url: string;
  finalUrl: string;
  status: FetchStatus;
  httpStatus: number | null;
  text: string;
  title: string | null;
  hash: string | null;
  fetchedAt: Date;
  error: string | null;
  /** Same-site page links the official HTML contained (anchor text kept for matching). */
  links?: Array<{ url: string; text: string }>;
  /** Image URLs the official HTML explicitly referenced. */
  images?: Array<{ url: string; alt: string | null }>;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));

async function politeDelay(host: string): Promise<void> {
  const last = lastHit.get(host) ?? 0;
  const wait = last + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
}

/** True for loopback, private, link-local, CGNAT, multicast and cloud-metadata addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a = 0, b = 0] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  if (v === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    if (lower.startsWith("::ffff:")) return isPrivateAddress(lower.slice(7));
    return /^(fc|fd|fe[89ab]|ff)/.test(lower);
  }
  return true;
}

/**
 * Only public HTTP(S) hosts may be fetched. Every hostname is resolved and
 * each address checked, so a DNS name pointing at an internal service is
 * refused just like a raw internal IP. Returns an Arabic reason when refused.
 */
export async function publicUrlProblem(url: URL): Promise<string | null> {
  if (!/^https?:$/.test(url.protocol)) return "رابط غير صالح";
  if (url.username || url.password) return "رابط غير صالح";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  ) {
    return "لا يُسمح بقراءة عناوين داخلية";
  }
  if (isIP(host))
    return isPrivateAddress(host) ? "لا يُسمح بقراءة عناوين داخلية" : null;
  try {
    const addresses = await lookup(host, { all: true, verbatim: true });
    if (!addresses.length) return "تعذر العثور على عنوان الموقع";
    if (addresses.some((a) => isPrivateAddress(a.address)))
      return "لا يُسمح بقراءة عناوين داخلية";
    return null;
  } catch {
    return "تعذر العثور على عنوان الموقع";
  }
}

/** Read at most MAX_BYTES from a response body, aborting the stream afterwards. */
async function readCapped(res: Response): Promise<Buffer> {
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
    if (total >= MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      break;
    }
  }
  return Buffer.concat(chunks).subarray(0, MAX_BYTES);
}

async function robotsAllows(url: URL): Promise<boolean> {
  const key = url.origin;
  let entry = robotsCache.get(key);
  if (!entry || Date.now() - entry.fetchedAt > 6 * 60 * 60_000) {
    entry = { fetchedAt: Date.now(), disallow: [] };
    try {
      // Same origin only (already validated as public); a redirected robots.txt is treated as absent.
      const res = await fetch(`${key}/robots.txt`, {
        headers: { "user-agent": USER_AGENT },
        signal: AbortSignal.timeout(8000),
        redirect: "manual",
      });
      if (res.ok) {
        const body = (await res.text()).slice(0, 200_000);
        let applies = false;
        for (const rawLine of body.split(/\r?\n/)) {
          const line = rawLine.replace(/#.*$/, "").trim();
          if (!line) continue;
          const [k, ...rest] = line.split(":");
          const value = rest.join(":").trim();
          const keyLower = (k ?? "").toLowerCase();
          if (keyLower === "user-agent") {
            applies = value === "*" || /riyalplus/i.test(value);
          } else if (applies && keyLower === "disallow" && value) {
            entry.disallow.push(value);
          }
        }
      }
    } catch (err) {
      logger.debug(
        { err, origin: key },
        "robots.txt unavailable, assuming allowed",
      );
    }
    robotsCache.set(key, entry);
  }
  const path = url.pathname + url.search;
  return !entry.disallow.some((rule) =>
    rule !== "/" ? path.startsWith(rule.replace(/\*$/, "")) : true,
  );
}

const ENTITY_MAP: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  laquo: "«",
  raquo: "»",
  ndash: "–",
  mdash: "—",
  hellip: "…",
};

export function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(
      /&([a-z]+);/gi,
      (m, name: string) => ENTITY_MAP[name.toLowerCase()] ?? m,
    );
}

/** Strip an HTML document down to readable text, keeping table cells on one line. */
export function htmlToText(html: string): {
  text: string;
  title: string | null;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? decodeEntities(titleMatch[1]!).replace(/\s+/g, " ").trim()
    : null;
  let s = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<(script|style|noscript|svg|iframe|template|head)[^>]*>[\s\S]*?<\/\1>/gi,
      " ",
    )
    .replace(/<(nav|footer)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  s = s
    .replace(/<\/(td|th)>/gi, " | ")
    .replace(
      /<\/(tr|p|div|li|h[1-6]|section|article|br|table|ul|ol|dt|dd|blockquote)[^>]*>/gi,
      "\n",
    )
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  s = decodeEntities(s)
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (s.length > MAX_TEXT_CHARS)
    s = `${s.slice(0, MAX_TEXT_CHARS)}\n…[تم اقتطاع بقية الصفحة]`;
  return { text: s, title };
}

/** Keep image URLs that the official HTML explicitly references.
 * The readable-text conversion intentionally strips tags, so without this
 * bounded appendix the extraction model cannot discover official card/offer
 * artwork at all.
 */
export function extractOfficialImageReferences(
  html: string,
  baseUrl: string,
  limit = 80,
): Array<{ url: string; alt: string | null }> {
  const references: Array<{ url: string; alt: string | null }> = [];
  const seen = new Set<string>();
  const tags = html.match(/<(?:img|source|meta)\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const attributes = new Map<string, string>();
    for (const match of tag.matchAll(
      /\b([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g,
    )) {
      attributes.set(match[1]!.toLowerCase(), match[2] ?? match[3] ?? match[4] ?? "");
    }
    const property = (attributes.get("property") ?? attributes.get("name") ?? "").toLowerCase();
    // alt/title text is what lets the extractor tell one card's artwork from
    // another on a listing page; keep it short and on one line.
    const alt = decodeEntities(attributes.get("alt") ?? attributes.get("title") ?? "")
      .replace(/[\s|]+/g, " ")
      .trim()
      .slice(0, 120) || null;
    const rawCandidates = [
      attributes.get("src"),
      attributes.get("data-src"),
      attributes.get("data-lazy-src"),
      property.includes("image") ? attributes.get("content") : undefined,
      ...(attributes.get("srcset") ?? "")
        .split(",")
        .map((part) => part.trim().split(/\s+/)[0])
        .filter(Boolean),
    ];
    for (const raw of rawCandidates) {
      if (!raw || raw.startsWith("data:") || raw.startsWith("blob:")) continue;
      try {
        const resolved = new URL(decodeEntities(raw), baseUrl);
        if (!["http:", "https:"].includes(resolved.protocol)) continue;
        resolved.hash = "";
        const value = resolved.toString();
        if (seen.has(value)) continue;
        seen.add(value);
        references.push({ url: value, alt });
        if (references.length >= limit) return references;
      } catch {
        // Ignore malformed decorative image references.
      }
    }
  }
  return references;
}

const APPENDIX_MAX_CHARS = 9_000;

function boundedAppendix(heading: string, lines: string[]): string {
  if (!lines.length) return "";
  const kept: string[] = [];
  let size = heading.length;
  for (const line of lines) {
    const clipped = line.length > 240 ? line.slice(0, 240) : line;
    if (size + clipped.length + 1 > APPENDIX_MAX_CHARS) break;
    kept.push(clipped);
    size += clipped.length + 1;
  }
  return kept.length ? `\n\n${heading}\n${kept.join("\n")}` : "";
}

/** Same-site links with their visible anchor text. Product pages are reached
 * through these; the readable-text conversion drops every href otherwise.
 */
export function extractOfficialLinkReferences(
  html: string,
  baseUrl: string,
  limit = 150,
): Array<{ url: string; text: string }> {
  const references: Array<{ url: string; text: string }> = [];
  const seen = new Set<string>();
  let origin: URL;
  try {
    origin = new URL(baseUrl);
  } catch {
    return references;
  }
  const strip = (h: string) => h.toLowerCase().replace(/^www\./, "");
  const base = strip(origin.hostname);
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = match[1]!.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const raw = href?.[1] ?? href?.[2] ?? href?.[3];
    if (!raw || /^(javascript:|mailto:|tel:|#)/i.test(raw)) continue;
    const text = decodeEntities(match[2]!.replace(/<[^>]+>/g, " "))
      .replace(/[\s|]+/g, " ")
      .trim()
      .slice(0, 100);
    if (!text) continue;
    try {
      const resolved = new URL(decodeEntities(raw), baseUrl);
      if (!["http:", "https:"].includes(resolved.protocol)) continue;
      const host = strip(resolved.hostname);
      if (host !== base && !host.endsWith(`.${base}`) && !base.endsWith(`.${host}`)) continue;
      resolved.hash = "";
      const value = resolved.toString();
      if (seen.has(value)) continue;
      seen.add(value);
      references.push({ url: value, text });
      if (references.length >= limit) break;
    } catch {
      // Ignore malformed hrefs.
    }
  }
  return references;
}

export const contentHash = (text: string): string =>
  createHash("sha256").update(text).digest("hex").slice(0, 32);

/** Fetch a URL and return readable text. Never throws for HTTP problems — see `status`/`error`. */
export async function fetchPage(rawUrl: string): Promise<FetchedPage> {
  const fetchedAt = new Date();
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return {
      url: rawUrl,
      finalUrl: rawUrl,
      status: "error",
      httpStatus: null,
      text: "",
      title: null,
      hash: null,
      fetchedAt,
      error: "رابط غير صالح",
    };
  }
  const problem = await publicUrlProblem(url);
  if (problem) {
    return {
      url: rawUrl,
      finalUrl: rawUrl,
      status: "error",
      httpStatus: null,
      text: "",
      title: null,
      hash: null,
      fetchedAt,
      error: problem,
    };
  }
  if (!(await robotsAllows(url))) {
    return {
      url: rawUrl,
      finalUrl: rawUrl,
      status: "blocked",
      httpStatus: null,
      text: "",
      title: null,
      hash: null,
      fetchedAt,
      error: "robots.txt يمنع قراءة هذه الصفحة آلياً",
    };
  }
  try {
    // Redirects are followed by hand so every hop gets the same public-host check.
    let res: Response | null = null;
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      await politeDelay(current.host);
      res = await fetch(current, {
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
          "accept-language": "ar-SA,ar;q=0.9,en;q=0.6",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const location = res.headers.get("location");
      if (!(res.status >= 300 && res.status < 400 && location)) break;
      await res.body?.cancel().catch(() => undefined);
      const next = new URL(location, current);
      const nextProblem = await publicUrlProblem(next);
      if (nextProblem) {
        return {
          url: rawUrl,
          finalUrl: next.toString(),
          status: "error",
          httpStatus: res.status,
          text: "",
          title: null,
          hash: null,
          fetchedAt,
          error: nextProblem,
        };
      }
      if (hop === MAX_REDIRECTS) {
        return {
          url: rawUrl,
          finalUrl: next.toString(),
          status: "error",
          httpStatus: res.status,
          text: "",
          title: null,
          hash: null,
          fetchedAt,
          error: "عدد التحويلات كبير جداً",
        };
      }
      current = next;
      res = null;
    }
    if (!res) throw new Error("no response");
    const finalUrl = current.toString();
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return {
        url: rawUrl,
        finalUrl,
        status: res.status === 403 || res.status === 429 ? "blocked" : "error",
        httpStatus: res.status,
        text: "",
        title: null,
        hash: null,
        fetchedAt,
        error: `HTTP ${res.status}`,
      };
    }
    const contentType = res.headers.get("content-type") ?? "";
    const raw = (await readCapped(res)).toString("utf8");
    const parsed = /json|plain/.test(contentType)
      ? { text: raw.slice(0, MAX_TEXT_CHARS), title: null }
      : htmlToText(raw);
    const isHtml = /html|xhtml/.test(contentType);
    const imageReferences = isHtml ? extractOfficialImageReferences(raw, finalUrl) : [];
    const linkReferences = isHtml ? extractOfficialLinkReferences(raw, finalUrl) : [];
    // Both appendices are bounded so they inform extraction without displacing
    // the page's own text.
    const appendix = [
      boundedAppendix(
        "[روابط صور واردة صراحة في الصفحة الرسمية]",
        imageReferences.map((ref) => (ref.alt ? `${ref.url} | ${ref.alt}` : ref.url)),
      ),
      boundedAppendix(
        "[روابط صفحات واردة في الصفحة الرسمية]",
        linkReferences.map((ref) => `${ref.url} | ${ref.text}`),
      ),
    ].join("");
    const text = appendix
      ? `${parsed.text.slice(0, Math.max(0, MAX_TEXT_CHARS - appendix.length))}${appendix}`
      : parsed.text;
    const title = parsed.title;
    if (text.length < 80) {
      return {
        url: rawUrl,
        finalUrl,
        status: "error",
        httpStatus: res.status,
        text,
        title,
        hash: null,
        fetchedAt,
        error:
          "الصفحة لا تحتوي نصاً قابلاً للقراءة (قد تعتمد على JavaScript بالكامل)",
      };
    }
    return {
      url: rawUrl,
      finalUrl,
      status: "ok",
      httpStatus: res.status,
      text,
      title,
      hash: contentHash(text),
      fetchedAt,
      error: null,
      links: linkReferences,
      images: imageReferences,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      url: rawUrl,
      finalUrl: rawUrl,
      status: "error",
      httpStatus: null,
      text: "",
      title: null,
      hash: null,
      fetchedAt,
      error: message,
    };
  }
}

/**
 * Fetch a registered source and persist the outcome on the sources row.
 * `changed` is false when the page hash equals the stored one.
 */
export async function fetchSourceRow(
  source: SourceRow,
): Promise<FetchedPage & { changed: boolean }> {
  const page = await fetchPage(source.url);
  const changed = page.status === "ok" && page.hash !== source.lastContentHash;
  await db
    .update(sourcesTable)
    .set({
      lastFetchedAt: page.fetchedAt,
      lastFetchStatus:
        page.status === "ok" && !changed && source.lastContentHash
          ? "unchanged"
          : page.status,
      lastFetchError: page.error,
      ...(page.status === "ok"
        ? {
            lastContentHash: page.hash,
            lastContentExcerpt: page.text.slice(0, 600),
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(sourcesTable.id, source.id));
  return { ...page, changed };
}
