import {test} from 'node:test';import assert from 'node:assert/strict';
import {connectAudioSession,waitForIceGathering} from '../public/audio-client.js';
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

test('ICE deadline retains gathered candidates even if browser gathering never completes',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const peer=new EventTarget();peer.iceGatheringState='gathering';
 peer.localDescription={sdp:'v=0\r\na=candidate:test-only-candidate\r\n'};
 const pending=waitForIceGathering(peer);
 t.mock.timers.tick(10000);await pending;
 assert.equal(peer.iceGatheringState,'gathering');
});
test('ICE deadline still fails when no candidate exists',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const peer=new EventTarget();peer.iceGatheringState='gathering';
 peer.localDescription={sdp:'v=0\r\na=end-of-candidates\r\n'};
 const pending=assert.rejects(waitForIceGathering(peer),/ice_gathering_timeout/);
 t.mock.timers.tick(10000);await pending;
});
test('ICE completion and cancellation remove listeners and deadline timers',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 for(const action of ['complete','abort']){
  const peer=new EventTarget();peer.iceGatheringState='gathering';
  peer.localDescription={sdp:'v=0\na=candidate:test-only-candidate\n'};
  let removed=0;const remove=peer.removeEventListener.bind(peer);
  peer.removeEventListener=(...args)=>{removed++;return remove(...args);};
  const controller=new AbortController();
  const promise=waitForIceGathering(peer,{signal:controller.signal});
  if(action==='abort'){
   const rejected=assert.rejects(promise,/aborted/);controller.abort();await rejected;
  }else{
   peer.iceGatheringState='complete';peer.dispatchEvent(new Event('icegatheringstatechange'));await promise;
  }
  assert.equal(removed,1);t.mock.timers.tick(10000);assert.equal(removed,1);
 }
});
