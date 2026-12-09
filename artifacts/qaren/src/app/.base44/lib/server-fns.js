import { createServerFn } from "@/app/shim/start";
import { z } from "zod";
import { requireUser } from "@/app/lib/auth-middleware";
import { buildCardMix } from "@/app/lib/card-advisor.server";
import { loadCardCatalog } from "@/app/lib/card-products.server";
import {
  annualSpendFrom,
  dailyPace,
  daySpend,
  loadTransactions,
  monthIncome,
  recentDays,
  monthSeries,
  monthSpend,
  monthlyEquivalent,
} from "@/app/lib/spend.server";
import { addMonths, daysUntil, monthKey, monthRange, monthTitle } from "@/app/lib/format";

const MONTH = z.string().regex(/^\d{4}-\d{2}$/);

const CATEGORY_KEYS = ["groceries", "dining", "transport", "entertainment", "bills", "shopping", "travel", "other"];

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);

const daysBetween = (a, b) => Math.abs(new Date(`${a}T00:00:00Z`) - new Date(`${b}T00:00:00Z`)) / 86400000;

const todayISO = () => new Date().toISOString().slice(0, 10);

function nextRenewalFrom(dateString) {
  let next = addMonths(dateString, 1);
  const today = todayISO();
  let guard = 0;
  while (next < today && guard < 24) {
    next = addMonths(next, 1);
    guard += 1;
  }
  return next;
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                          */
/* ------------------------------------------------------------------ */

export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ month: MONTH.optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const key = data.month || monthKey();
    const liveMonth = key === monthKey();

    const [accountsPage, budgetsPage, subsPage, cardsPage, altsPage, transactions] = await Promise.all([
      base44.entities.BankAccount.list({ sort: "-created_date", limit: 20 }),
      base44.entities.Budget.list({ limit: 50 }),
      base44.entities.Subscription.list({ sort: "next_renewal", limit: 60 }),
      loadCardCatalog(base44),
      base44.entities.Alternative.list({ limit: 200 }),
      loadTransactions(base44, { sinceMonths: 12, limit: 600 }),
    ]);

    const accounts = itemsOf(accountsPage);
    const budgets = itemsOf(budgetsPage);
    const subscriptions = itemsOf(subsPage);
    const cards = cardsPage;

    const { byCategory, total: spent } = monthSpend(transactions, key);
    const income = monthIncome(transactions, key);
    const balance = accounts.reduce((sum, account) => sum + Number(account.balance || 0), 0);
    const budgetLimit = budgets.reduce((sum, budget) => sum + Number(budget.monthly_limit || 0), 0);
    const budgetSpent = budgets.reduce((sum, budget) => sum + (byCategory[budget.category] || 0), 0);
    const daily = liveMonth
      ? {
          ...dailyPace({
            limit: budgetLimit,
            spent: budgetSpent,
            spentToday: daySpend(transactions, todayISO()),
          }),
          series: recentDays(transactions, 7),
        }
      : {
          limit: budgetLimit,
          left: Math.max(0, Math.round(budgetLimit - budgetSpent)),
          spent: Math.round(budgetSpent),
          spentToday: 0,
          daysLeft: 0,
          allowance: 0,
          todayLeft: 0,
          status: "past",
          series: [],
        };

    const budgetRows = budgets
      .map((budget) => {
        const limit = Number(budget.monthly_limit || 0);
        const categorySpent = byCategory[budget.category] || 0;
        const pct = limit ? Math.round((categorySpent / limit) * 100) : 0;
        return {
          category: budget.category,
          limit,
          spent: Math.round(categorySpent),
          pct,
          status: pct >= 100 ? "over" : pct >= 80 ? "near" : "ok",
        };
      })
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 6);

    const { annual } = annualSpendFrom(transactions);
    const mix = buildCardMix(cards, annual);

    const activeSubs = subscriptions.filter((sub) => sub.status === "active");
    const monthlyCost = activeSubs.reduce((sum, sub) => sum + monthlyEquivalent(sub), 0);

    const activeIds = new Set(activeSubs.map((sub) => sub.id));
    const alternatives = itemsOf(altsPage).filter((alt) => activeIds.has(alt.subscription_id));

    const flagged = [];
    let subscriptionSavings = 0;
    for (const sub of activeSubs) {
      const daysSinceUse = sub.last_used_date ? -daysUntil(sub.last_used_date) : null;
      if (daysSinceUse != null && daysSinceUse >= 45) {
        flagged.push({
          id: sub.id,
          name: sub.name,
          amount: Number(sub.amount || 0),
          reason: "unused",
          detail: `${daysSinceUse} يوماً`,
        });
        subscriptionSavings += monthlyEquivalent(sub) * 12;
      }
      if (Number(sub.price_increase_pct) >= 3) {
        flagged.push({
          id: sub.id,
          name: sub.name,
          amount: Number(sub.amount || 0),
          reason: "price",
          detail: `${Math.round(sub.price_increase_pct)}%`,
        });
      }
    }

    const upcoming = activeSubs
      .filter((sub) => sub.next_renewal && daysUntil(sub.next_renewal) >= 0)
      .sort((a, b) => String(a.next_renewal).localeCompare(String(b.next_renewal)))
      .slice(0, 2)
      .map((sub) => ({ id: sub.id, name: sub.name, amount: Number(sub.amount || 0), next_renewal: sub.next_renewal }));

    const categoryBreakdown = Object.entries(byCategory)
      .map(([category, amount]) => ({ category, spent: Math.round(amount) }))
      .filter((row) => row.spent > 0)
      .sort((a, b) => b.spent - a.spent);

    const topCategories = categoryBreakdown.slice(0, 4);

    return {
      hasAccounts: accounts.length > 0 || transactions.length > 0,
      month: key,
      monthTitle: monthTitle(key),
      isCurrentMonth: liveMonth,
      categories: topCategories,
      categoryBreakdown,
      accounts: accounts.map((account) => ({
        id: account.id,
        institution: account.institution,
        account_name: account.account_name,
        account_type: account.account_type,
        mask: account.mask,
        balance: Number(account.balance || 0),
        color: account.color,
      })),
      totals: {
        balance: Math.round(balance),
        accountCount: accounts.length,
        income: Math.round(income),
        spent: Math.round(spent),
        budgetLimit: Math.round(budgetLimit),
        budgetSpent: Math.round(budgetSpent),
      },
      series: monthSeries(transactions, 6, key),
      daily,
      budgets: budgetRows,
      recent: transactions.slice(0, 6).map((tx) => ({
        id: tx.id,
        merchant: tx.merchant,
        category: tx.category,
        amount: Number(tx.amount || 0),
        date: tx.date,
        type: tx.type,
      })),
      cardMix: {
        cards: mix.cards,
        savings: mix.savings,
        fees: mix.fees,
        baseline: mix.baseline,
        totalSpend: mix.totalSpend,
      },
      subscriptions: {
        activeCount: activeSubs.length,
        monthlyCost: Math.round(monthlyCost),
        flagged: flagged.slice(0, 4),
        next: upcoming,
        savings: Math.round(subscriptionSavings),
        alternatives: {
          count: alternatives.length,
          savings: Math.round(alternatives.reduce((sum, alt) => sum + Number(alt.savings_per_year || 0), 0)),
        },
      },
      uncategorized: transactions.filter((tx) => tx.category === "uncategorized").length,
    };
  });

