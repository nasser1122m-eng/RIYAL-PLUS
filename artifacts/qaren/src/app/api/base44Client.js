// The app's data, kept on the visitor's own device.
//
// The pages were designed against a hosted database. Here the same calls (list, filter, create, update…)
// read and write this browser's storage instead, so a bank statement and everything worked out from it
// never leave the phone. The only thing fetched from the site's server is the public card catalogue.
//
// 24 Dec 2026, the owner: «ابي اي احد يفتح يرجع من جديد اذا ما سجل», and, asked where a registered visitor's data
// is kept: «في جهازه فقط». So there are two keepers, both on the device and neither on our server:
//   a guest    his data lasts for his visit: a quarter of an hour away from the page ends it (see below)
//   a member   his data lives in the device's lasting storage, under his own account's id, so another
//              account on the same device, or a guest, never sees it
const PREFIX = "rp5.";
const LOCAL = ["Alternative", "BankAccount", "Budget", "Card", "CashbackClaim", "Partner", "Statement", "Subscription", "Transaction"];
/** The device's note of which member's data to show when the page opens, before the sign-in service has answered. */
const KEEPER_KEY = "rp5.keeper";
const memberPrefix = (id) => `rp5m.${id}.`;

const lasting = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
const visit = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

const keysOf = (store, start) => {
  const keys = [];
  if (!store) return keys;
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key && key.startsWith(start)) keys.push(key);
  }
  return keys;
};

const cleanId = (id) => (typeof id === "string" && /^[A-Za-z0-9_-]{4,80}$/.test(id) ? id : null);
let keeper = null; // a member's id, or null for a guest
try {
  keeper = cleanId(lasting()?.getItem(KEEPER_KEY));
} catch {
  keeper = null;
}

// Until this day every visitor's data was kept in the lasting storage under «rp5.». That is a guest's data now,
// and a guest's is not kept: it is removed from the device once, so nothing is left behind unseen.
try {
  const store = lasting();
  if (store) {
    const old = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key === "rial_selected_month" || (key && key.startsWith(PREFIX) && (key === PREFIX + "me" || LOCAL.includes(key.slice(PREFIX.length))))) old.push(key);
    }
    for (const key of old) store.removeItem(key);
  }
} catch {
  /* blocked storage: nothing was kept there */
}

// A guest's figures last for his visit, and a visit ends when he has been away from the page for a quarter of an hour.
//
// 24 Dec 2026 (evening), the owner, after trying it on his phone: «اذا قفلت التطبيق ما يبدا من جديد». For a day the
// answer was to clear a guest at every page load. 25 Dec 2026, a tester lost what she had entered and the owner
// reported «الالتزامات مو شغالة»: a page is loaded again in the middle of a visit too (the phone drops a page in the
// background while she answers a message, she pulls to refresh, the error page says «حدّث الصفحة»). So the clock
// decides, the same whether the page stayed open or was loaded again: the page notes when it was last in front of
// him, and a guest who comes back a quarter of an hour or more after that starts afresh.
// The one longer pass is on the way to an account: he pressed «سجّل» or «ادخل» less than half an hour ago and is
// still on those pages (the sign-in service may send him out to another site and back).
const CARRY_KEY = PREFIX + "carry";
const SEEN_KEY = PREFIX + "seen";
const CARRY_FOR = 30 * 60 * 1000;
const AWAY_FOR = 15 * 60 * 1000;
const NOTES = [CARRY_KEY, SEEN_KEY];
const forgetGuest = () => {
  const store = visit();
  for (const key of keysOf(store, PREFIX)) store.removeItem(key);
};
/** Notes that the page is in front of a guest now. */
const seeGuest = () => {
  try {
    if (!keeper) visit()?.setItem(SEEN_KEY, String(Date.now()));
  } catch {
    /* blocked storage */
  }
};
try {
  const store = visit();
  const seen = Number(store?.getItem(SEEN_KEY) || 0);
  const carried = Number(store?.getItem(CARRY_KEY) || 0);
  const sameVisit = seen > 0 && Date.now() - seen < AWAY_FOR;
  const toAccount = /^\/sign-(in|up)(\/|$)/i.test(window.location.pathname) && carried > 0 && Date.now() - carried < CARRY_FOR;
  if (!sameVisit && !toAccount) forgetGuest();
} catch {
  /* blocked storage: nothing was kept */
}
seeGuest();

