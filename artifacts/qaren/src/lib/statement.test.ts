import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync } from "node:zlib";
import type { Commitment } from "./commitments";
import { amountOf, dateOf, headKind, lastMonths, namesToAsk, readRows, readStatement, shopOf, summarize, type Recurring, type StatementTx } from "./statement";
import { safeName, secondOpinion } from "./statement-ai";
import { commitName, commitmentsFrom } from "./statement-commitments";
import { decodeText, fileKind, htmlGrid, pdfGrid, xlsxGrid, type PdfItem } from "./statement-grid";

/**
 * «ارفع كشف حسابك» (lib/statement.ts and its neighbours). Every statement here is made up: no real statement was at
 * hand, so these hold the reader to the shapes statements are known to come in, and to the site's promises: money in
 * is never spending, a transfer's text is never sent anywhere or kept, and nothing but a shop's name goes to the
 * language model.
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
  assert.equal(r.unread, 2);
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
  assert.equal(r.unread, 3);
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

test("seen once: shown, unticked, only for a name that sells nothing but a subscription or sends a bill, and only when asked", () => {
  const txs = [tx("2026-11-02", "NETFLIX.COM", 45), tx("2026-11-03", "NOON.COM", 300), tx("2026-11-04", "STC", 230, { move: true }), tx("2026-11-05", "CLOUD THING", 20), tx("2026-11-06", "TRANSFER TO SOMEONE STC", 50, { move: true, person: true })];
  assert.equal(summarize(txs, {}, []).recurring.length, 0);
  const s = summarize(txs, {}, [], { once: true, verdicts: { "cloud thing": { cat: "online", kind: "sub", label: "كلاود" } } });
  assert.deepEqual(s.recurring.map((r) => [r.name, r.kind, r.sure, r.times]), [["STC", "bill", false, 1], ["NETFLIX.COM", "sub", false, 1], ["CLOUD THING", "sub", false, 1]]);
});

test("a rent paid by transfer is found by its own word, marked as a person's, and takes no name from anyone", () => {
  const txs = three("TRANSFER TO AHMED RENT", 3500, 10, { move: true, person: true });
  const s = summarize(txs, {}, [], { verdicts: { "transfer to ahmed rent": { label: "Ahmed" } } });
  assert.deepEqual(s.recurring.map((r) => [r.kind, r.sure, r.person, r.label]), [["rent", true, true, undefined]]);
  assert.equal(commitName(s.recurring[0]), "الإيجار");
});

test("the names asked about: shops we could not place, and names that repeat; never a transfer", () => {
  const txs = [...three("NETFLIX.COM", 45), tx("2026-11-10", "بنده", 300), tx("2026-11-11", "HERFY JEDDAH RD", 90), tx("2026-11-12", "TRANSFER TO AHMED", 500, { move: true, person: true }), tx("2026-11-13", "STC", 230, { move: true }), tx("2026-11-14", "A WATER COMPANY", 80, { move: true })];
  const names = namesToAsk(txs, {}, []);
  assert.deepEqual(names.map((n) => n.name).sort(), ["HERFY JEDDAH RD", "NETFLIX.COM", "STC"]);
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
