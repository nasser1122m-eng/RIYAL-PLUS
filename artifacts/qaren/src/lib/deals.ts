import { foldName } from "./my-wallet";
import type { DailyCat } from "./daily";

/**
 * «عروضي», a trial (26 Nov 2026, the owner's brief): before he pays he sees what comes back at a shop or an online
 * store, and after he pays he proves the purchase and his Riyal+ balance grows.
 *
 * It is a trial and the page says so on every screen: the balance and the «ريال+ إضافي» rates are for showing how it
 * would work, nothing here is money he can take out. So, by the brief's rules:
 *  - every shop and store that carries a «ريال+ إضافي» rate has a made-up name that says «تجريبي», and a made-up tax
 *    number that no real business can have (a real one starts with 3; these start with 9). No invented rate is ever
 *    put on a real shop's name;
 *  - bank offers and card rewards are the library's real data only (the engine and «المتاجر»), never set here;
 *  - no card number is asked and no card is tied to an offer;
 *  - an invoice's picture is not kept after it is read: only the seller's name, tax number, time and total;
 *  - where he is stays in the page: it is never kept and never sent.
 *
 * Until accounts open, the balance lives in this browser (DEALS_KEY). The rules against counting a purchase twice are
 * therefore this browser's own and can be wiped with its data: enough for a trial, not for real money.
 */

export type ShopCat = Extract<DailyCat, "dining" | "groceries" | "fuel" | "shopping" | "other">;

export interface DealShop {
  id: string;
  name: string;
  cat: ShopCat;
  lat: number;
  lng: number;
  /** «ريال+ إضافي», percent of what he pays. 0: none. */
  extraPct: number;
  /** A made-up tax number, on the shops with a rate. */
  vat: string | null;
}

export const RIYADH = { lat: 24.7136, lng: 46.6753 };

/** Twenty made-up shops around Riyadh, five of them with «ريال+ إضافي». The places are points on the map, not real addresses. */
export const DEMO_SHOPS: DealShop[] = [
  { id: "p-rest", name: "مطعم شريك (تجريبي)", cat: "dining", lat: 24.7116, lng: 46.6741, extraPct: 5, vat: "900000000000011" },
  { id: "p-cafe", name: "كافيه شريك (تجريبي)", cat: "dining", lat: 24.6949, lng: 46.6853, extraPct: 6, vat: "900000000000022" },
  { id: "p-groc", name: "بقالة شريكة (تجريبي)", cat: "groceries", lat: 24.7453, lng: 46.6582, extraPct: 3, vat: "900000000000033" },
  { id: "p-fuel", name: "محطة شريكة (تجريبي)", cat: "fuel", lat: 24.7742, lng: 46.7388, extraPct: 2, vat: "900000000000044" },
  { id: "p-wear", name: "محل ملابس شريك (تجريبي)", cat: "shopping", lat: 24.6988, lng: 46.7227, extraPct: 4, vat: "900000000000055" },
  { id: "d-rest2", name: "مطعم مشويات (تجريبي)", cat: "dining", lat: 24.7311, lng: 46.6402, extraPct: 0, vat: null },
  { id: "d-rest3", name: "مطعم فطور (تجريبي)", cat: "dining", lat: 24.6612, lng: 46.7104, extraPct: 0, vat: null },
  { id: "d-rest4", name: "برجر (تجريبي)", cat: "dining", lat: 24.8011, lng: 46.6466, extraPct: 0, vat: null },
  { id: "d-cafe2", name: "قهوة مختصة (تجريبي)", cat: "dining", lat: 24.7583, lng: 46.6229, extraPct: 0, vat: null },
  { id: "d-groc2", name: "سوبرماركت (تجريبي)", cat: "groceries", lat: 24.7204, lng: 46.7449, extraPct: 0, vat: null },
  { id: "d-groc3", name: "تموينات الحي (تجريبي)", cat: "groceries", lat: 24.6427, lng: 46.6719, extraPct: 0, vat: null },
  { id: "d-groc4", name: "هايبر (تجريبي)", cat: "groceries", lat: 24.7895, lng: 46.6903, extraPct: 0, vat: null },
  { id: "d-fuel2", name: "محطة وقود (تجريبي)", cat: "fuel", lat: 24.6803, lng: 46.6318, extraPct: 0, vat: null },
  { id: "d-fuel3", name: "محطة الطريق (تجريبي)", cat: "fuel", lat: 24.7397, lng: 46.7811, extraPct: 0, vat: null },
  { id: "d-wear2", name: "أحذية (تجريبي)", cat: "shopping", lat: 24.7668, lng: 46.6634, extraPct: 0, vat: null },
  { id: "d-elec", name: "إلكترونيات (تجريبي)", cat: "shopping", lat: 24.7052, lng: 46.6129, extraPct: 0, vat: null },
  { id: "d-perf", name: "عطور (تجريبي)", cat: "shopping", lat: 24.6731, lng: 46.7515, extraPct: 0, vat: null },
  { id: "d-pharm", name: "صيدلية (تجريبي)", cat: "other", lat: 24.7279, lng: 46.7023, extraPct: 0, vat: null },
  { id: "d-wash", name: "مغسلة ملابس (تجريبي)", cat: "other", lat: 24.6904, lng: 46.6567, extraPct: 0, vat: null },
  { id: "d-barber", name: "حلاق (تجريبي)", cat: "other", lat: 24.7521, lng: 46.7165, extraPct: 0, vat: null },
];

