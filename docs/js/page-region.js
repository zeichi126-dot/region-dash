import { esc, fmt, fmtJst } from "./format.js";
import {
  AGE_BUCKETS, categoryHtml, depthLabel, hoursToArray, list, roleLabel, templateLabel,
} from "./region/labels.js";
import { bars, chips, heat, inferred, kpi, miss, scatter, spark, table, xLink } from "./widgets.js";
import { DEAD_ST, EXTRA_GUIDE, ST_ORDER, candsSection, statusHtml, stCell, stOf, collectionSection, freshHtml, pairsSection, regionSection, scorelogHtml, tLabel } from "./page-extra.js";

export const REGION_NAV = [
  ["r-overview", "概要", null],
  ["c-posts", "投稿コレクション", (ds) => list(ds.collection?.posts).length],
  ["r-accounts", "アカウント", (ds) => list(ds.accounts).length],
  ["r-posts", "投稿一覧", (ds) => list(ds.posts).length],
  ["r-tags", "タグ", (ds) => list(ds.tags?.hashtags).length],
  ["r-region", "地域", (ds) => list(ds.extras?.region?.rows).filter((r) => r.kind === "pref").length],
  ["r-links", "リンク", (ds) => list(ds.links?.links).length],
  ["r-network", "つながり", (ds) => list(ds.network?.sync_posting_groups).length],
  ["r-pairs", "同一運営", (ds) => list(ds.extras?.pairs).length],
  ["r-growth", "伸び", (ds) => Object.keys(ds.growth?.age_curve_per_account || {}).length],
  ["r-cands", "候補", (ds) => list(ds.extras?.candidates).length],
  ["r-guide", "解説", null],
];

