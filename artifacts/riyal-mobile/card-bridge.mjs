// Reuse the advisor's catalogue, conversion rules, conditions, estimator and eligibility filters.
// No account, API access, statement upload or writes are needed for this build.
import data from '../qaren/src/app/data/cards.json' with { type: 'json' };
import { cardShortName } from '../qaren/src/lib/card-names.ts';
import { RATE_KEYS } from '../qaren/src/app/lib/card-advisor.server.js';
import { toAdvisorCard } from '../qaren/src/app/lib/card-products.server.js';
import { termsOf } from '../qaren/src/app/lib/card-terms.js';
import { allocate, feesMonthly, poolOf, suggestWallet, payGuide, rateOn } from '../qaren/src/app/lib/cards-engine.js';

const labels = ['بقالة','مطاعم','بنزين','أونلاين وتوصيل','تسوّق','سفر','برا السعودية','اشتراكات','فواتير','أخرى'];
export const categories = RATE_KEYS.map((key, i) => [key, labels[i]]);
export const sampleCards = ['sab-cashback-visa','alrajhi-platinum-cashback-plus'];
export const caps = Object.fromEntries(data.cards.map(c => [c.slug, Number(c.cashbackMaxMonthly || 0)]));
export const catalogue = data.cards.map(raw => {
  // Mirrors the public CardProduct entity in base44Client.js, then the fee overrides in cards-page-fns.js.
  const product = Object.fromEntries(Object.entries(raw).map(([key, value]) => [
    key.replace(/[A-Z]/g, c => '_' + c.toLowerCase()), value
  ]));
  product.bank_ar = raw.bank?.shortNameAr || raw.bank?.nameAr || raw.bankAr;
  product.bank_slug = raw.bank?.slug || raw.bankSlug;
  for (const [key, value] of Object.entries(raw.earnRates || {})) product['earn_' + key] = value;
  const card = toAdvisorCard(product);
  const fee = termsOf(card.slug)?.fee;
  return fee == null ? card : { ...card, annual_fee:fee, fee_known:true, fee_vat:'included' };
});
const knownRate = card => card.riyal_known && RATE_KEYS.some(key => Number(card['reward_' + key]) > 0);
const types = { credit:'ائتمانية', debit:'مدى', prepaid:'مسبقة الدفع', charge:'خصم شهري' };
const kinds = { points:'نقاط', miles:'أميال', cashback:'كاش باك' };
export const cards = Object.fromEntries(catalogue.map((card,i) => {
  const raw = data.cards[i], terms = termsOf(card.slug);
  const name = cardShortName(card.name, card.bank_slug) || card.name;
  const bank = card.issuer || raw.bankAr;
  const source = [raw.sourceUrl,terms?.source,raw.applyUrl].find(v=>/^https:\/\//.test(v)) || '';
  const search = [bank, name, raw.nameAr, raw.nameEn, raw.bankAr, raw.bankEn, raw.bankSlug, raw.slug, raw.bank?.nameAr, raw.bank?.nameEn].filter(Boolean).join(' ');
  return [card.slug, {
    id:card.slug, name, bank, bankSlug:card.bank_slug, search, source, image:raw.imageUrl || '',
    known:knownRate(card) && card.fee_known, fee:card.fee_known ? card.annual_fee : null,
    detail:[types[card.card_type], knownRate(card) || card.reward_kind !== 'cashback' ? kinds[card.reward_kind] : 'العائد غير محدد'].filter(Boolean).join(' · '),
    terms:terms?.noteAr || '', readOn:[terms?.readOn,raw.updatedAt?.slice(0,10)].filter(Boolean).sort().at(-1) || data.readOn,
    color:card.color, active:card.is_active, feeVat:card.fee_vat
  }];
}));
const monthlyOf = amounts => Object.fromEntries(RATE_KEYS.map((key,i) => [key, Math.max(0, Number(amounts[i]) || 0)]));
const held = ids => catalogue.filter(c => ids.includes(c.slug));
const round = n => Math.round((n + Number.EPSILON) * 100) / 100;

// The Al Hilal purchase minimum is in the repository's card-terms.js
// notes, not a machine-readable field. A whole category below it cannot
// include a qualifying transaction. For higher totals the note still applies.
const minimumPurchase = id => /^riyad-alhilal-(platinum|world|world-elite)-cashback$/.test(id) ? 100 : 0;
const qualifies = (card, k, x) => !termsOf(card.slug)?.zero?.includes(k) && x >= minimumPurchase(card.slug);
const entrySum = (obj) => round(Object.values(obj).reduce((sum,x)=>sum+x,0));

// Keep track of the monthly amount actually put on a card. allocate() only
// returns rows with a positive rate, which cannot by themselves tell us if
// the threshold was met. Explicit exclusions never unlock a higher tier.
function single(card, keys, monthly) {
  const eligible = keys.filter(k=>qualifies(card,k,monthly[k]));
  const subset = Object.fromEntries(eligible.map(k=>[k,monthly[k]]));
  const part = allocate([card],subset,caps);
  return {...part,assigned:{[card.slug]:subset}};
}
const combine = parts => ({
  total:parts.reduce((sum,part)=>sum+part.total,0),
  rows:parts.flatMap(part=>part.rows),
  capped:parts.flatMap(part=>part.capped),
  assigned:Object.assign({},...parts.map(part=>part.assigned)),
});
export function splitOf(list, monthly) {
  const keys=RATE_KEYS.filter(k=>monthly[k]>0);
  if (list.length===1) return single(list[0],keys,monthly);
  const raw=allocate(list,monthly,caps);
  // Preserve the genuine engine's initial assignment where valid. Recheck
  // excluded categories and transaction minimums before any comparison.
  const settled=list.map(card=>{
    const rows=raw.rows.filter(row=>row.slug===card.slug);
    const selected=rows.map(row=>row.key);
    const t=termsOf(card.slug);
    if (minimumPurchase(card.slug) || (t?.zero && (t?.tiers || t?.minSpend))) {
      return single(card,selected,monthly);
    }
    return {rows,total:rows.reduce((n,row)=>n+row.gain,0),
      capped:raw.capped.filter(slug=>slug===card.slug),
      assigned:{[card.slug]:Object.fromEntries(selected.map(k=>[k,monthly[k]]))}};
  });
  let best=combine(settled);
  // A minimum or tier can require moving several entire categories at once.
  // Check all partitions of up to ten categories for the final pair only.
  if (list.length!==2 || !list.some(c=>{
    const t=termsOf(c.slug);
    return t?.minSpend || t?.tiers || minimumPurchase(c.slug);
  })) return best;
  const first=[],second=[];
  const part = (card, selected) => {
    const result=single(card,selected,monthly);
    // Chosen categories in the advisor are ranked on the full budget.
    if (termsOf(card.slug)?.choose && result.rows.some(row =>
      rateOn(card,row.key,entrySum(result.assigned[card.slug]),monthly)!==row.rate
    )) return null;
    return result;
  };
  for(let mask=0;mask<(1<<keys.length);mask++){
    first.length=second.length=0;
    for(let i=0;i<keys.length;i++) (mask & (1<<i) ? first : second).push(keys[i]);
    const a=part(list[0],first);
    if(!a) continue;
    const b=part(list[1],second);
    if(b && a.total+b.total>best.total+0.005) best=combine([a,b]);
  }
  return best;
}

function rowsOf(split, monthly) {
  return split.rows.map(row => ({
    k:RATE_KEYS.indexOf(row.key), id:row.slug, amount:monthly[row.key],
    gain:round(row.gain), rate:row.rate
  })).sort((a,b)=>a.k-b.k);
}

let memoKey, memo;
export function advise(spending=[],heldIds=[],options={}) {
  const key = JSON.stringify([spending,heldIds,options]);
  if (key === memoKey) return memo;
  const monthly = monthlyOf(spending);
  const owned = held(heldIds), mine = owned.filter(knownRate);
  const pool = options.onlyOwn ? mine : catalogue;
  const eligible = poolOf(pool,'cashback',options);
  const eligibleCount = eligible.length;
  const chosen = [...new Set(options.pick||[])].map(id=>eligible.find(c=>c.slug===id));
  const custom = chosen.length>0 && chosen.length<=(options.one?1:2) && chosen.every(Boolean);
  const used = splitOf(mine, monthly);
  const now = used.total - feesMonthly(mine);
  const warning = owned.some(c=>!cards[c.slug].known)
    ? 'بعض بطاقاتك ما لها عائد محدّد بالريال أو رسوم معلومة، فاستبعدنا فرق تبديل البطاقات من التوفير.'
    : '';
  const picks = warning || !Object.values(monthly).some(Boolean) ? [] : custom ? chosen : suggestWallet(pool,monthly,caps,'cashback',options);
  const suggested = splitOf(picks,monthly);
  const net = suggested.total - feesMonthly(picks);
  // Net annual values are rounded once at display precision. The difference
  // must be exactly what a customer subtracting those two values would see.
  const nowAnnual=round(used.total*12-feesMonthly(mine)*12);
  const candidateAnnual=round(suggested.total*12-feesMonthly(picks)*12);
  const improved=picks.length && candidateAnnual>nowAnnual && candidateAnnual>0;
  const nextAnnual=improved ? candidateAnnual : nowAnnual;
  const currentRows = rowsOf(used, monthly);
  memo = {
    now:round(now), next:improved ? round(net) : round(now),
    nowAnnual,nextAnnual,nowFees:round(12*feesMonthly(mine)),
    nextFees:round(12*feesMonthly(improved?picks:mine)),
    gainYear:round(nextAnnual-nowAnnual),
    best:(improved?picks:mine).map(c=>c.slug), currentRows,
    bestRows:improved?rowsOf(suggested,monthly):currentRows,
    warning,eligibleCount
  };
  memoKey=key;
  return memo;
}

// Single purchase illustration. Estimate on the wallet's monthly split, not on every card
// receiving the entire budget. Offers use their own minimum, tier and the available cap.
export function instant(spending=[],heldIds=[],k,amount) {
  const key=RATE_KEYS[k], x=Number(amount);
  if(!key || !Number.isFinite(x) || x<=0) return [];
  const monthly=monthlyOf(spending), mine=held(heldIds).filter(knownRate);
  // The receipt belongs to the entered month. It is not added a second
  // time if already covered by the category budget.
  monthly[key]=Math.max(monthly[key],x);
  const use=splitOf(mine,monthly);
  const guide=payGuide(mine,monthly,caps).find(row=>row.key===key);
  return mine.map(c=>{
    const id=c.slug;
    const assigned=use.assigned[id] || {};
    const excluded=!qualifies(c,key,x);
    const onCard=round(entrySum(assigned)+(excluded || assigned[key] ? 0 : x));
    const t=termsOf(id);
    const tiered=t?.tierKeys?.includes(key);
    const tier=t?.tiers?.filter(item=>item.min<=onCard).at(-1);
    const rate=excluded ? 0 : rateOn(c,key,onCard,monthly);
    const same=guide?.slug===id && guide.rate===rate && !t?.tiers;
    const kindCap=same ? guide.kindCap : (tiered && tier?.cap) || t?.caps?.[key] || 0;
    const cardCap=same ? guide.cardCap : tier?.total || (t?.noTotal ? 0 : caps[id]) || 0;
    const minSpend=t?.minSpend || (tiered ? t.tiers[0].min : 0);
    const gain=round(Math.min(x*rate/100, kindCap || Infinity, cardCap || Infinity));
    const note=[
      minimumPurchase(id) && 'الحد الأدنى للعملية '+minimumPurchase(id)+' ريال',
      t?.zero?.includes(key) && 'الفئة مستثناة من الاسترداد',
      minSpend && 'الصرف المفترض على البطاقة '+onCard+' ريال شامل الفاتورة',
      minSpend && 'الحد الأدنى على البطاقة '+minSpend+' ريال بالشهر',
      kindCap && 'سقف الفئة '+kindCap+' ريال',
      cardCap && 'سقف البطاقة '+cardCap+' ريال',
      'نفترض أن الفاتورة ضمن تقدير الفئة أو ترفعه لقيمتها وأن السقف متاح. تصنيف التاجر عند البنك يحدّد العائد.'
    ].filter(Boolean).join(' · ');
    return {id,gain,rate,note};
  }).sort((a,b)=>b.gain-a.gain||Number(b.id===guide?.slug)-Number(a.id===guide?.slug));
}
