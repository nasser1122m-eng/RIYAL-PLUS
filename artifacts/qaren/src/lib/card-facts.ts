import type { CreditCard } from "@workspace/api-client-react";
import { formatSAR } from "@/lib/format";
import { COUNT, countAr } from "./names";

/** One line about the yearly fee, from the bank's published numbers. */
export function feeLine(card: CreditCard): string {
  if (card.annualFee === 0) return "بدون رسوم سنوية";
  if (card.annualFee == null) return "الرسوم السنوية حسب البنك";
  if (card.firstYearFree) return `السنة الأولى مجانية، بعدها ${formatSAR(card.annualFee)}`;
  return `الرسوم السنوية: ${formatSAR(card.annualFee)}`;
}

/** Up to `max` short facts, strongest first, each straight from a field (never invented). */
export function cardFacts(card: CreditCard, max = 3): string[] {
  const out: string[] = [];
  if (card.cashbackRate) out.push(`كاش باك حتى ${card.cashbackRate}%${card.cashbackMaxMonthly ? ` (بحد ${formatSAR(card.cashbackMaxMonthly)} بالشهر)` : ""}`);
  if (card.milesProgram) out.push(card.milesPerRiyal ? `أميال ${card.milesProgram}: ${card.milesPerRiyal} لكل ريال` : `أميال ${card.milesProgram}`);
  else if (card.pointsProgram) out.push(card.pointsPerRiyal ? `نقاط ${card.pointsProgram}: ${card.pointsPerRiyal} لكل ريال` : `نقاط ${card.pointsProgram}`);
  if (card.loungeAccess) out.push(card.loungeVisitsPerYear ? `صالات المطارات: ${countAr(card.loungeVisitsPerYear, COUNT.visit)} بالسنة` : "دخول صالات المطارات");
  if (card.foreignTxFee != null) out.push(`رسوم الشراء بعملة أجنبية ${card.foreignTxFee}%`);
  if (card.minSalary) out.push(`الراتب من ${formatSAR(card.minSalary)}`);
  if (card.isIslamic) out.push("متوافقة مع أحكام الشريعة");
  return out.slice(0, max);
}
