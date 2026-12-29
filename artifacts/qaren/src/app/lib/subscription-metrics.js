import { daysUntil } from "@/app/lib/format";
import { perMonth } from "@/lib/cycle";

/** Normalised monthly price of a subscription, whatever its billing cycle. */
export function monthlyOf(sub) {
  return perMonth(sub);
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
 * The alternative that saves the most a year, or null. Until 24 Dec 2026 a plan only close to his (tier "close")
 * was counted last; the owner then asked for the biggest saving. Each one offered has passed its floors
 * (lib/subs-catalog.ts), and the page says beside it what differs from his plan.
 */
export function bestFor(list = []) {
  return [...list].sort((a, b) => Number(b.savings_per_year || 0) - Number(a.savings_per_year || 0))[0] ?? null;
}

/**
 * Whether a suggestion leaves him what he has (29 Dec 2026, the owner: the ones that cost him something are shown
 * apart and stay out of the big figure). The engine says so itself (`keeps`); a suggestion kept before it did is
 * read from how near its plan is to his.
 */
export const keepsHis = (alt) => (alt?.keeps != null ? Boolean(alt.keeps) : alt?.tier === "same" || alt?.tier === "near");

/** The biggest saving among the suggestions that leave him what he has, or null. */
export const sureFor = (list = []) => bestFor(list.filter(keepsHis));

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

/**
 * Active subscriptions paired with the cheaper alternative the page leads with: the one that leaves him what he has
 * when there is one (`sure`), else the biggest saving, which then costs him something. `more` is what another
 * suggestion would save a year on top of it, if he accepts what differs. The sure ones come first.
 */
export function savingsRows(activeSubs = [], alternativesBySub = new Map()) {
  return activeSubs
    .map((sub) => {
      const list = alternativesBySub.get(sub.id) || [];
      const top = bestFor(list);
      const sure = sureFor(list);
      const best = sure ?? top;
      return { sub, best, sure: Boolean(sure), more: sure && top ? Math.max(0, Number(top.savings_per_year || 0) - Number(sure.savings_per_year || 0)) : 0 };
    })
    .filter((row) => row.best)
    .sort((a, b) => Number(b.sure) - Number(a.sure) || Number(b.best.savings_per_year || 0) - Number(a.best.savings_per_year || 0));
}

/** The two figures of a year: what he keeps with nothing given up, and what more he could keep if he accepts a difference. */
export function savingsSplit(rows = []) {
  let sure = 0;
  let more = 0;
  for (const row of rows) {
    const saving = Number(row.best.savings_per_year || 0);
    if (row.sure) {
      sure += saving;
      more += row.more;
    } else more += saving;
  }
  return { sure, more };
}
