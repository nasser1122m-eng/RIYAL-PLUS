// Uses the same published plans, tips and comparison logic as the Qaren client.
import {
 MOBILE_PLANS, NET_PLANS, NET_BRANDS, SERVICES, READ_ON, READ_ON_3,
 altRows, GYMS_NEARBY, MOBILE_TIPS, STREAM_TIPS, HELP_TIPS, mapsSearch, cheaperMatches, netMatches, TIER_AR, offerLive, serviceTips, daysOfPlan, brandOf, readOnOfPlan, readOnOfNet, planLineOf
} from './engines/subs-catalog.js';
import {NEW_KINDS,NEEDS,newOptions} from './engines/new-commitment.js';
import {cycleName,cleanMonths} from './engines/cycle.js';
import {parts} from './engines/pay-days.js';
import {nextPayment} from './calendar.mjs';
import {comparePlan,plans} from './plan-bridge.mjs';
import {num,fold} from './model.mjs';

const todayIso=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Riyadh'}).format(new Date());
const labels={mobile:'فاتورة الجوال',internet:'إنترنت البيت',gym:'النادي',video:'المشاهدة',music:'الموسيقى',meals:'أكل صحي',help:'العمالة المنزلية',other:'غير ذلك'};
const round=n=>Math.round((n+Number.EPSILON*Math.abs(n))*100)/100;
const active=s=>!['cancelled','switched','paused'].includes(s.status);
const linked=s=>['mobile','home'].includes(s.id);
const days=s=>Number(s.every_days);
const period=s=>[28,30].includes(days(s))?`كل ${days(s)} يوم`:cycleName(s);
const annual=s=>{
 // The calendar stores a rounded charge. Keep user-entered monthly overrides
 // exact even on a 28- or 30-day plan, just as the annual comparison does.
 if(linked(s)&&s.monthly>0&&s.monthly!==planInfo(s)?.cost)return s.monthly*12;
 return Number(s.amount||0)*([28,30].includes(days(s))?365/days(s):s.cycle==='weekly'?52:s.cycle==='yearly'?1:s.cycle==='months'?12/(cleanMonths(s.every_months)||1):12);
};
const kindOf=s=>{
 const kind=s.picked_kind&&s.picked_kind!=='other'?s.picked_kind:normalizeImport(s).picked_kind;
 return labels[kind]&&kind!=='other'?kind:({mobile:'mobile',home:'internet'}[s.id])||'other';
};
const choice=(kind,name,amount,ref,source,readOn,extra={})=>({picked_kind:kind,name,amount,ref,source,readOn,cycle:'monthly',...extra});
function mobile(p){
 const d=daysOfPlan(p), b=brandOf(p.brand);
 return choice('mobile',`${b?.nameAr||p.brand} ${p.name}`,p.price,{type:'mobile',plan:p.id},p.source||b?.source,readOnOfPlan(p),{cycle:d?'days':'monthly',every_days:d||null,line:planLineOf(p)});
}
function net(p){
 return choice('internet',`${NET_BRANDS[p.brand]} ${p.name}`,p.upfront?.total||p.price,{type:'internet',plan:p.id},p.source,readOnOfNet(p),{cycle:p.upfront?'months':'monthly',every_months:p.upfront?.months,line:`${p.mbps} ميجا · ${p.tech==='5g'?'5G':'ألياف'}`});
}
const service=(s,p)=>choice(s.kind,`${s.nameAr} ${p.name}`,p.price,{type:'service',service:s.id,plan:p.id},s.source,s.readOn||READ_ON);
const bill=(kind,r)=>choice(kind,`${r.alt.nameAr} · ${r.plan.nameAr}`,r.price*(r.plan.per==='visit'?2:1),{type:'bill',bill:kind},r.alt.source,r.alt.readOn||READ_ON_3,{maps:r.alt.mapsQuery?mapsSearch(r.alt.mapsQuery):'',from:r.plan.from,cycle:r.plan.per==='year'?'yearly':r.plan.per==='visit'?'weekly':'monthly',line:r.plan.per==='visit'?'زيارتان أسبوعيًا':r.plan.lineAr});
function catalogue(kind,today){
 if(kind==='mobile')return MOBILE_PLANS.map(mobile);
 if(kind==='internet')return NET_PLANS.map(net);
 if(kind==='gym'||kind==='help')return altRows(kind,0,today).map(row=>bill(kind,row));
 return SERVICES.filter(s=>s.kind===kind).flatMap(s=>s.plans.map(p=>service(s,p)));
}
function recommendation(s,subs,today,includeLinked=false){
 if((linked(s)&&!includeLinked)||!active(s)||s.previous||s.confirmed===false)return null;
 const ref=s.commit?.ref||s.ref,kind=kindOf(s);
 const cost=annual(s);
 const candidate=(next,note,sure)=>next&&cost>annual(next)&&round(cost-annual(next))>0?
  {next,note,sure,year:round(cost-annual(next))}:null;
 if(ref?.type==='mobile'||ref?.type==='internet'){
  const r=comparePlan(ref.type==='mobile'?'mobile':'home',ref.plan,round(cost/12));
  const alt=r.candidate?r:r.conditional;
  if(!alt?.candidate)return null;
  const next=catalogue(kind,today).find(x=>x.ref.plan===alt.candidate.id);
  return candidate(next,alt.note,Boolean(r.candidate));
 }
 if(ref?.type==='service'&&s.cycle==='monthly'){
  const svc=SERVICES.find(x=>x.id===ref.service),p=svc?.plans.find(x=>x.id===ref.plan);
  if(!p)return null;
  const picked={};
  for(const x of subs.filter(active)){
   const other=x.commit?.ref;
   if(other?.type==='service')picked[other.service]=other.plan;
  }
  picked[svc.id]=p.id;
  const tip=serviceTips(picked).find(t=>t.service===svc.id&&t.yearly>0);
  if(!tip)return null;
  if(p.yearly&&Math.abs(p.price*12-p.yearly-tip.yearly)<.01){
   return candidate({...service(svc,p),name:svc.nameAr+' · سنوي',amount:p.yearly,cycle:'yearly'},'نفس الاشتراك بدفعة سنوية مقدّمة.',true);
  }
  for(const link of [p.swap,p.down]){
   const other=svc.plans.find(x=>x.id===link?.to);
   if(other&&Math.abs((p.price-other.price)*12-tip.yearly)<.01){
    if(svc.id==='youtube'&&other.id==='lite'&&SERVICES.some(x=>x.kind==='music'&&picked[x.id]))return null;
    return candidate(service(svc,other),link.noteAr||link.lossAr,link===p.swap);
   }
  }
  if(Math.abs(p.price*12-tip.yearly)<.01)return candidate({name:tip.titleAr,amount:0,cycle:'monthly',source:tip.source,readOn:svc.readOn,cancel:true},tip.lineAr,false);
 }
 if(kind==='gym'||kind==='help'){
  const options=altRows(kind,cost/12,today).filter(row=>row.saves>0);
  const best=options[0];if(!best)return null;
  return candidate(bill(kind,best),[best.plan.from?'السعر يبدأ من المبلغ المعروض.':'',best.plan.lineAr, best.plan.per==='visit'?'حسبنا زيارتين في الأسبوع.':'','تأكد من الفرع والخدمة والمدة.'].filter(Boolean).join(' '),false);
 }
 return null;
}
function rowsOf(subs,today){
 return subs.filter(active).map(sub=>({sub,offer:recommendation(sub,subs,today)}))
  .sort((a,b)=>(b.offer?.year||0)-(a.offer?.year||0)||annual(b.sub)-annual(a.sub));
}
export function subStats(subs=[],today=todayIso()){
 const rows=rowsOf(subs,today),sumBy=fn=>rows.reduce((n,x)=>n+fn(x),0);
 const total=sumBy(x=>annual(x.sub));
 return {monthly:round(total/12),annual:round(total),sure:round(sumBy(x=>x.offer?.sure?x.offer.year:0)),conditional:round(sumBy(x=>x.offer&&!x.offer.sure?x.offer.year:0))};
}
function prepare(input,draft){
 const {name,amount,cycle,every_months,every_days,next_renewal}=input;
 const clean=name.trim().slice(0,60);
 if(!clean||!(amount>0&&amount<=999999))return {error:'اكتب اسم الالتزام ومبلغًا صحيحًا أكبر من صفر.'};
 if(cycle==='months'&&!cleanMonths(every_months))return {error:'حدّد عدد الشهور من ٢ إلى ٣٦.'};
 if(next_renewal&&!parts(next_renewal))return {error:'راجع تاريخ الدفعة.'};
 const ref=draft.ref??draft.commit?.ref;
 const category=ref?.type==='service'?'subscriptions':'bills';
 const every=cycle==='months'?({3:'quarter',6:'half',12:'year'}[every_months]||'month'):cycle==='yearly'?'year':cycle==='weekly'?'week':every_days===28?'four':'month';
 return {id:draft.id||'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:clean,merchant:clean,amount:round(amount),cycle,
  every_months:cycle==='months'?every_months:null,every_days:cycle==='days'?every_days:null,next_renewal:next_renewal||null,
  status:draft.status||'active',confirmed:true,manual:true,picked_kind:kindOf(draft),category,kind:category==='subscriptions'?'sub':'bill',
  commit:{name:clean,amount:round(amount),every,next:next_renewal||null,...(ref?{ref}:{})}};
}


