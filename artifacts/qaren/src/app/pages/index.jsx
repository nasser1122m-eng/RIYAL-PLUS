// Adapted for ريال+: no sign-in, a statement in any format, and a statement for trying on the first visit.
import { isSoon } from "@/app/lib/soon";
import { useState } from "react";
import { Link, createFileRoute } from "@/app/shim/router";
import ImportCsvDialog from "@/app/components/accounts/ImportCsvDialog";
import { useMonth } from "@/app/components/MonthProvider";
import MonthSelector from "@/app/components/MonthSelector";
import { CreditCard, Target } from "lucide-react";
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
  const { month, refreshMonths } = useMonth();
  const { data, loading, error, reload } = useServerData(getDashboard, { month });

  const firstName = (user?.full_name || "بك").split(" ")[0];
  const [uploadOpen, setUploadOpen] = useState(false);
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
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <MonthSelector className="min-w-0 flex-1 sm:w-[220px] sm:flex-none" />
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="focus-ring flex min-h-[44px] items-center gap-2 rounded-full bg-white px-5 text-[13px] font-bold text-ink shadow-soft transition-colors hover:bg-[#FFF0E6]"
            >
              ارفع كشف جديد
            </button>
          </div>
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
          title="ابدأ بكشف حسابك"
          body="نزّل كشف حسابك من تطبيق بنكك وارفعه هنا. نقرأه في جوالك، نصنّف عملياتك، ونطلع لك وين تروح فلوسك ووين تقدر توفّر."
          action={
            <button type="button" onClick={() => setUploadOpen(true)} className="btn-coral focus-ring" data-testid="start-upload">
              ارفع كشف حسابك
            </button>
          }
        />
      )}

      {/* A statement is not a condition: the cards adviser works on what he types. */}
      {data && !data.hasAccounts && (
        <Link to="/cards" className="panel focus-ring flex items-center gap-4 p-6" data-testid="start-cards">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#FFE9B8] text-[#8A5A00]">
            <CreditCard className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-extrabold text-ink">ما تبي ترفع كشف؟</span>
            <span className="mt-1 block text-[12.5px] leading-[1.8] text-ink-soft">اكتب صرفك الشهري بدقيقة، وشوف أنسب بطاقات لك وكم ترجّع.</span>
          </span>
        </Link>
      )}

      {data && data.hasAccounts && (
        <div className="space-y-5">
          {data.accounts?.length > 0 && (
            <div className="rise">
              <AccountSwitcher accounts={data.accounts} monthTitle={data.monthTitle} />
            </div>
          )}

          <div className={isSoon("/budgets") ? "grid gap-5" : "grid gap-5 md:grid-cols-2"}>
            {!isSoon("/budgets") && (
              <div className="rise" style={{ animationDelay: "50ms" }}>
                <DailyBrief daily={data.daily} />
              </div>
            )}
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
      <ImportCsvDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onImported={() => {
          refreshMonths?.();
          reload();
        }}
      />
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