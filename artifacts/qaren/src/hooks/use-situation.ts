import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@clerk/react";
import { getMySituation, saveMySituation, type ApplicantSituation } from "@workspace/api-client-react";
import { cleanSituation, situationAnswered, situationStore, validSituation } from "@/lib/situation";

/** «وضعك»: one situation per visitor, shared by the cards list, best-card, wallet and travel. */
export function useSituation() {
  const { record, isSyncing, syncError } = useSyncExternalStore(situationStore.subscribe, situationStore.getSnapshot, situationStore.getSnapshot);
  const situation = record?.situation ?? null;
  const answered = situationAnswered(situation);
  return {
    situation: answered ? situation : null,
    answered,
    isSyncing,
    syncError,
    save(next: ApplicantSituation) {
      const clean = cleanSituation(next);
      if (!validSituation(clean)) throw new Error("راجع الراتب: بين 0 و1,000,000 ريال");
      situationStore.set({ situation: clean, updatedAt: new Date().toISOString(), origin: "local" });
    },
    /** Clearing stores an empty situation so a signed-in account is cleared too. */
    clear() {
      situationStore.set({ situation: cleanSituation({}), updatedAt: new Date().toISOString(), origin: "local" });
    },
  };
}

/** Mount once beneath ClerkProvider: newest of device and account wins, then local edits are saved. */
export function SituationSync() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  useEffect(() => {
    if (!isLoaded) return;
    let alive = true;
    if (!isSignedIn) {
      if (situationStore.getSnapshot().record?.origin === "account") situationStore.set(null);
      situationStore.sync(false);
      return;
    }
    let running = false;
    let initialized = false;
    let lastSaved: string | null = null;
    async function reconcile() {
      if (running || !alive) return;
      running = true;
      situationStore.sync(true);
      try {
        const token = await getToken();
        if (!alive) return;
        if (!token) throw new Error("تعذر تأكيد الجلسة");
        const options = { headers: { Authorization: `Bearer ${token}` } };
        if (!initialized) {
          const account = await getMySituation(options);
          if (!alive) return;
          const local = situationStore.getSnapshot().record;
          if (account.situation && account.updatedAt && validSituation(account.situation) &&
              (!local || Date.parse(account.updatedAt) >= Date.parse(local.updatedAt))) {
            lastSaved = account.updatedAt;
            situationStore.set({ situation: cleanSituation(account.situation), updatedAt: account.updatedAt, origin: "account" });
          }
          initialized = true;
        }
        while (alive) {
          const local = situationStore.getSnapshot().record;
          if (!local || local.updatedAt === lastSaved) break;
          const saved = await saveMySituation(local.situation, options);
          if (!alive) return;
          lastSaved = local.updatedAt;
          if (situationStore.getSnapshot().record === local && saved.situation && saved.updatedAt) {
            lastSaved = saved.updatedAt;
            situationStore.set({ situation: cleanSituation(saved.situation), updatedAt: saved.updatedAt, origin: "account" });
          }
        }
        if (alive) situationStore.sync(false);
      } catch {
        if (alive) situationStore.sync(false, "تعذرت مزامنة وضعك مع الحساب. النسخة المحلية محفوظة.");
      } finally { running = false; }
    }
    const unsubscribe = situationStore.subscribe(() => {
      const s = situationStore.getSnapshot();
      if (!s.isSyncing && s.record && s.record.updatedAt !== lastSaved && !s.syncError) void reconcile();
    });
    void reconcile();
    return () => {
      alive = false;
      unsubscribe();
      if (situationStore.getSnapshot().record?.origin === "account") situationStore.set(null);
    };
  }, [isLoaded, isSignedIn, userId, getToken]);
  return null;
}
