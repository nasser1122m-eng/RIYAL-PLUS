import { createHash } from "node:crypto";
import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { CreditCard } from "@workspace/api-zod";
import { db } from "@workspace/db";
import { isPersonalCreditCard, loadCatalog } from "../lib/catalog";
import { rankPurchase } from "../lib/scoring/purchase";
import { toScorable } from "./cards";

/**
 * «كاش باك فاتورتك»: partner shops by type, city and district; a receipt check that says what the best card
 * would have returned on that bill; shop nominations from visitors; sign-ups from shop owners.
 *
 * Nothing here invents a shop or a cashback: the directory is exactly the rows in `cashback_shops`, and a
 * receipt earns cashback only when its VAT number matches an active row. Receipts are never stored.
 */
const router: IRouter = Router();

export const SHOP_TYPES = ["dining", "cafes", "groceries", "fuel", "pharmacy", "fashion", "electronics", "beauty", "car_services", "entertainment", "other"] as const;
const ShopType = z.enum(SHOP_TYPES);
/** How each shop type is valued by the card engine. */
const SPEND_CATEGORY: Record<(typeof SHOP_TYPES)[number], "dining" | "groceries" | "fuel" | "shopping" | "other"> = {
  dining: "dining", cafes: "dining", groceries: "groceries", fuel: "fuel", pharmacy: "other", fashion: "shopping",
  electronics: "shopping", beauty: "other", car_services: "other", entertainment: "other", other: "other",
};

