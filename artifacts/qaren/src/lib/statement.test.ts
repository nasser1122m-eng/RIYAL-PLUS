import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync } from "node:zlib";
import type { Commitment } from "./commitments";
import { amountOf, dateOf, foldFees, headKind, lastMonths, namesToAsk, readRows, readStatement, shopOf, summarize, type Recurring, type StatementTx } from "./statement";
import { safeName, secondOpinion } from "./statement-ai";
import { commitName, commitmentsFrom, yearPaidOnce } from "./statement-commitments";
import { nameCategory } from "./statement-names";
import { decodeText, fileKind, htmlGrid, linesOf, pdfGrid, xlsxGrid, type PdfItem } from "./statement-grid";

/**
 * «ارفع كشف حسابك» (lib/statement.ts and its neighbours). Every statement here is made up, so these hold the reader
 * to the shapes statements are known to come in, and to the site's promises: money in is never spending, a
 * transfer's text is never sent anywhere or kept, and nothing but a shop's name goes to the language model.
 *
 * 30 Nov 2026: the first two real statements were read (the owner's own: a current account's «Transactions History»
 * and a credit card's statement), and neither came out right. Their layouts are rebuilt at the foot of this file to
 * the point, with every shop, name and amount made up: no real row is kept here or anywhere in the code.
 */

// ------------------------------------------------------------------ a table's rows

test("two columns, money out and money in: only money out is a payment", () => {
  const r = readStatement("Date,Description,Debit,Credit,Balance\n01/11/2026,SALARY TRANSFER,,\"9,000.00\",\"9,100.00\"\n02/11/2026,POS PURCHASE PANDA 1123 RIYADH,120.50,,\"8,979.50\"\n03/11/2026,ATM CASH WITHDRAWAL,500.00,,\"8,479.50\"");
  assert.deepEqual(r.txs, [{ date: "2026-11-02", merchant: "PANDA RIYADH", amount: 120.5 }]);
  assert.equal(r.ignored, 2);
  assert.equal(r.unread, 0);
});

test("a line of the account's details above the table is not taken for its header", () => {
  const r = readRows([
    ["Statement Date: 30/11/2026", "Closing Balance: 100.00"],
    ["Date", "Details", "Amount", "Balance"],
    ["2026-11-01", "NETFLIX.COM", "-45.00", "55.00"],
  ]);
  assert.deepEqual(r.txs, [{ date: "2026-11-01", merchant: "NETFLIX.COM", amount: 45 }]);
});

test("one amount column on an account's statement: the minus is money out, the rest is money in", () => {
  const r = readStatement("Date;Details;Amount\n2026-11-01;NETFLIX;-45.00\n2026-11-02;MONTHLY PAY;9000.00\n2026-11-03;PANDA;-120.5\n2026-11-04;HERFY;(64.50)");
  assert.deepEqual(r.txs.map((t) => [t.merchant, t.amount]), [["NETFLIX", 45], ["PANDA", 120.5], ["HERFY", 64.5]]);
  assert.equal(r.ignored, 1);
});

test("one amount column on a card's statement: the few with a minus are money back", () => {
  const rows = ["Date,Description,Amount", "01/11/2026,PANDA,120.50", "02/11/2026,HERFY,64.50", "03/11/2026,ZARA,420.00", "04/11/2026,KUDU,38.00", "05/11/2026,PAYMENT RECEIVED,\"-3,000.00\"", "06/11/2026,JARIR,189.00"];
  const r = readStatement(rows.join("\n"));
  assert.equal(r.txs.length, 5);
  assert.equal(r.ignored, 1);
  assert.ok(!r.txs.some((t) => t.amount === 3000));
});

test("«CR» beside an amount is money in; with «DR» in use, an amount without it is too", () => {
  const cr = readStatement("Date,Description,Amount SAR\n01/11/2026,PANDA,120.50\n02/11/2026,THANK YOU,\"3,000.00 CR\"");
  assert.deepEqual(cr.txs.map((t) => t.amount), [120.5]);
  const dr = readStatement("Date,Description,Amount\n01/11/2026,PANDA,120.50 DR\n02/11/2026,MONTHLY PAY,\"9,000.00\"");
  assert.deepEqual(dr.txs.map((t) => t.amount), [120.5]);
  assert.equal(dr.ignored, 1);
});

test("no sign at all: the balance says which way the money went, oldest first or newest first", () => {
  const up = readRows([
    ["Date", "Details", "Amount", "Balance"],
    ["01/11/2026", "OPENING GIFT", "1,000.00", "1,000.00"],
    ["02/11/2026", "PANDA", "100.00", "900.00"],
    ["03/11/2026", "FROM A FRIEND", "500.00", "1,400.00"],
    ["04/11/2026", "HERFY", "50.00", "1,350.00"],
  ]);
  // The first row has no balance before it, so it is taken as money out like any unsigned row; the rest are told apart.
  assert.deepEqual(up.txs.map((t) => t.merchant), ["OPENING GIFT", "PANDA", "HERFY"]);
  const down = readRows([
    ["Date", "Details", "Amount", "Balance"],
    ["04/11/2026", "HERFY", "50.00", "1,350.00"],
    ["03/11/2026", "FROM A FRIEND", "500.00", "1,400.00"],
    ["02/11/2026", "PANDA", "100.00", "900.00"],
  ]);
  assert.deepEqual(down.txs.map((t) => t.merchant), ["HERFY", "PANDA"]);
});

test("no header: a date, a description and the first number of the row", () => {
  const r = readStatement("01/11/2026\tهرفي\t64.50\n02/11/2026\tبنده\t210\n03/11/2026\tراتب\t9000");
  assert.deepEqual(r.txs.map((t) => [t.date, t.merchant, t.amount]), [["2026-11-01", "هرفي", 64.5], ["2026-11-02", "بنده", 210]]);
});

test("a row with no date, or no amount, is counted and never guessed", () => {
  const r = readStatement("Date,Description,Debit,Credit\nTotal,,500.00,\n01/11/2026,PANDA,,\n02/11/2026,HERFY,64.50,");
  assert.equal(r.txs.length, 1);
  // «PANDA» with a date and no amount looks like a payment and is told; the «Total» line is the statement's own.
  assert.equal(r.unread, 1);
  assert.equal(r.own, 1);
});

test("an amount with no date looks like a payment that was not read, and is told; a line of words alone is not", () => {
  const r = readStatement("Date,Description,Debit,Credit\n01/11/2026,HERFY,64.50,\n,PANDA RIYADH,210.00,\nThank you for banking with us,,,\n02/11/2026,JARIR,99.00,");
  assert.deepEqual(r.txs.map((t) => t.merchant), ["HERFY", "JARIR"]);
  assert.equal(r.unread, 1);
  assert.equal(r.own, 1);
});

test("dates written month first are read when the file itself proves it, and day first when it does not", () => {
  const us = readStatement("Date,Description,Debit,Credit\n11/13/2026,STARBUCKS RIYADH,22.00,\n11/14/2026,CARREFOUR RIYADH,410.20,\n11/05/2026,HERFY,30.00,\n11/15/2026,REFUND AMAZON,,129.00");
  assert.deepEqual(us.txs.map((t) => [t.date, t.amount]), [["2026-11-13", 22], ["2026-11-14", 410.2], ["2026-11-05", 30]]);
  assert.equal(us.unread, 0);
  // Every day 12 or under: nothing proves month first, so it is day first, as the banks here write.
  const here = readStatement("Date,Description,Debit,Credit\n05/11/2026,HERFY,30.00,\n11/12/2026,PANDA,80.00,");
  assert.deepEqual(here.txs.map((t) => t.date), ["2026-11-05", "2026-12-11"]);
  // One row that can only be day first: the file is day first, and a row that fits neither is not guessed.
  const mixed = readStatement("Date,Description,Debit,Credit\n25/11/2026,HERFY,30.00,\n11/13/2026,PANDA,80.00,");
  assert.deepEqual(mixed.txs.map((t) => t.date), ["2026-11-25"]);
  assert.equal(mixed.unread, 1);
});

test("a column that only says which way the money went, beside one amount column", () => {
  const r = readStatement("Date,Description,Amount,DR/CR\n01/11/2026,PANDA,120.50,DR\n02/11/2026,FROM A FRIEND,500.00,CR\n03/11/2026,HERFY,64.50,DR");
  assert.deepEqual(r.txs.map((t) => [t.merchant, t.amount]), [["PANDA", 120.5], ["HERFY", 64.5]]);
  assert.equal(r.ignored, 1);
  const ar = readStatement("التاريخ,البيان,المبلغ,مدين/دائن\n01/11/2026,بنده,120.50,مدين\n02/11/2026,من صديق,500.00,دائن");
  assert.deepEqual(ar.txs.map((t) => [t.merchant, t.amount]), [["بنده", 120.5]]);
});

test("several columns of words: the shop is the one that changes from row to row, never a column of references", () => {
  const rows = [
    "Date,Transaction Type,Details,Reference,Channel,Debit,Credit",
    "01/11/2026,POS Purchase,PANDA RIYADH,FT26305ABC001,Card,120.50,",
    "02/11/2026,POS Purchase,HERFY JEDDAH RD,FT26306ABC002,Card,64.50,",
    "03/11/2026,Online Purchase,AMAZON.SA,FT26307ABC003,Card,99.00,",
    "04/11/2026,Salary,ACME CO,FT26308ABC004,Transfer,,9000.00",
    "05/11/2026,Outgoing Transfer,KHALID,FT26309ABC005,App,300.00,",
    "06/11/2026,Deposit,BRANCH 12,FT26310ABC006,Branch,250.00,",
  ];
  const r = readStatement(rows.join("\n"));
  // The kind of each row is read from all its words: a transfer is marked, and a deposit is left out even in the wrong column.
  assert.deepEqual(r.txs, [
    { date: "2026-11-01", merchant: "PANDA RIYADH", amount: 120.5 },
    { date: "2026-11-02", merchant: "HERFY JEDDAH RD", amount: 64.5 },
    { date: "2026-11-03", merchant: "AMAZON.SA", amount: 99, online: true },
    { date: "2026-11-05", merchant: "KHALID", amount: 300, move: true, person: true },
  ]);
  assert.equal(r.ignored, 2);
});

test("an amount in the purchase's own currency beside the amount in riyals: the riyals are the payment", () => {
  const r = readStatement("Trans. Date,Description,Foreign Amount,Currency,Amount (SAR)\n01/11/2026,NETFLIX.COM,11.99,USD,45.00\n02/11/2026,PANDA,,,120.50");
  assert.deepEqual(r.txs.map((t) => [t.merchant, t.amount]), [["NETFLIX.COM", 45], ["PANDA", 120.5]]);
});

test("the statement's own lines inside its table are not payments; a shop whose name holds «total» is", () => {
  const r = readStatement("01/11/2026\tOpening Balance\t8200.00\n02/11/2026\tالرصيد السابق\t8200.00\n03/11/2026\tPETROL TOTAL STATION\t80.00\n04/11/2026\tTotal\t80.00");
  assert.deepEqual(r.txs.map((t) => t.merchant), ["PETROL TOTAL STATION"]);
  // The statement's own lines were read for what they are: none of them is a row «not read».
  assert.equal(r.unread, 0);
  assert.equal(r.own, 3);
});

test("dates and amounts as statements print them", () => {
  assert.equal(dateOf("26/11/26"), "2026-11-26");
  assert.equal(dateOf("26-Nov-26"), "2026-11-26");
  assert.equal(dateOf("Nov 26, 2026"), "2026-11-26");
  // A Hijri date with a short year is not this century's.
  assert.equal(dateOf("17/06/48"), null);
  assert.equal(dateOf("26/11/2026 14:32"), "2026-11-26");
  assert.equal(dateOf("2026-11-26"), "2026-11-26");
  assert.equal(dateOf("26-Nov-2026"), "2026-11-26");
  assert.equal(dateOf("26 نوفمبر 2026"), "2026-11-26");
  // A Hijri date is not read as a Gregorian one.
  assert.equal(dateOf("1448/06/17"), null);
  assert.deepEqual(amountOf("1,234.50"), { value: 1234.5, out: false, cr: false, dr: false });
  assert.equal(amountOf("(120.00)")?.out, true);
  assert.equal(amountOf("45.00-")?.out, true);
  assert.equal(amountOf("45.00 SAR")?.value, 45);
  assert.equal(amountOf("45.00 CR")?.cr, true);
  assert.equal(amountOf("0.00"), null);
  assert.equal(amountOf("REF 123"), null);
});

test("the shop in a description: without how it was paid, the terminal's numbers and the card's digits", () => {
  assert.equal(shopOf("POS PURCHASE PANDA 1123 RIYADH"), "PANDA RIYADH");
  assert.equal(shopOf("ONLINE PURCHASE NETFLIX.COM AMSTERDAM NL Ref 100001 Card ****4455"), "NETFLIX.COM AMSTERDAM NL");
  assert.equal(shopOf("شراء عبر نقاط البيع هرفي 14:32"), "هرفي");
  assert.equal(shopOf("شراء عبر الإنترنت جاهز"), "جاهز");
  assert.equal(shopOf("مدى مشتريات نقاط بيع بنده 201"), "بنده");
  assert.equal(shopOf("SADAD BILL PAYMENT STC 001"), "STC");
  assert.equal(shopOf("INSTALLMENT TABBY 3 OF 4"), "INSTALLMENT TABBY");
  assert.equal(shopOf("7 ELEVEN OLAYA"), "ELEVEN OLAYA");
  // Nothing left of it: the text stays as it was.
  assert.equal(shopOf("POS 1234"), "POS 1234");
});

