import { useState, type ReactNode, type RefObject } from "react";
import { Link } from "wouter";
import { Armchair, Check, ChevronDown, ChevronLeft, CreditCard as CardIcon, Gauge, Gift, Globe, MapPin, Plus, Tag, Wallet, X } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { KButton, KChip, KLabel, KMoney, KPageHeader, KSheet } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { offerLetter } from "@/components/rp/offer-tile";
import { PayHere } from "@/components/rp/pay-here";
import { SpendDonut, type DonutPart } from "@/components/rp/spend-donut";
import { CardArt, useCountUp } from "@/components/rp/wallet-phone";
import { ApplyAction, heldMoney, planMoney, yours, type ResultView } from "@/components/rp/wallet-result";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatPercent } from "@/lib/format";
import { OFFER_CATEGORY_AR, UPGRADE_MIN_GAIN, WALLET_CARD_KINDS, WALLET_MAX_CARDS, WALLET_PREFS, daysLeft, kindLineAr, listAr, loungeAr, num, offersAr, welcomeGiftAr, welcomeOf, type HeldLine, type HeldResult, type Holdings, type KindTotal, type SuggestedWallet, type WalletCards, type WalletOffer, type WalletPref , type OfferCategory } from "@/lib/my-wallet";
import { bankNameAr, coveredCards, dayMonthAr, offerFigure, shortCardName } from "@/lib/offer-words";
import { reachOf } from "@/lib/wallet-dash";
import "./daily.css";
import "./wallet-dash.css";
import { liveWelcome } from "@/lib/welcome-bonus";

/**
 * «محفظتي»: the cards page. The owner, 27 and 28 Nov 2026, over five passes: a dashboard, then «not Cards focused and
 * too many things… what's your cards, their value compared to what we suggest (the maximum value), how to spend
 * efficiently, the offers only for your cards… use diagrams»; then «to reach the maximum value we sometimes need to
 * advise him to cancel a card»; then three rounds of polish: «الكلام الزايد ينشال… أي كلام بالرمادي ما له داعي ينشال،
 * كل شيء واضح من النظرة الأولى».
 *
 * Four things, one column, in the classes of the board on «صرفي» (components/rp/daily.css), so the two pages read as
 * one product:
 *
 *  1. his cards on the plate, with what they return a year; a card opens its own sheet;
 *  2. their value: a ring (his share of the most), two bars (his cards now against the wallet we suggest for the same
 *     spend), and the steps to the most: the card to add, the card to cancel;
 *  3. how to spend: a ring of his spend by card, and each card with what to pay for with it;
 *  4. the offers on the cards he holds, and only those.
 *
 * Every figure is the wallet engine's (the page's own reply); nothing here is worked out anew. A line is on the page
 * only when he needs it to act: no subtitle under a title, no sentence that repeats a button.
 */

/** A card's colour in the charts: the board's own bright four. Past four, the rest share the last. */
const CARD_TONES = ["#0e8f62", "#e9a514", "#2b7fd1", "#8a63d2"];
const cardTone = (i: number): string => CARD_TONES[Math.max(0, Math.min(i, CARD_TONES.length - 1))]!;

const rateAr = (pct: number | null): string => (pct == null ? "" : `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`);
const cardName = (c: CreditCard): string => shortCardName(c.nameAr, c.bank.slug);

function Box({ id, title, icon, end, testId, children }: { id: string; title: string; icon: ReactNode; end?: ReactNode; testId?: string; children: ReactNode }) {
  return (
    <section className="dy-card wd-box" aria-labelledby={`${id}-t`} data-testid={testId} id={id}>
      <div className="dy-card-head">
        <span className="dy-card-icon" aria-hidden>
          {icon}
        </span>
        <h2 id={`${id}-t`}>{title}</h2>
        {end ?? <span />}
      </div>
      {children}
    </section>
  );
}

/**
 * 29 Nov 2026 (the owner: «the Cards engine is not calculating the welcoming points»): a card we suggest is a card he
 * would newly apply for, so its welcome offer is his. It is said under the card's yearly line, as its own line, when
 * his spend on that card reaches the bank's condition: once, the first year, on top. The yearly figure stays a year's.
 */
function welcomeLine(r: HeldResult | undefined): ReactNode {
  const w = welcomeOf(r);
  if (!w) return null;
  // Miles and points are valued, not paid: their riyals carry «≈». Riyals back are riyals.
  return w.units > 0 ? (
    <>
      وأول سنة: {welcomeGiftAr(w)}{" "}
      <span className="wd-nowrap">
        ≈ <b>{num(w.sar)} ريال</b>
      </span>
    </>
  ) : (
    <>
      وأول سنة:{" "}
      <span className="wd-nowrap">
        <b>{num(w.sar)} ريال</b> ترحيبية
      </span>
    </>
  );
}

/**
 * A step to the most: a card with a badge (add or cancel), one line in riyals, one button. `onOpen`: the card's
 * picture opens its sheet, as his own cards do on the plate (a card we suggest keeps the bank's welcome line there).
 */
function StepTile({ kind, card, line, more, testId, onOpen, children }: { kind: "add" | "drop"; card: CreditCard; line: ReactNode; more?: ReactNode; testId: string; onOpen?: () => void; children?: ReactNode }) {
  const art = (
    <>
      <CardArt card={card} />
      <i>{kind === "add" ? <Plus /> : <X />}</i>
    </>
  );
  return (
    <li className={`wd-step is-${kind}`} data-testid={testId}>
      {onOpen ? (
        <button type="button" className="wd-step-art" onClick={onOpen} aria-label={`تفاصيل ${cardName(card)}`} data-testid={`button-${testId}-open`}>
          {art}
        </button>
      ) : (
        <span className="wd-step-art" aria-hidden>
          {art}
        </span>
      )}
      <div className="wd-step-words">
        <h3>{cardName(card)}</h3>
        <p>{line}</p>
        {more ? (
          <p className="wd-step-welcome" data-testid={`${testId}-welcome`}>
            {more}
          </p>
        ) : null}
      </div>
      {children ? <div className="wd-step-go">{children}</div> : null}
    </li>
  );
}

