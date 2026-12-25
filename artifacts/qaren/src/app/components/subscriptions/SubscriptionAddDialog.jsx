// ريال+: a commitment he adds himself, inside the kind he tapped (phone bill, gym, …).
// Where we hold published prices for the kind, he picks his plan from them and the engine looks for a cheaper
// one of the same service. Where we hold none, it is written down and followed, and the sheet says so.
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
import { cleanMonths, MAX_MONTHS, MIN_MONTHS } from "@/lib/cycle";

const CYCLES = [
  { value: "monthly", label: "شهري" },
  { value: "yearly", label: "سنوي" },
  { value: "weekly", label: "أسبوعي" },
  // 25 Dec 2026: a gym is paid every three or six months; «أخرى» asks him how many.
  { value: "months", label: "أخرى" },
];

// How people write these names in Arabic, for a name typed under «غير ذلك» (the catalogue's own words are the Latin
// ones a bank statement shows).
const TYPED = {
  canva: "كانفا",
  "microsoft-365": "مايكروسوفت اوفيس وورد",
  "google-one": "قوقل جوجل ون تخزين",
  icloud: "ايكلاود اي كلاود تخزين ابل",
  "ps-plus": "بلايستيشن بلاي ستيشن سوني",
  xbox: "اكس بوكس",
  "amazon-prime": "امازون برايم",
  "noon-one": "نون ون",
  adobe: "ادوبي فوتوشوب",
};