test("a transfer is marked as one that may name a person; a bill paid through SADAD is not", () => {
  const r = readStatement("Date,Description,Debit\n10/11/2026,TRANSFER TO 1234567 AHMED RENT,3500.00\n03/11/2026,SADAD BILL PAYMENT STC 001,230.00\n04/11/2026,ONLINE PURCHASE AMAZON.SA,99.00");
  assert.deepEqual(r.txs, [
    { date: "2026-11-10", merchant: "TRANSFER TO AHMED RENT", amount: 3500, move: true, person: true },
    { date: "2026-11-03", merchant: "STC", amount: 230, move: true },
    { date: "2026-11-04", merchant: "AMAZON.SA", amount: 99, online: true },
  ]);
});

test("a header's cell, also when a PDF hands its letters over with spaces between them", () => {
  assert.equal(headKind("Transaction Date"), "date");
  assert.equal(headKind("Value Date"), "date");
  assert.equal(headKind("Transaction Details"), "text");
  assert.equal(headKind("Amount (SAR)"), "amount");
  assert.equal(headKind("Balance (SAR)"), "balance");
  assert.equal(headKind("مدين"), "out");
  assert.equal(headKind("دائن"), "in");
  assert.equal(headKind("مدين / دائن"), "amount");
  assert.equal(headKind("الر صيد"), "balance");
  assert.equal(headKind("التار يخ"), "date");
  assert.equal(headKind("هجري"), null);
});

// ------------------------------------------------------------------ the months he asked for

const tx = (date: string, merchant: string, amount: number, more: Partial<StatementTx> = {}): StatementTx => ({ date, merchant, amount, ...more });

test("the last month, two or three, counted back from the newest row", () => {
  const txs = [tx("2026-08-20", "OLD", 10), tx("2026-09-01", "A", 10), tx("2026-09-28", "B", 10), tx("2026-10-28", "C", 10), tx("2026-10-29", "D", 10), tx("2026-11-28", "E", 10)];
  const one = lastMonths(txs, 1);
  assert.deepEqual(one.txs.map((t) => t.merchant), ["D", "E"]);
  assert.equal(one.from, "2026-10-29");
  assert.equal(one.to, "2026-11-28");
  assert.equal(one.months, 1);
  assert.deepEqual(lastMonths(txs, 2).txs.map((t) => t.merchant), ["C", "D", "E"]);
  const three = lastMonths(txs, 3);
  assert.deepEqual(three.txs.map((t) => t.merchant), ["A", "B", "C", "D", "E"]);
  assert.ok(three.months > 2.8 && three.months <= 3);
});

test("a file that holds less than he asked for is averaged over what it holds, and never over less than a month", () => {
  const short = lastMonths([tx("2026-11-20", "A", 10), tx("2026-11-28", "B", 10)], 3);
  assert.equal(short.months, 1);
  const six = lastMonths([tx("2026-10-14", "A", 10), tx("2026-11-28", "B", 10)], 3);
  assert.ok(six.months > 1.4 && six.months < 1.6);
  assert.deepEqual(lastMonths([], 3), { txs: [], from: "", to: "", months: 1 });
});

// ------------------------------------------------------------------ what it says

const three = (name: string, amount: number, day = 5, more: Partial<StatementTx> = {}): StatementTx[] => ["2026-09", "2026-10", "2026-11"].map((m) => tx(`${m}-${String(day).padStart(2, "0")}`, name, amount, more));

test("a month's spending on each kind is the sum over the months asked for, without what repeats", () => {
  const txs = [...three("NETFLIX.COM", 45), tx("2026-11-10", "بنده", 300), tx("2026-10-11", "بنده", 290), tx("2026-09-02", "بنده", 310), tx("2026-11-12", "SOMEWHERE NEW", 150)];
  const s = summarize(txs, {}, [], { months: 3 });
  assert.equal(s.monthly.groceries, 300);
  assert.equal(s.monthly.other, 50);
  assert.equal(s.unknown, 1);
  assert.deepEqual(s.recurring.map((r) => [r.name, r.kind, r.sure, r.times]), [["NETFLIX.COM", "sub", true, 3]]);
});

test("the second opinion places a shop we did not know, and never one we did", () => {
  const txs = [tx("2026-11-10", "HERFY JEDDAH RD", 90), tx("2026-11-11", "بنده", 200)];
  const s = summarize(txs, {}, [], { months: 1, verdicts: { "herfy jeddah rd": { cat: "dining" }, بنده: { cat: "shopping" } } });
  assert.equal(s.monthly.dining, 90);
  assert.equal(s.monthly.groceries, 200);
  assert.equal(s.monthly.shopping, 0);
  assert.equal(s.unknown, 0);
});

test("a row that says it was bought online is counted there when nothing else tells its kind", () => {
  const s = summarize([tx("2026-11-10", "SOME WEB SHOP", 120, { online: true })], {}, [], { months: 1 });
  assert.equal(s.monthly.online, 120);
});

test("a name that repeats and that we do not know: unticked without a second opinion, ticked and named with one", () => {
  const txs = three("ACME LEARNING CENTER", 400);
  const alone = summarize(txs, {}, []);
  assert.deepEqual(alone.recurring.map((r) => [r.kind, r.sure, r.label]), [["sub", false, undefined]]);
  const helped = summarize(txs, {}, [], { verdicts: { "acme learning center": { cat: "other", kind: "bill", label: "أكاديمية أكمي" } } });
  assert.deepEqual(helped.recurring.map((r) => [r.kind, r.sure, r.label]), [["bill", true, "أكاديمية أكمي"]]);
});

test("a shop of everyday spending that happens to repeat is spending, not a commitment", () => {
  const s = summarize(three("بنده", 200), {}, [], { months: 3 });
  assert.equal(s.recurring.length, 0);
  assert.equal(s.monthly.groceries, 200);
});

test("seen once: a name that sells nothing but a subscription or only sends bills is shown, ticked when the payment is a recent one; left out when asked", () => {
  const txs = [tx("2026-11-02", "NETFLIX.COM", 45), tx("2026-11-03", "NOON.COM", 300), tx("2026-11-04", "STC", 230, { move: true }), tx("2026-11-05", "CLOUD THING", 20), tx("2026-11-06", "TRANSFER TO SOMEONE STC", 50, { move: true, person: true })];
  assert.equal(summarize(txs, {}, [], { once: false }).recurring.length, 0);
  // 30 Nov 2026: a statement of one month showed no commitment at all. The name itself says what these are.
  const s = summarize(txs, {}, [], { verdicts: { "cloud thing": { cat: "online", kind: "sub", label: "كلاود" } } });
  assert.deepEqual(s.recurring.map((r) => [r.name, r.kind, r.sure, r.times]), [["STC", "bill", true, 1], ["NETFLIX.COM", "sub", true, 1], ["CLOUD THING", "sub", false, 1]]);
  // The ones the name itself settles are commitments, out of the kinds' sums like any that repeats. The one left for
  // him to judge stays spending, and is marked so nobody adds it to those sums a second time.
  assert.equal(s.monthly.online, 320, "the cloud thing (20) is still spending online beside the shop's 300; Netflix (45) is a commitment");
  assert.deepEqual(s.recurring.map((r) => r.counted === true), [false, false, true]);
  // Paid once, months before the statement's last day: he may have left it since. Shown, and left for him to tick.
  const old = summarize([tx("2026-08-02", "NETFLIX.COM", 45), tx("2026-11-20", "بنده", 300)], {}, []);
  assert.deepEqual(old.recurring.map((r) => [r.name, r.sure]), [["NETFLIX.COM", false]]);
});

test("two bills in a month from one company are two lines, each followed on its own", () => {
  // One month of a card: a phone's line and the home's internet, both from the same company.
  const one = summarize([tx("2026-10-15", "STC", 187.45), tx("2026-10-28", "STC", 96.3), tx("2026-10-20", "بنده", 300)], {}, []);
  assert.deepEqual(one.recurring.map((r) => [r.name, r.amount, r.kind, r.sure, r.times]), [["STC", 187.45, "bill", true, 1], ["STC", 96.3, "bill", true, 1]]);
  assert.equal(new Set(one.recurring.map((r) => r.key)).size, 2, "each row has its own key");
  assert.deepEqual(commitmentsFrom(one.recurring, [], "2026-11-30").map((c) => [c.name, c.amount]), [["STC", 187.45], ["STC 2", 96.3]]);
  // Three months of it: each line is found to repeat, by size, though each changes a little from month to month.
  const txs = ["2026-09", "2026-10", "2026-11"].flatMap((m, i) => [tx(`${m}-15`, "STC", 184 + i * 3), tx(`${m}-27`, "STC", 93 + i * 2)]);
  const both = summarize([...txs, tx("2026-11-20", "بنده", 300)], {}, [], { months: 3 });
  assert.deepEqual(both.recurring.map((r) => [r.name, r.amount, r.times, r.every, r.sure, r.day]), [["STC", 187, 3, "month", true, 15], ["STC", 95, 3, "month", true, 27]]);
  assert.equal(both.monthly.other + both.monthly.online + both.monthly.shopping, 0, "what repeats is out of the kinds' sums");
  // A shop that is not such a company is never split so: twice a month there is shopping.
  assert.equal(summarize([tx("2026-10-15", "XQZ TRADING EST", 187), tx("2026-10-28", "XQZ TRADING EST", 96)], {}, []).recurring.length, 0);
});

test("a service charged by use: the same amount many times, online or from abroad, shown with what it came to a month", () => {
  const charges = [2, 2, 9, 14, 14, 21].map((d, i) => tx(`2026-10-${String(d).padStart(2, "0")}`, "CLOUDCO INC", i === 3 ? 66.2 : 64.8, { abroad: true }));
  const s = summarize([...charges, tx("2026-10-20", "بنده", 300)], {}, [], { months: 1 });
  assert.deepEqual(s.recurring.map((r) => [r.name, r.amount, r.times, r.usage, r.varies, r.sure, r.every]), [["CLOUDCO INC", 390, 6, true, true, false, "month"]]);
  assert.equal(s.monthly.international, 390, "it stays in the kinds' sums until he follows it");
  assert.equal(s.recurring[0]!.counted, true, "and is marked, so it is not added to them again");
  // Over two months, what it came to in a month.
  const two = summarize([...charges, ...charges.map((t) => ({ ...t, date: t.date.replace("-10-", "-11-") }))], {}, [], { months: 2 });
  assert.deepEqual(two.recurring.map((r) => [r.amount, r.times]), [[390, 12]]);
  // One charge in six printed as a purchase at home (the service took that one in riyals): still the same service.
  assert.equal(summarize([...charges.slice(0, 5), { ...charges[5]!, abroad: false }], {}, [], { months: 1 }).recurring.length, 1);
  assert.equal(summarize([...charges.slice(0, 3), ...charges.slice(3).map((t) => ({ ...t, abroad: false }))], {}, [], { months: 1 }).recurring.length, 0, "half of them at a till is a shop");
  // The same coffee three times at one price is paid at a till: shopping at a place he likes.
  assert.equal(summarize([1, 2, 3].map((d) => tx(`2026-10-0${d}`, "QAHWAT ALSABAH", 14)), {}, []).recurring.length, 0);
  // Amounts that move are purchases, however often; so is a name the second opinion says is no commitment.
  assert.equal(summarize([10, 55, 190, 12].map((a, i) => tx(`2026-10-0${i + 1}`, "GAMECO", a, { abroad: true })), {}, []).recurring.length, 0);
  assert.equal(summarize(charges, {}, [], { verdicts: { "cloudco inc": { kind: "none" } } }).recurring.length, 0);
  assert.equal(summarize(charges, {}, [], { once: false }).recurring.length, 0);
  // Its name is one worth a second opinion, for the name people know it by.
  assert.deepEqual(namesToAsk(charges, {}, []).map((n) => n.name), ["CLOUDCO INC"]);
});

test("a rent paid by transfer is found by its own word, marked as a person's, and takes no name from anyone", () => {
  const txs = three("TRANSFER TO AHMED RENT", 3500, 10, { move: true, person: true });
  const s = summarize(txs, {}, [], { verdicts: { "transfer to ahmed rent": { label: "Ahmed" } } });
  assert.deepEqual(s.recurring.map((r) => [r.kind, r.sure, r.person, r.label]), [["rent", true, true, undefined]]);
  assert.equal(commitName(s.recurring[0]), "الإيجار");
});

