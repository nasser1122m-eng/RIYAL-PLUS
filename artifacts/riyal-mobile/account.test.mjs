import test from 'node:test';
import assert from 'node:assert/strict';
import {accountUI,spendingPlan,targetPlan} from './account.mjs';
import {initData} from './model.mjs';
import {cleanSaudiMobile} from './engines/phone.js';

test('original category limits, pinned reduction base and unchanged estimate inputs',()=>{
 const p=initData(true);
 const first=spendingPlan(p);
 assert.equal(first.idea.key,'groceries');
 const goal=targetPlan(first,first.idea.key,'cut','١٠');
 assert.deepEqual(goal,{kind:'cut',base:1500,pct:10,cap:1350});
 p.spendPlans={groceries:goal,dining:targetPlan(first,'dining','cap','٩٥٠'),alien:{kind:'cap',cap:800}};
 p.spending[0]='1300';
 const next=spendingPlan(p);
 assert.deepEqual(next.totals,{planned:2,caps:2300,spent:2300,left:0,over:1,saving:150});
 assert.equal(next.rows[0].state,'over');
 assert.equal(targetPlan(next,'groceries','cut',20).cap,1200);
 assert.equal(p.spending[0],'1300');
});

test('empty categories, bills, invalid percentages, unsupported ceilings and Saudi mobile formats',()=>{
 const p=initData(false);p.spending[8]='500';
 const d=spendingPlan(p);
 assert.equal(d.idea,null);
 assert.equal(targetPlan(d,'online','cut',25),null);
 for(const x of [0,91,1.5,'-20','1e1'])assert.equal(targetPlan(d,'bills','cut',x),null);
 for(const x of [0,1.5,'-1',1000000])assert.equal(targetPlan(d,'dining','cap',x),null);
 assert.equal(targetPlan(d,'bills','cut',37).cap,315);
 assert.equal(cleanSaudiMobile('+966 ٥٠ ١٢٣ ٤٥٦٧'),'0501234567');
 assert.equal(cleanSaudiMobile('050'),null);
});

test('rendering, suggestion, deletion and account action scope',()=>{
 const p=initData(true);p.userName='<tag>';p.spendPlans={dining:{kind:'cap',cap:500}};
 let output='',updates=0;
 const ui=accountUI({p,btn:(k,n)=>k+n,icon:()=>'',esc:s=>String(s).replaceAll('<','&lt;'),money:String,
 pop:(heading,body)=>output=body,toast:()=>{},refresh:()=>updates++,close:()=>{}});
 assert.match(ui.summary(),/&lt;tag>/);
 assert.match(ui.goals(),/فوق الحد/);
 assert.equal(ui.action('account'),false);
 ui.action('acidea');assert.match(output,/1350/);
 ui.action('acremove','dining');assert.match(output,/acdelete:dining/);
 assert.ok(p.spendPlans.dining);
 ui.action('acdelete','dining');assert.deepEqual(p.spendPlans,{});assert.equal(updates,1);
});
