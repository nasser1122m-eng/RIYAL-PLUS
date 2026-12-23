// ريال+: the browser's Back and the path a visitor took, for the things that are not pages of their own.
// 23 Dec 2026, the walk through the site as a visitor: Back left the start journey for the front page from any
// step, and left the page altogether while a sheet was open; a page opened from a link at the bottom of another
// opened scrolled down; and the legal pages led back to the front page even for someone who came from the app.

/** What the browser's history holds for the entry it is on, as a plain object (the router keeps null there). */
export const entryState = () => {
  try {
    const state = window.history.state;
    return state && typeof state === "object" ? state : {};
  } catch {
    return {};
  }
};

/** Adds an entry to the browser's history at the same address, carrying `mark` beside what the entry held. */
export const pushMark = (mark) => {
  try {
    window.history.pushState({ ...entryState(), ...mark }, "");
    return true;
  } catch {
    return false;
  }
};

// The addresses opened in this visit, in order. In memory only: nothing of it is kept or sent.
const trail = [];
/** Notes the address the visitor is on now. */
export const noteMove = (path) => {
  if (trail[trail.length - 1] !== path) trail.push(path);
};
/**
 * Whether he reached this page from another page of the site, in this visit. A page asks while it is being drawn,
 * before its own address is noted, so the last address noted is weighed against the one the browser is on.
 */
export const cameFromInside = () => {
  if (trail.length > 1) return true;
  try {
    return trail.length === 1 && trail[0] !== window.location.pathname;
  } catch {
    return false;
  }
};