test("the names asked about: shops we could not place, and names that repeat; never a transfer", () => {
  const txs = [...three("NETFLIX.COM", 45), tx("2026-11-10", "بنده", 300), tx("2026-11-11", "XQZ TRADING EST", 90), tx("2026-11-12", "TRANSFER TO AHMED", 500, { move: true, person: true }), tx("2026-11-13", "STC", 230, { move: true }), tx("2026-11-14", "A WATER COMPANY", 80, { move: true })];
  const names = namesToAsk(txs, {}, []);
  assert.deepEqual(names.map((n) => n.name).sort(), ["NETFLIX.COM", "STC", "XQZ TRADING EST"]);
  assert.ok(!JSON.stringify(names).includes("AHMED"));
  assert.equal(namesToAsk(txs, {}, [], 1).length, 1);
});

// ------------------------------------------------------------------ into «التزاماتي»

const rec = (over: Partial<Recurring>): Recurring => ({ key: "k", name: "NAME", amount: 45, times: 3, day: 5, kind: "sub", every: "month", sure: true, ...over });

test("a commitment's name: the company as people know it, and for a transfer only what it is", () => {
  assert.equal(commitName(rec({ name: "NETFLIX.COM AMSTERDAM NL", label: "نتفلكس" })), "نتفلكس");
  assert.equal(commitName(rec({ name: "NETFLIX.COM AMSTERDAM NL" })), "NETFLIX.COM AMSTERDAM NL");
  assert.equal(commitName(rec({ kind: "loan", name: "INSTALLMENT TABBY" })), "قسط: TABBY");
  assert.equal(commitName(rec({ kind: "loan", name: "INSTALLMENT TABBY", label: "تابي" })), "قسط: تابي");
  assert.equal(commitName(rec({ kind: "loan", name: "قسط" })), "قسط");
  assert.equal(commitName(rec({ kind: "loan", name: "TRANSFER TO KHALID LOAN", person: true })), "قسط");
  assert.equal(commitName(rec({ kind: "rent", name: "TRANSFER TO AHMED RENT", person: true })), "الإيجار");
  assert.equal(commitName(rec({ kind: "bill", name: "TRANSFER TO SOMEONE", person: true })), "فاتورة");
});

test("the ticked rows become commitments: amount, how often and the next date; one he follows already is not added twice", () => {
  const have = [{ name: "نتفلكس", amount: 45 } as Commitment, { name: "قسط", amount: 900 } as Commitment];
  const out = commitmentsFrom(
    [rec({ label: "نتفلكس" }), rec({ key: "s", label: "stc", kind: "bill", amount: 230, day: 31 }), rec({ key: "l", kind: "loan", name: "x", amount: 187.5, person: true }), rec({ key: "r", kind: "rent", name: "TRANSFER TO AHMED RENT", amount: 3500, day: 10, person: true })],
    have,
    "2026-11-28",
  );
  assert.deepEqual(out.map((c) => [c.name, c.amount, c.every, c.next, c.ref?.type ?? null]), [["stc", 230, "month", "2026-11-28", null], ["قسط 2", 187.5, "month", "2026-12-05", null], ["الإيجار", 3500, "month", "2026-12-10", "bill"]]);
  assert.ok(!JSON.stringify(out).includes("AHMED"));
  // A day past the 28th is kept to the 28th (every month has one), which here is today.
  // The same again adds nothing.
  assert.equal(commitmentsFrom([rec({ key: "s", label: "stc", kind: "bill", amount: 230 })], [...have, ...out], "2026-11-28").length, 0);
});

// ------------------------------------------------------------------ what leaves the device

test("a name as it leaves: no run of digits and no marks but a shop's own", () => {
  assert.equal(safeName("PANDA 1123 RIYADH"), "PANDA RIYADH");
  assert.equal(safeName("Card ****4455 SA0380000000608010167519"), "Card SA");
  assert.equal(safeName("a@b.com +966500000000"), "a b.com +");
  assert.equal(safeName("هرفي - طريق جدة"), "هرفي - طريق جدة");
  assert.ok(safeName("x".repeat(200)).length <= 48);
});

test("the second opinion sends names and nothing else, and reads back only what fits", async () => {
  const sent: unknown[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: { body?: string }) => {
    sent.push({ url, body: JSON.parse(init?.body ?? "{}") });
    return { ok: true, json: async () => ({ ai: true, items: [{ i: 0, cat: "groceries", kind: "none" }, { i: 1, cat: "online", kind: "sub", label: "نتفلكس" }, { i: 7, cat: "dining", kind: "none" }, { i: 2, cat: "castles", kind: "none" }] }) } as Response;
  }) as typeof fetch;
  try {
    const out = await secondOpinion([{ key: "panda riyadh", name: "PANDA 1123 RIYADH" }, { key: "netflix com", name: "NETFLIX.COM" }, { key: "x", name: "SOMETHING" }]);
    assert.deepEqual(sent, [{ url: "/api/advisor/statement", body: { names: ["PANDA RIYADH", "NETFLIX.COM", "SOMETHING"] } }]);
    assert.deepEqual(out, { "panda riyadh": { cat: "groceries", kind: "none" }, "netflix com": { cat: "online", kind: "sub", label: "نتفلكس" } });
    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    assert.deepEqual(await secondOpinion([{ key: "a", name: "ANY SHOP" }]), {});
  } finally {
    globalThis.fetch = real;
  }
});

// ------------------------------------------------------------------ the file as a table

test("which kind of file it is, by its first bytes", () => {
  const b = (s: string) => new TextEncoder().encode(s);
  assert.equal(fileKind(b("%PDF-1.7 ...")), "pdf");
  assert.equal(fileKind(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0])), "xlsx");
  assert.equal(fileKind(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1])), "xls");
  assert.equal(fileKind(b("<html><body><table><tr><td>x</td></tr></table>")), "html");
  assert.equal(fileKind(b("Date,Description,Amount\n")), "text");
});

test("a text file's letters: UTF-8, UTF-16, and Arabic Windows", () => {
  assert.equal(decodeText(new TextEncoder().encode("التاريخ,المبلغ")), "التاريخ,المبلغ");
  assert.equal(decodeText(new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0x28, 0x06])), "Aب");
  // «مدين» in Arabic Windows (windows-1256): not valid UTF-8, so it is read as what banks' older systems write.
  assert.equal(decodeText(new Uint8Array([0xe3, 0xcf, 0xed, 0xe4])), "مدين");
});

test("a web page's table saved under an Excel name", () => {
  const grid = htmlGrid('<table><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th></tr><tr><td>01/11/2026</td><td>شراء عبر نقاط البيع<br>هرفي &amp; كافيه</td><td>64.50</td><td>&nbsp;</td></tr></table>');
  assert.deepEqual(grid, [["التاريخ", "البيان", "مدين", "دائن"], ["01/11/2026", "شراء عبر نقاط البيع هرفي & كافيه", "64.50", ""]]);
  assert.deepEqual(readRows(grid).txs, [{ date: "2026-11-01", merchant: "هرفي & كافيه", amount: 64.5 }]);
});

/** A zip as Excel writes one, for the test: each file deflated (or stored), then the directory at the end. */
function zipOf(files: Record<string, string>, stored: string[] = []): Uint8Array {
  const parts: Uint8Array[] = [];
  const dir: Uint8Array[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = new TextEncoder().encode(text);
    const method = stored.includes(name) ? 0 : 8;
    const data = method === 0 ? raw : new Uint8Array(deflateRawSync(raw));
    const n = new TextEncoder().encode(name);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(8, method, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, raw.length, true);
    local.setUint16(26, n.length, true);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(10, method, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, raw.length, true);
    central.setUint16(28, n.length, true);
    central.setUint32(42, at, true);
    parts.push(new Uint8Array(local.buffer), n, data);
    dir.push(new Uint8Array(central.buffer), n);
    at += 30 + n.length + data.length;
  }
  const dirSize = dir.reduce((t, d) => t + d.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(files).length, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, dirSize, true);
  end.setUint32(16, at, true);
  const all = [...parts, ...dir, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((t, p) => t + p.length, 0));
  let o = 0;
  for (const p of all) (out.set(p, o), (o += p.length));
  return out;
}

test("an Excel workbook: shared words, a date kept as a day's number, amounts as numbers, the larger sheet", async () => {
  const xlsx = zipOf(
    {
      "xl/workbook.xml": '<workbook><workbookPr/><sheets><sheet name="Statement" sheetId="1"/></sheets></workbook>',
      "xl/sharedStrings.xml": '<sst><si><t>Date</t></si><si><t>Description</t></si><si><t>Debit</t></si><si><t>Credit</t></si><si><r><t>POS PURCHASE </t></r><r><t>PANDA 1123 &amp; CO</t></r></si><si><t>SALARY TRANSFER</t></si></sst>',
      "xl/styles.xml": '<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="4"/></cellXfs></styleSheet>',
      "xl/worksheets/sheet1.xml":
        '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Account Statement</t></is></c></row>' +
        '<row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" t="s"><v>1</v></c><c r="C3" t="s"><v>2</v></c><c r="D3" t="s"><v>3</v></c></row>' +
        '<row r="4"><c r="A4" s="1"><v>46327</v></c><c r="B4" t="s"><v>4</v></c><c r="C4" s="2"><v>120.5</v></c></row>' +
        '<row r="5"><c r="A5" s="1"><v>46328</v></c><c r="B5" t="s"><v>5</v></c><c r="D5" s="2"><v>9000</v></c></row>' +
        '<row r="6"><c r="A6" s="1"><v>46329</v></c><c r="B6" t="str"><v>HERFY</v></c><c r="C6"><v>64.49999999999999</v></c></row></sheetData></worksheet>',
      "xl/worksheets/sheet2.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Notes</t></is></c></row></sheetData></worksheet>',
    },
    ["xl/workbook.xml"],
  );
  const grid = await xlsxGrid(xlsx);
  assert.deepEqual(grid, [["Account Statement"], ["Date", "Description", "Debit", "Credit"], ["2026-11-01", "POS PURCHASE PANDA 1123 & CO", "120.5"], ["2026-11-02", "SALARY TRANSFER", "", "9000"], ["2026-11-03", "HERFY", "64.5"]]);
  const r = readRows(grid);
  assert.deepEqual(r.txs.map((t) => [t.date, t.merchant, t.amount]), [["2026-11-01", "PANDA & CO", 120.5], ["2026-11-03", "HERFY", 64.5]]);
  assert.equal(r.ignored, 1);
  assert.deepEqual(await xlsxGrid(new TextEncoder().encode("not a zip at all")), []);
});

// A PDF's text as the reader hands it over: pieces with their places. `row` puts pieces on one line.
const piece = (s: string, x: number, y: number, w = s.length * 5): PdfItem => ({ s, x, y, w, h: 10 });
const sumOf = (grid: string[][]) => readRows(grid).txs.map((t) => [t.date, t.merchant, t.amount]);

test("a PDF with a header: each amount goes under its own column, wherever the numbers are aligned", () => {
  // The headers sit at their columns' left; the numbers are pushed to their columns' right.
  const page = [
    piece("Statement Date: 30/11/2026", 20, 800),
    piece("Closing Balance: 8,979.50", 300, 800),
    piece("Date", 20, 760), piece("Description", 100, 760), piece("Debit", 300, 760), piece("Credit", 380, 760), piece("Balance", 460, 760),
    piece("01/11/2026", 20, 740), piece("SALARY TRANSFER", 100, 740), piece("9,000.00", 400, 740, 40), piece("9,100.00", 500, 740, 40),
    piece("02/11/2026", 20, 720), piece("POS PURCHASE PANDA 1123", 100, 720), piece("120.50", 330, 720, 30), piece("8,979.50", 500, 720, 40),
    piece("Total Debit", 100, 700), piece("120.50", 330, 700, 30),
    piece("Page 1 of 1", 250, 40),
  ];
  const grid = pdfGrid([page]);
  assert.deepEqual(grid, [["Date", "Description", "Debit", "Credit", "Balance"], ["2026-11-01", "SALARY TRANSFER", "", "9,000.00", "9,100.00"], ["2026-11-02", "POS PURCHASE PANDA 1123", "120.50", "", "8,979.50"]]);
  assert.deepEqual(sumOf(grid), [["2026-11-02", "PANDA", 120.5]]);
});

test("a card's statement as a PDF: the amount in riyals is the payment, not the one in the purchase's currency", () => {
  const page = [
    piece("Trans. Date", 20, 760), piece("Description", 110, 760), piece("Foreign Amount", 300, 760), piece("Amount (SAR)", 460, 760),
    piece("01/11/2026", 20, 740), piece("NETFLIX.COM AMSTERDAM", 110, 740), piece("11.99", 330, 740, 25), piece("USD", 360, 740, 18), piece("45.00", 490, 740, 25),
    piece("02/11/2026", 20, 720), piece("PANDA RIYADH", 110, 720), piece("120.50", 485, 720, 30),
    piece("03/11/2026", 20, 700), piece("PAYMENT RECEIVED", 110, 700), piece("3,000.00 CR", 465, 700, 50),
  ];
  const grid = pdfGrid([page]);
  assert.deepEqual(grid[0], ["Date", "Description", "Amount"]);
  assert.deepEqual(readRows(grid).txs.map((t) => [t.merchant, t.amount]), [["NETFLIX.COM AMSTERDAM", 45], ["PANDA RIYADH", 120.5]]);
});

