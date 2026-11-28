import { blank, type Commitment } from "./commitments";
import type { RecurKind, Recurring } from "./statement";
import { nextDue } from "./subs-catalog";

/**
 * From a statement's repeating payments to «التزاماتي» (28 Nov 2026, the owner: «يكتشف التزاماته… ويحطها على طول
 * عنده في التزاماتي»). What is kept is what «التزاماتي» keeps of anything he types: a name, an amount, how often,
 * and the next date. Never a row's own text when it is a transfer (it may name a person), and never an account.
 */
export const RECUR_AR: Record<RecurKind, string> = { sub: "اشتراك", bill: "فاتورة", rent: "إيجار", loan: "قسط" };

/** A commitment's name: the company as people know it; for a rent, an instalment or a transfer, what it is. */
export function commitName(r: Recurring): string {
  if (r.kind === "rent") return "الإيجار";
  if (r.person) return RECUR_AR[r.kind];
  const name = (r.label ?? r.name).trim();
  if (r.kind !== "loan") return name;
  // «INSTALLMENT TABBY» → «قسط: TABBY»: the row's own word for an instalment is not part of the company's name.
  const company = name
    .replace(/\b(?:installments?|instalments?)\b|أقساط|اقساط|قسط|تقسيط/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s:،-]+|[\s:،-]+$/g, "");
  return company.length >= 2 ? `قسط: ${company}` : "قسط";
}

/**
 * The ticked rows as commitments. One he already follows (the same name for about the same amount) is not added
 * again; two different ones that would carry one name are told apart by a number.
 */
export function commitmentsFrom(rows: Recurring[], have: Commitment[], today: string): Commitment[] {
  const names = new Set(have.map((c) => c.name));
  const out: Commitment[] = [];
  for (const r of rows) {
    const base = commitName(r);
    const same = (c: Commitment) => (c.name === base || c.name.startsWith(`${base} `)) && Math.abs(c.amount - r.amount) <= r.amount * 0.05;
    if (have.some(same) || out.some(same)) continue;
    let name = base;
    for (let n = 2; names.has(name) && n < 20; n++) name = `${base} ${n}`;
    names.add(name);
    out.push(blank({ name: name.slice(0, 60), amount: r.amount, every: r.every, next: nextDue(Math.min(28, Math.max(1, r.day)), today), ...(r.kind === "rent" ? { ref: { type: "bill" as const, bill: "rent" } } : {}) }));
  }
  return out;
}
