// Regression tests use mocked upstream APIs. The remaining A04 audit reproduction is explicitly labeled.
import {env} from 'cloudflare:workers';
import {runInDurableObject,runDurableObjectAlarm} from 'cloudflare:test';
import {it,expect,vi,afterEach} from 'vitest';
import {TRACK} from '../../src/realtime.js';
afterEach(()=>vi.restoreAllMocks());
const stub=()=>env.HEY_TAKANOSAN_AUDIO_SESSION.getByName(`hey-takanosan-audit-${crypto.randomUUID()}`);
const request=(path,body)=>new Request(`https://session/${path}`,{method:'POST',headers:{'X-Hey-Takanosan-Owner':'owner','Content-Type':'application/json'},body:JSON.stringify(body??{})});
it('rejects concurrent publish before body reading and allocates only one upstream session',async()=>{
 let allocations=0;
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input)=>{
  const path=new URL(String(input)).pathname;
  if(path.endsWith('/sessions/new'))return Response.json({sessionId:`audit-sfu-${++allocations}`});
  if(path.endsWith('/tracks/new'))return Response.json({sessionDescription:{type:'answer',sdp:'audit-answer'},tracks:[{trackName:TRACK,mid:'0'}]});
  if(path.endsWith('/tracks/close'))return Response.json({tracks:[{mid:'0'}]});
  throw Error('Unexpected outbound path');
 });
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 const statuses=await runInDurableObject(object,async(instance)=>{
  const body={sessionDescription:{type:'offer',sdp:'audit-offer'},mid:'0'};
  return Promise.all([instance.fetch(request('publish',body)),instance.fetch(request('publish',body))]).then(rs=>rs.map(r=>r.status));
 });
 expect(statuses).toEqual([200,409]);expect(allocations).toBe(1);await object.end();
});
it('cleans adapters allocated after end and retains the record until allocation settles',async()=>{
 let release;const pending=new Promise(resolve=>{release=resolve;});let started;const seen=new Promise(resolve=>{started=resolve;});const closed=[];
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{
  const path=new URL(String(input)).pathname;
  if(path.endsWith('/adapters/websocket/new')){started();await pending;return Response.json({tracks:[{adapterId:'audit-late-adapter'}]});}
  if(path.endsWith('/tracks/close'))return Response.json({tracks:[{mid:'0'}]});
  if(path.endsWith('/adapters/websocket/close')){closed.push(...JSON.parse(init.body).tracks.map(x=>x.adapterId));return Response.json({tracks:[{adapterId:'audit-late-adapter'}]});}
  throw Error('Unexpected outbound path');
 });
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 await runInDurableObject(object,async(instance)=>{instance.record.published=true;instance.record.sfuSessionId='audit-sfu';instance.record.mid='0';await instance.save();});
 await runInDurableObject(object,async(instance)=>{
  const start=instance.fetch(request('start'));await seen;await Promise.all([instance.end(),instance.end()]);expect(instance.record.ended).toBe(true);release();const response=await start;expect(response.status).toBe(502);
  expect(instance.record).toBeNull();
 });
 expect(closed).toEqual(['audit-late-adapter']);
});
it('audit: four cleanup failures stop retries while adapter ids remain',async()=>{
 vi.spyOn(globalThis,'fetch').mockImplementation(async()=>Response.json({tracks:[{adapterId:'audit-stuck',errorCode:'temporary'}]}));
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 await runInDurableObject(object,async(instance)=>{instance.record.adapters=['audit-stuck'];await instance.save();});
 await object.end();for(let i=0;i<3;i++)await runDurableObjectAlarm(object);
 const remaining=await runInDurableObject(object,async(instance,state)=>({adapters:instance.record.adapters,attempts:instance.record.cleanupAttempts,alarm:await state.storage.getAlarm()}));
 expect(remaining).toEqual({adapters:['audit-stuck'],attempts:4,alarm:null});
});

