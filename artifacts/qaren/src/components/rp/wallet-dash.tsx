import { useMemo, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Link } from "wouter";
import { AlertCircle, Armchair, BadgePercent, CalendarClock, Check, ChevronLeft, Clock, Gift, Globe, Plane, Plus, ReceiptText, ShieldCheck, TrendingUp } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { SealSpend } from "@/components/seal/seal";
import { KButton, KLabel, KMoney, KPageHeader, KReveal, handLandsMs, type KHandCard } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { OfferTile } from "@/components/rp/offer-tile";
import { PayHere } from "@/components/rp/pay-here";
import { lostOf, useValues } from "@/components/rp/purchase-values";
import { BeforeAfter } from "@/components/rp/wallet-before-after";
import { CardArt } from "@/components/rp/wallet-phone";
import { HeldRows, Panel, PlanRows, yours, type ResultCard, type ResultView } from "@/components/rp/wallet-result";
import { daysAr, loadCommit } from "@/lib/commitments";
import { cycleOf, inCycle, loadDaily } from "@/lib/daily";
import { loadDeals } from "@/lib/deals";
import { ACCOUNTS_OPEN } from "@/lib/features";
import { formatDate, formatPercent } from "@/lib/format";
import { WALLET_MAX_CARDS, abroadFact, cardsAr, loungeAr, num, type Holdings, type KindTotal, type SuggestedWallet, type WalletOffer } from "@/lib/my-wallet";
import { bankNameAr, shortCardName } from "@/lib/offer-words";
import { DEALS, DAILY, SUBS } from "@/lib/site-tabs";
import { trackEvent } from "@/lib/analytics";
import { insightsOf, monthOf, reachOf, sharesOf, type Insight } from "@/lib/wallet-dash";
import "./wallet-dash.css";

/**
 * «محفظتي» as a dashboard (27 Nov 2026, the owner: «make it super smart dashboard»). One screen that reads his wallet
 * for him: the yearly figure and how much of the possible it takes; what we see in it, most riyals first; where each
 * card is used and who carries what; the cards we suggest; his month in the other sections; the offers and the perks.
 *
 * The figures are the ones «محفظتي» always showed (the wallet engine's reply) and the ones his other sections keep on
 * this device; lib/wallet-dash.ts chooses and cuts them. The panel, the card rows and their wording are the result's own
 * (components/rp/wallet-result.tsx), so every rule written there still holds.
 */

/** One colour per card, the same in every bar on the page. Past four, the rest share the last. */
const TONES = 4;
const toneOf = (i: number): number => Math.min(i, TONES - 1) + 1;

const rateAr = (pct: number | null): string => (pct == null ? "" : `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`);
const money = (n: number): string => (Number.isInteger(n) ? num(n) : n.toFixed(1));

function Box({ id, title, icon, end, className, testId, children }: { id: string; title: string; icon?: ReactNode; end?: ReactNode; className?: string; testId?: string; children: ReactNode }) {
  return (
    <section className={`wd-box${className ? ` ${className}` : ""}`} aria-labelledby={`${id}-t`} data-testid={testId} id={id}>
      <header className="wd-box-head">
        <h2 id={`${id}-t`}>
          {icon}
          {title}
        </h2>
        {end}
      </header>
      {children}
    </section>
  );
}

const INSIGHT_ICON = { gain: TrendingUp, cost: AlertCircle, time: Clock, good: Check } as const;

