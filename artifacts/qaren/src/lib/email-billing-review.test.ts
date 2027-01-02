import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSubscriptions, parseEmail, projectedRenewal, type EmailMessage } from "./email-subscriptions";
import { amountInSar, changeCycle, suggestedDetails, reviewedDetails, updateTarget, validateSelection } from "./email-review";

const today = "2027-04-15";
const inbox = (subject: string, text: string, fields: Partial<EmailMessage> = {}): EmailMessage => ({
  subject, text, id: "1", date: "2027-04-06", from: "billing@anthropic.com", account: "a", ...fields,
});
const receipt = inbox("Your receipt from Anthropic", "Claude Pro subscription. Amount paid USD 19.99.");
const read = (...messages: EmailMessage[]) => detectSubscriptions(messages, today)[0]!;

test("the latest named receipt survives unrelated footer copy in a PDF and an older plan notice", () => {
  const older = inbox("Your Claude Pro subscription", "Your subscription is now active. Next payment April 15, 2027.",
    { id: "2", date: "2027-03-17" });
  const charge = { ...receipt, receiptText:
    "Claude Pro subscription. Apr 5 – May 5, 2027. Date paid Apr 5, 2027. Total paid $19.99. Please refer to API documentation. PRIVATE_EXAMPLE" };
  const item = read(older, charge);
  assert.equal(item.amount, 19.99);
  assert.equal(item.currency, "USD");
  assert.equal(item.lastDate, "2027-04-06");
  assert.equal(item.next, null);
  assert.equal(item.cycle, "monthly");
  assert.equal(projectedRenewal(item), "2027-05-05");
  assert.equal(item.forecast?.source, "period");
  assert.doesNotMatch(JSON.stringify(parseEmail(charge, today)), /PRIVATE_EXAMPLE|documentation|billing@/);
});

test("a stated renewal takes priority over the payment anniversary", () => {
  const item = read({ ...receipt, text: receipt.text + " Monthly. Date paid Apr 5, 2027. Next payment May 2, 2027." });
  assert.equal(projectedRenewal(item), "2027-05-02");
  assert.equal(reviewedDetails(item, suggestedDetails(item))?.renewalEstimated, false);
});

test("month end, the printed payment date and dollar estimates survive review", () => {
  const item = detectSubscriptions([inbox("Claude Max receipt",
    "Claude Max plan. Amount paid USD 19.99. Date paid January 31, 2027.", { date: "2027-02-01" })], "2027-02-10")[0]!;
  const draft = suggestedDetails(item);
  assert.equal(draft.unit, "USD");
  assert.equal(draft.amount, "19.99");
  assert.equal(draft.next, "2027-02-28");
  assert.equal(item.forecast?.source, "payment");
  const saved = reviewedDetails(item, draft)!;
  assert.equal(saved.amount, 74.96);
  assert.equal(saved.originalUsd, 19.99);
  assert.equal(saved.renewalAnchorDay, 31);
  assert.equal(saved.renewalEstimated, true);
  assert.equal(reviewedDetails(item, { ...draft, next: "2027-02-24", editedDate: true })?.renewalAnchorDay, undefined);
});

test("a next price can differ from this month's original charge", () => {
  const item = read(inbox("Netflix subscription receipt",
    "Monthly plan. Amount paid USD 5.00. Next payment $12.00 on May 6, 2027.", { from: "receipts@netflix.com" }));
  assert.equal(item.amount, 5);
  assert.equal(item.renewalPrice?.amount, 12);
  assert.equal(reviewedDetails(item, suggestedDetails(item))?.amount, 45);
});

test("one receipt without a cadence asks for the cycle or uses a confirmed saved one", () => {
  const item = read(receipt);
  assert.equal(item.cycle, null);
  assert.equal(projectedRenewal(item), null);
  const draft = suggestedDetails(item);
  assert.equal(changeCycle(item, draft, "monthly").next, "2027-05-06");
  const existing = { id: "old", name: "Claude", manual: true, status: "active", cycle: "monthly", updated_date: "a" };
  const target = updateTarget(item, [existing]);
  assert.equal(target?.id, "old");
  const update = suggestedDetails(item, target);
  assert.equal(update.next, "2027-05-06");
  assert.equal(validateSelection([item], { [item.id]: update }, [existing]).rows[0]?.updateId, "old");
  assert.equal(validateSelection([item], { [item.id]: update }, [{ ...existing, updated_date: "b" }]).rows.length, 0);
  assert.equal(updateTarget(item, [existing, { ...existing, id: "second" }]), undefined);
});

