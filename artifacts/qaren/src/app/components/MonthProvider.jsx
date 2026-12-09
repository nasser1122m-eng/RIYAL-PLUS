// Adapted for ريال+: the rows come from statements, so a visit opens on the latest month that has rows (the
// calendar month is often still empty), unless he picked a month himself.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@/app/shim/start";
import { monthKey } from "@/app/lib/format";
import { listMonths } from "@/app/lib/server-fns";

const STORAGE_KEY = "rial_selected_month";
const MonthContext = createContext(null);

/** Holds the statement month every page reads: imported months plus the live calendar month. */
export function MonthProvider({ children }) {
  const loadMonths = useServerFn(listMonths);
  const fnRef = useRef(loadMonths);
  fnRef.current = loadMonths;

  const [month, setMonthState] = useState(() => monthKey());
  const [months, setMonths] = useState([]);

  const picked = useRef(false);

  const refreshMonths = useCallback(async () => {
    try {
      const result = await fnRef.current();
      const list = result?.months ?? [];
      setMonths(list);
      setMonthState((current) => {
        const filled = list.filter((row) => row.count > 0).map((row) => row.month).sort();
        if (!filled.length || filled.includes(current)) return current;
        // A month he chose stays, unless its rows are gone (a statement was removed).
        if (picked.current && current === monthKey()) return current;
        return filled[filled.length - 1];
      });
    } catch {
      /* the selector falls back to the calendar month */
    }
  }, []);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored && /^\d{4}-\d{2}$/.test(stored)) {
        setMonthState(stored);
        picked.current = true;
      }
    } catch {
      /* storage can be blocked */
    }
    refreshMonths();
  }, [refreshMonths]);

  const setMonth = useCallback((value) => {
    if (!value) return;
    picked.current = true;
    setMonthState(value);
    try {
      window.localStorage.setItem(STORAGE_KEY, value);
    } catch {
      /* storage can be blocked */
    }
  }, []);

  const value = useMemo(
    () => ({ month, setMonth, months, refreshMonths }),
    [month, setMonth, months, refreshMonths],
  );

  return <MonthContext.Provider value={value}>{children}</MonthContext.Provider>;
}

export function useMonth() {
  return useContext(MonthContext) ?? { month: monthKey(), setMonth: () => {}, months: [], refreshMonths: () => {} };
}