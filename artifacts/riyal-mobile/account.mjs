import {categories} from './card-bridge.mjs';
import {num,cats} from './model.mjs';
import {CUT_CHOICES,capFromCut,cleanPlans,planRows,planSummary,suggestCut} from './engines/plans.js';
import {cleanSaudiMobile} from './engines/phone.js';

const keys=categories.map(([key])=>key);
const title=key=>categories[keys.indexOf(key)]?.[1]||'';
const symbol=key=>cats[keys.indexOf(key)]?.[1]||'doc';
const field=id=>document.getElementById('ac-'+id);
const validPct=n=>Number.isInteger(n)&&n>0&&n<=90;
const errorBox='<small id="ac-error" role="alert" hidden></small>';

export function spendingPlan(p){
 const spend=Object.fromEntries(keys.map((k,i)=>[k,Math.round(num(p.spending?.[i])||0)]));
 const plans=cleanPlans(p.spendPlans,keys);
 const rows=planRows(spend,plans,keys);
 return {spend,plans,rows,totals:planSummary(rows),idea:suggestCut(spend,plans,keys)};
}

export function targetPlan({spend,plans},key,kind,value){
 if(!keys.includes(key))return null;
 const n=num(value);
 if(kind==='cap')return Number.isInteger(n)&&n>0?{kind,cap:n}:null;
 if(kind!=='cut'||!validPct(n))return null;
 const base=plans[key]?.base||spend[key];
 const cap=capFromCut(base,n);
 return cap&&cap<base?{kind,cap,base,pct:n}:null;
}

