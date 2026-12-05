/**
 * «محفظتي» — what the cards a visitor already holds return together.
 *
 * Different from Rayyan's wallet (wallet.ts), which picks up to three cards to apply for. Here the cards
 * are given, any number of them, and every one of them costs its annual fee whether it is used or not.
 * Each kind of spending goes to the card that makes the whole wallet return the most, with the same
 * `cardRewards` the single-card answer uses, so cashback caps count. Welcome offers do not count for the cards
 * in the visitor's pocket: they are for a new applicant.
 *
 * Yardstick: rewards in a normal year, minus every card's annual fee, minus foreign-currency fees on the
 * spend abroad, in riyals. Miles and points count at the low end of their value. A card the calculator
 * cannot price (no rewards model, or points whose bank does not publish their value) carries its fee and
 * no rewards, and is named as such.
 *
 * 29 Nov 2026 (the owner: «the Cards engine is not accurate, it is not calculating the welcoming points»). A card
 * the wallet would have him newly apply for is another matter: he is the new applicant. Its welcome offer is
 * worked out on the spend the wallet puts on that card (`cardRewards`, tier by tier: a tier counts only when that
 * spend reaches its condition in time), said beside the yearly figures and never inside them, and it decides
 * between wallets that are sound in a normal year (see bestAdditions).
 */
import { spendFloor, type ScorableCard, type SpendCategory } from "../scoring";
import { MILE_VALUE_HIGH_SAR, pointsProgramFor, pointsValue } from "./programs";
import { CATEGORY_AR, cardRewards, monthlyByCategory, type AdvisorSpend, type CardRewards, type RewardKind } from "./rewards";
import { subSpend } from "./wallet";

export interface HeldLine {
  category: SpendCategory;
  categoryAr: string;
  monthly: number;
  cardId: number;
  /** What a riyal of this spending returns on that card, in percent; null when it cannot be told apart
   *  (the card is not priced, or a monthly cap is shared between its kinds of spending). */
  ratePct: number | null;
}

export interface HeldResult {
  cardId: number;
  categories: SpendCategory[];
  categoriesAr: string[];
  monthlySpend: number;
  kind: RewardKind | null;
  /** What the card earns at all (cash, miles or points), whether or not anything is paid with it here. */
  cardKind: RewardKind | null;
  unitAr: string | null;
  /** Units earned in a year on the spend this card carries (riyals for cash). */
  yearlyUnits: number;
  /** Rewards a year, SAR, before the fee; 0 when the card carries nothing or cannot be priced. */
  rewardsSar: number;
  /** The same rewards at the top of their value (miles: business class; points: the better redemption); null when there is no range. */
  rewardsSarHigh: number | null;
  /** What each end of the range is: «سياحي» / «درجة أعمال», «كاش» / «قسائم». */
  lowAr: string | null;
  highAr: string | null;
  /** Annual fee counted, in whole riyals; 0 when the bank does not publish it (see feeKnown). */
  fee: number;
  feeKnown: boolean;
  /** Foreign-currency fees on the spend abroad this card carries, a year; 0 when not published (see fxKnown). */
  fxCost: number;
  fxKnown: boolean;
  /** Rewards minus fee minus foreign-currency fees. */
  net: number;
  /** What the whole wallet would lose in a year without this card; negative when it costs more than it adds. */
  adds: number;
  /** False when the card carries spend whose rewards cannot be put in riyals. */
  priced: boolean;
  /** False when the calculator has no way to price this card's rewards at all. */
  canPrice: boolean;
  /** Only for a card he would newly apply for, when the spend this wallet puts on it reaches its welcome offer: what
   *  that offer brings once, in its first year. Null for a card he holds, and when nothing of the offer is reached. */
  welcome: HeldWelcome | null;
  /** The month's spend on the card from which the bank's cashback tiers start to pay, when it sets such a floor
   *  (SAB: 2,000; Riyad Bank: 2,500; SAIB: 3,000; SNB: 500); null otherwise. Under it the card returns nothing on
   *  its tiered categories, so the page says so beside the card. */
  floorSar: number | null;
}

export interface HeldWelcome {
  /** The bank's line, verbatim. */
  textAr: string;
  /** Miles or points counted (0 for an offer in riyals only), and their name. */
  units: number;
  unitAr: string | null;
  /** Riyals of welcome cashback (or of the partner's credit) counted. */
  cashSar: number;
  /** All of it in riyals, the units at the low end of their value. */
  sar: number;
}

