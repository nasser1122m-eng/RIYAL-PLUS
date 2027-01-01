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

/**
 * 1 Jan 2027, the owner: «CHECK ALL ALGORTHEMS ... PICTURE PERFECT». An independent calculator that tries every
 * wallet and every way of sharing his spending between its cards was set against this file on thousands of
 * spending patterns. It found the answers here never too high, and too low in four ways, all mended below:
 *
 *  1. The share-out was found by moving one kind at a time, and stopped short where two kinds had to move
 *     together to reach a bank's threshold. On 358 wallets of two cards it paid less than the best share-out in
 *     40 (26 riyals a month on average, 127 at most); on his own cards that made «بطاقاتك» too low and «تقدر
 *     تزيد» too high. It is now exact: every share-out is weighed (a table a card, then the best of them).
 *  2. The suggestion was grown card by card and could miss the best pair (18 of 98 everyday patterns, 20 riyals
 *     a month on average). Every single card and every pair is now weighed.
 *  3. A card that lets him pick kinds for higher rates (`choose`) gave the highest rate to the kind he spends most
 *     on in all, even when that kind was paid with another card of the wallet, or when a cap made another order
 *     pay more. The rates now go to the kinds put on the card, in the order that pays most.
 *  4. A kind the bank excludes (`zero`) was counted towards the card's minimum spend and its tiers. It no longer
 *     is. And a kind that earns nothing on a card is put on it only when that takes the card over a threshold;
 *     such a kind is named (`fills`), so the page can say it must be paid with that card too.
 *
 * And one rule changed with them: a bill («فواتير») earns nothing on any card. The catalogue has no rate for
 * bills; they were given the rate of «أخرى». Every card whose terms were read for it excludes bill payments
 * (SADAD, utilities, government), so counting the others at the «أخرى» rate said more than their banks' pages do.
 */
export const BILLS_EARN = false;

/** A kind the card's bank pays nothing for, and does not count towards what must be spent on the card. */
const excluded = (card, terms, key) => Boolean(terms?.zero?.includes(key)) || Boolean(card.point_cash?.zero?.includes(key)) || (!BILLS_EARN && key === "bills");

/**
 * What a card pays for a kind, in percent, when `onCard` riyals a month are spent on it. `chosen` is the rate of
 * each kind he picked on a card that lets him pick (`choose`); without it such a kind is at the card's plain rate.
 */
export function rateOn(card, key, onCard, monthly, chosen = null) {
  if (!card.riyal_known) return 0;
  const terms = termsOf(card.slug);
  if (excluded(card, terms, key)) return 0;
  if (!terms) return rateOf(card, key);
  if (terms.minSpend && onCard < terms.minSpend) return 0;
  if (terms.tiers && terms.tierKeys.includes(key)) return tierOf(terms, onCard)?.rate ?? 0;
  return chosen?.[key] ?? terms.rates?.[key] ?? rateOf(card, key);
}

/** Every order of a short list (the kinds he can pick on a card: three at most, so six orders). */
function ordersOf(list) {
  if (list.length <= 1) return [list];
  const out = [];
  list.forEach((item, index) => {
    for (const rest of ordersOf(list.filter((_, at) => at !== index))) out.push([item, ...rest]);
  });
  return out;
}

/**
 * What one card pays in a month for the kinds put on it (`keys`), under everything its bank ties to it: the
 * minimum spend, the tiers, the kinds he picks, the cap of a kind, the cap of the card, and the block its points
 * are cashed in. `rows` are the kinds that earn, `fills` the ones that earn nothing but count towards what is
 * spent on the card, `landed` what is spent on it.
 */
