import { activeFirst, alternativesOf, fromReady, matchCommitment, readyList } from "./commitments";
import { merchantKey, type DailyCat } from "./daily";
import { WALLET_CATS, type HoldingsReply, type WalletChoice } from "./my-wallet";
import { operatorOf, talkOf } from "./negotiate";
import type { Recurring } from "./statement";
import { commitName, commitmentsFrom } from "./statement-commitments";
import { ALTS, MOBILE_BRANDS, MOBILE_PLANS, NEEDS, SERVICES, TYPICAL_NEED, altRows, monthOfPlan, serviceTips, wholeRiyals } from "./subs-catalog";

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
 *  - The phone's line: the published plan that covers the internet his line needs for the least (see `lineBack`).
 *  - The gym: the year's price of the very membership he pays by the month.
 *
 * What is left out is what would change his life: a plan under his own (lower quality, fewer screens), a line with
 * less internet than he needs, another gym, fewer visits. A subscription or a gym counts only when it carries the
 * company's name and is one of its published prices; anything looser would be a guess at what he subscribes to.
 * Every part is whole riyals, never rounded up, so the parts the page lists add up to the figure it shows. The total
 * is a most, and the page says «لغاية».
 *
 * 30 Nov 2026 (the owner, of the figure being «تقريباً على البطاقات بس»: «لازم يحط… القدرة على التوفير
 * بالالتزامات»): a phone company's bill counts whatever its amount. A bill that is none of its company's published
 * prices added nothing by the rule above, while «التزاماتي» has a saving to show for such a line as soon as it knows
 * what the line needs. The figure now carries that same saving.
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

/**
 * A phone company's bill among his repeating payments, and what it could cost less.
 *
 * His statement names the company and the amount, and nothing of the plan. So the saving is the one «التزاماتي»
 * gives such a line (lib/negotiate.ts, `sure`): the published plan that covers the internet his line needs for the
 * least, at his own company or at another, set against what he pays. It is worked out on the very commitment the
 * sheet will add, so the two pages show one figure.
 *
 * What his line needs is his to say: the sheet asks on the bill's own row, and one tap answers. Until he does, the
 * figure starts from a typical use, the way a price comparison does when it does not know the customer's: what the
 * regulator publishes as a person's use a month (TYPICAL_USE). One case starts lower: his bill is, to the riyal, one
 * of his company's published plans, and that plan gives less than the typical use; he does not need more than he
 * has. The row says which internet the saving was worked out on, and the figure's own line says it too.
 *
 * Minutes are not weighed: a statement says nothing of what he uses of them, and «التزاماتي» shows each plan's
 * minutes before he moves to it.
 */
export interface LineBack {
  /** The row's key. */
  key: string;
  /** The phone company the bill is paid to. */
  brand: string;
  /** The internet the saving is worked out on, a month; null: without limit. */
  needGb: number | null;
  /** He picked it himself; false: it is where the figure starts from. */
  his: boolean;
  /** The published plan that covers it for the least, and whole riyals a year it keeps him; null when none is under his bill. */
  to: { name: string; yearly: number } | null;
}

/** The phone company a repeating row is a bill of, by the name «التزاماتي» will keep it under; null when it is none. */
export const lineBrand = (r: Recurring): string | null => (r.person || (r.kind !== "bill" && r.kind !== "sub") ? null : operatorOf({ name: commitName(r) }));

/** The internet a line's saving starts from, while he has not said his own (see LineBack). */
export function startNeed(r: Recurring): number {
  const brand = lineBrand(r);
  const own = brand && r.every === "month" && !r.varies ? MOBILE_PLANS.filter((p) => p.brand === brand && Math.abs(p.price - r.amount) <= 1) : [];
  const gb = own.length === 1 ? own[0]!.dataGb : null;
  const pick = gb == null ? null : (NEEDS.find((n) => n.gb != null && n.gb >= gb)?.gb ?? null);
  return pick != null && pick < TYPICAL_NEED ? pick : TYPICAL_NEED;
}

const backFor = (r: Recurring, needGb: number | null, today: string): LineBack["to"] => {
  // The commitment as the sheet adds it: the same name, amount and need «التزاماتي» will work its own figure on.
  const [c] = commitmentsFrom([{ ...r, needGb }], [], today);
  const plan = c ? talkOf(c, [c], today) : null;
  const best = plan?.kind === "mobile" ? plan.levers.flatMap((l) => (l.move ? [l.move] : [])).sort((a, b) => b.yearly - a.yearly)[0] : undefined;
  const yearly = wholeRiyals(best?.yearly ?? 0);
  return best && yearly >= 1 ? { name: best.name, yearly } : null;
};

