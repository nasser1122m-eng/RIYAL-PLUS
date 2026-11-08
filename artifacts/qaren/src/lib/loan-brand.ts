/**
 * Logo lookup for finance products. A loan product may carry its own uploaded
 * logo, belong to a bank already in the directory (bankId), or come from an
 * institution whose official artwork is bundled under public/assets/brands.
 * Nothing here draws a mark: when no artwork exists the caller shows the
 * provider name on a plain tile (ProviderMark).
 */
import type { Bank, LoanProduct } from "@workspace/api-client-react";
import { getBrandLogo } from "./brand-assets";
import { FINANCIAL_BRANDS, brandFileUrl } from "./financial-brands";

type LogoSource = Pick<LoanProduct, "logoUrl" | "bankId" | "providerNameAr"> & { providerNameEn?: string | null };
type BankLogo = Pick<Bank, "id" | "logoUrl">;

/** Short names people and data entry actually use, by FINANCIAL_BRANDS key. */
const INSTITUTION_ALIASES: Record<string, readonly string[]> = {
  alrajhi: ["الراجحي", "مصرف الراجحي", "Al Rajhi", "Al Rajhi Bank", "alrajhi"],
  snb: ["الأهلي", "البنك الأهلي", "الأهلي السعودي", "SNB", "Saudi National Bank"],
  riyad: ["بنك الرياض", "الرياض", "Riyad Bank", "Riyad"],
  sab: ["ساب", "SAB", "Saudi Awwal Bank", "البنك السعودي الأول", "SABB"],
  albilad: ["البلاد", "بنك البلاد", "Bank Albilad", "Albilad"],
  alinma: ["الإنماء", "مصرف الإنماء", "Alinma", "Alinma Bank"],
  anb: ["العربي", "البنك العربي الوطني", "ANB", "Arab National Bank"],
  bsf: ["الفرنسي", "البنك السعودي الفرنسي", "BSF", "Banque Saudi Fransi"],
  lendo: ["لندو", "Lendo"],
};

const normalize = (s: string): string =>
  s
    .normalize("NFKC")
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("ar-SA");

/** Bundled institution artwork whose name (or a known short name) matches the provider name. */
export function institutionLogo(providerName: string): string | undefined {
  const name = normalize(providerName);
  if (name.length < 3) return undefined;
  // A wrong logo is worse than none: aliases match only whole, the full official name may be contained.
  const hit = FINANCIAL_BRANDS.find((b) => {
    const full = normalize(b.nameAr);
    if (name === full || name.includes(full)) return true;
    return (INSTITUTION_ALIASES[b.key] ?? []).some((a) => normalize(a) === name);
  });
  return hit ? brandFileUrl(hit.file) : undefined;
}

/** The best available logo for a loan product, or null when there is none. */
export function loanLogoUrl(product: LogoSource, banks?: readonly BankLogo[] | null): string | null {
  if (product.logoUrl) return product.logoUrl;
  if (product.bankId != null && banks) {
    const bank = banks.find((b) => b.id === product.bankId);
    if (bank?.logoUrl) return bank.logoUrl;
  }
  const names = [product.providerNameAr, product.providerNameEn ?? ""].filter((n) => n.trim().length > 0);
  for (const n of names) {
    const hit = institutionLogo(n) ?? getBrandLogo(n);
    if (hit) return hit;
  }
  return null;
}
