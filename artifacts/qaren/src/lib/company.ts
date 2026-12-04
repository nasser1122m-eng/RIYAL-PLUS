/**
 * Who runs Riyal Plus. The owner fills these in once; every company page and the
 * footer read from here. `null` renders as «يُضاف قبل الإطلاق» — never invent a value.
 */
export const COMPANY = {
  brand: "ريال+",
  legalName: null as string | null,
  crNumber: null as string | null,
  email: "contact@riyalplus.org" as string | null,
  city: null as string | null,
  /** Date the privacy policy and terms drafts were last edited (ISO). */
  policiesUpdated: "2026-12-02",
};

export const PENDING_DETAIL = "يُضاف قبل الإطلاق";

export function companyDetail(value: string | null): string {
  return value?.trim() || PENDING_DETAIL;
}

export function formatPolicyDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", year: "numeric" });
}
