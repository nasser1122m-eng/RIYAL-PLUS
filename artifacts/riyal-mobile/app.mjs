import {calendarUI,resetCalendar,nextPayment} from './calendar.mjs';
import {commitmentsUI} from './commitments.mjs';
import {summary,initData,subscriptions,saveItem,markUrl,active,applied,syncTools} from './experience.mjs';
import { cards,instant,sampleCards } from './card-bridge.mjs';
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
const tick=`<span class="tick">${icon('done',16)}</span>`;
const detail=(heading,body,open=false)=>`<details ${open?'open':''}><summary>${heading}${icon('down',18)}</summary><div class="explanation">${body}</div></details>`;
const steps=()=>['goal',...(s.mode==='plans'?[]:['spend','cards']),...(s.mode==='cards'?[]:['plans'])];
let s=initData(false),view='home',timer=0,toastTimer=0,calcKind=1,calcAmount='300';
const storageKey='riyals-real-v3'; // Upgrade existing sessions on read.
function persist(){try{sessionStorage.setItem(storageKey,JSON.stringify({s,view,calcKind,calcAmount,editing,remember}));if(remember&&s.finished&&!editing)localStorage.setItem(storageKey,JSON.stringify(s))}catch{}}
function toast(t){clearTimeout(toastTimer);statusMsg.textContent=t;statusMsg.className='on';toastTimer=setTimeout(()=>statusMsg.className='',2400)}
function go(next,replace=false){
 clearTimeout(timer);sheet.close();view=next;
 if(!replace&&history.state?.view!==view)history.pushState({view},'',location.pathname);
 if(replace)history.replaceState({view},'',location.pathname);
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
 return `<div class="top">${hasBack?btn('back',icon('right',22),'round','aria-label="رجوع"'):brand()}${i!==-1?`<div class="prog" aria-label="الخطوة ${i+1} من ${length}">${steps().map((_,k)=>`<i class="${k<=i?'lit':''}"></i>`).join('')}</div><span class="count"><bdi>${i+1} / ${length}</bdi></span>`:badge()}</div>`;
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
 tools:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 home:'m3 10 9-8 9 8v10q0 1-1 1h-5v-8H9v8H4q-1 0-1-1Z',
 list:'M11 6h10M11 12h10M11 18h10M3 5l1.5 2L8 3M3 12l1.5 2L8 10M3 18l1.5 2L8 16',
 person:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-1a8 6 0 0 1 16 0v1',
 sim:'M5 21V3h10l4 4v14zM9 9h2M9 13h6m-6 4h6',
 tune:'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm5 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z'
});
let demoProfile=initData(true);
let year=false,selectedCard='',editing=null,activeFilter='all',remember=false;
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
 const opts={subs,btn,icon,esc,money,pop,refresh,mark,save,toast,remove,close:closed};
 const subUI=commitmentsUI(opts);
 const calUI=calendarUI({...opts,subs:shown,setDay,edit:subUI.edit,add:subUI.add});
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
 return `<div class="sectiontitle pagetitle"><h1>اشتراكاتي</h1>${btn('tab:calendar',icon('calendar',18)+'التقويم','sectionlink')}</div>
 ${subUI.overview()}${subUI.render()}
 ${Object.keys(info.bills).length?myBills(p,info):btn(s.finished?'change':'start','قارن باقة الجوال أو الإنترنت','alt center')}
 ${btn('tools:subscriptions','كل أدوات الاشتراكات الأصلية','center editlink')}`;
}
function calendarLink(p){
 const list=subscriptions(p).filter(active).map(sub=>({sub,date:nextPayment(sub)})).filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date));
 const first=list[0];
 const day=first?new Date(first.date+'T12:00:00Z').toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'long',timeZone:'Asia/Riyadh'}):'';
 return btn('tab:calendar',`<span class="calendar-glyph">${icon('calendar',22)}</span>
 <span class="grow"><strong>${first?'الدفعة الجاية · '+day:'تقويم الدفعات'}</strong><small>${first?esc(first.sub.name):'رتّب مواعيد التزاماتك'}</small></span>
 ${first?`<b>${money(first.sub.amount)}</b>`:''}${icon('left',17)}`,'row calendar-link')
}
function allTools(){
 pop('كل أدوات ريال+',`<div class="settings">
 ${btn('tab:calendar',icon('calendar')+'تقويم الدفعات والتذكيرات','setting')}
 ${btn('tools:cards',icon('card')+'مستشار البطاقات · البنوك والبدائل والأميال','setting')}
 ${btn('tools:subscriptions',icon('sim')+'مقارنة الاشتراكات وإدارتها','setting')}
 ${btn('tools:account',icon('person')+'حسابي وأهداف التوفير','setting')}
 ${btn('tools:home',icon('home')+'الرئيسية الأصلية','setting')}
 ${btn('tools:privacy',icon('shield')+'الخصوصية والشروط في ريال+','setting')}
 </div><p class="fine">${s.finished?'اختر «حفظ وعودة» لنقل تعديلاتك إلى التطبيق.':'أنت في المثال التجريبي. ابدأ بأرقامك عشان تحفظ التعديلات.'} أدوات النسخة الأصلية تعرض حساباتها كما هي. في تقويم الجوال نحسب تجديدات ٢٨ و٣٠ يومًا حسب مواعيدها الفعلية.</p>`);
}
let originalFrame=null;
function closeTools(){
 if(originalFrame){originalFrame.remove();originalFrame=null;document.body.classList.remove('show-tools')}
}
function launchTools(path){
 if(originalFrame)return;
 sheet.close();
 const box=document.createElement('iframe');
 box.title='أدوات ريال+ الأصلية';box.className='tool-frame';box.dataset.target=path;
 box.src='./toolkit/tools.html?v=5';originalFrame=box;
 document.body.classList.add('show-tools');document.body.append(box);
}
window.addEventListener('message',e=>{
 if(!originalFrame||e.origin!==location.origin||e.source!==originalFrame.contentWindow)return;
 const type=e.data?.type;
 if(type==='ry-ready'){
  const p=profile();
  originalFrame.contentWindow.postMessage({type:'ry-seed',data:{s:p,subs:subscriptions(p),guest:!s.finished,path:'/'+originalFrame.dataset.target}},location.origin);
 }else if(type==='ry-close'){closeTools()}
 else if(type==='ry-save'&&s.finished){
  s=syncTools(s,e.data.data);
  closeTools();selectedCard='';activeFilter='all';
  go(view,true);toast('تم حفظ تغييراتك في ريال+');
 }else if(type==='ry-reset'){closeTools();if(s.finished)clearAll();else demoProfile=initData(true);render()}
});
function bankChoice(){
 const banks=new Map(Object.values(cards).filter(c=>c.bankSlug&&c.active!==false).map(c=>[c.bankSlug,c.bank]));
 pop('البنوك اللي تفضّلها',`<p>نقصر الاقتراحات على البنوك اللي تختارها. اتركها بدون تحديد للمقارنة بين الجميع.</p><div class="bank-list">
 ${[...banks].map(([id,label])=>btn('bank:'+id,tick+esc(label),'checkline',`aria-pressed="${(s.banks||[]).includes(id)}"`)).join('')}</div>
 ${btn('bankdone','تم')}`);
}
let reading=0,readResult=null;
async function loadFile(file){
 const which=++reading;
 pop('قراءة كشف الحساب','<p>نصنّف مشترياتك على جهازك…</p>');
 try{
  const module=await import('./toolkit/reader.js');
  const got=await module.readSpending(file,subscriptions(s));
  if(which!==reading||view!=='spend'||!sheet.open)return;
  readResult=got;
  pop('راجع الأرقام',`<p>${got.count} عملية شراء خلال ${got.days} يومًا. بتستبدل المبالغ الحالية بمتوسط الصرف الشهري.</p>
   <div class="read-rows">${got.spending.map((x,i)=>x?`<div class="spread rateRow"><span>${cats[i][0]}</span><b>${money(x)}</b></div>`:'').join('')}</div>
   ${got.recurring.length&&s.mode!=='cards'?`<p>اختر الالتزامات اللي تبي تضيفها</p>${got.recurring.map((sub,i)=>`<label class="checkline"><input type="checkbox" name="recurring" value="${i}">${esc(sub.name)} · ${money(sub.amount)}</label>`).join('')}`:''}
   ${btn('readok','استخدم هذه المبالغ')}${btn('close','إلغاء','center link')}`);
 }catch(e){if(which===reading&&sheet.open)pop('تعذّرت القراءة',`<p>${esc(/^ما لقينا مشتريات/.test(e.message)?e.message:'راجع صيغة الملف وجرّب مرة ثانية، أو أدخل صرفك يدويًا.')}</p>${btn('close','رجوع')}`)}
}
function applyRead(){
 if(!readResult)return;
 s.spending=readResult.spending;
 for(const item of sheet.querySelectorAll('[name=recurring]:checked')){
  const row=readResult.recurring[Number(item.value)];
  if(row)saveItem(s,{...row,id:'s'+Date.now()+'x'+item.value,status:'active',picked_kind:'other'});
 }
 readResult=null;sheet.close();renderInPlace();toast('تحدّثت مبالغ الصرف');
}


