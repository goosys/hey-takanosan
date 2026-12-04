import { bindings, defineConfig, exports } from 'cf/config';
import { loadEnv } from 'vite';

export default defineConfig(({ mode, isPreview }) => {
  const target = isPreview || mode === 'preview' ? 'preview' : mode === 'production' ? 'production' : 'development';
  const values = loadEnv(target, process.cwd(), ['PUBLIC_ORIGIN', 'LIVE_ENABLED', 'CUSTOM_DOMAIN']);
  const origin = values.PUBLIC_ORIGIN || '';
  const customDomain = target === 'production' ? values.CUSTOM_DOMAIN || '' : '';
  if (customDomain && origin !== `https://${customDomain}`) throw new Error('Production custom domain must match PUBLIC_ORIGIN');
  const live = target !== 'development' && values.LIVE_ENABLED === 'true';
  if (live && (!origin.startsWith('https://') || new URL(origin).origin !== origin)) {
    throw new Error('Live mode requires an exact HTTPS PUBLIC_ORIGIN for this target');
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
      // Platform metadata only; strip callback query tokens from logs and traces.
      // Never add audio, SDP, transcripts or credentials to custom logs/spans.
      observability: {
        enabled: true,
        redactQueryString: true,
        issues: { enabled: true },
        logs: { enabled: true, invocationLogs: true, headSamplingRate: 1 },
        traces: { enabled: true, headSamplingRate: 0.1 },
      },
      assets: { runWorkerFirst: true },
      env: {
        ASSETS: bindings.assets(),
        AI: target !== 'development' ? bindings.ai({}) : undefined,
        AUDIO_SESSION: bindings.durableObject({ worker: 'hey-takanosan', exportName: 'HeyTakanosanAudioSession' }),
        SHARED_STATE: bindings.durableObject({ worker: 'hey-takanosan', exportName: 'HeyTakanosanSharedState' }),
        LIVE_ENABLED: bindings.text(live ? 'true' : 'false'),
        PUBLIC_ORIGIN: bindings.text(origin),
        AUTH_MODE: bindings.text(target === 'development' ? 'local' : live ? 'public' : 'disabled'),
        SFU_APP_ID: live ? bindings.secret() : undefined,
        SFU_APP_SECRET: live ? bindings.secret() : undefined,
        CALLBACK_SECRET: live ? bindings.secret() : undefined,
      },
      exports: {
        HeyTakanosanAudioSession: exports.durableObject({ storage: 'sqlite' }),
        HeyTakanosanSharedState: exports.durableObject({ storage: 'sqlite' }),
      },
    },
  };
});
