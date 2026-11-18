import type { CreditCard } from "@workspace/api-client-react";

type CapText = Partial<Pick<CreditCard, "benefitsAr" | "prosAr" | "consAr">>;

/** «سقف», «حد أقصى», or «بحد» right before a figure («بحد 200/100/100 ريال»), never «بحد أدنى» or «بحد ائتماني». */
const CAP_WORD = /(سقف|حد أقصى|الحد الأقصى|حد أعلى|الحد الأعلى|بحد\s*[0-9٠-٩])/;
const NO_CAP = /(بدون|بلا|دون|من غير)\s+(حد أقصى|سقف|حد أعلى)/;
const DIGIT = /[0-9٠-٩]/;
const REWARD_WORD = /(ريال|ر\.س|كاش ?باك|استرداد|نقاط|نقطة|أميال|ميل|%)/;
const CREDIT_LIMIT = /ائتمان/;

/**
 * Release A3 (19 Nov 2026, Data Analyst E1): the card's own line about its reward cap, for a card whose cap isn't
 * stored as a number. On ENBD Mazeed the page said «سقف الكاش باك: غير معلن» while its own benefits gave the cap, so
 * the cap row now follows that line. A line counts when it is about a cap («سقف», «حد أقصى», «بحد 200…»), names a
 * figure and a reward or riyals, and isn't about the credit limit. «بدون حد أقصى» says there is no cap.
 */
export function capLineAr(card: CapText): { kind: "cap" | "none"; line: string } | null {
  for (const line of [...(card.benefitsAr ?? []), ...(card.prosAr ?? []), ...(card.consAr ?? [])]) {
    if (CREDIT_LIMIT.test(line) || !REWARD_WORD.test(line)) continue;
    if (NO_CAP.test(line)) return { kind: "none", line };
    if (CAP_WORD.test(line) && DIGIT.test(line)) return { kind: "cap", line };
  }
  return null;
}

/** What a cap row says when no cap is stored: the benefits name one, say there is none, or the bank hasn't published one. */
export function unstoredCapAr(card: CapText): string {
  const found = capLineAr(card);
  if (!found) return "غير معلن";
  return found.kind === "none" ? "بدون سقف" : "مذكور في المزايا";
}
