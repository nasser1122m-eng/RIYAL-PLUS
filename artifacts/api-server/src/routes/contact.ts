import { Router, type IRouter } from "express";
import { createHash, timingSafeEqual } from "crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@workspace/db";
import { logger } from "../lib/logger";

/**
 * «تواصل معنا» (15 Nov 2026): the inquiry form on /contact, and the inbox that reads it.
 *
 *   POST /contact            a visitor's message: its kind, the text, and how to reply (optional)
 *   GET  /contact/messages   the latest messages, for whoever holds CONTACT_INBOX_KEY (set in Render, never in code)
 *
 * The table makes itself on first use, so no migration has to be run on the live database. Nothing else is
 * stored: no IP address, no browser details.
 */
const router: IRouter = Router();

const KINDS = ["question", "correction", "partner", "other"] as const;

let ready: Promise<void> | null = null;
function ensureTable(): Promise<void> {
  ready ??= db
    .execute(
      sql`CREATE TABLE IF NOT EXISTS contact_messages (
        id serial PRIMARY KEY,
        kind text NOT NULL,
        message text NOT NULL,
        reply_to text,
        name text,
        page text,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
    )
    .then(() => undefined)
    .catch((err) => {
      ready = null;
      throw err;
    });
  return ready;
}

// Five messages per visitor per ten minutes is plenty for a person and stops a script.
const hits = new Map<string, number[]>();
function tooMany(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 5) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= 10 * 60_000)) hits.delete(k);
  return false;
}

const Message = z.object({
  kind: z.enum(KINDS),
  message: z.string().trim().min(10).max(2000),
  replyTo: z.string().trim().max(200).optional().default(""),
  name: z.string().trim().max(80).optional().default(""),
  page: z.string().trim().max(200).optional().default(""),
  /** Left empty by people; filled by bots that fill every box. */
  website: z.string().max(0).optional().default(""),
});

router.post("/contact", async (req, res, next) => {
  try {
    if (tooMany(req.ip ?? "unknown")) {
      res.status(429).json({ error: "too_many_requests", messageAr: "أرسلت رسائل كثيرة بوقت قصير. جرّب بعد شوي." });
      return;
    }
    const parsed = Message.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "invalid", messageAr: "اكتب رسالتك (10 أحرف على الأقل) واختر نوعها." });
      return;
    }
    const m = parsed.data;
    await ensureTable();
    await db.execute(
      sql`INSERT INTO contact_messages (kind, message, reply_to, name, page) VALUES (${m.kind}, ${m.message}, ${m.replyTo || null}, ${m.name || null}, ${m.page || null})`,
    );
    logger.info({ kind: m.kind }, "contact message stored");
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

const sameKey = (given: string, expected: string): boolean => {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
};

router.get("/contact/messages", async (req, res, next) => {
  try {
    const expected = process.env.CONTACT_INBOX_KEY?.trim();
    if (!expected) {
      res.status(503).json({ error: "inbox_not_set", messageAr: "صندوق الرسائل ما تفعّل بعد: أضف CONTACT_INBOX_KEY في Render." });
      return;
    }
    const given = String(req.get("x-inbox-key") ?? "");
    if (!given || !sameKey(given, expected)) {
      res.status(401).json({ error: "wrong_key", messageAr: "المفتاح غلط." });
      return;
    }
    await ensureTable();
    const result = await db.execute(sql`SELECT id, kind, message, reply_to, name, page, created_at FROM contact_messages ORDER BY created_at DESC LIMIT 200`);
    const rows = (result as unknown as { rows: Record<string, unknown>[] }).rows ?? [];
    res.setHeader("Cache-Control", "no-store");
    res.json({
      messages: rows.map((r) => ({
        id: Number(r.id),
        kind: String(r.kind),
        message: String(r.message),
        replyTo: (r.reply_to as string | null) ?? null,
        name: (r.name as string | null) ?? null,
        page: (r.page as string | null) ?? null,
        createdAt: new Date(r.created_at as string).toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
