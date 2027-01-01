import test from 'node:test';
import assert from 'node:assert/strict';
import {plans} from './plan-bridge.mjs';
import {createProviderPicker} from './providers.mjs';

function fixture(){
 const picker=createProviderPicker({
  plans,icon:()=>'',esc:x=>String(x).replaceAll('&','&amp;').replaceAll('"','&quot;'),
  fmt:n=>String(n),btn:(a,t,c,attr='')=>`<button data-act="${a}" class="${c}" ${attr}>${t}</button>`
 });
 const blank=()=>({on:true,level:'',amount:''});
 const s={plan:{mobile:blank(),home:blank()}};
 const press=(key,action)=>picker.action('provider',key,String(action),s);
 return {picker,s,press,render:key=>picker.render(key,s.plan[key])};
}

test('every company is selectable and filters only the corresponding catalogue',()=>{
 for(const [key,{levels,name}] of Object.entries(plans)){
  const {render,press}=fixture();
  const all=[...new Set(levels.map(l=>l.provider))];
  const start=render(key);
  assert.doesNotMatch(start,/<option /);
  assert.equal((start.match(/class="rp-company"/g)||[]).length,all.length);
  for(const [i,provider] of all.entries()){
   assert.ok(start.includes('aria-label="'+provider+'"'));
   if(i)press(key,'change');
   assert.ok(press(key,i));
   const html=render(key);
   assert.ok(html.includes('id="select-'+key+'"'));
   assert.ok(html.includes('data-package="'+key+'"'));
   assert.ok(html.includes('aria-label="اختر '+name+'"'));
   const displayed=[...html.matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]);
   assert.deepEqual(displayed,levels.filter(l=>l.provider===provider).map(l=>l.id));
   assert.ok(displayed.length<levels.length);
  }
 }
});
test('back, changing provider, restoring and skipping preserve amounts and dates independently',()=>{
 const {picker,press,render,s}=fixture();
 const mobile={on:true,level:'stc-basic',amount:'89.90',day:'2027-01-30'};
 const home={on:true,level:'stc-fibre-basic',amount:'275',day:'2027-01-16'};
 s.plan=structuredClone({mobile,home});
 assert.match(render('mobile'),/value="stc-basic" selected/);
 assert.match(render('home'),/value="stc-fibre-basic" selected/);
 press('mobile','change');press('mobile',0);
 assert.deepEqual(s.plan.mobile,mobile);
 press('mobile','change');press('mobile',2);
 assert.deepEqual(s.plan.mobile,{...mobile,level:'',amount:''});
 assert.doesNotMatch(render('mobile'),/stc-basic/);
 Object.assign(s.plan.mobile,{level:'zain-80',amount:'77'});
 press('mobile','change');press('mobile',0);
 assert.deepEqual(s.plan.mobile,mobile);
 press('mobile','skip');
 assert.deepEqual(s.plan.mobile,{...mobile,on:false});
 assert.deepEqual(s.plan.home,home);
 picker.reset();
 assert.match(render('home'),/value="stc-fibre-basic" selected/);
 assert.equal(picker.action('flag','mobile','0',s),false);
 assert.equal(press('mobile','999'),false);
 assert.deepEqual(s.plan.home,home);
});
test('non-monthly plans display the actual billing cycle beside the monthly equivalent',()=>{
 const {render,s}=fixture();
 for(const [key,id] of [['home','go-fibre-300-year'],['mobile','yaqoot-x'],['mobile','salam-74']]){
  const level=plans[key].levels.find(l=>l.id===id);
  s.plan[key].level=id;
  assert.ok(render(key).includes(level.period));
  assert.match(render(key),/متوسط الشهر/);
 }
});

test('the subscription editor isolates price and due date drafts until save',async t=>{
 const {mobileForms}=await import('./mobile-forms.mjs');
 let html='',fields={},closed=false;
 const prev=globalThis.document;
 globalThis.document={getElementById:id=>fields[id]};
 t.after(()=>{if(prev)globalThis.document=prev;else delete globalThis.document});
 const p={mode:'both',applied:[],before:{},plan:{
  mobile:{on:true,level:'stc-basic',amount:'87',day:'2027-01-08'},
  home:{on:false,level:'',amount:''}
 }};
 const initial=structuredClone(p);
 const forms=()=>mobileForms({p,icon:()=>'',esc:String,btn:(act,label)=>'<button data-act="'+act+'">'+label+'</button>',
  pop:(title,body)=>{html=body},close:()=>{closed=true},toast(){},refresh(){},sourceLink:()=>'',amountInput:(id,v)=>'<input id="'+id+'" value="'+v+'">'});
 const choose=(idx,key='mobile')=>forms().action('wlprovider',key,{dataset:{act:'wlprovider:'+key+':'+idx}});
 forms().action('linked','home');
 assert.match(html,/wlprovider:home:0/);assert.doesNotMatch(html,/<select|wllink:/);
 choose('0','home');assert.match(html,/data-line="home"/);assert.doesNotMatch(html,/data-package=|stc-basic/);
 choose('skip','home');assert.ok(closed);assert.deepEqual(p,initial);
 forms().action('linked','mobile');
 assert.match(html,/id="wl-plan"/);assert.match(html,/value="87"/);
 fields={'wl-price':{value:'86.75'},'wl-day':{value:'2027-01-22'}};
 choose('change');choose('2');assert.doesNotMatch(html,/wllink:mobile|stc-basic/);
 fields={};choose('change');choose('0');
 assert.match(html,/value="86.75"/);assert.match(html,/value="2027-01-22"/);
 assert.deepEqual(p,initial);
 fields={'wl-plan':{value:'stc-basic'},'wl-price':{value:'86.75'},'wl-day':{value:'2027-01-22'}};
 forms().action('wllink','mobile');
 assert.deepEqual(p.plan.mobile,{on:true,level:'stc-basic',amount:'86.75',day:'2027-01-22'});
});
