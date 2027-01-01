import test from 'node:test';
import assert from 'node:assert/strict';
import {advise, instant, cards, sampleCards} from './card-bridge.mjs';

const mazeed='enbd-mazeed-platinum';
const snb='snb-cashback';
const hilal='riyad-alhilal-platinum-cashback';
const riyad='riyad-visa-signature-cashback-islamic';
const sample=[1500,1000,400,800,600,200,100,500,0,0];
const current=(monthly,id)=>advise(monthly,[id],{onlyOwn:true});
const quote=(monthly,id,k,x)=>instant(monthly,[id],k,x)[0];

test('excluded spending cannot activate a tier or minimum',()=>{
  for(const id of [snb,'snb-uefa']){
    const monthly=[499,0,0,0,0,0,0,0,9501,0];
    assert.equal(current(monthly,id).now,0);
    assert.equal(quote(monthly,id,0,499).gain,0);
    assert.equal(current([500],id).now,2.5);
    assert.equal(current([10000],id).now,200);
  }
  assert.equal(current([0,999,1],mazeed).currentRows.length,0);
  assert.equal(current([0,1000,0],mazeed).currentRows[0].gain,100);
});
test('a receipt can raise the category estimate but is never double-counted',()=>{
  assert.equal(quote([0,300],mazeed,1,1000).gain,100);
  assert.equal(quote([0,999],mazeed,1,999).gain,0);
  assert.equal(quote([0,1000],mazeed,1,300).gain,30);
  assert.equal(quote([0,1000],mazeed,2,500).gain,0);
  assert.equal(quote([2400,0,0,100],riyad,0,500).gain,25);
});
test('Al Hilal per-transaction minimum applies despite high monthly totals',()=>{
  assert.equal(quote([2500],hilal,0,99.99).gain,0);
  assert.equal(quote([2500],hilal,0,100).gain,0.8);
  assert.equal(current([99.99],hilal).currentRows.length,0);
});
test('category and whole-card caps limit the quote and the month',()=>{
  assert.equal(quote([0,8000],mazeed,1,7000).gain,200);
  assert.equal(current([0,8000],mazeed).currentRows[0].gain,200);
  assert.equal(quote([15000],riyad,0,10000).gain,200);
  assert.equal(quote([50000],snb,0,50000).gain,200);
  assert.equal(current([50000],snb).nowAnnual,2400);
});
test('each annual fee counted once and the new wallet becomes the same net baseline',()=>{
  const before=advise(sample,sampleCards);
  const after=advise(sample,before.best);
  assert.equal(before.nowFees,250);
  assert.equal(before.nextFees,517.5);
  assert.equal(before.nextAnnual-before.nowAnnual,before.gainYear);
  assert.equal(after.nowAnnual,before.nextAnnual);
  assert.equal(after.gainYear,0);
  assert.equal(instant(sample,sampleCards,1,300)[0].gain,15);
  assert.equal(instant(sample,before.best,1,300)[0].gain,30);
});
test('the new wallet respects all requested selection filters',()=>{
  const r=advise(sample,[],{free:true,one:true});
  assert.equal(r.best.length,1);
  assert.equal(cards[r.best[0]].fee,0);
  assert.equal(r.nextFees,0);
  const blocked=advise(sample,[],{skip:r.best});
  assert.ok(!blocked.best.includes(r.best[0]));
  const named=advise(sample,[],{banks:['snb']});
  assert.ok(named.best.length>0 && named.best.every(id=>cards[id].bankSlug==='snb'));
});
