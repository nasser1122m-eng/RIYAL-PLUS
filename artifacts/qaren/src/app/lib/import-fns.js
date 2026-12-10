import { createServerFn } from "@/app/shim/start";
import { z } from "zod";
import { requireUser } from "@/app/lib/auth-middleware";
import { BANKS } from "@/app/lib/banks";
import { monthTitle } from "@/app/lib/format";

const Row = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  merchant: z.string().min(1).max(120),
  description: z.string().max(200).optional(),
  amount: z.number().positive().max(1000000),
  type: z.enum(["expense", "income"]),
  card: z.string().max(40).optional(),
  // Adapted for ريال+: the kind of spending is known when the statement is read (lib/our-engine.js).
  category: z.string().max(24).optional(),
});

const TYPE_LABEL = { current: "Current account", savings: "Savings account", credit: "Credit card" };

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);

/** The name the statement for trying is filed under. */
export const SAMPLE_BANK = "كشف تجريبي";

/** Example monthly limits that come with the statement for trying. */
const SAMPLE_LIMITS = [
  ["groceries", 3000],
  ["dining", 1200],
  ["fuel", 600],
  ["online", 1500],
  ["shopping", 2200],
  ["bills", 2000],
  ["subscriptions", 500],
];

/** Takes the statement for trying, and everything worked out from it, off the device. */
export async function clearSample(base44) {
  const accounts = itemsOf(await base44.entities.BankAccount.filter({ institution: SAMPLE_BANK }));
  if (!accounts.length) return false;
  for (const account of accounts) {
    await base44.entities.Transaction.deleteMany({ account_id: account.id });
    await base44.entities.BankAccount.delete(account.id);
  }
  await base44.entities.Statement.deleteMany({ institution: SAMPLE_BANK });
  // The limits set beside the sample, for showing the budgets page, go with it. His own limits stay.
  await base44.entities.Budget.deleteMany({ sample: true });
  // What repeats was found in the sample's rows: it goes with them.
  await base44.entities.Alternative.deleteMany({});
  await base44.entities.Subscription.deleteMany({});
  return true;
}

/**
 * Imports a bank statement the user exported as CSV: files the rows under the
 * bank's account (created on first import), adds the transactions, and opens the
 * statement month the rows belong to — closing the previously active one.
 */
export const importBankStatement = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      institution: z.string().min(2).max(60),
      account_type: z.enum(["current", "savings", "credit"]),
      file_name: z.string().max(160).optional(),
      rows: z.array(Row).min(1).max(3000),
    }),
  )
  .handler(async ({ data, context }) => {
    const all = data.rows.length;
    const base44 = context.getBase44();
    const bank = BANKS.find((entry) => entry.name === data.institution) || { name: data.institution, color: "#F36B4F" };

    // Adapted for ريال+: the statement for trying leaves in one go when he brings his own.
    if (data.institution !== SAMPLE_BANK) await clearSample(base44);

    const accounts = await base44.entities.BankAccount.list({ limit: 20 });
    const items = itemsOf(accounts);
    let account = items.find((entry) => entry.institution === bank.name);

    // Adapted for ريال+: a statement's rows are what he paid. His balance and his account's number are not read,
    // so neither is kept or shown (the design's version made both up from the rows).
    if (account) {
      await base44.entities.BankAccount.update(account.id, { last_synced: new Date().toISOString() });
    } else {
      account = await base44.entities.BankAccount.create({
        institution: bank.name,
        account_name: TYPE_LABEL[data.account_type],
        account_type: data.account_type,
        mask: "",
        balance: 0,
        currency: "SAR",
        color: bank.color,
        status: "connected",
        last_synced: new Date().toISOString(),
      });
    }

    // Adapted for ريال+: a statement uploaded twice, or two statements that overlap, add no row a second time. A
    // row is the same when its day, its name and its amount are; two such rows on one statement are both kept.
    const have = new Map();
    for (const tx of itemsOf(await base44.entities.Transaction.filter({ account_id: account.id }, { limit: 0 }))) {
      const key = `${tx.date}|${tx.merchant}|${Number(tx.amount).toFixed(2)}`;
      have.set(key, (have.get(key) || 0) + 1);
    }
    const fresh = [];
    for (const row of data.rows) {
      const key = `${row.date}|${row.merchant}|${Number(row.amount).toFixed(2)}`;
      const left = have.get(key) || 0;
      if (left > 0) have.set(key, left - 1);
      else fresh.push(row);
    }
    if (fresh.length) await base44.entities.Transaction.bulkCreate(fresh.map((row) => ({ ...row, account_id: account.id })));

    // 10 Dec 2026, the owner's word (example data to take pictures of the pages): the statement for trying comes
    // with example limits, so the overview and the budgets page show what they do. They are marked as the
    // sample's, the page says the figures are a sample's, and they leave with it. Never beside his own statement,
    // and never over limits he set himself.
    if (data.institution === SAMPLE_BANK && itemsOf(await base44.entities.Budget.list({ limit: 50 })).length === 0) {
      await base44.entities.Budget.bulkCreate(SAMPLE_LIMITS.map(([category, monthly_limit]) => ({ category, monthly_limit, alert_at: 80, sample: true })));
    }

    // The month to open: the latest one the statement really covers (a statement often ends a few days into a month).
    const perMonth = new Map();
    for (const row of data.rows) {
      const key = row.date.slice(0, 7);
      perMonth.set(key, (perMonth.get(key) || 0) + 1);
    }
    const busiest = Math.max(...perMonth.values());
    const month = [...perMonth.entries()].filter(([, count]) => count >= busiest * 0.3).map(([key]) => key).sort().pop();
    data = { ...data, rows: fresh.filter((row) => row.date.startsWith(month)) };

    const spent = data.rows.filter((row) => row.type === "expense").reduce((sum, row) => sum + Number(row.amount), 0);
    const income = data.rows.filter((row) => row.type === "income").reduce((sum, row) => sum + Number(row.amount), 0);

    const statements = itemsOf(await base44.entities.Statement.list({ limit: 100 }));
    const existing = statements.find((row) => row.month === month && row.institution === bank.name);

    // One open month at a time: the newly imported statement becomes the active one.
    await base44.entities.Statement.updateMany({ month: { $ne: month } }, { $set: { is_active: false } });

    const payload = {
      month,
      label: monthTitle(month),
      institution: bank.name,
      account_type: data.account_type,
      file_name: data.file_name || "",
      transaction_count: Number(existing?.transaction_count || 0) + data.rows.length,
      total_spent: Math.round(Number(existing?.total_spent || 0) + spent),
      total_income: Math.round(Number(existing?.total_income || 0) + income),
      is_active: true,
      imported_at: new Date().toISOString(),
    };

    if (existing) await base44.entities.Statement.update(existing.id, payload);
    else await base44.entities.Statement.create(payload);

    return {
      imported: fresh.length,
      skipped: all - fresh.length,
      institution: bank.name,
      accountId: account.id,
      month,
      monthLabel: monthTitle(month),
    };
  });
