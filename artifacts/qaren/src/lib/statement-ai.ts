import { DAILY_CATS, type DailyCat } from "./daily";
import type { Verdict } from "./statement";

/**
 * A second opinion on a statement's shop names («ريال+ يحلّل كشفك», 28 Nov 2026, the owner: «ندرب AI إنه يحلل
 * البيانات هذه»). The file is read in his browser and stays there. Of all it holds, only this leaves: the names of
 * the shops we could not place ourselves. No amount, no date, no balance, no account or card number, and never a
 * transfer's text (it may name a person); lib/statement.ts chooses the names (namesToAsk) and does every sum.
 *
 * The server asks the language model and answers with a kind of spending for each name, and whether the company
 * sells a subscription or sends a bill (artifacts/api-server/src/lib/advisor/statement.ts). It keeps nothing.
 * When the model is off or slow, the answer is empty and the reading goes on with our own rules.
 */

/** A name as it leaves: no run of digits (a branch, a terminal, part of a card), no marks but the few a shop's name uses. */
export const safeName = (name: string): string =>
  name
    .replace(/\d{4,}/g, " ")
    .replace(/[^\p{L}\p{N}\s.&'’/+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);

const BATCH = 40;
/** The whole second opinion may take this long; past it the reading goes on without what has not arrived. */
const PATIENCE_MS = 22_000;

const isCat = (v: unknown): v is DailyCat => DAILY_CATS.some((c) => c.key === v);
const KINDS = ["sub", "bill", "rent", "loan", "none"] as const;
const isKind = (v: unknown): v is NonNullable<Verdict["kind"]> => (KINDS as readonly string[]).includes(v as string);

/** Whether the language model is connected on this address at all: with it off, nothing is sent and the page does not say it is. */
export async function aiOn(): Promise<boolean> {
  // 23 Dec 2026: off. Statements are no longer read on the site, and the privacy page says that nothing he types
  // reaches our server; a device that still holds an old statement must not send its shop names either.
  return false;
}

/** The verdicts by the names' keys. Whatever fails (the network, a batch, a row) is simply missing from the answer. */
export async function secondOpinion(names: { key: string; name: string }[]): Promise<Record<string, Verdict>> {
  const out: Record<string, Verdict> = {};
  const list = names.map((n) => ({ key: n.key, name: safeName(n.name) })).filter((n) => n.name.length >= 2);
  if (list.length === 0) return out;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PATIENCE_MS);
  const batches: { key: string; name: string }[][] = [];
  for (let i = 0; i < list.length; i += BATCH) batches.push(list.slice(i, i + BATCH));
  try {
    await Promise.all(
      batches.map(async (batch) => {
        try {
          const res = await fetch("/api/advisor/statement", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ names: batch.map((b) => b.name) }), signal: stop.signal });
          if (!res.ok) return;
          const body = (await res.json()) as { items?: unknown };
          if (!Array.isArray(body.items)) return;
          for (const raw of body.items) {
            const it = raw as { i?: unknown; cat?: unknown; kind?: unknown; label?: unknown };
            const at = typeof it.i === "number" ? batch[it.i] : undefined;
            if (!at || !isCat(it.cat)) continue;
            out[at.key] = { cat: it.cat, ...(isKind(it.kind) ? { kind: it.kind } : {}), ...(typeof it.label === "string" && it.label.length >= 2 && it.label.length <= 30 ? { label: it.label } : {}) };
          }
        } catch {
          // This batch's names stay as our own rules left them.
        }
      }),
    );
  } finally {
    clearTimeout(timer);
  }
  return out;
}
