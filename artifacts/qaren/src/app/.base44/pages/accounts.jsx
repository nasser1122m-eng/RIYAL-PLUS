import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { FileUp, Landmark, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ImportCsvDialog from "@/app/components/accounts/ImportCsvDialog";
import EmptyState from "@/app/components/EmptyState";
import PageHeader from "@/app/components/PageHeader";
import { base44 } from "@/app/api/base44Client";
import { fmtDateTime, money } from "@/app/lib/format";


export const Route = createFileRoute("/_authed/accounts")({
  ssr: false,
  head: () => ({ meta: [{ title: "الحسابات · ريال+" }] }),
  component: AccountsPage,
});

const TYPE_LABEL = { current: "حساب جارٍ", savings: "حساب توفير", credit: "بطاقة ائتمانية" };

function AccountsPage() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [csvOpen, setCsvOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const page = await base44.entities.BankAccount.list({ sort: "-created_date", limit: 20 });
      setAccounts(page?.items ?? []);
    } catch (error) {
      toast.error("تعذّر تحميل الحسابات", { description: error?.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const disconnect = async (account) => {
    setBusyId(account.id);
    try {
      await base44.entities.BankAccount.delete(account.id);
      toast.success(`تم فصل ${account.institution}`);
      await load();
    } catch (error) {
      toast.error("تعذّر الفصل", { description: error?.message });
    } finally {
      setBusyId(null);
    }
  };

  const total = accounts.reduce((sum, account) => sum + Number(account.balance || 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="الحسابات"
        subtitle="ارفع كشف حسابك من تطبيق بنكك — CSV أو PDF أو صورة — ويقرأه الذكاء الاصطناعي، يصنّف العمليات ويحلّلها، دون مشاركة بيانات دخولك."
      >
        <button type="button" onClick={() => setCsvOpen(true)} className="btn-coral focus-ring">
          <FileUp className="h-4 w-4" /> استيراد كشف حساب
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
          title="لا يوجد كشف مستورد بعد"
          body="ارفع كشف حسابك كما هو — CSV أو PDF أو صورة من تطبيق بنكك — ويقرأه الذكاء الاصطناعي، نصنّف العمليات، ونبدأ التحليل."
          action={
            <button type="button" onClick={() => setCsvOpen(true)} className="btn-coral focus-ring">
              <FileUp className="h-4 w-4" /> استيراد كشف حساب
            </button>
          }
        />
      )}

      {!loading && accounts.length > 0 && (
        <>
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-[34px] border border-ink/[0.06] bg-white p-7 shadow-soft">
            <div>
              <p className="text-[11px] font-extrabold text-ink-faint">الإجمالي في كل الحسابات</p>
              <p className="num mt-1 text-[34px] font-black leading-none text-ink">{money(total)}</p>
            </div>
            <span className="chip bg-[#FFE9B8] text-[#8A5A00]">
              <ShieldCheck className="h-3.5 w-3.5" /> كشوف CSV · قراءة فقط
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
                        {TYPE_LABEL[account.account_type] || "حساب"} ···· {account.mask}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => disconnect(account)}
                    disabled={busyId === account.id}
                    className="rounded-full p-2 text-ink-faint transition-colors hover:bg-rose-soft hover:text-rose"
                    aria-label="فصل الحساب"
                  >
                    {busyId === account.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <p className="num mt-4 text-[24px] font-black text-ink">{money(account.balance)}</p>
                <p className="mt-1 text-[10.5px] text-ink-faint">
                  {account.last_synced ? `آخر مزامنة ${fmtDateTime(account.last_synced)}` : "لم تتم المزامنة بعد"}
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
          <p className="text-[13px] font-extrabold text-ink">كيف يعمل الاستيراد</p>
          <p className="mt-1 max-w-[62ch] text-[12px] leading-[1.9] text-ink-soft">
            ارفع كشف الحساب من تطبيق بنكك — CSV أو PDF أو صورة — ونطابق الأعمدة تلقائياً (التاريخ، الوصف، المبلغ أو مدين/دائن)،
            أو يقرأه الذكاء الاصطناعي حين تكون الأعمدة غير معتادة. نستورد حتى 500 عملية ونصنّفها تلقائياً. لا نطلب كلمة مرورك ولا نصل إلى
            حسابك، ويمكنك حذف الحساب من هنا في أي وقت.
          </p>
        </div>
      </section>

      <ImportCsvDialog open={csvOpen} onOpenChange={setCsvOpen} onImported={load} />
    </div>
  );
}