export interface KindTotal {
  kind: RewardKind;
  unitAr: string;
  /** Units a year (riyals for cash). */
  units: number;
  /** Worth in riyals at the low end of the unit's value. */
  sar: number;
  /** Worth at the top of the range, when every card of this kind has one. */
  sarHigh: number | null;
  lowAr: string | null;
  highAr: string | null;
  cards: number;
}

export interface Holdings {
  /** A normal year, SAR. */
  net: number;
  rewards: number;
  fees: number;
  fxCost: number;
  /** Annual fees of the cards nothing is paid with: what the visitor pays for cards at rest. */
  idleFees: number;
  cards: HeldResult[];
  /** Which card to pay with for each kind of spending, biggest spend first. */
  guide: HeldLine[];
  /** What the wallet earns of each kind — riyals of cashback, miles, points — and what each is worth in riyals. */
  byKind: KindTotal[];
  /** True when miles or points are part of the figure (counted at their low value). */
  lowEstimate: boolean;
  /** What the welcome offers of its new cards bring once, in riyals, on top of `net`; 0 for a wallet of his own cards. */
  welcomeSar: number;
}

/**
 * For choosing only: a card whose bank does not publish its foreign-currency fee is treated as charging
 * this much, so spend abroad goes to a card whose fee is known whenever the visitor holds one. The
 * figure is never shown and never enters a total.
 */
const UNKNOWN_FX_GUARD_PCT = 5;

export interface Priced {
  fee: number;
  feeKnown: boolean;
  canPrice: boolean;
  cardKind: RewardKind | null;
  /** Per subset of the categories (index = bit mask). */
  score: Float64Array;
  rewards: Float64Array;
  fx: Float64Array;
  fxKnown: Uint8Array;
  priced: Uint8Array;
  detail: (CardRewards | null)[];
  /** A card he would newly apply for: what its welcome offer brings once, in riyals, on each part of the spending
   *  (0 where that part does not reach the offer's condition). All zeros for a card he holds. */
  welcome: Float64Array;
}

/** Scores closer than this are the same score: the sums are of whole riyals. */
const TIE = 1e-6;

/** `fresh`: a card he does not hold, priced as the new applicant he would be (its welcome offer counted beside). */
export function price(card: ScorableCard, spend: AdvisorSpend, cats: SpendCategory[], monthly: Map<SpendCategory, number>, fresh = false): Priced {
  const full = (1 << cats.length) - 1;
  // Whole riyals, like every other figure here, so the parts always add up to the total on screen.
  const fee = card.annualFee != null && card.annualFee >= 0 ? Math.round(card.annualFee) : 0;
  const abroadBit = cats.indexOf("international");
  const abroadYear = (monthly.get("international") ?? 0) * 12;
  const fxPct = card.foreignTxFee != null && card.foreignTxFee >= 0 ? card.foreignTxFee : null;
  const whole = cardRewards(card, spend);
  const p: Priced = {
    fee,
    feeKnown: card.annualFee != null,
    canPrice: whole?.yearlySar != null,
    cardKind: whole?.kind ?? null,
    score: new Float64Array(full + 1),
    rewards: new Float64Array(full + 1),
    fx: new Float64Array(full + 1),
    fxKnown: new Uint8Array(full + 1).fill(1),
    priced: new Uint8Array(full + 1).fill(1),
    detail: new Array<CardRewards | null>(full + 1).fill(null),
    welcome: new Float64Array(full + 1),
  };
  p.score[0] = -fee;
  for (let m = 1; m <= full; m++) {
    const r = cardRewards(card, subSpend(spend, cats.filter((_, i) => m & (1 << i))));
    p.detail[m] = r;
    if (r?.yearlySar != null) p.rewards[m] = r.yearlySar;
    else p.priced[m] = 0;
    // The welcome offer at the low end of its unit's value, like every other figure here; only where the year itself is priced.
    if (fresh && r?.yearlySar != null && r.unitValueSar != null) p.welcome[m] = Math.round(r.welcomeUnits * r.unitValueSar) + r.welcomeCashSar;
    let guard = 0;
    if (abroadBit >= 0 && m & (1 << abroadBit) && abroadYear > 0) {
      if (fxPct != null) p.fx[m] = Math.round((abroadYear * fxPct) / 100);
      else {
        p.fxKnown[m] = 0;
        guard = (abroadYear * UNKNOWN_FX_GUARD_PCT) / 100;
      }
    }
    p.score[m] = p.rewards[m] - fee - p.fx[m] - guard;
  }
  return p;
}

