import test from 'node:test';
import assert from 'node:assert/strict';
import {cards, instant, sampleCards} from './card-bridge.mjs';
import {comparePlan,plans} from './plan-bridge.mjs';
import {initData,num,summary,amounts} from './model.mjs';

test('Arabic digits and invalid values',()=>{
 assert.equal(num('١٬٥٠٠٫٥٠'),1500.5);
 assert.equal(num(''),0);
 for(const x of ['-1','3,0','0x30','1.3.4','1e4'])assert.ok(Number.isNaN(num(x)));
});
test('fixture uses the repository engines and a single wallet comparison',()=>{
 const r=summary(initData(true));
 assert.deepEqual(r.wallet.best,['bsf-lifestyle-cashback','enbd-mazeed-platinum']);
 assert.equal(r.wallet.gainYear,1028.5);
 assert.equal(r.bills.mobile.candidate.id,'zain-80');
 assert.equal(r.free.year,120);
 assert.equal(Math.round(r.total*12),114850);
 assert.equal(Math.round(r.remaining*12),102850);
 assert.equal(r.list.filter(item=>item.card).length,1);
 assert.equal(r.bill,19);
});
test('tier boundary does not sell a switch from an already suitable pair',()=>{
 const p=initData(true);
 p.mode='cards'; p.current='bsf-lifestyle-cashback';p.owned=['enbd-mazeed-platinum'];
 for(const x of ['999','1000']){
  p.spending[1]=x;
  assert.equal(summary(p).bill,0);
  assert.equal(summary(p).wallet.gainYear,0);
 }
});
test('current-only and unknown card do not create paid opportunities',()=>{
 const p=initData(true);p.mode='cards';p.owned=[];p.onlyOwn=true;
 assert.equal(summary(p).bill,0);
 const unknown=Object.values(cards).find(c=>!c.known);
 p.current=unknown.id;p.onlyOwn=false;
 assert.ok(summary(p).wallet.warning);assert.equal(summary(p).bill,0);
});
test('quick estimator only recommends cards supplied by the customer',()=>{
 const p=initData(true);
 const result=instant(amounts(p),[sampleCards[1]],1,300);
 assert.equal(result.length,1);assert.equal(result[0].id,sampleCards[1]);
 assert.equal(result[0].gain,15);
 assert.deepEqual(instant(amounts(p),[],1,300),[]);
});
test('compare every saved plan, keeping conditional results out of the paid total',()=>{
 for(const [k,service] of Object.entries(plans)){
  let conditional=0,exact=0;
  for(const cur of service.levels){
   const r=comparePlan(k,cur.id,cur.cost);
   assert.ok(cur.cost>0);
   if(r.candidate){
    exact++;assert.equal(r.tier,'same');assert.ok(r.diff>0);
    assert.ok(r.candidate.cost<cur.cost);assert.notEqual(cur.id,r.candidate.id);
   }else{
    if(r.conditional)conditional++;
    assert.equal(r.diff,0);
   }
  }
  assert.ok(conditional>0&&exact>0);
 }
});
test('customer monthly price overrides the list price, no charge below threshold',()=>{
 const p=initData(true);p.mode='plans';
 assert.equal(summary(p).wallet,null);
 p.plan.mobile.amount='٧٠';assert.equal(summary(p).total,0);
 p.plan.mobile.amount='٨١';assert.equal(summary(p).bill,0);
 p.plan.mobile.amount='٩٠';assert.equal(summary(p).bill,0);
 assert.equal(summary(p).free.candidate.id,'zain-80');assert.equal(summary(p).remaining,0);
});
