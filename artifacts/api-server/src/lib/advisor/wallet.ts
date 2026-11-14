/**
 * «ريال بلس» — one card, two or three? Finds the wallet that leaves the visitor the most money, and
 * which card to pay with for each kind of spending.
 *
 * Every card is priced with `cardRewards` on the part of the spend it would carry, so caps, fees,
 * FX cost and welcome-bonus spend targets stay exactly what the single-card answer uses (a welcome
 * bonus only counts when the spend put on that card reaches its target). For each pair (and triple)
 * of candidate cards every split of the spending categories is tried, and the best split is kept.
 *
 * Yardstick: what is left over two years after fees (`twoYearNet`). Rayyan recommends the wallet that
 * leaves the most money (owner, 10 Nov 2026: «أعلى فاليو للعميل»). The only tie-break: when fewer cards
 * come within MIN_GAIN_SAR of the best, fewer cards win — an extra card for a few riyals is not worth
 * a second annual statement. The visitor can then ask for a number of cards, or pin categories
 * together («وحدة للمطاعم ووحدة للسفر»); both override Rayyan's choice and he recalculates.
 */
import type { ScorableCard, SpendCategory } from "../scoring";
import {
  ADVISOR_CATEGORIES,
  CATEGORY_AR,
  cardRewards,
  monthlyByCategory,
  twoYearNet,
  type AdvisorPreference,
  type AdvisorSpend,
  type CardRewards,
} from "./rewards";

/** An extra card has to add more than this over two years (SAR), about 50 a year, or fewer cards win. */
export const MIN_GAIN_SAR = 100;
/** Candidates: the best single cards plus each category's best earners. Triples use a shorter list. */
const TOP_SINGLE = 12;
const TOP_PER_CATEGORY = 3;
const TRIPLE_CANDIDATES = 14;

export type WalletSize = 1 | 2 | 3;

export interface CategoryLine {
  category: SpendCategory;
  categoryAr: string;
  monthly: number;
  /** Rewards on this category alone, a year, SAR (low end for miles/points); null when not valued. */
  yearlySar: number | null;
  /** Return on this category, percent of what is spent; null when not valued. */
  ratePct: number | null;
}

export interface WalletCard {
  rewards: CardRewards;
  categories: SpendCategory[];
  categoriesAr: string[];
  /** Monthly spend this card carries. */
  monthlySpend: number;
  /** Where to use it and what each kind of spending earns on it. */
  lines: CategoryLine[];
}

export interface WalletOption {
  cards: WalletCard[];
  netFirstYear: number;
  netYearly: number;
  twoYear: number;
}

export interface WalletAdvice {
  size: WalletSize;
  /** Whether the visitor asked for this size or split; false when Rayyan chose it. */
  askedFor: boolean;
  recommended: WalletOption;
  /** The best single card on the whole spend: the yardstick for the gain. */
  single: WalletOption;
  /** Best wallet of each size that exists. */
  bySize: Partial<Record<WalletSize, WalletOption>>;
  /** What the recommended wallet adds over the best single card, two years, SAR. */
  gainTwoYears: number | null;
  /** What one more card than recommended would add (null when none is possible). */
  nextGainTwoYears: number | null;
  /** The visitor's pinned split could not be met with the cards left, so it was dropped. */
  pinsDropped: boolean;
  /** The number of cards the visitor asked for that the spend cannot carry (e.g. 3 cards, 2 categories). */
  sizeUnavailable: WalletSize | null;
  /** The most cards this spend can be split across (one per spending category, at most 3). */
  maxSize: WalletSize;
}

export interface WalletRequest {
  size?: WalletSize;
  /** Categories the visitor wants on the same card, one group per card («وحدة للمطاعم ووحدة للسفر»). */
  groups?: SpendCategory[][];
}

/** The part of a spend that falls in these categories. */
export function subSpend(spend: AdvisorSpend, cats: SpendCategory[]): AdvisorSpend {
  const out: AdvisorSpend = { monthlyTotal: 0, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 };
  const all = new Map(monthlyByCategory(spend));
  for (const c of cats) {
    const v = all.get(c) ?? 0;
    out.monthlyTotal += v;
    if (c !== "other") out[c] = v;
  }
  return out;
}

const ofKind = (r: CardRewards | null, preference: AdvisorPreference): r is CardRewards =>
  r != null && r.netFirstYear != null && (preference === "best" || r.kind === preference);

/** Value of the rewards themselves (before fees), SAR a year, low end. */
const rewardSar = (r: CardRewards): number | null => (r.kind === "cash" ? r.yearlyUnits : r.yearlySar);

