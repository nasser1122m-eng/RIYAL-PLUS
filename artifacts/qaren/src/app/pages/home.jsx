// ريال+: «الرئيسية» (29 Dec 2026, the owner's word after the trial model: «1 2 3 4 all of them»). The app's
// front door: the one figure the start journey ends on, kept in the app, and under it the steps that bring it
// back, the biggest first, each leading to its place in «البطاقات» or «الاشتراكات».
// The figure counts only what costs him nothing of what he has (lib/journey.js, totalsOf); a saving that asks
// him to accept a difference is said apart, and its steps are marked. «رجع لك» is what the steps he said he took
// come to in a year (lib/gains.ts). Nothing here is a new sum: every figure is the one its own page shows.
import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@/app/shim/router";
import { ChevronLeft, CreditCard, Repeat, Store, WifiOff } from "lucide-react";
import Count from "@/app/components/Count";
import EmptyState from "@/app/components/EmptyState";
import { FillBar } from "@/app/components/GotBack";
import PageHeader from "@/app/components/PageHeader";
import Waiting from "@/app/components/Waiting";
import Pic from "@/app/components/cards/Pic";
import Mark from "@/app/components/subscriptions/Mark";
import { base44, currentUser } from "@/app/api/base44Client";
import { getCardsPage } from "@/app/lib/cards-page-fns";
import { fmtDate, money } from "@/app/lib/format";
import { totalsOf } from "@/app/lib/journey";
import { suggestSavings } from "@/app/lib/savings-fns";
import { monthlyOf } from "@/app/lib/subscription-metrics";
import { cn } from "@/app/lib/utils";
import { gainsOf } from "@/lib/gains";

export const Route = createFileRoute("/_authed/home")({
  ssr: false,
  head: () => ({ meta: [{ title: "الرئيسية · ريال+" }] }),
  component: HomePage,
});

const itemsOf = (page) => (Array.isArray(page) ? page : page?.items ?? []);
const stepsWord = (count) => (count === 1 ? "خطوة وحدة" : count === 2 ? "خطوتين" : `${count} خطوات`);
const row = "focus-ring flex min-h-[64px] w-full items-center gap-3 rounded-[18px] py-2.5 text-start";

