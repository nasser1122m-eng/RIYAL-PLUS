import { createHash } from "node:crypto";

/**
 * The fields of a Saudi tax invoice's QR code (ZATCA layout): base64 of tag–length–value records.
 * 1 seller name · 2 VAT number · 3 time · 4 total with VAT · 5 VAT. Later tags are signatures and are not read.
 */
export interface InvoiceFields {
  sellerName: string;
  vatNumber: string;
  stamp: Date;
  total: number;
  /** The same invoice always gives the same key, whoever uploads it. */
  key: string;
}

export function parseInvoiceQr(text: string): InvoiceFields | null {
  const compact = text.trim().replace(/\s+/g, "");
  if (compact.length < 20 || compact.length > 4000 || !/^[A-Za-z0-9+/=_-]+$/.test(compact)) return null;
  const bytes = Buffer.from(compact, "base64");
  const fields = new Map<number, string>();
  for (let i = 0; i + 2 <= bytes.length; ) {
    const tag = bytes[i];
    const len = bytes[i + 1];
    const end = i + 2 + len;
    if (end > bytes.length) break;
    if (tag >= 1 && tag <= 5) fields.set(tag, bytes.subarray(i + 2, end).toString("utf8").trim());
    i = end;
  }
  const sellerName = fields.get(1) ?? "";
  const vatNumber = fields.get(2) ?? "";
  const rawStamp = fields.get(3) ?? "";
  const total = Number(fields.get(4));
  // Stamps come as «2026-11-12T17:05:00Z», or without the zone, or with a space; all are read as written.
  const stamp = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(rawStamp) ? rawStamp : `${rawStamp.replace(" ", "T")}Z`);
  if (!sellerName || !/^\d{15}$/.test(vatNumber) || Number.isNaN(stamp.getTime()) || !Number.isFinite(total) || total <= 0) return null;
  const key = createHash("sha256").update(`${vatNumber}|${rawStamp}|${total.toFixed(2)}`).digest("hex");
  return { sellerName: sellerName.slice(0, 160), vatNumber, stamp, total: Math.round(total * 100) / 100, key };
}
