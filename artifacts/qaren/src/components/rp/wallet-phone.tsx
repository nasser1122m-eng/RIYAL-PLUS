import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { ExternalLink, Plus, X } from "lucide-react";
import { categoryIcon } from "@/components/rp/category-icon";
import type { CreditCard } from "@workspace/api-client-react";
import { CardRender } from "@/components/rp/primitives";
import { trackEvent } from "@/lib/analytics";
import { cardApplyTarget, trackCardApplyClick, type ApplySource } from "@/lib/apply-link";
import { WALLET_MAX_CARDS, cardsAr, num, sar, tileAr, walletRoles, worthAr, type HeldResult, type HoldingsReply, type WalletChoice, type WalletPref } from "@/lib/my-wallet";

import "./my-wallet.css";

/**
 * The phone that shows a wallet: its cards and what they return in a year. Used by «محفظتي» (where cards are
 * added and removed) and by the home page (where it only shows). The drawing is our own: it is not a picture
 * of any company's wallet app and carries no brand of one.
 *
 * <WalletStage> is what makes a visitor look (owner, 14 Nov 2026: «ما فيه عنصر جذب»): the wallet's real cards
 * fan out from behind the phone, the yearly figure counts up, and two or three figures float beside it.
 */

export type WalletState = "idle" | "loading" | "done" | "error";

/** One valuation at a time; a newer wallet replaces an older request still on its way. */
/**
 * Whether a call that failed may succeed if asked again: the network dropped, the server was busy (5xx), or it said
 * «too many at once» (429). Anything else it refused (400, 404) would be refused again.
 */
export function worthAnotherTry(err: unknown): boolean {
  const status = Number(err instanceof Error ? err.message : NaN);
  return !Number.isFinite(status) || status === 429 || status >= 500;
}

/**
 * The server's figures for the held cards and the wallet it suggests from them. With `askEmpty` a visitor with no cards
 * is asked about too (18 Nov 2026): the reply then carries only the wallet suggested from nothing. `retry` asks again.
 */
