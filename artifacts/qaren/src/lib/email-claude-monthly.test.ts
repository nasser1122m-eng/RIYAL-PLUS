import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSubscriptions, projectedRenewal, type EmailMessage } from "./email-subscriptions";

const charge: EmailMessage = {
  id: "1", account: "test", from: "billing@anthropic.com", date: "2028-01-31",
  subject: "Your receipt from Anthropic", text: "Claude subscription. Amount paid USD 27.41.",
};
const read = (change: Partial<EmailMessage> = {}, ...others: EmailMessage[]) =>
  detectSubscriptions([{...charge, ...change}, ...others], "2028-02-02")[0]!;

test("a direct Claude subscription without a billing interval suggests one calendar month", () => {
  const item = read();
  assert.equal(item.status, "active");
  assert.equal(item.cycle, "monthly");
  assert.equal(item.cycleSource, "estimate");
  assert.equal(item.next, null);
  assert.equal(item.forecast?.source, "delivery");
  assert.equal(projectedRenewal(item), "2028-02-29");
  const december = detectSubscriptions([{...charge, from:"receipts@stripe.com", date:"2027-12-18",
    text: charge.text + " Date paid Dec 16, 2027."}], "2028-01-02")[0]!;
  assert.equal(december.forecast?.source, "payment");
  assert.equal(projectedRenewal(december), "2028-01-16");
});

test("a partial Claude subscription receipt can suggest a date without verifying the price", () => {
  const item = read({text: "Claude Max subscription. Remaining time. Amount paid $27.41. Date paid January 15, 2028."});
  assert.equal(item.partialCharge, true);
  assert.equal(item.next, null);
  assert.equal(item.cycleSource, "estimate");
  assert.equal(item.renewalPrice, undefined);
  assert.equal(projectedRenewal(item), "2028-02-15");
  const change = read({text: "Unused time on Claude Pro. Remaining time on Claude Max. Amount paid USD 27.41."});
  assert.equal(change.partialCharge, true);
  assert.equal(change.cycleSource, "estimate");
  assert.equal(projectedRenewal(change), "2028-02-29");
  const pro = read({text: "Claude Pro. Prorated charge. Amount paid USD 27.41."});
  assert.equal(pro.cycleSource, "estimate");
  const yearly = read({text: "Claude Pro. Prorated charge. Amount paid USD 27.41. Annual plan."});
  assert.equal(yearly.cycle, "yearly");
  assert.notEqual(yearly.cycleSource, "estimate");
  const fullPeriod = read({text: "Claude Max subscription. Prorated charge. Jan 30 – Feb 29, 2028. Total paid $27.41."});
  assert.equal(fullPeriod.cycleSource, "period");
  assert.equal(projectedRenewal(fullPeriod), "2028-02-29");
  const shortPeriod = read({text: charge.text + " Prorated. Jan 31 – Feb 10, 2028."});
  assert.equal(shortPeriod.partialCharge, true);
  assert.equal(projectedRenewal(shortPeriod), null);
});

test("stated dates, service periods, paid history and annual plans outrank the estimate", () => {
  const stated = read({text:charge.text + " Next payment February 8, 2028."});
  assert.equal(stated.next, "2028-02-08");
  assert.notEqual(stated.cycleSource, "estimate");
  const period = read({text:charge.text + " Billing period Jan 23 – Feb 23, 2028."});
  assert.equal(period.cycleSource, "period");
  assert.equal(projectedRenewal(period), "2028-02-23");
  const history = read({}, {...charge, id:"2", date:"2027-12-31"});
  assert.equal(history.cycleSource, "history");
  const yearly = read({text:charge.text + " Billed annually."});
  assert.equal(yearly.cycle, "yearly");
  assert.equal(projectedRenewal(yearly), "2029-01-31");
  const older = read({}, {...charge, id:"2", date:"2027-10-03", text:charge.text + " Annual subscription."});
  assert.notEqual(older.cycleSource, "estimate");
});

test("no monthly inference from a merchant alone, API purchases, store receipts or an ambiguous Pro tier", () => {
  for (const change of [
    {text: "Amount paid $27.41."},
    {text: charge.text + " Claude API credits."},
    {from: "no_reply@email.apple.com", subject:"Your receipt from Apple"},
    {text: "Claude Pro subscription. Amount paid USD 27.41."},
    {text: charge.text + " Payment failed."},
    {date: "2027-12-12"},
  ]) assert.notEqual(read(change)?.cycleSource, "estimate");
  assert.equal(read({text:"Amount paid $27.41."}).status, "review");
  const stopped = read({}, {...charge, id:"2", date:"2028-02-01", subject:"Subscription cancelled", text: "Claude subscription cancelled."});
  assert.equal(stopped.status, "cancelled");
  assert.equal(projectedRenewal(stopped), null);
});
