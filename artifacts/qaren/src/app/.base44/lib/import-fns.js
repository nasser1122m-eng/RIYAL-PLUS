import { createServerFn } from "@/app/shim/start";
import { z } from "zod";
import { requireUser } from "@/app/lib/auth-middleware";
import { BANKS } from "@/app/lib/banks";
import { parseStatementDate } from "@/app/lib/csv";
import { monthTitle } from "@/app/lib/format";

const Row = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  merchant: z.string().min(1).max(120),
  description: z.string().max(200).optional(),
  amount: z.number().positive().max(1000000),
  type: z.enum(["expense", "income"]),
  card: z.string().max(40).optional(),
});

const TYPE_LABEL = { current: "Current account", savings: "Savings account", credit: "Credit card" };

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);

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
      rows: z.array(Row).min(1).max(500),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const bank = BANKS.find((entry) => entry.name === data.institution) || { name: data.institution, color: "#F36B4F" };

    const accounts = await base44.entities.BankAccount.list({ limit: 20 });
    const items = itemsOf(accounts);
    let account = items.find((entry) => entry.institution === bank.name);

    const net = data.rows.reduce(
      (sum, row) => sum + (row.type === "income" ? Number(row.amount) : -Number(row.amount)),
      0,
    );

    if (account) {
      await base44.entities.BankAccount.update(account.id, {
        balance: Math.round(Number(account.balance || 0) + net),
        last_synced: new Date().toISOString(),
      });
    } else {
      account = await base44.entities.BankAccount.create({
        institution: bank.name,
        account_name: TYPE_LABEL[data.account_type],
        account_type: data.account_type,
        mask: String(Math.floor(1000 + Math.random() * 9000)),
        balance: Math.round(net),
        currency: "SAR",
        color: bank.color,
        status: "connected",
        last_synced: new Date().toISOString(),
      });
    }

    await base44.entities.Transaction.bulkCreate(
      data.rows.map((row) => ({ ...row, account_id: account.id })),
    );

    // The statement's month is the month most of its rows fall in.
    const perMonth = new Map();
    for (const row of data.rows) {
      const key = row.date.slice(0, 7);
      perMonth.set(key, (perMonth.get(key) || 0) + 1);
    }
    const month = [...perMonth.entries()].sort((a, b) => b[1] - a[1])[0][0];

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
      imported: data.rows.length,
      institution: bank.name,
      accountId: account.id,
      month,
      monthLabel: monthTitle(month),
    };
  });

/**
 * Reads a statement with AI when the columns cannot describe it: a PDF, a photo of
 * a receipt list, or a bank layout the CSV parser does not recognise. The extracted
 * rows come back in the same shape the importer saves, so the user still reviews
 * them before anything is written.
 */
export const readStatementWithAi = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ file_uri: z.string().min(1).max(400), content: z.string().max(24000).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `You are reading a bank statement from a Saudi bank for a personal finance app.
Extract the transaction lines that are actually written in the statement. It may be a CSV export, a PDF statement or a photo of one.
${
  data.content
    ? `The statement text, exactly as exported:\n"""\n${data.content}\n"""`
    : "The statement is the attached file."
}
Rules:
- "date" is the transaction date in YYYY-MM-DD. Statements are usually day-first (DD/MM/YYYY); convert Arabic-Indic digits to Western digits.
- "merchant" is the merchant or description exactly as written, trimmed. Never leave it empty.
- "amount" is the amount in SAR as a positive number, with no currency symbols or thousands separators.
- "type" is "expense" for money leaving the account (debit, purchase, withdrawal, payment) and "income" for money coming in (credit, deposit, salary, transfer received).
- "card" is the last 4 digits of the card or account number shown for that line, when the statement shows one; otherwise omit it.
- Skip header lines, opening/closing balance lines, totals and page footers.
- Never invent, guess or complete a transaction. If you cannot read the statement, or it holds no transaction lines, return an empty transactions array.
Return JSON only.`,
      file_urls: [data.file_uri],
      response_json_schema: {
        type: "object",
        properties: {
          transactions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                date: { type: "string" },
                merchant: { type: "string" },
                amount: { type: "number" },
                type: { type: "string", enum: ["expense", "income"] },
                card: { type: "string" },
              },
              required: ["date", "merchant", "amount", "type"],
            },
          },
        },
        required: ["transactions"],
      },
    });

    const list = Array.isArray(result) ? result : result?.transactions ?? [];

    const rows = list
      .map((row) => {
        const date = parseStatementDate(row?.date);
        const amount = Math.abs(Number(row?.amount));
        if (!date || !Number.isFinite(amount) || amount <= 0) return null;
        const merchant = String(row?.merchant || "").trim().slice(0, 120) || "عملية بنكية";
        const card = String(row?.card || "").trim().slice(0, 40);
        return {
          date,
          merchant,
          description: merchant,
          amount: Math.round(amount * 100) / 100,
          type: row?.type === "income" ? "income" : "expense",
          ...(card ? { card } : {}),
        };
      })
      .filter(Boolean)
      .slice(0, 500);

    return { rows };
  });