// ريال+: «ناوي أشترك» (29 Dec 2026, the owner: «زر اذا يبي يسوي التزام جديد بحياته و يقارن قبلها»).
// Before he takes on a commitment he reads the published plans of its kind, the cheapest a month first, after
// saying what he needs where the kind is sold by size. The list is the catalogue's own (lib/new-commitment.ts):
// ordered by price alone, each plan with what it asks besides its price, its company's page and the day we read it.
// «اشتركت فيها» adds the plan to his commitments as the plan it is, so the page goes on watching it for him.
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2, MapPin, Plus } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { base44 } from "@/app/api/base44Client";
import { fmtDate, money, todayISO } from "@/app/lib/format";
import { KIND_ICON } from "@/app/lib/kind-icons";
import { commitmentChoices, manualSubscription } from "@/app/lib/our-engine";
import { cn } from "@/app/lib/utils";
import { NEEDS, newOptions } from "@/lib/new-commitment";
import { brandOf } from "@/lib/subs-catalog";

const price = (value) => money(value, { decimals: Number.isInteger(Math.round(value * 100) / 100) ? 0 : 2 });

/** The company's own logo where the project holds its file; our line icon for the kind where it does not. */
function Logo({ brand, kind }) {
  const [broken, setBroken] = useState(false);
  const logo = brandOf(brand)?.logo;
  const Icon = KIND_ICON[kind] ?? Plus;
  if (logo && !broken) {
    return (
      <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[13px] bg-white shadow-[0_0_0_1px_rgba(56,45,54,0.1)]">
        <img src={logo} alt="" width="44" height="44" decoding="async" onError={() => setBroken(true)} className="h-full w-full object-cover" />
      </span>
    );
  }
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] bg-brand-soft text-brand-deep">
      <Icon className="h-[19px] w-[19px]" strokeWidth={2.1} aria-hidden="true" />
    </span>
  );
}

/** `kind` is one of COMMITMENT_KINDS that lib/new-commitment.ts holds plans for; null closes the sheet. */
export default function NewCommitmentDialog({ kind, onClose, onSaved }) {
  const needs = kind ? NEEDS[kind.id] : null;
  const [need, setNeed] = useState(null);
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    setNeed(null);
    setBusy(null);
  }, [kind]);
  const asked = need ?? needs?.start ?? null;
  const rows = useMemo(() => (kind ? newOptions(kind.id, asked, todayISO()) : []), [kind, asked]);
  const choices = useMemo(() => commitmentChoices(), []);

  const add = async (row) => {
    const choice = choices.find((one) => one.key === row.choice) ?? null;
    // A plan we hold by name carries its own name and price; a gym or home help is written by the seller's name.
    const known = choice?.amount != null;
    const name = known ? choice.label : row.titleAr;
    setBusy(row.key);
    try {
      await base44.entities.Subscription.create(manualSubscription({ name, amount: known ? choice.amount : Math.round(row.monthly * 100) / 100, choice, kind: kind.id }));
      toast.success(`أضفنا ${name}`, { description: "صارت من التزاماتك. حط يوم دفعتها من التقويم." });
      onClose();
      onSaved?.();
    } catch (error) {
      toast.error("تعذّرت الإضافة", { description: error?.message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={Boolean(kind)} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[480px]" data-testid="new-commitment-dialog">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-extrabold tracking-tight">قبل ما تشترك: {kind?.label}</DialogTitle>
          <DialogDescription className="text-[12.5px] leading-relaxed">الباقات المنشورة مرتبة من الأرخص بالشهر. الترتيب بالسعر فقط.</DialogDescription>
        </DialogHeader>

        {needs && (
          <div>
            <p className="text-[12.5px] font-bold text-ink">{needs.askAr}</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={needs.askAr}>
              {needs.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={asked === option.id}
                  onClick={() => setNeed(option.id)}
                  className={cn("focus-ring min-h-[44px] rounded-full border px-4 text-[12.5px] font-bold transition-colors", asked === option.id ? "border-brand bg-brand text-white" : "border-ink/10 bg-white text-ink-soft")}
                  data-testid={`need-${option.id}`}
                >
                  {option.labelAr}
                </button>
              ))}
            </div>
          </div>
        )}

        <ul className="space-y-2.5" data-testid="new-options">
          {rows.map((row, index) => (
            <li key={row.key} className={cn("rounded-[22px] p-3.5", index === 0 ? "border-2 border-brand bg-white" : "bg-[#FFF4EC]")} data-testid="new-option" data-key={row.key} data-monthly={Math.round(row.monthly * 100) / 100}>
              <div className="flex items-start gap-3">
                <Logo brand={row.brand} kind={kind.id} />
                <div className="min-w-0 flex-1">
                  {index === 0 && <span className="chip mb-1 bg-[#FFE9B8] !py-0.5 text-[#7A4F00]">الأرخص</span>}
                  <p className="text-[14px] font-extrabold leading-[1.5] text-ink">{row.titleAr}</p>
                  {row.lineAr && <p className="mt-0.5 text-[12px] leading-[1.7] text-ink-soft">{row.lineAr}</p>}
                </div>
                <p className="shrink-0 text-end">
                  <b className="num block whitespace-nowrap text-[17px] font-black leading-[1.3] text-ink">{price(row.monthly)}</b>
                  <span className="text-[11px] text-ink-faint">بالشهر</span>
                </p>
              </div>
              {(!row.payAr.endsWith("بالشهر") || row.payAr.startsWith("من ")) && <p className="mt-2 text-[12px] font-bold text-ink">تدفعها: {row.payAr}</p>}
              {row.noteAr && <p className="mt-1.5 text-[11.5px] leading-[1.8] text-ink-soft">{row.noteAr}</p>}
              <button type="button" onClick={() => add(row)} disabled={Boolean(busy)} className="btn-dark focus-ring mt-2.5 min-h-[46px] w-full" data-testid="new-add">
                {busy === row.key ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />} اشتركت فيها، أضفها لالتزاماتي
              </button>
              <div className="mt-2 flex gap-2">
                {row.source && (
                  <a href={row.source} target="_blank" rel="noopener noreferrer" className="btn-soft focus-ring min-h-[44px] flex-1 !bg-white !px-3 !text-[12.5px]" data-testid="new-source">
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> صفحة الشركة
                  </a>
                )}
                {row.maps && (
                  <a href={row.maps} target="_blank" rel="noopener noreferrer" className="btn-soft focus-ring min-h-[44px] flex-1 !bg-white !px-3 !text-[12.5px]">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> أقرب فرع لك
                  </a>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-ink-faint">قرأنا السعر {fmtDate(row.readOn)}</p>
            </li>
          ))}
          {rows.length === 0 && <li className="py-6 text-center text-[13px] text-ink-soft">ما عندنا باقة منشورة بهذا الحجم.</li>}
        </ul>

        <p className="text-[11.5px] leading-[1.9] text-ink-faint">الأسعار من صفحات الشركات يوم قرأناها، والسعر والشروط الفعلية عند الشركة. نقترح بس، والاشتراك تسويه أنت.</p>
      </DialogContent>
    </Dialog>
  );
}
