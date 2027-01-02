import { projectedRenewal, type EmailSuggestion } from "./email-subscriptions";
import { SERVICES } from "./subs-catalog";

export const billingLabels = {
  monthly: "شهري", yearly: "سنوي", weekly: "أسبوعي", quarterly: "كل 3 شهور",
  halfyearly: "كل 6 شهور", four: "كل 28 يوم",
};
export type Draft = {
  name: string;
  amount: string;
  unit?: "USD" | "SAR";
  cycle: keyof typeof billingLabels | "";
  next: string;
  editedDate?: boolean;
  updateId?: string;
  version?: string;
};
type Existing = {
  name?: string; status: string; commit?: {ref?: {service?: string}};
  id?: string; updated_date?: string; manual?: boolean; next_renewal?: string;
  amount?: number; cycle?: string; every_months?: number;
};
// Saudi Central Bank reference rate. Round once to the nearest halala,
// keeping the original USD amount instead of converting it on every render.
export function amountInSar(value: string, unit: Draft["unit"]) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  if (!cents) return null;
  return (unit === "USD" ? Math.round(cents * 375 / 100) : cents) / 100;
}

export function suggestedDetails(item: EmailSuggestion, current?: Existing): Draft {
  const {currency, amount} = item.renewalPrice ?? item;
  const unit = currency === "USD" ? "USD" : "SAR";
  const known = (!item.partialCharge || !!item.renewalPrice) && amount != null && amount > 0 && currency === unit;
  const previousCycle = current?.cycle === "months" ?
    ({3:"quarterly", 6:"halfyearly"} as const)[current.every_months as 3 | 6] : current?.cycle;
  const cycle = item.cycle ?? (previousCycle && Object.hasOwn(billingLabels, previousCycle) ?
    previousCycle as keyof typeof billingLabels : "");
  const estimated = cycle && projectedRenewal(item, cycle);
  const saved = current?.next_renewal;
  const keepDate = saved && !item.next && (!item.forecast || saved >= item.forecast.asOf);
  return {
    name: current?.name ?? item.name, cycle, unit: known ? unit : "SAR",
    next: item.next || (keepDate ? saved : estimated) || "",
    amount: known ? String(amount) : current?.amount ? String(current.amount) : "",
    ...(current?.id && {updateId:current.id, version:current.updated_date}),
  };
}
export function changeCycle(item: EmailSuggestion, draft: Draft, cycle: Draft["cycle"]): Draft {
  if (draft.editedDate || item.next || !item.forecast) return { ...draft, cycle };
  return { ...draft, cycle, next: cycle && projectedRenewal(item, cycle) || "" };
}
const normalize = (name: string) => name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function alreadyAdded(item: EmailSuggestion, existing: Existing[]) {
  return existing.some(sub => (sub.status === "active" || sub.status === "snoozed") &&
    ((item.serviceId && item.serviceId === sub.commit?.ref?.service) || normalize(item.name) === normalize(sub.name || "")));
}

// A rescan can refresh one matching manual subscription. Never merge
// a different plan, a paused row, or multiple matching accounts silently.
export function updateTarget(item: EmailSuggestion, existing: Existing[]) {
  if (item.status !== "active") return undefined;
  const matches = existing.filter(sub => alreadyAdded(item, [sub]));
  const one = matches[0];
  if (matches.length !== 1 || !one?.manual || !one.id || one.status !== "active" ||
      normalize(one.name || "") !== normalize(item.name)) return undefined;
  return one;
}