/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* AI categorisation                                                  */
/* ------------------------------------------------------------------ */

export const smartCategorize = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const pending = itemsOf(
      await base44.entities.Transaction.filter({ category: "uncategorized" }, { sort: "-date", limit: 80 }),
    );
    if (!pending.length) return { updated: 0 };

    const merchants = [...new Set(pending.map((tx) => tx.merchant).filter(Boolean))].slice(0, 60);
    if (!merchants.length) return { updated: 0 };

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `You categorise bank transactions for a Saudi personal finance app.
Assign each merchant below to exactly one of these categories: ${CATEGORY_KEYS.join(", ")}.
Merchants are real Saudi and international brands; reason about what they sell.
groceries = supermarkets and food shops, dining = restaurants, cafes and food delivery,
transport = ride-hailing, fuel and parking, entertainment = streaming, cinema and events,
bills = telecom, utilities and insurance, shopping = retail and e-commerce,
travel = flights and hotels, other = anything else (pharmacy, gym, government fees).
Merchants: ${JSON.stringify(merchants)}`,
      response_json_schema: {
        type: "object",
        properties: {
          assignments: {
            type: "array",
            items: {
              type: "object",
              properties: { merchant: { type: "string" }, category: { type: "string" } },
              required: ["merchant", "category"],
            },
          },
        },
        required: ["assignments"],
      },
    });

    const allowed = new Set(CATEGORY_KEYS);
    const lookup = new Map();
    for (const entry of result?.assignments ?? []) {
      if (entry?.merchant && allowed.has(entry.category)) lookup.set(String(entry.merchant), entry.category);
    }

    const updates = pending
      .filter((tx) => lookup.has(tx.merchant))
      .map((tx) => ({ id: tx.id, category: lookup.get(tx.merchant) }));

    if (updates.length) await base44.entities.Transaction.bulkUpdate(updates);
    return { updated: updates.length };
  });

