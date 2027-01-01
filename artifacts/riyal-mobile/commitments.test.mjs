import test from 'node:test';
import assert from 'node:assert/strict';
import {subStats,savingsRows,commitmentsUI,normalizeImport} from './commitments.mjs';
const today='2027-01-01';
const disney={id:'video1',name:'Disney',amount:49.99,cycle:'monthly',picked_kind:'video',status:'active',commit:{ref:{type:'service',service:'disney',plan:'monthly'}},next_renewal:'2027-01-31'};
const netflix={...disney,id:'video2',name:'Netflix',amount:71,commit:{ref:{type:'service',service:'netflix',plan:'premium'}}};
const setup=(subs,save=()=>{})=>commitmentsUI({subs,save,icon:()=>'',btn:(a,t)=>t,esc:x=>String(x).replaceAll('<','&lt;'),money:n=>String(n)});
test('cycle normalization uses per-payment prices and excludes stopped services',()=>{
 const inputs=[{amount:100,cycle:'weekly'},{amount:900,cycle:'months',every_months:3},{amount:120,cycle:'yearly'},
  {amount:28,cycle:'days',every_days:28},{amount:30,cycle:'days',every_days:30},{amount:400,status:'cancelled'}];
 assert.deepEqual(subStats(inputs,today),{annual:9650,monthly:804.17,sure:0,conditional:0});
});
test('yearly payment keeps full service and downgrade is a separate figure',()=>{
 assert.deepEqual(subStats([disney,netflix],today),{annual:1451.88,monthly:120.99,sure:149.98,conditional:264});
 assert.equal(subStats([{...disney,amount:40}],today).sure,30.1);
 assert.equal(subStats([{...disney,amount:25}],today).sure,0);
 assert.equal(savingsRows([netflix],today)[0].sure,false);
});
test('linked line included in cost but counted only once for savings',()=>{
 const mobile={id:'mobile',name:'stc',amount:90,cycle:'monthly',picked_kind:'mobile',commit:{ref:{type:'mobile',plan:'stc-basic'}}};
 assert.equal(subStats([mobile],today).annual,1080);
 assert.equal(subStats([mobile],today).sure,0);
 assert.equal(subStats([{...mobile,id:'line2'}],today).sure,120);
});
test('apply yearly alternative, restore previous charge and date, toggle active state',()=>{
 let saved;
 const go=(sub,verb)=>setup([sub],s=>saved=s).action(verb,sub.id);
 go(disney,'subapply');
 assert.equal(saved.cycle,'yearly');assert.equal(saved.amount,449.9);assert.equal(saved.savedYear,149.98);
 assert.equal(saved.next_renewal,null);assert.equal(subStats([saved],today).sure,0);
 go(saved,'subundo');assert.deepEqual(saved,disney);
 go(saved,'subtoggle');assert.equal(subStats([saved],today).annual,0);
 go(saved,'subtoggle');assert.equal(subStats([saved],today).annual,599.88);
});
test('escaped custom names and empty states',()=>{
 assert.match(setup([{...disney,name:'<tag>'}]).render(),/&lt;tag>/);
 assert.match(setup([]).render(),/أضف أول التزام/);
});
test('import uses actual payment cycles for a statement charge',()=>{
 for(const [every,cycle,n] of [['quarter','months',3],['half','months',6],['four','days',28]]){
  const row=normalizeImport({name:'جوال',amount:75,cycle:'monthly',commit:{every,amount:210,ref:{type:'mobile',plan:'stc-basic'}}});
  assert.equal(row.amount,210);
  assert.equal(row.cycle,cycle);
  assert.equal(row.every_months||row.every_days,n);
  assert.equal(row.picked_kind,'mobile');
 }
});
test('unconfirmed statement charges need review before any saving is included',()=>{
 assert.equal(subStats([{...disney,confirmed:false}],today).sure,0);
 assert.match(setup([{...disney,confirmed:false}]).render(),/راجع المبلغ/);
});
test('do not suggest dropping YouTube Music when it replaces another music app',()=>{
 const video={...netflix,name:'YouTube',amount:29.99,commit:{ref:{type:'service',service:'youtube',plan:'individual'}}};
 const music={...netflix,id:'music',name:'Spotify',amount:23.99,picked_kind:'music',commit:{ref:{type:'service',service:'spotify',plan:'standard'}}};
 assert.equal(savingsRows([video],today).length,1);
 assert.deepEqual(savingsRows([video,music],today).map(r=>r.id),['music']);
});
test('linked plan opens existing step once and keeps direct sources and switching tips',()=>{
 let body;
 const mobile={id:'mobile',name:'stc',amount:90,cycle:'monthly',picked_kind:'mobile',commit:{ref:{type:'mobile',plan:'stc-basic'}}};
 const ui=commitmentsUI({subs:[mobile],info:{list:[{key:'mobile',year:120}]},icon:()=>'',btn:(a,t)=>a+t,esc:String,money:String,pop:(_,html)=>body=html});
 assert.match(ui.render(),/subopen:mobile/);assert.doesNotMatch(ui.render(),/linked:mobile/);
 ui.action('subopen','mobile');assert.match(body,/linked:mobile/);
 assert.match(ui.overview(),/120/);
 ui.action('suboffer','mobile');assert.match(body,/step:mobile/);
 ui.action('subways','mobile');assert.match(body,/طرق ثانية/);assert.match(body,/https:/);
});
test('compare alternative gym branches, choose one, then restore prior terms',()=>{
 let saved,body;
 const gym={id:'gym1',name:'اشتراك النادي',amount:500,cycle:'monthly',picked_kind:'gym',status:'active'};
 const ui=commitmentsUI({subs:[gym],icon:()=>'',btn:(a,t)=>a+t,esc:String,money:String,pop:(_,html)=>body=html,save:s=>saved=s});
 ui.action('subways','gym1');
 assert.match(body,/maps\/search/);assert.match(body,/suboffer:gym1:1/);
 ui.action('subapply','gym1',{dataset:{act:'subapply:gym1:1'}});
 assert.ok(saved.savedYear>0);assert.equal(saved.savedSure,false);
 assert.match(setup([saved]).render(),/التغييرات المسجّلة/);
 setup([saved],s=>saved=s).action('subundo','gym1');assert.deepEqual(saved,gym);
});
test('30-day calendar rounding does not change the annual saving from a monthly override',()=>{
 const s={id:'mobile',picked_kind:'mobile',amount:136.97,monthly:138.87,cycle:'days',every_days:30,commit:{ref:{type:'mobile',plan:'salam-74'}}};
 assert.match(setup([s]).render(),/281\.27/);
});
test('secondary details open on tap, while the dashboard shows one monthly cost and compact rows',()=>{
 let body;
 const ui=commitmentsUI({subs:[netflix,disney],icon:()=>'',btn:(a,t)=>a+t,esc:String,money:String,pop:(_,html)=>body=html});
 assert.match(ui.overview(),/120\.99/);
 assert.doesNotMatch(ui.overview(),/1451.88/);
 assert.match(ui.render(),/subopen:video1/);
 assert.doesNotMatch(ui.render(),/subedit:|suboffer:|https:/);
 ui.action('subopen','video1');
 assert.match(body,/subedit:video1/);assert.match(body,/suboffer:video1/);
});
test('linked primary services and extra lines stay accessible, without changing onboarding or dated calendar additions',()=>{
 let body;
 const make=(dashboard,subs=[])=>commitmentsUI({dashboard,subs,icon:()=>'',btn:(a,t)=>a+t,esc:String,money:String,pop:(_,html)=>body=html});
 make(true).add();assert.match(body,/linked:home/);assert.match(body,/linked:mobile/);assert.match(body,/subkind:mobile/);assert.match(body,/subkind:internet/);
 make(true,[{id:'mobile',amount:90}]).add();assert.doesNotMatch(body,/linked:mobile/);assert.match(body,/linked:home/);
 make(false).add();assert.doesNotMatch(body,/linked:/);assert.match(body,/subkind:mobile/);
 make(true).add('2027-01-03');assert.doesNotMatch(body,/linked:/);
});
