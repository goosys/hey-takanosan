# 構成と境界

## 実装済みの通常版

フレームワークなしのブラウザJavaScriptとCSSをStatic Assetsから配信する。public/app.jsが画面とマイク操作、public/collection.jsが判定値・収集・最大値・表示選択、public/artwork-view.jsが画像の読込と交換を担当する。端末には表情IDと過去最大確率のみ保存する。開発用動作見本は保存対象外。

```mermaid
flowchart LR
  B[Browser microphone] -->|WebRTC Opus| S[Realtime SFU]
  W[hey-takanosan Worker] -->|same-origin signaling| S
  S --> A[WebSocket Adapter]
  A -->|signed WebSocket / PCM| D[HeyTakanosanAudioSession]
  D -->|first 1s then 2s WAV| C[Clef-omni]
  D -->|8s WAV / 2s overlap| H[Whisper]
  H -->|in-memory context| D
  C -->|validated independent criteria| D
  D -->|owner WebSocket snapshots| B
```

Workerは匿名署名Cookieで所有者を分離し、origin照合後にPOST /api/sessionsと各セッションのpublish/start/events/endへ接続する。Adapter callbackはセッションに結び付いたHMAC署名で検証する。現在作成するcallback署名には利用時間の失効を設けず、終了済みセッションはDO側で拒否する。旧短命署名の検証互換は残る。

liveReadyはliveフラグに加え、公開HTTPS origin、専用秘密値、SFU設定、AI binding、publicモードを検証する。cloudflare.config.tsのdevelopmentではlive=false・AI bindingなしのためhealth以外のAPIは503であり、マイク波形と明示した動作見本を利用できる。cf CLIとViteを使い、同じhey-takanosan WorkerのproductionとWorker Previewsを切り替える。別のstaging Workerは作らない。初期の公開用設定もlive=false。詳細は[environments.md](environments.md)。実環境の設定値はGit対象外。

## 判定と保存

音声DOは短音声と長いASR窓を有界メモリで処理する。Clefは同時推論1、ASRは別に同時実行し、認識文更新時には文章による再判定を行う。重複認識文は新しい発話に数えない。

各reactionは独立noulであり合計を正規化しない。攻撃は全9表情0/none1へ除外し、涙の根拠不足では涙系だけ0にする。有効な9表情の確率は参考値も含めてブラウザへ返す。表示の最大値と機嫌更新の発声ゲート、収集解除の条件は分離する。詳細は[collection-rules.md](collection-rules.md)と[criteria-concept.md](criteria-concept.md)。

音声・認識文・SDP・トークン・認証情報は保存・ログ出力しない。認識文・判定のデバッグ配信も行わない。DO永続状態はセッション所有者・ID、機嫌と時刻、SFU/Adapterの回収用IDなどに限定する。音声バッファ、ASR文脈、判定分布はメモリ内に保持し、終了時に音声と文脈を破棄する。

## ライフサイクル

アプリによる回数・継続時間・総バイト数等の利用上限は設けない。有界パケット／窓、重複・不連続の検出、古い推論結果の破棄は維持する。ブラウザ切断・停止・失敗時に終了処理を行い、alarmで放棄されたセッションも回収する。

publishは本文の非同期読取り前に操作を予約する。終了は進行中のSFU/track/Adapter割当結果を記録するまで状態を保持し、遅れて確保されたリソースも回収する。end/cleanupは冪等で、回収失敗IDは有界再試行し、残るIDは復旧用に保持する。Adapter再接続時は音声窓をリセットする。固定15秒のアプリ側再接続期限は設けていない。

## 今後の構成

共有DOは現在503を返す土台のみで、判定から共有状態への接続・永続化・配信は未実装。Takano StatusとAnalytics Engineへの記録・集計・表示も未実装。通常版の受入を先に進める。

過去の外部接続・テキスト実モデル検証の記録は、実マイクE2Eの品質保証や現在の公開環境の稼働保証とは区別する。実SFUでの失敗・再接続・cleanupと各実機の受入は残っている。
