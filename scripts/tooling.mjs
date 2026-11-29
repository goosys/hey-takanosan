import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
const [tool,...args]=process.argv.slice(2);
const targets={wrangler:'node_modules/wrangler/bin/wrangler.js',vitest:'node_modules/vitest/vitest.mjs'};
if(!targets[tool])throw new Error('Unsupported development tool');
const child=spawn(process.execPath,[targets[tool],...args],{stdio:'inherit',env:{...process.env,WRANGLER_REGISTRY_PATH:resolve('.wrangler/registry'),WRANGLER_LOG_PATH:resolve('.wrangler/logs'),WRANGLER_SEND_METRICS:'false',WRANGLER_SEND_ERROR_REPORTS:'false'}});
child.on('exit',code=>process.exit(code??1));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