test("a total printed right under the last payment is not part of its description", () => {
  const page = [
    piece("Date", 20, 760), piece("Description", 100, 760), piece("Debit", 400, 760), piece("Balance", 480, 760),
    piece("01/11/2026", 20, 740), piece("POS PURCHASE PANDA", 100, 740), piece("120.50", 400, 740, 30), piece("879.50", 480, 740, 30),
    piece("RIYADH BRANCH 14", 100, 728),
    piece("Total Debit   Closing Balance as of 30/11/2026", 100, 716),
    piece("Page 1 of 1", 100, 704),
  ];
  assert.deepEqual(sumOf(pdfGrid([page])), [["2026-11-01", "PANDA RIYADH BRANCH", 120.5]]);
});

test("a PDF read from the right: the date on the right, the amounts under the Arabic header's columns", () => {
  const page = [
    piece("الرصيد", 40, 760), piece("دائن", 140, 760), piece("مدين", 240, 760), piece("البيان", 400, 760), piece("التاريخ", 520, 760),
    piece("1,000.00", 40, 740, 40), piece("64.50", 240, 740, 25), piece("HERFY", 330, 740), piece("شراء عبر نقاط البيع", 380, 740, 90), piece("26/11/2026", 510, 740),
    piece("1,064.50", 40, 720, 40), piece("9,000.00", 140, 720, 40), piece("إيداع راتب", 400, 720, 50), piece("25/11/2026", 510, 720),
  ];
  const grid = pdfGrid([page]);
  assert.deepEqual(grid[0], ["Date", "Description", "Debit", "Credit", "Balance"]);
  assert.deepEqual(grid[1], ["2026-11-26", "شراء عبر نقاط البيع HERFY", "64.50", "", "1,000.00"]);
  assert.deepEqual(sumOf(grid), [["2026-11-26", "HERFY", 64.5]]);
});

test("Arabic handed over a letter at a time, with a joined pair as one shape: read in its own order", () => {
  // «شراء» drawn right to left: ش+ر as one shape (U+FD0D), then ا, then ء; x grows to the right.
  const letters: PdfItem[] = [
    { s: "ء", x: 380, y: 740, w: 5, h: 10, rtl: true },
    { s: "ا", x: 385, y: 740, w: 3, h: 10, rtl: true },
    { s: "ﴍ", x: 388, y: 740, w: 9, h: 10, rtl: true },
  ];
  const grid = pdfGrid([[piece("26/11/2026", 510, 740), ...letters, piece("HERFY", 330, 740), piece("64.50", 240, 740, 25)]]);
  assert.deepEqual(grid, [["2026-11-26", "شراء HERFY", "64.50"]]);
});

test("a description on two lines around its row's line, and one that runs on under its date's line", () => {
  const around = [
    piece("Posting Date", 20, 780), piece("Transaction Details", 110, 780), piece("Amount (SAR)", 400, 780), piece("Balance (SAR)", 480, 780),
    piece("POS PURCHASE NETFLIX.COM", 110, 760), piece("2026-11-02", 20, 751), piece("-45.00", 430, 751, 30), piece("955.00", 500, 751, 30), piece("Ref 100001 Card ****4455", 110, 742),
    piece("ONLINE PURCHASE AMAZON.SA", 110, 718), piece("2026-11-03", 20, 709), piece("-99.00", 430, 709, 30), piece("856.00", 500, 709, 30), piece("Ref 100002 Card ****4455", 110, 700),
  ];
  assert.deepEqual(sumOf(pdfGrid([around])), [["2026-11-02", "NETFLIX.COM", 45], ["2026-11-03", "AMAZON.SA", 99]]);

  const under = [
    piece("Date", 20, 780), piece("Hijri", 100, 780), piece("Transaction Details", 180, 780), piece("Debit", 400, 780), piece("Credit", 460, 780),
    piece("02/11/2026 14:11", 20, 760, 70), piece("1448/05/21", 100, 760), piece("POS PURCHASE", 180, 760), piece("45.00", 400, 760, 25), piece("0.00", 465, 760, 20),
    piece("NETFLIX.COM", 180, 742), piece("AMSTERDAM NL", 180, 724), piece("MADA REF 7000001", 180, 706),
    piece("03/11/2026 09:02", 20, 680, 70), piece("1448/05/22", 100, 680), piece("POS PURCHASE PANDA", 180, 680), piece("120.50", 395, 680, 30), piece("0.00", 465, 680, 20),
    piece("Page 1 of 3", 200, 640),
  ];
  // The second payment is the page's last: what stands far under it is the page's foot, not its description.
  assert.deepEqual(sumOf(pdfGrid([under])), [["2026-11-02", "NETFLIX.COM AMSTERDAM NL", 45], ["2026-11-03", "PANDA", 120.5]]);
});

test("a PDF with no header, each row one run of fixed-width letters: the balance tells money in from money out", () => {
  const line = (text: string, y: number): PdfItem => ({ s: text, x: 20, y, w: text.length * 5, h: 8 });
  const page = [
    line("01/11/2026  OPENING                          1,000.00      1,000.00", 760),
    line("02/11/2026  POS PURCHASE PANDA 1123           100.00        900.00", 750),
    line("03/11/2026  FROM A FRIEND                                 500.00      1,400.00", 740),
    line("04/11/2026  POS PURCHASE HERFY                 50.00      1,350.00", 730),
  ];
  const grid = pdfGrid([page]);
  assert.deepEqual(grid[1], ["2026-11-02", "POS PURCHASE PANDA 1123", "100.00", "900.00"]);
  assert.deepEqual(readRows(grid).txs.map((t) => t.merchant), ["OPENING", "PANDA", "HERFY"]);
});

test("a page with no payment on it gives no table", () => {
  assert.deepEqual(pdfGrid([[piece("Terms and conditions", 20, 700), piece("Page 1 of 1", 20, 40)]]), []);
  assert.deepEqual(pdfGrid([]), []);
});

// ------------------------------------------------------------------ the proof: the statement's own balance

test("a statement that prints its balance checks the reading: every row moved the balance by its amount", () => {
  const read = readStatement("Date,Description,Debit,Credit,Balance\n01/11/2026,Opening Balance,,,1000.00\n02/11/2026,POS PANDA,100.00,,900.00\n03/11/2026,SALARY,,5000.00,5900.00\n04/11/2026,POS HERFY,50.00,,5850.00\n05/11/2026,POS JARIR,200.00,,5650.00");
  assert.deepEqual(read.proof, { checked: 4, ok: 4, off: 0, fixed: 0 });
  assert.deepEqual(read.txs.map((t) => [t.merchant, t.amount]), [["PANDA", 100], ["HERFY", 50], ["JARIR", 200]]);
  // Newest first reads the same.
  const newest = readStatement("Date,Description,Debit,Credit,Balance\n05/11/2026,POS JARIR,200.00,,5650.00\n04/11/2026,POS HERFY,50.00,,5850.00\n03/11/2026,SALARY,,5000.00,5900.00\n02/11/2026,POS PANDA,100.00,,900.00\n01/11/2026,Opening Balance,,,1000.00");
  assert.deepEqual(newest.proof, { checked: 4, ok: 4, off: 0, fixed: 0 });
  assert.equal(newest.txs.length, 3);
});

test("the balance is the last word on which way a row went: amounts that landed under the wrong column are put right", () => {
  // The purchases stand under «Credit» and the salary under «Debit»; the balance falls on a purchase all the same.
  const read = readStatement("Date,Description,Debit,Credit,Balance\n01/11/2026,Opening Balance,,,1000.00\n02/11/2026,POS PANDA,,100.00,900.00\n03/11/2026,SALARY,5000.00,,5900.00\n04/11/2026,POS HERFY,,50.00,5850.00\n05/11/2026,POS JARIR,,200.00,5650.00");
  assert.deepEqual(read.proof, { checked: 4, ok: 4, off: 0, fixed: 4 });
  assert.deepEqual(read.txs.map((t) => [t.merchant, t.amount]), [["PANDA", 100], ["HERFY", 50], ["JARIR", 200]]);
});

test("a card's running balance is what he owes: it rises when he buys, and a payment to the card is not spending", () => {
  const read = readStatement("Date,Description,Amount,Balance\n01/11/2026,PURCHASE PANDA,100.00,100.00\n02/11/2026,PURCHASE HERFY,50.00,150.00\n03/11/2026,THANK YOU,150.00,0.00\n04/11/2026,PURCHASE JARIR,200.00,200.00\n05/11/2026,PURCHASE IKEA,300.00,500.00");
  assert.deepEqual(read.txs.map((t) => t.merchant), ["PANDA", "HERFY", "JARIR", "IKEA"]);
  assert.equal(read.proof?.off, 0);
});

test("a row the balance does not agree with is counted, so the page can say so", () => {
  // Between the 3rd and the 4th the balance fell by 80 and the row says 50: a row is missing, or an amount is wrong.
  const read = readStatement("Date,Description,Debit,Credit,Balance\n01/11/2026,Opening Balance,,,1000.00\n02/11/2026,POS PANDA,100.00,,900.00\n03/11/2026,POS HERFY,50.00,,820.00\n04/11/2026,POS JARIR,200.00,,620.00\n05/11/2026,POS IKEA,20.00,,600.00");
  assert.deepEqual(read.proof, { checked: 4, ok: 3, off: 1, fixed: 0 });
});

test("with no header, a row with one number among rows of two holds the balance alone: it is no payment, whatever its words", () => {
  const grid = [
    ["2026-11-01", "ا رصيد الافتت حي", "8,238.85"],
    ["2026-11-02", "POS PANDA", "100.00", "8,138.85"],
    ["2026-11-03", "POS HERFY", "50.00", "8,088.85"],
    ["2026-11-04", "POS JARIR", "200.00", "7,888.85"],
    ["2026-11-05", "POS IKEA", "300.00", "7,588.85"],
  ];
  const read = readRows(grid);
  assert.deepEqual(read.txs.map((t) => t.amount), [100, 50, 200, 300]);
  assert.deepEqual(read.proof, { checked: 4, ok: 4, off: 0, fixed: 0 });
});

test("the account's details read as the table's first row are where the balance starts, and no payment", () => {
  // «Statement Date 30/11/2026 · Opening 1,000.00 · Closing 650.00», its words lost to a broken font.
  const rows = [["2026-11-02", "POS PANDA", "100.00", "900.00"], ["2026-11-03", "POS HERFY", "50.00", "850.00"], ["2026-11-04", "POS JARIR", "200.00", "650.00"], ["2026-11-05", "POS IKEA", "30.00", "620.00"]];
  const oldest = readRows([["2026-11-30", "ا رصيد", "1,000.00", "620.00"], ...rows]);
  assert.deepEqual(oldest.txs.map((t) => t.amount), [100, 50, 200, 30]);
  assert.deepEqual(oldest.proof, { checked: 4, ok: 4, off: 0, fixed: 0 });
  const newest = readRows([["2026-11-30", "ا رصيد", "1,000.00", "620.00"], ...[...rows].reverse()]);
  assert.deepEqual(newest.txs.map((t) => t.amount), [30, 200, 50, 100]);
  assert.deepEqual(newest.proof, { checked: 3, ok: 3, off: 0, fixed: 0 });
});

test("a row after which the balance did not move is no payment: the same row printed twice", () => {
  const read = readStatement("Date,Description,Debit,Credit,Balance\n01/11/2026,Opening Balance,,,1000.00\n02/11/2026,POS PANDA,100.00,,900.00\n03/11/2026,POS HERFY,50.00,,850.00\n03/11/2026,POS HERFY,50.00,,850.00\n04/11/2026,POS JARIR,200.00,,650.00");
  assert.deepEqual(read.txs.map((t) => t.amount), [100, 50, 200]);
  assert.deepEqual(read.proof, { checked: 3, ok: 3, off: 0, fixed: 0 });
});

test("a date with its month's name, as a right-to-left page turns it round", () => {
  assert.equal(dateOf("Sep-2026-01"), "2026-09-01");
  assert.equal(dateOf("Nov-2026 19:29-25"), "2026-11-25");
  assert.equal(dateOf("2026-Sep-01"), "2026-09-01");
});

// ------------------------------------------------------------------ a PDF's pieces, as reports really print them

test("columns that all but touch: an amount against words is its own cell, and so is a date", () => {
  const page = [
    piece("Date", 20, 780), piece("Hijri", 100, 780), piece("Details", 300, 780), piece("Debit", 180, 780), piece("Balance", 120, 760, 0),
    piece("28/11/2026", 20, 740, 50), piece("1448/05/28", 72, 740, 50), piece("709.48", 180, 740, 30), piece("PURCHASE NAFT STATION TRX 7403044", 211, 740, 150),
    piece("29/11/2026", 20, 720, 50), piece("1448/05/29", 72, 720, 50), piece("20.81", 185, 720, 25), piece("POS HERFY", 211, 720, 45),
  ].filter((p) => p.w > 0);
  assert.deepEqual(sumOf(pdfGrid([page])), [["2026-11-28", "NAFT STATION", 709.48], ["2026-11-29", "HERFY", 20.81]]);
});

