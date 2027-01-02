import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSubscriptions } from "./email-subscriptions";
import { savedPayment, sourceUsd, switchUnit } from "./subscription-money";
import { reviewedDetails, suggestedDetails } from "./email-review";

function receipt(text: string, receiptText?: string) {
  return detectSubscriptions([{
    id: "receipt", account: "demo", from: "billing@anthropic.com",
    date: "2028-03-06", subject: "Your receipt from Anthropic",
    text: "Claude Max subscription. " + text, receiptText,
  }], "2028-03-07")[0]!;
}

test("flattened dates cannot become amounts or consume the currency of a receipt", () => {
  for (const sample of [
    "Date paid Mar 6, 2028 USD 23.50",
    "Date paid 6 March 2028 $23.50 USD",
    "Date paid 2028-03-06 US$23.50",
    "Date paid 06/03/2028 USD $23.50",
    "Date paid $23.50 USD 6 March 2028",
    "تاريخ الدفع ٦ مارس ٢٠٢٨ ٢٣٫٥٠ دولار",
  ]) {
    const item = receipt(sample);
    assert.deepEqual([item.amount, item.currency], [23.5, "USD"], sample);
  }
});

test("Stripe paid totals outrank list prices and convert once on save", () => {
  for (const sample of [
    "$23.50 USD paid on Mar 6, 2028. Total $20.00. VAT $3.50.",
    "Amount paid US$23.50. $20.00 per month.",
    "Amount paid USD $23.50. Total $20.00.",
    "Amount paid Date paid Payment method $23.50 March 6, 2028 Visa 0000. Total $20.",
  ]) {
    const item = receipt(sample);
    const saved = reviewedDetails(item, suggestedDetails(item));
    assert.deepEqual([saved?.originalUsd, saved?.amount], [23.5, 88.13], sample);
  }
  assert.equal(receipt("Total paid $20.00. Total paid $23.50.").amount, null);
});

test("a hypothetical refund does not suppress a full receipt or hide an actual proration", () => {
  const total = "Total paid $23.50.";
  for (const item of [
    receipt(total + " This may include prorated charges."),
    receipt(total, "Claude Max subscription. If you cancel, you won't be prorated."),
  ]) {
    assert.ok(!item.partialCharge);
    assert.equal(suggestedDetails(item).amount, "23.5");
  }
  assert.equal(receipt(total + " Prorated charge. This may include prorated charges.").partialCharge, true);
  assert.equal(receipt(total, "Claude Max subscription. Unused time credit.").partialCharge, true);
});

test("changing currency and reopening an imported payment preserves the source amount", () => {
  const usd = {unit:"USD" as const, amount:"35.99"};
  const sar = switchUnit(usd, "SAR", 29);
  assert.deepEqual([sar.unit, sar.amount], ["SAR","134.96"]);
  assert.equal(sourceUsd(sar), 35.99);
  assert.equal(sourceUsd({...sar, amount:"140"}), undefined);
  const again = switchUnit(sar, "USD", 29);
  assert.deepEqual([again.unit, again.amount], ["USD","35.99"]);
  assert.deepEqual(savedPayment({originalUsd:35.99,amount:134.96}), usd);
  assert.deepEqual(savedPayment({originalUsd:35.99,amount:140}), {amount:"140",unit:"SAR"});
  assert.equal(switchUnit({unit:"SAR",amount:"100"}, "USD").amount, "");
});
