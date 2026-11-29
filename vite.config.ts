import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  // Keep existing static JS/CSS/HTML names and CSP; no HTML rewriting.
  publicDir: './public',
  plugins: [cloudflare({ remoteBindings: false, inspectorPort: false })],
  build: { outDir: '.cloudflare/build', emptyOutDir: true },
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
});
