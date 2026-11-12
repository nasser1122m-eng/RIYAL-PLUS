import { sql, type SQL } from "drizzle-orm";
import { db } from "@workspace/db";
import type { InvoiceClock, Level } from "./rules";
import type { CbEvent, Claim, ClaimStatus, RequestRow, Shop, ShopStatus, ShopType, Store } from "./types";

/**
 * The cashback store on Postgres. Tables are created and widened on first use, so the feature ships without a
 * separate migration step; every statement is additive and safe to repeat.
 */
let ready: Promise<void> | null = null;
export function ensureCashbackTables(): Promise<void> {
  ready ??= (async () => {
    await db.execute(sql`
      create table if not exists cashback_shops (
        id serial primary key,
        name_ar text not null,
        type text not null,
        city text not null,
        district text,
        vat_number text,
        cashback_percent numeric(5,2) not null,
        max_cashback numeric(10,2),
        address_ar text,
        map_url text,
        active boolean not null default true,
        created_at timestamptz not null default now()
      )`);
    await db.execute(sql`alter table cashback_shops add column if not exists max_percent numeric(5,2)`);
    await db.execute(sql`alter table cashback_shops add column if not exists status text not null default 'active'`);
    // Rows from before the status column: one switched off stays off. No row written since can match this.
    await db.execute(sql`update cashback_shops set status = 'paused' where active = false and status = 'active'`);
    await db.execute(sql`alter table cashback_shops add column if not exists shop_key text`);
    await db.execute(sql`alter table cashback_shops add column if not exists table_code text`);
    await db.execute(sql`alter table cashback_shops add column if not exists contact_name text`);
    await db.execute(sql`alter table cashback_shops add column if not exists phone text`);
    await db.execute(sql`alter table cashback_shops add column if not exists invoice_clock text not null default 'unknown'`);
    await db.execute(sql`create unique index if not exists cashback_shops_key on cashback_shops (shop_key) where shop_key is not null`);
    await db.execute(sql`create unique index if not exists cashback_shops_table on cashback_shops (table_code) where table_code is not null`);
    await db.execute(sql`
      create table if not exists cashback_requests (
        id serial primary key,
        kind text not null,
        shop_name text not null,
        type text,
        city text,
        district text,
        vat_number text,
        contact_name text,
        phone text,
        sender_hash text,
        created_at timestamptz not null default now()
      )`);
    await db.execute(sql`create index if not exists cashback_requests_kind_city on cashback_requests (kind, city)`);
    await db.execute(sql`
      create table if not exists cashback_customers (
        id text primary key,
        created_at timestamptz not null default now(),
        last_seen_at timestamptz not null default now()
      )`);
    await db.execute(sql`
      create table if not exists cashback_events (
        id serial primary key,
        customer_id text not null,
        shop_id integer not null,
        kind text not null,
        created_at timestamptz not null default now(),
        expires_at timestamptz
      )`);
    await db.execute(sql`create index if not exists cashback_events_customer on cashback_events (customer_id, created_at)`);
    await db.execute(sql`
      create table if not exists cashback_claims (
        id serial primary key,
        customer_id text not null,
        shop_id integer not null,
        invoice_key text not null unique,
        seller_name text not null,
        vat_number text,
        invoice_at timestamptz not null,
        amount numeric(12,2) not null,
        visit integer not null,
        level integer not null,
        cashback_percent numeric(5,2) not null,
        cashback_sar numeric(10,2) not null,
        first_at_shop boolean not null,
        source text not null,
        activation_at timestamptz,
        commission_percent numeric(5,2) not null,
        commission_sar numeric(10,2) not null,
        status text not null default 'pending',
        demo boolean not null default false,
        created_at timestamptz not null default now(),
        decided_at timestamptz
      )`);
    await db.execute(sql`create index if not exists cashback_claims_customer on cashback_claims (customer_id)`);
    await db.execute(sql`create index if not exists cashback_claims_shop on cashback_claims (shop_id, created_at)`);
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

const rowsOf = <T>(result: unknown): T[] => ((result as { rows?: T[] }).rows ?? (result as T[])) as T[];
async function query<T>(statement: SQL): Promise<T[]> {
  await ensureCashbackTables();
  return rowsOf<T>(await db.execute(statement));
}
/** Times travel as ISO text with an explicit cast, so both database drivers read them the same way. */
const ts = (d: Date | null) => (d == null ? sql`null` : sql`${d.toISOString()}::timestamptz`);
const date = (v: unknown) => new Date(v as string | Date);
const dateOrNull = (v: unknown) => (v == null ? null : date(v));
const num = (v: unknown) => Number(v);
const numOrNull = (v: unknown) => (v == null ? null : Number(v));

type Row = Record<string, unknown>;
const shopOf = (r: Row): Shop => ({
  id: num(r.id),
  nameAr: String(r.name_ar),
  type: r.type as ShopType,
  city: String(r.city),
  district: (r.district as string | null) ?? null,
  vatNumber: (r.vat_number as string | null) ?? null,
  basePercent: num(r.cashback_percent),
  // A shop saved before the two-number model has one rate: its cashback does not climb.
  maxPercent: r.max_percent == null ? num(r.cashback_percent) : num(r.max_percent),
  maxCashback: numOrNull(r.max_cashback),
  addressAr: (r.address_ar as string | null) ?? null,
  mapUrl: (r.map_url as string | null) ?? null,
  status: r.status as ShopStatus,
  shopKey: (r.shop_key as string | null) ?? null,
  tableCode: (r.table_code as string | null) ?? null,
  contactName: (r.contact_name as string | null) ?? null,
  phone: (r.phone as string | null) ?? null,
  invoiceClock: (r.invoice_clock === "local" ? "local" : "unknown") as InvoiceClock,
  createdAt: date(r.created_at),
});
const eventOf = (r: Row): CbEvent => ({
  id: num(r.id),
  customerId: String(r.customer_id),
  shopId: num(r.shop_id),
  kind: r.kind as CbEvent["kind"],
  createdAt: date(r.created_at),
  expiresAt: dateOrNull(r.expires_at),
});
const claimOf = (r: Row): Claim => ({
  id: num(r.id),
  customerId: String(r.customer_id),
  shopId: num(r.shop_id),
  invoiceKey: String(r.invoice_key),
  sellerName: String(r.seller_name),
  vatNumber: (r.vat_number as string | null) ?? null,
  invoiceAt: date(r.invoice_at),
  amount: num(r.amount),
  visit: num(r.visit),
  level: num(r.level) as Level,
  cashbackPercent: num(r.cashback_percent),
  cashbackSar: num(r.cashback_sar),
  firstAtShop: r.first_at_shop === true,
  source: r.source === "riyal" ? "riyal" : "shop",
  activationAt: dateOrNull(r.activation_at),
  commissionPercent: num(r.commission_percent),
  commissionSar: num(r.commission_sar),
  status: r.status as ClaimStatus,
  demo: r.demo === true,
  createdAt: date(r.created_at),
  decidedAt: dateOrNull(r.decided_at),
});

export const sqlStore: Store = {
  async activeShops() {
    return (await query<Row>(sql`select * from cashback_shops where status = 'active' order by city, district nulls last, name_ar`)).map(shopOf);
  },
  async allShops() {
    return (await query<Row>(sql`select * from cashback_shops order by created_at desc`)).map(shopOf);
  },
  async shopById(id) {
    const row = (await query<Row>(sql`select * from cashback_shops where id = ${id} limit 1`))[0];
    return row ? shopOf(row) : null;
  },
  async shopByKey(key) {
    const row = (await query<Row>(sql`select * from cashback_shops where shop_key = ${key} limit 1`))[0];
    return row ? shopOf(row) : null;
  },
  async shopByTableCode(code) {
    const row = (await query<Row>(sql`select * from cashback_shops where table_code = ${code} limit 1`))[0];
    return row ? shopOf(row) : null;
  },
  async insertShop(shop, now) {
    const row = (
      await query<Row>(sql`
        insert into cashback_shops
          (name_ar, type, city, district, vat_number, cashback_percent, max_percent, max_cashback, status, active, shop_key, table_code, contact_name, phone, created_at)
        values
          (${shop.nameAr}, ${shop.type}, ${shop.city}, ${shop.district}, ${shop.vatNumber}, ${shop.basePercent}, ${shop.maxPercent}, ${shop.maxCashback},
           ${shop.status}, ${shop.status === "active"}, ${shop.shopKey}, ${shop.tableCode}, ${shop.contactName}, ${shop.phone}, ${ts(now)})
        returning *`)
    )[0];
    return shopOf(row);
  },
  async updateShop(id, patch) {
    if (patch.basePercent !== undefined) await query(sql`update cashback_shops set cashback_percent = ${patch.basePercent} where id = ${id}`);
    if (patch.maxPercent !== undefined) await query(sql`update cashback_shops set max_percent = ${patch.maxPercent} where id = ${id}`);
    if (patch.maxCashback !== undefined) await query(sql`update cashback_shops set max_cashback = ${patch.maxCashback} where id = ${id}`);
    if (patch.status !== undefined) await query(sql`update cashback_shops set status = ${patch.status}, active = ${patch.status === "active"} where id = ${id}`);
    if (patch.invoiceClock !== undefined) await query(sql`update cashback_shops set invoice_clock = ${patch.invoiceClock} where id = ${id}`);
  },
  async touchCustomer(id, now) {
    await query(sql`
      insert into cashback_customers (id, created_at, last_seen_at) values (${id}, ${ts(now)}, ${ts(now)})
      on conflict (id) do update set last_seen_at = excluded.last_seen_at`);
  },
  async addEvent(event) {
    const row = (
      await query<Row>(sql`
        insert into cashback_events (customer_id, shop_id, kind, created_at, expires_at)
        values (${event.customerId}, ${event.shopId}, ${event.kind}, ${ts(event.createdAt)}, ${ts(event.expiresAt)})
        returning *`)
    )[0];
    return eventOf(row);
  },
  async eventsOf(customerId, since) {
    return (await query<Row>(sql`select * from cashback_events where customer_id = ${customerId} and created_at >= ${ts(since)} order by created_at`)).map(eventOf);
  },
  async claimByInvoiceKey(key) {
    const row = (await query<Row>(sql`select * from cashback_claims where invoice_key = ${key} limit 1`))[0];
    return row ? claimOf(row) : null;
  },
  async claimById(id) {
    const row = (await query<Row>(sql`select * from cashback_claims where id = ${id} limit 1`))[0];
    return row ? claimOf(row) : null;
  },
  async insertClaim(c) {
    const row = (
      await query<Row>(sql`
        insert into cashback_claims
          (customer_id, shop_id, invoice_key, seller_name, vat_number, invoice_at, amount, visit, level, cashback_percent, cashback_sar,
           first_at_shop, source, activation_at, commission_percent, commission_sar, status, demo, created_at, decided_at)
        values
          (${c.customerId}, ${c.shopId}, ${c.invoiceKey}, ${c.sellerName}, ${c.vatNumber}, ${ts(c.invoiceAt)}, ${c.amount}, ${c.visit}, ${c.level},
           ${c.cashbackPercent}, ${c.cashbackSar}, ${c.firstAtShop}, ${c.source}, ${ts(c.activationAt)}, ${c.commissionPercent}, ${c.commissionSar},
           ${c.status}, ${c.demo}, ${ts(c.createdAt)}, ${ts(c.decidedAt)})
        returning *`)
    )[0];
    return claimOf(row);
  },
  async claimsOfCustomer(customerId) {
    return (await query<Row>(sql`select * from cashback_claims where customer_id = ${customerId} order by created_at`)).map(claimOf);
  },
  async claimsOfShop(shopId, limit) {
    return (await query<Row>(sql`select * from cashback_claims where shop_id = ${shopId} order by created_at desc limit ${limit}`)).map(claimOf);
  },
  async setClaimStatus(id, status, now) {
    await query(sql`update cashback_claims set status = ${status}, decided_at = ${ts(now)} where id = ${id}`);
  },
  async confirmDue(before, now) {
    await query(sql`update cashback_claims set status = 'confirmed', decided_at = ${ts(now)} where status = 'pending' and created_at < ${ts(before)}`);
  },
  async requests(limit) {
    const rows = await query<Row>(sql`select * from cashback_requests order by created_at desc limit ${limit}`);
    return rows.map(
      (r): RequestRow => ({
        kind: String(r.kind),
        shopName: String(r.shop_name),
        type: (r.type as string | null) ?? null,
        city: (r.city as string | null) ?? null,
        district: (r.district as string | null) ?? null,
        contactName: (r.contact_name as string | null) ?? null,
        phone: (r.phone as string | null) ?? null,
        createdAt: date(r.created_at),
      }),
    );
  },
};
