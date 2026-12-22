#!/usr/bin/env node
/**
 * data/region/・data/netkama/・data/newhalf/ の JSON を1つのバンドルにまとめ、PBKDF2-SHA256 + AES-256-GCM で暗号化する。
 * 依存パッケージは使わない。
 *
 *   SITE_PASSWORD='...' node scripts/encrypt.mjs
 *
 * 出力: docs/data.enc （salt / iv / ciphertext を base64 で持つ JSON）
 * 平文もパスワードも出力しない。data/manifest.json があれば、その datasets を使う。
 */

import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ITERATIONS = 310_000;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "data");
const outFile = path.join(root, "docs", "data.enc");

const DEFAULT_MANIFEST = {
  datasets: [
    {
      id: "region",
      kind: "region",
      title: "地域系アフィ垢",
      short: "地域系",
      description: "出会い系アプリやLINEの日程調整へ誘導する、地域名入りのXアカウントです。",
      window: {
        start: "2026-12-11T05:12:00+09:00",
        end: "2026-12-12T09:38:00+09:00",
        label: "初回 2026-12-11 05:12〜05:30 JST ／ 追加 2026-12-12 05:24〜05:30 JST ／ 追加 2026-12-12 09:23〜09:38 JST ／ 再取得（表示数・状態確認）2026-12-14 10:07〜10:22 JST ／ 2026-12-16 10:08〜10:15 JST ／ 2026-12-17 10:10〜10:24 JST ／ 2026-12-19 10:09〜10:11 JST",
      },
      files: {
        accounts: "region/accounts_all.json",
        posts: "region/posts.json",
        tags: "region/tags.json",
        links: "region/links.json",
        network: "region/network.json",
        growth: "region/growth.json",
        collection: "region/collection.json",
        extras: "region/extras.json",
      },
    },
    {
      id: "netkama",
      kind: "region",
      title: "一般ネカマ（地域に寄らない女性ペルソナのアフィ垢）",
      short: "一般ネカマ",
      description: "男性が女性のふりをして運用し、欲しいものリスト・有料垢・出会い系などへ誘導するXアカウントです（地域名を使わないもの）。",
      window: {
        start: "2026-12-12T05:23:00+09:00",
        end: "2026-12-12T09:38:00+09:00",
        label: "2026-12-12 05:23〜05:30 JST ／ 追加 2026-12-12 09:23〜09:38 JST ／ 再取得（表示数・状態確認）2026-12-14 10:07〜10:22 JST ／ 2026-12-16 10:08〜10:15 JST ／ 2026-12-17 10:10〜10:24 JST ／ 2026-12-19 10:09〜10:11 JST",
      },
      files: {
        accounts: "netkama/accounts.json",
        posts: "netkama/posts.json",
        tags: "netkama/tags.json",
        links: "netkama/links.json",
        network: "netkama/network.json",
        growth: "netkama/growth.json",
        collection: "netkama/collection.json",
        extras: "netkama/extras.json",
      },
    },
    {
      id: "newhalf",
      kind: "region",
      title: "ニューハーフ・男の娘（競合メイン＋クリエイター参考）",
      short: "ニューハーフ",
      description: "ニューハーフ・男の娘として見せているXアカウントです。競合（マチアプ誘導・テンプレ量産・地域×会える・鍵垢誘導・彼氏募集テンプレ）を中心に、参考になるクリエイター（ファンクラブ・欲しリス・個人）を加えています。nk-dash に載っている垢は入れていません。",
      window: {
        start: "2026-12-22T10:31:00+09:00",
        end: "2026-12-22T11:00:00+09:00",
        label: "ニューハーフ調査 2026-12-22 19:31〜20:00 JST（保存済みデータから作成・X 読み取りなし）",
      },
      files: {
        accounts: "newhalf/accounts.json",
        posts: "newhalf/posts.json",
        tags: "newhalf/tags.json",
        links: "newhalf/links.json",
        network: "newhalf/network.json",
        growth: "newhalf/growth.json",
        collection: "newhalf/collection.json",
        extras: "newhalf/extras.json",
      },
    },
  ],
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

function readJson(abs) {
  let text;
  try {
    text = readFileSync(abs, "utf8");
  } catch {
    fail(`読めません: ${path.relative(root, abs)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    fail(`JSONとして読めません: ${path.relative(root, abs)}`);
  }
}

function loadManifest() {
  const manifestPath = path.join(dataDir, "manifest.json");
  if (!existsSync(manifestPath)) return DEFAULT_MANIFEST;
  const manifest = readJson(manifestPath);
  if (!manifest || !Array.isArray(manifest.datasets) || manifest.datasets.length === 0) {
    fail("data/manifest.json の datasets が空です。");
  }
  return manifest;
}

function buildBundle() {
  if (!existsSync(dataDir)) {
    fail("data/ がありません。平文は data/ に置いてください（gitignore 済み）。");
  }
  const manifest = loadManifest();
  const datasets = {};
  const seen = new Set();
  for (const entry of manifest.datasets) {
    const id = String(entry.id || "");
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) {
      fail(`dataset id が不正です: ${id || "(empty)"}`);
    }
    if (seen.has(id)) fail(`dataset id が重複しています: ${id}`);
    seen.add(id);
    if (!entry.kind || !entry.files || typeof entry.files !== "object") {
      fail(`${id}: kind と files が必要です。`);
    }
    const dataset = {
      id,
      kind: String(entry.kind),
      title: entry.title ? String(entry.title) : id,
      short: entry.short ? String(entry.short) : "",
      description: entry.description ? String(entry.description) : "",
      window: entry.window || null,
    };
    for (const [key, file] of Object.entries(entry.files)) {
      if (!/^[a-z0-9_]+$/i.test(key)) fail(`${id}: files のキーが不正です: ${key}`);
      const rel = String(file);
      if (rel.includes("..") || path.isAbsolute(rel)) fail(`${id}: パスは data/ 内の相対パスにしてください。`);
      dataset[key] = readJson(path.join(dataDir, rel));
    }
    datasets[id] = dataset;
  }
  return {
    v: 1,
    createdAt: new Date().toISOString(),
    datasets,
  };
}

function counts(bundle) {
  const parts = [];
  for (const [id, dataset] of Object.entries(bundle.datasets)) {
    const bits = Object.entries(dataset)
      .filter(([, value]) => Array.isArray(value) || (value && typeof value === "object" && !Array.isArray(value) && value.start == null))
      .filter(([key]) => !["window"].includes(key))
      .map(([key, value]) => {
        if (Array.isArray(value)) return `${key}=${value.length}`;
        if (value && typeof value === "object") return `${key}=object`;
        return null;
      })
      .filter(Boolean);
    parts.push(`${id} (${bits.join(", ")})`);
  }
  return parts.join("; ");
}

const password = process.env.SITE_PASSWORD;
if (!password) {
  fail("SITE_PASSWORD が未設定です。例: SITE_PASSWORD='...' node scripts/encrypt.mjs");
}

const bundle = buildBundle();
const plaintext = Buffer.from(JSON.stringify(bundle), "utf8");
const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const key = crypto.pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256");
const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
const payload = {
  v: 1,
  kdf: "PBKDF2-SHA256",
  hash: "SHA-256",
  iterations: ITERATIONS,
  algo: "AES-256-GCM",
  salt: salt.toString("base64"),
  iv: iv.toString("base64"),
  ciphertext: encrypted.toString("base64"),
};

mkdirSync(path.dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(payload)}\n`);
const bytes = Buffer.byteLength(JSON.stringify(payload));
console.log(`wrote ${path.relative(root, outFile)} (${bytes} bytes, PBKDF2-SHA256 x ${ITERATIONS}, AES-256-GCM)`);
console.log(`datasets: ${counts(bundle)}`);
