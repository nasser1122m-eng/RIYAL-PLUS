/**
 * Reading a Saudi tax invoice's QR code in the browser. The code is the ZATCA layout: base64 of
 * tag–length–value fields (1 seller name · 2 VAT number · 3 time · 4 total with VAT · 5 VAT).
 * The picture never leaves the device; only the fields read from it are used.
 */
export interface ReceiptFields {
  sellerName: string;
  vatNumber: string | null;
  /** ISO time printed in the code, when it parses. */
  issuedAt: string | null;
  total: number;
}

export function parseReceiptQr(text: string): ReceiptFields | null {
  let bytes: Uint8Array;
  try {
    const bin = atob(text.trim().replace(/\s+/g, ""));
    bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  const fields = new Map<number, string>();
  const utf8 = new TextDecoder("utf-8", { fatal: false });
  for (let i = 0; i + 2 <= bytes.length; ) {
    const tag = bytes[i];
    const len = bytes[i + 1];
    const end = i + 2 + len;
    if (end > bytes.length) break;
    // Tags above 5 are signatures (binary); nothing to read there.
    if (tag >= 1 && tag <= 5) fields.set(tag, utf8.decode(bytes.subarray(i + 2, end)).trim());
    i = end;
  }
  const total = Number(fields.get(4));
  const sellerName = fields.get(1) ?? "";
  if (!sellerName || !Number.isFinite(total) || total <= 0) return null;
  const vat = fields.get(2) ?? "";
  const time = fields.get(3) ? new Date(fields.get(3)!) : null;
  return {
    sellerName,
    vatNumber: /^\d{15}$/.test(vat) ? vat : null,
    issuedAt: time && !Number.isNaN(time.getTime()) ? time.toISOString() : null,
    total: Math.round(total * 100) / 100,
  };
}

type Detector = { detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]> };
type JsQr = (data: Uint8ClampedArray, width: number, height: number) => { data: string } | null;

// Pinned build, loaded only when the browser has no built-in reader (iPhone Safari today).
const JSQR_URL = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
let jsQrLoading: Promise<JsQr | null> | null = null;
function loadJsQr(): Promise<JsQr | null> {
  jsQrLoading ??= new Promise((resolve) => {
    const existing = (window as unknown as { jsQR?: JsQr }).jsQR;
    if (existing) return resolve(existing);
    const s = document.createElement("script");
    s.src = JSQR_URL;
    s.async = true;
    s.crossOrigin = "anonymous";
    s.onload = () => resolve((window as unknown as { jsQR?: JsQr }).jsQR ?? null);
    s.onerror = () => {
      jsQrLoading = null;
      resolve(null);
    };
    document.head.appendChild(s);
  });
  return jsQrLoading;
}

async function toBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall through to an <img>
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** `raw` is the code's text as printed: the server reads the invoice from it again and never trusts our reading. */
export type ReadResult = { ok: true; fields: ReceiptFields; raw: string } | { ok: false; reason: "no_code" | "not_invoice" | "no_reader" };

/** Find the QR code in a photo and read the invoice fields from it. */
export async function readReceiptPhoto(file: Blob): Promise<ReadResult> {
  const image = await toBitmap(file);
  const texts: string[] = [];

  const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  if (Native) {
    try {
      const found = await new Native({ formats: ["qr_code"] }).detect(image);
      texts.push(...found.map((f) => f.rawValue));
    } catch {
      // some browsers list the class but cannot read QR codes; the fallback below covers them
    }
  }

  if (texts.length === 0) {
    const jsQr = await loadJsQr();
    if (!jsQr && !Native) return { ok: false, reason: "no_reader" };
    if (jsQr) {
      const w0 = "naturalWidth" in image ? image.naturalWidth : image.width;
      const h0 = "naturalHeight" in image ? image.naturalHeight : image.height;
      // A phone photo is far larger than the code needs; two sizes cover a code that fills the frame or sits small in it.
      for (const max of [1400, 2400]) {
        const k = Math.min(1, max / Math.max(w0, h0));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(w0 * k);
        canvas.height = Math.round(h0 * k);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) break;
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const hit = jsQr(px.data, px.width, px.height);
        if (hit?.data) {
          texts.push(hit.data);
          break;
        }
        if (k === 1) break;
      }
    }
  }

  if (texts.length === 0) return { ok: false, reason: "no_code" };
  for (const t of texts) {
    const fields = parseReceiptQr(t);
    if (fields) return { ok: true, fields, raw: t.trim() };
  }
  return { ok: false, reason: "not_invoice" };
}
