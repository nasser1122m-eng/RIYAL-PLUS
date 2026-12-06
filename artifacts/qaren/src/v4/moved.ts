import { loadAsked } from "@/lib/my-wallet";

/**
 * The new page an older app page's address opens now, or null for every other address. «بطاقاتي» was both the start
 * and its result: with nothing answered yet it opens the start, afterwards «لوحتي».
 */
export function v4For(here: string): string | null {
  const at = (p: string) => here === p || here.startsWith(p + "/");
  if (at("/my-wallet/subscriptions") || at("/commitments")) return "/v4/subscriptions";
  if (at("/my-wallet") || at("/harvest")) return loadAsked() ? "/v4/dashboard" : "/v4/start";
  // 6 Dec 2026 (Renad): «التحليلات» is inside «لوحتي»; the shops and «عروضي» come later, so their addresses open the home.
  // 6 Dec 2026 (the owner): «المصروفات» is its own tab again, and the older addresses of the spending open it.
  if (at("/daily") || at("/v4/insights")) return "/v4/spending";
  if (at("/deals") || at("/shops") || at("/v4/shops")) return "/";
  return null;
}
