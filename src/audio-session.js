import { DurableObject } from 'cloudflare:workers';
import { initialMood, advanceMood } from '../public/mood.js';
import { json, boundedJSON } from './http.js';
import { Realtime, TRACK } from './realtime.js';
import { AudioWindow } from './audio/window.js';
import { classifyAudio } from './clef.js';
import {transcribeAudio,mergeTranscript} from './transcription.js';
import { callbackSessionToken } from './security.js';

const ABANDONED_CHECK_INTERVAL = 30000;
export class HeyTakanosanAudioSession extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.record = null; this.window = new AudioWindow(); this.longWindow=new AudioWindow({initialSeconds:8,seconds:8,overlapSeconds:2});this.transcripts=[];this.lastVoicedAt=0;this.transcribing=false;this.pendingSemantic=null; this.inference = false; this.operation = false;
    this.timer = null; this.revision = 0; this.assessment=null;this.ending=null;this.cleaning=null;
    ctx.blockConcurrencyWhile(async () => { this.record = await ctx.storage.get('session') ?? null; });
  }
  async initialize(owner, id) {
    if (this.record) throw new Error('already_initialized');
    const now = Date.now();
    this.record = { owner, id, startedAt:now, ended:false,
      sfuSessionId:null, mid:null, adapters:[], published:false, cleanupAttempts:0, mood:initialMood(now) };
    await this.save(); await this.ctx.storage.setAlarm(now+ABANDONED_CHECK_INTERVAL);
  }
  async save() { await this.ctx.storage.put('session', this.record); }
  snapshot() {
    const r=this.record; const now=Date.now(),mood=advanceMood(r.mood,'tick',now);r.mood=mood;
    const assessment=this.assessment?{...this.assessment,decayPoints:Math.floor(Math.max(0,now-Math.max(this.assessment.decayAnchorAt??this.assessment.at,mood.lastInputAt))/15000)*5}:null;
    return {type:'state',assessment,hasInput:mood.lastInputAt>r.startedAt,expression:mood.expression,lastInputAt:mood.lastInputAt,at:Date.now(),revision:Date.now()};
  }
  broadcast(value) { const message=JSON.stringify(value); for(const socket of this.ctx.getWebSockets('browser'))try{socket.send(message);}catch{/* Close handler retires the session. */} }
  startTimer() {
    if (!this.timer) this.timer=setInterval(()=>{
      if (this.record?.ended) return;
      this.broadcast(this.snapshot());
    },1000);
  }
  async fetch(request) {
    const path=new URL(request.url).pathname, r=this.record;
    if (!r) return json({code:'session_not_found'},404);
    if (r.ended) { await this.end(); return json({code:'session_ended'},410); }
    if (path !== '/audio' && request.headers.get('X-Hey-Takanosan-Owner')!==r.owner) return json({code:'forbidden'},403);
    if (path==='/events' || path==='/audio') {
      if (request.headers.get('Upgrade')?.toLowerCase()!=='websocket') return json({code:'websocket_required'},426);
      const kind=path==='/audio'?'audio':'browser';
      if(this.ctx.getWebSockets(kind).length) return json({code:'already_connected'},409);
      const [client,server]=Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(server,[kind]);
      server.serializeAttachment({kind});
      if (kind==='browser') {server.send(JSON.stringify(this.snapshot()));this.startTimer();}
      else {this.window.reset();this.longWindow.reset();}
      return new Response(null,{status:101,webSocket:client});
    }
    if (path==='/publish' && request.method==='POST') {
      if(r.published || this.operation)return json({code:'already_published'},409);
      // Reserve the operation before reading the body: reader.read() yields too.
      this.operation=true;let step='offer';
      try {
        let data;try{data=await boundedJSON(request);}catch{return json({code:'invalid_offer'},400);}
        if(data?.sessionDescription?.type!=='offer' || typeof data.sessionDescription.sdp!=='string' || data.sessionDescription.sdp.length>60000 || !/^[0-9]{1,3}$/.test(data.mid || ''))return json({code:'invalid_offer'},400);
        if(r.ended)return json({code:'session_ended'},410);
        step='session';const api=new Realtime(this.env);
        r.sfuSessionId=await api.createSession();r.mid=data.mid;await this.save();
        if(r.ended){r.mid=null;await this.save();throw new Error('session_ended');}
        step='publish';
        const result=await api.publish(r.sfuSessionId,data.sessionDescription,data.mid);
        step='validate_answer';
        const track=result.tracks?.find(t=>t.trackName===TRACK && !t.errorCode);
        if(result.errorCode || !track || result.sessionDescription?.type!=='answer' || typeof result.sessionDescription.sdp!=='string'){const error=new Error('publish_failed');if(/^[a-z0-9_]{1,64}$/i.test(result.errorCode||''))error.safeCode=result.errorCode;throw error;}
        r.published=true; await this.save(); if(r.ended)throw new Error('session_ended');
        return json({sessionDescription:result.sessionDescription});
      } catch(error) {await this.end();return json({code:'sfu_publish_failed',step,upstreamStatus:Number.isInteger(error.status)?error.status:null,reason:error.safeCode||null},502);}
      finally {await this.finishOperation(r);}
    }
    if(path==='/start' && request.method==='POST') {
      if(!r.published || this.operation || r.adapters.length)return json({code:'invalid_session_state'},409);
      this.operation=true;
      try {
        const token=await callbackSessionToken(this.env.HEY_TAKANOSAN_CALLBACK_SECRET,r.id);
        const endpoint=`${this.env.HEY_TAKANOSAN_PUBLIC_ORIGIN.replace('https:','wss:')}/api/audio/${r.id}?token=${token}`;
        if(r.ended)throw new Error('session_ended');
        const result=await new Realtime(this.env).createAdapter(r.sfuSessionId,endpoint);
        r.adapters=result.created; await this.save();
        if(result.failed.length || result.created.length!==1 || r.ended)throw new Error('adapter_failed');
        return json({ready:true});
      }catch{await this.end();return json({code:'sfu_adapter_failed'},502);}
      finally{await this.finishOperation(r);}
    }
    if(path==='/end' && request.method==='POST'){await this.end();return json({ended:true});}
    return json({code:'not_found'},404);
  }
  async webSocketMessage(socket,message) {
    const r=this.record;
    if(!r || r.ended)return;
    const kind=socket.deserializeAttachment()?.kind;
    if(kind!=='audio' || !(message instanceof ArrayBuffer)){socket.close(1008,'Invalid message');return;}
    let wav,longWav;try{wav=this.window.push(message);longWav=this.longWindow.push(message);}catch{await this.end();return;}
    const capturedAt=Date.now();
    if(longWav&&!this.transcribing)this.ctx.waitUntil(this.transcribe(longWav,capturedAt));
    if(wav&&!this.inference)await this.assess(wav,'audio',capturedAt);
  }
  recentTranscript(){
    const now=Date.now();this.transcripts=this.transcripts.filter(x=>now-x.at<24000).slice(-3);
    return this.transcripts.reduce((text,x)=>mergeTranscript(text,x.text),'');
  }
  async transcribe(wav,capturedAt){
    this.transcribing=true;const r=this.record;
    try{
      const text=await transcribeAudio(this.env.AI,wav);
      if(!r||r.ended||Date.now()-capturedAt>20000)return;
      this.recentTranscript();const repeated=!!text&&this.transcripts.some(x=>x.text===text);
      if(text&&!repeated){this.transcripts.push({text,at:capturedAt});if(this.inference)this.pendingSemantic=capturedAt;else await this.assess(null,'context',capturedAt);}
    }catch{/* A later audio window may retry; recognized text stays in memory only. */}
    finally{this.transcribing=false;}
  }
  async assess(wav,source,capturedAt){
    const r=this.record;if(!r||r.ended||this.inference)return;
    this.inference=true;
    try {
      const context=this.recentTranscript();
      const assessment=await classifyAudio(this.env.AI,wav,context);
      if(!r.ended && Date.now()-capturedAt<(source==='context'?20000:8000) && assessment) {
        if(source==='audio'&&assessment.humanVoice>=.8)this.lastVoicedAt=Math.max(this.lastVoicedAt,capturedAt);
        const voiceDetected=source==='context'?(this.lastVoicedAt>0&&this.lastVoicedAt>=capturedAt-8000):assessment.humanVoice>=.8;
        const expression=voiceDetected?assessment.expression:null;
        const assessedAt=Date.now();
        const decayAnchorAt=voiceDetected?assessedAt:(this.assessment?.decayAnchorAt??this.assessment?.at??assessedAt);
        this.assessment={mode:assessment.mode,probabilities:assessment.probabilities,at:assessedAt,decayAnchorAt,source,applied:!!expression,voiceDetected};
        if(voiceDetected)r.mood=advanceMood(r.mood,{type:'voice'},Date.now());
        if(expression)r.mood=advanceMood(r.mood,{type:'reaction',expression},Date.now());
        if(voiceDetected||expression)await this.save();
        this.broadcast(this.snapshot());
      }
    }catch{if(!r.ended)this.broadcast({type:'processing-error'});}
    finally{
      this.inference=false;
      if(this.pendingSemantic!==null&&!r.ended){const at=this.pendingSemantic;this.pendingSemantic=null;this.ctx.waitUntil(this.assess(null,'context',at));}
    }
  }
  async webSocketClose(socket,code) {
    const kind=socket.deserializeAttachment()?.kind;
    if(code!==1006)try{socket.close();}catch{}
    if(this.record?.ended)return;
    if(kind==='browser')await this.end();
    else {this.window.reset();this.longWindow.reset();} // SFU may reconnect to its signed endpoint for 15 seconds.
  }
  async webSocketError(socket){await this.webSocketClose(socket,1006);}
  async finishOperation(record){
    this.operation=false;
    if(record.ended){await this.ending;await this.cleanup();}
  }
  end() {
    if(!this.record)return Promise.resolve();
    if(this.ending)return this.ending;
    const r=this.record;r.ended=true;
    this.ending=this.finishEnd();return this.ending;
  }
  async finishEnd(){
    this.window.reset();this.longWindow.reset();this.transcripts=[];this.lastVoicedAt=0;this.pendingSemantic=null;
    if(this.timer){clearInterval(this.timer);this.timer=null;}
    await this.save();this.broadcast({...this.snapshot(),type:'ended'});
    for(const socket of this.ctx.getWebSockets())try{socket.close(1000,'Session ended');}catch{}
    // In-flight allocation results must be registered before the record can be removed.
    if(!this.operation)await this.cleanup();
  }
  cleanup(){
    if(this.operation)return Promise.resolve();
    if(this.cleaning)return this.cleaning;
    this.cleaning=this.performCleanup().finally(()=>{this.cleaning=null;});return this.cleaning;
  }
  async performCleanup() {
    const r=this.record; if(!r)return;
    const api=new Realtime(this.env);r.cleanupAttempts++;
    try{r.adapters=await api.closeAdapters(r.adapters);}catch{/* Keep IDs for bounded retry. */}
    if(r.sfuSessionId&&r.mid)try{await api.closeTrack(r.sfuSessionId,r.mid);r.mid=null;}catch{}
    await this.save();
    if((r.adapters.length||r.mid)&&r.cleanupAttempts<4) await this.ctx.storage.setAlarm(Date.now()+r.cleanupAttempts*5000);
    else if(r.adapters.length||r.mid) { await this.ctx.storage.deleteAlarm(); /* Preserve only pending cleanup IDs for operator recovery. */ }
    else { await this.ctx.storage.deleteAll(); this.record=null; }
  }
  async alarm(){if(!this.record)return;if(this.record.ended)await this.cleanup();else if(this.ctx.getWebSockets('browser').length)await this.ctx.storage.setAlarm(Date.now()+ABANDONED_CHECK_INTERVAL);else await this.end();}
}
export class HeyTakanosanSharedState extends DurableObject {
  async fetch(){return json({code:'shared_milestone_pending'},503);}
}
