// ريال+: a commitment he types himself. Picked from the catalogue, the engine knows the service and looks for
// a cheaper plan of the same one; typed freely, it is followed and nothing is offered for it.
import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { base44 } from "@/app/api/base44Client";
import { money } from "@/app/lib/format";
import { commitmentChoices, manualSubscription } from "@/app/lib/our-engine";
import { cn } from "@/app/lib/utils";

const CYCLES = [
  { value: "monthly", label: "شهري" },
  { value: "yearly", label: "سنوي" },
  { value: "weekly", label: "أسبوعي" },
];

const plain = (text) => String(text || "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

export default function SubscriptionAddDialog({ open, onOpenChange, onSaved }) {
  const choices = useMemo(() => commitmentChoices(), []);
  const [name, setName] = useState("");
  const [choice, setChoice] = useState(null);
  const [amount, setAmount] = useState("");
  const [cycle, setCycle] = useState("monthly");
  const [renewal, setRenewal] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setChoice(null);
    setAmount("");
    setCycle("monthly");
    setRenewal("");
  }, [open]);

  const asked = plain(name);
  const matches = choice || asked.length < 2 ? [] : choices.filter((row) => plain(`${row.label} ${row.group} ${row.words || ""}`).includes(asked)).slice(0, 6);

  const pick = (row) => {
    setChoice(row);
    setName(row.label);
    if (row.amount != null) setAmount(String(row.amount));
    setCycle("monthly");
  };

  const save = async () => {
    const price = Number(amount);
    if (name.trim().length < 2) return toast.error("اكتب اسم الالتزام");
    if (!Number.isFinite(price) || price <= 0) return toast.error("أدخل مبلغاً أكبر من صفر");
    setBusy(true);
    try {
      await base44.entities.Subscription.create(manualSubscription({ name, amount: price, cycle, next: renewal, choice }));
      toast.success(`أضفنا ${name.trim()}`);
      onOpenChange(false);
      onSaved?.();
    } catch (error) {
      toast.error("تعذّرت الإضافة", { description: error?.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[440px]" data-testid="add-sub-dialog">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-extrabold tracking-tight">أضف التزام</DialogTitle>
          <DialogDescription className="text-[12.5px] leading-relaxed">
            اكتب اسم الخدمة واخترها من القائمة، ونشوف لك إذا عندنا باقة أرخص لنفس الخدمة.
          </DialogDescription>
        </DialogHeader>

        <label className="block">
          <span className="eyebrow">الخدمة</span>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <Input
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setChoice(null);
              }}
              placeholder="مثال: نتفلكس، stc، النادي"
              className="h-11 rounded-2xl ps-10 font-semibold"
              data-testid="add-sub-name"
            />
          </div>
        </label>

        {matches.length > 0 && (
          <div className="mt-2 space-y-1.5" data-testid="add-sub-matches">
            {matches.map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => pick(row)}
                className="focus-ring flex w-full items-center justify-between gap-3 rounded-2xl bg-[#FFF4EC] px-3.5 py-2.5 text-start"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-bold text-ink">{row.label}</span>
                  <span className="block text-[11px] text-ink-faint">{row.group}</span>
                </span>
                {row.amount != null && <span className="num shrink-0 text-[12.5px] font-bold text-ink-soft">{money(row.amount, { decimals: 2 })}</span>}
              </button>
            ))}
          </div>
        )}

        {choice && (
          <p className="mt-2 flex items-center gap-1.5 text-[11.5px] font-bold text-[#1F8A5B]" data-testid="add-sub-known">
            <Check className="h-3.5 w-3.5" /> نعرف هذي الخدمة، ونقارنها بأسعار الشركة المنشورة.
          </p>
        )}
        {!choice && asked.length >= 2 && matches.length === 0 && (
          <p className="mt-2 text-[11.5px] leading-[1.8] text-ink-faint">ما عندنا أسعار لهذي الخدمة. نضيفها ونتابعها معك، بدون اقتراح بديل.</p>
        )}

        <label className="mt-3 block">
          <span className="eyebrow">المبلغ اللي تدفعه (ر.س)</span>
          <Input
            type="number"
            step="0.01"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="mt-2 h-11 rounded-2xl font-semibold"
            data-testid="add-sub-amount"
          />
        </label>

        <div className="mt-3">
          <span className="eyebrow">كل كم تدفعه</span>
          <div className="mt-2 flex gap-2">
            {CYCLES.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setCycle(option.value)}
                className={cn(
                  "flex-1 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-all",
                  cycle === option.value ? "border-brand bg-brand text-white" : "border-ink/[0.08] bg-white text-ink-soft hover:border-ink/20",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <label className="mt-3 block">
          <span className="eyebrow">الدفعة الجاية (اختياري)</span>
          <Input type="date" value={renewal} onChange={(event) => setRenewal(event.target.value)} className="mt-2 h-11 rounded-2xl" />
        </label>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={save} disabled={busy} className="rounded-full px-5" data-testid="add-sub-save">
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null} أضف
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
