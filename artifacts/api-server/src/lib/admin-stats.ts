import { and, eq, gte, lte, sql, type SQL } from "drizzle-orm";
import {
  banksTable,
  changeRequestsTable,
  companiesTable,
  creditCardsTable,
  db,
  investmentPlatformsTable,
  investmentProductsTable,
  offersTable,
  usersTable,
} from "@workspace/db";
import type { AdminStats } from "@workspace/api-zod";

/** Compute the catalog and moderation counters shared by both admin dashboards. */
export async function computeAdminStats(): Promise<AdminStats> {
  const today = new Date().toISOString().slice(0, 10);
  const weekOut = new Date(Date.now() + 7 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const count = (table: { id: unknown }, where?: SQL) =>
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(table as unknown as typeof banksTable)
      .where(where)
      .then((rows) => rows[0]?.n ?? 0);
  const [
    banks,
    cards,
    companies,
    offers,
    activeOffers,
    expiredOffers,
    expiringThisWeek,
    platforms,
    products,
    users,
    pendingChangeRequests,
  ] = await Promise.all([
    count(banksTable),
    count(creditCardsTable),
    count(companiesTable),
    count(offersTable),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(offersTable)
      .where(
        and(
          eq(offersTable.status, "active"),
          sql`(${offersTable.expiresAt} is null or ${offersTable.expiresAt} >= ${today})`,
        ),
      )
      .then((rows) => rows[0]?.n ?? 0),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(offersTable)
      .where(
        sql`${offersTable.status} = 'expired' or ${offersTable.expiresAt} < ${today}`,
      )
      .then((rows) => rows[0]?.n ?? 0),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(offersTable)
      .where(
        and(
          eq(offersTable.status, "active"),
          gte(offersTable.expiresAt, today),
          lte(offersTable.expiresAt, weekOut),
        ),
      )
      .then((rows) => rows[0]?.n ?? 0),
    count(investmentPlatformsTable),
    count(investmentProductsTable),
    count(usersTable),
    count(changeRequestsTable, eq(changeRequestsTable.status, "pending")),
  ]);

  return {
    banks,
    cards,
    companies,
    offers,
    activeOffers,
    expiredOffers,
    expiringThisWeek,
    platforms,
    products,
    users,
    pendingChangeRequests,
  };
}
