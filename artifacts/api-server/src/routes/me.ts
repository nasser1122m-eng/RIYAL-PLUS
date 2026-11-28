import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import {
  db,
  usersTable,
  userSpendingProfilesTable,
  userSituationsTable,
  userCardsTable,
  favoritesTable,
  type UserRow,
} from "@workspace/db";
import {
  GetMeResponse,
  GetMySpendingProfileResponse,
  SaveMySpendingProfileBody,
  SaveMySpendingProfileResponse,
  GetMySituationResponse,
  SaveMySituationBody,
  SaveMySituationResponse,
  UpdateAlertPrefsBody,
  UpdateAlertPrefsResponse,
  GetMeDashboardResponse,
  ListMyCardsResponse,
  AddMyCardBody,
  AddMyCardResponse,
  ListMyOffersResponse,
  ListFavoritesResponse,
  AddFavoriteBody,
  AddFavoriteResponse,
  ListMyAlertsResponse,
  type CreditCard,
  type Offer,
  type UserAlert,
  type UserProfile,
} from "@workspace/api-zod";
import { currentUser, isConfiguredOwner, requireAuth } from "../lib/auth";
import { isPersonalCreditCard, loadCatalog, offersForCard, type Catalog } from "../lib/catalog";
import { getAccountWallet } from "../lib/account-wallet";
import { offersForWallet } from "../lib/advisor/offers";
import { offerAlerts } from "../lib/offer-alerts";
import { recentFirstSeen } from "../lib/offer-first-seen";
import { loadPlatformsByIds, loadProducts } from "../lib/investments";
import { HttpError, notFound, paramInt, paramString } from "../lib/http";
import { sortOffers } from "./offers";

const router: IRouter = Router();
router.use("/me", requireAuth);

const profile = (u: UserRow): UserProfile => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  role: u.role,
  isOwner: isConfiguredOwner(u),
  alertPrefs: u.alertPrefs,
  createdAt: u.createdAt,
});

async function myCards(userId: number, catalog: Catalog) {
  const rows = await db
    .select()
    .from(userCardsTable)
    .where(eq(userCardsTable.userId, userId))
    .orderBy(userCardsTable.addedAt);
  return rows
    .map((r) => ({ row: r, card: catalog.cardById.get(r.cardId) }))
    .filter((x): x is { row: typeof x.row; card: CreditCard } =>
      Boolean(x.card),
    );
}

/** Offers available across all of the user's cards (deduplicated). */
function offersForCards(catalog: Catalog, cards: CreditCard[]): Offer[] {
  const seen = new Map<number, Offer>();
  for (const card of cards) {
    for (const o of offersForCard(catalog, card)) seen.set(o.id, o);
  }
  return Array.from(seen.values());
}

router.get("/me", (req, res): void => {
  res.json(GetMeResponse.parse(profile(currentUser(req))));
});

router.get("/me/spending-profile", async (req, res): Promise<void> => {
  const [saved] = await db.select().from(userSpendingProfilesTable)
    .where(eq(userSpendingProfilesTable.userId, currentUser(req).id)).limit(1);
  res.json(GetMySpendingProfileResponse.parse({
    profile: saved?.profile ?? null,
    updatedAt: saved?.updatedAt ?? null,
  }));
});

router.put("/me/spending-profile", async (req, res): Promise<void> => {
  // The «أتأهل لها» filter is request-only; it is never stored with the spending profile.
  const { eligibility: _requestOnly, ...profile } = SaveMySpendingProfileBody.parse(req.body);
  const values: typeof userSpendingProfilesTable.$inferInsert = {
    userId: currentUser(req).id, profile, updatedAt: new Date(),
  };
  const [saved] = await db.insert(userSpendingProfilesTable).values(values)
    .onConflictDoUpdate({
      target: userSpendingProfilesTable.userId,
      set: { profile, updatedAt: values.updatedAt },
    }).returning();
  res.json(SaveMySpendingProfileResponse.parse(saved));
});

router.get("/me/situation", async (req, res): Promise<void> => {
  const [saved] = await db.select().from(userSituationsTable)
    .where(eq(userSituationsTable.userId, currentUser(req).id)).limit(1);
  res.json(GetMySituationResponse.parse({
    situation: saved?.situation ?? null,
    updatedAt: saved?.updatedAt ?? null,
  }));
});

