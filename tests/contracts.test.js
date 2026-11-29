import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clefRequest, readDecision, classifyAudio, MODEL, reactions } from '../src/clef.js';
import { decodePacket, pcmToWav } from '../src/audio/packet.js';
import { adapterRequest, inspectAdapterResults } from '../src/realtime.js';
test('SFU protobuf decodes payload and rejects truncated/oversized/unaligned data', () => {
  const r=decodePacket(Uint8Array.from([8,1,16,2,42,4,0,0,0,0]));
  assert.equal(r.sequenceNumber,1);assert.equal(r.timestamp,2);assert.equal(r.payload.length,4);
  for (const packet of [[42,4,0],[42,1,0],[128],[0]]) assert.throws(()=>decodePacket(Uint8Array.from(packet)));
  assert.throws(()=>decodePacket(new Uint8Array(32769)));
});
test('WAV contains 48kHz stereo signed16 metadata and bounded original PCM', () => {
  const wav=pcmToWav(new Uint8Array(768000)), v=new DataView(wav.buffer);
  assert.equal(v.getUint32(24,true),48000); assert.equal(v.getUint16(22,true),2);
  assert.equal(v.getUint16(34,true),16); assert.equal(v.getUint32(40,true),768000);
  assert.equal(wav.length,768044); assert.throws(()=>pcmToWav(new Uint8Array(768004)));
});
test('Clef uses verified audio schema and only validated decisions leave adapter', async () => {
  const wav=pcmToWav(new Uint8Array(4)); const request=clefRequest(wav);
  assert.equal(request.model,'clef-omni');assert.equal(request.audio[0].content_type,'audio/wav');
  assert.equal(atob(request.audio[0].base64).length,wav.length);
  const probabilities=Object.fromEntries(Object.keys(reactions).map(k=>[k,k==='pleased'?.91:.01]));
  const result={answers:{abusive:{type:'noul',noul:0},reaction:{type:'choice',choice:'pleased',confidence:.9,probabilities}}};
  const assessment=await classifyAudio({run:async(id,body)=>{assert.equal(id,MODEL);assert.deepEqual(body,request);return result;}},wav);
  assert.equal(assessment.expression,'pleased');assert.equal(assessment.probabilities.pleased,.91);assert.equal(assessment.probabilities.crying,0);assert.equal(assessment.probabilities.teary,0);
  assert.equal(readDecision({}),null); result.answers.reaction.confidence=.2; assert.equal(readDecision(result),'pleased');
  result.answers.reaction.confidence=.9;result.answers.reaction.choice='injected';assert.equal(readDecision(result),null);
});
test('SFU adapter owns direction/codec and partial allocations are preserved', () => {
  const body=adapterRequest({sessionId:'session',endpoint:'wss://example.com/api/audio?token=placeholder'});
  assert.equal(body.tracks[0].location,'remote');assert.equal(body.tracks[0].outputCodec,'pcm');
  assert.throws(()=>adapterRequest({sessionId:'session',endpoint:'ws://localhost/audio'}));
  assert.deepEqual(inspectAdapterResults({tracks:[{adapterId:'ok'},{errorCode:'failed'}]}),{created:['ok'],failed:['failed']});
});
