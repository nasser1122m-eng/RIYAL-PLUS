import { createServerFn } from "@/app/shim/start";
import { requireUser } from "@/app/lib/auth-middleware";
import { buildCardMix } from "@/app/lib/card-advisor.server";
import { loadCardCatalog } from "@/app/lib/card-products.server";
import { buildHabitProfile } from "@/app/lib/engine.server";
import { annualSpendFrom, loadTransactions, monthlyEquivalent } from "@/app/lib/spend.server";
import { groupAlternatives, monthlyOf, savingsRows } from "@/app/lib/subscription-metrics";

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);

/** How many services one automatic comparison pass may price. */
const MAX_CHECKED = 8;

/**
 * One analysis for the whole app: habit profile → optimal card wallet →
 * cheaper plans for the subscriptions that already have alternatives.
 */
export const getEngine = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();

    const [transactions, catalog, subsPage, altsPage] = await Promise.all([
      loadTransactions(base44, { sinceMonths: 6, limit: 500 }),
      loadCardCatalog(base44),
      base44.entities.Subscription.list({ limit: 100 }),
      base44.entities.Alternative.list({ limit: 300 }),
    ]);

    const active = itemsOf(subsPage).filter((sub) => sub.status === "active");
    const habits = buildHabitProfile(transactions, active);

    const { annual, days } = annualSpendFrom(transactions);
    const cardPlan = buildCardMix(catalog, annual);

    const bySub = groupAlternatives(itemsOf(altsPage));
    const rows = savingsRows(active, bySub);
    const subscriptionSavings = rows.reduce((sum, row) => sum + Number(row.best.savings_per_year || 0), 0);

    return {
      habits,
      days,
      cardPlan,
      subscriptions: {
        activeCount: active.length,
        monthlyCost: Math.round(active.reduce((sum, sub) => sum + monthlyOf(sub), 0)),
        savings: Math.round(subscriptionSavings),
        pending: active.filter((sub) => Number(sub.amount || 0) > 0 && !bySub.has(sub.id)).length,
        opportunities: rows.slice(0, 5).map(({ sub, best }) => ({
          id: sub.id,
          name: sub.name,
          monthly: Math.round(monthlyOf(sub)),
          alternative: best.name,
          price: Number(best.price || 0),
          savings: Number(best.savings_per_year || 0),
          reason: best.reason || "",
        })),
      },
      savings: Math.round(Number(cardPlan.savings || 0) + subscriptionSavings),
    };
  });

/**
 * Automatic cheaper-plan search: prices every active subscription that has no
 * alternative yet in a single pass and stores the result.
 */
export const findMissingAlternatives = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();

    const [subsPage, altsPage] = await Promise.all([
      base44.entities.Subscription.list({ limit: 100 }),
      base44.entities.Alternative.list({ limit: 300 }),
    ]);

    const active = itemsOf(subsPage).filter((sub) => sub.status === "active" && Number(sub.amount || 0) > 0);
    const covered = new Set(itemsOf(altsPage).map((alt) => alt.subscription_id));

    const candidates = active
      .filter((sub) => !covered.has(sub.id))
      .sort((a, b) => monthlyEquivalent(b) - monthlyEquivalent(a))
      .slice(0, MAX_CHECKED);

    if (!candidates.length) return { created: 0, checked: 0, savings: 0 };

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