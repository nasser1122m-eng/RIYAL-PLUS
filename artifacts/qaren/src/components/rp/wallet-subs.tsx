import { useEffect, useMemo, useState } from "react";
import { AppWindow, CalendarPlus, Check, ChevronDown, Cloud, Copy, ExternalLink, Gamepad2, House, Music, Package, Smartphone, Tv, type LucideIcon } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";

import { KButton, KLabel, KPageHeader } from "@/components/kit";
import { CardArt } from "@/components/rp/wallet-phone";
import { BrandLogo } from "@/components/rp/wallet-parts";
import { trackEvent } from "@/lib/analytics";
import { dayMonthAr, shortCardName } from "@/lib/offer-words";
import { num } from "@/lib/my-wallet";
import { HARVEST } from "@/lib/site-tabs";
import {
  ALTS,
  BILL_MAX,
  BILL_TYPES,
  MOBILE_BRANDS,
  MOBILE_PLANS,
  NEEDS,
  POWER,
  READ_ON,
  READ_ON_3,
  RENT_NOTICE_DAYS,
  SERVICES,
  SUB_KINDS,
  VISITS,
  altRows,
  billIcs,
  billsYearly,
  brandOf,
  cheaperPlans,
  daysUntil,
  isGymOffer,
  money,
  nextDue,
  offerLive,
  powerAfter,
  serviceTips,
  servicesOf,
  type AltBill,
  type AltRow,
  type BillFix,
  type BillType,
  type MobilePlan,
  type Service,
  type SubKind,
  yearOfPlan,
} from "@/lib/subs-catalog";
import { OfferTile, riyadhToday, useHeldCards, usePublicOffers } from "@/components/rp/offer-tile";

/**
 * «خفّض فواتيرك» (first «اشتراكاتي»): what he pays again and again, by type, and the specific published plans that cost
 * less (Nasser, 20 Nov 2026, 18:12). He says what he has; nothing is read from a bank or a statement. Since his
 * builder prompt the same evening it is a step of «حصادي»'s plan and carries the name of the row that opens it.
 *
 * By type since 21 Nov 2026 («all types of recurring bills or subscriptions people do, not everything»): one row of
 * types he drags sideways on a phone, and one type open at a time, so eight types do not become eight stacked boxes.
 *  - The phone line: his plan, his need, and the published plans that cover it for less.
 *  - Six kinds of subscription: he taps what he has and picks his plan.
 *  - The home bills that have a real way down (Nasser, 22 Nov 2026: «what we can't decrease, we remove»): he types
 *    the amount. A bill with other sellers (cleaning help, the gym) opens on them and their published prices,
 *    cheapest first, and nothing else (the same day, 11:58: «only show alternative cheaper options»); the gym also
 *    shows the banks' own offers at gyms. A bill with one seller (electricity, water) or none to compare (rent)
 *    opens on its ways, every one from the official body's own page. A due day adds a reminder to his own
 *    calendar, since there is no account to send one from.
 * Under the open type sits one list of everything he could pay less for, whatever its type.
 *
 * Every plan and price is the company's own, read from its page on the date shown (lib/subs-catalog.ts). The phone
 * comparison is on price and internet only and says so; minutes are shown beside each plan for him to judge.
 */
const KEY = "rp-my-subs";
interface Picks {
  /** The example the page opens with stays marked until he touches the phone plan. */
  example: boolean;
  plan: string;
  needGb: number | null;
  /** The plan he picked at each company, whatever its kind (the name is from the page's first version). */
  streams: Record<string, string>;
  /** The amounts he typed, by bill type. */
  bills: Record<string, number>;
  /** When each bill falls due: a day of the month (1 to 28), or the day a lease ends. */
  due: Record<string, string>;
  /** His meter's breaker size, for the electricity estimate. */
  breaker: string;
}
const START: Picks = { example: true, plan: "stc-3plus", needGb: 30, streams: {}, bills: {}, due: {}, breaker: POWER.breakers[0].id };
const dueOk = (b: BillType, v: unknown): v is string => typeof v === "string" && (b.per === "month" ? /^([1-9]|1\d|2[0-8])$/.test(v) : /^\d{4}-\d{2}-\d{2}$/.test(v));

function load(): Picks {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return START;
    const p = JSON.parse(raw) as Partial<Picks>;
    if (!p || typeof p.plan !== "string" || !MOBILE_PLANS.some((m) => m.id === p.plan)) return START;
    const streams = Object.fromEntries(Object.entries(p.streams ?? {}).filter(([id, plan]) => SERVICES.some((s) => s.id === id && s.plans.some((x) => x.id === plan))));
    const bills = Object.fromEntries(Object.entries(p.bills ?? {}).filter(([id, v]) => BILL_TYPES.some((b) => b.id === id) && typeof v === "number" && v > 0 && v <= BILL_MAX));
    const due = Object.fromEntries(Object.entries(p.due ?? {}).filter(([id, v]) => BILL_TYPES.some((b) => b.id === id && dueOk(b, v))));
    const breaker = POWER.breakers.some((b) => b.id === p.breaker) ? (p.breaker as string) : START.breaker;
    return { example: p.example === true, plan: p.plan, needGb: NEEDS.some((n) => n.gb === p.needGb) ? (p.needGb as number | null) : 30, streams, bills, due, breaker };
  } catch {
    return START;
  }
}

