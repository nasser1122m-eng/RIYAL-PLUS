import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useListCards } from "@workspace/api-client-react";
import { KButton, KSheet } from "@/components/kit";
import { shortCardName } from "@/lib/offer-words";
import { EVERY, blank, loadCommit, saveCommit, type Commitment, type Every } from "@/lib/commitments";
import { DAILY_CATS, DAILY_MAX_AMOUNT, budgetOf, cycleOf, loadDaily, newId, riyadhNow, saveDaily, type DailyCat, type DailyState } from "@/lib/daily";
import { loadChoice, num } from "@/lib/my-wallet";

/**
 * V4: adding by hand, in the new look (5 Dec 2026, the owner: «شيل الصفحات القديمه… خلاص شيلها من الموقع»). Until
 * now «أضف مصروف», «تعديل الميزانية» and «أضف اشتراك» opened the older pages. Each is a small window on the page he is
 * on, and keeps what the older page kept, in the same place on his device (lib/daily.ts, lib/commitments.ts): a
 * purchase's amount, shop, kind and card; a budget for each kind; a commitment's name, amount, how often and its next
 * day. Nothing else is asked: no card's number, no account, no salary.
 *
 * A commitment can be opened again, changed, or taken off his list. What the older pages did beyond that (a bill's
 * history, marking a payment made, moving to a cheaper plan with one press, a purchase pasted from a bank's message,
 * changing or removing a purchase) is not here yet.
 */
const amountOf = (raw: string): number | null => {
  const n = Number(raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٬\s]/g, "").replace("٫", "."));
  return Number.isFinite(n) && n > 0 && n <= DAILY_MAX_AMOUNT ? Math.round(n * 100) / 100 : null;
};
const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="v4f-field"><span>{label}</span>{children}</label>
);
/** Every save also notes this month's budget, as the older page did (pages/daily.tsx): a past month is read against the budget he had then. */
const keepDaily = (raw: DailyState): boolean => saveDaily(raw.set ? { ...raw, budgets: { ...raw.budgets, [cycleOf(riyadhNow().slice(0, 10), raw.startDay).start]: budgetOf(raw.limits) } } : raw);

/** «أضف مصروف»: one purchase by his hand. */
export function AddSpendSheet({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (v: boolean) => void; onSaved: () => void }) {
  const wallet = useMemo(loadChoice, []);
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  const cards = useMemo(() => wallet.ids.flatMap((id) => { const c = catalogue.find((x) => x.id === id); return c ? [{ id: c.id, name: shortCardName(c.nameAr, c.bank?.slug) }] : []; }), [wallet.ids, catalogue]);
  const [amount, setAmount] = useState("");
  const [merchant, setMerchant] = useState("");
  const [cat, setCat] = useState<DailyCat>("groceries");
  const [cardId, setCardId] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (open) { setAmount(""); setMerchant(""); setCat("groceries"); setCardId(null); setFailed(false); } }, [open]);
  const sar = amountOf(amount);
  const save = () => {
    if (sar == null) return;
    const state = loadDaily();
    const ok = keepDaily({ ...state, txs: [...state.txs, { id: newId(), amount: sar, merchant: merchant.trim().slice(0, 60) || "مصروف", at: riyadhNow(), cat, cardId, src: "manual" }] });
    if (!ok) return setFailed(true);
    onOpenChange(false);
    onSaved();
  };
  return (
    <KSheet open={open} onOpenChange={onOpenChange} title="أضف مصروف" line="المبلغ والمحل والبند، والبطاقة لو تبي نحسب لك كم ضاع."
      foot={<KButton block disabled={sar == null} onClick={save} testId="v4-spend-save">أضف المصروف</KButton>}>
      <div className="v4f" data-testid="v4-spend-form">
        <Field label="المبلغ (ريال)"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" data-testid="v4-spend-amount" /></Field>
        <Field label="المحل"><input value={merchant} onChange={(e) => setMerchant(e.target.value)} maxLength={60} placeholder="مثال: بقالة الحي" data-testid="v4-spend-merchant" /></Field>
        <Field label="البند"><select value={cat} onChange={(e) => setCat(e.target.value as DailyCat)} data-testid="v4-spend-cat">{DAILY_CATS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
        <Field label="دفعت بـ"><select value={cardId ?? ""} onChange={(e) => setCardId(e.target.value ? Number(e.target.value) : null)} data-testid="v4-spend-card"><option value="">ما أحدد</option>{cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        {failed && <p className="v4f-warn" role="alert">ما قدرنا نحفظه على هذا الجهاز.</p>}
      </div>
    </KSheet>
  );
}

/** «تعديل الميزانية»: a limit for each kind; their sum is the month's budget. */
export function BudgetSheet({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (v: boolean) => void; onSaved: () => void }) {
  const [limits, setLimits] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (open) { const now = loadDaily().limits; setLimits(Object.fromEntries(DAILY_CATS.map((c) => [c.key, now[c.key] > 0 ? String(now[c.key]) : ""]))); setFailed(false); } }, [open]);
  const read = Object.fromEntries(DAILY_CATS.map((c) => [c.key, Math.round(amountOf(limits[c.key] ?? "") ?? 0)])) as Record<DailyCat, number>;
  const total = budgetOf(read);
  const save = () => {
    if (total <= 0) return;
    const ok = keepDaily({ ...loadDaily(), set: true, limits: read });
    if (!ok) return setFailed(true);
    onOpenChange(false);
    onSaved();
  };
  return (
    <KSheet open={open} onOpenChange={onOpenChange} title="تعديل الميزانية" line="حدّ لكل بند بالشهر. مجموعها هو ميزانيتك."
      foot={<><p className="v4f-sum" data-testid="v4-budget-total">ميزانية الشهر: <b>{num(total)}</b> ريال</p><KButton block disabled={total <= 0} onClick={save} testId="v4-budget-save">احفظ الميزانية</KButton></>}>
      <div className="v4f v4f--two" data-testid="v4-budget-form">
        {DAILY_CATS.map((c) => <Field key={c.key} label={c.label}><input inputMode="numeric" value={limits[c.key] ?? ""} onChange={(e) => setLimits((now) => ({ ...now, [c.key]: e.target.value }))} placeholder="0" data-testid={`v4-budget-${c.key}`} /></Field>)}
        {failed && <p className="v4f-warn" role="alert">ما قدرنا نحفظها على هذا الجهاز.</p>}
      </div>
    </KSheet>
  );
}

