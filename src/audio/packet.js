// SFU Packet: sequenceNumber=1, timestamp=2, payload=5. No media is persisted.
export function decodePacket(buffer) {
  const data = new Uint8Array(buffer);
  if (data.length > 32768) throw new RangeError('Packet too large');
  let offset = 0;
  function variable() {
    let value = 0, factor = 1;
    for (let i = 0; i < 5; i++) {
      if (offset >= data.length) throw new Error('Truncated varint');
      const byte = data[offset++]; value += (byte & 127) * factor;
      if (!(byte & 128)) { if (value > 0xffffffff) throw new Error('Varint overflow'); return value; }
      factor *= 128;
    }
    throw new Error('Varint overflow');
  }
  const result = {};
  while (offset < data.length) {
    const tag = variable(), field = tag >>> 3, wire = tag & 7;
    if (!field) throw new Error('Invalid field');
    if (wire === 0) { const value = variable(); if (field === 1) result.sequenceNumber = value; if (field === 2) result.timestamp = value; }
    else if (wire === 2) { const size = variable(); if (offset + size > data.length) throw new Error('Truncated payload');
      if (field === 5) result.payload = data.slice(offset, offset + size); offset += size;
    } else if (wire === 1 || wire === 5) { offset += wire === 1 ? 8 : 4; if (offset > data.length) throw new Error('Truncated field'); }
    else throw new Error('Unsupported wire type');
  }
  if (!result.payload || result.payload.length % 4) throw new Error('Invalid stereo PCM');
  return result;
}
export function pcmToWav(pcm,maxSeconds=4) {
  if(!Number.isFinite(maxSeconds)||maxSeconds<=0||maxSeconds>8||!(pcm instanceof Uint8Array)||!pcm.length||pcm.length%4||pcm.length>maxSeconds*192000)throw new RangeError('PCM exceeds bounded 48kHz stereo window');
  const out = new Uint8Array(44 + pcm.length), view = new DataView(out.buffer);
  const str = (at, value) => [...value].forEach((c, i) => out[at + i] = c.charCodeAt(0));
  str(0, 'RIFF'); view.setUint32(4, 36 + pcm.length, true); str(8, 'WAVE'); str(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
  view.setUint32(24, 48000, true); view.setUint32(28, 192000, true); view.setUint16(32, 4, true);
  view.setUint16(34, 16, true); str(36, 'data'); view.setUint32(40, pcm.length, true); out.set(pcm, 44); return out;
}
