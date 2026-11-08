import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
import {
  db,
  emailDigestRunsTable as runs,
  emailDigestSubscriptionsTable as subs,
  type EmailDigestRunRow,
  type EmailDigestSubscriptionRow,
  type UserRow,
} from "@workspace/db";
import {
  UnsubscribeEmailDigestBody,
  GetAdminEmailDigestResponse,
  GetMyEmailDigestResponse,
  MarkEmailDigestInviteShownResponse,
  PreviewAdminEmailDigestResponse,
  RunAdminEmailDigestResponse,
  UnsubscribeEmailDigestResponse,
  UpdateMyEmailDigestBody,
  UpdateMyEmailDigestResponse,
  type EmailDigestAdminStatus,
  type EmailDigestPreference,
} from "@workspace/api-zod";
import { currentUser, requireAdmin, requireAuth } from "../lib/auth";
import { audit } from "../lib/audit";
import { HttpError } from "../lib/http";
import { loadCatalog } from "../lib/catalog";
import { nextDueAt, renderDigestEmail, weekKeyRiyadh } from "../lib/email-digest";
import { getEmailTransport, publicSiteUrl } from "../lib/email-sender";
import {
  buildDigestForUser,
  digestSchedulerEnabled,
  newUnsubscribeToken,
  optedInCount,
  runWeeklyDigest,
  unsubscribeUrls,
} from "../lib/email-digest-runner";
import { logger } from "../lib/logger";

const router: IRouter = Router();

function preference(user: UserRow, sub: EmailDigestSubscriptionRow | undefined): EmailDigestPreference {
  return {
    enabled: sub?.status === "on",
    email: user.email,
    optedInAt: sub?.status === "on" ? sub.optedInAt : null,
    inviteShown: Boolean(sub?.inviteShownAt),
    lastSentAt: sub?.lastSentAt ?? null,
  };
}

async function subscriptionOf(userId: number) {
  const [sub] = await db.select().from(subs).where(eq(subs.userId, userId)).limit(1);
  return sub;
}

/** Create the (off) row on first use; the unsubscribe token is fixed from then on. */
async function ensureSubscription(userId: number): Promise<EmailDigestSubscriptionRow> {
  await db.insert(subs).values({ userId, status: "off", unsubscribeToken: newUnsubscribeToken() })
    .onConflictDoNothing({ target: subs.userId });
  return (await subscriptionOf(userId))!;
}

// ---- Signed-in user: consent and the one-time invitation. ----

router.get("/me/email-digest", requireAuth, async (req, res): Promise<void> => {
  const user = currentUser(req);
  res.json(GetMyEmailDigestResponse.parse(preference(user, await subscriptionOf(user.id))));
});

router.put("/me/email-digest", requireAuth, async (req, res): Promise<void> => {
  const user = currentUser(req);
  const { enabled } = UpdateMyEmailDigestBody.parse(req.body);
  const existing = await ensureSubscription(user.id);
  const now = new Date();
  const wasOn = existing.status === "on";
  const [sub] = await db.update(subs).set(
    enabled
      ? {
          status: "on",
          optedInAt: wasOn ? existing.optedInAt : now,
          unsubscribedAt: null,
          // Start fresh after a pause: the first email covers the past week, not everything since last time.
          ...(wasOn ? {} : { coveredUntil: null, cardFacts: null }),
          inviteShownAt: existing.inviteShownAt ?? now,
          updatedAt: now,
        }
      : { status: "off", unsubscribedAt: wasOn ? now : existing.unsubscribedAt, updatedAt: now },
  ).where(eq(subs.userId, user.id)).returning();
  res.json(UpdateMyEmailDigestResponse.parse(preference(user, sub)));
});

router.post("/me/email-digest/invite-shown", requireAuth, async (req, res): Promise<void> => {
  const user = currentUser(req);
  const existing = await ensureSubscription(user.id);
  const [sub] = existing.inviteShownAt
    ? [existing]
    : await db.update(subs).set({ inviteShownAt: new Date(), updatedAt: new Date() }).where(eq(subs.userId, user.id)).returning();
  res.json(MarkEmailDigestInviteShownResponse.parse(preference(user, sub)));
});

