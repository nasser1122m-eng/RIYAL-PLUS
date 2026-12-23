// 10 Dec 2026, later the same day, the owner's word: very simple. The kinds of commitment are tiles he taps
// (phone bill, gym, healthy meals, …); under them, how much we can save him, what has a saving and what has not.
// Adapted for ريال+ (10 Dec 2026, the owner's word «رتّبها»): one list. The payments that have a cheaper plan
// come first, biggest saving first, each said once; the rest are folded under them. The cheaper plans are looked
// up when the page opens, so there is no button to ask for them. We suggest; he does the change himself.
import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { useServerFn } from "@/app/shim/start";
import { AppWindow, ArrowLeft, ChevronDown, Cloud, Dumbbell, ExternalLink, Gamepad2, Home, MoreHorizontal, Music, Pencil, Salad, Smartphone, Sparkles, Truck, Tv, Wifi, MapPin } from "lucide-react";
import { toast } from "sonner";
import Explain from "@/app/components/Explain";
import PageHeader from "@/app/components/PageHeader";
import AlternativesDialog, { tipsFor } from "@/app/components/subscriptions/AlternativesDialog";
import ReviewDialog from "@/app/components/subscriptions/ReviewDialog";
import { COMMITMENT_KINDS } from "@/app/lib/our-engine";
import SubscriptionAddDialog from "@/app/components/subscriptions/SubscriptionAddDialog";
import SubscriptionEditDialog from "@/app/components/subscriptions/SubscriptionEditDialog";
import { base44 } from "@/app/api/base44Client";
import { daysUntil, fmtDate, money } from "@/app/lib/format";
import { useServerData } from "@/app/hooks/useServerData";
import { suggestSavings } from "@/app/lib/savings-fns";
import { getReviewQueue } from "@/app/lib/server-fns";
import { groupAlternatives, monthlyOf, savingsRows } from "@/app/lib/subscription-metrics";
import { cn } from "@/app/lib/utils";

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
  const [adding, setAdding] = useState(null); // the kind he tapped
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
  const savingTotal = opportunities.reduce((sum, row) => sum + Number(row.best.savings_per_year || 0), 0);
  const withPlan = new Set(opportunities.map((row) => row.sub.id));
  const renewalRank = (sub) => (sub.next_renewal && daysUntil(sub.next_renewal) >= 0 ? daysUntil(sub.next_renewal) : 9999);
  const rest = active.filter((sub) => !withPlan.has(sub.id)).sort((a, b) => monthlyOf(b) - monthlyOf(a));
  const closed = subs.filter((sub) => sub.status === "cancelled" || sub.status === "switched");
  const CYCLE = { monthly: "بالشهر", yearly: "بالسنة", weekly: "بالأسبوع" };
  const renewalText = (sub) => {
    if (!sub.next_renewal) return "";
    const days = daysUntil(sub.next_renewal);
    if (days < 0) return "";
    return days === 0 ? " · يتجدد اليوم" : ` · يتجدد ${fmtDate(sub.next_renewal)}`;
  };

  const KIND_ICON = { mobile: Smartphone, internet: Wifi, gym: Dumbbell, video: Tv, music: Music, delivery: Truck, meals: Salad, help: Home, cloud: Cloud, games: Gamepad2, apps: AppWindow, other: MoreHorizontal };
  const countOf = (kind) => active.filter((sub) => sub.picked_kind === kind).length;
  // The two sides of a saving, a year, as the engine worked it out; for a suggestion kept before the engine
  // said them, from what he pays and the saving.
  const paysYear = (sub, alt) => Math.round(Number(alt.pays_year) || monthlyOf(sub) * 12);
  const costsYear = (sub, alt) => Math.max(0, Math.round(alt.costs_year != null ? Number(alt.costs_year) : paysYear(sub, alt) - Number(alt.savings_per_year || 0)));
  /** Why a payment has no saving: we looked and found none, or we hold no prices for it. */
  const whyNot = (sub) => (sub.commit?.ref ? "ما لقينا لها أرخص" : "ما عندنا أسعارها بعد");

  /** A payment with nothing cheaper known: one quiet line. */
  const quietRow = (sub) => (
    <div key={sub.id} className="flex items-center gap-3 rounded-[20px] bg-white px-4 py-3 shadow-[0_6px_18px_rgba(56,45,54,0.05)]">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-bold text-ink">{sub.name}</p>
        <p className="mt-0.5 text-[11px] text-ink-faint">
          {sub.status === "switched" ? "بدّلتها" : sub.status === "cancelled" ? "وقّفتها" : `${CYCLE[sub.cycle] || "بالشهر"} · ${whyNot(sub)}`}
        </p>
        {sub.status !== "switched" && sub.status !== "cancelled" && tipsFor(sub).tips.length > 0 && (
          <button type="button" onClick={() => setCheaperFor(sub)} className="focus-ring -mb-1 inline-flex min-h-[44px] items-center text-[12px] font-bold text-brand-deep underline underline-offset-4" data-testid="more-ways">
            طرق ثانية توفّر فيها
          </button>
        )}
      </div>
      <span className="num shrink-0 text-[13.5px] font-black text-ink">{money(sub.amount, { decimals: 2 })}</span>
      <button type="button" onClick={() => setEditing(sub)} aria-label={`عدّل ${sub.name}`} className="focus-ring grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FFF4EC] text-ink-soft">
        <Pencil className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader title="الاشتراكات" subtitle="اختر التزاماتك، ونقول لك كم تقدر توفّر." />

      <section className="panel p-5" data-testid="kinds">
        <h2 className="text-[16px] font-extrabold text-ink">وش تدفع كل شهر؟</h2>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {COMMITMENT_KINDS.map((kind) => {
            const Icon = KIND_ICON[kind.id];
            const count = countOf(kind.id);
            return (
              <button
                key={kind.id}
                type="button"
                onClick={() => setAdding(kind)}
                className="focus-ring relative flex min-h-[86px] flex-col items-center justify-center gap-2 rounded-[20px] bg-[#FFF4EC] px-1.5 py-3 text-center transition-colors hover:bg-[#FFE9DC]"
                data-testid={`kind-${kind.id}`}
              >
                <Icon className="h-[22px] w-[22px] text-brand-deep" strokeWidth={2} />
                <span className="text-[11.5px] font-bold leading-[1.4] text-ink">{kind.label}</span>
                {count > 0 && (
                  <span className="num absolute end-2 top-2 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[10.5px] font-black text-white">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {queue.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[30px] border-2 border-[#ffd0c2] bg-[#FFF4EC] p-5">
          <div className="min-w-0">
            <p className="text-[13px] font-extrabold text-[#B8381C]">
              {queue.length} {queue.length === 1 ? "دفعة تحتاج" : "دفعات تحتاج"} تأكيدك
            </p>
            <p className="mt-1 max-w-[56ch] text-[12px] leading-[1.8] text-ink-soft">جاوب سؤال أو سؤالين، ونشوف لها أرخص.</p>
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

      {active.length > 0 && (
        <section className="relative overflow-hidden rounded-[30px] bg-brand px-7 py-6 text-white shadow-[0_20px_50px_rgba(243,107,79,0.3)]" data-testid="subs-hero">
          <div aria-hidden="true" className="pointer-events-none absolute -left-10 -top-16 h-44 w-44 rounded-full bg-[#FFD98A]/40 blur-3xl" />
          {opportunities.length > 0 ? (
            <>
              <p className="relative flex items-center gap-1.5 text-[11px] font-extrabold text-white/85">
                <Sparkles className="h-3.5 w-3.5" /> تقدر توفّر بالسنة تقريباً
              </p>
              <p className="num relative mt-1.5 text-[44px] font-black leading-[1.1]" data-testid="subs-saving">{money(savingTotal)}</p>
              <p className="relative mt-1 text-[12.5px] text-white/85">
                من {opportunities.length} {opportunities.length === 1 ? "دفعة" : "دفعات"} لها باقة أرخص، لو أخذت اقتراحنا في كل وحدة.
              </p>
            </>
          ) : (
            <>
              <p className="relative text-[11px] font-extrabold text-white/85">دفعاتك المتكررة</p>
              <p className="relative mt-1.5 text-[20px] font-black leading-[1.4]">ما لقينا باقة أرخص لدفعاتك من الأسعار اللي عندنا.</p>
            </>
          )}
          <p className="relative mt-3 text-[12px] font-bold text-white/90">
            تدفع الحين <span className="num">{money(monthlyCost)}</span> بالشهر على {active.length} {active.length === 1 ? "دفعة" : "دفعات"}.
          </p>
        </section>
      )}

      {opportunities.length > 0 && (
        <section className="space-y-3" data-testid="subs-cheaper">
          <h2 className="px-1 text-[19px] font-extrabold text-ink">
            فيها توفير <span className="num text-ink-faint">({opportunities.length})</span>
          </h2>
          {opportunities.map(({ sub, best }) => (
            <article key={sub.id} className="panel p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-[16px] font-black text-ink">{sub.name}</h3>
                  <p className="mt-0.5 text-[11.5px] text-ink-faint">
                    تدفع <span className="num font-bold text-ink-soft">{money(sub.amount, { decimals: 2 })}</span> {CYCLE[sub.cycle] || "بالشهر"}
                    {renewalText(sub)}
                  </p>
                </div>
                <button type="button" onClick={() => setEditing(sub)} aria-label={`عدّل ${sub.name}`} className="focus-ring grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FFF4EC] text-ink-soft">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-3 rounded-[20px] bg-[#FFF4EC] px-4 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="flex min-w-0 items-start gap-1.5 text-[13.5px] font-bold leading-[1.6] text-brand-deep">
                    <ArrowLeft className="mt-1 h-3.5 w-3.5 shrink-0" />
                    <span>{best.name}</span>
                  </p>
                  <span className="num shrink-0 text-[13px] font-black text-ink" data-testid="alt-price">
                    {Number(best.price) > 0 ? `${best.from_price ? "من " : ""}${money(best.price, { decimals: 2 })}` : "بدون دفع إضافي"}
                  </span>
                </div>
                {best.tier_label && (
                  <p className="mt-2" data-testid="tier">
                    <span className={`chip ${best.tier === "close" ? "border border-ink/15 bg-white text-ink-soft" : "bg-brand-soft text-brand-deep"}`}>{best.tier_label}</span>
                  </p>
                )}
                {/* What differs from his own plan stays in sight: a saving is not shown without it. */}
                {best.differs && (
                  <p className="mt-1.5 text-[11.5px] font-bold leading-[1.8] text-ink" data-testid="differs">
                    الفرق: {best.differs}.
                  </p>
                )}
                <p className="mt-2">
                  <span className="chip bg-[#FFE9B8] text-[#8A5A00]" data-testid="saves" data-value={Math.round(Number(best.savings_per_year) || 0)}>
                    {best.from_price ? "توفّر لغاية" : "توفّر"} <span className="num">{money(best.savings_per_year)}</span> بالسنة
                  </span>
                </p>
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
                  <button type="button" onClick={() => setCheaperFor(sub)} className="focus-ring inline-flex min-h-[44px] items-center text-[12.5px] font-bold text-ink-soft underline underline-offset-4" data-testid="how">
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
          ))}
        </section>
      )}

      {rest.length > 0 && (
        <section className="space-y-2" data-testid="subs-rest">
          <h2 className="px-1 text-[19px] font-extrabold text-ink">
            ما فيها توفير <span className="num text-ink-faint">({rest.length})</span>
          </h2>
          {rest.map(quietRow)}
        </section>
      )}

      {closed.length > 0 && (
        <details className="panel group p-5" data-testid="subs-closed">
          <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-3 rounded-full text-[14px] font-extrabold text-ink [&::-webkit-details-marker]:hidden">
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
            <p className="text-[11.5px] leading-[1.9] text-ink-faint">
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
      <SubscriptionAddDialog kind={adding} onClose={() => setAdding(null)} onSaved={refresh} />
      <SubscriptionEditDialog
        subscription={editing}
        open={Boolean(editing)}
        onOpenChange={(value) => !value && setEditing(null)}
        onSaved={refresh}
      />
    </div>
  );
}