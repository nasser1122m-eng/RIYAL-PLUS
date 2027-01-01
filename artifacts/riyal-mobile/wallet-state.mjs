import {cards,categories} from './card-bridge.mjs';
import {heldIDs,num} from './model.mjs';
import {nextPayDate} from './engines/pay-days.js';
import {placeCategory} from './engines/pay-here.js';

export function merchantIndex(name){
 // Explicit delivery app names take priority over a generic store description.
 const place=String(name??'');
 if(/(?:^|[\s،-])(?:جاهز|هنقرستيشن|هنقر ستيشن|مرسول|كيتا|jahez|hungerstation|mrsool|keeta)(?=$|[\s،-])/iu.test(place))return 3;
 const key=placeCategory(place);
 return categories.findIndex(([k])=>k===key);
}
export function invalidateStep(p,key){
 p.applied=p.applied.filter(x=>x!==key);
 delete p.before[key];
 if(p.switchedOn)delete p.switchedOn[key];
}
export function updateCards(p,ids){
 const chosen=[...new Set(ids.filter(k=>Object.hasOwn(cards,k)))];
 if(chosen.join('|')===heldIDs(p).join('|'))return;
 invalidateStep(p,'wallet');
 p.current=chosen[0]||'none';p.owned=chosen.slice(1);
 if(!chosen.length)p.onlyOwn=false;
 if(p.mode==='plans'&&chosen.length)p.mode='both';
 p.pick=[];
 for(const id of Object.keys(p.cardDetails||{}))if(!chosen.includes(id))delete p.cardDetails[id];
}
export function updateSpending(p,values){
 if(values.length!==categories.length||values.some(x=>!Number.isFinite(num(x))))return false;
 if(values.some((x,i)=>num(x)!==num(p.spending[i])))invalidateStep(p,'wallet');
 p.spending=[...values];
 if(p.mode==='plans'&&values.some(x=>num(x)>0)){p.mode='both';p.current||='none'}
 return true;
}
export function parseCardDetails({limit,owed,day},today){
 const l=num(limit),o=num(owed),d=num(day);
 if(!Number.isFinite(l)||!Number.isFinite(o))return {error:'راجع المبالغ. اكتب صفر أو مبلغًا موجبًا بالريال.'};
 if(String(day??'').trim()&&(!Number.isInteger(d)||d<1||d>31))return {error:'اختر يوم السداد بين 1 و31 أو اتركه فاضي.'};
 return {limit:l,owed:o,dueDay:d||null,at:today};
}
export function dues(p,today){
 if(p.mode==='plans')return [];
 return heldIDs(p).flatMap(id=>{
  const d=p.cardDetails?.[id],day=Number(d?.dueDay);
  if(!Number.isInteger(day)||day<1||day>31)return [];
  // A 31st needs a long-month anchor even when the next due date is Feb 28.
  const anchor='2024-01-'+String(day).padStart(2,'0');
  const date=nextPayDate({next_renewal:anchor,cycle:'monthly'},today);
  if(!date)return [];
  return [{id:'cc-'+id,cardId:id,name:'سداد '+cards[id].name,amount:Number(d.owed)||0,cycle:'monthly',next_renewal:anchor,date}];
 }).sort((a,b)=>a.date.localeCompare(b.date));
}
export const annualRow=r=>Math.round(r.year*100);
export function progressOf(p,info){
 const completed=info.list.filter(r=>p.applied.includes(r.key)||(r.extra&&p.extras?.some(e=>e.id===r.extra&&e.previous&&e.savedSure!==false)));
 const done=completed.reduce((x,r)=>x+annualRow(r),0);
 const total=info.list.reduce((x,r)=>x+annualRow(r),0);
 return {completed,total:total/100,remaining:(total-done)/100,done:done/100};
}
