import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const files = ['src', 'public', 'scripts', 'tests'].flatMap(dir => readdirSync(dir, { recursive: true }).filter(f => /\.m?js$/.test(f)).map(f => `${dir}/${f}`));
for (const file of files) { const r = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' }); if (r.status) process.exit(r.status); }
console.log(`Checked ${files.length} JavaScript files`);
