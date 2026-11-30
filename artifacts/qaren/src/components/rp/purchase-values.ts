import { useEffect, useMemo, useState } from "react";
import type { DailyTx } from "@/lib/daily";
import { askFor } from "@/lib/purchase-ask";

/** What the engine says of one purchase (api-server/src/routes/purchase-values.ts). */
export interface PurchaseValue {
  id: string;
  paid: { cardId: number; sar: number | null; approx: boolean } | null;
  best: { cardId: number; sar: number | null; approx: boolean } | null;
  lostSar: number | null;
}

/**
 * «الريال الضائع» for a list of purchases: the engine values each on his own cards. Only amounts, kinds of spending,
 * card ids and the number of each purchase's month are sent: no shop and no date.
 */
export function useValues(txs: DailyTx[], ids: number[], startDay: number): Record<string, PurchaseValue> {
  const [values, setValues] = useState<Record<string, PurchaseValue>>({});
  const { parts, quiet } = useMemo(() => askFor(txs, ids, startDay), [txs, ids, startDay]);
  const askedKey = JSON.stringify(parts);
  useEffect(() => {
    if (parts.length === 0) {
      setValues({});
      return;
    }
    let alive = true;
    (async () => {
      const out: Record<string, PurchaseValue> = {};
      for (const items of parts) {
        const r = await fetch("/api/purchase-values", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mine: ids.slice(0, 12), items }) });
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as { results?: PurchaseValue[] };
        for (const v of d.results ?? []) if (!quiet.has(v.id)) out[v.id] = v;
      }
      return out;
    })()
      .then((out) => alive && setValues(out))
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

