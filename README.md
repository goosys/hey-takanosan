# Takanoさんを励ましたい

「Takanoさんを励ましたい」。声で励ますと表情が変わり、見せてくれた表情が残るアプリです。

酷い言葉で傷つけて表情を集めるアプリではありません。酷い言葉は判定対象外とし、励ましが重なると安心とうれしさで感極まって泣いてしまう、というコンセプトです。

## ローカルで起動

Node.js 22以降が必要です。

```sh
npm ci
npm run dev
```

http://127.0.0.1:4173 を開いてください。ローカル設定は外部AIへ音声を送らず、マイクの波形確認と開発用の動作見本を利用できます。実際の音声判定には公開HTTPS/WSS環境とCloudflareの設定が必要です。

```sh
npm test
npm run check
```

## 主な仕様

- PCは左に立ち絵・マイク、右に9表情。スマホは縦配置。
- 各表情を独立したnoulで判定。60％以上を一度でも記録すると解除。
- カーソルと立ち絵は現在の最大値に連動。過去最大値は縦線として端末に保存。
- 無発話時は15秒ごとに5ポイント減衰。マイク停止中は解除済みの表情を選べる。
- 「遊び方」から端末の収集・最大値をリセット可能。
- スコア、報酬、画面への文字起こしはなし。音声・認識文を永続保存しない。

## 構成

Cloudflare Workers / Static Assets、Realtime SFU・WebSocket Adapter、Workers AI（Clef-omniとWhisper）、Durable Objectsを利用します。共有版と監視機能は今後の実装対象です。

配信画像は軽量WebPです。原寸画像と過去の画面資料はローカル保存に留め、Git対象から外しています。通常起動には不要です。

## 設定・資料

- [公開するファイルと秘密情報の扱い](docs/public-repository.md)
- [現在の仕様](docs/specification.md)
- [判定コンセプト](docs/criteria-concept.md)
- [独立noul判定](docs/noul-criteria.md)
- [実モデルでのプロンプト比較](docs/prompt-calibration.md)
- [画像素材と軽量化](docs/artwork.md)

ステージング設定は `wrangler.staging.example.jsonc` をコピーして自分の環境に合わせて設定します。実環境の設定や秘密値はGit対象外です。
