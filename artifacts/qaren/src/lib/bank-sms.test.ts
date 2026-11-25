import assert from "node:assert/strict";
import test from "node:test";
import { readBankSms, splitMessages } from "./bank-sms";

const NOW = "2026-11-26T14:00";

// The brief's own example. Every other message below is written for these tests in the same spirit; none is a real
// bank's wording, and the reader must be checked against real messages before anyone relies on it.
const BRIEF = "شراء عبر نقاط البيع، مبلغ: 85.50 ريال، بطاقة: ‎**4521، لدى: PANDA، في: 2026-11-26 13:05";

test("the brief's example: amount, store, date and time, and the card's last four", () => {
  const r = readBankSms(BRIEF, NOW);
  assert.equal(r.reads.length, 1);
  const m = r.reads[0]!;
  assert.equal(m.amount, 85.5);
  assert.equal(m.merchant, "PANDA");
  assert.equal(m.at, "2026-11-26T13:05");
  assert.equal(m.last4, "4521");
  assert.equal(m.refund, false);
  assert.equal(m.foreign, null);
});

test("the same message twice is one purchase, in one paste or in two", () => {
  assert.equal(readBankSms(`${BRIEF}\n\n${BRIEF}`, NOW).reads.length, 1);
  assert.equal(readBankSms(BRIEF, NOW).reads[0]!.key, readBankSms(BRIEF, "2026-11-27T09:00").reads[0]!.key);
});

test("several messages at once, on lines of their own or split by blank lines", () => {
  const two = `شراء عبر نقاط البيع، مبلغ: 85.50 ريال، بطاقة: **4521، لدى: PANDA، في: 2026-11-26 13:05\nشراء عبر الإنترنت، مبلغ: 120 ريال، بطاقة: **7788، لدى: NOON، في: 2026-11-25 21:40`;
  const r = readBankSms(two, NOW);
  assert.deepEqual(
    r.reads.map((m) => [m.amount, m.merchant, m.last4, m.at]),
    [
      [85.5, "PANDA", "4521", "2026-11-26T13:05"],
      [120, "NOON", "7788", "2026-11-25T21:40"],
    ],
  );
  assert.equal(splitMessages("a\n\nb\n\n\nc").length, 3);
});

test("a message on several lines, with the balance in it: the balance is never the amount", () => {
  const msg = "شراء\nبطاقة: 4521*\nمبلغ: SAR 42.00\nلدى: ALDREES 0456\nالرصيد: SAR 9,812.33\nفي: 25/11/26 08:12";
  const m = readBankSms(msg, NOW).reads[0]!;
  assert.equal(m.amount, 42);
  assert.equal(m.merchant, "ALDREES 0456");
  assert.equal(m.last4, "4521");
  assert.equal(m.at, "2026-11-25T08:12");
});

test("English wording", () => {
  const m = readBankSms("Purchase of SAR 1,250.75 at JARIR BOOKSTORE on 24-11-2026 19:30 with card ending 9012. Avl Bal SAR 3,000.00", NOW).reads[0]!;
  assert.equal(m.amount, 1250.75);
  assert.equal(m.merchant, "JARIR BOOKSTORE");
  assert.equal(m.at, "2026-11-24T19:30");
  assert.equal(m.last4, "9012");
});

test("Arabic digits, and a message with no date takes now", () => {
  const m = readBankSms("شراء بمبلغ ٣٥٫٥٠ ريال لدى مطعم البيك بطاقة **٤٥٢١", NOW).reads[0]!;
  assert.equal(m.amount, 35.5);
  assert.equal(m.merchant, "مطعم البيك");
  assert.equal(m.last4, "4521");
  assert.equal(m.at, NOW);
  assert.equal(m.dated, false);
});

test("a refund is read as a refund", () => {
  const m = readBankSms("استرجاع مبلغ: 60 ريال، بطاقة: **4521، لدى: NOON، في: 2026-11-26 10:00", NOW).reads[0]!;
  assert.equal(m.refund, true);
  assert.equal(m.amount, 60);
});

test("never kept: one-time codes, salary deposits, transfers and balance notices", () => {
  const paste = [
    "رمز التحقق 482913 لعملية شراء بمبلغ 85.50 ريال لدى PANDA. لا تشارك الرمز مع أحد",
    "إيداع راتب بمبلغ 12,000 ريال في حسابك",
    "حوالة صادرة بمبلغ 500 ريال إلى محمد",
    "الرصيد المتاح: SAR 9,812.33",
    "Your OTP is 123456 for SAR 20.00 at AMAZON",
  ].join("\n\n");
  const r = readBankSms(paste, NOW);
  assert.equal(r.reads.length, 0);
  assert.equal(r.ignored, 5);
});

test("a purchase in another currency asks him for the riyals, unless the message gives them", () => {
  const usd = readBankSms("Purchase of USD 20.00 at NETFLIX.COM on 2026-11-26 03:10 card **4521", NOW).reads[0]!;
  assert.equal(usd.amount, null);
  assert.deepEqual(usd.foreign, { amount: 20, currency: "USD" });
  const both = readBankSms("شراء دولي بمبلغ USD 20.00 (SAR 75.40) لدى NETFLIX.COM بطاقة **4521", NOW).reads[0]!;
  assert.equal(both.amount, 75.4);
});

test("text that is not a message we know is not refused: it comes back unread, for him to fill", () => {
  const r = readBankSms("دفعت اليوم في البقالة", NOW);
  assert.equal(r.reads.length, 0);
  assert.equal(r.ignored, 0);
  assert.equal(r.unread, 1);
  const known = readBankSms("شراء عبر نقاط البيع لدى: PANDA", NOW);
  assert.equal(known.reads.length, 1);
  assert.equal(known.reads[0]!.amount, null);
  assert.equal(known.reads[0]!.merchant, "PANDA");
});

test("a two-digit date is read the way that lands nearest today, never in the future", () => {
  assert.equal(readBankSms("شراء مبلغ: 10 ريال لدى: X في: 26/11/25 09:00", "2026-11-26T14:00").reads[0]!.at.slice(0, 10), "2026-11-25");
  assert.equal(readBankSms("شراء مبلغ: 10 ريال لدى: X في: 05/11/26", "2026-11-26T14:00").reads[0]!.at, "2026-11-05T12:00");
  assert.equal(readBankSms("شراء مبلغ: 10 ريال لدى: X في: 1448/06/05", "2026-11-26T14:00").reads[0]!.dated, false);
});
