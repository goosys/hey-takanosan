import {test} from 'node:test';import assert from 'node:assert/strict';
import {initialMood} from '../public/mood.js';import {receiveMoodState,migrateLegacyCollection,selectCollectedExpression} from '../public/collection.js';
test('idle snapshots, connection failures and mic-off cannot unlock collections',()=>{
 const state=initialMood(0);const data={expression:'crying',lastInputAt:0,at:12000,revision:12000,hasInput:false};
 assert.deepEqual(receiveMoodState(state,data,true).unlocked,['neutral']);
 assert.equal(receiveMoodState(state,data,true).expression,'neutral');
 assert.equal(receiveMoodState(state,{...data,hasInput:true},false),state);
 const active=receiveMoodState(state,{...data,expression:'pleased',hasInput:true},true);
 assert.deepEqual(active.unlocked,['neutral']);
 assert.equal(active.expression,'pleased');
 assert.equal(receiveMoodState(active,data,true).expression,'pleased');
 assert.equal(receiveMoodState(active,{...data,hasInput:true},false),active);
 assert.deepEqual(receiveMoodState(active,{...data,hasInput:true},true).unlocked,['neutral']);
});
test('legacy timer-only unlocks are excluded without discarding other expressions',()=>{
 assert.deepEqual(migrateLegacyCollection(['neutral','sad','teary','crying']),['neutral']);
 assert.deepEqual(migrateLegacyCollection(['shy','pleased','sad']),['neutral','shy','pleased']);
});

test('criteria use only finite validated model probabilities, never inferred or normalized values',async()=>{
 const {criteriaValues}=await import('../public/collection.js');
 const probabilities={neutral:.01,pleased:.91,shy:.01,surprised:.01,confused:.01,afraid:.01,sad:.01,teary:.01,crying:.01,none:.01};
 assert.equal(criteriaValues({at:1000,probabilities}).pleased,.91);
 assert.equal(criteriaValues({at:1000,probabilities:{...probabilities,pleased:NaN}}),null);
 assert.equal(criteriaValues({at:1000,probabilities:{...probabilities,none:1}}),null);
 const state=initialMood(0),assessment={at:1000,probabilities};
 const next=receiveMoodState(state,{expression:'neutral',lastInputAt:0,at:1000,revision:1000,hasInput:false,assessment},true);
 assert.deepEqual(next.unlocked,['neutral','pleased']);assert.equal(next.assessment,assessment);assert.equal(next.expression,'pleased');
});

test('probability readouts round to five percent while raw values stay intact',async()=>{
 const {criteriaDisplayPercent}=await import('../public/collection.js');
 for(const [raw,expected] of [[0,0],[.01,0],[.024,0],[.025,5],[.074,5],[.075,10],[.91,90],[.98,100],[1,100]])assert.equal(criteriaDisplayPercent(raw),expected);
 assert.equal(criteriaDisplayPercent(undefined),null);assert.equal(criteriaDisplayPercent(NaN),null);assert.equal(criteriaDisplayPercent(1.1),null);
});

test('collected portraits can be previewed only while capture and setup are stopped',async()=>{
 const {selectCollectedExpression}=await import('../public/collection.js');
 const state=initialMood(0,['shy']);
 const selected=selectCollectedExpression(state,'shy');assert.equal(selected.expression,'shy');assert.deepEqual(selected.unlocked,state.unlocked);
 assert.equal(selectCollectedExpression(state,'crying'),state);
 for(const flags of [{listening:true},{preparing:true},{demo:true}])assert.equal(selectCollectedExpression(state,'shy',flags),state);
 assert.equal(selectCollectedExpression(state,'not-an-expression'),state);
});

test('neutral reset and manual preview remove stale percentages instead of contradicting the portrait',()=>{
 const assessment={at:1000,probabilities:{neutral:.2,pleased:.5,shy:.15,surprised:.05,confused:0,afraid:0,sad:0,teary:0,crying:0,none:.1}};
 const state={...initialMood(0,['pleased']),expression:'pleased',assessment};
 const reset=receiveMoodState(state,{expression:'neutral',at:6000,lastInputAt:1000,revision:6000,hasInput:true,assessment:null},true);
 assert.equal(reset.expression,'neutral');assert.equal(reset.assessment,undefined);
 const preview=selectCollectedExpression(state,'neutral');assert.equal(preview.assessment,undefined);assert.equal(preview.previewing,true);
});

test('visible maximum drives portrait and cursor even for reference values and locked cards',()=>{
 const assessment={at:1000,applied:false,voiceDetected:false,probabilities:{neutral:.2,pleased:.35,shy:.15,surprised:.05,confused:0,afraid:0,sad:0,teary:0,crying:0,none:.25}};
 const next=receiveMoodState(initialMood(0),{expression:'neutral',at:1000,lastInputAt:0,revision:1000,hasInput:false,assessment},true);
 assert.equal(next.expression,'pleased');assert.deepEqual(next.unlocked,['neutral']);
});
test('every visible winning card is selected without letting hidden none or confidence veto it',async()=>{
 const {displayedExpression}=await import('../public/collection.js');
 const ids=['neutral','pleased','shy','surprised','confused','afraid','sad','teary','crying'];
 for(const id of ids){const probabilities=Object.fromEntries([...ids,'none'].map(k=>[k,k===id?.3:k==='none'?.7:0]));assert.equal(displayedExpression({at:1000,probabilities},'neutral'),id);}
 const probabilities=Object.fromEntries([...ids,'none'].map(k=>[k,k==='none'?1:0]));assert.equal(displayedExpression({at:1000,probabilities},'shy'),'neutral');
});

