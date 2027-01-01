import {cards,categories,advise,sampleCards} from './card-bridge.mjs';
import {plans,samplePlans,comparePlan} from './plan-bridge.mjs';
export const price=19;
const symbols=['basket','dine','gas','bag','bag','wallet','card','mobile','doc','plus'];
export const cats=categories.map(([,label],k)=>[label,symbols[k]]);
export const sampleSpend=['1500','1000','400','800','600','200','100','500','',''];
export const planOf=(key,id)=>plans[key].levels.find(l=>l.id===id);
function initialPlan(key,demo){
 const id=demo?samplePlans[key]:'';
 return {on:key==='mobile',level:id,amount:id?String(planOf(key,id).cost):''};
}
export const initData=demo=>({
 demo,mode:'both',spending:demo?[...sampleSpend]:cats.map(()=>''),
 current:demo?sampleCards[0]:'',owned:demo?sampleCards.slice(1):[],onlyOwn:false,free:false,one:false,
 plan:{mobile:initialPlan('mobile',demo),home:initialPlan('home',demo)},
 method:'wallet',paid:false,finished:false,applied:[],before:{},reference:''
});
export const heldIDs=p=>[p.current,...p.owned].filter(k=>k&&cards[k]);
export const fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
export function num(value){
 const v=String(value??'').trim().replace(/[٠-٩]/g,x=>String(x.charCodeAt(0)-1632)).replace(/[۰-۹]/g,x=>String(x.charCodeAt(0)-1776)).replace(/٫/g,'.').replace(/٬/g,',');
 if(!v)return 0;
 if(!/^(?:\d+|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/.test(v))return NaN;
 const x=Number(v.replaceAll(',',''));return x<=999999.99?x:NaN;
}
export function fold(v){
 return String(v).normalize('NFKD').toLowerCase().replace(/[\u064b-\u065f\u0670ـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[\s_-]/g,'');
}
export const amounts=p=>p.spending.map(num);
// Keep the current wallet and service choices in the profile. The original
// selection is used exclusively for comparing the plan and for undo.
function selection(p,key){
 if(key==='wallet')return {current:p.current,owned:[...p.owned]};
 return {...p.plan[key]};
}
function setSelection(p,key,choice){
 if(key==='wallet'){p.current=choice.current;p.owned=[...choice.owned]}
 else p.plan[key]={...choice};
}
export function originalProfile(p){
 const base={...p,plan:{...p.plan},applied:[],before:{}};
 for(const key of p.applied)if(p.before?.[key])setSelection(base,key,p.before[key]);
 return base;
}
export function toggleStep(p,key){
 if(!p.finished)return false;
 if(p.applied.includes(key)){
  if(!p.before?.[key])return false;
  setSelection(p,key,key==='wallet'||!Object.hasOwn(p.plan[key],'day')?p.before[key]:{...p.before[key],day:p.plan[key].day});
  delete p.before[key];
  p.applied=p.applied.filter(k=>k!==key);
  return true;
 }
 const row=summary(p).list.find(item=>item.key===key);
 if(!row)return false;
 const next=row.card
  ?{current:row.wallet.best[0],owned:row.wallet.best.slice(1)}
  :{...p.plan[key],on:true,level:row.candidate.id,amount:String(row.candidate.cost)};
 p.before??={};
 p.before[key]=selection(p,key);
 setSelection(p,key,next);
 p.applied.push(key);
 return true;
}
// v3 stored checkmarks without changing the active products. Upgrade each
// affected profile once. Do not carry forward steps no longer supported.
export function restoreProfile(p){
 if(!p || typeof p!=='object'||!Array.isArray(p.owned)||!Array.isArray(p.spending)||!p.plan)return null;
 const prior=[...new Set(p.applied||[])];
 p.applied=prior.filter(key=>p.before?.[key]);
 p.before??={};
 for(const key of prior)if(!p.applied.includes(key))toggleStep(p,key);
 return p;
}
export function editDraft(p){
 const draft=structuredClone(p);
 draft.before={};draft.applied=[];
 return draft;
}
export function finishEdit(draft,p){
 const sameWallet=draft.mode!=='plans' && ['banks','skip','pick'].every(k=>JSON.stringify(p[k]||[])===JSON.stringify(draft[k]||[])) && ['free','one','onlyOwn'].every(k=>draft[k]===p[k]) &&
  amounts(p).every((x,i)=>x===num(draft.spending[i])) &&
  JSON.stringify(heldIDs(p))===JSON.stringify(heldIDs(draft));
 for(const key of p.applied){
  const intact=key==='wallet'?sameWallet:draft.mode!=='cards'&&draft.plan[key].on&&
   draft.plan[key].level===p.plan[key].level&&num(draft.plan[key].amount)===num(p.plan[key].amount);
  if(intact&&p.before?.[key]){
   draft.before[key]=structuredClone(p.before[key]);
   draft.applied.push(key);
  }
 }
 return draft;
}
// Keep the same free offer even when the user removes all card gains.
// Price only the additional, undisclosed annual savings, in whole halalas.
export function priceBreakdown(list){
 const free=list.find(r=>r.key==='mobile')||list.find(r=>r.key==='home')||
  list.filter(r=>r.extra).sort((a,b)=>a.key.localeCompare(b.key))[0]||null;
 const rest=list.filter(r=>r!==free);
 const annualHalalas=rows=>rows.reduce((sum,r)=>sum+Math.round(r.year*100),0);
 const locked=annualHalalas(rest);
 return {list,free,rest,total:annualHalalas(list)/12,remaining:locked/12,bill:locked>price*100?price:0};
}

export function summary(profile){
 const p=originalProfile(profile);
 const list=[],bills={},wallet=p.mode==='plans'?null:advise(amounts(p),heldIDs(p),{onlyOwn:p.onlyOwn,free:p.free,one:p.one,banks:p.banks||[],skip:p.skip||[],pick:p.pick||[]});
 if(wallet?.gainYear>0&&!wallet.warning){
  const has=wallet.best.every(id=>heldIDs(p).includes(id));
  list.push({key:'wallet',category:'البطاقات',card:true,icon:'card',has,wallet,year:wallet.gainYear,diff:wallet.gainYear*100/12});
 }
 if(p.mode!=='cards')for(const [k,plan] of Object.entries(p.plan)){
  if(!plan.on)continue;
  const current=planOf(k,plan.level), amount=num(plan.amount);
  const result=comparePlan(k,plan.level,amount);
  bills[k]={...result,current,amount};
  if(result.candidate&&result.diff>0){
   list.push({key:k,category:plans[k].name,icon:plans[k].icon,...bills[k],year:result.diff*12/100});
  }
 }
 list.sort((a,b)=>b.year-a.year);
 return {...priceBreakdown(list),wallet,bills};
}
