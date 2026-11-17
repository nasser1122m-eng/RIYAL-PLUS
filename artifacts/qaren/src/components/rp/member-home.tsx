import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { getListCardsQueryKey, useListCards } from "@workspace/api-client-react";
import { CardArt, useHoldings } from "@/components/rp/wallet-phone";
import { ShopNext } from "@/components/rp/shop-next";
import { OfferTile, riyadhToday } from "@/components/rp/offer-tile";
import { trackEvent } from "@/lib/analytics";
import { effectiveTotal, loadAsked, loadChoice, sar, upgradeWorth, type WalletChoice, type WalletOffer, type WalletOffersReply } from "@/lib/my-wallet";
import "./my-wallet.css";

/**
 * The home page for a returning visitor (17 Nov 2026, loop 1): this browser already has a wallet («محفظتي»), so
 * the home opens on it: the yearly total, «وش بتشتري هالأسبوع؟», this week's offers on his cards (soonest last day
 * first), and «يفوتك» only under the 200-riyal rule. A new visitor keeps today's home page.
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

  return (
    <section className="hf-wrap mh" aria-labelledby="mh-title" data-testid="member-home">
      <h1 id="mh-title">هلا، هذي محفظتك</h1>
      {ids.length > 0 ? (
        <div className="mh-wallet">
          <div className={`mw-total${h && h.net < 0 ? " is-minus" : ""}`} aria-live="polite">
            <span className="mw-total-label">{h && h.net < 0 ? "تكلّفك بالسنة" : "ترجع لك بالسنة بعد الرسوم"}</span>
            <span className="mw-total-figure" data-testid="member-home-total">
              {h ? Math.abs(h.net).toLocaleString("en-US") : "…"} <small>ريال</small>
            </span>
          </div>
          {held.length > 0 ? (
            <ul className="mh-cards">
              {held.map((c) => (
                <li key={c.id}>
                  <span className="mh-card-art" aria-hidden>
                    <CardArt card={c} />
                  </span>
                  <span>{c.nameAr}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <Link href="/my-wallet" className="mh-open" data-testid="link-member-home-wallet">
            افتح محفظتي <ArrowLeft size={16} aria-hidden />
          </Link>
        </div>
      ) : (
        <div className="mh-wallet is-empty">
          <p>محفظتك المقترحة جاهزة.</p>
          <Link href="/my-wallet" className="btn-primary mh-open-btn" data-testid="link-member-home-wallet">
            افتح محفظتي
          </Link>
        </div>
      )}

      <ShopNext from="member_home" bare />

      {offers.length > 0 ? (
        <section className="mh-offers" aria-labelledby="mh-offers-title">
          <h2 id="mh-offers-title">عروض على بطاقاتك هالأسبوع</h2>
          <ul className="mw-offer-list ot-list">
            {offers.map((o) => (
              <OfferTile key={o.id} offer={o} today={today} card={byId.get(o.cardIds[0]) ?? null} where="member_home" />
            ))}
          </ul>
          <Link href="/offers" className="mh-open">
            كل العروض <ArrowLeft size={16} aria-hidden />
          </Link>
        </section>
      ) : null}

      {up && upCard ? (
        <section className="mh-miss" aria-labelledby="mh-miss-title" data-testid="member-home-miss">
          <h2 id="mh-miss-title">
            يفوتك <span className="rp-money">{sar(up.gain)}</span> بالسنة
          </h2>
          <p>{upCard.nameAr} تزيد محفظتك على صرفك كله، بعد الرسوم. حسب شروط البنك.</p>
          <Link href={`/cards/${upCard.slug}`} className="mh-open" onClick={() => trackEvent("upgrade_click", { from: "member_home", card: upCard.slug, gain: up.gain })}>
            شوف البطاقة <ArrowLeft size={16} aria-hidden />
          </Link>
        </section>
      ) : null}
    </section>
  );
}
