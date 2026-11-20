/**
 * The site as Nasser drew it on 20 Nov 2026: the wallet, the offers, his spending, his subscriptions, and the
 * subscription itself. Since his word at 18:12 that day («integrate my wallet with your spending and your
 * subscriptions») the spending and the subscriptions are parts of «محفظتي», each at its own address; the subscription
 * is still the money agent's own screen. An address belongs to at most one door, so the menus light the right one.
 */
export type AgentDoor = "spend" | "bills" | "plan";
export const AGENT_DOORS: Record<AgentDoor, { label: string; href: string }> = {
  spend: { label: "صرفي", href: "/my-wallet/spending" },
  bills: { label: "اشتراكاتي", href: "/my-wallet/subscriptions" },
  plan: { label: "الاشتراك", href: "/demo/guard" },
};
export function agentDoor(loc: string): AgentDoor | null {
  const path = loc.split("?")[0].replace(/\/+$/, "");
  if (path === "/my-wallet/spending") return "spend";
  if (path === "/my-wallet/subscriptions") return "bills";
  if (path === "/demo/guard") return "plan";
  return null;
}
