import { fromReady, matchCommitment, readyList } from "./commitments";
import { merchantKey, type DailyCat } from "./daily";
import { WALLET_CATS, type HoldingsReply, type WalletChoice } from "./my-wallet";
import type { Recurring } from "./statement";
import { ALTS, MOBILE_BRANDS, MOBILE_PLANS, SERVICES, altRows, serviceTips, type MobilePlan } from "./subs-catalog";

/**
 * After his statement is read: what he could keep each month and each year with his life as it is, and the
 * subscription beside it (the owner, 29 Nov 2026: «300 a month, 3600 a year, with no change in your life style… the
 * calculations as big as possible: what can be saved by cards, what can be saved by subscriptions, etc.»).
 *
 * As big as it truly is, and no bigger. Every part is an answer the site already gives somewhere, added up:
 *
 *  - Cards: the wallet engine's own answer for his spending (/api/advisor/holdings, «اللي يرجع لي أكثر بالريال»,
 *    after the cards' yearly fees), on his purchases and on the subscriptions a card pays for.
 *  - Subscriptions: the company's own yearly price for the plan he is on, or its cheaper plan that carries the
 *    same product, or a music app his YouTube Premium already includes.
 *  - The phone's line: another published plan with the same internet or more and no fewer minutes, for less.
 *  - The gym: the year's price of the very membership he pays by the month.
 *
 * What is left out is what would change his life: a plan under his own (lower quality, fewer screens), a line with
 * less internet or fewer minutes, another gym, fewer visits. A payment counts only when it carries the company's
 * name and is one of its published prices; anything looser would be a guess at what he subscribes to. Every part is
 * whole riyals, never rounded up, so the parts the page lists add up to the figure it shows. The total is a most,
 * and the page says «لغاية».
 */

/** Riyals a month for the subscription: the owner's figure. One place, so a new price is one change. */
export const PLUS_PRICE = 15;

const MONTHS_OF = { month: 1, quarter: 3, half: 6, year: 12 } as const;

/**
 * What the engine is asked about, a month by kind: his purchases, and with them the subscriptions and bills a card
 * pays for (a statement's sums leave those out, as commitments; a card returns on them like on any purchase).
 * Never a transfer or a SADAD payment: no card is in those.
 */
export function cardsMonthly(monthly: Record<DailyCat, number>, recurring: Recurring[]): Record<DailyCat, number> {
  const out = { ...monthly };
  for (const r of recurring) {
    // One still among the sums (a service charged by use, a payment seen once that is his to judge) is there already.
    if (r.person || r.move || r.counted || (r.kind !== "sub" && r.kind !== "bill")) continue;
    // A subscription we know is bought on a site or in an app; any other repeating purchase is of no named kind.
    const kind: DailyCat = r.kind === "sub" && r.sure ? "online" : "other";
    out[kind] = (out[kind] ?? 0) + r.amount / MONTHS_OF[r.every];
  }
  for (const key of Object.keys(out) as DailyCat[]) out[key] = Math.round(out[key] ?? 0);
  return out;
}

/** The same, as the engine takes it: the named kinds, and the month's total (lib/statement-apply.ts, walletSpend). */
export function spendForCards(monthly: Record<DailyCat, number>, recurring: Recurring[]): Pick<WalletChoice, "total" | "amounts"> {
  const all = cardsMonthly(monthly, recurring);
  const amounts: WalletChoice["amounts"] = {};
  for (const { key } of WALLET_CATS) if (all[key] > 0) amounts[key] = all[key];
  return { total: Object.values(all).reduce((t, v) => t + v, 0), amounts };
}

export interface CardsBack {
  /** Riyals a year, after the cards' fees; never rounded up. */
  yearly: number;
  /** He holds cards: the figure is what the suggested wallet returns over what his own return on this spending. */
  over: boolean;
}

/** What the suggested wallet returns on his spending: over his own cards when he holds some, from nothing when he holds none. */
export function cardsBack(reply: Pick<HoldingsReply, "suggested"> | null | undefined, held: number): CardsBack | null {
  const s = reply?.suggested;
  if (!s) return null;
  const yearly = Math.floor(held > 0 ? (s.gap ?? 0) : s.net);
  return yearly >= 1 ? { yearly, over: held > 0 } : null;
}

