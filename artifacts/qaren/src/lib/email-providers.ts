import { gmailSearches, rankGmailCandidates } from "./email-search";
import { aiBilling } from "./email-ai-billing";
import { renewalDate } from "./email-renewal-date";
import type { EmailMessage, VerificationTarget } from "./email-subscriptions";

// Only these local strings are suitable for display. Never show provider responses or OAuth errors.
export class MailboxError extends Error {}
const gmail = "https://gmail.googleapis.com/gmail/v1/users/me";
const terms = [
  "subscription", "subscriptions", "membership", "renew", "renewal", "renewed", "renews", "trial",
  "billing", "invoice", "receipt", "payment", "monthly", "annual", "cancellation",
  "اشتراك", "اشتراكك", "الاشتراك", "تجديد", "التجديد", "عضوية", "فاتورة", "فاتورتك",
  "إيصال", "ايصال", "الدفع", "دفعة", "التجريبية", "باقتك",
];
const invalidResponse = "تعذّرت قراءة ردّ خدمة البريد. حاول مرة أخرى.";
const noAccess = "تعذّر الوصول إلى البريد. أعد ربط الحساب واسمح بقراءة الرسائل.";
const busy = "بلغت حدّ طلبات البريد مؤقتًا. انتظر دقيقة ثم حاول مرة أخرى.";
const networkError = "تعذّر الاتصال بخدمة البريد. تأكد من اتصالك وحاول مرة أخرى.";
const saudiOffset = 3 * 3_600_000;
const isoDay = (ms: number) => new Date(ms + saudiOffset).toISOString().slice(0, 10);

type Part = {
  mimeType?: string; filename?: string;
  headers?: { name: string; value: string }[];
  body?: { attachmentId?: string; data?: string; size?: number };
  parts?: Part[];
};
type GmailMessage = { id: string; internalDate: string; payload: Part };

const entities: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", thinsp: " ", ensp: " ", emsp: " ",
  dollar: "$", euro: "€", pound: "£", ndash: "–", mdash: "—", rlm: "", lrm: "", zwnj: "", zwj: "",
};

function entity(match: string, name: string): string {
  if (name[0] !== "#") return Object.hasOwn(entities, name) ? entities[name]! : match;
  const n = Number(name.slice(1).replace(/^x/i, "0x"));
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " ";
}

function clean(text: string): string {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[^\S\n]+/g, " ").replace(/ *\n[ \n]*/g, "\n").trim();
}