// Only these fields may cross the boundary into the existing manual subscription flow.
export function reviewedDetails(item: EmailSuggestion, draft: Draft) {
  const name = draft.name.trim();
  const amount = amountInSar(draft.amount, draft.unit);
  const cycle = draft.cycle;
  if (item.status === "cancelled" || !normalize(name) || name.length > 60 ||
      !amount || amount >= 10000000 ||
      !cycle || !Object.hasOwn(billingLabels, cycle)) return null;
  if (draft.next && (!/^\d{4}-\d\d-\d\d$/.test(draft.next) || !Number.isFinite(Date.parse(draft.next)) ||
    new Date(draft.next).toISOString().slice(0, 10) !== draft.next)) return null;
  const months = cycle === "quarterly" ? 3 : cycle === "halfyearly" ? 6 : null;
  const service = name === item.name && SERVICES.find(s => s.id === item.serviceId);
  const plans = service ? service.plans.filter(p => !p.from &&
    (cycle === "monthly" ? p.price === amount : cycle === "yearly" && p.yearly === amount)) : [];
  const ref = service && plans.length === 1 ? { type: "service", service: service.id, plan: plans[0]!.id } : null;
  const forecast = item.forecast;
  const scheduled = !!draft.next && !draft.editedDate && draft.next === projectedRenewal(item,cycle);
  const estimated = scheduled && !!forecast && !item.next;
  const anchorDay = estimated ? Number(forecast.from.slice(8)) : 0;
  return {
    ...(draft.unit === "USD" && {originalUsd:Number(draft.amount)}),
    ...(scheduled && {renewalEstimated:estimated}),
    ...(estimated && anchorDay > Number(draft.next.slice(8)) && {renewalAnchorDay:anchorDay}),
    ...(draft.updateId && {updateId:draft.updateId}),
    name, amount, cycle: months ? "months" : cycle, everyMonths: months, next: draft.next || null,
    choice: { category: "subscriptions", kind: service ? service.kind : "other", ref },
  };
}

export function validateSelection(items: EmailSuggestion[], drafts: Record<string, Draft>, existing: Existing[]) {
  const selected = items.filter(item => drafts[item.id]);
  if (!selected.length) return { error: "اختر اشتراك واحد على الأقل.", rows: [] };
  const rows = [];
  const seen = [...existing];
  const updating = new Set<string>();
  for (const item of selected) {
    const row = reviewedDetails(item, drafts[item.id]!);
    if (!row) return { error: "تأكد من الاسم والدورة ومبلغ كل دفعة، بمنزلتين عشريتين كحد أقصى.", rows: [] };
    if (row.updateId) {
      const target = updateTarget(item, existing);
      if (!target || target.id !== row.updateId || target.updated_date !== drafts[item.id]!.version ||
          target.name !== row.name || updating.has(row.updateId)) {
        return { error: "تغيّر الاشتراك أو اخترته مرتين. راجع القائمة قبل التحديث.", rows: [] };
      }
      updating.add(row.updateId);
      rows.push(row);
      continue;
    }
    if (alreadyAdded(item, existing) || alreadyAdded({ ...item, name: row.name, serviceId: row.choice.ref?.service || null }, seen)) {
      return { error: "هذا الاشتراك مضاف من قبل أو مكرر في اختيارك. راجع الأسماء قبل الحفظ.", rows: [] };
    }
    seen.push({ name: row.name, status: "active", commit: {ref: row.choice.ref || undefined} });
    rows.push(row);
  }
  return { error: "", rows };
}

// The detector assigns IDs within a single scan. Carry a user's edits only to
// the same, still supported suggestion, even when other rows change order.
export function retainDrafts(previous: EmailSuggestion[], updated: EmailSuggestion[], drafts: Record<string, Draft>) {
  const retained: Record<string, Draft> = {};
  for (const before of previous) {
    const draft = drafts[before.id];
    if (!draft) continue;
    const match = updated.find(after =>
      before.name === after.name && before.status === after.status && before.amount === after.amount &&
      before.currency === after.currency && before.next === after.next && before.cycle === after.cycle &&
      before.forecast?.from === after.forecast?.from &&
      before.renewalPrice?.currency === after.renewalPrice?.currency && before.renewalPrice?.amount === after.renewalPrice?.amount &&
      before.accounts.some(account => after.accounts.includes(account)));
    if (match) retained[match.id] = draft;
  }
  return retained;
}
