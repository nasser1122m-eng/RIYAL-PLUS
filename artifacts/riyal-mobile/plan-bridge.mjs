// Adapt the same source, cycle rules, ranking, and thresholds used by Riyal+.
// Only 'same' matches without an unresolved pricing condition enter the paid total.
import {
  MOBILE_BRANDS, MOBILE_PLANS, NET_BRANDS, NET_PLANS, TIER_AR,
  cheaperMatches, joinNoteOf, money, netMatches, perOfPlan,
  planLineOf, readOnOfNet, readOnOfPlan, yearOfPlan,
} from '../qaren/src/lib/subs-catalog.ts';

const cents = value => Math.round((value + Number.EPSILON * Math.abs(value)) * 100);
// Never annualize the rounded monthly amount of a prepaid package.
const annual = p => p.upfront ? (p.upfront.total * 12 / p.upfront.months)
  : p.tech ? p.price * 12 : yearOfPlan(p);
// Compare only numeric allowances expressed in the same unit. "Unlimited
// for seven apps" is not a guarantee of unlimited access to every app.
function covers(current, alternative) {
  if (!current || current === alternative || alternative === 'بلا حدود') return true;
  const number = /^(\d+)\s+(جيجا|رسالة)$/;
  const a = number.exec(current), b = number.exec(alternative);
  return !!(a && b && a[2] === b[2] && Number(b[1]) >= Number(a[1]));
}
const mobileBrand = plan => MOBILE_BRANDS.find(brand => brand.id === plan.brand);
const join = parts => parts.filter(Boolean).join(' · ');
function level(plan) {
  const home = Boolean(plan.tech);
  const brand = home ? null : mobileBrand(plan);
  const provider = home ? NET_BRANDS[plan.brand] : brand.nameAr;
  const extra = home
    ? join([plan.tech === 'fibre' ? 'ألياف' : '5G', 'حتى ' + plan.mbps + ' ميجابت/ث', plan.perkAr])
    : planLineOf(plan);
  const period = plan.upfront
    ? money(plan.upfront.total) + ' ريال مقدّمًا عن ' + plan.upfront.months + ' شهرًا'
    : money(plan.price) + ' ريال ' + (home ? 'بالشهر' : perOfPlan(plan));
  const conditions = home
    ? join([plan.tie && 'التزام ' + plan.tie + ' شهرًا', plan.forNew && 'للعملاء الجدد فقط', plan.noteAr])
    : join([joinNoteOf(plan), plan.was && 'سعر مخفّض من ' + money(plan.was) + ' ريال']);
  return {
    id: plan.id, name: provider + ' · ' + plan.name, provider,
    cost: cents(annual(plan) / 12) / 100, annualCost: cents(annual(plan)) / 100, extra, period,
    source: plan.source || brand?.source || '', readOn: home ? readOnOfNet(plan) : readOnOfPlan(plan),
    conditions,
  };
}

export const plans = {
  mobile: { name: 'باقة الجوال', icon: 'mobile', levels: MOBILE_PLANS.map(level) },
  home: { name: 'إنترنت البيت', icon: 'wifi', levels: NET_PLANS.map(level) },
};
export const samplePlans = { mobile: 'stc-basic', home: 'stc-fibre-stream' };

const empty = note => ({ candidate: null, diff: 0, year: 0, note, conditional: null });
export function comparePlan(key, id, amount) {
  const home = key === 'home';
  const raw = home ? NET_PLANS : key === 'mobile' ? MOBILE_PLANS : [];
  const current = raw.find(plan => plan.id === id);
  if (!current || !Number.isFinite(amount) || cents(amount) <= 0) {
    return empty('اختر باقتك وأدخل ما تدفعه شهريًا.');
  }
  // A 28- or 30-day plan must use its real cycle at list price. Otherwise
  // the form's entered amount is already a monthly equivalent, not a renewal.
  const atList = cents(amount) === cents(annual(current) / 12);
  const paidYear = atList ? annual(current) : cents(amount) * 12 / 100;
  // Ask for all providers before excluding offers with unresolved conditions.
  // The default three-slot shortlist can omit the only comparable price.
  const matches = home
    ? netMatches({ ...current, price: paidYear / 12 }, undefined, raw.length)
    : cheaperMatches(current, undefined, raw.length, paidYear);
  let conditional = null;
  for (const match of matches) {
    const alt = match.plan;
    const candidate = plans[key].levels.find(item => item.id === alt.id);
    // Preserve the exact annual difference in halalas until display. A
    // rounded monthly estimate times twelve can disagree with the source.
    const annualSaving = home ? cents(paidYear - annual(alt)) : cents(match.yearly);
    if (annualSaving <= 0) continue;
    const diff = annualSaving / 12;
    const conditions = [...match.differsAr];
    if (!home && !covers(current.smsAr, alt.smsAr)) {
      conditions.push('تحقّق من الرسائل المشمولة، قد تختلف عن باقتك');
    }
    if (!home && alt.dataGb != null && !covers(current.socialAr, alt.socialAr)) {
      conditions.push('تحقّق من رصيد تطبيقات التواصل');
    }
    if (home && alt.tie && alt.tie > (current.tie || 0)) {
      conditions.push('البديل يتطلب مدة التزام أطول أو غير مذكورة في باقتك الحالية');
    }
    if (!home && Boolean(alt.prepaid) !== Boolean(current.prepaid)) {
      conditions.push(alt.prepaid ? 'تغيّر من مفوتر إلى مسبق الدفع' : 'تغيّر من مسبق الدفع إلى مفوتر');
    }
    const conditionalPrice = alt.was || alt.forNew || alt.noteAr ||
      (!home && mobileBrand(alt)?.setupFee && current.brand !== alt.brand);
    const note = join([
      match.tier === 'same' && (conditionalPrice || conditions.length)
        ? 'بديل يحتاج مراجعة الشروط' : TIER_AR[match.tier],
      ...conditions, candidate.period, candidate.conditions,
      'تحقّق من السعر والتغطية ورسوم إلغاء باقتك قبل التحويل',
    ]);
    const result = { candidate, diff, year: annualSaving / 100, note, tier: match.tier };
    if (match.tier === 'same' && !conditions.length && !conditionalPrice) {
      return { ...result, conditional: null };
    }
    if (!conditional) conditional = result;
  }
  return {
    ...empty(conditional
      ? 'فيه بديل أرخص يحتاج مراجعة. ما حسبنا فرق السعر ضمن التوفير.'
      : 'ما وجدنا باقة أوفر تستوفي شروط المقارنة في الدليل.'),
    conditional,
  };
}
