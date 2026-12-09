// Adapted for ريال+: wording only (a statement is uploaded and read on the device; no bank is linked).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, createFileRoute } from "@/app/shim/router";
import { useServerFn } from "@/app/shim/start";
import { Gauge, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import EmptyState from "@/app/components/EmptyState";
import PageHeader from "@/app/components/PageHeader";
import AlternativesFound from "@/app/components/engine/AlternativesFound";
import CardMixList from "@/app/components/engine/CardMixList";
import EngineHero from "@/app/components/engine/EngineHero";
import HabitProfile from "@/app/components/engine/HabitProfile";
import { useServerData } from "@/app/hooks/useServerData";
import { findMissingAlternatives, getEngine } from "@/app/lib/engine-fns";
import { money } from "@/app/lib/format";

export const Route = createFileRoute("/_authed/engine")({
  ssr: false,
  head: () => ({ meta: [{ title: "محرك ريال+ · تحليل وتوصيات" }] }),
  component: EnginePage,
});

function EnginePage() {
  const { data, loading, reload } = useServerData(getEngine);
  const find = useServerFn(findMissingAlternatives);
  const [searching, setSearching] = useState(false);
  const autoRan = useRef(false);

  const search = useCallback(
    async ({ silent = false } = {}) => {
      setSearching(true);
      try {
        const result = await find();
        if (!silent && result?.created) {
          toast.success(`وجدنا ${result.created} ${result.created === 1 ? "خطة أرخص" : "خطط أرخص"}`, {
            description: `توفير حتى ${money(result.savings)} سنوياً.`,
          });
        }
        if (result?.created) await reload();
      } catch (error) {
        if (!silent) toast.error("تعذّر البحث عن بدائل", { description: error?.message });
      } finally {
        setSearching(false);
      }
    },
    [find, reload],
  );

  // The engine compares plans by itself the first time a subscription is unpriced.
  useEffect(() => {
    if (loading || autoRan.current || !data) return;
    autoRan.current = true;
    if (data.subscriptions.pending > 0) search({ silent: true });
  }, [loading, data, search]);

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="h-[52px] w-2/3 animate-pulse rounded-full bg-white/70" />
        <div className="h-[220px] animate-pulse rounded-[34px] bg-white/70" />
        <div className="h-[260px] animate-pulse rounded-[30px] bg-white/70" />
      </div>
    );
  }

  if (data && data.habits.transactionCount === 0) {
    return (
      <div className="space-y-5">
        <PageHeader title="محرك ريال+" subtitle="يقرأ عادتك الفعلية، يبني المحفظة المثالية، ويقارن اشتراكاتك بخطط أرخص." />
        <EmptyState
          icon={Gauge}
          title="المحرك يحتاج إنفاقك ليبدأ"
          body="ارفع كشف حسابك، ونقرأ عملياتك ونحلّل عادتك، ثم نقترح لك البطاقات والخطط الأرخص."
          action={
            <Link to="/accounts" className="btn-coral focus-ring">
              ارفع كشف حسابك
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="محرك ريال+"
        subtitle="يقرأ عادتك الفعلية، يبني المحفظة المثالية، ويقارن اشتراكاتك بخطط أرخص — تلقائياً."
      >
        <button type="button" onClick={() => reload()} disabled={loading} className="btn-soft focus-ring">
          <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} /> أعد التحليل
        </button>
      </PageHeader>

      {data && (
        <>
          <EngineHero
            savings={data.savings}
            cardSavings={data.cardPlan.savings}
            subscriptionSavings={data.subscriptions.savings}
            monthlyAvg={data.habits.monthlyAvg}
          />

          <HabitProfile habits={data.habits} days={data.days} />

          <div className="grid gap-4 lg:grid-cols-2">
            <CardMixList plan={data.cardPlan} />
            <AlternativesFound
              subscriptions={data.subscriptions}
              onSearch={() => search()}
              searching={searching}
            />
          </div>
        </>
      )}
    </div>
  );
}