import { Link, createFileRoute } from "@/app/shim/router";
import { Target } from "lucide-react";
import AccountSwitcher from "@/app/components/dashboard/AccountSwitcher";
import CategoryDonut from "@/app/components/dashboard/CategoryDonut";
import DailyBrief from "@/app/components/dashboard/DailyBrief";
import SpendTrendChart from "@/app/components/dashboard/SpendTrendChart";
import HabitSummary from "@/app/components/dashboard/HabitSummary";
import SavingsOpportunities from "@/app/components/dashboard/SavingsOpportunities";
import EmptyState from "@/app/components/EmptyState";
import { useAuth } from "@/app/lib/AuthContext";
import { useServerData } from "@/app/hooks/useServerData";
import { getDashboard } from "@/app/lib/server-fns";

export const Route = createFileRoute("/_authed/")({
  ssr: false,
  head: () => ({ meta: [{ title: "نظرة عامة · ريال+" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useServerData(getDashboard, {});

  const firstName = (user?.full_name || "بك").split(" ")[0];
  const today = new Date().toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] font-black leading-[1.15] text-ink sm:text-[42px]">أهلاً {firstName}</h1>
          <p className="mt-2 text-[13.5px] text-ink-soft">{today} · أموالك، مُحسّنة بهدوء</p>
        </div>
        {data?.hasAccounts && (
          <Link
            to="/accounts"
            className="focus-ring flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[13px] font-bold text-ink shadow-soft transition-colors hover:bg-[#FFF0E6]"
          >
            استيراد كشف CSV
          </Link>
        )}
      </header>

      {loading && !data && <DashboardSkeleton />}

      {!loading && error && (
        <div className="panel p-6">
          <p className="text-[13px] font-semibold text-ink">تعذّر تحميل نظرة عامة</p>
          <p className="mt-1 text-[12px] text-ink-soft">{error.message}</p>
          <button
            type="button"
            onClick={reload}
            className="mt-3 rounded-full bg-brand px-4 py-2 text-[12px] font-semibold text-white"
          >
            حاول مرة أخرى
          </button>
        </div>
      )}

      {data && !data.hasAccounts && (
        <EmptyState
          icon={Target}
          title="أضف عملياتك الأولى"
          body="صدّر كشف حسابك من تطبيق بنكك بصيغة CSV وارفعه — نقرأ العمليات، نصنّفها، ونبدأ في إيجاد التوفير خلال ثوانٍ."
          action={
            <Link to="/accounts" className="btn-coral focus-ring">
              استيراد كشف CSV
            </Link>
          }
        />
      )}

      {data && data.hasAccounts && (
        <div className="space-y-5">
          {data.accounts?.length > 0 && (
            <div className="rise">
              <AccountSwitcher accounts={data.accounts} />
            </div>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            <div className="rise" style={{ animationDelay: "50ms" }}>
              <DailyBrief daily={data.daily} />
            </div>
            <div className="rise" style={{ animationDelay: "90ms" }}>
              <SavingsOpportunities cardMix={data.cardMix} subscriptions={data.subscriptions} />
            </div>
          </div>

          <div className="rise" style={{ animationDelay: "130ms" }}>
            <HabitSummary categories={data.categories} totals={data.totals} />
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="rise" style={{ animationDelay: "170ms" }}>
              <SpendTrendChart series={data.series} />
            </div>
            <div className="rise" style={{ animationDelay: "210ms" }}>
              <CategoryDonut rows={data.categoryBreakdown} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-[214px] animate-pulse rounded-[34px] bg-white/70" />
      <div className="grid gap-5 md:grid-cols-2">
        <div className="h-[236px] animate-pulse rounded-[34px] bg-white/70" />
        <div className="h-[236px] animate-pulse rounded-[34px] bg-white/70" />
      </div>
      <div className="h-[220px] animate-pulse rounded-[30px] bg-white/70" />
    </div>
  );
}