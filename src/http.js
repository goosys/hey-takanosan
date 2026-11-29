export const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
export async function boundedJSON(request, max = 65536) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) throw new Error('content_type');
  const reader = request.body?.getReader(); if (!reader) throw new Error('body');
  const chunks = []; let length = 0;
  try { while (true) { const {done, value} = await reader.read(); if (done) break;
    length += value.length; if (length > max) throw new Error('body_too_large'); chunks.push(value);
  }} finally { await reader.cancel().catch(() => {}); }
  const bytes = new Uint8Array(length); let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
