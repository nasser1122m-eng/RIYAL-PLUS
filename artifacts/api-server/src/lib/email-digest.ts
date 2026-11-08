import type { CreditCard, Offer } from "@workspace/api-zod";
import type { DigestCardFacts } from "@workspace/db";
import { isCashbackOnly, topCashbackRate } from "./market-snapshot";

/**
 * «عروضك هذا الأسبوع»: pure digest builder and email renderer.
 * Only real, active offers on the user's own saved cards; nothing invented,
 * no urgency beyond the published end date; an empty week sends nothing.
 */

export const DAY_MS = 86_400_000;
export const ENDING_SOON_DAYS = 7;
export const MAX_NEW_OFFERS = 8;

// ------------------------------------------------------------------ weeks

const RIYADH_OFFSET_MS = 3 * 3_600_000;

/** ISO week of the Riyadh calendar date, e.g. "2026-W43". */
export function weekKeyRiyadh(now: Date): string {
  const d = new Date(now.getTime() + RIYADH_OFFSET_MS);
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const weekday = date.getUTCDay() || 7; // Monday = 1 … Sunday = 7
  date.setUTCDate(date.getUTCDate() + 4 - weekday); // Thursday decides the ISO year
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** The weekly send is due from Thursday 16:00 Riyadh time of the current ISO week. */
export const SEND_WEEKDAY = 4;
export const SEND_HOUR_RIYADH = 16;
export function dueAtForWeek(now: Date): Date {
  const d = new Date(now.getTime() + RIYADH_OFFSET_MS);
  const weekday = d.getUTCDay() || 7;
  const thursday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + (SEND_WEEKDAY - weekday), SEND_HOUR_RIYADH);
  return new Date(thursday - RIYADH_OFFSET_MS);
}
/** The next moment a weekly send becomes due (this week's if still ahead, else next week's). */
export function nextDueAt(now: Date): Date {
  const due = dueAtForWeek(now);
  return due > now ? due : new Date(due.getTime() + 7 * DAY_MS);
}

// ------------------------------------------------------------------ digest

export interface DigestOffer {
  id: number;
  titleAr: string;
  companyNameAr: string;
  valueAr: string | null;
  daysLeft: number | null;
  expiresAt: Date | null;
  /** Names of the user's own cards this offer works with. */
  cardNamesAr: string[];
}
export interface DigestFieldChange {
  key: keyof DigestCardFacts;
  labelAr: string;
  unit: "sar" | "percent";
  before: number | null;
  after: number | null;
}
export interface DigestCardChange {
  cardId: number;
  slug: string;
  nameAr: string;
  bankNameAr: string;
  fields: DigestFieldChange[];
}
export interface Digest {
  newOffers: DigestOffer[];
  /** New offers beyond the ones listed (the email links to the full list). */
  moreNewOffers: number;
  endingSoon: DigestOffer[];
  cardChanges: DigestCardChange[];
  /** Card facts to remember for next week's comparison. */
  cardFacts: Record<string, DigestCardFacts>;
  itemCount: number;
}

export interface DigestInput {
  now: Date;
  /** Start of the period this digest covers (end of the previous one). */
  since: Date;
  cards: CreditCard[];
  /** Active offers usable with at least one of the user's cards, with the names of those cards. */
  offersOnMyCards: { offer: Offer; cardNamesAr: string[] }[];
  /** Active offers the user saved in favourites. */
  savedOffers: Offer[];
  /** Card facts remembered when the previous digest was built; null on the first one. */
  previousFacts: Record<string, DigestCardFacts> | null;
}

const known = (n: number | null | undefined): number | null =>
  n != null && Number.isFinite(n) && n >= 0 ? n : null;

export function cardFacts(card: CreditCard): DigestCardFacts {
  return {
    annualFee: known(card.annualFee),
    foreignTxFee: known(card.foreignTxFee),
    // Only riyal cashback is tracked as a rate; miles and points cards have none.
    topCashbackRate: isCashbackOnly(card) ? topCashbackRate(card) : null,
    minSalary: known(card.minSalary),
  };
}

const FIELDS: { key: keyof DigestCardFacts; labelAr: string; unit: "sar" | "percent" }[] = [
  { key: "annualFee", labelAr: "الرسوم السنوية", unit: "sar" },
  { key: "foreignTxFee", labelAr: "رسوم المشتريات الدولية", unit: "percent" },
  { key: "topCashbackRate", labelAr: "أعلى نسبة كاش باك منشورة", unit: "percent" },
  { key: "minSalary", labelAr: "الحد الأدنى للراتب", unit: "sar" },
];

/** When an offer became available: its start date if later than when it was added. */
function availableFrom(offer: Offer): Date {
  const starts = offer.startsAt ? new Date(offer.startsAt) : null;
  return starts && starts > offer.createdAt ? starts : offer.createdAt;
}

