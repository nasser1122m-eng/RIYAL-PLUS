// «مستشار البطاقات»: his cards, where to pay with each, and the wallet ريال+ suggests.
// The figures are sums of each card's published rate over his spending, under the card's published monthly cap
// where the catalogue holds one. They are estimates: the bank's own terms decide what is paid.
import { createServerFn } from "@/app/shim/start";
import { z } from "zod";
import { requireUser } from "@/app/lib/auth-middleware";
import { RATE_KEYS, buildCardMix } from "@/app/lib/card-advisor.server";
import { loadCardCatalog } from "@/app/lib/card-products.server";
import { annualSpendFrom, loadTransactions } from "@/app/lib/spend.server";

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);
const rateOf = (card, key) => Number(card[`reward_${key}`] || 0);
const round = (n) => Math.round(Number(n) || 0);
const pad = (n) => String(n).padStart(2, "0");

/** The next day of the month `day` falls on, from today, and how many days away it is. */
function nextDue(day) {
  const d = Number(day);
  if (!Number.isInteger(d) || d < 1 || d > 31) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const at = (y, m) => new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate()));
  let due = at(today.getFullYear(), today.getMonth());
  if (due < today) due = at(today.getFullYear(), today.getMonth() + 1);
  return { date: `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`, days: Math.round((due - today) / 86400000) };
}

/** Each kind of spending goes to the card that pays most for it; a card's total stops at its monthly cap. */
function allocate(cards, monthly, caps) {
  const rows = [];
  for (const key of RATE_KEYS) {
    const spend = Number(monthly[key] || 0);
    if (spend <= 0 || !cards.length) continue;
    const best = cards.reduce((top, card) => (!top || rateOf(card, key) > rateOf(top, key) ? card : top), null);
    const rate = rateOf(best, key);
    if (rate <= 0) continue;
    rows.push({ key, spend: round(spend), slug: best.slug, rate, gain: (spend * rate) / 100 });
  }
  const capped = new Set();
  for (const card of cards) {
    const cap = Number(caps[card.slug] || 0);
    const own = rows.filter((row) => row.slug === card.slug);
    const total = own.reduce((sum, row) => sum + row.gain, 0);
    if (cap > 0 && total > cap) {
      for (const row of own) row.gain = (row.gain * cap) / total;
      capped.add(card.slug);
    }
  }
  return { rows: rows.map((row) => ({ ...row, gain: round(row.gain) })), total: rows.reduce((sum, row) => sum + row.gain, 0), capped: [...capped] };
}

export const getCardsPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({}).optional())
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const user = context.user || {};
    const [catalog, products, transactions] = await Promise.all([
      loadCardCatalog(base44),
      base44.entities.CardProduct.list({ limit: 400 }),
      loadTransactions(base44, { sinceMonths: 4, limit: 3000 }),
    ]);
    const caps = Object.fromEntries(itemsOf(products).map((p) => [p.slug, Number(p.cashback_max_monthly || 0)]));

    // «آخر 90 يوم» ends on the last day his statements reach, not on today.
    const expenses = transactions.filter((tx) => tx.type !== "income" && tx.date);
    const last = expenses.reduce((latest, tx) => (tx.date > latest ? tx.date : latest), "");
    const from = last ? new Date(new Date(`${last}T00:00:00`).getTime() - 89 * 86400000).toISOString().slice(0, 10) : "";
    const windowed = expenses.filter((tx) => tx.date >= from);
    const { annual, days } = annualSpendFrom(windowed);
    const spendMonthly = Object.fromEntries(RATE_KEYS.map((key) => [key, (annual[key] || 0) / 12]));
    // What he says he spends a month, when he typed it on this page; otherwise what his statement says.
    const typedRaw = user.card_spend && typeof user.card_spend === "object" ? user.card_spend : null;
    const typedMonthly = Object.fromEntries(RATE_KEYS.map((key) => [key, Math.max(0, Number(typedRaw?.[key]) || 0)]));
    const hasTyped = Object.values(typedMonthly).some((value) => value > 0);
    const hasStatement = Object.values(spendMonthly).some((value) => value > 0);
    const monthly = hasTyped ? typedMonthly : spendMonthly;
    const hasSpend = hasTyped || hasStatement;

    const walletSlugs = Array.isArray(user.card_wallet) ? user.card_wallet : [];
    const details = user.card_details && typeof user.card_details === "object" ? user.card_details : {};
    const mine = catalog.filter((card) => card.slug && walletSlugs.includes(card.slug));
    const face = (card) => ({ slug: card.slug, name: card.name, issuer: card.issuer, color: card.color, image: card.image_url, annual_fee: Number(card.annual_fee || 0) });

    const cards = mine.map((card) => {
      const saved = details[card.slug] || {};
      const limit = Number(saved.limit || 0);
      const owed = Number(saved.owed || 0);
      return { ...face(card), limit, owed, available: limit > 0 ? Math.max(0, limit - owed) : null, due: nextDue(saved.dueDay), dueDay: saved.dueDay ?? null, savedAt: saved.at ?? null };
    });
    const nearest = cards.filter((card) => card.due).sort((a, b) => a.due.days - b.due.days)[0] ?? null;

    // Where to pay with each of his own cards, on that spending.
    const use = allocate(mine, monthly, caps);

    // The wallet ريال+ suggests, on the same spending.
    const annualOf = Object.fromEntries(RATE_KEYS.map((key) => [key, (monthly[key] || 0) * 12]));
    const mix = buildCardMix(catalog, annualOf, { maxCards: 3, baselineRate: 0 });
    const picked = mix.cards.map((row) => catalog.find((card) => card.id === row.id)).filter(Boolean);
    const suggestedUse = allocate(picked, monthly, caps);
    const mineOnBasis = allocate(mine, monthly, caps);
    const feesMonthly = (list) => list.reduce((sum, card) => sum + Number(card.annual_fee || 0), 0) / 12;
    const suggestedNet = round(suggestedUse.total - feesMonthly(picked));
    const mineNet = round(mineOnBasis.total - feesMonthly(mine));
    const suggested = picked
      .map((card) => {
        const own = suggestedUse.rows.filter((row) => row.slug === card.slug);
        return { ...face(card), apply_url: card.apply_url, keep: walletSlugs.includes(card.slug), gain: own.reduce((sum, row) => sum + row.gain, 0), cats: own.map((row) => row.key), capped: suggestedUse.capped.includes(card.slug) };
      })
      .filter((card) => card.cats.length > 0);

    return {
      spend: {
        source: hasTyped ? "typed" : hasStatement ? "statement" : "none",
        keys: RATE_KEYS,
        monthly: Object.fromEntries(RATE_KEYS.map((key) => [key, round(monthly[key])])),
        statement: hasStatement ? Object.fromEntries(RATE_KEYS.map((key) => [key, round(spendMonthly[key])])) : null,
        total: round(RATE_KEYS.reduce((sum, key) => sum + (monthly[key] || 0), 0)),
      },
      hasSpend,
      days,
      through: last || null,
      cards,
      walletSlugs,
      nearest: nearest ? { name: nearest.name, owed: nearest.owed, due: nearest.due } : null,
      use: { rows: use.rows, total: round(use.total), fees: round(feesMonthly(mine)), net: round(use.total - feesMonthly(mine)), capped: use.capped },
      suggestion: { cards: suggested, net: suggestedNet, mineNet, better: suggestedNet > mineNet },
      catalog,
    };
  });
