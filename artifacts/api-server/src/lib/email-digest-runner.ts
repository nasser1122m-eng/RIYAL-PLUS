import { randomBytes } from "node:crypto";
import { and, eq, inArray, lt, ne, or, sql, isNull } from "drizzle-orm";
import {
  db,
  emailDigestDeliveriesTable as deliveries,
  emailDigestRunsTable as runs,
  emailDigestSubscriptionsTable as subs,
  favoritesTable,
  userCardsTable,
  usersTable,
  type EmailDigestRunRow,
} from "@workspace/db";
import type { CreditCard, Offer } from "@workspace/api-zod";
import { loadCatalog, offersForCard, type Catalog } from "./catalog";
import { logger } from "./logger";
import {
  buildDigest,
  DAY_MS,
  dueAtForWeek,
  renderDigestEmail,
  weekKeyRiyadh,
  type Digest,
} from "./email-digest";
import { EmailSendError, getEmailTransport, publicSiteUrl, type EmailTransport } from "./email-sender";

/**
 * Weekly «عروضك هذا الأسبوع» run. One run per Riyadh week, guarded by a lease
 * so two instances never send in parallel; each user gets at most one email per
 * week (unique delivery row written before the provider call). Failures are
 * recorded and retried on later ticks; nothing here can throw into a request.
 */

export const MAX_ATTEMPTS = 3;
const LEASE_MS = 15 * 60_000;
const RESUME_AFTER_MS = 60 * 60_000;

export const newUnsubscribeToken = () => randomBytes(24).toString("base64url");

export function unsubscribeUrls(token: string, siteUrl = publicSiteUrl()) {
  const t = encodeURIComponent(token);
  return { page: `${siteUrl}/email/unsubscribe?token=${t}`, oneClick: `${siteUrl}/api/email/unsubscribe?token=${t}` };
}

export interface RunOptions {
  trigger: "schedule" | "manual";
  /** The run's clock: decides the week and what counts as new or ending soon. Defaults to the real time. */
  now?: Date;
  /** Delay between two emails, to stay within the provider's rate limit. */
  pacingMs?: number;
  retryDelaysMs?: number[];
  /** Restrict the run to these users (tests use fixture accounts only). */
  userIds?: number[];
}
export type RunOutcome =
  | { kind: "not_due" }
  | { kind: "already_done"; run: EmailDigestRunRow }
  | { kind: "busy"; run: EmailDigestRunRow }
  | { kind: "finished"; run: EmailDigestRunRow };

const sleep = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

/** The user's saved cards, the offers on them (with which of their cards), and active saved offers. */
export async function digestSources(userId: number, catalog: Catalog) {
  const [cardRows, favRows] = await Promise.all([
    db.select({ cardId: userCardsTable.cardId }).from(userCardsTable).where(eq(userCardsTable.userId, userId)),
    db.select({ entityId: favoritesTable.entityId }).from(favoritesTable)
      .where(and(eq(favoritesTable.userId, userId), eq(favoritesTable.entityType, "offer"))),
  ]);
  const cards = cardRows.map((r) => catalog.cardById.get(r.cardId)).filter((c): c is CreditCard => Boolean(c));
  const byOffer = new Map<number, { offer: Offer; cardNamesAr: string[] }>();
  for (const card of cards) {
    for (const offer of offersForCard(catalog, card)) {
      const entry = byOffer.get(offer.id) ?? { offer, cardNamesAr: [] };
      entry.cardNamesAr.push(card.nameAr);
      byOffer.set(offer.id, entry);
    }
  }
  const active = new Map(catalog.activeOffers.map((o) => [o.id, o]));
  const savedOffers = favRows.map((f) => active.get(f.entityId)).filter((o): o is Offer => Boolean(o));
  return { cards, offersOnMyCards: [...byOffer.values()], savedOffers };
}

export async function buildDigestForUser(userId: number, catalog: Catalog, now: Date): Promise<Digest> {
  const [sub] = await db.select().from(subs).where(eq(subs.userId, userId)).limit(1);
  const sources = await digestSources(userId, catalog);
  return buildDigest({
    now,
    since: sub?.coveredUntil ?? new Date(now.getTime() - 7 * DAY_MS),
    previousFacts: sub?.cardFacts ?? null,
    ...sources,
  });
}

async function sendWithRetry(transport: EmailTransport, message: Parameters<EmailTransport["send"]>[0], delays: number[]) {
  let lastError: unknown;
  for (let i = 0; i <= delays.length; i++) {
    try {
      return await transport.send(message);
    } catch (err) {
      lastError = err;
      if (!(err instanceof EmailSendError && err.retryable) || i === delays.length) break;
      await sleep(delays[i]!);
    }
  }
  throw lastError;
}

