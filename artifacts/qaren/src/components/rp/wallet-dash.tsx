import { useMemo, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Link } from "wouter";
import { AlertCircle, Armchair, BadgePercent, CalendarClock, Check, ChevronLeft, Clock, CreditCard as CardIcon, Gauge, Gift, Globe, Lightbulb, MapPin, Plane, Plus, ReceiptText, ShieldCheck, Tag, TrendingUp, Wallet } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { KButton, KLabel, KMoney, KPageHeader } from "@/components/kit";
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
import { WALLET_MAX_CARDS, abroadFact, cardsAr, kindLineAr, loungeAr, num, type KindTotal, type Holdings, type SuggestedWallet, type WalletOffer } from "@/lib/my-wallet";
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
function CardTile({ c, tone, share, plan, first, inUnits }: { c: ResultCard; tone: number; share?: CardShare; plan: boolean; first: boolean; inUnits: boolean }) {
  const Icon = categoryIcon(c.role?.key);
  return (
    <li className={`wd-card wd-tone-${tone}`} data-testid={`wallet-row-${c.card.slug}`}>
      <span className="wd-card-art" aria-hidden>
        <CardArt card={c.card} />
      </span>
      <div className="wd-card-body">
        <p className="wd-card-top">
          <i aria-hidden />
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
  const own = heldIds.length > 0;
  const waiting = !view || (busy && !view);
  const plan = view?.plan ?? [];
  const held = view?.held ?? [];
  const inUnits = kind != null;

  const name = (id: number): string => {
    const c = byId.get(id);
    return c ? shortCardName(c.nameAr, c.bank.slug) : "";
  };

  // His month in the other sections, read once from this device. Nothing is written.
  const device = useMemo(() => ({ daily: loadDaily(), commit: loadCommit(), deals: loadDeals() }), []);
  const month = useMemo(() => monthOf(device.daily, device.commit, device.deals, today), [device, today]);
  const monthTxs = useMemo(() => {
    const cycle = cycleOf(today, device.daily.startDay);
    return device.daily.txs.filter((t) => inCycle(t, cycle));
  }, [device, today]);
  const values = useValues(monthTxs, heldIds);
  const lost = { total: lostOf(monthTxs, values).total, count: monthTxs.filter((t) => (values[t.id]?.lostSar ?? 0) > 0).length };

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
        lost: guest ? null : lost,
        month: guest ? null : month,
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

  const go = (to: string) => {
    if (to === "plan") document.getElementById("wd-plan")?.scrollIntoView({ behavior: "smooth", block: "start" });
    else if (to === "pick") (onAdd ?? onOwn)?.();
  };

  // 4. Each kind of spending with its card and rate, under the till's search.
  const payBox =
    ready && h ? (
      <Box id="wd-pay" title="وين تستخدم كل بطاقة؟" line="كل نوع صرف ببطاقته، وكم ترجع لك فيه." icon={<MapPin />} className="wd-pay" testId="wallet-pay">
        <PayHere guide={h.guide} byId={byId} />
        <ul className="dy-meters wd-kinds">
          {kinds.map((k) => {
            const Icon = categoryIcon(k.category) ?? Wallet;
            return (
              <li key={k.category} data-testid={`wallet-cat-${k.category}`}>
                <span className="dy-meter-icon" style={{ background: kindTone(k.category) }} aria-hidden>
                  <Icon />
                </span>
                <span className="wd-kind-words">
                  <b>{k.categoryAr}</b>
                  <span>{name(k.cardId)}</span>
                </span>
                <span className="wd-kind-side">
                  {k.ratePct != null ? (
                    <b className="wd-kind-rate" dir="ltr">
                      {rateAr(k.ratePct)}
                    </b>
                  ) : null}
                  <small>{num(k.monthly)} ريال بالشهر</small>
                </span>
                <div className="dy-meter-bar" aria-hidden>
                  <span style={{ width: `${Math.max(4, Math.round((k.monthly / top) * 100))}%`, background: kindTone(k.category) }} />
                </div>
              </li>
            );
          })}
        </ul>
      </Box>
    ) : null;

  // 5. His cards (or, with none, the ones we suggest) as tiles.
  const cardsBox =
    !waiting && (held.length > 0 || plan.length > 0) ? (
      <Box
        id={own ? "wd-cards" : "wd-plan"}
        title={own ? `${yours(held.length)} الحين` : plan.length > 1 ? "البطاقات الصح" : "البطاقة الصح"}
        line={own ? (split ? "كم تشيل كل بطاقة من صرفك، وكم تجيب من عائدك." : "وش ترجع لك على صرفك، بعد رسومها.") : "نقترحها على صرفك اللي كتبته، بعد رسومها."}
        icon={<CardIcon />}
        className="wd-cards"
        end={!own ? <KLabel>نقترح</KLabel> : undefined}
      >
        <ul className="wd-card-grid" data-testid={own ? "wallet-held" : "wallet-plan"} aria-label={own ? "بطاقاتك" : "البطاقات اللي نقترحها"}>
          {(own ? held : plan).map((c, i) => (
            <CardTile key={c.card.id} c={c} tone={tone.get(c.card.id) ?? TONES} share={split ? shares.get(c.card.id) : undefined} plan={!own} first={i === 0} inUnits={inUnits} />
          ))}
        </ul>
        {!own ? <PlanFoot save={save} /> : null}
      </Box>
    ) : null;

  const perMonth = net == null ? null : Math.abs(net) / 12;
  const fees = bandH ? bandH.fees + bandH.fxCost : null;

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

      {/* 1. The plate: the figure, and the ring of his monthly spend. */}
      <section className="dy-plate wd-plate" aria-live="polite" aria-busy={busy} data-testid="wallet-plate">
        <p className="dy-plate-label">{label}</p>
        <p className={`dy-plate-figure${net != null && net < 0 ? " is-minus" : ""}`}>
          <span data-testid="text-wallet-net">{net == null ? "…" : num(shown)}</span>
          <small>ريال بالسنة</small>
        </p>
        {sub ? <p className="dy-plate-sub">{sub}</p> : null}
        {failed && onRetry ? (
          <KButton variant="link" onPanel onClick={onRetry} testId="button-wallet-retry">
            جرّب مرة ثانية
          </KButton>
        ) : null}
        {parts.length > 0 ? (
          <>
            <div className="dy-disc">
              <SpendDonut parts={parts} totalLabel="صرفك بالشهر" />
            </div>
            <p className="dy-plate-hint">اضغط أي لون وشوف بنده.</p>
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
          {estimate ? "حسبناها على صرف تقديري، ولو تسدد المبلغ كامل كل شهر." : "حسبناها على صرفك اللي كتبته، ولو تسدد المبلغ كامل كل شهر."}{" "}
          <button type="button" className="k k-link k-link--inline k-link--on-panel" onClick={onEdit} data-testid="button-wallet-estimate-edit">
            عدّل الأرقام
          </button>
        </p>
      </section>

      {/* 2. Three small answers. */}
      {!waiting && !empty && net != null && perMonth != null && fees != null ? (
        <ul className="dy-tiles wd-answers" data-testid="wallet-kpis">
          <li data-testid="wallet-kpi-month">
            <span className="dy-tile-icon" aria-hidden>
              <Wallet />
            </span>
            <small>{net < 0 ? "تكلّفك بالشهر" : "يعني بالشهر"}</small>
            <b>{num(perMonth)}</b>
            <small>ريال تقريباً</small>
          </li>
          {reach != null && view?.sugNet != null ? (
            <li data-testid="wallet-reach">
              <span className="dy-tile-icon" aria-hidden>
                <Gauge />
              </span>
              <small>تاخذ من الممكن</small>
              <b data-testid="text-wallet-reach">
                <span dir="ltr">{reach}%</span>
              </b>
              <small>
                الممكن {num(view.sugNet)} ريال{!sug?.checked ? "، تقدير" : ""}
              </small>
            </li>
          ) : (
            <li data-testid="wallet-kpi-rewards">
              <span className="dy-tile-icon" aria-hidden>
                <TrendingUp />
              </span>
              <small>مكافآت بالسنة</small>
              <b>{num(bandH?.rewards ?? 0)}</b>
              <small>ريال قبل الرسوم</small>
            </li>
          )}
          <li data-testid="wallet-kpi-fees">
            <span className="dy-tile-icon" aria-hidden>
              <ReceiptText />
            </span>
            <small>{own ? "رسوم بطاقاتك" : "رسوم البطاقات"}</small>
            <b>{num(fees)}</b>
            <small>ريال بالسنة</small>
          </li>
        </ul>
      ) : null}

      <div className="wd-grid">
        {/* 3. What we see in it, most riyals first. */}
        <Box id="wd-insights" title="وش نشوف في محفظتك" line="الأهم أول، ومعه وش تسوي." icon={<Lightbulb />} className="wd-insights" testId="wallet-insights">
          {!waiting ? (
            <ul className="wd-insight-list">
              {insights.map((item) => (
                <InsightRow key={`${item.kind}-${item.title}`} item={item} onGo={go} />
              ))}
            </ul>
          ) : (
            <p className="wd-quiet" aria-busy={!failed}>
              {failed ? "ما قدرنا نحسب الحين." : "نحسب المحفظة…"}
            </p>
          )}
        </Box>

        {/* 4 and 5. Where each card is used, and the cards themselves. With no card of his own, the cards we suggest are
            the answer, so they come first. */}
        {own ? payBox : cardsBox}
        {own ? cardsBox : payBox}

        {/* 6. With cards of his own: the cards we suggest, and his wallet before and after them. */}
        {!waiting && own && plan.length > 0 ? (
          <Box id="wd-plan" title={plan.length > 1 ? "البطاقات الصح" : "البطاقة الصح"} line="نقترحها على صرفك اللي كتبته، بعد رسومها." icon={<TrendingUp />} className="wd-plan" end={<KLabel>نقترح</KLabel>}>
            <ul className="wd-card-grid" data-testid="wallet-plan" aria-label="البطاقات اللي نقترحها">
              {plan.map((c, i) => (
                <CardTile key={c.card.id} c={c} tone={TONES} plan first={i === 0} inUnits={inUnits} />
              ))}
            </ul>
            <PlanFoot save={save} />
            {view && view.heldNet != null && view.sugNet != null ? <BeforeAfter heldNet={view.heldNet} sugNet={view.sugNet} heldH={view.heldH} sugH={view.sugH} byId={byId} /> : null}
          </Box>
        ) : null}

        {/* 7. A visitor without an account: the way to keep his cards (lib/guest.ts). With one: his month in the other
            sections, from this device, in the path's order. */}
        {guest ? (
          ready ? (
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
          ) : null
        ) : (
          <Box id="wd-month" title="شهرك في ريال+" line="من أقسامك الثانية، على هذا الجهاز." icon={<CalendarClock />} className="wd-month" testId="wallet-next">
            <ul className="wd-tiles">
              <li>
                <Link href={SUBS} className="wd-tile" onClick={() => trackEvent("wallet_add_subs", {})} data-testid="link-wallet-add-subs">
                  <span className="wd-tile-top">
                    <CalendarClock aria-hidden /> التزاماتي
                    <ChevronLeft aria-hidden className="wd-tile-go" />
                  </span>
                  {month.commit.count > 0 ? (
                    <>
                      <b>
                        {money(month.commit.month)} <small>ريال بالشهر</small>
                      </b>
                      <span>{month.commit.next ? `الجاي: ${month.commit.next.item.name}، ${daysAr(month.commit.next.daysLeft)}` : "ما فيه دفعة في 14 يوم الجاية"}</span>
                    </>
                  ) : (
                    <>
                      <b>أضف اشتراكاتك وفواتيرك</b>
                      <span>نجمعها لك بالشهر والسنة، وننبّهك قبل كل دفعة.</span>
                    </>
                  )}
                </Link>
              </li>
              <li>
                <Link href={DAILY} className="wd-tile" data-testid="link-wallet-daily">
                  <span className="wd-tile-top">
                    <ReceiptText aria-hidden /> صرفي
                    <ChevronLeft aria-hidden className="wd-tile-go" />
                  </span>
                  {month.daily.set ? (
                    <>
                      <b>
                        {money(month.daily.spent)} <small>من {num(month.daily.budget)} ريال</small>
                      </b>
                      <span className={`wd-meter${month.daily.left < 0 || month.daily.pace === "over" ? " is-over" : ""}`} aria-hidden>
                        <i style={{ inlineSize: `${month.daily.pct}%` }} />
                      </span>
                      <span>{month.daily.left < 0 ? `تعدّيت الميزانية بـ ${money(-month.daily.left)} ريال` : `باقي لك ${money(month.daily.left)} ريال، و${daysAr(month.daily.daysLeft)}`}</span>
                    </>
                  ) : (
                    <>
                      <b>حدّد ميزانية شهرك</b>
                      <span>سجّل مشترياتك وشوف كم باقي لك كل يوم.</span>
                    </>
                  )}
                </Link>
              </li>
              <li>
                <Link href={DEALS} className="wd-tile" data-testid="link-wallet-deals">
                  <span className="wd-tile-top">
                    <BadgePercent aria-hidden /> عروضي <KLabel>تجريبي</KLabel>
                    <ChevronLeft aria-hidden className="wd-tile-go" />
                  </span>
                  {month.deals.confirmed > 0 || month.deals.pending > 0 ? (
                    <>
                      <b>
                        {money(month.deals.confirmed)} <small>ريال رصيدك</small>
                      </b>
                      <span>{month.deals.pending > 0 ? `ومعلّق ${money(month.deals.pending)} ريال` : "صوّر فاتورتك الجاية وزِد رصيدك"}</span>
                    </>
                  ) : (
                    <>
                      <b>صوّر فاتورتك وخذ كاش باك</b>
                      <span>اعرف كم يرجع لك قبل ما تدفع.</span>
                    </>
                  )}
                </Link>
              </li>
            </ul>
          </Box>
        )}

        {/* 8. The offers on his cards that end first. */}
        {ready && own ? (
          <Box
            id="wd-offers"
            title="عروض على بطاقاتك"
            line="الأقرب انتهاءً أول، حسب شروط البنك."
            icon={<Tag />}
            className="wd-offers"
            testId="wallet-fine-offers"
            end={
              <KButton variant="link" href="/offers" testId="link-wallet-offers">
                كل العروض
              </KButton>
            }
          >
            {soonOffers.length > 0 ? (
              <ul className="ot-tiles">
                {soonOffers.map((o) => (
                  <OfferTile key={o.id} offer={o} today={today} held={o.cardIds.map((id) => byId.get(id)).filter((c): c is CreditCard => c != null)} where="my_wallet_result" />
                ))}
              </ul>
            ) : (
              <p className="wd-quiet">ما عندنا عرض ساري على بطاقاتك الحين. نحدّثها من مواقع البنوك.</p>
            )}
          </Box>
        ) : null}

        {/* 9. What the cards carry besides riyals. */}
        {ready ? (
          <Box id="wd-perks" title={own ? "مزايا بطاقاتك" : "مزايا هذي البطاقات"} line="اللي تعطيك غير الريال." icon={<Gift />} className={`wd-perks${own ? "" : " is-wide"}`} testId="wallet-perks">
            <ul className="wd-perk-stats">
              <li>
                <Armchair aria-hidden />
                <b>{lounges.length === 0 ? "ما فيه" : cardsAr(lounges.length)}</b>
                <span>{lounges.length === 0 ? "بطاقة تدخّلك صالات المطارات" : "تدخّلك صالات المطارات"}</span>
              </li>
              <li>
                <Globe aria-hidden />
                <b>{abroad == null ? "غير منشورة" : abroad.lowest === 0 ? "بدون رسوم" : formatPercent(abroad.lowest)}</b>
                <span>{cards.length === 1 || abroad == null ? "رسوم العملة برا السعودية" : "أقل رسوم عملة برا السعودية"}</span>
              </li>
              <li>
                <Gift aria-hidden />
                <b>{num(perkCount)}</b>
                <span>ميزة منشورة على {own ? "بطاقاتك" : "هذي البطاقات"}</span>
              </li>
            </ul>
            <details className="wd-fold">
              <summary>مزايا كل بطاقة</summary>
              <ul className="wd-perk-cards">
                {cards.map((c) => {
                  const groups: [string, string[], typeof Plane][] = [
                    ["السفر", c.travelBenefitsAr, Plane],
                    ["التأمين والحماية", c.insuranceBenefitsAr, ShieldCheck],
                    ["مزايا ثانية", c.benefitsAr, Gift],
                  ];
                  const all = groups.flatMap(([, list, Icon]) => list.map((text) => ({ text, Icon })));
                  return (
                    <li key={c.id} data-testid={`wallet-perks-${c.slug}`}>
                      <div className="wd-perk-head">
                        <span className="wd-perk-art" aria-hidden>
                          <CardArt card={c} />
                        </span>
                        <div>
                          <h3>{shortCardName(c.nameAr, c.bank.slug)}</h3>
                          <p>{bankNameAr(c.bank.slug, c.bank.nameAr)}</p>
                        </div>
                      </div>
                      <p className="wd-perk-facts">
                        <span>
                          <Armchair aria-hidden /> {c.loungeAccess ? `صالات: ${loungeAr(c)}` : "بدون صالات"}
                        </span>
                        <span>
                          <Globe aria-hidden /> {c.foreignTxFee == null ? "رسوم العملة برا غير منشورة" : c.foreignTxFee === 0 ? "بدون رسوم عملة برا" : `${formatPercent(c.foreignTxFee)} رسوم عملة برا`}
                        </span>
                      </p>
                      {all.length > 0 ? (
                        <ul className="wd-perk-list">
                          {all.map(({ text, Icon }) => (
                            <li key={text}>
                              <Icon aria-hidden />
                              <span>{text}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="wd-quiet">ما عندنا مزايا مسجّلة لها.</p>
                      )}
                      <p className="wd-perk-source">
                        {c.sourceUrl ? (
                          <a href={c.sourceUrl} target="_blank" rel="noopener">
                            المصدر: موقع البنك
                          </a>
                        ) : null}
                        <span>آخر تحديث عندنا: {formatDate(c.updatedAt)}</span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </details>
          </Box>
        ) : null}
      </div>

      {disclaimer ? <p className="wd-disclaimer">{disclaimer}</p> : null}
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
