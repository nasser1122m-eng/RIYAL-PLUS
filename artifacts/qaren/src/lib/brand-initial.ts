/**
 * The letter a logo tile shows when there is no artwork: the first letter of the name, skipping a leading «ال»
 * (and «بنك » / «مصرف »), so «البلاد» shows «ب» and «مصرف الراجحي» shows «ا». Same rule everywhere on the site.
 */
export function brandInitial(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim().replace(/^(بنك|مصرف)\s+/, "");
  const base = trimmed.length > 3 && trimmed.startsWith("ال") ? trimmed.slice(2) : trimmed;
  return Array.from(base)[0] ?? "؟";
}