/** The dearest published plan, by the month. */
const DEAREST = Math.max(...MOBILE_PLANS.map(monthOfPlan));

/**
 * One row as a phone line: null when it is no phone company's bill, and null when nothing can be said of it:
 *  - no published plan is under it even for the least internet he could pick (a top-up, a small bill);
 *  - it is above every published plan: more than one line's plan is in it (a device, several lines, a home line), and
 *    the saving on a line cannot be told from the rest. A phone bought from the company in a one-month statement would
 *    otherwise read as a bill of thousands a month, and its «saving» as tens of thousands a year.
 */
export function lineBack(r: Recurring, today: string): LineBack | null {
  const brand = lineBrand(r);
  if (!brand) return null;
  if (r.amount / MONTHS_OF[r.every] > DEAREST + 1) return null;
  const least = Math.min(...NEEDS.flatMap((n) => (n.gb == null ? [] : [n.gb])));
  if (!backFor(r, least, today)) return null;
  const his = r.needGb === null || typeof r.needGb === "number";
  const needGb = his ? (r.needGb as number | null) : startNeed(r);
  return { key: r.key, brand, needGb, his, to: backFor(r, needGb, today) };
}

/** The phone lines among his repeating payments. */
export const linesBack = (rows: Recurring[], today: string): LineBack[] => rows.flatMap((r) => lineBack(r, today) ?? []);

/** A need as the page words it. */
export const needAr = (gb: number | null): string => NEEDS.find((n) => n.gb === gb)?.label ?? `${gb} جيجا`;

/**
 * The commitments' part of the figure: the subscriptions' ways, and each line that has a published plan under it.
 * A line's way names whose bill it is, the internet it was worked out on, and the plan: two lines may lead to one plan.
 */
export function commitsBack(subs: SubsBack, lines: LineBack[]): SubsBack {
  const brandAr = (id: string): string => MOBILE_BRANDS.find((b) => b.id === id)?.nameAr ?? id;
  const ways = [...subs.ways, ...lines.flatMap((l) => (l.to ? [{ key: `m:${l.key}`, titleAr: `خط ${brandAr(l.brand)} (${needAr(l.needGb)}): ${l.to.name}`, yearly: l.to.yearly }] : []))];
  return { yearly: ways.reduce((t, w) => t + w.yearly, 0), count: ways.length, ways };
}

/**
 * What he would keep a year on the subscriptions and the gym among the payments that repeat, with nothing taken
 * from him (see the top of this file). A phone line is not here: `linesBack`.
 */
export function subsBack(recurring: Recurring[], today: string): SubsBack {
  const ready = readyList().filter((p) => !p.from);
  const monthlyOnes = recurring.filter((r) => !r.person && !r.varies && r.every === "month");
  const ways: Way[] = [];
  const add = (key: string, titleAr: string, yearly: number) => {
    if (wholeRiyals(yearly) >= 1) ways.push({ key, titleAr, yearly: wholeRiyals(yearly) });
  };

  // Subscriptions: the plan he is on, by the company's name and its published price to the half riyal.
  const picked: Record<string, string> = {};
  // A payment through a store, whose plan he confirmed himself (lib/statement-via.ts).
  for (const r of monthlyOnes) if (r.what && "service" in r.what && r.what.plan && !picked[r.what.service]) picked[r.what.service] = r.what.plan;
  for (const r of monthlyOnes) {
    if (r.what) continue;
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

/**
 * The commitments' part of the figure as «الاشتراكات» and «لوحتي» will count it once these rows are kept (7 Dec 2026, a
 * team member, on the first screen saying one sum and «لوحتي» another: «نخلي رحلة العميل سهله وبسيطه واحترافية»).
 * The rows are the ones that go on with him (ticked, each with what he said of it), made into commitments the same
 * way, and counted the same way as lib/negotiate.ts canSaveOf: a cheaper alternative's saving, or with none the price
 * a talk stands on. One sum, whichever screen he reads it on.
 */
export function keptBack(rows: Recurring[], today: string): SubsBack {
  const items = commitmentsFrom(rows, [], today);
  const ways: Way[] = activeFirst(items).flatMap((c) => {
    const best = alternativesOf(c, items, today).find((a) => a.yearly != null && a.yearly >= 1);
    const yearly = wholeRiyals(best?.yearly ?? talkOf(c, items, today)?.sure ?? 0);
    return yearly >= 1 ? [{ key: `k:${c.id}`, titleAr: best ? `${c.name}: ${best.titleAr}` : `${c.name}: سعر أقل بالتفاوض`, yearly }] : [];
  });
  return { yearly: ways.reduce((t, w) => t + w.yearly, 0), count: ways.length, ways };
}