export function adviseWallet(
  cards: ScorableCard[],
  spend: AdvisorSpend,
  preference: AdvisorPreference,
  request: WalletRequest = {},
): WalletAdvice | null {
  const monthly = new Map(monthlyByCategory(spend));
  const cats = [...monthly].filter(([, v]) => v > 0).map(([c]) => c);
  if (cats.length === 0) return null;
  const n = cats.length;
  const full = (1 << n) - 1;
  const byId = new Map(cards.map((c) => [c.id, c]));

  // Pinned groups → bit masks over `cats` (categories with no spend are dropped). A group holding
  // «other» («ووحدة للباقي») takes every category no other group names.
  const named = new Set((request.groups ?? []).filter((g) => !g.includes("other")).flat());
  const groups = (request.groups ?? [])
    .map((g) => (g.includes("other") ? [...new Set([...g, ...cats.filter((c) => !named.has(c))])] : g))
    .map((g) => g.reduce((m, c) => (cats.includes(c) ? m | (1 << cats.indexOf(c)) : m), 0))
    .filter((m) => m !== 0)
    .filter((m, i, all) => all.findIndex((x) => x & m) === i); // overlapping groups: keep the first
  const fitsGroups = (masks: number[]) =>
    groups.every((g) => {
      const holder = masks.findIndex((m) => (m & g) !== 0);
      return holder >= 0 && (masks[holder] & g) === g && groups.every((h) => h === g || (masks[holder] & h) === 0);
    });

  // Every card on the whole spend.
  const whole = new Map<number, CardRewards>();
  for (const c of cards) {
    const r = cardRewards(c, spend);
    if (ofKind(r, preference)) whole.set(c.id, r);
  }
  if (whole.size === 0) return null;
  const ranked = [...whole.values()].sort((a, b) => twoYearNet(b) - twoYearNet(a));

  // Candidates: the best singles plus the strongest earner in each category on its own.
  const candidates: number[] = ranked.slice(0, TOP_SINGLE).map((r) => r.cardId);
  const categoryTop: number[][] = [];
  for (const cat of cats) {
    const only = subSpend(spend, [cat]);
    const top = [...whole.keys()]
      .map((id) => cardRewards(byId.get(id)!, only))
      .filter((r): r is CardRewards => ofKind(r, preference))
      .sort((a, b) => twoYearNet(b) - twoYearNet(a))
      .slice(0, TOP_PER_CATEGORY)
      .map((r) => r.cardId);
    categoryTop.push(top);
    top.forEach((id) => {
      if (!candidates.includes(id)) candidates.push(id);
    });
  }

  // Price every candidate on every non-empty subset of the categories once.
  const priced = new Map<number, (CardRewards | null)[]>();
  const value = new Map<number, Float64Array>();
  for (const id of candidates) {
    const row: (CardRewards | null)[] = new Array(full + 1).fill(null);
    const val = new Float64Array(full + 1).fill(-Infinity);
    for (let m = 1; m <= full; m++) {
      const r = cardRewards(byId.get(id)!, subSpend(spend, cats.filter((_, i) => m & (1 << i))));
      if (ofKind(r, preference)) {
        row[m] = r;
        val[m] = twoYearNet(r);
      }
    }
    priced.set(id, row);
    value.set(id, val);
  }

  const build = (ids: number[], masks: number[]): WalletOption => {
    const list: WalletCard[] = ids.map((id, k) => {
      const cs = cats.filter((_, i) => masks[k] & (1 << i));
      const card = byId.get(id)!;
      return {
        rewards: priced.get(id)?.[masks[k]] ?? cardRewards(card, subSpend(spend, cs))!,
        categories: cs,
        categoriesAr: cs.map((c) => CATEGORY_AR[c]),
        monthlySpend: subSpend(spend, cs).monthlyTotal,
        lines: cs
          .map((c) => {
            const r = cardRewards(card, subSpend(spend, [c]));
            const m = monthly.get(c) ?? 0;
            const y = r ? rewardSar(r) : null;
            return { category: c, categoryAr: CATEGORY_AR[c], monthly: m, yearlySar: y, ratePct: y != null && m > 0 ? (y / (m * 12)) * 100 : null };
          })
          .sort((a, b) => b.monthly - a.monthly),
      };
    });
    // The card the visitor uses most leads.
    list.sort((x, y) => y.monthlySpend - x.monthlySpend);
    const netFirstYear = list.reduce((s, c) => s + (c.rewards.netFirstYear ?? 0), 0);
    const netYearly = list.reduce((s, c) => s + (c.rewards.netYearly ?? c.rewards.netFirstYear ?? 0), 0);
    return { cards: list, netFirstYear, netYearly, twoYear: netFirstYear + netYearly };
  };

  const bySize: Partial<Record<WalletSize, WalletOption>> = {};

  // One card (an option only when nothing is pinned apart, but always the yardstick for the gain).
  const bestSingle = build([ranked[0].cardId], [full]);
  if (groups.length <= 1) bySize[1] = bestSingle;

  // Two cards.
  if (n >= 2 && groups.length <= 2) {
    let best = -Infinity;
    let pick: [number, number, number] | null = null;
    for (let i = 0; i < candidates.length; i++) {
      const a = value.get(candidates[i])!;
      for (let j = i + 1; j < candidates.length; j++) {
        const b = value.get(candidates[j])!;
        for (let m = 1; m < full; m++) {
          const t = a[m] + b[full ^ m];
          if (t > best && fitsGroups([m, full ^ m])) {
            best = t;
            pick = [candidates[i], candidates[j], m];
          }
        }
      }
    }
    if (pick) bySize[2] = build([pick[0], pick[1]], [pick[2], full ^ pick[2]]);
  }

  // Three cards: every split into three non-empty parts, over a shorter candidate list.
  if (n >= 3) {
    const splits: [number, number, number][] = [];
    const total = 3 ** n;
    for (let t = 0; t < total; t++) {
      const ms: [number, number, number] = [0, 0, 0];
      for (let i = 0, x = t; i < n; i++, x = Math.floor(x / 3)) ms[x % 3] |= 1 << i;
      // Each split once: the three parts in increasing order of their lowest category.
      if (ms[0] && ms[1] && ms[2] && (ms[0] & -ms[0]) < (ms[1] & -ms[1]) && (ms[1] & -ms[1]) < (ms[2] & -ms[2]) && fitsGroups(ms)) splits.push(ms);
    }
    // The best pair's cards, each category's two strongest earners, then the best singles.
    const ids: number[] = [];
    const add = (id: number) => {
      if (ids.length < TRIPLE_CANDIDATES && !ids.includes(id)) ids.push(id);
    };
    bySize[2]?.cards.forEach((c) => add(c.rewards.cardId));
    for (const top of categoryTop) top.slice(0, 2).forEach(add);
    candidates.forEach(add);
    let best = -Infinity;
    let pick: { ids: number[]; ms: number[] } | null = null;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        for (let k = j + 1; k < ids.length; k++) {
          const trio = [value.get(ids[i])!, value.get(ids[j])!, value.get(ids[k])!];
          // Each split's three parts can go to the three cards in any order.
          for (const ms of splits) {
            for (const [p, q, r] of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
              const t = trio[0][ms[p]] + trio[1][ms[q]] + trio[2][ms[r]];
              if (t > best) {
                best = t;
                pick = { ids: [ids[i], ids[j], ids[k]], ms: [ms[p], ms[q], ms[r]] };
              }
            }
          }
        }
      }
    }
    if (pick && Number.isFinite(best)) bySize[3] = build(pick.ids, pick.ms);
  }

  // Rayyan's choice: the wallet that leaves the most; fewer cards when they come within MIN_GAIN_SAR.
  const sizes = ([1, 2, 3] as WalletSize[]).filter((k) => bySize[k]);
  if (sizes.length === 0) {
    // The pinned split cannot be met with the cards left (filters, few categories): drop the pins.
    if (groups.length > 0) {
      const retry = adviseWallet(cards, spend, preference, { size: request.size });
      return retry ? { ...retry, pinsDropped: true } : null;
    }
    return null;
  }
  const top = Math.max(...sizes.map((k) => bySize[k]!.twoYear));
  const bestSize = sizes.find((k) => bySize[k]!.twoYear >= top - MIN_GAIN_SAR) ?? sizes[0];
  let size: WalletSize;
  const pinnedSize = groups.length >= 2 ? (Math.min(groups.length, 3) as WalletSize) : undefined;
  const asked = request.size && bySize[request.size] ? request.size : pinnedSize && bySize[pinnedSize] ? pinnedSize : undefined;
  size = asked ?? bestSize;
  const recommended = bySize[size]!;
  const base = bestSingle;
  const next = size < 3 ? bySize[(size + 1) as WalletSize] : undefined;
  return {
    size,
    askedFor: asked != null && bySize[asked] != null,
    recommended,
    single: bestSingle,
    bySize,
    gainTwoYears: base && size > 1 ? recommended.twoYear - base.twoYear : null,
    nextGainTwoYears: next ? next.twoYear - recommended.twoYear : null,
    pinsDropped: false,
    sizeUnavailable: request.size && !bySize[request.size] ? request.size : null,
    maxSize: Math.min(3, n) as WalletSize,
  };
}

