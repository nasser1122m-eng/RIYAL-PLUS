import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * «محفظتي» in the account (17 Nov 2026, loop 1, step 6: built, switched off). When a visitor signs in, the wallet
 * kept in his browser (rp-my-wallet and its two flags) is copied into his account; from then on every browser he
 * signs in on reads it from there. Newer wins both ways: a browser never overwrites a wallet the account saved
 * after it, and an empty browser never overwrites anything. Sign-in is closed on the Render address
 * (ACCOUNTS_OPEN in the web app), so none of this runs until riyalplus.net is live.
 */
const CATS = ["dining", "groceries", "fuel", "online", "shopping", "travel", "international"] as const;
const PREFS = ["best", "cash", "miles", "points"] as const;
const MAX_CARDS = 12;
const MIN_TOTAL = 500;
const MAX_TOTAL = 500_000;
const DEFAULT_TOTAL = 5000;
/**
 * 1 Dec 2026 (the owner: «نضيف بطاقات مدى ضمن اختيار العميل لبطاقاته»): the banks whose mada card he says he pays
 * with, by slug. The same list as the page's (artifacts/qaren/src/lib/mada.ts): the licensed banks in the catalogue.
 * A mada card is not a catalogue card and is valued nowhere here; the account only keeps that he picked it.
 */
const MADA_BANKS = new Set(["alrajhi", "snb", "riyad", "sab", "alinma", "albilad", "anb", "bsf", "aljazira", "saib", "gib", "enbd", "stcbank"]);

type Cat = (typeof CATS)[number];
type Pref = (typeof PREFS)[number];

export interface AccountWallet {
  /** ids: the cards he holds. plan: the suggested wallet he kept with «احفظها» (18 Nov 2026); it never adds to ids. */
  /** cards «own» (1 Dec 2026): he asked for debit and prepaid cards only; kept only when asked, so older wallets read as every card. */
  /** compare «islamic» (2 Dec 2026): he chose Sharia-compliant cards only, the page's first question; kept only when chosen. */
  choice: { ids: number[]; plan: number[]; total: number; amounts: Partial<Record<Cat, number>>; pref: Pref; compare?: "islamic"; cards?: "own"; mada?: string[] };
  /** He went through the questions (the page opens on his wallet). */
  asked: boolean;
  /** His spend came from the quick chips, so the result offers the detailed questions. */
  estimate: boolean;
  /** When the browser last changed the wallet (ms since 1970). */
  savedAt: number;
}

const whole = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : null;

/** Whatever a browser sent, made safe (the same limits as the page); null when it is not a wallet at all. */
export function cleanAccountWallet(raw: unknown, now = Date.now()): AccountWallet | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.choice !== "object" || r.choice === null || Array.isArray(r.choice)) return null;
  const c = r.choice as Record<string, unknown>;
  const idList = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isSafeInteger(x) && (x as number) > 0))].slice(0, MAX_CARDS) : []);
  const ids = idList(c.ids);
  const plan = idList(c.plan);
  const amounts: Partial<Record<Cat, number>> = {};
  if (typeof c.amounts === "object" && c.amounts !== null) {
    for (const k of CATS) {
      const v = whole((c.amounts as Record<string, unknown>)[k], 1, MAX_TOTAL);
      if (v != null) amounts[k] = v;
    }
  }
  const pref = (PREFS as readonly unknown[]).includes(c.pref) ? (c.pref as Pref) : "best";
  const savedAt = typeof r.savedAt === "number" && Number.isFinite(r.savedAt) && r.savedAt > 0 ? Math.min(Math.round(r.savedAt), now) : now;
  const mada = Array.isArray(c.mada) ? [...new Set(c.mada.filter((x): x is string => typeof x === "string" && MADA_BANKS.has(x)))] : [];
  const cards = c.cards === "own" ? { cards: "own" as const } : {};
  // «المتوافقة مع الشريعة فقط». It was dropped here, so the account's copy read as every card: on his next visit it
  // differed from the browser's, was taken as the newer one, and his choice was gone (2 Dec 2026).
  const compare = c.compare === "islamic" ? { compare: "islamic" as const } : {};
  return { choice: { ids, plan, total: whole(c.total, MIN_TOTAL, MAX_TOTAL) ?? DEFAULT_TOTAL, amounts, pref, ...compare, ...cards, ...(mada.length > 0 ? { mada } : {}) }, asked: r.asked === true, estimate: r.estimate === true, savedAt };
}

let ready: Promise<void> | null = null;
export function ensureAccountWalletTable(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS user_wallets (
        user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        wallet jsonb NOT NULL,
        saved_at bigint NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    })();
    ready.catch(() => {
      ready = null;
    });
  }
  return ready;
}

const rowsOf = (r: unknown): any[] => (Array.isArray(r) ? r : ((r as { rows?: any[] })?.rows ?? []));

export async function getAccountWallet(userId: number): Promise<AccountWallet | null> {
  await ensureAccountWalletTable();
  const [row] = rowsOf(await db.execute(sql`SELECT wallet, saved_at FROM user_wallets WHERE user_id = ${userId}`));
  if (!row) return null;
  const wallet = typeof row.wallet === "string" ? JSON.parse(row.wallet) : row.wallet;
  return cleanAccountWallet({ ...wallet, savedAt: Number(row.saved_at) });
}

/**
 * Keeps the browser's wallet unless the account already holds a newer one; returns what the account holds now, so
 * a browser that was behind can take the newer wallet. Null when the body is not a wallet.
 */
export async function saveAccountWallet(userId: number, raw: unknown): Promise<AccountWallet | null> {
  const w = cleanAccountWallet(raw);
  if (!w) return null;
  await ensureAccountWalletTable();
  const { savedAt, ...stored } = w;
  await db.execute(sql`INSERT INTO user_wallets (user_id, wallet, saved_at) VALUES (${userId}, ${JSON.stringify(stored)}::jsonb, ${savedAt})
    ON CONFLICT (user_id) DO UPDATE SET wallet = EXCLUDED.wallet, saved_at = EXCLUDED.saved_at, updated_at = now()
    WHERE user_wallets.saved_at <= EXCLUDED.saved_at`);
  return getAccountWallet(userId);
}
