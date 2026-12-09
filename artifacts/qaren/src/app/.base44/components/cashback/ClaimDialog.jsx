import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@/app/shim/start";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/app/api/base44Client";
import { Image } from "@/app/components/ui/image";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { readBill, submitCashback } from "@/app/lib/cashback-fns";
import { CATEGORY_LABEL, POTS, POT_LABEL } from "@/app/lib/cashback-meta";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

export default function ClaimDialog({ open, onOpenChange, partners, partner, destination, onDone }) {
  const readBillFn = useServerFn(readBill);
  const submitFn = useServerFn(submitCashback);
  const fileRef = useRef(null);

  const [partnerId, setPartnerId] = useState("");
  const [pot, setPot] = useState("travel");
  const [total, setTotal] = useState("");
  const [merchant, setMerchant] = useState("");
  const [fileUri, setFileUri] = useState(null);
  const [preview, setPreview] = useState(null);
  const [reading, setReading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setPartnerId(partner?.id || "");
    setPot(destination || "travel");
    setTotal("");
    setMerchant("");
    setFileUri(null);
    setPreview(null);
    setError(null);
  }, [open, partner, destination]);

  const selected = partners.find((entry) => entry.id === partnerId);
  const rate = Number(selected?.cashback_pct || 0);
  const expected = Math.round((Number(total) || 0) * rate) / 100;

  async function onFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setReading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      setFileUri(file_uri);
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri });
      setPreview(signed_url);
      const result = await readBillFn({ data: { file_uri } });
      if (result.total > 0) {
        setTotal(String(result.total));
        setMerchant(result.merchant || "");
      } else {
        setError("ما قدرنا نقرأ المبلغ من الصورة — اكتبه تحت.");
      }
    } catch (err) {
      setError("تعذّر رفع الفاتورة، جرّب صورة أوضح.");
    } finally {
      setReading(false);
    }
  }

  async function submit() {
    if (!partnerId) return setError("اختر الشريك أولاً.");
    if (!(Number(total) > 0)) return setError("أدخل مبلغ الفاتورة.");

    setError(null);
    setSubmitting(true);
    try {
      const result = await submitFn({
        data: {
          partner_id: partnerId,
          total: Number(total),
          destination: pot,
          bill_file_uri: fileUri || undefined,
          merchant: merchant || undefined,
        },
      });
      toast.success(`أضفنا ${money(result.cashback, { decimals: 2 })} إلى حساب ${POT_LABEL[pot]}`);
      onDone?.();
      onOpenChange(false);
    } catch (err) {
      setError("تعذّر تسجيل الفاتورة، جرّب مرة ثانية.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-black text-ink">ارفع فاتورة واستلم كاش باك</DialogTitle>
          <DialogDescription className="text-[12px] leading-relaxed text-ink-soft">
            نقرأ المبلغ من الصورة تلقائياً، وأنت تختار وين يروح الكاش باك.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-[11.5px] font-bold text-ink-soft">الشريك</p>
            <select
              value={partnerId}
              onChange={(event) => setPartnerId(event.target.value)}
              className="focus-ring w-full rounded-2xl border border-ink/10 bg-white px-3 py-2.5 text-[13px] font-semibold text-ink"
            >
              <option value="">اختر الشريك</option>
              {partners.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name_ar} · {CATEGORY_LABEL[entry.category] || entry.category} · {entry.cashback_pct}%
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 rounded-[22px] bg-canvas p-3">
            {preview ? (
              <Image src={preview} alt="صورة الفاتورة" className="h-16 w-16 shrink-0 rounded-xl" fittingType="fill" />
            ) : (
              <span className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-white text-brand">
                <Camera className="h-6 w-6" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={reading}
                className="btn-soft disabled:opacity-60"
              >
                {reading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                {reading ? "نقرأ الفاتورة…" : preview ? "استبدل الصورة" : "صورة الفاتورة"}
              </button>
              <p className="mt-1.5 text-[10px] text-ink-faint">تُحفظ الصورة بشكل خاص، ولا تُعرض لأحد غيرك.</p>
            </div>
            <input ref={fileRef} type="file" accept="image/*" onChange={onFile} className="hidden" />
          </div>

          <div>
            <p className="mb-1.5 text-[11.5px] font-bold text-ink-soft">مبلغ الفاتورة (ر.س)</p>
            <Input
              type="number"
              inputMode="decimal"
              min="1"
              step="0.01"
              value={total}
              onChange={(event) => setTotal(event.target.value)}
              placeholder="0.00"
              className="h-11 rounded-2xl text-[14px] font-bold"
            />
          </div>

          <div>
            <p className="mb-1.5 text-[11.5px] font-bold text-ink-soft">وين يروح الكاش باك؟</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {POTS.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPot(key)}
                  className={cn(
                    "focus-ring flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[11.5px] font-bold transition-colors",
                    pot === key
                      ? "border-brand bg-brand-soft text-brand-deep"
                      : "border-ink/10 bg-white text-ink-soft hover:border-brand/40",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {rate > 0 && (
            <div className="flex items-center justify-between rounded-2xl bg-[#E9F7EF] px-4 py-3">
              <p className="text-[11.5px] font-bold text-[#0F7B4E]">كاش باك متوقع · {rate}%</p>
              <p className="num text-[16px] font-black text-[#0F7B4E]">{money(expected, { decimals: 2 })}</p>
            </div>
          )}

          {error && <p className="text-[11.5px] font-semibold text-destructive">{error}</p>}

          <button type="button" onClick={submit} disabled={submitting} className="btn-coral w-full">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {submitting ? "نسجّل الفاتورة…" : "أكّد الكاش باك"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}