export { ADVISOR_CATEGORIES };

// ------------------------------------------------------------------ Rayyan's words

const listAr = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join("، ")} و${items[items.length - 1]}`);
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const COUNT_AR: Record<WalletSize, string> = { 1: "بطاقة وحدة", 2: "بطاقتين", 3: "ثلاث بطاقات" };

export interface WalletSummaryInput {
  size: WalletSize;
  askedFor: boolean;
  pinsDropped?: boolean;
  sizeUnavailable?: WalletSize | null;
  maxSize?: WalletSize;
  gainTwoYears: number | null;
  nextGainTwoYears: number | null;
  twoYear: number;
  singleName: string | null;
  cards: { card: { nameAr: string }; categoriesAr: string[]; monthlySpend: number; rewards?: { netYearly: number | null; welcomeUnits?: number; welcomeCashSar?: number } }[];
}

/** Lines Rayyan says before the advice when the visitor's request could not be met as asked. */
function caveats(w: WalletSummaryInput): string[] {
  const out: string[] = [];
  if (w.pinsDropped) out.push("ما لقيت بطاقات كفاية تقسم عليها بالتقسيم اللي طلبته مع شروطك، فرتبتها لك بأعلى قيمة بدونه.");
  if (w.sizeUnavailable && w.maxSize != null && w.sizeUnavailable > w.maxSize)
    out.push(
      w.maxSize === 1
        ? `صرفك كله في نوع واحد، فما ينقسم على ${COUNT_AR[w.sizeUnavailable]}: بطاقة وحدة هي الأعلى قيمة لك.`
        : `صرفك على ${w.maxSize === 2 ? "نوعين" : "ثلاث أنواع"} بس، فأكثر شي ينقسم على ${COUNT_AR[w.maxSize]}.`,
    );
  else if (w.sizeUnavailable) out.push(`ما لقيت ${COUNT_AR[w.sizeUnavailable]} تناسب شروطك، فهذي أعلى قيمة أقدر أطلعها لك.`);
  return out;
}

/** Cards that earn their place with the welcome bonus and lose money from the second year. */
function yearTwoWarnings(w: WalletSummaryInput): string[] {
  if (w.cards.length < 2) return [];
  return w.cards
    .filter((c) => c.rewards && c.rewards.netYearly != null && c.rewards.netYearly < 0)
    .map(
      (c) =>
        `تنبيه: «${c.card.nameAr}» دخلت عشان عرضها الترحيبي، ومن السنة الثانية رسومها أكثر من مكافأتها بـ${fmt(-c.rewards!.netYearly!)} ريال، فبعد أول سنة الغها أو انقل صرفها لبطاقة ثانية.`,
    );
}

/** Rayyan's advice on how many cards, in his words; every number from the wallet engine. */
export function walletSummary(w: WalletSummaryInput): string | null {
  const gain = w.gainTwoYears;
  const pre = caveats(w);
  if (w.size >= 2) {
    const lines = [
      ...pre,
      w.askedFor && (gain == null || gain < MIN_GAIN_SAR)
        ? `هذي أعلى قيمة على سنتين بعد الرسوم بـ${COUNT_AR[w.size]} لصرفك:`
        : `أنصحك تطلع ${COUNT_AR[w.size]}، وكل وحدة لشغلها:`,
      ...w.cards.map((c) => `• «${c.card.nameAr}»: ادفع فيها ${listAr(c.categoriesAr)} (${fmt(c.monthlySpend)} ريال بالشهر)`),
    ];
    if (gain != null && gain > 0) lines.push(`مع بعض يبقى لك حوالي ${fmt(w.twoYear)} ريال على سنتين بعد الرسوم، يعني ${fmt(gain)} ريال زيادة عن أفضل بطاقة وحدة.`);
    else if (gain != null && w.singleName)
      lines.push(`بس بصراحة، بطاقة وحدة «${w.singleName}» تعطيك أكثر بـ${fmt(-gain)} ريال على سنتين، لأن التقسيم يضيّع عليك جزء من العرض الترحيبي أو يزيد الرسوم.`);
    if (!w.askedFor && w.size === 2 && w.nextGainTwoYears != null && w.nextGainTwoYears > 0)
      lines.push(`وبطاقة ثالثة ما تزيد إلا ${fmt(w.nextGainTwoYears)} ريال على سنتين، ما تستاهل.`);
    lines.push(...yearTwoWarnings(w));
    return lines.join("\n");
  }
  if (pre.length > 0) return pre.join("\n");
  if (w.askedFor || w.nextGainTwoYears == null) return null;
  if (w.nextGainTwoYears > 0)
    return `وبطاقة وحدة تكفيك: جربت لك كل تقسيم على بطاقتين، وأحسن واحد ما يزيد إلا ${fmt(w.nextGainTwoYears)} ريال على سنتين.`;
  return "وبطاقة وحدة تكفيك: جربت لك كل تقسيم على بطاقتين وثلاث، وكلها تطلع أقل منها بعد الرسوم.";
}
