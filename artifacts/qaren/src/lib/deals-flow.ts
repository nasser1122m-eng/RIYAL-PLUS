import { categoryOf, loadDaily, newId, riyadhNow, saveDaily } from "./daily";
import { acceptBankProof, acceptInvoice, loadDeals, saveDeals, type InvoiceFields, type Verdict } from "./deals";

/**
 * «عروضي» and «صرفي اليومي» meet here (26 Nov 2026, the owner's brief, §6). An invoice he proved does two things,
 * each once: it adds to his trial balance, and it becomes one purchase in his daily spending, with the card he says
 * he paid with (so the «بطاقة أفضل» hint shows there as it does for any purchase).
 */
export function proveInvoice(fields: InvoiceFields, cardId: number | null, now: string = riyadhNow()): Verdict {
  const verdict = acceptInvoice(loadDeals(), fields, now);
  if (!verdict.ok) return verdict;
  saveDeals(verdict.state);
  const daily = loadDaily();
  const key = `inv|${verdict.entry.key}`;
  if (!daily.txs.some((t) => t.key === key)) {
    daily.txs.push({
      id: newId(),
      amount: verdict.entry.total,
      merchant: verdict.entry.place,
      at: verdict.entry.at,
      cat: verdict.partner?.cat ?? categoryOf(verdict.entry.place, daily.merchantCats, []) ?? "other",
      cardId,
      src: "manual",
      key,
    });
    saveDaily(daily);
  }
  return verdict;
}

/** A bank message saved in «صرفي اليومي»: when its store is a partner shop it is proof too, once. Riyals added, or 0. */
export function proveBankMessage(merchant: string, amount: number, at: string, now: string = riyadhNow()): number {
  const got = acceptBankProof(loadDeals(), merchant, amount, at, now);
  if (!got) return 0;
  saveDeals(got.state);
  return got.entry.sar;
}

/** A picture small enough to send for reading: at most 1400 pixels on its long side, as a JPEG. */
export async function shrinkPhoto(file: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    for (const [max, quality] of [[1400, 0.72], [1100, 0.6], [900, 0.5]] as const) {
      const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * k);
      canvas.height = Math.round(bitmap.height * k);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length < 940_000) return url;
    }
    return null;
  } catch {
    return null;
  }
}