/** The shop's picture as «عروضي» loads it (components/rp/offer-tile.tsx), or its first letter. */
function OfferLogo({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="wd-offer-logo" aria-hidden>
      {src && !failed ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : offerLetter(name)}
    </span>
  );
}

/** One offer as a row and one link to the bank's page: the shop, what it is, on which of his cards, until when. */
function OfferRow({ o, today, held, named }: { o: WalletOffer; today: string; held: CreditCard[]; named: boolean }) {
  const { figure, words, scope } = offerFigure(o);
  const mine = coveredCards(o, held);
  // «خصم حتى 30%» reads as a big «30%» over «خصم حتى»; the wording is lib/offer-words.ts's own.
  const parts = figure?.match(/^(.*?) ?([\d,.]+ ?(?:%|ريال|دولار))$/) ?? null;
  const left = daysLeft(o.endsAt, today);
  const what = words ?? scope;
  return (
    <li data-testid={`offer-${o.id}`}>
      <a
        className="wd-offer"
        href={o.url}
        target="_blank"
        rel="noopener"
        onClick={() => trackEvent("offer_click", { offer: o.id, bank: o.bankSlug, where: "my_wallet_result", ...(mine[0] ? { card: mine[0].slug } : {}) })}
      >
        <OfferLogo src={o.imageUrl} name={o.merchantAr} />
        <span className="wd-offer-words">
          <b>{o.merchantAr}</b>
          {what ? <span className="wd-offer-what">{what}</span> : null}
          <span className="wd-offer-on">
            {named ? <span>{mine.length > 0 ? mine.slice(0, 2).map(cardName).join(" و") : o.cardsAr}</span> : null}
            <span>{left <= 0 ? "ينتهي اليوم" : `لين ${dayMonthAr(o.endsAt, today)}`}</span>
          </span>
        </span>
        {parts ? (
          <span className="wd-offer-figure">
            <small>{parts[1]}</small>
            <b dir="ltr">{parts[2]}</b>
          </span>
        ) : (
          <ChevronLeft aria-hidden className="wd-offer-go" />
        )}
      </a>
    </li>
  );
}

/** A card's kinds of spending, the ones at one rate on one row: «البنزين 3%», then «التسوّق، السفر… 1%». */
function byRate(kinds: HeldLine[]): HeldLine[][] {
  const rows = new Map<string, HeldLine[]>();
  for (const g of kinds) rows.set(String(g.ratePct), [...(rows.get(String(g.ratePct)) ?? []), g]);
  return [...rows.values()];
}