export function useHoldings(ids: number[], total: number, amounts: WalletChoice["amounts"], pref: WalletPref = "best", track = true, askEmpty = false, islamicOnly = false, ownMoneyOnly = false) {
  const [state, setState] = useState<WalletState>("idle");
  const [reply, setReply] = useState<HoldingsReply | null>(null);
  const [again, setAgain] = useState(0);
  const turn = useRef(0);
  const key = JSON.stringify([ids, total, amounts, pref, askEmpty, again, islamicOnly, ownMoneyOnly]);
  useEffect(() => {
    const mine = ++turn.current;
    if (ids.length === 0 && !askEmpty) {
      setState("idle");
      setReply(null);
      return;
    }
    setState("loading");
    let later: number | undefined;
    const ask = (attempt: number) => {
      fetch("/api/advisor/holdings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cardIds: ids, monthlyTotal: total, amounts, preference: pref, ...(islamicOnly ? { islamicOnly: true } : {}), ...(ownMoneyOnly ? { ownMoneyOnly: true } : {}) }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<HoldingsReply>) : Promise.reject(new Error(String(r.status)))))
        .then((data) => {
          if (mine !== turn.current) return;
          setReply(data);
          setState("done");
          // 29 Nov 2026: the month's total is no longer sent here. The sums may be his bank statement's, which
          // are promised to go to our server for the sum only; «wallet_finish» still carries what he typed himself.
          if (track) trackEvent("my_wallet_valued", { cards: ids.length, pref, detailed: Object.keys(amounts).length > 0 });
        })
        .catch((err: unknown) => {
          if (mine !== turn.current) return;
          // 29 Nov 2026: a busy moment or a dropped connection is asked again twice, quietly, before the page says
          // «ما قدرنا نحسب الحين». A request the server refused as wrong is not asked again.
          if (attempt < 2 && worthAnotherTry(err)) later = window.setTimeout(() => ask(attempt + 1), attempt === 0 ? 1200 : 3500);
          else setState("error");
        });
    };
    // A short wait so typing an amount does not send a request per digit.
    const timer = window.setTimeout(() => ask(0), 250);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(later);
    };
    // `key` stands for ids, total, amounts, pref, askEmpty, the retries and the two answers that narrow the cards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const retry = useCallback(() => setAgain((n) => n + 1), []);
  return { state, reply, retry };
}

/** The wallet Rayyan would build from nothing for a spend and a kind of reward (/api/advisor/holdings/best). */
export async function fetchBuiltWallet(total: number, amounts: WalletChoice["amounts"], pref: WalletPref = "best"): Promise<number[]> {
  const r = await fetch("/api/advisor/holdings/best", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ monthlyTotal: total, amounts, preference: pref }),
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

/** A figure that counts up to its value the first time and whenever it changes; still for visitors who ask for less motion. */
export function useCountUp(target: number, ms = 900): number {
  const [shown, setShown] = useState(target);
  const from = useRef(0);
  useEffect(() => {
    const settle = () => {
      from.current = target;
      setShown(target);
    };
    // No counting for visitors who ask for less motion, nor on a page that is not on screen: a browser does not
    // draw frames for a hidden tab, and a figure stuck on its way up would be a wrong number.
    if (typeof window === "undefined" || document.visibilityState !== "visible" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      settle();
      return;
    }
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      const value = Math.round(start + (target - start) * eased);
      from.current = value;
      setShown(value);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // Whatever happens to the frames, the true figure is on screen shortly after.
    const sure = window.setTimeout(() => {
      cancelAnimationFrame(raf);
      settle();
    }, ms + 200);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(sure);
    };
  }, [target, ms]);
  return shown;
}

export interface StageChip {
  label: string;
  value: string;
}

/**
 * The stage around the phone: the wallet's own cards fanned out behind it (up to five, real card art), a glow,
 * and up to three figures floating beside it. Decoration only: everything on it is also said in the page.
 */
export function WalletStage({ fan, chips = [], tilt = false, children }: { fan: CreditCard[]; chips?: StageChip[]; tilt?: boolean; children: ReactNode }) {
  const cards = fan.slice(0, 5);
  return (
    <div className={`mw-stage${tilt ? " is-tilt" : ""}`}>
      {/* Keyed by the cards, so the fan opens again when the wallet changes. */}
      <div className="mw-fan" aria-hidden key={cards.map((c) => c.id).join("-")} style={{ "--n": cards.length } as CSSProperties}>
        {cards.length === 0
          ? [0, 1, 2].map((i) => <span key={i} className="is-ghost" style={{ "--i": i, "--n": 3 } as CSSProperties} />)
          : cards.map((c, i) => (
              <span key={c.id} style={{ "--i": i } as CSSProperties}>
                <CardArt card={c} />
              </span>
            ))}
      </div>
      {children}
      {chips.slice(0, 3).map((chip, i) => (
        <div key={chip.label} className={`mw-float mw-float-${i + 1}`} aria-hidden>
          <span>{chip.label}</span>
          <b>{chip.value}</b>
        </div>
      ))}
    </div>
  );
}

export function WalletPhone({
  held,
  byCard,
  state,
  reply,
  loadingCards = false,
  titleAr = "بطاقاتي",
  tagAr,
  pref = "best",
  tabs,
  applySource,
  haveIds,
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
  /** Miles or points asked for: the big figure is the miles or points, with what they are worth under it. */
  pref?: WalletPref;
  /** «محفظتي» and «محفظة ريال+» as two tabs in the head of the phone: one tap between them, in place. */
  tabs?: { rayyan: boolean; onMine: () => void; onRayyan: () => void };
  /** Proposed cards: «قدّم الآن» under each one (shown on phone screens), counted under this source. */
  applySource?: ApplySource;
  /** Cards the visitor already holds: they say «معك» instead. */
  haveIds?: number[];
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
  const kind = h && (pref === "miles" || pref === "points") ? (h.byKind.find((k) => k.kind === pref) ?? null) : null;
  const figure = useCountUp(kind ? kind.units : h ? Math.abs(h.net) : 0);
  // 17 Nov 2026 (owner's brief): each card says its role and where to pay with it.
  const roles = useMemo(() => walletRoles(h?.guide ?? []), [h]);
  return (
    <div className="mw-phone" data-testid="wallet-phone">
      <div className="mw-screen" aria-busy={state === "loading"}>
        {tabs ? (
          <div className="mw-tabs" role="group" aria-label="أي محفظة على الجوال">
            <button type="button" aria-pressed={!tabs.rayyan} onClick={tabs.onMine} data-testid="tab-wallet-mine">
              بطاقاتي
            </button>
            <button type="button" aria-pressed={tabs.rayyan} onClick={tabs.onRayyan} data-testid="tab-wallet-rayyan">
              محفظة ريال+
            </button>
          </div>
        ) : (
          <div className="mw-screen-head">
            <b>
              {titleAr}
              {tagAr ? <i>{tagAr}</i> : null}
            </b>
            {empty ? null : <span>{held.length > 1 && roles.size > 1 ? `${cardsAr(held.length)}، لكل وحدة دور` : cardsAr(held.length)}</span>}
          </div>
        )}
        <div className={`mw-total${h && h.net < 0 && !kind ? " is-minus" : ""}${state === "loading" ? " is-busy" : ""}`} aria-live="polite">
          {empty ? (
            <>
              <span className="mw-total-label">{state === "loading" || loadingCards ? "نجهّز المحفظة" : "محفظتك فاضية"}</span>
              <span className="mw-total-sub">{state === "loading" || loadingCards ? "لحظة." : "أضف البطاقات اللي معك، ونحسب لك كم ترجع بالسنة."}</span>
            </>
          ) : h && kind ? (
            <>
              <span className="mw-total-label">تجمع لك بالسنة</span>
              <span className="mw-total-figure" data-testid="text-wallet-net">
                <span aria-hidden>{num(figure)}</span>
                <span className="mw-sr">{num(kind.units)}</span> <small>{kind.unitAr}</small>
              </span>
              <span className="mw-total-sub">
                تعادل {worthAr(kind.sar, kind.sarHigh, kind.lowAr, kind.highAr)}. {h.net < 0 ? `والمحفظة تكلّفك ${sar(-h.net)} بعد الرسوم` : `وصافي المحفظة ${sar(h.net)} بعد الرسوم`}
              </span>
            </>
          ) : h ? (
            <>
              <span className="mw-total-label">{h.net < 0 ? "تكلّفك بالسنة" : "ترجع لك بالسنة بعد الرسوم"}</span>
              <span className="mw-total-figure" data-testid="text-wallet-net">
                <span aria-hidden>{num(figure)}</span>
                <span className="mw-sr">{num(Math.abs(h.net))}</span> <small>ريال</small>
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
                {(() => {
                  const role = roles.get(card.id);
                  if (!role) return null;
                  const Icon = categoryIcon(role.key);
                  return (
                    <span className="mw-tile-role" data-testid={`wallet-role-${card.slug}`}>
                      <b>
                        {Icon ? <Icon size={16} aria-hidden /> : null}
                        {role.labelAr}
                      </b>
                      <span>استخدمها في: {role.useAr}</span>
                    </span>
                  );
                })()}
                <span className="mw-tile-figure">{r ? tileAr(r) : " "}</span>
                {applySource ? (
                  haveIds?.includes(card.id) ? (
                    <span className="mw-tile-have">معك</span>
                  ) : (
                    (() => {
                      const apply = cardApplyTarget(card);
                      return apply ? (
                        <a className="mw-tile-apply" href={apply.href} target="_blank" rel="noopener" aria-label={`قدّم الآن على ${card.nameAr}`} data-testid={`link-tile-apply-${card.slug}`} onClick={() => trackCardApplyClick(card, applySource, "apply", apply.destination)}>
                          قدّم الآن <ExternalLink size={15} aria-hidden />
                        </a>
                      ) : null;
                    })()
                  )
                ) : null}
                {onRemove ? (
                  <button type="button" className="mw-tile-x" onClick={() => onRemove(card.id)} aria-label={`شيل ${card.nameAr} من بطاقاتي`}>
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
