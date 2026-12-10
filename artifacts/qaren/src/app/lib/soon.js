// ريال+: the sections that are shown but not opened yet, while the site is tried on its two engines
// (cards and cheaper plans). To open one again, take its line out of SOON: nothing else changes.
//
// 10 Dec 2026, the owner's word for the trial: the engine and the transactions pages are hidden altogether
// (out of the menu, their addresses answer «not found»); budgets is open again. Their code stays.
// To bring one back, take it out of HIDDEN; to show one as «قريباً», give it a line in SOON.
export const SOON = {};

export const HIDDEN = ["/engine", "/transactions"];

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
