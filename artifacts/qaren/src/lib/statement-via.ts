import { merchantKey } from "./daily";
import { noteSaved } from "./saved-sync";
import type { RecurEvery, Recurring, What } from "./statement";
import { SERVICE_WORDS } from "./statement-commitments";
import { SERVICES } from "./subs-catalog";

/**
 * A payment taken by a store on another company's behalf (30 Nov 2026, the owner, of her own statement: «أنا مشتركة
 * في ثلاث أشياء مختلفة بآبل، مثل كلاود وكانفا وشات جي بي تي… نعرف وش هي الالتزامات هذه»). A statement names the store
 * («APPLE.COM/BILL») and never the subscription, so «التزاماتي» kept a row called «آبل» and had no cheaper plan to
 * show for it.
 *
 * He is asked what it is, and the asking is one tap where it can be: the catalogue's plans that cost exactly the
 * amount, to the halala, are offered first («يشبه Canva Pro»). They are offered, never taken: one price may be two
 * companies', and a store may charge its own price for a plan. What he answers is remembered, by the store and the
 * amount, in this browser and in his account, so the next statement asks nothing for the same payment.
 */
export type Biller = "apple" | "google";
export const BILLER_AR: Record<Biller, string> = { apple: "آبل", google: "قوقل بلاي" };

/** The store a repeating payment was paid through, when its row names the store and no company we know; null otherwise. */
export function billerOf(r: Pick<Recurring, "name" | "label" | "person" | "kind" | "move">): Biller | null {
  if (r.person || r.move || (r.kind !== "sub" && r.kind !== "bill")) return null;
  const key = ` ${merchantKey(r.name)} `;
  // The row names the subscription itself («GOOGLE YOUTUBE PREMIUM»): nothing to ask.
  if (Object.values(SERVICE_WORDS).some((words) => words.some((w) => key.includes(` ${w} `)))) return null;
  if (/ (?:apple com|itunes) /.test(key) || key === " apple " || key === " apple bill " || key === " apple services ") return "apple";
  if (/^ google(?: play| payments?| services| commerce)?(?: apps?)? $/.test(key) || key.startsWith(" google play ")) return "google";
  return null;
}

export interface Guess {
  service: string;
  plan: string;
  /** «Canva Pro». */
  titleAr: string;
  /** How often that price is paid: a plan's price for a year paid at once is offered too. */
  every: RecurEvery;
}

const cents = (n: number): number => Math.round(n * 100);
/** What each store sells itself, offered first; and what is never paid through it. */
const OWN: Record<Biller, string[]> = { apple: ["icloud", "apple-music"], google: ["google-one", "youtube"] };
const NEVER: Record<Biller, string[]> = { apple: ["ps-plus", "xbox"], google: ["icloud", "apple-music", "ps-plus", "xbox"] };

/**
 * The catalogue's plans whose published price is this amount to the halala: the store's own first, four at most.
 * A name is kept as the catalogue writes it: «iCloud+» carries a mark after its plus, which keeps the plus in its
 * place in a right-to-left line.
 */
export function guessesFor(amount: number, biller: Biller): Guess[] {
  const out: Guess[] = [];
  for (const s of SERVICES) {
    if (NEVER[biller].includes(s.id)) continue;
    for (const p of s.plans) {
      // «from 29»: where a price starts is no plan's price.
      if (p.from) continue;
      if (cents(p.price) === cents(amount)) out.push({ service: s.id, plan: p.id, titleAr: `${s.nameAr} ${p.name}`, every: "month" });
      else if (p.yearly != null && cents(p.yearly) === cents(amount)) out.push({ service: s.id, plan: p.id, titleAr: `${s.nameAr} ${p.name} (سنوي)`, every: "year" });
    }
  }
  return out.sort((a, b) => Number(OWN[biller].includes(b.service)) - Number(OWN[biller].includes(a.service))).slice(0, 4);
}

/** A name that ends in «+» is drawn with the «+» on its wrong side in a right-to-left line: a mark after it keeps it in place. */
export const shown = (name: string): string => (/[+]$/.test(name) ? `${name}\u200e` : name);

