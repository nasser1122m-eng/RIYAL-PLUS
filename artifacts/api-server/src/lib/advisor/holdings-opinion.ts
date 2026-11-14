/**
 * «رأي ريّان في محفظتك» — the three or four things worth saying about a wallet, in one short paragraph.
 * Every figure is one the engine produced (holdings.ts); this file only chooses what to say and words it.
 * The language model may reword the paragraph, and its wording is kept only when the numbers and the card
 * names in it are the ones given here (`opinionKept`).
 */
import type { HeldAddition, Holdings } from "./holdings";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const sar = (n: number) => `${fmt(n)} ريال`;
const cardsAr = (n: number) => (n === 1 ? "بطاقة واحدة" : n === 2 ? "بطاقتين" : n <= 10 ? `${n} بطاقات` : `${n} بطاقة`);

export interface OpinionInput {
  holdings: Holdings;
  nameOf: (cardId: number) => string;
  addition: HeldAddition | null;
  /** The wallet Rayyan would build for the same spend, and what it returns. */
  best: { cardIds: number[]; net: number } | null;
}

export interface Opinion {
  textAr: string;
  /** Card names the paragraph uses; a rewording may name no other card. */
  names: string[];
}

/** How much more the built wallet must return before it is worth telling the visitor. */
export const BEST_WORTH_SAYING = 100;

export function walletOpinion({ holdings: h, nameOf, addition, best }: OpinionInput): Opinion {
  const parts: string[] = [];
  const names: string[] = [];
  const named = (id: number) => {
    const n = nameOf(id);
    names.push(n);
    return `«${n}»`;
  };
  parts.push(h.net < 0 ? `محفظتك تكلّفك ${sar(-h.net)} بالسنة، لأن رسومها أعلى من مكافآتها.` : `محفظتك ترجع لك ${sar(h.net)} بالسنة بعد الرسوم.`);

  const used = h.cards.filter((c) => c.monthlySpend > 0 && c.rewardsSar > 0).sort((a, b) => b.rewardsSar - a.rewardsSar);
  const top = h.cards.length > 1 ? used[0] : undefined;
  const all = h.guide.length;
  const onAr = (cats: string[]) => (cats.length === all ? "كل صرفك" : cats.join(" و"));
  if (top && top.adds < 0) parts.push(`تدفع بـ${named(top.cardId)} على ${onAr(top.categoriesAr)}، بس رسومها أعلى من اللي تضيفه بـ${sar(-top.adds)} بالسنة.`);
  else if (top) parts.push(`أقوى بطاقة فيها ${named(top.cardId)}: ادفع فيها على ${onAr(top.categoriesAr)}.`);

  const idleWithFee = h.cards.filter((c) => c.monthlySpend === 0 && c.fee > 0);
  const drag = h.cards.filter((c) => c.monthlySpend > 0 && c.adds < 0 && c !== top).sort((a, b) => a.adds - b.adds)[0];
  if (idleWithFee.length > 0) {
    parts.push(
      idleWithFee.length === 1
        ? `${named(idleWithFee[0].cardId)} ما تحتاج تدفع فيها ورسومها ${sar(h.idleFees)} بالسنة؛ إذا ما تستخدم مزاياها فهي تكلّفك على الفاضي.`
        : `عندك ${cardsAr(idleWithFee.length)} ما تحتاج تدفع فيها ورسومها مع بعض ${sar(h.idleFees)} بالسنة؛ إذا ما تستخدم مزاياها فهي تكلّفك على الفاضي.`,
    );
  } else if (drag && h.cards.length > 1) {
    parts.push(`${named(drag.cardId)} رسومها أعلى من اللي تضيفه بـ${sar(-drag.adds)} بالسنة.`);
  }

  if (best && best.net - h.net > BEST_WORTH_SAYING) {
    parts.push(`لو أهندسها لك من الصفر على نفس صرفك، ترجع ${sar(best.net)} بالسنة، يعني ${sar(best.net - h.net)} أكثر.`);
  } else if (addition) {
    parts.push(`ولو أضفت ${named(addition.cardId)} تزيد ${sar(addition.gain)} بالسنة.`);
  } else if (h.net >= 0) {
    parts.push("ما لقيت بطاقة عندنا تزيدها أكثر من 100 ريال بالسنة، فهي مرتّبة.");
  }
  return { textAr: parts.join(" "), names };
}

/** A rewording is kept only when every «card name» in it is one the opinion used. */
export function opinionKept(text: string, names: string[]): boolean {
  const allowed = new Set(names);
  for (const m of text.matchAll(/«([^»]{2,80})»/g)) if (!allowed.has(m[1].trim())) return false;
  return !/راتب/.test(text);
}