function tabBar(){
 const p=profile();
 const items=[['home','home'],...(p.mode==='plans'?[]:[['wallet','card']]),['bills','sim'],['calendar','calendar'],['tasks','list']];
 return `<nav class="dock" aria-label="القائمة الرئيسية"><div>${items.map(([key,ic])=>btn('tab:'+key,icon(ic,23)+paneNames[key],'tab',view===key?'aria-current="page"':'')).join('')}</div></nav>`
}
function dashboard(){
 const p=profile(),info=summary(p),guest=!s.finished;
 return `<div class="phone"><div class="appbar">
 ${brand()}<div class="grow"></div><span class="planstate">${guest?'وضع التجربة':p.userName?'هلا '+esc(p.userName):s.paid?'ريال+ الكامل':'خطّة مجانية'}</span>${btn('alltools',icon('tools',19),'round','aria-label="كل أدوات ريال+"')}${btn('account',icon('person',20),'round','aria-label="حسابي والإعدادات"')}
 </div><main class="viewport">${view==='home'?overview(p,info):view==='wallet'?myWallet(p):view==='bills'?billsPage(p,info):view==='calendar'?monthPage(p):myTasks(p,info)}</main>
 ${guest&&view!=='home'?`<div class="mini-start">${btn('start','خصّص تجربتك مجانًا','primary')}</div>`:''}
 ${tabBar()}</div>`;
}
function overview(p,info){
 const guest=!s.finished,{list,total}=info,amount=total*(year?12:1)/100;
 const next=list.find(r=>!applied(p,r.key));
 return `<div class="dashgrid"><div class="primarycol">
 ${guest?`<section class="hero-app open-hero">
 <div class="artwindow">${heroArt()}</div>
 <div class="lead"><h1>كم تقدر <span class="gradient">توفّر؟</span></h1>
 <p>اعرف أنسب بطاقة وباقة لصرفك.</p></div>
 <div class="hero-actions">${btn('start','احسب توفيري مجانًا')}${btn('demo',icon('spark',18)+'جرّب بأرقام جاهزة','demobtn')}</div>
 </section>`:`<section class="hero-app balance">
 <img class="orb" src="coin.svg" alt=""><div class="balanceLabel">توفير الخطة المتوقّع</div>
 <div class="balnum"><bdi>${fmt(amount)}</bdi> <span>ريال</span></div>
 <div class="smSwitch">${['شهري','سنوي'].map((n,i)=>btn('period:'+i,n,'',`aria-pressed="${Number(year)===i}"`)).join('')}</div>
 ${btn('net',icon('help',16)+'كيف حسبناها؟','formula')}
 </section>`}
 ${guest?'':trackPanel(p,info)+calendarLink(p)}
 </div><div class="secondcol">
 ${p.mode!=='plans'?quickArea():''}
 <div class="sectiontitle"><h2>${guest?'اكتشف ريال+':next?'خطوتك الجاية':'خطّتك'}</h2>${guest?'':btn('tab:tasks','كل الخطوات','sectionlink')}</div>
 ${guest?`<div class="guestLinks">${btn('tab:wallet',`<span class="stacked">${mini(sampleCards[0])}${mini(sampleCards[1])}</span><b>بطاقاتي</b><small>قارن العوائد</small>`,'samplelink') }${btn('tab:bills',`<span class="simcard">${icon('sim',28)}</span><b>باقاتي</b><small>قارن الأسعار</small>`,'samplelink')}</div>`
 :next?actionRow(next):`<div class="panel empty">${icon('done')}${list.length?'طبّقت كل خطواتك. عدّل أرقامك إذا تغيّر صرفك.':'ما لقينا فرصة أوفر ضمن خياراتك الحالية.'}</div>`}
 ${guest?calendarLink(p):''}
 ${btn('alltools',icon('tools',18)+'كل أدوات ريال+','center editlink')}
 ${guest?`<div class="guestnote">${icon('shield',16)} بيانات ريال+ · بدون ربط بنكي أو خصم</div>`:btn('change',icon('tune',18)+'تعديل أرقامي','center editlink')}
 </div></div>`;
}
function quickArea(){
 return `<div class="sectiontitle"><h2>وين أدفع؟</h2><small>${s.finished?'من بطاقاتي':'جرّب بمثال'}</small></div>
 <div class="categories">${cats.slice(0,4).map(([label,ic],k)=>btn('quick:'+k,`<span>${icon(ic,25)}</span>${catShort[k]}`,`category k${k}`)).join('')}</div>`
}
function quoteText(){
 const x=num(calcAmount),p=profile(),ids=heldIDs(p);
 if(!x)return '<p>اكتب مبلغًا صحيحًا أكبر من صفر.</p>';
 const rows=instant(amounts(p),ids,calcKind,x);
 if(!rows.length)return '<p>ما عندك بطاقة نقدر نحسب عائدها بالريال. عدّل بطاقاتك أو راجع مزاياها لدى البنك.</p>';
 const best=rows[0],tie=rows.filter(r=>r.gain===best.gain);
 return `<div class="qanswer">${mini(best.id)}<div class="grow"><strong>${esc(cards[best.id].name)}</strong>
 <small>${!best.gain?'ما ظهر عائد لهذه الفئة':`<bdi>${fmt(best.rate)}%</bdi> استرداد تقديري${tie.length>1?' · عائد متساوٍ':''}`}</small></div><b>${money(best.gain,'ر.س')}</b></div>
 ${rows.slice(1).map(q=>`<div class="spread compare"><span>${esc(cards[q.id].name)}</span><b>${money(q.gain)}</b></div>`).join('')}
 <div class="qcondition">${best.note} يعتمد المعدل على توزيع صرفك الشهري. ${rows.length<ids.length?'استبعدنا البطاقات بلا عائد محدد بالريال.':''}</div>`;
}
function showCalc(){
 pop('وين أدفع؟',`<div class="cashier"><small>${s.finished?'من بطاقاتك الحالية فقط':'مثال ببطاقات من دليل ريال+'}</small>
 <div class="pills">${cats.map(([name,ic],i)=>btn('kind:'+i,icon(ic,17)+(catShort[i]||name),'pill',`aria-pressed="${i===calcKind}"`)).join('')}</div>
 <div class="entry"><span>قيمة الفاتورة</span>${amountInput('amount',calcAmount,'300','قيمة الفاتورة')}</div>
 <div id="quote" aria-live="polite">${quoteText()}</div></div>${s.finished?btn('close','تم'):btn('start','جرّب مع بطاقاتك')}`)
}
function sourceLink(item){
 return `<div class="src">${item?.readOn?`<span>تاريخ الدليل <bdi>${esc(item.readOn)}</bdi></span>`:''}${/^https:\/\//.test(item?.source)?`<a href="${esc(item.source)}" target="_blank" rel="noopener noreferrer">المصدر الرسمي</a>`:''}</div>`
}
const ccCount=Object.keys(cards).length;
const fee=c=>c.fee===null?'الرسوم غير محدّدة':c.fee?`رسوم سنوية ${money(c.fee)}`:'بدون رسوم سنوية';
const cardLabel=c=>`<strong>${esc(c.name)}</strong><small>${esc(c.detail)} · ${fee(c)}</small>`;
function displayCard(c,rows=[]){
 return `<div class="issuer"><div class="row">${mini(c.id)}<div class="grow">${cardLabel(c)}</div></div>
 ${rows.filter(r=>r.id===c.id).map(r=>`<div class="spread rateRow"><span>${cats[r.k][0]} · <bdi>${fmt(r.rate)}%</bdi><small>صرف ${money(r.amount)}${r.amount*r.rate/100 > r.gain+.005?' · بعد السقف':''}</small></span><b>${money(r.gain)}</b></div>`).join('')}
 ${c.terms?`<p class="term">${esc(c.terms)}</p>`:''}${sourceLink(c)}</div>`
}

