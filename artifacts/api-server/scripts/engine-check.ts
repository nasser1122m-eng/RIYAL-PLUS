/**
 * Engine check (loop 1.1, Nasser 18 Nov 2026: «make sure the suggesting engine gets the best value even with more
 * than one card»). For many spends, compares the wallet the site suggests (suggestWallet) with the best wallet of the
 * same size found by trying every 1-, 2- and 3-card combination of the whole catalogue, each with its best split of
 * the spending. Same yardstick as the site: a normal year, fees and foreign-currency fees counted, no welcome offers,
 * only shares whose rewards can be put in riyals. Run: DATABASE_URL=… tsx scripts/engine-check.ts [profiles] [seed]
 */
import { isPersonalCreditCard, loadCatalog } from "../src/lib/catalog";
import { toScorable } from "../src/routes/cards";
import { SUGGEST_MAX_CARDS, SUGGEST_MIN_GAIN, assign, bestAddition, netOf, price, spendCats, suggestWallet, valueHoldings, type Priced } from "../src/lib/advisor/holdings";
import type { AdvisorSpend } from "../src/lib/advisor/rewards";
import type { ScorableCard } from "../src/lib/scoring";

const N = Number(process.argv[2] ?? 120);
let seed = Number(process.argv[3] ?? 7);
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const KEYS = ["dining", "groceries", "fuel", "online", "shopping", "travel", "international"] as const;

function profile(i: number): AdvisorSpend {
  const totals = [2000, 3000, 5000, 8000, 12000, 20000];
  const total = totals[i % totals.length];
  const w = KEYS.map(() => (rnd() < 0.3 ? 0 : rnd()));
  const other = rnd() * 0.6;
  const sum = w.reduce((a, b) => a + b, 0) + other || 1;
  const s: AdvisorSpend = { monthlyTotal: total, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 };
  KEYS.forEach((k, j) => (s[k] = Math.round((total * w[j]) / sum / 50) * 50));
  return s;
}

/** score with -Infinity where a share cannot be put in riyals or its foreign-currency fee is unknown (as bestAddition). */
function usable(p: Priced, full: number): Float64Array {
  const out = new Float64Array(full + 1);
  for (let m = 0; m <= full; m++) out[m] = m === 0 ? p.score[0] : p.priced[m] === 1 && p.fxKnown[m] === 1 ? p.score[m] : -Infinity;
  return out;
}

function bestOf(pool: ScorableCard[], priced: Priced[], full: number, fixed: number[]) {
  // Every wallet of 1..3 cards that contains the `fixed` cards (indices into pool), by its best split.
  const sc = priced.map((p) => usable(p, full));
  const pairOf = (a: Float64Array, b: Float64Array) => {
    const out = new Float64Array(full + 1).fill(-Infinity);
    for (let mask = 0; mask <= full; mask++) for (let s = mask; ; s = (s - 1) & mask) { const t = a[s] + b[mask ^ s]; if (t > out[mask]) out[mask] = t; if (s === 0) break; }
    return out;
  };
  const best: Record<number, { ids: number[]; score: number }> = {};
  const consider = (ids: number[], score: number) => { const k = ids.length; if (!best[k] || score > best[k].score) best[k] = { ids, score }; };
  const n = pool.length;
  const inFixed = new Set(fixed);
  const ok = (ids: number[]) => fixed.every((f) => ids.includes(f));
  for (let a = 0; a < n; a++) {
    if (ok([a])) consider([a], sc[a][full]);
    for (let b = a + 1; b < n; b++) {
      const ab = pairOf(sc[a], sc[b]);
      if (ok([a, b])) consider([a, b], ab[full]);
      if (fixed.length === 0 || inFixed.has(a) || inFixed.has(b)) {
        for (let c = b + 1; c < n; c++) {
          if (!ok([a, b, c])) continue;
          let t = -Infinity;
          const cc = sc[c];
          for (let s = full; ; s = (s - 1) & full) { const v = ab[s] + cc[full ^ s]; if (v > t) t = v; if (s === 0) break; }
          consider([a, b, c], t);
        }
      }
    }
  }
  // Net of each best wallet, by the site's own split and yardstick.
  const net = (ids: number[]) => { const pr = ids.map((i) => priced[i]); return Math.round(netOf(pr, assign(pr, full))); };
  return Object.fromEntries(Object.entries(best).map(([k, v]) => [k, { ids: v.ids, net: net(v.ids) }])) as Record<string, { ids: number[]; net: number }>;
}

