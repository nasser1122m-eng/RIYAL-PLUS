import { useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Link } from "wouter";
import { AlertCircle, Armchair, BadgePercent, CalendarClock, Check, ChevronLeft, Clock, CreditCard as CardIcon, Gauge, Gift, Globe, Lightbulb, MapPin, Plane, Plus, ReceiptText, ShieldCheck, Tag, TrendingUp, Wallet, X } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { KButton, KChip, KLabel, KMoney, KPageHeader, KSheet } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { OfferTile } from "@/components/rp/offer-tile";
import { PayHere } from "@/components/rp/pay-here";
import { KIND_MAIN, SpendDonut, kindTone, type DonutPart } from "@/components/rp/spend-donut";
import { lostOf, useValues } from "@/components/rp/purchase-values";
import { BeforeAfter } from "@/components/rp/wallet-before-after";
import { CardArt, useCountUp } from "@/components/rp/wallet-phone";
import { ApplyAction, heldMoney, planMoney, yours, type ResultCard, type ResultView } from "@/components/rp/wallet-result";
import { daysAr, loadCommit } from "@/lib/commitments";
import { cycleOf, inCycle, loadDaily } from "@/lib/daily";
import { loadDeals } from "@/lib/deals";
import { ACCOUNTS_OPEN } from "@/lib/features";
import { formatDate, formatPercent } from "@/lib/format";
import { WALLET_MAX_CARDS, abroadFact, cardsAr, kindLineAr, loungeAr, num, offersAr, type KindTotal, type Holdings, type SuggestedWallet, type WalletOffer } from "@/lib/my-wallet";
import { bankNameAr, shortCardName } from "@/lib/offer-words";
import { DEALS, DAILY, SUBS } from "@/lib/site-tabs";
import { trackEvent } from "@/lib/analytics";
import { insightsOf, monthOf, reachOf, sharesOf, slicesOf, type CardShare, type Insight } from "@/lib/wallet-dash";
import "./daily.css";
import "./wallet-dash.css";

/**
 * «محفظتي» as a board (27 Nov 2026). The owner asked for «a super smart dashboard», then for the design to change
 * completely; the same day he picked the board on «صرفي» (pages/daily.tsx: the dark plate with the ring, three small
 * answers, one box a subject). «محفظتي» is that board's twin, in the same classes, so the two read as one product:
 *
 *  1. the plate: what his cards return a year, and the ring of his monthly spend by kind, in the kinds' own colours;
 *  2. three answers: a month, how much of the possible his cards take, their fees;
 *  3. «وش نشوف في محفظتك»: what to do about it, most riyals first;
 *  4. each kind of spending with its card and rate, under the till's search;
 *  5. his cards as tiles, each with its share of the spend and of the return; 6. the cards we suggest;
 *  7. his month in the other sections (or, for a visitor without an account, the way to keep his cards);
 *  8. the offers on his cards; 9. the perks.
 *
 * The figures are the ones «محفظتي» always showed (the wallet engine's reply) and the ones his other sections keep on
 * this device; lib/wallet-dash.ts chooses and cuts them. A card's money line is still the result's own wording
 * (components/rp/wallet-result.tsx).
 */

/** One colour per card, the same in the ring, the tiles and the bars. Past four, the rest share the last. */
const TONES = 4;
const toneOf = (i: number): number => Math.min(i, TONES - 1) + 1;
/** A card's kinds of spending in the ring: its colour, a step lighter each time, never fainter than this. */
const shadeOf = (shade: number): number => Math.max(0.34, 1 - shade * 0.2);

/** A card's colour in the two charts (his value by card, his spend by card): the board's own bright four. */
const CARD_TONES = ["#0e8f62", "#e9a514", "#2b7fd1", "#8a63d2"];
const cardTone = (i: number): string => CARD_TONES[Math.max(0, Math.min(i, CARD_TONES.length - 1))]!;

const rateAr = (pct: number | null): string => (pct == null ? "" : `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`);
const money = (n: number): string => (Number.isInteger(n) ? num(n) : n.toFixed(1));

function Box({ id, title, line, icon, end, className, testId, children }: { id: string; title: string; line?: string; icon: ReactNode; end?: ReactNode; className?: string; testId?: string; children: ReactNode }) {
  return (
    <section className={`dy-card wd-box${className ? ` ${className}` : ""}`} aria-labelledby={`${id}-t`} data-testid={testId} id={id}>
      <div className="dy-card-head">
        <span className="dy-card-icon" aria-hidden>
          {icon}
        </span>
        <div>
          <h2 id={`${id}-t`}>{title}</h2>
          {line ? <p>{line}</p> : null}
        </div>
        {end ?? <span />}
      </div>
      {children}
    </section>
  );
}

