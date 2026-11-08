import type { EarnRates } from "@workspace/db";

export const DEMO_SOURCE = "بيانات تجريبية لأغراض العرض — لم يتم التحقق منها من المصدر";

/** YYYY-MM-DD, n days from today (negative = past). */
export function inDays(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
}

export function daysAgo(n: number): Date {
  return new Date(Date.now() - n * 86_400_000);
}

export function rates(partial: Partial<EarnRates> & { other: number }): EarnRates {
  return {
    dining: partial.dining ?? partial.other,
    travel: partial.travel ?? partial.other,
    groceries: partial.groceries ?? partial.other,
    fuel: partial.fuel ?? partial.other,
    online: partial.online ?? partial.other,
    shopping: partial.shopping ?? partial.other,
    international: partial.international ?? partial.other,
    other: partial.other,
  };
}
