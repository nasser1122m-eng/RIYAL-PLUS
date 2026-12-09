import { createServerFn } from "@/app/shim/start";
import { requireUser } from "@/app/lib/auth-middleware";
import { monthlyEquivalent } from "@/app/lib/spend.server";

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);

const MAX_CHECKED = 3;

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
    const covered = new Set(itemsOf(altsPage).map((alt) => alt.subscription_id));

    const candidates = active
      .filter((sub) => !covered.has(sub.id) && Number(sub.amount || 0) > 0)
      .sort((a, b) => priority(b) - priority(a))
      .slice(0, MAX_CHECKED);

    if (!candidates.length) return { created: 0, savings: 0, checked: 0 };

    const priced = candidates.map((sub) => ({
      service: sub.name,
      category: sub.category || "other",
      monthly_sar: Math.round(monthlyEquivalent(sub) * 100) / 100,
    }));

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `A user in Saudi Arabia pays for these recurring services:
${JSON.stringify(priced)}

For each service, suggest ONE genuinely cheaper alternative available in Saudi Arabia that covers the same need.
Rules:
- Only real, currently available services or plans, with realistic SAR prices.
- The alternative must cost less per month than the service's monthly_sar.
- "service" must repeat the given service name exactly.
- "reason" is one short sentence (max 90 characters) about the saving or the trade-off.
- Never suggest simply cancelling; only a replacement plan.
Return JSON only.`,
      response_json_schema: {
        type: "object",
        properties: {
          suggestions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                service: { type: "string" },
                alternative: { type: "string" },
                price: { type: "number" },
                reason: { type: "string" },
              },
              required: ["service", "alternative", "price", "reason"],
            },
          },
        },
        required: ["suggestions"],
      },
    });

    const byName = new Map(candidates.map((sub) => [String(sub.name).toLowerCase(), sub]));
    const rows = [];
    for (const entry of result?.suggestions ?? []) {
      const sub = byName.get(String(entry?.service || "").toLowerCase());
      const price = Number(entry?.price || 0);
      if (!sub || price <= 0) continue;
      const current = monthlyEquivalent(sub);
      if (price >= current) continue;
      rows.push({
        subscription_id: sub.id,
        name: String(entry.alternative).slice(0, 80),
        price: Math.round(price * 100) / 100,
        cycle: "monthly",
        savings_per_year: Math.round((current - price) * 12),
        reason: String(entry.reason || "").slice(0, 200),
      });
    }

    if (rows.length) await base44.entities.Alternative.bulkCreate(rows);
    return {
      created: rows.length,
      checked: candidates.length,
      savings: rows.reduce((sum, row) => sum + row.savings_per_year, 0),
    };
  });