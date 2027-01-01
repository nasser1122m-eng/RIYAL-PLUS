// Provider choice filters the customer's current plan only. Comparisons still
// use the full catalogue, including offers from other providers.
const marks=new Map([
 ['stc','stc'],['زين','zain'],['فيرجن موبايل','virgin'],['سلام','salam']
]);
const letters=new Map([['موبايلي',['م','blue']],['ليبارا',['ل','cyan']],['ياقوت',['ي','pink']],['GO',['GO','orange']]]);

export function createProviderPicker({plans,btn,icon,esc,fmt}){
 let drafts=new WeakMap();
 const reset=()=>{drafts=new WeakMap()};
 function draft(v){
  if(!drafts.has(v))drafts.set(v,{selected:'',expanded:false,previous:new Map()});
  return drafts.get(v);
 }
 const companies=key=>[...new Set(plans[key].levels.map(l=>l.provider))];
 const companyOf=(key,v)=>plans[key].levels.find(l=>l.id===v.level)?.provider||draft(v).selected;
 function badge(name){
  const mark=marks.get(name);
  if(mark)return `<img class="rp-company-logo" alt="" src="./brands/${mark}.png" width="31" height="31">`;
  const [letter,tone]=letters.get(name)||[name.slice(0,1),'neutral'];
  return `<span class="rp-company-logo rp-company-${tone}" aria-hidden="true">${esc(letter)}</span>`;
 }
 function option(item,v){
  const prefix=item.provider+' · ';
  const title=item.name.startsWith(prefix)?item.name.slice(prefix.length):item.name;
  const cyclic=item.period && !item.period.endsWith('بالشهر');
  // Show the actual charge for four-week and upfront plans. The amount
  // field below still shows the monthly equivalent from the plan engine.
  const price=cyclic?item.period:fmt(item.cost)+' ريال';
  return `<option value="${esc(item.id)}"${item.id===v.level?' selected':''}>${esc(title)} · ${esc(price)}</option>`;
 }
 function render(key,v){
  const plan=plans[key], d=draft(v), names=companies(key), current=companyOf(key,v);
  const active=names.includes(current), brandList=!active||d.expanded;
  const matches=plan.levels.filter(l=>l.provider===current);
  const selected=matches.find(l=>l.id===v.level);
  const change=btn('provider:'+key+':change',d.expanded?'رجوع':'تغيير الشركة','rp-company-change',`aria-expanded="${d.expanded}"`);
  const grid=brandList?`<div class="rp-company-grid" role="group" aria-label="اختر شركة ${esc(plan.name)}"${!active?' id="select-'+key+'" tabindex="-1"':''}>
   ${names.map((name,i)=>btn('provider:'+key+':'+i,badge(name)+'<bdi>'+esc(name==='فيرجن موبايل'?'فيرجن':name)+'</bdi>','rp-company',`aria-label="${esc(name)}" aria-pressed="${name===current}"`)).join('')}
  </div>`:'';
  const heading=active?`<div class="rp-company-chosen">${badge(current)}<strong><bdi>${esc(current)}</bdi></strong>${change}</div>`:'';
  const select=active?`<div class="selectwrap">
   <select id="select-${key}" aria-label="اختر ${esc(plan.name)}" data-package="${key}">
   <option value="">اختر باقتك من ${esc(current)}</option>
   ${matches.map(l=>option(l,v)).join('')}
   </select>${icon('down',16)}
  </div>`:'';
  const help=selected?(selected.period&&!selected.period.endsWith('بالشهر')?'<small>سعر التجديد '+esc(selected.period)+'، والمبلغ أدناه متوسط الشهر.</small>':''):
   `<details class="rp-company-help"><summary>ما لقيت باقتي ${icon('down',16)}</summary>
   <small>ما نقدر نقارن باقة خارج الدليل. تقدر تتخطّاها وتقارن خدمة ثانية أو تضيف مبلغها في «اشتراكات ثانية».</small>
   ${btn('provider:'+key+':skip','تخطَّ '+esc(plan.name),'rp-company-change')}</details>`;
  return `<div class="rp-company-picker">${heading}${grid}${select}${help}</div>`;
 }
 function action(a,key,idx,s){
  if(a!=='provider'||!Object.hasOwn(plans,key)||!s?.plan?.[key])return false;
  const v=s.plan[key],d=draft(v),current=companyOf(key,v);
  if(idx==='change'){d.expanded=!d.expanded;return true}
  if(idx==='skip'){v.on=false;d.expanded=false;return true}
  const next=/^\d+$/.test(idx)?companies(key)[Number(idx)]:null;
  if(!next)return false;
  if(current!==next){
   if(v.level&&current)d.previous.set(current,{level:v.level,amount:v.amount});
   const saved=d.previous.get(next);
   const valid=saved&&plans[key].levels.some(l=>l.provider===next&&l.id===saved.level);
   v.level=valid?saved.level:'';
   v.amount=valid?saved.amount:'';
  }
  d.selected=next;
  d.expanded=false;
  return true;
 }
 return {render,action,reset};
}
