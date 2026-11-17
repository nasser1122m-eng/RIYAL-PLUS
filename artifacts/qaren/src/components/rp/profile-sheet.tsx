import { useState, useSyncExternalStore } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useAuth } from "@clerk/react";
import { X } from "lucide-react";
import { Link } from "wouter";
import { useMySpending } from "@/hooks/use-my-spending";
import { useCardValues } from "@/hooks/use-card-values";
import { DEFAULT_SALARY, DEFAULT_SPEND, SALARY_NOT_ASKED, SPEND_CATEGORIES } from "@/lib/spending";
import { SPEND_CATEGORY_LABELS } from "@/lib/labels";
import { formatSAR } from "@/lib/format";
import "./value.css";
import { SALARY_QUESTIONS } from "@/lib/features";

let open = false;
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();
function setOpen(value: boolean) { open = value; listeners.forEach(fn => fn()); }
export function openProfileSheet() {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  setOpen(true);
}
export function ProfileSheetHost() {
  const visible = useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => open, () => false);
  return <Dialog.Root open={visible} onOpenChange={setOpen}><Dialog.Portal>
    <Dialog.Overlay className="rp-public-portal rp-profile-overlay" />
    <Dialog.Content dir="rtl" lang="ar" className="rp-public-portal rp-profile-sheet" onCloseAutoFocus={e => { e.preventDefault(); opener?.focus(); }}>
      <Dialog.Close className="rp-profile-close" aria-label="إغلاق"><X size={20} aria-hidden /></Dialog.Close>
      <Dialog.Title className="rp-h3">إنفاقك الشهري</Dialog.Title>
      <Dialog.Description className="rp-profile-description">أدخل إنفاقك لنحسب قيمة البطاقات لك بعد الرسوم.</Dialog.Description>
      {visible && <ProfileForm />}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
function ProfileForm() {
  const store = useMySpending();
  const { isSignedIn } = useAuth();
  const { disclaimerAr } = useCardValues();
  // No saved profile yet: start from the same typical profile the site uses for «لإنفاق نموذجي» figures, so visitors adjust instead of typing every field.
  const [salary, setSalary] = useState(store.profile?.monthlySalary ?? DEFAULT_SALARY);
  const [spend, setSpend] = useState(() => {
    if (!store.profile) return { ...DEFAULT_SPEND };
    const known = store.profile.dining + store.profile.travel + store.profile.groceries + store.profile.fuel + store.profile.online + store.profile.shopping + store.profile.international;
    return Object.fromEntries(SPEND_CATEGORIES.map(k => [k, k === "other" ? Math.max(0, store.monthlyTotal - known) : store.profile?.[k] ?? 0])) as Record<typeof SPEND_CATEGORIES[number], number>;
  });
  const total = Object.values(spend).reduce((a, b) => a + b, 0);
  return <form className="rp-profile-form" onSubmit={e => {
    e.preventDefault();
    if (total > 1_000_000) return;
    store.save({ monthlySalary: SALARY_QUESTIONS ? salary : SALARY_NOT_ASKED, monthlySpend: total, dining: spend.dining, travel: spend.travel, groceries: spend.groceries, fuel: spend.fuel, online: spend.online, shopping: spend.shopping, international: spend.international });
    setOpen(false);
  }}>
    {!store.profile && <p className="rp-value-note">بدأنا بأرقام إنفاق نموذجي، عدّلها لتناسبك ثم احفظ.</p>}
    {SALARY_QUESTIONS && <label className="rp-profile-field">الراتب الشهري (ريال)<input type="number" inputMode="decimal" dir="ltr" min={0} max={1_000_000} step="any" required value={salary} onChange={e => setSalary(Number(e.target.value))} /></label>}
    <div className="rp-profile-fields">{SPEND_CATEGORIES.map(k => <label className="rp-profile-field" key={k}>{SPEND_CATEGORY_LABELS[k]} (ريال)<input type="number" inputMode="decimal" dir="ltr" min={0} max={1_000_000} step="any" required value={spend[k]} onChange={e => setSpend(s => ({ ...s, [k]: Number(e.target.value) }))} /></label>)}</div>
    <div className="rp-profile-total"><span>إجمالي الإنفاق الشهري</span><strong>{formatSAR(total)}</strong></div>
    {total > 1_000_000 && <p role="alert" className="rp-value-error">إجمالي الإنفاق يجب ألا يتجاوز 1,000,000 ريال.</p>}
    {store.syncError && <p role="alert" className="rp-value-error">{store.syncError}</p>}
    <div className="rp-profile-actions"><button type="submit" className="btn-primary" disabled={total > 1_000_000}>احفظ إنفاقي</button><button type="button" className="btn-ghost" onClick={() => { store.clear(); setOpen(false); }}>مسح</button></div>
    <p className="rp-value-note">{isSignedIn ? "يُحفظ في حسابك" : "يُحفظ على هذا الجهاز فقط"} · <Link href="/privacy#spending" className="underline underline-offset-4" data-testid="link-spending-privacy" onClick={() => setOpen(false)}>ما الذي نحفظه وكيف تحذفه</Link></p>
    <p className="rp-value-note">{disclaimerAr || "القيم تقديرية حسب الشروط المنشورة، تحقق من أحدث التفاصيل لدى الجهة المصدرة"}</p>
    {isSignedIn && <p className="rp-value-note">المسح يزيل النسخة من هذا الجهاز فقط، ولا يحذف النسخة المحفوظة في الحساب.</p>}
  </form>;
}
