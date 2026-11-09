/**
 * «ريّان» — one card or two? Finds the wallet that leaves the visitor the most money.
 *
 * Every card is priced with `cardRewards` on the part of the spend it would carry, so caps, fees,
 * FX cost and welcome-bonus spend targets stay exactly what the single-card answer uses (a welcome
 * bonus only counts when the spend put on that card reaches its target). For each pair of candidate
 * cards every split of the spending categories is tried, and the best split is kept.
 *
 * Yardstick: what is left over two years after fees (`twoYearNet`). A second card is only recommended
 * when it adds at least MIN_GAIN_SAR and 10% over the best single card — otherwise one card is simpler
 * and Rayyan says so. The visitor can ask for one card or two, which overrides that rule.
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

/** A second card has to add at least this much over two years (SAR) — about 150 a year. */
export const MIN_GAIN_SAR = 300;
const MIN_GAIN_SHARE = 0.1;
/** Candidates for pairs: the best single cards plus each category's best earners. */
const TOP_SINGLE = 12;
const TOP_PER_CATEGORY = 3;

export interface WalletCard {
  rewards: CardRewards;
  categories: SpendCategory[];
  categoriesAr: string[];
  /** Monthly spend this card carries. */
  monthlySpend: number;
}

export interface WalletOption {
  cards: WalletCard[];
  netFirstYear: number;
  netYearly: number;
  twoYear: number;
}

export interface WalletAdvice {
  verdict: "one" | "two";
  /** Whether the visitor asked for this size; false when Rayyan chose it. */
  askedFor: boolean;
  recommended: WalletOption;
  single: WalletOption;
  pair: WalletOption | null;
  /** What the pair adds over the single card, over two years (SAR); null when no pair exists. */
  gainTwoYears: number | null;
}

function subSpend(spend: AdvisorSpend, cats: SpendCategory[]): AdvisorSpend {
  const out: AdvisorSpend = { monthlyTotal: 0, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 };
  const all = new Map(monthlyByCategory(spend));
  for (const c of cats) {
    const v = all.get(c) ?? 0;
    out.monthlyTotal += v;
    if (c !== "other") out[c] = v;
  }
  return out;
}

const option = (cards: WalletCard[]): WalletOption => {
  const netFirstYear = cards.reduce((s, c) => s + (c.rewards.netFirstYear ?? 0), 0);
  const netYearly = cards.reduce((s, c) => s + (c.rewards.netYearly ?? c.rewards.netFirstYear ?? 0), 0);
  return { cards, netFirstYear, netYearly, twoYear: netFirstYear + netYearly };
};

const ofKind = (r: CardRewards | null, preference: AdvisorPreference): r is CardRewards =>
  r != null && r.netFirstYear != null && (preference === "best" || r.kind === preference);

