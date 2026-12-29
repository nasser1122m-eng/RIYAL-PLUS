import { createServerFn } from "@/app/shim/start";
import { z } from "zod";
import { requireUser } from "@/app/lib/auth-middleware";
import { buildCardMix, RATE_KEYS } from "@/app/lib/card-advisor.server";
import { alternativesCatalog, alternativesFor, subscriptionsFrom } from "@/app/lib/our-engine";
import { namesToAsk, summarize } from "@/lib/statement";
import { aiOn, secondOpinion } from "@/lib/statement-ai";
import { merchantKey } from "@/lib/daily";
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

const CATEGORY_KEYS = RATE_KEYS;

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
          // Adapted for ريال+: the rows come from a statement, so "today" is the last day the statement reaches.
          spent: Math.round(budgetSpent),
          asOf: transactions.reduce((latest, tx) => (String(tx.date || "") > latest ? String(tx.date) : latest), ""),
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
        // Adapted for ريال+: what the statement shows for this account in the month (no balance is read).
        spent: Math.round(
          transactions
            .filter((tx) => tx.account_id === account.id && tx.type !== "income" && String(tx.date || "").startsWith(key))
            .reduce((sum, tx) => sum + Number(tx.amount || 0), 0),
        ),
        rows: transactions.filter((tx) => tx.account_id === account.id && String(tx.date || "").startsWith(key)).length,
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

// Adapted for ريال+: a row is given its kind when the statement is read (lib/our-engine.js). This asks once more
// about the rows still without one: the names of shops only go to our server, never an amount or a date.
export const smartCategorize = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const pending = itemsOf(
      await base44.entities.Transaction.filter({ category: "uncategorized" }, { sort: "-date", limit: 200 }),
    );
    if (!pending.length) return { updated: 0 };

    const asTx = pending.map((tx) => ({ date: tx.date, merchant: tx.merchant, amount: Number(tx.amount || 0) }));
    let verdicts = {};
    try {
      if (await aiOn()) verdicts = await secondOpinion(namesToAsk(asTx, {}, []));
    } catch {
      verdicts = {};
    }
    const allowed = new Set(CATEGORY_KEYS);
    const updates = pending
      .map((tx) => ({ id: tx.id, category: verdicts[merchantKey(tx.merchant)]?.cat }))
      .filter((row) => row.category && allowed.has(row.category));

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
    const [budgetsPage, transactions] = await Promise.all([
      base44.entities.Budget.list({ limit: 50 }),
      loadTransactions(base44, { sinceMonths: 12, limit: 600 }),
    ]);
    // Adapted for ريال+: the rows come from statements, so with no month asked for the page opens on the latest
    // month that has rows. The calendar month is often still empty, and every figure would read zero.
    const latest = transactions.map((row) => String(row.date || "").slice(0, 7)).filter((value) => /^\d{4}-\d{2}$/.test(value)).sort().pop();
    const key = data.month || latest || monthKey();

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
      // Adapted for ريال+: what is spent is set against the limits he gave, kind for kind. Spending in a kind
      // with no limit is not his budget's overrun (one limit of 2,500 beside 9,948 of all spending read 398%).
      totals: { spent: limit ? rows.filter((row) => row.limit > 0).reduce((sum, row) => sum + row.spent, 0) : Math.round(total), limit },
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

// Adapted for ريال+: what repeats is found by the statement's own reading (lib/statement.ts): the same name once
// a month for about the same amount, or a company that only sells a subscription or only sends bills.
export const detectSubscriptions = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();

    const [expensesPage, existingPage] = await Promise.all([
      base44.entities.Transaction.filter({ type: "expense" }, { sort: "-date", limit: 2000 }),
      base44.entities.Subscription.list({ limit: 200 }),
    ]);

    const existing = itemsOf(existingPage);
    const txs = itemsOf(expensesPage)
      .filter((tx) => tx.merchant && Number(tx.amount || 0) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(tx.date || "")))
      .map((tx) => ({ date: tx.date, merchant: tx.merchant, amount: Number(tx.amount), ...(tx.card ? { card: tx.card } : {}) }));
    if (!txs.length) return { created: 0, total: existing.length };

    const recurring = summarize(txs, {}, [], {}).recurring.filter((row) => row.sure);
    const names = new Set(existing.map((sub) => String(sub.merchant || sub.name || "").toLowerCase()));
    const created = subscriptionsFrom(recurring, existing).filter((sub) => !names.has(String(sub.merchant).toLowerCase()));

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
      cycle: z.enum(["monthly", "yearly", "weekly", "months"]),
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

// Adapted for ريال+: a cheaper plan comes only from the prices we read ourselves from each company's page
// (lib/subs-catalog.ts). When the catalogue holds none for this payment, none is shown: no price is guessed.
export const suggestAlternatives = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ subscriptionId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const subscription = await base44.entities.Subscription.get(data.subscriptionId);
    const all = itemsOf(await base44.entities.Subscription.list({ limit: 200 })).filter((sub) => sub.status === "active");

    const rows = alternativesFor(subscription, all).map((alt) => ({ ...alt, subscription_id: subscription.id }));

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
      notes: `انتقلت إلى ${alternative.name} · توفير ${alternative.savings_per_year} ر.س بالسنة`,
      // «رجع لك» (lib/gains.ts): the saving as it was counted the day he said he moved, and what he moved to.
      saved_year: Math.round(Number(alternative.savings_per_year) || 0),
      switched_on: todayISO(),
      switched_to: alternative.name,
    });

    // Adapted for ريال+: the new row keeps what the catalogue says it is, so its own cheaper plans can be found.
    const commit = previous.commit && alternative.apply ? { ...previous.commit, ...alternative.apply } : undefined;
    const created = await base44.entities.Subscription.create({
      name: alternative.name,
      merchant: alternative.name,
      amount: Number(alternative.price || 0),
      cycle: alternative.cycle || "monthly",
      next_renewal: previous.next_renewal || nextRenewalFrom(todayISO()),
      category: previous.category || "other",
      kind: previous.kind,
      status: "active",
      confirmed: true,
      price_increase_pct: 0,
      notes: `بدل ${previous.name}`,
      ...(commit ? { commit } : {}),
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

// Adapted for ريال+: the catalogue is the site's own file of published prices (lib/subs-catalog.ts).
export const getAlternativesCatalog = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => alternativesCatalog());
