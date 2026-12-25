/**
 * A Saudi mobile number as he may type it (05…, 5…, +9665…, 009665…, with spaces or Arabic digits), kept in one
 * form: 05XXXXXXXX. Null when it is not one.
 */
export function cleanSaudiMobile(typed: unknown): string | null {
  const digits = String(typed ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\d]/g, "");
  const rest = digits.replace(/^(00966|966)/, "").replace(/^0/, "");
  return /^5\d{8}$/.test(rest) ? `0${rest}` : null;
}