export interface DemoStore {
  id: string;
  name: string;
  kindAr: string;
  extraPct: number;
}

/** Five made-up online stores with «ريال+ إضافي». They have no site: «محاكاة شراء» stands in for a purchase. */
export const DEMO_STORES: DemoStore[] = [
  { id: "o-all", name: "متجر شريك (تجريبي)", kindAr: "كل شي", extraPct: 4 },
  { id: "o-wear", name: "متجر أزياء (تجريبي)", kindAr: "أزياء", extraPct: 6 },
  { id: "o-elec", name: "متجر إلكترونيات (تجريبي)", kindAr: "إلكترونيات", extraPct: 2 },
  { id: "o-food", name: "تطبيق توصيل (تجريبي)", kindAr: "توصيل", extraPct: 5 },
  { id: "o-trip", name: "حجوزات (تجريبي)", kindAr: "سفر", extraPct: 3 },
];

const round2 = (n: number): number => Math.round(n * 100) / 100;

// ------------------------------------------------------------------ what comes back at a shop

export interface BankOffer {
  /** Percent off, and the most it takes off in riyals (null: no ceiling). */
  pct: number;
  cap: number | null;
}

export interface DealParts {
  /** The bank's offer: its percent of the bill, never past its ceiling. */
  offer: number;
  /** What he pays after it. The card's reward and «ريال+ إضافي» are counted on this. */
  rest: number;
  reward: number;
  extra: number;
  total: number;
}

export const offerOn = (amount: number, offer: BankOffer | null): number => (offer ? round2(Math.min((amount * offer.pct) / 100, offer.cap ?? Infinity)) : 0);

/**
 * The brief's arithmetic for one card at one shop. Its own example: a bill of 400, a bank offer of 15% up to 50, a
 * card that returns 2%, «ريال+ إضافي» 5% → 50, then 7, then 17.5: 74.5 in all.
 */
export function dealParts(amount: number, offer: BankOffer | null, rewardPct: number, extraPct: number): DealParts {
  const off = offerOn(amount, offer);
  const rest = round2(amount - off);
  const reward = round2((rest * rewardPct) / 100);
  const extra = round2((rest * extraPct) / 100);
  return { offer: off, rest, reward, extra, total: round2(off + reward + extra) };
}

/** The same, with the card's reward as the engine gave it for the amount after the offer. */
export function dealWith(amount: number, offer: BankOffer | null, rewardSar: number, extraPct: number): DealParts {
  const off = offerOn(amount, offer);
  const rest = round2(amount - off);
  const extra = round2((rest * extraPct) / 100);
  return { offer: off, rest, reward: round2(rewardSar), extra, total: round2(off + rewardSar + extra) };
}

/** What comes back on 100 riyals, for the mark on the map: «5%». */
export const per100Ar = (sar: number): string => `${Number.isInteger(sar) ? sar : sar.toFixed(1)}%`;

// ------------------------------------------------------------------ the map's arithmetic

/** Kilometres between two points (the earth as a sphere: fine across a city). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const distanceAr = (km: number): string => (km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} متر` : `${km < 10 ? km.toFixed(1) : Math.round(km)} كم`);

export const TILE = 256;
/** A point's place on the world's picture at a zoom, in pixels (the web maps' Mercator). */
export function worldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
}
export function latLngAt(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = TILE * 2 ** zoom;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  return { lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng: (x / scale) * 360 - 180 };
}

// ------------------------------------------------------------------ an invoice's code

export interface InvoiceFields {
  sellerName: string;
  vatNumber: string | null;
  /** The time on the invoice, ISO; null when it could not be read. */
  issuedAt: string | null;
  total: number;
}

