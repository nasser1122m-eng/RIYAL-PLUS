// «رجع لك» as it reads now, and the whole it is a share of: what he got back plus what is still to bring back.
// The same sums «الرئيسية» shows (lib/journey.js totalsOf, lib/gains.ts gainsOf), read from the device, so the
// bar that fills when he presses «أخذت المقترحة» or «بدّلتها» ends where the home page's bar stands.
import { base44, currentUser } from "@/app/api/base44Client";
import { getCardsPage } from "@/app/lib/cards-page-fns";
import { totalsOf } from "@/app/lib/journey";
import { gainsOf } from "@/lib/gains";

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);

export async function readGotBack() {
  const [page, subs, alternatives] = await Promise.all([getCardsPage(), base44.entities.Subscription.list({ limit: 100 }), base44.entities.Alternative.list({ limit: 300 })]);
  const totals = totalsOf(page, itemsOf(subs), itemsOf(alternatives));
  const gains = gainsOf(currentUser().card_switch, itemsOf(subs));
  return { year: gains.year, whole: totals.wholeYear + gains.year };
}

/** The same, and nothing if the device could not be read: the press itself must not fail over a picture. */
export const readGotBackQuietly = () => readGotBack().catch(() => null);
