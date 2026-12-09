import { monthlyOf } from "@/app/lib/subscription-metrics";

const DISCRETIONARY = ["dining", "entertainment", "shopping", "travel"];

/**
 * The habit profile the engine reasons from: how much the user spends each month,
 * on what, where, how it is moving, and how much of it is subscriptions.
 * The current (incomplete) month is excluded from the monthly average so a
 * half-finished month never understates the user's real pace.
 */
export function buildHabitProfile(transactions = [], activeSubs = []) {
  const expenses = transactions.filter((tx) => tx.type !== "income" && Number(tx.amount || 0) > 0);

  const byCategory = new Map();
  const byMerchant = new Map();
  const byMonth = new Map();
  let totalSpend = 0;

  for (const tx of expenses) {
    const amount = Number(tx.amount || 0);
    totalSpend += amount;

    const category = tx.category && tx.category !== "uncategorized" ? tx.category : "other";
    byCategory.set(category, (byCategory.get(category) || 0) + amount);

    if (tx.merchant) {
      const row = byMerchant.get(tx.merchant) || { merchant: tx.merchant, total: 0, count: 0 };
      row.total += amount;
      row.count += 1;
      byMerchant.set(tx.merchant, row);
    }

    const month = String(tx.date || "").slice(0, 7);
    if (month) byMonth.set(month, (byMonth.get(month) || 0) + amount);
  }

  const monthRows = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const currentKey = new Date().toISOString().slice(0, 7);
  const complete = monthRows.filter(([key]) => key !== currentKey);
  const basis = complete.length ? complete : monthRows;

  const monthlyAvg = basis.length ? basis.reduce((sum, [, value]) => sum + value, 0) / basis.length : 0;

  const categories = [...byCategory.entries()]
    .map(([category, total]) => {
      const share = totalSpend ? total / totalSpend : 0;
      return {
        category,
        total: Math.round(total),
        monthly: Math.round(share * monthlyAvg),
        annual: Math.round(share * monthlyAvg * 12),
        share: Math.round(share * 100),
      };
    })
    .sort((a, b) => b.total - a.total);

  // Compare the last two complete months: a half-finished current month always looks like a drop.
  const current = basis[basis.length - 1];
  const previous = basis[basis.length - 2];
  const trendPct = previous && previous[1] > 0 ? Math.round(((current[1] - previous[1]) / previous[1]) * 100) : null;

  const subscriptionMonthly = Math.round(activeSubs.reduce((sum, sub) => sum + monthlyOf(sub), 0));
  const discretionary = categories
    .filter((row) => DISCRETIONARY.includes(row.category))
    .reduce((sum, row) => sum + row.total, 0);

  return {
    months: Math.max(1, basis.length),
    transactionCount: expenses.length,
    totalSpend: Math.round(totalSpend),
    monthlyAvg: Math.round(monthlyAvg),
    annualSpend: Math.round(monthlyAvg * 12),
    avgTicket: Math.round(totalSpend / Math.max(1, expenses.length)),
    categories: categories.slice(0, 6),
    topMerchants: [...byMerchant.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 4)
      .map((row) => ({ merchant: row.merchant, total: Math.round(row.total), count: row.count })),
    discretionaryShare: totalSpend ? Math.round((discretionary / totalSpend) * 100) : 0,
    trend: {
      current: Math.round(current?.[1] || 0),
      previous: Math.round(previous?.[1] || 0),
      pct: trendPct,
    },
    subscriptions: {
      monthly: subscriptionMonthly,
      share: monthlyAvg ? Math.round((subscriptionMonthly / monthlyAvg) * 100) : 0,
    },
  };
}