import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { KButton, KLabel } from "@/components/kit";
import { CardRender } from "@/components/rp/primitives";
import { trackEvent } from "@/lib/analytics";
import { formatSAR } from "@/lib/format";
import { offersAr } from "@/lib/my-wallet";
import { bankNameAr, shortCardName } from "@/lib/offer-words";
import "./best-offer-cards.css";

/** One card in «أفضل البطاقات للخصومات», as /api/advisor/offers sends it (bestOfferCards in the API). */
export interface BestOfferCard {
  id: number;
  slug: string;
  nameAr: string;
  bankSlug: string;
  bankNameAr: string;
  network: string | null;
  imageUrl: string | null;
  cardArtColor: string | null;
  tier: string | null;
  annualFee: number | null;
  bank: { shortNameAr: string | null; logoUrl: string | null; brandColor: string | null };
  /** Live offers the card can be used with, today. */
  count: number;
  /** The biggest stated percentage among them. */
  topPct: number | null;
}

const feeAr = (fee: number | null): string => (fee == null ? "رسومها غير معلنة" : fee === 0 ? "بدون رسوم سنوية" : `رسومها ${formatSAR(Math.round(fee))} بالسنة`);

/**
 * 18 Nov 2026 (Nasser: «صفحة العروض، أبي أحد لما حد يدخل عليها يطلع وش أفضل بطاقة تعطيه خصم»): at the top of the
 * offers page, the three cards with the most live offers, one per bank, with the rule written out. «شوف عروضها» shows
 * that bank's offers in the list below; the card's name opens its page.
 */
export function BestOfferCards({ cards, heldIds, onPick }: { cards: readonly BestOfferCard[]; heldIds: readonly number[]; onPick: (bankSlug: string) => void }) {
  // «اللمسة» (Design board 13): on a phone the three cards sit in one row that swipes, with a dot for each.
  const row = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);
  if (cards.length === 0) return null;
  const onScroll = () => {
    const el = row.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    setAt(Math.min(cards.length - 1, Math.round(Math.abs(el.scrollLeft) / (first.offsetWidth + 12))));
  };
  return (
    <section className="k bc-best" aria-labelledby="best-offer-cards-title" data-testid="best-offer-cards">
      <h2 id="best-offer-cards-title" className="k-section-title">
        أفضل البطاقات للخصومات اليوم
      </h2>
      <p className="bc-rule">الأفضل هنا: عليها أكثر عروض من البنوك اليوم. بطاقة وحدة من كل بنك، والأقل رسوم لو تساوت. حسب شروط البنك.</p>
      <ol className="bc-list" ref={row} onScroll={onScroll}>
        {cards.map((c) => (
          <li key={c.id} className="bc-row" data-testid={`best-offer-card-${c.slug}`}>
            <span className="bc-art" aria-hidden>
              <CardRender
                size="sm"
                color={c.cardArtColor ?? c.bank.brandColor ?? "#0F5A44"}
                bankName={bankNameAr(c.bankSlug, c.bankNameAr)}
                bank={c.bank}
                cardName={c.nameAr}
                imageUrl={c.imageUrl}
                network={c.network as never}
                tier={c.tier as never}
                className="rp-card-art"
              />
            </span>
            <span className="bc-text">
              <b className="bc-name">
                {shortCardName(c.nameAr, c.bankSlug)}
                {heldIds.includes(c.id) ? (
                  <>
                    {" "}
                    <KLabel>معك</KLabel>
                  </>
                ) : null}
              </b>
              <span className="bc-facts">
                <b className="bc-count">{offersAr(c.count)}</b>
                {c.topPct != null ? (
                  <>
                    {" · أعلى خصم "}
                    <b className="bc-pct">{c.topPct}%</b>
                  </>
                ) : null}
              </span>
              <span className="bc-bank">
                <span className="bc-bankname">{bankNameAr(c.bankSlug, c.bankNameAr)} · </span>
                {feeAr(c.annualFee)}
              </span>
            </span>
            <span className="bc-go">
              <KButton variant="secondary" size="row" onClick={() => onPick(c.bankSlug)} testId={`button-best-offer-card-${c.slug}`}>
                شوف عروضها
              </KButton>
              <KButton variant="link" size="row" href={`/cards/${c.slug}`} onClick={() => trackEvent("offers_best_card_open", { card: c.slug })} testId={`link-best-offer-card-${c.slug}`}>
                تفاصيل البطاقة
              </KButton>
            </span>
          </li>
        ))}
      </ol>
      <div className="bc-dots" aria-hidden>
        {cards.map((c, i) => (
          <span key={c.id} className={i === at ? "is-on" : undefined} />
        ))}
      </div>
    </section>
  );
}

/**
 * 19 Nov 2026 (Innovation Scout's brief B2): the best cards folded into one line under the switch, so the offers come
 * first: the card with the most offers, its name and its count, and an arrow. A tap opens the three cards as before,
 * with the same rule and the same two buttons. The page shows it on «كل البنوك» only: on «على بطاقاتك» he is already
 * looking at his own cards.
 */
export function BestOfferCardsLine({ cards, heldIds, onPick }: { cards: readonly BestOfferCard[]; heldIds: readonly number[]; onPick: (bankSlug: string) => void }) {
  const [open, setOpen] = useState(false);
  const top = cards[0];
  if (!top) return null;
  return (
    <div className="bo-bestline-wrap">
      <button
        type="button"
        className="bo-bestline"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          if (!open) trackEvent("offers_best_cards_open", { card: top.slug });
        }}
        data-testid="button-best-cards-line"
      >
        <span className="bo-bestline-art" aria-hidden>
          <CardRender
            size="sm"
            color={top.cardArtColor ?? top.bank.brandColor ?? "#0F5A44"}
            bankName={bankNameAr(top.bankSlug, top.bankNameAr)}
            bank={top.bank}
            cardName={top.nameAr}
            imageUrl={top.imageUrl}
            network={top.network as never}
            tier={top.tier as never}
            className="rp-card-art"
          />
        </span>
        <span className="bo-bestline-text">
          أكثر بطاقة عليها عروض: <b>{shortCardName(top.nameAr, top.bankSlug)}</b> · {offersAr(top.count)}
        </span>
        <ChevronDown aria-hidden />
      </button>
      {open ? <BestOfferCards cards={cards} heldIds={heldIds} onPick={onPick} /> : null}
    </div>
  );
}
