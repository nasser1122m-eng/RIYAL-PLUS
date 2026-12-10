// «مستشار البطاقات»: his cards, where to pay with each, and the wallet ريال+ suggests.
// The figures are sums of each cashback card's published rate over his spending, under the card's monthly cap
// and, for the cards whose terms we read (lib/card-terms.js), its minimum spend, tiers and caps a kind.
// A points or miles card gets no riyal figure: its bank does not publish what a point is worth.
// They are estimates: the bank's own terms decide what is paid.
import { createServerFn } from "@/app/shim/start";
import { z } from "zod";
import { requireUser } from "@/app/lib/auth-middleware";
import { RATE_KEYS } from "@/app/lib/card-advisor.server";
import { termsOf } from "@/app/lib/card-terms";
import { RATE_MAP, loadCardCatalog } from "@/app/lib/card-products.server";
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

const tierOf = (terms, onCard) => (terms?.tiers ? terms.tiers.reduce((found, tier) => (onCard >= tier.min ? tier : found), null) : null);

/** For a card that lets him pick kinds for higher rates: the rate of each kind, the highest going to where he spends most. */
function chosenRates(card, monthly) {
  const choose = termsOf(card.slug)?.choose;
  if (!choose) return null;
  const ranked = choose.keys.filter((key) => Number(monthly[key] || 0) > 0).sort((a, b) => Number(monthly[b]) - Number(monthly[a]));
  return Object.fromEntries(ranked.map((key, index) => [key, choose.rates[index] ?? 0]).filter(([, rate]) => rate > 0));
}

/** What a card pays for a kind, in percent, when `onCard` riyals a month are spent on it. */
function rateOn(card, key, onCard, monthly) {
  if (!card.riyal_known) return 0;
  const terms = termsOf(card.slug);
  if (!terms) return rateOf(card, key);
  if (terms.zero?.includes(key)) return 0;
  if (terms.minSpend && onCard < terms.minSpend) return 0;
  if (terms.tiers && terms.tierKeys.includes(key)) return tierOf(terms, onCard)?.rate ?? 0;
  const chosen = terms.choose ? chosenRates(card, monthly)?.[key] : null;
  return chosen ?? rateOf(card, key);
}

/**
 * Each kind of spending goes to the card that pays most for it, counting what each card asks for: a card's rate
 * can depend on how much is put on it, so the split is settled over a few passes. A kind stops at its own cap,
 * and a card's total at its monthly cap.
 */
function allocate(cards, monthly, caps) {
  const keys = RATE_KEYS.filter((key) => Number(monthly[key] || 0) > 0);
  const counted = cards.filter((card) => card.riyal_known);
  if (!counted.length || !keys.length) return { rows: [], total: 0, capped: [] };
  const all = keys.reduce((sum, key) => sum + Number(monthly[key]), 0);
  // First pass: as if everything went on each card; then on what really lands on it.
  let on = Object.fromEntries(counted.map((card) => [card.slug, all]));
  let pick = {};
  for (let pass = 0; pass < 5; pass += 1) {
    const next = {};
    for (const key of keys) {
      const spend = Number(monthly[key]);
      let best = null;
      for (const card of counted) {
        const total = pick[key] === card.slug || pass === 0 ? on[card.slug] : on[card.slug] + spend;
        const rate = rateOn(card, key, total, monthly);
        if (!best || rate > best.rate || (rate === best.rate && pick[key] === card.slug)) best = { slug: card.slug, rate };
      }
      next[key] = best.slug;
    }
    pick = next;
    on = Object.fromEntries(counted.map((card) => [card.slug, keys.reduce((sum, key) => sum + (pick[key] === card.slug ? Number(monthly[key]) : 0), 0)]));
  }
  const capped = new Set();
  const rows = [];
  for (const key of keys) {
    const card = counted.find((one) => one.slug === pick[key]);
    const rate = rateOn(card, key, on[card.slug], monthly);
    if (rate <= 0) continue;
    const spend = Number(monthly[key]);
    let gain = (spend * rate) / 100;
    const terms = termsOf(card.slug);
    const tier = tierOf(terms, on[card.slug]);
    // The cap of a kind: the tier's when the kind is one of the tier's, else the card's own for that kind.
    const kindCap = Number((tier?.cap && terms.tierKeys.includes(key) ? tier.cap : terms?.caps?.[key]) || 0);
    if (kindCap > 0 && gain > kindCap) {
      gain = kindCap;
      capped.add(card.slug);
    }
    rows.push({ key, spend: round(spend), slug: card.slug, rate, gain });
  }
  for (const card of counted) {
    const terms = termsOf(card.slug);
    const cap = Number(tierOf(terms, on[card.slug])?.total || (terms?.noTotal ? 0 : caps[card.slug]) || 0);
    const own = rows.filter((row) => row.slug === card.slug);
    const total = own.reduce((sum, row) => sum + row.gain, 0);
    if (cap > 0 && total > cap) {
      for (const row of own) row.gain = (row.gain * cap) / total;
      capped.add(card.slug);
    }
  }
  return { rows: rows.map((row) => ({ ...row, gain: round(row.gain) })), total: rows.reduce((sum, row) => sum + row.gain, 0), capped: [...capped] };
}

