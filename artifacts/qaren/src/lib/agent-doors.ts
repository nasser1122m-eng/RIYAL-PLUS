/**
 * The site as Nasser drew it on 20 Nov 2026 (17:30): the wallet, the offers, his spending, his subscriptions, and the
 * subscription itself. The last three are rooms of the money agent (/demo), which today runs on the sample customer.
 * A /demo address belongs to exactly one of the three doors, so the menus light the right one.
 */
export type AgentDoor = "spend" | "bills" | "plan";
export const AGENT_DOORS: Record<AgentDoor, { label: string; href: string }> = {
  spend: { label: "صرفك", href: "/demo" },
  bills: { label: "اشتراكاتك", href: "/demo/alternatives" },
  plan: { label: "الاشتراك", href: "/demo/guard" },
};
export function agentDoor(loc: string): AgentDoor | null {
  const path = loc.split("?")[0];
  if (path !== "/demo" && !path.startsWith("/demo/")) return null;
  if (path.startsWith("/demo/alternatives")) return "bills";
  if (path.startsWith("/demo/guard")) return "plan";
  return "spend";
}
