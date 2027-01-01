import test from 'node:test';
import assert from 'node:assert/strict';
import {instant,sampleCards} from './card-bridge.mjs';
import {initData,summary,heldIDs,amounts,toggleStep,restoreProfile,editDraft,finishEdit} from './model.mjs';
const paid=()=>({...initData(true),finished:true,paid:true});
const reload=p=>restoreProfile(JSON.parse(JSON.stringify(p)));
const reward=p=>instant(amounts(p),heldIDs(p),1,300)[0]?.gain;
test('confirming a wallet changes the real inputs to card view, instant, and edit',()=>{
 const p=paid(),r=summary(p);
 assert.equal(reward(p),15);
 assert.ok(toggleStep(p,'wallet'));
 for(const active of [p,reload(p),editDraft(p)]){
  assert.deepEqual(heldIDs(active),r.wallet.best);
  assert.equal(reward(active),30);
 }
 assert.equal(summary(p).total,r.total);
 assert.equal(summary(p).list.length,2);
 assert.equal(summary(p).wallet.nextAnnual,summary(editDraft(p)).wallet.nowAnnual);
 assert.ok(toggleStep(p,'wallet'));
 assert.deepEqual(heldIDs(p),sampleCards);
 assert.equal(reward(p),15);
 assert.deepEqual(p.applied,[]);
});
test('card/plan changes are independent and undo restores prices and selections',()=>{
 for(const order of [['wallet','mobile'],['mobile','wallet']]){
  let p=paid();const initial=summary(p);
  for(const k of order)assert.ok(toggleStep(p,k));
  p=reload(p);
  assert.equal(p.plan.mobile.amount,'80');
  assert.equal(p.plan.mobile.level,'zain-80');
  assert.equal(reward(p),30);
  assert.equal(summary(p).total,initial.total);
  assert.ok(toggleStep(p,order[0]));
  assert.equal(p.plan.mobile.amount,order[0]==='mobile'?'90':'80');
  assert.equal(reward(p),order[0]==='wallet'?15:30);
  assert.ok(toggleStep(p,order[1]));
  assert.deepEqual(p,paid());
 }
});
test('prior stored checkmarks upgrade exactly once on refresh',()=>{
 let p=paid();delete p.before;p.applied=['wallet','mobile','mobile'];
 p=reload(reload(p));
 assert.equal(reward(p),30);
 assert.equal(p.plan.mobile.amount,'80');
 assert.deepEqual(p.applied,['wallet','mobile']);
 assert.ok(toggleStep(p,'wallet'));
 assert.equal(reward(p),15);
});
test('only edits to the affected section restart its comparison',()=>{
 const p=paid();toggleStep(p,'wallet');toggleStep(p,'mobile');
 assert.deepEqual(finishEdit(editDraft(p),p),p);
 const draft=editDraft(p);draft.plan.mobile.amount='72';
 const updated=finishEdit(draft,p);
 assert.deepEqual(updated.applied,['wallet']);
 assert.equal(reward(updated),30);
 assert.equal(summary(updated).list.length,1);
 assert.equal(summary(updated).wallet.gainYear,summary(p).wallet.gainYear);
 const revised=editDraft(p);revised.spending[0]='750';
 assert.deepEqual(finishEdit(revised,p).applied,['mobile']);
});
test('reject unpurchased or absent steps and restore no-card baseline',()=>{
 const p=initData(false);
 assert.equal(toggleStep(p,'wallet'),false);
 const x=paid();x.current='none';x.owned=[];x.mode='cards';
 assert.equal(toggleStep(x,'mobile'),false);
 assert.equal(toggleStep(x,'wallet'),true);
 assert.ok(heldIDs(x).length);
 toggleStep(x,'wallet');assert.equal(x.current,'none');assert.deepEqual(heldIDs(x),[]);
});