function payOn(card, keys, monthly, caps) {
  const none = { rows: [], fills: [], total: 0, capped: false, landed: 0 };
  if (!card.riyal_known || !keys.length) return none;
  const terms = termsOf(card.slug);
  const counts = keys.filter((key) => !excluded(card, terms, key));
  const landed = counts.reduce((sum, key) => sum + Number(monthly[key]), 0);
  const tier = tierOf(terms, landed);
  const tiered = (key) => Boolean(terms?.tiers && terms.tierKeys.includes(key));
  // The kinds he can pick for higher rates, among the ones put on this card: the order his spending gives first,
  // then every other order, and the one that pays most is kept.
  const open = terms?.choose ? terms.choose.keys.filter((key) => counts.includes(key) && !tiered(key)).sort((a, b) => Number(monthly[b]) - Number(monthly[a])) : [];
  const picks = open.length ? ordersOf(open).map((order) => Object.fromEntries(order.map((key, index) => [key, terms.choose.rates[index] ?? 0]).filter(([, rate]) => rate > 0))) : [null];
  let best = null;
  for (const chosen of picks) {
    const rows = [];
    let capped = false;
    for (const key of counts) {
      const rate = rateOn(card, key, landed, monthly, chosen);
      if (rate <= 0) continue;
      const spend = Number(monthly[key]);
      let gain = (spend * rate) / 100;
      // The cap of a kind: the tier's when the kind is one of the tier's, else the card's own for that kind.
      const kindCap = Number((tier?.cap && tiered(key) ? tier.cap : terms?.caps?.[key]) || 0);
      if (kindCap > 0 && gain > kindCap) {
        gain = kindCap;
        capped = true;
      }
      rows.push({ key, spend: round(spend), slug: card.slug, rate, gain });
    }
    // A cap several kinds share (`groups`: Al Rajhi's «Other Local Spend» pays 0.5% to 200 a month between them):
    // what those kinds pay together is cut to it, each in proportion.
    for (const group of terms?.groups ?? []) {
      const shared = rows.filter((row) => group.keys.includes(row.key) && !tiered(row.key));
      const sum = shared.reduce((all, row) => all + row.gain, 0);
      if (Number(group.cap) > 0 && sum > group.cap) {
        for (const row of shared) row.gain = (row.gain * group.cap) / sum;
        capped = true;
      }
    }
    let total = rows.reduce((sum, row) => sum + row.gain, 0);
    const cap = Number(tier?.total || (terms?.noTotal ? 0 : caps[card.slug]) || 0);
    if (cap > 0 && total > cap) {
      for (const row of rows) row.gain = (row.gain * cap) / total;
      total = cap;
      capped = true;
    }
    if (!best || total > best.total + 1e-9) best = { rows, total, capped };
  }
  // A card cashed a block at a time that does not fill one block in a year on what is put on it pays nothing.
  if (blockSarOf(card) > 0 && best.total * BLOCK_MONTHS < blockSarOf(card)) return { ...none, landed };
  const earning = new Set(best.rows.map((row) => row.key));
  return { ...best, fills: counts.filter((key) => !earning.has(key)), landed };
}

// The table of one card on one spending: what it pays for every set of kinds put on it. Kept while the same
// spending is being worked on (a page asks for the same card many times: the suggestion, each bank, each swap).
const tables = new WeakMap();
function tableOf(card, keys, monthly, caps) {
  let byCard = tables.get(monthly);
  if (!byCard) tables.set(monthly, (byCard = new WeakMap()));
  const cap = Number(caps[card.slug] || 0);
  const id = keys.join("|");
  const kept = byCard.get(card);
  if (kept && kept.cap === cap && kept.id === id) return kept;
  const size = 1 << keys.length;
  const pay = new Float64Array(size);
  // What decides between two share-outs that pay the same: a kind that earns is put on a card, and a kind that
  // earns nothing is left off it. Far smaller than a halala, so it never outweighs money.
  const lean = new Float64Array(size);
  const terms = termsOf(card.slug);
  // No rule of this card ties one kind to another (no minimum spend, tiers, kinds he picks, shared cap, cap on the
  // whole card or block of points): what it pays for a set of kinds is what it pays for each alone, added up. Most
  // cards are so, and their table needs one sum a kind in place of one a set.
  const apart = !terms?.minSpend && !terms?.tiers && !terms?.choose && !terms?.groups?.length && !Number((terms?.noTotal ? 0 : cap) || 0) && !blockSarOf(card);
  if (apart) {
    const alone = keys.map((key) => payOn(card, [key], monthly, caps));
    for (let mask = 1; mask < size; mask += 1) {
      const rest = mask & (mask - 1);
      const bit = 31 - Math.clz32(mask ^ rest);
      pay[mask] = pay[rest] + alone[bit].total;
      lean[mask] = lean[rest] + (alone[bit].rows.length ? 1e-7 : -1e-8);
    }
  } else {
    for (let mask = 1; mask < size; mask += 1) {
      const on = keys.filter((_, bit) => mask & (1 << bit));
      const got = payOn(card, on, monthly, caps);
      pay[mask] = got.total;
      lean[mask] = got.rows.length * 1e-7 - (on.length - got.rows.length) * 1e-8;
    }
  }
  // The most the card pays when it may take any of the kinds in a set, and leave the rest.
  const sub = Float64Array.from(pay);
  for (let bit = 0; bit < keys.length; bit += 1) for (let mask = 0; mask < size; mask += 1) if (mask & (1 << bit) && sub[mask ^ (1 << bit)] > sub[mask]) sub[mask] = sub[mask ^ (1 << bit)];
  const made = { cap, id, pay, lean, sub };
  byCard.set(card, made);
  return made;
}

