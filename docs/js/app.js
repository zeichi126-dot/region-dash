import { decryptBundle } from "./crypto.js";
import { esc, fmtJst } from "./format.js";
import { REGION_NAV, renderRegion } from "./page-region.js";

const GENRE_KEY = "kansokutool.genre.v2";
const BUNDLE_KEY = "kansokutool.bundle.v2";
const PASS_KEY = "kansokutool.pass.v2";
const MESSAGES = {
  empty: "パスワードを入力してください。",
  password: "パスワードが違います。",
  missing: "暗号化ファイルがありません。README の手順で docs/data.enc を生成してください。",
  format: "暗号化ファイルの形式を読めません。",
  network: "暗号化ファイルを取得できません。",
};

const root = document.getElementById("root");
const state = { bundle: null, datasetId: "region", ui: null, uis: {} };
const datasetOf = () => state.datasetId;
const GENRES = [["region", "地域系"], ["netkama", "一般ネカマ"], ["newhalf", "ニューハーフ"]];
const GENRE_IDS = new Set(GENRES.map(([id]) => id));

// 直リンク: #newhalf / ?genre=newhalf （#region・#netkama も同じ）。URL で指定されたジャンルを優先する。
function genreFromUrl() {
  if (!state.bundle) return "";
  const q = new URLSearchParams(location.search).get("genre") || "";
  const h = location.hash.replace("#", "").split("?")[0];
  for (const id of [q, h]) {
    if (id && GENRE_IDS.has(id) && state.bundle.datasets[id]) return id;
  }
  return "";
}
function genreHash() { return "#" + state.datasetId; }
let spyLock = 0;

function freshUi() {
  const box = (extra = {}) => ({ q: "", sort: "created", dir: "desc", limit: 40, open: new Set(), cols: false, form: "", service: "", bomb: "", min: "", region: "", template: "", hash: "", role: "", ...extra });
  return {
    racc: box({ sort: "followers", st: "" }),
    rposts: box(),
    rtags: box({ cols: false }),
    rlinks: box({ limit: 40 }),
    rnet: box({ limit: 30 }),
    rgrowth: box({ cols: false, limit: 30 }),
    cposts: box({ acct: "", fmt: "", med: "", dom: "", tag: "", tpl: "", hook: "", kind: "", del: "" }),
    cbk: box({ sort: "vph_median", limit: 30, form: "templates" }),
    rreg: box({ sort: "posts", limit: 47, pref: "" }),
    rpairs: box({ sort: "s", limit: 50 }),
    rcands: box({ sort: "rank", dir: "asc", limit: 40 }),
  };
}

function switcher() {
  const ids = Object.keys(state.bundle.datasets);
  if (ids.length < 2) return "";
  return `<div class="ds" role="tablist" aria-label="ジャンル">${GENRES.filter(([id]) => ids.includes(id)).map(([id, label]) => `<a href="#${id}" role="tab" aria-selected="${state.datasetId === id ? "true" : "false"}" class="${state.datasetId === id ? "on" : ""}" data-genre="${id}">${esc(label)}</a>`).join("")}</div>`;
}

function useGenre(id) {
  if (!state.bundle.datasets[id]) return;
  state.datasetId = id;
  if (!state.uis[id]) state.uis[id] = freshUi();
  state.ui = state.uis[id];
  try { sessionStorage.setItem(GENRE_KEY, id); } catch { /* ignore */ }
}

