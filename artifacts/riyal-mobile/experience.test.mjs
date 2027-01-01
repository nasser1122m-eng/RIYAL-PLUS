import test from 'node:test';
import assert from 'node:assert/strict';
import {initData,subscriptions,summary,syncTools,saveItem} from './experience.mjs';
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

test('calendar edits from classic tools update active subscriptions without resetting applied cards',()=>{
 const p=initData(true);p.finished=true;
 assert.ok(toggleStep(p,'wallet'));
 const ids=heldIDs(p),subs=subscriptions(p);
 subs[0].next_renewal='2027-02-23';
 const result=syncTools(p,{ids,subs,spending:p.spending,pick:[],skip:[],banks:[]});
 assert.deepEqual(heldIDs(result),ids);
 assert.equal(result.plan.mobile.day,'2027-02-23');
 assert.deepEqual(result.applied,['wallet']);
 assert.equal(Math.round(summary(result).total*12),114850);
 assert.equal(syncTools(result,{ids,subs:subs.slice(1)}).plan.mobile.on,false);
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
