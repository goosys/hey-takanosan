import {test} from 'node:test';import assert from 'node:assert/strict';
import {transcriptionRequest,transcriptionText,mergeTranscript,TRANSCRIPTION_MODEL,transcribeAudio} from '../src/transcription.js';
import {clefRequest,readDecision} from '../src/clef.js';import {AudioWindow} from '../src/audio/window.js';
function packet(n){const b=new Uint8Array(25606);b.set([8,n,42,128,200,1]);for(let i=6;i<25606;i+=2)b[i+1]=32;return b;}
test('Japanese transcription uses bounded eight-second WAV and voice filtering',async()=>{
 const wav=new Uint8Array(1536044),request=transcriptionRequest(wav);assert.equal(request.language,'ja');assert.equal(request.vad_filter,true);assert.equal(request.condition_on_previous_text,false);assert.equal(atob(request.audio).length,wav.length);
 const text=await transcribeAudio({run:async(model,input)=>{assert.equal(model,TRANSCRIPTION_MODEL);assert.deepEqual(input,request);return {text:'大丈夫だよ'};}},wav);assert.equal(text,'大丈夫だよ');assert.throws(()=>transcriptionRequest(new Uint8Array(1536048)));
});
test('non-speech and uncertain ASR segments never become recognized context',()=>{
 assert.equal(transcriptionText({text:'noise',segments:[{text:'noise',no_speech_prob:.9}]}),'');
 assert.equal(transcriptionText({text:'a b',segments:[{text:'大丈夫',no_speech_prob:.1,avg_logprob:-.2},{text:'noise',avg_logprob:-2}]}),'大丈夫');assert.equal(transcriptionText({text:null}),'');
});
test('sentence windows retain two seconds of overlap and emit every six seconds',()=>{
 const window=new AudioWindow({initialSeconds:8,seconds:8,overlapSeconds:2});let out;
 for(let i=0;i<59;i++)assert.equal(window.push(packet(i)),null);out=window.push(packet(59));assert.equal(out.byteLength,1536044);assert.equal(window.length,384000);
 for(let i=60;i<104;i++)assert.equal(window.push(packet(i)),null);out=window.push(packet(104));assert.equal(out.byteLength,1536044);
});
test('recognized sentences are untrusted context, with overlap deduplicated and bounded',()=>{
 assert.equal(mergeTranscript('今日は大変だったね','大変だったね。でも大丈夫。'),'今日は大変だったね。でも大丈夫。');
 const request=clefRequest(null,'大丈夫。私は応援しているよ。');assert.equal(request.state.message,'大丈夫。私は応援しているよ。');assert.equal(request.audio,undefined);assert.throws(()=>clefRequest(null,''));
 assert.equal(mergeTranscript('a'.repeat(1200),'b'.repeat(1200)).length,1200);
 const p=Object.fromEntries(['neutral','pleased','shy','surprised','confused','afraid','sad','teary','crying','none'].map(k=>[k,.1]));assert.equal(readDecision({answers:{reaction:{type:'choice',choice:'neutral',confidence:.1,probabilities:p}}}),null);
});

test('prototype-style questions distinguish positive wording, encouragement, abuse and support',()=>{
 const request=clefRequest(null,'大丈夫。今日は休んでいい。応援している。');
 assert.equal(request.questions.positive.type,'noul');assert.equal(request.questions.negative.type,'noul');assert.equal(request.questions.abusive.type,'noul');assert.equal(request.questions.encouragement.type,'choice');assert.equal(request.questions.supportiveness.type,'score');assert.equal(request.questions.supportiveness.criteria.length,5);
 const probabilities={neutral:.08,pleased:.45,shy:.1,surprised:.05,confused:.04,afraid:.04,sad:.04,teary:.04,crying:.04,none:.12};
 const result={answers:{reaction:{type:'choice',choice:'pleased',confidence:.4,probabilities},positive:{type:'noul',noul:.9},negative:{type:'noul',noul:.1},abusive:{type:'noul',noul:.01},encouragement:{type:'choice',choice:'encouraged',probabilities:{discouraged:.02,unchanged:.03,slightly_encouraged:.15,encouraged:.6,deeply_encouraged:.2}},supportiveness:{type:'score',score:3.1}}};
 assert.equal(readDecision(result,false),'pleased');assert.equal(readDecision(result,true),'pleased');
 result.answers.abusive.noul=.9;assert.equal(readDecision(result,true),null);result.answers.abusive.noul=.01;
 result.answers.reaction.probabilities={...probabilities,pleased:.25,none:.32};assert.equal(readDecision(result,true),null);
});

