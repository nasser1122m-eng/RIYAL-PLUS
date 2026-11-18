import type { ApplicantSituation, EmployerType } from "@workspace/api-client-react";
import { EMPLOYER_TYPE_LABELS } from "./labels";
import { COUNT, countAr } from "./names";

/**
 * «وضعك» — the visitor's applicant situation, entered once and reused by every
 * card tool for «أتأهل لها». Stored on the device; mirrored to the account when
 * signed in. Every answer is optional; null means "not answered" and is never
 * checked against a card.
 */
export type StoredSituation = { situation: ApplicantSituation; updatedAt: string; origin: "local" | "account" };

const KEY = "rp.situation.v1";
const EMPLOYERS = Object.keys(EMPLOYER_TYPE_LABELS) as EmployerType[];

export function validSituation(value: unknown): value is ApplicantSituation {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const s = value as Record<string, unknown>;
  if (s.nationality != null && s.nationality !== "saudi" && s.nationality !== "resident") return false;
  if (s.employer != null && !EMPLOYERS.includes(s.employer as EmployerType)) return false;
  if (s.canTransferSalary != null && typeof s.canTransferSalary !== "boolean") return false;
  if (s.monthlySalary != null && !(typeof s.monthlySalary === "number" && Number.isFinite(s.monthlySalary) && s.monthlySalary >= 0 && s.monthlySalary <= 1_000_000)) return false;
  return true;
}

/** Keep only the four known answers, with unanswered ones as null. */
export function cleanSituation(s: ApplicantSituation): ApplicantSituation {
  return {
    nationality: s.nationality ?? null,
    employer: s.employer ?? null,
    canTransferSalary: s.canTransferSalary ?? null,
    monthlySalary: s.monthlySalary != null && s.monthlySalary > 0 ? Math.round(s.monthlySalary) : null,
  };
}

/** Same rule as the server: a zero salary reads as "not entered". */
export function situationAnswered(s: ApplicantSituation | null | undefined): boolean {
  if (!s) return false;
  return s.nationality != null || s.employer != null || s.canTransferSalary != null || (s.monthlySalary != null && s.monthlySalary > 0);
}

/** Short scannable parts for «وضعك: …». */
export function describeSituation(s: ApplicantSituation): string[] {
  const parts: string[] = [];
  if (s.nationality === "saudi") parts.push("سعودي");
  if (s.nationality === "resident") parts.push("مقيم");
  if (s.employer) parts.push(EMPLOYER_TYPE_LABELS[s.employer]);
  if (s.canTransferSalary === true) parts.push("أستطيع تحويل راتبي");
  if (s.canTransferSalary === false) parts.push("لا أستطيع تحويل راتبي");
  if (s.monthlySalary != null && s.monthlySalary > 0) parts.push(`راتب ${Math.round(s.monthlySalary).toLocaleString("en-US")} ريال`);
  return parts;
}

/** «أخفينا N بطاقة لا تنطبق شروطها عليك» */
export function hiddenLine(count: number): string {
  return `أخفينا ${countAr(count, COUNT.card)} لا تنطبق شروطها عليك`;
}

function read(): StoredSituation | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    return s && validSituation(s.situation) && typeof s.updatedAt === "string" && Number.isFinite(Date.parse(s.updatedAt)) && ["local", "account"].includes(s.origin) ? s : null;
  } catch { return null; }
}

let state: StoredSituation | null = typeof window === "undefined" ? null : read();
let syncing = false;
let syncError: string | null = null as string | null;
let snapshot: { record: StoredSituation | null; isSyncing: boolean; syncError: string | null } = { record: state, isSyncing: syncing, syncError };
const listeners = new Set<() => void>();
function emit() {
  snapshot = { record: state, isSyncing: syncing, syncError };
  listeners.forEach((fn) => fn());
}

export const situationStore = {
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getSnapshot: () => snapshot,
  set(record: StoredSituation | null) {
    state = record;
    try {
      if (record) localStorage.setItem(KEY, JSON.stringify(record));
      else localStorage.removeItem(KEY);
      syncError = null;
    } catch { syncError = "تعذر الحفظ على الجهاز. يبقى وضعك لهذه الجلسة فقط."; }
    emit();
  },
  sync(isSyncing: boolean, error: string | null = null) { syncing = isSyncing; syncError = error; emit(); },
};

if (typeof window !== "undefined") window.addEventListener("storage", (e) => {
  if (e.key === KEY || e.key === null) { state = read(); emit(); }
});
