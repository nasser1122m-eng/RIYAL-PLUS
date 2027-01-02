import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSubscriptions } from "./email-subscriptions";
import { retainDrafts, suggestedDetails, reviewedDetails, validateSelection, alreadyAdded } from "./email-review";

const [candidate] = detectSubscriptions([{
  id: "private-id", account: "inbox@example.com", subject: "Netflix subscription renewed", from: "billing@netflix.com",
  text: "Total SAR 49 monthly. Next payment February 2, 2027. Reference PRIVATE-42.",
}], "2027-01-02");
const item = candidate!;
const draft = suggestedDetails(item);
test("a review has no default selections and saves only allowlisted fields", () => {
  assert.equal(validateSelection([item], {}, []).rows.length, 0);
  const {rows, error} = validateSelection([item], { [item.id]: draft }, []);
  assert.equal(error, "");
  assert.deepEqual(rows, [{
    name: "Netflix", amount: 49, renewalEstimated:false, cycle: "monthly", everyMonths: null, next: "2027-02-02",
    choice: { category: "subscriptions", kind: "video", ref: { type: "service", service: "netflix", plan: "standard" } },
  }]);
  assert.doesNotMatch(JSON.stringify(rows), /@|private|reference|email-|receipt/i);
});
test("unmatched prices and renamed services never imply a plan", () => {
  assert.equal(reviewedDetails(item, { ...draft, name: "Other" })?.choice.ref, null);
  assert.equal(reviewedDetails(item, { ...draft, amount: "44.50" })?.choice.ref, null);
  for (const [cycle, months] of [["quarterly", 3], ["halfyearly", 6]] as const) {
    const details = reviewedDetails(item, { ...draft, cycle });
    assert.equal(details?.cycle, "months");
    assert.equal(details.everyMonths, months);
    assert.equal(details.choice.ref, null);
  }
});
test("USD is converted once, unsupported currencies and incomplete values require corrections", () => {
  const usd = {...item, currency: "USD"};
  assert.equal(suggestedDetails(usd).amount, "49");
  assert.equal(reviewedDetails(usd, suggestedDetails(usd))?.amount, 183.75);
  assert.equal(reviewedDetails(usd, suggestedDetails(usd))?.originalUsd, 49);
  assert.equal(suggestedDetails({...usd, currency:"EUR"}).amount, "");
  assert.equal(reviewedDetails({...item, status:"cancelled"}, draft), null);
  assert.equal(reviewedDetails(item, {...draft, next:"2027-02-30"}), null);
  assert.equal(reviewedDetails(item, {...draft, cycle:""}), null);
  for (const amount of ["", "0", "-5", "1.005", "1e12", "NaN"]) {
    assert.equal(reviewedDetails(item, {...draft, amount}), null);
  }
  assert.equal(reviewedDetails(usd, {...draft, amount:"55.71"})?.amount, 55.71);
});
test("rechecking the current list and the whole selection prevents duplicate saves", () => {
  assert.ok(alreadyAdded(item, [{name: "أخرى", status:"snoozed", commit:{ref:{service:"netflix"}}}]));
  assert.ok(!alreadyAdded(item, [{name:"Netflix", status:"cancelled"}]));
  const extra = {...item, id:"second", amount:71};
  const saved = [{name:" NET-flix ",status:"active"}];
  assert.equal(validateSelection([item], { [item.id]: draft }, saved).rows.length, 0);
  const drafts = {[item.id]:draft, second:suggestedDetails(extra)};
  assert.equal(validateSelection([item, extra], drafts, []).rows.length, 0);
  assert.equal(validateSelection([item, extra], {...drafts, second:{...drafts.second, name:"Netflix 2"}}, []).rows.length, 2);
});
test("edits follow an existing result across scans without carrying over to replacements or cancellations", () => {
  const edited = {...draft, amount:"46"};
  const merged = {...item, accounts:[...item.accounts, "second"], id:"new"};
  const cancelled = {...item, status:"cancelled" as const};
  const pending = {[item.id]:edited};
  assert.deepEqual(retainDrafts([item], [cancelled,merged], pending), {new:edited});
  assert.deepEqual(retainDrafts([item], [cancelled], pending), {});
  assert.deepEqual(retainDrafts([item], [{...merged, accounts:["different"]}], pending), {});
  assert.deepEqual(retainDrafts([item], [{...merged, amount:75}], pending), {});
});
