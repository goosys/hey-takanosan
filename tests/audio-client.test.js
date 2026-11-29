import {test} from 'node:test';import assert from 'node:assert/strict';
import {connectAudioSession} from '../public/audio-client.js';
test('connection setup preserves quota and publish errors without reporting microphone failure',async()=>{
 const previous=Object.fromEntries(['fetch','location','WebSocket','RTCPeerConnection','RTCRtpSender'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 try {
  globalThis.fetch=async()=>Response.json({code:'session_limit'},{status:429});
  await assert.rejects(connectAudioSession({}),e=>e.status===429&&e.stage==='session');
  let ws,ended=false;const errors=[];
  globalThis.location={protocol:'https:',host:'hey-takanosan.example'};
  globalThis.WebSocket=class extends EventTarget{constructor(){super();ws=this;queueMicrotask(()=>this.dispatchEvent(new Event('open')));}close(){this.dispatchEvent(new Event('close'));}};
  globalThis.RTCPeerConnection=class extends EventTarget{
   iceGatheringState='complete';connectionState='connected';
   addTransceiver(){return {mid:'0',setCodecPreferences(){}};}
   async createOffer(){return {type:'offer',sdp:'test-only-offer'};}
   async setLocalDescription(offer){this.localDescription=offer;}close(){}
  };
  globalThis.RTCRtpSender={getCapabilities:()=>({codecs:[]})};
  globalThis.fetch=async path=>{
   if(path==='/api/sessions')return Response.json({id:'test-session'});
   if(path.endsWith('/publish')){const event=new Event('message');event.data=JSON.stringify({type:'ended'});ws.dispatchEvent(event);return Response.json({code:'sfu_publish_failed'},{status:502});}
   if(path.endsWith('/end')){ended=true;return Response.json({ended:true});}
   throw Error('Unexpected request');
  };
  await assert.rejects(connectAudioSession({getAudioTracks:()=>[{}]},{onError:e=>errors.push(e)}),e=>e.status===502&&e.code==='sfu_publish_failed'&&e.stage==='publish');
  assert.equal(ended,true);assert.deepEqual(errors,[]);
 }finally{for(const [k,d] of Object.entries(previous)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}}
});