test("«DR» is a word when it closes a name, an amount keeps its currency, and a column of «DR»/«CR» says which way each row went", () => {
  const name = [
    piece("Date", 20, 780), piece("Details", 100, 780), piece("Amount", 300, 780),
    piece("01/11/2026", 20, 760, 50), piece("POS PURCHASE", 100, 760, 60), piece("DR", 162, 760, 12), piece("22.48", 176, 760, 25),
    piece("SULAIMAN ALHABIB", 100, 750, 80),
    piece("02/11/2026", 20, 730, 50), piece("PANDA KHOBAR", 100, 730, 56), piece("SAR", 158, 730, 16), piece("38.98", 176, 730, 25),
  ];
  assert.deepEqual(sumOf(pdfGrid([name])), [["2026-11-01", "DR SULAIMAN ALHABIB", 22.48], ["2026-11-02", "PANDA KHOBAR", 38.98]]);

  const way = [
    piece("Date", 20, 780), piece("Description", 100, 780), piece("Amount", 300, 780), piece("Type", 360, 780),
    piece("01/11/2026", 20, 760, 50), piece("SALARY ACME", 100, 760, 60), piece("9000.00", 300, 760, 35), piece("Credit", 336, 760, 28),
    piece("02/11/2026", 20, 740, 50), piece("POS PANDA", 100, 740, 50), piece("120.50", 305, 740, 30), piece("Debit", 336, 740, 25),
    piece("03/11/2026", 20, 720, 50), piece("POS HERFY", 100, 720, 50), piece("45.00", 310, 720, 25), piece("Debit", 336, 720, 25),
  ];
  const grid = pdfGrid([way]);
  assert.deepEqual(grid[0], ["Date", "Description", "Amount", "DR/CR"]);
  assert.deepEqual(sumOf(grid), [["2026-11-02", "PANDA", 120.5], ["2026-11-03", "HERFY", 45]]);
});

test("a reference at the end of a description is not part of the amount that follows it; a number's own loose digits are", () => {
  const page = [
    piece("Date", 20, 780), piece("Narration", 100, 780), piece("Paid Out", 300, 780, 40),
    piece("05/11/2026", 20, 760, 50), piece("POS HERFY Ref", 200, 760, 70), piece("224160", 272, 760, 30), piece("110.33", 304, 760, 30),
    piece("06/11/2026", 20, 740, 50), piece("POS PANDA", 100, 740, 50), piece("1,2", 304, 740, 14), piece("34.50", 318, 740, 22),
  ];
  assert.deepEqual(sumOf(pdfGrid([page])), [["2026-11-05", "HERFY", 110.33], ["2026-11-06", "PANDA", 1234.5]]);
});

test("the account's details over the header are not payments, though they carry a date and amounts", () => {
  const page = [
    piece("Statement Date:", 20, 800, 70), piece("30/11/2026", 96, 800, 50), piece("Opening Balance:", 160, 800, 75), piece("1,000.00", 240, 800, 40),
    piece("Date", 20, 780), piece("Description", 100, 780), piece("Debit", 300, 780), piece("Balance", 400, 780),
    piece("02/11/2026", 20, 760, 50), piece("POS PANDA", 100, 760, 50), piece("100.00", 300, 760, 30), piece("900.00", 400, 760, 30),
    piece("03/11/2026", 20, 740, 50), piece("POS HERFY", 100, 740, 50), piece("50.00", 305, 740, 25), piece("850.00", 400, 740, 30),
  ];
  assert.deepEqual(sumOf(pdfGrid([page])), [["2026-11-02", "PANDA", 100], ["2026-11-03", "HERFY", 50]]);
});

test("a header that names no column of payments: the balance is never taken for one", () => {
  // The amount's header ran into the balance's and came through as nothing we know; «Running Balance» is all that is named.
  const page = [
    piece("Date", 20, 780), piece("Narration", 100, 780), piece("Running Balance", 400, 780, 75),
    piece("01/11/2026", 20, 760, 50), piece("SALARY", 100, 760, 35), piece("5,000.00", 300, 760, 40), piece("6,000.00", 400, 760, 40),
    piece("02/11/2026", 20, 740, 50), piece("POS PANDA", 100, 740, 50), piece("100.00", 310, 740, 30), piece("5,900.00", 400, 740, 40),
    piece("03/11/2026", 20, 720, 50), piece("POS HERFY", 100, 720, 50), piece("50.00", 315, 720, 25), piece("5,850.00", 400, 720, 40),
    piece("04/11/2026", 20, 700, 50), piece("POS JARIR", 100, 700, 50), piece("200.00", 310, 700, 30), piece("5,650.00", 400, 700, 40),
  ];
  assert.deepEqual(sumOf(pdfGrid([page])), [["2026-11-02", "PANDA", 100], ["2026-11-03", "HERFY", 50], ["2026-11-04", "JARIR", 200]]);
});

test("a row printed at the foot of one page and again at the head of the next is one payment, when its balance says so", () => {
  const head = (y: number) => [piece("Date", 20, y), piece("Description", 100, y), piece("Debit", 300, y), piece("Balance", 400, y)];
  const row = (date: string, text: string, sum: string, bal: string, y: number) => [piece(date, 20, y, 50), piece(text, 100, y, 60), piece(sum, 300, y, 30), piece(bal, 400, y, 35)];
  const one = [...head(780), ...row("01/11/2026", "POS PANDA", "100.00", "900.00", 760), ...row("02/11/2026", "POS HERFY", "50.00", "850.00", 60)];
  const two = [...head(780), ...row("02/11/2026", "POS HERFY", "50.00", "850.00", 760), ...row("03/11/2026", "POS HERFY", "50.00", "800.00", 740)];
  assert.deepEqual(sumOf(pdfGrid([one, two])), [["2026-11-01", "PANDA", 100], ["2026-11-02", "HERFY", 50], ["2026-11-03", "HERFY", 50]]);
});

test("a description's lines: under their row where the rows stand evenly, and over the page's end to the row they belong to", () => {
  // No space between the rows, as a spreadsheet prints them: the step between two rows is no wider than a line's.
  const p8 = (text: string, x: number, y: number, w: number): PdfItem => ({ ...piece(text, x, y, w), h: 8 });
  const head = [p8("Date", 20, 780, 20), p8("Narration", 100, 780, 45), p8("Debit", 300, 780, 25)];
  const one = [
    ...head,
    p8("01/11/2026", 20, 760, 50), p8("MADA PURCHASE", 100, 760, 70), p8("79.68", 300, 760, 25),
    p8("ALDREES PETROL", 100, 751.8, 70), p8("Ref 492340", 100, 743.6, 50),
    p8("02/11/2026", 20, 736.6, 50), p8("PURCHASE ZARA", 100, 736.6, 70), p8("243.09", 300, 736.6, 30),
    p8("KHOBAR", 100, 728.4, 35),
    p8("03/11/2026", 20, 721.4, 50), p8("POS PURCHASE", 100, 721.4, 60), p8("50.52", 300, 721.4, 25),
  ];
  const two = [...head, p8("EXTRA STORES", 100, 765, 60), p8("04/11/2026", 20, 750, 50), p8("POS HERFY", 100, 750, 45), p8("20.00", 300, 750, 25)];
  assert.deepEqual(sumOf(pdfGrid([one, two])), [["2026-11-01", "ALDREES PETROL", 79.68], ["2026-11-02", "ZARA KHOBAR", 243.09], ["2026-11-03", "EXTRA STORES", 50.52], ["2026-11-04", "HERFY", 20]]);
});

test("«لا» comes back in order where a PDF read from the right turned it round, and a broken font's control codes are dropped", () => {
  const cell = (s: string) => linesOf([{ s, x: 10, y: 10, w: 60, h: 10, rtl: true }])[0].cells[0].text;
  assert.equal(cell("شراء عبر اإلنترنت"), "شراء عبر الإنترنت");
  assert.equal(cell("الرصيد االفتتاحي"), "الرصيد الافتتاحي");
  assert.equal(cell("حوا\u0005ة"), "حواة");
});

// ------------------------------------------------------------------ the names everybody knows, and a bill that changes

test("the shops a statement here names most have their kind without anyone's answer", () => {
  const kinds = (names: string[]) => names.map(nameCategory);
  assert.deepEqual(kinds(["ALBAIK JEDDAH", "HERFY 7906", "مطعم الرومانسية", "BARNS CAFE 53 RIYADH"]), ["dining", "dining", "dining", "dining"]);
  assert.deepEqual(kinds(["HYPERPANDA 1123", "ALOTHAIM MARKETS", "أسواق العثيم", "TAMIMI MARKETS 3105"]), ["groceries", "groceries", "groceries", "groceries"]);
  assert.deepEqual(kinds(["ALDREES PETROL 8528", "محطة الدريس", "SASCO 2110"]), ["fuel", "fuel", "fuel"]);
  assert.deepEqual(kinds(["HUNGERSTATIONRIYADH", "AMAZON.SA 2797", "APPLE.COM/BILL", "NOON.COM"]), ["online", "online", "online", "online"]);
  assert.deepEqual(kinds(["JARIR BOOKSTORE", "IKEA 5228 KHOBAR", "H&M 9356", "CENTREPOINT RIYADH SA"]), ["shopping", "shopping", "shopping", "shopping"]);
  assert.deepEqual(kinds(["FLYNAS", "SAUDIA AIRLINES JEDDAH", "BOOKING.COM", "ALMOSAFER 657"]), ["travel", "travel", "travel", "travel"]);
  // Known, and none of the kinds a card pays back on: not the same as a name we do not know.
  assert.deepEqual(kinds(["ALNAHDI PHARMACY 7403", "DR SULAIMAN ALHABIB", "صيدلية النهدي", "UBER TRIP"]), ["other", "other", "other", "other"]);
  assert.deepEqual(kinds(["XQZ TRADING EST", "MAXIMUS", "عميل تجريبي"]), [null, null, null]);
});

test("a statement's sums use those names, and only the names nobody knows are asked about", () => {
  const txs = [tx("2026-11-02", "ALBAIK JEDDAH", 40), tx("2026-11-03", "HYPERPANDA 1123", 300), tx("2026-11-04", "XQZ TRADING EST", 75)];
  const sum = summarize(txs, {}, []);
  assert.equal(sum.monthly.dining, 40);
  assert.equal(sum.monthly.groceries, 300);
  assert.equal(sum.unknown, 1);
  assert.deepEqual(namesToAsk(txs, {}, []).map((n) => n.name), ["XQZ TRADING EST"]);
});

test("a bill whose amount changes from month to month still repeats; a shop whose amount changes does not", () => {
  const bill = [tx("2026-09-06", "SAUDI ELECTRICITY", 310, { move: true }), tx("2026-10-08", "SAUDI ELECTRICITY", 420, { move: true }), tx("2026-11-05", "SAUDI ELECTRICITY", 265, { move: true })];
  const shop = [tx("2026-09-06", "XQZ TRADING EST", 310), tx("2026-10-08", "XQZ TRADING EST", 420), tx("2026-11-05", "XQZ TRADING EST", 265)];
  const found = summarize([...bill, ...shop], {}, []).recurring;
  assert.equal(found.length, 1);
  assert.deepEqual([found[0].name, found[0].kind, found[0].amount, found[0].varies, found[0].sure], ["SAUDI ELECTRICITY", "bill", 332, true, true]);
});

test("a shop everybody knows that he visits every month is asked about by nobody", () => {
  const txs = [...three("PANDA 1123 RIYADH", 300), ...three("NETFLIX.COM", 45), ...three("ALNAHDI PHARMACY 201", 60), tx("2026-11-11", "XQZ TRADING EST", 90), tx("2026-09-03", "JARIR BOOKSTORE", 120), tx("2026-10-09", "JARIR BOOKSTORE", 480)];
  assert.deepEqual(namesToAsk(txs, {}, []).map((n) => n.name).sort(), ["ALNAHDI PHARMACY 201", "NETFLIX.COM", "XQZ TRADING EST"]);
});

// ------------------------------------------------------------------ a subscription found, as the catalogue's plan (29 Nov 2026)

test("a subscription his statement found is tied to the catalogue's plan only when its name and its price say so to the halala", async () => {
  const { serviceRefOf } = await import("./statement-commitments");
  assert.deepEqual(serviceRefOf("NETFLIX.COM AMSTERDAM NL", 71, "month"), { type: "service", service: "netflix", plan: "premium" });
  assert.deepEqual(serviceRefOf("نتفلكس", 49, "month"), { type: "service", service: "netflix", plan: "standard" });
  assert.deepEqual(serviceRefOf("SPOTIFY P2F8A1", 23.99, "month"), { type: "service", service: "spotify", plan: "standard" });
  assert.deepEqual(serviceRefOf("Spotify", 239, "year"), { type: "service", service: "spotify", plan: "standard" });
  assert.deepEqual(serviceRefOf("MICROSOFT*XBOX GAME PASS", 60.99, "month"), { type: "service", service: "xbox", plan: "ultimate" });
  assert.deepEqual(serviceRefOf("MICROSOFT 365 PERSONAL", 42.99, "month"), { type: "service", service: "microsoft-365", plan: "personal" });
  // The price is not one the company publishes (an extra member, an older price): nothing is guessed.
  assert.equal(serviceRefOf("NETFLIX.COM", 89, "month"), null);
  assert.equal(serviceRefOf("NETFLIX.COM", 70.99, "month"), null);
  // The right price under another company's name, or a name that only looks alike: nothing.
  assert.equal(serviceRefOf("HERFY RIYADH", 49, "month"), null);
  assert.equal(serviceRefOf("NETFLIXX", 49, "month"), null);
  // Two plans of one company at one price (Adobe's Photography and Acrobat Pro): which one is not known.
  assert.equal(serviceRefOf("ADOBE SYSTEMS", 86.17, "month"), null);
  // A monthly price paid once a year, or the other way round, is not that plan.
  assert.equal(serviceRefOf("Spotify", 239, "month"), null);
  // «from 29»: where a price starts is not a plan's price.
  assert.equal(serviceRefOf("NOON ONE", 29, "month"), null);
});

