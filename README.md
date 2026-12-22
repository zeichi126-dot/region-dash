# 観測ツール

地域系アフィ垢と一般ネカマ垢を観測する、パスワード付きの静的サイトです。画面上部でジャンル（地域系／一般ネカマ／ニューハーフ）を切り替えます。URL の末尾を `#newhalf` にするか `?genre=newhalf` を付けると、開いた直後からニューハーフが表示されます（`#region`・`#netkama` も同じ）。
データはブラウザの中で復号します（PBKDF2-SHA256 310,000回 + AES-256-GCM / WebCrypto）。

## 画面

- `#r-overview` 概要（データの鮮度・スコア変動の履歴・アカウントの状態〔生存／鍵垢／シャドウバン疑い／凍結／削除〕と未成年かも比較）
- `#c-posts` 投稿コレクション（投稿が主役。表示/h 並べ替え・形式／型／フック別の伸び・全文とリプの流れ・コピー）
- `#r-accounts` アカウント
- `#r-posts` 投稿
- `#r-tags` タグ
- `#r-region` 地域（地方・都道府県の切り替え、併用／単独）
- `#r-links` リンク
- `#r-network` ネットワーク
- `#r-pairs` 同一運営の統合スコア【推測】
- `#r-growth` 伸び
- `#r-cands` 候補・ジャンル判定

データ側が推測と記している項目には「推測」と出します。

## データ

平文は `data/region/`・`data/netkama/`・`data/newhalf/` に置きます（collection.json・extras.json を含む）。`data/` は gitignore 済みで、公開リポジトリには入れません。

```text
data/region/accounts.json
data/region/posts.json
data/region/tags.json
data/region/links.json
data/region/network.json
data/region/growth.json
```

## 暗号化

```bash
SITE_PASSWORD='パスワード' node scripts/encrypt.mjs
git add -f docs/data.enc
```

`docs/data.enc` だけを公開します。`docs/` を GitHub Pages（main /docs）で配信します。
