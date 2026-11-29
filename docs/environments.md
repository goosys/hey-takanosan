# productionとpreview

## 1つのWorker

Worker名はcloudflare.config.tsで常にhey-takanosanに固定する。productionは本番デプロイ、previewは同じWorker配下のWorker Previewsを使う。別名のstaging WorkerやWranglerのenv別Workerは作らない。

cf CLI 1.0.0-rc.6、Cloudflare Vite plugin 2.0.0-rc.7を固定し、Wranglerを依存・コマンド・設定から撤去した。旧staging設定・旧生成型・不要な起動ラッパー・独立した静的サーバーも削除し、開発起動はcf devへ統一する。cf migrateのVite移行後、static assetsをvite.config.tsのpublicDirで指定する。既存HTML/JS/CSSをそのまま配信しCSPを維持する。Analytics/監視は未実装のためbindingを追加しない。

## ローカル検証

- npm run dev: cf dev --mode development。127.0.0.1:4173、AI bindingなし、live=false、remote binding無効。
- npm run dev:worker: 同じ開発設定、port 8787。
- npm run build:check: cf build --mode production。ローカルビルドのみ。
- npm run build:preview: cf build --mode preview。preview向け変数のローカル検証のみ。この出力はWorker Previewとして公開されたものではない。
- npm run types: cf workers types --mode development。生成先は.cloudflare/types/index.d.ts。
- npm test / npm run check: Cloudflare設定を使うWorkersランタイムテストとJS構文確認。

## 設定と秘密値

.env.production.exampleを.env.production.localへ、.env.preview.exampleを.env.preview.localへコピーする。両方とも初期はlive=false。live=falseではページと動作見本を確認でき、APIは閉じる。

live=trueにするには、各ファイルのHEY_TAKANOSAN_PUBLIC_ORIGINへその公開先の正確なHTTPS Origin（末尾スラッシュなし）を設定する。productionのOriginをpreviewへ流用しない。カスタムドメインを使う場合はproduction設定にHEY_TAKANOSAN_CUSTOM_DOMAINをホスト名だけで指定し、PUBLIC_ORIGINと一致させる。custom domainのproductionルートだけを設定し、previewには割り当てない。modeまたはisPreviewにより読み込む設定を選び、Worker名は変えない。通常のcf deploy --mode previewは本番を置き換えるため使わない。

HEY_TAKANOSAN_AUTH_MODE=publicはlive時に設定し、匿名署名Cookieで所有者を分離する。旧HEY_TAKANOSAN_STAGING_AUTHは廃止。ログイン・パスワードは不要。

専用secretはHEY_TAKANOSAN_SFU_APP_ID、HEY_TAKANOSAN_SFU_APP_SECRET、HEY_TAKANOSAN_CALLBACK_SECRET。configには宣言のみ置き、値はビルド出力に埋め込まない。.dev.varsはローカル実行用であり、公開先への自動登録はしない。公開時はcfのsecrets-file等で対象へ登録する。productionとpreviewのcallback secretは別にし、他プロジェクトの認証情報は流用しない。

## 公開操作

以下は外部作成・デプロイの対象アカウント、権限、公開範囲、予算を確認した後に実行する手順。npmにdeployスクリプトは追加しない。cfはWranglerログインを引き継がないためcf auth whoamiで専用の接続先を確認する。

1. preview: `npx cf previews deploy --mode preview --preview-name preview`。Worker Previewsとして公開し、本番へ切り替えない。設定評価時はisPreview=trueになる。
2. 初回はlive=falseで公開URLを取得する。そのOriginを.env.preview.localへ記録し、必要な専用secretをpreviewへ登録してからlive=trueで同じpreview名へ再公開する。秘密値を含むsecrets-fileはGit対象外のファイルのみを使う。
3. production: production固有のOriginとsecretを確認後、`npx cf deploy --mode production`。これは本番への反映である。

preview名を変えたり公開URLが変わった場合はOriginも更新する。WorkerのURL検証は緩めず、任意のOriginを許可しない。SFU callbackは設定した公開URLへ接続する。公開HTTPS/WSSと実SFU接続は外部受入が必要。

DOは同じWorker内のclassへbindingし、worker.exportsにSQLite lifecycleを宣言する。Worker PreviewsはpreviewごとのDO namespace/storageを分離する。実アカウントの既存namespaceと新設定の整合、previewでのSFU callback・Cookie・cleanup分離は公開前に確認する。既存staging Workerを改名して統合する場合は、秘密値と既存DOを保持したまま移行し、旧Workerが別名で残っていないことを確認する。Worker名の変更は公開URLも変えるため、同時にproductionのOriginを更新する。

公式資料: [cfのビルドとWorker Previews](https://developers.cloudflare.com/cf/projects/)、[previewのリソース分離](https://developers.cloudflare.com/workers/previews/resources/)。
