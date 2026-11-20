import { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";

import { KButton, KLabel, KPageHeader } from "@/components/kit";
import { CardArt } from "@/components/rp/wallet-phone";
import { BrandLogo } from "@/components/rp/wallet-parts";
import { trackEvent } from "@/lib/analytics";
import { dayMonthAr, shortCardName } from "@/lib/offer-words";
import { num } from "@/lib/my-wallet";
import { HARVEST } from "@/lib/site-tabs";
import { MOBILE_BRANDS, MOBILE_PLANS, NEEDS, READ_ON, STREAMS, brandOf, cheaperPlans, money, streamTips, type MobilePlan } from "@/lib/subs-catalog";
import { riyadhToday } from "@/components/rp/offer-tile";

/**
 * «خفّض فواتيرك» (first «اشتراكاتي»): what he pays every month for his phone line and his streaming, and the specific
 * published plans that cost less (Nasser, 20 Nov 2026, 18:12). He says what he has; nothing is read from a bank or a
 * statement. Since his builder prompt the same evening it is a step of «حصادي»'s plan and carries the name of the row
 * that opens it.
 *
 * Every plan and price is the company's own, read from its page on the date shown (lib/subs-catalog.ts). The page
 * compares on price and internet only and says so; minutes are shown beside each plan for him to judge.
 */
const KEY = "rp-my-subs";
interface Picks {
  /** The example the page opens with stays marked until he touches the phone plan. */
  example: boolean;
  plan: string;
  needGb: number | null;
  streams: Record<string, string>;
}
const START: Picks = { example: true, plan: "stc-3plus", needGb: 30, streams: {} };

function load(): Picks {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return START;
    const p = JSON.parse(raw) as Partial<Picks>;
    if (!p || typeof p.plan !== "string" || !MOBILE_PLANS.some((m) => m.id === p.plan)) return START;
    const streams = Object.fromEntries(Object.entries(p.streams ?? {}).filter(([id, plan]) => STREAMS.some((s) => s.id === id && s.plans.some((x) => x.id === plan))));
    return { example: p.example === true, plan: p.plan, needGb: NEEDS.some((n) => n.gb === p.needGb) ? (p.needGb as number | null) : 30, streams };
  } catch {
    return START;
  }
}

