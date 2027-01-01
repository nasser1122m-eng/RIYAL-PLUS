import {MOBILE_PLANS,NET_PLANS,daysOfPlan} from './engines/subs-catalog.js';
import {brandMarkOf,netLabelOf} from './engines/brand-mark.js';
import {cards} from './card-bridge.mjs';
import {summary as baseSummary,initData as initial,planOf,price,num,editDraft,finishEdit,heldIDs} from './model.mjs';
import {savingsRows} from './commitments.mjs';

export const localDay=(d=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Riyadh'}).format(d);
const plusDays=n=>new Date(Date.parse(localDay()+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const round=x=>Math.round((Number(x)+Number.EPSILON)*100)/100;
export const active=x=>!['cancelled','switched','paused'].includes(x.status);
export function initData(demo=false){
 const p=initial(demo);p.extras=[];p.userName='';p.banks=[];p.skip=[];
 if(demo){
  p.plan.mobile.day=plusDays(3);p.plan.home.day=plusDays(12);
  p.extras=[
   {id:'sNetflix',name:'Netflix · Premium',amount:71,cycle:'monthly',next_renewal:plusDays(7),status:'active',picked_kind:'video',commit:{name:'Netflix · Premium',amount:71,every:'month',ref:{type:'service',service:'netflix',plan:'premium'}}},
   {id:'sGym',name:'اشتراك النادي',amount:570,cycle:'months',every_months:3,next_renewal:plusDays(14),status:'active',picked_kind:'gym'}
  ];
 }
 return p;
}
export function subscriptions(p){
 const list=[];
 if(p.mode!=='cards')for(const [key,v] of Object.entries(p.plan)){
  if(!v.on)continue;
  const pl=planOf(key,v.level),home=key==='home',monthly=num(v.amount);
  if(!pl||!monthly)continue;
  const raw=(home?NET_PLANS:MOBILE_PLANS).find(x=>x.id===v.level);
  const n=home?0:daysOfPlan(raw),mos=raw.upfront?.months;
  const actual=monthly===pl.cost?(raw.upfront?.total??raw.price):monthly*(n?12*n/365:mos||1);
  const type=home?'internet':'mobile';
  list.push({id:key,level:v.level,name:pl.name,amount:round(actual),monthly,cycle:n?'days':mos?'months':'monthly',
   every_days:n||null,every_months:mos||null,status:'active',picked_kind:type,next_renewal:v.day||null,
   commit:{ref:{type,plan:v.level},name:pl.name,amount:round(actual),next:v.day||null}});
 }
 return list.concat(p.extras||[]);
}
export function markUrl(sub){
 const ref=sub.commit?.ref||sub.ref;
 const plan=ref?.type==='internet'&&NET_PLANS.find(x=>x.id===ref.plan);
 const logo=brandMarkOf(plan?{name:netLabelOf(plan)}:sub)?.logo;
 return /^\/brands\/[\w-]+\.png$/.test(logo||'')?'.'+logo:'';
}
export function saveItem(p,sub){
 if(['home','mobile'].includes(sub.id)){p.plan[sub.id].day=sub.next_renewal||'';return}
 p.extras??=[];
 const i=p.extras.findIndex(e=>e.id===sub.id);
 if(i<0)p.extras.push(sub);else p.extras[i]=sub;
}
export function summary(p){
 const out=baseSummary(p);
 if(!p.extras?.length)return out;
 // Include additional like-for-like savings once. Downgrades and conditional
 // offers are visible in commitments only, never in a paid estimate.
 const extras=p.extras.map(e=>e.previous||e);
 const rows=savingsRows(extras,localDay()).filter(r=>r.sure&&r.annual>0);
 if(!rows.length)return out;
 const list=out.list.concat(rows.map(r=>({key:'extra-'+r.id,extra:r.id,category:r.name,icon:'doc',year:r.annual,diff:Math.round(r.annual*100)/12,replacement:r.replacement}))).sort((a,b)=>b.year-a.year);
 const free=list.length>=2?list.at(-1):null,rest=list.filter(it=>it!==free);
 const total=list.reduce((n,r)=>n+Math.round(r.year*100),0)/12;
 const remaining=rest.reduce((n,r)=>n+Math.round(r.year*100),0)/12;
 return {...out,list,free,rest,total,remaining,bill:Math.round(remaining*12)>price*100?price:0};
}
export const applied=(p,key)=>key.startsWith('extra-')?!!p.extras?.find(r=>'extra-'+r.id===key)?.previous:p.applied.includes(key);
export function syncTools(s,data){
 const p=editDraft(s);
 const ids=[...new Set(data.ids.filter(k=>Object.hasOwn(cards,k)))];
 p.current=ids[0]||'none';p.owned=ids.slice(1);
 for(const key of ['userName','phone','banks','skip','one','free','onlyOwn','pick','spending','cardDetails','spendPlans','cardSwitch','reward'])if(data[key]!=null||key==='cardSwitch')p[key]=data[key];
 const walletChanged=JSON.stringify(heldIDs(s))!==JSON.stringify(ids);
 const nextSubs=[];
 for(const key of ['mobile','home']){
  const sub=data.subs.find(sub=>sub.id===key);
  if(sub?.level&&planOf(key,sub.level)){
   p.plan[key]={on:true,level:sub.level,amount:String(round(sub.monthly)),day:sub.next_renewal||''};
  }else if(s.mode!=='cards')p.plan[key].on=false;
 }
 for(const sub of data.subs){
  if(['mobile','home'].includes(sub.id)&&sub.level&&planOf(sub.id,sub.level))continue;
  nextSubs.push({...sub,id:['mobile','home'].includes(sub.id)?'s'+sub.id:sub.id});
 }
 p.extras=nextSubs;
 if(p.mode==='cards'&&data.subs.some(x=>['mobile','home'].includes(x.id)))p.mode='both';
 if(p.mode==='plans'&&(walletChanged||p.spending.some((x,i)=>num(x)!==num(s.spending[i]))))p.mode='both';
 if(!ids.length)p.onlyOwn=false;
 return finishEdit(p,s);
}