/** One way to keep money, as the page lists it under «ورّني كيف»: what to do, and whole riyals a year. */
export interface Way {
  key: string;
  titleAr: string;
  yearly: number;
}

export interface SubsBack {
  /** Whole riyals a year: the ways added up. */
  yearly: number;
  /** How many of his payments have a way to cost less with nothing taken from him. */
  count: number;
  ways: Way[];
}

const tier = (planName: string): string => planName.split("·")[0].trim();
const digits = (s: string): number => Number(s.replace(/[^\d]/g, ""));

/**
 * Does the other plan give him every minute his own does? The companies word minutes in their own terms: «بلا حدود»
 * keeps anything; a plain count («1,000 دقيقة», to every network) keeps a count no bigger than it, whether his is
 * to every network or inside his company's only; minutes tied to the other company's network, or anything set
 * against a «بلا حدود» of his, are not taken as kept.
 */
export function minutesKept(mine: string, other: string): boolean {
  const a = mine.trim();
  const b = other.trim();
  if (b === "بلا حدود") return true;
  const all = /^([\d,]+) دقيقة$/.exec(b);
  const his = /^([\d,]+) دقيقة(?: داخل الشبكة)?$/.exec(a);
  return !!all && !!his && digits(all[1]) >= digits(his[1]);
}

/** Companies whose page prices a plan by thirty days, not by the month (lib/subs-catalog.ts, at their plans): a year of it is 365 days of that. */
const BY_THIRTY_DAYS = new Set(["salam"]);
const yearOfPlan = (p: MobilePlan): number => p.price * (BY_THIRTY_DAYS.has(p.brand) ? 365 / 30 : 12);

/** The cheapest published line that takes nothing from him: his internet or more, his minutes or more, and less in a year. */
export function sameLineForLess(now: MobilePlan): { plan: MobilePlan; yearly: number } | null {
  const covers = (p: MobilePlan) => (now.dataGb == null ? p.dataGb == null : p.dataGb == null || p.dataGb >= now.dataGb);
  const plan = MOBILE_PLANS.filter((p) => p.id !== now.id && covers(p) && minutesKept(now.minutesAr, p.minutesAr) && now.price * 12 - yearOfPlan(p) >= 1).sort((x, y) => yearOfPlan(x) - yearOfPlan(y))[0];
  return plan ? { plan, yearly: now.price * 12 - yearOfPlan(plan) } : null;
}

