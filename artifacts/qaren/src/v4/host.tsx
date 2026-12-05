import { useSyncExternalStore } from "react";
import DailyPage, { type DailyActions } from "@/pages/daily";

/**
 * 6 Dec 2026 (Renad: «انقل الوظائف للصفحات الجديدة»): what a visitor does (add a purchase, set the budget, change a
 * purchase, prove an invoice) opens over the new page he is on. The windows are the older page's own, with all they
 * know (pages/daily.tsx DailyHost): one copy of them is kept under every new page (V4App), and any button calls it
 * through `v4Do`. Each save moves `useSaved` on, so a page reads again what it shows.
 */
let version = 0;
const heard = new Set<() => void>();
const api: { current: DailyActions | null } = { current: null };
const saved = () => { version += 1; heard.forEach((f) => f()); };

export const v4Do = (what: keyof DailyActions) => () => { const a = api.current; if (a && what !== "edit") a[what](); };
export const v4Edit = (t: Parameters<DailyActions["edit"]>[0]) => api.current?.edit(t);
export const useSaved = () => useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, () => version);

export function V4Host() {
  return <DailyPage host={{ api, onChange: saved }} />;
}
