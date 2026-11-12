import type { CbEvent, Claim, RequestRow, Shop, Store } from "./types";

/** The store in memory: for the engine's tests and the local preview. Same behaviour as the SQL store. */
export function createMemoryStore(seed: { shops?: Shop[]; requests?: RequestRow[] } = {}): Store & { shops: Shop[]; claims: Claim[]; events: CbEvent[] } {
  const shops: Shop[] = [...(seed.shops ?? [])];
  const claims: Claim[] = [];
  const events: CbEvent[] = [];
  const customers = new Map<string, Date>();
  let nextShop = Math.max(0, ...shops.map((s) => s.id)) + 1;
  let nextClaim = 1;
  let nextEvent = 1;
  const copy = <T>(v: T): T => structuredClone(v);

  return {
    shops,
    claims,
    events,
    async activeShops() {
      return copy(shops.filter((s) => s.status === "active"));
    },
    async allShops() {
      return copy(shops);
    },
    async shopById(id) {
      return copy(shops.find((s) => s.id === id) ?? null);
    },
    async shopByKey(key) {
      return copy(shops.find((s) => s.shopKey === key) ?? null);
    },
    async shopByTableCode(code) {
      return copy(shops.find((s) => s.tableCode === code) ?? null);
    },
    async insertShop(shop, now) {
      const saved: Shop = { ...shop, id: nextShop++, addressAr: null, mapUrl: null, invoiceClock: "unknown", createdAt: now };
      shops.push(saved);
      return copy(saved);
    },
    async updateShop(id, patch) {
      const shop = shops.find((s) => s.id === id);
      if (shop) Object.assign(shop, patch);
    },
    async touchCustomer(id, now) {
      customers.set(id, now);
    },
    async addEvent(event) {
      const saved = { ...event, id: nextEvent++ };
      events.push(saved);
      return copy(saved);
    },
    async eventsOf(customerId, since) {
      return copy(events.filter((e) => e.customerId === customerId && e.createdAt >= since));
    },
    async claimByInvoiceKey(key) {
      return copy(claims.find((c) => c.invoiceKey === key) ?? null);
    },
    async claimById(id) {
      return copy(claims.find((c) => c.id === id) ?? null);
    },
    async insertClaim(claim) {
      if (claims.some((c) => c.invoiceKey === claim.invoiceKey)) throw new Error("duplicate invoice key");
      const saved = { ...claim, id: nextClaim++ };
      claims.push(saved);
      return copy(saved);
    },
    async claimsOfCustomer(customerId) {
      return copy(claims.filter((c) => c.customerId === customerId));
    },
    async claimsOfShop(shopId, limit) {
      return copy(claims.filter((c) => c.shopId === shopId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit));
    },
    async setClaimStatus(id, status, now) {
      const claim = claims.find((c) => c.id === id);
      if (claim) Object.assign(claim, { status, decidedAt: now });
    },
    async confirmDue(before, now) {
      for (const c of claims) if (c.status === "pending" && c.createdAt < before) Object.assign(c, { status: "confirmed", decidedAt: now });
    },
    async requests(limit) {
      return copy((seed.requests ?? []).slice(0, limit));
    },
  };
}
