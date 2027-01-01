import {cards,catalogue,categories} from './card-bridge.mjs';
import {heldIDs,fold,num,fmt,cats,planOf} from './model.mjs';
import {summary,localDay} from './experience.mjs';
import {plans} from './plan-bridge.mjs';
import {createProviderPicker} from './providers.mjs';
import {updateCards,parseCardDetails,updateSpending,invalidateStep} from './wallet-state.mjs';

// The form façade is recreated on every event. Keep the open sheet's
// scratch values separate from saved profiles and calendar calculations.
const planDrafts=new WeakMap();
let draftCards=[],query='',showAll=false;
const el=id=>document.getElementById(id);
const warn=msg=>{el('form-issue').textContent=msg;el('form-issue').hidden=false;el('form-issue').scrollIntoView({block:'nearest'})};
const warning='<p id="form-issue" class="error" role="alert" hidden></p>';
export function mobileForms({p,btn,esc,icon,mini,money,pop,refresh,close,toast,cardLabel,picture,sourceLink,amountInput,statement,selected,step}){
 const done=msg=>{close();refresh();toast(msg)};
 function manage(newList=true,all=false){
  if(newList){draftCards=heldIDs(p);query='';showAll=all}
  pop(showAll?'دليل البطاقات':'إدارة بطاقاتي',`<div class="mobile-manager">
   <div class="spread"><small>اختر البطاقات اللي معك</small><b id="own-count"></b></div>
   <input type="search" id="search-wallet" class="search" autocomplete="off" value="${esc(query)}" aria-label="ابحث باسم البنك أو البطاقة" placeholder="ابحث باسم البنك أو البطاقة">
   <div id="wallet-results" class="pickerResults"></div>
   ${btn('wlsave','حفظ بطاقاتي')}</div>`);
  results();
 }
 function results(){
  const q=fold(query);
  const matching=Object.values(cards).filter(c=>fold(c.search).includes(q));
  if(!showAll)matching.sort((a,b)=>Number(draftCards.includes(b.id))-Number(draftCards.includes(a.id)));
  el('own-count').textContent='المحددة · '+draftCards.length;
  el('wallet-results').innerHTML=`<small>${matching.length} بطاقة من ${new Set(matching.map(c=>c.bank)).size} جهة إصدار</small>`+
   (matching.map(c=>`<div class="catalog-entry">${btn('wltoggle:'+c.id,mini(c.id)+`<div class="grow">${cardLabel(c)}</div><i class="pick-check">${icon(draftCards.includes(c.id)?'done':'plus',17)}</i>`,'row',`aria-pressed="${draftCards.includes(c.id)}"`)}${btn('wlview:'+c.id,'المزايا والشروط','sectionlink')}</div>`).join('')||'<p>ما لقينا هالاسم. جرّب اسم البنك.</p>');
 }
 function viewCard(id){
  const c=cards[id],raw=catalogue.find(x=>x.slug===id);
  if(!c||!raw)return;
  const rates=categories.map(([k,name])=>[name,Number(raw['reward_'+k])]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
  const picks=draftCards.includes(id);
  pop('تفاصيل البطاقة',`<div class="real-art">${picture(c,true)}</div><h3>${esc(c.name)}</h3><p>${esc(c.bank)} · ${esc(c.detail)} · ${esc(raw.network||'')}</p>
   ${cardLabel(c).split('</strong>').at(-1)}
   ${c.known&&raw.reward_kind==='cashback'&&rates.length?`<h3>نسب الدليل قبل الشروط</h3>${rates.map(([name,x])=>`<div class="rateRow spread"><span>${name}</span><b>${fmt(x)}٪</b></div>`).join('')}`:'<p>راجع البنك لمعرفة العائد الفعلي وشروطه.</p>'}
   ${c.terms?`<p class="term">${esc(c.terms)}</p>`:''}${sourceLink(c)}
   ${btn('wlover:'+id,picks?'إزالة من الاختيار':'أضف إلى الاختيار') }${btn('wlback','رجوع للقائمة','link center')}`);
 }
 function cardDetails(id){
  if(!heldIDs(p).includes(id))return;
  const d=p.cardDetails?.[id]||{};
  pop('بيانات السداد',`<div class="row">${mini(id)}<div class="grow">${cardLabel(cards[id])}</div></div>
   <small>من تطبيق بنكك. المبالغ اختيارية وما نحتاج رقم البطاقة.</small>
   <div class="entry"><span>الحد الائتماني</span>${amountInput('cc-limit',d.limit||'','0','الحد الائتماني')}</div>
   <div class="entry"><span>المبلغ المستحق</span>${amountInput('cc-owed',d.owed||'','0','المبلغ المستحق')}</div>
   <div class="entry"><span>يوم السداد</span><label class="field"><input id="cc-day" aria-label="يوم السداد" inputmode="numeric" maxlength="2" dir="ltr" value="${esc(d.dueDay||'')}" placeholder="1 – 31"><span>كل شهر</span></label></div>
   <small>يظهر الموعد في التقويم. مبلغ البطاقة منفصل عن تكلفة الاشتراكات عشان ما يتكرر الصرف.</small>${warning}
   ${btn('wlstore:'+id,'حفظ بيانات السداد') }${p.cardDetails?.[id]?btn('wlclear:'+id,'مسح بيانات السداد','center link'):''}`);
 }
 function editSpend(){
  pop('صرفك الشهري',`<small>احسب كل عملية مرة وحدة. الدفع للمطعم ضمن المطاعم، والدفع لتطبيق توصيل ضمن أونلاين وتوصيل.</small>${statement()}
   <div class="spendgrid">${cats.map(([name,ic],i)=>`<div class="entry"><span>${icon(ic,18)}${name}</span>${amountInput('wlcat'+i,p.spending[i],'0',name)}</div>`).join('')}</div>
   <div class="total spread"><span>مجموعك الشهري</span><strong id="wl-total"></strong></div>${warning}
   ${btn('wlspend','حفظ الصرف') }${btn('wlzero','تصفير الخانات','center link')}`);
  sum();
 }
 const values=()=>cats.map((_,i)=>el('wlcat'+i).value);
 function sum(){el('wl-total').innerHTML=money(values().reduce((n,v)=>n+(num(v)||0),0))}
 function linked(key,level){
  if(!Object.hasOwn(plans,key))return;
  const plan=p.plan[key],active=plan.on&&p.mode!=='cards';
  const cur=planOf(key,level||(active?plan.level:''));
  const v={on:true,level:cur?.id||'',amount:cur&&active&&cur.id===plan.level?plan.amount:String(cur?.cost??''),day:plan.day||''};
  const editorButton=(a,label,cls,attrs)=>btn('wl'+a,a.endsWith(':skip')?'إلغاء بدون حفظ':label,cls,attrs);
  const picker=createProviderPicker({plans,btn:editorButton,icon,esc,fmt});
  planDrafts.set(p,{key,v,picker,prices:new Map()});
  showLinked();
 }
 function rememberLinked(d){
  d.v.day=el('wl-day')?.value??d.v.day;
  if(d.v.level){
   d.v.amount=el('wl-price')?.value??d.v.amount;
   d.prices.set(d.v.level,d.v.amount);
  }
 }
 function showLinked(){
  const {key,v,picker}=planDrafts.get(p);
  const plan=p.plan[key],cur=planOf(key,v.level);
  const chooser=picker.render(key,v)
   .replace('<select id="select-'+key+'"','<select id="wl-plan"')
   .replace('data-package="','data-line="')
   .replace(/<small>ما نقدر نقارن باقة خارج الدليل[^<]*<\/small>/,'<small>إذا باقتك خارج الدليل، تقدر تضيفها يدويًا من «أضف التزام».</small>');
  pop(plans[key].name,chooser+
   (cur?`<strong>${esc(cur.extra)}</strong><small>سعر الدليل ${esc(cur.period)}</small>${cur.conditions?`<p>${esc(cur.conditions)}</p>`:''}${sourceLink(cur)}
   <div class="entry"><span>متوسط الشهر</span>${amountInput('wl-price',v.amount,'0','متوسط الشهر')}</div>
   <label class="due-label">تاريخ الدفعة القادمة<input id="wl-day" type="date" value="${esc(v.day)}"></label>
   ${cur.id!==plan.level?'<p class="term">إذا نقلت باقتك فعليًا، حدّث السعر والتاريخ. ما نغيّر الاشتراك عند الشركة.</p>':''}
   ${warning}${btn('wllink:'+key,'حفظ الباقة')}`:'')+
   (plan.on&&plan.level&&p.mode!=='cards'?btn('wlremove:'+key,'إيقاف تتبّع الباقة','link center'):''));
 }
 function action(a,id,elBtn){
  if(a==='managecards')manage();
  else if(a==='catalog')manage(true,true);
  else if(a==='editspend')editSpend();
  else if(a==='linked')linked(id);
  else if(a==='wlprovider'){
   const d=planDrafts.get(p),idx=elBtn.dataset.act.split(':')[2];
   if(!d||d.key!==id)return true;
   if(idx==='skip'){planDrafts.delete(p);close();return true}
   rememberLinked(d);
   if(d.picker.action('provider',id,idx,{plan:{[id]:d.v}}))showLinked();
  }
  else if(a==='linkedalt'){
   const level=elBtn.dataset.act.split(':')[2];
   if(summary(p).bills[id]?.candidate?.id===level)step(id);else linked(id,level);
  }
  else if(a==='wltoggle'||a==='wlover'){
   if(!cards[id])return true;
   draftCards=draftCards.includes(id)?draftCards.filter(v=>v!==id):[...draftCards,id];
   if(a==='wlover')manage(false);
   else{
    elBtn.setAttribute('aria-pressed',draftCards.includes(id));
    elBtn.querySelector('.pick-check').innerHTML=icon(draftCards.includes(id)?'done':'plus',17);
    el('own-count').textContent='المحددة · '+draftCards.length;
   }
  }
  else if(a==='wlview')viewCard(id);
  else if(a==='wlback')manage(false);
  else if(a==='wlsave'){
   const added=draftCards.find(k=>!heldIDs(p).includes(k));
   updateCards(p,draftCards);selected(added||draftCards[0]||'');
   done('تحدّثت بطاقاتك وحاسبة وين أدفع');
  }
  else if(a==='wldetail')cardDetails(id);
  else if(a==='wlstore'&&heldIDs(p).includes(id)){
   const d=parseCardDetails({limit:el('cc-limit').value,owed:el('cc-owed').value,day:el('cc-day').value},localDay());
   if(d.error){warn(d.error);return true}
   p.cardDetails??={};p.cardDetails[id]=d;done('حفظنا بيانات السداد');
  }
  else if(a==='wlclear'){delete p.cardDetails[id];done('مسحنا بيانات السداد')}
  else if(a==='wlspend'){
   if(!updateSpending(p,values())){warn('راجع المبالغ، مثال صحيح ١٥٠٠٫٥٠');return true}
   done('تحدّث الصرف وتوزيع البطاقات');
  }
  else if(a==='wlzero'){cats.forEach((_,i)=>el('wlcat'+i).value='');sum()}
  else if(a==='wlremove'){
   pop('إيقاف التتبّع',`<p>بتنحذف الباقة من التقويم والحسبة. اشتراكك عند الشركة ما يتغيّر.</p>${btn('wlstop:'+id,'أوقف التتبّع')}${btn('linked:'+id,'إلغاء','center link')}`);
  }
  else if(a==='wlstop'){invalidateStep(p,id);p.plan[id]={on:false,level:'',amount:'',day:''};done('أوقفنا تتبّع الباقة')}
  else if(a==='wllink'){
   const d=planDrafts.get(p);
   if(!d||d.key!==id||!d.v.level||el('wl-plan')?.value!==d.v.level)return true;
   rememberLinked(d);
   const {level,day}=d.v,amount=num(d.v.amount);
   if(!planOf(id,level)||!(amount>0)){warn('اختر الباقة وأدخل متوسط الشهر بالريال.');return true}
   if(level!==p.plan[id].level||amount!==num(p.plan[id].amount))invalidateStep(p,id);
   if(p.mode==='cards'){p.mode='both';for(const k of Object.keys(p.plan))p.plan[k].on=false}
   p.plan[id]={on:true,level,amount:String(amount),day};
   planDrafts.delete(p);done('تحدّثت الباقة والحسبة والتقويم');
  }
  else return false;
  return true;
 }
 function input(e){
  const {id,value}=e.target;
  if(id==='search-wallet'){query=value;results();el('wallet-results').scrollTop=0}
  else if(id.startsWith('wlcat'))sum();
  else if(id==='wl-plan'&&e.type==='change'){
   const d=planDrafts.get(p),key=e.target.dataset.line;
   if(!d||d.key!==key)return true;
   rememberLinked(d);
   const next=planOf(key,value);
   d.v.level=next?.id||'';
   d.v.amount=next?(d.prices.get(next.id)??String(next.cost)):'';
   showLinked();
  }
  else return false;
  return true;
 }
 return {action,input};
}
