import { createServerFn } from "@/app/shim/start";
import { z } from "zod";
import { requireUser } from "@/app/lib/auth-middleware";
import { buildCardMix, walletValue } from "@/app/lib/card-advisor.server";
import { loadCardCatalog } from "@/app/lib/card-products.server";
import { annualSpendFrom, loadTransactions } from "@/app/lib/spend.server";

export const CARD_PREFERENCES = ["value", "cashback", "miles", "points"];

/**
 * The cards the user actually carries (detected from the statement's card column
 * plus the ones they added), compared against the best wallet for their choice of
 * reward: highest value, cashback, miles or points.
 */
export const getCardWallet = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ preference: z.enum(CARD_PREFERENCES).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const user = context.user || {};
    const preference = data.preference || user.card_preference || "value";

    const [catalog, transactions] = await Promise.all([
      loadCardCatalog(base44),
      loadTransactions(base44, { sinceMonths: 4, limit: 500 }),
    ]);
    const { annual, days } = annualSpendFrom(transactions);

    const detectedMap = new Map();
    for (const tx of transactions) {
      const label = String(tx.card || "").trim();
      if (!label) continue;
      const row = detectedMap.get(label) || { label, count: 0, spent: 0 };
      row.count += 1;
      if (tx.type !== "income") row.spent += Number(tx.amount || 0);
      detectedMap.set(label, row);
    }
    const detected = [...detectedMap.values()]
      .map((row) => ({ ...row, spent: Math.round(row.spent) }))
      .sort((a, b) => b.spent - a.spent)
      .slice(0, 8);

    const walletSlugs = Array.isArray(user.card_wallet) ? user.card_wallet : [];
    const wallet = catalog.filter((card) => card.slug && walletSlugs.includes(card.slug));
    const currentNet = Math.round(walletValue(wallet, annual));

    const pool = catalog.filter((card) => {
      if (preference === "miles") return Boolean(card.miles_program);
      if (preference === "points") return Boolean(card.points_program);
      if (preference === "cashback") return !card.miles_program && !card.points_program;
      return true;
    });
    const mix = buildCardMix(pool.length ? pool : catalog, annual);

    return {
      preference,
      days,
      detected,
      walletSlugs,
      wallet: wallet.map((card) => ({
        id: card.id,
        slug: card.slug,
        name: card.name,
        issuer: card.issuer,
        color: card.color,
        annual_fee: Number(card.annual_fee || 0),
      })),
      currentNet,
      recommendation: mix,
      delta: Math.round(mix.net - currentNet),
      poolSize: pool.length,
      totalCards: catalog.length,
    };
  });