const plain = (text) => String(text || "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

/** `kind` is one of COMMITMENT_KINDS, or null while the sheet is closed. */
export default function SubscriptionAddDialog({ kind, onClose, onSaved }) {
  const all = useMemo(() => commitmentChoices(), []);
  const choices = useMemo(() => (kind ? all.filter((row) => row.kind === kind.id) : []), [all, kind]);
  const single = choices.length === 1 ? choices[0] : null;

  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [cycle, setCycle] = useState("monthly");
  const [months, setMonths] = useState("");
  const [next, setNext] = useState(""); // the next day it is paid, if he says: it puts the commitment on the calendar
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!kind) return;
    setQuery("");
    setChoice(single);
    setName(single ? single.label : "");
    setAmount("");
    setCycle("monthly");
    setMonths("");
    setNext("");
  }, [kind, single]);

  const asked = plain(query);
  const shown = choices.filter((row) => !asked || plain(`${row.label} ${row.words || ""}`).includes(asked));
  const picking = choices.length > 1 && !choice;
  const free = choices.length === 0;
  // 25 Dec 2026, the owner: «اي التزام ينحط لازم فيه توفير الا لو مرة ما فيه». A tester typed «Canva» under «غير ذلك»
  // and was told we hold no price for it, while its published price is in the catalogue (the kinds of software,
  // storage, games and memberships are off the list he picks from, not out of the catalogue). A name he types here
  // is looked up among every plan we hold; picked, the commitment is that plan and the engine weighs it as any other.
  const typed = plain(name);
  const known = free && kind?.id === "other" && !choice && typed.length >= 2 ? all.filter((row) => plain(`${row.label} ${row.words || ""} ${TYPED[String(row.key).split(":")[1]] || ""}`).includes(typed)).slice(0, 6) : [];

  const pick = (row) => {
    setChoice(row);
    setName(row.label);
    setAmount(row.amount != null ? String(row.amount) : "");
  };

  const save = async () => {
    const price = Number(amount);
    if (name.trim().length < 2) return toast.error("اكتب الاسم");
    if (!Number.isFinite(price) || price <= 0) return toast.error("أدخل مبلغاً أكبر من صفر");
    const everyMonths = cycle === "months" ? cleanMonths(months) : null;
    if (cycle === "months" && !everyMonths) return toast.error(`اكتب عدد الشهور، من ${MIN_MONTHS} إلى ${MAX_MONTHS}`);
    setBusy(true);
    try {
      await base44.entities.Subscription.create(manualSubscription({ name, amount: price, cycle, everyMonths, next: next || null, choice, kind: kind.id }));
      toast.success(`أضفنا ${name.trim()}`);
      onClose();
      onSaved?.();
    } catch (error) {
      toast.error("تعذّرت الإضافة", { description: error?.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={Boolean(kind)} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[440px]" data-testid="add-sub-dialog">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-extrabold tracking-tight">{kind?.label}</DialogTitle>
          <DialogDescription className="text-[12.5px] leading-relaxed">
            {picking && "اختر باقتك من القائمة، ونشوف لك إذا فيه أرخص."}
            {!picking && !free && "اكتب كم تدفع، ونشوف لك إذا فيه أرخص."}
            {free && kind?.id === "other" && "اكتب اسمه. إذا عندنا أسعاره نشوف لك أرخص، وإذا ما عندنا نكتبه ونتابعه معك."}
            {free && kind?.id !== "other" && "ما عندنا أسعار لهذا النوع بعد. نكتبه ونتابعه معك، بدون اقتراح بديل."}
          </DialogDescription>
        </DialogHeader>

        {picking && (
          <>
            {choices.length > 8 && (
              <div className="relative">
                <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم الشركة أو الباقة" className="h-11 rounded-2xl ps-10 font-semibold" data-testid="add-sub-search" />
              </div>
            )}
            <div className="max-h-[52vh] space-y-1.5 overflow-y-auto" data-testid="add-sub-matches">
              {shown.map((row) => (
                <button key={row.key} type="button" onClick={() => pick(row)} className="focus-ring flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl bg-[#FFF4EC] px-3.5 py-2.5 text-start">
                  <span className="min-w-0 truncate text-[13px] font-bold text-ink">{row.label}</span>
                  {row.amount != null && <span className="num shrink-0 text-[12.5px] font-bold text-ink-soft">{money(row.amount, { decimals: 2 })}</span>}
                </button>
              ))}
              {shown.length === 0 && <p className="py-5 text-center text-[12px] text-ink-soft">ما لقينا باقة بهذا الاسم.</p>}
            </div>
          </>
        )}

        {!picking && (
          <>
            {choice && (choices.length > 1 || free) && (
              <button type="button" onClick={() => setChoice(null)} className="focus-ring flex w-full items-center justify-between gap-3 rounded-2xl bg-[#FFF4EC] px-3.5 py-3 text-start" data-testid="add-sub-known">
                <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-bold text-ink">
                  <Check className="h-4 w-4 shrink-0 text-[#1F8A5B]" />
                  <span className="truncate">{choice.label}</span>
                </span>
                <span className="shrink-0 text-[11.5px] font-bold text-brand-deep">غيّر</span>
              </button>
            )}

            {free && !choice && (
              <label className="block">
                <span className="eyebrow">الاسم</span>
                <Input value={name} onChange={(event) => setName(event.target.value)} placeholder={kind?.id === "meals" ? "مثال: اشتراك وجبات صحية" : "مثال: قسط، اشتراك، رسوم"} className="mt-2 h-11 rounded-2xl font-semibold" data-testid="add-sub-name" />
              </label>
            )}
            {known.length > 0 && (
              <div className="space-y-1.5" data-testid="add-sub-known-matches">
                <p className="text-[11.5px] font-bold text-ink-soft">نعرف أسعار هذي. اختر اللي عندك:</p>
                {known.map((row) => (
                  <button key={row.key} type="button" onClick={() => pick(row)} className="focus-ring flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-[#F0DCCF] bg-white px-3.5 py-2.5 text-start shadow-soft">
                    <span className="min-w-0 truncate text-[13px] font-bold text-ink">{row.label}</span>
                    {row.amount != null && <span className="num shrink-0 text-[12.5px] font-bold text-ink-soft">{money(row.amount, { decimals: 2 })}</span>}
                  </button>
                ))}
              </div>
            )}

            <label className="block">
              <span className="eyebrow">كم تدفع (ر.س)</span>
              <Input type="number" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className="mt-2 h-11 rounded-2xl font-semibold" data-testid="add-sub-amount" />
            </label>

            <div>
              <span className="eyebrow">كل كم تدفعه</span>
              <div className="mt-2 flex gap-2">
                {CYCLES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setCycle(option.value)}
                    className={cn(
                      "min-h-[40px] flex-1 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-all",
                      cycle === option.value ? "border-brand bg-brand text-white" : "border-ink/[0.08] bg-white text-ink-soft hover:border-ink/20",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {cycle === "months" && (
                <label className="mt-3 block">
                  <span className="eyebrow">يتكرر كل كم شهر؟</span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={MIN_MONTHS}
                    max={MAX_MONTHS}
                    step="1"
                    placeholder="مثال: 3"
                    value={months}
                    onChange={(event) => setMonths(event.target.value)}
                    className="mt-2 h-11 rounded-2xl font-semibold"
                    data-testid="add-sub-months"
                  />
                  <span className="mt-1.5 block text-[11.5px] leading-[1.7] text-ink-soft">مثلاً اشتراك نادي كل 3 أو 6 شهور. اكتب السعر اللي تدفعه في كل مرة.</span>
                </label>
              )}
            </div>

            {/* 24 Dec 2026: asked, never required. With it the commitment shows on its day in the month's calendar. */}
            <label className="block">
              <span className="eyebrow">متى الدفعة الجاية؟ (اختياري)</span>
              <Input type="date" value={next} onChange={(event) => setNext(event.target.value)} className="mt-2 h-11 rounded-2xl" data-testid="add-sub-next" />
              <span className="mt-1.5 block text-[11.5px] leading-[1.7] text-ink-soft">عشان يطلع في تقويمك على يومه. وتقدر تحطّه بعدين من التقويم نفسه.</span>
            </label>

            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose} disabled={busy}>
                إلغاء
              </Button>
              <Button onClick={save} disabled={busy} className="rounded-full px-5" data-testid="add-sub-save">
                {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null} أضف
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
