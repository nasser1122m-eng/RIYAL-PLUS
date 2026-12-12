// «صرفي» (12 Dec 2026): budgets and transactions in one place. It opens with the spending categories and their
// limits, and the transactions follow underneath. The two older addresses still open; they are off the menu.
import { useEffect } from "react";
import { createFileRoute } from "@/app/shim/router";
import MonthSelector from "@/app/components/MonthSelector";
import PageHeader from "@/app/components/PageHeader";
import { BudgetsPage } from "@/app/pages/budgets";
import { TransactionsPage } from "@/app/pages/transactions";

export const Route = createFileRoute("/_authed/spending")({
  ssr: false,
  head: () => ({ meta: [{ title: "صرفي · ريال+" }] }),
  component: SpendingPage,
});

/** The home may ask for the transactions part: it is kept for the one opening only. */
export const GOTO = "rp5.spending.goto";

function SpendingPage() {
  useEffect(() => {
    let part = null;
    try {
      part = sessionStorage.getItem(GOTO);
      sessionStorage.removeItem(GOTO);
    } catch {
      // a device that keeps nothing: the page opens at its top
    }
    if (part !== "tx") return undefined;
    const timer = setTimeout(() => document.getElementById("spending-tx")?.scrollIntoView({ block: "start" }), 350);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="space-y-9">
      <PageHeader title="صرفي" subtitle="فئات صرفك وسقف كل فئة، وتحتها كل عملية في كشفك.">
        <MonthSelector className="w-full sm:w-[248px]" />
      </PageHeader>

      <section aria-labelledby="spending-cats" data-testid="spending-categories">
        <h2 id="spending-cats" className="mb-4 text-[20px] font-black text-ink sm:text-[24px]">
          فئات الصرف
        </h2>
        <BudgetsPage embedded />
      </section>

      <section id="spending-tx" aria-labelledby="spending-tx-title" className="scroll-mt-24" data-testid="spending-transactions">
        <h2 id="spending-tx-title" className="mb-1 text-[20px] font-black text-ink sm:text-[24px]">
          العمليات
        </h2>
        <p className="mb-4 text-[13px] leading-[1.8] text-ink-soft">كل عملية مصنّفة في بندها، وتقدر تغيّر بند أي عملية بنفسك.</p>
        <TransactionsPage embedded />
      </section>
    </div>
  );
}
