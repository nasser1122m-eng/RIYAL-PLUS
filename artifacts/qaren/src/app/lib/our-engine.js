// ريال+'s own engine, in the shapes the pages expect.
//
// A statement is opened and read in the visitor's browser (lib/statement-file.ts, lib/statement.ts): the file
// is never uploaded. What repeats is found by the same reading (subscriptions, bills, instalments), and a
// cheaper plan comes only from the catalogue of prices we read ourselves from each company's page
// (lib/subs-catalog.ts) — never a guessed price.
import { merchantKey } from "@/lib/daily";
import { alternativesOf } from "@/lib/commitments";
import { catOf, namesToAsk, readRows, summarize } from "@/lib/statement";
import { aiOn, secondOpinion } from "@/lib/statement-ai";
import { commitmentsFrom } from "@/lib/statement-commitments";
import { FileError, fileGrid } from "@/lib/statement-file";
import { sampleGrid } from "@/lib/statement-sample";
import {
  ALTS,
  BILL_TYPES,
  BUNDLE,
  MOBILE_BRANDS,
  MOBILE_PLANS,
  NEEDS,
  NET_PLANS,
  NET_READ_ON,
  NET_SPEEDS,
  POWER,
  READ_ON,
  SERVICES,
  SUB_KINDS,
} from "@/lib/subs-catalog";

const round2 = (n) => Math.round(Number(n) * 100) / 100;
const todayISO = () => new Date().toISOString().slice(0, 10);

/** What a file could not give us, in the visitor's words. */
const FILE_PROBLEMS = {
  "too-large": "الملف أكبر من 15 ميجا. نزّل كشف شهر أو شهرين وجرّب مرة ثانية.",
  "old-excel": "هذا ملف Excel قديم (.xls). افتحه واحفظه بصيغة xlsx أو نزّل الكشف PDF.",
  locked: "الملف مقفول بكلمة مرور. نزّل نسخة بدون كلمة مرور من تطبيق البنك.",
  "no-text": "هذا الملف صورة ممسوحة وما فيه نص نقراه. نزّل الكشف نفسه من تطبيق البنك (PDF أو Excel).",
  "old-browser": "متصفحك ما يفتح هذا الملف. جرّب من متصفح أحدث، أو نزّل الكشف بصيغة Excel.",
  failed: "ما قدرنا نفتح الملف. تأكد إنه كشف الحساب نفسه من تطبيق البنك.",
};

