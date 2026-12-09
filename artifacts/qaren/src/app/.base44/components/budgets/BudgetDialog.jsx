import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { base44 } from "@/app/api/base44Client";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";

export default function BudgetDialog({ open, onOpenChange, row, onSaved }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const meta = row ? categoryMeta(row.category) : categoryMeta("other");

  useEffect(() => {
    setValue(row?.limit ? String(row.limit) : "");
  }, [row?.category, row?.limit, open]);

  const save = async () => {
    const limit = Number(value);
    if (!Number.isFinite(limit) || limit <= 0) {
      toast.error("أدخل سقفاً شهرياً أكبر من صفر");
      return;
    }
    setBusy(true);
    try {
      if (row.budgetId) {
        await base44.entities.Budget.update(row.budgetId, { monthly_limit: limit });
      } else {
        await base44.entities.Budget.create({ category: row.category, monthly_limit: limit, alert_at: 80 });
      }
      toast.success(`تم حفظ ميزانية ${meta.label}`);
      onOpenChange(false);
      onSaved?.();
    } catch (error) {
      toast.error("تعذّر حفظ الميزانية", { description: error?.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!row?.budgetId) return;
    setBusy(true);
    try {
      await base44.entities.Budget.delete(row.budgetId);
      toast.success(`تمت إزالة ميزانية ${meta.label}`);
      onOpenChange(false);
      onSaved?.();
    } catch (error) {
      toast.error("تعذّر إزالة الميزانية", { description: error?.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[26px] sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[18px] font-extrabold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-full" style={{ background: meta.tint }}>
              <meta.Icon className="h-4 w-4" style={{ color: meta.ink }} />
            </span>
            ميزانية {meta.label}
          </DialogTitle>
          <DialogDescription className="text-[12.5px]">
            {row?.spent ? `${money(row.spent)} أُنفقت حتى الآن هذا الشهر.` : "لا إنفاق في هذه الفئة بعد."}
          </DialogDescription>
        </DialogHeader>

        <label className="mt-1 block">
          <span className="eyebrow">السقف الشهري (ر.س)</span>
          <Input
            type="number"
            min="0"
            step="50"
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="1200"
            className="mt-2 h-12 rounded-2xl text-[16px] font-semibold"
          />
        </label>

        <div className="mt-3 flex flex-wrap gap-2">
          {[500, 1000, 2000, 3000].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setValue(String(preset))}
              className="rounded-full bg-canvas px-3 py-1.5 text-[11.5px] font-semibold text-ink-soft transition-colors hover:bg-brand-soft hover:text-brand-deep"
            >
              {money(preset)}
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          {row?.budgetId ? (
            <Button variant="ghost" onClick={remove} disabled={busy} className="rounded-full text-rose hover:bg-rose-soft hover:text-rose">
              <Trash2 className="me-1.5 h-3.5 w-3.5" /> إزالة
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              إلغاء
            </Button>
            <Button onClick={save} disabled={busy} className="rounded-full px-5">
              {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null} حفظ
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}