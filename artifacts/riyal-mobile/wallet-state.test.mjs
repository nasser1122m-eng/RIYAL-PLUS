import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initData,subscriptions,summary} from './experience.mjs';
import {heldIDs,amounts,toggleStep} from './model.mjs';
import {instant} from './card-bridge.mjs';
import {calendarData,calendarUI,resetCalendar} from './calendar.mjs';
import {merchantIndex,dues,updateCards,updateSpending,parseCardDetails,progressOf} from './wallet-state.mjs';

test('the app shell has no alternate page, bridge, or second navigation',async()=>{
 const src=await readFile(new URL('app.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(src,/iframe|originalFrame|alltools|حفظ وعودة|كل أدوات ريال|postMessage/i);
 for(const name of ['advisorUI','accountUI','commitmentsUI','calendarUI','mobileForms'])assert.ok(src.includes(name));
});
test('real engine uses the selected merchant and the changed wallet immediately',()=>{
 const p=initData(true);p.finished=true;p.paid=true;
 assert.equal(merchantIndex('بنده'),0);assert.equal(merchantIndex('مطعم'),1);
 assert.equal(merchantIndex('تجربة غير معروفة'),-1);
 const dining=()=>instant(amounts(p),heldIDs(p),merchantIndex('مطعم'),300)[0];
 assert.equal(dining().gain,15);
 assert.ok(toggleStep(p,'wallet'));assert.equal(dining().gain,30);
 assert.equal(progressOf(p,summary(p)).done,1028.5);
 assert.equal(progressOf(p,summary(p)).remaining,120);
 const ids=heldIDs(p);
 updateCards(p,[...ids,'sab-cashback-visa',ids[0],'unknown']);
 assert.deepEqual(heldIDs(p),[...ids,'sab-cashback-visa']);
 assert.equal(p.applied.length,0);
 assert.equal(dining().gain,30);
});
test('card due day rolls through short months without adding card balance to bills',()=>{
 const p=initData(true),today='2027-02-02';
 const card=heldIDs(p)[0];
 const d=parseCardDetails({day:'٣١',limit:'١٠٬٠٠٠',owed:'٤٥٠'},today);
 assert.equal(d.limit-d.owed,9550);
 p.cardDetails={[card]:d};
 assert.equal(dues(p,today)[0].date,'2027-02-28');
 assert.equal(dues(p,'2027-03-01')[0].date,'2027-03-31');
 const subs=subscriptions(p).map((x,i)=>({...x,next_renewal:'2027-01-0'+(i+1)}));
 resetCalendar();
 const ui=calendarUI({today,subs,cardDues:dues(p,today),btn:(a,label)=>a+' '+label,icon:String,money:String,esc:String});
 const html=ui.render();
 assert.match(html,/سداد/);assert.match(html,/450/);
 assert.equal(calendarData(subs,today).total,161);
 assert.ok(parseCardDetails({day:'٠',limit:1},today).error);
 assert.ok(parseCardDetails({day:32,owed:-1},today).error);
 updateCards(p,[]);assert.deepEqual(dues(p,today),[]);
 assert.equal(p.current,'none');
});
test('spending changes never remove the confirmed phone plan and invalid input is rejected',()=>{
 const p=initData(true);p.finished=true;
 toggleStep(p,'mobile');toggleStep(p,'wallet');
 assert.equal(updateSpending(p,['x',...p.spending.slice(1)]),false);
 assert.ok(p.applied.includes('wallet'));
 assert.equal(updateSpending(p,['٢٥٠٠',...p.spending.slice(1)]),true);
 assert.deepEqual(p.applied,['mobile']);
 assert.equal(p.spending[0],'٢٥٠٠');
 assert.equal(p.plan.mobile.level,'zain-80');
});
