import { useRef, useState } from "react";
import { toast } from "sonner";
import { base44 } from "@/app/api/base44Client";
import { manualSubscription } from "@/app/lib/our-engine";
import { projectedRenewal } from "@/lib/email-subscriptions";
import { switchUnit } from "@/lib/subscription-money";
import { alreadyAdded, billingLabels, suggestedDetails, validateSelection, changeCycle, updateTarget, amountInSar } from "@/lib/email-review";

const statusLabels = { active: "غالبًا نشط", trial: "فترة تجريبية", review: "يحتاج تأكيدك", cancelled: "ملغي أو منتهي", uncertain: "يحتاج تأكيد" };
const evidenceLabels = {
  renewal: "رسالة تجديد أو إعادة تفعيل",
  activation: "تأكيد تفعيل الاشتراك",
  notice: "إشعار بخطة الاشتراك",
  invoice: "فاتورة اشتراك للمراجعة",
  merchant: "إيصال حديث بدون تفاصيل الخطة",
  recurring: "دفعات منتظمة بنفس المبلغ",
  charge: "إيصال دفعة اشتراك",
  scheduled: "إشعار بموعد الدفع القادم",
  automatic: "تأكيد التجديد التلقائي للخطة",
};
const field = "focus-ring mt-1 block h-11 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-2 text-[15px] font-semibold text-ink";

const forecastLabels = {
  period: "من فترة الفاتورة",
  payment: "من تاريخ الدفع",
  delivery: "من وصول الإيصال",
  activation: "من وصول رسالة التفعيل",
  renewal: "من وصول إشعار التجديد",
};
const formatDate = iso => new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
}).format(new Date(iso));

