import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarData,monthPayments,nextPayment,reminderFile,calendarUI,resetCalendar} from './calendar.mjs';
const today='2027-01-17';
const payment={id:'rent',name:'الإيجار',cycle:'monthly',amount:6000,next_renewal:'2027-01-31'};
const weekly={id:'club',name:'نادي',cycle:'weekly',amount:125.55,next_renewal:today};
const line={id:'phone',name:'جوال',cycle:'days',every_days:28,amount:90,next_renewal:'2027-01-03'};
const undated={id:'wifi',name:'نت',cycle:'monthly',amount:250};
const subs=[payment,weekly,line,undated];

test('calendar starts on Sunday and keeps simultaneous commitments and all monthly amounts',()=>{
 const d=calendarData(subs,today);
 assert.equal(d.cells.findIndex(c=>c?.day===1),5);
 assert.equal(d.cells.length%7,0);
 assert.deepEqual(d.byDay.get('2027-01-31').map(x=>x.id),['rent','club','phone']);
 assert.equal(d.total,6807.75);
 assert.equal(d.left,6466.65);
 assert.equal(d.count,5);
 assert.equal(d.undated.length,1);
 assert.deepEqual(d.coming.map(r=>r.date),[today,'2027-01-31','2027-01-31']);
 assert.equal(calendarData(subs,today,undefined,'amount').coming[0].sub.id,'rent');
});
test('end of month, leap day, custom month interval and exact 28- or 30-day renewals',()=>{
 assert.deepEqual(monthPayments(payment,2027,1),['2027-02-28']);
 assert.deepEqual(monthPayments(payment,2028,1),['2028-02-29']);
 assert.deepEqual(monthPayments({...payment,cycle:'months',every_months:3},2027,1),[]);
 assert.deepEqual(monthPayments({...payment,cycle:'months',every_months:3},2027,3),['2027-04-30']);
 assert.equal(nextPayment(line,today),'2027-01-31');
 assert.equal(nextPayment({...line,every_days:30},today),'2027-02-02');
 assert.equal(nextPayment(undated,today),null);
});
test('phone calendar export has two alerts per dated commitment and matches the billing dates',()=>{
 const data=reminderFile(subs,today);
 assert.equal(data.match(/BEGIN:VEVENT/g).length,3);
 assert.equal(data.match(/BEGIN:VALARM/g).length,6);
 assert.match(data,/TRIGGER:-P3D/);
 assert.match(data,/TRIGGER:PT9H/);
 assert.match(data,/RRULE:FREQ=DAILY;INTERVAL=28/);
 assert.match(data,/RRULE:FREQ=WEEKLY/);
 assert.match(data,/BYMONTHDAY=28,29,30,31;BYSETPOS=-1/);
 assert.match(data,/DTSTART;VALUE=DATE:20270131/);
 assert.doesNotMatch(data,/rp-pay-wifi/);
 assert.equal(reminderFile([undated],today),null);
});
test('calendar buttons open the day, assign missing dates, edit and create commitments',()=>{
 resetCalendar();
 let shown='',args;
 const take=(...a)=>args=a;
 const ui=()=>calendarUI({today,subs,btn:(key,label)=>key+label,icon:()=>'',money:String,esc:String,pop:(title,body)=>shown=body,
  setDay:take,edit:take,add:take,toast:()=>{},refresh:()=>{}});
 assert.match(ui().render(),/يناير/);
 ui().action('calnext');
 assert.match(ui().render(),/فبراير/);
 ui().action('caltoday');
 ui().action('calday','2027-01-31');
 assert.match(shown,/الإيجار/);
 assert.match(shown,/نادي/);
 assert.match(shown,/جوال/);
 ui().action('calput','3');
 assert.deepEqual(args,['wifi','2027-01-31']);
 ui().action('calnew','2027-01-25');
 assert.deepEqual(args,['2027-01-25']);
 ui().action('caledit','1');
 assert.deepEqual(args,['club']);
 resetCalendar();
});
