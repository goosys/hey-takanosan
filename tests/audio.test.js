import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AudioWindow} from '../src/audio/window.js';
import {callbackToken,validCallback,liveReady,browserIdentity} from '../src/security.js';
import {readDecision,reactions} from '../src/clef.js';
import {Realtime} from '../src/realtime.js';
function variable(n){const bytes=[];do{let b=n&127;n>>>=7;bytes.push(b|(n?128:0));}while(n);return bytes;}
function packet(sequence,length=25600,voice=true){const header=[8,...variable(sequence),42,...variable(length)],bytes=new Uint8Array(header.length+length);bytes.set(header);if(voice)for(let at=header.length;at<bytes.length;at+=2){bytes[at]=0;bytes[at+1]=32;}return bytes;}
test('audio windows have fixed size, discard duplicate/out-of-order frames, skip silent input',()=>{
 const window=new AudioWindow({initialSeconds:4,seconds:4});assert.equal(window.push(packet(1)),null);const length=window.length;
 window.push(packet(1));window.push(packet(0));assert.equal(window.length,length);
 window.push(packet(3));assert.equal(window.length,25600);
 let wav;for(let i=4;i<=32;i++)wav=window.push(packet(i));assert.equal(wav.byteLength,768044);assert.equal(window.length,0);
 window.reset();for(let i=0;i<30;i++)assert.equal(window.push(packet(i,25600,false)),null);
});
test('callback tokens are bound to id, purpose, expiration and key',async()=>{
 const key='test-only-callback-key-more-than-32-characters',now=Date.now(),token=await callbackToken(key,'session-a',now+120000);
 assert.equal(await validCallback(key,'session-a',token,now),true);
 assert.equal(await validCallback(key,'session-b',token,now),false);
 assert.equal(await validCallback(key+'x','session-a',token,now),false);
 assert.equal(await validCallback(key,'session-a',token,now+120001),false);
 assert.equal(await validCallback(key,'session-a',token,now-150001),false);
});
test('partial adapter closure retains failed and unreported ids for retry',async()=>{
 const api=new Realtime({HEY_TAKANOSAN_SFU_APP_ID:'test-app',HEY_TAKANOSAN_SFU_APP_SECRET:'test-secret'},async()=>Response.json({tracks:[{adapterId:'ok'},{adapterId:'failed',errorCode:'timeout'}]}));
 assert.deepEqual(await api.closeAdapters(['ok','failed','missing']),['failed','missing']);
});
test('invalid/NaN/extra probabilities and uncertain responses never become reactions',()=>{
 const probabilities=Object.fromEntries(Object.keys(reactions).map(k=>[k,k==='pleased'?.91:.01]));
 const result={answers:{reaction:{type:'choice',choice:'pleased',confidence:.9,probabilities}}};
 assert.equal(readDecision(result),'pleased');probabilities.extra=NaN;assert.equal(readDecision(result),null);delete probabilities.extra;
 probabilities.sad=NaN;assert.equal(readDecision(result),null);
});
test('live endpoints cannot open from a flag alone or insecure callback configuration',()=>{
 assert.equal(liveReady({HEY_TAKANOSAN_LIVE_ENABLED:'true'}),false);
 assert.equal(liveReady({HEY_TAKANOSAN_LIVE_ENABLED:'false'}),false);
});

test('anonymous cookies require no password and keep visitors isolated',async()=>{
 const env={HEY_TAKANOSAN_STAGING_AUTH:'public',HEY_TAKANOSAN_CALLBACK_SECRET:'test-only-signing-key-more-than-32-characters',HEY_TAKANOSAN_PUBLIC_ORIGIN:'https://hey-takanosan.example'};
 const now=Date.now(),url=env.HEY_TAKANOSAN_PUBLIC_ORIGIN+'/';
 const first=await browserIdentity(new Request(url),env,true,now),second=await browserIdentity(new Request(url),env,true,now);
 assert.notEqual(first.owner,second.owner);assert.match(first.cookie,/Secure; HttpOnly; SameSite=Strict/);
 const request=new Request(url,{headers:{Cookie:first.cookie.split(';')[0]}});
 assert.equal((await browserIdentity(request,env,false,now+1000)).owner,first.owner);
 await assert.rejects(browserIdentity(request,env,false,now+14400001));
 await assert.rejects(browserIdentity(request,{...env,HEY_TAKANOSAN_PUBLIC_ORIGIN:'https://another.example'},false,now));
 await assert.rejects(browserIdentity(new Request(url),env,false,now));
 await assert.rejects(browserIdentity(new Request(url,{headers:{Cookie:first.cookie.split(';')[0]+'x'}}),env,false,now));
});

test('SFU transport is invoked as a standalone fetch function',async()=>{
 const transport=async function(){assert.equal(this,undefined);return Response.json({sessionId:'test-session'});};
 const api=new Realtime({HEY_TAKANOSAN_SFU_APP_ID:'test-app',HEY_TAKANOSAN_SFU_APP_SECRET:'test-secret'},transport);
 assert.equal(await api.createSession(),'test-session');
});

test('valid maximum probability selects the reaction regardless of separate confidence',async()=>{
 const {classifyAudio}=await import('../src/clef.js');
 const probabilities={neutral:.05,pleased:.55,shy:.05,surprised:.05,confused:.05,afraid:.05,sad:.05,teary:.05,crying:.05,none:.05};
 const ai={run:async()=>({answers:{abusive:{type:'noul',noul:0},reaction:{type:'choice',choice:'pleased',confidence:.55,probabilities}}})};
 const result=await classifyAudio(ai,new Uint8Array(44));assert.equal(result.expression,'pleased');assert.equal(result.probabilities.pleased,.55);
});

test('callback session signatures have no usage expiry but are bound to the active session id',async()=>{
 const {callbackSessionToken}=await import('../src/security.js');
 const key='test-only-callback-key-more-than-32-characters';
 const token=await callbackSessionToken(key,'session-a');
 assert.equal(await validCallback(key,'session-a',token,Date.now()+86400000),true);
 assert.equal(await validCallback(key,'session-b',token),false);
 assert.equal(await validCallback(key,'session-a',token+'x'),false);
});

test('initial non-silent audio is sent after one second, then every two seconds',()=>{
 const window=new AudioWindow();let wav;
 for(let i=0;i<7;i++)assert.equal(window.push(packet(i)),null);
 wav=window.push(packet(7));assert.equal(wav.byteLength,192044);
 for(let i=8;i<22;i++)assert.equal(window.push(packet(i)),null);
 wav=window.push(packet(22));assert.equal(wav.byteLength,384044);
 window.reset();for(let i=0;i<8;i++)wav=window.push(packet(i,25600,false));assert.equal(wav,null);assert.equal(window.size,192000);
 const first=[];for(let i=8;i<16;i++){const output=window.push(packet(i));if(output)first.push(output);}assert.equal(first.length,1);assert.equal(first[0].byteLength,192044);
});

test('the screenshot distribution selects pleased at 50 percent even with low confidence',()=>{
 const probabilities={neutral:.2,pleased:.5,shy:.15,surprised:.05,confused:0,afraid:0,sad:0,teary:0,crying:0,none:.1};
 assert.equal(readDecision({answers:{reaction:{type:'choice',choice:'pleased',confidence:.18,probabilities}}}),'pleased');
});
