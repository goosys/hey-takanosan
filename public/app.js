import {receiveMoodState,migrateLegacyCollection,criteriaValues,criteriaDisplayPercent,selectCollectedExpression,resetCollection,sanitizePeaks,updatePeaks} from './collection.js';
import { audioFailureMessage } from './audio-errors.js';
import { expressions, initialMood, advanceMood, sanitizeCollection } from './mood.js';
import {character} from './character.js';
import {updatePortrait,revealThumbnails} from './artwork-view.js';
import { connectAudioSession } from './audio-client.js';
const storageKey = 'hey-takanosan-collection-v2';
const peaksKey='hey-takanosan-criteria-peaks';
let peaks=sanitizePeaks(null);try{peaks=sanitizePeaks(JSON.parse(localStorage.getItem(peaksKey)));}catch{}
let saved = [];
try { const stored=localStorage.getItem(storageKey);saved=stored===null?migrateLegacyCollection(JSON.parse(localStorage.getItem('hey-takanosan-collection'))):sanitizeCollection(JSON.parse(stored)); } catch { saved = ['neutral']; }
let state = initialMood(0, saved), demoStart = null, demoTimer, demoStep = 0;
const portrait = document.querySelector('#portrait'), collection = document.querySelector('#collection');
function render() {
  const probabilities=demoStart===null?criteriaValues(state.assessment):null;
  updatePortrait(portrait,state.expression);
  document.querySelector('#collection-count').textContent = `${state.unlocked.length} / 9`;
  if(!collection.children.length){collection.innerHTML = expressions.map(([id, name]) => {
    const found = state.unlocked.includes(id), active = state.expression === id;
    const selectable=found&&!stream&&!busy&&demoStart===null;
    const probability=probabilities?.[id],displayPercent=criteriaDisplayPercent(probability),percent=`${displayPercent??0}%`;
    return `<figure class="moment ${found ? 'unlocked' : 'locked'} ${active ? 'current' : ''}" ${active ? 'aria-current="true"' : ''}><div class="thumb">${character(id)}${'<span class="lock" aria-label="未取得"><svg viewBox="0 0 20 24" aria-hidden="true"><path d="M5 10V7a5 5 0 0 1 10 0v3"/><rect x="2" y="10" width="16" height="12" rx="2"/><path d="M10 14v4"/></svg></span>'}</div><figcaption>${name}</figcaption><div class="criteria-readout"><span class="criteria-track"><meter min="0" max="1" value="${(displayPercent??0)/100}" aria-label="${name}の判定確率" ${probability===undefined?'data-pending="true"':''}></meter>${`<span class="criteria-peak criteria-peak-${criteriaDisplayPercent(peaks[id])}" role="img" aria-label="${name}の過去最大 ${criteriaDisplayPercent(peaks[id])}%" title="過去最大 ${criteriaDisplayPercent(peaks[id])}%"></span>`}</span><output aria-label="${name}の判定確率の数値">${percent}</output></div>${selectable?`<button type="button" class="collection-select" data-expression="${id}" aria-label="${name}の立ち絵を表示" aria-pressed="${active}"></button>`:''}</figure>`;
  }).join('');revealThumbnails(collection);}
  expressions.forEach(([id,name],index)=>{
    const card=collection.children[index],found=state.unlocked.includes(id),active=state.expression===id;
    card.classList.toggle('unlocked',found);card.classList.toggle('locked',!found);card.classList.toggle('current',active);
    if(active)card.setAttribute('aria-current','true');else card.removeAttribute('aria-current');
    const lock=card.querySelector('.lock');if(lock)lock.hidden=found;
    const value=criteriaDisplayPercent(probabilities?.[id])??0;
    const meter=card.querySelector('meter');meter.value=value/100;meter.toggleAttribute('data-pending',probabilities?.[id]===undefined);
    card.querySelector('output').textContent=`${value}%`;
    const peak=card.querySelector('.criteria-peak'),maximum=criteriaDisplayPercent(peaks[id]);
    peak.className=`criteria-peak criteria-peak-${maximum}`;peak.setAttribute('aria-label',`${name}の過去最大 ${maximum}%`);peak.title=`過去最大 ${maximum}%`;
    const selectable=found&&!stream&&!busy&&demoStart===null;let button=card.querySelector('.collection-select');
    if(selectable&&!button){button=document.createElement('button');button.type='button';button.className='collection-select';button.dataset.expression=id;button.setAttribute('aria-label',`${name}の立ち絵を表示`);card.append(button);}
    if(button){button.hidden=!selectable;button.setAttribute('aria-pressed',String(active));}
  });
  if (demoStart === null) try { localStorage.setItem(storageKey, JSON.stringify(state.unlocked)); } catch { /* Storage unavailable: retain in memory. */ }
}
collection.addEventListener('click',event=>{
  const button=event.target.closest?.('button[data-expression]');
  if(!button)return;
  const id=button.dataset.expression,next=selectCollectedExpression(state,id,{listening:!!stream,preparing:busy,demo:demoStart!==null});
  if(next===state)return;state=next;render();collection.querySelector(`[data-expression="${id}"]`)?.focus({preventScroll:true});
});
const demoButton = document.querySelector('#demo');
demoButton.addEventListener('click', () => {
  if (demoStart !== null) {
    clearInterval(demoTimer); demoStart = null; state = initialMood(0, saved);
    demoButton.textContent = '表情の動作見本を再生'; render(); return;
  }
  state = initialMood(0); demoStart = performance.now(); demoStep = 0; render();
  demoButton.textContent = '表情の動作見本を停止';
  const fixture = ['pleased', 'shy', 'surprised', 'confused', 'afraid', 'sad', 'teary', 'crying'];
  demoTimer = setInterval(() => {
    const elapsed = performance.now() - demoStart;
    if (demoStep < fixture.length && elapsed >= (demoStep + 1) * 8000) {
      state = advanceMood(state, { type: 'reaction', expression: fixture[demoStep++] }, elapsed);
    }
    state = advanceMood(state, 'tick', elapsed); render();
    // This explicit fixture is development-only; idle returns to neutral.
  }, 250);
});
const help = document.querySelector('#help-dialog');
document.querySelector('#help-open').addEventListener('click', () => {document.querySelector('#collection-reset-status').hidden=true;help.showModal();});
document.querySelector('#help-close').addEventListener('click', () => help.close());
document.querySelector('#collection-reset').addEventListener('click',()=>{
  if(!window.confirm('この端末の「見せてくれた表情」をリセットしますか？ マイクは停止します。'))return;
  disposed=true;if(demoStart!==null)demoButton.click();stopMic();
  const notice=document.querySelector('#collection-reset-status');
  try{state=resetCollection(localStorage,storageKey);saved=state.unlocked;peaks=sanitizePeaks(null);stateRevision=0;render();status.textContent='マイクはオフです';notice.textContent='見せてくれた表情をリセットしました。';}
  catch{notice.textContent='保存を更新できないため、リセットできませんでした。';}
  notice.hidden=false;
});
let stream, audioContext, analyser, frame, busy = false, disposed = false, captureReady=false;
let audioSession, audioAbort, audioReady = false, stateRevision = 0;
revealThumbnails(collection);
fetch('/api/health').then(r=>r.ok?r.json():null).then(health=>{audioReady=health?.ready===true;document.querySelector('.development').hidden=audioReady;}).catch(()=>{});
function receiveState(data) {
  if(!captureReady || !stream || audioAbort?.signal.aborted || data.revision<stateRevision)return;
  const next=receiveMoodState(state,data,true);if(next===state)return;
  stateRevision=data.revision;state=next;peaks=updatePeaks(peaks,data.assessment);try{localStorage.setItem(peaksKey,JSON.stringify(peaks));}catch{}render();saved=state.unlocked;
}
const micButton = document.querySelector('#microphone'), status = document.querySelector('#mic-status');
const canvas = document.querySelector('#wave'), brush = canvas.getContext('2d');
function draw() {
  const width = canvas.width = Math.round(canvas.clientWidth * devicePixelRatio), height = canvas.height = Math.round(57 * devicePixelRatio);
  brush.clearRect(0, 0, width, height); brush.strokeStyle = '#b59bcd'; brush.lineWidth = 1.3 * devicePixelRatio; brush.beginPath();
  let data;
  if (captureReady && analyser) { data = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(data); }
  for (let x = 0; x < width; x++) { const value = data ? (data[Math.floor(x / width * data.length)] - 128) / 128 : 0; const y = height / 2 + value * height * .45; x ? brush.lineTo(x, y) : brush.moveTo(x, y); }
  brush.stroke(); document.querySelector('.wave-mirror').style.backgroundImage = `url(${canvas.toDataURL()})`; if (captureReady && stream) frame = requestAnimationFrame(draw);
}
function setConnecting(value){
  micButton.classList.toggle('is-connecting',value);micButton.setAttribute('aria-busy',String(value));status.classList.toggle('is-connecting',value);
}
function stopMic() {
  captureReady=false;setConnecting(false);
  audioAbort?.abort();audioAbort=null;void audioSession?.stop();audioSession=null;
  if (frame) cancelAnimationFrame(frame);
  stream?.getTracks().forEach(track => track.stop()); stream = null; analyser = null;
  audioContext?.close().catch(() => {}); audioContext = null;
  micButton.setAttribute('aria-pressed', 'false'); micButton.setAttribute('aria-label', 'マイクをオンにする'); draw();render();
}
micButton.addEventListener('click', async () => {
  if (busy) return;
  if (stream) { stopMic(); status.textContent = 'マイクをオフにしました。'; return; }
  busy = true;captureReady=false;micButton.disabled = true;disposed = false;status.textContent='接続準備中です。';setConnecting(true);render();draw();
  let phase='microphone';
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
    const acquired = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
    if (disposed) { acquired.getTracks().forEach(t => t.stop()); return; }
    acquired.getAudioTracks().forEach(track=>{track.enabled=false;});
    phase='capture';
    const AudioContextClass=window.AudioContext || window.webkitAudioContext;
    stream = acquired; audioContext = new AudioContextClass(); await audioContext.resume();
    if(disposed){stopMic();return;}
    analyser = audioContext.createAnalyser(); analyser.fftSize = 1024; audioContext.createMediaStreamSource(stream).connect(analyser);
    stream.getAudioTracks()[0].addEventListener('ended', () => { stopMic(); status.textContent = 'マイクとの接続が切れました。'; });

    if(audioReady){
      if(demoStart!==null)demoButton.click();
      stateRevision=0;state=initialMood(0,saved);render();phase='connection';status.textContent='接続しています。';audioAbort=new AbortController();
      audioSession=await connectAudioSession(stream,{signal:audioAbort.signal,onState:receiveState,onError:reason=>{
        if(reason==='processing'){status.textContent='音声の処理が遅れています。';return;}
        stopMic();status.textContent=reason==='ended'?'マイクはオフです':'接続が切れました。';
      }});
      if(disposed||!stream){stopMic();return;}status.textContent='マイクはオンです';
    }else{status.textContent='波形を確認中。音声AIへの送信はありません。';}
    if(disposed||!stream){stopMic();return;}
    stream.getAudioTracks().forEach(track=>{track.enabled=true;});captureReady=true;
    micButton.setAttribute('aria-pressed','true');micButton.setAttribute('aria-label','マイクをオフにする');draw();render();
  } catch (error) {
    stopMic(); if(!disposed)status.textContent = audioFailureMessage(error,phase);
  } finally { busy = false;micButton.disabled = false;setConnecting(false);render(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { disposed = true; stopMic(); status.textContent = '画面を離れたためマイクをオフにしました。'; } });
window.addEventListener('pagehide', () => { disposed = true; stopMic(); clearInterval(demoTimer); });
render(); draw();
