import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve('public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path.startsWith('/api/')) { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: '音声接続は準備中です。' })); }
  let file;
  try { file = resolve(root, '.' + decodeURIComponent(path === '/' ? '/index.html' : path)); } catch { res.writeHead(400); return res.end(); }
  if (!file.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try { const bytes = await readFile(file); res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Permissions-Policy': 'microphone=(self), camera=()' }); res.end(bytes); }
  catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(4173, '127.0.0.1', () => console.log('hey-takanosan preview: http://127.0.0.1:4173'));
