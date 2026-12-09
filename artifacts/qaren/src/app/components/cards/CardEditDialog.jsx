import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { base44 } from "@/app/api/base44Client";
import { CATEGORIES } from "@/app/lib/categories";

export default function CardEditDialog({ card, open, onOpenChange, onSaved }) {
  const [name, setName] = useState("");
  const [fee, setFee] = useState("0");
  const [rates, setRates] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!card) return;
    setName(card.name || "");
    setFee(String(card.annual_fee ?? 0));
    const next = {};
    CATEGORIES.forEach((category) => {
      next[category.key] = String(card[`reward_${category.key}`] ?? 1);
    });
    setRates(next);
  }, [card?.id, open]);

  const save = async () => {
    setBusy(true);
    try {
      const payload = { name: name.trim(), annual_fee: Number(fee) || 0 };
      CATEGORIES.forEach((category) => {
        payload[`reward_${category.key}`] = Number(rates[category.key]) || 0;
      });
      await base44.entities.Card.update(card.id, payload);
      toast.success(`تم تحديث ${payload.name}`);
      onOpenChange(false);
      onSaved?.();
    } catch (error) {
      toast.error("تعذّر تحديث البطاقة", { description: error?.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-extrabold tracking-tight">تعديل مكافآت البطاقة</DialogTitle>
          <DialogDescription className="text-[12.5px]">
            محتوى الكتالوج — حدّث نسب المكافآت لتناسب سوقك.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2 block">
            <span className="eyebrow">اسم البطاقة</span>
            <Input value={name} onChange={(event) => setName(event.target.value)} className="mt-2 h-11 rounded-2xl" />
          </label>
          <label className="col-span-2 block">
            <span className="eyebrow">الرسوم السنوية (ر.س)</span>
            <Input
              type="number"
              min="0"
              value={fee}
              onChange={(event) => setFee(event.target.value)}
              className="mt-2 h-11 rounded-2xl"
            />
          </label>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {CATEGORIES.map((category) => (
            <label key={category.key} className="block">
              <span className="text-[10.5px] font-semibold text-ink-soft">{category.label} %</span>
              <Input
                type="number"
                min="0"
                step="0.5"
                value={rates[category.key] ?? ""}
                onChange={(event) => setRates({ ...rates, [category.key]: event.target.value })}
                className="mt-1 h-10 rounded-xl"
              />
            </label>
          ))}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={save} disabled={busy} className="rounded-full px-5">
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null} حفظ
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}