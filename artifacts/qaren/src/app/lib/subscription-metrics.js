import { daysUntil } from "@/app/lib/format";

/** Normalised monthly price of a subscription, whatever its billing cycle. */
export function monthlyOf(sub) {
  const amount = Number(sub?.amount || 0);
  if (sub?.cycle === "yearly") return amount / 12;
  if (sub?.cycle === "weekly") return amount * 4.33;
  return amount;
}

/** Price rise or no activity for 45+ days — the ones worth reviewing. */
export function isFlagged(sub) {
  if (sub?.status !== "active") return false;
  const daysSinceUse = sub.last_used_date ? -daysUntil(sub.last_used_date) : null;
  return Number(sub.price_increase_pct) >= 3 || (daysSinceUse != null && daysSinceUse >= 45);
}

/** Alternatives grouped by the subscription they belong to. */
export function groupAlternatives(alternatives = []) {
  const map = new Map();
  for (const alt of alternatives) {
    const list = map.get(alt.subscription_id) || [];
    list.push(alt);
    map.set(alt.subscription_id, list);
  }
  return map;
}

/**
 * The alternative a commitment's saving is counted on, or null: the one that saves the most per year among those
 * that are his plan or nearly it. A phone plan that is only close to his (tier "close": less internet or minutes,
 * for a big difference in price) is counted only when there is nothing nearer, so the figure the page opens on
 * never rests on a smaller plan while a like-for-like one exists (23 Dec 2026).
 */
export function bestFor(list = []) {
  if (!list.length) return null;
  const far = (alt) => (alt.tier === "close" ? 1 : 0);
  return [...list].sort((a, b) => far(a) - far(b) || Number(b.savings_per_year || 0) - Number(a.savings_per_year || 0))[0];
}

/** Monthly cost per category, biggest first. */
export function categoryRows(subs = []) {
  const map = new Map();
  for (const sub of subs) {
    const category = sub.category || "other";
    const row = map.get(category) || { category, monthly: 0, count: 0 };
    row.monthly += monthlyOf(sub);
    row.count += 1;
    map.set(category, row);
  }
  return [...map.values()].sort((a, b) => b.monthly - a.monthly);
}

/** Active subscriptions paired with their best known cheaper alternative. */
export function savingsRows(activeSubs = [], alternativesBySub = new Map()) {
  return activeSubs
    .map((sub) => ({ sub, best: bestFor(alternativesBySub.get(sub.id) || []) }))
    .filter((row) => row.best)
    .sort((a, b) => Number(b.best.savings_per_year || 0) - Number(a.best.savings_per_year || 0));
}