// Extract text without ever instantiating HTML, images, styles or tracking pixels.
// The result is plain text for the detector, never markup to insert into the page.
function htmlToText(input: string): string {
  const tags = /<!--|<(!doctype|\/?[a-z][\w:-]*)\b/gi;
  const blocks = /^(?:br|p|div|section|table|tr|hr|li|h[1-6])$/;
  const pieces: string[] = [];
  let pos = 0;
  let suppressed = "";
  for (let match; (match = tags.exec(input)); ) {
    if (!suppressed) pieces.push(input.slice(pos, match.index));
    if (!match[1]) {
      const end = input.indexOf("-->", tags.lastIndex);
      pos = tags.lastIndex = end < 0 ? input.length : end + 3;
      continue;
    }
    const name = match[1].toLowerCase();
    // An attribute can itself include '>', for example an analytics URL.
    let quote = "";
    let end = tags.lastIndex;
    for (; end < input.length; end++) {
      const char = input[end]!;
      if (quote) {
        if (char === quote) quote = "";
      } else if (char === '"' || char === "'") quote = char;
      else if (char === ">") break;
    }
    pos = tags.lastIndex = end + 1;
    if (suppressed) {
      if (name === "/" + suppressed) suppressed = "";
    } else if (/^(?:head|script|style|title|template|iframe|svg|noscript)$/.test(name)) {
      if (input[end - 1] !== "/") suppressed = name;
    } else if (blocks.test(name.replace(/^\//, ""))) pieces.push("\n");
    else if (/^\/?t[dh]$/.test(name)) pieces.push(" ");
  }
  if (!suppressed) pieces.push(input.slice(pos));
  return clean(pieces.join("").replace(/&(#\d{1,8}|#x[0-9a-f]{1,6}|[a-z]{2,8});/gi, entity));
}

function header(part: Part, name: string) {
  return part.headers?.find(h => h.name.toLowerCase() === name)?.value || "";
}

// Multipart receipts often include a short text fallback and a detailed
// HTML invoice. Compare the extracted text, never render the HTML or
// concatenate duplicate alternatives (which could mix different totals).
function billingDetail(text: string): number {
  const signals: [RegExp, number][] = [
    [/\b(?:cancelled|canceled|expired|payment failed|will not renew|refunded)\b|(?:تم إلغاء|لن يتجدد|تعذر التجديد|فشل الدفع)/i, 16],
    [/\b(?:subscription|membership|renewed|monthly|annual|renews|billing date|recurring)\b|اشتراك|تجديد|شهري|سنوي/i, 4],
    [/\b(?:receipt|invoice|payment|paid|charged)\b|إيصال|فاتورة|خصم|دفع/i, 2],
    [/\b(?:chatgpt|claude) (?:pro|go|max|plus|team|business)\b/i, 3],
    [/(?:[$€£⃁]|\b(?:USD|SAR|EUR|GBP)\b|ريال|ر\.س)/i, 2],
  ];
  return signals.reduce((sum, [pattern, weight]) => sum + (pattern.test(text) ? weight : 0), 0);
}

function gmailText(part: Part, depth = 0): string {
  if (depth > 10 || part.filename || part.body?.attachmentId ||
      /^attachment\b/i.test(header(part, "content-disposition").trim())) return "";
  const mime = part.mimeType?.toLowerCase();
  if (mime?.startsWith("multipart/")) {
    const parts = part.parts ?? [];
    if (mime === "multipart/alternative") {
      let best = "", score = -1;
      // Plain text wins a tie, even if HTML is listed first.
      for (const child of parts) {
        const text = gmailText(child, depth + 1);
        if (!text) continue;
        const value = billingDetail(text) * 2 + Number(child.mimeType?.toLowerCase() === "text/plain");
        if (value > score) { best = text; score = value; }
      }
      return best;
    }
    return parts.map(p => gmailText(p, depth + 1)).filter(Boolean).join("\n").slice(0, 30000);
  }
  if (!part.body?.data || (mime !== "text/plain" && mime !== "text/html")) return "";
  const base64 = part.body.data.slice(0, 524288).replace(/-/g, "+").replace(/_/g, "/");
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  const charset = header(part, "content-type").match(/charset\s*=\s*["']?([\w-]+)/i)?.[1];
  let text: string;
  try { text = new TextDecoder(charset).decode(bytes); }
  catch { text = new TextDecoder().decode(bytes); }
  return (mime === "text/html" ? htmlToText(text) : text).slice(0, 30000);
}

// 12 immediate reads and up to 80 more per minute leave capacity for listing
// pages, checking the account, and other activity within Gmail's user quota.
const burst = 12;
const refillMs = 750;

// The checkpoint belongs only to the open scan. Never persist identifiers, page
// tokens or messages. A fresh grant must match this account before we resume it.
export function createGmailScan() {
  return {
    account: "", total: 0, checked: 0, skipped: 0, receiptPdfs: 0, matchedPdfs: 0,
    searches: 0, candidates: 0,
    quick: "idle" as "idle" | "search" | "read" | "ready" | "partial",
    phase: "priority" as "priority" | "all" | "done",
    seen: new Set<string>(), pageTokens: new Set<string>(), pageToken: "", restarted: false,
    credit: burst, lastRefill: Date.now(), cooldown: 0,
  };
}
export type GmailScan = ReturnType<typeof createGmailScan>;
type Progress = Pick<GmailScan, "account" | "total" | "checked" | "skipped" | "phase"> & {
  waitUntil: number; quick?: "search" | "read"; planned?: number; elapsedMs?: number;
};
type ScanOptions = {
  scan: GmailScan;
  onMessage: (message: EmailMessage) => void;
  onProgress?: (progress: Progress) => void;
  onStart?: (address: string) => void;
  verificationTargets?: () => VerificationTarget[];
  // Omitted unless the user explicitly opted into local receipt PDF reading.
  readReceiptPdf?: (bytes: Uint8Array, signal: AbortSignal) => Promise<string>;
};

function pause(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    function abort() { clearTimeout(timer); reject(signal.reason); }
    signal.addEventListener("abort", abort, { once: true });
  });
}

class TransientError extends MailboxError {
  constructor(message: string, readonly retryAfter = 0) { super(message); }
}
class InvalidPage extends MailboxError {}
function retryAfter(response: Response) {
  const raw = response.headers.get("Retry-After");
  if (!raw) return 0;
  return /^\d+$/.test(raw) ? Number(raw) * 1000 : Math.max(0, Date.parse(raw) - Date.now()) || 0;
}

async function request<T>(url: URL, token: string, signal: AbortSignal, optional: boolean, timeoutMs = 25000): Promise<T | null> {
  signal.throwIfAborted();
  if (url.origin !== new URL(gmail).origin || url.username || url.password) throw new MailboxError(invalidResponse);
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, timeoutMs);
  try {
    const response = await fetch(url.href, {
      headers: { Authorization: "Bearer " + token },
      signal: controller.signal, redirect: "error", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
    }).catch(() => { signal.throwIfAborted(); throw new TransientError(networkError); });
    if (response.status === 403) {
      const problem = await response.json().catch(() => null);
      signal.throwIfAborted();
      const reason = problem?.error?.errors?.[0]?.reason;
      if (reason === "userRateLimitExceeded" || reason === "rateLimitExceeded") {
        throw new TransientError(busy, retryAfter(response));
      }
      throw new MailboxError(noAccess);
    }
    if (response.status === 401) throw new MailboxError(noAccess);
    if (response.status === 429) throw new TransientError(busy, retryAfter(response));
    if (response.status >= 500 || response.status === 408) throw new TransientError(networkError, retryAfter(response));
    if (optional && (response.status === 404 || response.status === 410)) return null;
    if (response.status === 400 && url.searchParams.has("pageToken")) throw new InvalidPage(invalidResponse);
    if (!response.ok) throw new MailboxError(networkError);
    const data = await response.json().catch(() => {
      signal.throwIfAborted();
      if (controller.signal.aborted) throw new TransientError(networkError);
      throw new MailboxError(invalidResponse);
    });
    signal.throwIfAborted();
    if (data == null || typeof data !== "object") throw new MailboxError(invalidResponse);
    return data;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

function extract(mail: GmailMessage | null, id: string, account: string): EmailMessage | null {
  if (!mail?.payload || mail.id !== id || !mail.internalDate) return null;
  try {
    const text = gmailText(mail.payload);
    const subject = header(mail.payload, "subject").slice(0, 512);
    if (!text && !subject) return null;
    return { id, subject, from: header(mail.payload, "from").slice(0, 512), text,
      date: isoDay(Number(mail.internalDate)), receivedAt: Number(mail.internalDate), account };
  } catch { return null; }
}

const maxReceiptBytes = 1024 * 1024;
type Attachment = { data?: string; size?: number };

// A display name, forwarded attachment or a mention in the body alone is
// insufficient. Require Gmail's authentication result for the From domain.
function receiptProduct(message: EmailMessage, payload: Part) {
  const from = header(payload, "from").trim().toLowerCase();
  const domain = /^(?:[^<>]*<)?[^@\s<>]+@([a-z0-9.-]+)>?$/.exec(from)?.[1];
  if (!domain || !/(?:^|\.)(?:openai\.com|chatgpt\.com|anthropic\.com|claude\.(?:com|ai)|stripe\.(?:com|email))$/.test(domain)) return null;
  const auth = header(payload, "authentication-results").trim().toLowerCase().split(";");
  if (auth.shift()?.trim() !== "mx.google.com" || !auth.some(part =>
    /^\s*dmarc=pass\b/.test(part) && part.match(/\bheader\.from=([^\s]+)/)?.[1] === domain ||
    /^\s*dkim=pass\b/.test(part) && part.match(/\bheader\.(?:d=|i=[^@\s]*@)([^\s]+)/)?.[1] === domain)) return null;
  if (!/\b(?:receipt|invoice|payment (?:received|successful|confirmation))\b|[إا]يصال|فاتور[ةه]/i.test(message.subject)) return null;
  const text = message.subject + " " + message.text;
  if (/stripe\.(?:com|email)$/.test(domain) && !/\b(?:chat ?gpt|openai|anthropic|claude)\b/i.test(text)) return null;
  if (renewalDate(text.toLowerCase()) &&
      /(?:[$€£⃁]|\b(?:USD|SAR|EUR|GBP)\b|ريال|ر\.س)/i.test(text)) return null;
  const event = aiBilling(from, message.subject.toLowerCase(), message.text.toLowerCase());
  return event && event.proof !== "unrelated" && event.proof !== "status" ? event.id : null;
}

function findReceipt(part: Part, depth = 0): Part | undefined {
  if (depth > 6) return;
  if (part.mimeType?.toLowerCase() === "application/pdf" &&
      /^(?:receipt|invoice|[إا]يصال|فاتور[ةه])(?:[ _.-][^/\\]*)?\.pdf$/i.test(part.filename ?? "") &&
      part.body?.size && part.body.size <= maxReceiptBytes && part.body.size > 0) return part;
  if (!part.filename && /^multipart\//i.test(part.mimeType ?? "")) {
    for (const child of part.parts ?? []) {
      const result = findReceipt(child, depth + 1);
      if (result) return result;
    }
  }
  return undefined;
}

// Keep the body as the fallback. Neither the bytes nor extracted PDF text
// enter the resumable scan state. Only one document per matching message.
async function enrichReceipt(message: EmailMessage, payload: Part, options: ScanOptions,
    signal: AbortSignal, download: (url: URL) => Promise<Attachment | null>) {
  const { scan, readReceiptPdf } = options;
  if (!readReceiptPdf || scan.receiptPdfs >= 4 || !message.receivedAt ||
      Date.now() - message.receivedAt > 397 * 86400000 || message.text.length >= 25000) return;
  const body = findReceipt(payload)?.body;
  if (!body) return;
  const product = receiptProduct(message, payload);
  if (!product) return;
  const id = body.attachmentId;
  if (!body.data && (!id || !/^[a-zA-Z0-9_-]{1,1024}$/.test(id))) return;
  scan.receiptPdfs++;
  const file = body.data ? body : await download(new URL(gmail + "/messages/" + message.id + "/attachments/" + id + "?fields=size,data"));
  signal.throwIfAborted();
  if (!file?.data || file.data.length > Math.ceil(maxReceiptBytes / 3) * 4 ||
      file.size !== body.size || !file.data.startsWith("JVBERi0")) return;
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timeout = setTimeout(stop, 3500);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const binary = atob(file.data.replace(/-/g, "+").replace(/_/g, "/"));
    if (binary.length !== body.size || !binary.startsWith("%PDF-")) return;
    const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
    const cancelled = new Promise<string>(resolve => controller.signal.addEventListener("abort", () => resolve(""), {once: true}));
    const pdf = clean((await Promise.race([cancelled, readReceiptPdf(bytes, controller.signal)])).slice(0, 16000));
    const matches = product === "chatgpt" ? /\bchat ?gpt\b|شات جي بي تي/i : /\bclaude\b|كلود/i;
    // Keep the two sources separate. A PDF may contain legal text,
    // unrelated product comparisons or old prorated line items.
    if (!controller.signal.aborted && matches.test(pdf)) {
      message.receiptText = pdf;
      scan.matchedPdfs++;
    }
  } catch {
    // A locked, malformed or image-only PDF must never hide a usable email.
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", stop);
  }
  signal.throwIfAborted();
}

type Page = { messages?: { id: string; threadId?: string }[]; nextPageToken?: string };
const priorityQuery = "{" + terms.map(term => "subject:" + term).join(" ") +
  ' "auto-renew" "اشتراك شهري" "monthly subscription" "annual subscription"}';

type Profile = { emailAddress?: string; messagesTotal?: number };
const profileUrl = gmail + "/profile?fields=emailAddress,messagesTotal";
function identify(profile: Profile | null, signal: AbortSignal, scan: GmailScan, onStart?: ScanOptions["onStart"]) {
  if (!profile) throw new MailboxError(noAccess);
  if (typeof profile.emailAddress !== "string" || !profile.emailAddress.includes("@")) throw new MailboxError(noAccess);
  const address = profile.emailAddress.trim().toLowerCase();
  if (scan.account && scan.account !== address) {
    throw new MailboxError("اختر نفس حساب Google لمتابعة الفحص. ما فحصنا رسائل الحساب الآخر.");
  }
  signal.throwIfAborted();
  onStart?.(address);
  scan.account = address;
  if (Number.isSafeInteger(profile.messagesTotal) && profile.messagesTotal! >= 0) scan.total = profile.messagesTotal!;
  return address;
}

/** Stream receipts first, then every message, including spam and trash. The
 * second pass has no query. Commit each ID only after it has been processed.
 * If interrupted, replay the current page and skip already processed IDs. */
export async function scanGmail(accessToken: string, signal: AbortSignal, options: ScanOptions) {
  const { scan, onProgress, onMessage, onStart } = options;
  signal.throwIfAborted();
  if (!accessToken) throw new MailboxError(noAccess);

  function report() {
    const { account, total, checked, skipped, phase, cooldown } = scan;
    onProgress?.({ account, total, checked, skipped, phase, waitUntil: cooldown > Date.now() ? cooldown : 0 });
  }

  // A full message costs 60 units out of 6,000 per minute, including retries.
  async function acquire(full: boolean) {
    for (;;) {
      signal.throwIfAborted();
      const now = Date.now();
      if (scan.cooldown > now) {
        if (scan.cooldown - now > 120000) throw new MailboxError(busy);
        await pause(scan.cooldown - now, signal);
        continue;
      }
      if (!full) return;
      scan.credit = Math.min(burst, scan.credit + Math.max(0, now - scan.lastRefill) / refillMs);
      scan.lastRefill = now;
      if (scan.credit >= 1) { scan.credit -= 1; return; }
      await pause(Math.ceil((1 - scan.credit) * refillMs), signal);
    }
  }

  async function get<T>(url: URL): Promise<T>;
  async function get<T>(url: URL, full: true): Promise<T | null>;
  async function get<T>(url: URL, full = false): Promise<T | null> {
    for (let attempt = 0; ; attempt++) {
      await acquire(full);
      try {
        return await request<T>(url, accessToken, signal, full);
      } catch (error) {
        signal.throwIfAborted();
        if (!(error instanceof TransientError)) throw error;
        const delay = Math.max(error.retryAfter, 1000 * 2 ** attempt + Math.random() * 500);
        scan.cooldown = Math.max(scan.cooldown, Date.now() + delay);
        if (attempt >= 6 || delay > 120000) throw new MailboxError(error.message);
        report();
      }
    }
  }

  if (scan.account && scan.cooldown > Date.now()) report();
  const address = identify(await get<Profile>(new URL(profileUrl)), signal, scan, onStart);
  report();

  function nextPhase(phase: GmailScan["phase"]) {
    scan.phase = phase;
    scan.pageToken = "";
    scan.pageTokens.clear();
    scan.restarted = false;
    if (phase === "done") scan.seen.clear();
    report();
  }
  function resetPage() {
    // A stale token can follow a mailbox change or a long pause. Never call
    // a truncated scan complete. Keep the seen IDs on a traversal restart.
    if (scan.phase === "priority") { nextPhase("all"); return; }
    scan.pageToken = "";
    scan.pageTokens.clear();
    if (scan.restarted) {
      scan.restarted = false;
      throw new MailboxError("توقفت صفحات Gmail قبل اكتمال الفحص. استأنف الفحص للمحاولة من جديد.");
    }
    scan.restarted = true;
  }

  while (scan.phase !== "done") {
    const search = new URL(gmail + "/messages");
    if (scan.phase === "priority") search.searchParams.set("q", priorityQuery);
    search.searchParams.set("includeSpamTrash", "true");
    search.searchParams.set("maxResults", "500");
    search.searchParams.set("fields", "messages/id,nextPageToken");
    if (scan.pageToken) search.searchParams.set("pageToken", scan.pageToken);
    let page: Page;
    try { page = await get<Page>(search); }
    catch (error) {
      if (!(error instanceof InvalidPage)) throw error;
      resetPage();
      continue;
    }
    if (page.messages !== undefined && !Array.isArray(page.messages)) throw new MailboxError(invalidResponse);
    const ids = new Set<string>();
    for (const message of page.messages ?? []) {
      const id = message?.id;
      if (typeof id !== "string" || !/^[a-z0-9_-]+$/i.test(id)) throw new MailboxError(invalidResponse);
      if (!scan.seen.has(id)) ids.add(id);
    }
    const pending = [...ids];
    for (let start = 0; start < pending.length; start += 4) {
      const batch = await Promise.allSettled(pending.slice(start, start + 4).map(async id => {
        const mail = await get<GmailMessage>(new URL(gmail + "/messages/" + id + "?format=full&fields=id,internalDate,payload"), true);
        signal.throwIfAborted();
        const message = extract(mail, id, address);
        if (message) {
          if (options.readReceiptPdf) await enrichReceipt(message, mail!.payload, options, signal, url => get<Attachment>(url, true));
          signal.throwIfAborted();
          onMessage(message);
          scan.checked++;
        }
        else scan.skipped++;
        scan.seen.add(id);
        report();
      }));
      signal.throwIfAborted();
      for (const item of batch) if (item.status === "rejected") throw item.reason;
    }
    signal.throwIfAborted();
    const next = page.nextPageToken;
    if (next != null && typeof next !== "string") throw new MailboxError(invalidResponse);
    if (!next) nextPhase(scan.phase === "priority" ? "all" : "done");
    else if (scan.pageTokens.has(next)) resetPage();
    else { scan.pageTokens.add(next); scan.pageToken = next; }
  }
  return scan;
}

// Search lists cost 5 units for messages, 10 for threads with short snippets.
// Spend the remaining allowance on representative full receipts (60 each).
// The review list has its own time budget after Google grants access.
export const QUICK_SCAN_MS = 45_000;
const quickQuota = 5400;
type Threads = { threads?: { id: string; snippet?: string }[] };

async function concurrent<T>(items: T[], signal: AbortSignal, run: (item: T) => Promise<void>) {
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      signal.throwIfAborted();
      await run(items[cursor++]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, items.length) }, worker));
}

// Query only a sanitized product name and catalogue alias. Never send message
// text, sender addresses, prices or billing references back as search terms.
function followUpQueries(item: VerificationTarget) {
  const company = item.name === "ChatGPT" ? "OpenAI" : item.name === "Claude" ? "Anthropic" : "";
  const names = [item.name, item.serviceId?.replaceAll("-", " "), company]
    .map(n => n?.replace(/[^\p{L}\p{N} ]/gu, " ").trim().toLowerCase())
    .filter((n): n is string => !!n && n.length <= 60);
  if (!names.length) return [];
  const product = [...new Set(names)].map(n => '"' + n + '"').join(" ") +
    (item.priority === "pair" && /^[a-z0-9-]+$/i.test(item.name) ? " from:" + item.name.toLowerCase() : "");
  const months = item.cycle && ["quarterly", "halfyearly", "yearly"].includes(item.cycle) ? 13 : 2;
  const filter = "newer_than:" + months + "m -in:sent -in:drafts -in:spam -in:trash {" + product + "} ";
  return [
    filter + '{canceled cancelled cancellation "will not renew" "recurring billing is now off" "turned off recurring billing" "will not be billed again" "تم إصدار استرداد" "تم إيقاف الدفع التلقائي" "will end" "won\'t renew" expired "expires on" "renewal disabled" "renewal turned off" "auto renew off" "payment failed" "payment declined" refunded "refund issued" "تم إلغاء" "إلغاء اشتراكك" "لن يتم تجديد" "لن يتجدد" "إيقاف التجديد" "انتهى اشتراكك" "تعذر التجديد" "فشل الدفع" "تم استرداد"}',
    filter + '{renewed reactivated resubscribed "payment received" receipt "charged" "total paid" "payment successful" "invoice paid" "next billing date" "subscription confirmed" "your receipt" "amount paid" "تم تجديد" "تم خصم" "تم الدفع" "تم سداد" إيصال ايصال "إعادة تفعيل" "التجديد القادم" "تاريخ التجديد"}',
  ];
}

export async function scanGmailQuick(accessToken: string, signal: AbortSignal, options: ScanOptions) {
  signal.throwIfAborted();
  if (!accessToken) throw new MailboxError(noAccess);
  const { scan, onStart, onProgress, onMessage } = options;
  const start = Date.now();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const local = controller.signal;
  const deadline = setTimeout(cancel, QUICK_SCAN_MS);
  signal.addEventListener("abort", cancel, { once: true });
  let spent = 0, planned = 0, incomplete = false;
  const remaining = () => QUICK_SCAN_MS - (Date.now() - start);
  const report = () => {
    if (local.aborted) return;
    const { checked, skipped, account, total, phase } = scan;
    onProgress?.({ checked, skipped, account, total, phase, planned,
      quick: scan.quick === "read" ? "read" : "search", elapsedMs: Date.now() - start, waitUntil: 0 });
  };

  // No failed request or retry can exceed the shared per-pass allowance.
  async function read<T>(url: URL, cost: number, optional = false): Promise<T | null> {
    local.throwIfAborted();
    // A suspended tab may wake up before its timeout callback runs.
    // Stop the pass here instead of counting unsent requests as failed reads.
    if (remaining() <= 0) { cancel(); local.throwIfAborted(); }
    if (spent + cost > quickQuota) { incomplete = true; return null; }
    spent += cost;
    try {
      const data = await request<T>(url, accessToken, local, optional, Math.min(6000, remaining()));
      local.throwIfAborted();
      return data;
    } catch (error) {
      local.throwIfAborted();
      if (!(error instanceof MailboxError) || !scan.account || error.message === noAccess) throw error;
      if (error instanceof TransientError && error.message === busy) {
        scan.cooldown = Math.max(scan.cooldown, Date.now() + Math.max(error.retryAfter, 1500));
        throw new MailboxError(busy);
      }
      // A single bad or empty search response must not discard other
      // independent searches. Snippets are an optional ranking aid.
      if (!url.pathname.endsWith("/threads")) incomplete = true;
      return null;
    }
  }

  try {
    const profile = await read<Profile>(new URL(profileUrl), 5);
    if (!profile) throw new MailboxError(networkError);
    const address = identify(profile, local, scan, onStart);
    scan.quick = "search";
    report();
    const pools = gmailSearches.map(() => [] as string[]);
    const threadIds = new Map<string, string>();
    const previews = new Map<string, string>();
    const jobs = gmailSearches.flatMap(({query, snippets}, index) => {
      const messages = { query, index, threads: false };
      return snippets ? [messages, { query, index, threads: true }] : [messages];
    });
    let completed = 0;
    await concurrent(jobs, local, async ({ query, index, threads }) => {
      // Reserve most of the time for reading actual receipts, even on a slow connection.
      if (Date.now() - start > 10_000) { incomplete = true; return; }
      const url = new URL(gmail + (threads ? "/threads" : "/messages"));
      url.searchParams.set("q", query);
      url.searchParams.set("includeSpamTrash", "false");
      url.searchParams.set("maxResults", "500");
      if (threads) {
        url.searchParams.set("fields", "threads(id,snippet),resultSizeEstimate");
        const page = await read<Threads>(url, 10);
        if (Array.isArray(page?.threads)) {
          for (const thread of page.threads) {
            if (thread && typeof thread.snippet === "string" && typeof thread.id === "string") {
              previews.set(thread.id, thread.snippet.slice(0, 512));
            }
          }
        }
        return;
      }
      url.searchParams.set("fields", "messages(id,threadId),resultSizeEstimate");
      const page = await read<Page>(url, 5);
      if (!page || (page.messages != null && !Array.isArray(page.messages))) { incomplete = true; return; }
      scan.searches = ++completed;
      for (const message of page.messages ?? []) {
        const id = message?.id;
        if (typeof id !== "string" || !/^[a-z0-9_-]+$/i.test(id) || scan.seen.has(id)) continue;
        pools[index]!.push(id);
        if (message.threadId) threadIds.set(id, message.threadId);
      }
      report();
    });
    if (!completed) throw new MailboxError(networkError);
    const snippets = new Map<string, string>();
    for (const [id, thread] of threadIds) {
      const snippet = previews.get(thread);
      if (snippet) snippets.set(id, snippet);
    }
    const ranked = rankGmailCandidates(pools, snippets);
    // Keep snippets out of the parser, checkpoint and user-visible suggestions.
    snippets.clear();
    previews.clear();
    threadIds.clear();
    const ids = new Set(ranked);
    scan.candidates = ids.size;
    // Reserve a share of the same time and quota budget for the newest
    // cancellation and renewal notices of the likely services in this mailbox.
    const capacity = () => Math.max(0, Math.floor((quickQuota - spent) / 60));
    const initial = ranked.slice(0, Math.min(capacity(), options.verificationTargets || options.readReceiptPdf ? 62 : Infinity));
    planned = Math.min(ids.size, capacity());
    scan.quick = "read";
    report();
    let queued = initial.length;
    async function review(id: string) {
      queued--;
      const url = new URL(gmail + "/messages/" + id + "?format=full&fields=id,internalDate,payload");
      const mail = await read<GmailMessage>(url, 60, true);
      local.throwIfAborted();
      const message = extract(mail, id, address);
      if (message) {
        // Reserve quota for every message already in the queue. An optional
        // receipt counts as an additional read inside the same time budget.
        if (options.readReceiptPdf && remaining() > 9500 && capacity() > queued) {
          await enrichReceipt(message, mail!.payload, options, local, url => read<Attachment>(url, 60, true));
          local.throwIfAborted();
        }
        onMessage(message);
        scan.checked++;
        scan.seen.add(id);
      } else scan.skipped++;
      report();
    }
    await concurrent(initial, local, review);
    const targets = options.verificationTargets?.() ?? [];
    // Prioritize the first stop per service over repeated reads from a
    // noisy merchant. An isolated receipt needs both a stop check and a pair.
    const priorityQueries = targets.slice(0, 16).flatMap(target =>
      followUpQueries(target).map((query, index) => ({
        query, rank: index === 0 && target.priority !== "other" ? 0
          : index === 1 && target.priority === "pair" ? 1 : 2,
      })));
    const queries = [...new Set(priorityQueries.sort((a, b) => a.rank - b.rank).map(entry => entry.query))];
    const checks = queries.map(() => [] as string[]);
    await concurrent(queries.map((query, i) => ({query, i})), local, async ({query, i}) => {
      if (remaining() < 1500) { incomplete = true; return; }
      const url = new URL(gmail + "/messages");
      url.search = new URLSearchParams({q:query, includeSpamTrash:"false", maxResults:"5",
        fields:"messages/id,resultSizeEstimate"}).toString();
      const page = await read<Page>(url, 5);
      if (!page || (page.messages != null && !Array.isArray(page.messages))) { incomplete = true; return; }
      scan.searches++;
      for (const match of page.messages ?? []) {
        const id = match?.id;
        if (typeof id !== "string" || !/^[a-z0-9_-]+$/i.test(id)) continue;
        ids.add(id);
        if (!scan.seen.has(id)) checks[i]!.push(id);
      }
    });
    // Check a status change for each service before fetching duplicate receipts.
    const priority = [0,1,2,3,4].flatMap(i => checks.map(pool => pool[i]).filter((id): id is string => !!id));
    const attempted = new Set(initial);
    const finalIds = [...new Set([...priority, ...ranked])].filter(id => !attempted.has(id)).slice(0, capacity());
    scan.candidates = ids.size;
    planned = initial.length + finalIds.length;
    queued = finalIds.length;
    report();
    await concurrent(finalIds, local, review);
    scan.quick = incomplete ? "partial" : "ready";
  } catch (error) {
    scan.quick = "partial";
    signal.throwIfAborted();
    if (!local.aborted) throw error;
    if (!scan.account) throw new MailboxError(networkError);
  } finally {
    cancel();
    clearTimeout(deadline);
    signal.removeEventListener("abort", cancel);
    // A user can opt straight into a deeper pass. Do not spend the same
    // minute's quota twice. Refresh only the spare credit when needed.
    if (spent > 0) {
      const spare = Math.max(0, Math.floor((5550 - spent) / 60));
      const refillsPerMinute = 60_000 / refillMs;
      scan.credit = Math.min(burst, Math.max(0, spare - refillsPerMinute));
      scan.lastRefill = Date.now() + Math.max(0, 60_000 - spare * refillMs);
      scan.cooldown = Math.max(scan.cooldown, scan.lastRefill);
    }
  }
  return scan;
}
