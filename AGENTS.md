# hey-takanosan development rules

## Non-negotiable concept

Takanoさんへの酷い言葉で表情を集めるアプリでは絶対にない。酷い言葉はすべてnoneに振り分け、表示・過去最大・解除に利用しない。Takanoさんへの励ましが届けば届くほど、うれしさと安心で感極まって勝手に泣いてしまう。sad/afraid/teary/cryingを攻撃への反応に定義してはならない。優しさへの戸惑い・照れ・驚き・不安・緩む寂しさ・感涙として扱う。悪意を収集解除や最大値表示へ渡さない。このルールは古い仕様・元プロンプト・参考記事より優先する。


Project-specific names must retain hey-takanosan. Only use hey_takanosan / HeyTakanosan for identifier restrictions. Never abbreviate the codename. Generic src/public/audio directories stay generic. Environment variables and binding names have no project-name prefix (PUBLIC_ORIGIN, LIVE_ENABLED, AUDIO_SESSION, SFU_APP_SECRET, etc.); Worker/class/storage names retain hey-takanosan/HeyTakanosan.

Implement normal edition, then shared edition, then monitoring. Preserve docs/specification.md. No game scores, public transcript UI, rewards or DNS features. Use ASR context internally only; never broadcast transcript/decision diagnostics, log them to the browser console, persist transcripts or send them to Workers logs. Never infer encouragement from microphone volume. Simulation must be visibly labeled.

Run npm test and npm run check after behavior changes. Keep docs/plan.md honest about disconnected integrations. No audio, SDP, tokens or credentials in storage/logs. External creation and deployment require confirmed account, permission, exposure and budget. Do not add a deploy command until that review is concrete.

Product copy must stay functional and minimal. Do not invent taglines, character dialogue, emotional relationship framing, or narration explaining the ending. Convey reactions through expressions. Keep development simulation outside the primary flow and clearly labeled. Original artwork/copy unavailable in the cached source must remain recorded as unverified.

Follow the current public specification docs/specification.md. The original conversation archive is private, local-only and excluded from Git. Exactly nine approved expressions; happiness is subtle, never a broad smile. Collection labels remain visible while locked, illustrations greyed out, progress persists locally. Completion must never stop mood updates or force tears. Keep the adopted character and PC/mobile composition. Generated-reference UI artifacts (speech bubbles, rewards, 0/9) are explicitly excluded.

Do not reintroduce the removed main-screen copy beginning あなたの声で, 話して励ましてください, or 沈黙が. Microphone off must have a slashed icon and subdued non-glowing styling; it remains clickable. On uses the normal icon and purple glow, driven by actual aria-pressed state.

Visible and browser-page titles have no trailing Japanese full stop. Site typography uses Google Fonts Zen Maru Gothic (400/500/700), including buttons. Preserve user-requested typography changes.

Staging authentication must be dedicated to hey-takanosan. Never reuse another project's token, Access application, or organization domain without explicit user instruction. User explicitly removed Basic authentication and the hourly session limit. Public entry must require no login/password; anonymous signed cookies isolate sessions. User subsequently removed all application-imposed usage limits: no daily/hourly/session-count/concurrent-session/duration/inference-count/total-bytes quotas. Do not reintroduce them. Keep bounded packets/windows, single in-flight inference, stale-result rejection and cleanup of stopped/disconnected sessions.

Collection must never unlock from idle/client timers or failed/stopped sessions. Only collect valid fresh server probabilities while live capture is active. Latest regression correction: hasInput/voiceDetected/applied must not veto raw probability >=0.60 unlocks; do not re-evaluate repeated/older assessment timestamps. Verified vocal activity remains required for internal mood updates. Without speech, decay visible probabilities by five percentage points every fifteen seconds and return to neutral at all zero; never automatically fall through sad/teary/crying. Legacy v1 silence unlocks have ambiguous provenance; keep their old storage entry for recovery.

User explicitly requested criteria values on expression cards for activity feedback. Show actual validated per-criterion probabilities as meters/percentages, for every valid model response, even when not adopted as a facial reaction. Keep unapplied reference values visible without a criteria status/timestamp/preview line; never hide all values behind the voice/acceptance gate. Never synthesize values or treat these as a game score. Probability display alone must not unlock expressions.

Display criteria probabilities in five-percent steps (nearest 5%, including meter length). Preserve unrounded model values for expression decisions.

The large character and collection cursor must use the same current expression. When valid criteria are displayed, both follow the largest visible expression probability, including reference values and locked cards. Display selection must not unlock cards. Latest user rule permits manual portrait preview only from collected cards while the microphone is stopped; disable it during setup/capture and never unlock from preview.

Audio windows use one second for the first non-silent inference, then two seconds. Preserve packet carry-over and reset behavior; do not restore the four-second startup delay without a measured quality reason.

