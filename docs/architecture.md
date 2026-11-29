# 構成と境界

## 今あるもの

ブラウザ → Static Assets（ローカル開発サーバーでも同じpublicを配信）。マイクはWeb Audio Analyserへ接続し、波形のみ描画する。音声のネットワーク送信なし。動作見本の固定イベント → 純粋な表情reducer → キャラクターと収集表示。通常の収集状態は端末のlocalStorageに許可された表情IDのみ保存する。毎回の表示表情は無表情から始める。開発用の動作見本で増えた収集は保存しない。

音声セッションDO、同一originのpublish/start/events/end、SFU signaling/adapter、署名callback、Clef判定まで配線済み。local設定はremote AIなし・live無効のためhealth以外のAPIは503。実ネットワーク接続は未検証で、詳細はaudio-poc.md。

## 目標構成（未接続）

```mermaid
flowchart LR
  B[Browser microphone] -->|WebRTC Opus| S[Realtime SFU]
  W[hey-takanosan Worker] -->|authenticated signaling| S
  S --> A[WebSocket Adapter]
  A -->|protobuf / PCM| D[HeyTakanosanAudioSession]
  D -->|bounded WAV| C[Clef-omni]
  C -->|validated decision| D
  D --> P[Private mood state]
  D --> G[HeyTakanosanSharedState]
  P --> B
  G -->|shared snapshots| B
  G --> E[hey_takanosan_mood]
  E --> Q[Server-side aggregation]
  Q --> T[Takano Status]
```

通常版は音声セッションごとの状態。共有版のみ世界に1つの共有DOへ判定イベントを送る。音声を共有DO・Analyticsへ渡さない。DOの永続データは必要最小限の状態・時刻・版に限定し、音声バッファはメモリのみ。AI確信度をブラウザへ返さない。

公開版で必要なAPI案: `POST /api/sessions`（認証・全体quota確認）、session所有者に限定したpublish signaling、adapterからのみアクセス可能な署名付きwss endpoint、状態購読、明示終了。現在これらのルートは開放しない。endpointの秘密を含むadapter応答をブラウザへ転送しない。

token失効・切断・120秒終了・上流エラーのすべてでcloseを試行する。部分成功で確保したadapter IDを失わない。音声のsequence/timestampを使って重複・不連続を検知し、古いPCMを新しい判定に混ぜない。再接続15秒を超えた場合は再作成が必要。ライフサイクルのコードとローカルテストを追加済み。実SFUでの失敗・再接続・cleanup受入はM1の未完タスク。
