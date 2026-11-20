import { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard as CreditCardIcon, ExternalLink, Info } from "lucide-react";
import { getListCardsQueryKey, useListCards, type CreditCard } from "@workspace/api-client-react";
import { CardArt } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { daysLeft, isAbroad, loadChoice, type BankOffer, type PublicOffersReply, type WalletOffersReply } from "@/lib/my-wallet";
import { coveredCards, dayMonthAr, offerCardLine, offerFigure } from "@/lib/offer-words";

export { OFFER_BANK_AR, shortCardName } from "@/lib/offer-words";
import "./my-wallet.css";
import "./bank-offer-tile.css";

/** Riyadh's date, YYYY-MM-DD: an offer's days left are counted from it. */
export const riyadhToday = (): string => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

/**
 * The visitor's own cards from «محفظتي» on this browser (the catalogue is shared with the rest of the page). `ready`
 * is false only while a wallet's cards are still loading, so a page can wait instead of showing an empty list.
 */
export function useHeldWallet(): { ids: number[]; cards: CreditCard[]; ready: boolean; reload: () => void } {
  const [ids, setIds] = useState(() => loadChoice().ids);
  const { data, isSuccess, isError } = useListCards({ limit: 250 }, { query: { enabled: ids.length > 0, queryKey: getListCardsQueryKey({ limit: 250 }) } });
  const cards = useMemo(() => {
    const byId = new Map((data ?? []).map((c) => [c.id, c]));
    return ids.map((id) => byId.get(id)).filter((c): c is CreditCard => c != null);
  }, [data, ids]);
  // A page that asks for his cards itself (the offers page) reads the wallet again once he has answered.
  const reload = useCallback(() => setIds(loadChoice().ids), []);
  return { ids, cards, ready: ids.length === 0 || isSuccess || isError, reload };
}

/** The visitor's own cards from «محفظتي» on this browser. */
export function useHeldCards(): CreditCard[] {
  return useHeldWallet().cards;
}

/**
 * One bank offer as a tile (15 Nov 2026; one link, 18 Nov 2026, release A2: Design's offer-row doc §1–2, Head of
 * Product's words §5). The whole tile is one link to the offer's page at the bank, in a new tab, with nothing else to
 * press inside it. Right to left: the letter tile; the shop and the offer's figure; what it applies to; which card;
 * the last day and «حسب شروط البنك», any condition that applies, and «افتح العرض». The link's name is its own text,
 * read in that order, so the card line is heard too.
 */
export function OfferTile({
  offer: o,
  today,
  held,
  bankAr,
  where,
  onOpen,
}: {
  offer: BankOffer;
  today: string;
  /** The visitor's cards («محفظتي»); the tile names his card when the offer covers one. */
  held?: readonly CreditCard[] | null;
  bankAr?: string | null;
  where: string;
  onOpen?: () => void;
}) {
  const left = daysLeft(o.endsAt, today);
  const { figure, words, scope } = offerFigure(o);
  const mine = coveredCards(o, held ?? []);
  const where_ = isAbroad(o) && o.countryAr ? (o.countryAr === "دولي" ? "برا السعودية" : `في ${o.countryAr}`) : null;
  const applies = [scope, where_].filter(Boolean).join("، ");
  // The conditions as short flags on one line (Innovation Scout's brief B3.4, 19 Nov 2026), in this order, only when
  // true: «بالبطاقة نفسها» first, because it decides whether the offer works for someone who pays by phone, then the
  // code. («مرة وحدة لكل عميل» and «تشتغل على مدى» join when the offers' data carries them.)
  const flags = [o.cardOnly ? "بالبطاقة نفسها، مو بالجوال" : null, o.codeAr ? `الرمز: ${o.codeAr}` : o.needsCode ? "برمز من صفحة العرض" : null].filter(
    (x): x is string => x != null,
  );
  return (
    <li className="ot-item" data-testid={`offer-${o.id}`}>
      <a
        className="ot-tile"
        href={o.url}
        target="_blank"
        rel="noopener"
        onClick={() => {
          onOpen?.();
          trackEvent("offer_click", { offer: o.id, bank: o.bankSlug, where, ...(mine[0] ? { card: mine[0].slug } : {}) });
        }}
      >
        <OfferTilePicture src={o.imageUrl} name={o.merchantAr} />
        <span className="ot-body">
          <span className="ot-head">
            <span className="ot-merchant">{o.merchantAr}</span>
            {figure ? <span className="ot-figure"><FigureParts text={figure} /></span> : null}
          </span>
          {words ? <span className="ot-words">{words}</span> : null}
          {applies ? <span className="ot-scope">{applies}</span> : null}
          <span className="ot-card">
            {mine[0] ? (
              <span className="ot-card-art" aria-hidden>
                <CardArt card={mine[0]} />
              </span>
            ) : (
              <CreditCardIcon aria-hidden />
            )}
            {/* The line itself says «على بطاقتك», so no «معك» label (Design, 18 Nov). */}
            <span className="ot-card-text">{offerCardLine(o, mine, bankAr)}</span>
          </span>
          {flags.length > 0 ? (
            <span className="ot-cond" data-testid={`offer-flags-${o.id}`}>
              <Info aria-hidden />
              {flags.join(" · ")}
            </span>
          ) : null}
          <span className="ot-foot">
            <span>
              {left <= 0 ? <b className="ot-today">ينتهي اليوم</b> : `لين ${dayMonthAr(o.endsAt, today)}`} · حسب شروط البنك
            </span>
            <span className="ot-open">
              افتح العرض <ExternalLink aria-hidden />
            </span>
          </span>
        </span>
      </a>
    </li>
  );
}

