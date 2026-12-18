// Adapted for ريال+: this page lists the statements he uploaded, by bank. They are read and kept on his device:
// no balance is read, nothing is "synced", and removing a bank here removes its rows too.
import { useCallback, useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@/app/shim/router";
import { FileUp, Landmark, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ImportCsvDialog from "@/app/components/accounts/ImportCsvDialog";
import EmptyState from "@/app/components/EmptyState";
import PageHeader from "@/app/components/PageHeader";
import { useMonth } from "@/app/components/MonthProvider";
import { base44, clearDeviceData } from "@/app/api/base44Client";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { fmtDate, fmtDateTime, money } from "@/app/lib/format";
import { detectSubscriptions } from "@/app/lib/server-fns";

export const Route = createFileRoute("/_authed/accounts")({
  ssr: false,
  head: () => ({ meta: [{ title: "الحسابات · ريال+" }] }),
  component: AccountsPage,
});

const TYPE_LABEL = { current: "حساب جارٍ", savings: "حساب توفير", credit: "بطاقة ائتمانية" };

function AccountsPage() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [csvOpen, setCsvOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [asking, setAsking] = useState(null); // an account to remove, or "all"
  const { refreshMonths } = useMonth();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, rows] = await Promise.all([
        base44.entities.BankAccount.list({ sort: "-created_date", limit: 20 }),
        base44.entities.Transaction.list({ sort: "date", limit: 0 }),
      ]);
      setAccounts(
        list.map((account) => {
          const own = rows.filter((tx) => tx.account_id === account.id);
          return {
            ...account,
            count: own.length,
            spent: own.filter((tx) => tx.type !== "income").reduce((sum, tx) => sum + Number(tx.amount || 0), 0),
            from: own[0]?.date ?? null,
            to: own[own.length - 1]?.date ?? null,
          };
        }),
      );
    } catch (error) {
      toast.error("تعذّر تحميل الكشوف", { description: error?.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (account) => {
    setBusyId(account.id);
    try {
      await base44.entities.Transaction.deleteMany({ account_id: account.id });
      await base44.entities.Statement.deleteMany({ institution: account.institution });
      await base44.entities.BankAccount.delete(account.id);
      // What repeats is worked out again from the rows that are left.
      await base44.entities.Alternative.deleteMany({});
      await base44.entities.Subscription.deleteMany({});
      await detectSubscriptions();
      toast.success(`مسحنا كشوف ${account.institution} من جهازك`);
      refreshMonths?.();
      await load();
    } catch (error) {
      toast.error("ما قدرنا نمسح", { description: error?.message });
    } finally {
      setBusyId(null);
      setAsking(null);
    }
  };

  const removeAll = () => {
    clearDeviceData();
    setAsking(null);
    toast.success("مسحنا كل بياناتك من هذا الجهاز");
    refreshMonths?.();
    load();
  };

  const total = accounts.reduce((sum, account) => sum + account.count, 0);

  return (
    <div className="space-y-5">
      <PageHeader title="الحسابات" subtitle="كشوف حسابك اللي رفعتها. نقرأها في جوالك وتنحفظ فيه، وتقدر تمسحها متى ما تبي.">
        <button type="button" onClick={() => setCsvOpen(true)} className="btn-coral focus-ring" data-testid="accounts-upload">
          <FileUp className="h-4 w-4" /> ارفع كشف حساب
        </button>
      </PageHeader>

      {loading && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-[132px] animate-pulse rounded-[26px] bg-white/70" />
          <div className="h-[132px] animate-pulse rounded-[26px] bg-white/70" />
        </div>
      )}

      {!loading && accounts.length === 0 && (
        <EmptyState
          title="ما رفعت كشف لين الحين"
          body="نزّل كشف حسابك من تطبيق بنكك (PDF أو Excel أو CSV) وارفعه. نقرأه في جوالك، نصنّف عملياتك، ونبدأ التحليل."
          action={
            <button type="button" onClick={() => setCsvOpen(true)} className="btn-coral focus-ring">
              <FileUp className="h-4 w-4" /> ارفع كشف حساب
            </button>
          }
        />
      )}

      {!loading && accounts.length > 0 && (
        <>
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-[34px] border border-ink/[0.06] bg-white p-7 shadow-soft">
            <div>
              <p className="text-[11px] font-extrabold text-ink-faint">المحفوظ في جهازك</p>
              <p className="num mt-1 text-[34px] font-black leading-none text-ink">
                {total.toLocaleString("en-US")} <span className="text-[16px] font-bold text-ink-soft">عملية</span>
              </p>
            </div>
            <span className="chip bg-[#FFE9B8] text-[#8A5A00]">
              <ShieldCheck className="h-3.5 w-3.5" /> قراءة فقط · على جهازك
            </span>
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            {accounts.map((account) => (
              <article key={account.id} className="rounded-[26px] border border-ink/[0.06] bg-white p-5 shadow-[0_10px_28px_rgba(56,45,54,0.08)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-[15px] text-[11px] font-bold text-white"
                      style={{ background: account.color || "#F36B4F" }}
                    >
                      {account.institution?.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-bold text-ink">{account.institution}</p>
                      <p className="truncate text-[11px] text-ink-faint">
                        {TYPE_LABEL[account.account_type] || "حساب"} · {account.count} عملية
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAsking(account)}
                    disabled={busyId === account.id}
                    className="grid h-11 w-11 place-items-center rounded-full text-ink-faint transition-colors hover:bg-rose-soft hover:text-rose"
                    aria-label={`امسح كشوف ${account.institution}`}
                  >
                    {busyId === account.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-4 text-[10.5px] font-bold text-ink-faint">مجموع الصرف في الكشوف</p>
                <p className="num mt-1 text-[24px] font-black text-ink">{money(account.spent)}</p>
                <p className="mt-1 text-[10.5px] text-ink-faint">
                  {account.from ? `من ${fmtDate(account.from, { year: "numeric" })} إلى ${fmtDate(account.to, { year: "numeric" })} · ` : ""}
                  {account.last_synced ? `آخر رفع ${fmtDateTime(account.last_synced)}` : ""}
                </p>
              </article>
            ))}
          </div>
        </>
      )}

      <section className="panel-quiet flex items-start gap-3 p-6">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[15px] bg-white">
          <Landmark className="h-4 w-4 text-brand" />
        </span>
        <div>
          <p className="text-[13px] font-extrabold text-ink">كيف نقرأ كشفك</p>
          <p className="mt-1 max-w-[62ch] text-[12px] leading-[1.9] text-ink-soft">
            الملف ينفتح وينقرا في متصفحك، وما ينرفع لأي خادم. نحسب عمليات الشراء والفواتير، ونترك الإيداعات والتحويلات. ما نطلب
            كلمة مرورك ولا نوصل لحسابك. أسماء المتاجر اللي ما نعرفها نسأل عنها خادمنا بالاسم فقط، بدون مبالغ ولا تواريخ.
          </p>
          {accounts.length > 0 && (
            <button
              type="button"
              onClick={() => setAsking("all")}
              className="focus-ring mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 text-[12px] font-bold text-rose transition-colors hover:bg-rose-soft"
            >
              <Trash2 className="h-3.5 w-3.5" /> امسح كل بياناتي من هذا الجهاز
            </button>
          )}
        </div>
      </section>

      <p className="flex justify-center gap-5 text-[12.5px] text-ink-faint">
        <a href="/privacy" className="inline-flex min-h-[44px] items-center underline underline-offset-4">الخصوصية</a>
        <a href="/terms" className="inline-flex min-h-[44px] items-center underline underline-offset-4">الشروط</a>
      </p>

      <ImportCsvDialog
        open={csvOpen}
        onOpenChange={setCsvOpen}
        onImported={() => {
          // The trial has two sections: a statement read leads straight to what it found.
          load();
          navigate({ to: "/subscriptions" });
        }}
      />

      <Dialog open={asking != null} onOpenChange={(value) => !value && setAsking(null)}>
        <DialogContent className="rounded-[26px] sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-extrabold tracking-tight">
              {asking === "all" ? "تمسح كل بياناتك؟" : `تمسح كشوف ${asking?.institution ?? ""}؟`}
            </DialogTitle>
            <DialogDescription className="text-[12.5px] leading-relaxed">
              {asking === "all"
                ? "تنمسح كل العمليات والميزانيات والاشتراكات المحفوظة في هذا الجهاز. ما نقدر نرجّعها بعد المسح."
                : "تنمسح عمليات هذا البنك من جهازك، ونعيد حساب اشتراكاتك من الباقي. ما نقدر نرجّعها بعد المسح."}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAsking(null)}>
              خلّها
            </Button>
            <Button onClick={() => (asking === "all" ? removeAll() : remove(asking))} className="rounded-full bg-rose px-5 text-white hover:bg-rose/90">
              امسح
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