test("no estimate from partial charges, deactivated plans or old receipts", () => {
  const partial = read({ ...receipt, text: receipt.text + " Monthly billing, prorated charge." });
  assert.equal(projectedRenewal(partial), null);
  const stopped = read(receipt, inbox("Claude Pro subscription cancelled",
    "Your Claude subscription has been cancelled.", { date: "2027-04-10", id: "2" }));
  assert.equal(projectedRenewal(stopped), null);
  const old = read({ ...receipt, text: receipt.text + " Monthly plan. Date paid January 7, 2027." });
  assert.notEqual(old.status, "active");
  assert.equal(projectedRenewal(old), null);
});

test("a different plan or a mixed-tier invoice cannot set the renewal for Claude Pro", () => {
  for (const plan of ["Claude Max", "Claude Pro and Claude Max"]) {
    const receiptText = plan + " monthly subscription. Apr 5 – May 5, 2027. Date paid Apr 5, 2027. Next payment May 5, 2027.";
    assert.deepEqual(read({ ...receipt, receiptText }), read(receipt), plan);
  }
  const older = inbox("Your receipt from Anthropic", "Claude Max subscription. Amount paid USD 19.99.",
    { id: "2", date: "2027-03-06" });
  const item = read(receipt, older);
  assert.equal(item.cycle, null);
  assert.equal(projectedRenewal(item), null);
});

test("a prorated period is neither a billing cycle nor the price of the next full payment", () => {
  const partial = { ...receipt, date: "2027-04-10",
    receiptText: "Claude Pro subscription. Prorated charge. Apr 10 – Apr 17, 2027. Total paid $19.99." };
  const older = { ...receipt, id: "2", date: "2027-03-10" };
  for (const item of [read(partial), read(partial, older)]) {
    assert.equal(item.cycle, null);
    assert.equal(projectedRenewal(item), null);
    assert.equal(suggestedDetails(item).amount, "");
  }
  const priced = read({ ...partial, text: receipt.text + " Next payment $25.99 on April 17, 2027." });
  const draft = suggestedDetails(priced);
  assert.equal(draft.amount, "25.99");
  assert.equal(draft.unit, "USD");
  assert.equal(draft.next, "2027-04-17");
});

test("recent delivery cannot revive expired PDF coverage without a printed payment date", () => {
  const item = read({ ...receipt, receiptText: "Claude Pro subscription. Jan 5 – Feb 5, 2027. Total paid $19.99." });
  assert.notEqual(item.status, "active");
  assert.equal(projectedRenewal(item), null);
});

test("conflicting renewal dates leave the calendar blank even when a monthly cycle is known", () => {
  const text = receipt.text + " Monthly. Next payment May 2, 2027.";
  const item = read({ ...receipt, text, receiptText: "Claude Pro subscription. Next payment May 9, 2027." });
  assert.equal(item.next, null);
  assert.equal(item.forecast, undefined);
  assert.equal(projectedRenewal(item), null);
  assert.equal(suggestedDetails(item).next, "");
});

test("USD conversion is rounded once in halalas and SAR is never converted twice", () => {
  assert.equal(amountInSar("19.99", "USD"), 74.96);
  assert.equal(amountInSar("0.02", "USD"), 0.08);
  assert.equal(amountInSar("74.96", "SAR"), 74.96);
  assert.equal(amountInSar("1.001", "USD"), null);
});

test("a partial Claude charge can be reviewed, converted and saved without retyping an amount or date", () => {
  const item = read(inbox("Your receipt from Anthropic", "Remaining time on Claude Max. Amount paid USD 23.58."));
  const draft = suggestedDetails(item);
  assert.deepEqual([draft.unit, draft.amount, draft.cycle, draft.next], ["USD","23.58","monthly","2027-05-06"]);
  const saved = validateSelection([item], { [item.id]: draft }, []).rows[0]!;
  assert.deepEqual([saved.originalUsd, saved.amount, saved.next, saved.renewalEstimated, saved.amountEstimated],
    [23.58, 88.43, "2027-05-06", true, true]);
  const corrected = reviewedDetails(item, { ...draft, amount:"25.00" });
  assert.equal(corrected?.amountEstimated, undefined);
  assert.equal(corrected?.amount, 93.75);
  assert.equal(changeCycle(item, draft, "yearly").next, "2028-04-06");
  const previous = {manual:true, status:"active", cycle:"yearly", amount:375, originalUsd:100, next_renewal:"2027-12-30"};
  const update = suggestedDetails(item, previous);
  assert.deepEqual([update.unit, update.amount, update.cycle, update.next], ["USD","100","yearly","2027-12-30"]);
  assert.equal(reviewedDetails(item, update)?.amountEstimated, undefined);
});
