import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Plus, X } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { CardRender } from "@/components/rp/primitives";
import { trackEvent } from "@/lib/analytics";
import { WALLET_MAX_CARDS, cardsAr, num, sar, tileAr, type HeldResult, type HoldingsReply, type WalletChoice } from "@/lib/my-wallet";
import "./my-wallet.css";

/**
 * The phone that shows a wallet: its cards and what they return in a year. Used by «محفظتي» (where cards are
 * added and removed) and by the home page (where it only shows). The drawing is our own: it is not a picture
 * of any company's wallet app and carries no brand of one.
 */

export type WalletState = "idle" | "loading" | "done" | "error";

/** One valuation at a time; a newer wallet replaces an older request still on its way. */
export function useHoldings(ids: number[], total: number, amounts: WalletChoice["amounts"], track = true) {
  const [state, setState] = useState<WalletState>("idle");
  const [reply, setReply] = useState<HoldingsReply | null>(null);
  const turn = useRef(0);
  const key = JSON.stringify([ids, total, amounts]);
  useEffect(() => {
    const mine = ++turn.current;
    if (ids.length === 0) {
      setState("idle");
      setReply(null);
      return;
    }
    setState("loading");
    // A short wait so typing an amount does not send a request per digit.
    const timer = window.setTimeout(() => {
      fetch("/api/advisor/holdings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cardIds: ids, monthlyTotal: total, amounts }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<HoldingsReply>) : Promise.reject(new Error(String(r.status)))))
        .then((data) => {
          if (mine !== turn.current) return;
          setReply(data);
          setState("done");
          if (track) trackEvent("my_wallet_valued", { cards: ids.length, total, detailed: Object.keys(amounts).length > 0 });
        })
        .catch(() => {
          if (mine !== turn.current) return;
          setState("error");
        });
    }, 250);
    return () => window.clearTimeout(timer);
    // `key` stands for ids, total and amounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { state, reply };
}

/** The wallet Rayyan would build from nothing for a spend (/api/advisor/holdings/best). */
export async function fetchBuiltWallet(total: number, amounts: WalletChoice["amounts"]): Promise<number[]> {
  const r = await fetch("/api/advisor/holdings/best", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ monthlyTotal: total, amounts }),
  });
  if (!r.ok) throw new Error(String(r.status));
  const data = (await r.json()) as { cardIds: number[] };
  return Array.isArray(data.cardIds) ? data.cardIds : [];
}

export function CardArt({ card, className }: { card: CreditCard; className?: string }) {
  return (
    <CardRender
      color={card.cardArtColor}
      bankName={card.bank.nameAr}
      bank={card.bank}
      cardName={card.nameAr}
      imageUrl={card.imageUrl}
      network={card.network}
      tier={card.tier}
      size="sm"
      className={className}
    />
  );
}

export function WalletPhone({
  held,
  byCard,
  state,
  reply,
  loadingCards = false,
  titleAr = "محفظتي",
  tagAr,
  onAdd,
  onRemove,
  addRef,
  linkTiles = true,
  footer,
}: {
  held: CreditCard[];
  byCard: Map<number, HeldResult>;
  state: WalletState;
  reply: HoldingsReply | null;
  loadingCards?: boolean;
  titleAr?: string;
  /** A word beside the title when the wallet on screen is not the visitor's own: «مثال», «مقترحة». */
  tagAr?: string;
  /** Without these two the phone only shows. */
  onAdd?: () => void;
  onRemove?: (id: number) => void;
  addRef?: RefObject<HTMLButtonElement | null>;
  /** On «محفظتي» a card on the phone leads to its row below. */
  linkTiles?: boolean;
  /** Under the cards: the way in for a visitor with no cards yet. */
  footer?: ReactNode;
}) {
  const h = reply?.holdings ?? null;
  const empty = held.length === 0;
  return (
    <div className="mw-phone" data-testid="wallet-phone">
      <div className="mw-screen" aria-busy={state === "loading"}>
        <div className="mw-screen-head">
          <b>
            {titleAr}
            {tagAr ? <i>{tagAr}</i> : null}
          </b>
          {empty ? null : <span>{cardsAr(held.length)}</span>}
        </div>
        <div className={`mw-total${h && h.net < 0 ? " is-minus" : ""}${state === "loading" ? " is-busy" : ""}`} aria-live="polite">
          {empty ? (
            <>
              <span className="mw-total-label">{state === "loading" || loadingCards ? "نجهّز المحفظة" : "محفظتك فاضية"}</span>
              <span className="mw-total-sub">{state === "loading" || loadingCards ? "لحظة." : "أضف البطاقات اللي معك، ونحسب لك كم ترجع بالسنة."}</span>
            </>
          ) : h ? (
            <>
              <span className="mw-total-label">{h.net < 0 ? "تكلّفك بالسنة" : "ترجع لك بالسنة بعد الرسوم"}</span>
              <span className="mw-total-figure" data-testid="text-wallet-net">
                {num(Math.abs(h.net))} <small>ريال</small>
              </span>
              <span className="mw-total-sub">
                {h.net < 0 ? `رسومها ${sar(h.fees + h.fxCost)} ومكافآتها ${sar(h.rewards)}` : `${sar(h.rewards)} مكافآت، ناقص ${sar(h.fees + h.fxCost)} رسوم`}
              </span>
            </>
          ) : (
            <>
              <span className="mw-total-label">{state === "error" ? "ما قدرنا نحسب الحين" : "نحسب المحفظة"}</span>
              <span className="mw-total-sub">{state === "error" ? "تأكد من الاتصال وجرّب مرة ثانية." : "لحظة."}</span>
            </>
          )}
        </div>
        <ul className="mw-tiles">
          {held.map((card) => {
            const r = byCard.get(card.id);
            return (
              <li key={card.id} className={`mw-tile${r && r.monthlySpend === 0 ? " is-idle" : ""}`}>
                {linkTiles ? (
                  <a href={`#mw-card-${card.id}`} className="mw-tile-art" aria-label={`${card.nameAr}: التفاصيل`}>
                    <CardArt card={card} />
                  </a>
                ) : (
                  <span className="mw-tile-art">
                    <CardArt card={card} />
                  </span>
                )}
                <span className="mw-tile-figure">{r ? tileAr(r) : " "}</span>
                {onRemove ? (
                  <button type="button" className="mw-tile-x" onClick={() => onRemove(card.id)} aria-label={`شيل ${card.nameAr} من محفظتي`}>
                    <X size={14} aria-hidden />
                  </button>
                ) : null}
              </li>
            );
          })}
          {onAdd && held.length < WALLET_MAX_CARDS ? (
            <li className="mw-tile">
              <button type="button" ref={addRef} className="mw-tile-add" onClick={onAdd} disabled={loadingCards} data-testid="button-wallet-add">
                <Plus size={20} aria-hidden />
                <span>أضف بطاقة</span>
              </button>
            </li>
          ) : null}
        </ul>
        {footer}
      </div>
    </div>
  );
}
