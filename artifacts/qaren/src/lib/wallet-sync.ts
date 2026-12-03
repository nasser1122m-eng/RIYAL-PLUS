import { WALLET_KEYS, cleanChoice, sameChoice, type WalletChoice } from "./my-wallet";

/**
 * «محفظتي» between this browser and the signed-in account (17 Nov 2026, loop 1, step 6: built, switched off).
 * On sign-in the browser's wallet is copied into the account when the account has none, or when the browser
 * changed it later; otherwise the account's wallet replaces the browser's. An empty browser never overwrites
 * anything. Sign-in is closed on the Render address (ACCOUNTS_OPEN), so this waits for riyalplus.net.
 */
export interface WalletSnapshot {
  choice: WalletChoice;
  asked: boolean;
  estimate: boolean;
  /** When the wallet last changed (ms since 1970); 0 when never. */
  savedAt: number;
}

export const WALLET_PULLED_EVENT = "rp-wallet-pulled";

/** A wallet worth keeping: he answered the questions, or picked at least one card (his bank's mada card counts). */
export function hasWallet(s: WalletSnapshot | null | undefined): s is WalletSnapshot {
  return s != null && (s.asked || s.choice.ids.length > 0 || (s.choice.mada?.length ?? 0) > 0);
}

export function sameWallet(a: WalletSnapshot, b: WalletSnapshot): boolean {
  return a.asked === b.asked && a.estimate === b.estimate && sameChoice(a.choice, b.choice);
}

/** push: copy this browser's wallet into the account. pull: take the account's. none: nothing to do. */
export function syncDirection(local: WalletSnapshot, account: WalletSnapshot | null): "push" | "pull" | "none" {
  const mine = hasWallet(local);
  const theirs = hasWallet(account);
  if (!mine && !theirs) return "none";
  if (mine && !theirs) return "push";
  if (!mine) return "pull";
  if (sameWallet(local, account!)) return "none";
  return local.savedAt > account!.savedAt ? "push" : "pull";
}

export function readLocalWallet(): WalletSnapshot {
  try {
    const s = window.localStorage;
    const text = s.getItem(WALLET_KEYS.choice);
    const savedAt = Number(s.getItem(WALLET_KEYS.savedAt));
    return {
      choice: cleanChoice(text ? JSON.parse(text) : null),
      asked: s.getItem(WALLET_KEYS.asked) === "1",
      estimate: s.getItem(WALLET_KEYS.estimate) === "1",
      savedAt: Number.isFinite(savedAt) && savedAt > 0 ? savedAt : 0,
    };
  } catch {
    return { choice: cleanChoice(null), asked: false, estimate: false, savedAt: 0 };
  }
}

/** Writes the account's wallet into this browser (no «saved» event: it came from the account). */
export function writeLocalWallet(w: WalletSnapshot): void {
  try {
    const s = window.localStorage;
    s.setItem(WALLET_KEYS.choice, JSON.stringify(cleanChoice(w.choice)));
    if (w.asked) s.setItem(WALLET_KEYS.asked, "1");
    else s.removeItem(WALLET_KEYS.asked);
    if (w.estimate) s.setItem(WALLET_KEYS.estimate, "1");
    else s.removeItem(WALLET_KEYS.estimate);
    s.setItem(WALLET_KEYS.savedAt, String(w.savedAt));
  } catch {
    // Blocked storage: the page keeps what it has.
  }
}

/** The account's answer, made safe; null when it has no wallet. */
export function accountWallet(raw: unknown): WalletSnapshot | null {
  if (typeof raw !== "object" || raw === null) return null;
  const w = (raw as { wallet?: unknown }).wallet;
  if (typeof w !== "object" || w === null) return null;
  const r = w as Record<string, unknown>;
  return {
    choice: cleanChoice(r.choice),
    asked: r.asked === true,
    estimate: r.estimate === true,
    savedAt: typeof r.savedAt === "number" && Number.isFinite(r.savedAt) ? r.savedAt : 0,
  };
}
