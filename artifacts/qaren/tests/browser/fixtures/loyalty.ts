import type { Route } from "@playwright/test";

/** The points program switched off, so catalogue tests keep their own layout and data. */
export const LOYALTY_OFF = {
  enabled: false,
  rules: {
    card: { pointsPerSar: 2, floor: 300, cap: 3000 },
    loan: { tiers: [{ upTo: 50000, points: 500 }], above: 3000, cap: 3000 },
    insurance: { pointsPer100: 10, floor: 200, cap: 2000 },
    platform: { flat: 500 },
    codeExpiryDays: 90,
  },
  cards: [],
  overrides: [],
  termsAr: "",
};

/** Answers the points requests every page makes; returns null for anything else. */
export function fulfillLoyalty(route: Route, url: URL): Promise<void> | null {
  if (url.pathname === "/api/loyalty/program") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(LOYALTY_OFF) });
  if (url.pathname === "/api/me/points") return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "off" }) });
  return null;
}