test("it then carries the catalogue's name and plan; one he added by hand is not added again under the statement's name", () => {
  const out = commitmentsFrom([rec({ key: "n", name: "NETFLIX.COM AMSTERDAM NL", amount: 71 }), rec({ key: "x", name: "SOME GYM APP", amount: 71 })], [], "2026-11-28");
  assert.deepEqual(out.map((c) => [c.name, c.ref ?? null]), [["Netflix Premium", { type: "service", service: "netflix", plan: "premium" }], ["SOME GYM APP", null]]);
  // He follows «Netflix Premium» from the ready list: the statement's «NETFLIX.COM» is the same payment.
  const byHand = { name: "Netflix Premium", amount: 71, ref: { type: "service", service: "netflix", plan: "premium" } } as Commitment;
  assert.deepEqual(commitmentsFrom([rec({ key: "n", name: "NETFLIX.COM AMSTERDAM NL", amount: 71 })], [byHand], "2026-11-28"), []);
  // His phone plan from the ready list, and the same company's bill on the statement for about the same amount.
  const line = { name: "stc مفوتر 3+", amount: 225, ref: { type: "mobile", plan: "stc-3plus" } } as Commitment;
  assert.deepEqual(commitmentsFrom([rec({ key: "s", name: "STC", kind: "bill", amount: 225 })], [line], "2026-11-28"), []);
  // A second line of the same company for another amount is another commitment, and is tied to no plan.
  const second = commitmentsFrom([rec({ key: "s", name: "STC", kind: "bill", amount: 90 })], [line], "2026-11-28");
  assert.deepEqual(second.map((c) => [c.name, c.amount, c.ref ?? null]), [["STC", 90, null]]);
  // A transfer never takes a company's plan, whatever its amount.
  assert.deepEqual(commitmentsFrom([rec({ key: "t", name: "TRANSFER NETFLIX FRIEND", amount: 71, person: true })], [], "2026-11-28").map((c) => c.ref ?? null), [null]);
});

test("a phone company's bill keeps the internet the sheet set for it, and no other row does", () => {
  // 30 Nov 2026: the figure after his statement counts a line's saving, and «التزاماتي» is to show the same one.
  const out = commitmentsFrom(
    [
      rec({ key: "s", name: "STC", kind: "bill", amount: 262, needGb: 55 }),
      rec({ key: "m", name: "Mobily", kind: "bill", amount: 188.6, needGb: null }),
      // The sheet set nothing (an older reading, or a row that is no line of his): the question stays for «التزاماتي».
      rec({ key: "z", name: "Zain", kind: "bill", amount: 140 }),
      // A need on a row that is no phone line is not kept: a subscription, a wallet of the company's name, an instalment.
      rec({ key: "n", name: "NETFLIX.COM AMSTERDAM NL", amount: 71, needGb: 30 }),
      rec({ key: "p", name: "STC PAY", kind: "bill", amount: 50, needGb: 30 }),
      rec({ key: "l", name: "STC", kind: "loan", amount: 99, needGb: 30 }),
      rec({ key: "t", name: "STC", kind: "bill", amount: 77, person: true, needGb: 30 }),
    ],
    [],
    "2026-11-30",
  );
  assert.deepEqual(
    out.map((c) => [c.name, "needGb" in c ? c.needGb : "none"]),
    [["STC", 55], ["Mobily", null], ["Zain", "none"], ["Netflix Premium", "none"], ["STC PAY", "none"], ["قسط: STC", "none"], ["فاتورة", "none"]],
  );
});

// ------------------------------------------------------------------ two real layouts, with made-up rows
// 30 Nov 2026: the owner's own two statements did not read. Their layouts are rebuilt here to the point (every
// place on the page is the real file's), with shops, names and amounts made up: no real row is in this file.

/** A page laid out like a large bank's «Transactions History»: each column named in English at its left and in Arabic at its right, and rows of a height of their own with the date set in that height's middle. */
function historyPage(rows: { date: string; lines: string[]; amount: number; extra?: [string, number][] }[], open = 5000): { page: PdfItem[]; balances: number[] } {
  const at = (s: string, x: number, y: number, w: number): PdfItem => ({ s, x, y, w, h: 8 });
  const fmt = (n: number): string => `${n < 0 ? "-" : ""}${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const page: PdfItem[] = [
    at("Transactions History", 128, 784, 144),
    at("Date", 25, 606, 19), at("التاريخ", 78, 606, 21), at("Description", 109, 606, 46), at("الوصف", 321, 606, 24), at("Amount", 355, 606, 31), at("المبلغ", 438, 606, 19), at("Balance", 467, 606, 32), at("الرصيد", 548, 606, 22),
  ];
  // Newest first, as the bank prints it: the balance beside a row is what stood after it.
  const balances: number[] = [];
  let bal = open;
  for (const r of [...rows].reverse()) balances.unshift((bal = Math.round((bal + r.amount) * 100) / 100));
  // Where a row's lines stand about its date, by how many it has, and how tall the row is (the real file's own
  // figures): the date sits in the middle of a row three lines tall, and a fourth line only makes the row longer
  // below. So two rows stand as tight as the lines of one, and nothing on the page parts them.
  const offsets: Record<number, number[]> = { 1: [0], 2: [4.66, -4.66], 3: [8.81, -0.5, -9.81], 4: [8.47, -0.84, -10.16, -19.47] };
  let top = 590;
  rows.forEach((r, i) => {
    const off = offsets[r.lines.length];
    const y = top - 13.87;
    page.push(at(r.date, 39, y, 46.1));
    r.lines.forEach((text, k) => {
      // «VAT CHRG: 0.00 Charges: 0.00» ends a purchase's last line: pieces of their own, the last a number by itself inside the description.
      if (k === r.lines.length - 1 && r.extra) {
        page.push(at(text, 109, y + off[k], text.length * 4.4));
        for (const [piece, x] of r.extra) page.push(at(piece, x, y + off[k], piece.length * 4.4));
      } else page.push(at(text, 109, y + off[k], Math.min(240, text.length * 4.2)));
    });
    const sum = fmt(r.amount);
    page.push(at(sum, 422 - sum.length * 5.1, y, sum.length * 5.1));
    const b = fmt(balances[i]);
    page.push(at(b, 500 - b.length * 2.5, y, b.length * 5));
    top -= r.lines.length === 4 ? 38 : 27.8;
  });
  return { page, balances };
}

test("a real layout: columns named in two languages, rows that grow downwards, numbers inside the description", () => {
  // The pieces that follow a purchase's last words on their line: where the real file puts them.
  const vat = (a: string, b: string, from = 166): [string, number][] => [[`${a} Charges:`, from], [b, from + 92]];
  const rows = [
    { date: "26/11/2026", lines: ["CITY:Digital Channel رسوم تحويل"], amount: -0.5 },
    { date: "26/11/2026", lines: ["حوالة فورية محلية صادرة حسابي في بنك اخر تحويل لحسابي في بنك", "900001SABCDEF2B000011112222 Charges: آخر", "0.50 REMBK:FIRST MADE UP BANK BENBK:SECOND", "MADE UP BANK SAUDI ARABIA FULAN ALFULANI"], amount: -275 },
    { date: "24/11/2026", lines: ["CITY:Digital Channel CITY:Digital Channel ضريبة القيمة المضافة"], amount: -0.15 },
    { date: "24/11/2026", lines: ["حوالة فورية محلية صادرة تحويل الى الاهل والاصدقاء تحويل", "900001SABCDEF2B000033334444 Charges: عائلي", "1.00 REMBK:FIRST MADE UP BANK BENBK:SECOND", "MADE UP BANK SAUDI ARABIA FULAN ALFULANI"], amount: -6400 },
    { date: "24/11/2026", lines: ["PA:Transfer to family and friends تحويل داخلي وارد", "12345600001111 DEP ID:5550001 CHNL:Made Up Payment", "Systems"], amount: 6230 },
    { date: "24/11/2026", lines: ["شراء عبر نقاط بيع - Apple Pay ZAHRAT ALMADINA", "CITY:900123456SAM MCC-5812 RIYADH MC1234 ***1234", "VAT CHRG:"], amount: -40, extra: vat("0.00", "0.00") },
    { date: "22/11/2026", lines: ["walletco CITY:900123457SAM MCC-6540 Riyadh شراء انترنت", "MC1234 ***1234 VAT CHRG:"], amount: -10, extra: vat("0.00", "0.00", 236) },
    { date: "21/11/2026", lines: ["CITY:Digital Channel رسوم تحويل"], amount: -1 },
    { date: "21/11/2026", lines: ["حوالة فورية محلية صادرة حسابي في بنك اخر تحويل لحسابي في بنك", "900001SABCDEF2B000055556666 Charges: آخر", "1.00 REMBK:FIRST MADE UP BANK BENBK:SECOND", "MADE UP BANK SAUDI ARABIA FULAN ALFULANI"], amount: -1850 },
    { date: "20/11/2026", lines: ["CITY:Digital Channel رسوم تحويل"], amount: -1 },
    { date: "19/11/2026", lines: ["SOFTCO INC شراء نقاط بيع دولي SAN MATEO", "CITY:900123458MCF ***1234 MCC-5734 USD: 30.00 USA", ":SOFTCO INC SAN MATEO 1.0000 MC1234 VAT CHRG:", "0.35 Charges:"], amount: -115.16, extra: [["2.31", 201]] },
    { date: "18/11/2026", lines: ["شراء عبر نقاط بيع - Apple Pay MAGHSALAT ALNOOR", "CITY:900123459SAM MCC-7542 RIYADH MC1234 ***1234", "الي دولي صراف VAT CHRG:"], amount: -45, extra: vat("0.00", "0.00", 226) },
    { date: "17/11/2026", lines: ["إيداع رواتب SA /PAYROLL/ ت MADEUPSARI شركة مثال", "EXTN000111222ABCD التجارية"], amount: 9000 },
  ];
  const { page, balances } = historyPage(rows);
  const grid = pdfGrid([page]);
  assert.deepEqual(grid[0], ["Date", "Description", "Amount", "Balance"], "each column once, however many times the header names it");
  assert.equal(grid.length - 1, rows.length);
  // Every amount under «Amount» and every balance under «Balance»: a number inside a description makes no column.
  grid.slice(1).forEach((r, i) => {
    assert.equal(amountOf(r[2])?.value, Math.abs(rows[i].amount), `row ${i} amount: ${r[2]}`);
    assert.equal(Number(r[3].replace(/,/g, "")), balances[i], `row ${i} balance: ${r[3]}`);
  });
  // Each row keeps its own lines and nobody else's: a row of four lines owns the two under its date's line, though
  // the next row's first line stands just as near.
  rows.forEach((r, i) => {
    const said = grid[i + 1][1];
    for (const line of r.lines) for (const word of line.split(" ").filter((w) => /[A-Za-z؀-ۿ]{4,}/.test(w)).slice(0, 3)) assert.ok(said.includes(word), `row ${i} keeps «${word}»: ${said}`);
    const next = rows[i + 1];
    if (next && next.lines[0] !== r.lines[0]) assert.ok(!said.includes(next.lines[0].split(" ").slice(0, 3).join(" ")), `row ${i} holds none of the next row's first line: ${said}`);
  });
  assert.match(grid[2][1], /FULAN ALFULANI$/, "the name on a transfer stays on the transfer");
  assert.doesNotMatch(grid[5][1], /FULAN/, "and is not the first word of the row after it");

  const r = readRows(grid);
  // The statement checks itself: every row moves the balance by exactly its amount.
  assert.deepEqual(r.proof, { checked: rows.length - 1, ok: rows.length - 1, off: 0, fixed: 0 });
  assert.equal(r.unread, 0);
  const bought = r.txs.filter((t) => !t.move);
  assert.deepEqual(bought.map((t) => [t.date, t.merchant, t.amount, t.mcc ?? null, t.abroad === true]), [
    ["2026-11-24", "ZAHRAT ALMADINA", 40, "5812", false],
    ["2026-11-19", "SOFTCO INC", 115.16, "5734", true],
    ["2026-11-18", "MAGHSALAT ALNOOR", 45, "7542", false],
  ]);
  // A transfer to someone is a move, and its text may name a person. His own money moved to his own account at
  // another bank, the bank's charge for moving it, and money loaded on a wallet are no payments at all.
  assert.equal(r.txs.filter((t) => t.move).length, 1, "the one transfer to someone else, as a move");
  assert.ok(r.txs.filter((t) => t.move).every((t) => t.person), "a transfer's text may name a person");
  assert.equal(r.ignored, rows.length - 4, "the two transfers to his own account, the fees and their tax, the wallet's load, and the money that came in");
  // The kinds: the bank's own code where our names say nothing; a purchase abroad is «صرف برا السعودية» whatever it sold.
  const s = summarize(r.txs, {}, [], { months: 1 });
  assert.equal(s.monthly.dining, 40);
  assert.equal(s.monthly.international, 120);
  assert.equal(s.monthly.other, 50);
  assert.equal(s.unknown, 0);
  assert.deepEqual(namesToAsk(r.txs, {}, []), [], "no name needs a second opinion when the bank's code tells the kind");
});

