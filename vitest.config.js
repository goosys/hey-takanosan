import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
export default defineConfig({ plugins:[cloudflareTest({wrangler:{configPath:'./wrangler.local.jsonc'},miniflare:{bindings:{HEY_TAKANOSAN_SFU_APP_ID:'test-only-app',HEY_TAKANOSAN_SFU_APP_SECRET:'test-only-secret',HEY_TAKANOSAN_CALLBACK_SECRET:'test-only-signing-key-with-at-least-32-chars',HEY_TAKANOSAN_PUBLIC_ORIGIN:'https://hey-takanosan.example',AI:{testOnly:true}}}})],test:{include:['tests/runtime/*.spec.js'],testTimeout:15000} });
