// All SDP signaling remains same-origin. SFU credentials and callback tokens stay on the server.
export async function connectAudioSession(stream, {onState, onError, signal} = {}) {
  let id, socket, peer, stopped=false, endSent=false, established=false, stage='session';
  const request = async (path, body) => {
    const response=await fetch(path,{method:'POST',credentials:'same-origin',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body??{})});
    if(!response.ok){const error=new Error('audio_request_failed');error.status=response.status;try{const data=await response.json();if(['sfu_publish_failed','sfu_adapter_failed'].includes(data.code))error.code=data.code;if(Number.isFinite(data.retryAfter)&&data.retryAfter>0&&data.retryAfter<=86400)error.retryAfter=data.retryAfter;}catch{}throw error;}
    return response.json();
  };
  async function stop() {
    stopped=true;socket?.close();peer?.close();
    if(id&&!endSent){endSent=true;await fetch(`/api/sessions/${id}/end`,{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:'{}'}).catch(()=>{});}
  }
  const aborted=()=>{void stop();}; signal?.addEventListener('abort',aborted,{once:true});
  try {
    ({id}=await request('/api/sessions'));
    if(stopped||signal?.aborted)throw new Error('aborted');
    stage='events';
    socket=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/api/sessions/${id}/events`);
    socket.addEventListener('message',event=>{
      let data;try{data=JSON.parse(event.data);}catch{return;}
      if(data.type==='state'||(established&&data.type==='ended'))onState?.(data);
      if(data.type==='ended'){if(established)onError?.('ended');void stop();}
      if(data.type==='processing-error')onError?.('processing');
    });
    socket.addEventListener('close',()=>{if(!stopped){if(established)onError?.('disconnected');void stop();}});
    socket.addEventListener('error',()=>{if(!stopped){if(established)onError?.('disconnected');void stop();}});
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('events_timeout')),10000);
      socket.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
      socket.addEventListener('error',()=>{clearTimeout(timer);reject(new Error('events_failed'));},{once:true});
      socket.addEventListener('close',()=>{clearTimeout(timer);reject(new Error('events_closed'));},{once:true});
    });
    stage='peer';
    peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]});
    const audio=stream.getAudioTracks()[0]; if(!audio)throw new Error('missing_microphone');
    const transceiver=peer.addTransceiver(audio,{direction:'sendonly'});
    const codecs=RTCRtpSender.getCapabilities?.('audio')?.codecs.filter(c=>c.mimeType.toLowerCase()==='audio/opus');
    if(codecs?.length)transceiver.setCodecPreferences(codecs);
    await peer.setLocalDescription(await peer.createOffer());
    await waitForIceGathering(peer,{signal});
    stage='publish';
    const result=await request(`/api/sessions/${id}/publish`,{sessionDescription:{type:peer.localDescription.type,sdp:peer.localDescription.sdp},mid:transceiver.mid});
    if(stopped)throw new Error('aborted');await peer.setRemoteDescription(result.sessionDescription);
    stage='peer';
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{peer.removeEventListener('connectionstatechange',changed);reject(new Error('peer_timeout'));},15000);
      const changed=()=>{if(peer.connectionState==='connected'){clearTimeout(timer);peer.removeEventListener('connectionstatechange',changed);resolve();}else if(['failed','closed'].includes(peer.connectionState)){clearTimeout(timer);peer.removeEventListener('connectionstatechange',changed);reject(new Error('peer_failed'));}};
      peer.addEventListener('connectionstatechange',changed);changed();
    });
    peer.addEventListener('connectionstatechange',()=>{if(!stopped&&['failed','closed','disconnected'].includes(peer.connectionState)){if(established)onError?.('disconnected');void stop();}});
    stage='adapter';
    await request(`/api/sessions/${id}/start`);
    if(stopped||signal?.aborted)throw new Error('aborted');
    established=true;
    return {stop:async()=>{signal?.removeEventListener('abort',aborted);await stop();}};
  } catch(error) { error.stage=stage; signal?.removeEventListener('abort',aborted);await stop();throw error; }
}

// Some browsers keep gathering after already finding a usable network candidate.
// Bound setup time without discarding those candidates; SDP stays in memory only.
export function waitForIceGathering(peer,{signal,timeoutMs=10000}={}) {
  if(signal?.aborted)return Promise.reject(new Error('aborted'));
  if(peer.iceGatheringState==='complete')return Promise.resolve();
  return new Promise((resolve,reject)=>{
    let timer;
    const done=error=>{
      clearTimeout(timer);
      peer.removeEventListener('icegatheringstatechange',changed);
      signal?.removeEventListener('abort',aborted);
      error?reject(error):resolve();
    };
    const changed=()=>{if(peer.iceGatheringState==='complete')done();};
    const aborted=()=>done(new Error('aborted'));
    peer.addEventListener('icegatheringstatechange',changed);
    signal?.addEventListener('abort',aborted,{once:true});
    timer=setTimeout(()=>{
      const hasCandidate=peer.localDescription?.sdp?.split(/\r?\n/).some(line=>line.startsWith('a=candidate:'))===true;
      done(hasCandidate?undefined:new Error('ice_gathering_timeout'));
    },timeoutMs);
    changed();
  });
}
