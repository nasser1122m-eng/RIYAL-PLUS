import { test } from "node:test";
import assert from "node:assert/strict";
import { paymentDate, renewalDate, servicePeriod } from "./email-renewal-date";

test("renewal labels accept explicit named dates, weekdays and scheduled payment amounts", () => {
  for (const [text, expected] of [
    ["next payment january 31, 2027.", "2027-01-31"],
    ["next billing date january 16, 2027.", "2027-01-16"],
    ["your subscription renewal date is 2027-01-14.", "2027-01-14"],
    ["your next payment will be on january 10, 2027.", "2027-01-10"],
    ["renews on december 31, 2026.", "2026-12-31"],
    ["renews: 31st of december, 2026", "2026-12-31"],
    ["your plan auto-renews monthly on january 1st, 2027", "2027-01-01"],
    ["your subscription will automatically renew on feb. 29, 2028", "2028-02-29"],
    ["you’ll be charged $12.99 on sat, 9 jan 2027", "2027-01-09"],
    ["you will be charged usd 15 on monday, 1st february 2027.", "2027-02-01"],
    ["your next payment of sar 49.00 is scheduled for 21 sept. 2027", "2027-09-21"],
    ["your next charge will be taken on january 22, 2027", "2027-01-22"],
    ["next bill: 27-feb-2027", "2027-02-27"],
    ["we'll charge you $20 on 1 june 2027", "2027-06-01"],
  ] as const) assert.equal(renewalDate(text), expected, text);
});

test("Saudi and Arabic renewal dates are parsed after email normalization", () => {
  for (const [text, expected] of [
    ["تاريخ التجديد 4 فبراير 2027", "2027-02-04"],
    ["تاريخ الدفعه القادمه: الاحد، 7 مارس، 2027م", "2027-03-07"],
    ["سيتجدد اشتراكك تلقائيا في 13 اغسطس 2027", "2027-08-13"],
    ["موعد التجديد القادم: 31 / 12 / 2027", "2027-12-31"],
    ["سيتم تجديد اشتراكك تلقائيا بتاريخ 1 يناير 2027", "2027-01-01"],
    ["سيتم خصم مبلغ 49.99 ر.س. في يوم الخميس الموافق 4 فبراير 2027", "2027-02-04"],
    ["الفاتوره التاليه: 15 كانون الثاني 2027", "2027-01-15"],
    ["الدفعه القادمه 2027/02/01", "2027-02-01"],
  ] as const) assert.equal(renewalDate(text), expected, text);
});

test("Arabic renewal notices accept short plan names before an explicit date in the same clause", () => {
  for (const text of [
    "سيتجدد اشتراكك في xbox game pass بتاريخ 2027-01-26 تلقائيا.",
    "سيتم تجديد اشتراكك في شاهد في اي بي بتاريخ 26 يناير 2027",
    "يتجدد اشتراكك في ابل tv+ بتاريخ: 26/01/2027",
    "سيتجدد اشتراكك تلقائيا في microsoft 365 بتاريخ 26 يناير 2027",
  ]) assert.equal(renewalDate(text), "2027-01-26", text);
  for (const text of [
    "سيتجدد اشتراكك في xbox game pass. الدفع بتاريخ 2027-01-26",
    "يتجدد اشتراكك في شاهد، بتاريخ 2027-01-26",
    "سيتم تجديد اشتراكك في شاهد وتم الخصم بتاريخ 2027-01-26",
    "سيتجدد اشتراكك في xbox game pass invoice بتاريخ 2027-01-26",
    "سيتجدد اشتراكك في شاهد بتاريخ 01/02/2027",
  ]) assert.equal(renewalDate(text), null, text);
});

test("explicit past deadlines and unambiguous numeric dates survive unchanged", () => {
  for (const [input, expected] of [
    ["2020-02-29", "2020-02-29"], ["2027-01-01t00:00:00z", "2027-01-01"],
    ["12/31/2027", "2027-12-31"], ["31/12/2027", "2027-12-31"],
    ["28.02.2027", "2027-02-28"], ["1-1-2027", "2027-01-01"],
  ] as const) assert.equal(renewalDate("next billing date: " + input), expected, input);
  for (const input of ["03/04/2027", "7-8-2027", "2027-02-29", "31 april 2027", "2027-13-01", "june 3", "03/13/27", "1/2/1448", "2027.04/09"]) {
    assert.equal(renewalDate("renewal date: " + input), null, input);
  }
});

test("renewal labels cannot borrow the date of a different event", () => {
  for (const text of [
    "renewed on 2027-01-01", "payment received on 2027-01-01", "your trial ends on 2027-01-01",
    "your next payment. last charge 2027-02-11", "renews annually. receipt date 2027-03-10",
    "next billing date: unavailable. you were charged $20 on 2027-05-14",
    "next charge: $20.00. card expires on 2027-02-15", "next billing date in your settings: 2027-02-15",
    "next payment june 5. invoice issued 2027-02-17", "your plan won't renew on 2027-04-09",
    "your subscription will not automatically renew on february 11, 2027",
    "تاريخ التجديد: غير متوفر. تم خصم 49 ريال في 2027-01-10", "لن يتجدد اشتراكك في 1 يناير 2027",
  ]) assert.equal(renewalDate(text), null, text);
  assert.equal(renewalDate("next payment pending. last charge 2027-01-02. renews on feb 2, 2027"), "2027-02-02");
  assert.equal(renewalDate("previous renewal date: 2026-12-07. next billing date: 2027-01-07"), "2027-01-07");
  assert.equal(renewalDate("تاريخ الدفع 2026-12-07. تاريخ التجديد 2027-01-07"), "2027-01-07");
});

