const CURRENCY = "ر.س";

/** "1,240 ر.س" — decimals only when asked, sign only when asked. */
export function money(value, { decimals = 0, sign = false } = {}) {
  const n = Number(value) || 0;
  const body = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(n));
  const prefix = sign && n > 0 ? "+" : n < 0 ? "−" : "";
  return `${prefix}${body} ${CURRENCY}`;
}

/** Compact money for tight spots: "12.4k ر.س". */
export function compactMoney(value) {
  const n = Math.abs(Number(value) || 0);
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k ر.س`;
  return money(n);
}

export function pct(value, digits = 0) {
  return `${Number(value || 0).toFixed(digits)}%`;
}

/** Arabic dates with the Gregorian calendar and Latin digits. */
export const DATE_LOCALE = "ar-SA-u-ca-gregory-nu-latn";

/** Dates are stored as "YYYY-MM-DD"; parse them as UTC so renders never shift. */
export function parseDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const s = String(value);
  const d = new Date(s.length === 10 ? `${s}T00:00:00Z` : s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fmtDate(value, options = {}) {
  const d = parseDate(value);
  if (!d) return "—";
  return d.toLocaleDateString(DATE_LOCALE, { day: "numeric", month: "short", timeZone: "UTC", ...options });
}

export function fmtDateTime(value) {
  const d = parseDate(value);
  if (!d) return "—";
  return d.toLocaleString(DATE_LOCALE, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function daysUntil(value) {
  const d = parseDate(value);
  if (!d) return null;
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((d.getTime() - today) / 86400000);
}

export function monthKey(date = new Date()) {
  const d = parseDate(date) || new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(key) {
  const [y, m] = String(key).split("-").map(Number);
  if (!y || !m) return "";
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(DATE_LOCALE, { month: "short", timeZone: "UTC" });
}

export function monthTitle(key) {
  const [y, m] = String(key).split("-").map(Number);
  if (!y || !m) return "";
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(DATE_LOCALE, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "YYYY-MM" moved by delta months. */
export function shiftMonth(key, delta = 0) {
  const [y, m] = String(key || monthKey()).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** First and last day of a month key, both "YYYY-MM-DD". */
export function monthRange(key) {
  const [y, m] = String(key || monthKey()).split("-").map(Number);
  return {
    start: new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10),
    end: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10),
  };
}

export function addDays(value, days) {
  const d = parseDate(value) || new Date();
  const next = new Date(d.getTime() + days * 86400000);
  return next.toISOString().slice(0, 10);
}

export function addMonths(value, months) {
  const d = parseDate(value) || new Date();
  const next = new Date(d.getTime());
  next.setUTCMonth(next.getUTCMonth() + months);
  return next.toISOString().slice(0, 10);
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}