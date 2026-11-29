import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
export default defineConfig({ plugins:[cloudflareTest({config:'./cloudflare.config.ts',miniflare:{bindings:{SFU_APP_ID:'test-only-app',SFU_APP_SECRET:'test-only-secret',CALLBACK_SECRET:'test-only-signing-key-with-at-least-32-chars',PUBLIC_ORIGIN:'https://hey-takanosan.example',AI:{testOnly:true}}}})],test:{include:['tests/runtime/*.spec.js'],testTimeout:15000} });
