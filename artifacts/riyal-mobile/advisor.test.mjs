import test from 'node:test';
import assert from 'node:assert/strict';
import {advisorData,advisorUI,bankResults,alternatives} from './advisor.mjs';
import {initData,summary} from './experience.mjs';
import {heldIDs,toggleStep} from './model.mjs';
import {catalogue} from './card-bridge.mjs';

function harness(p){
 let html='';
 const ui=advisorUI({p,pop:(title,body)=>{html=title+' '+body},money:String,mini:()=>'',esc:String,icon:()=>'',btn:(a,b)=>'['+a+']'+b,
  close:()=>{},toast:()=>{},refresh:()=>{}});
 return {...ui,html:()=>html};
}
test('advisor annual totals agree with the mobile wallet, including annual fees',()=>{
 const p=initData(true),d=advisorData(p);
 assert.equal(d.suggested.gross,3216);
 assert.equal(d.suggested.fees,517.5);
 assert.equal(d.suggested.annual,2698.5);
 assert.equal(d.suggested.annual-d.wallet.nowAnnual,summary(p).wallet.gainYear);
 const banks=bankResults(d);assert.ok(banks.length>1);
 for(const row of banks){
  const fromBank=advisorData({...p,banks:[row.slug]});
  assert.equal(fromBank.suggested.annual,row.annual);
  assert.ok(fromBank.suggested.list.every(c=>c.bank_slug===row.slug));
  assert.equal(fromBank.open.annual,2698.5);
 }
});
test('alternatives recalculate spending, reassign a candidate and leave actual wallet intact until applied',()=>{
 const p=initData(true),ui=harness(p),prior=heldIDs(p);
 const d=advisorData(p),id=d.suggested.list[0].slug;
 const {rows,alone}=alternatives(d,id);assert.ok(rows.length&&alone);
 ui.action('adswap',id);assert.match(ui.html(),/الرقم يخص كامل المحفظة/);
 for(const r of rows){
  assert.ok(r.keys.length&&r.annual>alone.annual);
  assert.ok(!r.list.some(c=>c.slug===id));
 }
 ui.action('adpick',id+'~'+rows[0].card.slug);
 assert.ok(advisorData(p).custom);
 assert.equal(advisorData(p).suggested.annual,rows[0].annual);
 assert.equal(summary(p).wallet.nextAnnual,rows[0].annual);
 assert.deepEqual(heldIDs(p),prior);
 p.finished=true;assert.ok(toggleStep(p,'wallet'));assert.deepEqual(heldIDs(p),p.pick);
 assert.ok(toggleStep(p,'wallet'));assert.deepEqual(heldIDs(p),prior);
 ui.action('adreset');assert.equal(advisorData(p).custom,false);
 ui.action('adpick',id+'~');assert.equal(advisorData(p).suggested.annual,alone.annual);
});
test('blocked cards, no-fee, own-only and single-card filters are never bypassed',()=>{
 const p=initData(true),ui=harness(p),prior=heldIDs(p),id=advisorData(p).suggested.list[0].slug;
 ui.action('adskip',id);assert.ok(advisorData(p).eligible.every(c=>c.slug!==id));assert.deepEqual(heldIDs(p),prior);
 ui.action('adrestore',id);assert.ok(advisorData(p).eligible.some(c=>c.slug===id));
 const one=advisorData({...p,free:true,one:true});assert.equal(one.suggested.list.length,1);
 assert.ok(one.eligible.every(c=>c.fee_known&&c.annual_fee===0));
 const own=advisorData({...p,onlyOwn:true});assert.ok(own.eligible.every(c=>prior.includes(c.slug)));
 const none=advisorData({...p,skip:catalogue.map(c=>c.slug)});assert.equal(none.suggested.annual,0);
});
test('cashback source and terms shown, unranked programs excluded from switching gain',()=>{
 const p=initData(true),ui=harness(p),before=summary(p).wallet.gainYear;
 assert.match(ui.render(),/مستشار البطاقات/);
 ui.action('adcard','bsf-lifestyle-cashback');
 assert.match(ui.html(),/https:\/\/bsf.sa\//);
 assert.match(ui.html(),/287.5/);
 for(const kind of ['miles','points']){
  ui.action('adprograms',kind);assert.match(ui.html(),/بدون ترتيب للعائد/);
  const c=catalogue.find(x=>x.reward_kind===kind);
  ui.action('adcard',c.slug);assert.match(ui.html(),/البرنامج/);
  assert.equal(summary(p).wallet.gainYear,before);
 }
 assert.equal(ui.action('addcard','anything'),false);
});
test('unknown starting portfolio suppresses the switch button and empty spending offers editing',()=>{
 const p=initData(true);p.current=catalogue.find(x=>x.reward_kind==='miles').slug;
 const ui=harness(p);
 ui.action('adopen');assert.doesNotMatch(ui.html(),/step:wallet/);
 p.spending=p.spending.map(()=>'');ui.action('adopen');assert.match(ui.html(),/editspend/);
});

test('the wallet strip offers one entry point and keeps details inside the sheet',()=>{
 const p=initData(true),ui=harness(p),strip=ui.render();
 assert.deepEqual(strip.match(/\[[^\]]+\]/g),['[adopen]']);
 assert.match(strip,/1028.5/);
 ui.action('adopen');
 for(const action of ['adfilters','adcard:','admath','adalts','adprograms','step:wallet'])assert.ok(ui.html().includes('['+action));
 ui.action('adskip',advisorData(p).suggested.list[0].slug);
 assert.match(ui.html(),/adskips/);
});