/** Pages laid out like a card's statement printed over a form: fixed-width text, the columns' names in the picture behind (so none in the text), the card's own figures at the head and foot of every page. */
function cardPages(rows: { post: string; made: string; name: string; cur?: string; orig: number; rate?: number; fee?: number; vat?: number; way?: "D" | "C"; kind?: string }[], perPage = 6): PdfItem[][] {
  const at = (s: string, x: number, y: number): PdfItem => ({ s, x, y, w: s.length * 4.8, h: 8 });
  const two = (n: number): string => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pages: PdfItem[][] = [];
  for (let from = 0; from < rows.length; from += perPage) {
    const page: PdfItem[] = [
      at("FULAN ALFULANI", 317, 624), at("0", 317, 614), at("0", 317, 604), at("MADINAT MITHAL", 317, 595),
      at("4000 12XX XXXX 9876", 43, 545), at("SA0000000000Q000000001", 245, 545),
      at("20,000.00", 77, 515), at("31/10/26", 293, 515), at("25/11/26", 461, 515),
      at("01/10/26", 34, 486), at("-", 82, 486), at("31/10/26", 96, 486), at("21,480.55", 288, 486), at("0.00", 480, 486),
      at("Transaction Details of the Card 4000 XXXX XXXX 9876", 38, 416),
    ];
    rows.slice(from, from + perPage).forEach((r, i) => {
      const y = 397 - i * 30;
      const rate = r.rate ?? 1;
      const total = Math.round((r.orig * rate + (r.fee ?? 0) + (r.vat ?? 0)) * 100) / 100;
      const right = (s: string, edge: number): PdfItem => at(s, edge - s.length * 4.8, y);
      page.push(at(r.post, 29, y), at(r.made, 82, y), at(r.name, 134, y), at(r.cur ?? "SAR", 283, y), right(two(r.orig), 341), at(rate.toFixed(5), 370, y), right(two(r.fee ?? 0), 461), right(two(r.vat ?? 0), 499), right(two(total), 542), at(r.way ?? "D", 557, y));
      if (r.kind !== "") page.push(at(r.kind ?? "PURCHASE", 144, y - 10), ...(r.kind == null ? [at("+", 509, y - 10), at(String(Math.max(1, Math.round(total / 8))), 523, y - 10), at("Miles", 542, y - 10)] : []));
    });
    page.push(at("-2,150.40", 62, 189), at("6,210.35", 144, 189), at("5,480.10", 259, 189), at("18", 398, 189), at("250.00", 480, 189), at("41.25", 48, 159), at("0.00", 187, 159), at("-1,090.15", 274, 159));
    pages.push(page);
  }
  return pages;
}

test("a real layout: a card's statement over a form, with no header in its text", () => {
  const rows = [
    { post: "04/10/26", made: "01/10/26", name: "QAHWAT ALSABAH", orig: 13 },
    { post: "04/10/26", made: "01/10/26", name: "MAHATTAT WAQOOD 9001", orig: 30 },
    { post: "05/10/26", made: "03/10/26", name: "STC", orig: 245.93 },
    { post: "06/10/26", made: "04/10/26", name: "SOFTCO INC", cur: "USD", orig: 30, rate: 3.7518, fee: 3.1, vat: 0.47 },
    { post: "07/10/26", made: "05/10/26", name: "QAHWAT ALSABAH", orig: 13 },
    // The same coffee twice in a day, the second at the head of the next page: two purchases, not a row printed twice.
    { post: "08/10/26", made: "06/10/26", name: "QAHWAT ALSABAH", orig: 13 },
    { post: "08/10/26", made: "06/10/26", name: "QAHWAT ALSABAH", orig: 13 },
    { post: "09/10/26", made: "07/10/26", name: "WALLET BANK", orig: 200, fee: 6, vat: 0.9, kind: "CASH" },
    { post: "10/10/26", made: "10/10/26", name: "CREDIT CARD SETTLEME", orig: 4315, way: "C" as const, kind: "" },
    { post: "11/10/26", made: "09/10/26", name: "SAYDALIYAT ALHAYAT", orig: 403 },
    { post: "12/10/26", made: "12/10/26", name: "SAYDALIYAT ALHAYAT", orig: 403, way: "C" as const, kind: "TRANSACTION REVERSAL" },
    { post: "13/10/26", made: "11/10/26", name: "MATAAM ALBUSTAN", orig: 89.5 },
    { post: "14/10/26", made: "12/10/26", name: "EUROSHOP GMBH", cur: "EUR", orig: 10, rate: 4.4012, fee: 1.21, vat: 0.18 },
    { post: "15/10/26", made: "13/10/26", name: "MAHATTAT WAQOOD 9011", orig: 50 },
    { post: "16/10/26", made: "14/10/26", name: "QAHWAT ALSABAH", orig: 15 },
    { post: "17/10/26", made: "15/10/26", name: "BAQALAT ALHAY", orig: 61.5 },
    { post: "18/10/26", made: "16/10/26", name: "QAHWAT ALSABAH", orig: 13 },
    { post: "19/10/26", made: "17/10/26", name: "MATAAM ALBUSTAN", orig: 120 },
  ];
  const pages = cardPages(rows);
  assert.equal(pages.length, 3);
  const grid = pdfGrid(pages);
  assert.deepEqual(grid[0], ["Date", "Description", "Currency", "Amount", "DR/CR"], "the names its columns would have");
  // One row for each row of the statement: the card's limit and the statement's period, at the head of every page,
  // are no payments (read as rows they were two purchases of tens of thousands on every page).
  assert.equal(grid.length - 1, rows.length);
  assert.ok(!grid.some((r) => r.includes("20,000.00") || r.includes("21,480.55") || r.includes("6,210.35")));
  // The payment is the amount in riyals, the row's last: the purchase's own amount times its rate, with the fee and the tax.
  assert.deepEqual(grid[4], ["2026-10-06", "SOFTCO INC PURCHASE", "USD", "116.12", "DR"]);
  assert.deepEqual(grid[1], ["2026-10-04", "QAHWAT ALSABAH PURCHASE", "SAR", "13.00", "DR"]);
  assert.deepEqual(grid[3], ["2026-10-05", "STC PURCHASE", "SAR", "245.93", "DR"], "a shop of three letters is a shop, not a currency");
  assert.deepEqual(grid[9], ["2026-10-10", "CREDIT CARD SETTLEME", "SAR", "4,315.00", "CR"]);

  const r = readRows(grid);
  assert.equal(r.unread, 0);
  assert.equal(r.proof, undefined, "a card's statement keeps no balance to check against");
  // Out: the settlement and the reversal (money in), and the cash taken on the card (his own money).
  assert.equal(r.ignored, 3);
  assert.equal(r.txs.length, rows.length - 3);
  const total = (list: StatementTx[]): number => Math.round(list.reduce((t, x) => t + x.amount, 0) * 100) / 100;
  assert.equal(total(r.txs), Math.round((13 * 5 + 15 + 30 + 245.93 + 116.12 + 403 + 89.5 + 45.4 + 50 + 61.5 + 120) * 100) / 100);
  assert.equal(r.txs.filter((t) => t.merchant === "QAHWAT ALSABAH" && t.date === "2026-10-08").length, 2, "both of the same day's coffees");
  assert.deepEqual(r.txs.filter((t) => t.abroad).map((t) => [t.merchant, t.amount]), [["SOFTCO INC", 116.12], ["EUROSHOP GMBH", 45.4]]);
  assert.ok(r.txs.every((t) => !/PURCHASE|SAR|\d\.\d{5}/.test(t.merchant)), "a shop's name carries no word of the row's kind, its money or its rate");
  assert.equal(summarize(r.txs, {}, [], { months: 1 }).monthly.international, 160);
});

test("the same card statement on one page: its head is still no payment", () => {
  const rows = [
    { post: "04/10/26", made: "01/10/26", name: "QAHWAT ALSABAH", orig: 13 },
    { post: "04/10/26", made: "01/10/26", name: "MAHATTAT WAQOOD 9001", orig: 30 },
    { post: "05/10/26", made: "03/10/26", name: "MATAAM ALBUSTAN", orig: 89.5 },
    { post: "06/10/26", made: "04/10/26", name: "BAQALAT ALHAY", orig: 61.5 },
    { post: "07/10/26", made: "05/10/26", name: "QAHWAT ALSABAH", orig: 15 },
  ];
  const grid = pdfGrid(cardPages(rows));
  assert.equal(grid.length - 1, rows.length);
  const r = readRows(grid);
  assert.deepEqual([r.txs.length, r.unread, Math.round(r.txs.reduce((t, x) => t + x.amount, 0) * 100) / 100], [5, 0, 209]);
});

test("a shop's whole name is read by whole words: «AL» and «SA» make no petrol station", () => {
  for (const name of ["MUASSASAT AL FULAN EST", "FULANCARD SA", "AL FULANI RESTAU", "FULAN BIN FULAN AL"]) {
    const s = summarize([{ date: "2026-11-01", merchant: name, amount: 100 }], {}, [], { months: 1 });
    assert.equal(s.monthly.fuel, 0, name);
  }
  assert.equal(summarize([{ date: "2026-11-01", merchant: "ALDREES 9001", amount: 100 }], {}, [], { months: 1 }).monthly.fuel, 100);
});

test("the bank's own words: a fee on a transfer, cash on a card, a wallet's load, and a purchase that names a terminal", () => {
  const read = (text: string, amount = "-10.00") => readStatement(["Date,Description,Amount", `01/11/2026,${text},${amount}`, "02/11/2026,POS PURCHASE PANDA,-20.00"].join("\n"));
  assert.equal(read("CITY:Digital Channel رسوم تحويل").txs.length, 1, "the fee on a transfer is no purchase");
  assert.equal(read("ضريبة القيمة المضافة").txs.length, 1);
  assert.equal(read("TRANSFER FEE").txs.length, 1);
  assert.equal(read("WALLET BANK CASH").txs.length, 1, "cash taken on a card");
  assert.equal(read("CASH AND CARRY MARKET").txs.length, 2, "a shop with «cash» in its name is a shop");
  assert.equal(read("walletco MCC-6540 شراء انترنت").txs.length, 1, "money loaded on a wallet, by the bank's own code");
  assert.equal(read("walletco CITY:900SAM MCC-6012 Riyadh شراء انترنت").txs.length, 1, "the same for the code a wallet shares with finance companies");
  assert.equal(read("TAMARA CITY:900SAM MCC-6012 Riyadh شراء انترنت").txs.length, 2, "an instalment under that code is a payment of his, and stays");
  // A purchase the bank tags with a terminal's kind is still a purchase, and one made at home.
  const tagged = read("شراء عبر نقاط بيع - Apple Pay MAGHSALAT ALNOOR CITY:900SAM MCC-7542 RIYADH MC1234 ***1234 الي دولي صراف VAT CHRG: 0.00 Charges: 0.00");
  assert.deepEqual(tagged.txs.map((t) => [t.merchant, t.abroad === true, t.mcc]), [["MAGHSALAT ALNOOR", false, "7542"], ["PANDA", false, undefined]]);
  assert.equal(shopOf("SOFTCO INC شراء نقاط بيع دولي SAN MATEO CITY:900MCF ***1234 MCC-5734 USD: 30.00 USA :SOFTCO INC SAN MATEO 1.0000 MC1234 VAT CHRG: 0.35 Charges: 2.31"), "SOFTCO INC");
  assert.equal(shopOf("walletco CITY:900SAM MCC-6012 Riyadh شراء انترنت MC1234 ***1234 VAT CHRG: 0.00 Charges: 0.00"), "walletco");
});

test("the bank's own code for a merchant: the kinds the site knows, «أخرى» for the rest, and money that only moved", async () => {
  const { mccKind } = await import("./statement-mcc");
  assert.deepEqual(["5411", "5812", "5814", "5541", "5816", "5651", "3015", "7011", "4722"].map(mccKind), ["groceries", "dining", "dining", "fuel", "online", "shopping", "travel", "travel", "travel"]);
  assert.deepEqual(["5912", "8011", "7230", "7542", "0742", "9399"].map(mccKind), ["other", "other", "other", "other", "other", "other"]);
  assert.deepEqual(["6540", "6012", "6011", "4829"].map(mccKind), ["own", "own", "own", "own"]);
  assert.deepEqual([undefined, "", "12", "abcd", "54111"].map((c) => mccKind(c)), [null, null, null, null, null]);
});