type Tab = "mobile" | SubKind | "bills";
const KIND_ICON: Record<SubKind, LucideIcon> = { video: Tv, music: Music, cloud: Cloud, games: Gamepad2, delivery: Package, apps: AppWindow };
const TABS: { id: Tab; nameAr: string; titleAr: string; Icon: LucideIcon }[] = [
  { id: "mobile", nameAr: "الجوال", titleAr: "جوالك", Icon: Smartphone },
  ...SUB_KINDS.map((k) => ({ ...k, Icon: KIND_ICON[k.id] })),
  { id: "bills", nameAr: "فواتير البيت", titleAr: "فواتير البيت", Icon: House },
];

export function WalletSubs({ pay }: { pay: { card: CreditCard; ratePct: number | null; categoryAr: string } | null }) {
  const [picks, setPicks] = useState<Picks>(load);
  const [tab, setTab] = useState<Tab>("mobile");
  // What each bill was when the page opened: a bill he then types higher is shown as having gone up.
  const [was] = useState<Record<string, number>>(() => picks.bills);
  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(picks));
    } catch {
      // Private mode: the page works without keeping his answers.
    }
  }, [picks]);

  const today = riyadhToday();
  const plan = MOBILE_PLANS.find((p) => p.id === picks.plan) ?? MOBILE_PLANS[0];
  const brand = plan.brand;
  const cheaper = useMemo(() => cheaperPlans(plan, picks.needGb), [plan, picks.needGb]);
  const tips = useMemo(() => serviceTips(picks.streams), [picks.streams]);
  const mine = SERVICES.filter((s) => picks.streams[s.id]);
  const servicesMonthly = mine.reduce((t, s) => t + (s.plans.find((p) => p.id === picks.streams[s.id])?.price ?? 0), 0);
  const typed = billsYearly(picks.bills);
  const yearly = (plan.price + servicesMonthly) * 12 + typed;
  const saveMobile = cheaper[0] ? yearOfPlan(plan) - yearOfPlan(cheaper[0]) : 0;
  const saveServices = tips.reduce((t, x) => t + (x.yearly ?? 0), 0);
  const save = saveMobile + saveServices;
  const counted = BILL_TYPES.filter((b) => picks.bills[b.id] > 0);
  // What the total is made of, in his words: the phone always, then whatever he added.
  const madeOf = `على جوالك${mine.length > 0 ? " واشتراكاتك" : ""}${counted.length > 0 ? " وفواتيرك" : ""}`;
  // The page behind the biggest saving: the cheapest plan that covers his need, or his best subscription saving.
  const topTip = [...tips].filter((t) => t.yearly != null).sort((a, b) => (b.yearly ?? 0) - (a.yearly ?? 0))[0];
  const best: { label: string; href: string; to: string } | null =
    cheaper[0] && saveMobile >= (topTip?.yearly ?? 0)
      ? { label: `الباقة عند ${brandOf(cheaper[0].brand)?.nameAr ?? ""}`, href: cheaper[0].source ?? brandOf(cheaper[0].brand)?.source ?? "#", to: cheaper[0].id }
      : topTip
        ? { label: `صفحة ${(SERVICES.find((x) => x.source === topTip.source) ?? brandOf(topTip.service))?.nameAr ?? ""}`, href: topTip.source, to: topTip.service }
        : null;
  // The list under the open type holds every saving the number above counts: his subscriptions, and the cheapest
  // phone plan too whenever the phone line's own list is not the one on screen.
  const rows: { key: string; brand: string; titleAr: string; lineAr: string; yearly: number | null; href: string; linkAr: string }[] = [
    ...(tab !== "mobile" && cheaper[0]
      ? [
          {
            key: `mobile:${cheaper[0].id}`,
            brand: cheaper[0].brand,
            titleAr: `جوالك: ${brandOf(cheaper[0].brand)?.nameAr ?? ""} · ${cheaper[0].name}`,
            lineAr: `${money(cheaper[0].price)} ريال بالشهر بدل ${money(plan.price)}. ${gbAr(cheaper[0].dataGb)} · ${cheaper[0].minutesAr}.`,
            yearly: saveMobile,
            href: cheaper[0].source ?? brandOf(cheaper[0].brand)?.source ?? "#",
            linkAr: `الباقة عند ${brandOf(cheaper[0].brand)?.nameAr ?? ""}`,
          },
        ]
      : []),
    ...tips.map((t) => ({ key: `${t.service}:${t.titleAr}`, brand: t.service, titleAr: t.titleAr, lineAr: t.lineAr, yearly: t.yearly, href: t.source, linkAr: `صفحة ${(SERVICES.find((s) => s.source === t.source) ?? brandOf(t.service))?.nameAr ?? "الشركة"}` })),
  ];
  const countOf = (id: Tab): number => (id === "mobile" ? 0 : id === "bills" ? counted.length : mine.filter((s) => s.kind === id).length);
  const open = TABS.find((t) => t.id === tab) ?? TABS[0];

  const pickPlan = (id: string) => {
    setPicks((p) => ({ ...p, example: false, plan: id }));
    trackEvent("wallet_subs_plan", { plan: id });
  };
  const pickBrand = (id: string) => {
    if (id === brand) return;
    // The plan of that company closest in price to what he pays now.
    const first = MOBILE_PLANS.filter((p) => p.brand === id).sort((a, b) => Math.abs(a.price - plan.price) - Math.abs(b.price - plan.price))[0];
    if (first) pickPlan(first.id);
  };
  const toggleService = (s: Service) =>
    setPicks((p) => {
      const next = { ...p.streams };
      if (next[s.id]) delete next[s.id];
      else next[s.id] = s.start ?? s.plans[0].id;
      trackEvent("wallet_subs_stream", { service: s.id, on: !p.streams[s.id] });
      return { ...p, streams: next };
    });
  // The amount itself stays on his device: nothing about it is sent, not even to the event log.
  const setBill = (id: string, amount: number) =>
    setPicks((p) => {
      const next = { ...p.bills };
      if (amount > 0) next[id] = amount;
      else delete next[id];
      return { ...p, bills: next };
    });
  const openTab = (id: Tab, tile?: HTMLElement) => {
    setTab(id);
    // A type half off the edge of the row comes fully into view; the page itself does not move.
    tile?.scrollIntoView({ inline: "center", block: "nearest" });
    trackEvent("wallet_subs_kind", { kind: id });
  };

  return (
    <div className="k k-page k-page--wide wb" data-testid="wallet-subs">
      <KPageHeader crumbs={[{ label: "حصادي", href: HARVEST }, { label: "خفّض فواتيرك" }]} crumbsWide title="خفّض فواتيرك" line="قل لنا وش تدفع، ونوريك كم يكلّفك بالسنة ووين تدفع أقل." />

      <section className="k k-panel wb-hero" aria-labelledby="wb-hero-t" data-testid="subs-hero">
        <div className="wb-hero-side">
          <p id="wb-hero-t" className="ws-hero-label">
            فواتيرك واشتراكاتك تكلّفك {picks.example ? <KLabel>مثال</KLabel> : null}
          </p>
          <p className="ws-hero-figure" data-testid="subs-yearly">
            <b>{num(yearly)}</b>
            <span>ريال بالسنة</span>
          </p>
          <p className="ws-hero-sub" data-testid="subs-monthly">
            {money(Math.round((yearly / 12) * 100) / 100)} ريال كل شهر، {madeOf}.
          </p>
        </div>
        <div className="wb-hero-act">
          <div className={`wb-hero-save${save > 0 ? "" : " is-none"}`} data-testid="subs-save">
            {save > 0 ? (
              <>
                <span>تقدر توفّر لغاية</span>
                <b>{num(save)}</b>
                <span>ريال بالسنة</span>
              </>
            ) : (
              <>
                <Check aria-hidden />
                <span>ما لقينا أرخص منشور لاحتياجك</span>
              </>
            )}
          </div>
          {/* The step's one action (Nasser's builder prompt, 20 Nov 2026): the page that saves the most. */}
          {best ? (
            <KButton block href={best.href} external rel="noopener noreferrer" onClick={() => trackEvent("wallet_subs_best", { to: best.to })} testId="link-subs-best">
              {best.label} <ExternalLink aria-hidden />
            </KButton>
          ) : null}
        </div>
      </section>

      {/* ---- the types: one row, one open at a time ---- */}
      <section className="k-stack" aria-labelledby="wb-open-t">
        <div className="wb-kinds" role="group" aria-label="أنواع فواتيرك واشتراكاتك" data-testid="subs-kinds">
          {TABS.map((t) => {
            const n = countOf(t.id);
            return (
              <button key={t.id} type="button" className={`wb-kind${t.id === tab ? " is-on" : ""}`} aria-pressed={t.id === tab} onClick={(e) => openTab(t.id, e.currentTarget)} data-testid={`button-subs-kind-${t.id}`}>
                <span className="wb-kind-icon" aria-hidden>
                  <t.Icon />
                  {n > 0 ? <i>{n}</i> : null}
                </span>
                <span>{t.nameAr}</span>
              </button>
            );
          })}
        </div>
        <h2 id="wb-open-t" className="k-section-title" data-testid="subs-open-title">
          {open.titleAr}
        </h2>

        {tab === "mobile" ? (
          <>
            <div className="wb-ask">
              <p className="wb-q">
                وش باقتك الحين؟ {picks.example ? <KLabel>مثال، غيّره لباقتك</KLabel> : null}
              </p>
              <div className="wb-brands" role="group" aria-label="شركة جوالك">
                {MOBILE_BRANDS.map((b) => (
                  <button key={b.id} type="button" className={`wb-brand${b.id === brand ? " is-on" : ""}`} aria-pressed={b.id === brand} onClick={() => pickBrand(b.id)} data-testid={`button-subs-brand-${b.id}`}>
                    <BrandLogo brand={b} size={44} />
                    <span>{b.nameAr}</span>
                  </button>
                ))}
              </div>
              <div className="wb-chips" role="group" aria-label="باقتك">
                {MOBILE_PLANS.filter((p) => p.brand === brand).map((p) => (
                  <button key={p.id} type="button" className={`wb-chip${p.id === plan.id ? " is-on" : ""}`} aria-pressed={p.id === plan.id} onClick={() => pickPlan(p.id)} data-testid={`button-subs-plan-${p.id}`}>
                    <b>{p.name}</b>
                    <span>{money(p.price)} ريال</span>
                  </button>
                ))}
              </div>
              <p className="wb-q">كم جيجا تكفيك بالشهر؟</p>
              <div className="wb-chips" role="group" aria-label="احتياجك من الإنترنت">
                {NEEDS.map((n) => (
                  <button key={n.label} type="button" className={`wb-chip wb-chip--one${n.gb === picks.needGb ? " is-on" : ""}`} aria-pressed={n.gb === picks.needGb} onClick={() => setPicks((p) => ({ ...p, needGb: n.gb }))} data-testid={`button-subs-need-${n.gb ?? "unl"}`}>
                    <b>{n.label}</b>
                  </button>
                ))}
              </div>
            </div>

            <p className="wb-result-line" data-testid="subs-mobile-line">
              {cheaper.length > 0 ? (
                <>
                  تدفع الحين <b>{money(plan.price)} ريال</b> على {plan.name} ({gbAr(plan.dataGb)}). هذي باقات منشورة تغطي {gbAr(picks.needGb)} بأقل:
                </>
              ) : (
                <>
                  تدفع الحين <b>{money(plan.price)} ريال</b> على {plan.name}. ما لقينا باقة منشورة تغطي {gbAr(picks.needGb)} بأقل منها.
                </>
              )}
            </p>
            <ul className="wb-deals" data-testid="subs-mobile-deals">
              {cheaper.map((p, i) => (
                <PlanDeal key={p.id} plan={p} now={plan} first={i === 0} />
              ))}
            </ul>
            <p className="k-text">قارنّا على السعر والإنترنت. الدقائق والتغطية تختلف من شركة لشركة، وتقدر تنقل رقمك معك.</p>
          </>
        ) : tab === "bills" ? (
          <HomeBills
            picks={picks}
            was={was}
            today={today}
            onAmount={setBill}
            onDue={(id, v) => setPicks((p) => ({ ...p, due: v ? { ...p.due, [id]: v } : Object.fromEntries(Object.entries(p.due).filter(([k]) => k !== id)) }))}
            onBreaker={(id) => setPicks((p) => ({ ...p, breaker: id }))}
          />
        ) : (
          <KindPanel kind={tab} picked={picks.streams} today={today} onToggle={toggleService} onPlan={(id, planId) => setPicks((x) => ({ ...x, streams: { ...x.streams, [id]: planId } }))} />
        )}
      </section>

      {/* ---- everything he could pay less for, whatever its type ---- */}
      {rows.length > 0 ? (
        <section className="k-stack" aria-labelledby="wb-tips-t">
          <h2 id="wb-tips-t" className="k-section-title">
            وين توفّر
          </h2>
          <ul className="wb-deals" data-testid="subs-stream-tips">
            {rows.map((r) => {
              const b = brandOf(r.brand);
              return (
                <li key={r.key} className="wb-deal" data-testid={`subs-tip-${r.brand}`}>
                  {b ? <BrandLogo brand={b} size={52} /> : null}
                  <div className="wb-deal-words">
                    <p className="wb-deal-title">{r.titleAr}</p>
                    <p className="wb-deal-line">{r.lineAr}</p>
                    <a className="k k-link" href={r.href} target="_blank" rel="noopener noreferrer">
                      {r.linkAr} <ExternalLink aria-hidden />
                    </a>
                  </div>
                  <div className="wb-deal-stub">
                    {r.yearly != null ? (
                      <>
                        <span>وفّر</span>
                        <b>{num(r.yearly)}</b>
                        <span>ريال بالسنة</span>
                      </>
                    ) : (
                      <span>عرض منشور</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* ---- the wallet's part in it ---- */}
      {pay ? (
        <section className="wb-pay" aria-labelledby="wb-pay-t" data-testid="subs-pay">
          <CardArt card={pay.card} className="wb-pay-art" />
          <div>
            <h2 id="wb-pay-t">ادفعها من محفظتك ب{shortCardName(pay.card.nameAr, pay.card.bank.slug)}</h2>
            <p>
              هي بطاقتك على {pay.categoryAr}
              {pay.ratePct != null ? `، وترجع لك ${pay.ratePct}% منها` : ""}. تأكد عند بنكك إن الاشتراكات تدخل في هالنوع.
            </p>
          </div>
        </section>
      ) : null}

      <details className="wb-sources" data-testid="subs-sources">
        <summary>من وين الأسعار؟</summary>
        <p>
          كل باقة وسعرها من صفحة الشركة نفسها، في التاريخ المكتوب جنبها. أسعار الجوال شاملة الضريبة، وأسعار الاشتراكات كما تعرضها كل شركة في صفحتها. الأسعار تتغيّر، فتأكد من صفحة الشركة قبل ما تبدّل. ريال+ ما ياخذ عمولة من أي شركة هنا.
        </p>
        <p>حلول فواتير البيت من صفحات الجهات الرسمية، ورابط كل جهة جنب حلها. قرأناها {dayMonthAr(READ_ON_3, today)}.</p>
        <p>أسعار الأندية وزيارات التنظيف من صفحات الشركات في الرياض، وسعر النادي يختلف من فرع لفرع. شركات العاملة المنزلية بالشهر ما تنشر أسعارها في صفحة مفتوحة، فما حطيناها.</p>
        <ul>
          {[...MOBILE_BRANDS, ...SERVICES, ...ALTS].map((b) => (
            <li key={b.id}>
              <a href={b.source} target="_blank" rel="noopener noreferrer">
                {b.nameAr}
              </a>
              {"whereAr" in b && b.whereAr ? ` (${b.whereAr})` : ""} · {dayMonthAr(b.readOn ?? READ_ON, today)}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

const gbAr = (gb: number | null): string => (gb == null ? "إنترنت بلا حدود" : `${gb} جيجا`);

/** One kind of subscription: the companies we could read, each with its plans once he taps it, then their offers. */
function KindPanel({ kind, picked, today, onToggle, onPlan }: { kind: SubKind; picked: Record<string, string>; today: string; onToggle: (s: Service) => void; onPlan: (id: string, planId: string) => void }) {
  const list = servicesOf(kind);
  const offers = list.filter((s) => offerLive(s, today));
  return (
    <>
      <p className="wb-q">اضغط اللي مشترك فيه، واختر باقتك.</p>
      <ul className="wb-streams" data-testid={`subs-kind-${kind}`}>
        {list.map((s) => {
          const on = picked[s.id];
          const now = s.plans.find((p) => p.id === on);
          return (
            <li key={s.id} className={`wb-stream${on ? " is-on" : ""}`}>
              <button type="button" className="wb-stream-main" aria-pressed={!!on} onClick={() => onToggle(s)} data-testid={`button-subs-stream-${s.id}`}>
                <BrandLogo brand={s} size={52} />
                <span className="wb-stream-words">
                  <b>{s.nameAr}</b>
                  <span>{on ? `${now?.from ? "من " : ""}${money(now?.price ?? 0)} ريال بالشهر` : `${s.plans.length > 1 || s.plans[0].from ? "من " : ""}${money(Math.min(...s.plans.map((p) => p.price)))} ريال بالشهر`}</span>
                </span>
                <span className="wb-stream-check" aria-hidden>
                  {on ? <Check /> : null}
                </span>
              </button>
              {on && s.plans.length > 1 ? (
                <div className="wb-chips" role="group" aria-label={`باقتك في ${s.nameAr}`}>
                  {s.plans.map((p) => (
                    <button key={p.id} type="button" className={`wb-chip${p.id === on ? " is-on" : ""}`} aria-pressed={p.id === on} onClick={() => onPlan(s.id, p.id)} data-testid={`button-subs-stream-${s.id}-${p.id}`}>
                      <b>{p.name}</b>
                      <span>{money(p.price)} ريال</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {offers.length > 0 ? (
        <>
          <h3 className="wb-sub-title">عروض منشورة الحين</h3>
          <ul className="wb-deals" data-testid="subs-offers">
            {offers.map((s) => (
              <li key={s.id} className="wb-deal">
                <BrandLogo brand={s} size={52} />
                <div className="wb-deal-words">
                  <p className="wb-deal-title">{s.nameAr}</p>
                  <p className="wb-deal-line">
                    {s.offer!.ar}
                    {s.offer!.forNew ? " للمشتركين الجدد،" : ""} حسب شروط {s.nameAr}.{s.offer!.until ? ` ينتهي ${dayMonthAr(s.offer!.until, today)}.` : ""}
                  </p>
                  <a className="k k-link" href={s.source} target="_blank" rel="noopener noreferrer">
                    صفحة {s.nameAr} <ExternalLink aria-hidden />
                  </a>
                </div>
                <div className="wb-deal-stub">
                  <span>عرض منشور</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

/** Digits as he types them on an Arabic or a Latin keyboard, and nothing else. */
const digits = (s: string): string =>
  s
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, String(BILL_MAX).length);

/** «بعد 3 أيام», in the forms Arabic counts days with. */
const daysAr = (d: number): string => (d === 0 ? "اليوم" : d === 1 ? "بكرة" : d === 2 ? "بعد يومين" : d <= 10 ? `بعد ${d} أيام` : `بعد ${d} يوم`);

/** Days until a bill is next due: its day this month or next, or the day its lease ends. Null when he set none. */
const dueIn = (bill: BillType, due: string | undefined, today: string): number | null => (!due ? null : bill.per === "month" ? daysUntil(nextDue(Number(due), today), today) : daysUntil(due, today));

/**
 * The home bills that have a real way down. He types what he pays; each bill opens on its ways, one bill at a time.
 * Above them, what falls due soon: a monthly bill within two weeks, a lease within four months of its end.
 */
function HomeBills({ picks, was, today, onAmount, onDue, onBreaker }: { picks: Picks; was: Record<string, number>; today: string; onAmount: (id: string, v: number) => void; onDue: (id: string, v: string) => void; onBreaker: (id: string) => void }) {
  const [open, setOpen] = useState<string | null>(BILL_TYPES[0].id);
  const soon = BILL_TYPES.map((b) => ({ b, d: dueIn(b, picks.due[b.id], today) }))
    .filter((x): x is { b: BillType; d: number } => x.d != null && x.d >= 0 && x.d <= (x.b.per === "month" ? 14 : 120))
    .sort((x, y) => x.d - y.d);
  return (
    <>
      <p className="wb-q">اكتب فاتورتك، وشوف كيف تنخفّض.</p>
      {soon.length > 0 ? (
        <p className="wb-soon" data-testid="subs-soon">
          <b>الجاية</b>
          {soon.map(({ b, d }) => (
            <span key={b.id}>{b.per === "month" ? `${b.nameAr} ${daysAr(d)}` : `عقد ${b.nameAr} ينتهي ${daysAr(d)}`}</span>
          ))}
        </p>
      ) : null}
      <ul className="wb-bills" data-testid="subs-bills">
        {BILL_TYPES.map((b) => (
          <HomeBill
            key={b.id}
            bill={b}
            value={picks.bills[b.id] ?? 0}
            was={was[b.id] ?? 0}
            due={picks.due[b.id]}
            breaker={picks.breaker}
            today={today}
            open={open === b.id}
            onToggle={() => {
              setOpen(open === b.id ? null : b.id);
              if (open !== b.id) trackEvent("wallet_subs_fixes", { bill: b.id });
            }}
            onAmount={(v) => onAmount(b.id, v)}
            onDue={(v) => onDue(b.id, v)}
            onBreaker={onBreaker}
          />
        ))}
      </ul>
    </>
  );
}

/** One home bill: its amount, whether it went up since he last opened the page, and its ways down. */
function HomeBill({ bill, value, was, due, breaker, today, open, onToggle, onAmount, onDue, onBreaker }: { bill: BillType; value: number; was: number; due: string | undefined; breaker: string; today: string; open: boolean; onToggle: () => void; onAmount: (v: number) => void; onDue: (v: string) => void; onBreaker: (id: string) => void }) {
  const [text, setText] = useState(value > 0 ? String(value) : "");
  const [copied, setCopied] = useState<string | null>(null);
  const id = `wb-bill-${bill.id}`;
  const rose = was > 0 && value > was ? value - was : 0;
  const ics = due ? billIcs(bill, due, today) : null;
  // The electricity estimate is a way of its own while the amended tariff is still ahead.
  const estimate = bill.id === "power" && today < POWER.from;
  // Cleaning help is priced by the visit: how many a week is his to pick.
  const [visits, setVisits] = useState<number>(2);
  const rows = bill.alts ? altRows(bill.alts, value, today, visits) : [];
  const count = bill.alts ? rows.length : bill.fixes.length + (estimate ? 1 : 0);
  const remind = () => {
    if (!ics) return;
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `riyalplus-${bill.id}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    trackEvent("wallet_subs_remind", { bill: bill.id });
  };
  const copy = async (fix: BillFix) => {
    try {
      await navigator.clipboard.writeText(fix.copyAr ?? "");
      setCopied(fix.id);
      window.setTimeout(() => setCopied(null), 2500);
    } catch {
      // No clipboard here: the message is on the page for him to select.
    }
    trackEvent("wallet_subs_copy", { bill: bill.id, fix: fix.id });
  };
  return (
    <li className={`wb-bill${value > 0 ? " is-on" : ""}${open ? " is-open" : ""}`} data-testid={`subs-bill-${bill.id}`}>
      <div className="wb-bill-head">
        <label htmlFor={id}>{bill.nameAr}</label>
        <span className="wb-bill-field">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            placeholder="0"
            value={text}
            onChange={(e) => {
              const t = digits(e.target.value);
              setText(t);
              onAmount(Math.min(BILL_MAX, Number(t) || 0));
            }}
            aria-describedby={`${id}-per`}
            data-testid={`input-subs-bill-${bill.id}`}
          />
          <span id={`${id}-per`}>ريال {bill.per === "year" ? "بالسنة" : "بالشهر"}</span>
        </span>
      </div>
      {rose > 0 ? (
        <p className="wb-bill-rose" data-testid={`subs-rose-${bill.id}`}>
          زادت الفاتورة {num(rose)} ريال عن آخر مرة.
        </p>
      ) : null}
      <button type="button" className="wb-bill-more" aria-expanded={open} aria-controls={`${id}-fixes`} onClick={onToggle} data-testid={`button-subs-fixes-${bill.id}`}>
        <b>{bill.alts ? "بدائل أرخص" : "الحلول"}</b>
        {count > 0 ? <span>{count}</span> : null}
        <ChevronDown aria-hidden />
      </button>
      {open ? (
        <div id={`${id}-fixes`} className="wb-fixes" data-testid={`subs-fixes-${bill.id}`}>
          {bill.alts ? <Alternatives kind={bill.alts} amount={value} today={today} visits={visits} onVisits={setVisits} rows={rows} /> : null}
          {estimate ? <PowerNext amount={value} breaker={breaker} onBreaker={onBreaker} /> : null}
          {bill.fixes.map((f) => (
            <div key={f.id} className="wb-fix" data-testid={`subs-fix-${bill.id}-${f.id}`}>
              <p className="wb-fix-title">{f.titleAr}</p>
              <p className="wb-fix-line">{f.lineAr}</p>
              {f.copyAr ? (
                <div className="wb-fix-msg">
                  <p>{f.copyAr}</p>
                  <button type="button" className="k k-link" onClick={() => copy(f)} data-testid={`button-subs-copy-${f.id}`}>
                    {copied === f.id ? (
                      <>
                        <Check aria-hidden /> انتسخت
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden /> انسخ الرسالة
                      </>
                    )}
                  </button>
                </div>
              ) : null}
              <p className="wb-fix-acts">
                {f.link && f.link.url !== f.source.url ? (
                  <a className="k k-link" href={f.link.url} target="_blank" rel="noopener noreferrer">
                    {f.link.labelAr} <ExternalLink aria-hidden />
                  </a>
                ) : null}
                <a className="k k-link" href={f.source.url} target="_blank" rel="noopener noreferrer">
                  المصدر: {f.source.nameAr} <ExternalLink aria-hidden />
                </a>
              </p>
            </div>
          ))}
          <div className="wb-due">
            <label htmlFor={`${id}-due`}>{bill.per === "month" ? "يوم استحقاقها من كل شهر" : "تاريخ نهاية العقد"}</label>
            {bill.per === "month" ? (
              <select id={`${id}-due`} value={due ?? ""} onChange={(e) => onDue(e.target.value)} data-testid={`select-subs-due-${bill.id}`}>
                <option value="">ما حددت</option>
                {Array.from({ length: 28 }, (_, i) => String(i + 1)).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            ) : (
              <input id={`${id}-due`} type="date" value={due ?? ""} min={today} onChange={(e) => onDue(e.target.value)} data-testid={`input-subs-due-${bill.id}`} />
            )}
            <button type="button" className="k k-link" disabled={!ics} onClick={remind} data-testid={`button-subs-remind-${bill.id}`}>
              <CalendarPlus aria-hidden /> {bill.per === "month" ? "ذكّرني قبلها بثلاثة أيام" : `ذكّرني قبل النهاية بـ${RENT_NOTICE_DAYS} يوم`}
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** How many of a bill's other sellers show before «كل الأسعار». */
const ALT_FIRST = 4;
const visitsAr = (n: number): string => (n === 1 ? "زيارة وحدة" : n === 2 ? "زيارتين" : `${n} زيارات`);

/**
 * «بدائل أرخص»: a bill's other sellers and their published prices, cheapest in a year first. Once he types what he
 * pays, only the ones that cost less stay, each with what he would keep. Nothing else sits here, on his word.
 */
function Alternatives({ kind, amount, today, visits, onVisits, rows }: { kind: AltBill; amount: number; today: string; visits: number; onVisits: (n: number) => void; rows: AltRow[] }) {
  const [all, setAll] = useState(false);
  const [prices, setPrices] = useState(false);
  // He pays less than every price we read: nothing is claimed, and the price list is still his to open.
  const none = amount > 0 && rows.length === 0;
  const list = none ? (prices ? altRows(kind, 0, today, visits) : []) : rows;
  const shown = none || all ? list : list.slice(0, ALT_FIRST);
  const gym = kind === "gym";
  return (
    <div className="wb-alts" data-testid={`subs-alts-${kind}`}>
      {gym ? null : (
        <>
          <p className="wb-fix-line">لو يكفيك تنظيف بالزيارة بدل عاملة مقيمة، كم زيارة بالأسبوع؟</p>
          <div className="wb-chips" role="group" aria-label="عدد الزيارات بالأسبوع">
            {VISITS.map((n) => (
              <button key={n} type="button" className={`wb-chip wb-chip--one${n === visits ? " is-on" : ""}`} aria-pressed={n === visits} onClick={() => onVisits(n)} data-testid={`button-subs-visits-${n}`}>
                <b>{visitsAr(n)}</b>
              </button>
            ))}
          </div>
        </>
      )}
      <p className="wb-result-line" data-testid={`subs-alts-line-${kind}`}>
        {amount > 0 ? (
          <>
            تدفع <b>{num(amount)} ريال</b> بالشهر.{" "}
            {none ? (gym ? "ما لقينا نادي منشور سعره بأقل منها." : `${visitsAr(visits)} بالأسبوع ما تطلع أرخص منها.`) : gym ? "هذي أندية بأقل، بأسعار الرياض:" : `${visitsAr(visits)} بالأسبوع تكلّف أقل، بأسعار الرياض:`}
          </>
        ) : gym ? (
          "أسعار أندية الرياض، الأرخص أول. اكتب اللي تدفعه فوق وتشوف كم توفّر."
        ) : (
          "أسعار الزيارة في الرياض، الأرخص أول. اكتب اللي تدفعه فوق وتشوف كم توفّر."
        )}
      </p>
      <ul className="wb-deals" data-testid={`subs-alts-list-${kind}`}>
        {shown.map((r, i) => (
          <AltDeal key={r.plan.id} row={r} first={i === 0 && r.saves != null} today={today} />
        ))}
      </ul>
      {list.length > shown.length || (none && !prices) ? (
        <button type="button" className="k k-link" onClick={() => (none ? setPrices(true) : setAll(true))} data-testid={`button-subs-alts-all-${kind}`}>
          {none ? (gym ? "شوف أسعار الأندية" : "شوف أسعار الزيارات") : `كل الأسعار (${list.length})`} <ChevronDown aria-hidden />
        </button>
      ) : null}
      {gym ? <GymCardOffers today={today} /> : null}
    </div>
  );
}

/** One other seller's plan: what it comes to a month however it is paid, and what he would keep. */
function AltDeal({ row, first, today }: { row: AltRow; first: boolean; today: string }) {
  const { alt, plan, price, onOffer, yearly, saves } = row;
  // What it gives and how it is paid, on one line; a price by the month needs no more words.
  const way = plan.per === "year" ? `${num(price)} ريال للسنة، تدفعها مرة وحدة` : plan.per === "visit" ? `${money(price)} ريال للزيارة` : null;
  const line = [plan.lineAr, way].filter(Boolean).join(" · ");
  return (
    <li className={`wb-deal${first ? " is-first" : ""}`} data-testid={`subs-alt-${plan.id}`}>
      <BrandLogo brand={alt} size={52} />
      <div className="wb-deal-words">
        <p className="wb-deal-title">
          {alt.nameAr} · {plan.nameAr}
        </p>
        {line ? <p className="wb-deal-line">{line}</p> : null}
        <p className="wb-deal-price">
          {plan.from ? "من " : ""}
          <b>{money(Math.round(yearly / 12))}</b> ريال بالشهر
        </p>
        {onOffer && plan.offer ? (
          <p className="wb-deal-line">
            {plan.offer.ar}، بدل {num(plan.price)}. قرأناه {dayMonthAr(alt.readOn ?? READ_ON_3, today)}.
          </p>
        ) : null}
        <a className="k k-link" href={alt.source} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("wallet_subs_alt", { plan: plan.id })}>
          صفحة الأسعار <ExternalLink aria-hidden />
        </a>
      </div>
      <div className="wb-deal-stub">
        {saves != null ? (
          <>
            <span>وفّر</span>
            <b>{money(Math.round(saves / 12))}</b>
            <span>ريال بالشهر</span>
            <i>{num(saves)} بالسنة</i>
          </>
        ) : (
          <>
            <b>{num(yearly)}</b>
            <span>ريال بالسنة</span>
          </>
        )}
      </div>
    </li>
  );
}

/**
 * The banks' own offers at gyms, from the offers the site already reads: a discount at the gym itself, whichever
 * card of his it is on. The biggest discount first; the tile is the site's own, with its last day and «حسب شروط البنك».
 */
export function GymCardOffers({ today }: { today: string }) {
  const reply = usePublicOffers();
  const held = useHeldCards();
  const offers = (reply?.offers ?? [])
    .filter(isGymOffer)
    .sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))
    .slice(0, 4);
  if (offers.length === 0) return null;
  const bank = new Map((reply?.sources ?? []).map((s) => [s.bankSlug, s.bankNameAr]));
  return (
    <div className="wb-alt-offers" data-testid="subs-gym-offers">
      <p className="wb-q">خصم بالبطاقة على النوادي</p>
      <ul className="ot-tiles">
        {offers.map((o) => (
          <OfferTile key={o.id} offer={o} today={today} held={held} bankAr={bank.get(o.bankSlug) ?? null} where="subs_gym" />
        ))}
      </ul>
    </div>
  );
}

/**
 * Electricity after 1 January 2027, from the bill he pays now: the company's own two tariffs, and the fixed monthly
 * charge for his breaker size. An estimate, and it says how it was worked out.
 */
export function PowerNext({ amount, breaker, onBreaker }: { amount: number; breaker: string; onBreaker: (id: string) => void }) {
  const r = amount > 0 ? powerAfter(amount, breaker) : null;
  return (
    <div className="wb-fix wb-power" data-testid="subs-power-next">
      <p className="wb-fix-title">
        فاتورتك بعد 1 يناير 2027 <KLabel>تقدير</KLabel>
      </p>
      {r ? (
        <p className="wb-power-fig">
          <b data-testid="subs-power-figure">{num(r.next)}</b>
          <span>
            ريال بالشهر، بدل {num(amount)}. يعني {num(r.rise * 12)} ريال زيادة بالسنة.
          </span>
        </p>
      ) : (
        <p className="wb-fix-line">اكتب فاتورتك فوق، وتشوف كم تصير.</p>
      )}
      <p className="wb-fix-line">التعريفة السكنية تصير 21 هللة للكيلوواط بدل 18، ومعها مقابل ثابت كل شهر حسب سعة قاطعك:</p>
      <div className="wb-chips" role="group" aria-label="سعة قاطع عدادك">
        {POWER.breakers.map((b) => (
          <button key={b.id} type="button" className={`wb-chip${b.id === breaker ? " is-on" : ""}`} aria-pressed={b.id === breaker} onClick={() => onBreaker(b.id)} data-testid={`button-subs-breaker-${b.id}`}>
            <b>{b.labelAr}</b>
            <span>{b.sar} ريال</span>
          </button>
        ))}
      </div>
      <p className="wb-fix-line">حسبنا فاتورتك الحالية كلها استهلاك. المقابل الثابت يحل محل «خدمة العداد» اللي تدفعها اليوم، فالزيادة الفعلية أقل بقليل.</p>
      <p className="wb-fix-acts">
        <a className="k k-link" href={POWER.calculator} target="_blank" rel="noopener noreferrer">
          الرقم الدقيق: حاسبة السعودية للطاقة <ExternalLink aria-hidden />
        </a>
        <a className="k k-link" href={POWER.source} target="_blank" rel="noopener noreferrer">
          المصدر: السعودية للطاقة <ExternalLink aria-hidden />
        </a>
      </p>
    </div>
  );
}

function PlanDeal({ plan, now, first }: { plan: MobilePlan; now: MobilePlan; first: boolean }) {
  const b = brandOf(plan.brand)!;
  const saves = now.price - plan.price;
  return (
    <li className={`wb-deal${first ? " is-first" : ""}`} data-testid={`subs-deal-${plan.id}`}>
      <BrandLogo brand={b} size={52} />
      <div className="wb-deal-words">
        <p className="wb-deal-title">
          {b.nameAr} · {plan.name} {plan.brand === now.brand ? <KLabel>نفس شركتك</KLabel> : null}
        </p>
        <p className="wb-deal-line">
          {gbAr(plan.dataGb)} · {plan.minutesAr}
        </p>
        <p className="wb-deal-price">
          <b>{money(plan.price)}</b> ريال بالشهر
        </p>
        <a className="k k-link" href={plan.source ?? b.source} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("wallet_subs_deal", { plan: plan.id })}>
          الباقة عند {b.nameAr} <ExternalLink aria-hidden />
        </a>
      </div>
      <div className="wb-deal-stub">
        <span>وفّر</span>
        <b>{money(Math.round(saves))}</b>
        <span>ريال بالشهر</span>
        <i>{num(saves * 12)} بالسنة</i>
      </div>
    </li>
  );
}