/**
 * The split of the categories between these cards that scores highest: the subset each card takes. Of the splits
 * that score the same in a normal year, the one that reaches more of the new cards' welcome offers.
 */
export function assign(priced: Priced[], full: number): number[] {
  const n = priced.length;
  let prev = new Float64Array(full + 1).fill(-Infinity);
  let prevW = new Float64Array(full + 1);
  prev[0] = 0;
  const took: Int32Array[] = [];
  for (let i = 0; i < n; i++) {
    const row = new Float64Array(full + 1).fill(-Infinity);
    const rowW = new Float64Array(full + 1);
    const pick = new Int32Array(full + 1);
    const { score, welcome } = priced[i];
    for (let mask = 0; mask <= full; mask++) {
      // Every part of `mask` this card could carry, the empty part included.
      for (let s = mask; ; s = (s - 1) & mask) {
        const rest = prev[mask ^ s];
        if (rest > -Infinity) {
          const t = rest + score[s];
          const w = prevW[mask ^ s] + welcome[s];
          if (t > row[mask] + TIE || (t > row[mask] - TIE && w > rowW[mask])) {
            row[mask] = t;
            rowW[mask] = w;
            pick[mask] = s;
          }
        }
        if (s === 0) break;
      }
    }
    prev = row;
    prevW = rowW;
    took.push(pick);
  }
  const masks = new Array<number>(n).fill(0);
  for (let i = n - 1, mask = full; i >= 0; i--) {
    masks[i] = took[i][mask];
    mask ^= masks[i];
  }
  return masks;
}

/** A card's yearly rewards at the top of their value, when the unit has a range (miles; points with two redemptions). */
function highSar(card: ScorableCard, r: CardRewards | null): number | null {
  if (!r || r.yearlySar == null || r.rangeHighAr == null) return null;
  if (r.kind === "miles") return Math.round(r.yearlyUnits * MILE_VALUE_HIGH_SAR);
  if (r.kind === "points") {
    const value = pointsValue(pointsProgramFor(card.pointsProgram, card.nameAr));
    return value ? Math.round(r.yearlyUnits * value.highSar) : null;
  }
  return null;
}

/** The yearly net of a split, with only what is known counted. */
export const netOf = (priced: Priced[], masks: number[]): number => priced.reduce((t, p, i) => t + p.rewards[masks[i]] - p.fee - p.fx[masks[i]], 0);

export function spendCats(spend: AdvisorSpend): { cats: SpendCategory[]; monthly: Map<SpendCategory, number> } {
  const monthly = new Map(monthlyByCategory(spend));
  return { cats: [...monthly].filter(([, v]) => v > 0).map(([c]) => c), monthly };
}

/**
 * What these cards return together on this spend, and which one to pay with for what. `fresh`: the ids among them he
 * does not hold yet (the cards a suggested wallet adds); their welcome offers are worked out beside the yearly figures.
 */