/* ------------------------------------------------------------------ */
/* Budgets                                                            */
/* ------------------------------------------------------------------ */

export const getBudgets = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ month: MONTH.optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const key = data.month || monthKey();

    const [budgetsPage, transactions] = await Promise.all([
      base44.entities.Budget.list({ limit: 50 }),
      loadTransactions(base44, { sinceMonths: 12, limit: 600 }),
    ]);

    const budgets = itemsOf(budgetsPage);
    const { byCategory, total } = monthSpend(transactions, key);
    const map = new Map(budgets.map((budget) => [budget.category, budget]));

    const rows = CATEGORY_KEYS.map((category) => {
      const budget = map.get(category);
      const limit = Number(budget?.monthly_limit || 0);
      const spent = Math.round(byCategory[category] || 0);
      const pct = limit ? Math.round((spent / limit) * 100) : 0;
      return {
        budgetId: budget?.id ?? null,
        category,
        limit,
        spent,
        pct,
        status: !limit ? "none" : pct >= 100 ? "over" : pct >= 80 ? "near" : "ok",
      };
    });

    const limit = rows.reduce((sum, row) => sum + row.limit, 0);

    return {
      rows,
      totals: { spent: Math.round(total), limit },
      month: key,
      monthTitle: monthTitle(key),
      daily:
        key === monthKey()
          ? dailyPace({ limit, spent: total, spentToday: daySpend(transactions, todayISO()) })
          : null,
    };
  });

/* ------------------------------------------------------------------ */
/* Statement months                                                   */
/* ------------------------------------------------------------------ */