export function savingsRows(subs=[],today=todayIso()){
 return rowsOf(subs,today).filter(x=>x.offer).map(({sub,offer})=>({id:sub.id,name:sub.name,annual:offer.year,replacement:offer.next.name,sure:offer.sure}));
}
// Match the statement reader's cycle labels to the actual payment instead
// of showing the monthly equivalent on the day of a quarterly payment.
export function normalizeImport(row){
 const {commit}=row;
 if(!commit)return row;
 const ref=commit.ref;
 const kind=ref?.type==='service'?SERVICES.find(x=>x.id===ref.service)?.kind:
  ref?.type==='bill'?ref.bill:ref?.type;
 const cadence={four:['days',null,28],quarter:['months',3],half:['months',6],year:['yearly'],week:['weekly'],month:['monthly']}[commit.every];
 const out={...row,picked_kind:labels[kind]?kind:(row.picked_kind||'other')};
 if(cadence&&Number(commit.amount)>0){
  out.amount=round(Number(commit.amount));out.cycle=cadence[0];out.every_months=cadence[1]||null;out.every_days=cadence[2]||null;
 }
 return out;
}
function tipsFor(s){
 const kind=kindOf(s);
 return kind==='mobile'?MOBILE_TIPS:kind==='help'?HELP_TIPS:STREAM_TIPS.filter(t=>t.kinds.includes(kind));
}
const refOf=s=>s.commit?.ref||s.ref;
const linkedKey=kind=>kind==='mobile'?'mobile':'home';
function planInfo(s){
 const ref=refOf(s);
 if(!['mobile','internet'].includes(ref?.type))return;
 return plans[linkedKey(ref.type)].levels.find(x=>x.id===ref.plan);
}
function suggestions(s,subs,today){
 if(!active(s)||s.previous||s.confirmed===false)return [];
 // Linked offers share the main app's calculator. Counting is still done
 // in one place only, by summary(), outside subStats and savingsRows.
 const kind=kindOf(s),ref=refOf(s),cost=annual(s);
 const preferred=recommendation(s,subs,today,true);
 const out=preferred?[preferred]:[];
 if(ref?.type==='mobile'||ref?.type==='internet'){
  const cell=ref.type==='mobile';
  const current=(cell?MOBILE_PLANS:NET_PLANS).find(p=>p.id===ref.plan);
  if(!current)return out;
  const matches=cell?cheaperMatches(current,undefined,MOBILE_PLANS.length,cost):netMatches({...current,price:cost/12},undefined,NET_PLANS.length);
  for(const m of matches){
   if(m.plan.id===preferred?.next.ref?.plan)continue;
   const next=cell?mobile(m.plan):net(m.plan),year=round(cost-annual(next));
   if(!(year>0))continue;
   const note=[m.tier==='same'?'خيار إضافي، راجع الشروط':TIER_AR[m.tier],...m.differsAr,planInfo(next)?.conditions,
    cell&&Boolean(current.prepaid)!==Boolean(m.plan.prepaid)?'يختلف نوع الدفع بين مسبق الدفع والمفوتر':''].filter(Boolean).join(' · ');
   out.push({next,note,sure:false,year});
  }
 }else if(kind==='gym'||kind==='help'){
  for(const r of altRows(kind,cost/12,today)){
   const next=bill(kind,r);
   if(next.name===preferred?.next.name)continue;
   out.push({next,note:[r.plan.lineAr,r.plan.from?'سعر يبدأ من المبلغ المعروض.':'',r.alt.whereAr,'تحقّق من التغطية والمدة.'].filter(Boolean).join(' · '),sure:false,year:round(cost-annual(next))});
  }
 }
 return out;
}
let draft,iso,options,reclass;
export function commitmentsUI({subs=[],dashboard=false,applied=[],info,btn,icon,esc,money,pop,toast,refresh,close,save,remove,mark}){
 const today=todayIso(),find=id=>subs.find(x=>x.id===id);
 const link=(url,label)=>/^https:\/\//.test(url||'')?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`:'';
 const source=x=>`<div class="sub-source">${link(x.source,'صفحة العرض')}${link(x.maps,'أقرب فرع')}${x.readOn?`<small>تاريخ الدليل <bdi>${esc(x.readOn)}</bdi></small>`:''}</div>`;
 const rate=x=>`${x.from?'من ':''}${money(x.amount)} · ${period(x)}`;
 const head=x=>`<div class="sub-head">${mark?.(x)||''}<div><strong>${esc(x.name)}</strong><small>${rate(x)}</small></div></div>`;
 const editKey=s=>(linked(s)?'linked:':'subedit:')+s.id;
 const linkedStep=s=>linked(s)&&info?.list?.find(r=>r.key===s.id);
 const optionsFor=s=>applied.includes(s.id)?[]:suggestions(s,subs,today);
 const rows=subs.filter(active).map(sub=>({sub,offers:optionsFor(sub)})).sort((a,b)=>
  Number(!!b.offers[0]?.sure)-Number(!!a.offers[0]?.sure)||(b.offers[0]?.year||0)-(a.offers[0]?.year||0)||annual(b.sub)-annual(a.sub));
 function overview(){
  const total=rows.reduce((n,x)=>n+annual(x.sub),0);
  const sure=rows.reduce((n,{offers,sub})=>n+(offers[0]?.sure?(linkedStep(sub)?.year||offers[0].year):0),0);
  return `<section class="sub-top">
   <small>متوسط التزاماتك بالشهر</small>
   <strong>${money(round(total/12))}</strong>
   ${sure>0?`<small class="sub-sure">تقدر توفّر ${money(round(sure))} بالسنة بنفس الخدمة</small>`:''}
  </section>`;
 }
 function tips(s){
  const list=tipsFor(s);
  return `${kindOf(s)==='gym'?`<div class="sub-source">${link(GYMS_NEARBY,'كل النوادي القريبة منك')}</div>`:''}
  ${list.length?`<h3>طرق ثانية توفّر فيها</h3>${list.map(t=>`<details><summary>${esc(t.titleAr)}${icon('down',16)}</summary><p>${esc(t.bodyAr)}</p><div class="sub-source">${t.sources.map(x=>link(x.url,x.labelAr)).join('')}<small>${esc(t.readOn||'')}</small></div></details>`).join('')}`:''}`;
 }
 function dueText(s){
  const next=nextPayment(s,today);
  if(!next)return '';
  if(next===today)return 'اليوم';
  return new Date(next+'T12:00:00Z').toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'long',year:next.slice(0,4)!==today.slice(0,4)?'numeric':undefined,timeZone:'Asia/Riyadh'});
 }
 function row(s,offers=[]){
  const o=offers[0],next=dueText(s),done=s.previous||applied.includes(s.id);
  const when=active(s)?[period(s),next].filter(Boolean).join(' · '):'متوقف';
  const hint=!active(s)?'':s.confirmed===false?'راجع المبلغ':done?'تم التغيير':
   o?.sure?`وفّر ${money(o.year)} بالسنة`:o?'بديل بشروط مختلفة':'';
  return btn('subopen:'+s.id,`<span class="sub-avatar">${mark?.(s)||icon('doc',19)}</span>
    <span class="sub-name"><strong dir="auto">${esc(s.name)}</strong><small>${when}</small></span>
    <span class="sub-price"><b>${money(s.amount)}</b>${hint?`<small class="${o?.sure||done?'sub-sure':''}">${hint}</small>`:''}</span>
    ${icon('left',15)}`,'sub-line',`id="sub-${esc(s.id)}" aria-haspopup="dialog"`);
 }
 function openRow(s){
  const list=optionsFor(s),o=list[0],step=linkedStep(s),done=step&&applied.includes(s.id);
  const nextText=dueText(s),plan=planInfo(s),lesson=tipsFor(s).length||kindOf(s)==='gym';
  pop('تفاصيل الالتزام',`<div class="sub-body sub-focus">
   ${head(s)}
   ${active(s)?`<div class="sub-spread"><small>الدفعة الجاية</small>${btn('subedit:'+s.id,nextText||'حدّد تاريخ الدفع','sub-txt')}</div>
   ${period(s)!=='شهري'?`<div class="sub-spread"><small>متوسط الشهر</small><b>${money(round(annual(s)/12))}</b></div>`:''}`:'<small>متوقف</small>'}
   ${s.previous||done?`<div class="sub-spread sub-history"><small>${s.previous?`سابقًا · ${esc(s.previous.name)}<br>`:''}فرق سنوي ${money(done?step.year:s.savedYear)}</small>${btn((done?'mark:':'subundo:')+s.id,'تراجع','sub-txt')}</div>`:''}
   ${o?`${btn('suboffer:'+s.id,`<span>${o.sure?'بنفس الخدمة':'بشروط مختلفة'} · ${esc(o.next.name)}</span><b>${o.next.from?'حتى ':''}${money(o.year)} بالسنة ${icon('left',15)}</b>`,'sub-offer'+(o.sure?'':' sub-trade'))}
   ${!o.sure?`<small>${esc(o.note)}</small>`:''}`:
   active(s)&&!s.previous&&!done&&s.confirmed!==false?`<small>${refOf(s)?'ما لقينا بديل أوفر يناسبها.':'ما عندنا مقارنة لسعر هذا الالتزام.'}</small>`:''}
   ${active(s)?`<div class="sub-links">${list.length||lesson||plan?btn('subways:'+s.id,list.length?'البدائل وخطوات التبديل':lesson?'طرق ثانية توفّر فيها':'تفاصيل الباقة','sub-txt'):''}
   ${o?link(o.next.source,'صفحة العرض'):''}${o?link(o.next.maps,'أقرب فرع'):''}
   ${!refOf(s)&&!s.previous?btn('submatch:'+s.id,'حدّد الباقة','sub-txt'):''}</div>`:''}
   ${btn(editKey(s),icon('edit',17)+(s.confirmed===false?'راجع المبلغ والتكرار من كشفك':active(s)?'تعديل الالتزام':'تعديل أو إعادة تفعيل'),'alt')}
  </div>`);
 }
 function render(){
  const stopped=subs.filter(s=>!active(s)),total=rows.reduce((n,row)=>n+annual(row.sub),0);
  const more=rows.reduce((n,{offers})=>n+Math.max(0,...offers.map(x=>x.year-(offers[0]?.sure?offers[0].year:0))),0);
  const breakdown=Object.keys(labels).map(k=>[k,rows.filter(x=>kindOf(x.sub)===k).reduce((n,x)=>n+annual(x.sub),0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
  const history=subs.filter(s=>s.previous||applied.includes(s.id));
  return `<section class="sub-area" id="sub-list">
  <div class="sub-actions">${btn('subadd',icon('plus',18)+'أضف التزام','primary')}${btn('subplan','قارن قبل الاشتراك','alt')}</div>
  ${rows.length?`<div class="sub-lines">${rows.map(x=>row(x.sub,x.offers)).join('')}</div>`:'<p class="fine">أضف أول التزام وحدّد موعده عشان يظهر في تقويمك.</p>'}
  ${subs.length?`<details class="sub-report"><summary>${history.length||stopped.length?'تفاصيل التكاليف والسجل':'تفاصيل التكاليف'} ${icon('down',16)}</summary>
   ${rows.length?`<div class="sub-spread"><strong>التكلفة السنوية</strong><b>${money(round(total))}</b></div>
   ${more>0?`<small>حتى ${money(round(more))} إضافية بالسنة إذا قبلت اختلافات في الخدمة أو الشروط. ما حسبناها ضمن التوفير.</small>`:''}
   <h3>توزيع التزاماتك الشهرية</h3>
   ${breakdown.map(([k,n])=>`<div class="sub-spread"><span>${labels[k]}</span><b>${money(round(n/12))}</b></div><progress max="${total}" value="${n}"></progress>`).join('')}
   <small class="fine">نحسب الأسبوع على ٥٢ دفعة بالسنة ودورات ٢٨ و٣٠ يومًا على ٣٦٥ يومًا. تأكد من السعر وشروط الاشتراك عند المزوّد.</small>`:''}
   ${history.length?`<h3>التغييرات المسجّلة (${history.length})</h3>
   ${history.map(s=>`<div class="sub-spread sub-history"><span>${s.previous?esc(s.previous.name)+' ← ':''}${active(s)?esc(s.name):'إلغاء الاشتراك'}<small>${money(s.savedYear||linkedStep(s)?.year||0)} بالسنة حسب اختياراتك</small></span>${btn((linked(s)?'mark:':'subundo:')+s.id,'تراجع','sub-txt')}</div>`).join('')}`:''}
   ${stopped.length?`<h3>المتوقفة (${stopped.length})</h3>${stopped.map(s=>row(s)).join('')}`:''}
  </details>`:''}</section>`;
 }
 function ways(id){
  const s=find(id);if(!s)return;
  const list=optionsFor(s),plan=planInfo(s);
  pop('تفاصيل الالتزام',`<div class="sub-body">${head(s)}${plan?`<small>${esc(plan.extra)}</small>${source(plan)}`:''}
   ${list.length?'<h3>البدائل وخطوات التبديل</h3>':''}
   ${list.map(({next,year,note,sure},i)=>`<div class="sub-item">${head(next)}<p>${esc(next.line||'')}</p><small>${esc(note)}</small>
   ${source(next)}${btn('suboffer:'+id+':'+i,`<span>كيف أبدّل؟</span><b>${next.from?'حتى ':''}${money(year)} بالسنة</b>`,'sub-offer'+(sure?'':' sub-trade'))}</div>`).join('')}
   ${tips(s)}</div>`);
 }
 function offer(id,index=0){
  const s=find(id);if(!s)return;
  const result=optionsFor(s)[index];
  if(!result)return edit(id);
  const {next,sure,year,note}=result;
  const act=linked(s)?(sure&&linkedStep(s)?'step:'+id:'linkedalt:'+id+':'+next.ref.plan):'subapply:'+id+':'+index;
  pop('تفاصيل البديل',`<div class="sub-body">${head(s)}<div class="sub-spread"><span>تكلفة السنة الحالية</span><b>${money(round(annual(s)))}</b></div>
   <div class="sub-item">${head(next)}<div class="sub-spread"><span>تكلفة السنة الجديدة</span><b>${money(round(annual(next)))}</b></div><small>${esc(next.line||'')}</small><p>${esc(note||'')}</p>${source(next)}</div>
   <div class="sub-spread"><span>الفرق السنوي${next.from?' حتى':''}</span><b class="gain">${money(year)}</b></div>
   ${sure?'':'<p class="caution">قد يتغيّر مستوى الخدمة أو شروطها. هذا الفرق خارج إجمالي التوفير.</p>'}
   <h3>خطوات التبديل</h3><ol class="sub-steps"><li>راجع الشروط ورسوم الإلغاء والتغطية عند المزوّد.</li>
   <li>${next.cancel?'تأكد أن الباقة الثانية تكفيك قبل ما تلغي اشتراكك.':'اطلب «'+esc(next.name)+'» وتأكد من السعر وتاريخ أول دفعة.'}</li>
   <li>تأكد من توقف الخصم القديم، ثم سجّل التغيير هنا.</li></ol>
   <small>ريال+ يحدّث سجلك فقط. ما يغيّر اشتراكك عند المزوّد.</small>
   ${btn(act,linked(s)&&sure&&linkedStep(s)?'راجع خطوة التغيير':next.cancel?'أوقفت الاشتراك عند المزوّد':'طبّقت التغيير عند المزوّد')}
   ${btn('subways:'+id,'كل البدائل والنصائح','link center')}</div>`);
 }
 const field=(key)=>document.getElementById('sub-'+key);

 function picker(planning=false){
  const keys=planning?NEW_KINDS:Object.keys(labels);
  const primary=dashboard&&!planning&&!reclass&&!iso?['mobile','home'].filter(k=>!subs.some(s=>s.id===k&&active(s))):[];
  const choices=keys.map(k=>{
   const key=k==='internet'?'home':k;
   const addPrimary=primary.includes(key);
   const title=addPrimary?plans[key].name:labels[k];
   return btn(addPrimary?'linked:'+key:(planning?'subcompare:':'subkind:')+k,title,'alt');
  }).join('');
  pop(planning?'قارن قبل ما تشترك':'وش الالتزام؟',`<div class="sub-grid">${choices}</div>
   ${primary.length?`<div class="sub-links">${primary.map(key=>btn('subkind:'+(key==='home'?'internet':key),key==='home'?'خط إنترنت إضافي':'خط جوال إضافي','sub-txt')).join('')}</div>`:''}`);
 }
 function add(date){reclass=null;iso=date||'';picker()}
 function compare(kind,want=NEEDS[kind]?.start){
  const needs=NEEDS[kind];
  const items=catalogue(kind,today);
  const offers=newOptions(kind,want,today,80).map(o=>{
   const svc=SERVICES.find(x=>x.id===o.brand);
   if(svc?.offer&&!offerLive(svc,today))o.noteAr=o.noteAr.split(' · ').filter(part=>part!==svc.offer.ar).join(' · ');
   return o;
  });
  options=offers.map(o=>{
   const [a,b,c]=o.key.split(':');
   if(a==='b'){
    const row=altRows(kind,0,today).find(r=>r.alt.id===b&&r.plan.id===c);
    return row?bill(kind,row):null;
   }
   return items.find(x=>x.ref.plan===(c||b)&&(!c||x.ref.service===b));
  });
  pop(labels[kind],`<div class="sub-body">${needs?`<strong>${needs.askAr}</strong><div class="sub-grid">${needs.options.map(o=>btn('subcompare:'+kind+':'+o.id,o.labelAr,'pill',`aria-pressed="${o.id===want}"`)).join('')}</div>`:''}
  <small>مرتّبة من الأقل تكلفة بالشهر. راجع شروط كل خيار.</small>
  ${offers.map((o,i)=>`<div class="sub-item"><div class="sub-spread"><strong>${esc(o.titleAr)}</strong><b class="gain">${money(o.monthly)} شهريًا</b></div>
  <small>${esc([o.lineAr,o.payAr,o.noteAr].filter(Boolean).join(' · '))}</small>${source(o)}
  ${options[i]?btn('subchoice:'+i,'أضف إلى التزاماتي','alt'):''}</div>`).join('')||'<p>ما لقينا خيارًا يطابق احتياجك.</p>'}</div>`);
 }
 function choose(kind){
  options=catalogue(kind,today);
  const custom={name:['help','gym'].includes(kind)?labels[kind]:'',amount:'',picked_kind:kind,cycle:'monthly',...(['gym','help'].includes(kind)?{ref:{type:'bill',bill:kind}}:{})};
  if(!options.length)return form(reclass?{...reclass,picked_kind:kind}:custom);
  pop(labels[kind],`<div class="sub-body"><input class="search" id="sub-query" type="search" placeholder="ابحث عن باقتك" aria-label="ابحث عن باقتك">${btn('submanual','أدخل الاسم والسعر بنفسي','alt')}<div id="sub-items"></div></div>`);
  const list=()=>{
   const q=fold(field('query').value);
   field('items').innerHTML=options.map((o,i)=>fold([o.name,o.ref.service,o.ref.plan,o.line].join(' ')).includes(q)?btn('subchoice:'+i,`<span>${esc(o.name)}<small>${rate(o)} ${esc(o.line||'')}</small></span>${icon('plus',18)}`,'sub-select'):'').join('')||'<small>ما لقينا الباقة. تقدر تدخلها يدويًا.</small>';
  };
  draft=reclass?{...custom,id:reclass.id,name:reclass.name,amount:reclass.amount,cycle:reclass.cycle,every_days:reclass.every_days,every_months:reclass.every_months}:custom;field('query').addEventListener('input',list);list();
 }
 function edit(id){const s=find(id);if(s){iso='';reclass=null;form(s)}}
 function form(s){
  draft=s;
  const fixed=linked(s),cycles={monthly:'شهري',weekly:'أسبوعي',yearly:'سنوي',months:'كل عدة شهور',d28:'كل ٢٨ يوم',d30:'كل ٣٠ يوم'};
  pop(s.id?'تعديل الالتزام':'إضافة التزام',`<div class="sub-body">
  ${fixed?head(s)+btn('linked:'+s.id,'تعديل الباقة وسعرها','sub-txt'):`<label>الاسم<input id="sub-name" maxlength="60" value="${esc(s.name)}" ${s.ref?.plan||s.commit?.ref?.plan?'readonly':''}></label>
  <label>المبلغ لكل دفعة بالريال<input id="sub-amount" dir="ltr" inputmode="decimal" maxlength="12" value="${esc(s.amount)}"></label>
  <label>تكرار الدفع<select id="sub-cycle">${Object.entries(cycles).map(([k,v])=>`<option value="${k}" ${(days(s)?'d'+days(s):s.cycle)===k?'selected':''}>${v}</option>`).join('')}</select></label>
  <label id="sub-monthbox" ${s.cycle==='months'?'':'hidden'}>كل كم شهر؟<input id="sub-months" inputmode="numeric" maxlength="2" value="${esc(s.every_months||3)}"></label>`}
  <label>تاريخ الدفعة القادمة<input type="date" id="sub-date" min="1900-01-01" max="2199-12-31" value="${esc(s.next_renewal||iso||'')}"></label>
  <small>تقدر تخليه فاضي وتضيف الموعد لاحقًا.</small>
  <small class="sub-error" id="sub-error" role="alert" hidden></small>
  ${btn('subsave',s.id?(s.confirmed===false?'تأكيد الالتزام':'حفظ التعديلات'):'إضافة الالتزام')}
  ${s.previous?btn('subundo:'+s.id,'تراجع عن تغيير الاشتراك','link center'):''}
  ${s.id&&!fixed?`<div class="sub-spread">${btn('subtoggle:'+s.id,active(s)?'إيقاف الالتزام':'إعادة التفعيل','link')}${btn('subdelete:'+s.id,'حذف','link sub-remove')}</div>`:''}</div>`);
  if(!fixed)field('cycle')?.addEventListener('change',()=>field('monthbox').hidden=field('cycle').value!=='months');
 }
 function submit(){
  const error=msg=>{field('error').textContent=msg;field('error').hidden=false};
  if(!field('date').checkValidity())return error('راجع تاريخ الدفعة.');
  const date=field('date').value||null;
  if(linked(draft))return save({...draft,next_renewal:date});
  const selected=field('cycle').value,d=selected.startsWith('d')?Number(selected.slice(1)):null;
  const result=prepare({name:field('name').value,amount:num(field('amount').value),cycle:d?'days':selected,every_months:num(field('months').value),every_days:d,next_renewal:date},draft);
  if(result.error)return error(result.error);
  if(draft.previous&&draft.amount===result.amount&&period(draft)===period(result))Object.assign(result,{previous:draft.previous,savedYear:draft.savedYear,savedSure:draft.savedSure});
  save(result);
 }
 function action(a,id,el){
  if(!a.startsWith('sub'))return false;
  const s=find(id);
  if(a==='subadd')add();
  else if(a==='subopen'&&s)openRow(s);
  else if(a==='submatch'&&s){reclass=s;iso=s.next_renewal||'';picker()}
  else if(a==='suball')field('list')?.scrollIntoView({block:'start'});
  else if(a==='subplan'){reclass=null;iso='';picker(true)}
  else if(a==='subkind')choose(id);
  else if(a==='subcompare')compare(id,el?.dataset.act.split(':')[2]);
  else if(a==='submanual')form(draft);
  else if(a==='subchoice'){
   const picked=options[Number(id)];
   if(picked)form(reclass?{...picked,id:reclass.id,amount:reclass.amount,cycle:reclass.cycle,every_days:reclass.every_days,every_months:reclass.every_months,next_renewal:reclass.next_renewal}:picked);
  }
  else if(a==='subsave')submit();
  else if(a==='subedit')edit(id);
  else if(a==='suboffer')offer(id,Number(el?.dataset?.act?.split(':')[2]||0));
  else if(a==='subways')ways(id);
  else if(s&&!linked(s)){
   if(a==='subtoggle')save(s.previous&&!active(s)&&s.previous.name===s.name?s.previous:{...s,status:active(s)?'cancelled':'active'});
   if(a==='subdelete')pop('حذف الالتزام؟',`<p>بينحذف ${esc(s.name)} من قائمتك وتقويمك.</p>${btn('subremove:'+id,'تأكيد الحذف')}${btn('subedit:'+id,'رجوع','link center')}`);
   if(a==='subremove')remove(id);
   if(a==='subundo'&&s.previous)save(s.previous);
   if(a==='subapply'){
    const result=optionsFor(s)[Number(el?.dataset?.act?.split(':')[2]||0)];
    if(!result)return true;
    const next=result.next;
    const updated=next.cancel?{...s,status:'cancelled'}:prepare({...next,next_renewal:null},{...next,id});
    if(!updated.error){
     save({...updated,previous:s,savedYear:result.year,savedSure:result.sure});
     toast?.('سجّلنا فرق '+result.year+' ريال بالسنة. '+(next.cancel?'':'حدّد موعد الدفعة الجديدة في التقويم.'));
    }
   }
  }else return false;
  return true;
 }
 return {render,action,edit,add,offer,overview};
}
