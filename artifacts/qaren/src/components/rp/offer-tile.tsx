import { useEffect, useState } from "react";
import { ExternalLink, Tag } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardArt } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatPercent } from "@/lib/format";
import { daysLeft, isAbroad, type BankOffer, type PublicOffersReply, type WalletOffersReply } from "@/lib/my-wallet";
import "./my-wallet.css";

/** Riyadh's date, YYYY-MM-DD: an offer's days left are counted from it. */
export const riyadhToday = (): string => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

/**
 * One bank offer as a tile (15 Nov 2026): the discount as the picture, the shop, the offer, the bank's cards, the
 * last day, and the button to the offer's page at the bank. The same tile as «عروض على بطاقاتك» in «محفظتي».
 */
export function OfferTile({ offer: o, today, card, bankAr, where }: { offer: BankOffer; today: string; card?: CreditCard | null; bankAr?: string | null; where: string }) {
  const left = daysLeft(o.endsAt, today);
  return (
    <li className={`mw-offer is-${o.category}`} data-testid={`offer-${o.id}`}>
      <div className="mw-offer-pct" aria-hidden>
        {o.pct != null ? formatPercent(o.pct) : <Tag size={22} />}
      </div>
      <div className="mw-offer-main">
        <h3>{o.merchantAr}</h3>
        <p className="mw-offer-title">{o.titleAr}</p>
        <p className="mw-offer-meta">
          {card ? (
            <span className="mw-offer-card" aria-hidden>
              <CardArt card={card} />
            </span>
          ) : null}
          {bankAr ? <span>{bankAr}</span> : null}
          <span className={left <= 7 ? "is-soon" : undefined}>{left <= 30 ? (left <= 0 ? "ينتهي اليوم" : `باقي ${left} يوم`) : `لين ${formatDate(o.endsAt)}`}</span>
          {isAbroad(o) ? <span>{o.countryAr}</span> : null}
          {o.network ? <span>{o.cardsAr} فقط</span> : null}
          {o.codeAr ? <span>الرمز: {o.codeAr}</span> : o.needsCode ? <span>برمز من صفحة العرض</span> : null}
          {o.cardOnly ? <span className="is-card">بالبطاقة نفسها</span> : null}
        </p>
      </div>
      <a
        className="btn-outline mw-offer-go"
        href={o.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`افتح عرض ${o.merchantAr} عند البنك`}
        onClick={() => trackEvent("offer_click", { offer: o.id, bank: o.bankSlug, where })}
      >
        <span className="mw-offer-go-t">افتح العرض</span> <ExternalLink size={16} aria-hidden />
      </a>
    </li>
  );
}

/** Every live offer (GET /api/advisor/offers); null while it loads, and an empty list when the call fails. */
export function usePublicOffers(): PublicOffersReply | null {
  const [reply, setReply] = useState<PublicOffersReply | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/advisor/offers")
      .then((r) => (r.ok ? (r.json() as Promise<PublicOffersReply>) : Promise.reject(new Error(String(r.status)))))
      .then((r) => alive && setReply(r))
      .catch(() => alive && setReply({ offers: [], sources: [] }));
    return () => {
      alive = false;
    };
  }, []);
  return reply;
}

/** The offers one card can be used for (the same matching as «محفظتي»: its bank, and its network when the bank names one). */
export function useCardOffers(cardId: number | null): WalletOffersReply | null {
  const [data, setData] = useState<{ id: number; reply: WalletOffersReply } | null>(null);
  useEffect(() => {
    if (cardId == null) return;
    let alive = true;
    fetch("/api/advisor/holdings/offers", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cardIds: [cardId] }) })
      .then((r) => (r.ok ? (r.json() as Promise<WalletOffersReply>) : Promise.reject(new Error(String(r.status)))))
      .then((reply) => alive && setData({ id: cardId, reply }))
      .catch(() => alive && setData({ id: cardId, reply: { offers: [], sources: [], uncoveredBanksAr: [] } }));
    return () => {
      alive = false;
    };
  }, [cardId]);
  return data?.id === cardId ? data.reply : null;
}