/** Called as a guest enters the sign-in pages (true) or leaves them without an account (false). */
export function carryGuest(on) {
  try {
    const store = visit();
    if (!store) return;
    if (on && !keeper) store.setItem(CARRY_KEY, String(Date.now()));
    else store.removeItem(CARRY_KEY);
  } catch {
    /* blocked storage */
  }
}

let hiddenAt = 0;
try {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      seeGuest();
      return;
    }
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (keeper || away < AWAY_FOR) {
      seeGuest();
      return;
    }
    // back to a page that stayed open in the background for a quarter of an hour or more
    let had = false;
    try {
      had = keysOf(visit(), PREFIX).some((key) => !NOTES.includes(key));
      forgetGuest();
    } catch {
      had = false;
    }
    seeGuest();
    if (had) window.location.reload();
  });
  window.addEventListener("pagehide", seeGuest);
  // A phone can drop the page without a word: the note is never more than a few seconds old.
  setInterval(() => {
    if (document.visibilityState === "visible") seeGuest();
  }, 20000);
} catch {
  /* no document: nothing to watch */
}

const memory = new Map();
const prefix = () => (keeper ? memberPrefix(keeper) : PREFIX);
/** Where the data is kept now. Blocked storage: the visit still works, nothing is kept after it. */
const storage = () => (keeper ? lasting() : visit());

/** Whether the data kept under `start` in `store` holds anything worth keeping: a step of the journey taken, or a row saved. */
function hasWork(store, start) {
  try {
    const me = JSON.parse(store?.getItem(start + "me") || "{}") || {};
    if (me.journey?.unlocked || Number(me.journey?.step) > 0 || me.card_spend || (Array.isArray(me.card_wallet) && me.card_wallet.length)) return true;
    return keysOf(store, start).some((key) => key !== start + "me" && (JSON.parse(store.getItem(key) || "[]") || []).length > 0);
  } catch {
    return false;
  }
}

/** Who is keeping the data: a member's id, or null for a guest. */
export const keeperId = () => keeper;

/**
 * Hands the data to a member on sign-in (his id), or back to a guest on sign-out (null).
 *
 * On sign-in, what his account already holds on this device comes back as it was: nothing kept is ever written
 * over. Where the account holds nothing here (a new account, or a first sign-in on this device), what the guest did
 * in this visit goes with him into it: he registered to keep it.
 * On sign-out his data stays on the device under his account, unseen, for the next time he signs in.
 */
export function keepAs(id) {
  const next = cleanId(id);
  if (next === keeper) return;
  try {
    if (next) {
      const from = visit();
      const to = lasting();
      if (to && from && hasWork(from, PREFIX) && !hasWork(to, memberPrefix(next))) {
        for (const key of keysOf(to, memberPrefix(next))) to.removeItem(key);
        for (const key of keysOf(from, PREFIX)) if (!NOTES.includes(key)) to.setItem(memberPrefix(next) + key.slice(PREFIX.length), from.getItem(key));
      }
      for (const key of keysOf(from, PREFIX)) from.removeItem(key);
      to?.setItem(KEEPER_KEY, next);
    } else {
      lasting()?.removeItem(KEEPER_KEY);
    }
  } catch {
    /* full or blocked storage: he is still switched, with whatever could be kept */
  }
  keeper = next;
  seeGuest();
  memory.clear();
  for (const listener of userListeners) listener();
  for (const listener of dataListeners) listener("*");
}

function load(name) {
  if (memory.has(name)) return memory.get(name);
  let rows = [];
  try {
    const raw = storage()?.getItem(prefix() + name);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) rows = parsed;
  } catch {
    rows = [];
  }
  memory.set(name, rows);
  return rows;
}

function save(name, rows) {
  memory.set(name, rows);
  try {
    storage()?.setItem(prefix() + name, JSON.stringify(rows));
  } catch {
    /* full or blocked storage: the rows stay for this visit */
  }
  for (const listener of dataListeners) listener(name);
}

const dataListeners = new Set();
/** Called after any saved row changes, with the name of what changed. */
export const onDataChange = (listener) => {
  dataListeners.add(listener);
  return () => dataListeners.delete(listener);
};

let counter = 0;
const newId = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const now = () => new Date().toISOString();

