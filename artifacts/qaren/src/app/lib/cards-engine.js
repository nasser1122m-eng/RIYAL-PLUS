// ريال+: the sums behind «مستشار البطاقات», with nothing of the page in them, so they can be tested alone
// (lib/cards-engine.test.ts). Which card each kind of spending goes on, what the wallet then pays in a month
// under every cap, and the wallet ريال+ suggests.
import { RATE_KEYS } from "./card-advisor.server.js";
import { termsOf } from "./card-terms.js";

const rateOf = (card, key) => Number(card[`reward_${key}`] || 0);
const round = (n) => Math.round(Number(n) || 0);

const tierOf = (terms, onCard) => (terms?.tiers ? terms.tiers.reduce((found, tier) => (onCard >= tier.min ? tier : found), null) : null);

/**
 * 1 Jan 2027: some banks cash points a block at a time (Emirates NBD: 10,000 points for 100 riyals, lib/point-cash.js,
 * `block`). What such a card returns is real only once a block fills. On small spending that is a long wait: 160
 * riyals a month on a point a riyal is 62 months to the first block, and the bank may expire points after 36. So
 * a card whose points of one year on what is put on it do not fill one block is counted as paying nothing: it is
 * not suggested, not offered in «بدّلها», and a card he holds is not said to pay what he cannot cash that year.
 */
export const BLOCK_MONTHS = 12;
const blockSarOf = (card) => Number(card.point_cash?.block || 0) * Number(card.point_cash?.sar || 0);

/** For a card that lets him pick kinds for higher rates: the rate of each kind, the highest going to where he spends most. */
function chosenRates(card, monthly) {
  const choose = termsOf(card.slug)?.choose;
  if (!choose) return null;
  const ranked = choose.keys.filter((key) => Number(monthly[key] || 0) > 0).sort((a, b) => Number(monthly[b]) - Number(monthly[a]));
  return Object.fromEntries(ranked.map((key, index) => [key, choose.rates[index] ?? 0]).filter(([, rate]) => rate > 0));
}

/** What a card pays for a kind, in percent, when `onCard` riyals a month are spent on it. */
export function rateOn(card, key, onCard, monthly) {
  if (!card.riyal_known) return 0;
  const terms = termsOf(card.slug);
  if (!terms) return rateOf(card, key);
  if (terms.zero?.includes(key)) return 0;
  if (terms.minSpend && onCard < terms.minSpend) return 0;
  if (terms.tiers && terms.tierKeys.includes(key)) return tierOf(terms, onCard)?.rate ?? 0;
  const chosen = terms.choose ? chosenRates(card, monthly)?.[key] : null;
  return chosen ?? terms.rates?.[key] ?? rateOf(card, key);
}

/**
 * Each kind of spending goes to the card that pays most for it, counting what each card asks for: a card's rate
 * can depend on how much is put on it, so the split is settled over a few passes. A kind stops at its own cap,
 * and a card's total at its monthly cap.
 *
 * 23 Dec 2026: the split by rate alone sent a kind to the card with the highest rate even when that card had
 * already reached its cap, and broke a tie by the order the cards came in. The same two cards then paid 934 a
 * month as «بطاقاتك» and 1,294 as «محفظة ريال+», and the page called its own wallet better than the very same
 * cards. So after the split by rate, a kind is moved to another card whenever the wallet as a whole then pays
 * more, and the cards are weighed in one fixed order whatever order they came in.
 */
