// 10 Dec 2026, later the same day, the owner's word: very simple. The kinds of commitment are tiles he taps
// (phone bill, gym, healthy meals, …); under them, how much we can save him, what has a saving and what has not.
// Adapted for ريال+ (10 Dec 2026, the owner's word «رتّبها»): one list. The payments that have a cheaper plan
// come first, biggest saving first, each said once; the rest are folded under them. The cheaper plans are looked
// up when the page opens, so there is no button to ask for them. We suggest; he does the change himself.
// 24 Dec 2026, the owner's word with a picture of the idea: the month's calendar, each commitment on the day it
// is paid; over it two figures, what he pays a month and, to its right, what he can save; tapping them takes him
// down to all his commitments, where he lowers them and sees the cheaper plan. The tiles he adds from move under
// the list once he has commitments, and stay first while he has none.
import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { useServerFn } from "@/app/shim/start";
import { ArrowDown, ArrowLeft, ChevronDown, ExternalLink, Lock, MapPin, Pencil, Plus, Scale } from "lucide-react";
import { toast } from "sonner";
import Explain from "@/app/components/Explain";
import PageHeader from "@/app/components/PageHeader";
import AlternativesDialog, { tipsFor } from "@/app/components/subscriptions/AlternativesDialog";
import Mark from "@/app/components/subscriptions/Mark";
import NewCommitmentDialog from "@/app/components/subscriptions/NewCommitmentDialog";
import PayCalendar from "@/app/components/subscriptions/PayCalendar";
import ReviewDialog from "@/app/components/subscriptions/ReviewDialog";
import { COMMITMENT_KINDS } from "@/app/lib/our-engine";
import SubscriptionAddDialog from "@/app/components/subscriptions/SubscriptionAddDialog";
import SubscriptionEditDialog from "@/app/components/subscriptions/SubscriptionEditDialog";
import { base44 } from "@/app/api/base44Client";
import { fmtDate, money } from "@/app/lib/format";
import { KIND_ICON } from "@/app/lib/kind-icons";
import { NEW_KINDS } from "@/lib/new-commitment";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { useServerData } from "@/app/hooks/useServerData";
import { suggestSavings } from "@/app/lib/savings-fns";
import { getReviewQueue } from "@/app/lib/server-fns";
import { groupAlternatives, monthlyOf, savingsRows, savingsSplit } from "@/app/lib/subscription-metrics";
import { askUpgrade, useTier } from "@/app/lib/tier";
import { cn } from "@/app/lib/utils";
import { daysBetween, nextPayDate, todayIso } from "@/lib/pay-days";
import { cyclePer } from "@/lib/cycle";

/** Scroll to a part of the page: gently, unless his device asks for less motion. */
const goTo = (id) => {
  const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
};

export const Route = createFileRoute("/_authed/subscriptions")({
  ssr: false,
  head: () => ({ meta: [{ title: "الاشتراكات · ريال+" }] }),
  component: SubscriptionsPage,
});