export const listMonths = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const [statementsPage, transactionsPage] = await Promise.all([
      base44.entities.Statement.list({ sort: "-month", limit: 60 }),
      base44.entities.Transaction.list({ sort: "-date", limit: 600 }),
    ]);

    const byMonth = new Map();
    for (const row of itemsOf(transactionsPage)) {
      const key = String(row.date || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(key)) continue;
      const entry = byMonth.get(key) || { month: key, count: 0, spent: 0, institutions: [], active: false };
      entry.count += 1;
      if (row.type !== "income") entry.spent += Number(row.amount || 0);
      byMonth.set(key, entry);
    }

    for (const statement of itemsOf(statementsPage)) {
      if (!statement.month) continue;
      const entry = byMonth.get(statement.month) || {
        month: statement.month,
        count: 0,
        spent: 0,
        institutions: [],
        active: false,
      };
      if (statement.institution && !entry.institutions.includes(statement.institution)) {
        entry.institutions.push(statement.institution);
      }
      entry.active = entry.active || Boolean(statement.is_active);
      if (!entry.count) entry.count = Number(statement.transaction_count || 0);
      if (!entry.spent) entry.spent = Number(statement.total_spent || 0);
      byMonth.set(statement.month, entry);
    }

    const current = monthKey();
    if (!byMonth.has(current)) {
      byMonth.set(current, { month: current, count: 0, spent: 0, institutions: [], active: false });
    }

    return {
      current,
      months: [...byMonth.values()]
        .map((row) => ({ ...row, spent: Math.round(row.spent), label: monthTitle(row.month) }))
        .sort((a, b) => b.month.localeCompare(a.month)),
    };
  });

/* ------------------------------------------------------------------ */
/* Card advisor                                                       */
/* ------------------------------------------------------------------ */

export const recommendCards = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const [cards, transactions] = await Promise.all([
      loadCardCatalog(base44),
      loadTransactions(base44, { sinceMonths: 4, limit: 400 }),
    ]);
    const { annual, days } = annualSpendFrom(transactions);
    const mix = buildCardMix(cards, annual);

    return { mix, catalog: cards, days, annual };
  });

/* ------------------------------------------------------------------ */
/* Subscriptions                                                      */
/* ------------------------------------------------------------------ */

export const detectSubscriptions = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();

    const [expensesPage, existingPage] = await Promise.all([
      base44.entities.Transaction.filter({ type: "expense" }, { sort: "-date", limit: 400 }),
      base44.entities.Subscription.list({ limit: 100 }),
    ]);

    const expenses = itemsOf(expensesPage);
    const existing = itemsOf(existingPage);
    const known = new Set(existing.map((sub) => String(sub.name || "").toLowerCase()));

    const groups = new Map();
    for (const tx of expenses) {
      if (!tx.merchant) continue;
      const list = groups.get(tx.merchant) || [];
      list.push(tx);
      groups.set(tx.merchant, list);
    }

    const created = [];
    for (const [merchant, list] of groups) {
      if (known.has(merchant.toLowerCase())) continue;
      if (list.length < 2) continue;

      const sorted = [...list]
        .filter((tx) => Number(tx.amount || 0) > 0)
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
      if (sorted.length < 2) continue;

      // The recurring price is the amount that repeats most often; a subscription must
      // charge that price at least twice and for at least 40% of its charges.
      let level = null;
      for (const candidate of sorted) {
        const price = Number(candidate.amount || 0);
        const group = sorted.filter((tx) => Math.abs(Number(tx.amount || 0) - price) <= price * 0.03);
        if (!level || group.length > level.group.length) level = { price, group };
      }
      if (!level || level.group.length < 2) continue;
      if (level.group.length / sorted.length < 0.4) continue;

      const span = daysBetween(level.group[0].date, level.group[level.group.length - 1].date);
      if (span < 18) continue;

      // The current price is the newest charge close to that level, so an increase is caught.
      const nearLevel = sorted.filter(
        (tx) => Math.abs(Number(tx.amount || 0) - level.price) <= level.price * 0.3,
      );
      const latest = nearLevel[nearLevel.length - 1];
      const current = Number(latest.amount || 0);
      if (current <= 0) continue;

      const increase = ((current - Number(level.group[0].amount || 0)) / Number(level.group[0].amount || 1)) * 100;
      if (increase > 60) continue;

      const usage = sorted.filter((tx) => Math.abs(Number(tx.amount || 0) - current) > current * 0.2);

      created.push({
        name: merchant,
        merchant,
        amount: current,
        cycle: "monthly",
        next_renewal: nextRenewalFrom(latest.date),
        category: latest.category && latest.category !== "uncategorized" ? latest.category : "other",
        status: "active",
        confirmed: false,
        price_increase_pct: increase > 2 ? Math.round(increase) : 0,
        last_used_date: usage.length ? usage[usage.length - 1].date : null,
      });
    }

    if (created.length) await base44.entities.Subscription.bulkCreate(created);
    return { created: created.length, total: existing.length + created.length };
  });

