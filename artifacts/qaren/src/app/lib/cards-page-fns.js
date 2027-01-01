// «مستشار البطاقات»: his cards, where to pay with each, and the wallet ريال+ suggests.
// The figures are sums of each cashback card's published rate over his spending, under the card's monthly cap
// and, for the cards whose terms we read (lib/card-terms.js), its minimum spend, tiers and caps a kind.
// A points or miles card gets no riyal figure: its bank does not publish what a point is worth. (1 Jan 2027: a
// points card whose bank publishes what a point pays in cash is counted in riyals, at that value, and the page
// says so beside its figure; lib/point-cash.js.)
// They are estimates: the bank's own terms decide what is paid.
import { createServerFn } from "@/app/shim/start";
import { z } from "zod";
import { requireUser } from "@/app/lib/auth-middleware";
import { RATE_KEYS } from "@/app/lib/card-advisor.server";
import { MAX_CARDS, allocate, banksOf, feesMonthly, payGuide, poolOf, suggestWallet, swapsFor } from "@/app/lib/cards-engine";
import { acceptLine, conditionsOf } from "@/app/lib/card-conditions";
import { termsOf } from "@/app/lib/card-terms";
import { standingWelcome } from "@/app/lib/welcome-offer";
import { RATE_MAP, loadCardCatalog } from "@/app/lib/card-products.server";
import { annualSpendFrom, loadTransactions } from "@/app/lib/spend.server";
import { cleanCardSwitch } from "@/lib/gains";

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);
const rateOf = (card, key) => Number(card[`reward_${key}`] || 0);
const round = (n) => Math.round(Number(n) || 0);
const pad = (n) => String(n).padStart(2, "0");

/** Kinds of return whose answer is held back for now. 27 Dec 2026, the owner: «let the points and miles result in
 *  the website, to be soon till we fix it». Why: 74 of the 81 points cards have no published riyal value for a
 *  point, so only 7 were ranked, and the order of the miles cards was not reviewed. The sums below still run for
 *  both kinds, so emptying this list brings them back as they were. */
export const REWARDS_SOON = ["points", "miles"];

/** A list of names he chose (banks, cards), as kept on his device: text only, each once, no longer than `max`. */
const namesIn = (value, max = 60) => (Array.isArray(value) ? [...new Set(value.filter((one) => typeof one === "string" && one))].slice(0, max) : []);

/**
 * Whole riyals that add up to the whole-riyal total the page shows over them: each figure is its own, rounded
 * down or up. Rounded one by one, two cards' figures could miss the total they are added to by a riyal, and a
 * visitor who adds them up would find the page wrong.
 */