const EVERY_SHOWN: Every[] = ["month", "quarter", "half", "year"];
/**
 * «أضف اشتراك», and a commitment he opens to change: its name, amount, how often and next day, as «التزاماتي» keeps
 * one he types. A commitment he opens can also be taken off his list, on a second press (it leaves his device's list
 * only; we cancel nothing for him at any company).
 */
export function AddCommitSheet({ open, onOpenChange, onSaved, item }: { open: boolean; onOpenChange: (v: boolean) => void; onSaved: () => void; item?: Commitment | null }) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [every, setEvery] = useState<Every>("month");
  const [next, setNext] = useState("");
  const [failed, setFailed] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => { if (open) { setName(item?.name ?? ""); setAmount(item ? String(item.amount) : ""); setEvery(item?.every ?? "month"); setNext(item?.next ?? ""); setFailed(false); setSure(false); } }, [open, item]);
  const sar = amountOf(amount);
  const clean = name.replace(/\s+/g, " ").trim();
  const ready = sar != null && clean.length >= 2;
  const done = (ok: boolean) => { if (!ok) return setFailed(true); onOpenChange(false); onSaved(); };
  const save = () => {
    if (!ready || sar == null) return;
    const state = loadCommit();
    const day = /^\d{4}-\d{2}-\d{2}$/.test(next) ? next : null;
    // A changed amount is no longer the published price of the plan it was tied to: the tie stays only with the amount.
    const items = item
      ? state.items.map((c) => (c.id === item.id ? { ...c, name: clean.slice(0, 60), amount: sar, every, next: day, ...(sar !== c.amount || every !== c.every ? { ref: undefined } : {}) } : c))
      : [...state.items, blank({ name: clean.slice(0, 60), amount: sar, every, next: day })];
    done(saveCommit({ ...state, items }));
  };
  const remove = () => {
    if (!item) return;
    if (!sure) return setSure(true);
    const state = loadCommit();
    done(saveCommit({ ...state, items: state.items.filter((c) => c.id !== item.id) }));
  };
  // The older fields take a week or 28 days too: a commitment that has one keeps it.
  const shown = EVERY.filter((e) => EVERY_SHOWN.includes(e.key) || e.key === every);
  return (
    <KSheet open={open} onOpenChange={onOpenChange} title={item ? "عدّل الالتزام" : "أضف اشتراك"} line="اسمه ومبلغه ومتى يتكرر. ما نطلب رقم حساب ولا بطاقة."
      foot={<><KButton block disabled={!ready} onClick={save} testId="v4-commit-save">{item ? "احفظ التعديل" : "أضف الاشتراك"}</KButton>{item && <KButton variant="secondary" block onClick={remove} testId="v4-commit-remove">{sure ? "متأكد؟ اضغط مرة ثانية وينشال من قائمتك" : "شيله من قائمتي"}</KButton>}</>}>
      <div className="v4f" data-testid="v4-commit-form">
        <Field label="الاسم"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="مثال: اشتراك النادي" data-testid="v4-commit-name" /></Field>
        <Field label="المبلغ (ريال)"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" data-testid="v4-commit-amount" /></Field>
        <Field label="يتكرر"><select value={every} onChange={(e) => setEvery(e.target.value as Every)} data-testid="v4-commit-every">{shown.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}</select></Field>
        <Field label="الدفعة الجاية (اختياري)"><input type="date" value={next} onChange={(e) => setNext(e.target.value)} data-testid="v4-commit-next" /></Field>
        {item && <p className="v4f-note">ينشال من قائمتك هنا فقط. إلغاء الاشتراك نفسه عند الشركة بيدك.</p>}
        {failed && <p className="v4f-warn" role="alert">ما قدرنا نحفظه على هذا الجهاز.</p>}
      </div>
    </KSheet>
  );
}
