import data from '../qaren/src/app/data/cards.json' with {type:'json'};
import {termsOf} from '../qaren/src/app/lib/card-terms.js';
import {feesMonthly,poolOf,suggestWallet,swapsFor} from '../qaren/src/app/lib/cards-engine.js';
import {advise,catalogue,caps,cards,categories,splitOf} from './card-bridge.mjs';
import {amounts,heldIDs,fmt} from './model.mjs';

const byId=new Map(catalogue.map(c=>[c.slug,c]));
const products=new Map(data.cards.map(c=>[c.slug,c]));
const names=new Map(categories);
const titleOf=slug=>cards[slug].name;
const bankName=slug=>catalogue.find(c=>c.bank_slug===slug)?.issuer||slug;
const digits=x=>Math.round((x+Number.EPSILON)*100)/100;
const byNet=(a,b)=>b.annual-a.annual;
const kinds={miles:'الأميال',points:'النقاط'};
const ids=list=>list.map(c=>c.slug);
const optionsOf=p=>({onlyOwn:!!p.onlyOwn,free:!!p.free,one:!!p.one,banks:p.banks||[],skip:p.skip||[],pick:p.pick||[]});

// Rank with the repository engine, then price every displayed option using
// the same threshold, exclusion and rounding rules as the saved wallet.
function valueOf(list,monthly){
 const split=splitOf(list,monthly),fees=feesMonthly(list)*12;
 return {list,rows:split.rows,fees:digits(fees),gross:digits(split.total*12),annual:digits(split.total*12-fees)};
}
let cachedKey,cached;
export function advisorData(p){
 const held=heldIDs(p),spend=amounts(p),options=optionsOf(p);
 const key=JSON.stringify([held,spend,options]);
 if(key===cachedKey)return cached;
 const monthly=Object.fromEntries(categories.map(([name],i)=>[name,spend[i]||0]));
 const pool=options.onlyOwn?catalogue.filter(c=>held.includes(c.slug)):catalogue;
 const eligible=poolOf(pool,'cashback',options);
 const chosen=[...new Set(options.pick)].map(id=>eligible.find(c=>c.slug===id));
 const engine=suggestWallet(pool,monthly,caps,'cashback',options);
 const custom=chosen.length>0&&chosen.length<=(options.one?1:2)&&chosen.every(Boolean)&&
  !(chosen.length===engine.length&&chosen.every(c=>engine.includes(c)));
 const suggested=valueOf(custom?chosen:engine,monthly);
 const automatic=custom?valueOf(engine,monthly):suggested;
 const open=options.banks.length?valueOf(suggestWallet(pool,monthly,caps,'cashback',{...options,banks:[]}),monthly):automatic;
 const wallet=advise(spend,held,options);
 cachedKey=key;
 return cached={held,monthly,pool,options,eligible,custom,suggested,automatic,open,wallet,
   total:digits(Object.values(monthly).reduce((n,x)=>n+x,0))};
}
export function bankResults({pool,monthly,options}){
 const open={...options,banks:[]};
 const eligible=poolOf(pool,'cashback',open);
 return [...new Set([...eligible.map(c=>c.bank_slug),...options.banks])].map(slug=>{
  const list=eligible.filter(c=>c.bank_slug===slug);
  const best=suggestWallet(list,monthly,caps,'cashback',open);
  return {slug,name:bankName(slug),count:list.length,annual:valueOf(best,monthly).annual};
 }).sort(byNet);
}
export function alternatives({suggested,pool,options,monthly},id){
 const rest=suggested.list.filter(c=>c.slug!==id);
 if(rest.length===suggested.list.length)return {alone:null,rows:[]};
 const alone=valueOf(rest,monthly);
 const choices=swapsFor(pool,monthly,caps,'cashback',options,suggested.list,id);
 const rows=choices.rows.map(({card})=>{
  const next=valueOf([...rest,card],monthly);
  const keys=next.rows.filter(r=>r.slug===card.slug&&r.gain>0).sort((a,b)=>b.gain-a.gain).map(r=>r.key);
  return {...next,card,keys};
 }).filter(r=>r.keys.length&&r.annual>=12&&r.annual>alone.annual).sort(byNet);
 return {rows,alone:rest.length?alone:null};
}
function update(p,changes){
 if(p.applied?.includes('wallet')){
  p.applied=p.applied.filter(k=>k!=='wallet');
  if(p.before)delete p.before.wallet;
  if(p.switchedOn)delete p.switchedOn.wallet;
 }
 Object.assign(p,changes);
}
export function advisorUI({p,btn,icon,esc,money,pop,toast,refresh,close,mini}){
 const cost=slug=>cards[slug].fee===null?'الرسوم غير منشورة':cards[slug].fee?money(cards[slug].fee)+' سنويًا':'بدون رسوم سنوية';
 const line=(a,b)=>`<div class="spread rateRow"><span>${a}</span><b>${b}</b></div>`;
 const back=()=>btn('adopen',icon('right',16)+'مستشار البطاقات','link center');
 const links=id=>{
  const raw=products.get(id),t=termsOf(id);
  const links=[[cards[id].source,'صفحة البطاقة'],[raw.termsUrl,'الشروط'],[t?.source,'شروط العائد'],[raw.applyUrl,'التقديم عند البنك']];
  const seen=new Set();
  return `<div class="adv-sources">${links.map(([url,label])=>{
   if(!/^https:\/\//.test(url||'')||seen.has(url))return '';
   seen.add(url);
   return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
  }).join('')}</div>${cards[id].readOn?`<small>آخر مراجعة في الدليل · <bdi>${esc(cards[id].readOn)}</bdi></small>`:''}`;
 };
 const cardRow=(id,subtitle,action)=>btn(action,`${mini(id)}<span class="grow"><strong>${esc(titleOf(id))}</strong><small>${subtitle}</small></span>${icon('left',16)}`,'adv-row');
 function content(){
  const d=advisorData(p);
  const {suggested:s,wallet:w,held,options,custom,open,automatic}=d;
  const prefs=[options.banks.length?options.banks.map(bankName).join('، '):'كل البنوك',options.free&&'بدون رسوم',options.one&&'بطاقة واحدة',options.onlyOwn&&'بطاقاتي فقط'].filter(Boolean).join(' · ');
  const old=p.applied?.includes('wallet');
  const compared=held.length&&!w.warning;
  const amount=s.annual;
  const same=held.length===s.list.length&&s.list.every(c=>held.includes(c.slug));
  const heading=same?(old?'بطاقاتك بعد التغيير':'محفظتك الحالية'):custom?'اختيارك':'المحفظة المقترحة';
  return `<div class="adv-box">
    ${btn('adfilters',`${icon('tune',18)}<span class="grow">${esc(prefs)}</span>${icon('down',16)}`,'adv-filters')}
    ${!d.total?`<p>أضف صرفك الشهري عشان نختار لك البطاقات الأنسب.</p>${btn('editspend','أدخل صرفك','alt')}`:
    !s.list.length?`<p>${d.eligible.length?'ما لقينا بطاقة تعطيك عائدًا مناسبًا بعد الرسوم.':'ما فيه بطاقة تنطبق عليها اختياراتك.'}</p>${btn('adfilters','عدّل الشروط','alt')}`:
    `<div class="adv-totals">
     <div><small>${heading}</small><b>${money(amount,'ر.س')}</b></div>
     ${compared&&!same?`<div><small>محفظتك الحالية</small><b>${money(w.nowAnnual,'ر.س')}</b></div>`:''}
    </div>
    <small>صافي الكاش باك السنوي بعد الرسوم</small>
    ${w.warning?`<small class="adv-warning">${esc(w.warning)}</small>`:compared&&!same&&amount<=w.nowAnnual?`<small class="adv-warning">${amount<w.nowAnnual?'بطاقاتك الحالية تعطيك '+money(w.nowAnnual-amount)+' أكثر بالسنة.':'نفس صافي محفظتك الحالية.'}</small>`:''}
    ${s.list.map(c=>{
      const sub=s.rows.filter(r=>r.slug===c.slug&&r.gain>0).sort((a,b)=>b.gain-a.gain).map(r=>names.get(r.key));
      return cardRow(c.slug,esc((held.includes(c.slug)?'معك · ':'')+(sub.slice(0,3).join('، ')||c.issuer)+(sub.length>3?' +'+(sub.length-3):'')),'adcard:'+c.slug);
    }).join('')}
    <div class="adv-buttons">${btn('admath',icon('calc',17)+'الحسبة','alt')}${btn('adalts','بدّل بطاقة','alt')}</div>
    ${w.gainYear>0&&!old&&p.mode!=='plans'?btn('step:wallet',(compared?'وفّر ':'راجع عائد ')+money(w.gainYear)+' بالسنة','primary adv-primary'):''}`}
    ${custom?btn('adreset','ارجع لاقتراح ريال+ · '+money(automatic.annual)+' سنويًا','link center'):''}
    ${options.banks.length&&open.annual>amount?btn('adall','كل البنوك تعطيك '+money(open.annual)+' سنويًا','link center'):''}
    ${options.skip.length?btn('adskips','بطاقات مستبعدة ('+options.skip.length+')','link center'):''}
    <div class="adv-footer"><small>${d.eligible.length} بطاقة للمقارنة</small>${btn('adprograms','النقاط والأميال','sectionlink')}</div>
   </div>`;
 }
 function render(){
  return `<section class="adv" aria-label="مستشار البطاقات"><div class="sectiontitle"><h2>مستشار البطاقات</h2>${btn('editspend','عدّل الصرف','sectionlink')}</div>${content()}</section>`;
 }
 function filters(){
  const d=advisorData(p),o=d.options;
  const check=(name,checked,label,value='1',note='')=>`<label class="adv-check"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked?'checked':''}><span class="grow">${esc(label)}</span>${note?`<small>${note}</small>`:''}</label>`;
  // A bank outside the current free/own filters must still be selectable
  // when those filters are being relaxed in the very same sheet.
  const banks=bankResults(d);
  for(const c of poolOf(catalogue))if(!banks.find(b=>b.slug===c.bank_slug))banks.push({slug:c.bank_slug,name:c.issuer,count:0});
  pop('تفضيلات البطاقات',`<div id="advisor-filters">
   ${check('free',o.free,'بدون رسوم سنوية')+check('one',o.one,'تكفيني بطاقة واحدة')}
   ${d.held.length?check('onlyOwn',o.onlyOwn,'من بطاقاتي فقط'):''}
   <div class="sectiontitle"><h3>من أي بنك؟</h3>${btn('adclearbanks','كل البنوك','sectionlink')}</div>
   <small>اختر بنكًا أو أكثر، أو اتركها فارغة للجميع. الرقم هو صافي العائد السنوي من هذا البنك وحده حسب تفضيلاتك المحفوظة.</small>
   ${banks.map(b=>check('banks',o.banks.includes(b.slug),b.name,b.slug,b.count?money(b.annual):'غير متاح')).join('')}
   ${p.applied?.includes('wallet')?'<small class="adv-warning">إذا غيّرت التفضيلات، نبدأ المقارنة من بطاقاتك الحالية وينتهي خيار التراجع عن التغيير السابق.</small>':''}
   ${btn('adsavefilters','طبّق التفضيلات','primary adv-save')}
  </div>`);
 }
 function explain(){
  const {monthly,suggested:s,wallet:w,held,total}=advisorData(p);
  pop('حسبة المحفظة',`<div class="adv-sheet">
   ${line('صرفك الشهري',money(total))}
   ${line('الكاش باك السنوي',money(s.gross))}
   ${line('الرسوم السنوية',money(s.fees))}
   ${line('الصافي السنوي',money(s.annual))}
   ${held.length&&!w.warning?line('صافي بطاقاتك الحالية',money(w.nowAnnual))+line('فرق السنة',money(digits(s.annual-w.nowAnnual))):''}
   <small>نحسب السنة قبل تقريب متوسط الشهر. نفترض ثبات الصرف والاستغناء عن البطاقات المستبدلة ورسومها.</small>
   <div class="sectiontitle"><h3>التوزيع الشهري</h3>${btn('editspend','عدّل الصرف','sectionlink')}</div>
   ${categories.filter(([key])=>monthly[key]>0).sort(([a],[b])=>monthly[b]-monthly[a]).map(([key,label])=>{
     const r=s.rows.find(x=>x.key===key);
     return line(`${label} · ${money(monthly[key])}<small>${r?esc(titleOf(r.slug))+' · <bdi>'+fmt(r.rate)+'%</bdi>'+(monthly[key]*r.rate/100>r.gain+.005?' · بعد السقف':''):'بدون عائد'}</small>`,money(r?.gain||0));
   }).join('')}
   ${back()}</div>`);
 }

 function showCard(id){
  const c=byId.get(id),v=cards[id],raw=products.get(id),t=termsOf(id);
  if(!c)return;
  const {suggested:s,monthly,options}=advisorData(p);
  const featured=s.list.includes(c),rows=s.rows.filter(r=>r.slug===id);
  const bonus=t?.welcomeAr||raw.welcomeBonusAr;
  const kind=c.reward_kind;
  const program=c.miles_program||c.points_program;
  const local=kind==='miles'?t?.miles?.local??raw.milesPerRiyal:raw.pointsPerRiyal;
  pop('تفاصيل البطاقة',`<div class="adv-sheet"><div class="row">${mini(id)}<div class="grow"><strong>${esc(c.name)}</strong><small>${esc(c.issuer)} · ${esc(v.detail)}</small></div></div>
   ${line('الرسوم',cost(id))}
   ${v.feeVat==='excluded'?'<small>الرسوم المعروضة تشمل الضريبة المضافة.</small>':v.feeVat==='unstated'?'<small>تأكد من البنك إذا كانت الضريبة مشمولة.</small>':''}
   ${program?line('البرنامج',esc(program)):''}
   ${program&&local>0?line('لكل ريال محلي',fmt(local)+(kind==='miles'?' ميل':' نقطة')):''}
   ${kind==='miles'&&t?.miles?.international?line('لكل ريال دولي',fmt(t.miles.international)+' ميل'):''}
   ${rows.map(r=>line(`${names.get(r.key)} · <bdi>${fmt(r.rate)}%</bdi><small>${money(monthly[r.key])}${monthly[r.key]*r.rate/100>r.gain+.005?' · بعد السقف':''}</small>`,money(r.gain))).join('')}
   ${featured?line('عائد الشهر قبل الرسوم',money(rows.reduce((sum,r)=>sum+r.gain,0))):''}
   ${v.terms?`<p>${esc(v.terms)}</p>`:''}
   ${bonus?`<p>ميزة ترحيبية خارج الحسبة · ${esc(bonus)}</p>`:''}
   ${links(id)}
   <small>راجع شروط البنك والأهلية قبل التقديم. روابط التقديم قد تفتح نموذج البنك العام.</small>
   ${featured?`${btn('adswap:'+id,'شوف بدائلها','alt center')}${btn('adskip:'+id,'البنك رفضها أو ما أبيها','link center')}`:options.skip.includes(id)?btn('adrestore:'+id,'أعدها للمقارنة','alt center'):''}
   ${program?btn('adprograms:'+kind,'ارجع للدليل','link center'):back()}</div>`);
 }
 // Rankings for both programs are still paused in the source app. Keep
 // programme information available without inventing a SAR valuation.
 function programs(kind='points'){
  if(!Object.hasOwn(kinds,kind))kind='points';
  const all=catalogue.filter(c=>c.is_active!==false&&c.reward_kind===kind&&c.audience!=='business');
  const banks=[...new Set(all.map(c=>c.bank_slug))];
  pop('دليل النقاط والأميال',`<div class="pills">${Object.entries(kinds).map(([k,label])=>btn('adprograms:'+k,label,'pill',`aria-pressed="${kind===k}"`)).join('')}</div>
   <small>توصيات ${kinds[kind]} قريبًا. الدليل يعرض ${all.length} بطاقة بدون ترتيب للعائد. ما نضيف قيمة تقديرية للنقاط أو الأميال إلى التوفير.</small>
   ${banks.map(b=>{
    const group=all.filter(c=>c.bank_slug===b);
    return `<details class="adv-group"><summary>${esc(bankName(b))} (${group.length})${icon('down',16)}</summary>${group.map(c=>cardRow(c.slug,cost(c.slug),'adcard:'+c.slug)).join('')}</details>`;
   }).join('')}${back()}`);
 }
 function swaps(id){
  const d=advisorData(p),{suggested:s}=d;
  if(!s.list.some(c=>c.slug===id)){
   if(s.list.length===1)return swaps(s.list[0].slug);
   return pop('وش البطاقة اللي تبي تبدّلها؟',s.list.map(c=>cardRow(c.slug,cost(c.slug),'adswap:'+c.slug)).join('')+back());
  }
  const {rows,alone}=alternatives(d,id);
  pop('بدائل '+esc(titleOf(id)),`<div class="adv-sheet">
    <small>${alone?'نبقي '+esc(titleOf(alone.list[0].slug))+' ونوزّع الصرف من جديد. ':''}الرقم يخص كامل المحفظة في السنة بعد الرسوم. اختيارك يغيّر الاقتراح فقط.</small>
    ${line('الصافي قبل التبديل',money(s.annual))}
    ${btn('adskip:'+id,'البنك رفضها أو ما أبيها · استبعدها','link center')}
    ${rows.map(r=>`<div class="adv-swap">
     <div class="row">${mini(r.card.slug)}<div class="grow"><strong>${esc(titleOf(r.card.slug))}</strong><small>${esc(r.card.issuer)} · ${cost(r.card.slug)}</small></div></div>
     <small>${r.keys.map(k=>names.get(k)).join('، ')}</small>
     <div class="spread"><b>${money(r.annual)} بالسنة</b>${btn('adpick:'+id+'~'+r.card.slug,'اخترها','alt')}</div></div>`).join('')||'<p>ما لقينا بديلًا يضيف عائدًا ضمن اختياراتك.</p>'}
    ${alone&&alone.annual>0?btn('adpick:'+id+'~','اكتفِ بالبطاقة الثانية · '+money(alone.annual),'alt center'):''}
    ${btn('adfilters','تعديل التفضيلات','link center')}${back()}</div>`);
 }
 function excluded(){
  pop('البطاقات المستبعدة',`<small>نستبعدها من الاقتراحات فقط، وتبقى في محفظتك إذا كانت معك.</small>
    ${(p.skip||[]).filter(id=>byId.has(id)).map(id=>`<div class="adv-excluded">${cardRow(id,esc(cards[id].bank),'adcard:'+id)}${btn('adrestore:'+id,'إرجاع','sectionlink')}</div>`).join('')}
    ${btn('adrestoreall','أرجع الكل للمقارنة','alt center')}${back()}`);
 }
 function action(a,id){
  const save=(changes,note)=>{
   update(p,changes);close();refresh();toast(note);
  };
  switch(a){
   case 'adopen': pop('مستشار البطاقات',content()); break;
   case 'adfilters':filters();break;
   case 'adclearbanks':document.querySelectorAll('#advisor-filters [name=banks]').forEach(el=>{el.checked=false});break;
   case 'adsavefilters':{
    const root=document.getElementById('advisor-filters');
    if(!root)break;
    const checked=name=>!!root.querySelector('[name='+name+']:checked');
    const banks=[...root.querySelectorAll('[name=banks]:checked')].map(x=>x.value);
    const changes={free:checked('free'),one:checked('one'),onlyOwn:checked('onlyOwn'),banks};
    const same=['free','one','onlyOwn'].every(k=>changes[k]===!!p[k])&&banks.length===(p.banks||[]).length&&banks.every(b=>p.banks.includes(b));
    if(same)close();else save({...changes,pick:[]},'تحدّث اقتراح البطاقات');
    break;
   }
   case 'adcard':showCard(id);break;
   case 'adprograms':programs(id);break;
   case 'adalts':case 'adswap':swaps(id);break;
   case 'admath':explain();break;
   case 'adskip':if(byId.has(id))save({pick:[],skip:[...new Set([...(p.skip||[]),id])]},'استبعدنا البطاقة من الاقتراحات');break;
   case 'adskips':excluded();break;
   case 'adrestore':save({pick:[],skip:(p.skip||[]).filter(x=>x!==id)},'رجعت البطاقة للمقارنة');break;
   case 'adrestoreall':save({pick:[],skip:[]},'رجعت البطاقات للمقارنة');break;
   case 'adreset':save({pick:[]},'رجعنا لاقتراح ريال+');break;
   case 'adall':save({banks:[],pick:[]},'المقارنة تشمل كل البنوك');break;
   case 'adpick':{
    const [old,next]=String(id).split('~');
    const {rows,alone}=alternatives(advisorData(p),old);
    const selected=next?rows.find(r=>r.card.slug===next):alone;
    if(selected?.annual>0)save({pick:ids(selected.list)},'تغيّر الاقتراح، وبطاقاتك الحالية مثل ما هي');
    break;
   }
   default:return false;
  }
  return true;
 }
 return {render,action};
}
