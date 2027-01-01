// Two views of the same private, device-only preview. Never seed a member session.
import { base44, currentUser, keeperId } from '@/app/api/base44Client';
import { RATE_KEYS } from '@/app/lib/card-advisor.server';
import { commitmentChoices, manualSubscription } from '@/app/lib/our-engine';
import { suggestSavings } from '@/app/lib/savings-fns';
import { MOBILE_PLANS, NET_PLANS, daysOfPlan } from '@/lib/subs-catalog';
import { netLabelOf } from '@/lib/brand-mark';

const owner = 'riyal-mobile-v5';
const money = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const digits = raw => Number(String(raw ?? '').trim()
  .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632))
  .replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776))
  .replace(/[٬,]/g,'').replace('٫','.')) || 0;
const ids = a => [...new Set((Array.isArray(a)?a:[]).filter(x=>typeof x==='string' && x && x!=='none'))];
const linked = id => id==='mobile'||id==='home';
const phoneOf = id => MOBILE_PLANS.find(p=>p.id===id);
const homeOf = id => NET_PLANS.find(p=>p.id===id);
const monthlyOf = sub => money(Number(sub.amount)||0) * (
  sub.cycle==='days' && sub.every_days ? 365 / sub.every_days / 12 :
  sub.cycle==='months' && sub.every_months ? 1/sub.every_months :
  sub.cycle==='weekly' ? 52/12 : sub.cycle==='yearly' ? 1/12 : 1
);
const choices=commitmentChoices();
function guest(){
  if(keeperId())throw new Error('هذه الأدوات مخصّصة لجلسة التجربة فقط.');
  return currentUser();
}
function project(sub) {
  const ref=sub.commit?.ref || sub.ref;
  const kind=sub.id==='mobile'?'mobile':sub.id==='home'?'internet':sub.picked_kind || 'other';
  const level=sub.level || ref?.plan;
  const net=kind==='internet'?homeOf(level):null;
  const key=kind==='mobile'?'m:'+level:net?'n:'+level:ref?.type==='service'?'s:'+ref.service+':'+level:'b:'+kind;
  const choice=choices.find(c=>c.key===key);
  const days=sub.cycle==='days' && sub.every_days;
  const amount=days?money(monthlyOf(sub)):Number(sub.amount);
  // The original editor expects a monthly amount for cycles measured in days.
  // Store the real renewal separately for the adviser and for a lossless return.
  const shaped=manualSubscription({
    name:net?netLabelOf(net):sub.name,amount,
    cycle:days?'monthly':sub.cycle || 'monthly',everyMonths:sub.every_months,
    next:sub.next_renewal,choice,kind
  });
  const commit={...sub.commit,...shaped.commit};
  if(days) {commit.amount=Number(sub.amount);commit.every=days===28?'four':'month'}
  if(net)delete commit.ref;
  return {...sub,...shaped,commit,status:sub.status || 'active',
    bridgeId:sub.id,bridgeAmount:amount,bridgeCycle:shaped.cycle,bridgeMonths:shaped.every_months};
}

export async function seed(s,subs=[]){
  const me=guest();
  const {Subscription,Alternative}=base44.entities;
  const prior=await Subscription.list();
  // The build namespaces this browser store. Guard against accidental imports
  // on a real installation as well, and never touch accounts or bank data.
  if(me.previewOwner!==owner && (me.journey || me.card_spend || me.full_name || prior.length || (await Alternative.list()).length)){
    throw new Error('توجد بيانات جلسة أخرى. لم نغيّرها.');
  }
  const rows=subs.map(project);
  const wallet=ids([s.current,...(s.owned||[])]);
  const wants={one:!!s.one,free:!!s.free,banks:ids(s.banks),skip:ids(s.skip),pick:ids(s.pick)};
  const spend=Object.fromEntries(RATE_KEYS.map((key,i)=>[key,digits(s.spending?.[i])]));
  await base44.auth.updateMe({
    previewOwner:owner, full_name:String(s.userName||s.name||''),phone:String(s.phone||''),
    card_spend:spend,card_wallet:wallet,card_wants:wants,card_details:s.cardDetails || {},
    card_reward:s.reward||'cashback',card_switch:s.cardSwitch||null,spend_plans:s.spendPlans||{},
    journey:{step:4,unlocked:true}
  });
  if(guest().previewOwner!==owner)throw new Error('فعّل تخزين الجلسة لفتح الأدوات.');
  await Alternative.deleteMany({});
  await Subscription.deleteMany({});
  if(rows.length){
    await Subscription.bulkCreate(rows);
    await suggestSavings();
  }
}