/**
 * A tax invoice's code as ZATCA lays it out: base64 of tag–length–value fields (1 seller · 2 tax number · 3 time ·
 * 4 total with VAT · 5 VAT). Reading it is lib/receipt-qr.ts; this writes one, for the admin's test button and the
 * tests, so the whole round can be tried without a real purchase.
 */
export function encodeInvoiceCode(f: { sellerName: string; vatNumber: string; issuedAt: string; total: number }): string {
  const enc = new TextEncoder();
  const vatAmount = round2((f.total * 15) / 115);
  const parts = [f.sellerName, f.vatNumber, f.issuedAt, f.total.toFixed(2), vatAmount.toFixed(2)].map((v) => enc.encode(v));
  const bytes: number[] = [];
  parts.forEach((p, i) => bytes.push(i + 1, p.length, ...p));
  return btoa(String.fromCharCode(...bytes));
}

// ------------------------------------------------------------------ the balance

export interface DealEntry {
  id: string;
  /** Riyals added to the balance. */
  sar: number;
  /** The shop or the store. */
  place: string;
  /** When he bought (the invoice's time), or when it was added: «2026-11-26T13:05». */
  at: string;
  /** The day it was added here, Riyadh's. */
  addedOn: string;
  state: "confirmed" | "pending";
  source: "invoice" | "bank" | "online";
  /** Not from a shop with a rate: the trial's flat 1% on any valid invoice. Shown as «تجريبي». */
  trial: boolean;
  /** The bill's total. */
  total: number;
  /** An invoice: tax number + time + total. Never counted twice. */
  key: string;
}

export interface DealsState {
  v: 1;
  entries: DealEntry[];
  /** Stores whose «اشترِ من هنا» he pressed. */
  visits: string[];
}

export const DEALS_KEY = "rp-deals";
export const emptyDeals = (): DealsState => ({ v: 1, entries: [], visits: [] });

export function cleanDeals(raw: unknown): DealsState {
  const out = emptyDeals();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.visits)) out.visits = [...new Set(r.visits.filter((v): v is string => typeof v === "string" && v.length <= 60))].slice(0, 100);
  if (Array.isArray(r.entries)) {
    const seen = new Set<string>();
    for (const e of r.entries.slice(-500)) {
      if (!e || typeof e !== "object") continue;
      const x = e as Record<string, unknown>;
      if (typeof x.id !== "string" || seen.has(x.id) || typeof x.sar !== "number" || !(x.sar >= 0) || x.sar > 100_000 || typeof x.place !== "string") continue;
      if (typeof x.at !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x.at) || typeof x.addedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.addedOn)) continue;
      seen.add(x.id);
      out.entries.push({
        id: x.id,
        sar: round2(x.sar),
        place: x.place.slice(0, 80),
        at: x.at,
        addedOn: x.addedOn,
        state: x.state === "pending" ? "pending" : "confirmed",
        source: x.source === "bank" || x.source === "online" ? x.source : "invoice",
        trial: x.trial === true,
        total: typeof x.total === "number" && x.total > 0 ? round2(x.total) : 0,
        key: typeof x.key === "string" ? x.key.slice(0, 160) : "",
      });
    }
  }
  return out;
}

export function loadDeals(): DealsState {
  try {
    const text = window.localStorage.getItem(DEALS_KEY);
    return text ? cleanDeals(JSON.parse(text)) : emptyDeals();
  } catch {
    return emptyDeals();
  }
}

export function saveDeals(state: DealsState): boolean {
  try {
    window.localStorage.setItem(DEALS_KEY, JSON.stringify(cleanDeals(state)));
    return true;
  } catch {
    return false;
  }
}

export const balanceOf = (s: DealsState): { confirmed: number; pending: number } => ({
  confirmed: round2(s.entries.filter((e) => e.state === "confirmed").reduce((t, e) => t + e.sar, 0)),
  pending: round2(s.entries.filter((e) => e.state === "pending").reduce((t, e) => t + e.sar, 0)),
});

const newId = (): string => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// ------------------------------------------------------------------ proving a purchase

export const INVOICE_MAX_AGE_DAYS = 14;
export const INVOICES_A_DAY = 5;
export const ANY_INVOICE_PCT = 1;

/** A seller as a partner shop: by the tax number first, then by the name. */
export function partnerOf(f: Pick<InvoiceFields, "sellerName" | "vatNumber">): DealShop | null {
  const partners = DEMO_SHOPS.filter((s) => s.extraPct > 0);
  const byVat = f.vatNumber ? partners.find((s) => s.vat === f.vatNumber) : undefined;
  if (byVat) return byVat;
  const name = foldName(f.sellerName).replace(/\s+/g, " ").trim();
  return name ? (partners.find((s) => foldName(s.name) === name) ?? null) : null;
}