function HomePage() {
  const [state, setState] = useState({ loading: true, failed: false, page: null, subs: [], alternatives: [] });
  const [user, setUser] = useState(() => currentUser());

  const load = useCallback(async () => {
    setState((now) => ({ ...now, loading: true, failed: false }));
    try {
      // The cheaper plans are looked up from the prices on the device, then both halves are read together.
      await suggestSavings().catch(() => {});
      const [page, subs, alternatives] = await Promise.all([getCardsPage(), base44.entities.Subscription.list({ limit: 100 }), base44.entities.Alternative.list({ limit: 300 })]);
      setState({ loading: false, failed: false, page, subs: itemsOf(subs), alternatives: itemsOf(alternatives) });
      setUser(currentUser());
    } catch {
      setState((now) => ({ ...now, loading: false, failed: true }));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const { page, subs, alternatives } = state;
  const undoCards = async () => {
    if (!page?.cardSwitch) return;
    await base44.auth.updateMe({ card_wallet: page.cardSwitch.from, card_switch: null });
    await load();
  };

  if (state.loading && !page) {
    return (
      <div className="space-y-5">
        <PageHeader title="الرئيسية" />
        <Waiting label="نحسب خطتك" heights={[250, 220]} />
      </div>
    );
  }
  if (!page) {
    return (
      <div className="space-y-5">
        <PageHeader title="الرئيسية" />
        <EmptyState
          icon={WifiOff}
          title="ما قدرنا نحسب خطتك الحين"
          body="تأكد من النت وجرّب مرة ثانية. أرقامك اللي كتبتها محفوظة في جهازك وما راح منها شي."
          action={
            <button type="button" onClick={load} className="btn-coral focus-ring min-h-[48px]" data-testid="home-retry">
              جرّب مرة ثانية
            </button>
          }
        />
      </div>
    );
  }

  const totals = totalsOf(page, subs, alternatives);
  const gains = gainsOf(user.card_switch, subs);
  const best = page.hasSpend ? page.best?.cashback : null;
  const active = subs.filter((sub) => sub.status === "active" || sub.status === "snoozed");
  const monthly = active.reduce((sum, sub) => sum + monthlyOf(sub), 0);

  // The steps: his cards first when they are the bigger saving, each commitment after, and the ones that ask him
  // to accept a difference last, marked.
  const steps = [];
  if (totals.cardsYear > 0 && best?.cards?.length) {
    steps.push({
      key: "cards",
      to: "/cards",
      cards: best.cards,
      // 1 Jan 2027, the owner: «the preview is still bad and not clear for Rugular users». The step named no card
      // («خذ البطاقتين المقترحة»): which two was only found by opening it. Each card is now named with its bank.
      title: best.cards.length === 1 ? "خذ هالبطاقة" : "خذ هالبطاقتين",
      line: best.counted ? `${money(best.net)} بالشهر بدل ${money(Math.max(0, best.mine))}` : `ترجّع ${money(best.net)} بالشهر بعد الرسوم`,
      year: totals.cardsYear,
      sure: true,
    });
  }
  for (const one of totals.rows) {
    steps.push({ key: one.sub.id, to: `/subscriptions#sub-${one.sub.id}`, sub: one.sub, title: one.best.name, line: `بدل ${one.sub.name}`, year: Math.round(Number(one.best.savings_per_year || 0)), sure: one.sure });
  }
  steps.sort((a, b) => Number(b.sure) - Number(a.sure) || b.year - a.year);
  const sureSteps = steps.filter((step) => step.sure).length;
  const whole = totals.year + gains.year;
  // How many of the figure's parts hold something: what his cards leave him, what his commitments do, what came back.
  const parts = [totals.cardsYear, totals.subsYear, gains.year].filter((value) => value > 0).length;
  const nothingYet = !page.hasSpend && active.length === 0;
  const name = String(user.full_name || "").trim().split(/\s+/)[0];

  return (
    <div className="space-y-5">
      <PageHeader title="الرئيسية" subtitle={name ? `${name}، هذي خطتك. الأكبر توفيراً أول.` : "خطتك في مكان واحد. الأكبر توفيراً أول."} />

      {/* 1 — the one figure */}
      <section className="rounded-[30px] bg-ink p-6 text-white" data-testid="home-figure">
        <h2 className="text-[15px] font-bold text-[#FFD98A]">
          {nothingYet ? "كم يضيع منك بالسنة؟" : totals.year > 0 ? "يضيع منك بالسنة" : gains.year > 0 ? "رجّعت اللي يضيع منك" : "ما لقينا شي يضيع منك"}
        </h2>
        <p className="num mt-2 text-[46px] font-black leading-none text-gain sm:text-[56px]" data-testid="home-year" data-value={totals.year > 0 ? totals.year : gains.year}>
          {/* It counts up the first time he sees it in a visit, and after that moves from what he last saw. */}
          <Count to={totals.year > 0 ? totals.year : gains.year} from={0} seen="home.year" format={money} />
        </p>
        {/* The year's figure said by the month too: «البطاقات» speaks in months, and the two are the same money. */}
        {totals.year > 0 && (
          <p className="mt-3 text-[17px] font-bold" data-testid="home-month" data-value={totals.month}>
            يعني <span className="num">{money(totals.month)}</span> كل شهر
          </p>
        )}
        <p className={cn("text-[13px] leading-[1.8] text-white/65", totals.year > 0 ? "mt-1" : "mt-2.5")}>
          {nothingYet
            ? "اكتب صرفك والتزاماتك، ونحسبها لك."
            : totals.year > 0
              ? `ترجّعها بـ${stepsWord(sureSteps)}، وما يتغير عليك شي مهم.`
              : "بطاقاتك والتزاماتك مناسبة لصرفك من الأسعار اللي عندنا."}
        </p>
        {/* 1 Jan 2027 (the owner's «okay do it» to «أقل تكرار»): the three boxes stood here always. With his cards
            as the only saving, the figure was on the page three times (above, in «من البطاقات», in the step),
            beside two boxes of «0 ر.س» and an empty bar. A box now shows when it holds something, and the row
            when two of them do: one box alone is the figure above it, said again. */}
        {!nothingYet && parts > 1 && (
          <div className={cn("mt-4 grid gap-2 text-center", parts === 2 ? "grid-cols-2" : "grid-cols-3")} data-testid="home-parts" data-count={parts}>
            {totals.cardsYear > 0 && (
              <Link to="/cards" className="focus-ring-light rounded-[18px] bg-white/10 px-2 py-3" data-testid="home-from-cards">
                <span className="block text-[13px] font-bold text-white/60">من البطاقات</span>
                <span className="num mt-1 block whitespace-nowrap text-[17px] font-black" data-value={totals.cardsYear}>{money(totals.cardsYear)}</span>
              </Link>
            )}
            {totals.subsYear > 0 && (
              <Link to="/subscriptions" className="focus-ring-light rounded-[18px] bg-white/10 px-2 py-3" data-testid="home-from-subs">
                <span className="block text-[13px] font-bold text-white/60">من الاشتراكات</span>
                <span className="num mt-1 block whitespace-nowrap text-[17px] font-black" data-value={totals.subsYear}>{money(totals.subsYear)}</span>
              </Link>
            )}
            {gains.year > 0 && (
              <a href="#got-back" className="focus-ring-light rounded-[18px] bg-white/10 px-2 py-3" data-testid="home-got-back">
                <span className="block text-[13px] font-bold text-white/60">رجع لك</span>
                <span className="num mt-1 block whitespace-nowrap text-[17px] font-black text-gain" data-value={gains.year}>
                  <Count to={gains.year} from={0} seen="home.gain" format={money} />
                </span>
              </a>
            )}
          </div>
        )}
        {/* The bar is «رجع لك» drawn, so it waits until something has come back. It fills in front of him: from
            where he last saw it to where it stands now. */}
        {!nothingYet && gains.year > 0 && <FillBar value={gains.year} whole={whole} from={0} seen="home.bar" className="mt-3" label={`رجع لك ${money(gains.year)} من ${money(whole)}`} />}
        {totals.moreYear > 0 && (
          <p className="mt-3 text-[13px] leading-[1.8] text-white/65" data-testid="home-more" data-value={totals.moreYear}>
            ومعها لغاية <b className="num text-white">{money(totals.moreYear)}</b> بالسنة لو قبلت بدائل فيها فرق. ما حسبناها في الرقم.
          </p>
        )}
        {totals.ownUncounted && <p className="mt-2 text-[13px] leading-[1.8] text-white/50">بطاقاتك نقاط أو أميال والبنك ما ينشر قيمتها بالريال، فحسبنا الفرق كأنها ما ترجّع ريالات.</p>}
      </section>

      {/* 2 — what to type first, for someone with nothing typed yet. 1 Jan 2027: once there is a step to take, the
          step comes straight under the figure it brings back, and what is still to type goes after it. */}
      {steps.length === 0 && (!page.hasSpend || active.length === 0) && (
        <section className="panel p-5" data-testid="home-start">
          <h2 className="text-[17px] font-extrabold text-ink">{nothingYet ? "ابدأ من هنا" : "كمّل أرقامك"}</h2>
          <div className="mt-2 divide-y divide-ink/[0.07]">
            {!page.hasSpend && (
              <Link to="/cards" className={row} data-testid="home-add-spend">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand-deep"><CreditCard className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px] font-extrabold text-ink">اكتب صرفك بالشهر</b>
                  <span className="text-[13px] text-ink-soft">منه نعرف أفضل بطاقة لك</span>
                </span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
              </Link>
            )}
            {active.length === 0 && (
              <Link to="/subscriptions" className={row} data-testid="home-add-subs">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand-deep"><Repeat className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px] font-extrabold text-ink">أضف التزاماتك</b>
                  <span className="text-[13px] text-ink-soft">جوال، نت، اشتراكات، نادي</span>
                </span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>
      )}

      {/* 3 — the steps, the biggest first */}
      {steps.length > 0 && (
        <section className="panel p-5" data-testid="home-steps">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[17px] font-extrabold text-ink">خطواتك الجاية</h2>
            <span className="text-[13px] font-bold text-ink-faint">الأكبر توفيراً أول</span>
          </div>
          <div className="mt-2 divide-y divide-ink/[0.07]">
            {steps.map((step) =>
              step.cards ? (
                // 29 Dec 2026: the cards' own pictures are the most real thing on the page, and they were 24 high.
                // 1 Jan 2027: each card is a row of its own, its picture with its name and its bank, so the step
                // says which cards without being opened; the figure a year stays beside the step's title.
                <Link key={step.key} to={step.to} className="focus-ring block rounded-[18px] py-3.5" data-testid="home-step" data-sure="1" data-value={step.year}>
                  <span className="flex items-start justify-between gap-3">
                    <b className="pt-1 text-[17px] font-extrabold leading-[1.5] text-ink">{step.title}</b>
                    <span className="shrink-0 text-end">
                      <b className="gain num ms-auto block whitespace-nowrap text-[20px] font-black">{money(step.year)}</b>
                      <span className="text-[13px] text-ink-faint">بالسنة</span>
                    </span>
                  </span>
                  <span className="mt-2.5 block space-y-3" data-testid="step-cards">
                    {step.cards.slice(0, 2).map((card) => (
                      <span key={card.slug} className="flex items-center gap-3.5" data-testid="step-card" data-slug={card.slug}>
                        <Pic card={card} className="h-[52px] shrink-0 !rounded-[8px] drop-shadow-[0_6px_10px_rgba(56,45,54,0.26)]" />
                        <span className="min-w-0 flex-1">
                          <b className="line-clamp-2 text-[15px] font-bold leading-[1.5] text-ink">{card.name}</b>
                          <span className="block text-[13px] text-ink-faint">{card.issuer}</span>
                        </span>
                      </span>
                    ))}
                  </span>
                  <span className="mt-3.5 flex items-center justify-between gap-3">
                    <span className="min-w-0 text-[13px] text-ink-soft">{step.line}</span>
                    <span className="flex shrink-0 items-center gap-1 text-[13px] font-bold text-brand-deep">
                      التفاصيل والبدائل <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              ) : (
              <Link key={step.key} to={step.to} className={row} data-testid="home-step" data-sure={step.sure ? "1" : "0"} data-value={step.year}>
                <span className="flex w-[58px] shrink-0 justify-center"><Mark sub={step.sub} className="h-11 w-11" /></span>
                <span className="min-w-0 flex-1">
                  <b className="line-clamp-2 text-[15px] font-extrabold leading-[1.5] text-ink">{step.title}</b>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-soft">
                    <span className="line-clamp-2 min-w-0">{step.line}</span>
                    {!step.sure && <span className="chip border border-ink/15 bg-white !px-2 !py-0 !text-[13px] text-ink-soft">فيها فرق</span>}
                  </span>
                </span>
                <span className="shrink-0 text-end">
                  <b className={cn("num block whitespace-nowrap text-[15px] font-black", step.sure ? "gain ms-auto" : "text-ink")}>{money(step.year)}</b>
                  <span className="text-[13px] text-ink-faint">بالسنة</span>
                </span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
              </Link>
              ),
            )}
          </div>
        </section>
      )}

      {/* What is still to type, after the steps he can already take. */}
      {steps.length > 0 && (!page.hasSpend || active.length === 0) && (
        <section className="panel p-5" data-testid="home-start">
          <h2 className="text-[17px] font-extrabold text-ink">{nothingYet ? "ابدأ من هنا" : "كمّل أرقامك"}</h2>
          <div className="mt-2 divide-y divide-ink/[0.07]">
            {!page.hasSpend && (
              <Link to="/cards" className={row} data-testid="home-add-spend">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand-deep"><CreditCard className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px] font-extrabold text-ink">اكتب صرفك بالشهر</b>
                  <span className="text-[13px] text-ink-soft">منه نعرف أفضل بطاقة لك</span>
                </span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
              </Link>
            )}
            {active.length === 0 && (
              <Link to="/subscriptions" className={row} data-testid="home-add-subs">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand-deep"><Repeat className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px] font-extrabold text-ink">أضف التزاماتك</b>
                  <span className="text-[13px] text-ink-soft">جوال، نت، اشتراكات، نادي</span>
                </span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        {/* 4 — at the till */}
        {page.hasSpend && best?.pay && (
          <section className="panel flex items-center gap-4 p-5" data-testid="home-pay">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px] bg-brand-soft text-brand-deep"><Store className="h-6 w-6" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px] font-extrabold text-ink">بتدفع الحين؟</h2>
              <p className="mt-0.5 text-[13px] leading-[1.8] text-ink-soft">اختر المكان، ونقول لك أي بطاقة ترجّع أكثر.</p>
            </div>
            <Link to="/cards#pay-here" className="btn-coral focus-ring min-h-[44px] shrink-0 !px-4" data-testid="home-pay-open">
              وين أدفع
            </Link>
          </section>
        )}

        {/* 5 — his own figures, each leading to where it is changed */}
        {!nothingYet && (
          <section className="panel p-5" data-testid="home-yours">
            <h2 className="text-[17px] font-extrabold text-ink">أرقامك</h2>
            <dl className="mt-1 divide-y divide-ink/[0.07] text-[15px]">
              {[
                { to: "/cards", label: "صرفك بالشهر", value: page.hasSpend ? money(page.spend.total) : null },
                { to: "/cards#my-cards", label: "بطاقاتك", value: page.cards.length > 0 ? (page.cards.length === 1 ? "بطاقة وحدة" : page.cards.length === 2 ? "بطاقتين" : `${page.cards.length} بطاقات`) : null },
                { to: "/subscriptions", label: "التزاماتك بالشهر", value: active.length > 0 ? money(monthly) : null },
              ].map((item) => (
                <Link key={item.label} to={item.to} className="focus-ring flex min-h-[48px] items-center justify-between gap-3 rounded-[14px]">
                  <dt className="text-ink-soft">{item.label}</dt>
                  <dd className="flex items-center gap-1.5">
                    {item.value ? <b className="num font-black text-ink">{item.value}</b> : <span className="chip bg-brand-soft !py-0.5 text-brand-deep">أضف</span>}
                    <ChevronLeft className="h-4 w-4 text-ink-faint" aria-hidden="true" />
                  </dd>
                </Link>
              ))}
            </dl>
          </section>
        )}
      </div>

      {/* 6 — what he already got back */}
      {gains.rows.length > 0 && (
        <section id="got-back" className="panel scroll-mt-24 p-5" data-testid="got-back">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[17px] font-extrabold text-ink">رجع لك</h2>
            <b className="num text-[17px] font-black text-ink" data-value={gains.year}><span className="gain inline-block">{money(gains.year)}</span> <span className="text-[13px] font-bold text-ink-faint">بالسنة</span></b>
          </div>
          <ul className="mt-2 divide-y divide-ink/[0.07]">
            {gains.rows.map((gain) => (
              <li key={gain.key} className="flex items-center justify-between gap-3 py-2.5" data-testid="gain">
                <div className="min-w-0">
                  <p className="text-[15px] font-bold leading-[1.6] text-ink">{gain.titleAr}</p>
                  <p className="text-[13px] text-ink-faint">
                    {gain.on ? fmtDate(gain.on) : ""}
                    {gain.kind === "cards" && (
                      <button type="button" onClick={undoCards} className="focus-ring ms-2 min-h-[44px] rounded-full font-bold text-brand-deep underline underline-offset-4" data-testid="gain-undo">
                        تراجع
                      </button>
                    )}
                  </p>
                </div>
                <b className="num shrink-0 text-[15px] font-black text-ink">{money(gain.year)}</b>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] leading-[1.8] text-ink-faint">تقدير من الأرقام يوم بدّلت. العائد والسعر الفعلي حسب شروط البنوك والشركات.</p>
        </section>
      )}
    </div>
  );
}