function Candidate({ item, existing, draft, edit }) {
  const present = alreadyAdded(item, existing);
  const target = present && updateTarget(item, existing);
  const disabled = item.status === "cancelled" || present;
  const merchant = item.basis === "merchant" ? (item.name === "ChatGPT" ? "OpenAI" : "Anthropic") : null;
  const price = item.renewalPrice ?? item;
  const sar = price.currency === "USD" && amountInSar(String(price.amount), "USD");
  const converted = draft?.unit === "USD" && amountInSar(draft.amount, "USD");
  const foreign = price.amount != null && !["SAR","USD"].includes(price.currency);
  const provisional = item.cycleSource === "estimate";
  const savedCycle = target && (!item.cycle || provisional) && target.cycle ? suggestedDetails(item, target).cycle : "";
  const displayCycle = draft?.cycle ?? (savedCycle || item.cycle);
  const partial = item.partialCharge && !item.renewalPrice;
  const draftSar = draft && amountInSar(draft.amount, draft.unit);
  const expected = displayCycle ? projectedRenewal(item, displayCycle) : item.next;
  const changed = item.renewalPrice && item.amount && (item.amount !== price.amount || item.currency !== price.currency);
  const hasEstimate = expected && !item.next && item.forecast;
  function changeCurrency(unit) {
    edit(switchUnit(draft, unit, price.currency === "USD" ? price.amount : null));
  }
  return (
    <li data-testid="email-result" className="min-w-0 rounded-[20px] border border-ink/10 bg-white p-3.5">
      <label className="flex min-h-11 items-start gap-2.5">
        <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#B33B24]" checked={!!draft} disabled={disabled}
          onChange={e => edit(e.target.checked ? suggestedDetails(item) : null)} aria-label={"أضف " + item.name} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center justify-between gap-1">
            <bdi className="break-words text-[17px] font-extrabold">{item.name}</bdi>
            <span className="rounded-full bg-[#FFF1E8] px-2 font-bold text-brand-deep">
              {present ? "مضاف مسبقًا" : statusLabels[item.status]}
            </span>
          </span>
          {merchant && <span className="block text-ink-soft">لقينا إيصال من <bdi>{merchant}</bdi>. هل هو لاشتراك مستمر؟</span>}
          <span className="mt-1 flex flex-wrap items-baseline gap-x-2">
            {price.amount != null
              ? <bdi dir="ltr" className="text-[20px] font-extrabold">{price.amount} {price.currency}</bdi>
              : <span>السعر غير واضح</span>}
            <span className="text-[15px] font-bold" data-testid="email-frequency">
              {displayCycle ? "اشتراك " + billingLabels[displayCycle] : "دورة الدفع غير واضحة"}
            </span>
          </span>
          {!!sar && <span className="block font-bold text-ink-soft">حوالي <bdi>{sar.toFixed(2)}</bdi> ر.س قبل رسوم البطاقة</span>}
          {!!changed && <span className="block text-ink-soft">السعر القادم حسب الإشعار · آخر مبلغ <bdi dir="ltr">{item.amount} {item.currency}</bdi></span>}
          {partial && <span className="block font-bold text-brand-deep">قد تكون الدفعة جزئية. مبلغ التجديد الكامل ممكن يختلف.</span>}
          {item.conflictingDates ? <span className="block font-bold text-brand-deep">تاريخ التجديد في الرسالة يختلف عن الفاتورة. تأكد من حسابك قبل الإضافة.</span> : expected ? (
            <span className="my-2 block rounded-xl bg-[#F8F4F0] px-3 py-2" data-testid="email-projection">
              <span className="block font-semibold text-ink-soft">{item.next ? "التجديد القادم · مذكور في الرسالة" : "التجديد المتوقع · تقديري"}</span>
              <time className="block text-[17px] font-extrabold" dateTime={expected}>{formatDate(expected)}</time>
              {hasEstimate && <span className="block text-ink-soft">{forecastLabels[item.forecast.source]} · {formatDate(item.forecast.from)}</span>}
            </span>
          ) : item.status === "active" && <span className="block font-bold text-ink-soft">
            {item.forecast && !item.cycle ? "اختر دورة الدفع لنحسب موعد التجديد المتوقع." : "ما لقينا تاريخ تجديد واضح."}
          </span>}
          {savedCycle && displayCycle === savedCycle && <span className="block text-ink-soft">دورة الدفع من تقويمك</span>}
          {provisional && !savedCycle && displayCycle === "monthly" && <span className="block text-ink-soft">قدّرنا الدورة بشهر. تقدر تعدّلها قبل الحفظ.</span>}
          {item.cycleSource && !provisional && displayCycle === item.cycle && <span className="block text-ink-soft">
            {item.cycleSource === "history" ? "الدورة من تكرار الدفعات" : item.cycleSource === "plan" ? "الدورة حسب نوع الباقة" : "الدورة من فترة الفاتورة"}
          </span>}
          <span className="block text-ink-soft" data-testid="email-basis">
            {evidenceLabels[item.basis] || "رسالة عن الفترة التجريبية"} {item.lastDate && <>· <bdi>{item.lastDate}</bdi></>}
          </span>
          {item.paymentNoticeDate && item.basis !== "charge" && (
            <span className="block text-ink-soft" data-testid="email-payment-proof">رسالة تأكيد دفع · <bdi>{item.paymentNoticeDate}</bdi></span>
          )}
          <span className="block break-all text-ink-soft"><bdi>{item.accounts.join(" · ")}</bdi></span>
        </span>
      </label>
      {target && (
        <div className="mt-2 rounded-xl bg-[#FFF5EF] px-3 py-2 text-ink">
          <p>المحفوظ حاليًا · <bdi>{target.amount}</bdi> ر.س {target.next_renewal && <>· <bdi>{target.next_renewal}</bdi></>}</p>
          <button type="button" className="focus-ring min-h-11 font-extrabold text-brand-deep" data-testid="email-update"
            onClick={() => edit(draft ? null : suggestedDetails(item, target))}>
            {draft ? "تراجع عن التحديث" : "مراجعة وتحديث الاشتراك"}
          </button>
        </div>
      )}
      {draft && (
        <div className="mt-3 grid min-w-0 grid-cols-2 gap-2 border-t border-ink/10 pt-3 font-bold">
          {item.status !== "active" && <p className="col-span-2 text-brand-deep">تأكد أنه اشتراك مدفوع ومستمر قبل إضافته كنشط.</p>}
          {foreign && <p className="col-span-2 text-brand-deep">أدخل قيمة الدفعة بالريال أو الدولار.</p>}
          {!draft.updateId && <label className="col-span-2">اسم الاشتراك
            <input className={field} dir="auto" maxLength={60} value={draft.name} onChange={e => edit({ ...draft, name: e.target.value })} />
          </label>}
          {draftSar && draft.estimatedSar === draftSar && (
            <p className="col-span-2 text-brand-deep" data-testid="email-estimated-price">استخدمنا آخر دفعة كتقدير. عدّلها إذا كان سعر التجديد مختلف.</p>
          )}
          {partial && !draft.amount && !foreign && price.amount > 0 && (
            <button type="button" className="focus-ring col-span-2 min-h-11 font-bold text-brand-deep"
              onClick={() => edit({...draft, amount:String(price.amount), unit:price.currency, previousUsd:undefined,
                estimatedSar:amountInSar(String(price.amount),price.currency)})}>
              استخدم آخر دفعة كتقدير · <bdi dir="ltr">{price.amount} {price.currency}</bdi>
            </button>
          )}
          <label className="min-w-0">قيمة الدفعة
            <input className={field} type="number" dir="ltr" inputMode="decimal" step="0.01" min="0.01" value={draft.amount}
              onChange={e => edit({ ...draft, amount: e.target.value })} data-testid="email-amount" />
          </label>
          <label className="min-w-0">العملة
            <select className={field} value={draft.unit} onChange={e => changeCurrency(e.target.value)} data-testid="email-currency">
              <option value="SAR">ريال سعودي</option>
              <option value="USD">دولار أمريكي</option>
            </select>
          </label>
          {draft.unit === "USD" && <p data-testid="email-sar-estimate" className="col-span-2 font-medium text-ink-soft">
            {converted ? <strong className="block text-[17px] text-ink">يعادل <bdi>{converted.toFixed(2)}</bdi> ر.س تلقائيًا</strong> : null}
            كل دولار = 3.75 ر.س قبل رسوم البطاقة.
          </p>}
          <label className="col-span-2">دورة الدفع
            <select className={field} value={draft.cycle} onChange={e => edit(changeCycle(item, draft, e.target.value))} data-testid="email-cycle">
              <option value="">اختر الدورة</option>
              {Object.entries(billingLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="col-span-2 min-w-0">التجديد القادم {draft.next && draft.next === expected && hasEstimate && !draft.editedDate ? "(تقديري)" : "(اختياري)"}
            <input className={field} type="date" dir="ltr" value={draft.next} onChange={e => edit({ ...draft, next: e.target.value, editedDate:true })} />
          </label>
          {draft.updateId && draft.next !== expected && expected && (
            <button type="button" onClick={() => edit({...draft,next:expected,editedDate:false})}
              className="focus-ring col-span-2 min-h-11 font-bold text-brand-deep">استخدم {item.next ? "الموعد المذكور" : "الموعد المتوقع"} · {formatDate(expected)}</button>
          )}
        </div>
      )}
    </li>
  );
}

export default function EmailReview({ items, existing, drafts, setDrafts, onClose, onSaved }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingNow = useRef(false);
  const count = Object.keys(drafts).length;
  const updating = Object.values(drafts).some(draft => draft.updateId);
  const active = items.filter(item => item.status === "active");
  const review = items.filter(item => item.status === "review");
  const trials = items.filter(item => item.status === "trial");
  const edit = (item, draft) => {
    setError("");
    const next = { ...drafts };
    if (draft) next[item.id] = draft;
    else delete next[item.id];
    setDrafts(next);
  };

  async function save() {
    if (savingNow.current || !count) return;
    savingNow.current = true;
    setSaving(true);
    try {
      // Recheck after review, including additions made since the scan began.
      const latest = await base44.entities.Subscription.list();
      const checked = validateSelection(items, drafts, latest);
      if (checked.error) { setError(checked.error); return; }
      if (latest.length + checked.rows.filter(row => !row.updateId).length > 100) {
        setError("قائمة الاشتراكات تعرض حتى 100 التزام. قلّل عدد الاختيارات أو احذف الالتزامات القديمة.");
        return;
      }
      const additions = [], updates = [];
      for (const row of checked.rows) {
        const fresh = manualSubscription(row);
        if (!row.updateId) { additions.push(fresh); continue; }
        const original = latest.find(sub => sub.id === row.updateId);
        updates.push({
          id: row.updateId, amount:fresh.amount, cycle:fresh.cycle, every_months:fresh.every_months,
          originalUsd:fresh.originalUsd, amountEstimated:fresh.amountEstimated, next_renewal:fresh.next_renewal,
          renewalEstimated:fresh.renewalEstimated, renewalAnchorDay:fresh.renewalAnchorDay,
          commit: { ...original.commit, ...fresh.commit },
        });
      }
      await base44.entities.Subscription.saveReviewed(additions, updates);
    } catch {
      setError("ما قدرنا نحفظ الاشتراكات. تأكد من توفر مساحة في المتصفح وحاول مرة ثانية.");
      return;
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
    onClose();
    toast.success("تم حفظ الاشتراكات المختارة");
    onSaved();
  }

  return (
    <>
      <strong className="text-[17px]" role="status">{active.length ? "اشتراكات يُرجّح أنها نشطة (" + active.length + ")" : review.length ? "لقينا اشتراكات تحتاج تأكيدك" : "ما لقينا دليل حديث على اشتراك مدفوع مستمر"}</strong>
      {items.length > 0 && (
        <>
          <p>هذي تقديرات من رسائل البريد. تأكد من استمرار الاشتراك قبل إضافته.</p>
          <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
            {active.map(item => <Candidate key={item.id} item={item} existing={existing}
              draft={drafts[item.id]} edit={draft => edit(item, draft)} />)}
          </ul>
          {review.length > 0 && (
            <section className="grid gap-2" data-testid="email-confirm">
              <strong className="text-[17px]">للمراجعة ({review.length})</strong>
              <p>ما حسبناها ضمن الاشتراكات النشطة. اختر فقط اللي تعرف أنه اشتراك مستمر.</p>
              <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
                {review.map(item => <Candidate key={item.id} item={item} existing={existing}
                  draft={drafts[item.id]} edit={draft => edit(item, draft)} />)}
              </ul>
            </section>
          )}
          {trials.length > 0 && (
            <>
              <strong>فترات تجريبية منفصلة ({trials.length})</strong>
              <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
                {trials.map(item => <Candidate key={item.id} item={item} existing={existing}
                  draft={drafts[item.id]} edit={draft => edit(item, draft)} />)}
              </ul>
            </>
          )}
          <div className="sticky -bottom-5 bg-[#FFF9F5] pb-5 pt-2">
            {error && <p role="alert" className="mb-2 font-bold text-brand-deep">{error}</p>}
            <button type="button" data-testid="email-save" className="btn-coral w-full" disabled={!count || saving} onClick={save}>
              {saving ? "جاري الحفظ…" : (updating ? "احفظ التغييرات (" : "أضف المحدد (") + count + ")"}
            </button>
          </div>
        </>
      )}
    </>
  );
}