export function accountUI({p,btn,icon,esc,money,pop,toast,refresh,close}){
 const data=spendingPlan(p);
 const {spend,plans,rows,totals:t,idea}=data;
 const report=(msg,id)=>{
  const error=field('error');
  error.textContent=msg;error.hidden=false;
  field(id)?.setAttribute('aria-invalid','true');field(id)?.focus();
 };
 const done=msg=>{close();refresh();toast(msg)};
 const count=t.planned===1?'فئة واحدة':t.planned===2?'فئتان':t.planned+' فئات';
 function summary(){
  return btn('acprofile',icon('person')+`<span class="ac-user grow"><b>بياناتي</b><small>${esc(p.userName||'الاسم ورقم الجوال')}</small></span>`+icon('left',17),'setting')+
   btn('acgoals',icon('list')+'<span class="ac-user grow"><b>أهداف الصرف</b><small>'+(t.planned?count+' · '+money(t.caps)+' بالشهر':'حدود شهرية وأهداف تقليل الصرف')+'</small></span>'+icon('left',17),'setting');
 }
 function profile(){
  pop('بياناتي',`<div class="ac-form">
   <label>الاسم<input id="ac-name" value="${esc(p.userName||'')}" placeholder="وش نسمّيك؟" maxlength="30" autocomplete="given-name"></label>
   <label>رقم الجوال <span>· اختياري</span><input id="ac-phone" value="${esc(p.phone||'')}" dir="ltr" type="tel" autocomplete="tel" maxlength="22" placeholder="05XXXXXXXX"></label>
   <small>بياناتك في هذا المتصفح فقط. ما تحتاج تدخل رقمك عشان تستخدم التطبيق.</small>${errorBox}
   ${btn('acsaveprofile','حفظ البيانات')}</div>`);
 }
 function saveProfile(){
  const name=field('name').value.trim().slice(0,30),typed=field('phone').value.trim();
  if(name.length<2)return report('اكتب اسمك بحرفين على الأقل.','name');
  const phone=typed?cleanSaudiMobile(typed):'';
  if(typed&&(!phone||!/^\+?[\d٠-٩\s()\-]+$/.test(typed)))return report('اكتب رقم جوال سعودي يبدأ بـ 05 أو اترك الخانة فاضية.','phone');
  p.userName=name;p.phone=phone;done('حفظنا بياناتك');
 }
 const bar=(value,max,label)=>`<progress value="${Math.min(value,max)}" max="${max}" aria-label="${esc(label)}"></progress>`;
 function status(row){
  const {left,state,plan}=row;
  if(state==='over')return 'فوق الحد بـ '+money(-left);
  if(state==='goal')return 'باقي تقلّل '+money(-left);
  if(plan.kind==='cut')return 'وصلت لهدفك';
  if(left===0)return 'وصلت للحد';
  return (state==='near'?'قربت · ':'')+'باقي '+money(left);
 }
 function goals(inSheet=false){
  const open=rows.filter(row=>!row.plan),planned=rows.filter(row=>row.plan),top=open[0]?.spent||1;
  const heading=inSheet?'حدودك الشهرية':'أهداف الصرف';
  return `<section class="ac-goals" aria-label="أهداف الصرف">
    <div class="sectiontitle"><h2>${heading}</h2>${btn('acedit',icon('plus',17)+'أضف هدف','sectionlink')}</div>
    ${t.planned?`<div class="ac-board">
      <div class="spread"><small>${t.left<0?'المطلوب تقليله للوصول للخطة':'المتبقي من حدودك الشهرية'}</small><small>${count}</small></div>
      <strong>${money(Math.abs(t.left))}</strong>
      ${bar(t.spent,t.caps,'الصرف مقارنة بحدودك الشهرية')}
      <small>صرفك ${money(t.spent)} من ${money(t.caps)} في الفئات المحددة</small>
      ${t.over?`<small class="ac-red">تجاوزت الحد في ${t.over===1?'فئة واحدة':t.over===2?'فئتين':t.over+' فئات'}.</small>`:''}
      ${t.saving?`<small class="ac-saved">توفّر ${money(t.saving)} بالشهر إذا حقّقت أهداف التقليل.</small>`:''}
    </div>`:''}
    ${planned.map(row=>btn('acedit:'+row.key,`<span class="spread"><b>${icon(symbol(row.key),17)} ${title(row.key)}</b><small>${status(row)}</small></span>
      ${bar(row.spent,row.plan.cap,title(row.key))}
      <span class="spread"><small>${money(row.spent)} من ${money(row.plan.cap)}${row.plan.kind==='cut'?' · تقليل '+row.plan.pct+'٪':''}</small>${icon('edit',16)}</span>`,'ac-row ac-'+row.state,`aria-label="تعديل هدف ${title(row.key)}"`)).join('')}
    ${idea?`<div class="ac-tip">
      <b>${icon('spark',18)} اقتراح لأكبر فئة بدون هدف</b>
      <div>لو قلّلت صرفك على «${title(idea.key)}» بنسبة ${idea.pct}٪، توفّر <strong>${money(idea.saving)} بالشهر</strong>.</div>
      ${btn('acidea','راجع الاقتراح '+icon('left',15),'sectionlink')}
    </div>`:!t.planned?'<p class="term">حدّد سقف شهري لفئة من مصاريفك، أو أضف هدف لتقليل الصرف.</p>':''}
    ${open.length?`<details class="ac-more"><summary>${planned.length?'فئات بدون هدف':'فئات صرفك بالشهر'} (${open.length}) ${icon('down',17)}</summary>
      ${open.map(row=>btn('acedit:'+row.key,`<span class="spread"><b>${icon(symbol(row.key),17)} ${title(row.key)}</b><span>${money(row.spent)} ${icon('plus',16)}</span></span>
       ${bar(row.spent,top,title(row.key))}`,'ac-row',`aria-label="أضف هدف لفئة ${title(row.key)}"`)).join('')}
    </details>`:''}
    <small class="ac-note">الصرف من أرقامك الشهرية، مقرب لأقرب ريال. أهدافك منفصلة عن تقدير توفير البطاقات والاشتراكات.</small>
   </section>`;
 }
 function preview(key,share){
  const goal=targetPlan(data,key,'cut',share);
  if(goal)return `من ${money(goal.base)} إلى <b>${money(goal.cap)}</b> بالشهر. هدفك توفّر <b>${money(goal.base-goal.cap)}</b>.`;
  if(!spend[key]&&!plans[key]?.base)return 'ما عندك صرف سابق على هذه الفئة. اختر حد شهري لها.';
  return validPct(num(share))?'اختر نسبة أكبر تخفّض المبلغ بريال على الأقل.':'اكتب نسبة من 1 إلى 90.';
 }
 function editor(key,override,pct){
  if(!keys.includes(key))key=idea?.key||keys.find(k=>!plans[k])||keys[0];
  const had=plans[key],kind=override||had?.kind||'cap',share=pct||had?.pct||20;
  const cut=kind==='cut';
  pop(had?'تعديل الهدف':'هدف جديد',`<div class="ac-form" id="ac-editor" data-kind="${kind}">
    <label>فئة الصرف<select id="ac-cat">${keys.map(k=>`<option value="${k}" ${k===key?'selected':''}>${title(k)}${plans[k]?' · لها هدف':''}</option>`).join('')}</select></label>
    <small>صرفك الشهري على هذه الفئة ${money(spend[key])}</small>
    <div class="pills">${btn('acmode:cap','حد شهري','pill',`aria-pressed="${!cut}"`)}${btn('acmode:cut','تقليل الصرف','pill',`aria-pressed="${cut}"`)}</div>
    ${cut?`<div>كم تبي تقلّل؟<span class="ac-shares">
      ${CUT_CHOICES.map(n=>btn('acpct:'+n,n+'٪','pill',`aria-pressed="${share===n}"`)).join('')}
      <input id="ac-pct" dir="ltr" value="${CUT_CHOICES.includes(share)?'':share}" aria-label="نسبة مخصصة" placeholder="نسبة أخرى" inputmode="numeric" maxlength="2">
     </span></div>
     <div id="ac-target" class="ac-preview" aria-live="polite">${preview(key,share)}</div>`:
     `<label>الحد الشهري بالريال<input id="ac-limit" value="${had?.cap||''}" dir="ltr" inputmode="numeric" placeholder="${spend[key]||900}" maxlength="7"></label>`}
    ${errorBox}${btn('acsave','حفظ الهدف')}
    ${had?btn('acremove:'+key,'حذف الهدف','center link ac-red'):''}
   </div>`);
 }
 function saveGoal(){
  const key=field('cat').value,kind=field('editor').dataset.kind;
  const value=kind==='cut'?(field('pct').value||field('editor').querySelector('[data-act^="acpct:"][aria-pressed="true"]')?.dataset.act.split(':')[1]):field('limit').value;
  const goal=targetPlan(data,key,kind,value);
  if(!goal)return kind==='cut'?report(preview(key,value),'pct'):report('أدخل مبلغًا صحيحًا بين 1 و999,999 ريال.','limit');
  p.spendPlans={...plans,[key]:goal};done('حفظنا هدف '+title(key));
 }
 function action(a,id){
  switch(a){
   case 'acprofile':profile();break;
   case 'acsaveprofile':saveProfile();break;
   case 'acgoals':pop('أهداف الصرف',goals(true));break;
   case 'acedit':editor(id);break;
   case 'acidea':if(idea)editor(idea.key,'cut',idea.pct);break;
   case 'acmode':editor(field('cat').value,id);break;
   case 'acpct':editor(field('cat').value,'cut',Number(id));break;
   case 'acsave':saveGoal();break;
   case 'acremove':if(plans[id])pop('حذف هدف '+title(id)+'؟',`<p>أرقام الصرف تبقى مثل ما هي.</p>${btn('acdelete:'+id,'حذف الهدف')}${btn('acedit:'+id,'تراجع','center link')}`);break;
   case 'acdelete':if(plans[id]){delete plans[id];p.spendPlans=plans;done('حذفنا الهدف')}break;
   default:return false;
  }
  return true;
 }
 function change(e){
  const node=e.target;
  if(!node.id.startsWith('ac-'))return false;
  if(field('error'))field('error').hidden=true;
  node.removeAttribute('aria-invalid');
  if(node.id==='ac-cat'&&e.type==='change')editor(node.value,plans[node.value]?.kind||field('editor').dataset.kind);
  if(node.id==='ac-pct'){
   for(const chip of field('editor').querySelectorAll('[data-act^="acpct:"]'))chip.setAttribute('aria-pressed','false');
   field('target').innerHTML=preview(field('cat').value,node.value);
  }
  return true;
 }
 return {profile,goals,summary,action,change};
}