it('cleans a track published after cancellation and runs cleanup once for concurrent end requests',async()=>{
 let release;const pending=new Promise(resolve=>{release=resolve;});let signal;const seen=new Promise(resolve=>{signal=resolve;});let closed=0,created=0;
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input)=>{
  const path=new URL(String(input)).pathname;
  if(path.endsWith('/sessions/new')){created++;return Response.json({sessionId:'audit-late-sfu'});}
  if(path.endsWith('/tracks/new')){signal();await pending;return Response.json({sessionDescription:{type:'answer',sdp:'audit-answer'},tracks:[{trackName:TRACK,mid:'0'}]});}
  if(path.endsWith('/tracks/close')){closed++;return Response.json({tracks:[{mid:'0'}]});}
  throw Error('Unexpected outbound path');
 });
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 await runInDurableObject(object,async(instance)=>{
  const publish=instance.fetch(request('publish',{sessionDescription:{type:'offer',sdp:'audit-offer'},mid:'0'}));
  await seen;await Promise.all([instance.end(),instance.end()]);expect(instance.record.ended).toBe(true);
  release();expect((await publish).status).toBe(502);expect(instance.record).toBeNull();
 });
 expect(created).toBe(1);expect(closed).toBe(1);
});
it('invalid publish releases its operation so a subsequent valid attempt can connect',async()=>{
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 expect((await object.fetch(request('publish',{}))).status).toBe(400);
 expect(await runInDurableObject(object,async(instance)=>instance.operation)).toBe(false);
 await object.end();
});
it('does not publish when cancellation arrives during upstream session creation',async()=>{
 let release;const pending=new Promise(resolve=>{release=resolve;});let signal;const seen=new Promise(resolve=>{signal=resolve;});let published=0;
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input)=>{
  const path=new URL(String(input)).pathname;
  if(path.endsWith('/sessions/new')){signal();await pending;return Response.json({sessionId:'audit-session-without-track'});}
  if(path.endsWith('/tracks/new'))published++;
  throw Error('Unexpected outbound path');
 });
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 await runInDurableObject(object,async(instance)=>{
  const publish=instance.fetch(request('publish',{sessionDescription:{type:'offer',sdp:'audit-offer'},mid:'0'}));
  await seen;await instance.end();expect(instance.record.ended).toBe(true);release();
  expect((await publish).status).toBe(502);expect(instance.record).toBeNull();
 });
 expect(published).toBe(0);
});
it('retains a late adapter when close fails and recovers it through the cleanup alarm',async()=>{
 let release;const pending=new Promise(resolve=>{release=resolve;});let signal;const seen=new Promise(resolve=>{signal=resolve;});let attempts=0;
 vi.spyOn(globalThis,'fetch').mockImplementation(async(input)=>{
  const path=new URL(String(input)).pathname;
  if(path.endsWith('/adapters/websocket/new')){signal();await pending;return Response.json({tracks:[{adapterId:'audit-late-retry'}]});}
  if(path.endsWith('/tracks/close'))return Response.json({tracks:[{mid:'0'}]});
  if(path.endsWith('/adapters/websocket/close'))return Response.json({tracks:[{adapterId:'audit-late-retry',...(++attempts===1?{errorCode:'temporary'}:{})}]});
  throw Error('Unexpected outbound path');
 });
 const object=stub();await object.initialize('owner',crypto.randomUUID());
 await runInDurableObject(object,async(instance)=>{
  instance.record.published=true;instance.record.sfuSessionId='audit-sfu';instance.record.mid='0';await instance.save();
  const start=instance.fetch(request('start'));await seen;
  expect((await instance.fetch(request('start'))).status).toBe(409);
  await instance.end();release();expect((await start).status).toBe(502);
  expect(instance.record.adapters).toEqual(['audit-late-retry']);expect(await instance.ctx.storage.getAlarm()).not.toBeNull();
 });
 await runDurableObjectAlarm(object);expect(attempts).toBe(2);
 expect(await runInDurableObject(object,async(instance,state)=>state.storage.get('session'))).toBeUndefined();
});
