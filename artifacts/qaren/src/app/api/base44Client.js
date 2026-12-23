// The app's data, kept on the visitor's own device.
//
// The pages were designed against a hosted database. Here the same calls (list, filter, create, update…)
// read and write this browser's storage instead, so a bank statement and everything worked out from it
// never leave the phone. The only thing fetched from the site's server is the public card catalogue.
const PREFIX = "rp5.";
const LOCAL = ["Alternative", "BankAccount", "Budget", "Card", "CashbackClaim", "Partner", "Statement", "Subscription", "Transaction"];

const memory = new Map();
const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return null; // storage is blocked: the visit still works, nothing is kept after it
  }
};

function load(name) {
  if (memory.has(name)) return memory.get(name);
  let rows = [];
  try {
    const raw = storage()?.getItem(PREFIX + name);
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
    storage()?.setItem(PREFIX + name, JSON.stringify(rows));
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
/* The card catalogue: public, read from the site's own server         */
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
    annual_fee: card.annualFee,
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
/** One request for the cards list. */
const askCatalogue = () =>
  fetch("/api/cards?limit=500", { headers: { accept: "application/json" } }).then((response) => {
    if (!response.ok) throw new Error("تعذّر تحميل قائمة البطاقات");
    return response.json();
  });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
function loadCatalogue() {
  // 24 Dec 2026: asked a second time by itself before giving up. A server that is just waking, or a phone that
  // dropped its signal for a moment, fails the first request and answers the second.
  catalogue ??= askCatalogue()
    .catch(() => wait(1500).then(askCatalogue))
    .then((body) => (Array.isArray(body) ? body : body?.cards ?? body?.items ?? []).map(toProduct))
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

const ME_KEY = PREFIX + "me";
const userListeners = new Set();
export const onUserChange = (listener) => {
  userListeners.add(listener);
  return () => userListeners.delete(listener);
};

export function currentUser() {
  let saved = {};
  try {
    saved = JSON.parse(storage()?.getItem(ME_KEY) || "{}") || {};
  } catch {
    saved = {};
  }
  return { id: "me", role: "user", full_name: "", email: "", ...saved };
}

function saveUser(patch) {
  const next = { ...currentUser(), ...patch };
  try {
    storage()?.setItem(ME_KEY, JSON.stringify(next));
  } catch {
    /* kept for this visit only */
  }
  for (const listener of userListeners) listener();
  return next;
}

/** Removes everything this site saved on the device. */
export function clearDeviceData() {
  const store = storage();
  if (store) {
    const keys = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key && (key.startsWith(PREFIX) || key === "rial_selected_month")) keys.push(key);
    }
    for (const key of keys) store.removeItem(key);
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
