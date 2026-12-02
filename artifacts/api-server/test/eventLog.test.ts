import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { bankClicks, cardClicks, channelCounts, cleanEventData, ensureEventTable, eventSources, recordEvent, returningWallets, teamEvents, weeklyEventCounts } from "../src/lib/event-log";

const visitor = `evtest-${Date.now()}`;
const other = `evtest2-${Date.now()}`;
const teamer = `evtest3-${Date.now()}`;
const back = [`evback1-${Date.now()}`, `evback2-${Date.now()}`, `evback3-${Date.now()}`, `evback4-${Date.now()}`];
const late = `evtest4-${Date.now()}`;

describe("Riyal+'s own event log (loop 1)", () => {
  before(async () => {
    await ensureEventTable();
  });
  after(async () => {
    await db.execute(sql`delete from site_events where visitor in (${visitor}, ${other}, ${teamer}, ${late}, ${back[0]}, ${back[1]}, ${back[2]}, ${back[3]})`);
  });

  it("keeps only small flat values", () => {
    assert.deepEqual(cleanEventData({ store: "noon", amount: 200, mine: true, nested: { a: 1 }, list: [1], "bad key": "x", nan: Number.NaN }), { store: "noon", amount: 200, mine: true });
    assert.deepEqual(cleanEventData("text"), {});
    assert.deepEqual(cleanEventData(null), {});
    assert.equal(cleanEventData({ long: "x".repeat(200) }).long, "x".repeat(80));
  });

  it("drops events that are not on the list, and visitors without a usable id", async () => {
    assert.equal(await recordEvent({ name: "page_view", visitor }), false);
    assert.equal(await recordEvent({ name: "store_open", visitor: "short" }), false);
    assert.equal(await recordEvent({ name: "store_open", visitor: "has spaces in it" }), false);
  });

  it("the first test with real people: a statement read or not read, and a press on «اشترك», each under its own name", async () => {
    // What the browser sends: the file's kind and where it came from; for one not read, the reason. Nothing of its contents.
    assert.equal(await recordEvent({ name: "statement_ok", visitor, page: "/my-wallet", data: { source: "file", kind: "pdf" } }), true);
    assert.equal(await recordEvent({ name: "statement_failed", visitor: other, page: "/daily", data: { source: "file", kind: "pdf", why: "locked" } }), true);
    assert.equal(await recordEvent({ name: "statement_failed", visitor: other, page: "/daily", data: { source: "file", kind: "csv", why: "empty" } }), true);
    assert.equal(await recordEvent({ name: "plus_offer_tap", visitor, page: "/my-wallet", data: {} }), true);
    assert.equal(await recordEvent({ name: "plus_offer_tap", visitor: teamer, page: "/my-wallet", data: {}, team: true }), true);
    const rows = await weeklyEventCounts(1);
    const of = (name: string) => rows.find((r) => r.name === name);
    assert.ok(of("statement_ok")!.events >= 1 && of("statement_ok")!.visitors >= 1);
    assert.ok(of("statement_failed")!.events >= 2 && of("statement_failed")!.visitors >= 1);
    assert.ok(of("plus_offer_tap")!.events >= 1, "the team's own press is kept out of the count");
    const kept = (await db.execute(sql`select name, data, team from site_events where visitor in (${visitor}, ${other}, ${teamer}) and name in ('statement_ok', 'statement_failed', 'plus_offer_tap') order by id`)) as unknown as { rows?: { name: string; data: Record<string, unknown>; team: boolean }[] };
    const list = (Array.isArray(kept) ? kept : (kept.rows ?? [])) as { name: string; data: Record<string, unknown>; team: boolean }[];
    assert.deepEqual(list.map((r) => [r.name, r.data, r.team]), [
      ["statement_ok", { source: "file", kind: "pdf" }, false],
      ["statement_failed", { source: "file", kind: "pdf", why: "locked" }, false],
      ["statement_failed", { source: "file", kind: "csv", why: "empty" }, false],
      ["plus_offer_tap", {}, false],
      ["plus_offer_tap", {}, true],
    ]);
    // The old name, which the visit counter still hears, is not one the log keeps.
    assert.equal(await recordEvent({ name: "statement_read", visitor, data: { kind: "pdf", ok: true } }), false);
  });

  it("counts each event per week, with different visitors", async () => {
    assert.equal(await recordEvent({ name: "store_open", visitor, page: "/shops/noon", data: { store: "noon", from: "/my-wallet" } }), true);
    assert.equal(await recordEvent({ name: "store_open", visitor, page: "/shops/jarir", data: { store: "jarir", from: "/my-wallet" } }), true);
    assert.equal(await recordEvent({ name: "store_open", visitor: other, page: "/shops/noon", data: { store: "noon" } }), true);
    assert.equal(await recordEvent({ name: "wallet_finish", visitor, page: "/my-wallet", data: { quick: true } }), true);
    const rows = await weeklyEventCounts(1);
    const open = rows.find((r) => r.name === "store_open");
    assert.ok(open, "store_open is counted");
    assert.ok(open!.events >= 3 && open!.visitors >= 2);
    assert.match(open!.week, /^\d{4}-\d{2}-\d{2}$/);
    const sources = await eventSources(1);
    const fromWallet = sources.find((s) => s.name === "store_open" && s.from === "/my-wallet");
    assert.ok(fromWallet && fromWallet.events >= 2, "store visits from the wallet result");
    assert.ok(sources.some((s) => s.name === "store_open" && s.from === "direct"), "no «from» counts as direct");
  });

  it("counts «قدّم الآن» per bank and per card, apart from the bank's other links", async () => {
    const bank = `evbank${Date.now()}`;
    const apply = (who: string, card: string) => recordEvent({ name: "bank_outbound_click", visitor: who, page: "/cards", data: { bank, card, source: "cards_list", link: "apply", destination: "apply_page" } });
    assert.equal(await apply(visitor, "card-a"), true);
    assert.equal(await apply(visitor, "card-a"), true);
    assert.equal(await apply(other, "card-b"), true);
    assert.equal(await recordEvent({ name: "bank_outbound_click", visitor, page: "/cards/card-a", data: { bank, card: "card-a", source: "card_page", link: "verify", destination: "bank_site" } }), true);
    assert.equal(await recordEvent({ name: "offer_click", visitor, page: "/offers", data: { offer: "x", bank, where: "offers" } }), true);
    const banks = (await bankClicks(1)).filter((b) => b.bank === bank);
    assert.equal(banks.length, 1);
    assert.deepEqual({ clicks: banks[0]!.clicks, visitors: banks[0]!.visitors, other: banks[0]!.other }, { clicks: 3, visitors: 2, other: 1 });
    const cards = (await cardClicks(1)).filter((c) => c.bank === bank);
    assert.deepEqual(cards.map((c) => [c.card, c.clicks, c.visitors]), [["card-a", 2, 1], ["card-b", 1, 1]]);
  });

  it("keeps the team's own browsers out of every count", async () => {
    const bank = `evteam${Date.now()}`;
    const before = await teamEvents(1);
    assert.equal(await recordEvent({ name: "bank_outbound_click", visitor: teamer, page: "/cards", data: { bank, card: "card-t", link: "apply" }, team: true }), true);
    assert.equal((await bankClicks(1)).some((b) => b.bank === bank), false, "a team click is not a bank click");
    assert.equal((await cardClicks(1)).some((c) => c.bank === bank), false);
    assert.equal(await teamEvents(1), before + 1, "but it is kept, and counted as the team's");
  });

  it("counts the wallets that come back each week, and their store clicks (Architect's update §2)", async () => {
    const thisWeek = async () => (await returningWallets(2))[0]!;
    const before = await thisWeek();
    // The start of this Saudi week (Sunday, Riyadh), minus some days, as a moment.
    const at = (days: number) => sql`((date_trunc('week', (now() AT TIME ZONE 'Asia/Riyadh') + interval '1 day') - interval '1 day' - make_interval(days => ${days})) AT TIME ZONE 'Asia/Riyadh')`;
    const put = (who: string, name: string, when: ReturnType<typeof sql> | null, team = false) =>
      db.execute(when ? sql`INSERT INTO site_events (name, visitor, page, data, team, created_at) VALUES (${name}, ${who}, '/', '{}'::jsonb, ${team}, ${when})` : sql`INSERT INTO site_events (name, visitor, page, data, team) VALUES (${name}, ${who}, '/', '{}'::jsonb, ${team})`);
    // Finished 3 days before the week, back this week on the home page, and went to a store twice: returning.
    await put(back[0]!, "wallet_finish", at(3));
    await put(back[0]!, "member_home_view", null);
    await put(back[0]!, "store_click", null);
    await put(back[0]!, "store_click", null);
    // Finished this week: new, not returning.
    await put(back[1]!, "wallet_finish", null);
    await put(back[1]!, "member_home_view", null);
    // The team's browser: never counted.
    await put(back[2]!, "wallet_finish", at(3), true);
    await put(back[2]!, "member_home_view", null, true);
    // Finished 40 days before the week: outside the 30 days.
    await put(back[3]!, "wallet_finish", at(40));
    await put(back[3]!, "store_open", null);
    const after = await thisWeek();
    assert.equal(after.returning - before.returning, 1);
    assert.equal(after.storeClicks - before.storeClicks, 2);
  });

  it("counts visits and saved wallets per ?src= (release A3)", async () => {
    const x = `evsrc${Date.now()}`;
    // Two visits from x by one visitor, one by another; a team visit from x is left out.
    assert.equal(await recordEvent({ name: "visit_start", visitor, page: "/", data: { src: x, first: x } }), true);
    assert.equal(await recordEvent({ name: "visit_start", visitor, page: "/my-wallet", data: { src: x, first: x } }), true);
    assert.equal(await recordEvent({ name: "visit_start", visitor: other, page: "/", data: { src: x, first: x } }), true);
    assert.equal(await recordEvent({ name: "visit_start", visitor: teamer, page: "/", data: { src: x, first: x }, team: true }), true);
    // One wallet saved in a visit from x; one saved later, in a direct visit, by someone who first came from x.
    assert.equal(await recordEvent({ name: "wallet_finish", visitor, page: "/my-wallet", data: { src: x, first: x, total: 8000, cards: 1 } }), true);
    assert.equal(await recordEvent({ name: "wallet_finish", visitor: late, page: "/my-wallet", data: { src: "direct", first: x, total: 5000, cards: 0 } }), true);
    const row = (await channelCounts(1)).find((c) => c.src === x);
    assert.ok(row, "the source is listed");
    assert.deepEqual({ visits: row!.visits, visitors: row!.visitors, wallets: row!.wallets, walletsFirst: row!.walletsFirst }, { visits: 3, visitors: 2, wallets: 1, walletsFirst: 2 });
    // A wallet saved before A3 carries no source, so it isn't counted as direct.
    const directBefore = (await channelCounts(1)).find((c) => c.src === "direct")?.wallets ?? 0;
    assert.equal(await recordEvent({ name: "wallet_finish", visitor: late, page: "/my-wallet", data: { total: 5000, cards: 0 } }), true);
    const directAfter = (await channelCounts(1)).find((c) => c.src === "direct")?.wallets ?? 0;
    assert.equal(directAfter, directBefore);
  });
});