export function valueHoldings(cards: ScorableCard[], spend: AdvisorSpend, fresh?: ReadonlySet<number>): Holdings | null {
  const { cats, monthly } = spendCats(spend);
  if (cards.length === 0 || cats.length === 0) return null;
  const full = (1 << cats.length) - 1;
  const priced = cards.map((c) => price(c, spend, cats, monthly, fresh?.has(c.id) === true));
  const masks = assign(priced, full);
  const total = netOf(priced, masks);

  const results: HeldResult[] = cards.map((card, i) => {
    const p = priced[i];
    const m = masks[i];
    const cs = cats.filter((_, k) => m & (1 << k));
    const r = p.detail[m];
    const rest = priced.filter((_, k) => k !== i);
    const without = rest.length === 0 ? 0 : netOf(rest, assign(rest, full));
    return {
      cardId: card.id,
      categories: cs,
      categoriesAr: cs.map((c) => CATEGORY_AR[c]),
      monthlySpend: cs.reduce((t, c) => t + (monthly.get(c) ?? 0), 0),
      kind: r?.kind ?? null,
      cardKind: p.cardKind,
      unitAr: r?.unitAr ?? null,
      yearlyUnits: r?.yearlyUnits ?? 0,
      rewardsSar: Math.round(p.rewards[m]),
      rewardsSarHigh: highSar(card, r),
      lowAr: r?.rangeLowAr ?? null,
      highAr: r?.rangeHighAr ?? null,
      fee: p.fee,
      feeKnown: p.feeKnown,
      fxCost: p.fx[m],
      fxKnown: p.fxKnown[m] === 1,
      net: Math.round(p.rewards[m] - p.fee - p.fx[m]),
      adds: Math.round(total - without),
      priced: p.priced[m] === 1,
      canPrice: p.canPrice,
      welcome: p.welcome[m] > 0 && r && card.welcomeBonusAr ? { textAr: card.welcomeBonusAr.trim(), units: r.welcomeUnits, unitAr: r.welcomeUnits > 0 ? r.unitAr : null, cashSar: r.welcomeCashSar, sar: p.welcome[m] } : null,
      floorSar: spendFloor(card),
    };
  });

  const guide: HeldLine[] = cats
    .map((category, k) => {
      const i = masks.findIndex((m) => m & (1 << k));
      const p = priced[i];
      const mine = cats.map((_, j) => j).filter((j) => masks[i] & (1 << j));
      // A rate per kind of spending is honest only when the card's kinds add up: no cap shared between them.
      const apart = mine.reduce((t, j) => t + p.rewards[1 << j], 0);
      const adds = p.priced[masks[i]] === 1 && Math.abs(apart - p.rewards[masks[i]]) <= 2;
      const m = monthly.get(category) ?? 0;
      return {
        category,
        categoryAr: CATEGORY_AR[category],
        monthly: m,
        cardId: cards[i].id,
        ratePct: adds && m > 0 && p.priced[1 << k] === 1 ? Math.round((p.rewards[1 << k] / (m * 12)) * 10000) / 100 : null,
      };
    })
    .sort((a, b) => b.monthly - a.monthly);

  const byKind: KindTotal[] = (["cash", "miles", "points"] as RewardKind[])
    .map((kind) => {
      const mine = results.filter((c) => c.kind === kind && c.monthlySpend > 0 && c.priced);
      const ranged = mine.length > 0 && mine.every((c) => c.rewardsSarHigh != null);
      return {
        kind,
        unitAr: mine[0]?.unitAr ?? "",
        units: mine.reduce((t, c) => t + c.yearlyUnits, 0),
        sar: mine.reduce((t, c) => t + c.rewardsSar, 0),
        sarHigh: ranged ? mine.reduce((t, c) => t + c.rewardsSarHigh!, 0) : null,
        lowAr: ranged ? mine[0].lowAr : null,
        highAr: ranged ? mine[0].highAr : null,
        cards: mine.length,
      };
    })
    .filter((k) => k.cards > 0);

  return {
    net: Math.round(total),
    rewards: Math.round(results.reduce((t, c) => t + c.rewardsSar, 0)),
    fees: Math.round(results.reduce((t, c) => t + c.fee, 0)),
    fxCost: Math.round(results.reduce((t, c) => t + c.fxCost, 0)),
    idleFees: Math.round(results.reduce((t, c) => t + (c.monthlySpend === 0 ? c.fee : 0), 0)),
    cards: results.sort((a, b) => b.monthlySpend - a.monthlySpend || b.adds - a.adds),
    guide,
    byKind,
    lowEstimate: results.some((c) => c.kind != null && c.kind !== "cash" && c.rewardsSar > 0),
    welcomeSar: results.reduce((t, c) => t + (c.welcome?.sar ?? 0), 0),
  };
}

export interface HeldAddition {
  cardId: number;
  /** What the wallet returns more in a normal year with this card added, after its fee. */
  gain: number;
  /** The kinds of spending it would take. */
  categoriesAr: string[];
}

/**
 * The one card that would add the most to this wallet in a normal year, after its own fee and without
 * its welcome offer. Candidates are the strongest cards on the whole spend and on each kind of spending;
 * a card must add more than `minGain` riyals a year to be worth naming.
 */
