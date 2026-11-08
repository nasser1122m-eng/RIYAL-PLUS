import { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import { getAuth } from "@clerk/express";
import { eq } from "drizzle-orm";
import { db, userCardsTable } from "@workspace/db";
import {
  PlanWalletBody,
  PlanWalletResponse,
  type CreditCard,
  type WalletPlan as WalletPlanDto,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";
import { isPersonalCreditCard, loadCatalog, type Catalog } from "../lib/catalog";
import { describeProfileAr, DISCLAIMER_AR, ENGINE_ID } from "../lib/scoring";
import { planWallet, WALLET_ENGINE_ID, type WalletPlan } from "../lib/scoring/wallet";
import { qualifyCards } from "../lib/scoring/eligibility";
import { toScorable } from "./cards";

const router: IRouter = Router();

/** Resolve the visitor only when a Clerk session is present; anonymous planning stays open. */
function optionalAuth(req: Request, res: Response, next: NextFunction): void {
  if (getAuth(req)?.userId) {
    void requireAuth(req, res, next);
    return;
  }
  next();
}

const hydrate = (catalog: Catalog, plan: WalletPlan): WalletPlanDto => ({
  ...plan,
  cards: plan.cards.map(({ cardId, ...rest }) => ({ card: catalog.cardById.get(cardId)!, ...rest })),
});

const cardsOf = (catalog: Catalog, ids: number[]): CreditCard[] =>
  ids.map((id) => catalog.cardById.get(id)).filter((c): c is CreditCard => Boolean(c));

/** POST /recommendations/wallet — «صمّم محفظتك»: best 2–3 card combination. */
router.post("/recommendations/wallet", optionalAuth, async (req, res, next) => {
  try {
    const body = PlanWalletBody.parse(req.body);
    const catalog = await loadCatalog();

    let ownedCardIds: number[] | undefined;
    if (body.includeOwnedCards && req.currentUser) {
      const rows = await db
        .select({ cardId: userCardsTable.cardId })
        .from(userCardsTable)
        .where(eq(userCardsTable.userId, req.currentUser.id));
      ownedCardIds = rows.map((r) => r.cardId).filter((id) => catalog.cardById.has(id));
    }

    // «أتأهل لها»: leave out cards a published condition excludes, but never a card the visitor already holds.
    const filter = body.profile.eligibility;
    const owned = new Set(ownedCardIds ?? []);
    // Same salary as every other «أتأهل لها» view: the one saved in «وضعك».
    // Only personal credit/charge cards are planned: prepaid, debit and company cards never join a wallet plan
    // (a card the visitor already holds stays in, whatever its type).
    const personal = catalog.cards.filter((c) => isPersonalCreditCard(c) || owned.has(c.id));
    const qualified = filter ? qualifyCards(personal, filter.situation) : null;
    const hidden = qualified?.answered ? [...qualified.hiddenIds].filter((id) => !owned.has(id)) : [];
    // Hidden cards never join the plan, even when shown; they are listed separately.
    const pool = hidden.length === 0 ? personal : personal.filter((c) => !hidden.includes(c.id));

    const result = planWallet(pool.map(toScorable), body.profile, {
      size: body.size ?? "auto",
      ownedCardIds,
    });

    const response = PlanWalletResponse.parse({
      verdict: result.verdict,
      recommended: result.recommended ? hydrate(catalog, result.recommended) : null,
      singleBest: result.singleBest
        ? { card: catalog.cardById.get(result.singleBest.cardId)!, netValue: result.singleBest.netValue }
        : null,
      gainOverSingle: result.gainOverSingle,
      alternatives: {
        two: result.alternatives.two ? hydrate(catalog, result.alternatives.two) : null,
        three: result.alternatives.three ? hydrate(catalog, result.alternatives.three) : null,
      },
      milesCards: cardsOf(catalog, result.milesCardIds),
      excludedUnknownCount: result.excludedUnknownCount,
      hiddenCount: hidden.length,
      hiddenCards: filter?.showHidden ? cardsOf(catalog, hidden) : [],
      qualifications: qualified?.answered ? qualified.results : [],
      candidateCount: result.candidateCount,
      current: result.current
        ? {
            wallet: result.current.wallet ? hydrate(catalog, result.current.wallet) : null,
            unvaluedCards: cardsOf(catalog, result.current.unvaluedCardIds),
            bestAddition: result.current.bestAddition
              ? {
                  card: catalog.cardById.get(result.current.bestAddition.cardId)!,
                  gain: result.current.bestAddition.gain,
                  wallet: hydrate(catalog, result.current.bestAddition.wallet),
                }
              : null,
          }
        : null,
      reasonsAr: result.reasonsAr,
      minGainSar: result.minGainSar,
      profileSummaryAr: describeProfileAr(body.profile),
      disclaimerAr: DISCLAIMER_AR,
      engine: `${ENGINE_ID}+${WALLET_ENGINE_ID}`,
    });
    res.json(response);
  } catch (err) {
    next(err);
  }
});

export default router;
