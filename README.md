# 地域系 観測ツール

地域名入りのアフィリエイト系Xアカウントを観測する、パスワード付きの静的サイトです。
データはブラウザの中で復号します（PBKDF2-SHA256 310,000回 + AES-256-GCM / WebCrypto）。

## 画面

- `#r-overview` 概要
- `#r-accounts` アカウント
- `#r-posts` 投稿
- `#r-tags` タグ・地域
- `#r-links` リンク
- `#r-network` ネットワーク
- `#r-growth` 伸び

データ側が推測と記している項目には「推測」と出します。

## データ

平文は `data/region/` に置きます。`data/` は gitignore 済みで、公開リポジトリには入れません。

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
