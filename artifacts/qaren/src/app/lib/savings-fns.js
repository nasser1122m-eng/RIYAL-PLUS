import { createServerFn } from "@/app/shim/start";
import { alternativesFor } from "@/app/lib/our-engine";
import { requireUser } from "@/app/lib/auth-middleware";
import { monthlyEquivalent } from "@/app/lib/spend.server";
import { bestFor } from "@/app/lib/subscription-metrics";

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);

const MAX_CHECKED = 40; // the catalogue is on the device: every payment is looked up

/** Ranked so the most expensive and most suspicious services are compared first. */
function priority(sub) {
  const monthly = monthlyEquivalent(sub);
  const flagged = Number(sub.price_increase_pct) >= 3 ? 1 : 0;
  return monthly * (1 + flagged * 0.5);
}

/**
 * Compares the user's costliest services against cheaper plans in one pass and
 * stores the alternatives, so the dashboard can show real savings without the
 * user opening each subscription.
 */
export const suggestSavings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();

    const [subsPage, altsPage] = await Promise.all([
      base44.entities.Subscription.list({ limit: 100 }),
      base44.entities.Alternative.list({ limit: 300 }),
    ]);

    const active = itemsOf(subsPage).filter((sub) => sub.status === "active");
    // Adapted for ريال+: the catalogue is on the device and changes with each reading of the companies' pages,
    // so every active payment is looked up again and what was stored for it is replaced.
    const before = new Set(itemsOf(altsPage).map((alt) => alt.subscription_id));

    const candidates = active
      .filter((sub) => Number(sub.amount || 0) > 0)
      .sort((a, b) => priority(b) - priority(a))
      .slice(0, MAX_CHECKED);

    if (!candidates.length) return { created: 0, savings: 0, checked: 0 };

    // Adapted for ريال+: a cheaper plan comes only from the prices we read ourselves (lib/subs-catalog.ts).
    const rows = [];
    for (const sub of candidates) {
      // 24 Dec 2026, the owner: the yearly saving is to be as big as it truly can be. Of the plans offered for this
      // payment the one that saves the most is kept; the page names how near it is and what differs.
      const best = bestFor(alternativesFor(sub, active));
      if (best) rows.push({ ...best, subscription_id: sub.id });
    }

    for (const sub of candidates) if (before.has(sub.id)) await base44.entities.Alternative.deleteMany({ subscription_id: sub.id });
    if (rows.length) await base44.entities.Alternative.bulkCreate(rows);
    return {
      created: rows.filter((row) => !before.has(row.subscription_id)).length,
      found: rows.length,
      checked: candidates.length,
      savings: rows.reduce((sum, row) => sum + row.savings_per_year, 0),
    };
  });