export function adviseWallet(
  cards: ScorableCard[],
  spend: AdvisorSpend,
  preference: AdvisorPreference,
  size?: 1 | 2,
): WalletAdvice | null {
  const cats = monthlyByCategory(spend)
    .filter(([, v]) => v > 0)
    .map(([c]) => c);
  if (cats.length === 0) return null;

  // Best single card on the whole spend.
  const full = new Map<number, CardRewards>();
  for (const c of cards) {
    const r = cardRewards(c, spend);
    if (ofKind(r, preference)) full.set(c.id, r);
  }
  if (full.size === 0) return null;
  const ranked = [...full.values()].sort((a, b) => twoYearNet(b) - twoYearNet(a));
  const best = ranked[0];
  const single = option([{ rewards: best, categories: cats, categoriesAr: cats.map((c) => CATEGORY_AR[c]), monthlySpend: spend.monthlyTotal }]);

  // Candidates: the best singles, plus the strongest earner in each category on its own.
  const byId = new Map(cards.map((c) => [c.id, c]));
  const candidates = new Set(ranked.slice(0, TOP_SINGLE).map((r) => r.cardId));
  for (const cat of cats) {
    const only = subSpend(spend, [cat]);
    const scored = [...full.keys()]
      .map((id) => cardRewards(byId.get(id)!, only))
      .filter((r): r is CardRewards => ofKind(r, preference))
      .sort((a, b) => twoYearNet(b) - twoYearNet(a))
      .slice(0, TOP_PER_CATEGORY);
    for (const r of scored) candidates.add(r.cardId);
  }

  // Price every candidate on every non-empty subset of the categories once.
  const n = cats.length;
  const masks = (1 << n) - 1;
  const priced = new Map<number, (CardRewards | null)[]>();
  for (const id of candidates) {
    const row: (CardRewards | null)[] = new Array(masks + 1).fill(null);
    for (let m = 1; m <= masks; m++) {
      const subset = cats.filter((_, i) => m & (1 << i));
      const r = cardRewards(byId.get(id)!, subSpend(spend, subset));
      row[m] = ofKind(r, preference) ? r : null;
    }
    priced.set(id, row);
  }

  let pair: WalletOption | null = null;
  const ids = [...candidates];
  if (n >= 2) {
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = priced.get(ids[i])!;
        const b = priced.get(ids[j])!;
        for (let m = 1; m < masks; m++) {
          const ra = a[m];
          const rb = b[masks ^ m];
          if (!ra || !rb) continue;
          const total = twoYearNet(ra) + twoYearNet(rb);
          if (pair && total <= pair.twoYear) continue;
          const catsA = cats.filter((_, k) => m & (1 << k));
          const catsB = cats.filter((_, k) => !(m & (1 << k)));
          const card = (r: CardRewards, cs: SpendCategory[]): WalletCard => ({
            rewards: r,
            categories: cs,
            categoriesAr: cs.map((c) => CATEGORY_AR[c]),
            monthlySpend: subSpend(spend, cs).monthlyTotal,
          });
          // Bigger spend first: the card the visitor uses most leads.
          const pairCards = [card(ra, catsA), card(rb, catsB)].sort((x, y) => y.monthlySpend - x.monthlySpend);
          pair = option(pairCards);
        }
      }
    }
  }

  const gainTwoYears = pair ? pair.twoYear - single.twoYear : null;
  const worthIt = gainTwoYears != null && gainTwoYears >= Math.max(MIN_GAIN_SAR, MIN_GAIN_SHARE * Math.max(single.twoYear, 0));
  const verdict: "one" | "two" = size === 1 ? "one" : size === 2 && pair ? "two" : worthIt ? "two" : "one";
  return {
    verdict,
    askedFor: size != null,
    recommended: verdict === "two" && pair ? pair : single,
    single,
    pair,
    gainTwoYears,
  };
}

export { ADVISOR_CATEGORIES };

const listAr = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join("، ")} و${items[items.length - 1]}`);

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** Rayyan's advice on one card or two, in his words; every number from the wallet engine. */
export interface WalletSummaryInput {
  verdict: "one" | "two";
  askedFor: boolean;
  gainTwoYears: number | null;
  twoYear: number;
  singleName: string;
  cards: { card: { nameAr: string }; categoriesAr: string[]; monthlySpend: number }[];
}

export function walletSummary(w: WalletSummaryInput, hasPair: boolean): string | null {
  const gain = w.gainTwoYears;
  if (w.verdict === "two") {
    const [a, b] = w.cards;
    const lines = [
      w.askedFor && (gain ?? 0) < 300 ? "هذي أفضل بطاقتين لصرفك:" : "أنصحك تطلع بطاقتين، وكل وحدة لشغلها:",
      `• «${a.card.nameAr}»: استخدمها في ${listAr(a.categoriesAr)} (${fmt(a.monthlySpend)} ريال بالشهر)`,
      `• «${b.card.nameAr}»: استخدمها في ${listAr(b.categoriesAr)} (${fmt(b.monthlySpend)} ريال بالشهر)`,
    ];
    if (gain != null && gain > 0)
      lines.push(`مع بعض يبقى لك حوالي ${fmt(w.twoYear)} ريال على سنتين بعد الرسوم، يعني ${fmt(gain)} ريال زيادة عن أفضل بطاقة وحدة.`);
    else if (gain != null)
      lines.push(`بس بصراحة، بطاقة وحدة «${w.singleName}» تعطيك أكثر بـ${fmt(-gain)} ريال على سنتين، لأن التقسيم يضيّع عليك جزء من العرض الترحيبي أو يزيد الرسوم.`);
    return lines.join("\n");
  }
  if (w.askedFor || !hasPair || gain == null) return null;
  if (gain > 0) return `وبطاقة وحدة تكفيك: لو أضفت بطاقة ثانية ما تزيد إلا ${fmt(gain)} ريال على سنتين، ما تستاهل رسوم وتعب بطاقتين.`;
  return "وبطاقة وحدة تكفيك: لو قسّمت صرفك على بطاقتين ما يزيد لك شي.";
}