/** Whole days from `now` to the offer's end date (UTC calendar days, like the catalogue); null = no end date. */
export function daysLeftAt(expiresAt: Date | string | null | undefined, now: Date): number | null {
  if (!expiresAt) return null;
  const d = new Date(expiresAt);
  const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((end - today) / DAY_MS);
}

function toDigestOffer(offer: Offer, cardNamesAr: string[], now: Date): DigestOffer {
  return {
    id: offer.id,
    titleAr: offer.titleAr,
    companyNameAr: offer.company.nameAr,
    valueAr: offer.discountValueAr?.trim() || (offer.discountType === "percent" && offer.discountPercent != null ? `خصم ${offer.discountPercent}%` : null),
    daysLeft: daysLeftAt(offer.expiresAt, now),
    expiresAt: offer.expiresAt ? new Date(offer.expiresAt) : null,
    cardNamesAr,
  };
}

export function buildDigest(input: DigestInput): Digest {
  const { now, since, cards, offersOnMyCards, savedOffers, previousFacts } = input;
  // Days are counted from the digest's own clock, not from when the catalogue was loaded.
  const left = (o: Offer) => daysLeftAt(o.expiresAt, now);
  const live = (o: Offer) => o.status === "active" && (left(o) ?? 0) >= 0;

  const endingSoon = savedOffers
    .filter((o) => live(o) && left(o) != null && left(o)! < ENDING_SOON_DAYS)
    .sort((a, b) => (left(a)! - left(b)!) || a.id - b.id)
    .map((o) => toDigestOffer(o, offersOnMyCards.find((x) => x.offer.id === o.id)?.cardNamesAr ?? [], now));
  const endingIds = new Set(endingSoon.map((o) => o.id));

  const fresh = offersOnMyCards
    .filter(({ offer }) => live(offer) && !endingIds.has(offer.id))
    .filter(({ offer }) => {
      const from = availableFrom(offer);
      return from > since && from <= now;
    })
    .sort((a, b) => availableFrom(b.offer).getTime() - availableFrom(a.offer).getTime() || a.offer.id - b.offer.id);
  const newOffers = fresh.slice(0, MAX_NEW_OFFERS).map(({ offer, cardNamesAr }) => toDigestOffer(offer, cardNamesAr, now));

  const facts: Record<string, DigestCardFacts> = {};
  const cardChanges: DigestCardChange[] = [];
  for (const card of cards) {
    const current = cardFacts(card);
    facts[String(card.id)] = current;
    const before = previousFacts?.[String(card.id)];
    if (!before) continue; // first digest, or a card saved since: nothing to compare with
    const fields = FIELDS.flatMap((f) => {
      // Facts added to the comparison later are absent from older snapshots: unknown, not a change.
      if (!(f.key in before)) return [];
      const a = before[f.key] ?? null;
      const b = current[f.key];
      return a === b ? [] : [{ key: f.key, labelAr: f.labelAr, unit: f.unit, before: a, after: b }];
    });
    if (fields.length) {
      cardChanges.push({ cardId: card.id, slug: card.slug, nameAr: card.nameAr, bankNameAr: card.bank.nameAr, fields });
    }
  }

  return {
    newOffers,
    moreNewOffers: Math.max(0, fresh.length - newOffers.length),
    endingSoon,
    cardChanges,
    cardFacts: facts,
    itemCount: fresh.length + endingSoon.length + cardChanges.length,
  };
}

// ------------------------------------------------------------------ Arabic wording

/** Arabic counted noun: 1 «عرض جديد», 2 «عرضان جديدان», 3–10 «3 عروض جديدة», 11+ «11 عرضاً جديداً». */
export function countedAr(n: number, forms: readonly [string, string, string, string]): string {
  if (n === 1) return forms[0];
  if (n === 2) return forms[1];
  return `${n} ${n <= 10 ? forms[2] : forms[3]}`;
}
const NEW_OFFERS = ["عرض جديد", "عرضان جديدان", "عروض جديدة", "عرضاً جديداً"] as const;
const ENDING = ["عرض محفوظ ينتهي خلال 7 أيام", "عرضان محفوظان ينتهيان خلال 7 أيام", "عروض محفوظة تنتهي خلال 7 أيام", "عرضاً محفوظاً تنتهي خلال 7 أيام"] as const;
const CHANGED = ["تغيير في بطاقة من بطاقاتك", "تغييران في بطاقاتك", "تغييرات في بطاقاتك", "تغييراً في بطاقاتك"] as const;

