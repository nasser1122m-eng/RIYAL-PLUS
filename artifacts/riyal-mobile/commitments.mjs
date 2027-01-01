// Uses the same published plans, tips and comparison logic as the Qaren client.
import {
 MOBILE_PLANS, NET_PLANS, NET_BRANDS, SERVICES, READ_ON, READ_ON_3,
 altRows, serviceTips, daysOfPlan, brandOf, readOnOfPlan, readOnOfNet, planLineOf
} from './engines/subs-catalog.js';
import {NEW_KINDS,NEEDS,newOptions} from './engines/new-commitment.js';
import {cycleName,cleanMonths} from './engines/cycle.js';
import {parts} from './engines/pay-days.js';
import {nextPayment} from './calendar.mjs';
import {comparePlan} from './plan-bridge.mjs';
import {num,fold} from './model.mjs';

const todayIso=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Riyadh'}).format(new Date());
const labels={mobile:'فاتورة الجوال',internet:'إنترنت البيت',gym:'النادي',video:'المشاهدة',music:'الموسيقى',meals:'أكل صحي',help:'العمالة المنزلية',other:'غير ذلك'};
const round=n=>Math.round((n+Number.EPSILON*Math.abs(n))*100)/100;
const active=s=>!['cancelled','switched','paused'].includes(s.status);
const linked=s=>['mobile','home'].includes(s.id);
const days=s=>Number(s.every_days);
const period=s=>[28,30].includes(days(s))?`كل ${days(s)} يوم`:cycleName(s);
const annual=s=>Number(s.amount||0)*([28,30].includes(days(s))?365/days(s):s.cycle==='weekly'?52:s.cycle==='yearly'?1:s.cycle==='months'?12/(cleanMonths(s.every_months)||1):12);
const kindOf=s=>s.picked_kind||({mobile:'mobile',home:'internet'}[s.id])||'other';
const choice=(kind,name,amount,ref,source,readOn,extra={})=>({picked_kind:kind,name,amount,ref,source,readOn,cycle:'monthly',...extra});
function mobile(p){
 const d=daysOfPlan(p), b=brandOf(p.brand);
 return choice('mobile',`${b?.nameAr||p.brand} ${p.name}`,p.price,{type:'mobile',plan:p.id},p.source||b?.source,readOnOfPlan(p),{cycle:d?'days':'monthly',every_days:d||null,line:planLineOf(p)});
}
function net(p){
 return choice('internet',`${NET_BRANDS[p.brand]} ${p.name}`,p.upfront?.total||p.price,{type:'internet',plan:p.id},p.source,readOnOfNet(p),{cycle:p.upfront?'months':'monthly',every_months:p.upfront?.months,line:`${p.mbps} ميجا · ${p.tech==='5g'?'5G':'ألياف'}`});
}
const service=(s,p)=>choice(s.kind,`${s.nameAr} ${p.name}`,p.price,{type:'service',service:s.id,plan:p.id},s.source,s.readOn||READ_ON);
const bill=(kind,r)=>choice(kind,`${r.alt.nameAr} · ${r.plan.nameAr}`,r.price*(r.plan.per==='visit'?2:1),{type:'bill',bill:kind},r.alt.source,r.alt.readOn||READ_ON_3,{cycle:r.plan.per==='year'?'yearly':r.plan.per==='visit'?'weekly':'monthly',line:r.plan.per==='visit'?'زيارتان أسبوعيًا':r.plan.lineAr});
function catalogue(kind,today){
 if(kind==='mobile')return MOBILE_PLANS.map(mobile);
 if(kind==='internet')return NET_PLANS.map(net);
 if(kind==='gym'||kind==='help')return altRows(kind,0,today).map(row=>bill(kind,row));
 return SERVICES.filter(s=>s.kind===kind).flatMap(s=>s.plans.map(p=>service(s,p)));
}
function recommendation(s,subs,today){
 if(linked(s)||!active(s)||s.previous)return null;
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
   return candidate({...service(svc,p),amount:p.yearly,cycle:'yearly'},'نفس الاشتراك بدفعة سنوية مقدّمة.',true);
  }
  for(const link of [p.swap,p.down]){
   const other=svc.plans.find(x=>x.id===link?.to);
   if(other&&Math.abs((p.price-other.price)*12-tip.yearly)<.01){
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
let draft,iso,options;
export function commitmentsUI({subs=[],btn,icon,esc,money,pop,toast,refresh,close,save,remove,mark}){
 const today=todayIso(),find=id=>subs.find(x=>x.id===id);
 const source=x=>`<div class="src">${x.readOn?`<span>تاريخ الدليل <bdi>${esc(x.readOn)}</bdi></span>`:''}${/^https:\/\//.test(x.source)?`<a href="${esc(x.source)}" target="_blank" rel="noopener noreferrer">المصدر</a>`:''}</div>`;
 const rate=x=>`${money(x.amount)} · ${period(x)}`;
 const head=x=>`<div class="sub-head">${mark?.(x)||''}<div><strong>${esc(x.name)}</strong><small>${rate(x)}</small></div></div>`;
 function overview(){
  const stat=subStats(subs,today);
  return `<section class="sub-top">${btn('suball',`<small>متوسط الشهر</small><strong>${money(stat.monthly)}</strong>`,'sub-metric')}${btn('suball',`<small>التكلفة السنوية</small><strong>${money(stat.annual)}</strong>`,'sub-metric')}</section>`;
 }
 function row(s,offer){
  const next=nextPayment(s,today);
  return `<article class="sub-item" id="sub-${esc(s.id)}">
  <div class="sub-spread">${head(s)}${btn('subedit:'+s.id,icon('edit',18),'round',`aria-label="عدّل ${esc(s.name)}"`)}</div>
  ${active(s)?`<small>${next?`الدفعة القادمة <bdi>${esc(next)}</bdi>`:btn('subedit:'+s.id,'حدّد تاريخ الدفع','sub-txt')}${period(s)!=='شهري'?` · متوسط الشهر ${money(annual(s)/12)}`:''}</small>`:'<small>متوقف</small>'}
  ${s.previous?`<div class="sub-spread"><small>التغيير المسجّل · ${money(s.savedYear)} بالسنة</small>${btn('subundo:'+s.id,'تراجع','sub-txt')}</div>`:''}
  ${offer?btn('suboffer:'+s.id,`<span>${offer.sure?'بديل بنفس الخدمة':'بديل بشروط مختلفة'}</span><b>${money(offer.year)} بالسنة</b>`,'sub-offer'):''}</article>`;
 }
 function render(){
  const rows=rowsOf(subs,today),stopped=subs.filter(s=>!active(s)),stat=subStats(subs,today);
  const breakdown=Object.keys(labels).map(k=>[k,rows.filter(x=>kindOf(x.sub)===k).reduce((n,x)=>n+annual(x.sub),0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
  return `<section class="sub-area" id="sub-list"><div class="sub-actions">${btn('subadd',icon('plus',18)+'أضف التزام','primary')}${btn('subplan','ناوي أشترك','alt')}</div>
  ${rows.length?`<details><summary>توزيع التزاماتك الشهرية ${icon('down',17)}</summary>
  ${breakdown.map(([k,n])=>`<div class="sub-spread"><span>${labels[k]}</span><b>${money(n/12)}</b></div><progress max="${stat.annual}" value="${n}"></progress>`).join('')}</details>`:''}
  <h2>التزاماتي <small>${rows.length}</small></h2>
  ${stat.sure?`<small>توفير إضافي محتمل ${money(stat.sure)} سنويًا من التزاماتك المضافة.</small>`:''}
  ${stat.conditional?`<small>${money(stat.conditional)} سنويًا من بدائل مشروطة، خارج إجمالي التوفير.</small>`:''}
  ${rows.map(x=>row(x.sub,x.offer)).join('')||'<p class="fine">أضف أول التزام لك وحدّد تاريخ سحبه عشان يظهر في تقويمك.</p>'}
  ${stopped.length?`<details><summary>المتوقفة (${stopped.length}) ${icon('down',16)}</summary>${stopped.map(s=>row(s)).join('')}</details>`:''}
  <small class="fine">مبالغ الأسبوع محسوبة على ٥٢ دفعة بالسنة. دورات ٢٨ و٣٠ يومًا على ٣٦٥ يومًا.</small></section>`;
 }
 function offer(id){
  const s=find(id);if(!s)return;
  const result=recommendation(s,subs,today);
  if(!result)return edit(id);
  const {next,sure,year,note}=result;
  pop('تفاصيل البديل',`<div class="sub-body">${head(s)}<div class="sub-spread"><span>تكلفة السنة الحالية</span><b>${money(annual(s))}</b></div>
   <div class="sub-item">${head(next)}<div class="sub-spread"><span>تكلفة السنة الجديدة</span><b>${money(annual(next))}</b></div><p>${esc(note||'')}</p>${source(next)}</div>
   <div class="sub-spread"><span>الفرق السنوي</span><b class="gain">${money(year)}</b></div>
   ${sure?'':'<p class="caution">قد يتغيّر مستوى الخدمة أو شروطها. هذا الفرق خارج إجمالي التوفير.</p>'}
   <small>التغيير يسجَّل هنا فقط. غيّر اشتراكك عند المزوّد أولًا وراجع موعد الدفعة الجديدة.</small>
   ${btn('subapply:'+id,next.cancel?'أوقفت الاشتراك عند المزوّد':'طبّقت التغيير عند المزوّد')}</div>`);
 }
 const field=(key)=>document.getElementById('sub-'+key);

 function picker(planning=false){
  pop(planning?'قارن قبل ما تشترك':'وش الالتزام؟',`<div class="sub-grid">${(planning?NEW_KINDS:Object.keys(labels)).map(k=>btn((planning?'subcompare:':'subkind:')+k,labels[k],'alt')).join('')}</div>`);
 }
 function add(date){iso=date||'';picker()}
 function compare(kind,want=NEEDS[kind]?.start){
  const needs=NEEDS[kind];
  const offers=newOptions(kind,want,today,40);
  options=offers.map(o=>{
   const [a,b,c]=o.key.split(':');
   if(a==='b'){
    const row=altRows(kind,0,today).find(r=>r.alt.id===b&&r.plan.id===c);
    return row?bill(kind,row):null;
   }
   return catalogue(kind,today).find(x=>x.ref.plan===(c||b)&&(!c||x.ref.service===b));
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
  if(!options.length)return form(custom);
  pop(labels[kind],`<div class="sub-body"><input class="search" id="sub-query" type="search" placeholder="ابحث عن باقتك" aria-label="ابحث عن باقتك">${btn('submanual','أدخل الاسم والسعر بنفسي','alt')}<div id="sub-items"></div></div>`);
  const list=()=>{
   const q=fold(field('query').value);
   field('items').innerHTML=options.map((o,i)=>fold([o.name,o.ref.service,o.ref.plan,o.line].join(' ')).includes(q)?btn('subchoice:'+i,`<span>${esc(o.name)}<small>${rate(o)} ${esc(o.line||'')}</small></span>${icon('plus',18)}`,'sub-select'):'').join('')||'<small>ما لقينا الباقة. تقدر تدخلها يدويًا.</small>';
  };
  draft=custom;field('query').addEventListener('input',list);list();
 }
 function edit(id){const s=find(id);if(s){iso='';form(s)}}
 function form(s){
  draft=s;
  const fixed=linked(s),cycles={monthly:'شهري',weekly:'أسبوعي',yearly:'سنوي',months:'كل عدة شهور',d28:'كل ٢٨ يوم',d30:'كل ٣٠ يوم'};
  pop(s.id?'تعديل الالتزام':'إضافة التزام',`<div class="sub-body">
  ${fixed?head(s)+'<small>هذه الباقة مرتبطة بخطتك. لتغييرها استخدم «تعديل أرقامي» في الرئيسية.</small>':`<label>الاسم<input id="sub-name" maxlength="60" value="${esc(s.name)}" ${s.ref?.plan||s.commit?.ref?.plan?'readonly':''}></label>
  <label>المبلغ لكل دفعة بالريال<input id="sub-amount" dir="ltr" inputmode="decimal" maxlength="12" value="${esc(s.amount)}"></label>
  <label>تكرار الدفع<select id="sub-cycle">${Object.entries(cycles).map(([k,v])=>`<option value="${k}" ${(days(s)?'d'+days(s):s.cycle)===k?'selected':''}>${v}</option>`).join('')}</select></label>
  <label id="sub-monthbox" ${s.cycle==='months'?'':'hidden'}>كل كم شهر؟<input id="sub-months" inputmode="numeric" maxlength="2" value="${esc(s.every_months||3)}"></label>`}
  <label>تاريخ الدفعة القادمة<input type="date" id="sub-date" min="1900-01-01" max="2199-12-31" value="${esc(s.next_renewal||iso||'')}"></label>
  <small>تقدر تخليه فاضي وتضيف الموعد لاحقًا.</small>
  <small class="sub-error" id="sub-error" role="alert" hidden></small>
  ${btn('subsave',s.id?'حفظ التعديلات':'إضافة الالتزام')}
  ${s.id&&!fixed?`<div class="sub-spread">${btn('subtoggle:'+s.id,active(s)?'إيقاف الالتزام':'إعادة التفعيل','link')}${btn('subdelete:'+s.id,'حذف','link sub-remove')}</div>`:''}</div>`);
  if(!fixed)field('cycle').addEventListener('change',()=>field('monthbox').hidden=field('cycle').value!=='months');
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
  else if(a==='suball')field('list')?.scrollIntoView({block:'start'});
  else if(a==='subplan'){iso='';picker(true)}
  else if(a==='subkind')choose(id);
  else if(a==='subcompare')compare(id,el?.dataset.act.split(':')[2]);
  else if(a==='submanual')form(draft);
  else if(a==='subchoice')form(options[Number(id)]);
  else if(a==='subsave')submit();
  else if(a==='subedit')edit(id);
  else if(a==='suboffer')offer(id);
  else if(s&&!linked(s)){
   if(a==='subtoggle')save(s.previous&&!active(s)?s.previous:{...s,status:active(s)?'cancelled':'active'});
   if(a==='subdelete')pop('حذف الالتزام؟',`<p>بينحذف ${esc(s.name)} من قائمتك وتقويمك.</p>${btn('subremove:'+id,'تأكيد الحذف')}${btn('subedit:'+id,'رجوع','link center')}`);
   if(a==='subremove')remove(id);
   if(a==='subundo'&&s.previous)save(s.previous);
   if(a==='subapply'){
    const result=recommendation(s,subs,today);
    if(!result)return true;
    const next=result.next;
    const updated=next.cancel?{...s,status:'cancelled'}:prepare({...next,next_renewal:null},{...next,id});
    if(!updated.error)save({...updated,previous:s,savedYear:result.year,savedSure:result.sure});
   }
  }else return false;
  return true;
 }
 return {render,action,edit,add,offer,overview};
}