router.put("/me/situation", async (req, res): Promise<void> => {
  const situation = SaveMySituationBody.parse(req.body);
  const updatedAt = new Date();
  const [saved] = await db.insert(userSituationsTable)
    .values({ userId: currentUser(req).id, situation, updatedAt })
    .onConflictDoUpdate({ target: userSituationsTable.userId, set: { situation, updatedAt } })
    .returning();
  res.json(SaveMySituationResponse.parse(saved));
});

router.patch("/me/alert-prefs", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const patch = UpdateAlertPrefsBody.parse(req.body);
  const next = { ...user.alertPrefs };
  for (const [k, v] of Object.entries(patch)) {
    if (typeof v === "boolean") (next as Record<string, boolean>)[k] = v;
  }
  const [updated] = await db
    .update(usersTable)
    .set({ alertPrefs: next })
    .where(eq(usersTable.id, user.id))
    .returning();
  res.json(UpdateAlertPrefsResponse.parse(profile(updated!)));
});

router.get("/me/dashboard", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const catalog = await loadCatalog();
  const [mine, favs] = await Promise.all([
    myCards(user.id, catalog),
    db.select().from(favoritesTable).where(eq(favoritesTable.userId, user.id)),
  ]);
  const cards = mine.map((m) => m.card);
  const available = offersForCards(catalog, cards);
  const expiring = sortOffers(
    available.filter((o) => o.daysLeft != null && o.daysLeft <= 7),
    "expiring_soon",
  );
  // Rough yearly saving: for each offer, the smaller of maxDiscount and 12
  // percent-based uses of a typical 200 SAR basket; fixed offers count once.
  const estimatedYearlySavings = Math.round(
    available.reduce((sum, o) => {
      if (o.discountPercent != null) {
        const perUse = Math.min(
          200 * (o.discountPercent / 100),
          o.maxDiscount ?? Infinity,
        );
        return sum + perUse * 12;
      }
      return sum + (o.maxDiscount ?? 50);
    }, 0),
  );
  res.json(
    GetMeDashboardResponse.parse({
      myCardsCount: cards.length,
      favoritesCount: favs.length,
      availableOffersCount: available.length,
      expiringSoonCount: expiring.length,
      estimatedYearlySavings,
      recentOffers: sortOffers(available, "newest").slice(0, 6),
      expiringOffers: expiring.slice(0, 6),
    }),
  );
});

router.get("/me/cards", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const catalog = await loadCatalog();
  const mine = await myCards(user.id, catalog);
  res.json(
    ListMyCardsResponse.parse(
      mine.map(({ row, card }) => ({
        id: row.id,
        cardId: row.cardId,
        card,
        nickname: row.nickname,
        addedAt: row.addedAt,
      })),
    ),
  );
});

router.post("/me/cards", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const body = AddMyCardBody.parse(req.body);
  const catalog = await loadCatalog();
  const card = catalog.cardById.get(body.cardId);
  if (!card) throw notFound("Card");
  const [row] = await db
    .insert(userCardsTable)
    .values({
      userId: user.id,
      cardId: body.cardId,
      nickname: body.nickname ?? null,
    })
    .onConflictDoNothing()
    .returning();
  if (!row) throw new HttpError(409, "Card already added");
  res
    .status(201)
    .json(
      AddMyCardResponse.parse({
        id: row.id,
        cardId: row.cardId,
        card,
        nickname: row.nickname,
        addedAt: row.addedAt,
      }),
    );
});

router.delete("/me/cards/:id", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const id = paramInt(req, "id");
  const deleted = await db
    .delete(userCardsTable)
    .where(and(eq(userCardsTable.id, id), eq(userCardsTable.userId, user.id)))
    .returning({ id: userCardsTable.id });
  if (deleted.length === 0) throw notFound("Card");
  res.status(204).end();
});

router.get("/me/offers", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const catalog = await loadCatalog();
  const mine = await myCards(user.id, catalog);
  const offers = sortOffers(
    offersForCards(
      catalog,
      mine.map((m) => m.card),
    ),
    "highest_discount",
  );
  res.json(ListMyOffersResponse.parse(offers));
});

