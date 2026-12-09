// Adapted for ريال+: the kinds of spending a statement is read into (lib/categories.js).
export const RATE_KEYS = [
  "groceries",
  "dining",
  "fuel",
  "online",
  "shopping",
  "travel",
  "international",
  "subscriptions",
  "bills",
  "other",
];

const rateOf = (card, key) => Number(card[`reward_${key}`] || 0);

export function walletValue(list, annual) {
  let gross = 0;
  for (const key of RATE_KEYS) {
    const best = list.reduce((max, card) => Math.max(max, rateOf(card, key)), 0);
    gross += ((annual[key] || 0) * best) / 100;
  }
  const fees = list.reduce((sum, card) => sum + Number(card.annual_fee || 0), 0);
  return gross - fees;
}

/**
 * Greedy wallet builder: adds the card that grows the wallet most, up to `maxCards`.
 * Each category is then assigned to whichever selected card rewards it best.
 */
export function buildCardMix(cards = [], annual = {}, { maxCards = 3, baselineRate = 1 } = {}) {
  const active = cards.filter((card) => card.is_active !== false);
  const totalSpend = RATE_KEYS.reduce((sum, key) => sum + (annual[key] || 0), 0);
  const baseline = (totalSpend * baselineRate) / 100;

  if (!active.length || totalSpend <= 0) {
    return { cards: [], gross: 0, fees: 0, net: 0, baseline: Math.round(baseline), savings: 0, totalSpend: Math.round(totalSpend) };
  }

  const selected = [];
  for (let i = 0; i < maxCards; i += 1) {
    let best = null;
    for (const card of active) {
      if (selected.includes(card)) continue;
      const gain = walletValue([...selected, card], annual) - walletValue(selected, annual);
      if (!best || gain > best.gain) best = { card, gain };
    }
    if (!best || best.gain <= 0) break;
    selected.push(best.card);
  }

  const assigned = {};
  for (const key of RATE_KEYS) {
    let winner = null;
    for (const card of selected) {
      if (!winner || rateOf(card, key) > rateOf(winner, key)) winner = card;
    }
    if (winner && rateOf(winner, key) > baselineRate) {
      assigned[winner.id] = [...(assigned[winner.id] || []), key];
    }
  }

  let gross = 0;
  for (const key of RATE_KEYS) {
    const best = selected.reduce((max, card) => Math.max(max, rateOf(card, key)), 0);
    gross += ((annual[key] || 0) * best) / 100;
  }
  const fees = selected.reduce((sum, card) => sum + Number(card.annual_fee || 0), 0);
  const net = gross - fees;

  const out = selected
    .map((card) => {
      const categories = assigned[card.id] || [];
      const cardGross = categories.reduce((sum, key) => sum + ((annual[key] || 0) * rateOf(card, key)) / 100, 0);
      return {
        id: card.id,
        name: card.name,
        issuer: card.issuer,
        network: card.network,
        color: card.color,
        annual_fee: Number(card.annual_fee || 0),
        assigned: categories,
        rewards: Math.round(cardGross),
      };
    })
    .filter((card) => card.assigned.length > 0);

  return {
    cards: out,
    gross: Math.round(gross),
    fees: Math.round(fees),
    net: Math.round(net),
    baseline: Math.round(baseline),
    savings: Math.max(0, Math.round(net - baseline)),
    totalSpend: Math.round(totalSpend),
  };
}