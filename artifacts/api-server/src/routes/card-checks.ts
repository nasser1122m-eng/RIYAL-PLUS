import { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAdmin } from "../lib/auth";
import { listCardChecks, setCardCheck } from "../lib/card-checks";

/**
 * GET /api/admin/card-checks, PUT /api/admin/card-checks/:cardId — the Data Analyst's «مدقّقة» mark per card
 * (lib/card-checks.ts): fees, fee waivers, caps and minimum spend checked against the bank's terms.
 */
const router: IRouter = Router();

router.get("/admin/card-checks", requireAdmin, async (_req, res, next) => {
  try {
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ checks: await listCardChecks() });
  } catch (err) {
    next(err);
  }
});

const CheckBody = z.object({ checked: z.boolean(), note: z.string().trim().max(400).nullish() });

router.put("/admin/card-checks/:cardId", requireAdmin, async (req, res, next) => {
  try {
    const cardId = z.coerce.number().int().positive().parse(req.params.cardId);
    const body = CheckBody.parse(req.body);
    await setCardCheck(cardId, body.checked, body.note || null);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