router.get("/me/favorites", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const [catalog, rows] = await Promise.all([
    loadCatalog(),
    db
      .select()
      .from(favoritesTable)
      .where(eq(favoritesTable.userId, user.id))
      .orderBy(favoritesTable.createdAt),
  ]);
  const ids = (type: string) =>
    rows.filter((r) => r.entityType === type).map((r) => r.entityId);
  const platforms = await loadPlatformsByIds(ids("platform"));
  res.json(
    ListFavoritesResponse.parse({
      items: rows.map((r) => ({
        id: r.id,
        entityType: r.entityType,
        entityId: r.entityId,
        createdAt: r.createdAt,
      })),
      cards: ids("card")
        .map((id) => catalog.cardById.get(id))
        .filter(Boolean),
      platforms,
      companies: ids("company")
        .map((id) => catalog.companyById.get(id))
        .filter(Boolean),
      offers: ids("offer")
        .map((id) => catalog.offerById.get(id))
        .filter(Boolean),
    }),
  );
});

router.post("/me/favorites", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const body = AddFavoriteBody.parse(req.body);
  const catalog = await loadCatalog();
  const exists =
    body.entityType === "card"
      ? catalog.cardById.has(body.entityId)
      : body.entityType === "company"
        ? catalog.companyById.has(body.entityId)
        : body.entityType === "offer"
          ? catalog.offerById.has(body.entityId)
          : (await loadPlatformsByIds([body.entityId])).length === 1;
  if (!exists) throw notFound("Entity");
  const [row] = await db
    .insert(favoritesTable)
    .values({
      userId: user.id,
      entityType: body.entityType,
      entityId: body.entityId,
    })
    .onConflictDoNothing()
    .returning();
  const saved =
    row ??
    (
      await db
        .select()
        .from(favoritesTable)
        .where(
          and(
            eq(favoritesTable.userId, user.id),
            eq(favoritesTable.entityType, body.entityType),
            eq(favoritesTable.entityId, body.entityId),
          ),
        )
        .limit(1)
    )[0]!;
  res
    .status(201)
    .json(
      AddFavoriteResponse.parse({
        id: saved.id,
        entityType: saved.entityType,
        entityId: saved.entityId,
        createdAt: saved.createdAt,
      }),
    );
});

router.delete(
  "/me/favorites/:entityType/:entityId",
  async (req, res): Promise<void> => {
    const user = currentUser(req);
    const entityType = paramString(req.params.entityType);
    const entityId = paramInt(req, "entityId");
    if (!["card", "platform", "company", "offer"].includes(entityType)) {
      throw new HttpError(400, "Invalid entity type");
    }
    const deleted = await db
      .delete(favoritesTable)
      .where(
        and(
          eq(favoritesTable.userId, user.id),
          eq(favoritesTable.entityType, entityType as "card"),
          eq(favoritesTable.entityId, entityId),
        ),
      )
      .returning({ id: favoritesTable.id });
    if (deleted.length === 0) throw notFound("Favorite");
    res.status(204).end();
  },
);

/**
 * Alerts are derived on request from the user's cards, favorites and
 * preferences — nothing is stored. This keeps the concept honest for the MVP
 * (no fake "sent" notifications) while giving the UI real, current items.
 */
