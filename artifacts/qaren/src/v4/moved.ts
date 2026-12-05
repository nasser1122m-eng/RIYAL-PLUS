import { loadAsked } from "@/lib/my-wallet";

/**
 * The new page an older app page's address opens now, or null for every other address. «بطاقاتي» was both the start
 * and its result: with nothing answered yet it opens the start, afterwards «لوحتي».
 */
export function v4For(here: string): string | null {
  const at = (p: string) => here === p || here.startsWith(p + "/");
  if (at("/my-wallet/subscriptions") || at("/commitments")) return "/v4/subscriptions";
  if (at("/my-wallet") || at("/harvest")) return loadAsked() ? "/v4/dashboard" : "/v4/start";
  if (at("/daily")) return "/v4/insights";
  if (at("/deals")) return "/v4/shops";
  return null;
}