/** A name he typed, as it is kept: one line, forty letters, nothing but letters, digits and the few marks a name uses. */
export const cleanName = (raw: string): string =>
  raw
    .replace(/[^\p{L}\p{N}\s.&'’+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);

/** What he said a payment is, as the page words it; null when it says nothing usable. */
export function whatAr(what: What | undefined): string | null {
  if (!what) return null;
  if ("name" in what) return cleanName(what.name) || null;
  const s = SERVICES.find((x) => x.id === what.service);
  if (!s) return null;
  const p = what.plan ? s.plans.find((x) => x.id === what.plan) : undefined;
  return `${s.nameAr}${p ? ` ${p.name}` : ""}`;
}

/** A company he picked from the list, with the plan of it that costs exactly this amount, when there is one and only one. */
export function whatOf(service: string, amount: number): What {
  const s = SERVICES.find((x) => x.id === service);
  const fits = (s?.plans ?? []).filter((p) => !p.from && cents(p.price) === cents(amount));
  return fits.length === 1 ? { service, plan: fits[0]!.id } : { service };
}

// ------------------------------------------------------------------ what he answered before

/**
 * Kept in this browser, and copied into his account when he is signed in (lib/saved-sync.ts, the kind «via»), so
 * another device of his asks nothing either: `{ v: 1, items: { "<store>|<halalas>": what } }`. The store, the amount
 * and the subscription's name; nothing else of the row.
 */
const KEY = "rp-via-what";
const viaKey = (biller: Biller, amount: number): string => `${biller}|${cents(amount)}`;
const sound = (w: unknown): w is What => {
  if (typeof w !== "object" || w === null) return false;
  const r = w as Record<string, unknown>;
  if (typeof r.name === "string") return cleanName(r.name).length >= 2;
  return typeof r.service === "string" && SERVICES.some((s) => s.id === r.service && (r.plan === undefined || s.plans.some((p) => p.id === r.plan)));
};

/** Whatever was kept (here, or as the account sent it back), made safe: only answers that still say something. */
export function cleanVia(raw: unknown): Record<string, What> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const items = (raw as { items?: unknown }).items;
  if (typeof items !== "object" || items === null || Array.isArray(items)) return {};
  return Object.fromEntries(
    Object.entries(items as Record<string, unknown>)
      .filter((e): e is [string, What] => /^(?:apple|google)\|\d{1,9}$/.test(e[0]) && sound(e[1]))
      .map(([k, w]): [string, What] => [k, "name" in w ? { name: cleanName(w.name) } : w.plan ? { service: w.service, plan: w.plan } : { service: w.service }])
      .slice(-60),
  );
}

export function loadVia(): Record<string, What> {
  try {
    return cleanVia(JSON.parse(window.localStorage.getItem(KEY) ?? "{}"));
  } catch {
    return {};
  }
}

/** What he said before for a payment of this amount through this store. */
export const knownVia = (all: Record<string, What>, biller: Biller, amount: number): What | undefined => all[viaKey(biller, amount)];

/** Keeps his answer (or forgets it, with null). A real change is noted, so his account takes it too. */
export function saveVia(biller: Biller, amount: number, what: What | null): void {
  try {
    const all = loadVia();
    if (what && sound(what)) all[viaKey(biller, amount)] = what;
    else delete all[viaKey(biller, amount)];
    const text = JSON.stringify({ v: 1, items: cleanVia({ items: all }) });
    const changed = window.localStorage.getItem(KEY) !== text;
    window.localStorage.setItem(KEY, text);
    if (changed) noteSaved("via");
  } catch {
    // A browser that keeps nothing: he is asked again next time.
  }
}

/** The companies of the catalogue that can be paid through a store, for the list under «غيره». */
export const servicesVia = (biller: Biller): { id: string; nameAr: string }[] => SERVICES.filter((s) => !NEVER[biller].includes(s.id)).map((s) => ({ id: s.id, nameAr: s.nameAr }));

/**
 * Subscriptions people here pay through a store that the catalogue holds no price for: offered by name only, so
 * nothing is said of what they cost or of a cheaper plan.
 */
export const COMMON_VIA: string[] = ["Snapchat+", "X Premium", "Telegram Premium", "Duolingo", "LinkedIn Premium"];

// ------------------------------------------------------------------ a phone company's bill that carries more than the line

/**
 * What a phone company's bill carries besides the line (the owner, 30 Nov 2026: «اللي يدفعون فواتير الاشتراكات عن
 * طريق stc مثل OSN، بيطلع إن القيمة كلها كأنها دفع قيمة نت»). The statement shows one amount, and the saving on the
 * line was worked out on all of it: with a subscription or a device's instalment inside, it came out larger than it
 * is. He says what is inside and for how much; each becomes a commitment of its own, and the line keeps the rest.
 *
 * The amount he sees filled in for a subscription is the company's own published price for its cheapest plan: a
 * start he can change, since a phone company may sell it for another price.
 */
export interface Extra {
  id: string;
  /** His choice in the list: «s:osn» for a company of the catalogue, or one of the named kinds; empty until he picks. */
  pick: string;
  /** Riyals a month; 0 until he says. */
  amount: number;
}

export const EXTRA_PICKS: { pick: string; label: string }[] = [
  { pick: "", label: "اختر وش هو" },
  { pick: "s:osn", label: "OSN+\u200e" },
  { pick: "s:shahid", label: "شاهد" },
  { pick: "s:netflix", label: "Netflix" },
  { pick: "s:anghami", label: "أنغامي بلس" },
  { pick: "tv", label: "باقة تلفزيون" },
  { pick: "loan", label: "قسط جهاز" },
  { pick: "line", label: "خط أو شريحة ثانية" },
  { pick: "other", label: "شي ثاني" },
];

/** Where a subscription's amount starts: its company's cheapest published plan; 0 for anything else. */
const startOf = (pick: string): number => {
  const s = pick.startsWith("s:") ? SERVICES.find((x) => x.id === pick.slice(2)) : undefined;
  const prices = (s?.plans ?? []).filter((p) => !p.from).map((p) => p.price);
  return prices.length > 0 ? Math.min(...prices) : 0;
};

export const newExtra = (id: string): Extra => ({ id, pick: "", amount: 0 });

/** Another choice for the same line of the form: an amount he typed stays; one we filled in follows the choice. */
export function repick(x: Extra, pick: string): Extra {
  const ours = x.amount === 0 || cents(x.amount) === cents(startOf(x.pick));
  return { ...x, pick, amount: ours ? startOf(pick) : x.amount };
}

/** Riyals a month of what he named: only the lines that say what and how much. */
export const extrasSum = (extras: Extra[]): number => Math.round(extras.reduce((t, x) => t + (x.pick !== "" && x.amount > 0 ? x.amount : 0), 0) * 100) / 100;

/** Whether a bill is told apart: it is a monthly bill, and what he named is something, and less than the bill itself. */
export const splits = (row: Pick<Recurring, "amount" | "every">, extras: Extra[]): boolean => row.every === "month" && extrasSum(extras) > 0 && extrasSum(extras) < row.amount;

/** What he named, as rows of their own: the bill's day, and each one's own name. */
export function extraRows(row: Recurring, extras: Extra[]): Recurring[] {
  const out: Recurring[] = [];
  const whose = (row.label ?? row.name).trim().slice(0, 30);
  extras.forEach((x, i) => {
    if (x.pick === "" || !(x.amount > 0)) return;
    const base = { key: `${row.key} +${i + 1}`, amount: x.amount, times: row.times, day: row.day, ...(row.last ? { last: row.last } : {}), every: "month" as const, sure: true, ...(row.move ? { move: true } : {}) };
    if (x.pick.startsWith("s:")) {
      const s = SERVICES.find((y) => y.id === x.pick.slice(2));
      if (!s) return;
      out.push({ ...base, name: s.nameAr, kind: "sub", what: whatOf(s.id, x.amount) });
    } else if (x.pick === "loan") out.push({ ...base, name: "قسط جهاز", kind: "loan", what: { name: "قسط جهاز" } });
    else if (x.pick === "line") out.push({ ...base, name: `${whose} خط ثاني`, kind: "bill" });
    else if (x.pick === "tv") out.push({ ...base, name: "باقة تلفزيون", kind: "sub", what: { name: "باقة تلفزيون" } });
    else out.push({ ...base, name: `إضافة على فاتورة ${whose}`, kind: "sub", what: { name: `إضافة على فاتورة ${whose}` } });
  });
  return out;
}
