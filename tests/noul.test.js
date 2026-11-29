import {test} from 'node:test';import assert from 'node:assert/strict';
import {clefRequest,readAssessment,classifyAudio,reactions} from '../src/clef.js';
import {receiveMoodState,criteriaValues,updatePeaks} from '../public/collection.js';import {initialMood} from '../public/mood.js';
const answers=values=>Object.fromEntries(Object.keys(reactions).map(id=>[`reaction_${id}`,{type:'noul',noul:values[id]??0}]));
test('reaction questions are independent noul with yes/no criteria, without a competing choice',()=>{
 const request=clefRequest(null,'努力を見ているよ。いつも応援しているよ。');
 assert.equal(request.questions.reaction,undefined);
 for(const id of Object.keys(reactions)){assert.equal(request.questions[`reaction_${id}`].type,'noul');assert.ok(request.questions[`reaction_${id}`].criteria.true);}
 const result={answers:answers({pleased:.95,shy:.9,neutral:.1})};const a=readAssessment(result);assert.equal(a.mode,'independent-noul');assert.equal(a.probabilities.shy,.9);
 delete result.answers.reaction_sad;assert.equal(readAssessment(result),null);
 result.answers.reaction_sad={type:'noul',noul:NaN};assert.equal(readAssessment(result),null);
});
test('simultaneous high independent probabilities reach cursor, unlocks, peaks and decay without normalization',async()=>{
 const value=await classifyAudio({run:async()=>({answers:{...answers({pleased:.95,shy:.85,neutral:.1}),abusive:{type:'noul',noul:0}}})},null,'すてきだね。応援しているよ。');
 const assessment={...value,at:1000};assert.equal(value.probabilities.pleased,.95);assert.equal(value.probabilities.shy,.85);
 const state=receiveMoodState(initialMood(0),{expression:'pleased',lastInputAt:1000,at:1000,revision:1000,hasInput:true,assessment},true);
 assert.equal(state.expression,'pleased');assert.ok(state.unlocked.includes('pleased'));assert.ok(state.unlocked.includes('shy'));
 assert.equal(updatePeaks(null,assessment).shy,.85);assert.ok(Math.abs(criteriaValues({...assessment,decayPoints:5}).shy-.8)<1e-12);
});
test('abuse excludes all independent expressions; tears do not inflate other expressions',async()=>{
 for(const extra of [{abusive:{type:'noul',noul:.9}},{abusive:{type:'noul',noul:.5}}]){
  const a=await classifyAudio({run:async()=>({answers:{...answers({crying:.95,shy:.9}),...extra}})},null,'fixture');
  assert.equal(a.probabilities.none,1);assert.equal(a.probabilities.shy,0);assert.equal(a.probabilities.crying,0);
 }
 const a=await classifyAudio({run:async()=>({answers:{...answers({crying:.95,teary:.8,neutral:.8,pleased:.2}),abusive:{type:'noul',noul:0},tear_readiness:{type:'noul',noul:0}}})},null,'元気ですか');
 assert.equal(a.probabilities.crying,0);assert.equal(a.probabilities.teary,0);assert.equal(a.probabilities.neutral,.8);assert.equal(a.probabilities.pleased,.2);
});

test('an independent none estimate cannot erase valid non-abusive expression values',async()=>{
 const a=await classifyAudio({run:async()=>({answers:{...answers({none:.8,neutral:.3,pleased:.9,shy:.85}),abusive:{type:'noul',noul:0}}})},null,'応援しているよ');
 assert.equal(a.probabilities.pleased,.9);assert.equal(a.probabilities.shy,.85);assert.equal(a.mode,'independent-noul');
 const state=receiveMoodState(initialMood(0),{expression:'neutral',at:1000,lastInputAt:1000,revision:1000,assessment:{...a,at:1000},hasInput:true},true);
 assert.equal(state.expression,'pleased');assert.ok(state.unlocked.includes('shy'));
});

test('production reaction prompts ask concrete meaning with simple affirmative examples',()=>{
 const request=clefRequest(null,'Takanoさん、応援してるよ。');
 assert.equal(request.state.input_mode,'recognized_speech_text');
 assert.ok(request.questions.reaction_pleased.instructions.includes('応援してるよ'));
 assert.ok(request.questions.reaction_shy.instructions.includes('かわいいね'));
 assert.ok(request.questions.reaction_afraid.instructions.includes('無理しなくていいよ'));
 assert.ok(request.questions.reaction_sad.instructions.includes('大変だったね'));
 assert.ok(request.questions.reaction_pleased.instructions.includes('実際の表情を観察した証拠は不要'));
});