// ------------------------------------------------------------------ storage
let ready: Promise<void> | null = null;
/** Two small tables, created on first use so the feature ships without a separate migration step. */
function ensureTables(): Promise<void> {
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
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

type ShopRow = {
  id: number; name_ar: string; type: string; city: string; district: string | null; vat_number: string | null;
  cashback_percent: string; max_cashback: string | null; address_ar: string | null; map_url: string | null;
};
const shopOut = (r: ShopRow) => ({
  id: r.id,
  nameAr: r.name_ar,
  type: r.type,
  city: r.city,
  district: r.district,
  cashbackPercent: Number(r.cashback_percent),
  maxCashback: r.max_cashback == null ? null : Number(r.max_cashback),
  addressAr: r.address_ar,
  mapUrl: r.map_url,
});

const rowsOf = <T>(result: unknown): T[] => ((result as { rows?: T[] }).rows ?? (result as T[])) as T[];
const clean = (v: string) => v.replace(/\s+/g, " ").trim();

// Writes are rare for a real visitor; a handful an hour each is plenty and keeps a script from filling the table.
const WRITES_PER_HOUR = 8;
const writes = new Map<string, number[]>();
function allowWrite(ip: string): boolean {
  const now = Date.now();
  const hits = (writes.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (hits.length >= WRITES_PER_HOUR) return false;
  hits.push(now);
  writes.set(ip, hits);
  if (writes.size > 5000) for (const [k, v] of writes) if (v.every((t) => now - t >= 3_600_000)) writes.delete(k);
  return true;
}
/** One nomination per sender per shop counts; the sender is kept only as a salted hash. */
const senderHash = (ip: string) => createHash("sha256").update(`${process.env.SESSION_SECRET ?? "riyal"}:${ip}`).digest("hex").slice(0, 32);

// ------------------------------------------------------------------ directory
router.get("/cashback/shops", async (_req, res): Promise<void> => {
  await ensureTables();
  const shops = rowsOf<ShopRow>(await db.execute(sql`select * from cashback_shops where active order by city, district nulls last, name_ar`)).map(shopOut);
  res.json({ shops });
});

/** What visitors asked for most, per city: real counts of distinct senders, nothing else. */
router.get("/cashback/wanted", async (req, res): Promise<void> => {
  await ensureTables();
  const city = typeof req.query.city === "string" ? clean(req.query.city).slice(0, 40) : "";
  const rows = rowsOf<{ shop_name: string; type: string | null; city: string | null; district: string | null; votes: number }>(
    await db.execute(sql`
      select min(shop_name) as shop_name, min(type) as type, min(city) as city, min(district) as district,
             count(distinct sender_hash)::int as votes
      from cashback_requests
      where kind = 'nomination' and (${city} = '' or city = ${city})
      group by lower(shop_name), city
      order by votes desc, min(created_at)
      limit 12`),
  );
  res.json({ wanted: rows.map((r) => ({ shopName: r.shop_name, type: r.type, city: r.city, district: r.district, votes: Number(r.votes) })) });
});

// ------------------------------------------------------------------ receipt
const ReceiptBody = z.object({
  amount: z.number().positive().max(200_000),
  type: ShopType,
  sellerName: z.string().max(160).optional(),
  vatNumber: z.string().regex(/^\d{15}$/).optional(),
  /** The visitor's own cards, to say what they got against what the best card gives. */
  cardIds: z.array(z.number().int().positive()).max(12).optional(),
});

router.post("/cashback/receipt", async (req, res): Promise<void> => {
  const body = ReceiptBody.parse(req.body);
  await ensureTables();
  const catalog = await loadCatalog();
  const category = SPEND_CATEGORY[body.type];
  const personal = catalog.cards.filter(isPersonalCreditCard);
  const ranked = rankPurchase(personal.map(toScorable), category, body.amount).filter((r) => r.status === "valued" && (r.rewardValue ?? 0) > 0);
  const out = (r: (typeof ranked)[number]) => {
    const card = catalog.cardById.get(r.cardId) as CreditCard & { bank?: { nameAr?: string } | null };
    return {
      cardId: r.cardId,
      slug: card.slug,
      nameAr: card.nameAr,
      bankNameAr: card.bank?.nameAr ?? null,
      rewardKind: r.rewardKind,
      ratePercent: r.ratePercent,
      rewardSar: r.rewardValue,
      capApplied: r.capApplied,
    };
  };
  const mineIds = new Set(body.cardIds ?? []);
  const mine = ranked.filter((r) => mineIds.has(r.cardId))[0] ?? null;

  const partner = body.vatNumber
    ? rowsOf<ShopRow>(await db.execute(sql`select * from cashback_shops where active and vat_number = ${body.vatNumber} limit 1`))[0] ?? null
    : null;
  const cashbackSar = partner
    ? Math.round(Math.min(Number(partner.max_cashback ?? Infinity), (body.amount * Number(partner.cashback_percent)) / 100) * 100) / 100
    : null;

  res.json({
    amount: body.amount,
    type: body.type,
    partner: partner ? shopOut(partner) : null,
    cashbackSar,
    best: ranked.slice(0, 3).map(out),
    mine: mine ? out(mine) : null,
    cardsCompared: personal.length,
  });
});

// ------------------------------------------------------------------ nominations and sign-ups
const Nomination = z.object({
  shopName: z.string().min(2).max(120).transform(clean),
  type: ShopType.optional(),
  city: z.string().min(2).max(40).transform(clean),
  district: z.string().max(60).transform(clean).optional(),
  vatNumber: z.string().regex(/^\d{15}$/).optional(),
});

router.post("/cashback/nominations", async (req, res): Promise<void> => {
  const body = Nomination.parse(req.body);
  const ip = req.ip ?? "unknown";
  if (!allowWrite(ip)) {
    res.status(429).json({ error: "too_many_requests", messageAr: "وصلتنا ترشيحاتك، جرّب بعد ساعة." });
    return;
  }
  await ensureTables();
  const sender = senderHash(ip);
  const again = rowsOf<{ id: number }>(
    await db.execute(sql`select id from cashback_requests where kind = 'nomination' and sender_hash = ${sender} and lower(shop_name) = lower(${body.shopName}) and city = ${body.city} limit 1`),
  );
  if (again.length === 0)
    await db.execute(sql`
      insert into cashback_requests (kind, shop_name, type, city, district, vat_number, sender_hash)
      values ('nomination', ${body.shopName}, ${body.type ?? null}, ${body.city}, ${body.district || null}, ${body.vatNumber ?? null}, ${sender})`);
  const votes = rowsOf<{ votes: number }>(
    await db.execute(sql`select count(distinct sender_hash)::int as votes from cashback_requests where kind = 'nomination' and lower(shop_name) = lower(${body.shopName}) and city = ${body.city}`),
  )[0]?.votes ?? 1;
  res.json({ ok: true, votes: Number(votes), counted: again.length === 0 });
});

const MerchantLead = z.object({
  shopName: z.string().min(2).max(120).transform(clean),
  type: ShopType,
  city: z.string().min(2).max(40).transform(clean),
  district: z.string().max(60).transform(clean).optional(),
  contactName: z.string().min(2).max(80).transform(clean),
  phone: z.string().regex(/^(?:\+?966|0)?5\d{8}$/, "رقم الجوال غير صحيح"),
});

router.post("/cashback/merchant-leads", async (req, res): Promise<void> => {
  const body = MerchantLead.parse(req.body);
  const ip = req.ip ?? "unknown";
  if (!allowWrite(ip)) {
    res.status(429).json({ error: "too_many_requests", messageAr: "وصلنا طلبك، جرّب بعد ساعة." });
    return;
  }
  await ensureTables();
  await db.execute(sql`
    insert into cashback_requests (kind, shop_name, type, city, district, contact_name, phone, sender_hash)
    values ('merchant_lead', ${body.shopName}, ${body.type}, ${body.city}, ${body.district || null}, ${body.contactName}, ${body.phone}, ${senderHash(ip)})`);
  res.json({ ok: true });
});

export default router;
