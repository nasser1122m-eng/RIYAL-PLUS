// Calendar and upcoming payments use the project's original recurrence and ICS engines.
import {daysBetween,monthGrid,nextPayDate,parts,payDatesIn,shiftMonth,isoOf,daysIn} from './engines/pay-days.js';
import {REMIND_DAYS,paysIcs} from './engines/pay-ics.js';
import {cycleName} from './engines/cycle.js';

const names=['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];
const localDay=(at=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Riyadh'}).format(at);
const pretty=(iso,opts)=>new Date(iso+'T00:00:00Z').toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{timeZone:'UTC',...opts});
const monthName=({year,month})=>pretty(isoOf(year,month,1),{month:'long'});
const dayTitle=(iso,today)=>{
 const n=daysBetween(today,iso);
 const label=n===0?'اليوم':n===1?'بكرة':pretty(iso,{weekday:'long'});
 return label+'، '+pretty(iso,{day:'numeric',month:'long',...(iso.slice(0,4)!==today.slice(0,4)?{year:'numeric'}:{})});
};
const interval=s=>[28,30].includes(Number(s.every_days))?Number(s.every_days):0;
const cycleText=s=>interval(s)?'كل '+interval(s)+' يوم':cycleName(s);
const hr=v=>Math.round(Number(v||0)*100);
const sum=list=>list.reduce((n,s)=>n+hr(s.amount),0)/100;
const addDays=(iso,days)=>new Date(Date.parse(iso+'T00:00:00Z')+86400000*days).toISOString().slice(0,10);
const plain=v=>String(v||'').split('T')[0].slice(0,10);

export function monthPayments(sub,year,month){
 const step=interval(sub),anchor=plain(sub.next_renewal);
 if(!parts(anchor))return [];
 if(!step)return payDatesIn(sub,year,month);
 // Day-based renewals must drift across the month rather than repeat on the same day.
 const first=isoOf(year,month,1),offset=((daysBetween(first,anchor)%step)+step)%step;
 const rows=[];
 for(let n=offset+1;n<=daysIn(year,month);n+=step)rows.push(isoOf(year,month,n));
 return rows;
}
export function nextPayment(sub,today=localDay()){
 if(!interval(sub))return nextPayDate(sub,today);
 const anchor=plain(sub.next_renewal),step=interval(sub);
 if(!parts(anchor))return null;
 return addDays(today,((daysBetween(today,anchor)%step)+step)%step);
}

export function calendarData(subs,today=localDay(),view=parts(today),sort='date'){
 const now=parts(today),current=now.year===view.year&&now.month===view.month;
 const undated=[],byDay=new Map(),dated=[];
 for(const sub of subs){
  if(!parts(sub.next_renewal)){undated.push(sub);continue}
  dated.push(sub);
  for(const iso of monthPayments(sub,view.year,view.month)){
   if(!byDay.has(iso))byDay.set(iso,[]);
   byDay.get(iso).push(sub);
  }
 }
 for(const items of byDay.values())items.sort((a,b)=>hr(b.amount)-hr(a.amount));
 const rows=[...byDay].flatMap(([date,items])=>items.map(sub=>({sub,date})));
 const unpaid=current?rows.filter(row=>row.date>=today):rows;
 // Show one next payment per commitment in the current month, as on the original.
 // Totals include all occurrences, including weekly payments falling more than once.
 const coming=current?dated.map(sub=>({sub,date:nextPayment(sub,today)})).filter(r=>r.date&&daysBetween(today,r.date)<=31):rows;
 coming.sort((a,b)=>{
  const amount=hr(b.sub.amount)-hr(a.sub.amount),date=a.date.localeCompare(b.date);
  return sort==='amount'?amount||date:date||amount;
 });
 return {cells:monthGrid(view.year,view.month),current,byDay,dated,undated,coming,
  total:sum(rows.map(r=>r.sub)),left:sum(unpaid.map(r=>r.sub)),count:unpaid.length};
}

// Make one local file with both reminder alarms, and retain exact 28/30-day cycles.
export function reminderFile(subs,today=localDay()){
 const events=[];
 for(const [i,sub] of subs.entries()){
  const next=nextPayment(sub,today);
  if(!next)continue;
  const id=String(sub.id??i).replace(/[^a-zA-Z0-9_-]/g,'_');
  const every=interval(sub);
  const original=paysIcs([{...sub,id,name:String(sub.name||'التزام').replace(/[\r\n]/g,' '),next_renewal:every?next:sub.next_renewal}],today);
  let event=original?.match(/BEGIN:VEVENT\r\n[\s\S]*?\r\nEND:VEVENT/)?.[0];
  if(!event)continue;
  if(every)event=event.replace(/RRULE:[^\r\n]+/,'RRULE:FREQ=DAILY;INTERVAL='+every);
  if(sub.cycle==='yearly'&&plain(sub.next_renewal).endsWith('-02-29')){
   event=event.replace(/RRULE:[^\r\n]+/,'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1');
  }
  events.push(event);
 }
 if(!events.length)return null;
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Riyal+//Pay days//AR','CALSCALE:GREGORIAN','METHOD:PUBLISH',...events,'END:VCALENDAR',''].join('\r\n');
}

let at=null,sorting='date',selected=null;
export function resetCalendar(){at=null;selected=null;sorting='date'}
const bell='<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4M4 3 2 6M20 3l2 3"/></svg>';
export function calendarUI({subs,cardDues=[],btn,icon,esc,money,pop,toast,refresh,edit,add,setDay,mark,open,today=localDay()}){
 const view=at||parts(today);
 const data=calendarData(subs,today,view,sorting);
 const {cells,current,byDay,dated,undated,coming,total,left,count}=data;
 const month=monthName(view);
 const creditDays=cardDues.map(x=>({...x,when:monthPayments(x,view.year,view.month)[0]}));
 const creditRow=x=>btn('wldetail:'+x.cardId,icon('card',21)+'<span class="cal-copy"><strong>'+esc(x.name)+'</strong><small>'+dayTitle(x.when,today)+'</small></span><span class="cal-amt">'+(x.when===x.date&&x.amount?money(x.amount):'الموعد')+'</span>','cal-payment');
 const badge=s=>{
  if(s.cardId)return icon('card',18);
  if(mark){const html=mark(s);if(html)return html}
  const name=String(s.name||'');
  const kind=/جوال|مفوتر|سوا|شريحة/.test(name)?'mobile':/ألياف|نت|انترنت|إنترنت/.test(name)?'wifi':'doc';
  return icon(kind,18);
 };
 const row=(s,date,assign=false)=>btn((assign?'calput:':'caledit:')+subs.indexOf(s),
  `<span class="cal-logo">${badge(s)}</span><span class="cal-copy"><strong>${esc(s.name)}</strong><small>${date?dayTitle(date,today):cycleText(s)}</small></span><span class="cal-amt">${money(s.amount)}${assign?'<small>حطّه هنا</small>':''}</span>`,
  'cal-payment',date?`data-date="${date}" data-amount="${Number(s.amount)}"`:'');
 function cell(item){
  if(!item)return '<span aria-hidden="true"></span>';
  const {iso,day}=item,items=[...(byDay.get(iso)||[]),...creditDays.filter(x=>x.when===iso)];
  const isToday=iso===today,passed=iso<today;
  const label=dayTitle(iso,today)+'، '+(items.length?items.map(s=>s.name+(s.cardId?'':' '+s.amount+' ريال')).join('، '):'ما عليه دفعة');
  return btn('calday:'+iso,
   `${items.length?`<span class="cal-symbol">${badge(items[0])}</span>`:''}<span class="cal-num">${day}</span>${items.length>1?`<span class="cal-more" dir="ltr">+${items.length-1}</span>`:''}`,
   'cal-cell'+(isToday?' cal-now':'')+(passed?' cal-old':'')+(items.length?' cal-due':''),
   `aria-label="${esc(label)}" data-iso="${iso}" data-count="${items.length}"${isToday?' aria-current="date"':''}`);
 }
 function render(){
  return `<section class="cal-panel" aria-label="تقويم ${month} ${view.year}">
   <div class="cal-header">
    <h2 aria-live="polite">${month} <bdi>${view.year}</bdi></h2>
    <div class="cal-nav">${current?'':btn('caltoday','اليوم','cal-reset')}
    ${btn('calprev',`<span class="cal-rotate">${icon('left',19)}</span>`,'cal-navbtn','aria-label="الشهر السابق"')}
    ${btn('calnext',icon('left',19),'cal-navbtn','aria-label="الشهر التالي"')}</div>
   </div>
   <div class="cal-grid cal-week" aria-hidden="true">${names.map(n=>`<span>${n}</span>`).join('')}</div>
   <div class="cal-grid">${cells.map(cell).join('')}</div>
   <div class="cal-balance"><span>${current?'باقي هذا الشهر':'إجمالي الدفعات'}<small>${count===0?'لا توجد دفعات':count===1?'دفعة واحدة':count===2?'دفعتان':count<11?count+' دفعات':count+' دفعة'}</small></span><strong>${money(current?left:total)}</strong></div>
   ${undated.length?`<div class="cal-prompt"><strong>${undated.length===1?'التزام بدون تاريخ دفع':'التزامات بدون تاريخ دفع · '+undated.length}</strong><small>اضغط يوم السحب واختر الالتزام عشان يظهر في التقويم.</small></div>`:''}
   ${!subs.length?'<small class="cal-hint">اختر يومًا من التقويم لإضافة أول التزام.</small>':''}
   ${dated.length?`${btn('calics',bell+'ذكّرني قبل كل دفعة','alt cal-save')}
    <small class="cal-hint">افتح الملف وأضفه لتقويم جوالك للتنبيه قبل الموعد بـ${REMIND_DAYS} أيام وفي يوم الدفع.</small>`:''}
   </section>
   ${creditDays.length?'<section class="cal-credit"><h2>مواعيد سداد بطاقاتك</h2><small>منفصلة عن مجموع الالتزامات والتذكيرات. نعرض المستحق المدخل لأقرب موعد فقط.</small>'+creditDays.map(creditRow).join('')+'</section>':''}
   <section class="cal-upcoming"  aria-label="الدفعات القادمة">
    <div class="cal-header"><h2>${current?'الجاي':'دفعات '+month}</h2>${coming.length>1?btn('calsort',(sorting==='date'?'حسب التاريخ':'حسب المبلغ')+icon('down',16),'cal-sort','aria-label="تغيير الترتيب، حاليًا '+(sorting==='date'?'حسب التاريخ':'حسب المبلغ')+'"'):''}</div>
    ${current&&coming.length?'<small>أقرب دفعة لكل التزام خلال ٣١ يومًا</small>':''}
    <div class="cal-list">${coming.map(({sub,date})=>row(sub,date)).join('')||`<small>${dated.length?(current?'ما عليك دفعات خلال ٣١ يومًا.':'ما عليك دفعات هذا الشهر.'):'حدّد تواريخ الدفع عشان تظهر مواعيدك هنا.'}</small>`}</div>
   </section>`;
 }
 function day(iso){
  selected=iso;
  const items=byDay.get(iso)||[],credit=creditDays.filter(x=>x.when===iso);
  pop(dayTitle(iso,today),`<div class="cal-sheet">
   <div class="cal-balance"><span>${items.length?'دفعات هذا اليوم':credit.length?'سداد البطاقات':'ما عليك دفعة هذا اليوم'}</span><strong>${items.length?money(sum(items)):''}</strong></div>
   ${items.map(s=>row(s)).join('')}${credit.map(creditRow).join('')}
   ${items.length?'<small>اضغط على الالتزام لمراجعته أو تعديل يوم الدفع.</small>':''}
   ${undated.length?`<h3>حطّ التزام على هذا اليوم</h3>${undated.map(s=>row(s,null,true)).join('')}`:''}
   ${btn('calnew:'+iso,icon('plus',19)+'أضف التزام لهذا اليوم','alt')}
  </div>`);
 }
 function download(){
  let url;
  try{
   const file=reminderFile(dated,today);
   if(!file)return toast('حدّد موعد دفعة أولًا');
   url=URL.createObjectURL(new Blob([file],{type:'text/calendar;charset=utf-8'}));
   const link=document.createElement('a');
   link.download='riyalplus.ics';link.href=url;
   document.body.appendChild(link);
   link.click();link.remove();
   toast('افتح الملف وأضفه لتقويمك');
  }catch{toast('تعذّر تجهيز ملف التقويم. جرّب مرة ثانية.')}
  finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),60000)}
 }
 function action(a,id,el){
  if(a==='calday')day(id);
  else if(a==='caledit'&&subs[id]){(open||edit)(subs[id].id)}
  else if(a==='calnew')add(id);
  else if(a==='calput'&&subs[id]&&selected){
   el?.closest('dialog')?.close();
   if(setDay)setDay(subs[id].id,selected);
   else{subs[id].next_renewal=selected;refresh()}
  }
  else if(a==='calics')download();
  else if(a==='calsort'){sorting=sorting==='date'?'amount':'date';refresh()}
  else if(['calnext','calprev','caltoday'].includes(a)){
   at=a==='caltoday'?null:shiftMonth(view.year,view.month,a==='calprev'?-1:1);
   refresh();
  }else return false;
  return true;
 }
 return {render,action};
}
