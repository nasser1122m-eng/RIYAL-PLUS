import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth";
import { ACCOUNTS_OPEN } from "@/lib/features";
import { stampAtLoad, SAVED_CHANGED_EVENT, SAVED_KINDS, SAVED_PULLED_EVENT, accountSaved, claimBrowser, markSent, readLocalSaved, savedDirection, writeLocalSaved, type Saved, type SavedKind } from "@/lib/saved-sync";

/**
 * «التزاماتي» and «صرفي» in the account (28 Nov 2026; the rules are in lib/saved-sync.ts). Signed in: on sign-in, on
 * every page load and when the tab comes back, each goes the right way between this browser and the account; every
 * save in this browser is copied to the account a moment later. What came from the account reloads the page's own
 * state (useWalletVersion in wallet-sync.tsx listens for it too).
 */
export function SavedSyncHost() {
  return ACCOUNTS_OPEN ? <SavedSync /> : null;
}

async function readAccount(kind: SavedKind): Promise<Saved | null | "failed"> {
  try {
    const r = await fetch(`/api/me/saved/${kind}`, { credentials: "include", cache: "no-store" });
    return r.ok ? accountSaved(await r.json()) : "failed";
  } catch {
    return "failed";
  }
}

async function writeAccount(kind: SavedKind, s: Saved): Promise<Saved | null> {
  try {
    const r = await fetch(`/api/me/saved/${kind}`, { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(s), keepalive: JSON.stringify(s).length < 60_000 });
    return r.ok ? accountSaved(await r.json()) : null;
  } catch {
    return null;
  }
}

function take(kind: SavedKind, s: Saved): void {
  writeLocalSaved(kind, s);
  window.dispatchEvent(new Event(SAVED_PULLED_EVENT));
}

/** Copies this browser's into the account; if the account turned out to hold a newer one, takes that instead. */
async function push(kind: SavedKind): Promise<void> {
  const local = readLocalSaved(kind);
  if (!local) return;
  const sent: Saved = { data: local.data, savedAt: local.savedAt || Date.now() };
  const kept = await writeAccount(kind, sent);
  if (!kept) return;
  if (kept.savedAt > sent.savedAt) take(kind, kept);
  else markSent(kind, sent.savedAt);
}

function SavedSync() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  // The account, and the kinds whose first sync has finished: a kind's saves are copied only after it (the sign-in
  // sync decides first). Each kind on its own: one that cannot be read does not hold the others back.
  const synced = useRef<{ user: string; kinds: Set<SavedKind> } | null>(null);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) {
      synced.current = null;
      return;
    }
    let alive = true;
    claimBrowser(userId);
    const opened = new Set<SavedKind>();
    const sync = async () => {
      for (const kind of SAVED_KINDS) {
        const opening = !opened.has(kind);
        const account = await readAccount(kind);
        if (!alive) return;
        // No answer for this one (no network, or a server that does not know it yet): it waits for the next sync,
        // and nothing of it is sent meanwhile.
        if (account === "failed") continue;
        const local = readLocalSaved(kind);
        // The first sync after the page opened goes by how old the browser's copy was then (stampAtLoad).
        const way = savedDirection(kind, local && opening ? { ...local, savedAt: Math.min(local.savedAt, stampAtLoad(kind)) } : local, account);
        if (way === "push") await push(kind);
        // A real change made while the page was opening, on a copy that was already level with the account.
        else if (way === "none" && opening && local && account && local.savedAt > account.savedAt && local.savedAt > stampAtLoad(kind)) await push(kind);
        else if (way === "pull" && account) take(kind, account);
        if (!alive) return;
        opened.add(kind);
        if (synced.current?.user !== userId) synced.current = { user: userId, kinds: new Set() };
        synced.current.kinds.add(kind);
      }
    };
    void sync();
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isLoaded, isSignedIn, userId]);

  useEffect(() => {
    const timers: Partial<Record<SavedKind, number>> = {};
    const onChanged = (e: Event) => {
      const kind = (e as CustomEvent<SavedKind>).detail;
      if (!synced.current?.kinds.has(kind)) return;
      window.clearTimeout(timers[kind]);
      timers[kind] = window.setTimeout(() => void push(kind), 800);
    };
    // Leaving the page before the moment is up: send what is waiting now.
    const onHide = () => {
      if (document.visibilityState !== "hidden" || !synced.current) return;
      for (const kind of SAVED_KINDS) {
        if (timers[kind] == null) continue;
        window.clearTimeout(timers[kind]);
        timers[kind] = undefined;
        void push(kind);
      }
    };
    window.addEventListener(SAVED_CHANGED_EVENT, onChanged);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener(SAVED_CHANGED_EVENT, onChanged);
      document.removeEventListener("visibilitychange", onHide);
      for (const kind of SAVED_KINDS) window.clearTimeout(timers[kind]);
    };
  }, []);

  return null;
}