/**
 * «النقش» (the redesign, 19 Nov 2026): the offer's figure sits in the note's stub like a denomination, so its number
 * is marked apart from its words («خصم», «كاش باك», «حتى … ريال»). The text reads the same as before.
 */
function FigureParts({ text }: { text: string }) {
  const m = text.match(/^(.*?)\s*([%٪]?\d[\d.,]*[%٪]?)\s*(.*)$/);
  if (!m) return <>{text}</>;
  return (
    <>
      {m[1] ? <small>{m[1]} </small> : null}
      <b>{m[2]}</b>
      {m[3] ? <small> {m[3]}</small> : null}
    </>
  );
}

/** The shop's first letter, for the letter tile (an offer with no picture, or one that fails to load). */
export const offerLetter = (name: string): string => Array.from(name.trim().replace(/^ال(?=.{2,})/, ""))[0] ?? "";

/**
 * 18 Nov 2026 (Nasser: «تأكد إن كل الصور في المتاجر والمحلات كلها موجودة»): the shop's picture, our own copy of the
 * one the bank shows (only a path on our own site; never a bank's address). Most are wide logos, so the frame is wider
 * than the letter tile. No picture, or one that fails: the letter tile as before.
 */
function OfferTilePicture({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (src && src.startsWith("/") && !failed) {
    return (
      <span className="ot-logo ot-logo--pic" aria-hidden>
        <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      </span>
    );
  }
  return (
    <span className="ot-logo" aria-hidden>
      {offerLetter(name)}
    </span>
  );
}

/**
 * The shop's picture as its bank shows it on the offer (it stays on the bank's site). When the bank shows none, or
 * the picture does not load, the tile carries the first letter of the shop's name.
 */
export function OfferPicture({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  const letter = Array.from(name.trim().replace(/^ال(?=.{2,})/, ""))[0] ?? "";
  return (
    <div className={`mw-offer-pic${src && !failed ? "" : " is-letter"}`} aria-hidden>
      {src && !failed ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : letter}
    </div>
  );
}

/** Every live offer (GET /api/advisor/offers); null while it loads, and an empty list when the call fails. */
export function usePublicOffers(): (PublicOffersReply & { failed?: boolean; retry?: () => void }) | null {
  const [reply, setReply] = useState<(PublicOffersReply & { failed?: boolean }) | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    const ask = () => fetch("/api/advisor/offers").then((r) => (r.ok ? (r.json() as Promise<PublicOffersReply>) : Promise.reject(new Error(String(r.status)))));
    // One more try after a moment, then the page says the offers did not arrive (it used to say «0 عروض»).
    ask()
      .catch(() => new Promise<PublicOffersReply>((resolve, reject) => window.setTimeout(() => ask().then(resolve, reject), 1500)))
      .then((r) => alive && setReply(r))
      .catch(() => alive && setReply({ offers: [], sources: [], failed: true }));
    return () => {
      alive = false;
    };
  }, [attempt]);
  return reply ? { ...reply, retry: () => { setReply(null); setAttempt((n) => n + 1); } } : null;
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
