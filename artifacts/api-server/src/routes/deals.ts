import { Router, type IRouter } from "express";
import { z } from "zod";
import { openai } from "@workspace/integrations-openai-ai-server";
import { DEFAULT_MODEL } from "../ai/registry";
import { logger } from "../lib/logger";

/**
 * «عروضي», the fallback for an invoice whose code could not be read (26 Nov 2026, the owner's brief): he sends a
 * picture of the whole invoice and the four fields are read from it, for him to confirm or correct.
 *
 * The picture comes here and goes to the model that reads pictures, for the reading only. It is not written to
 * disk, not put in the database and not logged: when this request ends it is gone. The page tells him so before he
 * sends it. What comes back is a reading, never a fact: the page shows it for him to confirm, and the balance it
 * leads to is a trial's.
 */
const router: IRouter = Router();

const Body = z.object({ image: z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).max(950_000) });
const Fields = z.object({
  sellerName: z.string().max(120),
  vatNumber: z.string().max(20).nullable(),
  issuedAt: z.string().max(30).nullable(),
  total: z.number().nonnegative().max(1_000_000),
});

// A picture read costs money: ten a day from one address, counted in memory.
const DAY = 24 * 60 * 60 * 1000;
const READS_A_DAY = 10;
const reads = new Map<string, { count: number; resetAt: number }>();

router.post("/deals/read-invoice", async (req, res) => {
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "bad_image", messageAr: "ما قدرنا نقرأ الصورة. صوّرها من جديد." });
    return;
  }
  const who = req.ip || "unknown";
  const now = Date.now();
  const mine = reads.get(who);
  const bucket = !mine || mine.resetAt <= now ? { count: 0, resetAt: now + DAY } : mine;
  if (bucket.count >= READS_A_DAY) {
    res.status(429).json({ error: "limit", messageAr: "وصلت حد قراءة الصور اليوم. اكتب بيانات الفاتورة بيدك." });
    return;
  }
  bucket.count += 1;
  reads.set(who, bucket);
  try {
    const completion = await openai.chat.completions.create({
      model: DEFAULT_MODEL,
      max_completion_tokens: 400,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You read one Saudi tax invoice from a photo. Reply with one JSON object only: {\"sellerName\": string, \"vatNumber\": string|null (15 digits), \"issuedAt\": string|null (ISO date-time, e.g. 2026-11-26T13:05), \"total\": number (the grand total including VAT, in riyals)}. Copy what is printed; never guess. If the photo is not an invoice or the total cannot be read, use an empty sellerName and total 0.",
        },
        { role: "user", content: [{ type: "image_url", image_url: { url: parsed.data.image } }] },
      ],
    });
    const fields = Fields.safeParse(JSON.parse(completion.choices[0]?.message?.content ?? "{}"));
    if (!fields.success || !fields.data.sellerName.trim() || !(fields.data.total > 0)) {
      res.status(422).json({ error: "not_read", messageAr: "ما قدرنا نقرأ الفاتورة من الصورة. اكتب بياناتها بيدك." });
      return;
    }
    const vat = (fields.data.vatNumber ?? "").replace(/\D/g, "");
    res.setHeader("Cache-Control", "no-store");
    res.json({ fields: { sellerName: fields.data.sellerName.trim(), vatNumber: /^\d{15}$/.test(vat) ? vat : null, issuedAt: fields.data.issuedAt, total: Math.round(fields.data.total * 100) / 100 } });
  } catch (err) {
    // The reason only: never the picture, never what was read from it.
    logger.warn({ err: err instanceof Error ? err.message.slice(0, 120) : "unknown" }, "deals invoice photo not read");
    res.status(503).json({ error: "reader_down", messageAr: "قراءة الصور ما هي متاحة الحين. اكتب بيانات الفاتورة بيدك." });
  }
});

export default router;