async function tally(runId: number) {
  const rows = await db.select({ status: deliveries.status, attempts: deliveries.attempts, n: sql<number>`count(*)::int` })
    .from(deliveries).where(eq(deliveries.runId, runId))
    .groupBy(deliveries.status, deliveries.attempts);
  let sent = 0, skippedEmpty = 0, failed = 0, retryable = 0;
  for (const r of rows) {
    if (r.status === "sent") sent += r.n;
    else if (r.status === "skipped_empty") skippedEmpty += r.n;
    else if (r.status === "failed" || r.status === "sending") {
      failed += r.n;
      if (r.status === "failed" && r.attempts < MAX_ATTEMPTS) retryable += r.n;
    }
  }
  return { sent, skippedEmpty, failed, retryable };
}

export async function runWeeklyDigest(options: RunOptions): Promise<RunOutcome> {
  const now = options.now ?? new Date();
  const weekKey = weekKeyRiyadh(now);
  if (options.trigger === "schedule" && now < dueAtForWeek(now)) return { kind: "not_due" };

  await db.insert(runs).values({ weekKey, trigger: options.trigger, status: "partial", startedAt: now })
    .onConflictDoNothing({ target: runs.weekKey });
  const [existing] = await db.select().from(runs).where(eq(runs.weekKey, weekKey)).limit(1);
  if (!existing) throw new Error("weekly run row missing");
  if (existing.status === "done") return { kind: "already_done", run: existing };

  // Lease: only one worker per run; scheduled ticks wait an hour between retries of a partial run.
  const resumeBefore = new Date(now.getTime() - RESUME_AFTER_MS);
  const [run] = await db.update(runs)
    .set({ status: "running", leaseUntil: new Date(now.getTime() + LEASE_MS), trigger: options.trigger, noteAr: null })
    .where(and(
      eq(runs.id, existing.id),
      ne(runs.status, "done"),
      or(ne(runs.status, "running"), lt(runs.leaseUntil, now), isNull(runs.leaseUntil)),
      options.trigger === "schedule"
        ? or(isNull(runs.finishedAt), lt(runs.finishedAt, resumeBefore), eq(runs.status, "running"))
        : undefined,
    ))
    .returning();
  if (!run) return { kind: "busy", run: existing };

  const finish = async (status: EmailDigestRunRow["status"], noteAr: string | null, candidates?: number) => {
    const counts = await tally(run.id);
    const [done] = await db.update(runs).set({
      status, noteAr, leaseUntil: null, finishedAt: new Date(),
      sent: counts.sent, skippedEmpty: counts.skippedEmpty, failed: counts.failed,
      ...(candidates != null ? { candidates } : {}),
    }).where(eq(runs.id, run.id)).returning();
    return { kind: "finished" as const, run: done! };
  };

  try {
    const transport = await getEmailTransport();
    if (!transport) {
      logger.warn({ weekKey }, "لم يُرسل الملخص الأسبوعي: لا يوجد مزوّد بريد مربوط");
      return await finish("no_provider", "لم يُربط مزوّد البريد بعد، فلم تُرسل أي رسالة. ستُعاد المحاولة تلقائياً بعد ربطه.");
    }
    const catalog = await loadCatalog();
    const siteUrl = publicSiteUrl();
    const subscribers = await db.select({ userId: subs.userId }).from(subs)
      .where(and(eq(subs.status, "on"), options.userIds ? inArray(subs.userId, options.userIds) : undefined));
    const handled = new Map((await db.select().from(deliveries).where(eq(deliveries.runId, run.id))).map((d) => [d.userId, d]));
    let processed = 0;

    for (const { userId } of subscribers) {
      const prior = handled.get(userId);
      if (prior && (prior.status !== "failed" || prior.attempts >= MAX_ATTEMPTS)) continue;
      if (++processed % 20 === 0) {
        await db.update(runs).set({ leaseUntil: new Date(Date.now() + LEASE_MS) }).where(eq(runs.id, run.id));
      }
      try {
        // Re-read consent right before sending: unsubscribing takes effect immediately, even mid-run.
        const [current] = await db.select({ sub: subs, email: usersTable.email, displayName: usersTable.displayName })
          .from(subs).innerJoin(usersTable, eq(usersTable.id, subs.userId))
          .where(and(eq(subs.userId, userId), eq(subs.status, "on"))).limit(1);
        if (!current) continue;
        const sendNow = options.now ?? new Date();
        const digest = await buildDigestForUser(userId, catalog, sendNow);
        const attempts = (prior?.attempts ?? 0) + 1;
        if (digest.itemCount === 0) {
          await db.insert(deliveries).values({ runId: run.id, userId, status: "skipped_empty", attempts: prior?.attempts ?? 0 })
            .onConflictDoUpdate({ target: [deliveries.runId, deliveries.userId], set: { status: "skipped_empty", error: null, updatedAt: sendNow } });
          await db.update(subs).set({ coveredUntil: sendNow, cardFacts: digest.cardFacts, updatedAt: sendNow }).where(eq(subs.userId, userId));
          continue;
        }
        if (!current.email.includes("@")) {
          await db.insert(deliveries).values({ runId: run.id, userId, status: "failed", attempts: MAX_ATTEMPTS, itemCount: digest.itemCount, error: "لا يوجد بريد إلكتروني في الحساب" })
            .onConflictDoUpdate({ target: [deliveries.runId, deliveries.userId], set: { status: "failed", attempts: MAX_ATTEMPTS, error: "لا يوجد بريد إلكتروني في الحساب", updatedAt: sendNow } });
          continue;
        }
        // Claim the delivery before calling the provider: a crash leaves «sending», which is never re-sent.
        await db.insert(deliveries).values({ runId: run.id, userId, status: "sending", attempts, itemCount: digest.itemCount })
          .onConflictDoUpdate({ target: [deliveries.runId, deliveries.userId], set: { status: "sending", attempts, itemCount: digest.itemCount, error: null, updatedAt: sendNow } });
        const urls = unsubscribeUrls(current.sub.unsubscribeToken, siteUrl);
        const email = renderDigestEmail({ digest, displayName: current.displayName, siteUrl, unsubscribeUrl: urls.page, weekKey });
        try {
          const result = await sendWithRetry(transport, {
            to: current.email,
            ...email,
            headers: { "List-Unsubscribe": `<${urls.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
          }, options.retryDelaysMs ?? [1_000, 4_000]);
          const sentAt = new Date();
          await db.update(deliveries).set({ status: "sent", providerId: result.id, updatedAt: sentAt })
            .where(and(eq(deliveries.runId, run.id), eq(deliveries.userId, userId)));
          await db.update(subs).set({ coveredUntil: sendNow, lastSentAt: sentAt, cardFacts: digest.cardFacts, updatedAt: sentAt })
            .where(eq(subs.userId, userId));
        } catch (err) {
          const message = (err as Error).message?.slice(0, 300) ?? "unknown error";
          logger.error({ err, userId, weekKey }, "تعذر إرسال الملخص الأسبوعي لأحد المشتركين");
          await db.update(deliveries).set({ status: "failed", error: message, updatedAt: new Date() })
            .where(and(eq(deliveries.runId, run.id), eq(deliveries.userId, userId)));
        }
        await sleep(options.pacingMs ?? 600);
      } catch (err) {
        // Preparation failed (catalogue, database…): record it so the run stays retryable and the admin sees it.
        logger.error({ err, userId, weekKey }, "تعذر تجهيز الملخص الأسبوعي لأحد المشتركين");
        const error = `تعذر تجهيز الرسالة: ${((err as Error).message ?? "خطأ غير معروف").slice(0, 250)}`;
        const attempts = (prior?.attempts ?? 0) + 1;
        await db.insert(deliveries).values({ runId: run.id, userId, status: "failed", attempts, error })
          .onConflictDoUpdate({
            target: [deliveries.runId, deliveries.userId],
            set: { status: "failed", attempts, error, updatedAt: new Date() },
            // Never downgrade a claimed or delivered email: that could send it twice.
            setWhere: sql`${deliveries.status} not in ('sending', 'sent')`,
          })
          .catch((dbErr) => logger.error({ err: dbErr, userId, weekKey }, "تعذر تسجيل فشل تجهيز الملخص الأسبوعي"));
      }
    }

    const counts = await tally(run.id);
    const status = counts.retryable > 0 ? "partial" : "done";
    const noteAr = counts.failed > 0
      ? `تعذر الإرسال إلى ${counts.failed} من المشتركين${counts.retryable ? "؛ ستُعاد المحاولة تلقائياً" : ""}.`
      : null;
    return await finish(status, noteAr, subscribers.length);
  } catch (err) {
    logger.error({ err, weekKey }, "توقف تشغيل الملخص الأسبوعي بخطأ");
    return await finish("partial", "توقف التشغيل بخطأ غير متوقع؛ ستُعاد المحاولة تلقائياً.").catch(() => ({ kind: "busy" as const, run }));
  }
}

// ------------------------------------------------------------------ scheduler

let enabled = false;
let inFlight = false;
let lastTick = 0;
const TICK_EVERY_MS = 15 * 60_000;

export function digestSchedulerEnabled(): boolean {
  return enabled;
}

/** Throttled, fire-and-forget check; safe to call from request middleware. */
export function digestTick(force = false): void {
  if (!enabled || inFlight) return;
  if (!force && Date.now() - lastTick < TICK_EVERY_MS) return;
  lastTick = Date.now();
  inFlight = true;
  runWeeklyDigest({ trigger: "schedule" })
    .catch((err) => logger.error({ err }, "تعذر فحص موعد الملخص الأسبوعي"))
    .finally(() => { inFlight = false; });
}

/**
 * Runs in the published app only (or when EMAIL_DIGEST_SCHEDULER=on). An
 * autoscaled server may sleep without traffic, so besides the timer every
 * incoming request can trigger a throttled check; a late week still sends once.
 */
export function startEmailDigestScheduler(): void {
  const flag = process.env.EMAIL_DIGEST_SCHEDULER;
  enabled = flag === "on" || (flag !== "off" && process.env.NODE_ENV === "production");
  if (!enabled) return;
  setTimeout(() => digestTick(true), 60_000).unref();
  setInterval(() => digestTick(), TICK_EVERY_MS).unref();
}

export async function optedInCount(): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(subs).where(eq(subs.status, "on"));
  return row?.n ?? 0;
}