function actionRow(r){
 const on=s.finished&&applied(s,r.key);
 return btn('step:'+r.key,`${rowPic(r)}<span class="grow"><strong>${on&&r.card?'محفظتك المحدّثة':rowTitle(r)}</strong><small>${on?'تم التطبيق':rowSub(r)}</small></span><b class="gain">${money(monthValue(r),'ر.س')}<small>بالشهر</small></b>${icon(on?'done':'left',17)}`,'row job'+(on?' checked':''));
}
function trackPanel(p,{list,total}){
 const marked=list.filter(r=>applied(p,r.key));
 const done=marked.reduce((n,r)=>n+r.diff,0);
 if(!list.length)return '';
 return `<div class="trackbox"><div class="spread"><strong>تقدّمك</strong><span>${marked.length} من ${list.length}</span></div><progress value="${marked.length}" max="${list.length}"></progress>
 <small>العائد المتوقّع من خطواتك المطبّقة <b>${money(done/100)} شهريًا</b></small></div>`;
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
 const done=s.applied.includes(key);
 pop(r.card?(done?'توزيع بطاقاتك الحالي':'توزيع بطاقاتك المقترح'):r.category,`<div class="spread stepVal">${rowPic(r)}<b>${money(yearValue(r))} بالسنة</b></div>
 ${r.card?`<strong>${done?'بطاقاتك المستخدمة الآن':r.has?'من البطاقات اللي معك':'يتطلب تغيير محفظتك'}</strong>
 <p>${reason(r)}</p>${feeDetail(r.wallet)}${r.wallet.best.map(id=>displayCard(cards[id],r.wallet.bestRows)).join('')}
 <p class="term">العائد حسب تصنيف التاجر والسقوف. نحسب فرق الرسوم على افتراض الاستغناء عن أي بطاقة مستبعدة. تأكد من الأهلية والرسوم عند البنك.</p>`:
 `<h3>${esc(r.candidate.name)}</h3><p>${reason(r)}</p><p>${esc(r.note)}</p>${sourceLink(r.candidate)}`}
 ${s.finished&&!done?`<p class="update-info">${r.card?'عند التأكيد نستخدم البطاقات أعلاه في «بطاقاتي» و«وين أدفع؟». تقدر ترجع لمحفظتك السابقة.':'عند التأكيد تصير هذه باقتك الحالية في «باقاتي». تقدر تتراجع عن التغيير.'}</p>`:''}
 ${s.finished?btn('mark:'+key,done?'تراجع عن تطبيق الخطوة':r.card&&!r.has?'طبّقت تغيير البطاقات':'طبّقت هالخطوة'):btn('start','خصّص خطتك مجانًا')}
 <small class="safe">التغيير داخل ريال+ فقط. ما يصدر بطاقة ولا يلغيها ولا يغيّر اشتراكك عند الشركة.</small>`)
}
function paneHead(text){return `<div class="sectiontitle pagetitle"><h1>${text}</h1>${s.finished?btn('change',icon('edit',16)+'تعديل','sectionlink'):'<small>بيانات مثال</small>'}</div>`}
function myWallet(p){
 const ids=heldIDs(p),ad=summary(p).wallet;
 const done=p.applied.includes('wallet'),rows=done?ad.bestRows:ad.currentRows;
 const prev=heldIDs(originalProfile(p)).filter(id=>!ids.includes(id));
 if(!ids.includes(selectedCard))selectedCard=ids[0];
 const c=cards[selectedCard];
 if(!c)return paneHead('بطاقاتي')+'<p>ما أضفت بطاقة بعد. تقدر تضيف بطاقاتك وتشوف المقارنة.</p>'+btn(s.finished?'change':'start','اختيار البطاقات','alt center')+btn('tab:tasks','شوف خطتي','link center')+btn('tools:cards','مستشار البطاقات','alt center');
 return `${paneHead('بطاقاتي')}
 ${btn('tools:cards',icon('tune',17)+'مستشار البطاقات · البنوك والبدائل','alt center open-advisor')}
 ${done?`<div class="live-note">${icon('done',18)}<span>محفظتك المحدّثة مستخدمة في «وين أدفع؟»</span>${btn('mark:wallet','تراجع','link')} </div>`:''}
 <div class="real-art">${picture(c,true)}</div><h2 class="cc-title">${esc(c.name)}</h2>
 ${ids.length>1?`<div class="pills wallets">${ids.map((id,i)=>btn('choose:'+id,esc(cards[id].name),'pill',`aria-pressed="${id===selectedCard}"`)).join('')}</div>`:''}
 <div class="sectiontitle"><h2>توزيع صرفك الشهري</h2></div>
 <div class="panel">${displayCard(c,rows)}${rows.some(r=>r.id===c.id)?'':'<p class="term">لم يخصّص المحرك أي فئة لهذه البطاقة.</p>'}</div>
 ${ad.warning?`<p class="fine">${ad.warning}</p>`:''}${quickArea()}
 ${ad.gainYear>0?btn('step:wallet',done?'راجع توزيع البطاقات الجديد':'شوف المحفظة المقترحة','alt center'):''}
 ${done&&prev.length?detail('بطاقاتي السابقة',prev.map(id=>`<div class="row">${mini(id)}<div class="grow">${cardLabel(cards[id])}</div></div>`).join('')+'<p class="term">هذه البطاقات خارج حساب المحفظة الجديدة. أضفها من التعديل إذا احتفظت فيها.</p>'):''}`;
}
function myBills(p,info){
 return paneHead('باقاتي')+Object.entries(info.bills).map(([k,r])=>{
 const pl=plans[k],done=p.applied.includes(k),cur=planOf(k,p.plan[k].level),alt=r.conditional;
 if(done)return `<section class="billcard">
 <div class="live-note">${icon('done',18)}<span>باقتك الحالية</span>${btn('mark:'+k,'تراجع','link')}</div>
 <div class="row">${glyph(pl.icon)}<div class="grow"><strong>${esc(cur.name)}</strong><small>${esc(cur.extra)}</small></div></div>
 <div class="spread compare"><span>المتوسط الشهري</span><strong class="gain">${money(num(p.plan[k].amount))}</strong></div>${sourceLink(cur)}
 <div class="spread compare"><span>سابقًا · ${esc(r.current.name)}</span><strong>${money(r.amount)}</strong></div>
 <div class="savings">توفير مقدّر ${money(yearValue(r))} في السنة</div>
 ${btn('step:'+k,'مراجعة التغيير','alt')}</section>`;
 return `<section class="billcard"><div class="row">${glyph(pl.icon)}<div class="grow"><strong>${esc(cur.name)}</strong><small>${esc(cur.extra)}</small></div></div>
 <div class="spread compare"><span>متوسط فاتورتك</span><strong>${money(r.amount)}</strong></div>
 ${sourceLink(cur)}
 ${r.candidate?`<div class="spread compare"><span>${esc(r.candidate.name)}</span><strong class="gain">${money(r.candidate.cost)}</strong></div>
 <div class="savings">${p.applied.includes(k)?'طبّقت الخطوة · ':''}فرق ${money(monthValue(r))} كل شهر</div>
 ${btn('step:'+k,'شوف تفاصيل البديل','alt')}`:`<p>${esc(r.note)}</p>${alt?detail('بديل مشروط خارج الإجمالي',`${esc(alt.candidate.name)} · ${esc(alt.candidate.extra)}<p>${esc(alt.note)}</p>${sourceLink(alt.candidate)}`):''}`}</section>`
 }).join('')+'<p class="fine">الأسعار من دليل ريال+ وقت القراءة. تأكد من التغطية وشروط الانتقال قبل التحويل.</p>';
}