/** Factual subject: counts only, never urgency the offers don't state. */
export function digestSubject(d: Digest): string {
  const parts: string[] = [];
  const newCount = d.newOffers.length + d.moreNewOffers;
  if (newCount) parts.push(`${countedAr(newCount, NEW_OFFERS)} على بطاقاتك`);
  if (d.endingSoon.length) parts.push(countedAr(d.endingSoon.length, ENDING));
  if (d.cardChanges.length) parts.push(countedAr(d.cardChanges.length, CHANGED));
  return parts.length ? `عروضك هذا الأسبوع: ${parts.join("، و")}` : "عروضك هذا الأسبوع";
}

// ------------------------------------------------------------------ rendering

const BRAND = {
  green: "#0c6a4c",
  greenDark: "#0b3b2d",
  mint: "#e9f5ee",
  ink: "#15302a",
  inkMuted: "#56675f",
  line: "#dde6e0",
  canvas: "#fbfcfa",
};
const FONT = "Tahoma, 'Segoe UI', Arial, sans-serif";

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Links back to the site carry UTM tags so visits from the email can be counted. */
export function trackedUrl(siteUrl: string, path: string, content: string, weekKey: string): string {
  const url = new URL(path, siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`);
  url.searchParams.set("utm_source", "weekly_email");
  url.searchParams.set("utm_medium", "email");
  url.searchParams.set("utm_campaign", `weekly_digest_${weekKey}`);
  url.searchParams.set("utm_content", content);
  return url.toString();
}

const LRI = "\u2066";
const PDI = "\u2069";
function figure(value: number | null, unit: "sar" | "percent"): string {
  if (value == null) return "غير معلن";
  if (unit === "sar") return `${LRI}${Math.round(value).toLocaleString("en-US")}${PDI} ر.س`;
  return `${LRI}${Math.round(value * 1000) / 1000}%${PDI}`;
}
function endsAr(o: DigestOffer): string | null {
  if (o.daysLeft == null) return null;
  if (o.daysLeft === 0) return "ينتهي اليوم";
  if (o.daysLeft === 1) return "ينتهي غداً";
  if (o.daysLeft === 2) return "ينتهي خلال يومين";
  return `ينتهي خلال ${o.daysLeft} ${o.daysLeft <= 10 ? "أيام" : "يوماً"}`;
}

export interface RenderInput {
  digest: Digest;
  displayName: string;
  siteUrl: string;
  unsubscribeUrl: string;
  weekKey: string;
}
export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function renderDigestEmail({ digest, displayName, siteUrl, unsubscribeUrl, weekKey }: RenderInput): RenderedEmail {
  const subject = digestSubject(digest);
  const link = (path: string, content: string) => trackedUrl(siteUrl, path, content, weekKey);
  const greeting = displayName.trim() ? `مرحباً ${displayName.trim()}،` : "مرحباً،";

  const offerRow = (o: DigestOffer, content: string) => {
    const meta = [o.valueAr, endsAr(o), o.cardNamesAr.length ? `مع ${o.cardNamesAr.join("، ")}` : null].filter(Boolean) as string[];
    return `<tr><td style="padding:14px 0;border-bottom:1px solid ${BRAND.line};">
<a href="${escapeHtml(link(`offers/${o.id}`, content))}" style="color:${BRAND.green};font-weight:bold;font-size:16px;text-decoration:none;">${escapeHtml(o.titleAr)}</a>
<div style="color:${BRAND.ink};font-size:14px;margin-top:4px;">${escapeHtml(o.companyNameAr)}</div>
${meta.length ? `<div style="color:${BRAND.inkMuted};font-size:13px;margin-top:4px;">${meta.map(escapeHtml).join(" · ")}</div>` : ""}
</td></tr>`;
  };
  const section = (title: string, rows: string, footer = "") =>
    `<tr><td style="padding:24px 24px 8px;"><h2 style="margin:0 0 4px;font-size:18px;color:${BRAND.ink};">${escapeHtml(title)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rows}</table>${footer}</td></tr>`;

  const blocks: string[] = [];
  const textBlocks: string[] = [];
  if (digest.newOffers.length) {
    const more = digest.moreNewOffers
      ? `<p style="margin:12px 0 0;font-size:14px;"><a href="${escapeHtml(link("account/offers", "more_new_offers"))}" style="color:${BRAND.green};">و${escapeHtml(countedAr(digest.moreNewOffers, NEW_OFFERS))} أخرى في صفحة عروضي</a></p>`
      : "";
    blocks.push(section("عروض جديدة على بطاقاتك", digest.newOffers.map((o) => offerRow(o, "new_offer")).join(""), more));
    textBlocks.push(["عروض جديدة على بطاقاتك:", ...digest.newOffers.map((o) => `- ${o.titleAr} — ${o.companyNameAr}${o.valueAr ? ` (${o.valueAr})` : ""}\n  ${link(`offers/${o.id}`, "new_offer")}`),
      ...(digest.moreNewOffers ? [`و${countedAr(digest.moreNewOffers, NEW_OFFERS)} أخرى: ${link("account/offers", "more_new_offers")}`] : [])].join("\n"));
  }
  if (digest.endingSoon.length) {
    blocks.push(section("عروض حفظتها تنتهي خلال 7 أيام", digest.endingSoon.map((o) => offerRow(o, "ending_soon")).join("")));
    textBlocks.push(["عروض حفظتها تنتهي خلال 7 أيام:", ...digest.endingSoon.map((o) => `- ${o.titleAr} — ${o.companyNameAr} (${endsAr(o) ?? ""})\n  ${link(`offers/${o.id}`, "ending_soon")}`)].join("\n"));
  }
  if (digest.cardChanges.length) {
    const rows = digest.cardChanges.map((c) => `<tr><td style="padding:14px 0;border-bottom:1px solid ${BRAND.line};">
<a href="${escapeHtml(link(`cards/${c.slug}`, "card_change"))}" style="color:${BRAND.green};font-weight:bold;font-size:16px;text-decoration:none;">${escapeHtml(c.nameAr)}</a>
<div style="color:${BRAND.inkMuted};font-size:13px;margin-top:2px;">${escapeHtml(c.bankNameAr)}</div>
${c.fields.map((f) => `<div style="color:${BRAND.ink};font-size:14px;margin-top:4px;">${escapeHtml(f.labelAr)}: كانت ${escapeHtml(figure(f.before, f.unit))}، وأصبحت ${escapeHtml(figure(f.after, f.unit))}</div>`).join("")}
</td></tr>`).join("");
    blocks.push(section("تغييرات في بطاقاتك", rows));
    textBlocks.push(["تغييرات في بطاقاتك:", ...digest.cardChanges.map((c) => `- ${c.nameAr} (${c.bankNameAr})\n${c.fields.map((f) => `  ${f.labelAr}: كانت ${figure(f.before, f.unit)}، وأصبحت ${figure(f.after, f.unit)}`).join("\n")}\n  ${link(`cards/${c.slug}`, "card_change")}`)].join("\n"));
  }
  if (!blocks.length) {
    blocks.push(`<tr><td style="padding:24px;color:${BRAND.inkMuted};font-size:15px;">لا جديد على بطاقاتك هذا الأسبوع.</td></tr>`);
  }

  const settingsUrl = link("account/settings", "settings");
  const html = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${BRAND.canvas};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="rtl" style="background:${BRAND.canvas};font-family:${FONT};direction:rtl;text-align:right;">
<tr><td align="center" style="padding:16px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${BRAND.line};border-radius:8px;border-collapse:separate;">
<tr><td style="background:${BRAND.green};padding:18px 24px;border-radius:8px 8px 0 0;">
<a href="${escapeHtml(link("", "header"))}" style="color:#ffffff;font-size:20px;font-weight:bold;text-decoration:none;">ريال بلس</a>
<div style="color:${BRAND.mint};font-size:14px;margin-top:4px;">عروضك هذا الأسبوع</div>
</td></tr>
<tr><td style="padding:20px 24px 0;color:${BRAND.ink};font-size:15px;line-height:1.7;">${escapeHtml(greeting)} هذا ما تغيّر على بطاقاتك المحفوظة منذ رسالتنا السابقة.</td></tr>
${blocks.join("\n")}
<tr><td style="padding:20px 24px;color:${BRAND.inkMuted};font-size:12px;line-height:1.7;border-top:1px solid ${BRAND.line};">
العروض والشروط كما نشرتها الجهات المصدرة وسُجلت في ريال بلس؛ تحقق من التفاصيل لدى الجهة قبل الاستخدام.<br>
وصلتك هذه الرسالة لأنك طلبت ملخص عروض بطاقاتك الأسبوعي. <a href="${escapeHtml(unsubscribeUrl)}" style="color:${BRAND.green};">إلغاء الاشتراك بضغطة واحدة</a> · <a href="${escapeHtml(settingsUrl)}" style="color:${BRAND.green};">الإعدادات</a>
</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    `${greeting} هذا ما تغيّر على بطاقاتك المحفوظة منذ رسالتنا السابقة.`,
    ...(textBlocks.length ? textBlocks : ["لا جديد على بطاقاتك هذا الأسبوع."]),
    "العروض والشروط كما نشرتها الجهات المصدرة؛ تحقق من التفاصيل لدى الجهة قبل الاستخدام.",
    `إلغاء الاشتراك: ${unsubscribeUrl}`,
  ].join("\n\n");
  return { subject, html, text };
}
