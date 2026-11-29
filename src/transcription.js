export const TRANSCRIPTION_MODEL='@cf/openai/whisper-large-v3-turbo';
export function audioBase64(bytes){
 let binary='';for(let at=0;at<bytes.length;at+=16384)binary+=String.fromCharCode(...bytes.subarray(at,at+16384));return btoa(binary);
}
export function transcriptionRequest(wav){
 if(!(wav instanceof Uint8Array)||wav.length<44||wav.length>1536044)throw new RangeError('Invalid bounded transcription WAV');
 return {audio:audioBase64(wav),task:'transcribe',language:'ja',vad_filter:true,condition_on_previous_text:false};
}
export function transcriptionText(result){
 if(typeof result?.text!=='string')return '';
 let text=result.text;
 if(Array.isArray(result.segments)&&result.segments.length){text=result.segments.filter(s=>typeof s.text==='string'&&(s.no_speech_prob===undefined||s.no_speech_prob<=.6)&&(s.avg_logprob===undefined||s.avg_logprob>=-1)&&(s.compression_ratio===undefined||s.compression_ratio<=2.4)).map(s=>s.text).join('');}
 return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,1200);
}
export async function transcribeAudio(ai,wav){return transcriptionText(await ai.run(TRANSCRIPTION_MODEL,transcriptionRequest(wav)));}
export function mergeTranscript(previous,next){
 for(let n=Math.min(previous.length,next.length,120);n>=4;n--)if(previous.endsWith(next.slice(0,n)))return (previous+next.slice(n)).slice(-1200);
 return [previous,next].filter(Boolean).join('\n').slice(-1200);
}
