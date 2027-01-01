import {createProviderPicker} from './providers.mjs';
import {advisorUI} from './advisor.mjs';
import {accountUI,spendingPlan} from './account.mjs';
import {mobileForms} from './mobile-forms.mjs';
import {merchantIndex,dues,updateSpending,progressOf} from './wallet-state.mjs';
import {calendarUI,resetCalendar,nextPayment} from './calendar.mjs';
import {commitmentsUI,subStats,normalizeImport} from './commitments.mjs';
import {summary,initData,subscriptions,saveItem,markUrl,active,applied,localDay} from './experience.mjs';
import { cards,instant } from './card-bridge.mjs';
import {plans} from './plan-bridge.mjs';
import {price,cats,sampleSpend,planOf,heldIDs,num,fmt,fold,amounts,toggleStep,originalProfile,restoreProfile,editDraft,finishEdit} from './model.mjs';
'use strict';
(()=>{
const app=document.getElementById('app'),sheet=document.getElementById('sheet'),statusMsg=document.getElementById('status');
const icons={
 right:'M4 12h16m-7-7 7 7-7 7',down:'m6 9 6 6 6-6',left:'m15 6-6 6 6 6',close:'m6 6 12 12M18 6 6 18',
 shield:'M12 2 3 6v5c0 5.5 4.5 9 9 11 4.5-2 9-5.5 9-11V6L12 2Zm-4 10 3 3 5-6',
 wallet:'M19 8V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15a1 1 0 0 1 1 1v10H5a3 3 0 0 1-3-3V6m19 7h-5a2 2 0 0 0 0 4h5',
 card:'M4 5h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 16h4',
 mobile:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM11 18h2m-3-13h4',
 wifi:'M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-4 8 0m-4 4h.01',
 basket:'m2 10 3 11h14l3-11ZM6 10l4-7m8 7-4-7m-5 11 .5 3m5.5-3-.5 3',
 dine:'M3 3v5a4 4 0 0 0 8 0V3M7 3v18m13 0V3c-4 2-5 6-5 11h5',
 bag:'M4 7h16l1 14H3L4 7Zm4 2V6a4 4 0 1 1 8 0v3',
 gas:'M2 21h13M4 21V5q0-2 2-2h5q2 0 2 2v16M4 10h9m0 3h2q2 0 2 2v2q0 3 2 3t2-3V9l-4-5m2 3v3h2',
 lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm1 0V7a5 5 0 1 1 10 0v3m-5 5v2',
 done:'m4 12 5 5L20 6',edit:'m16 4 1-1q1-1 2 0l2 2q1 1 0 2L8 20l-5 1 1-5L16 4Zm-2 2 4 4',
 reset:'M3 11a9 9 0 1 1 2 7M3 5v6h6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2.4c-1.6 1-2 1-2 3M12 18h.01',
 spark:'m10 3 2.5 7L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2L10 3ZM19 2v6m-3-3h6',
 calc:'M6 2h12q2 0 2 2v16q0 2-2 2H6q-2 0-2-2V4q0-2 2-2Zm2 5h8m-8 5h.1m3.9 0h.1m3.9 0h.1M8 17h.1m3.9 0h.1m3.9 0h.1',
 contact:'M5 10q1 2 0 4m4-7q3 5 0 10m4-13q5 8 0 16M17 1q7 11 0 22',
 print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6Zm11-3h1',
 doc:'M5 2h10l5 5v15H5zM14 2v6h6M9 12h7m-7 5h5',
 eye:'M2 12q10-16 20 0-10 16-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 plus:'M12 5v14M5 12h14'
};
const icon=(name,size=21)=>`<svg aria-hidden="true" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
const glyph=(name)=>`<span class="glyph">${icon(name,23)}</span>`;
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=(n,word='ريال')=>`<bdi dir="ltr">${fmt(n)}</bdi> ${word}`;
const monthValue=r=>r.diff/100,yearValue=r=>r.diff*12/100;
const btn=(action,title,cls='primary',at='')=>`<button type="button" class="${cls}" data-act="${action}" ${at}>${title}</button>`;
const providerPicker=createProviderPicker({plans,btn,icon,esc,fmt});
const tick=`<span class="tick">${icon('done',16)}</span>`;
const detail=(heading,body,open=false)=>`<details ${open?'open':''}><summary>${heading}${icon('down',18)}</summary><div class="explanation">${body}</div></details>`;
const steps=()=>[...(s.mode==='plans'?[]:['spend','cards']),...(s.mode==='cards'?[]:['plans'])];
let s=initData(false),view='home',timer=0,toastTimer=0,calcKind=1,calcAmount='300';
const trial=new URLSearchParams(location.search).get('trial')==='8';
const storageKey=trial?'riyals-v8-trial':'riyals-real-v3';
const route=()=>location.pathname+(trial?'?trial=8':''); // Upgrade existing sessions on read.
function persist(){try{sessionStorage.setItem(storageKey,JSON.stringify({s,view,calcKind,calcAmount,editing,remember,demoProfile:s.finished?null:demoProfile}));if(remember&&s.finished&&!editing)localStorage.setItem(storageKey,JSON.stringify(s))}catch{}}
function toast(t){clearTimeout(toastTimer);statusMsg.textContent=t;statusMsg.className='on';toastTimer=setTimeout(()=>statusMsg.className='',2400)}
function go(next,replace=false){
 clearTimeout(timer);sheet.close();view=next;
 if(!replace&&history.state?.view!==view)history.pushState({view},'',route());
 if(replace)history.replaceState({view},'',route());
 render();persist();window.scrollTo(0,0);
}
function error(t,id){
 const el=document.getElementById('error');el.textContent=t;el.hidden=false;
 const field=id&&document.getElementById(id);
 if(field){field.focus();field.setAttribute('aria-invalid','true')}else el.scrollIntoView({block:'nearest'});
}
const brand=()=>`<div class="brand" aria-label="ريال بلس"><span>ريال</span><strong>+</strong></div>`;
const badge=()=>`<span class="badge">${icon('eye',16)} تجربة خاصة</span>`;
const amountInput=(id,val,placeholder,lab)=>`<label class="field"><input aria-label="${lab}" id="${id}" dir="ltr" autocomplete="off" maxlength="13" type="text" inputmode="decimal" value="${esc(val)}" placeholder="${placeholder}"><span>ريال</span></label>`;
function picture(c,large=false){
 if(!c)return glyph("card");
 const url=String(c.image||"");
 return /^\/assets\/cards\/light\/[\w-]+\.webp(?:\?.*)?$/.test(url)?`<img alt="" class="${large?'fullcard':'mini realpic'}" loading="lazy" src=".${esc(url)}">`:`<span class="${large?'fallback-big':'mini'} indigo"><b>${esc(c.bank||c.name)}</b></span>`;
}
const mini=id=>picture(cards[id]);
const headline=(title,description)=>`<div class="heading"><h1>${title}</h1><p>${description}</p></div>`;
const foot=(msg,action='next',hint='')=>`<div class="foot"><p id="error" class="error" role="alert" hidden></p>${btn(action,msg)}${hint?`<p class="fine">${hint}</p>`:''}</div>`;
function top(){
 const i=steps().indexOf(view),length=steps().length;
 const hasBack=!['success','loading','paying','report'].includes(view);
 return `<div class="top">${hasBack?btn('back',icon('right',22),'round','aria-label="رجوع"'):brand()}${i!==-1?`<div class="prog" aria-label="الخطوة ${i+1} من ${length}">${steps().map((_,k)=>`<i class="${k<=i?'lit':''}"></i>`).join('')}</div><span class="count"><bdi>${i+1} / ${length}</bdi></span>`:view==='preview'?btn('review',icon('edit',17)+'تعديل الأرقام','sectionlink'):badge()}</div>`;
}
function bankCard(isMain){
 return `<div dir="ltr" class="artcard ${isMain?'front':'rear'}">
  <svg class="guilloche" viewBox="0 0 400 250" aria-hidden="true">
  ${Array.from({length:55},(_,i)=>`<path d="M${-55+4*i},290 C ${178+i*2},${257-i*1.9} ${245+i*2},${120+i*2.1} ${465-i*.8},${-69+i*4.4}"/>`).join('')}
  </svg>
  <div class="artline">${brand()}${icon('contact',28)}</div>
  <div class="chip"><i></i></div>
  <div class="artbottom"><span>•••• &nbsp; ${isMain?'4826':'1749'}</span><span class="circles"></span></div>
 </div>`
}
function heroArt(){
 return `<div class="art" aria-hidden="true">
 <div class="orbit o1"></div><div class="orbit o2"></div>
 <div class="star a"></div><div class="star b"></div><div class="star c"></div>
 ${bankCard(false)}${bankCard(true)}<img alt="" class="goldcoin big" src="coin.svg"><img alt="" class="goldcoin small" src="coin.svg">
 </div>`
}
Object.assign(icons,{
 calendar:'M5 5h14a2 2 0 0 1 2 2v13H3V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M7 14h1m4 0h1m3 0h1M7 17h1m4 0h1',
 home:'m3 10 9-8 9 8v10q0 1-1 1h-5v-8H9v8H4q-1 0-1-1Z',
 list:'M11 6h10M11 12h10M11 18h10M3 5l1.5 2L8 3M3 12l1.5 2L8 10M3 18l1.5 2L8 16',
 person:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-1a8 6 0 0 1 16 0v1',
 sim:'M5 21V3h10l4 4v14zM9 9h2M9 13h6m-6 4h6',
 tune:'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm5 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z'
});
const makeDemo=()=>({...initData(true),finished:true});
let demoProfile=makeDemo(),whichWallet='mine',place='';
function bindings(p=profile()){
 return {p,btn,icon,esc,money,pop,toast,refresh:renderInPlace,close:()=>sheet.close(),mini};
}
const forms=()=>mobileForms({...bindings(),cardLabel,picture,sourceLink,amountInput,statement,selected:k=>selectedCard=k,step:showStep});
const accounts=()=>accountUI(bindings());
const advisor=()=>advisorUI(bindings());
let year=true,selectedCard='',editing=null,activeFilter='all',remember=false,keepOnDevice=false;
const paneNames={home:'الرئيسية',wallet:'بطاقاتي',bills:'اشتراكاتي',calendar:'التقويم',tasks:'خطتي'};
const isPane=()=>Object.hasOwn(paneNames,view);
const profile=()=>s.finished?s:demoProfile;
const hasPlans=p=>p.mode!=='cards'&&Object.values(p.plan).some(v=>v.on);

const catShort=['بقالة','مطاعم','بنزين','أونلاين'];

function pop(title,body){
 sheet.innerHTML=`<div class="spread sheetTitle"><h2 id="sheet-title">${title}</h2>${btn('close',icon('close'),'round','aria-label="إغلاق"')}</div>${body}`;
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;
}

function mark(sub){
 const url=markUrl(sub);
 return url?`<img class="product-logo" alt="" src="${esc(url)}">`:icon(sub.picked_kind==='mobile'?'mobile':sub.picked_kind==='internet'?'wifi':sub.picked_kind==='gym'?'spark':'doc',20);
}
function paymentTools(p){
 const subs=subscriptions(p),shown=subs.filter(active);
 const refresh=()=>renderInPlace();
 const closed=()=>sheet.close();
 const save=item=>{saveItem(p,item);closed();refresh();toast('تحدّثت الاشتراكات والتقويم')};
 const remove=id=>{p.extras=(p.extras||[]).filter(x=>x.id!==id);closed();refresh();toast('حُذف الالتزام من القائمة والتقويم')};
 const setDay=(id,iso)=>{
  const item=subs.find(x=>x.id===id);
  if(item)save({...item,next_renewal:iso,commit:{...item.commit,next:iso}});
 };
 const opts={subs,dashboard:isPane(),applied:p.applied,info:summary(p),btn,icon,esc,money,pop,refresh,mark,save,toast,remove,close:closed};
 const subUI=commitmentsUI(opts);
 const calUI=calendarUI({...opts,subs:shown,setDay,edit:id=>id.startsWith("cc-")?forms().action("wldetail",id.slice(3)):subUI.edit(id),cardDues:dues(p,localDay()),add:subUI.add});
 return {subUI,calUI,subs};
}
function monthPage(p){
 const {calUI}=paymentTools(p);
 return `<div class="sectiontitle pagetitle"><h1>تقويم الدفعات</h1>${btn('subadd',icon('plus',17)+'أضف التزام','sectionlink')}</div>
 ${!s.finished?'<small>مثال للتجربة · تقدر تغيّر المواعيد هنا</small>':''}
 ${calUI.render()}
 ${btn('tab:bills','إدارة الباقات والاشتراكات','alt center')}`
}
function billsPage(p,info){
 const {subUI}=paymentTools(p);
 return `<div class="sectiontitle pagetitle"><h1>اشتراكاتي</h1></div>
 ${subUI.overview()}
 ${subUI.render()}`;
}
function calendarLink(p){
 const list=subscriptions(p).filter(active).map(sub=>({sub,date:nextPayment(sub)})).concat(dues(p,localDay()).map(sub=>({sub,date:sub.date}))).filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date));
 const first=list[0];
 const day=first?new Date(first.date+'T12:00:00Z').toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'long',timeZone:'Asia/Riyadh'}):'';
 return btn('tab:calendar',`<span class="calendar-glyph">${icon('calendar',22)}</span>
 <span class="grow"><strong>${first?'الدفعة الجاية · '+day:'تقويم الدفعات'}</strong><small>${first?esc(first.sub.name):'رتّب مواعيد التزاماتك'}</small></span>
 ${first?.sub.amount?`<b>${money(first.sub.amount)}</b>`:''}${icon('left',17)}`,'row calendar-link')
}
function legal(kind){
 const privacy=kind==='privacy';
 const rows=privacy?[
  ['بياناتك على جهازك','إجاباتك وأهدافك ومواعيد الدفع تُحفظ في جلسة المتصفح. بعد تخصيص الخطة تقدر تفعّل حفظها على هذا الجهاز من حسابي. امسح بيانات التجربة من الإعدادات متى ما تبي.'],
  ['كشف الحساب','نقرأ الملف في المتصفح ونستخرج متوسط الصرف والالتزامات اللي تختارها. الملف نفسه ما يُحفظ في الخطة. استخدم الكشف التوضيحي أثناء التجربة.'],
  ['معلوماتك الشخصية','الاسم ورقم الجوال اختياريان. ما نطلب كلمة مرور البنك أو رقم بطاقتك، وما فيه ربط بنكي أو مزامنة بحساب الإنتاج.'],
  ['المواقع الخارجية','روابط المصدر والتقديم والعروض والخرائط تفتح مواقع الجهات المقدّمة للخدمة. تطبّق سياسة كل جهة عند زيارتها.']
 ]:[
  ['استخدام ريال+','نقارن عوائد البطاقات وأسعار الباقات على أرقامك. التقديرات تساعدك في المقارنة، والقرار عندك.'],
  ['تكلفة فتح الخطة','في هالتجربة، 19 ريال دفعة واحدة في محاكاة فقط. ما فيه خصم أو اشتراك أو تجديد تلقائي.'],
  ['التوفير والتغطية','الأرقام تقديرية وتعتمد على تصنيف التاجر والرسوم والسقوف وثبات الصرف. راجع السعر والشروط والتغطية والأهلية لدى الجهة قبل التغيير. ما نضمن مبلغًا محددًا.'],
  ['التقديم والتبديل','تطبيق الخطوة يحدّث خطتك هنا. طلب البطاقة وتغيير الباقة أو إلغاؤها يتم عند البنك أو الشركة. الترتيب يعتمد على بياناتك وشروط الدليل.']
 ];
 pop(privacy?'الخصوصية':'شروط التجربة',rows.map(([t,d])=>`<h3>${t}</h3><p>${d}</p>`).join('')+btn('close','تم'));
}
function statement(){return `<details class="statement"><summary>${icon('doc',19)} اقرأ كشف الحساب على جهازي ${icon('down',17)}</summary><p>اختياري · PDF أو Excel أو CSV. نقرأ الملف في المتصفح ونحتفظ بالمبالغ اللي تعتمدها فقط.</p>
 <label class="alt center file-label">اختر ملفًا<input type="file" accept=".pdf,.xlsx,.csv" id="statement-file"></label>
 ${btn('samplefile','جرّب كشفًا توضيحيًا','link center')}</details>`}
function bankChoice(){
 const banks=new Map(Object.values(cards).filter(c=>c.bankSlug&&c.active!==false).map(c=>[c.bankSlug,c.bank]));
 pop('البنوك اللي تفضّلها',`<p>نقصر الاقتراحات على البنوك اللي تختارها. اتركها بدون تحديد للمقارنة بين الجميع.</p><div class="bank-list">
 ${[...banks].map(([id,label])=>btn('bank:'+id,tick+esc(label),'checkline',`aria-pressed="${(s.banks||[]).includes(id)}"`)).join('')}</div>
 ${btn('bankdone','تم')}`);
}
let reading=0,readResult=null;
async function loadFile(file){
 const which=++reading,initiated=view,target=isPane()?profile():s;
 pop('قراءة كشف الحساب','<p>نصنّف مشترياتك على جهازك…</p>');
 try{
  const module=await import('./toolkit/reader.js?v=8');
  const got=await module.readSpending(file,subscriptions(target));
  got.recurring=got.recurring.map(normalizeImport);
  if(which!==reading||view!==initiated||!sheet.open)return;
  readResult=got;
  pop('راجع الأرقام',`<p>${got.count} عملية شراء خلال ${got.days} يومًا. بتستبدل المبالغ الحالية بمتوسط الصرف الشهري.</p>
   <div class="read-rows">${got.spending.map((x,i)=>x?`<div class="spread rateRow"><span>${cats[i][0]}</span><b>${money(x)}</b></div>`:'').join('')}</div>
   ${got.recurring.length&&(isPane()||s.mode!=='cards')?`<p>اختر الالتزامات اللي تبي تضيفها</p>${got.recurring.map((sub,i)=>`<label class="checkline"><input type="checkbox" name="recurring" value="${i}">${esc(sub.name)} · ${money(sub.amount)}</label>`).join('')}`:''}
   ${btn('readok','استخدم هذه المبالغ')}${btn('close','إلغاء','center link')}`);
 }catch(e){if(which===reading&&sheet.open)pop('تعذّرت القراءة',`<p>${esc(/^ما لقينا مشتريات/.test(e.message)?e.message:'راجع صيغة الملف وجرّب مرة ثانية، أو أدخل صرفك يدويًا.')}</p>${btn('close','رجوع')}`)}
}
function applyRead(){
 if(!readResult)return;
 const target=isPane()?profile():s;
 if(!updateSpending(target,readResult.spending)){toast('راجع المبالغ في الكشف');return}
 for(const item of sheet.querySelectorAll('[name=recurring]:checked')){
  const row=readResult.recurring[Number(item.value)];
  if(row)saveItem(target,{...row,id:'s'+Date.now()+'x'+item.value,status:'active',confirmed:false});
 }
 readResult=null;sheet.close();renderInPlace();toast('تحدّثت مبالغ الصرف');
}


function tabBar(){
 const items=[['home','home'],['wallet','card'],['bills','doc'],['calendar','calendar']];
 return `<nav class="dock" aria-label="القائمة الرئيسية"><div>${items.map(([key,ic])=>btn('tab:'+key,icon(ic,23)+paneNames[key],'tab',(view===key||view==='tasks'&&key==='home')?'aria-current="page"':'')).join('')}</div></nav>`
}
function dashboard(){
 const p=profile(),info=summary(p),guest=!s.finished;
 const welcome=guest&&view==='home';
 const state=welcome?'':(guest||p.demo)?'مثال تجريبي':p.userName?'هلا '+esc(p.userName):'';
 return `<div class="phone ${welcome?'welcome-phone':''}"><div class="appbar">
 ${brand()}<div class="grow"></div>${state?`<span class="planstate">${state}</span>`:''}
 ${btn('account',icon('person',20),'round','aria-label="حسابي والإعدادات"')}
 </div><main class="viewport">${view==='home'?overview(p,info):view==='wallet'?myWallet(p):view==='bills'?billsPage(p,info):view==='calendar'?monthPage(p):myTasks(p,info)}</main>
 ${tabBar()}</div>`;
}
function overview(p,info){
 if(!s.finished)return `<section class="entryscreen">
 <div class="welcome-art">${heroArt()}</div>
 <div class="welcome-copy"><h1>كم تقدر <span class="gradient">توفّر؟</span></h1>
 <p>اعرف بأي بطاقة تدفع،<br>وشوف إذا فيه باقة أوفر.</p></div>
 <div class="welcome-actions">${btn('start','احسب توفيري مجانًا')}<small>التفاصيل الإضافية بـ19 ريال مرة واحدة</small>${btn('demo','جرّب بمثال جاهز','demobtn')}</div>
 </section>`;
 const {list,total}=info,amount=total*(year?12:1)/100;
 const next=list.find(r=>r.card&&!applied(p,r.key))||list.find(r=>!applied(p,r.key));
 return `<section class="savings-home">
 <div class="clean-total">
 ${btn('net','توفيرك المتوقّع '+icon('help',17),'total-label')}
 <div class="total-big"><bdi>${fmt(amount)}</bdi> <span>ريال</span></div>
 <div class="time-switch">${['شهري','سنوي'].map((n,i)=>btn('period:'+i,n,'',`aria-pressed="${Number(year)===i}"`)).join('')}</div>
 </div>
 <div class="sectiontitle"><h2>${next?'خطوتك الجاية':'خطّتك'}</h2>${btn('tab:tasks','كل الخطوات','sectionlink')}</div>
 ${next?(next.card?walletGuide(next):actionRow(next)):`<div class="panel empty">${icon('done')}${list.length?'طبّقت كل خطواتك.':'ما لقينا بديل أوفر على هالأرقام.'}</div>`}
 <div class="home-stack">${p.mode!=='plans'?quickArea():''}${calendarLink(p)}</div>
 </section>`;
}
function useCard(w,id){
 const uses=w.bestRows.filter(x=>x.id===id&&x.amount>0).map(r=>cats[r.k][0]);
 return uses.length?uses.join('، '):'راجع الشروط والرسوم';
}
function walletGuide(r){
 const w=r.wallet;
 const names=w.best.map(id=>`<span class="row carduse">${mini(id)}<span class="grow"><strong>${esc(cards[id].name)}</strong><small>${useCard(w,id)}</small></span></span>`).join('');
 return btn('step:wallet',`<span class="spread how"><strong>${r.has?'استخدم بطاقاتك كذا':'بطاقات تناسب صرفك'}</strong><b class="gain">${money(year?yearValue(r):monthValue(r),'ر.س')}<small>${year?'بالسنة':'بالشهر'}</small></b></span>
 ${names}<span class="explain-usage">${r.has?'شوف التوزيع':'شوف طريقة الاستخدام والرسوم'}</span>`,'wallet-guide')
}
function quickArea(){
 return btn('quick:1',`<span class="simple-icon">${icon('contact',23)}</span><span class="grow"><strong>بأي بطاقة أدفع؟</strong><small>اعرف أفضل بطاقة لهالفاتورة</small></span>${icon('left',17)}`,'row simple-link');
}
function quoteText(){
 const x=num(calcAmount),p=profile(),ids=quoteIDs(p);
 if(place.trim()&&merchantIndex(place)<0)return '<p>ما عرفنا المتجر. اختر فئته من الأزرار عشان نعطيك حسبة أدق.</p>';
 if(!x)return '<p>اكتب مبلغًا صحيحًا أكبر من صفر.</p>';
 const rows=instant(amounts(p),ids,calcKind,x);
 if(!rows.length)return '<p>ما عندك بطاقة نقدر نحسب عائدها بالريال. عدّل بطاقاتك أو راجع مزاياها لدى البنك.</p>';
 const best=rows[0],tie=rows.filter(r=>r.gain===best.gain);
 return `<div class="qanswer">${mini(best.id)}<div class="grow"><strong>${esc(cards[best.id].name)}</strong>
 <small>${!best.gain?'ما ظهر عائد لهذه الفئة':`<bdi>${fmt(best.rate)}%</bdi> استرداد تقديري${tie.length>1?' · عائد متساوٍ':''}`}</small></div><b>${money(best.gain,'ر.س')}</b></div>
 ${rows.slice(1).map(q=>`<div class="spread compare"><span>${esc(cards[q.id].name)}</span><b>${money(q.gain)}</b></div>`).join('')}
 <div class="qcondition">${best.note} يعتمد المعدل على توزيع صرفك الشهري. ${rows.length<ids.length?'استبعدنا البطاقات بلا عائد محدد بالريال.':''}</div>`;
}
function quoteIDs(p){
 const w=summary(p).wallet;
 return whichWallet==='next'&&w?.gainYear>0&&!p.applied.includes('wallet')?w.best:heldIDs(p);
}
function updatePlace(){
 const k=merchantIndex(place);
 const known=!place.trim()||k>=0;
 sheet.querySelectorAll('[data-act^="kind:"]').forEach(b=>b.setAttribute('aria-pressed',String(known&&b.dataset.act==='kind:'+calcKind)));
 document.getElementById('picked-category').textContent=known?'الفئة · '+cats[calcKind][0]:'اختر الفئة';
 document.getElementById('quote').innerHTML=quoteText();
}
function showCalc(){
 const p=profile(),w=summary(p).wallet,another=w?.gainYear>0&&!p.applied.includes('wallet');
 pop('بأي بطاقة أدفع؟',`<div class="cashier"><small>${!s.finished?'مثال ببطاقات من دليل ريال+':another?'قارن العائد بنفس مبلغ الفاتورة':'من بطاقاتك الحالية فقط'}</small>
 ${another?`<div class="quote-toggle">${[['mine','بطاقاتي'],['next','المقترحة']].map(([key,label])=>btn('comparewallet:'+key,label,'pill',`aria-pressed="${whichWallet===key}"`)).join('')}</div>`:''}
 <input id="merchant" type="search" autocomplete="off" value="${esc(place)}" class="search" placeholder="اسم المتجر، مثل بنده أو نون" aria-label="اسم المتجر"><small id="merchant-kind"></small>
 <details class="choose-kind"><summary><span id="picked-category">${cats[calcKind][0]}</span>${icon('down',17)}</summary>
 <div class="pills">${cats.map(([name,ic],i)=>btn('kind:'+i,icon(ic,17)+(catShort[i]||name),'pill',`aria-pressed="${i===calcKind}"`)).join('')}</div></details>
 <div class="entry"><span>قيمة الفاتورة</span>${amountInput('amount',calcAmount,'300','قيمة الفاتورة')}</div>
 <div id="quote" aria-live="polite">${quoteText()}</div></div>${btn('close','تم')}`);updatePlace()
}
function sourceLink(item){
 return `<div class="src">${item?.readOn?`<span>تاريخ الدليل <bdi>${esc(item.readOn)}</bdi></span>`:''}${/^https:\/\//.test(item?.source)?`<a href="${esc(item.source)}" target="_blank" rel="noopener noreferrer">المصدر الرسمي</a>`:''}</div>`
}
const ccCount=Object.keys(cards).length;
const fee=c=>c.fee===null?'الرسوم غير محدّدة':c.fee?`رسوم سنوية ${money(c.fee)}`:'بدون رسوم سنوية';
const cardLabel=c=>`<strong>${esc(c.name)}</strong><small>${esc(c.detail)} · ${fee(c)}</small>`;
const cardHeader=c=>`<div class="row">${mini(c.id)}<div class="grow">${cardLabel(c)}</div></div>`;
function displayCard(c,rows=[]){
 return `<div class="issuer">${cardHeader(c)}
 ${rows.filter(r=>r.id===c.id).map(r=>`<div class="spread rateRow"><span>${cats[r.k][0]} · <bdi>${fmt(r.rate)}%</bdi><small>صرف ${money(r.amount)}${r.amount*r.rate/100 > r.gain+.005?' · بعد السقف':''}</small></span><b>${money(r.gain)}</b></div>`).join('')}
 ${c.terms?`<p class="term">${esc(c.terms)}</p>`:''}${sourceLink(c)}</div>`
}

function actionRow(r){
 const on=applied(profile(),r.key),annual=view==='tasks'||year;
 return btn('step:'+r.key,`${rowPic(r)}<span class="grow"><strong>${on&&r.card?'بطاقاتك الجديدة':rowTitle(r)}</strong><small>${on?'تم التطبيق'+(profile().switchedOn?.[r.key]?' · '+esc(profile().switchedOn[r.key]):''):rowSub(r)}</small></span><b class="gain">${money(annual?yearValue(r):monthValue(r),'ر.س')}<small>${annual?'بالسنة':'بالشهر'}</small></b>${icon(on?'done':'left',17)}`,'row job'+(on?' checked':''));
}
function trackPanel(p,{list,total}){
 const {completed,total:annual,done,remaining}=progressOf(p,{list});
 if(!list.length)return '';
 return `<div class="trackbox"><div class="spread"><strong>تقدّمك</strong><span>${completed.length} من ${list.length}</span></div><progress value="${done}" max="${annual}" aria-label="نسبة التوفير المطبّق"></progress>
 <div class="spread"><small>طبّقت ما يعادل <b>${money(done)}</b></small><small>باقي <b>${money(remaining)}</b></small></div><small>تقديرات سنوية حسب اختياراتك</small></div>`;
}
function feeDetail(w){
 return detail('الرسوم وصافي العائد السنوي',`<div class="annual">
 <div class="spread"><span>عائد البطاقات السابقة</span><b>${money(w.nowAnnual+w.nowFees)}</b></div>
 <div class="spread"><span>رسومها السنوية</span><b>${money(w.nowFees)}</b></div>
 <div class="spread"><span>الصافي قبل التغيير</span><b>${money(w.nowAnnual)}</b></div>
 </div><div class="annual">
 <div class="spread"><span>عائد البطاقات المقترحة</span><b>${money(w.nextAnnual+w.nextFees)}</b></div>
 <div class="spread"><span>رسومها السنوية</span><b>${money(w.nextFees)}</b></div>
 <div class="spread"><span>الصافي بعد التغيير</span><b>${money(w.nextAnnual)}</b></div>
 </div><strong>فرق الصافي ${money(w.gainYear)} في السنة</strong>`)
}
function showStep(key){
 const r=summary(profile()).list.find(row=>row.key===key);
 if(!r)return;
 if(r.extra)return applied(profile(),key)?paymentTools(profile()).subUI.edit(r.extra):paymentTools(profile()).subUI.offer(r.extra);
 const done=profile().applied.includes(key);
 pop(r.card?(done?'بطاقاتك الحالية':'بطاقاتك المقترحة'):r.category,`<div class="spread stepVal">${rowPic(r)}<b>${money(yearValue(r))} بالسنة</b></div>
 ${r.card?`<div class="proposed-cards">${r.wallet.best.map(id=>`<div class="row carduse">${mini(id)}<div class="grow"><strong>${esc(cards[id].name)}</strong><small>${useCard(r.wallet,id)}</small><small>${fee(cards[id])}</small></div></div>`).join('')}</div>
 ${detail('وين أستخدم كل بطاقة؟',r.wallet.best.map(id=>displayCard(cards[id],r.wallet.bestRows)).join('')+
 '<p class="term">العائد حسب تصنيف التاجر والسقوف. تأكد من الأهلية والرسوم عند البنك.</p>')}
 ${feeDetail(r.wallet)}
 <small>نحسب فرق الرسوم على افتراض الاستغناء عن البطاقات المستبعدة.</small>`:
 `<h3>${esc(r.candidate.name)}</h3><p>${reason(r)}</p><p>${esc(r.note)}</p>${sourceLink(r.candidate)}`}
 ${s.finished&&!done?`<p class="update-info">${r.card?'بعد التأكيد بتظهر في «بطاقاتي» و«بأي بطاقة أدفع؟». تقدر تتراجع.':'إذا غيّرت الباقة عند الشركة، حدّثها هنا.'}</p>`:''}
 ${btn('mark:'+key,done?'تراجع عن تطبيق الخطوة':!s.finished?'جرّب تطبيق الخطوة':r.card?(r.has?'اعتمد التوزيع':r.wallet.best.length===1?'صدرت البطاقة، أضفها لبطاقاتي':'صدرت البطاقات، أضفها لبطاقاتي'):'غيّرت الباقة، حدّث اشتراكاتي')}
 <small class="safe">التغيير داخل ريال+ فقط. ما يصدر بطاقة ولا يلغيها ولا يغيّر اشتراكك عند الشركة.</small>`)
}
function paneHead(text){return `<div class="sectiontitle pagetitle"><h1>${text}</h1>${s.finished?btn('change',icon('edit',16)+'تعديل','sectionlink'):'<small>بيانات مثال</small>'}</div>`}
function myWallet(p){
 const ids=heldIDs(p),ad=summary(p).wallet,done=p.applied.includes('wallet');
 const rows=(done?ad?.bestRows:ad?.currentRows)||[];
 const prev=heldIDs(originalProfile(p)).filter(id=>!ids.includes(id));
 if(!ids.includes(selectedCard))selectedCard=ids[0];
 const c=cards[selectedCard],d=p.cardDetails?.[selectedCard]||{};
 const available=d.limit>0?Math.max(0,d.limit-Number(d.owed||0)):null;
 const due=dues(p,localDay()).find(x=>x.cardId===selectedCard);
 const date=due?.date?new Date(due.date+'T12:00:00Z').toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'long',timeZone:'Asia/Riyadh'}):'';
 const gain=rows.filter(r=>r.id===selectedCard).reduce((v,r)=>v+r.gain,0);
 return `<div class="sectiontitle pagetitle"><h1>بطاقاتي</h1>${btn('managecards',icon('plus',17)+(ids.length?'إدارة':'أضف بطاقة'),'sectionlink')}</div>
 ${done?`<div class="live-note">${icon('done',18)}<span>تحدّثت محفظتك</span>${btn('mark:wallet','تراجع','link')} </div>`:''}
 ${c?`<section class="wallet-face">
 ${btn('adcard:'+c.id,picture(c,true),'real-art',`aria-label="مزايا ${esc(c.name)}"`)}
 <h2 class="cc-title">${esc(c.name)}</h2><small class="wallet-bank">${esc(c.bank)} · ${esc(c.detail)}</small>
 ${ids.length>1?`<div class="card-strip" aria-label="بطاقاتي الحالية">${ids.map(id=>btn('choose:'+id,mini(id)+`<span>${esc(cards[id].bank)}</span>`,'strip-tile',`aria-label="${esc(cards[id].name)}" aria-pressed="${id===selectedCard}"`)).join('')}</div>`:''}
 ${!d.limit&&!d.owed&&!d.dueDay?'':btn('wldetail:'+c.id,`<span><small>المتاح</small><b>${available!==null?money(available,'ر.س'):'أضف الحد'}</b></span><span><small>عليك</small><b>${d.at||d.owed?money(d.owed||0,'ر.س'):'—'}</b></span><span><small>السداد</small><b>${date||'حدّد يوم'}</b></span>${icon('edit',17)}`,'due-summary','aria-label="تعديل الحد الائتماني والمبلغ المستحق ويوم السداد"')}
 ${d.owed>d.limit&&d.limit>0?'<small class="caution">المستحق أعلى من الحد الائتماني المدخل.</small>':''}
 ${detail('تفاصيل البطاقة والسداد',btn('wldetail:'+c.id,icon('edit',17)+'الحد والمستحق ويوم السداد','setting')+`<p>العائد الشهري قبل الرسوم · ${money(gain)}</p>`+displayCard(c,rows)+(gain?'':'<p class="term">ما خصّصنا فئة بعائد لهذي البطاقة.</p>')+btn('adcard:'+c.id,'المزايا والشروط','sectionlink'))}
 </section>`:`<div class="panel empty">${icon('card')}أضف بطاقاتك عشان تعرف وين تدفع بكل بطاقة.${btn('managecards','اختر بطاقاتك','alt center')}</div>`}
 ${done&&ad?btn('step:wallet','راجع توزيع البطاقات الجديد','alt center'):''}
 ${done&&prev.length?detail('بطاقاتي السابقة',prev.map(id=>`<div class="row">${mini(id)}<div class="grow">${cardLabel(cards[id])}</div></div>`).join('')+'<p class="term">أضفها من إدارة البطاقات إذا احتفظت فيها.</p>'):''}
 ${advisor().render()}
 ${quickArea()}
 ${rows.length?detail('كل بند وبطاقته',rows.map(r=>btn('quick:'+r.k,`${mini(r.id)}<span class="grow"><b>${cats[r.k][0]}</b><small>${esc(cards[r.id].name)}</small></span><b>${fmt(r.rate)}٪</b>`,'row wallet-row')).join('')):''}
 <div class="wallet-more">${btn('editspend',icon('edit',17)+'عدّل صرفك','sectionlink')}${btn('catalog',icon('card',17)+'دليل البطاقات','sectionlink')}</div>`;
}
function figures(p){
 const spend=amounts(p).reduce((x,y)=>x+(y||0),0),bills=subStats(subscriptions(p)).monthly,goals=spendingPlan(p).totals;
 return `<section class="figure-box"><div class="sectiontitle"><h2>أرقامك</h2>${btn('acgoals',goals.planned?'تابع أهدافك':'حطّ هدف','sectionlink')}</div>
 ${[['editspend','bag','صرفك بالشهر',spend?money(spend):'أضف صرفك'],['tab:wallet','card','بطاقاتك',heldIDs(p).length||'أضف بطاقة'],['tab:bills','doc','متوسط الالتزامات',bills?money(bills):'أضف التزام']].map(([key,ic,label,n])=>btn(key,icon(ic,18)+`<span class="grow">${label}</span><b>${n}</b>`,'row')).join('')}</section>`;
}
function myTasks(p,info){
 const show=info.list.filter(r=>info.list.length<=2||activeFilter==='all'||applied(p,r.key)===(activeFilter==='done'));
 return `<div class="sectiontitle pagetitle"><h1>خطتي</h1>${btn('tab:home','الرئيسية','sectionlink')}</div>${trackPanel(p,info)}
 ${info.wallet?.warning?`<div class="caution">${esc(info.wallet.warning)}</div>`:''}
 ${info.list.length>2?`<div class="pills">${[['all','الكل'],['pending','المتبقية'],['done','المطبّقة']].map(([k,n])=>btn('filter:'+k,n,'pill',`aria-pressed="${activeFilter===k}"`)).join('')}</div>`:''}
 <div class="taskstack">${show.map(actionRow).join('')||'<p class="empty">ما فيه خطوات هنا حاليًا.</p>'}</div>
 ${btn('net','تفاصيل الحسبة','center editlink')}
 ${detail('خطّط للصرف',accounts().goals())}
 ${detail('أرقامي واشتراكاتي',figures(p))}`;
}
function showAccount(){
 pop('إعدادات ريال+',`<div class="settings">
 ${s.finished?btn('change',icon('tune')+'تعديل أرقامي وبطاقاتي','setting'):btn('start',icon('tune')+'خصّص التطبيق','setting')}
 ${btn('tab:tasks',icon('list')+'خطتي','setting')}
 ${accounts().summary()}
 ${btn('privacy',icon('shield')+'الخصوصية','setting')}
 ${btn('terms',icon('doc')+'شروط التجربة','setting')}
 ${btn('help',icon('help')+'كيف يعمل ريال+؟','setting')}
 ${s.finished?btn('remember',`<span class="switch"><i></i></span>احفظ تجربتي على هذا الجهاز`,'checkline',`aria-pressed="${remember}"`):''}
 ${s.paid?detail('إيصال الدفع التجريبي',`الطلب <bdi>${s.reference}</bdi> · ${s.method==='wallet'?'المحفظة':'البطاقة'} التجريبية · 19 ريالًا مرة واحدة. لم يُخصم أي مبلغ.`):''}
 ${s.finished?'':btn('demo',icon('spark')+'جرّب بأرقام جاهزة','setting')}${btn('reset',icon('reset',18)+(s.finished?'تجربة جديدة ومسح أرقامي':'إعادة ضبط المثال'),'setting')}
 </div><p class="fine">${remember?'يُحفظ المثال وإجاباتك في هذا المتصفح حتى توقف الحفظ.':'إجاباتك مؤقتة في علامة التبويب هذه.'} البيانات من دليل ريال+ وقت آخر قراءة.</p>`)
}
function showNet(){
 const {total,list,wallet}=summary(profile());
 const count=kind=>list.filter(t=>!!t.card===kind).reduce((v,r)=>v+r.diff,0)/100;
 pop('كيف حسبناها؟',`<div class="invoice">
 ${profile().mode!=='plans'?`<div class="spread"><span>فرق صافي العائد بالشهر</span><b>${money(count(true))}</b></div>`:''}
 ${(hasPlans(profile())||profile().extras?.length)?`<div class="spread"><span>فرق الباقات بالشهر</span><b>${money(count(false))}</b></div>`:''}
 <div class="spread"><span>توفير 12 شهرًا</span><b>${money(total*12/100)}</b></div>
 ${s.paid?`<div class="spread"><span>تكلفة الفتح لمرة واحدة</span><b>19 ريال</b></div><div class="spread"><strong>صافي أول سنة</strong><b>${money(total*12/100-19)}</b></div>`:''}</div>
 ${wallet?.gainYear>0?feeDetail(wallet):''}
 <p>التقدير يقارن بخياراتك قبل بدء الخطة. نقرّب المبالغ للعرض فقط، ونفترض ثبات الصرف والشروط وتطبيق الخطوات. ${profile().mode==='plans'?'':'نقارن صافي عائد محفظتك الحالية بالمقترحة بعد توزيع الفئات والرسوم السنوية المنشورة.'} ${(hasPlans(profile())||profile().extras?.length)?'نحسب فرق متوسط الفاتورة الشهرية للبدائل المطابقة.':''} تأكد من الرسوم والأهلية لدى الجهة.</p>
 ${btn('close','تم')}`)
}
function hubAction(a,id,el){
 if(a.startsWith('ac')&&a!=='account'&&accounts().action(a,id,el))return true;
 if(a.startsWith('ad')&&a!=='addcard'&&advisor().action(a,id,el))return true;
 if((a.startsWith('wl')||['linked','linkedalt','managecards','editspend','catalog'].includes(a))&&forms().action(a,id,el))return true;
 if(a.startsWith('cal')||a.startsWith('sub')){
  const {calUI,subUI}=paymentTools(isPane()?profile():s);
  return a.startsWith('cal')?calUI.action(a,id,el):subUI.action(a,id,el);
 }
 if(a==='privacy'||a==='terms')legal(a);
 else if(a==='choosebanks')bankChoice();
 else if(a==='bank'){s.banks??=[];s.banks=s.banks.includes(id)?s.banks.filter(k=>k!==id):[...s.banks,id];persist();bankChoice()}
 else if(a==='bankdone'){sheet.close();renderInPlace()}
 else if(a==='samplefile')loadFile();
 else if(a==='readok')applyRead();
 else if(a==='tab'){activeFilter='all';go(id,true)}
 else if(a==='quick'){calcKind=Number(id);whichWallet=heldIDs(profile()).length?'mine':'next';place='';showCalc()}
 else if(a==='comparewallet'){whichWallet=id;showCalc()}
 else if(a==='change'){editing=structuredClone(s);s=editDraft(s);go('goal')}
 else if(a==='cancelEdit'){s=editing;editing=null;go('home',true)}
 else if(a==='account')showAccount();
 else if(a==='remember'){
  try{if(remember)localStorage.removeItem(storageKey);else localStorage.setItem(storageKey,JSON.stringify(s));remember=!remember;persist();showAccount()}
  catch{toast('الحفظ غير متاح في هذا المتصفح')}
 }
 else if(a==='period'){year=Number(id)===1;renderInPlace()}
 else if(a==='net')showNet();
 else if(a==='step')showStep(id);
 else if(a==='filter'){activeFilter=id;renderInPlace()}
 else if(a==='choose'){selectedCard=id;renderInPlace()}
 else if(a==='mark'){
  const p=profile(),done=p.applied.includes(id);
  if(!toggleStep(p,id))return true;
  p.switchedOn??={};if(done)delete p.switchedOn[id];else p.switchedOn[id]=localDay();
  activeFilter='all';
  selectedCard=heldIDs(p)[0]||'';
  go(id==='wallet'?'wallet':'bills',true);
  toast(done?'رجّعنا اختيارك السابق':id==='wallet'?'تحدّثت بطاقاتك وحاسبة وين أدفع':'تحدّثت باقتك والفاتورة الشهرية');
 }
 else return false;
 return true;
}

