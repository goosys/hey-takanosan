import { bindings, defineConfig, exports } from 'cf/config';
import { loadEnv } from 'vite';

export default defineConfig(({ mode, isPreview }) => {
  const target = isPreview || mode === 'preview' ? 'preview' : mode === 'production' ? 'production' : 'development';
  const values = loadEnv(target, process.cwd(), 'HEY_TAKANOSAN_');
  const origin = values.HEY_TAKANOSAN_PUBLIC_ORIGIN || '';
  const customDomain = target === 'production' ? values.HEY_TAKANOSAN_CUSTOM_DOMAIN || '' : '';
  if (customDomain && origin !== `https://${customDomain}`) throw new Error('Production custom domain must match HEY_TAKANOSAN_PUBLIC_ORIGIN');
  const live = target !== 'development' && values.HEY_TAKANOSAN_LIVE_ENABLED === 'true';
  if (live && (!origin.startsWith('https://') || new URL(origin).origin !== origin)) {
    throw new Error('Live mode requires an exact HTTPS HEY_TAKANOSAN_PUBLIC_ORIGIN for this target');
  }
  return {
    worker: {
      // Previews belong to this Worker; never append a staging/preview suffix.
      name: 'hey-takanosan',
      entrypoint: './src/worker.js',
      compatibilityDate: '2026-11-29',
      domains: customDomain ? [{ hostname: customDomain, production: true, previews: false }] : [],
      workersDev: true,
      previewUrls: true,
      // Audio/transcript/token logging remains disabled by project policy.
      observability: { enabled: false },
      assets: { runWorkerFirst: true },
      env: {
        ASSETS: bindings.assets(),
        AI: target !== 'development' ? bindings.ai({}) : undefined,
        HEY_TAKANOSAN_AUDIO_SESSION: bindings.durableObject({ worker: 'hey-takanosan', exportName: 'HeyTakanosanAudioSession' }),
        HEY_TAKANOSAN_SHARED_STATE: bindings.durableObject({ worker: 'hey-takanosan', exportName: 'HeyTakanosanSharedState' }),
        HEY_TAKANOSAN_LIVE_ENABLED: bindings.text(live ? 'true' : 'false'),
        HEY_TAKANOSAN_PUBLIC_ORIGIN: bindings.text(origin),
        HEY_TAKANOSAN_AUTH_MODE: bindings.text(target === 'development' ? 'local' : live ? 'public' : 'disabled'),
        HEY_TAKANOSAN_SFU_APP_ID: live ? bindings.secret() : undefined,
        HEY_TAKANOSAN_SFU_APP_SECRET: live ? bindings.secret() : undefined,
        HEY_TAKANOSAN_CALLBACK_SECRET: live ? bindings.secret() : undefined,
      },
      exports: {
        HeyTakanosanAudioSession: exports.durableObject({ storage: 'sqlite' }),
        HeyTakanosanSharedState: exports.durableObject({ storage: 'sqlite' }),
      },
    },
  };
});
