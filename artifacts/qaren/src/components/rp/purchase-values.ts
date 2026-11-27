import { useEffect, useMemo, useState } from "react";
import type { DailyTx } from "@/lib/daily";

/** What the engine says of one purchase (api-server/src/routes/purchase-values.ts). */
export interface PurchaseValue {
  id: string;
  paid: { cardId: number; sar: number | null; approx: boolean } | null;
  best: { cardId: number; sar: number | null; approx: boolean } | null;
  lostSar: number | null;
}

/**
 * «الريال الضائع» for a list of purchases: the engine values each on his own cards. Only amounts, kinds of spending and
 * card ids are sent; nothing is asked with fewer than two cards, where there is nothing to compare.
 */
export function useValues(txs: DailyTx[], ids: number[]): Record<string, PurchaseValue> {
  const [values, setValues] = useState<Record<string, PurchaseValue>>({});
  const asked = useMemo(() => txs.filter((t) => t.amount > 0 && t.cardId != null && ids.includes(t.cardId)).map((t) => ({ id: t.id, amount: t.amount, category: t.cat, paid: t.cardId as number })), [txs, ids]);
  const askedKey = JSON.stringify(asked);
  useEffect(() => {
    if (asked.length === 0 || ids.length < 2) {
      setValues({});
      return;
    }
    let alive = true;
    fetch("/api/purchase-values", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mine: ids.slice(0, 12), items: asked.slice(0, 300) }) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { results?: PurchaseValue[] }) => alive && setValues(Object.fromEntries((d.results ?? []).map((v) => [v.id, v]))))
      .catch(() => alive && setValues({}));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedKey]);
  return values;
}

export const lostOf = (txs: DailyTx[], values: Record<string, PurchaseValue>): { total: number; valued: number } => ({
  total: Math.round(txs.reduce((s, t) => s + (values[t.id]?.lostSar ?? 0), 0) * 10) / 10,
  valued: txs.filter((t) => values[t.id]?.lostSar != null).length,
});