function goal(){
 const opts=[['both','spark','البطاقات والباقات'],['cards','card','البطاقات فقط'],['plans','mobile','الباقات فقط']];
 return `${headline('وش تبي تقارن؟','اختر اللي يناسبك.')}
 <div class="stack">${opts.map(([id,ic,label])=>btn('mode:'+id,`${glyph(ic)}<span class="grow"><strong>${label}</strong></span>${icon('left',18)}`,'option',`aria-pressed="${s.mode===id}"`)).join('')}</div>
 ${editing?btn('cancelEdit','إلغاء التعديل','center link'):''}`;
}
const compareScope=()=>btn('review',icon('tune',16)+(s.mode==='both'?'البطاقات والباقات':s.mode==='cards'?'البطاقات فقط':'الباقات فقط')+icon('down',16),'scope');
function spending(){
 const fields=cats.map(([name,ic],i)=>`<div class="entry"><span>${icon(ic,18)}${i===4?'تسوّق بالمحلات':name}</span>${amountInput('spend'+i,s.spending[i],'0',name)}</div>`);
 const more=s.spending.slice(4).filter(x=>num(x)>0).length;
 return `${!editing?compareScope():''}${headline('كم تصرف بالشهر؟','يكفي تقديرك. احسب كل عملية مرة وحدة.')}
 <div class="spendgrid">${fields.slice(0,4).join('')}</div>
 <small class="category-tip">دفعت للمطعم مباشرة؟ حطها في «مطاعم». دفعت لتطبيق توصيل؟ حطها في «أونلاين وتوصيل».</small>
 ${btn('weekly',icon('calendar',17)+'أسهل لك تحسبها بالأسبوع؟','easy-week')}
 <details id="more-spend"><summary>${more?'فئات إضافية ('+more+')':'أضف فئات ثانية'}${icon('down',17)}</summary><div class="spendgrid">${fields.slice(4).join('')}</div></details>
 ${statement()}
 <div class="total spread"><span>مجموعك الشهري</span><strong id="spendsum">${spendSum()}</strong></div>
 ${foot('التالي','next',s.demo?'':btn('fillSpend','استخدم أرقام المثال','link center'))}`;
}
function weekForm(){
 pop('صرف أسبوع عادي',`<p>عبّئ اللي تعرفه، ونحوّله إلى متوسط شهري. الخانات الفاضية ما تغيّر أرقامك.</p>
 <div class="spendgrid">${cats.slice(0,4).map(([name,ic],i)=>`<div class="entry"><span>${icon(ic,18)}${name}</span>${amountInput('week'+i,'','0',name+' في الأسبوع')}</div>`).join('')}</div>
 <p id="week-error" class="error" role="alert" hidden></p>
 ${btn('saveweek','احسب الصرف الشهري')}
 <small class="safe">نضرب صرف الأسبوع في 52 ونقسمه على 12 شهر.</small>`)
}
function saveWeek(){
 const values=cats.slice(0,4).map((_,i)=>document.getElementById('week'+i).value.trim());
 const err=document.getElementById('week-error');
 if(!values.some(Boolean)||values.some(v=>!Number.isFinite(num(v))||num(v)*52/12>999999.99)){
  err.textContent='أدخل مبلغًا صحيحًا لفئة واحدة على الأقل وراجع باقي المبالغ.';err.hidden=false;return
 }
 values.forEach((v,i)=>{if(v)s.spending[i]=String(Math.round(num(v)*5200/12)/100)});
 sheet.close();renderInPlace();toast('حدّثنا مجموعك الشهري')
}
function spendSum(){return money(s.spending.reduce((total,n)=>total+(num(n)||0),0))}
function matched(query=''){
 const q=fold(query);
 const matches=Object.values(cards).filter(c=>!heldIDs(s).includes(c.id)&&fold(c.search).includes(q));
 return matches.length?matches.map(c=>btn('addcard:'+c.id,`${mini(c.id)}<div class="grow">${cardLabel(c)}</div>${icon('plus',17)}`,'row wallet-row')).join(''):'<p class="fine">ما لقينا نتائج إضافية. جرّب اسم البنك.</p>';
}
function picker(){
 pop('أضف بطاقة',`<input id="find" class="search" type="search" placeholder="ابحث باسم البنك أو البطاقة" aria-label="اسم البنك أو البطاقة" autocomplete="off"><div class="pickerResults" id="matches">${matched()}</div>`);
 document.getElementById('find').focus({preventScroll:true});
}
let preferencesOpen=false;
function preferenceChips(owned){
 const items=[['one','بطاقة واحدة'],['free','بدون رسوم'],...(owned?[['onlyOwn','بطاقاتي فقط']]:[])];
 return `<div class="filters8" role="group" aria-label="تفضيلات البطاقات">${items.map(([k,label])=>btn('flag:'+k,(s[k]?icon('done',14):'')+label,'filter8',`aria-pressed="${!!s[k]}"`)).join('')}</div>`
}
function wallet(){
 const held=heldIDs(s);
 return `${headline('وش بطاقاتك؟','اخترها بالاسم، ما نحتاج رقم البطاقة.')}
 <div class="stack">${held.map(id=>`<div class="panel row">${mini(id)}<div class="grow">${cardLabel(cards[id])}</div>${btn('drop:'+id,icon('close',18),'round',`aria-label="إزالة ${esc(cards[id].name)}"`)}</div>`).join('')}</div>
 ${btn('pick',icon('plus',21)+(held.length?'أضف بطاقة ثانية':'ابحث عن بطاقتك'),'alt center')}
 ${held.some(id=>!cards[id].known)?'<p class="caution">بعض البطاقات عائدها أو رسومها غير معروفة، ما بنحسب فرق تبديلها.</p>':''}
 ${!held.length?btn('nocard',`${tick}ما عندي بطاقة بعائد`,'checkline',`aria-pressed="${s.current==='none'}"`):''}
 <div class="preference-block"><h2>وش يهمّك؟ <small>اختياري</small></h2>
 ${preferenceChips(held.length>0)}</div>
 <details id="custom-options" ${preferencesOpen?'open':''}><summary>${(s.banks||[]).length?'بنوك مختارة · '+s.banks.length:'تحديد بنوك معيّنة'} ${icon('down',17)}</summary>
 ${btn('choosebanks',icon('tune',18)+'اختر البنوك المفضّلة','setting')}
 </details>${foot(s.mode==='both'?'التالي':editing?'حفظ التعديلات':'احسب توفيري')}`;
}
function planChoice(){
 return `${s.mode==='plans'&&!editing?compareScope():''}${headline('وش باقتك الحالية؟','اختر الشركة ثم الباقة. تقدر تعدّل السعر.')}
 <div class="stack">${Object.entries(plans).map(([k,p])=>{
 const v=s.plan[k],current=planOf(k,v.level);
 return `<div class="panel plan">${btn('plan:'+k,`${glyph(p.icon)}<strong class="grow">${p.name}</strong><span class="switch"><i></i></span>`,'planbtn',`aria-pressed="${v.on}"`)}
 ${v.on?`<div class="plancontent">${providerPicker.render(k,v)}
 ${current?`<div class="entry"><span>المتوسط الشهري</span>${amountInput('plan'+k,v.amount,'0',p.name)}</div><details><summary>التفاصيل وموعد السداد ${icon('down',17)}</summary><small>${esc(current.extra)}</small><small>${esc(current.period)} ${esc(current.conditions||'')}</small><label class="due-label">تاريخ الدفعة القادمة · اختياري<input type="date" data-due="${k}" value="${esc(v.day||'')}"></label>${sourceLink(current)}</details>`:''}</div>`:''}</div>`
 }).join('')}</div>
 <details class="more-lines"><summary>اشتراكات ثانية ${s.extras?.length?`(${s.extras.length})`:''} ${icon('down',17)}</summary>
 ${(s.extras||[]).map(sub=>btn('subedit:'+sub.id,`${mark(sub)}<span class="grow">${esc(sub.name)}</span>${money(sub.amount)}`,'row wallet-row')).join('')}
 ${btn('subadd',icon('plus',18)+'أضف اشتراك أو التزام','alt center')}</details>
 ${foot(editing?'حفظ التعديلات':'احسب توفيري مجانًا')}
 ${s.mode==='both'?btn('skip','تخطَّ الباقات','link center'):''}`;
}
function reason(r){
 if(r.extra)return `بدل ${esc(r.category)}، قارن ${esc(r.replacement)}. فرق السنة ${money(r.year)}.`;
 if(!r.card)return `${esc(r.current.name)} تكلّفك ${money(r.amount)} بالشهر. ${esc(r.candidate.name)} تقدم ${esc(r.candidate.extra)} بمتوسط ${money(r.candidate.cost)}. الفرق ${money(monthValue(r))} شهريًا.`;
 const w=r.wallet;
 return `صافي العائد السنوي بعد الرسوم يتغيّر من ${money(w.nowAnnual)} إلى ${money(w.nextAnnual)}. الفرق ${money(w.gainYear)} بالسنة.`;
}
const rowTitle=r=>r.extra?esc(r.replacement):r.card?(r.has?'رتّب بطاقاتك الحالية':'غيّر بطاقاتك'):esc(r.candidate.name);
const rowPic=r=>r.card?mini(r.wallet.best[0]):glyph(r.icon);
const rowSub=r=>r.extra?esc(r.category):r.card?(r.wallet.best.length===1?'بطاقة واحدة':'بطاقتان')+' · بعد الرسوم المنشورة':`${money(r.candidate.cost)} بدل ${money(r.amount)}`;
const annualText=n=>money(Math.round(n*100)/100);
function categoryDeltas(w){
 const gain=(rows,k)=>rows.filter(r=>r.k===k).reduce((v,r)=>v+r.gain,0);
 const deltas=cats.map(([name],k)=>({name,d:Math.round((gain(w.bestRows,k)-gain(w.currentRows,k))*100)/100}));
 return deltas.filter(r=>r.d!==0).sort((a,b)=>b.d-a.d).map(r=>`<div class="spread rateRow"><span>${r.name}</span><b>${money(r.d)} ${r.d>0?'زيادة':''}</b></div>`).join('')||'<p>الفرق من الرسوم السنوية.</p>';
}
function walletOffer(w){
 if(!w)return '';
 if(w.warning)return `<p class="caution">${esc(w.warning)}</p>`;
 if(!w.gainYear)return `<p class="no-gain">${w.eligibleCount?'ما لقينا بطاقة أوفر مع هالخيارات.':'ما لقينا بطاقات تطابق خياراتك.'}</p>`;
 const count=w.best.length===1?'بطاقة واحدة':'بطاقتان';
 const kept=w.best.filter(id=>heldIDs(s).includes(id)).length;
 const label=kept===w.best.length?'من بطاقاتك الحالية':kept?'منها بطاقة جديدة':'';
 const fees=w.nextFees?'رسومها السنوية '+money(w.nextFees):'بدون رسوم سنوية';
 return `<section class="compare8">
 <div class="spread"><h2>${count}${label?' · '+label:''}</h2><strong class="amount8">${money(w.gainYear)} <small>زيادة بالسنة</small></strong></div>
 <p>${fees}${w.nextFees?'، محسوبة في النتيجة.':'.'}</p>
 <div class="before8"><div><small>صافي عائدك الحالي</small><b>${money(w.nowAnnual)}</b></div><div><small>الصافي مع الخطة</small><b>${money(w.nextAnnual)}</b></div></div>
 </section>`;
}
function giftRow(free){
 if(!free)return '';
 const title=rowTitle(free);
 const extra=free.extra?esc(free.category):money(free.candidate.cost)+' بدل '+money(free.amount)+' بالشهر';
 return `<section class="gift8"><div class="row">
 <div class="grow"><small>توصية مجانية</small><strong>${title}</strong><small>${extra}</small></div>
 <b class="amount8">${annualText(yearValue(free))}<small>بالسنة</small></b>
 </div></section>`;
}
function preview(){
 const {list,total,free,rest,remaining,bill,wallet:w,bills}=summary(s);
 const annual=Math.round(total*12)/100,locked=Math.round(remaining*12)/100;
 const withCard=rest.some(r=>r.card);
 const warnings=Object.values(bills).filter(b=>!b.candidate).map(b=>b.note).filter(Boolean);
 const excluded=w&&w.gainYear&&heldIDs(s).some(id=>!w.best.includes(id));
 const explanation=`${w&&!w.warning?`<p>قارنّا ${w.eligibleCount} بطاقة حسب تفضيلاتك. ${excluded?'الحسبة تفترض الاستغناء عن البطاقات المستبعدة ورسومها.':''}</p>`:''}
 ${w?.gainYear?detail('فرق العائد حسب الفئة',`<p>قبل الرسوم السنوية، على صرفك الشهري.</p>${categoryDeltas(w)}`)+feeDetail(w):''}
 ${w&&num(s.spending[3])?'<p>نحسب طلبات التطبيقات مع الأونلاين. ممكن يختلف العائد حسب تصنيف البنك للتاجر.</p>':''}
 ${free?`<p>${reason(free)}</p>${sourceLink(free.candidate)}`:''}
 ${rest.filter(r=>!r.card).map(r=>`<p>${esc(r.category)} · ${annualText(yearValue(r))} بالسنة</p>`).join('')}
 ${warnings.map(x=>`<p>${esc(x)}</p>`).join('')}
 ${bill?`<p>الصافي التقديري لأول سنة بعد خصم الـ19 ريال من إجمالي التوفير هو ${annualText(annual-price)}. منه ${annualText(locked-price)} زيادة على الجزء المجاني.</p>`:''}
 <p>التقدير مبني على ثبات صرفك وشروط الدليل. تأكّد من الأهلية والتغطية والأسعار قبل التغيير.</p>`;
 const message=withCard?(w.best.length===1?'اسم البطاقة ومتى تستخدمها':'أسماء البطاقات ومتى تستخدم كل وحدة'):'البدائل الأوفر وطريقة التبديل';
 const more=withCard?'مع حاسبة لكل فاتورة وتقويم للسداد.':'شوف فرق التكلفة ونظّم مواعيد السداد.';
 return `<section class="result8">
 <div class="clean-total" aria-live="polite">
 <span class="total-label">${s.demo?'مثال على التوفير السنوي':'توفيرك السنوي المتوقّع'}</span>
 <h1 class="total-big"><bdi>${fmt(annual)}</bdi><span>ريال</span></h1>
 <p>${annual?'حوالي '+money(total/100)+' بالشهر':'ما لقينا فرق على هالاختيارات'}</p>
 </div>
 ${w?preferenceChips(heldIDs(s).length>0):''}
 ${walletOffer(w)}
 ${giftRow(free)}
 ${bill?`<div class="paid8"><span class="lock8">${icon('lock',18)}</span><div class="grow"><h2>${message}</h2><p>${withCard&&rest.length>1?'مع بدائل اشتراكاتك وخطوات التبديل.':more}</p></div></div>`:
 `<p class="no-pay">${!list.length?'تقدر تستخدم الأدوات مجانًا.':locked?'التوفير الإضافي ما يتجاوز 19 ريال، فخطتك مجانية.':'التوصية كاملة لك مجانًا.'}</p>`}
 ${detail('كيف حسبناها؟',explanation)}
 </section>
 ${bill?foot('افتح خطتي بـ 19 ريال','checkout','مرة واحدة · دفع تجريبي بدون خصم'):foot('افتح خطتي مجانًا','free')}`;
}
function checkout(){
 const {total,remaining,rest}=summary(s);
 const withCard=rest.some(r=>r.card),withPlans=rest.some(r=>!r.card);
 const bonus=annualText(remaining*12/100-price);
 return `${headline('افتح خطتك','19 ريال مرة واحدة، بدون اشتراك.')}
 <div class="receipt8">
 <span>${icon('done',18)}${withCard?'أسماء البطاقات وتوزيعها على مشترياتك':'بدائل اشتراكاتك وخطوات التبديل'}</span>
 ${withPlans&&withCard?`<span>${icon('done',18)}بدائل الاشتراكات المتبقية</span>`:''}
 <span>${icon('done',18)}${withCard?'حاسبة لكل فاتورة وتقويم للسداد':'تقويم الدفعات وتنظيم الاشتراكات'}</span>
 <div class="spread"><span>${total>remaining?'صافي التوفير الإضافي':'صافي توفيرك'}</span><b>${bonus}</b></div>
 <small>تقدير لأول سنة بعد خصم 19 ريال${total>remaining?'، بدون احتساب التوصية المجانية':''}.</small>
 </div>
 <h2 class="section">طريقة الدفع التجريبية</h2>
 <div class="methods8">${[['wallet','المحفظة'],['card','بطاقة تجريبية']].map(([id,label])=>btn('method:'+id,icon(id,20)+label,'method8',`aria-pressed="${s.method===id}"`)).join('')}</div>
 ${btn('keepplan',tick+'احفظ خطتي على هذا الجهاز','checkline',`aria-pressed="${keepOnDevice}"`)}
 <small>${keepOnDevice?'ترجع لخطة التجربة من نفس المتصفح.':'بدون الحفظ، خطتك في هالتبويب فقط.'}</small>
 ${foot(icon('lock',19)+'تأكيد الدفع التجريبي · 19 ريال','pay','محاكاة فقط، ما راح ينخصم منك أي مبلغ.')}`;
}
function waitPage(isPay){
 return `<div class="spot" role="status"><div class="loader"><img src="coin.svg" alt=""></div><h1>${isPay?'جارٍ تأكيد الدفع التجريبي':'نحسبها على أرقامك'}</h1><p>${isPay?'لا يوجد خصم حقيقي.':'نقارن خياراتك ونرتّبها من الأكبر توفيرًا.'}</p></div>`;
}
function success(){
 return `<div class="spot"><div class="done">${icon('done',44)}</div><h1>خطتك جاهزة</h1><p>تم الدفع التجريبي بدون خصم.</p></div>${foot('شوف خطتي','open')}`;
}