test('collection reset persists neutral-only progress and prevents legacy progress returning',async()=>{
 const {resetCollection}=await import('../public/collection.js');
 const map=new Map([['hey-takanosan-collection-v2',JSON.stringify(['neutral','pleased','shy'])],['hey-takanosan-collection',JSON.stringify(['crying','sad'])]]);
 const storage={setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const reset=resetCollection(storage,'hey-takanosan-collection-v2');assert.equal(reset.expression,'neutral');assert.deepEqual(reset.unlocked,['neutral']);
 assert.deepEqual(JSON.parse(map.get('hey-takanosan-collection-v2')),['neutral']);assert.equal(map.has('hey-takanosan-collection'),false);
});

test('inclusive sixty-percent unlock is separate from cursor and decays in five-point steps',async()=>{
 const {criteriaValues,displayedExpression}=await import('../public/collection.js');
 const make=value=>({at:1000,probabilities:{neutral:1-value,pleased:value,shy:0,surprised:0,confused:0,afraid:0,sad:0,teary:0,crying:0,none:0}});
 const receive=assessment=>receiveMoodState(initialMood(0),{expression:'neutral',at:1000,lastInputAt:1000,revision:1000,hasInput:true,assessment},true);
 assert.deepEqual(receive(make(.59999)).unlocked,['neutral']);assert.equal(receive(make(.6)).expression,'pleased');
 assert.deepEqual(receive(make(.6)).unlocked,['neutral','pleased']);
 const decayed={...make(.6),decayPoints:10};assert.equal(criteriaValues(decayed).pleased,.5);
 assert.equal(displayedExpression({...decayed,decayPoints:100},'pleased'),'neutral');
});

test('historical peaks retain raw maxima across decay and reload, and reset clears them',async()=>{
 const {updatePeaks,sanitizePeaks,resetCollection}=await import('../public/collection.js');
 const probabilities={neutral:.2,pleased:.5,shy:.15,surprised:.05,confused:0,afraid:0,sad:0,teary:0,crying:0,none:.1};
 const peak=updatePeaks(null,{at:1000,probabilities,decayPoints:20});assert.equal(peak.pleased,.5);
 const reloaded=sanitizePeaks(JSON.parse(JSON.stringify(peak)));
 assert.equal(updatePeaks(reloaded,{at:2000,probabilities:{...probabilities,pleased:.3,neutral:.4}}).pleased,.5);
 assert.deepEqual(updatePeaks(reloaded,{at:3000,probabilities:{...probabilities,pleased:NaN}}),reloaded);
 assert.equal(sanitizePeaks({pleased:Infinity}).pleased,0);
 const map=new Map([['hey-takanosan-criteria-peaks',JSON.stringify(peak)]]);
 resetCollection({setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},'hey-takanosan-collection-v2');assert.equal(map.has('hey-takanosan-criteria-peaks'),false);
});

test('peak marker positions use CSP-compatible classes for every displayed percentage',async()=>{
 const {readFile}=await import('node:fs/promises');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const css=await readFile(new URL('../public/style.css',import.meta.url),'utf8');
 assert.ok(app.includes('criteria-peak-${criteriaDisplayPercent(peaks[id])}'));
 assert.ok(!app.includes('style="left:'));
 for(let n=0;n<=100;n+=5)assert.ok(css.includes(`.criteria-peak-${n}{left:${n}%}`));
});

test('fresh high model values unlock during capture without a separate voice-confidence veto',()=>{
 const assessment={mode:'independent-noul',at:1000,voiceDetected:false,applied:false,probabilities:{neutral:.1,pleased:.8,shy:.65,surprised:0,confused:0,afraid:0,sad:0,teary:0,crying:0,none:.9}};
 const state=initialMood(0),data={expression:'neutral',lastInputAt:0,at:1000,revision:1000,hasInput:false,assessment};
 for(const hasInput of [false,undefined,true]){
  const next=receiveMoodState(state,{...data,hasInput},true);
  assert.equal(next.expression,'pleased');assert.equal(next.assessment,assessment);
  assert.deepEqual(next.unlocked,['neutral','shy','pleased']);
 }
 assert.equal(receiveMoodState(state,data,false),state);
});
test('idle snapshots cannot re-evaluate collected probabilities or unlock from altered stale values',()=>{
 const probabilities={neutral:.1,pleased:.59,shy:0,surprised:0,confused:0,afraid:0,sad:0,teary:0,crying:0,none:.31};
 const data={expression:'neutral',lastInputAt:0,at:1000,revision:1000,hasInput:false,assessment:{at:1000,probabilities}};
 const state=receiveMoodState(initialMood(0),data,true);
 assert.deepEqual(state.unlocked,['neutral']);
 const high={...probabilities,pleased:.8,none:.1};
 for(const at of [999,1000])assert.deepEqual(receiveMoodState(state,{...data,assessment:{at,probabilities:high}},true).unlocked,['neutral']);
 assert.deepEqual(receiveMoodState(state,{...data,assessment:{at:1001,probabilities:high}},true).unlocked,['neutral','pleased']);
});
