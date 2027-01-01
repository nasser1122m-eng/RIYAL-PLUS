// ريال+: what «الرئيسية» says, read from his own figures (1 Jan 2027).
// Nothing here is a new sum. The full figure is what his cards and his commitments still leave him (lib/journey.js,
// totalsOf) with what the steps he said he took already bring back (lib/gains.ts); the steps are the ones the
// two sections offer, the biggest first; a month's figure is the year's over twelve, as the pages say it.
import { useCallback, useEffect, useState } from "react";
import { base44, currentUser } from "@/app/api/base44Client";
import { getCardsPage } from "@/app/lib/cards-page-fns";
import { totalsOf } from "@/app/lib/journey";
import { suggestSavings } from "@/app/lib/savings-fns";
import { monthlyOf } from "@/app/lib/subscription-metrics";
import { gainsOf } from "@/lib/gains";

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);
export const perMonth = (year) => Math.floor(Math.max(0, Number(year) || 0) / 12);
export const plain = (value) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(Number(value) || 0));

/** His figures, read from his device: the cards page's answer, his commitments and their cheaper plans. */
export function useBoard() {
  const [state, setState] = useState({ loading: true, failed: false, page: null, subs: [], alternatives: [] });
  const [user, setUser] = useState(() => currentUser());
  const load = useCallback(async () => {
    setState((now) => ({ ...now, loading: true, failed: false }));
    try {
      // The cheaper plans are looked up from the prices on the device, then both halves are read together.
      await suggestSavings().catch(() => {});
      const [page, subs, alternatives] = await Promise.all([getCardsPage(), base44.entities.Subscription.list({ limit: 100 }), base44.entities.Alternative.list({ limit: 300 })]);
      setState({ loading: false, failed: false, page, subs: itemsOf(subs), alternatives: itemsOf(alternatives) });
      setUser(currentUser());
    } catch {
      setState((now) => ({ ...now, loading: false, failed: true }));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return { ...state, user, load };
}

/**
 * The plan the top bar names: the free version or the full one (lib/tier.js). Nobody is charged today, so the
 * full one is not called «مدفوعة»: it is the version, not a payment.
 */
export const planOf = (full) => (full ? { full: true, label: "النسخة الكاملة" } : { full: false, label: "خطّة مجانية" });

/** Everything the board says, from what was read. */
export function boardOf({ page, subs, alternatives, user }) {
  const totals = totalsOf(page, subs, alternatives);
  const gains = gainsOf(user?.card_switch, subs);
  const best = page.hasSpend ? page.best?.cashback : null;
  const active = subs.filter((sub) => sub.status === "active" || sub.status === "snoozed");
  const monthly = active.reduce((sum, sub) => sum + monthlyOf(sub), 0);

  // The steps still to take: his cards when they leave him more, each commitment with a cheaper plan after, and the
  // ones that ask him to accept a difference last, marked.
  const steps = [];
  if (totals.cardsYear > 0 && best?.cards?.length) {
    steps.push({
      key: "cards",
      kind: "cards",
      to: "/cards",
      cards: best.cards,
      title: best.cards.length === 1 ? "خذ هالبطاقة" : "خذ هالبطاقتين",
      net: Math.round(best.net),
      mine: best.counted ? Math.round(Math.max(0, best.mine)) : null,
      year: totals.cardsYear,
      sure: true,
    });
  }
  for (const one of totals.rows) {
    steps.push({ key: one.sub.id, kind: "sub", to: `/subscriptions#sub-${one.sub.id}`, sub: one.sub, title: one.best.name, instead: one.sub.name, year: Math.round(Number(one.best.savings_per_year || 0)), sure: one.sure });
  }
  steps.sort((a, b) => Number(b.sure) - Number(a.sure) || b.year - a.year);
  const sure = steps.filter((step) => step.sure);
  // The full figure: everything still to bring back (lib/journey.js, wholeYear: the steps that ask nothing of him
  // and the ones that ask him to accept a difference), with what the steps he took already do. 2 Jan 2027, the
  // owner: the figure stood at what asks nothing of him, and read 0 over commitments that save thousands.
  const whole = totals.wholeYear + gains.year;
  const hasMine = (page.use?.pay ?? []).some((row) => row.slug);

  return {
    totals,
    gains,
    best,
    active,
    monthly,
    steps,
    sure,
    whole,
    // `upTo`: part of the figure asks him to accept a difference, so it is worded «لغاية»; `sure` is the rest.
    amount: { year: whole, month: perMonth(whole), upTo: totals.moreYear > 0, sure: totals.year + gains.year },
    // Every step counts towards the figure now, so every step counts in the bar.
    progress: { done: gains.rows.length, total: gains.rows.length + steps.length, year: gains.year, month: perMonth(gains.year) },
    nothingYet: !page.hasSpend && active.length === 0,
    pay: { mine: page.use?.pay ?? [], ours: best?.pay ?? [], hasMine, both: Boolean(page.cards?.length > 0 && best?.counted && best?.better), custom: Boolean(best?.custom) },
  };
}