function render(){
 document.body.className='page-'+view;
 if(isPane()){document.body.className+=' appmode';app.innerHTML=dashboard();return}
 const pages={goal,spend:spending,cards:wallet,plans:planChoice,loading:()=>waitPage(false),preview,checkout,paying:()=>waitPage(true),success};
 app.innerHTML=`<main class="shell">${top()}<div class="page">${pages[view]()}</div></main>`;
}

function modal(action){
 const isReset=action==='reset';
 const titles={help:'كيف يعمل ريال+؟',details:'وش داخل التطبيق؟',reset:'تبدأ من جديد؟'};
 const body={
  help:`<p>اختر البطاقات أو الباقات أو الاثنين، وأدخل أرقامك التقريبية أو جرّب مثالنا الجاهز.</p><p>بتشوف تقدير التوفير مجانًا. إذا ناسبك، كمّل محاكاة الدفع وشوف خطواتك بالتفصيل.</p><p class="fine">البيانات من دليل ريال+، والدفع تجريبي. إجاباتك تبقى على هذا الجهاز، وما تحتاج تسجّل أو تربط بنك.</p>`,
  details:`<p>تفصيل العائد على مشترياتك، بدائل الباقات اللي اخترتها، وشروط كل فرصة وطريقة تطبيقها.</p><p>سعر فتح التطبيق 19 ريال مرة واحدة. إذا كان التوفير الإضافي أقل من السعر أو يساويه، تظهر الخلاصة مجانًا.</p><p class="fine">هذه تجربة، بدون تحصيل أي دفعة.</p>`,
  reset:`<p>بنمسح إجابات هالتجربة والخطة المحفوظة على الجهاز عشان تقدر تبدأ بأرقام جديدة.</p>`
 };
 sheet.innerHTML=`<div class="spread"><h2 id="sheet-title">${titles[action]}</h2>${btn('close',icon('close'),'round','aria-label="إغلاق"')}</div>${body[action]}${btn(isReset?'confirm-reset':'close',isReset?'امسح وابدأ من جديد':'فهمت')}`;
 if(!sheet.open)sheet.showModal();
}
function clearAll(){
 resetCalendar();demoProfile=makeDemo();
 try{for(const k of Object.keys(sessionStorage))if(k.startsWith('rp5mobile.'))sessionStorage.removeItem(k)}catch{}
 remember=false;editing=null;year=true;activeFilter='all';selectedCard='';try{localStorage.removeItem(storageKey)}catch{}
 s=initData(false);calcAmount='300';calcKind=1;go('home',true);
}
function back(){
 if(editing){if(view==='goal'){s=editing;editing=null;go('home',true)}else{go(steps()[steps().indexOf(view)-1]||'goal',true)}return}
 if(s.finished){go('home',true);return}
 if(view==='paying'){go('checkout',true);return}
 if(view==='checkout'){go('preview',true);return}
 if(view==='preview'||view==='loading'){go(s.directDemo?'home':steps().at(-1),true);return}
 const idx=steps().indexOf(view);go(idx<=0?'home':steps()[idx-1],true)
}
function finishForm(){
 // A prepared example should not silently populate a section the customer skipped.
 if(!editing&&s.demo&&s.mode==='plans'){s.current='none';s.owned=[];s.spending=cats.map(()=>'');s.onlyOwn=false}
 if(!editing&&s.demo&&s.mode==='cards'){s.extras=[];for(const pl of Object.values(s.plan))pl.on=false}
 if(editing){s=finishEdit(s,editing);editing=null;activeFilter="all";selectedCard='';if(!s.paid&&summary(s).bill){s.finished=false;remember=false;try{localStorage.removeItem(storageKey)}catch{};go('preview',true);return}go('home',true);toast('تم تحديث أرقامك وخطّتك');return}
 go('loading');timer=setTimeout(()=>go('preview',true),1050)
}
function next(){
 if(view==='spend'){
  const k=s.spending.findIndex(x=>!Number.isFinite(num(x)));
  if(k>=4)document.getElementById('more-spend').open=true;
  if(k>=0)return error('راجع المبلغ. مثال صحيح ١٥٠٠ أو 1500.50','spend'+k);
  if(!s.spending.some(v=>num(v)>0))return error('اكتب مبلغًا في فئة واحدة على الأقل.','spend0');
 }
 if(view==='cards'&&!s.current)return error('اختر بطاقتك أو «ما عندي بطاقة بعائد».');
 if(view==='plans'){
  const active=Object.keys(plans).filter(k=>s.plan[k].on);
  if(!active.length){if(s.mode==='both'||s.extras?.length)return finishForm();return error('اختر خدمة واحدة على الأقل أو ارجع لتعديل هدفك.')}
  const missing=active.find(k=>!planOf(k,s.plan[k].level));
  if(missing)return error('اختر الشركة ثم الباقة، أو تخطَّ الخدمة.','select-'+missing);
  const bad=active.find(k=>!(num(s.plan[k].amount)>0));
  if(bad)return error('اكتب الفاتورة الشهرية بمبلغ صحيح مثل ١٤٩٫٥٠.','plan'+bad);
 }
 const path=steps(),i=path.indexOf(view);
 if(i===path.length-1)finishForm();else go(path[i+1])
}
function renderInPlace(){
 const y=window.scrollY;if(view==='cards')preferencesOpen=!!document.getElementById('custom-options')?.open;render();document.querySelector('.page')?.classList.add('no-motion');window.scrollTo(0,y);persist();
}
function act(action,el){
 const [a,id,idx]=action.split(':');
 if(providerPicker.action(a,id,idx,s))return renderInPlace();
 if(hubAction(a,id,el))return;
 if(a==='weekly')return weekForm();
 if(a==='saveweek')return saveWeek();
 if(a==='pick')return picker();
 if(a==='addcard'&&cards[id]){
  if(!s.current||s.current==='none')s.current=id;
  else if(!heldIDs(s).includes(id))s.owned.push(id);
  sheet.close();return renderInPlace();
 }
 if(a==='drop'){
  let ids=heldIDs(s).filter(x=>x!==id);
  s.current=ids.shift()||'';s.owned=ids;if(!s.current)s.onlyOwn=false;return renderInPlace()
 }
 if(a==='nocard'){s.current='none';s.owned=[];s.onlyOwn=false;return renderInPlace()}
 if(a==='flag'&&['one','free','onlyOwn'].includes(id)){s[id]=!s[id];s.pick=[];renderInPlace();
  if(view==='preview')document.querySelector('[data-act="flag:'+id+'"]')?.focus({preventScroll:true});
  return}
 if(['details','help','reset'].includes(a))return modal(a);
 if(a==='close')return sheet.close();
 if(a==='confirm-reset')return clearAll();
 if(a==='back')return back();
 if(a==='start'||a==='demo'){
  resetCalendar();providerPicker.reset();s=initData(a==='demo');s.directDemo=a==='demo';keepOnDevice=false;year=true;preferencesOpen=false;editing=null;selectedCard='';calcAmount='300';calcKind=1;return go(s.demo?'preview':'spend');
 }
 if(a==='next')return next();
 if(a==='skip'){for(const p of Object.values(s.plan))p.on=false;return finishForm()}
 if(a==='review'){s.directDemo=false;return go('goal')}
 if(a==='checkout'&&view==='preview'&&summary(s).bill)return go('checkout');
 if(a==='keepplan'){keepOnDevice=!keepOnDevice;return renderInPlace()}
 if(a==='pay'&&view==='checkout'){
  if(!summary(s).bill)return go('preview',true);
  go('paying');timer=setTimeout(()=>{
   s.paid=true;s.finished=true;s.reference='RP-'+String(Date.now()).slice(-6);
   if(keepOnDevice){
    try{localStorage.setItem(storageKey,JSON.stringify(s));remember=true}catch{remember=false;toast('الحفظ غير متاح، خطتك في هالتبويب فقط')}
   }
   go('success',true)
  },1250);return
 }
 if(a==='free'&&view==='preview'&&!summary(s).bill){s.finished=true;return go('home',true)}
 if(a==='open'&&s.finished)return go('home',true);
 if(a==='kind'){
  calcKind=Number(id);place='';el.closest('details').open=false;document.getElementById('merchant').value='';updatePlace();persist();return
 }
 if(a==='mode'){s.mode=id;if(id==='plans'&&!s.plan.home.on&&!s.plan.mobile.on)s.plan.mobile.on=true;return go(steps()[0],true)}
 if(a==='fillSpend'){s.spending=[...sampleSpend];renderInPlace();document.getElementById('more-spend').open=true;return}

 if(a==='plan')s.plan[id].on=!s.plan[id].on;
 if(a==='method')s.method=id;
 renderInPlace();
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button[data-act]');
 if(el){e.preventDefault();act(el.dataset.act,el)}
 else if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close()}
});
document.addEventListener('change',e=>{
 if(e.target.id.startsWith('ac-')&&accounts().change(e))return;
 if(e.target.id.startsWith('wl-')&&forms().input(e))return;
 if(e.target.id==='statement-file'){const file=e.target.files?.[0];e.target.value='';if(file)loadFile(file);return}
 if(e.target.id==='sub-cycle'){document.getElementById('sub-monthbox').hidden=e.target.value!=='months';return}
 if(e.target.dataset.due){s.plan[e.target.dataset.due].day=e.target.value;persist();return}
 const key=e.target.dataset.package;if(!key)return;
 const p=planOf(key,e.target.value);
 s.plan[key].level=p?.id||'';s.plan[key].amount=p?String(p.cost):'';
 renderInPlace();
});
document.addEventListener('input',e=>{
 const {id,value}=e.target;
 if(id.startsWith('ac-')&&accounts().change(e))return;
 if((id==='search-wallet'||id.startsWith('wlcat'))&&forms().input(e))return;
 if(id==='merchant'){
  place=value;
  const k=merchantIndex(value);
  if(k>=0)calcKind=k;
  updatePlace();return
 }
 if(id==='first-name'){s.userName=value;persist();return}
 if(id==='find'){const matches=document.getElementById('matches');matches.innerHTML=matched(value);matches.scrollTop=0;return}
 const err=document.getElementById('error');if(err)err.hidden=true;
 e.target.removeAttribute('aria-invalid');
 if(/^spend\d+$/.test(id)){s.spending[Number(id.slice(5))]=value;document.getElementById('spendsum').innerHTML=spendSum()}
 if(id==='planmobile'||id==='planhome')s.plan[id.slice(4)].amount=value;
 if(id==='amount'){calcAmount=value;document.getElementById('quote').innerHTML=quoteText()}
 persist();
});
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||e.target.tagName!=='INPUT')return;
 e.preventDefault();const fields=Array.from((sheet.open?sheet:document).querySelectorAll('input:not([disabled])')).filter(n=>n.getClientRects().length),k=fields.indexOf(e.target);
 if(k<fields.length-1)fields[k+1].focus();else e.target.blur();
});
window.addEventListener('popstate',()=>{

 if(sheet.open){sheet.close();return}
 if(isPane()){if(view!=='home')go('home',true);return}
 if(editing){back();return}
 if(s.finished){go('home',true);return}
 back();
});
try{
 const saved=JSON.parse(sessionStorage.getItem(storageKey));
 const disk=JSON.parse(localStorage.getItem(storageKey));
 if(saved?.demoProfile?.demo&&restoreProfile(saved.demoProfile))demoProfile=saved.demoProfile;
 if(restoreProfile(saved?.s)){s=saved.s;view=saved.view;calcKind=saved.calcKind;calcAmount=saved.calcAmount;editing=restoreProfile(saved.editing);if(editing)s=editDraft(s);remember=!!disk&&saved.remember;
  if(view==='paying')view='checkout';if(view==='loading'||(view==='checkout'&&!summary(s).bill))view='preview';
 }else if(disk?.finished&&restoreProfile(disk)){s=disk;remember=true;view='home'}
}catch{}
const target=new URLSearchParams(location.search).get('tab');
if(target&&Object.hasOwn(paneNames,target)&&!editing&&isPane())view=target;
go(view,true);
})();
