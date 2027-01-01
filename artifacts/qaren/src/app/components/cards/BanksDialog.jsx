// ريال+: «من أي بنك؟» (1 Jan 2027, the owner: «people cant shose the banks they want the cards from»). He ticks
// the banks he wants cards from, and the suggestion is then made from their cards only; none ticked is every bank.
// Beside each bank is what its own best cards would leave him a month on his spending (lib/cards-engine.js,
// banksOf), so he chooses with the price of the choice in front of him. Banks are named in words: the site holds
// no bank's logo file.
import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

const cardsWord = (count) => (count === 1 ? "بطاقة وحدة" : count === 2 ? "بطاقتين" : `${count} بطاقات`);

function Tick({ on }) {
  return (
    <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors", on ? "border-brand bg-brand text-on-brand" : "border-ink/[0.2] bg-white text-transparent")} aria-hidden="true">
      <Check className="h-3.5 w-3.5" strokeWidth={3} />
    </span>
  );
}

export default function BanksDialog({ open, onOpenChange, banks = [], selected = [], onSave }) {
  const [picked, setPicked] = useState(selected);
  const [busy, setBusy] = useState(false);
  const key = selected.join("|");
  useEffect(() => {
    if (open) setPicked(key ? key.split("|") : []);
  }, [open, key]);

  const toggle = (slug) => setPicked((now) => (now.includes(slug) ? now.filter((one) => one !== slug) : [...now, slug]));
  const save = async () => {
    setBusy(true);
    try {
      // Every bank ticked is the same as none: the suggestion is open to all of them.
      await onSave(picked.length === banks.length ? [] : picked);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };
  const row = "focus-ring flex min-h-[56px] w-full items-center gap-3 rounded-[14px] py-2.5 text-start";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[460px]" data-testid="banks-dialog">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-extrabold tracking-tight">من أي بنك تبي بطاقاتك؟</DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">اختر بنك أو أكثر، ونقترح لك من بطاقاته بس. الرقم جنب كل بنك: كم يرجع لك بالشهر لو أخذت بطاقاتك منه لحاله.</DialogDescription>
        </DialogHeader>

        {/* The list scrolls inside the sheet, so «طبّق» stays in reach on a phone. */}
        <div className="max-h-[50vh] divide-y divide-ink/[0.06] overflow-y-auto pe-1">
          <button type="button" aria-pressed={picked.length === 0} onClick={() => setPicked([])} className={row} data-testid="bank-all">
            <Tick on={picked.length === 0} />
            <span className="min-w-0 flex-1 text-[15px] font-extrabold text-ink">كل البنوك</span>
          </button>
          {banks.map((bank) => {
            const on = picked.includes(bank.slug);
            const pays = bank.net >= 1;
            return (
              <button key={bank.slug} type="button" aria-pressed={on} onClick={() => toggle(bank.slug)} className={row} data-testid="bank-row" data-slug={bank.slug} data-net={bank.net}>
                <Tick on={on} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-ink">{bank.name}</span>
                  <span className="block text-[13px] text-ink-faint">{pays ? cardsWord(bank.cards) : bank.cards > 0 ? "ما فيه بطاقة منه ترجّع على صرفك" : "ما بقى منه بطاقة بشروطك"}</span>
                </span>
                {pays && (
                  <span className="shrink-0 text-end">
                    <b className="num block whitespace-nowrap text-[15px] font-black text-ink">{money(bank.net)}</b>
                    <span className="text-[13px] text-ink-faint">بالشهر</span>
                  </span>
                )}
              </button>
            );
          })}
          <p className="py-3 text-[13px] leading-[1.8] text-ink-faint" data-testid="banks-note">
            البنوك اللي مو هنا ما عندها الحين بطاقة نقدر نحسب عائدها بالريال: كاش باك، أو نقاط ينشر بنكها قيمتها النقدية.
          </p>
        </div>

        <div className="mt-1 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={save} disabled={busy} className="rounded-full px-5" data-testid="banks-save">
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
            طبّق
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