const INSIGHT_ICON = { gain: TrendingUp, cost: AlertCircle, time: Clock, good: Check } as const;

function InsightRow({ item, onGo }: { item: Insight; onGo: (to: string) => void }) {
  const Icon = INSIGHT_ICON[item.tone];
  const go = item.go;
  return (
    <li className={`wd-insight is-${item.tone} is-${item.kind}`} data-testid={`wallet-insight-${item.kind}`}>
      <span className="wd-insight-icon" aria-hidden>
        <Icon />
      </span>
      <div className="wd-insight-words">
        <b>
          {item.title} {item.estimate ? <KLabel>تقدير</KLabel> : null}
        </b>
        <span>{item.line}</span>
      </div>
      {go ? (
        go.to.startsWith("/") ? (
          <KButton variant="secondary" size="row" href={go.to} testId={`link-wallet-insight-${item.kind}`}>
            {go.label}
          </KButton>
        ) : (
          <KButton variant="secondary" size="row" onClick={() => onGo(go.to)} testId={`button-wallet-insight-${item.kind}`}>
            {go.label}
          </KButton>
        )
      ) : null}
    </li>
  );
}

/** One card as a tile: its picture, whose it is, its job, its money line, and its share of the spend and the return. */
function CardTile({ c, tone, color, share, plan, first, inUnits }: { c: ResultCard; tone: number; color?: string; share?: CardShare; plan: boolean; first: boolean; inUnits: boolean }) {
  const Icon = categoryIcon(c.role?.key);
  return (
    <li className={`wd-card wd-tone-${tone}`} data-testid={`wallet-row-${c.card.slug}`}>
      <span className="wd-card-art" aria-hidden>
        <CardArt card={c.card} />
      </span>
      <div className="wd-card-body">
        <p className="wd-card-top">
          {color ? <i aria-hidden style={{ background: color }} /> : null}
          <KLabel>{plan ? "نقترح" : "معك"}</KLabel>
        </p>
        <h3>{shortCardName(c.card.nameAr, c.card.bank.slug)}</h3>
        <p className="wd-card-role">
          {bankNameAr(c.card.bank.slug, c.card.bank.nameAr)}
          {c.role && c.costs == null ? (
            <span>
              {Icon ? <Icon aria-hidden /> : null}
              {c.role.labelAr}
            </span>
          ) : null}
        </p>
        <p className="wd-card-money">{plan ? planMoney(c.r, inUnits) : heldMoney(c.r, c.costs, inUnits)}</p>
        {share && share.monthly > 0 ? (
          <dl className="wd-card-meters">
            {(
              [
                ["من صرفك", share.spendPct],
                ["من عائدك", share.backPct],
              ] as const
            ).map(([label, pct]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <span className="wd-mini" aria-hidden>
                    <i style={{ inlineSize: `${pct}%` }} />
                  </span>
                  <b dir="ltr">{pct}%</b>
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      {plan ? (
        <div className="wd-card-go">
          <ApplyAction card={c.card} first={first} />
        </div>
      ) : null}
    </li>
  );
}

export function WalletDash({
  total,
  prefAr,
  estimate,
  onEdit,
  view,
  kind,
  busy,
  failed,
  onRetry,
  onAdd,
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
  today,
  guest = false,
  disclaimer,
}: {
  total: number;
  /** «، وتبي أميال» when he asked for a kind of reward. */
  prefAr: string;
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
  /** He says he cancelled a card: it leaves his wallet here, and the page works the sum out again. */
  onRemove?: (cardId: number) => void;
  addRef?: RefObject<HTMLButtonElement | null>;
  /** No cards of his own: the way to add them. */
  onOwn?: () => void;
  save?: { saved: boolean; onSave: () => void; savedAr: string } | null;
  heldIds: number[];
  /** The wallet the lower parts describe: his own, or the one we suggest when he holds no card. */
  h: Holdings | null;
  /** Its cards, the one that carries most first. */
  cards: CreditCard[];
  byId: Map<number, CreditCard>;
  sug: SuggestedWallet | null;
  /** The offers on his own cards. */
  offers: WalletOffer[];
  today: string;
  /** A visitor without an account (lib/guest.ts): nothing he answers is kept, and the other sections are closed to him. */
  guest?: boolean;
  disclaimer?: string;
}) {
  const [seen, setSeen] = useState<number | null>(null);
  const [offersShown, setOffersShown] = useState(3);
  const [offerCard, setOfferCard] = useState<number | null>(null);
  const pickOfferCard = (id: number | null) => {
    setOfferCard(id);
    setOffersShown(3);
  };
  const own = heldIds.length > 0;
  const waiting = !view || (busy && !view);
  const plan = view?.plan ?? [];
  const held = view?.held ?? [];
  const inUnits = kind != null;

  const name = (id: number): string => {
    const c = byId.get(id);
    return c ? shortCardName(c.nameAr, c.bank.slug) : "";
  };

  // The band is about his own cards; with none, about the wallet we suggest for his spend.
  const bandH = own ? (view?.heldH ?? null) : (view?.sugH ?? null);
  const net = waiting ? null : own ? (view?.heldNet ?? null) : (view?.sugNet ?? null);
  const empty = !waiting && held.length === 0 && plan.length === 0;
  const shown = useCountUp(Math.abs(net ?? 0), 700);
  const label = waiting
    ? failed
      ? "ما قدرنا نحسب الحين"
      : "نحسب المحفظة"
    : empty
      ? "محفظتك فاضية"
      : !own
        ? "صرفك يقدر يرجع لك"
        : net != null && net < 0
          ? `${yours(held.length)} تكلّفك`
          : `${yours(held.length)} ترجع لك`;
  const sub =
    waiting || empty ? null : !own ? "بالبطاقات اللي نقترحها لك" : kind && kind.kind !== "cash" ? `تجمع لك بالسنة ${kindLineAr(kind)}.` : bandH ? `${num(bandH.rewards)} ريال مكافآت، ناقص ${num(bandH.fees + bandH.fxCost)} ريال رسوم` : null;
  const reach = own && !waiting ? reachOf(view?.heldNet ?? null, view?.sugNet ?? null) : null;

  const insights = view
    ? insightsOf({
        heldCount: heldIds.length,
        state: view.state,
        gapFirst: view.gapFirst,
        sug,
        held: (view.heldH?.cards ?? []).map((r) => ({ cardId: r.cardId, monthlySpend: r.monthlySpend, fee: r.fee })),
        nameOf: name,
        // The page is about his cards: what «صرفي» and «التزاماتي» hold is said on their own pages.
        lost: null,
        month: null,
        offers: own ? offers : [],
        today,
      })
    : [];

  const tone = new Map(cards.map((c, i) => [c.id, toneOf(i)]));
  // Each kind of spending he wrote, its card's largest first; the ring groups the three small kinds as «صرفي» does.
  const kinds = slicesOf(h?.guide ?? [], cards.map((c) => c.id)).sort((x, y) => y.monthly - x.monthly);
  const top = Math.max(1, ...kinds.map((k) => k.monthly));
  const main: readonly string[] = KIND_MAIN;
  const parts: DonutPart[] = [
    ...kinds.filter((k) => main.includes(k.category)).map((k) => ({ key: k.category, label: k.categoryAr, value: k.monthly, color: kindTone(k.category), Icon: categoryIcon(k.category) ?? undefined })),
    { key: "rest", label: "سفر وأخرى", value: kinds.filter((k) => !main.includes(k.category)).reduce((t, k) => t + k.monthly, 0), color: kindTone("other"), Icon: Wallet },
  ].filter((part) => part.value > 0);
  const shares = new Map(sharesOf((h?.cards ?? []).filter((r) => byId.has(r.cardId))).map((s) => [s.cardId, s]));
  // A share says something only when more than one card carries his spend.
  const split = [...shares.values()].filter((s) => s.monthly > 0).length > 1;
  const ready = !waiting && h != null && cards.length > 0;

  const soonOffers = own ? [...offers].sort((a, b) => a.endsAt.localeCompare(b.endsAt)).slice(0, 3) : [];
  const lounges = cards.filter((c) => c.loungeAccess);
  const abroad = abroadFact(cards);
  const perkCount = cards.reduce((t, c) => t + c.travelBenefitsAr.length + c.insuranceBenefitsAr.length + c.benefitsAr.length, 0);


  // ---- 2. Their value against the most his spend can return: the wallet we suggest for the same spend.
  const heldNet = view?.heldNet ?? null;
  const maxNet = view?.sugNet ?? null;
  const mine = (view?.heldH?.cards ?? []).filter((r) => byId.has(r.cardId));
  const scale = Math.max(1, maxNet ?? 0, mine.reduce((t, r) => t + Math.max(0, r.net), 0));
  const gap = heldNet != null && maxNet != null ? Math.max(0, maxNet - heldNet) : null;
  // The owner, 28 Nov 2026: «to reach the maximum value we sometimes need to advise him to cancel a card, and this is
  // not there now». A card the suggested wallet leaves out (its fee is more than what it adds on his spend) is now said
  // as a step, in the engine's own riyals: «نقترح تلغيها». We still cancel nothing for him: the bank does, and the
  // page says so, and says the sum counts riyals only, not the card's perks.
  const drops = held.filter((c) => c.costs != null && c.costs > 0);
  const cardNotes = insights.filter((i) => i.kind === "idle").slice(0, 2);
  // At the most: nothing to add, and no card of his that costs more than it adds.
  const atTop = reach != null && (reach >= 100 || (plan.length === 0 && drops.length === 0));

  // ---- 3. How to spend: each card with the kinds of spending it is the one for, and its share of his spend.
  const lines = (h?.guide ?? []).filter((g) => byId.has(g.cardId));
  const uses = cards
    .map((c) => {
      const its = lines.filter((g) => g.cardId === c.id).sort((x, y) => (y.ratePct ?? 0) - (x.ratePct ?? 0) || y.monthly - x.monthly);
      return { card: c, kinds: its, monthly: its.reduce((t, g) => t + g.monthly, 0) };
    })
    .filter((u) => u.kinds.length > 0);
  const useParts: DonutPart[] = uses.filter((u) => u.monthly > 0).map((u) => ({ key: String(u.card.id), label: shortCardName(u.card.nameAr, u.card.bank.slug), value: u.monthly, color: cardTone(cards.indexOf(u.card)), Icon: CardIcon }));

  const useTotal = uses.reduce((t, u) => t + u.monthly, 0);

  // ---- 4. The offers on the cards he holds, the soonest to end first. No other card's offer is shown.
  const allOffers = own ? [...offers].sort((x, y) => x.endsAt.localeCompare(y.endsAt)) : [];
  const offerCards = held.map((c) => ({ card: c.card, count: allOffers.filter((o) => o.cardIds.includes(c.card.id)).length })).filter((x) => x.count > 0);
  const hisOffers = offerCard != null && offerCards.some((x) => x.card.id === offerCard) ? allOffers.filter((o) => o.cardIds.includes(offerCard)) : allOffers;

  const seenCard = seen == null ? null : ([...held, ...plan].find((c) => c.card.id === seen) ?? null);
  const seenIsPlan = seenCard != null && plan.some((c) => c.card.id === seenCard.card.id);

  const planTiles = (
    <>
      <ul className="wd-card-grid" data-testid="wallet-plan" aria-label="البطاقات اللي نقترحها">
        {plan.map((c, i) => (
          <CardTile key={c.card.id} c={c} tone={TONES} color={own ? undefined : cardTone(cards.findIndex((x) => x.id === c.card.id))} plan first={i === 0} inUnits={inUnits} />
        ))}
      </ul>
      <PlanFoot save={save} />
    </>
  );

  return (
    <div className="k k-page dy wd" dir="rtl" data-testid="wallet-result" data-state={view ? `${view.state}${view.gapFirst ? "" : "-estimate"}` : "wait"}>
      <KPageHeader
        title="محفظتي"
        line={
          <span data-testid="wallet-answers">
            على صرف <KMoney sar={total} back={false} /> بالشهر{prefAr}
            {own ? `، ومعك ${cardsAr(heldIds.length)}` : ""}.
          </span>
        }
      />

      {/* 1. His cards: what they return a year, and the cards themselves. A card opens its own sheet. */}
      <section className="dy-plate wd-plate" aria-live="polite" aria-busy={busy} data-testid="wallet-plate">
        <p className="dy-plate-label">{label}</p>
        <p className={`dy-plate-figure${net != null && net < 0 ? " is-minus" : ""}`}>
          <span data-testid="text-wallet-net">{net == null ? "…" : num(shown)}</span>
          <small>ريال بالسنة</small>
        </p>
        {sub && (!own || (kind != null && kind.kind !== "cash")) ? <p className="dy-plate-sub">{sub}</p> : null}
        {failed && onRetry ? (
          <KButton variant="link" onPanel onClick={onRetry} testId="button-wallet-retry">
            جرّب مرة ثانية
          </KButton>
        ) : null}
        {own && held.length > 0 ? (
          <>
            <ul className={`wd-hand wd-hand--${Math.min(held.length, 3)}`} data-testid="wallet-held" aria-label="بطاقاتك">
              {held.map((c) => (
                <li key={c.card.id} data-testid={`wallet-row-${c.card.slug}`}>
                  <button type="button" onClick={() => setSeen(c.card.id)} aria-label={`تفاصيل ${shortCardName(c.card.nameAr, c.card.bank.slug)}`} data-testid={`button-wallet-card-${c.card.slug}`}>
                    <span className="wd-hand-art" aria-hidden>
                      <CardArt card={c.card} />
                    </span>
                    <span className="wd-hand-name">{shortCardName(c.card.nameAr, c.card.bank.slug)}</span>
                    {c.costs != null && c.costs > 0 ? (
                      <span className="wd-hand-worth is-cost">
                        تكلّفك <b>{num(c.costs)}</b> ريال
                      </span>
                    ) : c.r && c.r.priced && c.r.monthlySpend > 0 ? (
                      <span className="wd-hand-worth">
                        <b>{num(c.r.net)}</b> ريال
                      </span>
                    ) : c.r && c.r.monthlySpend === 0 ? (
                      <span className="wd-hand-worth is-cost">ما تحتاجها</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
            <p className="dy-plate-hint">اضغط أي بطاقة وشوف تفاصيلها.</p>
          </>
        ) : null}
        {own && onAdd && held.length < WALLET_MAX_CARDS ? (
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
        <p className="wd-plate-basis" data-testid="text-wallet-basis">
          {estimate ? "على صرف تقديري، ولو تسدد كامل كل شهر." : "على صرفك اللي كتبته، ولو تسدد كامل كل شهر."}{" "}
          <button type="button" className="k k-link k-link--inline k-link--on-panel" onClick={onEdit} data-testid="button-wallet-estimate-edit">
            عدّل الأرقام
          </button>
        </p>
      </section>

      {waiting && !failed ? (
        <div className="wd-wait" aria-hidden data-testid="wallet-wait">
          <span />
          <span />
        </div>
      ) : null}

      {/* 2. Their value against the most: a ring for the share, two bars for the riyals, and the card that closes the gap. */}
      {!waiting && own && heldNet != null && maxNet != null && reach != null ? (
        <Box id="wd-value" title="قيمة بطاقاتك" line="مقابل أقصى قيمة يرجعها صرفك." icon={<Gauge />} className="wd-value" testId="wallet-value">
          <div className="wd-value-top">
            <div className="wd-dial" data-testid="wallet-reach">
              <svg viewBox="0 0 120 120" aria-hidden>
                <circle cx="60" cy="60" r="50" className="wd-dial-track" />
                {reach > 0 ? <circle cx="60" cy="60" r="50" pathLength={100} className="wd-dial-fill" strokeDasharray={`${reach} 100`} transform="rotate(-90 60 60)" /> : null}
              </svg>
              <p>
                <b data-testid="text-wallet-reach">
                  <span dir="ltr">{reach}%</span>
                </b>
                <small>من أقصى قيمة</small>
              </p>
            </div>
            <div className="wd-bars" role="img" aria-label={`بطاقاتك الحين ${num(heldNet)} ريال بالسنة، وأقصى قيمة ${num(maxNet)} ريال بالسنة`}>
              <div className="wd-bar-row">
                <p>
                  <span>بطاقاتك الحين</span>
                  <b data-testid="text-wallet-now">{num(heldNet)} ريال</b>
                </p>
                <div className="wd-bar" aria-hidden>
                  <i className="is-now" style={{ inlineSize: `${Math.max(0, (heldNet / scale) * 100)}%` }} />
                </div>
              </div>
              <div className="wd-bar-row">
                <p>
                  <span>أقصى قيمة</span>
                  <b data-testid="text-wallet-max">{num(maxNet)} ريال</b>
                </p>
                <div className="wd-bar" aria-hidden>
                  <i className="is-max" style={{ inlineSize: `${(maxNet / scale) * 100}%` }} />
                </div>
              </div>
            </div>
          </div>
          <p className="wd-basis" data-testid="text-wallet-max-basis">
            أقصى قيمة: المحفظة اللي نقترحها لنفس صرفك، بعد الرسوم{!sug?.checked ? " (تقدير)" : ""}.
          </p>
          <p className={`wd-verdict${atTop ? " is-top" : ""}`} data-testid="wallet-verdict">
            {atTop ? (
              <>
                <Check aria-hidden />
                <span>
                  {held.length === 1 ? "بطاقتك تاخذ" : "بطاقاتك تاخذ"} {reach >= 100 ? "أقصى قيمة لصرفك." : `${reach}% من أقصى قيمة، وما لقينا بطاقة تزيدها ${num(200)} ريال بالسنة أو أكثر.`}
                </span>
              </>
            ) : (
              <>
                <TrendingUp aria-hidden />
                <span>
                  ناقصك <b>{num(gap ?? 0)} ريال بالسنة</b> عن أقصى قيمة. عشان توصلها، نقترح:
                </span>
              </>
            )}
          </p>
          {plan.length > 0 ? (
            <div id="wd-plan" className="wd-step-block">
              <p className="wd-step-title" data-testid="wallet-step-add">
                <Plus aria-hidden /> {plan.length > 1 ? "تضيف هذي البطاقات" : "تضيف هذي البطاقة"}
              </p>
              {planTiles}
            </div>
          ) : null}
          {drops.length > 0 ? (
            <div className="wd-step-block" data-testid="wallet-drops">
              <p className="wd-step-title" data-testid="wallet-step-drop">
                <X aria-hidden /> {drops.length > 1 ? "تلغي هذي البطاقات" : "تلغي هذي البطاقة"}
              </p>
              <ul className="wd-card-grid">
                {drops.map((c) => (
                  <li key={c.card.id} className="wd-card wd-drop" data-testid={`wallet-drop-${c.card.slug}`}>
                    <span className="wd-card-art" aria-hidden>
                      <CardArt card={c.card} />
                    </span>
                    <div className="wd-card-body">
                      <p className="wd-card-top">
                        <KLabel>نقترح تلغيها</KLabel>
                        {!sug?.checked ? <KLabel>تقدير</KLabel> : null}
                      </p>
                      <h3>{shortCardName(c.card.nameAr, c.card.bank.slug)}</h3>
                      <p className="wd-card-role">{bankNameAr(c.card.bank.slug, c.card.bank.nameAr)}</p>
                      <p className="wd-card-money">
                        توفّر <b>{num(c.costs ?? 0)} ريال بالسنة</b>
                      </p>
                      <p className="wd-drop-why">على صرفك هذا، رسومها أكثر من اللي تزيده لمحفظتك.</p>
                    </div>
                    {onRemove ? (
                      <div className="wd-card-go">
                        <KButton variant="secondary" size="row" onClick={() => onRemove(c.card.id)} testId={`button-wallet-drop-${c.card.slug}`}>
                          ألغيتها؟ شيلها من محفظتي
                        </KButton>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="wd-drop-note" data-testid="wallet-drop-note">
                حسبناها بالريال بس: لو تستفيد من مزاياها، مثل الصالات أو التأمين، خلّها. والإلغاء من البنك نفسه، بعد ما تسدد المبلغ كامل وتستخدم مكافآتك.
              </p>
            </div>
          ) : null}
          {cardNotes.length > 0 ? (
            <ul className="wd-insight-list" data-testid="wallet-insights">
              {cardNotes.map((item) => (
                <InsightRow key={`${item.kind}-${item.title}`} item={item} onGo={() => undefined} />
              ))}
            </ul>
          ) : null}
        </Box>
      ) : null}

      {/* With no card of his own: the cards we suggest are the answer. */}
      {!waiting && !own && plan.length > 0 ? (
        <Box id="wd-plan" title={plan.length > 1 ? "البطاقات الصح" : "البطاقة الصح"} line="أقصى قيمة لصرفك اللي كتبته، بعد رسومها." icon={<CardIcon />} className="wd-cards">
          {planTiles}
        </Box>
      ) : null}

      {/* 3. How to spend: a ring of his spend by card, each card with what to pay for with it, and the till's search. */}
      {ready && uses.length > 0 ? (
        <Box id="wd-pay" title="كيف تصرف صح" line="كل بطاقة ووين تستخدمها عشان ترجع لك أكثر." icon={<MapPin />} className="wd-pay" testId="wallet-pay">
          {useParts.length > 1 ? (
            <div className="wd-use-ring">
              <SpendDonut parts={useParts} totalLabel="صرفك بالشهر" />
            </div>
          ) : null}
          <ul className="wd-uses" data-testid="wallet-uses">
            {uses.map((u) => {
              const best = Math.max(0, ...u.kinds.map((g) => g.ratePct ?? 0));
              const share = useTotal > 0 ? Math.round((u.monthly / useTotal) * 100) : 0;
              return (
                <li key={u.card.id} style={{ "--wd-card": cardTone(cards.indexOf(u.card)) } as CSSProperties} data-testid={`wallet-use-${u.card.slug}`}>
                  <div className="wd-use-head">
                    <span className="wd-use-art" aria-hidden>
                      <CardArt card={u.card} />
                    </span>
                    <p>
                      <small>ادفع بـ</small>
                      <b>{shortCardName(u.card.nameAr, u.card.bank.slug)}</b>
                    </p>
                    {useParts.length > 1 && u.monthly > 0 ? (
                      <span className="wd-use-share">
                        <b dir="ltr">{share}%</b>
                        <small>من صرفك</small>
                      </span>
                    ) : null}
                  </div>
                  <ul className="wd-use-kinds">
                    {u.kinds.map((g) => {
                      const Icon = categoryIcon(g.category) ?? Wallet;
                      return (
                        <li key={g.category} className={g.ratePct != null && g.ratePct === best && best > 0 && u.kinds.some((x) => (x.ratePct ?? 0) < best) ? "is-best" : undefined} data-testid={`wallet-cat-${g.category}`}>
                          <Icon aria-hidden />
                          <span>{g.categoryAr}</span>
                          {g.ratePct != null ? <b dir="ltr">{rateAr(g.ratePct)}</b> : null}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
          <PayHere guide={h?.guide ?? []} byId={byId} />
        </Box>
      ) : null}

      {/* 4. The offers on the cards he holds, and only those. */}
      {ready && own ? (
        <Box id="wd-offers" title="عروض بطاقاتك" line="على بطاقاتك بس." icon={<Tag />} className="wd-offers" testId="wallet-fine-offers" end={allOffers.length > 0 ? <KLabel>{offersAr(allOffers.length)}</KLabel> : undefined}>
          {hisOffers.length > 0 ? (
            <>
              {offerCards.length > 1 ? (
                <div className="wd-chips" role="radiogroup" aria-label="عروض أي بطاقة" data-testid="wallet-offer-cards">
                  <KChip as="radio" chosen={offerCard == null} onClick={() => pickOfferCard(null)} testId="chip-wallet-offers-all">
                    كل بطاقاتك
                  </KChip>
                  {offerCards.map((x) => (
                    <KChip key={x.card.id} as="radio" chosen={offerCard === x.card.id} onClick={() => pickOfferCard(x.card.id)} testId={`chip-wallet-offers-${x.card.slug}`}>
                      {shortCardName(x.card.nameAr, x.card.bank.slug)}
                    </KChip>
                  ))}
                </div>
              ) : null}
              <ul className="ot-tiles">
                {hisOffers.slice(0, offersShown).map((o) => (
                  <OfferTile key={o.id} offer={o} today={today} held={o.cardIds.map((id) => byId.get(id)).filter((c): c is CreditCard => c != null)} where="my_wallet_result" />
                ))}
              </ul>
              {hisOffers.length > offersShown ? (
                <KButton variant="secondary" block onClick={() => setOffersShown((n) => n + 6)} testId="button-wallet-offers-more">
                  شوف أكثر ({num(hisOffers.length - offersShown)})
                </KButton>
              ) : null}
            </>
          ) : (
            <p className="wd-quiet" data-testid="wallet-offers-none">
              ما عندنا عرض ساري على بطاقاتك الحين. نحدّثها من مواقع البنوك.
            </p>
          )}
        </Box>
      ) : null}

      {/* A visitor without an account: the way to keep his cards (lib/guest.ts). */}
      {guest && ready ? (
        <section className="wm-feature" aria-labelledby="wm-save-t" data-testid="wallet-save">
          <p className="wm-feature-tag">
            <Check size={16} aria-hidden /> لا تضيّع نتيجتك
          </p>
          <h2 id="wm-save-t">احفظ بطاقاتك بحساب مجاني</h2>
          <p className="wm-feature-line">بدون حساب ما نحفظ أجوبتك، وتعيد الأسئلة كل مرة. احفظها الحين، وتنفتح لك «التزاماتي» و«صرفي» و«عروضي».</p>
          <Link href={`/sign-up?redirect_url=${encodeURIComponent("/my-wallet")}`} className="wm-feature-btn" onClick={() => trackEvent("wallet_save_cards", {})} data-testid="link-wallet-save-cards">
            احفظ بطاقاتي
          </Link>
          <Link href={`/sign-in?redirect_url=${encodeURIComponent("/my-wallet")}`} className="wm-feature-alt" data-testid="link-wallet-save-sign-in">
            عندي حساب، سجّل دخولي
          </Link>
        </section>
      ) : null}

      {disclaimer ? <p className="wd-disclaimer">{disclaimer}</p> : null}

      {/* A card's own sheet: what it returns, what it carries, and where its facts come from. */}
      <KSheet open={seenCard != null} onOpenChange={(v) => (v ? undefined : setSeen(null))} title={seenCard ? shortCardName(seenCard.card.nameAr, seenCard.card.bank.slug) : ""} line={seenCard ? bankNameAr(seenCard.card.bank.slug, seenCard.card.bank.nameAr) : undefined}>
        {seenCard ? (
          <div className="wd-sheet" data-testid="wallet-card-sheet">
            <span className="wd-sheet-art" aria-hidden>
              <CardArt card={seenCard.card} />
            </span>
            <p className="wd-card-money">{seenIsPlan ? planMoney(seenCard.r, inUnits) : heldMoney(seenCard.r, seenCard.costs, inUnits)}</p>
            {!seenIsPlan && seenCard.costs != null && seenCard.costs > 0 ? (
              <p className="wd-sheet-drop" data-testid="wallet-sheet-drop">
                نقترح تلغيها: توفّر {num(seenCard.costs)} ريال بالسنة. على صرفك هذا، رسومها أكثر من اللي تزيده لمحفظتك{!sug?.checked ? " (تقدير)" : ""}.
              </p>
            ) : null}
            {seenCard.role && seenCard.costs == null ? <p className="wd-sheet-role">{seenIsPlan ? "نقترحها" : "استخدمها"} {seenCard.role.labelAr}</p> : null}
            {!seenIsPlan && split && shares.get(seenCard.card.id) ? (
              <dl className={`wd-card-meters wd-tone-${tone.get(seenCard.card.id) ?? TONES}`}>
                {(
                  [
                    ["من صرفك", shares.get(seenCard.card.id)!.spendPct],
                    ["من عائدك", shares.get(seenCard.card.id)!.backPct],
                  ] as const
                ).map(([l, pct]) => (
                  <div key={l}>
                    <dt>{l}</dt>
                    <dd>
                      <span className="wd-mini" aria-hidden>
                        <i style={{ inlineSize: `${pct}%` }} />
                      </span>
                      <b dir="ltr">{pct}%</b>
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <p className="wd-perk-facts">
              <span>
                <Armchair aria-hidden /> {seenCard.card.loungeAccess ? `صالات: ${loungeAr(seenCard.card)}` : "بدون صالات"}
              </span>
              <span>
                <Globe aria-hidden /> {seenCard.card.foreignTxFee == null ? "رسوم العملة برا غير منشورة" : seenCard.card.foreignTxFee === 0 ? "بدون رسوم عملة برا" : `${formatPercent(seenCard.card.foreignTxFee)} رسوم عملة برا`}
              </span>
            </p>
            {[...seenCard.card.travelBenefitsAr, ...seenCard.card.insuranceBenefitsAr, ...seenCard.card.benefitsAr].length > 0 ? (
              <ul className="wd-perk-list" data-testid="wallet-card-perks">
                {[...seenCard.card.travelBenefitsAr, ...seenCard.card.insuranceBenefitsAr, ...seenCard.card.benefitsAr].map((text) => (
                  <li key={text}>
                    <Gift aria-hidden />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {seenIsPlan ? (
              <div className="wd-card-go">
                <ApplyAction card={seenCard.card} first />
              </div>
            ) : onAdd ? (
              <KButton
                variant="secondary"
                block
                onClick={() => {
                  setSeen(null);
                  onAdd();
                }}
                testId="button-wallet-sheet-change"
              >
                أضف أو شيل بطاقة
              </KButton>
            ) : null}
            <p className="wd-perk-source">
              {seenCard.card.sourceUrl ? (
                <a href={seenCard.card.sourceUrl} target="_blank" rel="noopener">
                  المصدر: موقع البنك
                </a>
              ) : null}
              <span>آخر تحديث عندنا: {formatDate(seenCard.card.updatedAt)}</span>
            </p>
          </div>
        ) : null}
      </KSheet>
    </div>
  );
}

/** Under the suggested cards: where the button leads, and «احفظها». */
function PlanFoot({ save }: { save?: { saved: boolean; onSave: () => void; savedAr: string } | null }) {
  return (
    <div className="wd-plan-foot">
      <p>الزر يفتح موقع البنك. ما نطلب بياناتك، والموافقة عند البنك.</p>
      {save ? (
        <KButton variant="secondary" block onClick={save.saved ? undefined : save.onSave} disabled={save.saved} testId="button-wallet-keep-built">
          {save.saved ? (
            <>
              <Check aria-hidden /> {save.savedAr}
            </>
          ) : (
            "احفظها"
          )}
        </KButton>
      ) : null}
      {ACCOUNTS_OPEN ? (
        <KButton variant="secondary" block href={`/sign-in?redirect_url=${encodeURIComponent("/my-wallet")}`} testId="link-wallet-save-account">
          احفظها بحسابي
        </KButton>
      ) : null}
    </div>
  );
}