const OPS = {
  $ne: (value, want) => value !== want,
  $gt: (value, want) => value > want,
  $gte: (value, want) => value >= want,
  $lt: (value, want) => value < want,
  $lte: (value, want) => value <= want,
  $in: (value, want) => Array.isArray(want) && want.includes(value),
  $nin: (value, want) => Array.isArray(want) && !want.includes(value),
  $exists: (value, want) => (value !== undefined && value !== null) === Boolean(want),
};

function matches(row, query) {
  if (!query) return true;
  for (const [key, want] of Object.entries(query)) {
    if (key === "$or") {
      if (!Array.isArray(want) || !want.some((part) => matches(row, part))) return false;
    } else if (key === "$and") {
      if (!Array.isArray(want) || !want.every((part) => matches(row, part))) return false;
    } else if (want && typeof want === "object" && !Array.isArray(want)) {
      for (const [op, value] of Object.entries(want)) {
        if (!OPS[op] || !OPS[op](row[key], value)) return false;
      }
    } else if (row[key] !== want) {
      return false;
    }
  }
  return true;
}

function sorted(rows, sort) {
  if (!sort || typeof sort !== "string") return [...rows];
  const down = sort.startsWith("-");
  const field = down ? sort.slice(1) : sort;
  return [...rows].sort((a, b) => {
    const x = a[field];
    const y = b[field];
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return down ? -order : order;
  });
}

// list({ sort, limit }) and list("-date", 50) are both in use.
const optionsOf = (first, second) =>
  first && typeof first === "object" ? first : { sort: typeof first === "string" ? first : undefined, limit: second };

// A list answers both ways the pages read one: as the rows themselves, and as a page with `.items`.
const cut = (rows, limit) => {
  const page = Number(limit) > 0 ? rows.slice(0, Number(limit)) : rows;
  Object.defineProperty(page, "items", { value: page, enumerable: false });
  return page;
};

function localEntity(name) {
  const stamp = (data) => ({ ...data, id: newId(), created_date: now(), updated_date: now(), created_by_id: "me" });
  return {
    async list(first, second) {
      const { sort, limit } = optionsOf(first, second);
      return cut(sorted(load(name), sort), limit);
    },
    async filter(query, first, second) {
      const { sort, limit } = optionsOf(first, second);
      return cut(sorted(load(name).filter((row) => matches(row, query)), sort), limit);
    },
    async get(id) {
      const row = load(name).find((item) => item.id === id);
      if (!row) throw new Error("لم نجد هذا العنصر");
      return row;
    },
    async create(data) {
      const row = stamp(data);
      save(name, [...load(name), row]);
      return row;
    },
    async bulkCreate(list) {
      const rows = (list ?? []).map(stamp);
      save(name, [...load(name), ...rows]);
      return rows;
    },
    async update(id, patch) {
      let updated = null;
      save(
        name,
        load(name).map((row) => (row.id === id ? (updated = { ...row, ...patch, id, updated_date: now() }) : row)),
      );
      if (!updated) throw new Error("لم نجد هذا العنصر");
      return updated;
    },
    // Save a reviewed import atomically, even if it contains existing rows.
    async saveReviewed(additions, updates) {
      const patches = new Map(updates.map(row => [row.id, row]));
      const rows = load(name).map(row => {
        const patch = patches.get(row.id);
        if (!patch) return row;
        patches.delete(row.id);
        return { ...row, ...patch, updated_date: now() };
      });
      if (patches.size) throw new Error("تعذّر تحديث الاشتراك");
      save(name, [...rows, ...additions.map(stamp)]);
    },
    async bulkUpdate(list) {
      const byId = new Map((list ?? []).map((item) => [item.id, item]));
      save(
        name,
        load(name).map((row) => (byId.has(row.id) ? { ...row, ...byId.get(row.id), updated_date: now() } : row)),
      );
      return { updated: byId.size };
    },
    async updateMany(query, change) {
      const patch = change?.$set ?? change ?? {};
      let count = 0;
      save(
        name,
        load(name).map((row) => {
          if (!matches(row, query)) return row;
          count += 1;
          return { ...row, ...patch, updated_date: now() };
        }),
      );
      return { updated: count };
    },
    async delete(id) {
      save(name, load(name).filter((row) => row.id !== id));
      return { ok: true };
    },
    async deleteMany(query) {
      const rows = load(name);
      const keep = rows.filter((row) => !matches(row, query));
      save(name, keep);
      return { deleted: rows.length - keep.length };
    },
  };
}

