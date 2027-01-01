// What a visitor did, by name, for the visits counter (Umami). 28 Dec 2026, the owner («umami working whats left
// in it?», then «ابنِ»): the counter saw the pages only. The five steps of the start are one address, so it could
// not say where people stop, nor who pressed the price or the sign-up. These names make the journey readable as a
// funnel in the same dashboard as the visits.
//
// Only a name leaves the browser here: never his name, a figure, a card, a commitment or anything he typed.
// The counter's script is put in the page by the server, and only on the site's own domain. Where it is not there
// (another host, a blocked script) nothing is sent and nothing breaks. The team's own browsers (opened once with
// ?team=1, see lib/journey.js) send nothing, as with the site's own counter.

/** The steps of the start, numbered so the dashboard lists them in the journey's order. Counted when a step is reached. */
export const STEP_EVENTS = {
  name: "1 بدأ الرحلة",
  spend: "2 وصل الصرف",
  cards: "3 وصل البطاقات",
  subs: "4 وصل الالتزامات",
  total: "5 شاف النتيجة",
};

/** What the site's own counter already counts (lib/journey.js, `count`), under the name the dashboard shows. */
export const COUNTER_EVENTS = {
  // 29 Dec 2026, the owner reading the dashboard: «someone clicked 7 15, what is that». The price in the name stood
  // beside the step's number. A name carries one number only: its place in the journey.
  plus_offer_seen: "6 انعرض عليه السعر",
  plus_offer_tap: "7 ضغط زر الدفع",
  statement_ok: "كشف حساب انقرأ",
  statement_failed: "كشف حساب ما انقرأ",
};

/** Presses worth a count, by the control's `data-testid`. One name for the same intent wherever its button sits. */
export const PRESS_EVENTS = {
  "open-result": "فتح تفاصيل النتيجة",
  "keep-result": "ضغط سجّل",
  "keep-sign-up": "ضغط سجّل",
  "device-sign-up": "ضغط سجّل",
  "account-sign-up": "ضغط سجّل",
  "landing-sign-in": "ضغط ادخل",
  "journey-sign-in": "ضغط ادخل",
  "device-sign-in": "ضغط ادخل",
  "account-sign-in": "ضغط ادخل",
  "card-link": "ضغط رابط بنك",
  "alt-link": "ضغط رابط شركة",
  how: "فتح البدائل الأرخص",
  // 1 Jan 2027: what a visitor asks of the cards suggestion, so the dashboard says whether these are used.
  "want-banks": "فتح اختيار البنوك",
  "banks-save": "طبّق اختيار البنوك",
  "swap-open": "فتح بدائل بطاقة",
  "swap-row": "بدّل بطاقة",
  "swap-alone": "بدّل بطاقة",
  "skip-back": "رجّع بطاقة مستبعدة",
};

/** An account took this browser: made just now on the sign-up page, or entered. */
export const MEMBER_EVENTS = { up: "سجّل حساب جديد", in: "دخل حسابه" };

const TEAM_KEY = "riyalplus.team"; // the same mark lib/journey.js sets

const team = () => {
  try {
    return localStorage.getItem(TEAM_KEY) === "1";
  } catch {
    return false;
  }
};

// The counter's script is the last one in the page's head, after the site's own. On a full load of the start, the
// first step is drawn before that script has run, and its name had nowhere to go (measured on the live site,
// 28 Dec 2026: «1 بدأ الرحلة» was not sent on a direct load, «2 وصل الصرف» was). So a name that comes too early
// is held, in order, for up to ten seconds, and sent when the counter is there. If it never comes, it is dropped.
const HOLD_FOR = 10000;
const LOOK_EVERY = 250;
const held = [];
let looking = null;

const ready = () => typeof window.umami?.track === "function";
const send = (name) => {
  try {
    window.umami.track(name);
  } catch {
    /* a count that cannot be sent is dropped */
  }
};
const look = () => {
  if (looking) return;
  let waited = 0;
  looking = setInterval(() => {
    waited += LOOK_EVERY;
    if (ready()) while (held.length) send(held.shift());
    if (!held.length || waited >= HOLD_FOR) {
      held.length = 0;
      clearInterval(looking);
      looking = null;
    }
  }, LOOK_EVERY);
};

/** Sends one name to the visits counter, if it is on this page. Never throws, never makes the page wait. */
export function track(name) {
  try {
    if (!name || typeof window === "undefined" || team()) return;
    const text = String(name).slice(0, 50);
    // Nothing held: straight to the counter. Something held: behind it, so the order of the journey is kept.
    if (ready() && !held.length) return send(text);
    if (held.length < 20) held.push(text);
    look();
  } catch {
    /* a count that cannot be sent is dropped */
  }
}

/** The site's own count, passed on by its name: a step of the start, or one of COUNTER_EVENTS. */
export function trackCount(name, data = {}) {
  track(name === "journey_step" ? STEP_EVENTS[data?.step] : COUNTER_EVENTS[name]);
}

// The sign page he was on last, so the account that follows is named as made («up») or entered («in»).
let signPage = null;
export const noteSignPage = (path) => {
  const kind = /^\/sign-up(\/|$)/i.test(path) ? "up" : /^\/sign-in(\/|$)/i.test(path) ? "in" : null;
  if (kind) signPage = kind;
};
/** Counted once, when an account takes this browser. */
export function trackMember() {
  track(MEMBER_EVENTS[signPage === "up" ? "up" : "in"]);
  signPage = null;
}

/** Counts the presses in PRESS_EVENTS, wherever their controls are drawn. Returns the way to stop. */
export function watchPresses() {
  if (typeof document === "undefined") return () => {};
  const onClick = (event) => {
    try {
      for (let el = event.target; el && el !== document; el = el.parentElement) {
        const name = PRESS_EVENTS[el.getAttribute?.("data-testid")];
        if (name) return track(name);
      }
    } catch {
      /* a count never stands in the way of the press */
    }
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}
