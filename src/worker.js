import { json } from './http.js';
import { liveReady, ownerIdentity, validCallback, browserIdentity } from './security.js';
export { HeyTakanosanAudioSession, HeyTakanosanSharedState } from './audio-session.js';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export default {
  async fetch(request,env) {
    const path=new URL(request.url).pathname;
    const callback=/^\/api\/audio\/[^/]+$/.test(path);
    const publicMode=env.HEY_TAKANOSAN_STAGING_AUTH==='public';
    let auth;
    if(publicMode && !callback){try{auth=await browserIdentity(request,env,request.method==='GET'&&(!path.startsWith('/api/')||path==='/api/health'));}catch{return json({code:'session_cookie_required'},401);}}
    const response=await handle(request,env);
    if(response.status===101 || !publicMode || callback)return response;
    const headers=new Headers(response.headers);headers.set('Cache-Control','no-store');if(auth?.cookie)headers.append('Set-Cookie',auth.cookie);
    return new Response(response.body,{status:response.status,headers});
  }
};
async function handle(request,env) {
    const url=new URL(request.url),path=url.pathname;
    if(path==='/api/health' && request.method==='GET')return json({project:'hey-takanosan',stage:'audio-integration',ready:liveReady(env),audioAI:liveReady(env)?'configured-not-verified':'not-connected',shared:'not-implemented'});
    if(path.startsWith('/api/')) {
      if(!liveReady(env))return json({code:'HEY_TAKANOSAN_LIVE_NOT_READY'},503);
      const audio=/^\/api\/audio\/([^/]+)$/.exec(path);
      if(audio) {
        if(!uuid.test(audio[1]) || request.method!=='GET')return json({code:'not_found'},404);
        if(!await validCallback(env.HEY_TAKANOSAN_CALLBACK_SECRET,audio[1],url.searchParams.get('token')))return json({code:'unauthorized'},401);
        if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json({code:'websocket_required'},426);
        return env.HEY_TAKANOSAN_AUDIO_SESSION.getByName(`hey-takanosan-session-${audio[1]}`).fetch(new Request('https://session/audio',{headers:{Upgrade:'websocket'}}));
      }
      if(url.origin!==env.HEY_TAKANOSAN_PUBLIC_ORIGIN || request.headers.get('Origin')!==url.origin)return json({code:'origin_not_allowed'},403);
      let owner;try{owner=await ownerIdentity(request,env);}catch{return json({code:'unauthorized'},401);}
      if(path==='/api/sessions' && request.method==='POST') {
        const id=crypto.randomUUID();
        await env.HEY_TAKANOSAN_AUDIO_SESSION.getByName(`hey-takanosan-session-${id}`).initialize(owner,id);
        return json({id},201);
      }
      const match=/^\/api\/sessions\/([^/]+)\/(publish|start|events|end)$/.exec(path);
      if(!match || !uuid.test(match[1]))return json({code:'not_found'},404);
      const headers=new Headers({'X-Hey-Takanosan-Owner':owner});
      for(const name of ['Content-Type','Upgrade'])if(request.headers.has(name))headers.set(name,request.headers.get(name));
      // No browser-chosen SFU session or adapter endpoint is ever accepted.
      return env.HEY_TAKANOSAN_AUDIO_SESSION.getByName(`hey-takanosan-session-${match[1]}`).fetch(new Request(`https://session/${match[2]}`,{method:request.method,headers,body:request.body,duplex:'half'}));
    }
    const response=await env.ASSETS.fetch(request),headers=new Headers(response.headers);
    headers.set('Permissions-Policy','microphone=(self), camera=()');
    const socketOrigin=`${url.protocol==='https:'?'wss:':'ws:'}//${url.host}`;
    headers.set('Content-Security-Policy',`default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' ${socketOrigin}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`);
    headers.set('Referrer-Policy','no-referrer');headers.set('X-Content-Type-Options','nosniff');
    return new Response(response.body,{status:response.status,headers});
}