function shell(ds) {
  const pills = REGION_NAV.map(([id, label, count]) => {
    const n = typeof count === "function" ? count(ds) : null;
    const badge = n == null ? "" : `<span class="c">${esc(String(n))}</span>`;
    return `<a href="#${id}" data-jump="${id}">${esc(label)}${badge}</a>`;
  }).join("");
  return `<div class="wrap">
    <header class="top">
      <div>
        <div class="brand"><span class="logo" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 22 22"><polyline points="3,16 8,10 12,13 19,5" fill="none" stroke="#fff" stroke-width="2"/></svg></span><div><h1>観測ツール</h1><p class="sub">${esc(ds.title || "")}</p></div></div>
        <p class="upd"><span>期間 ${esc(ds.window?.label || "—")}</span><span>バンドル ${esc(fmtJst(state.bundle.createdAt))}</span></p>
      </div>
      <div class="hdr-r">${switcher()}<button type="button" id="lock">ログアウト</button></div>
    </header>
    <div class="notice"><span aria-hidden="true">!</span><div>【推測】は、いいねした人や運営者を直接見た結果ではありません。データ側が推測と記したもの、または比率・同時刻・コードの一致からの推定です。データ不足は、その項目を観測していない状態で、0とは違います。</div></div>
    <nav class="pills" aria-label="画面">${pills}</nav>
    <div id="stage"></div>
  </div>
  <button type="button" class="topbtn" id="to-top" aria-label="上へ">↑</button>`;
}

function renderStage() {
  const ds = state.bundle.datasets[state.datasetId];
  const html = renderRegion(ds, state.ui);
  const stage = document.getElementById("stage");
  const y = window.scrollY;
  const focus = document.activeElement;
  const focusId = focus && stage?.contains(focus) ? focus.id : "";
  const start = focusId ? focus.selectionStart : null;
  const end = focusId ? focus.selectionEnd : null;
  stage.innerHTML = html;
  window.scrollTo(0, y);
  if (focusId) {
    const node = document.getElementById(focusId);
    if (node) {
      node.focus();
      if (typeof start === "number" && node.setSelectionRange) {
        try { node.setSelectionRange(start, end); } catch { /* ignore */ }
      }
    }
  }
  markNav();
}

function markNav() {
  const y = 80;
  let current = "";
  for (const section of document.querySelectorAll("#stage section[id]")) {
    if (section.getBoundingClientRect().top <= y) current = section.id;
  }
  if (!current) current = document.querySelector("#stage section[id]")?.id || "";
  document.querySelectorAll("nav.pills a").forEach((a) => a.classList.toggle("on", a.dataset.jump === current));
  if (current && location.hash !== `#${current}` && !spyLock) {
    history.replaceState(null, "", `#${current}`);
  }
}

function showApp(bundle) {
  state.bundle = bundle;
  state.uis = {};
  let saved = "";
  try { saved = sessionStorage.getItem(GENRE_KEY) || ""; } catch { /* ignore */ }
  state.bundle = bundle;
  const fromUrl = genreFromUrl();
  useGenre(fromUrl || (bundle.datasets[saved] ? saved : (bundle.datasets.region ? "region" : Object.keys(bundle.datasets)[0])));
  let hash = location.hash.replace("#", "").split("?")[0];
  if (GENRE_IDS.has(hash)) hash = "";
  document.body.dataset.view = "app";
  root.innerHTML = shell(state.bundle.datasets[state.datasetId]);
  renderStage();
  const target = document.getElementById(hash);
  if (target) target.scrollIntoView();
  window.addEventListener("scroll", () => { if (!spyLock) markNav(); }, { passive: true });
}

function sectionState(id) {
  const map = {
    "r-accounts": "racc", "r-posts": "rposts", "r-tags": "rtags",
    "r-links": "rlinks", "r-network": "rnet", "r-growth": "rgrowth",
    "c-posts": "cposts", "r-region": "rreg", "r-pairs": "rpairs", "r-cands": "rcands",
    "t-racc": "racc", "t-rposts": "rposts", "t-rlinks": "rlinks", "t-rsync": "rnet", "t-growth": "rgrowth", "t-tmpl": "rtags",
    "t-cposts": "cposts", "t-cbk": "cbk", "t-rreg": "rreg", "t-rpairs": "rpairs", "t-rcands": "rcands",
  };
  return state.ui[map[id]];
}

