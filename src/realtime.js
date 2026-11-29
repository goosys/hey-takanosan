export const TRACK = 'hey-takanosan-microphone';
export function adapterRequest({ sessionId, endpoint }) {
  const url = new URL(endpoint);
  if (url.protocol !== 'wss:' || ['localhost','127.0.0.1','[::1]'].includes(url.hostname)) throw new Error('Public wss endpoint required');
  if (typeof sessionId !== 'string' || !sessionId) throw new Error('Publication session required');
  return { tracks: [{location:'remote',sessionId,trackName:TRACK,endpoint,outputCodec:'pcm'}] };
}
export function inspectAdapterResults(result) {
  if (!Array.isArray(result?.tracks) || !result.tracks.length) throw new Error('Missing adapter results');
  return { created:result.tracks.filter(t=>t.adapterId&&!t.errorCode).map(t=>t.adapterId), failed:result.tracks.filter(t=>t.errorCode||!t.adapterId).map(t=>t.errorCode||'missing_adapter_id') };
}
export class Realtime {
  constructor(env, transport = fetch) { this.env = env; this.transport = transport; }
  async call(path, body, method = 'POST') {
    const transport=this.transport;
    const response = await transport(`https://rtc.live.cloudflare.com/v1/apps/${encodeURIComponent(this.env.HEY_TAKANOSAN_SFU_APP_ID)}${path}`, {
      method, headers:{Authorization:`Bearer ${this.env.HEY_TAKANOSAN_SFU_APP_SECRET}`,'Content-Type':'application/json'},
      ...(body === undefined ? {} : {body:JSON.stringify(body)}), signal:AbortSignal.timeout(10000)
    });
    // Bounded upstream responses; never log or return endpoint credentials to clients.
    const reader = response.body.getReader(); let size = 0, text = ''; const decoder = new TextDecoder();
    try { while (true) { const {done,value} = await reader.read(); if (done) break;
      size += value.length; if (size > 131072) throw new Error('sfu_response_too_large'); text += decoder.decode(value,{stream:true});
    }} finally { await reader.cancel().catch(()=>{}); }
    let result;try{result=JSON.parse(text + decoder.decode());}catch{const error=new Error('sfu_invalid_response');error.status=response.status;throw error;}
    if(!response.ok){const error=new Error('sfu_unavailable');error.status=response.status;if(/^[a-z0-9_]{1,64}$/i.test(result.errorCode||''))error.safeCode=result.errorCode;throw error;}
    return result;
  }
  async createSession() { const r = await this.call('/sessions/new'); if (!r.sessionId) throw new Error('sfu_session'); return r.sessionId; }
  async publish(sessionId, offer, mid) {
    return this.call(`/sessions/${encodeURIComponent(sessionId)}/tracks/new`,{sessionDescription:offer,tracks:[{location:'local',mid,trackName:TRACK}]});
  }
  async createAdapter(sessionId, endpoint) { return inspectAdapterResults(await this.call('/adapters/websocket/new',adapterRequest({sessionId,endpoint}))); }
  async closeAdapters(ids) {
    if (!ids.length) return [];
    const r = await this.call('/adapters/websocket/close',{tracks:ids.map(adapterId=>({adapterId}))});
    return ids.filter(id => !r.tracks?.some(t=>t.adapterId===id && !t.errorCode));
  }
  async closeTrack(sessionId, mid) {
    const r = await this.call(`/sessions/${encodeURIComponent(sessionId)}/tracks/close`,{force:true,tracks:[{mid}]},'PUT');
    if (r.errorCode || !r.tracks?.some(t=>t.mid===mid && !t.errorCode)) throw new Error('sfu_close_track');
  }
}