// Link an original switch (a historical row + its replacement) back to the
// same identifier. This is what lets the mobile calendar keep its history.
function identities(rows){
  const map=new Map(rows.filter(r=>r.bridgeId).map(r=>[r.id,r.bridgeId]));
  const used=new Set();
  for(const old of rows){
    if(old.status!=='switched'||!old.switched_to)continue;
    const replacement=rows.find(r=>!r.bridgeId&&!used.has(r.id)&&r.name===old.switched_to&&r.notes==='بدل '+old.name);
    if(replacement){
      map.set(replacement.id,map.get(old.id)||'s'+old.id);
      used.add(replacement.id);
      map.set(old.id,'s'+old.id);
    }
  }
  return map;
}

function restore(row,id,previous,current){
  const {
    bridgeId,bridgeAmount,bridgeCycle,bridgeMonths,created_by_id,created_date,updated_date,...data
  }=row;
  const untouched=previous && bridgeId && row.amount===bridgeAmount &&
    row.cycle===bridgeCycle && row.every_months===bridgeMonths;
  const ref=row.commit?.ref || row.ref;
  const mobile=ref?.type==='mobile'?phoneOf(ref.plan):null;
  const internet=NET_PLANS.find(p=>netLabelOf(p)===row.commit?.name || netLabelOf(p)===row.name)
    || homeOf(row.level) || (ref?.type==='internet'?homeOf(ref.plan):null);
  const kind=mobile?'mobile':internet?'internet':row.picked_kind || previous?.picked_kind || 'other';
  const level=mobile?.id || internet?.id || null;
  const out={...(bridgeId?previous:{}),...data,id,picked_kind:kind,
    next_renewal:row.next_renewal||null,
    cycle:row.cycle||'monthly',amount:Number(row.amount),
    every_months:row.every_months||null,every_days:null};
  if(linked(id)||level)out.level=level;
  if(untouched){
    // Preserve the exact values (including source prices), even if only the
    // renewal date was edited in the other view.
    Object.assign(out,{name:previous.name,cycle:previous.cycle,amount:previous.amount,
      every_days:previous.every_days||null,every_months:previous.every_months||null});
  }else if(mobile && daysOfPlan(mobile) && row.cycle==='monthly'){
    const n=daysOfPlan(mobile);
    // Classic's replacement rows carry a monthly equivalent; a newly added
    // product is priced per actual renewal.
    out.cycle='days';out.every_days=n;
    out.amount=bridgeId?money(row.amount*n*12/365):Number(row.commit?.amount??row.amount);
  }else if(internet?.upfront && row.cycle==='monthly'){
    const u=internet.upfront;
    out.every_months=u.months;out.cycle='months';
    out.amount=money(row.amount)===money(internet.price)?u.total:money(row.amount*u.months);
  }
  out.monthly=money(monthlyOf(out));
  if(untouched && linked(id) && current?.level===level && digits(current.amount)>0)out.monthly=digits(current.amount);
  const normal=manualSubscription({name:out.name,amount:out.amount,cycle:out.cycle,
    everyMonths:out.every_months,next:out.next_renewal,kind});
  out.commit={...row.commit,...normal.commit,id:row.commit?.id||normal.commit.id};
  if(mobile)out.commit.ref={type:'mobile',plan:mobile.id};
  if(internet)out.commit.ref={type:'internet',plan:internet.id};
  if(out.every_days===28)out.commit.every='four';
  return out;
}

export async function readBack(s={},subs=[]){
  const me=guest();
  if(me.previewOwner!==owner)throw new Error('انتهت جلسة الأدوات، أعد فتحها من ريال+.');
  const rows=await base44.entities.Subscription.list();
  const map=identities(rows);
  const prev=new Map(subs.map(row=>[row.id,row]));
  const result=[];
  for(const row of rows){
    const id=map.get(row.id)||'s'+row.id;
    if(linked(id)&&['cancelled','switched'].includes(row.status))continue;
    result.push(restore(row,id,prev.get(id),s.plan?.[id]));
  }
  const wants=me.card_wants||{};
  const wallet=ids(me.card_wallet);
  const spending=RATE_KEYS.map((key,i)=>{
    const value=digits(me.card_spend?.[key]);
    return value===digits(s.spending?.[i])?String(s.spending?.[i]??''):value>0?String(value):'';
  });
  return {
    userName:me.full_name||'',phone:me.phone||'',ids:wallet,spending,subs:result,
    one:!!wants.one,free:!!wants.free,onlyOwn:!!s.onlyOwn && wallet.length>0,
    banks:ids(wants.banks),skip:ids(wants.skip),pick:ids(wants.pick),
    cardDetails:me.card_details||{},spendPlans:me.spend_plans||{},
    cardSwitch:me.card_switch||null,reward:me.card_reward||'cashback',
  };
}
