import { useEffect, useState } from "react";
import { useServerFn } from "@/app/shim/start";
import { Check, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { money } from "@/app/lib/format";
import { answerReview, suggestAlternatives } from "@/app/lib/server-fns";
import { cn } from "@/app/lib/utils";

const CYCLES = [
  { value: "monthly", label: "شهرياً" },
  { value: "yearly", label: "سنوياً" },
  { value: "weekly", label: "أسبوعياً" },
];

/**
 * The reader flags a recurring charge but cannot settle it alone: the user
 * answers "still using it?" and the billing cycle, then we look for a cheaper plan.
 */
export default function ReviewDialog({ open, onOpenChange, items = [], bills, onDone }) {
  const save = useServerFn(answerReview);
  const findAlternatives = useServerFn(suggestAlternatives);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState([]);

  useEffect(() => {
    if (!open) return;
    setIndex(0);
    setFound([]);
    const seed = {};
    for (const item of items) seed[item.id] = { status: "active", cycle: item.cycle || "monthly" };
    setAnswers(seed);
  }, [open, items]);

  const item = items[index];
  const answer = item ? answers[item.id] || { status: "active", cycle: item.cycle || "monthly" } : null;
  const finished = !item;

  const setAnswer = (patch) => setAnswers((prev) => ({ ...prev, [item.id]: { ...answer, ...patch } }));

  const submit = async () => {
    if (!item) return;
    setBusy(true);
    try {
      await save({ data: { id: item.id, status: answer.status, cycle: answer.cycle } });
      if (answer.status === "active" && found.length < 3) {
        try {
          const result = await findAlternatives({ data: { subscriptionId: item.id } });
          const best = (result?.alternatives ?? [])[0];
          if (best) {
            setFound((prev) => [
              ...prev,
              {
                id: item.id,
                name: item.name,
                alternative: best.name,
                price: Number(best.price || 0),
                savings: Number(best.savings_per_year || 0),
              },
            ]);
          }
        } catch {
          /* a cheaper plan is a bonus, never a blocker */
        }
      }
      setIndex((value) => value + 1);
    } catch (error) {
      toast.error("تعذّر حفظ إجاباتك", { description: error?.message });
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    onOpenChange(false);
    onDone?.();
  };

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="text-[19px] font-extrabold tracking-tight">تأكيد ما اكتشفناه</DialogTitle>
          <DialogDescription className="text-[12.5px] leading-relaxed">
            الخصومات المتكررة واضحة، لكن بعض التفاصيل تحتاج إجابتك — ثم نقترح بديلاً أرخص إن وُجد.
          </DialogDescription>
        </DialogHeader>

        {bills?.count > 0 && (
          <div className="rounded-[20px] bg-canvas px-4 py-3">
            <p className="text-[11px] font-extrabold text-ink-faint">فواتير الشهر</p>
            <p className="mt-1 text-[12.5px] font-bold text-ink">
              {bills.count} فاتورة · {money(bills.total)}
            </p>
            <p className="mt-1 truncate text-[11px] text-ink-soft">
              {bills.rows.map((row) => row.merchant).join(" · ")}
            </p>
          </div>
        )}

        {finished ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-[13px] font-extrabold text-ink">
              <Check className="h-4 w-4 text-brand" /> تم حفظ إجاباتك
            </p>
            {found.length === 0 ? (
              <p className="rounded-[20px] bg-canvas px-4 py-3 text-[12px] leading-[1.8] text-ink-soft">
                لم نجد بديلاً أرخص لهذه الخدمات — أنت على سعر تنافسي، وسنراقب أي زيادة لاحقاً.
              </p>
            ) : (
              <div className="divide-y divide-ink/[0.06] rounded-[20px] border border-ink/[0.06]">
                {found.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-bold text-ink">{row.name}</p>
                      <p className="truncate text-[11px] text-ink-soft">
                        بديل: {row.alternative} · {money(row.price)} شهرياً
                      </p>
                    </div>
                    <span className="chip shrink-0 bg-[#F6E6D9] text-[#6B4A2B]">
                      <Sparkles className="h-3 w-3" /> {money(row.savings)} / سنة
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={close} className="rounded-full px-5">
                تم
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-[11px] font-bold text-ink-faint">
              <span>
                {index + 1} من {items.length}
              </span>
              {item.price_increase_pct > 0 && (
                <span className="chip bg-rose-soft text-rose">ارتفع السعر {item.price_increase_pct}%</span>
              )}
            </div>

            <div className="rounded-[22px] bg-canvas p-4">
              <p className="text-[14px] font-extrabold text-ink">{item.name}</p>
              <p className="num mt-1 text-[22px] font-black text-ink">{money(item.amount)}</p>
              <p className="mt-1 text-[11.5px] text-ink-soft">الخصم المتكرر الذي وجدناه في كشوفك</p>
            </div>

            <div>
              <p className="text-[11.5px] font-bold text-ink-faint">هل ما زلت تستخدمه؟</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { value: "active", label: "نعم، أستخدمه" },
                  { value: "cancelled", label: "لا، ألغي الاشتراك" },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setAnswer({ status: option.value })}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-all",
                      answer.status === option.value
                        ? "border-brand bg-brand text-white"
                        : "border-ink/[0.08] bg-white text-ink-soft hover:border-ink/20",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11.5px] font-bold text-ink-faint">كم مرة يُخصم؟</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {CYCLES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setAnswer({ cycle: option.value })}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-all",
                      answer.cycle === option.value
                        ? "border-brand bg-brand text-white"
                        : "border-ink/[0.08] bg-white text-ink-soft hover:border-ink/20",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={close} disabled={busy}>
                لاحقاً
              </Button>
              <Button onClick={submit} disabled={busy} className="rounded-full px-5">
                {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
                {busy ? "جارٍ الحفظ…" : "حفظ ومتابعة"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}