/* ------------------------------------------------------------------ */
/* The card catalogue: public, the list that ships inside the site     */
/* ------------------------------------------------------------------ */

const toProduct = (card) => {
  const earn = card.earnRates ?? {};
  return {
    id: String(card.id),
    slug: card.slug,
    name_ar: card.nameAr,
    name_en: card.nameEn,
    bank_ar: card.bank?.shortNameAr || card.bank?.nameAr || "",
    bank_en: card.bank?.nameEn || "",
    bank_slug: card.bank?.slug || "",
    card_type: card.cardType,
    network: card.network,
    tier: card.tier,
    is_islamic: card.isIslamic,
    status: card.status,
    // A card for companies («business»): shown, never suggested to a person.
    audience: card.audience ?? null,
    // The yearly fee as the bank's page prints it; null when the page does not publish one (never read as zero).
    annual_fee: card.annualFee ?? null,
    // Whether that figure has VAT in it: "included", "excluded" (15% is added to it), or "unstated".
    annual_fee_vat: card.annualFeeVat ?? null,
    // The day the fee was read, when that is not the day of the card's last reading.
    fee_read_on: card.feeReadOn ?? null,
    first_year_free: card.firstYearFree,
    additional_card_fee: card.additionalCardFee,
    min_salary: card.minSalary,
    foreign_tx_fee: card.foreignTxFee,
    cashback_rate: card.cashbackRate,
    cashback_max_monthly: card.cashbackMaxMonthly,
    earn_dining: earn.dining,
    earn_travel: earn.travel,
    earn_groceries: earn.groceries,
    earn_fuel: earn.fuel,
    earn_online: earn.online,
    earn_shopping: earn.shopping,
    earn_international: earn.international,
    earn_other: earn.other,
    points_program: card.pointsProgram,
    points_per_riyal: card.pointsPerRiyal,
    point_value_sar: card.pointValueSar,
    miles_program: card.milesProgram,
    miles_per_riyal: card.milesPerRiyal,
    lounge_access: card.loungeAccess,
    lounge_visits: card.loungeVisitsPerYear,
    apple_pay: card.applePay,
    categories: card.categories ?? [],
    net_value: card.catalogNetValue,
    rating: card.rating,
    summary_ar: card.summaryAr,
    welcome_bonus_ar: card.welcomeBonusAr,
    benefits_ar: card.benefitsAr ?? [],
    apply_url: card.applyUrl,
    // The bank's page for the card itself, where its figures were read.
    source_url: card.sourceUrl,
    // The day the catalogue last read that page.
    updated_at: card.updatedAt,
    image_url: card.imageUrl,
  };
};

let catalogue = null;
// 30 Dec 2026, the owner: «صفحة البطاقات و الرئيسيه ما تشتغل عندي», with pictures of both pages as two blank
// boxes, and an hour later "still not working". Measured on the live site: the database refused the server, so
// /api/cards answered 500 and every page that needs the cards list had nothing to draw. A copy of the list was
// put inside the site that day, used when the server did not answer.
//
// 31 Dec 2026, the owner, with a fresh reading of the banks' pages (222 cards, 21 issuers): «Merge it into our
// card records by slug ... update the current data base of cards». The database still refused the server and
// holds the list of November, so the merged list (app/data/cards.json: every card with the day its page was
// read) is now what the site reads. The server is asked only if that file cannot be fetched, and what it would
// give is the older list. `data-cards` on the page says which of the two a page was drawn from.
//
// The last try: the list is under 60 KB on the wire, so an answer that has not come whole in this long is none.
export const CATALOGUE_WAIT = 12000;
const cardsIn = (body) => (Array.isArray(body) ? body : body?.cards ?? body?.items ?? []);
const drawnFrom = (where) => {
  try {
    document.documentElement.dataset.cards = where;
  } catch {
    // no page to mark
  }
};
/** One request to the server for the cards list, given up after `ms`. An answer with no cards in it is no answer. */
const askServer = (ms) => {
  const stop = typeof AbortController === "function" ? new AbortController() : null;
  const timer = stop ? setTimeout(() => stop.abort(), ms) : null;
  return fetch("/api/cards?limit=500", { headers: { accept: "application/json" }, signal: stop?.signal })
    .then((response) => {
      if (!response.ok) throw new Error("تعذّر تحميل قائمة البطاقات");
      return response.json();
    })
    .then((body) => {
      const cards = cardsIn(body);
      if (!cards.length) throw new Error("قائمة البطاقات وصلت فاضية");
      drawnFrom("server");
      return cards;
    })
    .finally(() => clearTimeout(timer));
};
/** The list that ships inside the site, fetched the first time a page needs the cards. */
const askFile = () =>
  import("@/app/data/cards.json").then((file) => {
    const cards = cardsIn(file.default ?? file);
    if (!cards.length) throw new Error("قائمة البطاقات فاضية");
    drawnFrom("file");
    return cards;
  });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