/**
 * Each kind of spending goes to one card of the wallet, or to none, so that the wallet pays the most it can in a
 * month under every condition its banks set. Every share-out is weighed: what each card pays for each set of
 * kinds is worked out once, and the best way of dealing the kinds between the cards is then found exactly.
 *
 * 23 Dec 2026: the split by rate alone sent a kind to the card with the highest rate even when that card had
 * already reached its cap, and broke a tie by the order the cards came in. The cards are weighed in one fixed
 * order whatever order they came in. 1 Jan 2027: the search that moved one kind at a time is replaced by the
 * exact one (see the note above).
 *
 * `rows` are the kinds that earn, each with its card; `fills` the kinds put on a card only to take it over a
 * threshold; `landed` what is spent on each card; `capped` the cards a cap cut.
 */
export function allocate(cards, monthly, caps) {
  const keys = RATE_KEYS.filter((key) => Number(monthly[key] || 0) > 0);
  const counted = cards.filter((card) => card.riyal_known).sort((a, b) => String(a.slug).localeCompare(String(b.slug)));
  if (!counted.length || !keys.length) return { rows: [], total: 0, capped: [], fills: [], landed: {} };
  const size = 1 << keys.length;
  const full = size - 1;
  // best[mask]: the most the cards weighed so far pay between them for the kinds in `mask` (any of them left out).
  let best = new Float64Array(size);
  const took = [];
  for (const card of counted) {
    const table = tableOf(card, keys, monthly, caps);
    const next = new Float64Array(size);
    const choice = new Int32Array(size);
    for (let mask = 0; mask < size; mask += 1) {
      // Every set of kinds this card could take out of `mask`, the empty one first: it takes a set only when
      // the wallet then pays more.
      let top = best[mask];
      let pick = 0;
      for (let set = (0 - mask) & mask; set !== 0; set = (set - mask) & mask) {
        const worth = table.pay[set] + table.lean[set] + best[mask ^ set];
        if (worth > top + 1e-10) {
          top = worth;
          pick = set;
        }
      }
      next[mask] = top;
      choice[mask] = pick;
    }
    best = next;
    took.push(choice);
  }
  const rows = [];
  const fills = [];
  const capped = [];
  const landed = {};
  let left = full;
  for (let index = counted.length - 1; index >= 0; index -= 1) {
    const card = counted[index];
    const set = took[index][left];
    left ^= set;
    const got = payOn(card, keys.filter((_, bit) => set & (1 << bit)), monthly, caps);
    rows.push(...got.rows);
    for (const key of got.fills) fills.push({ key, slug: card.slug });
    if (got.capped && got.rows.length) capped.push(card.slug);
    landed[card.slug] = got.landed;
  }
  // Rows keep what is really paid, to the halala: a figure is rounded once, where it is shown. Rounded a row, ten
  // kinds drifted a couple of riyals from the total the page showed under them. They go in the order of the kinds.
  rows.sort((a, b) => keys.indexOf(a.key) - keys.indexOf(b.key));
  return { rows, total: rows.reduce((sum, row) => sum + row.gain, 0), capped: capped.sort(), fills, landed };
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
 * together (on 25,000 a month of travel a pair left 692 where the wallet left 617). It was then built twice and
 * polished. 1 Jan 2027: that still missed the best pair on some spending (see the note at the top), so every
 * single card and every pair of the pool is now weighed, each at its best share-out. A pair is the answer only
 * when it leaves him a riyal a month more than the best single card; a wallet that leaves him under a riyal is
 * no answer.
 */
export function suggestWallet(catalog, monthly, caps, kind = "cashback", wants = {}) {
  // `wants.one` makes the suggestion a single card; the rest of what he asks decides the pool (poolOf).
  const most = wants.one ? 1 : MAX_CARDS;
  const pool = poolOf(catalog, kind, wants).sort((a, b) => String(a.slug).localeCompare(String(b.slug)));
  const keys = RATE_KEYS.filter((key) => Number(monthly[key] || 0) > 0);
  if (!pool.length || !keys.length) return [];
  const full = (1 << keys.length) - 1;
  const size = full + 1;
  const made = pool.map((card) => ({ card, table: tableOf(card, keys, monthly, caps), fee: Number(card.annual_fee || 0) / 12 }));
  let one = null;
  for (const row of made) {
    const left = row.table.sub[full] - row.fee;
    if (!one || left > one.left + 1e-9) one = { list: [row.card], left };
  }
  let two = null;
  if (most >= 2) {
    // Every pair, the most promising first: a pair cannot leave more than its two cards would each leave alone on
    // all his spending (`most`), so once that is under the best pair found, the pairs after it need no weighing.
    // Between pairs that leave the same, the one first by its cards' names is kept, whatever order they are met in.
    const pairs = [];
    for (let i = 0; i < made.length; i += 1) for (let j = i + 1; j < made.length; j += 1) pairs.push({ i, j, most: made[i].table.sub[full] + made[j].table.sub[full] - made[i].fee - made[j].fee });
    pairs.sort((a, b) => b.most - a.most || a.i - b.i || a.j - b.j);
    for (const { i, j, most: ceiling } of pairs) {
      if (two && ceiling < two.left - 1e-9) break;
      const a = made[i].table.pay;
      const b = made[j].table.sub;
      let top = 0;
      for (let set = 0; set < size; set += 1) {
        const worth = a[set] + b[full ^ set];
        if (worth > top) top = worth;
      }
      const left = top - made[i].fee - made[j].fee;
      const first = two && Math.abs(left - two.left) <= 1e-9 && (i < two.i || (i === two.i && j < two.j));
      if (!two || left > two.left + 1e-9 || first) two = { list: [made[i].card, made[j].card], left, i, j };
    }
  }
  let best = two && two.left >= one.left + 1 ? two : one;
  // More than two cards (MAX_CARDS is two today): a card is added while it leaves him a riyal more.
  const netOf = (list) => allocate(list, monthly, caps).total - feesMonthly(list);
  while (best.list.length >= 2 && best.list.length < most) {
    let more = null;
    for (const card of pool) {
      if (best.list.includes(card)) continue;
      const left = netOf([...best.list, card]);
      if (left >= best.left + 1 && (!more || left > more.left)) more = { list: [...best.list, card], left };
    }
    if (!more) break;
    best = more;
  }
  // A wallet that leaves him nothing is not suggested.
  return best.left >= 1 ? best.list : [];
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
  const landed = Object.fromEntries(counted.map((card) => [card.slug, Number(used.landed[card.slug] || 0)]));
  return PLACE_KEYS.map((key) => {
    const row = used.rows.find((one) => one.key === key);
    // A kind that earns nothing on its card but takes it over a threshold: he pays it with that card all the same.
    const fill = used.fills.find((one) => one.key === key);
    if (!row && fill) return { key, slug: fill.slug, rate: 0, fill: true, kindCap: 0, cardCap: 0, from: 0, capped: false };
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
    // A cap this kind shares with others (`groups`) is the most it can pay too, where it has no cap of its own.
    const shared = Number((!tiered && terms?.groups?.find((group) => group.keys.includes(key))?.cap) || 0);
    const own = Number((tier?.cap && tiered ? tier.cap : terms?.caps?.[key]) || 0);
    return {
      key,
      slug,
      rate,
      kindCap: own || shared,
      // true: the cap is one several kinds share, and the page says so.
      sharedCap: !own && shared > 0,
      cardCap: Number(tier?.total || (terms?.noTotal ? 0 : caps[slug]) || 0),
      // What must be spent on the card in a month before this rate is paid.
      from: Number(terms?.minSpend || (tiered ? terms.tiers[0].min : 0) || 0),
      capped: used.capped.includes(slug),
    };
  });
}