// ------------------------------------------------------------------ the bank's fee on a purchase made abroad

test("the bank's fee on a purchase made abroad, printed on a row of its own, goes with its purchase", () => {
  // The owner's statement, 30 Nov 2026 (amounts as she read them out; the rows are made up): two payments to Apple,
  // and under each the bank's 2% with its tax. The sheet had shown four subscriptions.
  const r = readStatement(
    ["Date,Description,Debit,Credit", "16/11/2026,APPLE.COM/BILL,50.00,", "16/11/2026,APPLE.COM/BILL,1.15,", "21/11/2026,APPLE.COM/BILL,3.99,", "21/11/2026,APPLE.COM/BILL,0.09,", "22/11/2026,POS PURCHASE PANDA 1123 RIYADH,120.50,"].join("\n"),
  );
  assert.deepEqual(
    r.txs.map((t) => [t.merchant, t.amount, t.fee ?? 0, t.abroad === true]),
    [["APPLE.COM/BILL", 50, 1.15, true], ["APPLE.COM/BILL", 3.99, 0.09, true], ["PANDA RIYADH", 120.5, 0, false]],
  );
  assert.equal(r.fees, 2);
  const s = summarize(r.txs, {}, []);
  assert.deepEqual(s.recurring.map((x) => [x.amount, x.fee, x.times]), [[50, 1.15, 1], [3.99, 0.09, 1]], "two subscriptions, each with the fee the bank took on it");
});

test("a fee the statement names is put on its purchase; its tax on a third row goes with it", () => {
  const says = readStatement(["Date,Description,Debit,Credit", "05/11/2026,ONLINE PURCHASE SOFTCO INC,200.00,", "06/11/2026,INTERNATIONAL TRANSACTION FEE,5.50,", "06/11/2026,VAT ON FEE,0.83,"].join("\n"));
  // 2.75% of 200 is 5.50; the tax row is the bank's own charge, which the reader has always left out.
  assert.deepEqual(says.txs.map((t) => [t.merchant, t.amount, t.fee]), [["SOFTCO INC", 200, 5.5]]);
  const named = foldFees(
    [
      { date: "2026-11-05", merchant: "SOFTCO INC", amount: 200 },
      { date: "2026-11-05", merchant: "SOFTCO INC", amount: 4 },
      { date: "2026-11-05", merchant: "SOFTCO INC", amount: 0.6 },
    ],
    [],
  );
  assert.deepEqual(named.txs, [{ date: "2026-11-05", merchant: "SOFTCO INC", amount: 200, abroad: true, fee: 4.6 }], "2% of it, and 15% of that");
  assert.equal(named.folded, 2);
});

test("a small payment to the same company is no fee unless it is one of the banks' shares to the halala", () => {
  // Two subscriptions bought through one store on one day: 3.99 is 3.99% of 99.99, and no bank's fee.
  const two = foldFees([
    { date: "2026-11-16", merchant: "APPLE.COM/BILL", amount: 99.99 },
    { date: "2026-11-16", merchant: "APPLE.COM/BILL", amount: 3.99 },
  ]);
  assert.equal(two.folded, 0);
  assert.equal(two.txs.length, 2);
  // The same share at another shop, or a week later, is nobody's fee.
  assert.equal(foldFees([{ date: "2026-11-16", merchant: "PANDA", amount: 50 }, { date: "2026-11-16", merchant: "HERFY", amount: 1.15 }]).folded, 0);
  assert.equal(foldFees([{ date: "2026-11-16", merchant: "APPLE.COM/BILL", amount: 50 }, { date: "2026-11-23", merchant: "APPLE.COM/BILL", amount: 1.15 }]).folded, 0);
  // A card's yearly fee is a payment of his own: it says «fee», and is no share of anything bought that day.
  const yearly = readStatement(["Date,Description,Debit,Credit", "10/11/2026,POS PURCHASE JARIR,500.00,", "10/11/2026,ANNUAL CARD FEE,402.50,"].join("\n"));
  assert.equal(yearly.txs.length, 2);
  assert.equal(yearly.fees, undefined);
  // Two purchases of one amount on one day, and one fee each.
  const twice = foldFees([
    { date: "2026-11-16", merchant: "SOFTCO", amount: 100 },
    { date: "2026-11-16", merchant: "SOFTCO", amount: 2.3 },
    { date: "2026-11-16", merchant: "SOFTCO", amount: 100 },
    { date: "2026-11-16", merchant: "SOFTCO", amount: 2.3 },
  ]);
  assert.deepEqual(twice.txs.map((t) => [t.amount, t.fee]), [[100, 2.3], [100, 2.3]]);
});

test("the fee is money he paid: the kinds' sums and «صرفي» count it with its purchase", async () => {
  const { opsFrom } = await import("./statement-ops");
  const txs: StatementTx[] = foldFees([
    { date: "2026-11-16", merchant: "SOFTCO INC", amount: 100, online: true },
    { date: "2026-11-16", merchant: "SOFTCO INC", amount: 2.3 },
  ]).txs;
  const s = summarize(txs, {}, [], { months: 1 });
  assert.equal(Object.values(s.monthly).reduce((a, b) => a + b, 0), 100, "102.30, to the ten");
  assert.equal(s.monthly.international, 100, "the bank charged it as bought abroad");
  const plan = opsFrom(txs, { answered: {}, stores: [], verdicts: {}, paid: null, leave: new Set(), have: [] });
  assert.deepEqual(plan.add.map((t) => [t.merchant, t.amount]), [["SOFTCO INC", 102.3]]);
});

// ------------------------------------------------------------------ a purchase split into a few payments

test("a payment to a company that splits purchases is shown as an instalment from one statement, and never ticked for him", () => {
  // The owner, 30 Nov 2026: «دفعات تابي وتمارا اللي تنتهي بعد كم شهر». A statement of one month: two purchases
  // being paid through one such company, a third through another, and a shop beside them.
  const r = readStatement(["Date,Description,Debit,Credit", "05/11/2026,TABBY,250.00,", "12/11/2026,TABBY,90.00,", "18/11/2026,TAMARA,133.34,", "20/11/2026,POS PURCHASE PANDA 1123 RIYADH,120.50,"].join("\n"));
  const s = summarize(r.txs, {}, [], { months: 1 });
  assert.deepEqual(s.recurring.map((x) => [x.name, x.amount, x.kind, x.sure, x.counted === true, x.times]), [["TABBY", 250, "loan", true, true, 1], ["TAMARA", 133.34, "loan", true, true, 1], ["TABBY", 90, "loan", true, true, 1]]);
  assert.equal(new Set(s.recurring.map((x) => x.key)).size, 3, "each payment of a month is a plan of its own");
  // They stay among the kinds' sums, as the purchases' payments they are, whether he follows them or not.
  assert.equal(Object.values(s.monthly).reduce((a, b) => a + b, 0), 590, "250 + 90 + 133.34 + 120.50, to the tens");
});

test("how many payments he said are left goes on with an instalment, and with nothing else", () => {
  const today = "2026-11-30";
  const row = (over: Partial<Recurring>): Recurring => ({ key: "tabby", name: "TABBY", amount: 250, times: 1, day: 5, kind: "loan", every: "month", sure: true, ...over });
  const [plan] = commitmentsFrom([row({ left: 3 })], [], today);
  assert.deepEqual([plan!.name, plan!.amount, plan!.next, plan!.left], ["قسط: TABBY", 250, "2026-12-05", 3]);
  assert.equal(commitmentsFrom([row({})], [], today)[0]!.left, undefined, "he did not say: it is followed like any payment");
  assert.equal(commitmentsFrom([row({ left: 0 })], [], today)[0]!.left, undefined);
  assert.equal(commitmentsFrom([row({ kind: "sub", name: "NETFLIX.COM", amount: 49, left: 3 })], [], today)[0]!.left, undefined, "a subscription has no last payment");
});

test("instalments through one company are told apart by their amount: each amount is a plan of its own", () => {
  const rows = (lines: string[]) => summarize(readStatement(["Date,Description,Debit,Credit", ...lines].join("\n")).txs, {}, []).recurring.map((x) => [x.name, x.amount, x.times, x.kind]);
  // As banks write the name: with the company's legal form, with the shop after it, in Arabic.
  assert.deepEqual(rows(["05/11/2026,POS PURCHASE TABBY FZ LLC RIYADH,250.00,", "18/11/2026,ONLINE PURCHASE TAMARA*NOON,133.34,", "20/11/2026,مشتريات انترنت تابي,75.00,"]).map((r) => [r[1], r[3]]), [[250, "loan"], [133.34, "loan"], [75, "loan"]]);
  // Two months, two purchases: one plan's last payment and another's first. Both are shown; before, neither was.
  assert.deepEqual(rows(["05/10/2026,TABBY,250.00,", "05/11/2026,TABBY,90.00,", "20/11/2026,POS PURCHASE PANDA,100.00,"]).map((r) => [r[1], r[2]]).sort(), [[250, 1], [90, 1]].sort());
  // Three months of one plan, and a new one beside it.
  assert.deepEqual(rows(["05/09/2026,TABBY,250.00,", "05/10/2026,TABBY,250.00,", "05/11/2026,TABBY,250.00,", "12/11/2026,TABBY,90.00,"]).map((r) => [r[1], r[2]]), [[250, 3], [90, 1]]);
});

// ------------------------------------------------------------------ the next payment's day, from the last one

test("a commitment from a statement is next due by how often it comes, counted from the day it was last taken", async () => {
  // The owner, 30 Nov 2026: «هل التواريخ… تنضاف على طول في الكالندر اللي في الالتزامات؟». It did, as if every one
  // came monthly: one paid once a year was put on next month.
  const { nextAfterLast } = await import("./commitments");
  const today = "2026-11-30";
  assert.equal(nextAfterLast("2026-11-16", "month", today), "2026-12-16");
  assert.equal(nextAfterLast("2026-03-05", "year", today), "2027-03-05", "a year after it, not next month");
  assert.equal(nextAfterLast("2026-10-10", "quarter", today), "2027-01-10");
  assert.equal(nextAfterLast("2026-06-20", "half", today), "2026-12-20");
  assert.equal(nextAfterLast("2026-10-31", "month", today), "2026-11-30", "November has thirty days");
  assert.equal(nextAfterLast("2026-10-31", "month", "2026-12-01"), "2026-12-31", "and the 31st comes back after it");
  assert.equal(nextAfterLast("2026-11-30", "month", today), "2026-12-30", "one taken today is next due in a month");
  // From the reader to «التزاماتي».
  const r = readStatement(["Date,Description,Debit,Credit", "16/11/2026,NETFLIX.COM,49.00,", "31/10/2026,STC,350.00,"].join("\n"));
  const rows = summarize(r.txs, {}, []).recurring;
  assert.deepEqual(rows.map((x) => [x.name, x.last]), [["STC", "2026-10-31"], ["NETFLIX.COM", "2026-11-16"]]);
  const kept = commitmentsFrom(rows, [], today);
  assert.deepEqual(kept.map((c) => [c.name, c.next]), [["STC", "2026-11-30"], ["Netflix Standard", "2026-12-16"]]);
  // He says it comes once a year: the day follows.
  const yearly = commitmentsFrom([{ ...rows[1]!, every: "year" }], [], today);
  assert.equal(yearly[0]!.next, "2027-11-16");
});

test("a year of a subscription paid once is followed by the year, not by the month", () => {
  const today = "2026-12-05";
  // Made-up rows: a year of Crunchyroll at its published price (178.99), once; and payments that are a month's.
  const read = (rows: string[]) => summarize(readStatement(["Date,Description,Debit,Credit", ...rows].join("\n")).txs, {}, []).recurring.map(yearPaidOnce);
  const year = read(["06/11/2026,CRUNCHYROLL,178.99,"]);
  assert.deepEqual(year.map((r) => [r.name, r.amount, r.every, r.times]), [["CRUNCHYROLL", 178.99, "year", 1]], "the catalogue's price for a year settles how often it comes");
  const kept = commitmentsFrom(year, [], today);
  assert.deepEqual(kept.map((c) => [c.every, c.next, c.ref]), [["year", "2027-11-06", { type: "service", service: "crunchyroll", plan: "fan" }]], "and it is tied to its plan, next due a year on");
  // A month's price stays a month's; an amount that is no published price is left as the reader had it.
  assert.equal(read(["06/11/2026,CRUNCHYROLL,23.99,"])[0]!.every, "month");
  assert.equal(read(["06/11/2026,CRUNCHYROLL,317.35,"])[0]!.every, "month");
  assert.equal(read(["16/11/2026,NETFLIX.COM,49.00,"])[0]!.every, "month");
  // What repeats, a transfer, a store's payment he named and a service charged by use are never touched.
  const base = year[0]!;
  assert.equal(yearPaidOnce({ ...base, every: "month", times: 3 }).every, "month");
  assert.equal(yearPaidOnce({ ...base, every: "month", move: true }).every, "month");
  assert.equal(yearPaidOnce({ ...base, every: "month", what: { name: "شي ثاني" } }).every, "month");
});