function loadCatalogue() {
  catalogue ??= askFile()
    // 24 Dec 2026: asked a second time by itself before giving up. A phone that dropped its signal for a moment
    // fails the first fetch and answers a moment later.
    .catch(() => wait(1500).then(askFile))
    .catch(() => askServer(CATALOGUE_WAIT))
    .then((cards) => cards.map(toProduct))
    .catch((error) => {
      catalogue = null; // the next page that needs the cards asks again
      throw error;
    });
  return catalogue;
}

const cardProducts = {
  async list(first, second) {
    const { sort, limit } = optionsOf(first, second);
    return cut(sorted(await loadCatalogue(), sort), limit);
  },
  async filter(query, first, second) {
    const { sort, limit } = optionsOf(first, second);
    return cut(sorted((await loadCatalogue()).filter((row) => matches(row, query)), sort), limit);
  },
  async get(id) {
    const row = (await loadCatalogue()).find((item) => item.id === String(id) || item.slug === id);
    if (!row) throw new Error("لم نجد هذه البطاقة");
    return row;
  },
};

/* ------------------------------------------------------------------ */
/* The visitor                                                         */
/* ------------------------------------------------------------------ */

const meKey = () => prefix() + "me";
const userListeners = new Set();
export const onUserChange = (listener) => {
  userListeners.add(listener);
  return () => userListeners.delete(listener);
};

export function currentUser() {
  let saved = {};
  try {
    saved = JSON.parse(storage()?.getItem(meKey()) || "{}") || {};
  } catch {
    saved = {};
  }
  return { id: "me", role: "user", full_name: "", email: "", ...saved };
}

function saveUser(patch) {
  const next = { ...currentUser(), ...patch };
  try {
    storage()?.setItem(meKey(), JSON.stringify(next));
  } catch {
    /* kept for this visit only */
  }
  for (const listener of userListeners) listener();
  return next;
}

/** Removes everything this site saved on the device for whoever is here: the guest's visit, or the member's own. */
export function clearDeviceData() {
  const store = storage();
  try {
    for (const key of keysOf(store, prefix())) store.removeItem(key);
    // the random number the anonymous counter knows this browser by goes too, as it always has
    lasting()?.removeItem(PREFIX + "visitor");
  } catch {
    /* blocked storage: nothing was kept */
  }
  memory.clear();
  for (const listener of userListeners) listener();
  for (const listener of dataListeners) listener("*");
}

/* ------------------------------------------------------------------ */

// A picture the visitor picks (a bill, say) stays in the page's memory: it is shown, never uploaded.
const pickedFiles = new Map();

const entities = Object.fromEntries(LOCAL.map((name) => [name, localEntity(name)]));
entities.CardProduct = cardProducts;

const core = {
  async InvokeLLM() {
    throw new Error("هذه الخطوة غير متاحة الآن");
  },
  async UploadPrivateFile({ file }) {
    const uri = `device:${newId()}`;
    pickedFiles.set(uri, file);
    return { file_uri: uri };
  },
  async CreateFileSignedUrl({ file_uri }) {
    const file = pickedFiles.get(file_uri);
    return { signed_url: file ? URL.createObjectURL(file) : "" };
  },
};

export const base44 = {
  entities,
  integrations: { Core: core },
  auth: {
    me: async () => currentUser(),
    updateMe: async (patch) => saveUser(patch),
    logout: async () => clearDeviceData(),
  },
};
// On the hosted app some calls ran with wider rights. On the device there is one owner of the data: the visitor.
base44.asServiceRole = base44;