let timer = 0;
function onInput(event) {
  const node = event.target.closest("[data-sec]");
  if (!node) return;
  const box = state.ui[node.dataset.sec];
  if (!box) return;
  const apply = () => {
    box[node.dataset.key] = node.value.trim();
    if (node.dataset.key === "region" && node.dataset.sec === "rreg") box.pref = "";
    box.limit = 40;
    renderStage();
  };
  if (node.tagName === "SELECT") apply();
  else {
    clearTimeout(timer);
    timer = setTimeout(apply, 180);
  }
}

function onClick(event) {
  const genre = event.target.closest("[data-genre]");
  if (genre) {
    event.preventDefault();
    if (genre.dataset.genre !== state.datasetId) {
      useGenre(genre.dataset.genre);
      root.innerHTML = shell(state.bundle.datasets[state.datasetId]);
      renderStage();
      window.scrollTo(0, 0);
      history.replaceState(null, "", location.pathname + location.search + genreHash());
    }
    return;
  }
  const copy = event.target.closest("[data-copy]");
  if (copy) {
    const src = document.getElementById(copy.dataset.copy);
    const text = src ? src.textContent : "";
    const done = () => { copy.textContent = "コピーしました"; setTimeout(() => { copy.textContent = "コピー"; }, 1500); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => {});
    return;
  }
  const jump = event.target.closest("[data-jump]");
  if (jump) {
    const id = jump.dataset.jump;
    const next = datasetOf(id);
    if (next !== state.datasetId) {
      event.preventDefault();
      state.datasetId = next;
      root.innerHTML = shell(state.bundle.datasets[next]);
      renderStage();
      document.getElementById(id)?.scrollIntoView();
      history.replaceState(null, "", `#${id}`);
    }
    return;
  }
  if (event.target.closest("#lock")) { lock(); return; }
  if (event.target.closest("#to-top")) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  const more = event.target.closest("[data-more]");
  if (more) {
    const box = sectionState(more.dataset.more);
    if (box) { box.limit += 40; renderStage(); }
    return;
  }
  const all = event.target.closest("[data-all]");
  if (all) {
    const box = sectionState(all.dataset.all);
    if (box) { box.limit = 100000; renderStage(); }
    return;
  }
  const cols = event.target.closest("[data-cols]");
  if (cols) {
    const box = sectionState(cols.dataset.cols);
    if (box) { box.cols = !box.cols; renderStage(); }
    return;
  }
  if (event.target.closest("[data-clear]")) {
    const id = event.target.closest("section")?.id;
    const box = sectionState(id);
    if (box) {
      for (const key of ["q", "service", "bomb", "min", "region", "template", "hash", "role", "acct", "fmt", "med", "dom", "tag", "tpl", "hook", "kind", "del", "pref"]) box[key] = "";
      renderStage();
    }
    return;
  }
  const th = event.target.closest("th[data-k]");
  if (th) {
    const box = sectionState(th.dataset.table);
    if (!box) return;
    const key = th.dataset.k;
    if (box.sort === key) box.dir = box.dir === "desc" ? "asc" : "desc";
    else { box.sort = key; box.dir = "desc"; }
    renderStage();
    return;
  }
  if (event.target.closest("a,button,input,select")) return;
  const tr = event.target.closest("tr[data-open]");
  if (tr) {
    const box = sectionState(tr.dataset.table);
    if (!box) return;
    const id = tr.dataset.open;
    if (box.open.has(id)) box.open.delete(id);
    else box.open.add(id);
    renderStage();
  }
}

