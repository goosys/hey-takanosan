import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expressions, initialMood, advanceMood, sanitizeCollection } from '../public/mood.js';
test('the nine approved expressions exclude broad smiles', () => {
 assert.equal(expressions.length, 9);
 assert.deepEqual(expressions.map(([,name])=>name), ['泣く','涙ぐむ','悲しむ','困惑する','怯える','驚く','無表情','照れる','少しうれしい']);
 assert.deepEqual(initialMood().unlocked,['neutral']);
});
test('silence holds the current expression then returns to neutral without extra unlocks', () => {
 const s=advanceMood(initialMood(0),'encouraging',1000);
 for(const [elapsed,expression] of [[1999,'pleased'],[3999,'pleased'],[4000,'neutral'],[7000,'neutral'],[10000,'neutral']]) {
  assert.equal(advanceMood(s,'tick',1000+elapsed).expression,expression);
 }
});
test('repeated encouragement stays subtly pleased rather than cycling unlocks', () => {
 let s=initialMood();
 for(let n=1;n<40;n++)s=advanceMood(s,'encouraging',n*1000);
 assert.equal(s.expression,'pleased');assert.deepEqual(s.unlocked,['neutral','pleased']);
});
test('completion neither stops updates nor forces crying; further voice prevents tears', () => {
 let s=initialMood(0,expressions.map(([id])=>id));
 s=advanceMood(s,'encouraging',1000);
 assert.equal(s.expression,'pleased');assert.equal(s.unlocked.length,9);
 for(let now=2000;now<=20000;now+=1000){s=advanceMood(s,'encouraging',now);s=advanceMood(s,'tick',now);assert.equal(s.expression,'pleased');}
 s=advanceMood(s,'tick',30000);assert.equal(s.expression,'neutral');assert.equal(s.unlocked.length,9);
 s=advanceMood(s,'encouraging',31000);assert.equal(s.expression,'pleased');
});
test('a varied 70 second fixture observes all nine without a completion transition',()=>{
 let s=initialMood(),i=0;const fixture=['pleased','shy','surprised','confused','afraid','sad','teary','crying'];
 for(let now=1000;now<=70000;now+=1000){if(now%8000===0&&i<fixture.length)s=advanceMood(s,{type:'reaction',expression:fixture[i++]},now);s=advanceMood(s,'tick',now);}
 assert.equal(s.unlocked.length,9);assert.equal(s.expression,'neutral');
});
test('restored collections retain approved ids, remove obsolete ones, always unlock neutral',()=>{
 assert.deepEqual(sanitizeCollection(['happy','pleased','shy','pleased',null]),['neutral','pleased','shy']);
 assert.deepEqual(initialMood(100,['crying','sad']).unlocked,['neutral','crying','sad']);
 assert.deepEqual(sanitizeCollection({}),['neutral']);
});
test('uncertain, invalid and stale reactions never mutate the state',()=>{
 const s=initialMood(500);
 for(const e of ['other','uncertain',{type:'reaction',expression:'delighted'}])assert.equal(advanceMood(s,e,600),s);
 assert.equal(advanceMood(s,'encouraging',499),s);assert.equal(advanceMood(s,'tick',NaN),s);
});

test('verified voice can hold a reaction without unlocking another expression',()=>{
 const reaction=advanceMood(initialMood(0),{type:'reaction',expression:'shy'},1000);
 const speaking=advanceMood(reaction,{type:'voice'},4500);
 assert.equal(advanceMood(speaking,'tick',8000).expression,'shy');
 const idle=advanceMood(speaking,'tick',8500);assert.equal(idle.expression,'neutral');assert.deepEqual(idle.unlocked,['neutral','shy']);
 for(const at of [12000,24000,60000])assert.equal(advanceMood(idle,'tick',at).expression,'neutral');
});
