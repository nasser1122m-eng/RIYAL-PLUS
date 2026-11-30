import { Router, type IRouter } from "express";
import { currentUser, requireAuth } from "../lib/auth";
import { HttpError } from "../lib/http";
import { getSaved, isSavedKind, putSaved } from "../lib/account-saved";

/**
 * GET /api/me/saved/:kind, PUT /api/me/saved/:kind — «التزاماتي» (commitments), «صرفي» (daily) and what he said a
 * payment through a store is for (via) in the signed-in
 * account (lib/account-saved.ts). Only their owner reads or writes them; nothing here is ever cached.
 */
const router: IRouter = Router();

router.get("/me/saved/:kind", requireAuth, async (req, res, next) => {
  try {
    const kind = req.params.kind;
    if (!isSavedKind(kind)) throw new HttpError(404, "غير موجود");
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ saved: await getSaved(currentUser(req).id, kind) });
  } catch (err) {
    next(err);
  }
});

router.put("/me/saved/:kind", requireAuth, async (req, res, next) => {
  try {
    const kind = req.params.kind;
    if (!isSavedKind(kind)) throw new HttpError(404, "غير موجود");
    const saved = await putSaved(currentUser(req).id, kind, req.body);
    if (!saved) throw new HttpError(400, "البيانات غير مكتملة");
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ saved });
  } catch (err) {
    next(err);
  }
});

export default router;
