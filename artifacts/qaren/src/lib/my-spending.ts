import type { SpendingProfile } from "@workspace/api-client-react";

export type StoredSpending = { profile: SpendingProfile; updatedAt: string; origin: "local" | "account" };
const KEY = "rp.mySpending.v1";
const fields = ["monthlySalary", "dining", "travel", "groceries", "fuel", "online", "shopping", "international"] as const;
export function validSpendingProfile(value: unknown): value is SpendingProfile {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  const valid = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1_000_000;
  return fields.every(k => valid(p[k])) && (p.monthlySpend == null || valid(p.monthlySpend));
}
function read(): StoredSpending | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    return s && validSpendingProfile(s.profile) && typeof s.updatedAt === "string" && Number.isFinite(Date.parse(s.updatedAt)) && ["local", "account"].includes(s.origin) ? s : null;
  } catch { return null; }
}
let state = typeof window === "undefined" ? null : read();
let syncing = false;
let syncError: string | null = null;
let snapshot: { record: StoredSpending | null; isSyncing: boolean; syncError: string | null } = { record: state, isSyncing: syncing, syncError };
const listeners = new Set<() => void>();
function emit() {
  snapshot = { record: state, isSyncing: syncing, syncError };
  listeners.forEach(fn => fn());
}
export const spendingStore = {
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getSnapshot: () => snapshot,
  set(record: StoredSpending | null) {
    state = record;
    try {
      if (record) localStorage.setItem(KEY, JSON.stringify(record));
      else localStorage.removeItem(KEY);
      syncError = null;
    } catch { syncError = "تعذر الحفظ على الجهاز. تبقى مدخلاتك لهذه الجلسة فقط."; }
    emit();
  },
  sync(isSyncing: boolean, error: string | null = null) { syncing = isSyncing; syncError = error; emit(); },
};
if (typeof window !== "undefined") window.addEventListener("storage", e => {
  if (e.key === KEY || e.key === null) { state = read(); emit(); }
});