/**
 * Detected subscriptions the reader could not settle on its own: each one comes
 * with the questions the user answers to confirm it.
 */
export const getReviewQueue = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ month: MONTH.optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const key = data.month || monthKey();

    const [subsPage, billsPage] = await Promise.all([
      base44.entities.Subscription.filter({ confirmed: false }, { sort: "-created_date", limit: 40 }),
      base44.entities.Transaction.filter({ category: "bills" }, { sort: "-date", limit: 200 }),
    ]);

    const items = itemsOf(subsPage)
      .filter((sub) => sub.status === "active")
      .map((sub) => ({
        id: sub.id,
        name: sub.name,
        amount: Number(sub.amount || 0),
        category: sub.category || "other",
        cycle: sub.cycle || "monthly",
        next_renewal: sub.next_renewal || null,
        price_increase_pct: Number(sub.price_increase_pct || 0),
      }));

    const bills = itemsOf(billsPage).filter((tx) => String(tx.date || "").startsWith(key));

    return {
      month: key,
      monthTitle: monthTitle(key),
      items,
      bills: {
        count: bills.length,
        total: Math.round(bills.reduce((sum, tx) => sum + Number(tx.amount || 0), 0)),
        rows: bills.slice(0, 5).map((tx) => ({
          id: tx.id,
          merchant: tx.merchant,
          amount: Number(tx.amount || 0),
          date: tx.date,
        })),
      },
    };
  });

/** Saves the user's answers for one detected subscription. */
export const answerReview = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1),
      status: z.enum(["active", "cancelled"]),
      cycle: z.enum(["monthly", "yearly", "weekly"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    await base44.entities.Subscription.update(data.id, {
      status: data.status,
      cycle: data.cycle,
      confirmed: true,
    });
    return { ok: true };
  });

export const suggestAlternatives = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ subscriptionId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const subscription = await base44.entities.Subscription.get(data.subscriptionId);

    const cycleLabel = subscription.cycle === "yearly" ? "per year" : subscription.cycle === "weekly" ? "per week" : "per month";

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `A user in Saudi Arabia pays for "${subscription.name}" (category: ${subscription.category}) at ${subscription.amount} SAR ${cycleLabel}.
Suggest 2 or 3 genuinely cheaper alternatives available in Saudi Arabia that cover the same need.
Rules:
- Only real, currently available services or plans (global or regional), with realistic SAR prices.
- Each alternative must be cheaper than the current ${subscription.amount} SAR ${cycleLabel}.
- "price" is the monthly-equivalent price in SAR as a number.
- "reason" is one short sentence (max 90 characters) explaining the saving or the trade-off.
- Never suggest cancelling without a replacement.
Return JSON only.`,
      response_json_schema: {
        type: "object",
        properties: {
          alternatives: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                price: { type: "number" },
                reason: { type: "string" },
              },
              required: ["name", "price", "reason"],
            },
          },
        },
        required: ["alternatives"],
      },
    });

    const currentMonthly = monthlyEquivalent(subscription);
    const rows = (result?.alternatives ?? [])
      .filter((alt) => alt?.name && Number(alt.price) > 0 && Number(alt.price) < currentMonthly)
      .slice(0, 3)
      .map((alt) => ({
        subscription_id: subscription.id,
        name: String(alt.name).slice(0, 80),
        price: Math.round(Number(alt.price) * 100) / 100,
        cycle: "monthly",
        savings_per_year: Math.round((currentMonthly - Number(alt.price)) * 12),
        reason: String(alt.reason || "").slice(0, 200),
      }));

    await base44.entities.Alternative.deleteMany({ subscription_id: subscription.id });
    const alternatives = rows.length ? await base44.entities.Alternative.bulkCreate(rows) : [];
    return { alternatives: Array.isArray(alternatives) ? alternatives : [] };
  });