function myTasks(p,info){
 const show=info.list.filter(r=>activeFilter==='all'||applied(p,r.key)===(activeFilter==='done'));
 return `${paneHead('خطتي')}${trackPanel(p,info)}
 ${info.wallet?.warning?`<div class="caution">${esc(info.wallet.warning)}</div>`:''}
 ${s.finished?`<div class="pills">${[['all','الكل'],['pending','المتبقية'],['done','المطبّقة']].map(([k,n])=>btn('filter:'+k,n,'pill',`aria-pressed="${activeFilter===k}"`)).join('')}</div>`:''}
 <div class="taskstack">${show.map(actionRow).join('')||'<p class="empty">ما فيه خطوات هنا حاليًا.</p>'}</div>
 ${btn('net',icon('calc',18)+'تفاصيل الحسبة','center editlink')}`;
}
function showAccount(){
 pop('إعدادات ريال+',`<div class="settings">
 ${s.finished?btn('change',icon('tune')+'تعديل أرقامي وبطاقاتي','setting'):btn('start',icon('tune')+'خصّص التطبيق','setting')}
 ${btn('tools:account',icon('person')+'حسابي وأهداف التوفير','setting')}
 ${btn('alltools',icon('tools')+'كل أدوات ريال+','setting')}
 ${btn('help',icon('help')+'كيف يعمل ريال+؟','setting')}
 ${s.finished?btn('remember',`<span class="switch"><i></i></span>احفظ تجربتي على هذا الجهاز`,'checkline',`aria-pressed="${remember}"`):''}
 ${s.paid?detail('إيصال الدفع التجريبي',`الطلب <bdi>${s.reference}</bdi> · ${s.method==='wallet'?'المحفظة':'البطاقة'} التجريبية · 19 ريالًا مرة واحدة. لم يُخصم أي مبلغ.`):''}
 ${s.finished?btn('reset',icon('reset',18)+'تجربة جديدة ومسح أرقامي','setting'):btn('demo',icon('spark')+'جرّب بأرقام جاهزة','setting')}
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
 if(a.startsWith('cal')||a.startsWith('sub')){
  const {calUI,subUI}=paymentTools(isPane()?profile():s);
  return a.startsWith('cal')?calUI.action(a,id,el):subUI.action(a,id,el);
 }
 if(a==='alltools')allTools();
 else if(a==='tools')launchTools(id);
 else if(a==='choosebanks')bankChoice();
 else if(a==='bank'){s.banks??=[];s.banks=s.banks.includes(id)?s.banks.filter(k=>k!==id):[...s.banks,id];persist();bankChoice()}
 else if(a==='bankdone'){sheet.close();renderInPlace()}
 else if(a==='samplefile')loadFile();
 else if(a==='readok')applyRead();
 else if(a==='tab'){activeFilter='all';go(id,true)}
 else if(a==='quick'){calcKind=Number(id);showCalc()}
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
  const done=s.applied.includes(id);
  if(!toggleStep(s,id))return true;
  activeFilter='all';
  selectedCard=heldIDs(s)[0]||'';
  go(id==='wallet'?'wallet':'bills',true);
  toast(done?'رجّعنا اختيارك السابق':id==='wallet'?'تحدّثت بطاقاتك وحاسبة وين أدفع':'تحدّثت باقتك والفاتورة الشهرية');
 }
 else return false;
 return true;
}

function goal(){
 const opts=[['both','spark','البطاقات والباقات','شوف كل فرص التوفير في مكان واحد'],['cards','card','البطاقات فقط','قارن الكاش باك حسب صرفك'],['plans','mobile','الباقات فقط','راجع فاتورة الجوال وإنترنت البيت']];
 return `${headline('وين ودّك توفّر؟',s.demo?'جهّزنا لك مثالًا. تقدر تعدّل أي رقم أو اختيار.':'اختر اللي يهمك، وبنسألك عن التفاصيل اللي نحتاجها فقط.')}
 <label class="first-name">اسمك الأول <small>اختياري</small><input id="first-name" type="text" maxlength="30" value="${esc(s.userName||'')}" placeholder="وش نسمّيك؟"></label>
 <div class="stack">${opts.map(([id,ic,h,d])=>btn('mode:'+id,`${glyph(ic)}<span class="grow"><strong>${h}</strong><small>${d}</small></span>${tick}`,'option',`aria-pressed="${s.mode===id}"`)).join('')}</div>
 <p class="note">${icon('doc',20)}<span>${editing?(s.paid?'تعديل بياناتك يعيد حساب القسم اللي غيّرته فقط، بدون دفع إضافي.':'بنحدّث معاينة القسم اللي غيّرته. فتح كل الفرص اختياري بـ 19 ريال.'):'جرّب مجانًا. افتح كل أدوات ريال+ بـ 19 ريال، دفعة واحدة.'}</span></p>${foot('التالي')}${editing?btn('cancelEdit','إلغاء التعديل','center link'):''}`;
}
function spending(){
 return `${headline('كم تصرف بالشهر؟','اكتب تقديرك بالريال واترك الباقي فاضي. احسب كل عملية مرة واحدة.')}
 <details class="statement"><summary>${icon('doc',19)} اقرأ كشف الحساب على جهازي ${icon('down',17)}</summary><p>اختياري · PDF أو Excel أو CSV. نقرأ الملف في المتصفح ونحتفظ بالمبالغ اللي تعتمدها فقط.</p>
 <label class="alt center file-label">اختر ملفًا<input type="file" accept=".pdf,.xlsx,.csv" id="statement-file"></label>
 ${btn('samplefile','جرّب كشفًا توضيحيًا','link center')}</details>
 <div class="spendgrid">${cats.map(([name,ic],i)=>`<div class="entry"><span>${icon(ic,18)}${name}</span>${amountInput('spend'+i,s.spending[i],'0',name)}</div>`).join('')}</div>
 <div class="total spread"><span>مجموعك الشهري</span><strong id="spendsum">${spendSum()}</strong></div>
 ${s.demo?'':btn('fillSpend','استخدم مبالغ تجريبية','link center')}${foot('التالي','next','ما نحتاج كشف حسابك')}`;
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
function wallet(){
 const held=heldIDs(s);
 return `${headline('وش البطاقات اللي معك؟',`اختر من دليل فيه ${ccCount} بطاقة. نقدر نقارن العوائد اللي لها قيمة معروفة بالريال. ما نطلب رقم البطاقة.`)}
 <div class="stack">${held.map(id=>`<div class="panel row">${mini(id)}<div class="grow">${cardLabel(cards[id])}</div>${btn('drop:'+id,icon('close',18),'round',`aria-label="إزالة ${esc(cards[id].name)}"`)}</div>`).join('')}</div>
 ${btn('pick',icon('plus',21)+(held.length?'أضف بطاقة ثانية':'ابحث عن بطاقتك'),'alt center')}
 ${held.some(id=>!cards[id].known)?'<p class="caution">بعض البطاقات عائدها أو رسومها غير معروفة، ما بنحسب فرق تبديلها.</p>':''}
 ${!held.length?btn('nocard',`${tick}ما عندي بطاقة بعائد`,'checkline',`aria-pressed="${s.current==='none'}"`):''}
 <h3 class="section">تفضيلاتك</h3>
 ${btn('choosebanks',icon('tune',18)+((s.banks||[]).length?'البنوك المفضّلة · '+s.banks.length:'اختر البنوك المفضّلة'),'setting')}
${[['free','بدون رسوم سنوية'],['one','بطاقة وحدة تكفيني'],...(held.length?[['onlyOwn','استخدم بطاقاتي فقط']]:[])].map(([k,label])=>btn('flag:'+k,`<span class="switch"><i></i></span>${label}`,'checkline',`aria-pressed="${s[k]}"`)).join('')}
 ${foot(s.mode==='both'?'التالي':editing?'حفظ التعديلات':'احسب توفيري','next','التوصيات حسب بيانات البنوك المحفوظة في دليل ريال+')}`;
}
function planChoice(){
 return `${headline('وش باقتك الحالية؟','نعرض متوسط تكلفة الشهر، حتى لو تتجدّد الباقة كل ٢٨ أو ٣٠ يوم. إذا عدّلت المبلغ، أدخل المتوسط الشهري.')}
 <div class="stack">${Object.entries(plans).map(([k,p])=>{
 const v=s.plan[k],current=planOf(k,v.level);
 return `<div class="panel plan">${btn('plan:'+k,`${glyph(p.icon)}<strong class="grow">${p.name}</strong><span class="switch"><i></i></span>`,'planbtn',`aria-pressed="${v.on}"`)}
 ${v.on?`<div class="plancontent"><div class="selectwrap">
 <select id="select-${k}" aria-label="اختر ${p.name}" data-package="${k}">
 <option value="">اختر من ${p.levels.length} باقة</option>
 ${p.levels.map(l=>`<option value="${esc(l.id)}" ${l.id===v.level?'selected':''}>${esc(l.name)} · ${fmt(l.cost)} ريال</option>`).join('')}</select>${icon('down',16)}</div>
 ${current?`<strong>${esc(current.extra)}</strong><small>سعر الدليل ${esc(current.period)}</small>
 ${current.conditions?`<small>${esc(current.conditions)}</small>`:''}
 <div class="entry"><span>المتوسط الشهري</span>${amountInput('plan'+k,v.amount,'0',p.name)}</div><label class="due-label">تاريخ الدفعة القادمة · اختياري<input type="date" data-due="${k}" value="${esc(v.day||'')}"></label>${sourceLink(current)}`:''}</div>`:''}</div>`
 }).join('')}</div>
 <div class="more-lines"><h2>التزامات ثانية</h2>
 ${(s.extras||[]).map(sub=>btn('subedit:'+sub.id,`${mark(sub)}<span class="grow">${esc(sub.name)}</span>${money(sub.amount)}`,'row wallet-row')).join('')}
 ${btn('subadd',icon('plus',18)+'أضف اشتراك أو التزام','alt center')}</div>
 ${s.mode==='both'?btn('skip','تخطَّ باقات الجوال والإنترنت','link center'):''}
 ${foot(editing?'حفظ التعديلات':'احسب توفيري مجانًا')}`;
}
function reason(r){
 if(r.extra)return `بدل ${esc(r.category)}، قارن ${esc(r.replacement)}. فرق السنة ${money(r.year)}.`;
 if(!r.card)return `${esc(r.current.name)} تكلّفك ${money(r.amount)} بالشهر. ${esc(r.candidate.name)} تقدم ${esc(r.candidate.extra)} بمتوسط ${money(r.candidate.cost)}. الفرق ${money(monthValue(r))} شهريًا.`;
 const w=r.wallet;
 return `صافي العائد السنوي بعد الرسوم يتغيّر من ${money(w.nowAnnual)} إلى ${money(w.nextAnnual)}. الفرق ${money(w.gainYear)} بالسنة.`;
}
const rowTitle=r=>r.extra?esc(r.replacement):r.card?(r.has?'رتّب بطاقاتك الحالية':'محفظتك المقترحة'):esc(r.candidate.name);
const rowPic=r=>r.card?mini(r.wallet.best[0]):glyph(r.icon);
const rowSub=r=>r.extra?esc(r.category):r.card?(r.wallet.best.length===1?'بطاقة واحدة':'بطاقتان')+' · بعد الرسوم المنشورة':`${money(r.candidate.cost)} بدل ${money(r.amount)}`;
function preview(){
 const {list,total,free,rest,remaining,bill,wallet,bills}=summary(s);
 const warnings=[wallet?.warning,...Object.values(bills).filter(b=>!b.candidate).map(b=>b.note)].filter(Boolean);
 const warn=warnings.length?`<div class="caution">${warnings.map(esc).join(' ')}</div>`:'';
 const kicker=wallet&&!wallet.warning?`<div class="fine">عدد البطاقات المؤهلة للمقارنة حسب تفضيلاتك · ${wallet.eligibleCount}</div>`:'';
 if(!list.length||!bill)return `<div class="spot">${glyph('shield')}<h1>${list.length?'افتح خطتك مجانًا':'ما لقينا فرق يستاهل تدفع عليه'}</h1><p>${list.length?`التوفير الإضافي في السنة ${money(remaining*12/100)}، أقل من سعر الفتح أو يساويه.`:'حسب الأرقام والشروط المتاحة، تقدر تستكشف أدواتك مجانًا.'}</p>${kicker}${warn}</div>${foot('افتح خطتي مجانًا','free')}${btn('review','عدّل الأرقام','link center')}`;
 return `<div class="estimate"><h1>فرصتك السنوية التقديرية</h1><div class="metric"><bdi>${fmt(total*12/100)}</bdi> <span>ريال</span></div>
 <p>${money(total/100)} بالشهر قبل تكلفة الفتح</p>${btn('review',icon('edit',16)+' تعديل اختياراتي','link')}</div>
 ${free?`<div class="panel sample"><div class="spread"><span class="em">${icon('spark',18)}توصية لك</span><span class="tag">مجانًا</span></div>
 <div class="row">${rowPic(free)}<div class="grow"><strong>${free.card?free.wallet.best.map(id=>esc(cards[id].name)).join(' و'):rowTitle(free)}</strong><small>${rowSub(free)}</small></div></div>
 <div class="spread diff"><span>${money(monthValue(free))} بالشهر</span><b>${money(yearValue(free))} بالسنة</b></div>${detail('كيف حسبناها؟',reason(free)+(free.card?free.wallet.best.map(id=>displayCard(cards[id],free.wallet.bestRows)).join(''):(free.extra?'':sourceLink(free.candidate))))}</div>`:
 `<div class="panel sample"><div class="em">${icon('spark')}كيف حسبناها؟</div><p>${list[0].card||list[0].extra?reason(list[0]):`لقينا باقة بمتوسط ${money(list[0].candidate.cost)} بدل ${money(list[0].amount)} شهريًا.`}</p></div>`}
 <div class="spread more"><h2>${free?'باقي فرصك':'داخل التطبيق'}</h2>${free?`<b>${money(remaining*12/100)} بالسنة</b>`:''}</div>
 <div class="locked">${rest.map(r=>`<div class="row">${glyph(r.icon)}<div class="grow"><strong>${r.card?(r.has?'توزيع بطاقاتك':'البطاقات المقترحة مع الرسوم'):`بديل ${esc(r.category)}`}</strong><small>${money(monthValue(r))} شهريًا</small></div>${icon('lock',18)}</div>`).join('')}</div>
 ${warn}${kicker}
 <div class="note">${icon('doc',19)}<span>أسماء البدائل ومصادرها وخطواتك${s.mode!=='plans'?' وحاسبة «وين أدفع؟»':''}.</span></div>
 ${detail('وش يبقى لك بعد الـ 19 ريال؟',`صافي أول سنة ${money(total*12/100-price)} بعد تكلفة الفتح.${free?` منه ${money(yearValue(free))} من توصيتك المجانية و${money(remaining*12/100-price)} صافي التوصيات المدفوعة.`:''} نفترض ثبات الصرف والشروط وتطبيق الخطة كاملة. تحقق من السعر والرسوم والأهلية لدى الجهة.`)}
 ${foot('افتح ريال+ بالكامل بـ 19 ريال','checkout','دفعة واحدة · بدون اشتراك · تجربة بدون خصم')}`;
}

function checkout(){
 return `${headline('إتمام الطلب','افتح خطّتك الشخصية وكل أدوات ريال+')}
 <div class="notice">${icon('shield')}<span><strong>محاكاة دفع فقط</strong><small>ما راح نخصم منك أي مبلغ أو نطلب بيانات بطاقتك.</small></span></div>
 <div class="panel invoice"><div class="spread"><span>فتح التطبيق كاملًا</span><span>19 ريال</span></div>
 <div class="spread"><span>التجديد التلقائي</span><span>بدون اشتراك</span></div>
 <div class="spread"><strong>الإجمالي التجريبي</strong><b>19 ريال</b></div></div>
 <h2 class="section">طريقة الدفع التجريبية</h2>
 <div class="stack compact">${[['wallet','المحفظة التجريبية','دفع بضغطة واحدة'],['card','بطاقة تجريبية','•••• 4826']].map(([id,label,sub])=>btn('method:'+id,`${glyph(id)}<span class="grow"><strong>${label}</strong><small><bdi>${sub}</bdi></small></span>${tick}`,'option',`aria-pressed="${s.method===id}"`)).join('')}</div>
 ${foot(icon('lock',19)+'تأكيد الدفع التجريبي · 19 ريال','pay','الدفع محاكاة فقط، بدون تجديد أو اشتراك')}
 ${btn('back','إلغاء والعودة للنتيجة','link center')}`;
}
function waitPage(isPay){
 return `<div class="spot" role="status"><div class="loader"><img src="coin.svg" alt=""></div><h1>${isPay?'جارٍ تأكيد الدفع التجريبي':'نحسبها على أرقامك'}</h1><p>${isPay?'لا يوجد خصم حقيقي.':'نقارن خياراتك ونرتّبها من الأكبر توفيرًا.'}</p></div>`;
}
function success(){
 return `<div class="spot"><div class="done">${icon('done',44)}</div><h1>تمّ الدفع التجريبي</h1><p>فتحت كل أدوات ريال+. ما انخصم منك أي مبلغ.</p></div>
 <div class="panel receipt"><div class="spread"><span>رقم الطلب التجريبي</span><bdi>${s.reference}</bdi></div><div class="spread"><span>طريقة الدفع</span><span>${s.method==='wallet'?'المحفظة':'البطاقة'} التجريبية</span></div><div class="spread"><strong>قيمة الفتح</strong><b>19 ريال</b></div></div>${foot('ادخل التطبيق','open','تقدر تحفظ تجربتك على الجهاز من الإعدادات')}`;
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
 resetCalendar();demoProfile=initData(true);
 try{for(const k of Object.keys(sessionStorage))if(k.startsWith('rp5mobile.'))sessionStorage.removeItem(k)}catch{}
 remember=false;editing=null;year=false;activeFilter='all';selectedCard='';try{localStorage.removeItem(storageKey)}catch{}
 s=initData(false);calcAmount='300';calcKind=1;go('home',true);
}
function back(){
 if(editing){if(view==='goal'){s=editing;editing=null;go('home',true)}else{go(steps()[steps().indexOf(view)-1]||'goal',true)}return}
 if(s.finished){go('home',true);return}
 if(view==='paying'){go('checkout',true);return}
 if(view==='checkout'){go('preview',true);return}
 if(view==='preview'||view==='loading'){go(steps().at(-1),true);return}
 const idx=steps().indexOf(view);go(idx<=0?'home':steps()[idx-1],true)
}
function finishForm(){
 if(editing){s=finishEdit(s,editing);editing=null;activeFilter="all";selectedCard='';if(!s.paid&&summary(s).bill){s.finished=false;remember=false;try{localStorage.removeItem(storageKey)}catch{};go('preview',true);return}go('home',true);toast('تم تحديث أرقامك وخطّتك');return}
 go('loading');timer=setTimeout(()=>go('preview',true),1050)
}
function next(){
 if(view==='spend'){
  const k=s.spending.findIndex(x=>!Number.isFinite(num(x)));
  if(k>=0)return error('راجع المبلغ. مثال صحيح ١٥٠٠ أو 1500.50','spend'+k);
  if(!s.spending.some(v=>num(v)>0))return error('اكتب مبلغًا في فئة واحدة على الأقل.','spend0');
 }
 if(view==='cards'&&!s.current)return error('اختر بطاقتك أو «ما عندي بطاقة بعائد».');
 if(view==='plans'){
  const active=Object.keys(plans).filter(k=>s.plan[k].on);
  if(!active.length){if(s.mode==='both'||s.extras?.length)return finishForm();return error('اختر خدمة واحدة على الأقل أو ارجع لتعديل هدفك.')}
  const missing=active.find(k=>!planOf(k,s.plan[k].level));
  if(missing)return error('اختر الباقة الحالية من القائمة.','select-'+missing);
  const bad=active.find(k=>!(num(s.plan[k].amount)>0));
  if(bad)return error('اكتب الفاتورة الشهرية بمبلغ صحيح مثل ١٤٩٫٥٠.','plan'+bad);
 }
 const path=steps(),i=path.indexOf(view);
 if(i===path.length-1)finishForm();else go(path[i+1])
}
function renderInPlace(){
 const y=window.scrollY;render();document.querySelector('.page')?.classList.add('no-motion');window.scrollTo(0,y);persist();
}
function act(action,el){
 const [a,id,idx]=action.split(':');
 if(hubAction(a,id,el))return;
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
 if(a==='flag'&&['one','free','onlyOwn'].includes(id)){s[id]=!s[id];return renderInPlace()}
 if(['details','help','reset'].includes(a))return modal(a);
 if(a==='close')return sheet.close();
 if(a==='confirm-reset')return clearAll();
 if(a==='back')return back();
 if(a==='start'||a==='demo'){
  resetCalendar();s=initData(a==='demo');editing=null;selectedCard='';calcAmount='300';calcKind=1;return go('goal');
 }
 if(a==='next')return next();
 if(a==='skip'){for(const p of Object.values(s.plan))p.on=false;return finishForm()}
 if(a==='review')return go('goal');
 if(a==='checkout'&&view==='preview')return go('checkout');
 if(a==='pay'&&view==='checkout'){
  go('paying');timer=setTimeout(()=>{
   s.paid=true;s.finished=true;s.reference='RP-'+String(Date.now()).slice(-6);
   go('success',true)
  },1250);return
 }
 if(a==='free'&&view==='preview'){s.finished=true;return go('home',true)}
 if(a==='open'&&s.finished)return go('home',true);
 if(a==='kind'){
  calcKind=Number(id);el.parentNode.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));
  document.getElementById('quote').innerHTML=quoteText();persist();return
 }
 if(a==='mode'){s.mode=id;if(id==='plans'&&!s.plan.home.on&&!s.plan.mobile.on)s.plan.mobile.on=true;}
 if(a==='fillSpend')s.spending=[...sampleSpend];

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
 if(id==='first-name'){s.userName=value;persist();return}
 if(id==='find'){const matches=document.getElementById('matches');matches.innerHTML=matched(value);matches.scrollTop=0;return}
 const err=document.getElementById('error');if(err)err.hidden=true;
 e.target.removeAttribute('aria-invalid');
 if(id.startsWith('spend')){s.spending[Number(id.slice(5))]=value;document.getElementById('spendsum').innerHTML=spendSum()}
 if(id.startsWith('plan'))s.plan[id.slice(4)].amount=value;
 if(id==='amount'){calcAmount=value;document.getElementById('quote').innerHTML=quoteText()}
 persist();
});
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||e.target.tagName!=='INPUT')return;
 e.preventDefault();const fields=Array.from(document.querySelectorAll('input')),k=fields.indexOf(e.target);
 if(k<fields.length-1)fields[k+1].focus();else e.target.blur();
});
window.addEventListener('popstate',()=>{
 if(originalFrame){closeTools();return}
 if(sheet.open){sheet.close();return}
 if(isPane()){if(view!=='home')go('home',true);return}
 if(editing){back();return}
 if(s.finished){go('home',true);return}
 back();
});
try{
 const saved=JSON.parse(sessionStorage.getItem(storageKey));
 const disk=JSON.parse(localStorage.getItem(storageKey));
 if(restoreProfile(saved?.s)){s=saved.s;view=saved.view;calcKind=saved.calcKind;calcAmount=saved.calcAmount;editing=restoreProfile(saved.editing);if(editing)s=editDraft(s);remember=!!disk&&saved.remember;
  if(view==='paying')view='checkout';if(view==='loading')view='preview';
 }else if(disk?.finished&&restoreProfile(disk)){s=disk;remember=true;view='home'}
}catch{}
if(new URLSearchParams(location.search).get('tab')==='calendar'&&!editing&&isPane())view='calendar';
go(view,true);
})();
