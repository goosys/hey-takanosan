import { decodePacket, pcmToWav } from './packet.js';
const BYTES_PER_SECOND = 192000; // 48kHz/stereo/16bit
export class AudioWindow {
  constructor({initialSeconds=1,seconds=2,overlapSeconds=0}={}) {
    if(![initialSeconds,seconds].every(n=>Number.isFinite(n)&&n>0&&n<=8&&(n*BYTES_PER_SECOND)%4===0))throw new RangeError('Invalid bounded audio window');
    if(!Number.isFinite(overlapSeconds)||overlapSeconds<0||overlapSeconds>=Math.min(initialSeconds,seconds)||(overlapSeconds*BYTES_PER_SECOND)%4)throw new RangeError('Invalid audio overlap');
    this.overlap=overlapSeconds*BYTES_PER_SECOND;
    this.initialSize=initialSeconds*BYTES_PER_SECOND;this.steadySize=seconds*BYTES_PER_SECOND;this.reset();
  }
  reset() { this.size=this.initialSize; this.bytes = new Uint8Array(this.size); this.length = 0; this.sequence = null; this.timestamp = null; }
  push(message) {
    const packet = decodePacket(message);
    if (this.sequence !== null) {
      const difference = (packet.sequenceNumber - this.sequence) >>> 0;
      if (difference === 0 || difference >= 0x80000000) return null;
      if (difference !== 1) this.length = 0;
      if (packet.timestamp !== undefined && this.timestamp !== null && ((packet.timestamp - this.timestamp) >>> 0) >= 0x80000000) { this.length = 0; return null; }
    }
    if (!Number.isInteger(packet.sequenceNumber)) throw new Error('Missing audio sequence');
    this.sequence = packet.sequenceNumber; this.timestamp = packet.timestamp ?? null;
    const remaining = this.size - this.length, take = Math.min(remaining,packet.payload.length);
    this.bytes.set(packet.payload.subarray(0,take),this.length); this.length += take;
    if (this.length !== this.size) return null;
    const complete = this.bytes;
    // VAD is solely a cost filter. It never maps loudness to an emotion.
    const view = new DataView(complete.buffer); let energy = 0;
    for (let at=0;at<complete.length;at+=2) { const sample=view.getInt16(at,true)/32768; energy+=sample*sample; }
    const audible=Math.sqrt(energy/(complete.length/2))>=.006;
    if(audible)this.size=this.steadySize;
    this.bytes=new Uint8Array(this.size);this.length=this.overlap+packet.payload.length-take;
    if(this.overlap)this.bytes.set(complete.subarray(complete.length-this.overlap));
    if(this.length)this.bytes.set(packet.payload.subarray(take),this.overlap);
    return audible?pcmToWav(complete,8):null;
  }
}