test("direct web subscriptions include price, product or card qualifiers in renewal notices", () => {
  for (const input of [
    "your subscription will renew at $20.00 usd per month on january 29, 2027.",
    "your upcoming payment of us$20.00 is scheduled for jan 29, 2027.",
    "your plan renews automatically for $20/month on 29 january 2027.",
    "next billing date for chatgpt plus: 2027-01-29.",
    "next payment for claude pro is due on friday, january 29, 2027.",
    "تاريخ تجديد الاشتراك في 29 يناير 2027.",
    "سيتم تجديد اشتراكك في chatgpt plus يوم 29 يناير 2027.",
    "موعد تجديد اشتراكك في كلود برو هو 29 يناير 2027.",
    "سيتم خصم مبلغ 20 دولار امريكي من بطاقتك بتاريخ 29 يناير 2027.",
  ]) assert.equal(renewalDate(input), "2027-01-29", input);
  for (const input of [
    "your next payment failed for chatgpt plus on 2027-01-29.",
    "next payment for card issued on 2027-01-29.",
    "next payment of $20 usd. card expires january 29, 2027.",
    "next billing date 04/05/2027.",
    "سيتجدد اشتراكك في تطبيق تم الدفع يوم 29 يناير 2027.",
    "لن يتم تجديد اشتراكك في كلود برو يوم 29 يناير 2027.",
    "renewal date: 2027-01-29. next payment on feb 2, 2027.",
  ]) assert.equal(renewalDate(input), null, input);
});

test("Stripe and direct receipts distinguish a settled payment from a future charge", () => {
  for (const input of [
    "invoice number 123. date of issue dec 28, 2026. date paid dec 29, 2026. next payment jan 29, 2027.",
    "amount paid $20.00 paid on december 29, 2026",
    "amount paid date paid payment method $20.00 december 29, 2026 visa ending 0012",
    "$20.00 paid december 29, 2026",
    "your payment was received on 29 dec 2026.",
    "your card was charged $20 usd on tue, 29 december 2026.",
    "you were charged sar 75 on 2026-12-29.",
    "payment successful. payment date: 2026-12-29.",
    "تم خصم مبلغ 75 ريال سعودي بتاريخ 29 ديسمبر 2026.",
    "تم الدفع بنجاح يوم 29 ديسمبر 2026.",
    "تاريخ السداد الفعلي: 29 ديسمبر 2026",
    "تاريخ الدفع: 29 ديسمبر 2026. تم دفع مبلغ 20 دولار.",
  ]) assert.equal(paymentDate(input), "2026-12-29", input);
  for (const input of [
    "next payment date: january 29, 2027. amount paid $20.",
    "you will be charged $20 on january 29, 2027.",
    "you'll be charged on 2027-01-29",
    "no payment was received on january 29, 2027.",
    "this invoice must be paid on 2027-01-29",
    "you will not be charged on 29 jan 2027.",
    "amount paid $20. card expires 2027-01-29",
    "amount paid $20 dec 29 – jan 29, 2027",
    "amount paid $20 december 29, 2026 – january 29, 2027",
    "amount paid date paid payment method 29 jan 2027",
    "invoice issued on 2027-01-29.",
    "charge date: 2027-01-29.",
    "payment date: 2027-01-29.",
    "payment failed. next attempt january 29, 2027.",
    "date paid 03/04/2027.",
    "paid jan 1, 2027. paid feb 1, 2027.",
    "سيتم خصم 20 دولار يوم 29 يناير 2027.",
    "لم يتم الدفع في 29 يناير 2027.",
    "تاريخ الدفعه القادمه 29 يناير 2027. تم السداد بنجاح.",
  ]) assert.equal(paymentDate(input), null, input);
});

test("subscription periods use both printed dates, with the first year inferred only across an unambiguous boundary", () => {
  for (const input of [
    "chatgpt plus subscription (per seat) dec 29, 2026 – jan 29, 2027 1 $20.00",
    "claude pro dec 29 – jan 29, 2027",
    "29 dec 2026 — 29 jan 2027 claude pro",
    "billing period: december 29, 2026 - january 29, 2027",
    "service period: 2026-12-29 – 2027-01-29",
    "subscription period: 12/29/2026 to 01/29/2027.",
    "فتره الاشتراك من 29 ديسمبر 2026 الى 29 يناير 2027.",
    "فتره الفوتره: 29 ديسمبر حتي 29 يناير 2027",
  ]) assert.deepEqual(servicePeriod(input), { start: "2026-12-29", end: "2027-01-29" }, input);
  assert.deepEqual(servicePeriod("chatgpt plus jan 31 – feb 28, 2027"), {start: "2027-01-31", end: "2027-02-28"});
  assert.deepEqual(servicePeriod("subscription period feb 29, 2028 to feb 28, 2029"), {start: "2028-02-29", end: "2029-02-28"});
  for (const input of [
    "travel dates dec 29, 2026 – jan 29, 2027",
    "chatgpt plus offer valid dec 29 – jan 29, 2027",
    "chatgpt plus trial period dec 29 – jan 29, 2027",
    "receipt. payment date 2026-12-29. next payment 2027-01-29.",
    "billing period: 03/04/2027 to 03/05/2027.",
    "subscription period: feb 29, 2027 - mar 29, 2027.",
    "service period jan 1, 2027 – dec 31, 2026.",
    "service period jan 1, 2027 – jan 1, 2027.",
    "subscription period: dec 29 - jan 29",
    "subscription period: nov 29 – dec 29, 2026. billing period: dec 29 – jan 29, 2027",
  ]) assert.equal(servicePeriod(input), null, input);
});
