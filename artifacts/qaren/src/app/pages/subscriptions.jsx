// Adapted for ريال+: wording only (a statement is uploaded and read on the device; no bank is linked).
import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { useServerFn } from "@/app/shim/start";
import { Loader2, Plus, Repeat, ScanSearch } from "lucide-react";
import { toast } from "sonner";
import EmptyState from "@/app/components/EmptyState";
import PageHeader from "@/app/components/PageHeader";
import AlternativesDialog from "@/app/components/subscriptions/AlternativesDialog";
import ReviewDialog from "@/app/components/subscriptions/ReviewDialog";
import SubscriptionAddDialog from "@/app/components/subscriptions/SubscriptionAddDialog";
import SubscriptionEditDialog from "@/app/components/subscriptions/SubscriptionEditDialog";
import SubscriptionRow from "@/app/components/subscriptions/SubscriptionRow";
import SavingsOpportunities from "@/app/components/subscriptions/SavingsOpportunities";
import SubscriptionBreakdown from "@/app/components/subscriptions/SubscriptionBreakdown";
import SubscriptionSummary from "@/app/components/subscriptions/SubscriptionSummary";
import { base44 } from "@/app/api/base44Client";
import { daysUntil, money } from "@/app/lib/format";
import { useServerData } from "@/app/hooks/useServerData";
import { suggestSavings } from "@/app/lib/savings-fns";
import { detectSubscriptions, getReviewQueue } from "@/app/lib/server-fns";
import { bestFor, categoryRows, groupAlternatives, isFlagged, monthlyOf, savingsRows } from "@/app/lib/subscription-metrics";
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
  const [scanning, setScanning] = useState(false);
  const [finding, setFinding] = useState(false);
  const [filter, setFilter] = useState("active");
  const [cheaperFor, setCheaperFor] = useState(null);
  const [editing, setEditing] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const scan = useServerFn(detectSubscriptions);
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

  useEffect(() => {
    load();
  }, [load]);

  const runScan = async () => {
    setScanning(true);
    try {
      const result = await scan();
      toast.success(
        result.created ? `تم اكتشاف ${result.created} اشتراكات` : "لم نجد أي خصم متكرر جديد",
        { description: result.created ? "راجعها أدناه وأكّد ما ما زلت تستخدمه." : "قائمتك محدّثة." },
      );
      await load();
    } catch (error) {
      toast.error("فشل الفحص", { description: error?.message });
    } finally {
      setScanning(false);
    }
  };

  const update = async (sub, patch, message) => {
    try {
      await base44.entities.Subscription.update(sub.id, patch);
      toast.success(message);
      await load();
    } catch (error) {
      toast.error("تعذّر التحديث", { description: error?.message });
    }
  };

  const findSavings = async () => {
    setFinding(true);
    try {
      const result = await find();
      toast.success(
        result.found ? `وجدنا ${result.found} ${result.found === 1 ? "خطة أرخص" : "خطط أرخص"}` : "لم نجد خططاً أرخص",
        {
          description: result.found
            ? `التحويل يوفّر حتى ${money(result.savings)} سنوياً.`
            : "فحصنا خدماتك الأغلى — أنت على أسعار تنافسية بالفعل.",
        },
      );
      await load();
    } catch (error) {
      toast.error("تعذّرت مقارنة الخطط", { description: error?.message });
    } finally {
      setFinding(false);
    }
  };

  const active = subs.filter((sub) => sub.status === "active");
  const monthlyCost = active.reduce((sum, sub) => sum + monthlyOf(sub), 0);
  const flagged = active.filter(isFlagged);
  const potential = flagged.reduce((sum, sub) => sum + monthlyOf(sub) * 12, 0);
  const breakdown = categoryRows(active);
  const bySub = groupAlternatives(alternatives);
  const opportunities = savingsRows(active, bySub);
  const savingTotal = opportunities.reduce((sum, row) => sum + Number(row.best.savings_per_year || 0), 0);
  const upcoming = active
    .filter((sub) => sub.next_renewal && daysUntil(sub.next_renewal) >= 0)
    .sort((a, b) => daysUntil(a.next_renewal) - daysUntil(b.next_renewal))[0];
  const next = upcoming
    ? { name: upcoming.name, amount: Number(upcoming.amount || 0), days: daysUntil(upcoming.next_renewal) }
    : null;

  const counts = {
    active: subs.filter((sub) => sub.status === "active" || sub.status === "snoozed").length,
    flagged: flagged.length,
    closed: subs.filter((sub) => sub.status === "cancelled" || sub.status === "switched").length,
  };
  const renewalRank = (sub) => (sub.next_renewal ? daysUntil(sub.next_renewal) : 9999);
  const visible = subs
    .filter((sub) => {
      if (filter === "active") return sub.status === "active" || sub.status === "snoozed";
      if (filter === "flagged") return isFlagged(sub);
      return sub.status === "cancelled" || sub.status === "switched";
    })
    .sort((a, b) => renewalRank(a) - renewalRank(b));

  return (
    <div className="space-y-5">
      <PageHeader
        title="الاشتراكات"
        subtitle="الدفعات اللي تتكرر في كشفك: اشتراكات وفواتير وأقساط. ومعها خطة أرخص من أسعار الشركات نفسها، إن وُجدت."
      >
        <button type="button" onClick={() => setAdding(true)} className="btn-soft focus-ring" data-testid="add-sub">
          <Plus className="h-4 w-4" /> أضف التزام
        </button>
        <button
          type="button"
          onClick={runScan}
          disabled={scanning}
          className="btn-coral focus-ring"
        >
          {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
          {scanning ? "جارٍ الفحص…" : "افحص الاشتراكات"}
        </button>
      </PageHeader>

      {queue.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[30px] border-2 border-[#ffd0c2] bg-[#FFF4EC] p-5">
          <div className="min-w-0">
            <p className="text-[13px] font-extrabold text-[#B8381C]">
              {queue.length} {queue.length === 1 ? "اشتراك أو فاتورة" : "اشتراكات وفواتير"} بحاجة تأكيد
            </p>
            <p className="mt-1 max-w-[56ch] text-[12px] leading-[1.8] text-ink-soft">
              اكتشفنا الخصم المتكرر تلقائياً، لكن نحتاج إجابة سؤال أو سؤالين — ثم نقترح بديلاً أرخص إن وُجد.
              {review.data?.bills?.count > 0 && ` فواتير ${review.data.monthTitle}: ${review.data.bills.count} · ${money(review.data.bills.total)}.`}
            </p>
          </div>
          <button type="button" onClick={() => setReviewOpen(true)} className="btn-coral focus-ring shrink-0">
            أجب عن الأسئلة
          </button>
        </section>
      )}

      {subs.length > 0 && (
        <SubscriptionSummary
          totals={{
            monthly: monthlyCost,
            annual: monthlyCost * 12,
            count: active.length,
            flagged: flagged.length,
            potential,
            savings: savingTotal,
          }}
          next={next}
        />
      )}

      {subs.length > 0 && <SubscriptionBreakdown rows={breakdown} total={monthlyCost} />}

      {subs.length > 0 && (
        <SavingsOpportunities
          rows={opportunities}
          savingTotal={savingTotal}
          onFindCheaper={setCheaperFor}
          onFindSavings={findSavings}
          busy={finding}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
        <h2 className="text-[22px] font-black text-ink sm:text-[24px]">
          اشتراكاتك <span className="num font-semibold text-ink-faint">· {visible.length}</span>
        </h2>
        <div className="flex gap-1.5 rounded-full bg-white p-1.5 shadow-[0_4px_14px_rgba(56,45,54,0.08)]">
          {[
            { key: "active", label: "النشطة" },
            { key: "flagged", label: "تحتاج مراجعة" },
            { key: "closed", label: "المغلقة" },
          ].map((option) => {
            const selected = filter === option.key;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={selected}
                onClick={() => setFilter(option.key)}
                className={cn(
                  "focus-ring flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-bold transition-colors",
                  selected ? "bg-brand text-white" : "text-ink-soft hover:bg-[#FFF0E6] hover:text-ink",
                )}
              >
                {option.label}
                {counts[option.key] > 0 && (
                  <span
                    className={cn(
                      "num rounded-full px-2 py-0.5 text-[11px] font-bold",
                      selected ? "bg-white/[0.28] text-white" : "bg-[#f3e8e1] text-[#8b7a84]",
                    )}
                  >
                    {counts[option.key]}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {loading && (
        <div className="grid gap-[18px] md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-[196px] animate-pulse rounded-[28px] bg-white/70" />
          ))}
        </div>
      )}

      {!loading && visible.length === 0 && (
        <EmptyState
          icon={Repeat}
          title={filter === "flagged" ? "لا شيء يبدو هدراً" : "لا توجد اشتراكات هنا بعد"}
          body={
            filter === "flagged"
              ? "كل اشتراك مكتشف ما زال مستخدماً وبسعره السابق. سننبّهك لأي تغيير."
              : "ارفع كشف حسابك وشغّل الفحص، ونلقى لك الدفعات المتكررة اللي يمكن نسيتها."
          }
          action={
            <button
              type="button"
              onClick={runScan}
              disabled={scanning}
              className="btn-coral focus-ring"
            >
              {scanning ? "جارٍ الفحص…" : "افحص الآن"}
            </button>
          }
        />
      )}

      {!loading && visible.length > 0 && (
        <div className="grid gap-[18px] md:grid-cols-2 xl:grid-cols-3">
          {visible.map((sub) => (
            <SubscriptionRow
              key={sub.id}
              sub={sub}
              alternative={bestFor(bySub.get(sub.id) || [])}
              onConfirm={(item) =>
                update(
                  item,
                  { confirmed: true, status: "active" },
                  item.status === "snoozed" ? `تم استئناف ${item.name}` : `تم تأكيد ${item.name}`,
                )
              }
              onSnooze={(item) => update(item, { status: "snoozed" }, `تم تأجيل ${item.name}`)}
              onCancel={(item) => update(item, { status: "cancelled" }, `تم تعليم ${item.name} كملغى`)}
              onFindCheaper={setCheaperFor}
              onEdit={setEditing}
            />
          ))}
        </div>
      )}

      <p className="mt-6 px-1 text-[12px] leading-[1.9] text-ink-faint">
        يعتمد الاكتشاف على تكرار خصم مبلغ مشابه من المتجر نفسه مرتين على الأقل في كشوفك. «غير مستخدم» تعني عدم وجود نشاط مع
        المزوّد منذ 45 يوماً.
      </p>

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
        onSwitched={load}
      />
      <SubscriptionAddDialog
        open={adding}
        onOpenChange={setAdding}
        onSaved={async () => {
          // What he typed is looked up in the catalogue at once.
          try {
            await find();
          } catch {
            // the row is saved; the button on the page looks again
          }
          load();
        }}
      />
      <SubscriptionEditDialog
        subscription={editing}
        open={Boolean(editing)}
        onOpenChange={(value) => !value && setEditing(null)}
        onSaved={load}
      />
    </div>
  );
}