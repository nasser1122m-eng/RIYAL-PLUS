/**
 * Small helpers to treat the five public record types uniformly.
 */
import { eq } from "drizzle-orm";
import {
  db,
  banksTable,
  creditCardsTable,
  companiesTable,
  offersTable,
  offerCardsTable,
  investmentPlatformsTable,
  investmentProductsTable,
  type EntityType,
} from "@workspace/db";

export const ENTITY_TABLES = {
  bank: banksTable,
  card: creditCardsTable,
  company: companiesTable,
  offer: offersTable,
  platform: investmentPlatformsTable,
  product: investmentProductsTable,
} as const;

export type EntityRecord = Record<string, unknown> & { id: number };

export async function loadEntity(entityType: EntityType, id: number): Promise<EntityRecord | null> {
  const table = ENTITY_TABLES[entityType];
  const [row] = await db.select().from(table).where(eq(table.id, id)).limit(1);
  if (!row) return null;
  const record: EntityRecord = { ...(row as unknown as EntityRecord) };
  if (entityType === "offer") {
    const links = await db
      .select({ cardId: offerCardsTable.cardId })
      .from(offerCardsTable)
      .where(eq(offerCardsTable.offerId, id));
    record["eligibleCardIds"] = links.map((l) => l.cardId).sort((a, b) => a - b);
  }
  return record;
}

export function entityDisplayName(entityType: EntityType, record: Record<string, unknown> | null | undefined): string {
  if (!record) return "";
  if (entityType === "offer") return String(record["titleAr"] ?? "");
  return String(record["nameAr"] ?? "");
}

export async function entityExists(entityType: EntityType, id: number): Promise<boolean> {
  const table = ENTITY_TABLES[entityType];
  const [row] = await db.select({ id: table.id }).from(table).where(eq(table.id, id)).limit(1);
  return Boolean(row);
}

/** Dates and arrays compare by value, everything else strictly. */
export function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return (a ?? null) === (b ?? null);
  if (a instanceof Date || b instanceof Date) return toComparable(a) === toComparable(b);
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => valuesEqual(v, b[i]));
  }
  if (typeof a === "object" && typeof b === "object") {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  if (typeof a === "number" || typeof b === "number") return Number(a) === Number(b);
  return String(a) === String(b);
}

export function toComparable(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return v.slice(0, 10);
  return v;
}

/** JSON-safe copy of a record (Dates → ISO strings). */
export function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
