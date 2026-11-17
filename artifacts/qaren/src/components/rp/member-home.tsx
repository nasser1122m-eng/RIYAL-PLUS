import { useEffect, useMemo, useState } from "react";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";
import { KButton, KCard, KCardRow, KMoney, KOfferRow, KPageHeader, KTotal } from "@/components/kit";
import { CardArt, ROLE_ICON, useHoldings } from "@/components/rp/wallet-phone";
import { ShopNext } from "@/components/rp/shop-next";
import { riyadhToday } from "@/components/rp/offer-tile";
import { trackEvent } from "@/lib/analytics";
import { effectiveTotal, loadAsked, loadChoice, upgradeWorth, walletRoles, type WalletChoice, type WalletOffer, type WalletOffersReply } from "@/lib/my-wallet";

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
  const { reply } = useHoldings(ids, effectiveTotal(choice), choice.amounts, choice.pref, false);
  const h = reply?.holdings ?? null;
  const roles = useMemo(() => walletRoles(h?.guide ?? []), [h]);
  const up = answered ? upgradeWorth(reply?.addition) : null;
  const { data: all = [] } = useListCards({ limit: 250 }, { query: { enabled: ids.length > 0, queryKey: getListCardsQueryKey({ limit: 250 }) } });
  const byId = useMemo(() => new Map(all.map((c) => [c.id, c])), [all]);
  const held = ids.map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => c != null);
  const upCard = up ? (byId.get(up.cardId) ?? null) : null;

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
                return <KCardRow key={c.id} size="compact" art={<CardArt card={c} />} name={c.nameAr} role={role ? { icon: Icon ? <Icon aria-hidden /> : undefined, label: role.labelAr } : null} />;
              })}
            </ul>
          ) : null}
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
          <ul className="k-offers">
            {offers.map((o) => (
              <KOfferRow key={o.id} offer={o} today={today} who={byId.get(o.cardIds[0])?.nameAr ?? null} where="member_home" />
            ))}
          </ul>
          <div className="k-row">
            <KButton variant="link" href="/offers">
              كل العروض
            </KButton>
          </div>
        </section>
      ) : null}

      {up && upCard ? (
        <KCard labelledBy="mh-miss-title" testId="member-home-miss">
          <h2 id="mh-miss-title" className="k-card-title">
            يفوتك <KMoney sar={up.gain} per="year" />
          </h2>
          <p className="k-card-text">{upCard.nameAr} تزيد محفظتك على صرفك كله، بعد الرسوم. حسب شروط البنك.</p>
          <div className="k-row">
            <KButton variant="link" href={`/cards/${upCard.slug}`} onClick={() => trackEvent("upgrade_click", { from: "member_home", card: upCard.slug, gain: up.gain })}>
              شوف البطاقة
            </KButton>
          </div>
        </KCard>
      ) : null}
    </div>
  );
}
