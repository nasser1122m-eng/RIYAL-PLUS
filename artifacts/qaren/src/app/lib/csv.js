/** Parsing helpers for bank statement CSV exports (comma, semicolon or tab). */

const DELIMITERS = [",", ";", "\t"];

const pad = (value) => String(value).padStart(2, "0");

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EXTENDED_INDIC = "۰۱۲۳۴۵۶۷۸۹";

/** Arabic exports often print Arabic-Indic digits and Arabic separators. */
export function normalizeDigits(raw) {
  return String(raw ?? "")
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_INDIC.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(EXTENDED_INDIC.indexOf(digit)))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
}

const isNumericCell = (raw) => /^[\s\d.,()\-]+$/.test(normalizeDigits(raw));

export function parseCsv(text) {
  const clean = String(text || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!clean) return { headers: [], rows: [] };

  // Decided over several lines, not the first one: bank exports often open with a
  // title line that has no delimiter at all.
  const probe = clean.split("\n").slice(0, 20);
  const widest = (candidate) => Math.max(...probe.map((line) => line.split(candidate).length));
  const delimiter = DELIMITERS.reduce((best, candidate) => (widest(candidate) > widest(best) ? candidate : best), ",");

  const grid = [];
  let field = "";
  let row = [];
  let quoted = false;

  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (quoted) {
      if (char === '"' && clean[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (char === "\n") {
      row.push(field.trim());
      grid.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  row.push(field.trim());
  grid.push(row);

  const filled = grid.filter((cells) => cells.some((cell) => cell !== ""));
  if (!filled.length) return { headers: [], rows: [] };

  // Bank exports often open with a title or an account line: the real header is the
  // first row that actually carries two or more columns.
  let start = filled.findIndex((cells) => cells.filter((cell) => cell !== "").length >= 2);
  if (start < 0) start = 0;

  const headers = filled[start].map((header, index) => header || `عمود ${index + 1}`);
  return { headers, rows: filled.slice(start + 1) };
}

const DATE_HINTS = ["date", "تاريخ", "التاريخ", "posting", "booking", "day"];
const MERCHANT_HINTS = ["description", "details", "narrative", "merchant", "البيان", "الوصف", "التفاصيل", "بيان"];
const AMOUNT_HINTS = ["amount", "المبلغ", "مبلغ", "value", "قيمة", "total"];
const DEBIT_HINTS = ["debit", "مدين", "خصم", "سحب", "withdraw"];
const CREDIT_HINTS = ["credit", "دائن", "إيداع", "deposit"];
const CARD_HINTS = ["card", "بطاقة", "البطاقة", "شبكة", "network"];

/**
 * Reads the columns from the header names when they say what they are, and from
 * the cells themselves when they do not (banks rename columns all the time).
 */
export function detectMapping(headers = [], rows = []) {
  const find = (hints) =>
    headers.find((header) => hints.some((hint) => String(header).toLowerCase().includes(hint))) || "";

  const sample = rows.slice(0, 25);
  const stats = headers.map((_, index) => {
    let dates = 0;
    let numbers = 0;
    let text = 0;
    for (const cells of sample) {
      const value = String(cells[index] ?? "").trim();
      if (!value) continue;
      if (parseStatementDate(value)) dates += 1;
      else if (isNumericCell(value)) numbers += 1;
      else text += 1;
    }
    return { dates, numbers, text };
  });

  const best = (score) => {
    let index = -1;
    let top = 0;
    stats.forEach((row, position) => {
      if (row[score] > top) {
        top = row[score];
        index = position;
      }
    });
    return index >= 0 ? headers[index] : "";
  };

  const date = find(DATE_HINTS) || best("dates") || headers[0] || "";
  const merchant = find(MERCHANT_HINTS) || best("text") || headers[1] || "";

  let amount = find(AMOUNT_HINTS);
  let debit = find(DEBIT_HINTS);
  let credit = find(CREDIT_HINTS);

  if (!amount && !debit && !credit) {
    const numeric = headers.filter(
      (header, index) => header !== date && header !== merchant && stats[index].numbers > 0 && stats[index].dates === 0,
    );
    if (numeric.length === 1) amount = numeric[0];
    else if (numeric.length >= 2) {
      debit = numeric[0];
      credit = numeric[1];
    }
  }

  return { date, merchant, amount, debit, credit, card: find(CARD_HINTS) };
}

/** "1,240.50", "(320)", "320 SAR", "−45.00" → a signed number. */
export function parseAmount(raw) {
  const text = normalizeDigits(raw)
    .replace(/−/g, "-")
    .replace(/[^\d.,()\-]/g, "");
  if (!text) return 0;

  const negative = text.includes("(") || text.includes("-");
  const value = Number(text.replace(/[()\-]/g, "").replace(/,/g, ""));
  if (!Number.isFinite(value)) return 0;
  return negative ? -value : value;
}

/** "2026-12-01", "01/12/2026", "1-12-26" → "2026-12-01" (day-first for local statements). */
export function parseStatementDate(raw) {
  const text = normalizeDigits(raw).trim();
  if (!text) return null;

  const iso = text.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;

  const local = text.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (local) {
    const year = local[3].length === 2 ? `20${local[3]}` : local[3];
    return `${year}-${pad(local[2])}-${pad(local[1])}`;
  }
  return null;
}

/**
 * Turns raw CSV rows into transactions. With a single amount column the sign
 * decides the direction (`signMode` says what a positive value means); with
 * debit/credit columns the credit column is income and debit is expense.
 */
export function buildTransactions(headers = [], rows = [], mapping = {}, signMode = "expense") {
  const index = (header) => (header ? headers.indexOf(header) : -1);
  const iDate = index(mapping.date);
  const iMerchant = index(mapping.merchant);
  const iAmount = index(mapping.amount);
  const iDebit = index(mapping.debit);
  const iCredit = index(mapping.credit);
  const iCard = index(mapping.card);

  const out = [];
  for (const cells of rows) {
    const date = parseStatementDate(cells[iDate]);
    if (!date) continue;

    let amount = 0;
    if (iAmount >= 0) {
      const value = parseAmount(cells[iAmount]);
      amount = signMode === "income" ? value : -value;
    } else if (iDebit >= 0 || iCredit >= 0) {
      const debit = iDebit >= 0 ? Math.abs(parseAmount(cells[iDebit])) : 0;
      const credit = iCredit >= 0 ? Math.abs(parseAmount(cells[iCredit])) : 0;
      amount = credit > 0 ? credit : -debit;
    }

    if (!amount) continue;

    const merchant = String(cells[iMerchant] || "").trim().slice(0, 120) || "عملية بنكية";
    const card = iCard >= 0 ? String(cells[iCard] || "").trim().slice(0, 40) : "";
    out.push({
      date,
      merchant,
      description: merchant,
      amount: Math.abs(Math.round(amount * 100) / 100),
      type: amount < 0 ? "expense" : "income",
      ...(card ? { card } : {}),
    });
  }
  return out;
}