function SubscriptionsPage() {
  const [subs, setSubs] = useState([]);
  const [alternatives, setAlternatives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cheaperFor, setCheaperFor] = useState(null);
  const [editing, setEditing] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [adding, setAdding] = useState(null); // the kind he tapped, for a commitment he pays now
  const [planning, setPlanning] = useState(null); // the kind he tapped, for one he means to take on
  const [picker, setPicker] = useState(null); // "have" | "plan": which of the two buttons opened the kinds
  // The free version or the full one (lib/tier.js).
  const { full } = useTier();
  const [flash, setFlash] = useState(null); // the commitment he came down to from the calendar
  const flashTimer = useRef(null);
  const today = todayIso();
  const find = useServerFn(suggestSavings);
  const review = useServerData(getReviewQueue, {});
  const queue = review.data?.items ?? [];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [page, altPage] = await Promise.all([
        base44.entities.Subscription.list({ sort: "-created_date", limit: 100 }),
        base44.entities.Alternative.list({ limit: 300 }),
      ]);
      setSubs(page?.items ?? []);
      setAlternatives(altPage?.items ?? []);
    } catch (error) {
      toast.error("تعذّر تحميل الاشتراكات", { description: error?.message });
    } finally {
      setLoading(false);
    }
  }, []);

  // The cheaper plans are looked up as the page opens: the catalogue is on the device, so it costs nothing.
  const refresh = useCallback(async () => {
    try {
      await find();
    } catch {
      // the list still shows; what was found before stays
    }
    await load();
  }, [find, load]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const update = async (sub, patch, message) => {
    try {
      await base44.entities.Subscription.update(sub.id, patch);
      toast.success(message);
      await load();
    } catch (error) {
      toast.error("تعذّر التحديث", { description: error?.message });
    }
  };

  const active = subs.filter((sub) => sub.status === "active" || sub.status === "snoozed");
  const monthlyCost = active.reduce((sum, sub) => sum + monthlyOf(sub), 0);
  const bySub = groupAlternatives(alternatives);
  const opportunities = savingsRows(active, bySub);
  // 29 Dec 2026: the figure at the top counted only the plans that leave him what he has, and the rest were a
  // second figure under it. 2 Jan 2027, the owner, with a picture of this page reading «تقدر توفّر 0 ر.س» over
  // three plans that save 3,127 a year: «the amount that he can save at the top is 0 and if you look bellow there
  // so many potesnial in saving, fix it». The figure at the top is everything he can save from his commitments,
  // worded «لغاية» where part of it asks him to accept a difference, with the part that asks nothing said under it.
  const sureRows = opportunities.filter((row) => row.sure);
  const tradeRows = opportunities.filter((row) => !row.sure);
  const split = savingsSplit(opportunities);
  const savingTotal = split.sure;
  const moreTotal = split.more;
  const wholeTotal = Math.round(split.sure) + Math.round(split.more);
  const withPlan = new Set(opportunities.map((row) => row.sub.id));
  const rest = active.filter((sub) => !withPlan.has(sub.id)).sort((a, b) => monthlyOf(b) - monthlyOf(a));
  const closed = subs.filter((sub) => sub.status === "cancelled" || sub.status === "switched");
  // The next time it is paid, worked out from the day he gave: it stays right after that day has passed.
  const renewalText = (sub) => {
    const next = nextPayDate(sub, today);
    if (!next) return "";
    return daysBetween(today, next) === 0 ? " · ينسحب اليوم" : ` · ينسحب ${fmtDate(next)}`;
  };

  /** From the calendar to a commitment in the list under it, marked for a moment so he sees which. */
  const openSub = (sub) => {
    setFlash(sub.id);
    goTo(`sub-${sub.id}`);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 2200);
  };
  // «الرئيسية» leads to one commitment by its address (#sub-…): once the list is drawn it is brought into view.
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || loading || subs.length === 0) return;
    jumped.current = true;
    const target = subs.find((sub) => `#sub-${sub.id}` === window.location.hash);
    if (target) window.setTimeout(() => openSub(target), 60);
  });
  const setDay = (sub, date) => update(sub, { next_renewal: date }, `حطّينا ${sub.name} على يوم ${fmtDate(date)}`);

  const countOf = (kind) => active.filter((sub) => sub.picked_kind === kind).length;
  // The two sides of a saving, a year, as the engine worked it out; for a suggestion kept before the engine
  // said them, from what he pays and the saving.
  const paysYear = (sub, alt) => Math.round(Number(alt.pays_year) || monthlyOf(sub) * 12);
  const costsYear = (sub, alt) => Math.max(0, Math.round(alt.costs_year != null ? Number(alt.costs_year) : paysYear(sub, alt) - Number(alt.savings_per_year || 0)));
  /** Why a payment has no saving: we looked and found none, or we hold no prices for it. */
  const whyNot = (sub) => (sub.commit?.ref ? "ما لقينا لها أرخص" : "ما عندنا أسعارها بعد");

  /** A payment with nothing cheaper known: one quiet line. */
  const quietRow = (sub) => (
    <div key={sub.id} id={`sub-${sub.id}`} className={cn("flex scroll-mt-24 items-center gap-3 rounded-[20px] bg-white px-4 py-3 shadow-[0_6px_18px_rgba(56,45,54,0.05)] transition-shadow", flash === sub.id && "ring-2 ring-brand")} data-flash={flash === sub.id ? "1" : undefined}>
      <Mark sub={sub} quiet={sub.status === "switched" || sub.status === "cancelled"} className="h-10 w-10" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[15px] leading-[1.5] font-bold text-ink">{sub.name}</p>
        <p className="mt-0.5 text-[13px] text-ink-faint">
          {sub.status === "switched" ? "بدّلتها" : sub.status === "cancelled" ? "وقّفتها" : `${cyclePer(sub)} · ${whyNot(sub)}${renewalText(sub)}`}
        </p>
        {sub.status !== "switched" && sub.status !== "cancelled" && tipsFor(sub).tips.length > 0 && (
          // The ways to save are the full version's (21:44, the owner: «the saving is still hidden»).
          <button type="button" onClick={() => (full ? setCheaperFor(sub) : askUpgrade("subs"))} className="focus-ring -mb-1 inline-flex min-h-[44px] items-center gap-1 text-[13px] font-bold text-brand-deep underline underline-offset-4" data-testid="more-ways">
            {!full && <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />}
            طرق ثانية توفّر فيها
          </button>
        )}
      </div>
      <span className="num shrink-0 text-[15px] font-black text-ink">{money(sub.amount, { decimals: 2 })}</span>
      <button type="button" onClick={() => setEditing(sub)} aria-label={`عدّل ${sub.name}`} className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#FFF4EC] text-ink-soft">
        <Pencil className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  // 29 Dec 2026, the owner: the calendar on top, and under it two buttons: «زر يضيف التزاماته الحالية، و زر اذا
  // يبي يسوي التزام جديد بحياته و يقارن قبلها», and he asked how to make the difference between the two plain.
  // Each says its time in its name (now, or about to), carries one line of what pressing it does, and has its own
  // colour and picture. Both open the same sheet of kinds; what follows differs.
  const addBar = (
    <section id="add-commitment" className="scroll-mt-24" data-testid="add-bar">
      {active.length === 0 && <h2 className="mb-3 px-1 text-[17px] font-extrabold text-ink">من وين تبدأ؟</h2>}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setPicker("have")} className="focus-ring flex min-h-[104px] flex-col items-start justify-center gap-1.5 rounded-[24px] bg-brand px-4 py-3.5 text-start text-on-brand shadow-[0_10px_22px_rgba(243,107,79,0.28)]" data-testid="add-have">
          <span className="flex items-center gap-1.5 text-[17px] font-extrabold">
            <Plus className="h-[18px] w-[18px] shrink-0" strokeWidth={2.6} aria-hidden="true" /> أدفعه الحين
          </span>
          <span className="text-[13px] font-semibold leading-[1.6]">أضف التزام عندك، ونشوف لك أرخص منه</span>
        </button>
        <button type="button" onClick={() => setPicker("plan")} className="focus-ring flex min-h-[104px] flex-col items-start justify-center gap-1.5 rounded-[24px] border border-ink/10 bg-white px-4 py-3.5 text-start text-ink shadow-[0_6px_18px_rgba(56,45,54,0.05)]" data-testid="add-plan">
          <span className="flex items-center gap-1.5 text-[17px] font-extrabold">
            <Scale className="h-[18px] w-[18px] shrink-0 text-brand-deep" strokeWidth={2.2} aria-hidden="true" /> ناوي أشترك
          </span>
          <span className="text-[13px] font-semibold leading-[1.6] text-ink-soft">قبل ما تلتزم: قارن واختر الأرخص</span>
        </button>
      </div>
    </section>
  );
  const pickerKinds = picker === "plan" ? COMMITMENT_KINDS.filter((kind) => NEW_KINDS.includes(kind.id)) : COMMITMENT_KINDS;
  const pickKind = (kind) => {
    const open = picker === "plan" ? setPlanning : setAdding;
    setPicker(null);
    open(kind);
  };
  const kindSheet = (
    <Dialog open={Boolean(picker)} onOpenChange={(value) => !value && setPicker(null)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[440px]" data-testid="kinds" data-mode={picker ?? ""}>
        <DialogHeader>
          <DialogTitle className="text-[20px] font-extrabold tracking-tight">{picker === "plan" ? "وش ناوي تشترك فيه؟" : "وش الالتزام اللي تدفعه؟"}</DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">{picker === "plan" ? "اختر النوع، ونرتّب لك الباقات المنشورة من الأرخص." : "اختر نوعه ثم باقتك، ونشوف لك إذا فيه أرخص."}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-2">
          {pickerKinds.map((kind) => {
            const Icon = KIND_ICON[kind.id];
            const count = picker === "have" ? countOf(kind.id) : 0;
            return (
              <button
                key={kind.id}
                type="button"
                onClick={() => pickKind(kind)}
                className="focus-ring relative flex min-h-[86px] flex-col items-center justify-center gap-2 rounded-[20px] bg-[#FFF4EC] px-1.5 py-3 text-center transition-colors hover:bg-[#FFE9DC]"
                data-testid={`kind-${kind.id}`}
              >
                <Icon className="h-[22px] w-[22px] text-brand-deep" strokeWidth={2} />
                <span className="text-[13px] font-bold leading-[1.4] text-ink">{kind.label}</span>
                {count > 0 && (
                  <span className="num absolute end-2 top-2 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[13px] font-black text-on-brand">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );

  /**
   * The same payment in the free version (1 Jan 2027, 21:44, the owner: «the saving is still hidden they only see
   * how much they can save»): what he pays and how much a cheaper plan would save, with the plan itself locked.
   */
  const lockedOffer = ({ sub, best }) => (
    <article key={sub.id} id={`sub-${sub.id}`} className={cn("panel scroll-mt-24 p-5 transition-shadow", flash === sub.id && "ring-2 ring-brand")} data-flash={flash === sub.id ? "1" : undefined} data-testid="locked-offer">
      <div className="flex items-start gap-3">
        <Mark sub={sub} className="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-[17px] leading-[1.45] font-black text-ink">{sub.name}</h3>
          <p className="mt-0.5 text-[13px] text-ink-faint">
            تدفع <span className="num font-bold text-ink-soft">{money(sub.amount, { decimals: 2 })}</span> {cyclePer(sub)}
            {renewalText(sub)}
          </p>
        </div>
        <button type="button" onClick={() => setEditing(sub)} aria-label={`عدّل ${sub.name}`} className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#FFF4EC] text-ink-soft">
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-ink/[0.08] pt-3.5">
        <p className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
          <Lock className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden="true" /> بديل أرخص
        </p>
        <span className="chip bg-[#FFE9B8] text-[#8A5A00]" data-testid="saves" data-value={Math.round(Number(best.savings_per_year) || 0)}>
          {best.from_price ? "توفّر لغاية" : "توفّر"} <span className="num">{money(best.savings_per_year)}</span> بالسنة
        </span>
      </div>
      <p className="mt-1.5 text-[13px] leading-[1.8] text-ink-soft">اسم البديل وسعره ورابطه في النسخة الكاملة.</p>
      <button type="button" onClick={() => askUpgrade("subs")} className="btn-soft focus-ring mt-3 min-h-[44px] w-full gap-2" data-testid="unlock-sub">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" /> افتح البديل
      </button>
    </article>
  );

  /** A payment with a cheaper plan: what he pays, the plan the page leads with, its links and its explanation. */
  const offer = ({ sub, best, more }) => (
    <article key={sub.id} id={`sub-${sub.id}`} className={cn("panel scroll-mt-24 p-5 transition-shadow", flash === sub.id && "ring-2 ring-brand")} data-flash={flash === sub.id ? "1" : undefined}>
      <div className="flex items-start gap-3">
        <Mark sub={sub} className="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-[17px] leading-[1.45] font-black text-ink">{sub.name}</h3>
          <p className="mt-0.5 text-[13px] text-ink-faint">
            تدفع <span className="num font-bold text-ink-soft">{money(sub.amount, { decimals: 2 })}</span> {cyclePer(sub)}
            {renewalText(sub)}
          </p>
        </div>
        <button type="button" onClick={() => setEditing(sub)} aria-label={`عدّل ${sub.name}`} className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#FFF4EC] text-ink-soft">
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 29 Dec 2026: one layer less. The suggestion was a cream box inside the white panel, with chips inside it;
          now a line parts it from what he pays. */}
      <div className="mt-3.5 border-t border-ink/[0.08] pt-3.5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-start gap-1.5 text-[15px] font-bold leading-[1.6] text-ink">
            <ArrowLeft className="mt-1 h-3.5 w-3.5 shrink-0" />
            <span>{best.name}</span>
          </p>
          <span className="num shrink-0 text-[15px] font-black text-ink" data-testid="alt-price">
            {Number(best.price) > 0 ? `${best.from_price ? "من " : ""}${money(best.price, { decimals: 2 })}` : "بدون دفع إضافي"}
          </span>
        </div>
        {best.tier_label && (
          <p className="mt-2" data-testid="tier">
            <span className={`chip ${best.tier === "close" || best.tier === "less" ? "border border-ink/15 bg-white text-ink-soft" : "bg-ink/[0.07] text-ink"}`}>{best.tier_label}</span>
          </p>
        )}
        {/* What differs from his own plan stays in sight: a saving is not shown without it. */}
        {best.differs && (
          <p className="mt-1.5 text-[13px] font-bold leading-[1.8] text-ink" data-testid="differs">
            الفرق: {best.differs}.
          </p>
        )}
        <p className="mt-2">
          <span className="chip bg-[#FFE9B8] text-[#8A5A00]" data-testid="saves" data-value={Math.round(Number(best.savings_per_year) || 0)}>
            {best.from_price ? "توفّر لغاية" : "توفّر"} <span className="num">{money(best.savings_per_year)}</span> بالسنة
          </span>
        </p>
        {more > 0 && (
          <p className="mt-1.5 text-[13px] leading-[1.8] text-ink-soft" data-testid="more-saving">
            فيه بديل يوفّر لغاية <span className="num font-bold text-ink">{money(more)}</span> زيادة بالسنة لو قبلت فرق. تلقاه في «البدائل وخطوات التبديل».
          </p>
        )}
      </div>

      {/* 23 Dec 2026, the owner: «فيه روابط مباشرة يطلعها مع شرح، والشرح يكون مخفي بزر». The direct links
          first (the company's own page for the offer; for a gym, its nearest branch too), then the
          explanation folded under its button, then the way to the other suggestions and the steps. */}
      <div className={cn("mt-3 grid gap-2", best.maps_url && /^https:\/\//.test(best.source || "") ? "grid-cols-2" : "grid-cols-1")}>
        {/^https:\/\//.test(best.source || "") && (
          <a href={best.source} target="_blank" rel="noreferrer" className="btn-coral focus-ring min-h-[44px] gap-1.5 whitespace-nowrap !px-3" data-testid="offer-link">
            {best.maps_url ? "صفحة العرض" : "افتح صفحة العرض"} <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        )}
        {best.maps_url && (
          <a href={best.maps_url} target="_blank" rel="noreferrer" data-testid="maps" className="btn-soft focus-ring min-h-[44px] gap-1.5 whitespace-nowrap !px-3">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            أقرب فرع لك
          </a>
        )}
      </div>
      <Explain
        className="mt-1"
        beside={
          <button type="button" onClick={() => setCheaperFor(sub)} className="focus-ring inline-flex min-h-[44px] items-center text-[13px] font-bold text-ink-soft underline underline-offset-4" data-testid="how">
            البدائل وخطوات التبديل
          </button>
        }
      >
        {best.reason && <p data-testid="reason">{best.reason}</p>}
        <p data-testid="saving-sum" data-pays={paysYear(sub, best)} data-costs={costsYear(sub, best)}>
          <span className="font-bold text-ink">كيف حسبنا التوفير:</span> تدفع الحين <span className="num">{money(paysYear(sub, best))}</span> بالسنة، والاقتراح يكلّف{" "}
          <span className="num">{money(costsYear(sub, best))}</span>. الفرق <span className="num font-bold text-ink">{money(best.savings_per_year)}</span> بالسنة.
        </p>
        {best.read_on && <p>قرأنا السعر من صفحة الشركة {fmtDate(best.read_on, { year: "numeric" })}. تأكد منه عندهم قبل ما تبدّل: الأسعار تتغير.</p>}
      </Explain>
    </article>
  );

  return (
    <div className="space-y-5">
      <PageHeader title="الاشتراكات" subtitle="التزاماتك على أيامها، وكم تقدر توفّر منها." />

      {/* 29 Dec 2026, the owner, with a picture of this panel: «هذي ابيك تحطها فوق التقويم». The two figures lead. */}
      {active.length > 0 && (
        <section className="rp-figure rp-figure-light" data-testid="subs-hero">
          {/* Right to left: the first of the two sits on the right. What he can save is there, beside what he pays. */}
          <div className="grid grid-cols-2">
            <button type="button" onClick={() => goTo("commitments")} className="focus-ring rounded-ss-[30px] px-3 pb-3 pt-5 text-center" data-testid="hero-saving">
              <span className="block text-[13px] font-bold text-ink-soft">{opportunities.length === 0 ? "تقدر توفّر" : moreTotal > 0 ? "تقدر توفّر لغاية" : "تقدر توفّر بالسنة"}</span>
              {opportunities.length > 0 ? (
                <span className="num mt-1 block whitespace-nowrap text-[27px] font-black leading-[1.2] gain mx-auto sm:text-[34px]" data-testid="subs-saving" data-value={wholeTotal} data-sure={Math.round(savingTotal)} data-more={Math.round(moreTotal)}>
                  {money(wholeTotal)}
                </span>
              ) : (
                <span className="mt-1.5 block text-[15px] font-extrabold leading-[1.6] text-ink" data-testid="subs-no-saving">
                  ما لقينا باقة أرخص
                </span>
              )}
              {/* Under it, in a few words: all of it asks nothing of him, or how much of it does, or none of it. */}
              <span className="mt-1 block text-[13px] leading-[1.7] text-ink-soft" data-testid="subs-saving-note">
                {opportunities.length === 0 ? (
                  "من الأسعار اللي عندنا"
                ) : moreTotal <= 0 ? (
                  `من ${sureRows.length === 1 ? "دفعة وحدة" : sureRows.length === 2 ? "دفعتين" : `${sureRows.length} دفعات`}، وما يتغير عليك شي`
                ) : savingTotal > 0 ? (
                  <>
                    بالسنة، منها <b className="num text-ink">{money(savingTotal)}</b> بدون ما تتنازل عن شي
                  </>
                ) : (
                  "بالسنة، ببدائل فيها فرق"
                )}
              </span>
            </button>
            <button type="button" onClick={() => goTo("commitments")} className="focus-ring rounded-se-[30px] border-s border-ink/[0.08] px-3 pb-3 pt-5 text-center" data-testid="hero-monthly">
              <span className="block text-[13px] font-bold text-ink-soft">التزاماتك بالشهر</span>
              <span className="num mt-1 block whitespace-nowrap text-[27px] font-black leading-[1.2] text-ink sm:text-[34px]" data-testid="subs-monthly" data-value={Math.round(monthlyCost * 100) / 100}>
                {money(monthlyCost)}
              </span>
              <span className="mt-1 block text-[13px] leading-[1.7] text-ink-soft">
                على {active.length} {active.length === 1 ? "دفعة" : "دفعات"}
              </span>
            </button>
          </div>
          <button type="button" onClick={() => goTo("commitments")} className="focus-ring flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-b-[30px] border-t border-ink/[0.08] text-[13px] font-bold text-brand-deep" data-testid="hero-down">
            شوف التزاماتك وبدائلها الأرخص <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* 29 Dec 2026, the owner: «التقويم ابيه فوق و تحته فيه زرين». The calendar leads whenever he has a commitment,
          dated or not (until then it led only once one was dated, 25 Dec); the two buttons sit right under it. While
          the list is still being read they wait: they would jump from here to under the calendar. */}
      {active.length > 0 ? <PayCalendar subs={active} today={today} onOpen={openSub} onSetDay={setDay} onEdit={setEditing} between={addBar} /> : !loading && addBar}

      {queue.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[30px] border-2 border-[#ffd0c2] bg-[#FFF4EC] p-5">
          <div className="min-w-0">
            <p className="text-[15px] font-extrabold text-[#B8381C]">
              {queue.length} {queue.length === 1 ? "دفعة تحتاج" : "دفعات تحتاج"} تأكيدك
            </p>
            <p className="mt-1 max-w-[56ch] text-[13px] leading-[1.8] text-ink-soft">جاوب سؤال أو سؤالين، ونشوف لها أرخص.</p>
          </div>
          <button type="button" onClick={() => setReviewOpen(true)} className="btn-coral focus-ring shrink-0">
            جاوب
          </button>
        </section>
      )}

      {loading && subs.length === 0 && (
        <div className="space-y-4">
          <div className="h-[170px] animate-pulse rounded-[30px] bg-white/70" />
          <div className="h-[150px] animate-pulse rounded-[30px] bg-white/70" />
        </div>
      )}

      <span id="commitments" className="block scroll-mt-24" aria-hidden="true" />

      {sureRows.length > 0 && (
        <section className="space-y-3" data-testid="subs-cheaper">
          <h2 className="px-1 text-[20px] font-extrabold text-ink">
            فيها توفير وما يتغير عليك شي <span className="num text-ink-faint">({sureRows.length})</span>
          </h2>
          {sureRows.map(full ? offer : lockedOffer)}
        </section>
      )}

      {/* 29 Dec 2026, the owner: a saving that costs him something of what he has is shown apart from the ones that
          cost him nothing, and is not counted in the figure at the top. */}
      {tradeRows.length > 0 && (
        <section className="space-y-3" data-testid="subs-trade">
          <div className="px-1">
            <h2 className="text-[20px] font-extrabold text-ink">
              فيها توفير لو قبلت فرق <span className="num text-ink-faint">({tradeRows.length})</span>
            </h2>
            <p className="mt-1 text-[13px] leading-[1.8] text-ink-soft">{full ? "باقة أصغر أو خدمة ثانية، والفرق مكتوب عند كل وحدة. توفيرها داخل الرقم اللي فوق." : "باقة أصغر أو خدمة ثانية. توفيرها داخل الرقم اللي فوق."}</p>
          </div>
          {tradeRows.map(full ? offer : lockedOffer)}
        </section>
      )}

      {rest.length > 0 && (
        <section className="space-y-2" data-testid="subs-rest">
          <h2 className="px-1 text-[20px] font-extrabold text-ink">
            ما فيها توفير <span className="num text-ink-faint">({rest.length})</span>
          </h2>
          {rest.map(quietRow)}
        </section>
      )}

      {closed.length > 0 && (
        <details className="panel group p-5" data-testid="subs-closed">
          <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-3 rounded-full text-[15px] font-extrabold text-ink [&::-webkit-details-marker]:hidden">
            <span>
              <span className="num">{closed.length}</span> بدّلتها أو وقّفتها
            </span>
            <ChevronDown className="h-4 w-4 text-ink-faint transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 space-y-2">{closed.map(quietRow)}</div>
        </details>
      )}

      {!loading && (
        <div className="space-y-3 px-1">
          {subs.length > 0 && (
            <p className="text-[13px] leading-[1.9] text-ink-faint">
              أرقام تقديرية من أسعار الشركات المنشورة يوم قرأناها، والسعر والشروط الفعلية عند الشركة. نقترح بس، والتبديل تسويه أنت.
            </p>
          )}
        </div>
      )}

      <ReviewDialog
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        items={queue}
        bills={review.data?.bills}
        onDone={() => {
          review.reload();
          load();
        }}
      />
      <AlternativesDialog
        subscription={cheaperFor}
        open={Boolean(cheaperFor)}
        onOpenChange={(value) => !value && setCheaperFor(null)}
        onSwitched={refresh}
      />
      {kindSheet}
      <SubscriptionAddDialog kind={adding} onClose={() => setAdding(null)} onSaved={refresh} />
      <NewCommitmentDialog kind={planning} onClose={() => setPlanning(null)} onSaved={refresh} />
      <SubscriptionEditDialog
        subscription={editing}
        open={Boolean(editing)}
        onOpenChange={(value) => !value && setEditing(null)}
        onSaved={refresh}
      />
    </div>
  );
}