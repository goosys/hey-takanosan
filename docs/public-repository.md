# 公開リポジトリの対象範囲

リポジトリのルートはこの `hey-takanosan` ディレクトリ。作業用の親ディレクトリをそのまま公開しない。

公開対象: アプリのソース、配信用WebP/SVG/ICO、テスト（固定の架空発話データを含む）、package.json/package-lock.json、共通のcf/Vite設定、空の環境変数サンプル、選択した現在の仕様、画像変換スクリプトと生成プロンプト/容量manifest。

ローカルに残してGitから除外: node_modules/.cloudflare（旧.wranglerも除外を維持）、実際の.env/.dev.varsと各派生名、鍵/認証設定、環境固有の.env.production.local/.env.preview.localと旧Wrangler設定、相談全文・過去の接続/運用/監査記録、大きな画像原本、ZIPや録音・ネットワークキャプチャ、一時検証ツール。元画像は削除していない。`.dev.vars.example` は空の値だけを含む。

cloudflare.config.tsとvite.config.tsを共通設定として公開する。Worker名はhey-takanosanに固定しproductionとWorker Previewsを使用する。公開Originとliveフラグは空の.env.production.example/.env.preview.exampleからGit対象外の.localファイルへ設定する。秘密値はconfigに埋め込まず専用secretとして対象へ登録する。詳細は[environments.md](environments.md)。

画像の原本はGit対象外なので、`scripts/prepare-artwork.py` で再変換する場合はローカルの原本が必要。通常の起動・テストには公開済みWebPだけで足りる。

.gitignoreは既に追跡済みのファイルには効かない。初回コミット前に `git status --short --untracked-files=all` と `git diff --cached --stat`、ステージ済みの差分本文を確認する。秘密値を過去にコミットした場合、ignoreの追加だけでは履歴から消えず、失効/再発行と履歴の処理が必要。

2026-11-29: 実リポジトリは初期化せず、別の一時Git indexで公開候補と除外パターンを検証。秘密鍵/JWT/認証付きURL等のパターンと既存のローカル認証値の混入を、値を出力せずに確認する。自動検査はすべての種類の秘密を保証するものではない。
