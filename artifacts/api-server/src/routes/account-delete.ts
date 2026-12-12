import { Router, type IRouter } from "express";
import { clerkClient } from "@clerk/express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { currentUser, requireAuth } from "../lib/auth";
import { HttpError } from "../lib/http";

/**
 * DELETE /api/me — «احذف حسابي» (28 Nov 2026, the owner). Everything the server keeps under his account goes, then
 * the sign-in itself: his cards and wallet, his spending profile and situation, his favourites, his «التزاماتي» and
 * «صرفي», his weekly-email choice and its sending records, his points. It cannot be undone, so the page asks twice
 * and the request must say so itself (`confirm: true`).
 *
 * Usage events carry no account (a random number from the browser only), so there is nothing of his in them.
 * The site's own keepers (role «admin») are refused: removing one by a slip would lock the control panel.
 */
const router: IRouter = Router();

/** The tables made on first use (no line in the schema): cleared only where they exist. */
const LOOSE = ["user_saved", "user_wallets", "shop_clicks", "shop_purchases", "shop_bonuses"] as const;

router.delete("/me", requireAuth, async (req, res, next) => {
  try {
    const user = currentUser(req);
    if ((req.body as { confirm?: unknown } | undefined)?.confirm !== true) throw new HttpError(400, "الحذف يحتاج تأكيد");
    if (user.role === "admin") throw new HttpError(403, "حساب المشرف لا يُحذف من هنا");
    await db.transaction(async (tx) => {
      for (const table of LOOSE) {
        const [found] = ((await tx.execute(sql`SELECT to_regclass(${`public.${table}`}) IS NOT NULL AS there`)) as unknown as { rows?: { there: boolean }[] }).rows ?? [];
        if (found?.there) await tx.execute(sql`DELETE FROM ${sql.identifier(table)} WHERE user_id = ${user.id}`);
      }
      // The rest hang on his row and go with it (ON DELETE CASCADE in the schema).
      await tx.execute(sql`DELETE FROM users WHERE id = ${user.id}`);
    });
    try {
      await clerkClient.users.deleteUser(user.clerkId);
    } catch (err) {
      req.log.error({ err }, "Account data deleted, but the sign-in could not be removed");
      throw new HttpError(502, "انمسحت بياناتك، لكن حذف تسجيل الدخول ما اكتمل. جرّب مرة ثانية بعد شوي.");
    }
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