/** The engine before 18 Nov 2026 (loop 1.1): keep his cards that pay for themselves, then add the best card one at a time. */
function oldSuggest(held: ScorableCard[], pool: ScorableCard[], spend: AdvisorSpend): ScorableCard[] {
  let keep = [...held];
  while (keep.length > 0) {
    const v = valueHoldings(keep, spend);
    if (!v) break;
    const worst = [...v.cards].sort((a, b) => a.adds - b.adds)[0];
    if (!worst || worst.adds >= 0) break;
    keep = keep.filter((c) => c.id !== worst.cardId);
  }
  const heldIds = new Set(held.map((c) => c.id));
  const others = pool.filter((c) => !heldIds.has(c.id));
  const byId = new Map(others.map((c) => [c.id, c]));
  const cards = [...keep];
  while (cards.length < SUGGEST_MAX_CARDS) {
    const next = bestAddition(cards, others, spend, held.length === 0 && cards.length === 0 ? 0 : SUGGEST_MIN_GAIN - 1);
    const card = next ? byId.get(next.cardId) : undefined;
    if (!next || !card) break;
    cards.push(card);
  }
  return cards;
}

(async () => {
  const catalog = await loadCatalog();
  const all = catalog.cards.filter(isPersonalCreditCard).map(toScorable);
  const pool = all.filter((c) => c.annualFee != null);
  console.log(`cards in the pool: ${pool.length} (of ${all.length} personal credit cards)`);
  const tally = { old: { same: 0, worse: 0, max: 0, sum: 0 }, now: { same: 0, worse: 0, max: 0, sum: 0 }, oldHeld: { same: 0, worse: 0, max: 0, sum: 0 }, nowHeld: { same: 0, worse: 0, max: 0, sum: 0 } };
  const examples: string[] = [];
  const name = (c: ScorableCard) => c.nameAr;
  const count = (t: { same: number; worse: number; max: number; sum: number }, loss: number) => {
    if (loss > 1) { t.worse++; t.sum += loss; t.max = Math.max(t.max, loss); } else t.same++;
  };
  let nowMore = 0;
  for (let i = 0; i < N; i++) {
    const spend = profile(i);
    const { cats, monthly } = spendCats(spend);
    const full = (1 << cats.length) - 1;
    const priced = pool.map((c) => price(c, spend, cats, monthly));
    const idx = new Map(pool.map((c, k) => [c.id, k]));
    const netOfCards = (cs: ScorableCard[]) => { const pr = cs.map((c) => priced[idx.get(c.id)!]); return pr.length ? Math.round(netOf(pr, assign(pr, full))) : 0; };
    const ex = bestOf(pool, priced, full, []);
    // From nothing: the old pick and today's, each against the best wallet of its own size.
    const o = oldSuggest([], all, spend);
    const n = suggestWallet([], all, spend).cards;
    const lossOld = (ex[String(o.length)]?.net ?? 0) - netOfCards(o);
    const lossNow = (ex[String(n.length)]?.net ?? 0) - netOfCards(n);
    count(tally.old, lossOld);
    count(tally.now, lossNow);
    if (netOfCards(n) > netOfCards(o) + 1) nowMore++;
    if (lossNow > 1) {
      const e = ex[String(n.length)];
      const cs = e.ids.map((k) => pool[k]);
      const margins = cs.map((c) => netOfCards(cs) - netOfCards(cs.filter((x) => x.id !== c.id)));
      console.log(`STILL MISSED at ${JSON.stringify(spend)}: now ${n.map(name).join(" + ")} = ${netOfCards(n)}; best ${cs.map(name).join(" + ")} = ${e.net}; each card adds ${margins.join(", ")}`);
    }
    if (lossOld > 1 && examples.length < 4) examples.push(`${spend.monthlyTotal} a month: before ${o.map(name).join(" + ")} = ${netOfCards(o)}; now ${n.map(name).join(" + ")} = ${netOfCards(n)} riyals a year`);
    // He holds one card: the best wallet that keeps it, of the same size.
    const h = pool[Math.floor(rnd() * pool.length)];
    const oh = oldSuggest([h], all, spend);
    const nh = suggestWallet([h], all, spend).cards;
    for (const [list, t] of [[oh, tally.oldHeld], [nh, tally.nowHeld]] as const) {
      if (!list.some((c) => c.id === h.id)) continue;
      const exh = bestOf(pool, priced, full, [idx.get(h.id)!])[String(list.length)];
      count(t, (exh?.net ?? 0) - netOfCards(list));
    }
  }
  const line = (label: string, t: { same: number; worse: number; max: number; sum: number }) =>
    console.log(`${label}: best of its size in ${t.same} of ${t.same + t.worse}; missed in ${t.worse} (most ${t.max} riyals a year, average ${t.worse ? Math.round(t.sum / t.worse) : 0})`);
  line("FROM NOTHING, before", tally.old);
  line("FROM NOTHING, now   ", tally.now);
  line("HOLDS A CARD, before", tally.oldHeld);
  line("HOLDS A CARD, now   ", tally.nowHeld);
  console.log(`now returns more than before in ${nowMore} of ${N} spends`);
  examples.forEach((e) => console.log(" -", e));
  process.exit(0);
})();
