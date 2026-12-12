// His cards between this device and his account (12 Dec 2026). The server keeps them as it did before the new
// look (GET/PUT /api/me/wallet): `ids` are the cards he holds, `plan` the best cards ريال+ showed him.
// The device keeps cards by their slug; the account by their number: the catalogue says which is which.
// Nothing here is a condition: any failure leaves the device as it was, and says «failed».
import { base44, currentUser } from "@/app/api/base44Client";

const LAST = "rp5.account.cards";
const PREF = { cashback: "cash", miles: "miles", points: "points" };
const CATS = ["dining", "groceries", "fuel", "online", "shopping", "travel", "international"];

const same = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** What to do, from what each side holds and what was last copied. Pure, so it can be checked on its own. */
export function direction(local, account, last) {
  const mine = local.ids.length > 0 || local.plan.length > 0;
  const theirs = Boolean(account) && (account.ids.length > 0 || account.plan.length > 0);
  if (!mine && !theirs) return "none";
  if (!mine) return "pull";
  if (!theirs) return "push";
  if (same(local.ids, account.ids) && same(local.plan, account.plan)) return "none";
  // The device still holds what was last copied, so the account changed elsewhere: take the account's.
  if (last && same(local.ids, last.ids) && same(local.plan, last.plan)) return "pull";
  return "push";
}

function readLast() {
  try {
    const value = JSON.parse(localStorage.getItem(LAST) || "null");
    return value && Array.isArray(value.ids) && Array.isArray(value.plan) ? value : null;
  } catch {
    return null;
  }
}

function writeLast(value) {
  try {
    localStorage.setItem(LAST, JSON.stringify(value));
  } catch {
    // a device that keeps nothing: the next visit copies again
  }
}

/** Forget what was copied: on sign-out, so the next account on this device starts clean. */
export function forgetSync() {
  try {
    localStorage.removeItem(LAST);
  } catch {
    // nothing kept
  }
}

async function catalogue() {
  const response = await fetch("/api/cards", { cache: "force-cache" });
  if (!response.ok) throw new Error("catalogue");
  const cards = await response.json();
  const idOf = new Map();
  const slugOf = new Map();
  for (const card of Array.isArray(cards) ? cards : []) {
    if (card?.slug && Number.isSafeInteger(card.id)) {
      idOf.set(card.slug, card.id);
      slugOf.set(card.id, card.slug);
    }
  }
  return { idOf, slugOf };
}

/**
 * Copies his cards the right way. `planSlugs` are the best cards on the screen now (kept with his account).
 * Answers "saved", "pulled", "none" or "failed".
 */
export async function syncCards({ planSlugs } = {}) {
  try {
    const { idOf, slugOf } = await catalogue();
    const me = currentUser();
    const toIds = (slugs) => (Array.isArray(slugs) ? slugs.map((slug) => idOf.get(slug)).filter(Boolean) : []);
    const toSlugs = (ids) => (Array.isArray(ids) ? ids.map((id) => slugOf.get(id)).filter(Boolean) : []);
    const local = { ids: toIds(me.card_wallet), plan: toIds(planSlugs ?? me.card_plan) };

    const read = await fetch("/api/me/wallet", { credentials: "include", cache: "no-store" });
    if (!read.ok) return "failed";
    const held = (await read.json())?.wallet?.choice;
    const account = held ? { ids: held.ids || [], plan: held.plan || [] } : null;

    const way = direction(local, account, readLast());
    if (way === "none") {
      if (account) writeLast(account);
      return "none";
    }
    if (way === "pull") {
      await base44.auth.updateMe({ card_wallet: toSlugs(account.ids), card_plan: toSlugs(account.plan) });
      writeLast(account);
      return "pulled";
    }

    const spend = me.card_spend && typeof me.card_spend === "object" ? me.card_spend : {};
    const amounts = {};
    let total = 0;
    for (const [key, value] of Object.entries(spend)) {
      const amount = Math.round(Number(value) || 0);
      if (amount <= 0) continue;
      total += amount;
      if (CATS.includes(key)) amounts[key] = amount;
    }
    const body = {
      choice: { ids: local.ids, plan: local.plan, amounts, pref: PREF[me.card_reward] || "best", ...(total >= 500 ? { total } : {}) },
      asked: true,
      estimate: false,
      savedAt: Date.now(),
    };
    const write = await fetch("/api/me/wallet", { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!write.ok) return "failed";
    if (planSlugs) await base44.auth.updateMe({ card_plan: planSlugs });
    writeLast(local);
    return "saved";
  } catch {
    return "failed";
  }
}