router.get("/me/alerts", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const prefs = user.alertPrefs;
  const catalog = await loadCatalog();
  const [mine, favs] = await Promise.all([
    myCards(user.id, catalog),
    db.select().from(favoritesTable).where(eq(favoritesTable.userId, user.id)),
  ]);
  const alerts: UserAlert[] = [];
  const now = Date.now();
  const cards = mine.map((m) => m.card);

  if (prefs.newOfferOnMyCards) {
    const recent = offersForCards(catalog, cards).filter(
      (o) => now - o.createdAt.getTime() <= 14 * 86_400_000,
    );
    for (const o of sortOffers(recent, "newest").slice(0, 10)) {
      alerts.push({
        id: `new-offer-${o.id}`,
        type: "new_offer_on_card",
        titleAr: `عرض جديد متاح لبطاقتك: ${o.company.nameAr}`,
        bodyAr: `${o.titleAr} — ${o.discountValueAr}`,
        entityType: "offer",
        entityId: o.id,
        href: `/offers/${o.id}`,
        createdAt: o.createdAt,
      });
    }
  }

  // 28 Nov 2026: the banks' own offers on the cards in his wallet (lib/offer-alerts.ts): new in the last five days,
  // and ending within five. His cards are the wallet's («محفظتي») together with the old list's.
  if (prefs.newOfferOnMyCards) {
    try {
      const wallet = await getAccountWallet(user.id);
      // The cards he holds and the suggested ones he kept with «احفظها»: both are «بطاقاتي» on his wallet page.
      const heldIds = [...new Set([...(wallet?.choice.ids ?? []), ...(wallet?.choice.plan ?? []), ...cards.map((c) => c.id)])];
      const held = heldIds
        .map((id) => catalog.cardById.get(id))
        .filter((c): c is CreditCard => c != null)
        .map((c) => {
          const bank = (c as CreditCard & { bank?: { slug?: string; nameAr?: string } | null }).bank;
          return { id: c.id, bankSlug: bank?.slug ?? "", bankNameAr: bank?.nameAr ?? "", network: c.network ?? null, credit: isPersonalCreditCard(c) };
        });
      if (held.length > 0) {
        const at = new Date(now);
        const mine = offersForWallet(held, at).offers;
        for (const a of offerAlerts(mine, await recentFirstSeen(at), at)) {
          alerts.push({ id: a.id, type: a.type, titleAr: a.titleAr, bodyAr: a.bodyAr, entityType: null, entityId: null, href: a.href, createdAt: a.createdAt });
        }
      }
    } catch (err) {
      req.log.warn({ err }, "Could not build the bank-offer alerts");
    }
  }

  if (prefs.expiringFavorites) {
    const favOfferIds = favs
      .filter((f) => f.entityType === "offer")
      .map((f) => f.entityId);
    for (const id of favOfferIds) {
      const o = catalog.activeOffers.find((offer) => offer.id === id);
      if (o && o.daysLeft != null && o.daysLeft >= 0 && o.daysLeft <= 7) {
        alerts.push({
          id: `expiring-${o.id}`,
          type: "offer_expiring",
          titleAr:
            o.daysLeft === 0
              ? "عرض محفوظ ينتهي اليوم"
              : `عرض محفوظ ينتهي خلال ${o.daysLeft} أيام`,
          bodyAr: `${o.company.nameAr}: ${o.titleAr}`,
          entityType: "offer",
          entityId: o.id,
          href: `/offers/${o.id}`,
          createdAt: new Date(now),
        });
      }
    }
  }

  if (prefs.feeChanges) {
    for (const card of cards) {
      if (
        now - card.updatedAt.getTime() <= 30 * 86_400_000 &&
        card.updatedAt.getTime() !== card.createdAt.getTime()
      ) {
        alerts.push({
          id: `card-updated-${card.id}`,
          type: "fee_updated",
          titleAr: `تحديث في بيانات بطاقتك: ${card.nameAr}`,
          bodyAr: "تم تحديث الرسوم أو المزايا مؤخراً، راجع التفاصيل للتأكد.",
          entityType: "card",
          entityId: card.id,
          href: `/cards/${card.slug}`,
          createdAt: card.updatedAt,
        });
      }
    }
  }

  if (prefs.newInvestmentOpportunities) {
    const favPlatformIds = favs
      .filter((f) => f.entityType === "platform")
      .map((f) => f.entityId);
    if (favPlatformIds.length > 0) {
      const platforms = await loadPlatformsByIds(favPlatformIds);
      const byId = new Map(platforms.map((p) => [p.id, p]));
      const products = await loadProducts({
        platformIds: [...byId.keys()],
        status: "open",
        limit: 10,
      });
      for (const p of products) {
        const platform = byId.get(p.platformId);
        if (!platform) continue;
        alerts.push({
          id: `opportunity-${p.id}`,
          type: "new_opportunity",
          titleAr: `فرصة مفتوحة في ${platform.nameAr}`,
          bodyAr: `${p.nameAr} — العائد المتوقع: ${p.expectedReturnAr}`,
          entityType: "platform",
          entityId: p.platformId,
          href: `/investments/${platform.slug}`,
          createdAt: p.updatedAt,
        });
      }
    }
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "system-welcome",
      type: "system",
      titleAr: "لا توجد تنبيهات جديدة",
      bodyAr:
        cards.length === 0
          ? "أضف بطاقاتك في «حسابي» لنعرض لك العروض المتاحة لك فور توفرها."
          : "سنعرض هنا العروض الجديدة لبطاقاتك والعروض المحفوظة التي تقترب من الانتهاء.",
      entityType: null,
      entityId: null,
      href: cards.length === 0 ? "/account/cards" : null,
      createdAt: new Date(now),
    });
  }

  alerts.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  res.json(ListMyAlertsResponse.parse(alerts));
});

export default router;
