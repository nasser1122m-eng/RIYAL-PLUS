import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

/**
 * Picks the cards the user already holds from the catalog.
 * Adapted for ريال+: each card shows its own picture and what it pays in, and the fee is named.
 */

// 31 Dec 2026: the list grew to cards that pay nothing back (mada cards, wearables) and cards whose bank publishes
// no yearly fee. Neither is called «كاش باك» or «بدون رسوم سنوية»: what is not published is said to be so.
const paysBack = (card) => Object.keys(card).some((key) => key.startsWith("reward_") && key !== "reward_kind" && Number(card[key]) > 0);
const kindOf = (card) => (card.miles_program ? "أميال" : card.points_program ? "نقاط" : paysBack(card) ? "كاش باك" : "بدون عائد منشور");
const feeOf = (card) => (card.fee_known === false ? "الرسوم غير منشورة" : card.annual_fee ? `رسوم سنوية ${money(card.annual_fee)}` : "بدون رسوم سنوية");
const tagOf = (card) => (card.audience === "business" ? " · للشركات" : card.is_active === false ? " · للحاملين الحاليين فقط" : "");
export default function WalletDialog({ open, onOpenChange, catalog = [], selected = [], onSave }) {
  const [picked, setPicked] = useState(selected);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPicked(selected);
      setQuery("");
    }
  }, [open, selected]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return catalog.filter((card) => !needle || `${card.name} ${card.issuer}`.toLowerCase().includes(needle)).slice(0, 40);
  }, [catalog, query]);

  const toggle = (slug) => {
    setPicked((prev) => (prev.includes(slug) ? prev.filter((value) => value !== slug) : [...prev, slug]));
  };

  const save = async () => {
    setBusy(true);
    try {
      await onSave(picked);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-extrabold tracking-tight">أضف بطاقاتك</DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">
            اكتب اسم بنكك أو بطاقتك، واختر كل بطاقة عندك. نقارنها بالمحفظة اللي نقترحها.
          </DialogDescription>
        </DialogHeader>

        <div className="relative mt-1">
          <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="مثال: الراجحي، الأهلي، كاش باك"
            data-testid="wallet-search"
            className="h-11 w-full rounded-full border border-transparent bg-[#FFF4EC] pl-4 pr-11 text-[17px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ink-faint focus-visible:ring-2 focus-visible:ring-brand/40"
          />
        </div>

        <div className="mt-2 max-h-[46vh] divide-y divide-ink/[0.05] overflow-y-auto">
          {rows.map((card) => {
            const active = picked.includes(card.slug);
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => toggle(card.slug)}
                className="flex min-h-[52px] w-full items-center gap-3 py-2.5 text-start"
                data-testid="wallet-row"
              >
                <span
                  className={cn(
                    "grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors",
                    active ? "border-brand bg-brand text-on-brand" : "border-ink/[0.15] bg-white text-transparent",
                  )}
                >
                  <Check className="h-3.5 w-3.5" />
                </span>
                {card.image_url ? (
                  <img src={card.image_url} alt="" loading="lazy" className="h-[34px] w-[54px] shrink-0 rounded-[5px] object-cover" />
                ) : (
                  <span aria-hidden="true" className="h-[34px] w-[54px] shrink-0 rounded-[5px]" style={{ background: `linear-gradient(135deg, ${card.color} 0%, ${card.color}b3 100%)` }} />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-bold text-ink">{card.name}</span>
                  <span className="block truncate text-[13px] text-ink-faint">
                    {card.issuer} · {kindOf(card)} · {feeOf(card)}
                    {tagOf(card)}
                  </span>
                </span>
              </button>
            );
          })}
          {rows.length === 0 && <p className="py-6 text-center text-[13px] text-ink-soft">لا بطاقة بهذا الاسم.</p>}
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={save} disabled={busy} className="rounded-full px-5">
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
            احفظ {picked.length > 0 ? `(${picked.length})` : ""}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}