/** What he would keep a year on the payments that repeat, with nothing taken from him (see the top of this file). */
export function subsBack(recurring: Recurring[], today: string): SubsBack {
  const ready = readyList().filter((p) => !p.from);
  const monthlyOnes = recurring.filter((r) => !r.person && !r.varies && r.every === "month");
  const ways: Way[] = [];
  const add = (key: string, titleAr: string, yearly: number) => {
    if (Math.floor(yearly) >= 1) ways.push({ key, titleAr, yearly: Math.floor(yearly) });
  };

  // Subscriptions: the plan he is on, by the company's name and its published price to the half riyal.
  const picked: Record<string, string> = {};
  for (const r of monthlyOnes) {
    const plans = ready.filter((p) => p.ref.type === "service" && Math.abs(p.price - r.amount) <= 0.5).map(fromReady);
    const hit = matchCommitment(plans, r.name, r.amount) ?? (r.label ? matchCommitment(plans, r.label, r.amount) : null);
    if (hit?.ref?.type === "service" && !picked[hit.ref.service]) picked[hit.ref.service] = hit.ref.plan;
  }
  for (const tip of serviceTips(picked)) {
    const s = SERVICES.find((x) => x.id === tip.service);
    const now = s?.plans.find((p) => p.id === picked[tip.service]);
    if (!s || !now || tip.yearly == null) continue;
    const byYear = now.yearly != null && now.price * 12 - now.yearly >= 1;
    const swap = now.swap ? s.plans.find((p) => p.id === now.swap!.to) : undefined;
    const covered = tip.titleAr.includes("يغنيك عنه");
    // The plan under his own takes something from him (the company says what), so it is not counted here.
    if (!covered && !byYear && !(swap && swap.price < now.price)) continue;
    add(`s:${tip.service}`, tip.titleAr, tip.yearly);
  }

  // The phone's line: one of the company's plans to the riyal, and a published line that takes nothing from him.
  for (const r of monthlyOnes) {
    const plans = ready.filter((p) => p.ref.type === "mobile" && Math.abs(p.price - r.amount) <= 1).map(fromReady);
    const hit = matchCommitment(plans, r.name, r.amount) ?? (r.label ? matchCommitment(plans, r.label, r.amount) : null);
    const now = hit?.ref?.type === "mobile" ? MOBILE_PLANS.find((p) => p.id === (hit.ref as { plan: string }).plan) : undefined;
    const less = now ? sameLineForLess(now) : null;
    if (!less) continue;
    add(`m:${r.key}`, `خط الجوال: ${MOBILE_BRANDS.find((b) => b.id === less.plan.brand)?.nameAr ?? less.plan.brand} ${less.plan.name}`, less.yearly);
  }

  // The gym: the membership he pays by the month, at its own year's price.
  for (const r of monthlyOnes) {
    const key = ` ${merchantKey(r.name)} `;
    for (const gym of ALTS.filter((a) => a.bill === "gym")) {
      const names = [gym.nameAr, gym.tile ?? "", gym.id.replace(/-/g, " ")].map(merchantKey).filter((n) => n.length >= 3);
      if (!names.some((n) => key.includes(` ${n} `))) continue;
      const mine = gym.plans.find((p) => p.per === "month" && Math.abs(p.price - r.amount) <= 0.5);
      const byYear = mine ? gym.plans.find((p) => p.per === "year" && tier(p.nameAr) === tier(mine.nameAr)) : undefined;
      const row = byYear ? altRows("gym", r.amount, today).find((x) => x.alt.id === gym.id && x.plan.id === byYear.id) : undefined;
      if (!row?.saves || row.saves < 1) continue;
      add(`g:${r.key}`, `${gym.nameAr}: ${byYear!.nameAr}`, row.saves);
      break;
    }
  }
  return { yearly: ways.reduce((t, w) => t + w.yearly, 0), count: ways.length, ways };
}

/** What the page calls the cards' part in its list of ways. */
export const CARDS_WAY_AR = "بطاقات نقترحها لصرفك";

export interface Pitch {
  /** Riyals a month and a year he could keep; the month is the year over twelve, never rounded up. */
  monthly: number;
  yearly: number;
  /** The two parts, riyals a year. */
  cards: number;
  subs: number;
  over: boolean;
  /** Every way, the cards first; their riyals add up to `yearly`. */
  ways: Way[];
}

/** The whole of it; null when it comes to under a riyal a month. */
export function pitchOf(cards: CardsBack | null, subs: Pick<SubsBack, "yearly" | "ways">): Pitch | null {
  const yearly = (cards?.yearly ?? 0) + subs.yearly;
  const monthly = Math.floor(yearly / 12);
  if (monthly < 1) return null;
  const ways = [...(cards ? [{ key: "cards", titleAr: CARDS_WAY_AR, yearly: cards.yearly }] : []), ...subs.ways];
  return { monthly, yearly, cards: cards?.yearly ?? 0, subs: subs.yearly, over: cards?.over === true, ways };
}

/**
 * The offer is made only where it pays him: what he could keep each month is at least twice what the subscription
 * costs. Under that, he is shown the figure and asked for nothing.
 */
export const worthOffering = (monthlyBack: number): boolean => monthlyBack >= PLUS_PRICE * 2;

/**
 * Why there is no figure after a reading (30 Nov 2026: the owner's own account statement came to under a riyal a
 * month, the figure was left out as it always was, and to him the sentence had simply «not come out»). The page
 * now says which it is, in the figure's place:
 *  - "error": the engine was asked and did not answer, and the repeating payments alone give no figure;
 *  - "none": everything answered, and what could be kept comes to under a riyal a month.
 * No figure is ever made up to fill the place.
 */
export type NoPitch = "error" | "none";
export const noPitchWhy = (asked: boolean, engine: "idle" | "loading" | "done" | "error"): NoPitch => (asked && engine === "error" ? "error" : "none");
