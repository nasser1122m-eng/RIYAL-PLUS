import assert from "node:assert/strict";
import test from "node:test";
import type { Recurring } from "./statement";
import { commitmentsFrom } from "./statement-commitments";
import { subsBack } from "./statement-pitch";
import { billerOf, cleanName, cleanVia, extraRows, extrasSum, guessesFor, newExtra, repick, shown, splits, whatAr, whatOf } from "./statement-via";

/**
 * A payment through a store (lib/statement-via.ts). The owner's own statement, 30 Nov 2026: two payments to Apple, 50
 * and 3.99, for Canva and iCloud, and «التزاماتي» kept both as «آبل». The rows here are made up.
 */
const row = (over: Partial<Recurring>): Recurring => ({ key: "apple com bill", name: "APPLE.COM/BILL", label: "آبل", amount: 50, times: 1, day: 16, kind: "sub", every: "month", sure: true, ...over });

test("a row that names a store and no company is asked about; one that names the subscription is not", () => {
  assert.equal(billerOf(row({})), "apple");
  assert.equal(billerOf(row({ name: "ITUNES.COM/BILL" })), "apple");
  assert.equal(billerOf(row({ name: "GOOGLE PLAY" })), "google");
  assert.equal(billerOf(row({ name: "GOOGLE *YouTubePremium" })), null, "the row itself says YouTube Premium");
  assert.equal(billerOf(row({ name: "APPLE.COM/BILL ICLOUD" })), null);
  assert.equal(billerOf(row({ name: "NETFLIX.COM" })), null);
  assert.equal(billerOf(row({ name: "APPLE STORE RIYADH PARK" })), null, "a shop, not the store that bills subscriptions");
  assert.equal(billerOf(row({ kind: "loan" })), null);
  assert.equal(billerOf(row({ person: true })), null);
});

test("the plans whose published price is the amount to the halala are offered, the store's own first", () => {
  assert.deepEqual(guessesFor(3.99, "apple").map((g) => [g.service, g.plan, g.titleAr]), [["icloud", "50gb", "iCloud+\u200e 50 جيجا"]]);
  assert.deepEqual(guessesFor(50, "apple").map((g) => [g.service, g.plan, g.titleAr]), [["canva", "pro", "Canva Pro"]]);
  const three = guessesFor(23.99, "apple").map((g) => g.service);
  assert.equal(three[0], "apple-music", "Apple's own first");
  assert.ok(three.includes("spotify") && three.includes("crunchyroll"));
  assert.deepEqual(guessesFor(49.99, "apple").map((g) => g.service), ["disney"], "a console's membership is not bought through Apple");
  assert.deepEqual(guessesFor(1.15, "apple"), [], "a price nobody publishes: nothing is guessed");
  assert.deepEqual(guessesFor(449.9, "apple").map((g) => [g.service, g.every]), [["disney", "year"]], "a year paid at once");
  assert.ok(!guessesFor(3.99, "google").some((g) => g.service === "icloud"));
});

test("a company picked from the list carries its plan only when the amount is one plan's price", () => {
  assert.deepEqual(whatOf("canva", 50), { service: "canva", plan: "pro" });
  assert.deepEqual(whatOf("canva", 54.99), { service: "canva" });
  assert.equal(whatAr({ service: "canva", plan: "pro" }), "Canva Pro");
  assert.equal(whatAr({ service: "canva" }), "Canva");
  assert.equal(whatAr({ name: "  ChatGPT   Plus " }), "ChatGPT Plus");
  assert.equal(whatAr({ service: "nobody" }), null);
  assert.equal(cleanName("<b>ChatGPT</b> | 99"), "b ChatGPT b 99");
});

test("what he said it is becomes the commitment: the catalogue's plan, or the name he typed", () => {
  const today = "2026-11-30";
  const [plain] = commitmentsFrom([row({})], [], today);
  assert.equal(plain!.name, "آبل");
  assert.equal(plain!.ref, undefined);
  const [canva] = commitmentsFrom([row({ what: { service: "canva", plan: "pro" } })], [], today);
  assert.equal(canva!.name, "Canva Pro");
  assert.deepEqual(canva!.ref, { type: "service", service: "canva", plan: "pro" });
  assert.equal(canva!.amount, 50);
  const [typed] = commitmentsFrom([row({ amount: 99.99, what: { name: "ChatGPT Plus" } })], [], today);
  assert.equal(typed!.name, "ChatGPT Plus");
  assert.equal(typed!.ref, undefined);
  const [loose] = commitmentsFrom([row({ amount: 54.99, what: { service: "canva" } })], [], today);
  assert.equal(loose!.name, "Canva");
  assert.equal(loose!.ref, undefined, "no plan of it costs that: nothing is guessed");
  // Two payments through one store, each named: two commitments, and neither is taken for the other.
  const both = commitmentsFrom([row({ what: { service: "canva", plan: "pro" } }), row({ key: "apple com bill #2", amount: 3.99, day: 21, what: { service: "icloud", plan: "50gb" } })], [], today);
  assert.deepEqual(both.map((c) => c.name), ["Canva Pro", "iCloud+‎ 50 جيجا"]);
  // One he follows already under that plan is not added again.
  assert.equal(commitmentsFrom([row({ what: { service: "canva", plan: "pro" } })], [canva!], today).length, 0);
});