/** The ring on the panel: his cards' share of what the suggested wallet returns on the same spend. */
function Reach({ pct, sugNet, estimate }: { pct: number; sugNet: number; estimate: boolean }) {
  const r = 26;
  const around = 2 * Math.PI * r;
  return (
    <div className="wd-reach" data-testid="wallet-reach">
      <svg viewBox="0 0 64 64" aria-hidden className="wd-reach-ring">
        <circle cx="32" cy="32" r={r} className="wd-reach-track" />
        <circle cx="32" cy="32" r={r} className="wd-reach-fill" strokeDasharray={`${(pct / 100) * around} ${around}`} transform="rotate(-90 32 32)" />
        <text x="32" y="33" textAnchor="middle" dominantBaseline="middle" direction="ltr">
          {pct}%
        </text>
      </svg>
      <p>
        <b data-testid="text-wallet-reach">تاخذ {pct}% من الممكن</b>
        <span>
          الممكن على صرفك {num(sugNet)} ريال بالسنة، بالمحفظة اللي نقترحها{estimate ? " (تقدير)" : ""}.
        </span>
      </p>
    </div>
  );
}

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

export function WalletDash({
  total,
  prefAr,
  estimate,
  onEdit,
  view,
  kind,
  kindWorthAr,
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
  disclaimer,
}: {
  total: number;
  /** «، وتبي أميال» when he asked for a kind of reward. */
  prefAr: string;
  estimate: boolean;
  onEdit: () => void;
  view: ResultView | null;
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
  disclaimer?: string;
}) {
  const own = heldIds.length > 0;
  const lead: "wait" | "none" | "gap" | "fine" | "total" = !view || (busy && !view) ? "wait" : view.state === "none" ? "none" : view.gapFirst ? view.state : "total";
  const plan = view?.plan ?? [];
  const held = view?.held ?? [];
  // The same hand as the result always showed (wallet-result.tsx): his cards when the panel is about them, else the
  // wallet we suggest, each card saying whose it is.
  const ownTotal = lead === "fine" || (lead === "total" && view?.state !== "gap");
  const kept = held.filter((c) => c.costs == null);
  const handOf = (list: ResultCard[], tag?: string): KHandCard[] => list.map((c) => ({ key: c.card.id, art: <CardArt card={c.card} />, tag }));
  const tagged = !ownTotal && held.length > 0;
  const hand: KHandCard[] = lead === "wait" || !view ? [] : ownTotal ? handOf(held) : [...handOf(kept, tagged ? "معك" : undefined), ...handOf(plan, tagged ? "نقترح" : undefined)];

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

  const reach = own && !kind && lead !== "wait" ? reachOf(view?.heldNet ?? null, view?.sugNet ?? null) : null;
  const insights = view
    ? insightsOf({
        heldCount: heldIds.length,
        state: view.state,
        gapFirst: view.gapFirst,
        sug,
        held: (view.heldH?.cards ?? []).map((r) => ({ cardId: r.cardId, monthlySpend: r.monthlySpend, fee: r.fee })),
        nameOf: name,
        lost,
        month,
        offers: own ? offers : [],
        today,
      })
    : [];

  const guide = (h?.guide ?? []).filter((g) => g.monthly > 0);
  const top = Math.max(1, ...guide.map((g) => g.monthly));
  const tone = new Map(cards.map((c, i) => [c.id, toneOf(i)]));
  const shares = sharesOf((h?.cards ?? []).filter((r) => byId.has(r.cardId)));
  const carrying = shares.filter((s) => s.monthly > 0);
  const ready = lead !== "wait" && h != null && cards.length > 0;

  const soonOffers = own ? [...offers].sort((a, b) => a.endsAt.localeCompare(b.endsAt)).slice(0, 3) : [];
  const lounges = cards.filter((c) => c.loungeAccess);
  const abroad = abroadFact(cards);
  const perkCount = cards.reduce((t, c) => t + c.travelBenefitsAr.length + c.insuranceBenefitsAr.length + c.benefitsAr.length, 0);

  const go = (to: string) => {
    if (to === "plan") document.getElementById("wd-plan")?.scrollIntoView({ behavior: "smooth", block: "start" });
    else if (to === "pick") (onAdd ?? onOwn)?.();
  };

  // 3. Where each card is used: the till's search, then every kind of spending with its card and rate.
  const payBox = ready && h ? (
    <Box id="wd-pay" title="وين تستخدم كل بطاقة؟" className="wd-pay" testId="wallet-pay">
      <PayHere guide={h.guide} byId={byId} />
      <ul className="wd-cats">
        {guide.map((g) => {
          const Icon = categoryIcon(g.category);
          return (
            <li key={g.category} className={`wd-cat wd-tone-${tone.get(g.cardId) ?? TONES}`} data-testid={`wallet-cat-${g.category}`}>
              <span className="wd-cat-icon" aria-hidden>
                {Icon ? <Icon /> : null}
              </span>
              <div className="wd-cat-words">
                <b>{g.categoryAr}</b>
                <span>{name(g.cardId)}</span>
              </div>
              <span className="wd-cat-side">
                {g.ratePct != null ? (
                  <b className="wd-cat-rate" dir="ltr">
                    {rateAr(g.ratePct)}
                  </b>
                ) : null}
                <span>{num(g.monthly)} ريال بالشهر</span>
              </span>
              <span className="wd-cat-bar" aria-hidden>
                <i style={{ inlineSize: `${Math.max(4, Math.round((g.monthly / top) * 100))}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </Box>
  ) : null;

  // 4. His cards (or, with none, the ones we suggest): who carries the spend and who brings the return.
  const cardsBox = lead !== "wait" && (held.length > 0 || plan.length > 0) ? (
    <Box
      id={own ? "wd-cards" : "wd-plan"}
      title={own ? `${yours(held.length)} الحين` : plan.length > 1 ? "البطاقات الصح" : "البطاقة الصح"}
      className="wd-cards"
      end={!own ? <KLabel>نقترح</KLabel> : null}
    >
      {carrying.length > 1 ? (
        <div className="wd-split" data-testid="wallet-split">
          {(
            [
              ["صرفك", "spendPct"],
              ["عائدك", "backPct"],
            ] as const
          ).map(([label, key]) => (
            <div className="wd-split-row" key={key}>
              <span>{label}</span>
              <div className="wd-split-bar" role="img" aria-label={`${label}: ${carrying.map((s) => `${name(s.cardId)} ${s[key]}%`).join("، ")}`}>
                {carrying.map((s) =>
                  s[key] > 0 ? (
                    <i key={s.cardId} className={`wd-tone-${tone.get(s.cardId) ?? TONES}`} style={{ inlineSize: `${s[key]}%` }}>
                      {s[key] >= 14 ? <b dir="ltr">{s[key]}%</b> : null}
                    </i>
                  ) : null,
                )}
              </div>
            </div>
          ))}
          <ul className="wd-legend">
            {carrying.map((s) => (
              <li key={s.cardId} className={`wd-tone-${tone.get(s.cardId) ?? TONES}`}>
                <i aria-hidden />
                <span>
                  {name(s.cardId)}: تشيل {s.spendPct}% من صرفك وتجيب {s.backPct}% من عائدك
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {own ? <HeldRows cards={held} size="short" inUnits={kind != null} /> : <PlanRows cards={plan} label="البطاقات اللي نقترحها" inUnits={kind != null} />}
      {onAdd && held.length < WALLET_MAX_CARDS ? (
        <KButton variant="secondary" block onClick={onAdd} buttonRef={addRef} testId="button-wallet-add">
          <Plus aria-hidden /> {held.length > 0 ? "أضف أو شيل بطاقة" : "أضف بطاقة"}
        </KButton>
      ) : null}
      {!own ? <PlanFoot save={save} /> : null}
      {onOwn ? (
        <KButton variant="link" onClick={onOwn} testId="button-wallet-own">
          معك بطاقات؟ أضفها وشوف كم ترجع
        </KButton>
      ) : null}
    </Box>
  ) : null;

  return (
    <div className="k k-page k-page--result k-page--wide wd" data-testid="wallet-result" data-state={view ? `${view.state}${view.gapFirst ? "" : "-estimate"}` : "wait"}>
      <KPageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "محفظتي" }]}
        crumbsWide
        title="محفظتي"
        line={
          <span data-testid="wallet-answers">
            على صرف <KMoney sar={total} back={false} /> بالشهر{prefAr}
            {own ? `، ومعك ${cardsAr(heldIds.length)}` : ""}.
          </span>
        }
      />

      <div className="wd-grid">
        {/* 1. The figure, and how much of the possible it takes. */}
        <div className="wd-hero">
          <SealSpend.Provider value={total}>
            <KReveal cards={hand} reserve={lead === "wait" && !failed}>
              <Panel lead={lead} view={view} kind={kind} kindWorthAr={kindWorthAr} busy={busy} failed={failed} onRetry={onRetry} empty={held.length === 0 && plan.length === 0} countAfterMs={hand.length > 0 ? handLandsMs(hand.length) : undefined}>
                {reach != null && view?.sugNet != null ? <Reach pct={reach} sugNet={view.sugNet} estimate={!sug?.checked} /> : null}
              </Panel>
            </KReveal>
          </SealSpend.Provider>
          <p className="k-basis" data-testid="text-wallet-basis">
            {estimate ? "حسبناها على صرف تقديري، ولو تسدد المبلغ كامل كل شهر." : "حسبناها على صرفك اللي كتبته، ولو تسدد المبلغ كامل كل شهر."}{" "}
            <button type="button" className="k k-link k-link--inline" onClick={onEdit} data-testid="button-wallet-estimate-edit">
              عدّل الأرقام
            </button>
          </p>
        </div>

        {/* 2. What we see in it, most riyals first. */}
        <Box id="wd-insights" title="وش نشوف في محفظتك" className="wd-insights" testId="wallet-insights">
          {lead !== "wait" ? (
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

        {/* 3 and 4. Where each card is used, and the cards themselves. With no card of his own, the cards we suggest are
            the answer, so they come first on a phone; a computer shows the two side by side either way. */}
        {own ? payBox : cardsBox}
        {own ? cardsBox : payBox}

        {/* 5. With cards of his own: the cards we suggest, and his wallet before and after them. */}
        {lead !== "wait" && own && plan.length > 0 ? (
          <Box id="wd-plan" title={plan.length > 1 ? "البطاقات الصح" : "البطاقة الصح"} className="wd-plan" end={<KLabel>نقترح</KLabel>}>
            <div className="wd-plan-cols">
              <div className="wd-plan-col">
                <PlanRows cards={plan} label="البطاقات اللي نقترحها" inUnits={kind != null} />
                <PlanFoot save={save} />
              </div>
              {view && view.heldNet != null && view.sugNet != null ? <BeforeAfter heldNet={view.heldNet} sugNet={view.sugNet} heldH={view.heldH} sugH={view.sugH} byId={byId} /> : null}
            </div>
          </Box>
        ) : null}

        {/* 6. His month in the other sections, from this device. */}
        <Box id="wd-month" title="شهرك في ريال+" className="wd-month" testId="wallet-next">
          <ul className="wd-tiles">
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

        {/* 7. The offers on his cards that end first. */}
        {ready && own ? (
          <Box
            id="wd-offers"
            title="عروض على بطاقاتك"
            className={`wd-offers${soonOffers.length === 0 ? " is-empty" : ""}`}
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
              <p className="wd-quiet">ما عندنا عرض ساري على بطاقاتك الحين. العروض حسب شروط البنك، ونحدّثها من مواقع البنوك.</p>
            )}
          </Box>
        ) : null}

        {/* 8. What the cards carry besides riyals. */}
        {ready ? (
          <Box id="wd-perks" title={own ? "مزايا بطاقاتك" : "مزايا هذي البطاقات"} className={`wd-perks${own ? "" : " is-wide"}`} testId="wallet-perks">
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
