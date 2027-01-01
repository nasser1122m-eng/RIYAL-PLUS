import test from 'node:test';
import assert from 'node:assert/strict';
import {initData,subscriptions,summary,saveItem} from './experience.mjs';
import {toggleStep,heldIDs} from './model.mjs';
import {subStats} from './commitments.mjs';
import {calendarData} from './calendar.mjs';

test('prepared calendar and statement have distinct monthly and scheduled amounts',()=>{
 const p=initData(true);
 const rows=subscriptions(p);
 assert.equal(rows.length,3);
 assert.equal(subStats(rows,'2027-01-01').monthly,351);
 assert.ok(rows.every(x=>x.next_renewal));
 const dated=rows.map((x,i)=>({...x,next_renewal:'2027-01-0'+(i+1)}));
 assert.equal(calendarData(dated,'2027-01-01').total,731);
 assert.equal(calendarData(dated,'2027-02-01').total,161);
});

test('plan renewal edit survives applying and undoing a switch',()=>{
 const p=initData(true);p.finished=true;
 const day=p.plan.mobile.day;
 assert.ok(toggleStep(p,'mobile'));assert.equal(p.plan.mobile.day,day);
 saveItem(p,{id:'mobile',next_renewal:'2027-01-19'});
 assert.ok(toggleStep(p,'mobile'));
 assert.equal(subscriptions(p)[0].next_renewal,'2027-01-19');
});

test('editing a subscription date keeps the updated wallet and its savings intact',()=>{
 const p=initData(true);p.finished=true;
 assert.ok(toggleStep(p,'wallet'));
 const ids=heldIDs(p),sub=subscriptions(p)[0];
 saveItem(p,{...sub,next_renewal:'2027-02-23'});
 assert.deepEqual(heldIDs(p),ids);
 assert.equal(p.plan.mobile.day,'2027-02-23');
 assert.deepEqual(p.applied,['wallet']);
 assert.equal(Math.round(summary(p).total*12),114850);
});

test('only same-service extra commitments enter the paid figure and cancellation removes them',()=>{
 const p=initData(true);
 const disney={id:'video1',name:'Disney',amount:49.99,cycle:'monthly',picked_kind:'video',status:'active',commit:{ref:{type:'service',service:'disney',plan:'monthly'}}};
 saveItem(p,disney);
 assert.equal(Math.round(summary(p).total*12),129848);
 saveItem(p,{...disney,status:'cancelled'});
 assert.equal(Math.round(summary(p).total*12),114850);
});

test('skipped and custom cards follow the bank advisor across views',()=>{
 const p=initData(true);
 const first=summary(p).wallet.best[0];
 p.pick=[first];assert.deepEqual(summary(p).wallet.best,[first]);
 p.skip=[first];assert.ok(!summary(p).wallet.best.includes(first));
});