Use 8-second ASR windows with 2-second overlap alongside short audio. Prompts follow the user-supplied Qiita prototype with separate positivity/negativity/abuse/encouragement/support measures. Require verified vocal activity for mood updates; repeated ASR text is not new speech. Microphone tracks must remain muted and wave animation stopped until SFU/WebRTC/adapter setup is ready.

Cursor and large portrait must follow the maximum among all nine visible reaction probabilities, including unapplied/reference values and locked cards; hidden none, confidence, semantic checks, voice gates and unlock status must not override that display selection. Keep the current expression on a tied maximum, otherwise use deterministic order. Retain distributions through silent decay; clear percentages when previewing manually. Show a connecting ring (reduced-motion aware) while setup is busy; keep capture muted and wave flat.

Reference probabilities remain visible and drive the portrait/cursor by the same visible maximum rule. Retain distributions until silent decay reaches zero; do not clear fresh reference values merely because no voice was confirmed.

Provide a discreet collection reset button in the help dialog. Confirm before resetting, stop microphone/demo, restore neutral-only collection, and clear legacy progress so it cannot reappear.

Latest collection rules in docs/collection-rules.md override all older unlock/idle statements: unlock only raw probability >=0.60 (inclusive); maximum cursor does not unlock; silent values decay 5 percentage points every fifteen seconds, reaching neutral at all zero. Do not clear the distribution after four seconds. Non-voice responses must not restart decay.

Persist per-expression historical raw probability maxima locally, display historical maxima only as gold peak markers alongside the live purple meters. Always show current percentages, initially zero; reset peaks with collection reset. Never record development demo peaks.

Peak history is shown only as a vertical marker, without visible maximum text. Use stylesheet classes for marker positions; inline style attributes are blocked by CSP. Desktop uses left-column portrait with microphone overlay and viewport-height right collection; preserve mobile layout.

Unlock at raw probability >=0.60 (inclusive). Remove the entire criteria status/timestamp/preview line. Disable transcript and decision debug broadcasts and browser console logging; keep internal ASR for inference only.

Artwork policy: preserve all source images non-destructively in assets/archive and generated originals in assets/hey-takanosan-generated-v2. Serve compact WebP derivatives only: hero target <=200KB at 768x1152, thumbnail <=30KB at 360x264. Current assets are ~46–49KB/~8–9KB; do not regress to megabyte UI-screenshot assets. Keep same character/pose and generate all nine background-inclusive portraits, with matching face crops and soft edge blending.

The user-facing collection heading and accessible section name are 見せてくれた表情. Internal collection naming may remain unchanged.

Keep initial nine-card geometry in HTML to prevent layout shifts. Do not rebuild portrait/card images on every state update; decode replacements before crossfade, retain previous artwork until ready, and respect prefers-reduced-motion. Hide development UI initially to avoid health-response layout jumps.

Tears must not trigger from greetings/questions (元気ですか) or one mild encouragement. Require clear support plus repeated distinct encouragement evidence before allowing teary/crying probabilities. Keep abuse=>none as higher priority. See docs/criteria-concept.md for current thresholds.

Reserve publication operations before any asynchronous body reads. Cancellation must retain session records until in-flight SFU allocations settle; record and clean up late IDs before deleting state. End/cleanup must be idempotent. Keep regression coverage for duplicate publish, cancellation during SFU/track/adapter allocation, and late cleanup failures.

Reaction criteria now use independent noul questions (reaction_<id>), including none. Do not normalize independent values to sum one. Preserve independent-noul mode through session snapshots and browser validation. Multiple high criteria can unlock together at >=60%. Do not transfer suppressed tear values to other expressions. See docs/noul-criteria.md.

Independent reaction_none alone must not zero other reaction values. Only the dedicated abusive exclusion may force all expressions to zero. Avoid ambiguous global No instructions in each noul question. Preserve this regression test.

Reaction prompt calibration: ask concrete semantic functions of the utterance with short affirmative examples, not unobservable facial evidence. Definitions live in src/reaction-prompts.js. Before claiming improved difficulty, evaluate fixed Japanese utterances on the actual model and distinguish text-only semantic tests from microphone E2E. See docs/prompt-calibration.md. Keep unlock >=60% until separately authorized to change it.

Latest user-approved unlock threshold is raw probability >=0.60, inclusive. This supersedes all previous 40% thresholds. Preserve existing unlocks, independent noul, cursor argmax and peak history.

Public repository: keep credentials, live deployment configs, raw conversation/operational notes, generated build state and image masters excluded. Use cloudflare.config.ts with cf CLI and the official Vite plugin; do not reintroduce Wrangler. Keep one Worker named hey-takanosan for production and Worker Previews; do not create a separate staging Worker. Use the owner’s own account/origins and target-specific secrets. Never force-add ignored files without explicit review. See docs/public-repository.md.
