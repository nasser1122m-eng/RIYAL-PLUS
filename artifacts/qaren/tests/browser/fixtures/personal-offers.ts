import { expect, type Page } from "@playwright/test";
import { LOYALTY_OFF } from "./loyalty";

export const card = {
  id: 91001, slug: "personal-fixture-card", nameAr: "بطاقة الحساب التجريبي",
  status: "active", bank: { id: 91001, nameAr: "بنك الاختبار" },
  imageUrl: null, categories: ["cashback"], benefitsAr: [], earnRates: {},
  annualFee: 0, cashbackRate: 1,
};
export const offers = [1, 2, 3, 4].map(n => ({
  id: 92000 + n, titleAr: `عرض الحساب الأول ${n}`,
  company: { id: 93001, slug: "fixture-company", nameAr: "متجر الاختبار", logoUrl: null },
  discountValueAr: null, badges: [], daysLeft: null, category: "shopping",
  maxDiscount: null, minSpend: null, eligibleCards: [card], termsAr: [],
}));

// Browser-only Clerk contract fixture. No production auth bypass, Clerk account,
// session credential, or database write. Real Clerk login is verified separately.
const clerkFixture = `
import React from "/node_modules/.vite/deps/react.js";
const { useSyncExternalStore } = React;
const subscribe = cb => { window.addEventListener("fixture-auth", cb); return () => window.removeEventListener("fixture-auth", cb); };
// Stable across renders; returns a token only when a spec opts in with window.__fixtureToken.
const getToken = async () => window.__fixtureToken ?? null;
export function useAuth() {
  const userId = useSyncExternalStore(subscribe, () => window.__fixtureUser);
  return { isLoaded: true, isSignedIn: !!userId, userId, getToken };
}
export function useUser() {
  const auth = useAuth();
  return { ...auth, user: auth.userId ? { id: auth.userId, firstName: "Fixture", fullName: "Fixture User", primaryEmailAddress: {emailAddress: "fixture@example.invalid"} } : null };
}
export const ClerkProvider = ({children}) => children;
export const SignIn = () => null;
export const SignUp = () => null;
export const SignInButton = ({children}) => children;
export const useClerk = () => ({signOut: () => { window.__fixtureUser = null; window.dispatchEvent(new Event("fixture-auth")); }});
`;

export async function setAccount(page: Page, userId: string | null) {
  await page.evaluate(id => {
    (window as unknown as { __fixtureUser: string | null }).__fixtureUser = id;
    window.dispatchEvent(new Event("fixture-auth"));
  }, userId);
}

/** Browser-only signed-in/out state for any page; the page's own API mocks stay with the caller. */
export async function fixtureAuth(page: Page, userId: string | null) {
  await page.addInitScript(id => {
    (window as unknown as { __fixtureUser: string | null }).__fixtureUser = id;
  }, userId);
  await page.route("**/node_modules/.vite/deps/@clerk_react.js*", route =>
    route.fulfill({ contentType: "application/javascript", body: clerkFixture }));
}

export async function personalOffersFixture(page: Page, userId: string | null = "fixture-a") {
  const state = {
    userId,
    savedCards: true,
    offers,
    failOffers: false,
    holdOffers: null as Promise<void> | null,
    holdCards: null as Promise<void> | null,
    requests: [] as string[],
  };
  await page.addInitScript(id => {
    (window as unknown as { __fixtureUser: string | null }).__fixtureUser = id;
  }, userId);
  await page.route("**/node_modules/.vite/deps/@clerk_react.js*", route =>
    route.fulfill({ contentType: "application/javascript", body: clerkFixture }));
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    state.requests.push(path);
    // Fail closed: never let a fixture accidentally read or mutate real accounts.
    expect(route.request().method()).toBe("GET");
    let body: unknown;
    if (path === "/api/home") body = {
      topCashbackCard: card, bestTravelCard: null, bestOffer: null, mostViewedOffer: null,
      endingSoon: [], trending: [], newestOffers: [], topCompanies: [], featuredPlatform: null,
    };
    else if (path === "/api/cards") body = [card];
    else if (path === "/api/me/cards") {
      body = state.savedCards ? [{ id: 94001, cardId: card.id, card }] : [];
      await state.holdCards;
    } else if (path === "/api/me/offers") {
      body = state.offers;
      const fails = state.failOffers;
      await state.holdOffers;
      if (fails) return route.fulfill({ status: 503, json: { error: "Fixture failure" } });
    } else if (path === "/api/me") body = { id: state.userId, role: "user" };
    else if (path === "/api/me/favorites") body = { items: [] };
    else if (path === "/api/me/email-digest") body = { enabled: false, email: "fixture@example.test", optedInAt: null, inviteShown: true, lastSentAt: null };
    // The homepage «السوق اليوم» section reads public market data only.
    else if (path === "/api/market/snapshot") body = { updatedAt: null, groups: [] };
    else if (path === "/api/loyalty/program") body = LOYALTY_OFF;
    else if (path === "/api/me/points") return route.fulfill({ status: 404, json: { error: "off" } });
    else throw new Error(`Unexpected fixture request: ${path}`);
    await route.fulfill({ json: body });
  });
  return state;
}
