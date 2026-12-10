// ريال+: the sections that are shown but not opened yet, while the site is tried on its two engines
// (cards and cheaper plans). To open one again, take its line out of SOON: nothing else changes.
//
// 10 Dec 2026, the owner's word for the trial: «قسمين لا ثالث لهما». Only the cards adviser and subscriptions
// are in the menu. The engine, transactions and budgets pages are hidden altogether (their addresses answer
// «not found»), and the app opens on the cards adviser instead of the overview. Nothing is deleted.
// The page of his statements and data stays reachable from the round button at the top: it is where a
// statement is uploaded and removed, not a section.
// To bring a page back: take it out of HIDDEN (and out of OFF_MENU / set HOME back to "/").
export const SOON = {};

export const HIDDEN = ["/engine", "/transactions", "/budgets"];

/** Pages that still open but are not in the menu. */
export const OFF_MENU = ["/", "/accounts"];

/** Where the app opens, and where its mark leads. */
export const HOME = "/cards";

export const isHidden = (path) => HIDDEN.some((key) => path === key || path.startsWith(`${key}/`));

export const isSoon = (path) => Object.keys(SOON).some((key) => path === key || path.startsWith(`${key}/`));

const KEY = "rp5.wants";

/** The sections he said he cares about; kept on his device only. */
export function wants() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function want(path) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...wants(), path])]));
  } catch {
    // a device that keeps nothing: the tap is still thanked
  }
}

// «خذ نظرة»: he may open a section that is not finished, knowing it is not. Kept for the visit only.
const PEEK = "rp5.peek";
const listeners = new Set();
let peeked = null;

function readPeeked() {
  if (peeked) return peeked;
  try {
    const list = JSON.parse(sessionStorage.getItem(PEEK) || "[]");
    peeked = Array.isArray(list) ? list : [];
  } catch {
    peeked = [];
  }
  return peeked;
}

export const peekedNow = () => readPeeked();

export function peek(path) {
  peeked = [...new Set([...readPeeked(), path])];
  try {
    sessionStorage.setItem(PEEK, JSON.stringify(peeked));
  } catch {
    // kept in memory for this visit
  }
  listeners.forEach((tell) => tell());
}

export function onPeek(tell) {
  listeners.add(tell);
  return () => listeners.delete(tell);
}
