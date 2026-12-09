import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@/app/shim/start";
import { FileUp, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/app/api/base44Client";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { useMonth } from "@/app/components/MonthProvider";
import { ACCOUNT_TYPES, BANKS } from "@/app/lib/banks";
import { buildTransactions, detectMapping, parseCsv } from "@/app/lib/csv";
import { fmtDate, money } from "@/app/lib/format";
import { importBankStatement, readStatementWithAi } from "@/app/lib/import-fns";
import { detectSubscriptions, smartCategorize } from "@/app/lib/server-fns";
import { cn } from "@/app/lib/utils";

const MAX_ROWS = 500;
const EMPTY_MAP = { date: "", merchant: "", amount: "", debit: "", credit: "", card: "" };

export default function ImportCsvDialog({ open, onOpenChange, onImported }) {
  const submit = useServerFn(importBankStatement);
  const readWithAiFn = useServerFn(readStatementWithAi);
  const categorize = useServerFn(smartCategorize);
  const detect = useServerFn(detectSubscriptions);
  const { setMonth, refreshMonths } = useMonth();

  const [bank, setBank] = useState(BANKS[0].name);
  const [type, setType] = useState("current");
  const [signMode, setSignMode] = useState("expense");
  const [file, setFile] = useState(null);
  const [aiRows, setAiRows] = useState(null);
  const [mapping, setMapping] = useState(EMPTY_MAP);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);

  const reset = () => {
    setFile(null);
    setAiRows(null);
    setMapping(EMPTY_MAP);
    setError("");
    setSignMode("expense");
  };

  const inputRef = useRef(null);

  const readText = async (picked) => {
    const buffer = await picked.arrayBuffer();
    let text = new TextDecoder("utf-8").decode(buffer);
    // Arabic bank exports are sometimes windows-1256; recover the text when UTF-8 fails.
    if (text.includes("\uFFFD")) {
      try {
        text = new TextDecoder("windows-1256").decode(buffer);
      } catch {
        /* keep the UTF-8 reading */
      }
    }
    return text;
  };

  const pickFile = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    setError("");
    setAiRows(null);

    // Anything that is not plain text (PDF, Excel, a photo of the statement) goes
    // straight to the AI reader instead of the column parser.
    const isText = /\.(csv|txt)$/i.test(picked.name) || picked.type.startsWith("text/");
    if (!isText) {
      setFile({ name: picked.name, headers: [], rows: [], blob: picked });
      setMapping(EMPTY_MAP);
      return;
    }

    try {
      const text = await readText(picked);
      const parsed = parseCsv(text);
      if (!parsed.headers.length || !parsed.rows.length) {
        setFile({ name: picked.name, headers: [], rows: [], blob: picked, text });
        setError("لم نجد صفوفاً واضحة في الملف — يمكن للذكاء الاصطناعي قراءته بدلاً من ذلك.");
        return;
      }
      setFile({ name: picked.name, headers: parsed.headers, rows: parsed.rows, blob: picked, text });
      setMapping(detectMapping(parsed.headers, parsed.rows));
    } catch {
      setFile({ name: picked.name, headers: [], rows: [], blob: picked });
      setError("تعذّرت قراءة الملف كنص — جرّب قراءته بالذكاء الاصطناعي.");
    }
  };

  // Uploads the statement privately, then lets the AI pull the rows out of it.
  const readWithAi = async () => {
    if (!file?.blob) return;
    setAiBusy(true);
    setError("");
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: file.blob });
      // Text exports are sent as text too, so the reader never has to guess at them.
      const content = file.text ? file.text.slice(0, 20000) : undefined;
      const result = await readWithAiFn({ data: { file_uri, content } });
      if (!result?.rows?.length) {
        setError("لم يجد الذكاء الاصطناعي عمليات في هذا الملف — تأكد أنه كشف حساب واضح.");
        return;
      }
      setAiRows(result.rows);
      toast.success(`قرأ الذكاء الاصطناعي ${result.rows.length} عملية`, { description: "راجعها ثم استوردها." });
    } catch {
      setError("تعذّرت القراءة بالذكاء الاصطناعي — حاول مرة أخرى أو ارفع الكشف بصيغة CSV.");
    } finally {
      setAiBusy(false);
    }
  };

  const transactions = useMemo(() => {
    if (aiRows) return aiRows;
    if (!file?.headers?.length) return [];
    return buildTransactions(file.headers, file.rows, mapping, signMode);
  }, [file, mapping, signMode, aiRows]);

  const totals = useMemo(() => {
    const income = transactions.filter((row) => row.type === "income").reduce((sum, row) => sum + row.amount, 0);
    const expense = transactions.filter((row) => row.type === "expense").reduce((sum, row) => sum + row.amount, 0);
    return { income: Math.round(income), expense: Math.round(expense) };
  }, [transactions]);

  // Runs after the rows are saved: AI categorisation first, then recurring-charge detection,
  // so a new subscription shows up in the subscriptions list without a manual scan.
  const analyzeInBackground = async () => {
    try {
      const res = await categorize();
      if (res?.updated) {
        toast.success(`${res.updated} عملية صُنّفت تلقائياً`, { description: "راجعها من صفحة العمليات." });
        onImported?.();
      }
    } catch {
      /* categorisation is best-effort */
    }

    try {
      const detected = await detect();
      if (detected?.created) {
        toast.success(`اكتشفنا ${detected.created} اشتراكاً جديداً`, {
          description: "راجعها من صفحة الاشتراكات.",
        });
        onImported?.();
      }
    } catch {
      /* detection is best-effort */
    }
  };

  const runImport = async () => {
    if (!transactions.length) {
      setError("لم نتعرّف على أي عملية — راجع الأعمدة أو اتجاه المبالغ.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const rows = transactions.slice(0, MAX_ROWS);
      const result = await submit({
        data: { institution: bank, account_type: type, file_name: file?.name || "", rows },
      });

      // Close as soon as the rows are saved; AI categorisation finishes in the background.
      reset();
      onOpenChange(false);
      if (result?.month) {
        setMonth(result.month);
        refreshMonths?.();
      }
      onImported?.();
      toast.success(`تم استيراد ${result.imported} عملية من ${result.institution}`, {
        description: `كشف ${result.monthLabel || ""} — جارٍ تصنيف العمليات والاشتراكات تلقائياً…`,
      });

      analyzeInBackground();
    } catch (err) {
      toast.error("تعذّر الاستيراد", { description: err?.message || "حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  };

  const columns = ["", ...(file?.headers ?? [])];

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
          <DialogTitle className="text-[19px] font-extrabold tracking-tight">استيراد كشف بنكي</DialogTitle>
          <DialogDescription className="text-[12.5px] leading-relaxed">
            ارفع كشف حسابك من تطبيق بنكك — CSV أو PDF أو صورة — ونقرأ العمليات منه. لا نطلب بيانات دخولك أبداً.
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
          <FileUp className="h-5 w-5 text-brand" />
          <span className="text-[12.5px] font-bold text-ink">{file ? file.name : "اختر ملف الكشف"}</span>
          <span className="text-[11px] text-ink-faint">
            {!file
              ? "CSV أو PDF أو صورة من تطبيق البنك"
              : file.headers.length
                ? `${file.rows.length} صفاً · ${file.headers.length} عموداً`
                : "جاهز للقراءة بالذكاء الاصطناعي"}
          </span>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.CSV,.txt,.pdf,.PDF,.xlsx,.xls,image/*,text/csv,text/plain,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream"
            onChange={pickFile}
            className="sr-only"
          />
        </div>

        {error && <p className="mt-2 rounded-xl bg-rose-soft px-3 py-2 text-[11.5px] font-semibold text-rose">{error}</p>}

        {file && (
          <>
            {file.headers.length > 0 && (
              <>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <Select label="عمود التاريخ" value={mapping.date} options={columns} onChange={(v) => setMapping({ ...mapping, date: v })} />
              <Select label="عمود الوصف / المتجر" value={mapping.merchant} options={columns} onChange={(v) => setMapping({ ...mapping, merchant: v })} />
              <Select label="عمود المبلغ (اختياري)" value={mapping.amount} options={columns} onChange={(v) => setMapping({ ...mapping, amount: v })} />
              <div className="grid grid-cols-2 gap-2">
                <Select label="مدين" value={mapping.debit} options={columns} onChange={(v) => setMapping({ ...mapping, debit: v })} />
                <Select label="دائن" value={mapping.credit} options={columns} onChange={(v) => setMapping({ ...mapping, credit: v })} />
              </div>
              <div className="col-span-2">
                <Select
                  label="عمود البطاقة (اختياري — ليتعرّف على بطاقاتك)"
                  value={mapping.card}
                  options={columns}
                  onChange={(v) => setMapping({ ...mapping, card: v })}
                />
              </div>
            </div>

            {mapping.amount ? (
              <div className="mt-3">
                <p className="eyebrow">اتجاه المبالغ</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[
                    { key: "expense", label: "الموجب = مصروف" },
                    { key: "income", label: "الموجب = دخل" },
                  ].map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setSignMode(option.key)}
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-all",
                        signMode === option.key
                          ? "border-brand bg-brand text-white"
                          : "border-ink/[0.08] bg-white text-ink-soft hover:border-ink/20",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
              </>
            )}

            {!aiRows && (
              <div className="mt-4 rounded-[20px] border border-dashed border-[#f3b8a6] bg-white px-4 py-3">
                <p className="text-[12.5px] font-bold text-ink">اقرأه بالذكاء الاصطناعي</p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-faint">
                  يقرأ الذكاء الاصطناعي الكشف مهما كان شكله — PDF أو صورة أو تصدير بأعمدة غير معتادة — ويستخرج العمليات
                  منه لتراجعها قبل الاستيراد. استخدمه أيضاً إن لم تتعرّف الأعمدة على كشفك.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={readWithAi}
                  disabled={aiBusy || busy}
                  className="mt-2.5 rounded-full px-4"
                >
                  {aiBusy ? (
                    <Loader2 className="me-2 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="me-2 h-3.5 w-3.5" />
                  )}
                  {aiBusy ? "جارٍ القراءة…" : "اقرأ الكشف بالذكاء الاصطناعي"}
                </Button>
              </div>
            )}

            <div className="mt-4 rounded-[20px] bg-canvas px-4 py-3">
              <p className="text-[12px] font-bold text-ink">
                {transactions.length} عملية جاهزة · مصروف {money(totals.expense)} · دخل {money(totals.income)}
              </p>
              {transactions.length < file.rows.length && (
                <p className="mt-1 text-[11px] text-ink-faint">
                  تجاهلنا {file.rows.length - transactions.length} صفاً بلا تاريخ أو مبلغ صالح.
                </p>
              )}
            </div>

            {file.headers.length > 0 && transactions.length === 0 && (
              <p className="mt-2 rounded-xl bg-rose-soft px-3 py-2 text-[11.5px] font-semibold leading-relaxed text-rose">
                لم نتعرّف على أي عملية في هذا الملف. اختر عمود التاريخ وعمود المبلغ من القوائم أعلاه (أو مدين/دائن)، أو دعه
                يقرأه الذكاء الاصطناعي.
              </p>
            )}

            {transactions.length > 0 && (
              <div className="mt-3 divide-y divide-ink/[0.05]">
                {transactions.slice(0, 4).map((row, index) => (
                  <div key={`${row.date}-${index}`} className="flex items-center justify-between gap-2 py-2 text-[11.5px]">
                    <span className="min-w-0 truncate font-semibold text-ink">{row.merchant}</span>
                    <span className="shrink-0 text-ink-faint">{fmtDate(row.date)}</span>
                    <span className={cn("num shrink-0 font-bold", row.type === "income" ? "text-mint" : "text-ink")}>
                      {money(row.amount, { sign: row.type === "income" })}
                    </span>
                  </div>
                ))}
              </div>
            )}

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

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={runImport} disabled={busy || !transactions.length} className="rounded-full px-5">
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
            {busy ? "جارٍ الاستيراد…" : `استورد ${Math.min(transactions.length, MAX_ROWS)} عملية`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Select({ label, value, options, onChange }) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold text-ink-faint">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-xl border border-ink/[0.1] bg-white px-2 text-[11.5px] font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        {options.map((option) => (
          <option key={option || "none"} value={option}>
            {option || "—"}
          </option>
        ))}
      </select>
    </label>
  );
}