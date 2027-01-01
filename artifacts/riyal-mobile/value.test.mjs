import test from 'node:test';
import assert from 'node:assert/strict';
import {summary,initData} from './experience.mjs';
import {priceBreakdown,heldIDs,toggleStep} from './model.mjs';
import {merchantIndex} from './wallet-state.mjs';
const monthly=()=>{
 const p=initData(false);
 p.spending.splice(0,4,'١٢٠٠','900','400','1000');
 p.current='alrajhi-platinum-cashback-plus';
 p.plan.mobile={on:true,level:'stc-basic',amount:'90',day:''};
 return p;
};
test('annual estimate includes fees once and the same complimentary plan survives changes',()=>{
 for(const [opts,amt,fee,locked,bill] of [
  [{},1100.5,517.5,980.5,19],[{one:true},668,230,548,19],
  [{free:true},120,null,0,0],[{onlyOwn:true},120,null,0,0],[{mode:'plans'},120,null,0,0]
 ]){
  const x=summary({...monthly(),...opts});
  assert.equal(Math.round(12*x.total),amt*100);
  assert.equal(Math.round(12*x.remaining),locked*100);
  assert.equal(x.bill,bill);
  assert.equal(x.free.candidate.id,'zain-80');
  if(fee!==null){
   assert.equal(x.wallet.nextFees,fee);
   assert.equal(x.wallet.nextAnnual-x.wallet.nowAnnual,locked);
  }
 }
});
test('only additional undisclosed value above 19 is chargeable, even after reordering',()=>{
 const mobile={key:'mobile',year:120},home={key:'home',year:90};
 for(const [year,bill] of [[19,0],[19.01,19],[18.99,0],[0,0]]){
  const rows=[{key:'wallet',card:true,year},mobile];
  assert.equal(priceBreakdown(rows).bill,bill);
  assert.equal(priceBreakdown(rows.reverse()).free,mobile);
 }
 assert.equal(priceBreakdown([home,mobile]).free,mobile);
 assert.equal(priceBreakdown([home]).bill,0);
 assert.equal(priceBreakdown([]).bill,0);
});
test('three spending channels and a card change with undo',()=>{
 assert.equal(merchantIndex('مطعم جاهز'),3);
 assert.equal(merchantIndex('مطعم'),1);
 assert.equal(merchantIndex('بقالة'),0);
 const p={...monthly(),finished:true,paid:true};
 const x=summary(p);
 assert.ok(toggleStep(p,'wallet'));
 assert.deepEqual(heldIDs(p),x.wallet.best);
 assert.equal(summary(p).wallet.gainYear,980.5);
 assert.ok(toggleStep(p,'wallet'));
 assert.deepEqual(heldIDs(p),[monthly().current]);
});