export function bestAddition(held: ScorableCard[], pool: ScorableCard[], spend: AdvisorSpend, minGain = 100): HeldAddition | null {
  const { cats, monthly } = spendCats(spend);
  if (cats.length === 0) return null;
  const full = (1 << cats.length) - 1;
  const mine = new Set(held.map((c) => c.id));
  const others = pool.filter((c) => !mine.has(c.id) && c.annualFee != null);
  const yearly = (c: ScorableCard, s: AdvisorSpend) => cardRewards(c, s)?.netYearly ?? -Infinity;
  const ids = new Set<number>();
  const top = (s: AdvisorSpend, n: number) =>
    others
      .map((c) => ({ c, v: yearly(c, s) }))
      .filter((x) => x.v > -Infinity)
      .sort((a, b) => b.v - a.v)
      .slice(0, n)
      .forEach((x) => ids.add(x.c.id));
  top(spend, 10);
  for (const cat of cats) top(subSpend(spend, [cat]), 3);

  const base = held.map((c) => price(c, spend, cats, monthly));
  const before = base.length === 0 ? 0 : netOf(base, assign(base, full));
  let best: HeldAddition | null = null;
  for (const c of others) {
    if (!ids.has(c.id)) continue;
    const all = [...base, price(c, spend, cats, monthly)];
    const masks = assign(all, full);
    const m = masks[masks.length - 1];
    // Only a card whose own share is fully known may be named.
    if (m === 0 || all[all.length - 1].priced[m] !== 1 || all[all.length - 1].fxKnown[m] !== 1) continue;
    const gain = Math.round(netOf(all, masks) - before);
    if (gain > minGain && (best == null || gain > best.gain)) {
      best = { cardId: c.id, gain, categoriesAr: cats.filter((_, k) => m & (1 << k)).map((k) => CATEGORY_AR[k]) };
    }
  }
  return best;
}

/**
 * «محفظة ريال+» — the wallet Rayyan would build from nothing for this spend: the card that returns the
 * most in a normal year after its fee, then the card that adds the most to it, up to `max` cards, each
 * one only while it adds more than `minGain` riyals a year. Same yardstick as the visitor's own wallet
 * (no welcome offers), so the two totals can be put side by side.
 */
export function bestWallet(pool: ScorableCard[], spend: AdvisorSpend, max = 3, minGain = 100): ScorableCard[] {
  const byId = new Map(pool.map((c) => [c.id, c]));
  const picked: ScorableCard[] = [];
  while (picked.length < max) {
    const next = bestAddition(picked, pool, spend, picked.length === 0 ? 0 : minGain);
    const card = next ? byId.get(next.cardId) : undefined;
    if (!card) break;
    picked.push(card);
  }
  return picked;
}

export interface CostlyCard {
  cardId: number;
  /** What the wallet loses in a normal year by keeping this card, after its fee (positive riyals). */
  costs: number;
}

export interface SuggestedWallet {
  /** The held cards it keeps, then the cards it adds, in that order. */
  cards: ScorableCard[];
  /** The cards it adds (none of them held), each with what it adds a year after its fee, in the order added. */
  added: HeldAddition[];
  /** The held cards it leaves out, because each one costs more a year than it adds. */
  costly: CostlyCard[];
}

/** 18 Nov 2026 (Architect's update §1): the least a new card must add a year, after its fee, to be suggested. */
export const SUGGEST_MIN_GAIN = 200;
/** …and the most cards the suggested wallet grows to by adding (held cards that pay for themselves always stay). */
export const SUGGEST_MAX_CARDS = 3;

/**
 * «المحفظة اللي نقترحها» (18 Nov 2026, Architect's update §1): the one wallet Riyal+ suggests, built from what the
 * visitor holds, the same on the result, the member home and the store page. It keeps every held card that pays for
 * itself, and leaves out, one at a time, the card that costs the wallet most until none is left that costs more than
 * it adds (each is named with what it costs; nobody is told to cancel anything). Then it adds the card that adds the
 * most, only while that card adds `minGain` riyals a year or more after its fee, and only while the wallet has fewer
 * than `max` cards. A held card that the added cards leave costing more than it adds is left out the same way (5 Dec
 * 2026). With no card held it is built from nothing: the first card is the one that returns the most.
 * Same yardstick as valueHoldings for every rule above (a normal year, fees counted). Between wallets that pass
 * those rules, the welcome offers of the cards added decide (29 Nov 2026; see bestAdditions).
 */