function showGate({ error = "", busy = false, password = "" } = {}) {
  document.body.dataset.view = "gate";
  root.innerHTML = `<div class="gate"><form class="gate-card" id="gate-form" autocomplete="off">
    <span class="logo" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 22 22"><polyline points="3,16 8,10 12,13 19,5" fill="none" stroke="#fff" stroke-width="2"/></svg></span>
    <h1>観測ツール</h1>
    <p class="sub">パスワードで暗号化ファイルを、このブラウザの中だけで復号します。結果はこのタブを閉じるまで残します。</p>
    <label for="gate-password">パスワード</label>
    <input id="gate-password" name="password" type="password" autocomplete="current-password" ${busy ? "disabled" : ""}>
    <p id="gate-error" class="gate-error" role="alert">${esc(error)}</p>
    <button class="pri" id="gate-submit" type="submit" ${busy ? "disabled" : ""}>${busy ? "復号しています…" : "開く"}</button>
    <p class="sm mut">鍵の導出に数十万回の計算を使うため、数秒かかることがあります。</p>
  </form></div>`;
  const form = document.getElementById("gate-form");
  const input = document.getElementById("gate-password");
  if (password && input) input.value = password;
  if (!busy) input?.focus();
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const value = String(new FormData(form).get("password") ?? "");
    if (!value) { showGate({ error: MESSAGES.empty }); return; }
    showGate({ busy: true });
    try { showApp(await unlock(value)); }
    catch (err) { showGate({ error: MESSAGES[err.code] || MESSAGES.password, password: value }); }
  });
}

async function loadEncrypted() {
  let response;
  try { response = await fetch("./data.enc", { cache: "no-store" }); }
  catch { throw Object.assign(new Error("network"), { code: "network" }); }
  if (response.status === 404) throw Object.assign(new Error("missing"), { code: "missing" });
  if (!response.ok) throw Object.assign(new Error("network"), { code: "network" });
  try { return await response.json(); }
  catch { throw Object.assign(new Error("format"), { code: "format" }); }
}

async function unlock(password) {
  const payload = await loadEncrypted();
  const bundle = await decryptBundle(payload, password);
  const text = JSON.stringify(bundle);
  try {
    sessionStorage.setItem(BUNDLE_KEY, text);
    sessionStorage.removeItem(PASS_KEY);
  } catch {
    sessionStorage.removeItem(BUNDLE_KEY);
    try { sessionStorage.setItem(PASS_KEY, password); } catch { /* 容量不足 */ }
  }
  return bundle;
}

function lock() {
  sessionStorage.removeItem(BUNDLE_KEY);
  sessionStorage.removeItem(PASS_KEY);
  state.bundle = null;
  history.replaceState(null, "", location.pathname + location.search);
  showGate();
}

root.addEventListener("click", onClick);
root.addEventListener("input", onInput);
root.addEventListener("change", onInput);
window.addEventListener("hashchange", () => {
  if (!state.bundle) return;
  const id = location.hash.replace("#", "").split("?")[0];
  if (!id) return;
  if (GENRE_IDS.has(id)) {
    if (state.bundle.datasets[id] && id !== state.datasetId) {
      useGenre(id);
      root.innerHTML = shell(state.bundle.datasets[id]);
      renderStage();
      window.scrollTo(0, 0);
    }
    return;
  }
  const next = datasetOf(id);
  if (next !== state.datasetId && state.bundle.datasets[next]) {
    state.datasetId = next;
    root.innerHTML = shell(state.bundle.datasets[next]);
    renderStage();
  }
  spyLock = 1;
  document.getElementById(id)?.scrollIntoView();
  setTimeout(() => { spyLock = 0; markNav(); }, 500);
});

async function boot() {
  const cached = sessionStorage.getItem(BUNDLE_KEY);
  if (cached) {
    try { showApp(JSON.parse(cached)); return; }
    catch { sessionStorage.removeItem(BUNDLE_KEY); }
  }
  const saved = sessionStorage.getItem(PASS_KEY);
  if (saved) {
    showGate({ busy: true });
    try { showApp(await unlock(saved)); return; }
    catch { sessionStorage.removeItem(PASS_KEY); }
  }
  showGate();
}
boot();
