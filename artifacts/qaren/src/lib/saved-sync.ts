/**
 * «التزاماتي» and «صرفي» between this browser and the signed-in account (28 Nov 2026, the owner: «اربطها بالحساب
 * عشان ما تضيع»). The pages still read and write the browser, as before, so they open at once and work with no
 * network; every save is also copied into the account, and a browser that signs in takes what the account holds.
 *
 * Newer wins both ways (the server keeps the same rule): a browser never overwrites what the account saved after
 * it, and an empty browser never overwrites anything. What is in the browser belongs to the account that put it
 * there: when another member signs in on the same browser it is cleared first, never copied into his account.
 *
 * This file has no page code in it: the rules, and the browser's side of the storage.
 */
/**
 * 30 Nov 2026: and «via», what he said a payment through a store is for (lib/statement-via.ts), so the next
 * statement asks nothing on another device either.
 */
export const SAVED_KINDS = ["commitments", "daily", "via"] as const;
export type SavedKind = (typeof SAVED_KINDS)[number];

export const SAVED_CHANGED_EVENT = "rp-saved-changed";
export const SAVED_PULLED_EVENT = "rp-saved-pulled";

const DATA_KEY: Record<SavedKind, string> = { commitments: "rp-commitments", daily: "rp-daily", via: "rp-via-what" };
const atKey = (k: SavedKind) => `${DATA_KEY[k]}-at`;
const unsentKey = (k: SavedKind) => `${DATA_KEY[k]}-unsent`;
const OWNER_KEY = "rp-saved-owner";

export interface Saved {
  data: Record<string, unknown>;
  /** When it last changed (ms since 1970); 0 when this browser never noted it. */
  savedAt: number;
}

/** Worth keeping: he has written something in it. An empty page never replaces a filled one. */
export function hasContent(kind: SavedKind, data: Record<string, unknown> | null | undefined): boolean {
  if (!data) return false;
  const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  if (kind === "via") return typeof data.items === "object" && data.items !== null && !Array.isArray(data.items) && Object.keys(data.items).length > 0;
  return kind === "commitments" ? len(data.items) > 0 : data.set === true || len(data.txs) > 0;
}

/** push: copy this browser's into the account. pull: take the account's. none: nothing to do. */
export function savedDirection(kind: SavedKind, local: Saved | null, account: Saved | null): "push" | "pull" | "none" {
  const mine = hasContent(kind, local?.data);
  const theirs = account != null;
  if (!mine && !theirs) return "none";
  if (mine && !theirs) return "push";
  if (!mine) return hasContent(kind, account!.data) ? "pull" : "none";
  if (local!.savedAt === account!.savedAt) return "none";
  return local!.savedAt > account!.savedAt ? "push" : "pull";
}

/** The account's answer, made safe; null when it holds nothing. */
export function accountSaved(raw: unknown): Saved | null {
  const s = (raw as { saved?: unknown } | null)?.saved;
  if (typeof s !== "object" || s === null) return null;
  const r = s as Record<string, unknown>;
  if (typeof r.data !== "object" || r.data === null || Array.isArray(r.data)) return null;
  return { data: r.data as Record<string, unknown>, savedAt: typeof r.savedAt === "number" && Number.isFinite(r.savedAt) ? r.savedAt : 0 };
}

/** Called by the pages' own save (lib/commitments.ts, lib/daily.ts): notes the moment, and that the account lacks it. */
export function noteSaved(kind: SavedKind): void {
  try {
    window.localStorage.setItem(atKey(kind), String(Date.now()));
    window.localStorage.setItem(unsentKey(kind), "1");
    window.dispatchEvent(new CustomEvent(SAVED_CHANGED_EVENT, { detail: kind }));
  } catch {
    // Blocked storage: the page has already said it could not save.
  }
}

export function readLocalSaved(kind: SavedKind): Saved | null {
  try {
    const text = window.localStorage.getItem(DATA_KEY[kind]);
    if (!text) return null;
    const data = JSON.parse(text);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
    const at = Number(window.localStorage.getItem(atKey(kind)));
    return { data, savedAt: Number.isFinite(at) && at > 0 ? at : 0 };
  } catch {
    return null;
  }
}

const stampNow = (kind: SavedKind): number => {
  try {
    const at = Number(window.localStorage.getItem(atKey(kind)));
    return Number.isFinite(at) && at > 0 ? at : 0;
  } catch {
    return 0;
  }
};
/**
 * How old this browser's copy was when the page opened. A page tidies and saves what it reads the moment it opens,
 * before the account has answered; the first sync goes by this, so a stale browser never passes for the newer one.
 */
const AT_LOAD: Record<SavedKind, number> = typeof window === "undefined" ? { commitments: 0, daily: 0, via: 0 } : { commitments: stampNow("commitments"), daily: stampNow("daily"), via: stampNow("via") };
export const stampAtLoad = (kind: SavedKind): number => AT_LOAD[kind];

/** Writes the account's copy into this browser (no «changed» event: it came from the account). */
export function writeLocalSaved(kind: SavedKind, s: Saved): void {
  try {
    window.localStorage.setItem(DATA_KEY[kind], JSON.stringify(s.data));
    window.localStorage.setItem(atKey(kind), String(s.savedAt));
    window.localStorage.removeItem(unsentKey(kind));
  } catch {
    // Blocked storage: the page keeps what it has.
  }
}

export function markSent(kind: SavedKind, savedAt: number): void {
  try {
    // Only if nothing changed while it was on its way.
    if (Number(window.localStorage.getItem(atKey(kind))) <= savedAt) window.localStorage.removeItem(unsentKey(kind));
  } catch {
    // Nothing to mark.
  }
}

function clearKind(kind: SavedKind): void {
  window.localStorage.removeItem(DATA_KEY[kind]);
  window.localStorage.removeItem(atKey(kind));
  window.localStorage.removeItem(unsentKey(kind));
}

/**
 * Before the first sync of a sign-in: what another account left in this browser goes. What nobody owns yet (written
 * before accounts kept it, or by this member before today) stays, and becomes this member's.
 */
export function claimBrowser(userId: string): void {
  try {
    const owner = window.localStorage.getItem(OWNER_KEY);
    if (owner && owner !== userId) for (const kind of SAVED_KINDS) clearKind(kind);
    window.localStorage.setItem(OWNER_KEY, userId);
  } catch {
    // Blocked storage: nothing is kept here anyway.
  }
}

/**
 * He signed out: what the account already holds leaves this browser, so whoever uses it next sees none of it. What
 * has not reached the account yet (no network at the time) stays for his next sign-in; it is his alone (claimBrowser).
 */
export function clearSavedOnSignOut(): void {
  try {
    for (const kind of SAVED_KINDS) if (window.localStorage.getItem(unsentKey(kind)) !== "1") clearKind(kind);
  } catch {
    // Blocked storage: nothing was kept.
  }
}
