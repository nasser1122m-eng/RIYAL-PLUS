import { useEffect, useMemo, useState } from "react";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";
import { KButton, KCard, KCardRow, KLabel, KMoney, KPageHeader, KTotal } from "@/components/kit";
import { CardArt, ROLE_ICON, useHoldings } from "@/components/rp/wallet-phone";
import { ShopNext } from "@/components/rp/shop-next";
import { OfferTile, riyadhToday } from "@/components/rp/offer-tile";
import { trackEvent } from "@/lib/analytics";
import { effectiveTotal, listAr, loadAsked, loadChoice, walletRoles, walletUpgrade, type WalletChoice, type WalletOffer, type WalletOffersReply } from "@/lib/my-wallet";

/**
 * The home page for a returning visitor (17 Nov 2026, loop 1; Head of Design's brief §4): this browser already has a
 * wallet («محفظتي»), so the home opens on it. A title; the total on the dark panel (32 px) with the cards and their
 * roles and «افتح محفظتي»; «وش بتشتري هالأسبوع؟»; this week's offers on his cards (soonest last day first); and
 * «يفوتك» only under the 200-riyal rule. A new visitor keeps today's home page.
 */
export function returningChoice(): WalletChoice | null {
  const choice = loadChoice();
  return loadAsked() || choice.ids.length > 0 ? choice : null;
}

const OFFERS_SHOWN = 4;

export function MemberHome({ choice }: { choice: WalletChoice }) {
  const ids = choice.ids;
  const [answered] = useState(() => loadAsked());
  // 18 Nov 2026: the same reply as the result: his wallet and the one we suggest from it (with no cards, from nothing).
  const { reply } = useHoldings(ids, effectiveTotal(choice), choice.amounts, choice.pref, false, answered);
  const h = ids.length > 0 ? (reply?.holdings ?? null) : null;
  const sug = reply?.suggested ?? null;
  const roles = useMemo(() => walletRoles(h?.guide ?? []), [h]);
  // «يفوتك»: the result's gap and the cards it adds, only at 200 riyals a year or more.
  const up = answered && ids.length > 0 ? walletUpgrade(sug) : null;
  const want = ids.length > 0 || (sug?.cardIds.length ?? 0) > 0;
  const { data: all = [] } = useListCards({ limit: 250 }, { query: { enabled: want, queryKey: getListCardsQueryKey({ limit: 250 }) } });
  const byId = useMemo(() => new Map(all.map((c) => [c.id, c])), [all]);
  const held = ids.map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => c != null);
  const upCards = (up?.cardIds ?? []).map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => c != null);
  // No cards of his own: the wallet we suggest for his spend, its cards marked «نقترح».
  const planCards = ids.length === 0 ? (sug?.cardIds ?? []).map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => c != null) : [];

  const [offers, setOffers] = useState<WalletOffer[]>([]);
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    let alive = true;
    fetch("/api/advisor/holdings/offers", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cardIds: key.split(",").map(Number) }) })
      .then((r) => (r.ok ? (r.json() as Promise<WalletOffersReply>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (alive) setOffers([...d.offers].sort((a, b) => a.endsAt.localeCompare(b.endsAt)).slice(0, OFFERS_SHOWN));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  useEffect(() => trackEvent("member_home_view", { cards: ids.length }), [ids.length]);
  const today = riyadhToday();
  const minus = h != null && h.net < 0;

  return (
    <div className="k k-page" data-testid="member-home">
      <KPageHeader title="هلا، هذي محفظتك" titleId="mh-title" />

      {ids.length > 0 ? (
        <KTotal label={minus ? "تكلّفك بالسنة" : "ترجع لك بالسنة بعد الرسوم"} sar={h ? h.net : null} minus={minus} testId="member-home-total" busy={!h}>
          {held.length > 0 ? (
            <ul className="k-cardrows" aria-label="بطاقاتك">
              {held.map((c) => {
                const role = held.length > 1 ? roles.get(c.id) : undefined;
                const Icon = role ? ROLE_ICON[role.key as keyof typeof ROLE_ICON] : undefined;
                return <KCardRow key={c.id} size="compact" art={<CardArt card={c} />} tag="معك" name={c.nameAr} role={role ? { icon: Icon ? <Icon aria-hidden /> : undefined, label: role.labelAr } : null} />;
              })}
            </ul>
          ) : null}
          <div className="k-row">
            <KButton variant="link" onPanel href="/my-wallet" testId="link-member-home-wallet">
              افتح محفظتي
            </KButton>
          </div>
        </KTotal>
      ) : sug && planCards.length > 0 ? (
        <KTotal label="صرفك يقدر يرجع لك" sar={sug.net} unit="ريال بالسنة" minus={sug.net < 0} testId="member-home-total">
          <ul className="k-cardrows" aria-label="البطاقات اللي نقترحها">
            {planCards.map((c) => (
              <KCardRow key={c.id} size="compact" art={<CardArt card={c} />} tag="نقترح" name={c.nameAr} />
            ))}
          </ul>
          <div className="k-row">
            <KButton variant="link" onPanel href="/my-wallet" testId="link-member-home-wallet">
              افتح محفظتي
            </KButton>
          </div>
        </KTotal>
      ) : (
        <KCard>
          <p className="k-card-text">محفظتك المقترحة جاهزة.</p>
          <KButton href="/my-wallet" testId="link-member-home-wallet">
            افتح محفظتي
          </KButton>
        </KCard>
      )}

      <ShopNext from="member_home" mine={ids} />

      {offers.length > 0 ? (
        <section className="k-stack" aria-labelledby="mh-offers-title">
          <h2 id="mh-offers-title" className="k-section-title">
            عروض على بطاقاتك هالأسبوع
          </h2>
          <ul className="ot-tiles">
            {offers.map((o) => (
              <OfferTile key={o.id} offer={o} today={today} held={o.cardIds.map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => c != null)} where="member_home" />
            ))}
          </ul>
          <div className="k-row">
            <KButton variant="link" href="/offers">
              كل العروض
            </KButton>
          </div>
        </section>
      ) : null}

      {up && upCards.length > 0 ? (
        <KCard labelledBy="mh-miss-title" testId="member-home-miss">
          {up.estimate ? <KLabel>تقدير</KLabel> : null}
          <h2 id="mh-miss-title" className="k-card-title">
            يفوتك <KMoney sar={up.gap} per="year" />
          </h2>
          <p className="k-card-text">مع المحفظة اللي نقترحها لك، وفيها {listAr(upCards.map((c) => c.nameAr))}، على صرفك كله بعد الرسوم. حسب شروط البنك.</p>
          <div className="k-row">
            <KButton variant="link" href="/my-wallet" onClick={() => trackEvent("upgrade_click", { from: "member_home", card: upCards[0].slug, gain: up.gap })} testId="link-member-home-miss">
              شوف المحفظة اللي نقترحها
            </KButton>
          </div>
        </KCard>
      ) : null}
    </div>
  );
}