function clip(text, n = 80) {
  const s = String(text || "");
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

export function renderRegion(ds, ui) {
  const accounts = list(ds.accounts);
  const posts = list(ds.posts);
  const tags = ds.tags || {};
  const network = ds.network || {};
  const links = list(ds.links?.links);
  const curves = ds.growth?.age_curve_per_account || {};
  const targets = accounts.filter((a) => a.role === "target");
  const timeline = accounts.filter((a) => a.depth === "timeline");
  const med = (arr) => {
    const nums = arr.filter((n) => n != null && !Number.isNaN(Number(n))).map(Number).sort((a, b) => a - b);
    if (!nums.length) return null;
    const m = Math.floor(nums.length / 2);
    return nums.length % 2 ? nums[m] : (nums[m - 1] + nums[m]) / 2;
  };
  const f = ui.rposts;
  const filteredPosts = posts.filter((post) => {
    if (f.region && !list(post.regions).includes(f.region)) return false;
    if (f.template && !list(post.templates).includes(f.template)) return false;
    if (f.hash === "yes" && !list(post.hashtags).length) return false;
    if (f.hash === "no" && list(post.hashtags).length) return false;
    if (f.min !== "" && Number(post.views) < Number(f.min)) return false;
    if (f.q) {
      const hay = [post.username, post.text, ...list(post.regions), ...list(post.templates)].join("\n").toLowerCase();
      if (!hay.includes(f.q.toLowerCase())) return false;
    }
    return true;
  }).sort((a, b) => {
    const sign = f.dir === "asc" ? 1 : -1;
    const av = f.sort === "views" ? Number(a.views) : f.sort === "views_per_hour" ? Number(a.views_per_hour) : Date.parse(a.created_at_utc);
    const bv = f.sort === "views" ? Number(b.views) : f.sort === "views_per_hour" ? Number(b.views_per_hour) : Date.parse(b.created_at_utc);
    return ((av || 0) - (bv || 0)) * sign;
  });
  const regions = [...new Set(posts.flatMap((p) => list(p.regions)))].sort((a, b) => a.localeCompare(b, "ja"));
  const templates = [...new Set(posts.flatMap((p) => list(p.templates)))].sort();
  const af = ui.racc;
  const accRows = accounts.filter((a) => !af.q || `${a.username} ${a.name} ${list(a.regions).join(" ")}`.toLowerCase().includes(af.q.toLowerCase()));
  const X = ds.extras?.accounts || {};
  const xa = (a) => X[a.username] || {};
  const metric = (a, key) => key === "followers" ? a.followers : key === "views_median" ? a.stats?.views_median : key === "views_h" ? a.stats?.recent48h_views_per_hour_median
    : key === "score" ? xa(a).score : key === "max7" ? xa(a).max7 : key === "max_life" ? xa(a).max_life : key === "osu" ? xa(a).osu : key === "dup" ? (xa(a).dup_rate >= 0 ? xa(a).dup_rate : null)
    : key === "posts_day" ? a.stats?.main_posts_per_day_last30d : key === "username" ? null : a.stats?.main_posts_per_day_last30d;
  const osuCell = (v) => v == null ? '<span class="mut">データ不足</span>' : v === 2 ? '<span class="pill bad">あり</span>' : v === 1 ? '<span class="pill">弱め</span>' : '<span class="mut">なし</span>';
  const dupCell = (x) => x.dup_rate == null ? "—" : x.dup_rate < 0 ? `<span class="mut">データ不足</span> <span class="sm mut">(対象${fmt(x.dup_n || 0)}件)</span>` : `<b${x.dup_rate >= 50 ? ' style="color:var(--bad)"' : ""}>${fmt(x.dup_rate)}%</b> <span class="sm mut">(対象${fmt(x.dup_n)}件)</span>`;
  accRows.sort((a, b) => {
    const av = metric(a, af.sort);
    const bv = metric(b, af.sort);
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    return (av - bv) * (af.dir === "asc" ? 1 : -1);
  });
  const tmpl = list(tags.templates).slice().sort((a, b) => (b.views_median || 0) - (a.views_median || 0));
  const syncs = list(network.sync_posting_groups);

  return `
  <section id="r-overview">
    <h2>概要</h2>
    ${freshHtml(ds)}
    <p class="sub">${esc(ds.description || "")} 取得は ${esc(ds.window?.label || "—")}。対象は ${esc(targets.slice(0, 12).map((a) => "@" + a.username).join("、") || "—")}${targets.length > 12 ? ` ほか${targets.length - 12}垢` : ""}。</p>
    ${scorelogHtml(ds)}
    ${statusHtml(ds)}
    <div class="cards">
      ${kpi(fmt(accounts.length), "アカウント", `タイムライン ${fmt(timeline.length)}`)}
      ${kpi(fmt(posts.length), "投稿", `本文 ${fmt(posts.filter((p) => p.kind === "main").length)}`)}
      ${kpi(fmt(targets.length), "対象")}
      ${kpi(fmt(accounts.filter((a) => a.role === "b_or_contact_account").length), "連絡先")}
      ${kpi(miss(med(timeline.map((a) => a.stats?.views_median))), "表示中央値", "タイムライン取得分")}
      ${kpi(fmt(syncs.length), "同時投稿", "【推測】")}
      ${kpi(fmt(links.length), "展開したリンク")}
      ${kpi(fmt(list(tags.hashtags).length), "ハッシュタグ")}
      ${kpi(fmt(list(tags.regions).length), "地域")}
      ${kpi(fmt(Object.keys(curves).length), "伸びの曲線")}
    </div>
    <div class="grid">
      <div class="box"><h3>型の件数</h3>${bars(list(tags.templates).slice().sort((a, b) => b.posts - a.posts).slice(0, 5).map((r) => ({ label: tLabel(r.template), value: r.posts, display: fmt(r.posts) })))}</div>
      <div class="box"><h3>表示/h が高いアカウント</h3>${bars(accounts.filter((a) => a.stats?.recent48h_views_per_hour_median != null).sort((a, b) => b.stats.recent48h_views_per_hour_median - a.stats.recent48h_views_per_hour_median).slice(0, 5).map((a) => ({ label: "@" + a.username, value: a.stats.recent48h_views_per_hour_median, display: `${fmt(a.stats.recent48h_views_per_hour_median, 1)} /時` })))}</div>
      <div class="box"><h3>地域の表示中央値</h3>${bars(list(tags.regions).slice().sort((a, b) => b.views_median - a.views_median).slice(0, 5).map((r) => ({ label: r.region, value: r.views_median, display: fmt(r.views_median) })))}</div>
    </div>
  </section>
  ${collectionSection(ds, ui)}
  <section id="r-accounts">
    <h2>アカウント</h2>
    <p class="sub">フォロワー、表示中央値、直近48時間の表示/h、30日の投稿/日で並べます。空欄はデータ不足です。行を開くと時刻・型・上位投稿・リンクです。</p>
    <div class="ctl"><div class="ctl-b"><label class="f">検索<input id="f-racc-q" data-sec="racc" data-key="q" type="search" value="${esc(af.q)}" placeholder="@アカウント・地域"></label>
      <label class="f">おすすめ拡散（推定）<select data-sec="racc" data-key="bomb"><option value="">すべて</option><option value="2" ${af.bomb === "2" ? "selected" : ""}>あり（強）</option><option value="1" ${af.bomb === "1" ? "selected" : ""}>あり＋弱め</option></select></label>
      <label class="f">状態<select data-sec="racc" data-key="st"><option value="">すべて</option><option value="alive" ${af.st === "alive" ? "selected" : ""}>生存のみ</option><option value="dead" ${af.st === "dead" ? "selected" : ""}>死亡のみ（すべて）</option>${ST_ORDER.slice(1).map((k) => `<option value="${esc(k)}" ${af.st === k ? "selected" : ""}>${esc(k === "シャドウバン疑い" ? "シャドウバン疑い（推定）" : k)}</option>`).join("")}</select></label>
      <label class="f">役割<select data-sec="racc" data-key="role"><option value="">すべて</option>${["target", "similar", "b_or_contact_account"].map((r) => `<option value="${r}" ${af.role === r ? "selected" : ""}>${esc(roleLabel(r))}</option>`).join("")}</select></label>
    </div></div>
    ${chips([af.q && `検索 ${af.q}`, af.role && roleLabel(af.role), af.st && (af.st === "alive" ? "生存のみ" : af.st === "dead" ? "死亡のみ" : af.st)].filter(Boolean))}
    ${table({
      id: "t-racc",
      columns: [
        { key: "username", label: "アカウント", main: true, title: true, html: (a) => `@${esc(a.username)} <span class="pill">${esc(roleLabel(a.role))}</span>` },
        { key: "followers", label: "フォロワー", num: true, main: true, html: (a) => miss(a.followers) },
        { key: "views_median", label: "表示中央値", num: true, main: true, html: (a) => miss(a.stats?.views_median) },
        { key: "views_h", label: "表示/h", num: true, main: true, html: (a) => miss(a.stats?.recent48h_views_per_hour_median, 1) },
        { key: "posts_day", label: "投稿/日", num: true, main: true, html: (a) => miss(a.stats?.main_posts_per_day_last30d, 2) },
        { key: "score", label: "注目スコア", num: true, main: true, html: (a) => miss(xa(a).score) },
        { key: "st", label: "状態", main: true, html: (a) => stCell(stOf(ds, a.username)) },
        { key: "osu", label: "おすすめ拡散（推定）", main: true, html: (a) => osuCell(xa(a).osu) },
        { key: "max7", label: "7日最大インプ", num: true, html: (a) => miss(xa(a).max7) },
        { key: "max_life", label: "生涯最大インプ（保存分）", num: true, html: (a) => miss(xa(a).max_life) },
        { key: "dup", label: "文面重複率", num: true, html: (a) => dupCell(xa(a)) },
        { key: "minor", label: "未成年かも【推測】", html: (a) => list(xa(a).minor_words).length ? `<span class="pill in">${esc(list(xa(a).minor_words).join("・"))}${xa(a).minor_weak ? "（弱）" : ""}</span>` : "—" },
        { key: "depth", label: "深さ", html: (a) => esc(depthLabel(a.depth)) },
        { key: "regions", label: "地域", html: (a) => esc(list(a.regions).join("、") || "—") },
      ],
      rows: accRows.filter((a) => (!af.st || ((s) => af.st === "alive" ? s?.st === "生存" : af.st === "dead" ? DEAD_ST.has(s?.st) : s?.st === af.st)(stOf(ds, a.username)))).filter((a) => (!af.role || a.role === af.role) && (!af.bomb || (xa(a).osu != null && xa(a).osu >= Number(af.bomb)))).map((a) => ({
        ...a,
        _id: a.username,
        _detail: accountDetail(a, xa(a)),
      })),
      sort: af.sort, dir: af.dir, open: af.open, showExtra: af.cols, limit: af.limit,
    })}
  </section>
  <section id="r-posts">
    <h2>投稿一覧</h2>
    <p class="sub">最初の調査で集めた投稿の一覧です（新しく集めた分と全部の形の分析は「投稿コレクション」）。新しい順が初期です。アカウント・本文・地域・型で検索します。</p>
    <div class="ctl"><div class="ctl-b">
      <label class="f">検索<input id="f-rposts-q" data-sec="rposts" data-key="q" type="search" value="${esc(f.q)}" placeholder="アカウント・本文"></label>
      <label class="f">地域<select data-sec="rposts" data-key="region"><option value="">すべて</option>${regions.map((r) => `<option ${f.region === r ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></label>
      <label class="f">型<select data-sec="rposts" data-key="template"><option value="">すべて</option>${templates.map((t) => `<option value="${esc(t)}" ${f.template === t ? "selected" : ""}>${esc(tLabel(t))}</option>`).join("")}</select></label>
      <label class="f">ハッシュタグ<select data-sec="rposts" data-key="hash"><option value="">すべて</option><option value="yes" ${f.hash === "yes" ? "selected" : ""}>あり</option><option value="no" ${f.hash === "no" ? "selected" : ""}>なし</option></select></label>
      <label class="f">表示の下限<input data-sec="rposts" data-key="min" inputmode="numeric" value="${esc(f.min)}"></label>
    </div></div>
    ${chips([f.q && `検索 ${f.q}`, f.region, f.template && tLabel(f.template), f.hash === "yes" && "ハッシュタグあり", f.hash === "no" && "ハッシュタグなし", f.min && `表示≥${f.min}`].filter(Boolean))}
    ${table({
      id: "t-rposts",
      columns: [
        { key: "created", label: "日時", main: true, title: true, html: (p) => esc(fmtJst(p.created_at_utc)) },
        { key: "username", label: "アカウント", main: true, html: (p) => esc(p.username || "—") },
        { key: "regions", label: "地域", main: true, html: (p) => esc(list(p.regions).join("、") || "—") },
        { key: "views", label: "表示", num: true, main: true, html: (p) => fmt(p.views) },
        { key: "views_per_hour", label: "表示/h", num: true, main: true, html: (p) => fmt(p.views_per_hour, 1) },
        { key: "templates", label: "型", html: (p) => esc(list(p.templates).map(tLabel).join("、") || "—") },
        { key: "likes", label: "いいね", num: true, html: (p) => `${fmt(p.likes)}${list(p.bomb_signal).length ? " " : ""}` },
      ],
      rows: filteredPosts.map((p) => ({ ...p, _id: p.id, _detail: `<p>${esc(p.text || "")}</p><p>${list(p.bomb_signal).length ? inferred() : ""} ${esc(list(p.bomb_signal).join(" / "))}</p><p>${xLink(p.url)}</p>` })),
      sort: f.sort, dir: f.dir, open: f.open, showExtra: f.cols, limit: f.limit,
    })}
  </section>
  <section id="r-tags">
    <h2>タグ・地域</h2>
    <p class="sub">件数と表示中央値です。検索で集めた投稿が混ざるので、差はサンプルの記述で、因果ではありません。</p>
    <div class="grid">
      <div class="box"><h3>型の量 × 表示中央値</h3>${scatter(tmpl.map((r) => ({ x: r.posts, y: r.views_median, label: tLabel(r.template) })))}<p class="sm mut">ピンク=量も表示も中央以上 / 青=量は多いが表示は下 / オレンジ=量は少ないが表示は上 / 灰=両方下。点線は中央値。</p></div>
      <div class="box"><h3>ハッシュタグ</h3>${bars(list(tags.hashtags).slice(0, 5).map((r) => ({ label: "#" + r.tag, value: r.views_median, display: fmt(r.views_median) })))}</div>
    </div>
    <h3>アカウント内のハッシュタグ差</h3>
    ${table({
      id: "t-lift",
      columns: [
        { key: "username", label: "アカウント", main: true, title: true, html: (r) => esc(r.username) },
        { key: "lift", label: "比", num: true, main: true, html: (r) => fmt(r.lift, 2) },
        { key: "tagged_median_views", label: "タグあり", num: true, main: true, html: (r) => fmt(r.tagged_median_views) },
        { key: "untagged_median_views", label: "タグなし", num: true, main: true, html: (r) => fmt(r.untagged_median_views) },
      ],
      rows: list(tags.hashtag_lift_within_account),
      sort: "lift", dir: "desc", open: new Set(), showExtra: true, limit: 20,
    })}
    <h3>型の順位</h3>
    ${table({
      id: "t-tmpl",
      columns: [
        { key: "template", label: "型", main: true, title: true, html: (r) => esc(tLabel(r.template)) },
        { key: "posts", label: "投稿", num: true, main: true, html: (r) => fmt(r.posts) },
        { key: "views_median", label: "表示中央値", num: true, main: true, html: (r) => fmt(r.views_median) },
        { key: "accounts", label: "アカウント", num: true, html: (r) => fmt(r.accounts) },
      ],
      rows: tmpl.map((r) => ({ ...r, _id: r.template })),
      sort: "views_median", dir: "desc", open: new Set(), showExtra: ui.rtags.cols, limit: 20,
    })}
    <h3>地域</h3>
    ${table({
      id: "t-reg",
      columns: [
        { key: "region", label: "地域", main: true, title: true, html: (r) => esc(r.region) },
        { key: "posts", label: "投稿", num: true, main: true, html: (r) => fmt(r.posts) },
        { key: "views_median", label: "表示中央値", num: true, main: true, html: (r) => fmt(r.views_median) },
        { key: "accounts", label: "アカウント", num: true, html: (r) => fmt(r.accounts) },
      ],
      rows: list(tags.regions),
      sort: "posts", dir: "desc", open: new Set(), showExtra: true, limit: 40,
    })}
  </section>
  ${regionSection(ds, ui)}
  <section id="r-links">
    <h2>リンク</h2>
    <p class="sub">${esc(ds.links?.note || "")} 分類に inferred とあるものに【推測】を付けています。</p>
    ${table({
      id: "t-rlinks",
      columns: [
        { key: "short_domain", label: "短縮", main: true, title: true, html: (r) => esc(r.short_domain || "—") },
        { key: "asp_code", label: "ASP", main: true, html: (r) => esc(r.asp_code || "—") },
        { key: "final_host", label: "最終ホスト", main: true, html: (r) => esc(r.final_host || "データ不足") },
        { key: "owners", label: "アカウント", main: true, html: (r) => esc(list(r.owners).slice(0, 4).join(" ")) },
        { key: "cat", label: "着地", wrap: true, html: (r) => `${categoryHtml(r.destination?.category)} ${esc(clip(r.destination?.service, 60))}` },
      ],
      rows: links.map((r, i) => ({ ...r, _id: i, _detail: `<p>${esc(r.bio_url || "")}</p><ol>${list(r.redirect_chain).map((s) => `<li>${esc(s)}</li>`).join("")}</ol>` })),
      sort: "short_domain", dir: "asc", open: ui.rlinks.open, showExtra: ui.rlinks.cols, limit: ui.rlinks.limit,
    })}
  </section>
  <section id="r-network">
    <h2>つながり ${inferred()}</h2>
    <p class="sub">連絡先アカウントと、同じ5分に同じ型を出した組です。同時投稿は予約や同一運用の推測で、断定ではありません。</p>
    <h3>連絡先</h3>
    ${table({
      id: "t-contact",
      columns: [
        { key: "username", label: "アカウント", main: true, title: true, html: (a) => esc("@" + a.username) },
        { key: "followers", label: "フォロワー", num: true, main: true, html: (a) => fmt(a.followers) },
        { key: "bio", label: "プロフィール", wrap: true, main: true, html: (a) => esc(clip(a.bio, 80)) },
        { key: "cat", label: "着地", html: (a) => categoryHtml(a.bio_link_destination?.category) },
      ],
      rows: list(network.b_or_contact_accounts).map((a) => ({ ...a, _id: a.username, _detail: `<p>${xLink(a.bio_link, "リンク")} ${xLink(a.profile_url, "Xで開く")}</p>` })),
      sort: "followers", dir: "desc", open: new Set(), showExtra: true, limit: 20,
    })}
    <h3>同時投稿の組 ${inferred()}</h3>
    ${table({
      id: "t-rsync",
      columns: [
        { key: "template", label: "型", main: true, title: true, html: (g) => esc(tLabel(g.template)) },
        { key: "n", label: "人数", num: true, main: true, html: (g) => fmt(g.n) },
        { key: "when", label: "時刻", main: true, html: (g) => esc(g.bucket_5min_jst || "") },
        { key: "accounts", label: "アカウント", wrap: true, html: (g) => esc(list(g.accounts).slice(0, 8).join(" ")) },
      ],
      rows: syncs.map((g, i) => ({ ...g, _id: i })),
      sort: "n", dir: "desc", open: new Set(), showExtra: true, limit: ui.rnet.limit,
    })}
  </section>
  ${pairsSection(ds, ui)}
  <section id="r-growth">
    <h2>伸び</h2>
    <p class="sub">${esc(ds.growth?.note || "")} 短時間の差分は朝の約11分だけで、増分が小さいのは閑散の観測です。</p>
    ${table({
      id: "t-growth",
      columns: [
        { key: "name", label: "アカウント", main: true, title: true, html: (r) => `@${esc(r.name)}` },
        { key: "spark", label: "年齢別", main: true, html: (r) => spark(AGE_BUCKETS.map((b) => r.buckets[b]?.median).filter((n) => n != null)) },
        ...AGE_BUCKETS.map((b) => ({ key: b, label: b, num: true, main: ["3-12h", "12-24h", ">14d"].includes(b), html: (r) => r.buckets[b] ? fmt(r.buckets[b].median) : "データ不足" })),
      ],
      rows: Object.entries(curves).map(([name, row]) => ({ name, buckets: row.views_median_by_post_age || {}, _id: name })),
      sort: "name", dir: "asc", open: new Set(), showExtra: ui.rgrowth.cols, limit: 30,
    })}
    ${Object.entries(ds.growth?.snapshot_deltas || {}).map(([name, snap]) => `<h3>${esc(name)} の短時間差分</h3><p class="sm mut">${esc(snap.note || "")} 合計 ${fmt(snap.total_views_delta_25posts)}。</p>`).join("")}
  </section>
  ${candsSection(ds, ui)}
  <section id="r-guide">
    <h2>数字の見方</h2>
    <dl class="guide">
      <dt>深さ</dt><dd>タイムライン=自分の投稿を取得。検索のみ=検索に出た投稿だけ。プロフィールのみ=投稿本文は取れていません。後者の表示はデータ不足になることがあります。</dd>
      <dt>表示中央値 / 表示/h / 投稿/日</dt><dd>アカウントに付いた集計です。表示/h は直近48時間の中央値、投稿/日は直近30日です。無い場合はデータ不足です。</dd>
      <dt>型</dt><dd>本文の言い回しを規則で分けた名前です。地域名そのものではありません。</dd>
      <dt>ハッシュタグの比</dt><dd>同じアカウントの中で、タグありの表示中央値 ÷ タグなしです。1未満ならタグ付きの方が少ない、という記述です。</dd>
      <dt>量×表示の散布図</dt><dd>型の投稿数（対数）と表示中央値です。点線は今回の中央値で、4つに分けています。</dd>
      <dt>リンクの【推測】</dt><dd>着地の分類に inferred と書いてあるものです。ページの見た目からの推定で、断定ではありません。</dd>
      <dt>同時投稿 ${inferred()}</dt><dd>同じ型が同じ5分に3アカウント以上。予約投稿や同一の道具の可能性で、運営者を特定したわけではありません。</dd>
      <dt>いいね印 ${inferred()}</dt><dd>いいねが多くRTが0、などの比率です。誰がいいねしたかは見えていません。</dd>
      <dt>伸びの曲線</dt><dd>取得時点で、投稿してからの時間ごとに表示の中央値を置いた断面です。同じ投稿を追った折れ線ではありません。</dd>
      <dt>短時間の差分</dt><dd>対象3アカウントの新しい25件を、約11分あけて見た差です。朝の閑散なので増分は小さく出ます。</dd>
      ${EXTRA_GUIDE}
      <dt>データ不足</dt><dd>その深さまでは数字を作っていない、または件数が足りない状態です。0件とは別です。</dd>
    </dl>
  </section>`;
}

function accountDetail(account, x = {}) {
  const hours = hoursToArray(account.posting_hours_jst);
  const templates = Object.entries(account.templates || {}).sort((a, b) => b[1] - a[1]);
  const top = list(account.top_posts);
  const dest = account.bio_link_destination || {};
  return `<p>${esc(account.bio || "プロフィール文なし")}</p>
    <p>${esc(depthLabel(account.depth))} ${account.protected ? '<span class="pill bad">非公開</span>' : ""}</p>
    <h4>投稿時刻</h4>${hours.some((n) => n) ? heat(hours) : `<p class="mut">データ不足</p>`}
    <h4>型</h4><p>${templates.map(([id, n]) => `<span class="pill ac">${esc(tLabel(id))} ${fmt(n)}</span>`).join(" ") || "—"}</p>
    <h4>リンク ${/inferred/i.test(dest.category || "") ? inferred() : ""}</h4>
    <p>${categoryHtml(dest.category)} ${esc(dest.service || "")}</p>
    <p class="sm">${esc(account.bio_link_chain?.note || "")}</p>
    <h4>nk-dash 型の指標</h4>
    <p class="sm">注目スコア ${miss(x.score)} ・ 7日最大 ${miss(x.max7)} ・ 生涯最大（保存分） ${miss(x.max_life)} ・ 保存した投稿 ${fmt(x.n_saved)}件 ・ 作成日 ${esc(fmtJst(x.created || account.created_at))}
    ${x.genre_why ? `<br>ジャンル判定: ${esc(x.genre_why)}${x.moved ? "（移した垢）" : ""}` : ""}</p>
    <h4>表示の多い投稿</h4>
    <ul>${top.map((p) => `<li>${fmt(p.views)} ${esc(clip(p.text, 60))} ${xLink(p.url)}</li>`).join("") || "<li>データ不足</li>"}</ul>`;
}
