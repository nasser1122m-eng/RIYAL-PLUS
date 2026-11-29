import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { ACCOUNTS_OPEN } from "@/lib/features";
import { WALLET_SAVED_EVENT } from "@/lib/my-wallet";
import { SAVED_PULLED_EVENT } from "@/lib/saved-sync";
import { WALLET_PULLED_EVENT, accountWallet, readLocalWallet, sameWallet, syncDirection, writeLocalWallet, type WalletSnapshot } from "@/lib/wallet-sync";

/**
 * «محفظتي» in the account (17 Nov 2026, loop 1, step 6: built, switched off). Signed in: on sign-in, on every page
 * load and when the tab comes back, the wallet goes the right way between this browser and the account
 * (lib/wallet-sync.ts); every real change in this browser is copied to the account. A wallet taken from the account
 * reloads the page's own state (useWalletVersion). Off wherever sign-in is closed (the Render address).
 */
export function WalletSyncHost() {
  return ACCOUNTS_OPEN ? <WalletSync /> : null;
}

async function readAccount(): Promise<WalletSnapshot | null | "failed"> {
  try {
    const r = await fetch("/api/me/wallet", { credentials: "include", cache: "no-store" });
    return r.ok ? accountWallet(await r.json()) : "failed";
  } catch {
    return "failed";
  }
}

async function writeAccount(w: WalletSnapshot): Promise<WalletSnapshot | null> {
  try {
    const r = await fetch("/api/me/wallet", { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(w) });
    return r.ok ? accountWallet(await r.json()) : null;
  } catch {
    return null;
  }
}

function takeFromAccount(w: WalletSnapshot): void {
  writeLocalWallet(w);
  window.dispatchEvent(new Event(WALLET_PULLED_EVENT));
}

function WalletSync() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  // The account whose first sync has finished: changes are copied only after it (the sign-in sync decides first).
  const synced = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) {
      synced.current = null;
      return;
    }
    let alive = true;
    const sync = async () => {
      const account = await readAccount();
      if (!alive || account === "failed") return;
      const local = readLocalWallet();
      const way = syncDirection(local, account);
      if (way === "push") {
        const kept = await writeAccount(local);
        // The account had a newer wallet after all (another browser saved in between): take that one.
        if (alive && kept && !sameWallet(kept, local)) takeFromAccount(kept);
      } else if (way === "pull" && account) takeFromAccount(account);
      if (alive) synced.current = userId;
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
    let timer: number | undefined;
    const onSaved = () => {
      if (!synced.current) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const local = readLocalWallet();
        void writeAccount(local).then((kept) => {
          if (kept && !sameWallet(kept, local) && kept.savedAt > local.savedAt) takeFromAccount(kept);
        });
      }, 800);
    };
    window.addEventListener(WALLET_SAVED_EVENT, onSaved);
    return () => {
      window.removeEventListener(WALLET_SAVED_EVENT, onSaved);
      window.clearTimeout(timer);
    };
  }, []);

  return null;
}

/** Changes when a wallet came from the account, so a page that read the browser's wallet at mount reads it again. */
export function useWalletVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(WALLET_PULLED_EVENT, bump);
    // «التزاماتي» and «صرفي» taken from the account (saved-sync.tsx) re-open the page the same way.
    window.addEventListener(SAVED_PULLED_EVENT, bump);
    return () => {
      window.removeEventListener(WALLET_PULLED_EVENT, bump);
      window.removeEventListener(SAVED_PULLED_EVENT, bump);
    };
  }, []);
  return version;
}