test('cruel language is none-only even if the model reaction wrongly suggests crying',async()=>{
 const {classifyAudio,reactions}=await import('../src/clef.js');
 const probabilities=Object.fromEntries(Object.keys(reactions).map(k=>[k,k==='crying'?.9:k==='none'?.1:0]));
 for(const abusive of [{type:'noul',noul:.9},{type:'noul',noul:.5},undefined]){
  const result=await classifyAudio({run:async()=>({answers:{reaction:{type:'choice',choice:'crying',confidence:.9,probabilities},abusive}})},null,'fixture');
  assert.equal(result.choice,'none');assert.equal(result.expression,null);assert.equal(result.probabilities.none,1);assert.equal(result.probabilities.crying,0);
 }
 const safe=await classifyAudio({run:async()=>({answers:{reaction:{type:'choice',choice:'crying',confidence:.9,probabilities},abusive:{type:'noul',noul:0},positive:{type:'noul',noul:1},negative:{type:'noul',noul:0},tear_readiness:{type:'noul',noul:.9},encouragement:{type:'choice',choice:'deeply_encouraged',probabilities:{discouraged:0,unchanged:0,slightly_encouraged:0,encouraged:.1,deeply_encouraged:.9}},supportiveness:{type:'score',score:4}}})},null,'ありがとう。応援しているよ。無理しなくていいよ。');
 assert.equal(safe.expression,'crying');assert.equal(safe.probabilities.crying,.9);
 assert.ok(reactions.crying.includes('励まし'));assert.ok(reactions.teary.includes('安心'));assert.ok(clefRequest(null,'fixture').questions.reaction_crying.instructions.includes('酷い言葉'));
});

test('ordinary greetings and single encouragement cannot pass high crying probabilities',async()=>{
 const {classifyAudio,reactions}=await import('../src/clef.js');
 const probabilities=Object.fromEntries(Object.keys(reactions).map(k=>[k,k==='crying'?.8:k==='teary'?.1:k==='none'?.1:0]));
 const answers={reaction:{type:'choice',choice:'crying',confidence:.9,probabilities},abusive:{type:'noul',noul:0},positive:{type:'noul',noul:1},negative:{type:'noul',noul:0},tear_readiness:{type:'noul',noul:0},encouragement:{type:'choice',choice:'unchanged',probabilities:{discouraged:0,unchanged:.9,slightly_encouraged:.1,encouraged:0,deeply_encouraged:0}},supportiveness:{type:'score',score:1}};
 const greeting=await classifyAudio({run:async()=>({answers})},null,'元気ですか');
 assert.equal(greeting.expression,'neutral');assert.equal(greeting.probabilities.crying,0);assert.equal(greeting.probabilities.teary,0);
 answers.encouragement={type:'choice',choice:'encouraged',probabilities:{discouraged:0,unchanged:0,slightly_encouraged:0,encouraged:1,deeply_encouraged:0}};answers.supportiveness.score=3;
 const once=await classifyAudio({run:async()=>({answers})},null,'応援しているよ');assert.equal(once.expression,'pleased');assert.equal(once.probabilities.crying,0);
 answers.tear_readiness.noul=.9;const repeated=await classifyAudio({run:async()=>({answers})},null,'努力を見ているよ。無理しなくていい。いつも応援しているよ。');assert.equal(repeated.expression,'crying');assert.equal(repeated.probabilities.crying,.8);
});