const feesMonthly = (list) => list.reduce((sum, card) => sum + Number(card.annual_fee || 0), 0) / 12;

/** Up to three cashback cards that leave him the most a month after their fees, each one earning its place. */
function suggestWallet(catalog, monthly, caps, kind = "cashback") {
  const pool = catalog.filter((card) => card.reward_kind === kind && card.riyal_known && card.is_active !== false && card.card_type !== "debit" && RATE_KEYS.some((key) => rateOf(card, key) > 0));
  const net = (list) => allocate(list, monthly, caps).total - feesMonthly(list);
  const picked = [];
  for (let i = 0; i < 3; i += 1) {
    const now = picked.length ? net(picked) : 0;
    let best = null;
    for (const card of pool) {
      if (picked.includes(card)) continue;
      const gain = net([...picked, card]) - now;
      if (!best || gain > best.gain) best = { card, gain };
    }
    if (!best || best.gain < 1) break;
    picked.push(best.card);
  }
  return picked;
}

/** The rows of one wallet, gathered a card. */
function byCard(rows) {
  const map = new Map();
  for (const row of rows) {
    const one = map.get(row.slug) || { slug: row.slug, gain: 0, cats: [] };
    one.gain += row.gain;
    one.cats.push({ key: row.key, rate: row.rate, gain: row.gain });
    map.set(row.slug, one);
  }
  return [...map.values()].map((one) => ({ ...one, cats: one.cats.sort((a, b) => b.rate - a.rate || b.gain - a.gain) })).sort((a, b) => b.gain - a.gain);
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

    // A card of his with no riyal figure has its fee left out of the comparison too.
    const mineCounted = mine.filter((card) => card.riyal_known);
    const mineNet = round(use.total - feesMonthly(mineCounted));

    const raw = new Map(itemsOf(products).map((product) => [product.slug, product]));

    /** The best wallet of one kind of return that is counted in riyals, as the page shows it. */
    const walletOf = (kind) => {
      const picked = suggestWallet(catalog, monthly, caps, kind);
      const used = allocate(picked, monthly, caps);
      const net = round(used.total - feesMonthly(picked));
      const list = byCard(used.rows)
        .map((one) => {
          const card = picked.find((item) => item.slug === one.slug);
          const terms = termsOf(card.slug);
          return {
            ...face(card),
            apply_url: /^https:\/\//.test(card.apply_url || "") ? card.apply_url : null,
            keep: walletSlugs.includes(card.slug),
            gain: round(one.gain),
            cats: one.cats.map((cat) => cat.key),
            capped: used.capped.includes(card.slug),
            program: card.points_program || null,
            welcome: termsOf(card.slug)?.welcomeAr || raw.get(card.slug)?.welcome_bonus_ar || null,
            note: terms?.noteAr ?? null,
            readOn: terms?.readOn ?? null,
          };
        })
        .filter((card) => card.gain > 0);
      return { unit: "sar", cards: list, net, mine: mineNet, counted: mineCounted.length > 0, better: net > mineNet };
    };

    // Miles are counted in miles: what a card collects a month on his spending, by the rate its bank publishes
    // a kind. They are not turned into riyals, and one card is shown at a time (miles of two programs do not add up).
    // Miles a riyal for a kind: the bank's page where we read it today, else the catalogue's.
    const milesRate = (card, key) => {
      const terms = termsOf(card.slug);
      if (terms?.zero?.includes(key)) return 0;
      if (terms?.miles) return key === "international" ? terms.miles.international : terms.miles.local;
      return Number(raw.get(card.slug)?.[RATE_MAP[key]] || 0);
    };
    const milesOf = (card) => RATE_KEYS.reduce((sum, key) => sum + Number(monthly[key] || 0) * milesRate(card, key), 0);
    const milesCards = catalog
      .filter((card) => card.reward_kind === "miles" && card.is_active !== false)
      .map((card) => ({ card, miles: milesOf(card) }))
      .filter((row) => row.miles > 0)
      .sort((a, b) => b.miles - a.miles || a.card.annual_fee - b.card.annual_fee);
    const mineMiles = mine.filter((card) => card.reward_kind === "miles").map((card) => ({ card, miles: milesOf(card) })).sort((a, b) => b.miles - a.miles)[0] ?? null;
    const milesBest = {
      unit: "miles",
      cards: milesCards.slice(0, 3).map(({ card, miles }) => ({
        ...face(card),
        apply_url: /^https:\/\//.test(card.apply_url || "") ? card.apply_url : null,
        keep: walletSlugs.includes(card.slug),
        gain: round(miles),
        cats: [],
        capped: false,
        program: card.miles_program || null,
        welcome: termsOf(card.slug)?.welcomeAr || raw.get(card.slug)?.welcome_bonus_ar || null,
        note: termsOf(card.slug)?.noteAr ?? null,
        readOn: termsOf(card.slug)?.readOn ?? null,
      })),
      net: round(milesCards[0]?.miles || 0),
      mine: round(mineMiles?.miles || 0),
      counted: Boolean(mineMiles),
      better: round(milesCards[0]?.miles || 0) > round(mineMiles?.miles || 0),
    };

    const best = { cashback: walletOf("cashback"), points: walletOf("points"), miles: milesBest };
    const count = (kind) => catalog.filter((card) => card.reward_kind === kind && card.is_active !== false).length;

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
      use: {
        rows: use.rows,
        cards: byCard(use.rows).map((one) => ({ ...one, gain: round(one.gain), note: termsOf(one.slug)?.noteAr ?? null })),
        // His cards with no riyal figure (miles, or points with no published value): named.
        unknown: mine.filter((card) => !card.riyal_known).map((card) => card.name),
        total: round(use.total),
        fees: round(feesMonthly(mine.filter((card) => card.riyal_known))),
        net: round(use.total - feesMonthly(mine.filter((card) => card.riyal_known))),
        capped: use.capped,
      },
      // The best cards for each kind of return he can choose, and how his own compare in the same unit.
      best,
      // How many cards of each kind the catalogue holds, and how many points cards have a published point value.
      kinds: { cashback: count("cashback"), points: count("points"), miles: count("miles"), pointsValued: catalog.filter((card) => card.reward_kind === "points" && card.riyal_known && card.is_active !== false).length },
      reward: ["cashback", "points", "miles"].includes(user.card_reward) ? user.card_reward : "cashback",
      catalog,
    };
  });