const dayMs = 86_400_000;
const dayOf = (iso: string): string => iso.slice(0, 10);
const sameBill = (e: DealEntry, day: string, total: number): boolean => dayOf(e.at) === day && Math.abs(e.total - total) < 0.005;

export type Verdict = { ok: true; state: DealsState; entry: DealEntry; partner: DealShop | null } | { ok: false; reason: "seen" | "old" | "limit"; messageAr: string };

/**
 * An invoice he proved (its code, or its picture read and confirmed). The brief's rules against counting twice:
 * one invoice once (tax number + time + total); none older than 14 days; five a day at most; and an invoice and a
 * bank message for the same purchase (the same day and the same total) are one.
 * A partner shop adds its rate of the total; any other valid invoice adds the trial's 1%, marked «تجريبي».
 * `now` is Riyadh's date and time, «2026-11-26T13:05».
 */
export function acceptInvoice(state: DealsState, f: InvoiceFields, now: string): Verdict {
  const at = f.issuedAt && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(f.issuedAt) ? f.issuedAt.slice(0, 16) : now;
  const key = `${f.vatNumber ?? foldName(f.sellerName)}|${f.issuedAt ? at : ""}|${f.total.toFixed(2)}`;
  if (state.entries.some((e) => (e.source === "invoice" && e.key === key) || (e.source === "bank" && sameBill(e, dayOf(at), f.total)))) {
    return { ok: false, reason: "seen", messageAr: "هذه الفاتورة محسوبة من قبل." };
  }
  if ((Date.parse(`${dayOf(now)}T00:00:00Z`) - Date.parse(`${dayOf(at)}T00:00:00Z`)) / dayMs > INVOICE_MAX_AGE_DAYS) {
    return { ok: false, reason: "old", messageAr: `الفاتورة أقدم من ${INVOICE_MAX_AGE_DAYS} يوم، وما نقبلها.` };
  }
  if (state.entries.filter((e) => e.source === "invoice" && e.addedOn === dayOf(now)).length >= INVOICES_A_DAY) {
    return { ok: false, reason: "limit", messageAr: `وصلت حد اليوم: ${INVOICES_A_DAY} فواتير. جرّب بكرة.` };
  }
  const partner = partnerOf(f);
  const entry: DealEntry = {
    id: newId(),
    sar: round2((f.total * (partner ? partner.extraPct : ANY_INVOICE_PCT)) / 100),
    place: partner ? partner.name : f.sellerName.slice(0, 80),
    at,
    addedOn: dayOf(now),
    state: "confirmed",
    source: "invoice",
    trial: !partner,
    total: round2(f.total),
    key,
  };
  return { ok: true, state: { ...state, entries: [...state.entries, entry] }, entry, partner };
}

/**
 * A bank message pasted in «صرفي اليومي» whose store is a partner shop counts as proof, once: not when an invoice or
 * another message for the same day and total is already counted. Null when it is not a partner's or is counted.
 */
export function acceptBankProof(state: DealsState, merchant: string, amount: number, at: string, now: string): { state: DealsState; entry: DealEntry } | null {
  const partner = partnerOf({ sellerName: merchant, vatNumber: null });
  if (!partner || !(amount > 0)) return null;
  if (state.entries.some((e) => (e.source === "invoice" || e.source === "bank") && sameBill(e, dayOf(at), amount))) return null;
  const entry: DealEntry = { id: newId(), sar: round2((amount * partner.extraPct) / 100), place: partner.name, at, addedOn: dayOf(now), state: "confirmed", source: "bank", trial: false, total: round2(amount), key: `bank|${dayOf(at)}|${amount.toFixed(2)}` };
  return { state: { ...state, entries: [...state.entries, entry] }, entry };
}

/** «محاكاة شراء», the trial's stand-in for a purchase a commission network would report: pending until confirmed. */
export function simulatePurchase(state: DealsState, store: DemoStore, amount: number, now: string): { state: DealsState; entry: DealEntry } {
  const entry: DealEntry = { id: newId(), sar: round2((amount * store.extraPct) / 100), place: store.name, at: now, addedOn: dayOf(now), state: "pending", source: "online", trial: false, total: round2(amount), key: "" };
  return { state: { ...state, entries: [...state.entries, entry] }, entry };
}

export const confirmEntry = (state: DealsState, id: string): DealsState => ({ ...state, entries: state.entries.map((e) => (e.id === id ? { ...e, state: "confirmed" } : e)) });