/** What kind of spending a row is, and whether it is one of the payments that repeat. */
function categorise(txs, verdicts) {
  const summary = summarize(txs, {}, [], { verdicts });
  const repeating = new Map();
  for (const row of summary.recurring) {
    if (!row.sure) continue;
    repeating.set(String(row.key).replace(/ #\d+$/, ""), row.kind === "sub" ? "subscriptions" : "bills");
  }
  const rows = txs.map((tx) => {
    const kind = tx.move || tx.person ? null : repeating.get(merchantKey(tx.merchant));
    const category = kind ?? catOf(tx, {}, [], verdicts) ?? (tx.move ? "bills" : "uncategorized");
    return {
      date: tx.date,
      merchant: String(tx.merchant || "عملية").slice(0, 120),
      description: String(tx.merchant || "").slice(0, 200),
      // The bank's fee on a purchase made abroad is money paid for that purchase.
      amount: round2(tx.amount + (tx.fee ?? 0)),
      type: "expense",
      category,
      ...(tx.card ? { card: String(tx.card).slice(0, 40) } : {}),
    };
  });
  return { rows, summary };
}

async function understood(read) {
  // A second opinion on the names our own rules do not know: the names of shops only, never an amount or a date.
  let verdicts = {};
  try {
    if (read.txs.length && (await aiOn())) verdicts = await secondOpinion(namesToAsk(read.txs, {}, []));
  } catch {
    verdicts = {};
  }
  const { rows, summary } = categorise(read.txs, verdicts);
  return {
    rows,
    recurring: summary.recurring.filter((row) => row.sure),
    ignored: read.ignored,
    unread: read.unread,
    proof: read.proof ?? null,
  };
}

/** Reads a statement's file (PDF, Excel or CSV) on the device. Throws an Error whose message can be shown as it is. */
export async function readStatementFile(file) {
  let grid;
  try {
    ({ grid } = await fileGrid(file));
  } catch (error) {
    throw new Error(FILE_PROBLEMS[error instanceof FileError ? error.problem : "failed"]);
  }
  return understood(readRows(grid));
}

/** The statement for trying: no one's statement, the same rows for everyone (lib/statement-sample.ts). */
export const readSampleStatement = () => understood(readRows(sampleGrid(todayISO())));

const CYCLE = { week: "weekly", four: "monthly", month: "monthly", quarter: "monthly", half: "yearly", year: "yearly" };
const PER_YEAR = { week: 52, four: 13, month: 12, quarter: 4, half: 2, year: 1 };

/** The payments that repeat, as rows of «الاشتراكات»; `have` are the rows already there. */
export function subscriptionsFrom(recurring, have = []) {
  const today = todayISO();
  const kept = have.map((sub) => sub.commit).filter(Boolean);
  const out = [];
  for (const row of recurring) {
    // One row at a time, so each new commitment keeps the kind of the payment it came from.
    const [commit] = commitmentsFrom([row], kept, today);
    if (!commit) continue;
    kept.push(commit);
    // A payment every three or six months is shown by what it comes to in the cycle the page knows.
    const cycle = CYCLE[commit.every] ?? "monthly";
    const perCycle = commit.every === "four" ? 13 / 12 : cycle === "yearly" ? PER_YEAR[commit.every] : cycle === "weekly" ? 1 : PER_YEAR[commit.every] / 12;
    out.push({
      name: commit.name,
      merchant: row.name,
      amount: round2(commit.amount * perCycle),
      cycle,
      next_renewal: commit.next,
      category: row.kind === "sub" ? "subscriptions" : "bills",
      kind: row.kind,
      status: "active",
      confirmed: true,
      price_increase_pct: 0,
      last_used_date: null,
      commit,
    });
  }
  return out;
}

/** Cheaper ways to pay for one row of «الاشتراكات», from the prices we read ourselves. Empty when we know none. */
export function alternativesFor(subscription, all = []) {
  const commit = subscription?.commit;
  if (!commit) return [];
  const others = all.map((sub) => sub.commit).filter(Boolean);
  const monthly = (Number(commit.amount || 0) * (PER_YEAR[commit.every] ?? 12)) / 12;
  return alternativesOf(commit, others, todayISO())
    .filter((alt) => alt.yearly != null && alt.yearly > 0)
    .slice(0, 3)
    .map((alt) => ({
      name: String(alt.titleAr).slice(0, 80),
      price: Math.max(0, round2(monthly - alt.yearly / 12)),
      cycle: "monthly",
      savings_per_year: Math.round(alt.yearly),
      reason: String(alt.lineAr || "").slice(0, 300),
      source: alt.source || "",
      read_on: alt.readOn || READ_ON,
      ...(alt.apply ? { apply: alt.apply } : {}),
    }));
}

/** The catalogue of published prices, for the page that lists it. */
export const alternativesCatalog = () => ({
  readOn: { subs: READ_ON, net: NET_READ_ON },
  mobile: { brands: MOBILE_BRANDS, plans: MOBILE_PLANS, needs: NEEDS },
  internet: { plans: NET_PLANS, speeds: NET_SPEEDS },
  subscriptions: { kinds: SUB_KINDS, services: SERVICES, bundle: BUNDLE },
  bills: { types: BILL_TYPES, power: POWER },
  alternatives: { gymAndHelp: ALTS },
});
