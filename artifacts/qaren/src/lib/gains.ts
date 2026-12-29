/**
 * «رجع لك» (29 Dec 2026, the owner): what he has already got back, a year, from the steps he said he took.
 *
 * Two kinds of step are kept on his device as he takes them: the suggested cards he said he took (one record, the
 * latest, with the cards he held before so it can be undone), and each commitment he said he moved to a cheaper
 * plan (the row he left keeps the saving it was counted at that day). The figures are the estimates the page showed
 * when he pressed the button; nothing here is measured from his bank.
 */
export interface CardSwitch {
  /** The day he said he took them. */
  on: string;
  /** Riyals a year the suggestion left him over his own cards, as the page showed it that day. */
  year: number;
  /** The cards he held before, so «تراجع» can put them back. */
  from: string[];
  to: string[];
}

export interface SwitchedSub {
  id: string;
  name: string;
  status?: string;
  notes?: string;
  saved_year?: number;
  switched_on?: string;
  switched_to?: string;
}

export interface Gain {
  key: string;
  kind: "cards" | "sub";
  titleAr: string;
  year: number;
  on: string | null;
}

const whole = (value: unknown): number => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 && n <= 9_999_999 ? n : 0;
};
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value);

/** What is kept of the cards he took, read back: null unless it is a record the page can use. */
export function cleanCardSwitch(raw: unknown): CardSwitch | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const year = whole(r.year);
  const slugs = (value: unknown) => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string" && one.length > 0) : []);
  const to = slugs(r.to);
  if (!year || !isDay(r.on) || to.length === 0) return null;
  return { on: r.on.slice(0, 10), year, from: slugs(r.from), to };
}

/** The saving a commitment he moved was counted at: the figure kept with it, or the one its note carries. */
export function savedOf(sub: SwitchedSub): number {
  if (sub.status !== "switched") return 0;
  const kept = whole(sub.saved_year);
  if (kept) return kept;
  const noted = /توفير\s+([\d.]+)\s*ر\.س بالسنة/.exec(sub.notes ?? "");
  return noted ? whole(noted[1]) : 0;
}

/** Every step he took, the biggest first, and what they come to in a year. */
export function gainsOf(cardSwitch: unknown, subs: SwitchedSub[] = []): { rows: Gain[]; year: number } {
  const rows: Gain[] = [];
  const cards = cleanCardSwitch(cardSwitch);
  if (cards) rows.push({ key: "cards", kind: "cards", titleAr: cards.to.length === 1 ? "أخذت البطاقة المقترحة" : "أخذت البطاقات المقترحة", year: cards.year, on: cards.on });
  for (const sub of subs) {
    const year = savedOf(sub);
    if (!year) continue;
    rows.push({ key: `sub:${sub.id}`, kind: "sub", titleAr: sub.switched_to ? `${sub.name} ← ${sub.switched_to}` : `بدّلت ${sub.name}`, year, on: isDay(sub.switched_on) ? sub.switched_on.slice(0, 10) : null });
  }
  rows.sort((a, b) => b.year - a.year);
  return { rows, year: rows.reduce((sum, row) => sum + row.year, 0) };
}
