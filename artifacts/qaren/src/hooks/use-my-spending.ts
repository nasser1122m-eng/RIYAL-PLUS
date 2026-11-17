import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@clerk/react";
import { getMySpendingProfile, saveMySpendingProfile, type SpendingProfile } from "@workspace/api-client-react";
import { spendingStore, validSpendingProfile } from "@/lib/my-spending";

export function useMySpending() {
  const { record, isSyncing, syncError } = useSyncExternalStore(spendingStore.subscribe, spendingStore.getSnapshot, spendingStore.getSnapshot);
  const profile = record?.profile ?? null;
  return {
    profile, isSet: !!profile,
    monthlyTotal: profile ? profile.monthlySpend ?? (profile.dining + profile.travel + profile.groceries + profile.fuel + profile.online + profile.shopping + profile.international) : 0,
    origin: record?.origin ?? null, isSyncing, syncError,
    save(profile: SpendingProfile) {
      if (!validSpendingProfile(profile)) throw new Error("أدخل مبالغ بين 0 و1,000,000 ريال");
      spendingStore.set({ profile, updatedAt: new Date().toISOString(), origin: "local" });
    },
    clear() { spendingStore.set(null); },
  };
}

/** Mount exactly once beneath ClerkProvider. Requests are serialized and identity-scoped. */
export function MySpendingSync() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  useEffect(() => {
    if (!isLoaded) return;
    let alive = true;
    if (!isSignedIn) {
      if (spendingStore.getSnapshot().record?.origin === "account") spendingStore.set(null);
      spendingStore.sync(false);
      return;
    }
    let running = false;
    let initialized = false;
    let lastSaved: string | null = null;
    async function reconcile() {
      if (running || !alive) return;
      running = true;
      spendingStore.sync(true);
      try {
        const token = await getToken();
        if (!alive) return;
        if (!token) throw new Error("تعذر تأكيد الجلسة");
        const options = { headers: { Authorization: `Bearer ${token}` } };
        if (!initialized) {
          const account = await getMySpendingProfile(options);
          if (!alive) return;
          const local = spendingStore.getSnapshot().record;
          if (account.profile && account.updatedAt && (!local || Date.parse(account.updatedAt) >= Date.parse(local.updatedAt))) {
            lastSaved = account.updatedAt;
            spendingStore.set({ profile: account.profile, updatedAt: account.updatedAt, origin: "account" });
          }
          initialized = true;
        }
        while (alive) {
          const local = spendingStore.getSnapshot().record;
          if (!local || local.updatedAt === lastSaved) break;
          const saved = await saveMySpendingProfile(local.profile, options);
          if (!alive) return;
          lastSaved = local.updatedAt;
          if (spendingStore.getSnapshot().record === local && saved.profile && saved.updatedAt) {
            lastSaved = saved.updatedAt;
            spendingStore.set({ profile: saved.profile, updatedAt: saved.updatedAt, origin: "account" });
          }
        }
        if (alive) spendingStore.sync(false);
      } catch {
        if (alive) spendingStore.sync(false, "تعذرت مزامنة إنفاقك مع الحساب. النسخة المحلية محفوظة؛ أعد الحفظ للمحاولة.");
      } finally { running = false; }
    }
    const unsubscribe = spendingStore.subscribe(() => {
      const s = spendingStore.getSnapshot();
      if (!s.isSyncing && s.record && s.record.updatedAt !== lastSaved && !s.syncError) void reconcile();
    });
    void reconcile();
    return () => {
      alive = false;
      unsubscribe();
      // Never carry an account-owned profile into another identity.
      if (spendingStore.getSnapshot().record?.origin === "account") spendingStore.set(null);
    };
  }, [isLoaded, isSignedIn, userId, getToken]);
  return null;
}