export function suggestWallet(held: ScorableCard[], pool: ScorableCard[], spend: AdvisorSpend, max = SUGGEST_MAX_CARDS, minGain = SUGGEST_MIN_GAIN): SuggestedWallet {
  let keep = [...held];
  const costly: CostlyCard[] = [];
  while (keep.length > 0) {
    const v = valueHoldings(keep, spend);
    if (!v) break;
    const worst = [...v.cards].sort((a, b) => a.adds - b.adds)[0];
    if (!worst || worst.adds >= 0) break;
    costly.push({ cardId: worst.cardId, costs: -worst.adds });
    keep = keep.filter((c) => c.id !== worst.cardId);
  }
  // A card he holds is never suggested to him, the ones left out included.
  const heldIds = new Set(held.map((c) => c.id));
  const others = pool.filter((c) => !heldIds.has(c.id) && c.annualFee != null);
  const add = () => bestAdditions(keep, others, spend, Math.max(0, max - keep.length), minGain, held.length === 0);
  let { cards: addedCards, added } = add();
  // 5 Dec 2026 (the owner: «البطاقات اللي مالها دور هذي بتخسّرك لأنك ما تاخذ عليها كاش باك، فتشيلها أو تنبّه إنك
  // تشيلها»): a held card that paid for itself among his own cards can be left with nothing to do once the cards we
  // add are in, and then it only costs its fee inside the wallet we suggest. The same rule as above is applied to
  // the wallet as suggested: the held card that costs it most is left out and named with what it costs, one at a
  // time, and the additions are worked out again for the cards that stay (a place may have opened). A held card
  // that costs nothing stays, with or without a role: leaving it out would gain him nothing.
  while (keep.length > 0 && addedCards.length > 0) {
    const v = valueHoldings([...keep, ...addedCards], spend);
    if (!v) break;
    const kept = new Set(keep.map((c) => c.id));
    const worst = v.cards.filter((c) => kept.has(c.cardId)).sort((x, y) => x.adds - y.adds)[0];
    if (!worst || worst.adds >= 0) break;
    costly.push({ cardId: worst.cardId, costs: -worst.adds });
    keep = keep.filter((c) => c.id !== worst.cardId);
    ({ cards: addedCards, added } = add());
  }
  return { cards: [...keep, ...addedCards], added, costly };
}

/** How many of the strongest cards (on the whole spend, and on each kind of spending alone) the search tries. */
const ADD_TOP = 16;
const ADD_TOP_PER_CATEGORY = 5;
/** …and of the strongest on the whole spend with their welcome offer counted once. */
const ADD_TOP_WITH_WELCOME = 8;
/**
 * The years a welcome offer is spread over when wallets are compared: a card is held for years and its offer comes
 * once. Over two years a card that returns next to nothing after its offer still won (the fixture, points at 4,000
 * a month: 57 riyals a year against 480, for an offer of 1,008); over three it does not, and the miles cards whose
 * offer is a real part of their worth still do. Rayyan's older wallet (lib/advisor/wallet.ts) counts two.
 */
export const WELCOME_YEARS = 3;

/**
 * 18 Nov 2026 (loop 1.1, Nasser: «make sure the suggesting engine gets the best value even with more than one card»).
 * The cards to add are no longer picked one at a time (the best single card, then the best card next to it): every
 * set of up to `room` cards among the strongest is tried with his kept cards, each with its best split of the
 * spending, as long as every card added earns its place: it adds `minGain` riyals a year or more after its fee (from
 * nothing, a wallet of one card only has to return something). Only shares whose rewards can be put in riyals, with
 * a known foreign-currency fee, may go to an added card. The added cards come back with what each adds, biggest first.
 *
 * 29 Nov 2026 (Nasser: «the Cards engine is not calculating the welcoming points»). Which of those wallets wins is
 * no longer the normal year alone. A card added is a card he newly applies for, so its welcome offer is his, once:
 * the wallet kept is the one that leaves the most over `WELCOME_YEARS` years, a normal year each and the welcome
 * offers its split reaches once. Nothing else moved: a card still has to earn its place in a normal year (from
 * nothing, the wallet has to return something in one), so no card is suggested for its welcome offer alone; and the
 * split of the spending is still the normal year's best (an offer counts only when that split reaches its
 * condition; among equal splits, the one that reaches more).
 */
