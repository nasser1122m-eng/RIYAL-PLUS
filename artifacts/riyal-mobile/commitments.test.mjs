import test from 'node:test';
import assert from 'node:assert/strict';
import {subStats,savingsRows,commitmentsUI} from './commitments.mjs';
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
