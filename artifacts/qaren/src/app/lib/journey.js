// The start journey (23 Dec 2026, the owner's order): his name, what he spends a month (typed, or read from a
// statement on the device), the cards he holds, his commitments, then one figure: what he can save a year from
// both, and the way to the details. This file holds what the journey works out and the anonymous counter.
import { RATE_KEYS } from "@/app/lib/card-advisor.server";
import { groupAlternatives, savingsRows, savingsSplit } from "@/app/lib/subscription-metrics";
import { trackCount } from "@/app/lib/track";

/** The steps, in order. */
export const STEPS = ["name", "spend", "cards", "subs", "total"];

/** What opening the details is priced at, in riyals. The payment is not open yet: the button counts presses. */
export const PRICE = 15;

/**
 * The price, and the golden guarantee under it, are put only to someone whose saving is at least double the
 * price: 30 riyals a month, the owner's rule of 29 Nov 2026 for the same 15 riyals. Below that the details open
 * with no price asked: a guarantee of saving has no place beside a saving smaller than what is paid.
 */
export const OFFER_FROM_YEAR = PRICE * 2 * 12;

/** Where he is in the journey, from what is kept on the device. */
export const journeyOf = (user) => (user?.journey && typeof user.journey === "object" ? user.journey : {});

/**
 * What a statement says he spends a month on each kind: purchases only (a transfer or a repayment is not money
 * a card pays back on), averaged over the days the statement covers. Nothing of the rows is kept.
 */
export function monthlyFromStatement(read) {
  const rows = (read?.rows ?? []).filter((row) => !row.move && row.type !== "income" && Number(row.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(row.date || "")));
  if (!rows.length) return null;
  const dates = rows.map((row) => row.date).sort();
  const days = Math.max(28, Math.round((Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 86400000) + 1);
  const months = days / 30.44;
  const sums = {};
  for (const row of rows) {
    const key = RATE_KEYS.includes(row.category) ? row.category : "other";
    sums[key] = (sums[key] || 0) + Number(row.amount);
  }
  return { monthly: Object.fromEntries(RATE_KEYS.map((key) => [key, Math.round((sums[key] || 0) / months)])), days, count: rows.length };
}

/**
 * The one figure: what he can save a year with nothing given up.
 * From cards: what the suggested cashback cards leave him a month over what his own leave him (his own count as
 * nothing when he holds none, or when theirs cannot be counted in riyals), times twelve.
 * From commitments: for each, the cheaper published plan that leaves him what he has, a year.
 * 29 Dec 2026, the owner: a suggestion that costs him something (a smaller plan, another gym) is shown apart and
 * stays out of the big figure. `moreYear` is what those would add; the price is still put on the two together, as
 * it was before the figure was split.
 *
 * 2 Jan 2027, the owner, with a picture of the commitments page («تقدر توفّر 0 ر.س» over three plans that save
 * 3,127 a year between them): «the amount that he can save at the top is 0 and if you look bellow there so many
 * potesnial in saving, fix it and also at the home screen». The figure the pages lead with is now everything he can
 * save (`wholeYear`): his cards, the plans that leave him what he has, and the biggest saving of each commitment
 * that asks him to accept a difference. It is worded «لغاية», and the part that costs him nothing (`year`) is said
 * beside it wherever the two differ. No saving is counted twice: a commitment adds its biggest option, once.
 */
export function totalsOf(page, subs = [], alternatives = []) {
  const best = page?.hasSpend ? page.best?.cashback : null;
  const suggested = Math.max(0, Number(best?.net || 0));
  const own = best?.counted ? Math.max(0, Number(best.mine || 0)) : 0;
  const cardsYear = Math.round(Math.max(0, suggested - own) * 12);
  const active = subs.filter((sub) => sub.status === "active" || sub.status === "snoozed");
  const rows = savingsRows(active, groupAlternatives(alternatives));
  const split = savingsSplit(rows);
  const subsYear = Math.round(split.sure);
  const moreYear = Math.round(split.more);
  const sure = rows.filter((row) => row.sure);
  // The biggest single saving of a commitment, whichever kind it is (the rows come the biggest first).
  const top = rows[0] ? { name: rows[0].sub.name, year: Math.round(Number(rows[0].best.savings_per_year || 0)) } : null;
  const wholeYear = cardsYear + subsYear + moreYear;
  return {
    // Everything he can save a year, and the same by the month: the figure the pages lead with.
    wholeYear,
    wholeMonth: Math.floor(wholeYear / 12),
    // From his commitments, of that figure.
    subsWhole: subsYear + moreYear,
    // The part of it that asks nothing of him.
    year: cardsYear + subsYear,
    moreYear,
    // Whether the price is put to him (see OFFER_FROM_YEAR).
    offer: cardsYear + subsYear + moreYear >= OFFER_FROM_YEAR,
    month: Math.floor((cardsYear + subsYear) / 12),
    cardsYear,
    subsYear,
    // The biggest single saving, said for free: from his cards, or one commitment by its name.
    lead: cardsYear > 0 && cardsYear >= (top?.year ?? 0) ? { kind: "cards", year: cardsYear } : top ? { kind: "sub", name: top.name, year: top.year } : null,
    cardsCount: best?.cards?.length ?? 0,
    subsCount: sure.length,
    moreCount: rows.filter((row) => !row.sure || row.more > 0).length,
    ownUncounted: Boolean(best) && !best.counted && (page?.walletSlugs?.length ?? 0) > 0,
    rows,
  };
}

/* ------------------------------------------------------------------ */
/* The anonymous counter                                                */
/* ------------------------------------------------------------------ */

const VISITOR_KEY = "rp5.visitor";
const TEAM_KEY = "riyalplus.team";

function visitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
      id = globalThis.crypto?.randomUUID?.() ?? `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/** The team's own browsers (opened once with ?team=1) are marked, so their tries are left out of the counts. */
export function isTeam() {
  try {
    if (new URLSearchParams(window.location.search).get("team") === "1") localStorage.setItem(TEAM_KEY, "1");
    return localStorage.getItem(TEAM_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Counts a step of the journey or a press on the button: the event's name, a random id made in this browser, and
 * the step's name. Never his name, a figure, a card or a commitment. The page never waits on it.
 */
export function count(name, data = {}) {
  // The same step or press, by name alone, for the visits counter's dashboard (lib/track.js). The team's mark is
  // read first, so a browser opened with ?team=1 is left out from its first count on.
  isTeam();
  trackCount(name, data);
  try {
    const visitor = visitorId();
    if (!visitor) return;
    const body = JSON.stringify({ name, visitor, page: window.location.pathname, data, team: isTeam() });
    if (navigator.sendBeacon?.("/api/events", body)) return;
    fetch("/api/events", { method: "POST", body, headers: { "Content-Type": "text/plain" }, keepalive: true }).catch(() => {});
  } catch {
    /* a count that cannot be sent is dropped */
  }
}