export function allocate(cards, monthly, caps) {
  const keys = RATE_KEYS.filter((key) => Number(monthly[key] || 0) > 0);
  const counted = cards.filter((card) => card.riyal_known).sort((a, b) => String(a.slug).localeCompare(String(b.slug)));
  if (!counted.length || !keys.length) return { rows: [], total: 0, capped: [] };
  const all = keys.reduce((sum, key) => sum + Number(monthly[key]), 0);
  const onOf = (pick) => Object.fromEntries(counted.map((card) => [card.slug, keys.reduce((sum, key) => sum + (pick[key] === card.slug ? Number(monthly[key]) : 0), 0)]));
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
    on = onOf(pick);
  }
  /** What a split pays in a month, with every cap applied. */
  const settle = (split) => {
    const landed = onOf(split);
    const capped = new Set();
    const rows = [];
    for (const key of keys) {
      const card = counted.find((one) => one.slug === split[key]);
      const rate = rateOn(card, key, landed[card.slug], monthly);
      if (rate <= 0) continue;
      const spend = Number(monthly[key]);
      let gain = (spend * rate) / 100;
      const terms = termsOf(card.slug);
      const tier = tierOf(terms, landed[card.slug]);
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
      const cap = Number(tierOf(terms, landed[card.slug])?.total || (terms?.noTotal ? 0 : caps[card.slug]) || 0);
      const own = rows.filter((row) => row.slug === card.slug);
      const total = own.reduce((sum, row) => sum + row.gain, 0);
      if (cap > 0 && total > cap) {
        for (const row of own) row.gain = (row.gain * cap) / total;
        capped.add(card.slug);
      }
    }
    // A card cashed a block at a time that does not fill one block in a year on this split pays nothing on it.
    const short = new Set(
      counted
        .filter((card) => blockSarOf(card) > 0)
        .filter((card) => rows.filter((row) => row.slug === card.slug).reduce((sum, row) => sum + row.gain, 0) * BLOCK_MONTHS < blockSarOf(card))
        .map((card) => card.slug),
    );
    const paid = short.size ? rows.filter((row) => !short.has(row.slug)) : rows;
    return { rows: paid, total: paid.reduce((sum, row) => sum + row.gain, 0), capped };
  };
  let best = settle(pick);
  // The split by rate is already the best one unless a cap was reached or a card's rate depends on what is put on
  // it; only then is moving a kind worth trying.
  const leans = counted.some((card) => {
    const terms = termsOf(card.slug);
    return Boolean(terms && (terms.tiers || terms.minSpend || terms.choose)) || blockSarOf(card) > 0;
  });
  if (counted.length > 1 && (best.capped.size > 0 || leans)) {
    for (let turn = 0; turn < 8; turn += 1) {
      let moved = false;
      for (const key of keys) {
        for (const card of counted) {
          if (card.slug === pick[key]) continue;
          const next = { ...pick, [key]: card.slug };
          const got = settle(next);
          if (got.total > best.total + 0.005) {
            pick = next;
            best = got;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
  }
  // Rows keep what is really paid, to the halala: a figure is rounded once, where it is shown. Rounded a row, ten
  // kinds drifted a couple of riyals from the total the page showed under them.
  return { rows: best.rows, total: best.total, capped: [...best.capped] };
}

export const feesMonthly = (list) => list.reduce((sum, card) => sum + Number(card.annual_fee || 0), 0) / 12;

/**
 * 24 Dec 2026, the owner: «تعطي اقتراحان». A suggestion is two cards at most: a third added 5 to 52 riyals a month
 * on the audit's spending shapes (8 of 42 got one), for one more card to apply for and carry.
 */
export const MAX_CARDS = 2;

/**
 * The cards a suggestion is made from, for one kind of return and what he asks of it.
 *
 * 29 Dec 2026, the owner: «the two checks where he wants cards without annual fees and 1 card is enough».
 * `wants.free` leaves out every card with a yearly fee (`wants.one` is the number of cards, not the pool).
 *
 * 31 Dec 2026, the owner: «Treat null as "not published", not zero». A card whose bank publishes no yearly fee
 * (`fee_known: false`) is not suggested: what it leaves him after its fee cannot be said, and it is not a card
 * «بدون رسوم سنوية» either. A card for companies (`audience: "business"`) is not suggested to a person.
 *
 * 1 Jan 2027, the owner: «people cant shose the banks they want the cards from, they cant look for other options
 * when the banks refuse to give this cards». `wants.banks` names the banks he wants cards from (bank slugs; none
 * means every bank), and `wants.skip` the cards he set aside (card slugs): the bank refused him, or he does not
 * want them. A card set aside is never offered again until he brings it back.
 *
 * 1 Jan 2027, the owner: «now lets do 1,4», then «abn» to the table of what the banks' pages say. A points card
 * whose bank publishes what a point pays in cash (`point_cash`, lib/point-cash.js) is weighed with the cashback
 * cards, at that value: both come back to him as riyals. A points card without a cash value stays out of them.
 * And `wants.prepaid` keeps only the cards he loads with his own money, for someone a bank refused a credit card.
 */
export function poolOf(catalog, kind = "cashback", wants = {}) {
  const banks = Array.isArray(wants.banks) && wants.banks.length ? new Set(wants.banks) : null;
  const skip = new Set(Array.isArray(wants.skip) ? wants.skip : []);
  return catalog.filter(
    (card) =>
      (card.reward_kind === kind || (kind === "cashback" && card.reward_kind === "points" && Boolean(card.point_cash))) &&
      card.riyal_known &&
      card.is_active !== false &&
      card.fee_known !== false &&
      card.audience !== "business" &&
      card.card_type !== "debit" &&
      RATE_KEYS.some((key) => rateOf(card, key) > 0) &&
      !(wants.free && Number(card.annual_fee || 0) > 0) &&
      !(wants.prepaid && card.card_type !== "prepaid") &&
      !(banks && !banks.has(card.bank_slug)) &&
      !skip.has(card.slug),
  );
}

/**
 * Up to MAX_CARDS cards of one kind of return that leave him the most a month after their fees, each one earning
 * its place.
 *
 * 23 Dec 2026: built card by card from the best single card alone, the wallet could miss a pair that pays more
 * together (on 25,000 a month of travel a pair left 692 where the wallet left 617). So it is now built twice
 * (from nothing, and from the best pair among the eight best single cards), and the better of the two gets one
 * more look: a card is swapped for another, or dropped, whenever the wallet then leaves a riyal more.
 */
export function suggestWallet(catalog, monthly, caps, kind = "cashback", wants = {}) {
  // `wants.one` makes the suggestion a single card; the rest of what he asks decides the pool (poolOf).
  const most = wants.one ? 1 : MAX_CARDS;
  const pool = poolOf(catalog, kind, wants);
  const seen = new Map();
  const net = (list) => {
    if (!list.length) return 0;
    const id = list.map((card) => card.slug).sort().join("|");
    if (!seen.has(id)) seen.set(id, allocate(list, monthly, caps).total - feesMonthly(list));
    return seen.get(id);
  };
  const grow = (start) => {
    const picked = [...start];
    while (picked.length < most) {
      const now = net(picked);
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
  };
  const polish = (start) => {
    let picked = [...start];
    for (let turn = 0; turn < 6 && picked.length; turn += 1) {
      const now = net(picked);
      let better = null;
      for (let i = 0; i < picked.length; i += 1) {
        const rest = picked.filter((_, j) => j !== i);
        for (const trial of [rest, ...pool.filter((card) => !picked.includes(card)).map((card) => [...rest, card])]) {
          const left = net(trial);
          if (left >= now + 1 && (!better || left > better.left)) better = { list: trial, left };
        }
      }
      if (!better) break;
      picked = better.list;
    }
    return picked;
  };
  const singles = pool
    .map((card) => ({ card, left: net([card]) }))
    .filter((row) => row.left >= 1)
    .sort((a, b) => b.left - a.left || String(a.card.slug).localeCompare(String(b.card.slug)))
    .slice(0, 8)
    .map((row) => row.card);
  let pair = [];
  if (most >= 2) for (let i = 0; i < singles.length; i += 1) for (let j = i + 1; j < singles.length; j += 1) if (net([singles[i], singles[j]]) > net(pair)) pair = [singles[i], singles[j]];
  let best = [];
  for (const start of [[], pair]) {
    const list = grow(start);
    if (net(list) > net(best) + 0.5) best = list;
  }
  best = polish(best);
  // A card that ends with nothing put on it is not suggested, and neither is a wallet that leaves him nothing.
  return net(best) >= 1 ? best : [];
}

/**
 * «بدّلها» (1 Jan 2027, the owner: «they cant look for other options when the banks refuse to give this cards»,
 * and «if they will change the suggested cards how can they optimze based on the spending categuries»): the
 * cards that can take one card's place in a wallet while the others stay, the one that leaves him the most
 * first. Each row says what the wallet then leaves a month (`net`), what the new card itself pays (`gain`) and
 * the kinds that would go on it, the biggest first (`keys`), so he chooses by where he spends; the split is the
 * wallet's own (allocate), worked out again for every candidate. A card that would have nothing put on it, or
 * that costs the wallet more than it adds, is not offered. `alone` is what the other cards leave without any
 * card in its place (null when the card is the only one).
 */
export function swapsFor(catalog, monthly, caps, kind, wants, wallet, slug, limit = 8) {
  const rest = wallet.filter((card) => card.slug !== slug);
  const taken = new Set(wallet.map((card) => card.slug));
  const netOf = (list) => (list.length ? allocate(list, monthly, caps).total - feesMonthly(list) : 0);
  const alone = netOf(rest);
  const rows = [];
  for (const card of poolOf(catalog, kind, wants)) {
    if (taken.has(card.slug)) continue;
    const list = [...rest, card];
    const used = allocate(list, monthly, caps);
    const own = used.rows.filter((row) => row.slug === card.slug).sort((a, b) => b.gain - a.gain);
    const gain = own.reduce((sum, row) => sum + row.gain, 0);
    const net = used.total - feesMonthly(list);
    if (gain <= 0 || net < 1 || net < alone + 1) continue;
    rows.push({ card, net, gain, keys: own.map((row) => row.key) });
  }
  rows.sort((a, b) => b.net - a.net || String(a.card.slug).localeCompare(String(b.card.slug)));
  return { rows: rows.slice(0, limit), alone: rest.length ? alone : null };
}

/**
 * The banks he can choose between, each with what its own best cards leave him a month on his spending (the
 * wallet the engine would suggest from that bank alone, under the rest of what he asks), the most first. A bank
 * whose cards would leave him nothing is listed with 0, so he sees why choosing it alone gives no suggestion.
 */
export function banksOf(catalog, monthly, caps, kind = "cashback", wants = {}) {
  const open = { ...wants, banks: [] };
  const byBank = new Map();
  for (const card of poolOf(catalog, kind, open)) {
    const one = byBank.get(card.bank_slug) || { slug: card.bank_slug, name: card.issuer, list: [] };
    one.list.push(card);
    byBank.set(card.bank_slug, one);
  }
  return [...byBank.values()]
    .map((bank) => {
      const picked = suggestWallet(bank.list, monthly, caps, kind, open);
      return { slug: bank.slug, name: bank.name, cards: bank.list.length, net: picked.length ? allocate(picked, monthly, caps).total - feesMonthly(picked) : 0 };
    })
    .sort((a, b) => b.net - a.net || String(a.slug).localeCompare(String(b.slug)));
}

/** The kinds he pays for at a till or a checkout, in the order «وين أدفع؟» shows them. */
export const PLACE_KEYS = ["groceries", "dining", "fuel", "online", "shopping", "travel", "international", "other"];

/**
 * «وين أدفع؟» (29 Dec 2026, the owner): for each kind of spending, which of these cards to pay with and what it
 * pays there. A kind he spends on goes to the card the split above gave it, so this never disagrees with the
 * wallet's own figure; a kind he does not spend on goes to the card with the highest rate for it, on what already
 * lands on each card. Beside the rate go what can cut it: the kind's cap a month, the card's cap a month, and the
 * spending on the card it starts from. `slug` is null when none of the cards pays for the kind.
 */
export function payGuide(cards, monthly, caps) {
  const used = allocate(cards, monthly, caps);
  const counted = cards.filter((card) => card.riyal_known).sort((a, b) => String(a.slug).localeCompare(String(b.slug)));
  const landed = Object.fromEntries(counted.map((card) => [card.slug, used.rows.filter((row) => row.slug === card.slug).reduce((sum, row) => sum + Number(monthly[row.key] || 0), 0)]));
  return PLACE_KEYS.map((key) => {
    const row = used.rows.find((one) => one.key === key);
    let slug = row?.slug ?? null;
    let rate = row?.rate ?? 0;
    if (!row) {
      for (const card of counted) {
        const offered = rateOn(card, key, landed[card.slug], monthly);
        if (offered > rate) {
          rate = offered;
          slug = card.slug;
        }
      }
    }
    if (!slug || rate <= 0) return { key, slug: null, rate: 0 };
    const terms = termsOf(slug);
    const tier = tierOf(terms, landed[slug]);
    const tiered = Boolean(terms?.tiers && terms.tierKeys.includes(key));
    return {
      key,
      slug,
      rate,
      kindCap: Number((tier?.cap && tiered ? tier.cap : terms?.caps?.[key]) || 0),
      cardCap: Number(tier?.total || (terms?.noTotal ? 0 : caps[slug]) || 0),
      // What must be spent on the card in a month before this rate is paid.
      from: Number(terms?.minSpend || (tiered ? terms.tiers[0].min : 0) || 0),
      capped: used.capped.includes(slug),
    };
  });
}