export const switchToAlternative = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ alternativeId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const alternative = await base44.entities.Alternative.get(data.alternativeId);
    const previous = await base44.entities.Subscription.get(alternative.subscription_id);

    await base44.entities.Subscription.update(previous.id, {
      status: "switched",
      notes: `Switched to ${alternative.name} — saves ${alternative.savings_per_year} SAR a year`,
    });

    const created = await base44.entities.Subscription.create({
      name: alternative.name,
      merchant: alternative.name,
      amount: Number(alternative.price || 0),
      cycle: alternative.cycle || "monthly",
      next_renewal: nextRenewalFrom(todayISO()),
      category: previous.category || "other",
      status: "active",
      confirmed: true,
      price_increase_pct: 0,
      notes: `Replaced ${previous.name}`,
    });

    return { subscription: created, previous: previous.name };
  });

/* ------------------------------------------------------------------ */
/* Transactions                                                       */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Renewal reminders                                                  */
/* ------------------------------------------------------------------ */

const RENEWAL_WINDOW_DAYS = 5;

export const getRenewalAlerts = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const subs = itemsOf(
      await base44.entities.Subscription.filter({ status: "active" }, { sort: "next_renewal", limit: 100 }),
    );

    const alerts = subs
      .filter((sub) => sub.next_renewal)
      .map((sub) => ({
        id: sub.id,
        name: sub.name,
        amount: Number(sub.amount || 0),
        cycle: sub.cycle || "monthly",
        next_renewal: sub.next_renewal,
        days: daysUntil(sub.next_renewal),
      }))
      .filter((row) => row.days >= 0 && row.days <= RENEWAL_WINDOW_DAYS)
      .sort((a, b) => a.days - b.days);

    return {
      alerts,
      total: alerts.reduce((sum, row) => sum + row.amount, 0),
      window: RENEWAL_WINDOW_DAYS,
    };
  });

/* ------------------------------------------------------------------ */
/* Transactions                                                       */
/* ------------------------------------------------------------------ */

export const listTransactions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      category: z.string().max(30).optional(),
      search: z.string().max(80).optional(),
      month: MONTH.optional(),
      sort: z.enum(["-date", "date", "category"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const query = {};
    if (data.category && data.category !== "all") query.category = data.category;
    if (data.month) {
      const { start, end } = monthRange(data.month);
      query.date = { $gte: start, $lte: end };
    }

    const page = await base44.entities.Transaction.filter(query, { sort: data.sort || "-date", limit: 300 });
    let items = itemsOf(page);
    if (data.search) {
      const needle = data.search.trim().toLowerCase();
      items = items.filter((tx) => String(tx.merchant || "").toLowerCase().includes(needle));
    }

    return {
      items: items.slice(0, 80).map((tx) => ({
        id: tx.id,
        merchant: tx.merchant,
        category: tx.category,
        amount: Number(tx.amount || 0),
        date: tx.date,
        type: tx.type,
        account_id: tx.account_id,
      })),
      total: items.length,
    };
  });

/* ------------------------------------------------------------------ */
/* Market alternatives catalog                                        */
/* ------------------------------------------------------------------ */

const ALTERNATIVES_CATALOG_URL =
  "https://base44.app/api/apps/6b17b3249fca6de3620282aa/files/mp/public/6b17b3249fca6de3620282aa/5f6fdbbbdba245ad8954948c54ab57e7_alternatives-catalog.json";

export const getAlternativesCatalog = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => {
    const response = await fetch(ALTERNATIVES_CATALOG_URL);
    if (!response.ok) throw new Error("تعذّر تحميل دليل البدائل");
    return response.json();
  });