function bestAdditions(keep: ScorableCard[], others: ScorableCard[], spend: AdvisorSpend, room: number, minGain: number, fromNothing: boolean): { cards: ScorableCard[]; added: HeldAddition[] } {
  const { cats, monthly } = spendCats(spend);
  if (cats.length === 0 || room === 0 || others.length === 0) return { cards: [], added: [] };
  const full = (1 << cats.length) - 1;
  /** What a set of cards scores on each part of the spending, and the welcome riyals its best split reaches there. */
  interface Parts {
    score: Float64Array;
    welcome: Float64Array;
  }
  const better = (t: number, w: number, best: number, bestW: number) => t > best + TIE || (t > best - TIE && w > bestW);
  const combine = (a: Parts, b: Parts): Parts => {
    const score = new Float64Array(full + 1).fill(-Infinity);
    const welcome = new Float64Array(full + 1);
    for (let mask = 0; mask <= full; mask++) {
      for (let sub = mask; ; sub = (sub - 1) & mask) {
        const t = a.score[sub] + b.score[mask ^ sub];
        const w = a.welcome[sub] + b.welcome[mask ^ sub];
        if (t > -Infinity && better(t, w, score[mask], welcome[mask])) {
          score[mask] = t;
          welcome[mask] = w;
        }
        if (sub === 0) break;
      }
    }
    return { score, welcome };
  };
  // His kept cards as one: what they score on each part of the spending (nothing kept: only the empty part).
  let base: Parts = { score: new Float64Array(full + 1).fill(-Infinity), welcome: new Float64Array(full + 1) };
  base.score[0] = 0;
  const keptPriced = keep.map((c) => price(c, spend, cats, monthly));
  for (const p of keptPriced) base = combine(base, p);

  // The candidates: the strongest cards on the whole spend and on each kind of spending alone, in a normal year;
  // and the strongest on the whole spend with the welcome offer counted once.
  const yearly = (c: ScorableCard, s: AdvisorSpend) => cardRewards(c, s)?.netYearly ?? -Infinity;
  const withWelcome = (c: ScorableCard, s: AdvisorSpend) => {
    const r = cardRewards(c, s);
    return r?.netYearly != null && r.yearlySar != null && r.firstYearSar != null ? r.netYearly + (r.firstYearSar - r.yearlySar) / WELCOME_YEARS : -Infinity;
  };
  const ids = new Set<number>();
  const top = (s: AdvisorSpend, n: number, by = yearly) =>
    others
      .map((c) => ({ c, v: by(c, s) }))
      .filter((x) => x.v > -Infinity)
      .sort((a, b) => b.v - a.v)
      .slice(0, n)
      .forEach((x) => ids.add(x.c.id));
  top(spend, ADD_TOP);
  for (const cat of cats) top(subSpend(spend, [cat]), ADD_TOP_PER_CATEGORY);
  top(spend, ADD_TOP_WITH_WELCOME, withWelcome);
  // A card whose bank pays by spend tiers is always tried (29 Nov 2026). One kind of spending alone seldom reaches
  // its floor, so «the strongest on each kind» never names it, though with several kinds together on it it can be
  // the best card to add. There are a handful of them.
  for (const c of others) if (c.spendTiers && c.spendTiers.length > 0) ids.add(c.id);
  const cand = others.filter((c) => ids.has(c.id));
  const priced = cand.map((c) => price(c, spend, cats, monthly, true));
  const usable: Parts[] = priced.map((p) => {
    const score = new Float64Array(full + 1);
    const welcome = new Float64Array(full + 1);
    for (let m = 0; m <= full; m++) {
      const ok = m === 0 || (p.priced[m] === 1 && p.fxKnown[m] === 1);
      score[m] = ok ? p.score[m] : -Infinity;
      welcome[m] = ok ? p.welcome[m] : 0;
    }
    return { score, welcome };
  });

  // The score of his kept cards with each set of 1..room candidates (sets as sorted index lists), and the welcome
  // riyals that set's split reaches.
  const value = new Map<string, number>();
  const welcomeOf = new Map<string, number>();
  const keyOf = (set: number[]) => set.join(",");
  // With nothing kept, the empty wallet returns nothing: the first card is measured against 0.
  value.set("", keep.length === 0 ? 0 : base.score[full]);
  welcomeOf.set("", 0);
  const withOne = usable.map((u) => combine(base, u));
  const sets: number[][] = [];
  for (let i = 0; i < cand.length; i++) {
    value.set(keyOf([i]), withOne[i].score[full]);
    welcomeOf.set(keyOf([i]), withOne[i].welcome[full]);
    sets.push([i]);
  }
  if (room >= 2) {
    for (let i = 0; i < cand.length; i++) {
      for (let j = i + 1; j < cand.length; j++) {
        const two = combine(withOne[i], usable[j]);
        value.set(keyOf([i, j]), two.score[full]);
        welcomeOf.set(keyOf([i, j]), two.welcome[full]);
        sets.push([i, j]);
        if (room >= 3) {
          for (let k = j + 1; k < cand.length; k++) {
            let t = -Infinity;
            let tw = 0;
            const u = usable[k];
            for (let sub = full; ; sub = (sub - 1) & full) {
              const v = two.score[sub] + u.score[full ^ sub];
              const w = two.welcome[sub] + u.welcome[full ^ sub];
              if (v > -Infinity && better(v, w, t, tw)) {
                t = v;
                tw = w;
              }
              if (sub === 0) break;
            }
            value.set(keyOf([i, j, k]), t);
            welcomeOf.set(keyOf([i, j, k]), tw);
            sets.push([i, j, k]);
          }
        }
      }
    }
  }
  // Every card added has to earn its place in a normal year, both ways: the wallet would lose `minGain` or more
  // without it, and, added in order (the one that adds most on its own first), each step adds `minGain` or more.
  // Then the wallet that leaves the most over `WELCOME_YEARS` years wins (its welcome offers once), fewer cards on a tie.
  const v = (set: number[]) => value.get(keyOf([...set].sort((a, b) => a - b)))!;
  const orderOf = (set: number[]) => [...set].sort((a, b) => v([b]) - v([a]) || a - b);
  const first = fromNothing && keep.length === 0;
  const earns = (gain: number, alone: boolean) => (alone ? gain > 0 : Math.round(gain) >= minGain);
  let pick: number[] | null = null;
  let pickValue = -Infinity;
  for (const set of sets) {
    const total = v(set);
    if (!(total > -Infinity)) continue;
    const alone = first && set.length === 1;
    const without = set.every((x) => earns(total - v(set.filter((y) => y !== x)), alone));
    const order = orderOf(set);
    const steps = order.every((_, n) => earns(v(order.slice(0, n + 1)) - v(order.slice(0, n)), first && n === 0));
    const aYearOfThem = total + welcomeOf.get(keyOf(set))! / WELCOME_YEARS;
    if (without && steps && aYearOfThem > pickValue + 1e-9) {
      pick = order;
      pickValue = aYearOfThem;
    }
  }
  if (!pick && first) {
    // No card returns something in a normal year on this spend (a small spend on a kind whose cards all carry a fee):
    // as it always was, the one card that costs him the least. Its welcome offer has no say in that.
    let least = -Infinity;
    for (let i = 0; i < cand.length; i++) {
      const total = v([i]);
      if (total > least + 1e-9) {
        least = total;
        pick = [i];
      }
    }
  }
  if (!pick) return { cards: [], added: [] };
  // What each added card adds, in that order (the gains add up to what the wallet gains), and its share of the spending.
  const wallet = [...keptPriced, ...pick.map((i) => priced[i])];
  const masks = assign(wallet, full);
  const netWith = (n: number) => {
    const part = wallet.slice(0, keep.length + n);
    return part.length === 0 ? 0 : netOf(part, assign(part, full));
  };
  const added: HeldAddition[] = pick.map((i, n) => {
    const m = masks[keep.length + n];
    return { cardId: cand[i].id, gain: Math.round(netWith(n + 1)) - Math.round(netWith(n)), categoriesAr: cats.filter((_, k) => m & (1 << k)).map((k) => CATEGORY_AR[k]) };
  });
  return { cards: pick.map((i) => cand[i]), added };
}