test("the figure counts a plan he confirmed as it counts one the statement named", () => {
  const today = "2026-11-30";
  const none = subsBack([row({ amount: 49.99 })], today);
  assert.equal(none.count, 0, "«آبل» alone says nothing of the plan");
  const said = subsBack([row({ amount: 49.99, what: { service: "disney", plan: "monthly" } })], today);
  assert.equal(said.count, 1);
  assert.equal(said.yearly, Math.floor(49.99 * 12 - 449.9), "the company's own price for a year");
});

// ------------------------------------------------------------------ a phone bill that carries more than the line

const bill = (over: Partial<Recurring> = {}): Recurring => ({ key: "stc", name: "STC", amount: 350, times: 1, day: 10, kind: "bill", every: "month", sure: true, ...over });

test("what he names inside a phone bill is told apart only when it says what and how much, and is less than the bill", () => {
  const blank = newExtra("a");
  assert.equal(extrasSum([blank]), 0);
  assert.equal(splits(bill(), [blank]), false, "nothing chosen yet");
  const osn = repick(blank, "s:osn");
  assert.equal(osn.amount, 48.99, "the company's cheapest published plan, as a start");
  assert.equal(splits(bill(), [osn]), true);
  assert.equal(extrasSum([osn, { id: "b", pick: "loan", amount: 100 }]), 148.99);
  assert.equal(splits(bill(), [{ id: "b", pick: "loan", amount: 350 }]), false, "the whole bill cannot be an instalment and a line");
  assert.equal(splits(bill({ every: "quarter" }), [osn]), false);
  assert.equal(extrasSum([{ id: "c", pick: "", amount: 80 }]), 0, "an amount with no word for what it is");
});

test("another choice for the same line: an amount we filled in follows it, one he typed stays", () => {
  const osn = repick(newExtra("a"), "s:osn");
  assert.equal(repick(osn, "s:shahid").amount, 44.99);
  assert.equal(repick(osn, "loan").amount, 0, "an instalment has no published price");
  assert.equal(repick({ ...osn, amount: 60 }, "s:shahid").amount, 60);
});

test("each thing he named is a commitment of its own, and the line keeps the rest", () => {
  const today = "2026-11-30";
  const extras = [repick(newExtra("a"), "s:osn"), { id: "b", pick: "loan", amount: 100 }, { id: "c", pick: "line", amount: 60 }, { id: "d", pick: "", amount: 5 }];
  const rows = extraRows(bill({ label: "stc" }), extras);
  assert.deepEqual(rows.map((r) => [r.name, r.amount, r.kind, r.day]), [["OSN+\u200e", 48.99, "sub", 10], ["قسط جهاز", 100, "loan", 10], ["stc خط ثاني", 60, "bill", 10]]);
  assert.deepEqual(rows[0]!.what, { service: "osn", plan: "standard" });
  const kept = commitmentsFrom([{ ...bill(), amount: 350 - extrasSum(extras) }, ...rows], [], today);
  assert.deepEqual(kept.map((c) => [c.name, c.amount]), [["STC", 141.01], ["OSN+\u200e Standard", 48.99], ["قسط جهاز", 100], ["stc خط ثاني", 60]]);
  assert.deepEqual(kept[1]!.ref, { type: "service", service: "osn", plan: "standard" });
  // A bill paid through SADAD: no card returns on it, nor on what it carries.
  assert.ok(extraRows(bill({ move: true }), [repick(newExtra("a"), "s:osn")]).every((r) => r.move === true));
});

test("a name that ends in a plus keeps it in its place in a right-to-left line", () => {
  assert.equal(shown("Snapchat+"), "Snapchat+\u200e");
  assert.equal(shown("Canva Pro"), "Canva Pro");
});

test("ChatGPT's plans are offered at the App Store's own prices for Saudi Arabia", () => {
  // 89.99 is also what شاهد asks for its fullest plan: both are offered, and he says which.
  assert.deepEqual(guessesFor(89.99, "apple").map((g) => `${g.service}/${g.plan}`).sort(), ["chatgpt/plus", "shahid/all"]);
  assert.ok(guessesFor(35, "apple").some((g) => g.service === "chatgpt" && g.plan === "go"));
  assert.equal(billerOf(row({ name: "OPENAI *CHATGPT SUBSCR" })), null, "the row names it: nothing to ask");
  const [plus] = commitmentsFrom([row({ amount: 89.99, what: { service: "chatgpt", plan: "plus" } })], [], "2026-11-30");
  assert.equal(plus!.name, "ChatGPT Plus");
  assert.deepEqual(plus!.ref, { type: "service", service: "chatgpt", plan: "plus" });
});

test("what he answered is kept only as an answer: a store, an amount, and a subscription that still says something", () => {
  const kept = cleanVia({ v: 1, items: { "apple|5000": { service: "canva", plan: "pro" }, "apple|8999": { name: "  ChatGPT  <b>" }, "google|399": { service: "nobody" }, "paypal|100": { name: "X" }, "apple|abc": { name: "Canva" }, "apple|1": { name: "a" } } });
  assert.deepEqual(kept, { "apple|5000": { service: "canva", plan: "pro" }, "apple|8999": { name: "ChatGPT b" } });
  assert.deepEqual(cleanVia(null), {});
  assert.deepEqual(cleanVia({ "apple|5000": { name: "Canva" } }), {}, "a shape that is not ours holds nothing");
  assert.deepEqual(cleanVia({ v: 1, items: { "apple|5000": { service: "canva", plan: "no-such-plan" } } }), {});
});
