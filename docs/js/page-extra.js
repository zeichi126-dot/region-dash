// v2: 投稿コレクション・鮮度・スコア変動・地域・同一運営スコア・候補（nk-dash の更新を地域系／一般ネカマ向けに移植）
import { esc, fmt, fmtJst } from "./format.js";
import { list, templateLabel } from "./region/labels.js";
import { bars, chips, inferred, kpi, miss, table, xLink } from "./widgets.js";

const NK_LABEL = {
  nk_like_dm: "いいねでDM", nk_ura_tag: "裏垢タグ", nk_body: "体アピール", nk_wishlist: "欲しいものリスト", nk_paid_sub: "有料・鍵垢誘導",
  nk_call: "通話誘い", nk_meet: "会える誘い", nk_ero: "性的な独り言", nk_greet: "あいさつ", nk_quiz: "当てて・選んで",
};
export const tLabel = (id) => NK_LABEL[id] || templateLabel(id);
const ROLE = { self: "本人", b: "B垢" };

function med(arr) {
  const nums = arr.filter((n) => n != null && !Number.isNaN(Number(n))).map(Number).sort((a, b) => a - b);
  if (!nums.length) return null;
  const m = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[m] : (nums[m - 1] + nums[m]) / 2;
}
function clip(s, n = 70) { s = String(s || ""); return s.length > n ? `${s.slice(0, n)}…` : s; }
function sortRows(rows, sort, dir, getters) {
  const g = getters[sort];
  if (!g) return rows;
  const sign = dir === "asc" ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const av = g(a); const bv = g(b);
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === "string") return av.localeCompare(bv, "ja") * sign;
    return (av - bv) * sign;
  });
}
function ago(iso) {
  if (!iso) return { text: "未取得", old: true };
  const h = (Date.now() - Date.parse(iso)) / 3600000;
  const text = h < 1 ? `${Math.max(1, Math.round(h * 60))}分前` : h < 48 ? `${Math.round(h)}時間前` : `${Math.round(h / 24)}日前`;
  return { text, old: h >= 24 };
}
const opt = (v, cur, label = v) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(label)}</option>`;
const sel = (sec, key, cur, items, label) => `<label class="f">${esc(label)}<select data-sec="${sec}" data-key="${key}">${opt("", cur, "すべて")}${items.map(([v, l]) => opt(v, cur, l)).join("")}</select></label>`;

// ---------- 鮮度（データ取得の時刻）
export function freshHtml(ds) {
  const f = ds.extras?.fresh || {};
  const items = Object.entries(f).map(([k, v]) => {
    const a = ago(v);
    return `<span class="fr${a.old ? " old" : ""}" title="${esc(fmtJst(v))}">${esc(k)} <b>${esc(a.text)}</b>${a.old ? " ⚠ 24時間以上前" : ""}</span>`;
  }).join("");
  return `<div class="fresh">${items}<span class="sm mut">X から読んだ時刻です（ページを作り直した時刻ではありません）。</span></div>`;
}

// ---------- スコア変動の履歴
export function scorelogHtml(ds) {
  const log = ds.extras?.scorelog;
  if (!log) return "";
  const rows = list(log.entries).map((e) => `<li><b>${esc(e.at)}</b> 比較元: ${esc(e.base)} ・ 注目スコア ${fmt(e.n)}垢中 ${fmt(e.changed)}垢が変動（上がった ${fmt(e.up)} / 下がった ${fmt(e.down)} ・ 最大 ±${fmt(e.max_abs)}）・ 新規 ${fmt(e.new)} ・ 外れた ${fmt(e.gone)}
    ${list(e.movers).length ? `<br><span class="sm">大きく動いた垢（前→後）: ${list(e.movers).map((m) => `@${esc(m[0])} ${fmt(m[1])}→${fmt(m[2])}`).join(" ・ ")}</span>` : ""}
    <br><span class="sm mut">同時に変わった入力: ${esc(list(e.drivers).join(" / "))} ・ 採点: ${esc(e.code || "")}</span></li>`).join("");
  return `<details class="fold"><summary>スコア変動の履歴（再計算ごとの差分ログ・追記のみ・全${fmt(log.total)}回）</summary><ul class="log">${rows}</ul>
    <p class="sm mut">計算し直すたびに、前回の点と比べた結果を1件ずつ足します（消しません）。要因は同時に変わった入力から分かる範囲だけです。</p></details>`;
}


// ---------- アカウントの状態（生存・鍵垢・シャドウバン疑い・凍結・削除）と未成年かも比較（v3）
export const ST_ORDER = ["生存", "鍵垢", "シャドウバン疑い", "凍結", "削除・存在しない"];
export const DEAD_ST = new Set(["シャドウバン疑い", "凍結", "削除・存在しない"]);
export function stOf(ds, username) { return ds.extras?.status?.accounts?.[username] || null; }
export function stCell(s) {
  if (!s) return '<span class="mut">データ不足</span>';
  const cls = s.st === "生存" ? "" : s.st === "鍵垢" ? "in" : "bad";
  const lbl = s.st === "シャドウバン疑い" ? "シャドウバン疑い（推定）" : s.st;
  return `<span class="pill ${cls}" title="${esc(s.why || "")}">${esc(lbl)}</span>`;
}
export function statusHtml(ds) {
  const S = ds.extras?.status;
  if (!S) return `<div class="box"><h3>アカウントの状態</h3><p class="mut">データ不足（状態をまだ確認していません）</p></div>`;
  const c = S.counts || {};
  const total = ST_ORDER.reduce((n, k) => n + (c[k] || 0), 0);
  const dead = [...DEAD_ST].reduce((n, k) => n + (c[k] || 0), 0);
  const recent = list(S.recent);
  const M = S.minorCmp || {};
  const pc = (v) => v == null ? '<span class="mut">データ不足</span>' : `${fmt(v, 1)}%`;
  const row = (label, f, g) => `<tr><td>${label}</td><td>${f}</td><td>${g}</td></tr>`;
  const F = M.F || {}, N = M.N || {};
  const cmp = M.insufficient ? `<p class="mut">データ不足（どちらかの群が5垢未満）</p>` : `<table class="mini"><thead><tr><th></th><th>未成年かも群</th><th>その他</th></tr></thead><tbody>
    ${row("垢数", fmt(F.n), fmt(N.n))}
    ${row("フォロワーが増えた割合（収集時→状態確認時）", `${pc(F.upPct)} <span class="sm mut">(${fmt(F.upN)}/${fmt(F.upD)})</span>`, `${pc(N.upPct)} <span class="sm mut">(${fmt(N.upN)}/${fmt(N.upD)})</span>`)}
    ${row("7日最大インプ 中央値", miss(F.imp), miss(N.imp))}
    ${row("生涯最大インプ（保存分）中央値", miss(F.lm), miss(N.lm))}
    ${row("おすすめ拡散 あり（強）", pc(F.osu2), pc(N.osu2))}
    ${row("おすすめ拡散 あり＋弱め", pc(F.osu1), pc(N.osu1))}
    ${row("死亡率（シャドウバン疑い・凍結・削除）", `${pc(F.deadPct)} <span class="sm mut">(${fmt(F.dead)}垢)</span>`, `${pc(N.deadPct)} <span class="sm mut">(${fmt(N.dead)}垢)</span>`)}
  </tbody></table>`;
  const g = M.gone || {};
  return `<div class="box st-box"><h3>アカウントの状態（${fmt(total)}垢）: ${ST_ORDER.map((k) => `${esc(k === "シャドウバン疑い" ? "シャドウバン疑い（推定）" : k)} <b>${fmt(c[k] || 0)}</b>`).join(" ・ ")}${c["未確認"] ? ` ・ 未確認 <b>${fmt(c["未確認"])}</b>` : ""}</h3>
    <p class="sm mut">「死亡」= シャドウバン疑い・凍結・削除の合計で、いまは <b>${fmt(dead)}</b>垢（${pc(total ? dead / total * 100 : null)}）。確認 ${esc(fmtJst(S.checked_at))}〜${esc(fmtJst(S.checked_end))}（${esc(S.source || "")}・読み取り ${fmt(S.reads)}回）。</p>
    ${recent.length ? `<details class="fold"><summary>生存以外の垢（${fmt(recent.length)}垢）</summary><ul class="log">${recent.map((r) => `<li>@${esc(r.h)} ${stCell({ st: r.st, why: r.why })} <span class="sm mut">${esc(r.why || "")}</span></li>`).join("")}</ul></details>` : ""}
    <details class="fold"><summary>未成年かも ${inferred()} とその他の比較</summary>${cmp}
      <p class="sm">消えた垢（凍結・削除）${fmt(g.n || 0)}垢のうち 未成年かも ${fmt(g.minor || 0)} ・ その他 ${fmt(g.other || 0)}</p>
      <p class="sm mut">未成年かもは語が見つかっただけの目印で、除外には使っていません。差はこの集め方での記述で、因果ではありません。</p></details>
  </div>`;
}

// ---------- 投稿コレクション（メイン）
export function collectionSection(ds, ui) {
  const col = ds.collection || {};
  const posts = list(col.posts);
  const f = ui.cposts;
  const doms = [...new Set(posts.flatMap((p) => list(p.links).map((l) => l.final_host)).filter(Boolean))].sort();
  const accts = [...new Set(posts.map((p) => p.username).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const tags = Object.entries(posts.flatMap((p) => list(p.hashtags)).reduce((m, t) => (m[t] = (m[t] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([t]) => t);
  const tpls = [...new Set(posts.flatMap((p) => list(p.templates)))].sort();
  const hooks = [...new Set(posts.map((p) => p.hook))].sort();
  const medias = [...new Set(posts.map((p) => p.media_kind))].sort();
  const formats = ["メインのみ", "リプ訴求(本人)", "リプ訴求(B垢)", "リプ訴求(本人+B垢)"];
  const rows0 = posts.filter((p) => {
    if (f.acct && p.username !== f.acct) return false;
    if (f.fmt && p.format !== f.fmt) return false;
    if (f.kind && p.kind !== f.kind) return false;
    if (f.med && p.media_kind !== f.med) return false;
    if (f.dom && !list(p.links).some((l) => l.final_host === f.dom) && !list(p.chain).some((c) => list(c.links).some((l) => l.final_host === f.dom))) return false;
    if (f.tag && !list(p.hashtags).includes(f.tag)) return false;
    if (f.tpl && !list(p.templates).includes(f.tpl)) return false;
    if (f.hook && p.hook !== f.hook) return false;
    if (f.min !== "" && Number(p.views) < Number(f.min)) return false;
    if (f.del === "yes" && !p.deleted) return false;
    if (f.q) {
      const hay = [p.username, p.text, ...list(p.hashtags), ...list(p.chain).map((c) => c.text)].join("\n").toLowerCase();
      if (!hay.includes(f.q.toLowerCase())) return false;
    }
    return true;
  });
  const getters = {
    created: (p) => Date.parse(p.created_at_utc), vph: (p) => p.vph, views: (p) => p.views, likes: (p) => p.likes, rts: (p) => p.rts,
    replies: (p) => p.replies, bookmarks: (p) => p.bookmarks, growth: (p) => p.growth_views, chars: (p) => p.chars, username: (p) => p.username || "",
  };
  const rows = sortRows(rows0, f.sort, f.dir, getters);
  const mains = posts.filter((p) => p.kind === "main" || p.kind === "quote");
  const reply = mains.filter((p) => p.format !== "メインのみ");
  const fresh = posts.filter((p) => !list(p.sources).some((s) => String(s).startsWith("v1:")));
  const accN = new Set(posts.map((p) => p.username)).size;
  const best = posts.reduce((m, p) => ((p.views || 0) > (m?.views || 0) ? p : m), null);
  const bkKey = f.form || "templates";
  const bk = list(col.breakdown?.[bkKey]);
  const bkLabel = { templates: "型（言い回し）", hooks: "フック（書き出しの狙い）", formats: "形式（メインのみ／リプ訴求）", length: "文字数", lines: "行数", media: "画像・動画" };
  const days = Object.entries(posts.reduce((m, p) => {
    const d = m[p.jst_day] || (m[p.jst_day] = { n: 0, v: 0, g: 0, gN: 0, top: null });
    d.n += 1; d.v += p.views || 0;
    if (p.growth_views != null) { d.g += p.growth_views; d.gN += 1; }
    if (!d.top || (p.views || 0) > (d.top.views || 0)) d.top = p;
    return m;
  }, {})).sort((a, b) => b[0].localeCompare(a[0]));
  const detail = (p) => `
    <div class="pd">
      <div class="pd-text"><pre class="copy-src" id="cp-${esc(p.id)}">${esc(p.text)}</pre><button type="button" class="copy" data-copy="cp-${esc(p.id)}">本文をコピー</button> ${xLink(p.url)} ${p.deleted ? '<span class="pill bad">削除・非公開</span>' : ""}</div>
      <p class="sm"><b>形</b> ${fmt(p.chars)}字（${esc(p.len_bucket)}）・ ${fmt(p.lines)}行（${esc(p.line_bucket)}）${p.list_like ? "・リスト型" : ""} ・ 絵文字 ${fmt(p.emoji)} ・ ${esc(p.media_kind)} ・ フック ${esc(p.hook)} ・ 型 ${esc(list(p.templates).map(tLabel).join("、") || "—")}
      ${list(p.hashtags).length ? `<br><b>タグ</b> ${list(p.hashtags).map((t) => `#${esc(t)}`).join(" ")}` : ""}
      ${list(p.regions).length ? `<br><b>地域</b> ${esc(list(p.regions).join("、"))}` : ""}
      ${list(p.minor).length ? `<br><span class="pill in">未成年かも【推測】 ${esc(list(p.minor).join("・"))}</span> <span class="mut">語が見つかっただけの目印です。除外はしていません。</span>` : ""}</p>
      <h4>リプの流れ（本人の続き・B垢の訴求だけ。無関係な凸は外しています）</h4>
      ${list(p.chain).length ? `<ol class="chain">${list(p.chain).map((c) => `<li><span class="pill ${c.role === "b" ? "bad" : "ac"}">${esc(ROLE[c.role] || c.role)}</span> @${esc(c.username || "?")} ・ ${fmt(c.minutes_after, 1)}分後 ${c.promo ? '<span class="pill">訴求あり</span>' : ""}
          <pre class="copy-src" id="cp-${esc(c.id)}">${esc(c.text)}</pre><button type="button" class="copy" data-copy="cp-${esc(c.id)}">コピー</button> ${xLink(c.url)}
          ${list(c.links).map((l) => `<br><span class="sm">${esc(l.url)} → <b>${esc(l.final_host || "未展開")}</b>（${esc(l.category)}）</span>`).join("")}</li>`).join("")}</ol>`
        : `<p class="sm mut">${p.replies ? (p.chain_checked ? "リプ欄を確認しましたが、本人の続き・B垢の訴求は見つかっていません。" : "リプ欄はまだ読んでいません（データ不足）。") : "リプは0件です。"}</p>`}
      ${list(p.links).length ? `<h4>リンク（curl -sIL で展開）</h4><ul>${list(p.links).map((l) => `<li>${esc(l.url)} → <b>${esc(l.final_host || "未展開")}</b>（${esc(l.category)}）${list(l.chain).length ? `<br><span class="sm mut">${esc(list(l.chain).join(" → "))}</span>` : ""}</li>`).join("")}</ul>` : ""}
      <h4>指標の記録（追記のみ・日本時間）</h4>
      <table class="mini"><tr><th>記録</th><th>表示</th><th>いいね</th><th>RT</th><th>リプ</th><th>ブクマ</th></tr>${list(p.snaps).map((s) => `<tr><td>${esc(s[0])}</td><td>${fmt(s[1])}</td><td>${fmt(s[2])}</td><td>${fmt(s[3])}</td><td>${fmt(s[4])}</td><td>${fmt(s[5])}</td></tr>`).join("")}</table>
      ${list(p.snaps).length < 2 ? `<p class="sm mut">記録1回だけ（伸びはデータ不足）</p>` : `<p class="sm">伸び（記録の差）: 表示 +${fmt(p.growth_views)}</p>`}
    </div>`;
  return `<section id="c-posts">
    <h2>投稿コレクション</h2>
    <p class="sub">投稿を1件ずつ集めて、うまくいっている形をまねできるようにした場所です。新しい順が初期。並べ替えは「表示/h（投稿してから1時間あたりの表示）」がおすすめです。行を開くと全文・リプの流れ・リンク先が見え、コピーできます。</p>
    <div class="cards">
      ${kpi(fmt(posts.length), "投稿", `うち今回の新規 ${fmt(fresh.length)}`)}
      ${kpi(fmt(accN), "投稿がある垢", `追跡中 ${fmt(Object.values(ds.extras?.accounts || {}).filter((a) => a.tracked).length)}`)}
      ${kpi(miss(med(mains.map((p) => p.vph)), 1), "表示/h 中央値", "メイン投稿")}
      ${kpi(miss(med(mains.map((p) => p.views))), "表示 中央値", "メイン投稿")}
      ${kpi(mains.length ? `${Math.round((reply.length / mains.length) * 100)}%` : "—", "リプ訴求の割合", `${fmt(reply.length)}件`)}
      ${kpi(fmt(list(col.b_accounts).length), "B垢", "15分以内／120分内の繰り返し")}
      ${kpi(fmt(posts.filter((p) => p.deleted).length), "消えた投稿", "再取得で見つからない")}
      ${kpi(best ? fmt(best.views) : "—", "最大表示", best ? `@${best.username || "?"}` : "")}
    </div>
    <h3>どの形が伸びているか（${esc(bkLabel[bkKey])}）</h3>
    <div class="ctl"><div class="ctl-b">${sel("cposts", "form", bkKey, Object.entries(bkLabel), "分け方").replace(opt("", bkKey, "すべて"), "")}</div></div>
    <div class="grid">
      <div class="box"><h3>表示/h 中央値が高い順</h3>${bars(bk.filter((r) => r.posts >= 3).slice(0, 8).map((r) => ({ label: `${tLabel(r.key)}（${r.posts}）`, value: r.vph_median, display: `${fmt(r.vph_median, 1)} /時` })))}<p class="sm mut">3件以上の形だけ。（ ）は件数。</p></div>
      <div class="box"><h3>件数が多い順</h3>${bars(bk.slice().sort((a, b) => b.posts - a.posts).slice(0, 8).map((r) => ({ label: tLabel(r.key), value: r.posts, display: fmt(r.posts) })))}</div>
    </div>
    ${table({
      id: "t-cbk",
      columns: [
        { key: "key", label: "形", main: true, title: true, html: (r) => esc(tLabel(r.key)) },
        { key: "posts", label: "投稿", num: true, main: true, html: (r) => fmt(r.posts) },
        { key: "vph_median", label: "表示/h 中央値", num: true, main: true, html: (r) => fmt(r.vph_median, 1) },
        { key: "views_median", label: "表示 中央値", num: true, main: true, html: (r) => fmt(r.views_median) },
        { key: "accounts", label: "垢", num: true, html: (r) => fmt(r.accounts) },
        { key: "likes_median", label: "いいね 中央値", num: true, html: (r) => fmt(r.likes_median) },
        { key: "bookmarks_median", label: "ブクマ 中央値", num: true, html: (r) => fmt(r.bookmarks_median) },
      ],
      rows: sortRows(bk, ui.cbk.sort, ui.cbk.dir, { key: (r) => tLabel(r.key), posts: (r) => r.posts, vph_median: (r) => r.vph_median, views_median: (r) => r.views_median, accounts: (r) => r.accounts, likes_median: (r) => r.likes_median, bookmarks_median: (r) => r.bookmarks_median })
        .map((r) => ({ ...r, _id: r.key, _detail: `<p class="sm">いちばん表示が多い例（${fmt(r.best?.views)}）</p><pre class="copy-src" id="cb-${esc(r.key)}">${esc(r.best?.text || "")}</pre><button type="button" class="copy" data-copy="cb-${esc(r.key)}">コピー</button>` })),
      sort: ui.cbk.sort, dir: ui.cbk.dir, open: ui.cbk.open, showExtra: ui.cbk.cols, limit: ui.cbk.limit,
    })}
    <details class="daysum"><summary>日別まとめ（日本時間）</summary>
      <table class="mini"><tr><th>日</th><th>投稿</th><th>表示合計</th><th>伸び合計（記録の差）</th><th>表示1位</th></tr>
      ${days.map(([d, v]) => `<tr><td>${esc(d)}</td><td>${fmt(v.n)}</td><td>${fmt(v.v)}</td><td>${v.gN ? `+${fmt(v.g)}（${fmt(v.gN)}件）` : "データ不足"}</td><td>${v.top ? `${fmt(v.top.views)} @${esc(v.top.username || "?")} ${esc(clip(v.top.text, 30))}` : "—"}</td></tr>`).join("")}</table></details>
    <h3>投稿の一覧</h3>
    <div class="ctl"><div class="ctl-b">
      <label class="f">検索<input id="f-cposts-q" data-sec="cposts" data-key="q" type="search" value="${esc(f.q)}" placeholder="本文・@ID・タグ・リプ"></label>
      <label class="f">並べ替え<select data-sec="cposts" data-key="sort">${[["created", "新しい順"], ["vph", "表示/h が高い"], ["views", "表示が多い"], ["likes", "いいねが多い"], ["bookmarks", "ブクマが多い"], ["replies", "リプが多い"], ["growth", "伸び（記録の差）"]].map(([v, l]) => opt(v, f.sort, l)).join("")}</select></label>
      ${sel("cposts", "acct", f.acct, accts.map((a) => [a, "@" + a]), "アカウント")}
      ${sel("cposts", "fmt", f.fmt, formats.map((x) => [x, x]), "形式")}
      ${sel("cposts", "tpl", f.tpl, tpls.map((x) => [x, tLabel(x)]), "型")}
      ${sel("cposts", "hook", f.hook, hooks.map((x) => [x, x]), "フック")}
      ${sel("cposts", "med", f.med, medias.map((x) => [x, x]), "画像・動画")}
      ${sel("cposts", "dom", f.dom, doms.map((x) => [x, x]), "リンク先")}
      ${sel("cposts", "tag", f.tag, tags.map((x) => [x, "#" + x]), "タグ")}
      ${sel("cposts", "kind", f.kind, [["main", "メイン"], ["reply", "リプ"], ["quote", "引用"]], "種類")}
      <label class="f">表示の下限<input data-sec="cposts" data-key="min" inputmode="numeric" value="${esc(f.min)}"></label>
      ${sel("cposts", "del", f.del, [["yes", "消えた投稿だけ"]], "削除")}
    </div></div>
    ${chips([f.q && `検索 ${f.q}`, f.acct && "@" + f.acct, f.fmt, f.tpl && tLabel(f.tpl), f.hook, f.med, f.dom, f.tag && "#" + f.tag, f.kind, f.min && `表示≥${f.min}`, f.del && "消えた投稿"].filter(Boolean))}
    ${table({
      id: "t-cposts",
      columns: [
        { key: "created", label: "日時", main: true, title: true, html: (p) => esc(p.created_at_jst) },
        { key: "username", label: "アカウント", main: true, html: (p) => `@${esc(p.username || "?")}${p.deleted ? ' <span class="pill bad">消えた</span>' : ""}` },
        { key: "text", label: "本文", main: true, wrap: true, html: (p) => esc(clip(p.text, 70)) },
        { key: "format", label: "形式", main: true, html: (p) => (p.kind === "reply" ? '<span class="pill">返信</span>' : `<span class="pill${p.format !== "メインのみ" ? " ac" : ""}">${esc(p.format)}${p.kind === "quote" ? "・引用" : ""}</span>`) },
        { key: "views", label: "表示", num: true, main: true, html: (p) => fmt(p.views) },
        { key: "vph", label: "表示/h", num: true, main: true, html: (p) => fmt(p.vph, 1) },
        { key: "likes", label: "いいね", num: true, main: true, html: (p) => fmt(p.likes) },
        { key: "tpl", label: "型", html: (p) => esc(list(p.templates).map(tLabel).join("、") || "—") },
        { key: "hook", label: "フック", html: (p) => esc(p.hook) },
        { key: "rts", label: "RT", num: true, html: (p) => fmt(p.rts) },
        { key: "replies", label: "リプ", num: true, html: (p) => fmt(p.replies) },
        { key: "bookmarks", label: "ブクマ", num: true, html: (p) => fmt(p.bookmarks) },
        { key: "media", label: "画像・動画", html: (p) => esc(p.media_kind) },
        { key: "dom", label: "リンク先", html: (p) => esc([...new Set([...list(p.links), ...list(p.chain).flatMap((c) => list(c.links))].map((l) => l.final_host))].join(" ") || "—") },
        { key: "growth", label: "伸び（記録の差）", num: true, html: (p) => (p.growth_views == null ? '<span class="mut">データ不足</span>' : `+${fmt(p.growth_views)}`) },
        { key: "chars", label: "文字数", num: true, html: (p) => fmt(p.chars) },
      ],
      rows: rows.map((p) => ({ ...p, _id: p.id, _detail: detail(p) })),
      sort: f.sort, dir: f.dir, open: f.open, showExtra: f.cols, limit: f.limit,
    })}
  </section>`;
}

// ---------- 地域
export function regionSection(ds, ui) {
  const R = ds.extras?.region;
  if (!R) return "";
  const f = ui.rreg;
  const rows = list(R.rows);
  const pick = f.pref ? rows.filter((r) => r.kind === "pref" && r.name === f.pref) : f.region ? rows.filter((r) => (r.kind === "area" && r.name === f.region) || (r.kind === "pref" && r.area === f.region)) : rows.filter((r) => r.kind === "pref");
  const posts = list(ds.collection?.posts).filter((p) => p.kind !== "rt");
  const inSel = (p) => (f.pref ? list(p.regions).includes(f.pref) : f.region ? list(p.regions).some((x) => R.pref_area?.[x] === f.region) || list(p.area_words).includes(f.region) : list(p.regions).length || list(p.area_words).length);
  const rp = posts.filter(inSel);
  const accs = new Set(rp.map((p) => p.username));
  const prefs = list(R.prefs).filter((p) => !f.region || R.pref_area?.[p] === f.region);
  return `<section id="r-region">
    <h2>地域</h2>
    <p class="sub">本文・タグに入っている地域名（47都道府県・主な街・地方。表記ゆれ込み）で分けた分析です。「併用」は地域名と裏垢・繋がりたい系のタグを同じ投稿で使うもの、「単独」は地域名だけのものです。この節の中だけで地域を切り替えます。</p>
    <div class="ctl"><div class="ctl-b">
      ${sel("rreg", "region", f.region, list(R.areas).map((a) => [a, a]), "地方")}
      ${sel("rreg", "pref", f.pref, prefs.map((p) => [p, p]), "都道府県")}
      <span class="sm mut">いま: ${esc(f.pref || f.region || "すべての地域")}</span>
    </div></div>
    <div class="cards">
      ${kpi(fmt(accs.size), "地域名を使う垢")}
      ${kpi(fmt(rp.length), "投稿（取得した全数）")}
      ${kpi(miss(med(rp.map((p) => p.views))), "表示 中央値")}
      ${kpi(miss(med(rp.map((p) => p.vph)), 1), "表示/h 中央値")}
      ${kpi(fmt(rp.reduce((s, p) => s + (p.likes || 0), 0)), "いいね合計")}
      ${kpi(fmt(pick.reduce((s, r) => s + r.combo, 0)), "併用（地域＋裏垢系タグ）")}
      ${kpi(fmt(pick.reduce((s, r) => s + r.solo, 0)), "単独（地域名だけ）")}
    </div>
    <h3>地域ごとのまとめ</h3>
    ${table({
      id: "t-rreg",
      columns: [
        { key: "name", label: "地域", main: true, title: true, html: (r) => `${esc(r.name)} <span class="sm mut">${esc(r.kind === "pref" ? r.area || "" : "地方")}</span>` },
        { key: "posts", label: "投稿", num: true, main: true, html: (r) => fmt(r.posts) },
        { key: "accounts", label: "垢", num: true, main: true, html: (r) => fmt(r.accounts) },
        { key: "views_median", label: "表示 中央値", num: true, main: true, html: (r) => fmt(r.views_median) },
        { key: "combo", label: "併用", num: true, html: (r) => fmt(r.combo) },
        { key: "solo", label: "単独", num: true, html: (r) => fmt(r.solo) },
        { key: "likes", label: "いいね合計", num: true, html: (r) => fmt(r.likes) },
      ],
      rows: sortRows(pick, f.sort, f.dir, { name: (r) => r.name, posts: (r) => r.posts, accounts: (r) => r.accounts, views_median: (r) => r.views_median, combo: (r) => r.combo, solo: (r) => r.solo, likes: (r) => r.likes })
        .map((r) => ({ ...r, _id: r.kind + r.name, _detail: `<p class="sm"><b>一緒に使うタグ</b> ${list(r.co_tags).map(([t, n]) => `#${esc(t)} ${fmt(n)}`).join(" ・ ") || "—"}</p><p class="sm"><b>垢</b> ${list(r.account_list).map((a) => "@" + esc(a)).join(" ")}</p>` })),
      sort: f.sort, dir: f.dir, open: f.open, showExtra: f.cols, limit: f.limit,
    })}
    <div class="grid">
      <div class="box"><h3>上位の投稿（表示順・いまの地域）</h3><ol class="sm">${rp.slice().sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 8).map((p) => `<li>${fmt(p.views)} @${esc(p.username || "?")} ${esc(clip(p.text, 50))} ${xLink(p.url)}</li>`).join("") || "<li>投稿がありません</li>"}</ol></div>
      <div class="box"><h3>地域タグ × ほかのタグ（同じ投稿で使われた回数）</h3>${list(R.combos).length ? `<ol class="sm">${list(R.combos).slice(0, 12).map((c) => `<li>#${esc(c[0])} × #${esc(c[1])} ${fmt(c[2])}</li>`).join("")}</ol>` : '<p class="mut">地域タグとほかのタグの併用はありません。</p>'}</div>
    </div>
  </section>`;
}

// ---------- 同一運営の統合スコア【推測】
export function pairsSection(ds, ui) {
  const pairs = list(ds.extras?.pairs);
  const f = ui.rpairs;
  const KIND = ["文面一致", "同じ画像・動画", "リンク指紋", "タグ運用の被り"];
  const minK = Number(f.min || 1);
  const rows = pairs.filter((p) => p.k >= minK && (!f.q || `${p.a} ${p.b}`.toLowerCase().includes(f.q.toLowerCase())));
  return `<section id="r-pairs">
    <h2>同一運営の統合スコア ${inferred()}</h2>
    <p class="sub">2つの垢ごとに、同じ運営が動かしているかもしれない目印を4種類まで数えて点にしたものです。同じ人だと断定するものではありません（画像の中身は見ていません）。点の付け方: 種類ごとに一致が1件=10点・2件=18点・3件以上=25点、4種類の合計が同一運営スコア（0〜100）。タグ運用の被りはタグの集合が7割以上同じなら1件です。</p>
    <div class="ctl"><div class="ctl-b"><label class="f">検索<input id="f-rpairs-q" data-sec="rpairs" data-key="q" type="search" value="${esc(f.q)}" placeholder="@ID"></label>
      <label class="f">一致の種類<select data-sec="rpairs" data-key="min">${[1, 2, 3].map((n) => opt(n, f.min || 1, `${n}種類以上`)).join("")}</select></label></div></div>
    ${table({
      id: "t-rpairs",
      columns: [
        { key: "a", label: "垢A", main: true, title: true, html: (p) => `@${esc(p.a)}` },
        { key: "b", label: "垢B", main: true, html: (p) => `@${esc(p.b)}` },
        { key: "s", label: "スコア", num: true, main: true, html: (p) => `<b>${fmt(p.s)}</b>` },
        { key: "k", label: "種類", num: true, main: true, html: (p) => fmt(p.k) },
        { key: "kinds", label: "一致の内訳", wrap: true, html: (p) => esc(KIND.map((k, i) => (p.n[i] ? `${k} ${p.n[i]}` : "")).filter(Boolean).join(" ・ ")) },
      ],
      rows: sortRows(rows, f.sort, f.dir, { a: (p) => p.a, b: (p) => p.b, s: (p) => p.s, k: (p) => p.k }).map((p, i) => ({ ...p, _id: i, _detail: `
        <table class="mini"><tr><th>一致の種類</th><th>一致した数</th><th>根拠（最大3件）</th></tr>
        <tr><td>文面一致</td><td>${fmt(p.n[0])}</td><td>${list(p.e?.dup).map((d) => `${esc(d[0])}（類似度${fmt(d[1])}）`).join("<br>") || "一致なし"}</td></tr>
        <tr><td>同じ画像・動画</td><td>${fmt(p.n[1])}</td><td>${p.n[1] ? "同じ media_key を使った投稿があります" : "一致なし"}</td></tr>
        <tr><td>リンク指紋</td><td>${fmt(p.n[2])}</td><td>${list(p.e?.link).map(esc).join("<br>") || "一致なし"}</td></tr>
        <tr><td>タグ運用の被り</td><td>${fmt(p.n[3])}</td><td>${p.e?.tag ? `${list(p.e.tag[0]).map((t) => "#" + esc(t)).join(" ")}（${fmt(p.e.tag[1])}%）` : "一致なし"}</td></tr></table>` })),
      sort: f.sort, dir: f.dir, open: f.open, showExtra: f.cols, limit: f.limit,
    })}
    ${pairs.length ? "" : '<p class="mut">条件に合うペアがありません（今回取れた投稿の中では）。</p>'}
  </section>`;
}

// ---------- 候補・ジャンル判定
export function candsSection(ds, ui) {
  const E = ds.extras || {};
  const c = list(E.candidates);
  const f = ui.rcands;
  const rows = c.filter((x) => (!f.q || String(x.username).toLowerCase().includes(f.q.toLowerCase())) && (!f.role || x.label === f.role));
  const labs = [...new Set(c.map((x) => x.label))];
  const moves = list(E.genre_moves);
  return `<section id="r-cands">
    <h2>候補・ジャンル判定</h2>
    <p class="sub">見つけたけれど、まだタイムラインを追っていない垢です。処理順は最大インプ（保存した投稿の中で）の大きい順、インプが無い垢はフォロワー順です。X の読み取り上限があるので、1回に追える数には限りがあります。</p>
    <div class="box"><h3>次に調べる候補（処理順 上位10）</h3><ol class="sm">${c.slice(0, 10).map((x) => `<li>@${esc(x.username)} ・ ${esc(x.label)} ・ ${esc(x.status)} ・ ${esc(x.key)}</li>`).join("") || "<li>待ちなし</li>"}</ol>
      <p class="sm mut">待ち全体 ${fmt(c.length)}件・うち投稿あり ${fmt(c.filter((x) => x.n_saved).length)}件</p></div>
    <div class="ctl"><div class="ctl-b"><label class="f">検索<input id="f-rcands-q" data-sec="rcands" data-key="q" type="search" value="${esc(f.q)}" placeholder="@ID"></label>${sel("rcands", "role", f.role, labs.map((l) => [l, l]), "見つけ方")}</div></div>
    ${table({
      id: "t-rcands",
      columns: [
        { key: "rank", label: "順", num: true, main: true, title: true, html: (x) => fmt(x.rank) },
        { key: "username", label: "アカウント", main: true, html: (x) => `@${esc(x.username)} ${xLink(`https://x.com/${x.username}`, "X")}` },
        { key: "label", label: "見つけ方", main: true, html: (x) => esc(x.label) },
        { key: "max_life", label: "最大インプ（保存分）", num: true, main: true, html: (x) => miss(x.max_life) },
        { key: "followers", label: "フォロワー", num: true, html: (x) => miss(x.followers) },
        { key: "n_saved", label: "保存した投稿", num: true, html: (x) => fmt(x.n_saved) },
      ],
      rows: sortRows(rows, f.sort, f.dir, { rank: (x) => x.rank, username: (x) => x.username, label: (x) => x.label, max_life: (x) => x.max_life, followers: (x) => x.followers, n_saved: (x) => x.n_saved }).map((x) => ({ ...x, _id: x.username })),
      sort: f.sort, dir: f.dir, open: new Set(), showExtra: f.cols, limit: f.limit,
    })}
    <h3>ジャンルを移した垢</h3>
    <p class="sm mut">プロフィール（名前・自己紹介・場所）に都道府県や街の名前があるか、投稿の3割以上に地域名があれば地域系、それ以外は一般ネカマにしています。「関東」「関西」など地方の名前だけでは地域系にしていません。</p>
    ${moves.length ? `<div class="tw"><table class="cz"><thead><tr><th>アカウント</th><th>元</th><th>いま</th><th>理由</th></tr></thead><tbody>${moves.map((m) => `<tr><td>@${esc(m.username)}</td><td>${m.origin === "region" ? "地域系" : "一般ネカマ"}</td><td><b>${m.genre === "region" ? "地域系" : "一般ネカマ"}</b></td><td class="w">${esc(m.why)}</td></tr>`).join("")}</tbody></table></div>` : '<p class="mut">移した垢はありません。</p>'}
    <div class="box"><h3>まだ取れていないもの（データ不足）</h3><ul class="sm"><li>${esc(E.amp_note || "")}</li><li>${esc(E.backfill_note || "")}</li><li>運営自身の垢を外す「除外名簿」は、この調査では使っていません。</li></ul></div>
  </section>`;
}

export const EXTRA_GUIDE = `
  <dt>アカウントの状態</dt><dd>X のユーザー検索で1垢ずつ今の状態を見ます。鍵垢=非公開、凍結=凍結の表示、削除・存在しない=ユーザー名で見つからない（改名の可能性もあります）。シャドウバン疑い（推定）は、取得から12〜72時間の投稿の表示中央値が、3〜30日前の投稿の20%未満（両方3件以上）のときだけ付けます。死亡=シャドウバン疑い・凍結・削除の合計です。</dd>
  <dt>未成年かもの比較</dt><dd>未成年かも群とその他で、フォロワーが増えた割合（収集時→状態確認時）・最大インプの中央値・おすすめ拡散の割合・死亡率を並べます。どちらかが5垢未満ならデータ不足です。</dd>
  <dt>GIF</dt><dd>画像・動画の区別で、動くGIFは「動画」と分けて「GIF」にしています。</dd>
  <dt>表示/h</dt><dd>表示 ÷ 投稿してから取得までの時間。古い投稿ほど小さく出るので、新しい投稿どうしで比べるのが向いています。</dd>
  <dt>形式（メインのみ／リプ訴求）</dt><dd>本人が自分の投稿にリプで訴求（リンク・プロフ誘導・DM誘導など）していれば「リプ訴求(本人)」、別の垢が15分以内にリプした、または同じ組が120分以内に繰り返しリプしていれば B垢 とみなして「リプ訴求(B垢)」。それ以外の第三者のリプ（凸）は数えません。リプ欄を読めていない投稿は「メインのみ」に入ることがあります（行を開くと読んだかどうかが出ます）。</dd>
  <dt>フック</dt><dd>本文の狙いを規則で分けたものです（リスト型・いいね誘導・募集・誘い・自己紹介・スペック・質問・欲求のつぶやき・日常）。上から順に最初に当たったものを1つだけ付けます。</dd>
  <dt>最大インプ（7日／生涯）</dt><dd>「7日最大」=直近7日の保存投稿の中での最大インプ。「生涯最大」=保存してある全投稿の中での最大インプ（X 全体の過去最大ではありません）。</dd>
  <dt>おすすめ拡散（推定） ${inferred()}</dt><dd>7日最大インプがフォロワーの3倍以上かつ2,000以上、または20,000以上=あり（強）。1.5倍以上かつ3,000以上=弱め。おすすめタブを直接見たものではありません。</dd>
  <dt>文面重複率</dt><dd>保存投稿のうち、URL・タグ・@を除いた本文が12字以上のものを対象に、ほかの投稿とほぼ同じ文面（本文が一致、または3文字ずつの断片の類似度が0.8以上）の割合。対象が5件未満はデータ不足。画像や動画は見ていません。</dd>
  <dt>注目スコア</dt><dd>表示中央値（35点）・直近48時間の表示/h（25点）・おすすめ拡散（20点）・投稿/日（10点）・文面重複50%以上（10点）を足したもの（0〜100）。計算し直すたびに差分を「スコア変動の履歴」に追記します。</dd>
  <dt>未成年かも ${inferred()}</dt><dd>JK・制服などの語が本文やプロフィールに見つかっただけの目印です。年齢は分からず、除外にも使っていません。「学校」だけは弱いシグナルです。</dd>
  <dt>伸び（記録の差）</dt><dd>同じ投稿を2回以上記録できたときの表示の増加。記録が1回だけならデータ不足です。</dd>
  <dt>データの鮮度</dt><dd>各データを X から読んだ時刻です。24時間以上前のものには ⚠ が付きます。</dd>`;