// ---- Public: one-click unsubscribe by token, no sign-in. ----

router.post("/email/unsubscribe", async (req, res): Promise<void> => {
  // Mail clients' one-click (RFC 8058) posts a form body and keeps the token in the URL.
  const raw = typeof req.query.token === "string" ? req.query.token : (req.body as { token?: unknown } | undefined)?.token;
  const { token } = UnsubscribeEmailDigestBody.parse({ token: raw });
  const now = new Date();
  const [row] = await db.update(subs)
    .set({ status: "off", unsubscribedAt: sql`case when ${subs.status} = 'on' then ${now} else ${subs.unsubscribedAt} end`, updatedAt: now })
    .where(eq(subs.unsubscribeToken, token))
    .returning({ userId: subs.userId });
  if (!row) throw new HttpError(404, "رابط إلغاء الاشتراك غير صحيح أو منتهٍ.");
  logger.info({ userId: row.userId }, "ألغى مستخدم الاشتراك في الملخص الأسبوعي");
  res.json(UnsubscribeEmailDigestResponse.parse({ unsubscribed: true }));
});

// ---- Admin: status, manual run, preview. ----

router.use("/admin/email-digest", requireAdmin);

const serializeRun = (r: EmailDigestRunRow) => ({
  id: r.id, weekKey: r.weekKey, trigger: r.trigger, status: r.status, candidates: r.candidates,
  sent: r.sent, skippedEmpty: r.skippedEmpty, failed: r.failed, noteAr: r.noteAr,
  startedAt: r.startedAt, finishedAt: r.finishedAt,
});

async function adminStatus(): Promise<EmailDigestAdminStatus> {
  const [optedIn, transport, recent] = await Promise.all([
    optedInCount(),
    getEmailTransport(),
    db.select().from(runs).orderBy(desc(runs.startedAt)).limit(8),
  ]);
  return {
    optedIn,
    providerConnected: transport != null,
    schedulerEnabled: digestSchedulerEnabled(),
    nextDueAt: nextDueAt(new Date()),
    runs: recent.map(serializeRun),
  };
}

router.get("/admin/email-digest", async (_req, res): Promise<void> => {
  res.json(GetAdminEmailDigestResponse.parse(await adminStatus()));
});

router.post("/admin/email-digest/run", async (req, res): Promise<void> => {
  const weekKey = weekKeyRiyadh(new Date());
  const [current] = await db.select().from(runs).where(eq(runs.weekKey, weekKey)).limit(1);
  if (current?.status === "done") throw new HttpError(409, "أُرسل ملخص هذا الأسبوع بالفعل؛ يُرسل الملخص مرة واحدة في الأسبوع.");
  if (current?.status === "running" && current.leaseUntil && current.leaseUntil > new Date()) {
    throw new HttpError(409, "الإرسال جارٍ الآن؛ حدّث الصفحة بعد قليل.");
  }
  await audit(req, {
    action: "email_digest.run",
    messageAr: "شغّل المشرف إرسال ملخص «عروضك هذا الأسبوع» يدوياً.",
    entityType: "email_digest",
    entityId: null,
  });
  // Sending can take a while: start it, wait briefly, then report whatever state it reached.
  const job = runWeeklyDigest({ trigger: "manual" }).catch((err) => {
    logger.error({ err }, "تعذر تشغيل الملخص الأسبوعي يدوياً");
  });
  await Promise.race([job, new Promise((r) => setTimeout(r, 1_500))]);
  res.json(RunAdminEmailDigestResponse.parse(await adminStatus()));
});

router.get("/admin/email-digest/preview", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const now = new Date();
  const digest = await buildDigestForUser(user.id, await loadCatalog(), now);
  const sub = await ensureSubscription(user.id);
  const email = renderDigestEmail({
    digest,
    displayName: user.displayName,
    siteUrl: publicSiteUrl(),
    unsubscribeUrl: unsubscribeUrls(sub.unsubscribeToken).page,
    weekKey: weekKeyRiyadh(now),
  });
  res.json(PreviewAdminEmailDigestResponse.parse({ subject: email.subject, html: email.html, itemCount: digest.itemCount }));
});

export default router;