function wholeTo(values, total) {
  const out = values.map((value) => Math.floor(value));
  let left = Math.round(total) - out.reduce((sum, value) => sum + value, 0);
  const order = values.map((value, index) => [value - Math.floor(value), index]).sort((a, b) => b[0] - a[0]);
  for (const [, index] of order) {
    if (left <= 0) break;
    out[index] += 1;
    left -= 1;
  }
  return out;
}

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
    const [rawCatalog, products, transactions] = await Promise.all([
      loadCardCatalog(base44),
      base44.entities.CardProduct.list({ limit: 400 }),
      loadTransactions(base44, { sinceMonths: 4, limit: 3000 }),
    ]);
    // The yearly fee as he pays it: the catalogue's reading of the bank's page (with the 15% added where the page
    // prints the fee before VAT), or the figure written with the card's terms when we read it there with VAT.
    const catalog = rawCatalog.map((card) => (termsOf(card.slug)?.fee != null ? { ...card, annual_fee: termsOf(card.slug).fee, fee_known: true, fee_vat: "included" } : card));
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

    const https = (url) => (/^https:\/\//.test(url || "") ? url : null);
    const walletSlugs = Array.isArray(user.card_wallet) ? user.card_wallet : [];
    const details = user.card_details && typeof user.card_details === "object" ? user.card_details : {};
    const mine = catalog.filter((card) => card.slug && walletSlugs.includes(card.slug));
    // `fee_known: false` is a card whose bank publishes no yearly fee: the page says so, and never «بدون رسوم».
    // `prepaid`: a card loaded with his own money. It is said beside a suggested card and each card offered in its
    // place, because to someone a bank refused a credit card it is the difference that matters.
    // 1 Jan 2027, the owner: «now lets do 1,4», then «abn». `points`: a points card counted in cash, with its
    // programme, what a riyal earns, what a point pays and the bank's page that says so; null for every other card.
    // `accept`: what the bank's page says about who can take the card (lib/card-conditions.js), the line beside
    // the card and the fuller wording with its source; null when that page has not been read.
    const acceptOf = (slug) => {
      const one = conditionsOf(slug);
      return one ? { line: acceptLine(slug), short: one.shortAr, full: one.fullAr, salary: one.salary, source: https(one.source), readOn: one.readOn } : null;
    };
    const face = (card) => ({
      slug: card.slug,
      name: card.name,
      issuer: card.issuer,
      color: card.color,
      image: card.image_url,
      annual_fee: Number(card.annual_fee || 0),
      fee_known: card.fee_known !== false,
      prepaid: card.card_type === "prepaid",
      points: card.point_cash ? { ...card.point_cash, source: https(card.point_cash.source) } : null,
      accept: acceptOf(card.slug),
    });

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

    /**
     * Three links a card can carry, and they are not the same thing (23 Dec 2026). Of the 155 «apply» links in the
     * catalogue, 85 are one form shared by several cards of a bank (one of them by thirteen), so the link a visitor
     * is given first is the card's own page: the one the catalogue read. The page its terms were read from is named
     * as the source, and the bank's form is offered apart when it is a different address.
     */
    const pageOf = (card) => https(raw.get(card.slug)?.source_url) || https(termsOf(card.slug)?.source) || https(card.apply_url);
    /** The day a card's figures were last read: the later of its terms' reading and the catalogue's own. */
    const seenOf = (card) => [termsOf(card.slug)?.readOn, String(raw.get(card.slug)?.updated_at || "").slice(0, 10)].filter(Boolean).sort().pop() || null;
    /**
     * Whether a card's yearly fee is known with its VAT: the bank's page prints it with VAT, or before VAT (the 15%
     * is then added). False when the page does not say, and the page then tells him to check.
     */
    const feeReadOf = (card) => termsOf(card.slug)?.fee != null || card.fee_vat === "included" || card.fee_vat === "excluded";
    const termsPageOf = (card) => https(termsOf(card.slug)?.source) || pageOf(card);
    const formOf = (card) => {
      const url = https(card.apply_url);
      return url && url !== pageOf(card) ? url : null;
    };
    /**
     * The sum behind a card's figure, a kind: what he spends, the rate, what it pays, and whether a cap cut it.
     * The page shows it under «الشرح», so every figure can be checked by hand.
     */
    const sumOf = (one) =>
      one.cats.map((cat) => {
        const spend = Number(monthly[cat.key] || 0);
        return { key: cat.key, spend: round(spend), rate: cat.rate, gain: round(cat.gain), cut: cat.gain < (spend * cat.rate) / 100 - 0.5 };
      });

    /**
     * «وين أدفع؟» for one set of cards: each place with the card to pay with there, as the page draws it
     * (lib/cards-engine.js, payGuide).
     */
    const payOf = (list) =>
      payGuide(list, monthly, caps).map((row) => {
        const card = row.slug ? list.find((item) => item.slug === row.slug) : null;
        return card ? { ...row, name: card.name, issuer: card.issuer, color: card.color, image: card.image_url } : row;
      });

    // What he asked of the suggestion, kept on his device. 29 Dec 2026: no yearly fee, and one card only.
    // 1 Jan 2027, the owner: «people cant shose the banks they want the cards from, they cant look for other
    // options when the banks refuse to give this cards»: the banks he wants cards from (none chosen: every bank),
    // and the cards he set aside (the bank refused him, or he does not want them).
    const bankSlugs = new Set(catalog.map((card) => card.bank_slug));
    const cardSlugs = new Set(catalog.map((card) => card.slug));
    // 1 Jan 2027 (the owner's «abn» to «رغبة مسبقة الدفع فقط»): only cards he loads with his own money.
    const wants = {
      free: Boolean(user.card_wants?.free),
      one: Boolean(user.card_wants?.one),
      // 1 Jan 2027, 19:58: «مسبقة الدفع فقط» went off the page with everything the owner did not name. A visitor who
      // ticked it between 18:43 and then has no way to untick it, so it is not applied; the engine still knows it.
      prepaid: false,
      banks: namesIn(user.card_wants?.banks).filter((slug) => bankSlugs.has(slug)),
      skip: namesIn(user.card_wants?.skip).filter((slug) => cardSlugs.has(slug)),
    };
    // The cards he chose himself in place of a suggested one («بدّلها»), when he did.
    const chosen = namesIn(user.card_wants?.pick, MAX_CARDS);
    const netOf = (list) => (list.length ? allocate(list, monthly, caps).total - feesMonthly(list) : 0);

    /** The wallet of one kind of return that is counted in riyals, as the page shows it: the engine's, or his own choice. */
    const walletOf = (kind) => {
      const suggested = suggestWallet(catalog, monthly, caps, kind, wants);
      // His own choice stands only while each of its cards can still be suggested under what he asks: a card he
      // then set aside, a bank he then left out, or «بدون رسوم» ticked after it, and the engine's answer returns.
      const pool = poolOf(catalog, kind, wants);
      const own = chosen.length > 0 && chosen.length <= (wants.one ? 1 : MAX_CARDS) ? chosen.map((slug) => pool.find((card) => card.slug === slug)) : [];
      const same = own.length === suggested.length && own.every((card) => card && suggested.includes(card));
      const custom = own.length > 0 && own.every(Boolean) && !same;
      const picked = custom ? own : suggested;
      const used = allocate(picked, monthly, caps);
      const net = round(used.total - feesMonthly(picked));
      const gathered = byCard(used.rows);
      // Each card's figure is a whole riyal, and together they are the wallet's own figure.
      const whole = wholeTo(gathered.map((one) => one.gain), used.total);
      const list = gathered
        .map((one, index) => {
          const card = picked.find((item) => item.slug === one.slug);
          const terms = termsOf(card.slug);
          // «بدّلها»: what can take this card's place while the other stays, and what the other leaves alone.
          const swaps = swapsFor(catalog, monthly, caps, kind, wants, picked, card.slug);
          return {
            ...face(card),
            page_url: pageOf(card),
            terms_url: termsPageOf(card),
            apply_url: formOf(card),
            keep: walletSlugs.includes(card.slug),
            gain: whole[index],
            cats: one.cats.map((cat) => cat.key),
            // Kinds that earn nothing on this card but are paid with it to take it over its bank's threshold
            // (lib/cards-engine.js, `fills`): the page names them, or the figure would lean on a step it never says.
            fills: used.fills.filter((fill) => fill.slug === card.slug).map((fill) => fill.key),
            sum: sumOf(one),
            capped: used.capped.includes(card.slug),
            program: card.points_program || null,
            welcome: standingWelcome(termsOf(card.slug)?.welcomeAr || raw.get(card.slug)?.welcome_bonus_ar || null),
            note: terms?.noteAr ?? null,
            readOn: terms?.readOn ?? null,
            seenOn: seenOf(card),
            fee_read: feeReadOf(card),
            swaps: swaps.rows.map((row) => ({ ...face(row.card), net: round(row.net), gain: round(row.gain), cats: row.keys })),
            alone: swaps.alone === null ? null : round(swaps.alone),
          };
        })
        .filter((card) => card.gain > 0);
      // «كل بند وبطاقته»: each kind he spends on, with the card the split gave it and what comes back, the biggest
      // spending first. The rows are whole riyals that add up to the wallet's figure over them.
      const kinds = RATE_KEYS.filter((key) => Number(monthly[key] || 0) > 0).sort((a, b) => Number(monthly[b]) - Number(monthly[a]));
      const planGains = wholeTo(kinds.map((key) => used.rows.find((row) => row.key === key)?.gain ?? 0), used.total);
      const plan = kinds.map((key, index) => {
        const row = used.rows.find((one) => one.key === key);
        const card = row ? picked.find((item) => item.slug === row.slug) : null;
        return { key, spend: round(monthly[key]), slug: card?.slug ?? null, name: card?.name ?? null, issuer: card?.issuer ?? null, color: card?.color ?? null, image: card?.image_url ?? null, rate: row?.rate ?? 0, gain: card ? planGains[index] : 0 };
      });
      // 25 Dec 2026: the page sets the two wallets side by side, so each carries what it pays and what it costs a
      // month, not only what is left.
      return {
        unit: "sar",
        cards: list,
        net,
        year: net * 12,
        gain: round(used.total),
        // What is left is the rounded figure the page already shows; the fee is said so the three add up.
        fee: round(used.total) - net,
        mine: mineNet,
        mineGain: round(use.total),
        mineFee: round(use.total) - mineNet,
        counted: mineCounted.length > 0,
        better: net > mineNet,
        // Where to pay with each of the suggested cards.
        pay: payOf(picked),
        plan,
        // True when these are the cards he chose himself; `engine` is then what ريال+ would suggest under the
        // same wishes, so the page can say what his choice costs him and lead him back.
        custom,
        engine: custom ? { net: round(netOf(suggested)), names: suggested.map((card) => card.name) } : null,
        // When he chose banks: what the suggestion from every bank would leave, under the rest of what he asks.
        open: wants.banks.length ? round(netOf(suggestWallet(catalog, monthly, caps, kind, { ...wants, banks: [] }))) : null,
      };
    };

    // Miles are counted in miles: what a card collects a month on his spending, by the rate its bank publishes
    // a kind. They are not turned into riyals. 24 Dec 2026, the owner: «بطاقات الأميال تكون بطاقة وحدة»: the one card
    // that collects the most is the suggestion (miles of two programs do not add up, so a second adds nothing to it).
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
      cards: milesCards.slice(0, 1).map(({ card, miles }) => ({
        ...face(card),
        page_url: pageOf(card),
        terms_url: termsPageOf(card),
        apply_url: formOf(card),
        keep: walletSlugs.includes(card.slug),
        gain: round(miles),
        cats: [],
        sum: [],
        capped: false,
        program: card.miles_program || null,
        welcome: standingWelcome(termsOf(card.slug)?.welcomeAr || raw.get(card.slug)?.welcome_bonus_ar || null),
        note: termsOf(card.slug)?.noteAr ?? null,
        readOn: termsOf(card.slug)?.readOn ?? null,
        seenOn: seenOf(card),
        fee_read: feeReadOf(card),
      })),
      net: round(milesCards[0]?.miles || 0),
      mine: round(mineMiles?.miles || 0),
      counted: Boolean(mineMiles),
      better: round(milesCards[0]?.miles || 0) > round(mineMiles?.miles || 0),
    };

    const best = { cashback: walletOf("cashback"), points: walletOf("points"), miles: milesBest };
    // The banks he can choose between for the kind of return the page opens on, each with what its own best cards
    // leave him a month. A bank he chose stays in the list even when it has no card left for him under his other
    // wishes (no yearly fee, a card set aside), so it is named on the page and can be un-ticked.
    const banks = banksOf(catalog, monthly, caps, "cashback", wants).map((bank) => ({ ...bank, net: round(bank.net) }));
    for (const slug of wants.banks) {
      if (!banks.some((bank) => bank.slug === slug)) banks.push({ slug, name: catalog.find((card) => card.bank_slug === slug)?.issuer || slug, cards: 0, net: 0 });
    }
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
        rows: use.rows.map((row) => ({ ...row, gain: round(row.gain) })),
        // Each of his cards with the sum behind its figure, as a suggested card carries it, so «بطاقاتك» in the
        // comparison can be checked by hand too: the cards' figures added, less their fees a month.
        cards: byCard(use.rows).map((one) => {
          const card = mine.find((item) => item.slug === one.slug);
          return {
            ...one,
            gain: round(one.gain),
            cats: one.cats.map((cat) => ({ ...cat, gain: round(cat.gain) })),
            fills: use.fills.filter((fill) => fill.slug === one.slug).map((fill) => fill.key),
            sum: sumOf(one),
            annual_fee: card?.riyal_known ? Number(card.annual_fee || 0) : 0,
            fee_known: card ? card.fee_known !== false : true,
            note: termsOf(one.slug)?.noteAr ?? null,
            readOn: termsOf(one.slug)?.readOn ?? null,
            seenOn: card ? seenOf(card) : null,
            fee_read: card ? feeReadOf(card) : false,
            page_url: card ? pageOf(card) : null,
            terms_url: card ? termsPageOf(card) : null,
          };
        }),
        // His cards with no riyal figure (miles, or points with no published value): named.
        unknown: mine.filter((card) => !card.riyal_known).map((card) => card.name),
        // His counted cards whose bank publishes no yearly fee: named, because their fee is not in «رسومها».
        feeUnknown: mine.filter((card) => card.riyal_known && card.fee_known === false).map((card) => card.name),
        total: round(use.total),
        fees: round(feesMonthly(mine.filter((card) => card.riyal_known))),
        net: round(use.total - feesMonthly(mine.filter((card) => card.riyal_known))),
        capped: use.capped,
        // Where to pay with each of his own cards.
        pay: payOf(mine),
      },
      // The best cards for each kind of return he can choose, and how his own compare in the same unit.
      best,
      banks,
      // The cards he set aside, by name, so each can be brought back.
      skipped: wants.skip.map((slug) => catalog.find((card) => card.slug === slug)).filter(Boolean).map(face),
      // How many cards of each kind the catalogue holds, and how many points cards have a published point value.
      kinds: { cashback: count("cashback"), points: count("points"), miles: count("miles"), pointsValued: catalog.filter((card) => card.reward_kind === "points" && card.riyal_known && card.is_active !== false).length },
      wants: { ...wants, pick: chosen },
      // The suggested cards he said he took, if he did (lib/gains.ts).
      cardSwitch: cleanCardSwitch(user.card_switch),
      // A kind held back as «قريباً» is not opened, even for someone who chose it before it was held back.
      reward: ["cashback", "points", "miles"].includes(user.card_reward) && !REWARDS_SOON.includes(user.card_reward) ? user.card_reward : "cashback",
      catalog,
    };
  });
