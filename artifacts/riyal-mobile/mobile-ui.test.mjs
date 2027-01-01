import test from 'node:test';
import assert from 'node:assert/strict';

test('example, simulated access, four tabs and wallet replacement round trip',async t=>{
 const listeners={},memory=new Map();
 const app={},sheet={showModal(){this.open=true},close(){this.open=false},querySelectorAll(){return []}};
 const elements={app,sheet,status:{},quote:{},'picked-category':{}};
 const globals={
  document:{getElementById:key=>elements[key],body:{},addEventListener:(name,fn)=>{listeners[name]=fn},querySelector:()=>null},
  window:{scrollTo(){},addEventListener(){}},history:{pushState(){},replaceState(){}},location:{search:'',pathname:'/'},
  sessionStorage:{getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)},
  localStorage:{getItem:()=>null}
 };
 for(const [name,obj] of Object.entries(globals)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value:obj,configurable:true});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else delete globalThis[name]});
 }
 t.mock.timers.enable({apis:['setTimeout']});
 function press(act){
  const html=sheet.open?sheet.innerHTML:app.innerHTML;
  assert.ok(html.includes(`data-act="${act}"`),act+' must be visible in the current markup');
  listeners.click({target:{closest:()=>({dataset:{act}})},preventDefault(){}});
  assert.doesNotMatch(app.innerHTML,/undefined|NaN|<iframe/);
 }
 await import('./app.mjs');
 assert.equal(app.innerHTML.match(/class="tab"/g).length,4);
 press('start');
 assert.equal(app.innerHTML.split('id="more-spend"')[0].match(/id="spend\d+"/g).length,4);
 press('weekly');
 for(const [i,v] of ['120','90','','100'].entries())elements['week'+i]={value:v};
 press('saveweek');
 assert.match(app.innerHTML,/value="520"/);
 press('back');
 press('demo');
 press('flag:one');
 assert.match(app.innerHTML,/توصية مجانية/);
 press('flag:one');
 press('flag:onlyOwn');
 assert.match(app.innerHTML,/توصية مجانية/);
 assert.match(app.innerHTML,/زين · مفوتر 80/);
 assert.match(app.innerHTML,/افتح خطتي مجانًا/);
 assert.doesNotMatch(app.innerHTML,/data-act="checkout"/);
 press('flag:onlyOwn');
 assert.match(app.innerHTML,/1,148\.5/);
 assert.match(app.innerHTML,/توصية مجانية/);
 press('checkout');
 assert.match(app.innerHTML,/صافي التوفير الإضافي/);
 press('pay');
 t.mock.timers.tick(1500);
 press('open');
 assert.match(app.innerHTML,/خطوتك الجاية/);
 assert.match(app.innerHTML,/1,028\.5<\/bdi> ر.س<small>بالسنة/);
 assert.match(app.innerHTML,/الفرنسي لايف ستايل/);
 assert.match(app.innerHTML,/مطاعم/);
 press('period:0');
 assert.match(app.innerHTML,/85\.71<\/bdi> ر.س<small>بالشهر/);
 press('period:1');
 press('step:wallet');
 assert.match(sheet.innerHTML,/وين أستخدم كل بطاقة/);
 press('mark:wallet');
 assert.match(app.innerHTML,/الفرنسي لايف ستايل/);
 assert.match(app.innerHTML,/الإمارات دبي الوطني/);
 press('quick:1');
 assert.match(elements.quote.innerHTML,/>30<\/bdi>/);
 press('close');
 press('mark:wallet');
 assert.match(app.innerHTML,/الأول كاش باك/);
 press('quick:1');
 assert.match(elements.quote.innerHTML,/>15<\/bdi>/);
 press('close');
 press('tab:bills');
 press('tab:calendar');
 assert.match(app.innerHTML,/تقويم الدفعات/);
 press('tab:home');
 press('tab:tasks');
 assert.match(app.innerHTML,/أهداف الصرف/);
});