export function WalletSubs({ pay }: { pay: { card: CreditCard; ratePct: number | null; categoryAr: string } | null }) {
  const [picks, setPicks] = useState<Picks>(load);
  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(picks));
    } catch {
      // Private mode: the page works without keeping his answers.
    }
  }, [picks]);

  const plan = MOBILE_PLANS.find((p) => p.id === picks.plan) ?? MOBILE_PLANS[0];
  const brand = plan.brand;
  const cheaper = useMemo(() => cheaperPlans(plan, picks.needGb), [plan, picks.needGb]);
  const tips = useMemo(() => streamTips(picks.streams), [picks.streams]);
  const streamMonthly = STREAMS.reduce((t, s) => t + (s.plans.find((p) => p.id === picks.streams[s.id])?.price ?? 0), 0);
  const monthly = plan.price + streamMonthly;
  const saveMobile = cheaper[0] ? (plan.price - cheaper[0].price) * 12 : 0;
  const saveStreams = tips.reduce((t, x) => t + (x.yearly ?? 0), 0);
  const save = saveMobile + saveStreams;
  const readAr = dayMonthAr(READ_ON, riyadhToday());
  // The page behind the biggest saving: the cheapest plan that covers his need, or his best streaming saving.
  const topTip = [...tips].filter((t) => t.yearly != null).sort((a, b) => (b.yearly ?? 0) - (a.yearly ?? 0))[0];
  const best: { label: string; href: string; to: string } | null =
    cheaper[0] && saveMobile >= (topTip?.yearly ?? 0)
      ? { label: `الباقة عند ${brandOf(cheaper[0].brand)?.nameAr ?? ""}`, href: cheaper[0].source ?? brandOf(cheaper[0].brand)?.source ?? "#", to: cheaper[0].id }
      : topTip
        ? { label: `صفحة ${brandOf(topTip.service)?.nameAr ?? ""}`, href: topTip.source, to: topTip.service }
        : null;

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
  const toggleStream = (id: string) =>
    setPicks((p) => {
      const next = { ...p.streams };
      if (next[id]) delete next[id];
      else next[id] = STREAMS.find((s) => s.id === id)!.plans[0].id;
      trackEvent("wallet_subs_stream", { service: id, on: !p.streams[id] });
      return { ...p, streams: next };
    });

  return (
    <div className="k k-page k-page--wide wb" data-testid="wallet-subs">
      <KPageHeader
        crumbs={[{ label: "حصادي", href: HARVEST }, { label: "خفّض فواتيرك" }]}
        crumbsWide
        title="خفّض فواتيرك"
        line="قل لنا وش تدفع كل شهر، ونوريك العروض المنشورة اللي تكلّفك أقل."
      />

      <section className="k k-panel wb-hero" aria-labelledby="wb-hero-t" data-testid="subs-hero">
        <div className="wb-hero-side">
          <p id="wb-hero-t" className="ws-hero-label">
            اشتراكاتك تكلّفك {picks.example ? <KLabel>مثال</KLabel> : null}
          </p>
          <p className="ws-hero-figure" data-testid="subs-yearly">
            <b>{num(monthly * 12)}</b>
            <span>ريال بالسنة</span>
          </p>
          <p className="ws-hero-sub">{money(monthly)} ريال كل شهر، على جوالك{streamMonthly > 0 ? " واشتراكات البث" : ""}.</p>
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

      {/* ---- the phone line ---- */}
      <section className="k-stack" aria-labelledby="wb-mobile-t">
        <h2 id="wb-mobile-t" className="k-section-title">
          جوالك
        </h2>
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
      </section>

      {/* ---- streaming ---- */}
      <section className="k-stack" aria-labelledby="wb-stream-t">
        <h2 id="wb-stream-t" className="k-section-title">
          اشتراكات البث
        </h2>
        <p className="wb-q">اضغط اللي مشترك فيه، واختر باقتك.</p>
        <ul className="wb-streams">
          {STREAMS.map((s) => {
            const on = picks.streams[s.id];
            return (
              <li key={s.id} className={`wb-stream${on ? " is-on" : ""}`}>
                <button type="button" className="wb-stream-main" aria-pressed={!!on} onClick={() => toggleStream(s.id)} data-testid={`button-subs-stream-${s.id}`}>
                  <BrandLogo brand={s} size={52} />
                  <span className="wb-stream-words">
                    <b>{s.nameAr}</b>
                    <span>{on ? `${money(s.plans.find((p) => p.id === on)?.price ?? 0)} ريال بالشهر` : `من ${money(Math.min(...s.plans.map((p) => p.price)))} ريال بالشهر`}</span>
                  </span>
                  <span className="wb-stream-check" aria-hidden>
                    {on ? <Check /> : null}
                  </span>
                </button>
                {on && s.plans.length > 1 ? (
                  <div className="wb-chips" role="group" aria-label={`باقتك في ${s.nameAr}`}>
                    {s.plans.map((p) => (
                      <button key={p.id} type="button" className={`wb-chip${p.id === on ? " is-on" : ""}`} aria-pressed={p.id === on} onClick={() => setPicks((x) => ({ ...x, streams: { ...x.streams, [s.id]: p.id } }))} data-testid={`button-subs-stream-${s.id}-${p.id}`}>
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

        {tips.length > 0 ? (
          <ul className="wb-deals" data-testid="subs-stream-tips">
            {tips.map((t) => {
              const b = brandOf(t.service);
              return (
                <li key={t.titleAr} className="wb-deal">
                  {b ? <BrandLogo brand={b} size={52} /> : null}
                  <div className="wb-deal-words">
                    <p className="wb-deal-title">{t.titleAr}</p>
                    <p className="wb-deal-line">{t.lineAr}</p>
                    <a className="k k-link" href={t.source} target="_blank" rel="noopener noreferrer">
                      صفحة {b?.nameAr ?? "الشركة"} <ExternalLink aria-hidden />
                    </a>
                  </div>
                  <div className="wb-deal-stub">
                    {t.yearly != null ? (
                      <>
                        <span>وفّر</span>
                        <b>{num(t.yearly)}</b>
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
        ) : null}

        <h3 className="wb-sub-title">عروض منشورة الحين</h3>
        <ul className="wb-deals" data-testid="subs-offers">
          {STREAMS.filter((s) => s.offerAr).map((s) => (
            <li key={s.id} className="wb-deal">
              <BrandLogo brand={s} size={52} />
              <div className="wb-deal-words">
                <p className="wb-deal-title">{s.nameAr}</p>
                <p className="wb-deal-line">{s.offerAr} للمشتركين الجدد، حسب شروط {s.nameAr}.</p>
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
      </section>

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
          كل باقة وسعرها من صفحة الشركة نفسها، شامل الضريبة، قرأناها {readAr}. الأسعار تتغيّر، فتأكد من صفحة الشركة قبل ما تبدّل. ريال+ ما ياخذ عمولة من أي شركة هنا.
        </p>
        <ul>
          {[...MOBILE_BRANDS, ...STREAMS].map((b) => (
            <li key={b.id}>
              <a href={b.source} target="_blank" rel="noopener noreferrer">
                {b.nameAr}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

const gbAr = (gb: number | null): string => (gb == null ? "إنترنت بلا حدود" : `${gb} جيجا`);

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
