import { env, exports } from 'cloudflare:workers';
import { runInDurableObject, runDurableObjectAlarm, evictDurableObject } from 'cloudflare:test';
import { it, expect, vi, afterEach } from 'vitest';
import worker from '../../src/worker.js';
import { callbackToken } from '../../src/security.js';
import { TRACK } from '../../src/realtime.js';
vi.mock('../../src/clef.js',()=>({classifyAudio:vi.fn(async()=> ({expression:'pleased',humanVoice:1,probabilities:{neutral:.01,pleased:.91,shy:.01,surprised:.01,confused:.01,afraid:.01,sad:.01,teary:.01,crying:.01,none:.01}}))}));
import { classifyAudio } from '../../src/clef.js';
vi.mock('../../src/transcription.js',async(importOriginal)=>({...await importOriginal(),transcribeAudio:vi.fn(async()=> '今日は大変だったね。でも大丈夫。応援しているよ。')}));
import {transcribeAudio} from '../../src/transcription.js';
afterEach(()=>{vi.clearAllMocks();vi.restoreAllMocks();});
const settings={HEY_TAKANOSAN_SFU_APP_ID:'test-only-app',HEY_TAKANOSAN_SFU_APP_SECRET:'test-only-secret',HEY_TAKANOSAN_CALLBACK_SECRET:'test-only-signing-key-with-at-least-32-chars',HEY_TAKANOSAN_PUBLIC_ORIGIN:'https://hey-takanosan.example',HEY_TAKANOSAN_STAGING_AUTH:'public',HEY_TAKANOSAN_LIVE_ENABLED:'true',AI:{testOnly:true}};
function upstreamMock(jwk) {
  return vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url);
    if(url.hostname!=='rtc.live.cloudflare.com')throw new Error('Unexpected outbound request');
    if(url.pathname.endsWith('/sessions/new'))return Response.json({sessionId:'sfu-test-session'});
    if(url.pathname.endsWith('/tracks/new'))return Response.json({sessionDescription:{type:'answer',sdp:'test-only-answer'},tracks:[{trackName:TRACK,mid:'0'}]});
    if(url.pathname.endsWith('/adapters/websocket/new'))return Response.json({tracks:[{adapterId:'test-adapter',trackName:TRACK}]});
    if(url.pathname.endsWith('/adapters/websocket/close'))return Response.json({tracks:[{adapterId:'test-adapter'}]});
    if(url.pathname.endsWith('/tracks/close'))return Response.json({tracks:[{mid:'0'}]});
    throw new Error('Unexpected outbound path');
  });
}
function stub(){return env.HEY_TAKANOSAN_AUDIO_SESSION.getByName(`hey-takanosan-test-${crypto.randomUUID()}`);}
const owned=(path,method='GET',body)=>new Request(`https://session/${path}`,{method,headers:{'X-Hey-Takanosan-Owner':'owner','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
it('runs the real Worker in local mode with all live operations closed',async()=>{
  const health=await exports.default.fetch('http://localhost/api/health');expect((await health.json()).ready).toBe(false);
  const create=await exports.default.fetch('http://localhost/api/sessions',{method:'POST'});expect(create.status).toBe(503);
});
it('enforces ownership, retains metadata across eviction and isolates sessions',async()=>{
  const first=stub(),second=stub();await first.initialize('owner',crypto.randomUUID());await second.initialize('different-owner',crypto.randomUUID());
  expect((await second.fetch(owned('publish','POST',{}))).status).toBe(403);
  await evictDurableObject(first);
  expect(await runInDurableObject(first,async(instance,state)=>(await state.storage.get('session')).owner)).toBe('owner');
  expect((await first.fetch(owned('publish','POST',{}))).status).toBe(400);
  await first.end();await second.end();
});
it('cleans abandoned sessions without imposing a connected session lifetime',async()=>{
  const object=stub();await object.initialize('owner',crypto.randomUUID());expect(await runDurableObjectAlarm(object)).toBe(true);
  expect(await runInDurableObject(object,async(instance,state)=>state.storage.get('session'))).toBeUndefined();
});
it('allows anonymous entry and isolates sessions with signed cookies',async()=>{
 const runtime={...env,...settings,ASSETS:{fetch:async()=>new Response('hey-takanosan')}},base='https://hey-takanosan.example';
 const page=await worker.fetch(new Request(base+'/'),runtime);expect(page.status).toBe(200);expect(page.headers.has('WWW-Authenticate')).toBe(false);
 const health=await worker.fetch(new Request(base+'/api/health'),runtime);expect((await health.json()).ready).toBe(true);
 const cookie=health.headers.get('Set-Cookie').split(';')[0];
 const response=await worker.fetch(new Request(base+'/api/sessions',{method:'POST',headers:{Origin:base,Cookie:cookie}}),runtime);
 expect(response.status).toBe(201);const {id}=await response.json();
 const another=await worker.fetch(new Request(base+'/api/health'),runtime),otherCookie=another.headers.get('Set-Cookie').split(';')[0];
 expect((await worker.fetch(new Request(base+`/api/sessions/${id}/end`,{method:'POST',headers:{Origin:base,Cookie:otherCookie}}),runtime)).status).toBe(403);
 expect((await worker.fetch(new Request(base+'/api/sessions',{method:'POST',headers:{Origin:'https://attacker.example',Cookie:cookie}}),runtime)).status).toBe(403);
 expect((await worker.fetch(new Request(base+'/api/sessions',{method:'POST',headers:{Origin:base,Cookie:cookie+'x'}}),runtime)).status).toBe(401);
 expect((await worker.fetch(new Request(base+`/api/sessions/${id}/end`,{method:'POST',headers:{Origin:base,Cookie:cookie}}),runtime)).status).toBe(200);
});
it('publishes only the owned track and keeps adapter tokens out of browser responses',async()=>{
  const mock=upstreamMock({}),object=stub();await object.initialize('owner',crypto.randomUUID());
  const publish=await object.fetch(owned('publish','POST',{sessionDescription:{type:'offer',sdp:'test-only-offer'},mid:'0'}));
  expect(await publish.json()).toEqual({sessionDescription:{type:'answer',sdp:'test-only-answer'}});
  const start=await object.fetch(owned('start','POST'));expect(await start.json()).toEqual({ready:true});
  const call=mock.mock.calls.find(([url])=>String(url).endsWith('/adapters/websocket/new'));
  const body=JSON.parse(call[1].body);expect(body.tracks[0].trackName).toBe(TRACK);expect(body.tracks[0].endpoint).toContain('?token=');
  await object.end();
  expect(mock.mock.calls.some(([url])=>String(url).endsWith('/adapters/websocket/close'))).toBe(true);
});
it('accepts real websocket PCM frames, runs one bounded inference and observes its expression',async()=>{
  upstreamMock({});const object=stub();await object.initialize('owner',crypto.randomUUID());
  await runInDurableObject(object,async(instance)=>{instance.record.attempts=30;instance.record.expiresAt=Date.now()-1;instance.bytesReceived=26000000;await instance.save();});
  const result=await object.fetch(new Request('https://session/audio',{headers:{Upgrade:'websocket'}}));
  expect(result.status).toBe(101);const ws=result.webSocket;ws.accept();
  // Binary frames use actual SFU protobuf field numbers; 4 seconds of non-silent PCM.
  for(let sequence=0;sequence<30;sequence++){
    const bytes=new Uint8Array(25608);bytes.set([8,sequence,42,128,200,1]);
    // payload length 25600 -> varint 0x80 0xc8 0x01; header = 6 bytes.
    for(let i=6;i<25606;i+=4){bytes[i]=0;bytes[i+1]=32;bytes[i+2]=0;bytes[i+3]=32;}
    ws.send(bytes.subarray(0,25606));
  }
  // Drain message events in the actual Durable Object isolate.
  await vi.waitFor(async()=>{
    const expression=await runInDurableObject(object,async(instance)=>instance.record.mood.expression);
    expect(expression).toBe('pleased');
  });
  expect(classifyAudio).toHaveBeenCalled();expect(classifyAudio.mock.calls.some(call=>call[1].byteLength===192044)).toBe(true);
  expect(classifyAudio.mock.calls.every(call=>call[1].byteLength<=384044)).toBe(true);
  expect(await runInDurableObject(object,async(instance)=>instance.snapshot().assessment.probabilities.pleased)).toBe(.91);
  await object.end();ws.close();
});
it('rejects callback forgery before routing into an audio object',async()=>{
  const response=await worker.fetch(new Request(`https://hey-takanosan.example/api/audio/${crypto.randomUUID()}?token=forged`,{headers:{Upgrade:'websocket'}}),{...env,...settings});
  expect(response.status).toBe(401);
});
it('retains a failed cleanup allocation and retries it through an alarm',async()=>{
  const object=stub();await object.initialize('owner',crypto.randomUUID());
  await runInDurableObject(object,async(instance)=>{instance.record.adapters=['test-adapter'];await instance.save();});
  let attempts=0;const close=vi.spyOn(globalThis,'fetch').mockImplementation(async()=>Response.json({tracks:[{adapterId:'test-adapter',...(++attempts===1?{errorCode:'temporary'}:{})}]}));
  await object.end();
  expect(await runInDurableObject(object,async(instance,state)=>(await state.storage.get('session')).adapters)).toEqual(['test-adapter']);
  expect(await runDurableObjectAlarm(object)).toBe(true);
  expect(close).toHaveBeenCalledTimes(2);expect(await runInDurableObject(object,async(instance,state)=>state.storage.get('session'))).toBeUndefined();
});

it('permits more than the old daily and simultaneous quotas',async()=>{
 const runtime={...env,...settings},base='https://hey-takanosan.example';
 const health=await worker.fetch(new Request(base+'/api/health'),runtime),cookie=health.headers.get('Set-Cookie').split(';')[0],ids=[];
 try{for(let i=0;i<12;i++){
  const r=await worker.fetch(new Request(base+'/api/sessions',{method:'POST',headers:{Origin:base,Cookie:cookie}}),runtime);
  expect(r.status).toBe(201);const body=await r.json();expect(body.expiresIn).toBeUndefined();ids.push(body.id);
 }}finally{for(const id of ids)await worker.fetch(new Request(base+`/api/sessions/${id}/end`,{method:'POST',headers:{Origin:base,Cookie:cookie}}),runtime);}
});
it('keeps an active browser session past the old expiry when its cleanup alarm fires',async()=>{
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 await runInDurableObject(object,async(instance)=>{instance.record.startedAt=Date.now()-180000;instance.record.expiresAt=Date.now()-60000;await instance.save();});
 const result=await object.fetch(new Request('https://session/events',{headers:{Upgrade:'websocket','X-Hey-Takanosan-Owner':'owner'}}));
 const ws=result.webSocket;ws.accept();expect(result.status).toBe(101);
 await runDurableObjectAlarm(object);
 expect(await runInDurableObject(object,async(instance)=>instance.record.ended)).toBe(false);
 await object.end();ws.close();
});

it('combines overlapping sentence transcription with short audio without persisting text',async()=>{
 upstreamMock({});const object=stub();await object.initialize('owner',crypto.randomUUID());
 const browserResult=await object.fetch(new Request('https://session/events',{headers:{Upgrade:'websocket','X-Hey-Takanosan-Owner':'owner'}}));const browser=browserResult.webSocket;browser.accept();const debug=[];browser.addEventListener('message',e=>{const data=JSON.parse(e.data);if(data.type==='audio-debug')debug.push(data);});
 const result=await object.fetch(new Request('https://session/audio',{headers:{Upgrade:'websocket'}}));const ws=result.webSocket;ws.accept();
 for(let n=0;n<60;n++){const bytes=new Uint8Array(25606);bytes.set([8,n,42,128,200,1]);for(let i=6;i<25606;i+=2)bytes[i+1]=32;ws.send(bytes);}
 await vi.waitFor(()=>{expect(transcribeAudio).toHaveBeenCalled();expect(classifyAudio.mock.calls.some(call=>call[0]&&call[1]===null&&call[2].includes('応援'))).toBe(true);});
 expect(debug).toEqual([]);
 expect(await runInDurableObject(object,async(instance,state)=>JSON.stringify(await state.storage.get('session')).includes('応援'))).toBe(false);
 await object.end();ws.close();browser.close();
});

it('background audio may update probabilities but cannot reset the expression or silence clock',async()=>{
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 await runInDurableObject(object,async(instance)=>{instance.record.mood.expression='pleased';instance.record.mood.lastInputAt=Date.now()-1000;await instance.save();});
 const before=await runInDurableObject(object,async(instance)=>instance.record.mood.lastInputAt);
 classifyAudio.mockResolvedValueOnce({expression:'neutral',humanVoice:.1,probabilities:{neutral:.91,pleased:.01,shy:.01,surprised:.01,confused:.01,afraid:.01,sad:.01,teary:.01,crying:.01,none:.01}});
 await object.assess(new Uint8Array(44),'audio',Date.now());
 expect(await runInDurableObject(object,async(instance)=>instance.record.mood.lastInputAt)).toBe(before);
 expect(await runInDurableObject(object,async(instance)=>instance.record.mood.expression)).toBe('pleased');
 const reference=await runInDurableObject(object,async(instance)=>instance.snapshot().assessment);expect(reference.probabilities.neutral).toBe(.91);expect(reference.applied).toBe(false);expect(reference.voiceDetected).toBe(false);
 const anchor=await runInDurableObject(object,async(instance)=>{instance.record.mood.lastInputAt=Date.now()-20000;instance.assessment.decayAnchorAt=Date.now()-15001;return instance.assessment.decayAnchorAt;});
 classifyAudio.mockResolvedValueOnce({expression:'shy',humanVoice:.1,probabilities:{neutral:.01,pleased:.01,shy:.91,surprised:.01,confused:.01,afraid:.01,sad:.01,teary:.01,crying:.01,none:.01}});
 await object.assess(new Uint8Array(44),'audio',Date.now());
 const updated=await runInDurableObject(object,async(instance)=>instance.snapshot().assessment);expect(updated.probabilities.shy).toBe(.91);expect(updated.decayAnchorAt).toBe(anchor);expect(updated.decayPoints).toBe(5);
 expect(await runInDurableObject(object,async(instance)=>instance.record.mood.lastInputAt)).toBeLessThan(anchor);
 await object.end();
});
it('repeated overlapping ASR text is not treated as a new utterance',async()=>{
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 await object.transcribe(new Uint8Array(44),Date.now());
 const calls=classifyAudio.mock.calls.length;await object.transcribe(new Uint8Array(44),Date.now());
 expect(classifyAudio.mock.calls.length).toBe(calls);
 expect(await runInDurableObject(object,async(instance)=>instance.transcripts.length)).toBe(1);
 await object.end();
});

it('decays percentages five points per fifteen silent seconds without clearing the distribution',async()=>{
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 await runInDurableObject(object,async(instance)=>{instance.record.startedAt=Date.now()-1000;await instance.save();});
 classifyAudio.mockResolvedValueOnce({expression:'pleased',choice:'pleased',confidence:.18,humanVoice:1,probabilities:{neutral:.2,pleased:.5,shy:.15,surprised:.05,confused:0,afraid:0,sad:0,teary:0,crying:0,none:.1}});
 await object.assess(new Uint8Array(44),'audio',Date.now());
 const chosen=await runInDurableObject(object,async(instance)=>instance.snapshot());expect(chosen.expression).toBe('pleased');expect(chosen.assessment.probabilities.pleased).toBe(.5);
 const idle=await runInDurableObject(object,async(instance)=>{instance.record.mood.lastInputAt=Date.now()-4001;instance.assessment.at=Date.now()-30001;instance.assessment.decayAnchorAt=Date.now()-30001;instance.record.mood.lastInputAt=Date.now()-30001;return instance.snapshot();});expect(idle.expression).toBe('neutral');expect(idle.assessment.decayPoints).toBe(10);expect(idle.assessment.probabilities.pleased).toBe(.5);
 await object.end();
});

it('carries independent noul probabilities through the session snapshot without sum normalization',async()=>{
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 const probabilities={neutral:.1,pleased:.95,shy:.85,surprised:.2,confused:.1,afraid:.1,sad:.1,teary:0,crying:0,none:0};
 classifyAudio.mockResolvedValueOnce({mode:'independent-noul',expression:'pleased',humanVoice:1,probabilities});
 await object.assess(new Uint8Array(44),'audio',Date.now());
 const state=await runInDurableObject(object,async(instance)=>instance.snapshot());
 expect(state.assessment.mode).toBe('independent-noul');expect(state.assessment.probabilities).toEqual(probabilities);
 await object.end();
});