export function WalletDash({
  total,
  prefAr,
  pref,
  onPref,
  cardsKind,
  onCardsKind,
  estimate,
  onEdit,
  view,
  kind,
  busy,
  failed,
  onRetry,
  onAdd,
  onTake,
  onRemove,
  addRef,
  onOwn,
  save,
  heldIds,
  h,
  cards,
  byId,
  sug,
  offers,
  offersState = "done",
  onOffersRetry,
  uncoveredAr = [],
  today,
  guest = false,
  statementKept = false,
  commitSave = 0,
  disclaimer,
  mada = [],
}: {
  total: number;
  /** «، وتبي أميال» when he asked for a kind of reward. */
  prefAr: string;
  /** What he wants back from his cards, and which cards he wants suggested: chosen on the page itself (1 Dec 2026). */
  pref: WalletPref;
  onPref: (p: WalletPref) => void;
  cardsKind: WalletCards;
  onCardsKind: (k: WalletCards) => void;
  estimate: boolean;
  onEdit: () => void;
  view: ResultView | null;
  /** Miles or points asked for: what his wallet collects of them, said under the figure. */
  kind: KindTotal | null;
  kindWorthAr?: string;
  busy: boolean;
  failed: boolean;
  onRetry?: () => void;
  onAdd?: () => void;
  /** Put a suggested card among his own, from where it is suggested (28 Nov 2026, the owner: «علامة زايد أقدر أضيف البطاقات اللي تم اقتراحها لي»). */
  onTake?: (id: number) => void;
  /** He says he cancelled a card: it leaves his wallet here, and the page works the sum out again. */
  onRemove?: (cardId: number) => void;
  addRef?: RefObject<HTMLButtonElement | null>;
  /** No cards of his own: the way to add them. */
  onOwn?: () => void;
  save?: { saved: boolean; onSave: () => void; savedAr: string } | null;
  heldIds: number[];
  /** The wallet «كيف تصرف صح» describes: his own, or the one we suggest when he holds no card. */
  h: Holdings | null;
  /** Its cards, the one that carries most first. */
  cards: CreditCard[];
  byId: Map<number, CreditCard>;
  sug: SuggestedWallet | null;
  /** The offers on his own cards. */
  offers: WalletOffer[];
  /** Where the offers are: on their way, not reached, or here. The box never says «ما فيه عرض» before they are here. */
  offersState?: "loading" | "error" | "done";
  onOffersRetry?: () => void;
  /** The banks of his cards whose offers we have not read yet. */
  uncoveredAr?: string[];
  today: string;
  /** A visitor without an account (lib/guest.ts): nothing he answers is kept, and the other sections are closed to him. */
  guest?: boolean;
  /** His statement also filled «التزاماتي» and «صرفي» while he has no account: they wait for it (lib/guest.ts). */
  statementKept?: boolean;
  /** Riyals a year the published prices would keep him on his commitments: the figure «التزاماتي» opens on (lib/negotiate.ts, canSaveOf). */
  commitSave?: number;
  disclaimer?: string;
  /**
   * 1 Dec 2026 (the owner: «نضيف بطاقات مدى ضمن اختيار العميل لبطاقاته اللي يستخدمها عشان المقارنة»): the mada cards
   * he says he pays with (lib/mada.ts). They are on the plate with his cards and return nothing in the sums, so with
   * mada alone the comparison reads «الحين، بمدى: 0» against the wallet we suggest. They are in no figure of the
   * engine's: not in `view`, not in `h`, not in the offers.
   */
  mada?: CreditCard[];
}) {
  const [seen, setSeen] = useState<number | null>(null);
  const [offersShown, setOffersShown] = useState(4);
  const [offerCard, setOfferCard] = useState<number | null>(null);
  const [offerCat, setOfferCat] = useState<OfferCategory | null>(null);

  const own = heldIds.length > 0;
  const hasMada = mada.length > 0;
  /** Every card he says he holds: the count his cards are spoken of with («بطاقتك», «بطاقاتك»). */
  const mineCount = (view?.held.length ?? 0) + mada.length;
  const waiting = !view || (busy && !view);
  const plan = view?.plan ?? [];
  const held = view?.held ?? [];
  const inUnits = kind != null;
  const ready = !waiting && h != null && cards.length > 0;
  const tone = (id: number): string => cardTone(cards.findIndex((c) => c.id === id));

  // ---- 1. The plate is about his own cards; with none, about the wallet we suggest for his spend.
  const net = waiting ? null : own ? (view?.heldNet ?? null) : (view?.sugNet ?? null);
  const empty = !waiting && held.length === 0 && plan.length === 0;
  // No card of his own, and none fits what he chose (miles from debit and prepaid cards, say): said as it is.
  const noFit = empty && !own;
  const shown = useCountUp(Math.abs(net ?? 0), 700);
  const label = waiting
    ? failed
      ? "ما قدرنا نحسب الحين"
      : "نحسب المحفظة"
    : noFit
      ? "ما لقينا بطاقة تناسب اختيارك"
      : empty
        ? "محفظتك فاضية"
      : !own
        ? // The wallet we suggest can cost more than it returns (miles asked for on a small month): said as a cost.
          net != null && net < 0
          ? `${plan.length > 1 ? "البطاقات اللي نقترحها" : "البطاقة اللي نقترحها"} تكلّفك`
          : "صرفك يقدر يرجع لك"
        : net != null && net < 0
          ? `${yours(mineCount)} تكلّفك`
          : `${yours(mineCount)} ترجع لك`;
  const sub = waiting || empty ? null : !own ? (net != null && net < 0 ? null : "بالبطاقات اللي نقترحها") : kind && kind.kind !== "cash" ? `تجمع لك بالسنة ${kindLineAr(kind)}` : null;
  // What the welcome offers of the cards we suggest bring once (the ones worth saying), beside the year's figure.
  const welcomeSar = waiting ? 0 : plan.reduce((t, c) => t + (welcomeOf(c.r)?.sar ?? 0), 0);

  // ---- 2. Their value against the most his spend can return: the wallet we suggest for the same spend, after fees.
  // 29 Nov 2026 (the owner: «the value of the cards we suggest compared to your cards is not showing»): with no card
  // added the comparison is still there, 0 now against the most we suggest, so the box is on the page in every state.
  const heldNet = own ? (view?.heldNet ?? null) : waiting ? null : 0;
  const maxNet = view?.sugNet ?? null;
  const reach = !waiting ? reachOf(heldNet, maxNet) : null;
  const scale = Math.max(1, maxNet ?? 0, heldNet ?? 0);
  const gap = heldNet != null && maxNet != null ? Math.max(0, maxNet - heldNet) : 0;
  // The steps: a card to add (the engine's gain for it), and a card the suggested wallet leaves out, whose fee is more
  // than what it adds on his spend (28 Nov 2026, the owner: «ننصحه إنه يكنسل بطاقة»). We cancel nothing for him.
  const gainOf = (id: number): number | null => sug?.added.find((a) => a.cardId === id)?.gain ?? null;
  const drops = held.filter((c) => c.costs != null && c.costs > 0);
  const atTop = reach != null && (reach >= 100 || (plan.length === 0 && drops.length === 0));

  // ---- The total, cards and commitments together (30 Nov 2026, the owner: «make sure its showing how much tottal they
  // save after uploading the kashf 7sab»). The sheet of his statement shows one figure for both; the page he lands on
  // after it showed his cards alone, and the total was gone. It is said here again, in the sheet's own words, from what
  // the two pages hold now: for his cards, what the wallet we suggest returns over his own (all of it when he holds
  // none), the figures already on this page; for his commitments, the figure «التزاماتي» opens on. Nothing is worked
  // out anew, and the line is here only when his commitments have a saving: without one, the page's figure is the total.
  const cardsSave = waiting ? null : own ? Math.round(gap) : Math.max(0, Math.round(maxNet ?? 0));
  const commitPart = Math.max(0, Math.round(commitSave));
  // In riyals whatever he asked for: the plate's own figure is riyals when he asks for miles or points too.
  const totalSave = cardsSave != null && commitPart >= 1 ? cardsSave + commitPart : null;

  // ---- 3. How to spend: each card with the kinds of spending it is the one for.
  const lines = (h?.guide ?? []).filter((g) => byId.has(g.cardId));
  const uses = cards
    .map((c) => {
      const its = lines.filter((g) => g.cardId === c.id).sort((x, y) => (y.ratePct ?? 0) - (x.ratePct ?? 0) || y.monthly - x.monthly);
      return { card: c, rows: byRate(its), monthly: its.reduce((t, g) => t + g.monthly, 0) };
    })
    .filter((u) => u.rows.length > 0);
  const useTotal = uses.reduce((t, u) => t + u.monthly, 0);
  const useParts: DonutPart[] = uses.filter((u) => u.monthly > 0).map((u) => ({ key: String(u.card.id), label: cardName(u.card), value: u.monthly, color: tone(u.card.id), Icon: CardIcon }));

  // ---- 4. The offers on the cards he holds, the soonest to end first. No other card's offer is shown.
  const allOffers = own ? [...offers].sort((x, y) => x.endsAt.localeCompare(y.endsAt)) : [];
  const offerCards = held.map((c) => ({ card: c.card, count: allOffers.filter((o) => o.cardIds.includes(c.card.id)).length })).filter((x) => x.count > 0);
  const cardOffers = offerCard != null && offerCards.some((x) => x.card.id === offerCard) ? allOffers.filter((o) => o.cardIds.includes(offerCard)) : allOffers;
  // 28 Nov 2026 (the owner: «بدال عدد العروض، الفئات: يختار مطاعم ولا فنادق ولا غيره»): he picks the kind of offer,
  // from the kinds his cards' offers have.
  const offerCats = (Object.keys(OFFER_CATEGORY_AR) as OfferCategory[]).filter((c) => cardOffers.some((o) => o.category === c));
  const cat = offerCat != null && offerCats.includes(offerCat) ? offerCat : null;
  const hisOffers = cat ? cardOffers.filter((o) => o.category === cat) : cardOffers;
  const heldCards = held.map((c) => c.card);
  // The suggested card goes among his own with one press, where it is suggested; not when his wallet is full.
  const take = (card: CreditCard) =>
    onTake && heldIds.length < WALLET_MAX_CARDS && !heldIds.includes(card.id) ? (
      <KButton variant="primary" size="row" onClick={() => onTake(card.id)} testId={`button-wallet-take-${card.slug}`}>
        <Plus aria-hidden /> أضفها لبطاقاتي
      </KButton>
    ) : null;
  const pickOfferCard = (id: number | null) => {
    setOfferCard(id);
    setOffersShown(4);
  };

  // What «now» is in the comparison: his cards, his mada card alone (which returns nothing), or no card at all.
  const nowAr = own ? "بطاقاتك الحين" : hasMada ? "الحين، بمدى" : "الحين، بدون بطاقة";
  // The comparison needs a most to measure against: a suggested wallet that returns something after its fees.
  // 2 Dec 2026: with none to measure against, a card of his that costs more than it gives is still said (he chose
  // miles from debit and prepaid cards, say: none fits, and the engine's answer is to hold none). The total above
  // counts what cancelling it saves, so the step that says so is on the page, without the dial and the bars.
  const showValue = !waiting && heldNet != null && maxNet != null && (reach != null ? own || plan.length > 0 : own && drops.length > 0);
  // «احفظها»: with no card of his own a member can keep the suggested wallet as his plan.
  const keepBuilt =
    !own && save && !guest ? (
      <KButton variant="secondary" block onClick={save.saved ? undefined : save.onSave} disabled={save.saved} testId="button-wallet-keep-built">
        {save.saved ? (
          <>
            <Check aria-hidden /> {save.savedAr}
          </>
        ) : (
          "احفظها"
        )}
      </KButton>
    ) : null;

  const seenMada = seen == null ? null : (mada.find((c) => c.id === seen) ?? null);
  const seenCard = seen == null ? null : ([...held, ...plan].find((c) => c.card.id === seen) ?? null);
  const seenIsPlan = seenCard != null && plan.some((c) => c.card.id === seenCard.card.id);
  const seenPerks = seenCard ? [...seenCard.card.travelBenefitsAr, ...seenCard.card.insuranceBenefitsAr, ...seenCard.card.benefitsAr] : [];

  return (
    <div className="k k-page dy wd" dir="rtl" data-testid="wallet-result" data-state={view ? `${view.state}${view.gapFirst ? "" : "-estimate"}` : "wait"}>
      <KPageHeader
        title="بطاقاتي"
        line={
          <span data-testid="wallet-answers">
            على صرف <KMoney sar={total} back={false} /> بالشهر{prefAr}.{" "}
            <button type="button" className="k k-link k-link--inline" onClick={onEdit} data-testid="button-wallet-estimate-edit">
              عدّل
            </button>
          </span>
        }
      />

      {/* The total first: it is what his statement's sheet showed him, and the first thing he looks for after it. With
          cards of his own the plate below is tall, and a line under it would open below the fold. */}
      {totalSave != null && cardsSave != null ? (
        (() => {
          const inner = (
            <>
              <p className="wd-total-line">
                تقدر توفّر لغاية{" "}
                <b data-testid="text-wallet-total" data-value={totalSave}>
                  {num(totalSave)}
                </b>{" "}
                ريال بالسنة
              </p>
              <ul className="wd-total-parts" data-testid="wallet-total-parts">
                {cardsSave >= 1 ? (
                  <li data-value={cardsSave}>
                    من البطاقات <b>{num(cardsSave)}</b>
                  </li>
                ) : null}
                <li data-value={commitPart}>
                  من الالتزامات <b>{num(commitPart)}</b>
                </li>
              </ul>
              {guest ? null : <ChevronLeft size={22} aria-hidden />}
            </>
          );
          // The commitments' part opens on «التزاماتي», where each one says its own. Closed to a visitor without an account.
          return guest ? (
            <div className="wd-total" data-testid="wallet-total">
              {inner}
            </div>
          ) : (
            <Link href="/commitments" className="wd-total" onClick={() => trackEvent("wallet_total_commitments", {})} data-testid="wallet-total">
              {inner}
            </Link>
          );
        })()
      ) : null}

      {/* 1. His cards: what they return a year, and the cards themselves. A card opens its own sheet. */}
      <section className="dy-plate wd-plate" aria-live="polite" aria-busy={busy} data-testid="wallet-plate" data-own={own ? "1" : "0"}>
        <p className="dy-plate-label">{label}</p>
        {noFit ? (
          // Nothing to count: no figure is drawn, and the way on is the choice right under the plate.
          <p className="dy-plate-sub wd-plate-nofit" data-testid="wallet-nofit">
            غيّر اختيارك تحت، ونحسب لك من جديد.
          </p>
        ) : (
          <p className={`dy-plate-figure${net != null && net < 0 ? " is-minus" : ""}`}>
            <span data-testid="text-wallet-net">{net == null ? "…" : num(shown)}</span>
            <small>ريال بالسنة</small>
          </p>
        )}
        {sub ? <p className="dy-plate-sub">{sub}</p> : null}
        {!own && welcomeSar > 0 ? (
          <p className="wd-plate-welcome" data-testid="wallet-plate-welcome" data-value={welcomeSar}>
            وأول سنة <b>{num(welcomeSar)} ريال</b> عروض ترحيبية فوقها
          </p>
        ) : null}
        {failed && onRetry ? (
          <KButton variant="link" onPanel onClick={onRetry} testId="button-wallet-retry">
            جرّب مرة ثانية
          </KButton>
        ) : null}
        {(own && held.length > 0) || (hasMada && !waiting) ? (
          <ul className={`wd-hand wd-hand--${mineCount <= 4 ? mineCount : "many"}`} data-testid="wallet-held" aria-label="بطاقاتك">
            {held.map((c) => (
              <li key={c.card.id} data-testid={`wallet-row-${c.card.slug}`}>
                <button type="button" onClick={() => setSeen(c.card.id)} aria-label={`تفاصيل ${cardName(c.card)}`} data-testid={`button-wallet-card-${c.card.slug}`}>
                  <span className="wd-hand-art" aria-hidden>
                    <CardArt card={c.card} />
                  </span>
                  <span className="wd-hand-name">{cardName(c.card)}</span>
                  {c.costs != null && c.costs > 0 ? (
                    <span className="wd-hand-worth is-cost">
                      تكلّفك <b>{num(c.costs)}</b> ريال
                    </span>
                  ) : held.length === 1 ? null : c.r && c.r.priced && c.r.monthlySpend > 0 ? (
                    <span className="wd-hand-worth">
                      <b>{num(c.r.net)}</b> ريال
                    </span>
                  ) : c.r && c.r.monthlySpend === 0 ? (
                    <span className="wd-hand-worth is-cost">ما تحتاجها</span>
                  ) : null}
                </button>
              </li>
            ))}
            {mada.map((c) => (
              <li key={c.id} data-testid={`wallet-row-${c.slug}`}>
                <button type="button" onClick={() => setSeen(c.id)} aria-label={`تفاصيل ${cardName(c)}`} data-testid={`button-wallet-card-${c.slug}`}>
                  <span className="wd-hand-art" aria-hidden>
                    <CardArt card={c} />
                  </span>
                  <span className="wd-hand-name">{cardName(c)}</span>
                  <span className="wd-hand-worth is-mada">بدون عائد</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {(own || hasMada) && onAdd && held.length < WALLET_MAX_CARDS ? (
          <button type="button" className="dy-add" onClick={onAdd} ref={addRef} data-testid="button-wallet-add">
            <Plus aria-hidden />
            أضف أو شيل بطاقة
          </button>
        ) : null}
        {onOwn ? (
          <button type="button" className="dy-add" onClick={onOwn} data-testid="button-wallet-own">
            <Plus aria-hidden />
            أضف بطاقاتي اللي معي
          </button>
        ) : null}
      </section>

      {/* 1 Dec 2026 (the owner: «at the cards page let him be able to choose between max value, miles, cash back etc,
          also let them be able to choose only mada cards or it doesnt matter»). The figure above opens on the most his
          spend can return; here he says what he wants back, and which cards, and the page works it out again. The
          first question and its answers are the ones the questions ask (pages/my-wallet.tsx). */}
      <section className="wd-want" data-testid="wallet-want">
        <div className="wd-want-row">
          <h2 id="wd-want-pref">وش تبي ترجع لك بطاقاتك؟</h2>
          <div className="k k-chips" role="radiogroup" aria-labelledby="wd-want-pref">
            {WALLET_PREFS.map((p) => (
              <KChip key={p.key} as="radio" chosen={pref === p.key} onClick={() => (pref === p.key ? undefined : onPref(p.key))} testId={`chip-wallet-pref-${p.key}`}>
                {p.label}
              </KChip>
            ))}
          </div>
        </div>
        <div className="wd-want-row">
          <h2 id="wd-want-cards">أي نوع بطاقات؟</h2>
          <div className="k k-chips" role="radiogroup" aria-labelledby="wd-want-cards">
            {WALLET_CARD_KINDS.map((k) => (
              <KChip key={k.key} as="radio" chosen={cardsKind === k.key} onClick={() => (cardsKind === k.key ? undefined : onCardsKind(k.key))} testId={`chip-wallet-cards-${k.key}`}>
                {k.label}
              </KChip>
            ))}
          </div>
          {cardsKind === "own" ? (
            <p className="wd-want-note" data-testid="wallet-want-note">
              بطاقات تدفع من رصيدك، بدون حد ائتماني.
            </p>
          ) : null}
        </div>
      </section>

      {waiting && !failed ? (
        <div className="wd-wait" aria-hidden data-testid="wallet-wait">
          <span />
          <span />
        </div>
      ) : null}

      {/* 2. Their value against the most, and the steps to it. With no card added: 0 now, and the cards we suggest. */}
      {showValue && heldNet != null && maxNet != null ? (
        <Box id={own ? "wd-value" : "wd-plan"} title="قيمة بطاقاتك" icon={<Gauge />} testId="wallet-value" end={!sug?.checked ? <KLabel>تقدير</KLabel> : undefined}>
          {reach != null ? (
          <div className="wd-value-top">
            <div className="wd-dial" data-testid="wallet-reach">
              <svg viewBox="0 0 120 120" aria-hidden>
                <circle cx="60" cy="60" r="50" className="wd-dial-track" />
                {reach > 0 ? <circle cx="60" cy="60" r="50" pathLength={100} className="wd-dial-fill" strokeDasharray={`${reach} 100`} transform="rotate(-90 60 60)" /> : null}
              </svg>
              <p>
                <b data-testid="text-wallet-reach" className={reach >= 100 ? "is-full" : undefined}>
                  <span dir="ltr">{reach}%</span>
                </b>
                <small>من أقصى قيمة</small>
              </p>
            </div>
            <div className="wd-bars" role="img" aria-label={`${nowAr} ${num(heldNet)} ريال بالسنة، وأقصى قيمة نقترحها ${num(maxNet)} ريال بالسنة`}>
              <div className="wd-bar-row">
                <p>
                  <span data-testid="text-wallet-now-basis">{nowAr}</span>
                  <b data-testid="text-wallet-now">
                    {num(heldNet)} <small>ريال</small>
                  </b>
                </p>
                <div className="wd-bar" aria-hidden>
                  {heldNet > 0 ? <i className="is-now" style={{ inlineSize: `${(heldNet / scale) * 100}%` }} /> : null}
                </div>
              </div>
              <div className="wd-bar-row">
                <p>
                  <span data-testid="text-wallet-max-basis">أقصى قيمة نقترحها</span>
                  <b data-testid="text-wallet-max">
                    {num(maxNet)} <small>ريال</small>
                  </b>
                </p>
                <div className="wd-bar" aria-hidden>
                  <i className="is-max" style={{ inlineSize: `${(maxNet / scale) * 100}%` }} />
                </div>
              </div>
            </div>
          </div>
          ) : null}

          {atTop ? (
            <p className="wd-verdict is-top" data-testid="wallet-verdict">
              <Check aria-hidden />
              <span>{reach != null && reach >= 100 ? `${yours(mineCount)} تاخذ أقصى قيمة.` : `ما فيه بطاقة تزيدك ${num(UPGRADE_MIN_GAIN)} ريال بالسنة أو أكثر.`}</span>
            </p>
          ) : (
            <>
              <p className="wd-verdict" data-testid="wallet-verdict">
                ناقصك <b>{num(gap)} ريال</b> بالسنة. نقترح:
              </p>
              <ul className="wd-steps" data-testid={own ? "wallet-steps" : "wallet-plan"}>
                {plan.map((c, i) => {
                  const gain = gainOf(c.card.id);
                  return (
                    <StepTile
                      key={c.card.id}
                      kind="add"
                      card={c.card}
                      testId={own ? `wallet-add-${c.card.slug}` : `wallet-row-${c.card.slug}`}
                      onOpen={() => setSeen(c.card.id)}
                      more={welcomeLine(c.r)}
                      line={
                        // Beside his own cards: what adding it brings. With no card added: what it returns in the
                        // wallet we suggest (in miles or points when he asked for them), as this box always said.
                        own && gain != null && gain > 0 ? (
                          <>
                            إضافتها تزيدك <b>{num(gain)} ريال</b> بالسنة
                          </>
                        ) : (
                          planMoney(c.r, inUnits)
                        )
                      }
                    >
                      {take(c.card)}
                      <ApplyAction card={c.card} first={i === 0} />
                    </StepTile>
                  );
                })}
                {drops.map((c) => (
                  <StepTile
                    key={c.card.id}
                    kind="drop"
                    card={c.card}
                    testId={`wallet-drop-${c.card.slug}`}
                    line={
                      <>
                        إلغاؤها يوفّر <b>{num(c.costs ?? 0)} ريال</b> بالسنة
                      </>
                    }
                  >
                    {onRemove ? (
                      <KButton variant="secondary" size="row" onClick={() => onRemove(c.card.id)} testId={`button-wallet-drop-${c.card.slug}`}>
                        ألغيتها؟ شيلها من بطاقاتي
                      </KButton>
                    ) : null}
                  </StepTile>
                ))}
              </ul>
              {drops.length > 0 ? (
                <p className="wd-note" data-testid="wallet-drop-note">
                  لو تحتاج مزاياها، مثل الصالات، خلّها. والإلغاء من البنك نفسه.
                </p>
              ) : null}
              {keepBuilt}
            </>
          )}
        </Box>
      ) : null}

      {/* No card of his own, and nothing to measure against (the wallet we suggest returns nothing after its fees
          on this spend): the cards we suggest are still the answer, as before. */}
      {!waiting && !own && plan.length > 0 && !showValue ? (
        <Box id="wd-plan" title={plan.length > 1 ? "البطاقات الصح" : "البطاقة الصح"} icon={<CardIcon />} end={<KLabel>نقترح</KLabel>}>
          <ul className="wd-steps" data-testid="wallet-plan">
            {plan.map((c, i) => (
              <StepTile key={c.card.id} kind="add" card={c.card} testId={`wallet-row-${c.card.slug}`} line={planMoney(c.r, inUnits)} more={welcomeLine(c.r)} onOpen={() => setSeen(c.card.id)}>
                {take(c.card)}
                <ApplyAction card={c.card} first={i === 0} />
              </StepTile>
            ))}
          </ul>
          {keepBuilt}
        </Box>
      ) : null}

      {/* 3. How to spend: a ring of his spend by card, and each card with what to pay for with it. */}
      {ready && uses.length > 0 ? (
        <Box id="wd-pay" title="كيف تصرف صح" icon={<MapPin />} testId="wallet-pay">
          <PayHere guide={h?.guide ?? []} byId={byId} />
          {useParts.length > 1 ? (
            <div className="wd-use-ring">
              <SpendDonut parts={useParts} totalLabel="صرفك بالشهر" />
            </div>
          ) : null}
          <ul className="wd-uses" data-testid="wallet-uses">
            {uses.map((u) => (
              <li key={u.card.id} data-testid={`wallet-use-${u.card.slug}`}>
                <div className="wd-use-head">
                  <span className="wd-use-art" aria-hidden>
                    <CardArt card={u.card} />
                  </span>
                  <p>
                    <b>ادفع بـ{cardName(u.card)}</b>
                    {useParts.length > 1 && u.monthly > 0 ? (
                      <span className="wd-use-share">
                        <i aria-hidden style={{ background: tone(u.card.id) }} />
                        <span dir="ltr">{Math.round((u.monthly / useTotal) * 100)}%</span> من صرفك
                      </span>
                    ) : null}
                  </p>
                </div>
                <ul className="wd-use-kinds">
                  {u.rows.map((row, i) => {
                    const Icon = (row.length === 1 ? categoryIcon(row[0]!.category) : null) ?? Wallet;
                    return (
                      <li key={row[0]!.category} className={i === 0 && u.rows.length > 1 ? "is-best" : undefined} data-testid={`wallet-kinds-${u.card.slug}-${i}`}>
                        <Icon aria-hidden />
                        <span>{row.map((g) => g.categoryAr).join("، ")}</span>
                        {row[0]!.ratePct != null ? <b dir="ltr">{rateAr(row[0]!.ratePct)}</b> : null}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </Box>
      ) : null}

      {/* 4. The offers on the cards he holds, and only those. */}
      {ready && own ? (
        <Box id="wd-offers" title="عروض بطاقاتك" icon={<Tag />} testId="wallet-fine-offers" end={
            offerCats.length > 1 ? (
              <label className="wd-cat">
                <span className="sr-only">فئة العرض</span>
                <select
                  value={cat ?? ""}
                  onChange={(e) => {
                    setOfferCat((e.target.value || null) as OfferCategory | null);
                    setOffersShown(4);
                  }}
                  data-testid="select-wallet-offer-kind"
                >
                  <option value="">كل الفئات</option>
                  {offerCats.map((c) => (
                    <option key={c} value={c}>
                      {OFFER_CATEGORY_AR[c]}
                    </option>
                  ))}
                </select>
                <ChevronDown aria-hidden />
              </label>
            ) : undefined
          }
        >
          {offersState === "loading" ? (
            <p className="wd-note" role="status" data-testid="wallet-offers-wait">
              نجيب عروض بطاقاتك…
            </p>
          ) : offersState === "error" ? (
            <>
              <p className="wd-note" role="alert" data-testid="wallet-offers-failed">
                ما قدرنا نجيب العروض الحين.
              </p>
              {onOffersRetry ? (
                <KButton variant="secondary" block onClick={onOffersRetry} testId="button-wallet-offers-retry">
                  جرّب مرة ثانية
                </KButton>
              ) : null}
            </>
          ) : hisOffers.length > 0 ? (
            <>
              {offerCards.length > 1 ? (
                <div className="wd-chips" role="radiogroup" aria-label="عروض أي بطاقة" data-testid="wallet-offer-cards">
                  <KChip as="radio" chosen={offerCard == null} onClick={() => pickOfferCard(null)} testId="chip-wallet-offers-all">
                    الكل
                  </KChip>
                  {offerCards.map((x) => (
                    <KChip key={x.card.id} as="radio" chosen={offerCard === x.card.id} onClick={() => pickOfferCard(x.card.id)} testId={`chip-wallet-offers-${x.card.slug}`}>
                      {cardName(x.card)}
                    </KChip>
                  ))}
                </div>
              ) : null}
              <ul className="wd-offers">
                {hisOffers.slice(0, offersShown).map((o) => (
                  <OfferRow key={o.id} o={o} today={today} held={heldCards} named={offerCards.length > 1 && offerCard == null} />
                ))}
              </ul>
              {hisOffers.length > offersShown ? (
                <KButton variant="secondary" block onClick={() => setOffersShown((n) => n + 8)} testId="button-wallet-offers-more">
                  شوف أكثر
                </KButton>
              ) : null}
              <p className="wd-note">العروض حسب شروط البنك.</p>
            </>
          ) : (
            <p className="wd-note" data-testid="wallet-offers-none">
              {uncoveredAr.length > 0 ? `ما قرأنا عروض ${listAr(uncoveredAr)} بعد.` : "ما فيه عرض ساري على بطاقاتك الحين."}
            </p>
          )}
        </Box>
      ) : null}

      {/* With no card added: the box is still here, and says what fills it (29 Nov 2026, the owner: «not showing offers»). */}
      {ready && !own && onOwn ? (
        <Box id="wd-offers" title="عروض بطاقاتك" icon={<Tag />} testId="wallet-offers-own">
          <p className="wd-note">أضف بطاقاتك اللي معك، وتطلع هنا عروض البنوك عليها.</p>
          <KButton variant="secondary" block onClick={onOwn} testId="button-wallet-offers-own">
            <Plus aria-hidden /> أضف بطاقاتي اللي معي
          </KButton>
        </Box>
      ) : null}

      {/* With mada alone: the offers we read from the banks are on their credit cards, and the box says so. */}
      {ready && !own && hasMada && onAdd ? (
        <Box id="wd-offers" title="عروض بطاقاتك" icon={<Tag />} testId="wallet-offers-mada">
          <p className="wd-note">عروض البنوك اللي نقراها على البطاقات الائتمانية. لو معك وحدة أضفها، وتطلع عروضها هنا.</p>
          <KButton variant="secondary" block onClick={onAdd} testId="button-wallet-offers-add">
            <Plus aria-hidden /> أضف بطاقة ائتمانية
          </KButton>
        </Box>
      ) : null}

      {/* A visitor without an account: the way to keep his cards (lib/guest.ts). */}
      {guest && ready ? (
        <section className="wm-feature" aria-labelledby="wm-save-t" data-testid="wallet-save">
          <p className="wm-feature-tag">
            <Check size={16} aria-hidden /> لا تضيّع نتيجتك
          </p>
          <h2 id="wm-save-t">احفظ بطاقاتك بحساب مجاني</h2>
          <p className="wm-feature-line" data-testid="wallet-save-line">
            {statementKept
              ? "كشفك عبّى التزاماتك وميزانيتك وعملياتك بعد. بدون حساب تروح مع نهاية زيارتك؛ احفظها الحين وتلقاها في «التزاماتي» و«صرفي»."
              : "بدون حساب ما نحفظ أجوبتك، وتعيد الأسئلة كل مرة. احفظها الحين، وتنفتح لك «التزاماتي» و«صرفي» و«عروضي»."}
          </p>
          <Link href={`/sign-up?redirect_url=${encodeURIComponent("/my-wallet")}`} className="wm-feature-btn" onClick={() => trackEvent("wallet_save_cards", {})} data-testid="link-wallet-save-cards">
            احفظ بطاقاتي
          </Link>
          <Link href={`/sign-in?redirect_url=${encodeURIComponent("/my-wallet")}`} className="wm-feature-alt" data-testid="link-wallet-save-sign-in">
            عندي حساب، سجّل دخولي
          </Link>
        </section>
      ) : null}

      {/* What the sum rests on, and the engine's own disclaimer: once, at the foot. */}
      {/* 28 Nov 2026 (the owner: «زيد نهاية الصفحة زر… ينتقل للالتزامات»): a member's next step on the path, at the
          end of his wallet. A visitor without an account has the card above instead («التزاماتي» opens with one). */}
      {!guest && ready ? (
        <section className="wm-feature" aria-labelledby="wm-next-t" data-testid="wallet-next">
          <p className="wm-feature-tag">
            <Check size={16} aria-hidden /> رتّبنا بطاقاتك
          </p>
          <h2 id="wm-next-t">الحين دور التزاماتك</h2>
          <p className="wm-feature-line">أضف اشتراكاتك وفواتيرك، ونساعدك تقلّلها مثل ما ساعدناك في بطاقاتك: وين تلقاها أرخص، ووش تقدر تفاوض على سعره.</p>
          <Link href="/commitments" className="wm-feature-btn" onClick={() => trackEvent("wallet_next_commitments", {})} data-testid="link-wallet-next-commitments">
            أضف التزاماتي <ChevronLeft size={20} aria-hidden />
          </Link>
        </section>
      ) : null}

      {ready ? (
        <p className="wd-foot" data-testid="text-wallet-basis">
          {estimate ? "حسبناها على صرف تقديري، ولو تسدد المبلغ كامل كل شهر." : "حسبناها على صرفك اللي كتبته، ولو تسدد المبلغ كامل كل شهر."}
          {welcomeSar > 0 ? " العرض الترحيبي مرة وحدة للبطاقة الجديدة، وحسبناه بس إذا صرفك عليها يوصّل شرط البنك." : ""} {disclaimer ?? ""}
        </p>
      ) : null}

      {/* A mada card's sheet: why it is counted at nothing, in his words, and the way to take it off. */}
      <KSheet open={seenMada != null} onOpenChange={(v) => (v ? undefined : setSeen(null))} title={seenMada ? cardName(seenMada) : ""} line={seenMada ? bankNameAr(seenMada.bank.slug, seenMada.bank.nameAr) : undefined}>
        {seenMada ? (
          <div className="wd-sheet" data-testid="wallet-mada-sheet">
            <span className="wd-sheet-art" aria-hidden>
              <CardArt card={seenMada} />
            </span>
            <p className="wd-sheet-money">
              <b>0 ريال</b> بالسنة
            </p>
            <p className="wd-sheet-role">مدى تسحب من حسابك مباشرة، وما سجّلنا لها عائد منشور من البنك، فحسبناها صفر.</p>
            <p className="wd-sheet-role">لو بنكك يعطيك نقاط على مدى، ما دخلت في حسابنا.</p>
            {onRemove ? (
              <KButton
                variant="secondary"
                block
                onClick={() => {
                  const id = seenMada.id;
                  setSeen(null);
                  onRemove(id);
                }}
                testId="button-wallet-mada-remove"
              >
                شيلها من بطاقاتي
              </KButton>
            ) : null}
          </div>
        ) : null}
      </KSheet>

      {/* A card's own sheet: what it returns, what it is for, what it carries, and where its facts come from. */}
      <KSheet open={seenCard != null} onOpenChange={(v) => (v ? undefined : setSeen(null))} title={seenCard ? cardName(seenCard.card) : ""} line={seenCard ? bankNameAr(seenCard.card.bank.slug, seenCard.card.bank.nameAr) : undefined}>
        {seenCard ? (
          <div className="wd-sheet" data-testid="wallet-card-sheet">
            <span className="wd-sheet-art" aria-hidden>
              <CardArt card={seenCard.card} />
            </span>
            <p className="wd-sheet-money">{seenIsPlan ? planMoney(seenCard.r, inUnits) : heldMoney(seenCard.r, seenCard.costs, inUnits)}</p>
            {!seenIsPlan && seenCard.costs != null && seenCard.costs > 0 ? (
              <p className="wd-sheet-drop" data-testid="wallet-sheet-drop">
                نقترح تلغيها: إلغاؤها يوفّر {num(seenCard.costs)} ريال بالسنة{!sug?.checked ? " (تقدير)" : ""}.
              </p>
            ) : null}
            {seenCard.role && seenCard.costs == null ? <p className="wd-sheet-role">ادفع بها {seenCard.role.labelAr}</p> : null}
            {/* 29 Nov 2026: a bank that pays its cashback only from a month's spend on the card says so here. */}
            {seenCard.r?.floorSar ? (
              <p className="wd-sheet-role" data-testid="wallet-sheet-floor">
                شرط البنك: صرفك عليها يوصل {num(seenCard.r.floorSar)} ريال بالشهر، وأقل منه ما ترجّع نسبتها.
              </p>
            ) : null}
            {seenIsPlan && liveWelcome(seenCard.card.welcomeBonusAr) ? (
              <p className="wd-sheet-welcome" data-testid="wallet-sheet-welcome">
                <b>العرض الترحيبي من البنك:</b> {liveWelcome(seenCard.card.welcomeBonusAr)}
                {seenCard.r?.welcome ? ` حسبنا منه ${num(seenCard.r.welcome.sar)} ريال أول سنة.` : " ما حسبناه: صرفك على البطاقة ما يوصّل شرطه، أو البنك ما حدّد رقمه."}
              </p>
            ) : null}
            <ul className="wd-facts">
              <li>
                <Armchair aria-hidden /> {seenCard.card.loungeAccess ? `صالات: ${loungeAr(seenCard.card)}` : "بدون صالات"}
              </li>
              <li>
                <Globe aria-hidden />{" "}
                {seenCard.card.foreignTxFee == null ? "رسوم العملة برا غير منشورة" : seenCard.card.foreignTxFee === 0 ? "بدون رسوم عملة برا" : `${formatPercent(seenCard.card.foreignTxFee)} رسوم عملة برا`}
              </li>
              {seenPerks.map((text) => (
                <li key={text} data-testid="wallet-card-perk">
                  <Gift aria-hidden /> {text}
                </li>
              ))}
            </ul>
            {seenIsPlan ? (
              <div className="wd-step-go">
                <ApplyAction card={seenCard.card} first />
              </div>
            ) : onRemove ? (
              <KButton
                variant="secondary"
                block
                onClick={() => {
                  const id = seenCard.card.id;
                  setSeen(null);
                  onRemove(id);
                }}
                testId="button-wallet-sheet-remove"
              >
                شيلها من بطاقاتي
              </KButton>
            ) : null}
            <p className="wd-source">
              {seenCard.card.sourceUrl ? (
                <a href={seenCard.card.sourceUrl} target="_blank" rel="noopener">
                  المصدر: موقع البنك
                </a>
              ) : null}
              <span>آخر تحديث: {formatDate(seenCard.card.updatedAt)}</span>
            </p>
          </div>
        ) : null}
      </KSheet>
    </div>
  );
}
