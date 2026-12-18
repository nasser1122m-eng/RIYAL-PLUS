// Adapted for ريال+: the statement is read here, in the visitor's browser, by the site's own reader
// (PDF, Excel or CSV). The file is never uploaded, and there are no columns for him to match by hand.
import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@/app/shim/start";
import { FileUp, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { useMonth } from "@/app/components/MonthProvider";
import { ACCOUNT_TYPES, BANKS } from "@/app/lib/banks";
import { categoryMeta } from "@/app/lib/categories";
import { fmtDate, money } from "@/app/lib/format";
import { findMissingAlternatives } from "@/app/lib/engine-fns";
import { SAMPLE_BANK, importBankStatement } from "@/app/lib/import-fns";
import { readSampleStatement, readStatementFile } from "@/app/lib/our-engine";
import { detectSubscriptions } from "@/app/lib/server-fns";
import { cn } from "@/app/lib/utils";

const MAX_ROWS = 3000;

export default function ImportCsvDialog({ open, onOpenChange, onImported }) {
  const submit = useServerFn(importBankStatement);
  const detect = useServerFn(detectSubscriptions);
  const findCheaper = useServerFn(findMissingAlternatives);
  const { setMonth, refreshMonths } = useMonth();

  const [bank, setBank] = useState(BANKS[0].name);
  const [type, setType] = useState("current");
  const [file, setFile] = useState(null); // { name, rows, ignored, unread, proof, sample }
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);

  const reset = () => {
    setFile(null);
    setError("");
  };

  const inputRef = useRef(null);

  const take = (name, read, sample = false) => {
    if (!read.rows.length) {
      setFile(null);
      setError("ما لقينا عمليات في هذا الملف. تأكد إنه كشف الحساب نفسه من تطبيق البنك، وفيه عمليات شراء.");
      return;
    }
    setFile({ name, sample, ...read });
  };

  const pickFile = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    setError("");
    setFile(null);
    setReading(true);
    try {
      take(picked.name, await readStatementFile(picked));
    } catch (err) {
      setError(err?.message || "ما قدرنا نقرأ الملف. جرّب مرة ثانية.");
    } finally {
      setReading(false);
    }
  };

  const trySample = async () => {
    setError("");
    setReading(true);
    try {
      take("كشف تجريبي", await readSampleStatement(), true);
    } catch {
      setError("ما قدرنا نجهّز الكشف التجريبي. جرّب مرة ثانية.");
    } finally {
      setReading(false);
    }
  };

  const transactions = file?.rows ?? [];

  const summary = useMemo(() => {
    const total = transactions.reduce((sum, row) => sum + row.amount, 0);
    const months = new Set(transactions.map((row) => row.date.slice(0, 7)));
    return { total: Math.round(total), months: months.size };
  }, [transactions]);

  const runImport = async () => {
    if (!transactions.length) return;
    setBusy(true);
    setError("");
    try {
      const rows = transactions.slice(0, MAX_ROWS);
      const result = await submit({
        data: {
          institution: file.sample ? SAMPLE_BANK : bank,
          account_type: file.sample ? "current" : type,
          file_name: file?.name || "",
          rows,
        },
      });

      reset();
      onOpenChange(false);
      if (result?.month) {
        setMonth(result.month);
        refreshMonths?.();
      }
      toast.success(`قرينا ${result.imported} عملية`, {
        description: `كشف ${result.monthLabel || ""} · مصنّفة وجاهزة`,
      });

      // What repeats (subscriptions, bills) is looked for right after the rows are saved.
      try {
        const detected = await detect();
        if (detected?.created) {
          toast.success(`لقينا ${detected.created} ${detected.created === 1 ? "دفعة تتكرر" : "دفعات تتكرر"}`, {
            description: "شوفها في صفحة الاشتراكات.",
          });
        }
        // And a cheaper plan for each, where the catalogue of published prices holds one.
        await findCheaper();
      } catch {
        /* the rows are saved; the subscriptions page can look again */
      }
      onImported?.();
    } catch (err) {
      toast.error("ما قدرنا نحفظ العمليات", { description: err?.message || "جرّب مرة ثانية." });
    } finally {
      setBusy(false);
    }
  };

  const proofOff = file?.proof && file.proof.checked >= 3 && file.proof.ok / file.proof.checked < 0.8;

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) reset();
        onOpenChange(value);
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="text-[19px] font-extrabold tracking-tight">ارفع كشف حسابك</DialogTitle>
          <DialogDescription className="text-[12.5px] leading-relaxed">
            نزّل الكشف من تطبيق بنكك (PDF أو Excel أو CSV) وارفعه هنا. نقرأه في جوالك، والملف ما يطلع من جهازك.
          </DialogDescription>
        </DialogHeader>

        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={cn(
            "mt-1 flex cursor-pointer flex-col items-center gap-2 rounded-[22px] border border-dashed px-4 py-6 text-center transition-colors",
            file ? "border-brand bg-brand-tint" : "border-[#f3b8a6] bg-canvas hover:bg-brand-tint",
          )}
        >
          {reading ? <Loader2 className="h-5 w-5 animate-spin text-brand" /> : <FileUp className="h-5 w-5 text-brand" />}
          <span className="text-[12.5px] font-bold text-ink">
            {reading ? "نقرأ الكشف…" : file ? file.name : "اختر ملف الكشف"}
          </span>
          <span className="text-[11px] text-ink-faint">
            {file ? `${transactions.length} عملية في ${summary.months} ${summary.months === 1 ? "شهر" : "أشهر"}` : "PDF أو Excel أو CSV من تطبيق البنك"}
          </span>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.CSV,.txt,.pdf,.PDF,.xlsx,.XLSX,text/csv,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream"
            onChange={pickFile}
            className="sr-only"
            data-testid="statement-file"
          />
        </div>

        {!file && !reading && (
          <button
            type="button"
            onClick={trySample}
            className="focus-ring mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#FFF4EC] px-4 py-2.5 text-[12.5px] font-bold text-ink-soft transition-colors hover:bg-[#FFE9B8] hover:text-[#8A5A00]"
            data-testid="try-sample"
          >
            <Sparkles className="h-3.5 w-3.5" /> ما تبي ترفع كشفك الحين؟ جرّب بكشف تجريبي
          </button>
        )}

        {!file && (
          <p className="mt-2 flex items-start gap-2 text-[11px] leading-relaxed text-ink-faint">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
            ما نطلب كلمة مرورك ولا نوصل لحسابك. أسماء المتاجر اللي ما نعرفها نسأل عنها خادمنا بالاسم فقط، بدون مبالغ ولا تواريخ.
          </p>
        )}

        {error && <p className="mt-2 rounded-xl bg-rose-soft px-3 py-2 text-[11.5px] font-semibold leading-relaxed text-rose">{error}</p>}

        {file && (
          <>
            <div className="mt-4 rounded-[20px] bg-canvas px-4 py-3">
              <p className="text-[12px] font-bold text-ink">
                {transactions.length} عملية جاهزة · مصروف {money(summary.total)}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-faint">
                {file.sample
                  ? "كشف للتجربة: أسماء متاجر معروفة ومبالغ من عندنا، مو كشف أحد."
                  : `الإيداعات والتحويلات ما نحسبها من الصرف${file.ignored ? ` (${file.ignored} صف)` : ""}.${
                      file.unread ? ` ${file.unread} صف ما قدرنا نقراه.` : ""
                    }`}
              </p>
            </div>

            {proofOff && (
              <p className="mt-2 rounded-xl bg-[#FFE9B8] px-3 py-2 text-[11.5px] font-semibold leading-relaxed text-[#8A5A00]">
                قراءتنا ما طابقت أرصدة الكشف في كل الصفوف. راجع الأرقام قبل ما تعتمد عليها.
              </p>
            )}

            <div className="mt-3 divide-y divide-ink/[0.05]">
              {transactions.slice(0, 4).map((row, index) => (
                <div key={`${row.date}-${index}`} className="flex items-center justify-between gap-2 py-2 text-[11.5px]">
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink">{row.merchant}</span>
                  <span className="shrink-0 text-ink-faint">{categoryMeta(row.category).label}</span>
                  <span className="shrink-0 text-ink-faint">{fmtDate(row.date)}</span>
                  <span className="num shrink-0 font-bold text-ink">{money(row.amount)}</span>
                </div>
              ))}
            </div>

            {!file.sample && (
              <>
                <div className="mt-4">
                  <p className="eyebrow">البنك</p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {BANKS.map((entry) => (
                      <button
                        key={entry.name}
                        type="button"
                        onClick={() => setBank(entry.name)}
                        className={cn(
                          "flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-start text-[12px] font-semibold transition-all",
                          bank === entry.name
                            ? "border-brand bg-brand-soft text-brand-deep"
                            : "border-ink/[0.08] bg-white text-ink hover:border-ink/20",
                        )}
                      >
                        <span
                          className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white"
                          style={{ background: entry.color }}
                        >
                          {entry.short}
                        </span>
                        <span className="truncate">{entry.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <p className="eyebrow">نوع الحساب</p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {ACCOUNT_TYPES.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setType(option.value)}
                        className={cn(
                          "rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-all",
                          type === option.value
                            ? "border-brand bg-brand text-white"
                            : "border-ink/[0.08] bg-white text-ink-soft hover:border-ink/20",
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={runImport} disabled={busy || reading || !transactions.length} className="rounded-full px-5" data-testid="import-go">
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
            {busy ? "نحفظ…" : transactions.length ? `اعتمد ${Math.min(transactions.length, MAX_ROWS)} عملية` : "اعتمد"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
