import { monthKey, monthLabel } from "@/app/lib/format";

export async function loadTransactions(base44, { sinceMonths = 6, limit = 400 } = {}) {
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - sinceMonths);
  const sinceISO = since.toISOString().slice(0, 10);

  const page = await base44.entities.Transaction.list({ sort: "-date", limit });
  const items = Array.isArray(page) ? page : page?.items ?? [];
  return items.filter((tx) => String(tx.date || "") >= sinceISO);
}

export function monthSpend(transactions, key = monthKey()) {
  const byCategory = {};
  let total = 0;
  for (const tx of transactions) {
    if (tx.type === "income") continue;
    if (!String(tx.date || "").startsWith(key)) continue;
    const category = tx.category && tx.category !== "uncategorized" ? tx.category : "other";
    byCategory[category] = (byCategory[category] || 0) + Number(tx.amount || 0);
    total += Number(tx.amount || 0);
  }
  return { byCategory, total };
}

/** What was spent on one day ("YYYY-MM-DD"). */
export function daySpend(transactions, date) {
  return transactions
    .filter((tx) => tx.type !== "income" && String(tx.date || "") === date)
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
}

/** How much of the remaining budget is safe to spend today. */
export function dailyPace({ limit = 0, spent = 0, spentToday = 0 } = {}) {
  const now = new Date();
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const daysLeft = Math.max(1, daysInMonth - now.getUTCDate() + 1);
  const left = Math.max(0, limit - spent);
  const allowance = limit ? left / daysLeft : 0;

  return {
    limit: Math.round(limit),
    left: Math.round(left),
    daysLeft,
    allowance: Math.round(allowance),
    spentToday: Math.round(spentToday),
    todayLeft: Math.round(Math.max(0, allowance - spentToday)),
    status: !limit ? "none" : spentToday > allowance ? "over" : "ok",
  };
}

/** Spend for each of the last `days` days, oldest first — the daily pace chart. */
export function recentDays(transactions, days = 7) {
  const out = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const iso = d.toISOString().slice(0, 10);
    out.push({
      date: iso,
      label: d.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { weekday: "short", timeZone: "UTC" }),
      spent: Math.round(daySpend(transactions, iso)),
      today: i === 0,
    });
  }
  return out;
}

export function monthIncome(transactions, key = monthKey()) {
  return transactions
    .filter((tx) => tx.type === "income" && String(tx.date || "").startsWith(key))
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
}

export function monthSeries(transactions, months = 6, endKey = monthKey()) {
  const [endYear, endMonth] = String(endKey).split("-").map(Number);
  const out = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(endYear, endMonth - 1 - i, 1));
    const key = monthKey(d);
    const spent = transactions
      .filter((tx) => tx.type !== "income" && String(tx.date || "").startsWith(key))
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    out.push({ month: monthLabel(key), spent: Math.round(spent) });
  }
  return out;
}

/** Annualised spend per category from the last 90 days of activity. */
export function annualSpendFrom(transactions) {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - 90);
  const sinceISO = since.toISOString().slice(0, 10);

  const byCategory = {};
  let earliest = null;
  for (const tx of transactions) {
    if (tx.type === "income") continue;
    const date = String(tx.date || "");
    if (date < sinceISO) continue;
    const category = tx.category && tx.category !== "uncategorized" ? tx.category : "other";
    byCategory[category] = (byCategory[category] || 0) + Number(tx.amount || 0);
    if (!earliest || date < earliest) earliest = date;
  }

  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const firstDay = earliest ? new Date(`${earliest}T00:00:00Z`).getTime() : today - 90 * 86400000;
  const days = Math.min(90, Math.max(30, Math.round((today - firstDay) / 86400000)));
  const factor = 365 / days;

  const annual = {};
  Object.entries(byCategory).forEach(([key, value]) => {
    annual[key] = value * factor;
  });
  return { annual, days };
}

export function monthlyEquivalent(subscription) {
  const amount = Number(subscription.amount || 0);
  if (subscription.cycle === "yearly") return amount / 12;
  if (subscription.cycle === "weekly") return amount * 4.33;
  return amount;
}