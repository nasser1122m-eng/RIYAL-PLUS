import assert from "node:assert/strict";
import { test } from "node:test";

/**
 * The cashback store on a real Postgres. Runs only when CASHBACK_TEST_DATABASE_URL points at a database that
 * may be wiped: `CASHBACK_TEST_DATABASE_URL=postgres://… node --import tsx --test test/cashbackSql.test.ts`.
 * It starts from the tables as the first cashback page created them, so the widening is tested too.
 */
const url = process.env.CASHBACK_TEST_DATABASE_URL;
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const VAT = "310122393500003";

function qr(total: number, stamp: Date, vat = VAT, seller = "محمصة الاختبار"): string {
  const tlv = (tag: number, value: string) => {
    const bytes = Buffer.from(value, "utf8");
    return Buffer.concat([Buffer.from([tag, bytes.length]), bytes]);
  };
  return Buffer.concat([tlv(1, seller), tlv(2, vat), tlv(3, stamp.toISOString().replace(/\.\d{3}Z$/, "Z")), tlv(4, total.toFixed(2)), tlv(5, (total * 0.15 / 1.15).toFixed(2))]).toString("base64");
}

test("the Postgres store: old tables are widened, and a shop's whole life runs on it", { skip: !url && "CASHBACK_TEST_DATABASE_URL is not set" }, async () => {
  process.env.DATABASE_URL = url;
  const { sql } = await import("drizzle-orm");
  const { db, pool } = await import("@workspace/db");
  const { CashbackError, createCashbackEngine } = await import("../src/lib/cashback/engine");
  const { ensureCashbackTables, sqlStore } = await import("../src/lib/cashback/sql-store");
  const rows = <T>(r: unknown) => ((r as { rows?: T[] }).rows ?? (r as T[])) as T[];
  const refused = (code: string) => (err: unknown) => err instanceof CashbackError && err.code === code;

  try {
    // ---- the tables exactly as the first version left them, with two shops and a nomination
    for (const t of ["cashback_claims", "cashback_events", "cashback_customers", "cashback_requests", "cashback_shops"]) await db.execute(sql.raw(`drop table if exists ${t}`));
    await db.execute(sql`
      create table cashback_shops (
        id serial primary key, name_ar text not null, type text not null, city text not null, district text, vat_number text,
        cashback_percent numeric(5,2) not null, max_cashback numeric(10,2), address_ar text, map_url text,
        active boolean not null default true, created_at timestamptz not null default now())`);
    await db.execute(sql`
      create table cashback_requests (
        id serial primary key, kind text not null, shop_name text not null, type text, city text, district text, vat_number text,
        contact_name text, phone text, sender_hash text, created_at timestamptz not null default now())`);
    await db.execute(sql`insert into cashback_shops (name_ar, type, city, district, vat_number, cashback_percent, active, created_at)
      values ('محل قديم شغّال', 'dining', 'الرياض', 'الملقا', '300000000000003', 4, true, now() - interval '40 days'),
             ('محل قديم موقوف', 'cafes', 'جدة', null, '311111111100003', 6, false, now() - interval '40 days')`);
    await db.execute(sql`insert into cashback_requests (kind, shop_name, city, sender_hash) values ('nomination', 'مخبز الحي', 'الرياض', 'abc')`);

    await ensureCashbackTables();
    await ensureCashbackTables();
    const old = await sqlStore.allShops();
    assert.deepEqual(old.map((s) => [s.nameAr, s.status, s.basePercent, s.maxPercent, s.invoiceClock]).sort(), [
      ["محل قديم شغّال", "active", 4, 4, "unknown"],
      ["محل قديم موقوف", "paused", 6, 6, "unknown"],
    ]);

    const clock = { ms: Date.now() };
    const engine = createCashbackEngine({ store: sqlStore, secret: "test-secret", adminKey: "admin-key-0123456789", now: () => new Date(clock.ms) });
    const customer = async () => engine.customerOf((await engine.newSession()).token)!;
    const bill = (id: string, total: number, agoMs = MIN) => engine.claim(id, { qr: qr(total, new Date(clock.ms - agoMs)) });

    // ---- a real shop exists, so the directory is real
    const listed = await engine.directory(null);
    assert.deepEqual([listed.demo, listed.shops.map((s) => s.nameAr)], [false, ["محل قديم شغّال"]]);

    // ---- a shop signs up and is approved
    const signup = { nameAr: "محمصة الاختبار", type: "cafes" as const, city: "الرياض", district: "النرجس", vatNumber: VAT, basePercent: 5, maxPercent: 10, maxCashback: 12, contactName: "سالم", phone: "0555555555" };
    const { shopKey } = await engine.merchantSignup(signup);
    await assert.rejects(engine.merchantSignup(signup), refused("duplicate"));
    await assert.rejects(engine.merchantSignup({ ...signup, nameAr: "ثاني", vatNumber: "12345" }), refused("bad_vat"));
    const pending = (await engine.adminView()).shops.find((s) => s.nameAr === "محمصة الاختبار")!;
    assert.equal(pending.status, "pending");
    await engine.adminSetStatus(pending.id, "active");
    const shop = (await sqlStore.shopByKey(shopKey))!;
    assert.deepEqual([shop.status, shop.basePercent, shop.maxPercent, shop.maxCashback, shop.tableCode?.length], ["active", 5, 10, 12, 6]);
    assert.equal((await sqlStore.shopByTableCode(shop.tableCode!))?.id, shop.id);

    // ---- a customer Riyal+ sent: activates, comes 20 minutes later
    clock.ms += HOUR;
    const a = await customer();
    const act = await engine.activate(a, shop.id);
    assert.ok(new Date(act.activeUntil).getTime() > clock.ms + 47 * HOUR);
    clock.ms += 20 * MIN;
    const first = await bill(a, 60);
    assert.equal(first.kind, "claimed");
    if (first.kind !== "claimed") return;
    assert.deepEqual([first.claim.cashbackPercent, first.claim.cashbackSar, first.claim.levelNameAr, first.again], [5, 3, "ضيف", false]);
    const again = await engine.claim(a, { qr: qr(60, new Date(clock.ms - MIN)) });
    assert.equal(again.kind === "claimed" && again.again, true);
    const b = await customer();
    await assert.rejects(engine.claim(b, { qr: qr(60, new Date(clock.ms - MIN)) }), refused("already_claimed"));

    // ---- the shop's own customer: scans the table code, pays
    assert.equal((await engine.tableVisit(b, shop.tableCode!)).shop.id, shop.id);
    const own = await bill(b, 44, 2 * MIN);
    assert.equal(own.kind, "claimed");

    // ---- the cashback climbs: the 4th bill at 7%, the 10th at 10% with the cap
    for (let day = 1; day <= 9; day++) {
      clock.ms += DAY;
      const r = await bill(a, 200 + day);
      assert.equal(r.kind, "claimed");
      if (r.kind !== "claimed") return;
      const visit = day + 1;
      assert.equal(r.claim.cashbackPercent, visit >= 10 ? 10 : visit >= 4 ? 7 : 5, `bill ${visit}`);
      if (visit === 10) assert.equal(r.claim.cashbackSar, 12);
    }

    // ---- the customer's wallet and the owner's statement
    const wallet = await engine.wallet(a);
    assert.equal(wallet.totals.bills, 10);
    assert.equal(wallet.shops[0].mine?.levelNameAr, "زبون الدار");
    const view = await engine.merchantView(shopKey);
    assert.deepEqual([view.stats.bills, view.stats.customers, view.stats.acquired, view.stats.own, view.stats.returning], [11, 2, 1, 1, 1]);
    const firstLine = view.statement.find((l) => l.amount === 60)!;
    assert.deepEqual([firstLine.source, firstLine.commissionPercent, firstLine.commissionSar, firstLine.firstAtShop], ["riyal", 10, 6, true]);
    const ownLine = view.statement.find((l) => l.amount === 44)!;
    assert.deepEqual([ownLine.source, ownLine.commissionPercent, ownLine.commissionSar], ["shop", 3, 1.32]);
    assert.ok(firstLine.activationAt instanceof Date && firstLine.invoiceAt instanceof Date);
    // The first bills are older than a week by now and confirmed themselves; the latest can still be refused.
    assert.equal(firstLine.status, "confirmed");
    const latest = view.statement[0];
    assert.equal(latest.canDispute, true);
    const after = await engine.merchantDispute(shopKey, latest.id);
    assert.equal(after.stats.bills, 10);
    assert.equal((await engine.wallet(a)).totals.bills, 9);

    // ---- the owner changes the numbers and pauses; the directory follows
    await engine.merchantUpdate(shopKey, { basePercent: 6, maxPercent: 12, maxCashback: null });
    const changed = (await sqlStore.shopByKey(shopKey))!;
    assert.deepEqual([changed.basePercent, changed.maxPercent, changed.maxCashback], [6, 12, null]);
    await engine.merchantUpdate(shopKey, { paused: true });
    assert.deepEqual((await engine.directory(null)).shops.map((s) => s.nameAr), ["محل قديم شغّال"]);
    await engine.merchantUpdate(shopKey, { paused: false });

    // ---- a till that prints Riyadh time as UTC is remembered
    clock.ms += DAY;
    const c = await customer();
    const local = await engine.claim(c, { qr: qr(50, new Date(clock.ms + 3 * HOUR - 5 * MIN)) });
    assert.equal(local.kind, "claimed");
    assert.equal((await sqlStore.shopByKey(shopKey))!.invoiceClock, "local");

    // ---- what visitors asked for is still there for the admin
    const admin = await engine.adminView();
    assert.deepEqual(admin.requests.map((r) => [r.kind, r.shopName]), [["nomination", "مخبز الحي"]]);
    const counts = rows<{ customers: number; events: number; claims: number }>(
      await db.execute(sql`select (select count(*)::int from cashback_customers) as customers, (select count(*)::int from cashback_events) as events, (select count(*)::int from cashback_claims) as claims`),
    )[0];
    assert.deepEqual([counts.customers, counts.events, counts.claims], [3, 2, 12]);
  } finally {
    await pool.end();
  }
});
