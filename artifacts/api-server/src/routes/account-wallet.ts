import { Router, type IRouter } from "express";
import { currentUser, requireAuth } from "../lib/auth";
import { HttpError } from "../lib/http";
import { getAccountWallet, saveAccountWallet } from "../lib/account-wallet";

/**
 * GET /api/me/wallet, PUT /api/me/wallet — «محفظتي» in the signed-in account (loop 1, step 6; lib/account-wallet.ts).
 * Sign-in is closed on the Render address, so these only answer a signed-in visitor on the real domain.
 */
const router: IRouter = Router();

router.get("/me/wallet", requireAuth, async (req, res, next) => {
  try {
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ wallet: await getAccountWallet(currentUser(req).id) });
  } catch (err) {
    next(err);
  }
});

router.put("/me/wallet", requireAuth, async (req, res, next) => {
  try {
    const wallet = await saveAccountWallet(currentUser(req).id, req.body);
    if (!wallet) throw new HttpError(400, "المحفظة غير مكتملة");
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ wallet });
  } catch (err) {
    next(err);
  }
});

export default router;
