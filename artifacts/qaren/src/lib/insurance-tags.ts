import type { InsurancePlan } from "@workspace/api-client-react";

/**
 * Short, scannable coverage tags for the insurance box. Every tag is a trimmed
 * copy of one `coverageAr` line — nothing is added or reworded. The full lines
 * stay in the details panel and on the plan page.
 */

/** Longest tag before it is cut at a word boundary (roughly 4 Arabic words). */
const MAX_TAG_CHARS = 28;

/**
 * Lines that only hold with a condition («بإضافة اختيارية», «برسوم إضافية»). Cutting them
 * short would drop the condition and over-promise, so they never become tags.
 */
const CONDITIONAL = /اختياري|بإضافة|برسوم|رسوم إضافية|إضافة مدفوعة|بشرط|حسب الفئة/;

/** Short words that read as broken when left dangling at the end of a cut phrase. */
const DANGLING = new Set(["على", "في", "من", "إلى", "الى", "عن", "مع", "حتى", "عند", "ولو", "أو", "و", "ل", "بـ", "لـ", "دون", "بدون", "تجاه", "داخل", "خارج"]);

export type InsuranceTag = { text: string; full: string; trimmed: boolean };

/** Trim one coverage line to a tag: first clause, then a word-boundary cut with «…». */
export function shortCoverTag(line: string): InsuranceTag {
  const full = line.trim();
  // First clause only: stop at a comma, bracket, dash or colon — but never inside a number like «20,000».
  const clause = full.split(/[،؛;(:]|,(?!\d)| — | – | - /)[0]!.trim() || full;
  if (clause.length <= MAX_TAG_CHARS) return { text: clause, full, trimmed: clause !== full };
  const words = clause.split(/\s+/);
  const kept: string[] = [];
  for (const w of words) {
    if ([...kept, w].join(" ").length > MAX_TAG_CHARS) break;
    kept.push(w);
  }
  // Never end on a connector or a bare number: «حتى 10…» would hide the unit and mislead.
  const loose = (w: string) => DANGLING.has(w) || /^[\d.,٠-٩]+$/.test(w);
  while (kept.length > 1 && loose(kept[kept.length - 1]!)) kept.pop();
  // A single very long word: keep it whole rather than cut a word in half.
  if (!kept.length) return { text: clause, full, trimmed: clause !== full };
  return { text: `${kept.join(" ")}…`, full, trimmed: true };
}

/**
 * Two or three tags for one plan. When the other plans of the same type are
 * passed, lines that set this plan apart (not shared by every peer) come first,
 * so the tags say what is different, not what every policy has.
 */
export function insuranceTags(
  plan: Pick<InsurancePlan, "id" | "type" | "coverageAr">,
  peers?: readonly Pick<InsurancePlan, "id" | "type" | "coverageAr">[],
  max = 3,
): InsuranceTag[] {
  const lines = plan.coverageAr.filter((c) => c.trim() && !CONDITIONAL.test(c));
  const sameType = (peers ?? []).filter((p) => p.type === plan.type && p.id !== plan.id);
  const sharedByAll = (line: string) => sameType.length > 0 && sameType.every((p) => p.coverageAr.includes(line));
  const ordered = sameType.length ? [...lines.filter((l) => !sharedByAll(l)), ...lines.filter(sharedByAll)] : lines;
  const seen = new Set<string>();
  const tags: InsuranceTag[] = [];
  for (const line of ordered) {
    const tag = shortCoverTag(line);
    if (seen.has(tag.text)) continue;
    seen.add(tag.text);
    tags.push(tag);
    if (tags.length >= max) break;
  }
  return tags;
}
