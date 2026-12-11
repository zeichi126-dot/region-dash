import { esc, fmt } from "./format.js";

export function kpi(value, label, sub) {
  return `<article class="card"><b>${esc(value)}</b><span>${esc(label)}</span>${sub ? `<span>${esc(sub)}</span>` : ""}</article>`;
}

export function bars(items) {
  const max = Math.max(1, ...items.map((item) => Number(item.value) || 0));
  return items.map((item) => {
    const width = Math.max(0, Math.min(100, ((Number(item.value) || 0) / max) * 100));
    return `<div class="rank"><span class="rl" title="${esc(item.label)}">${esc(item.label)}</span><span class="rt"><span class="rf" style="width:${width.toFixed(1)}%"></span></span><span class="rv">${esc(item.display ?? fmt(item.value))}</span></div>`;
  }).join("");
}

export function heat(counts) {
  const max = Math.max(1, ...counts);
  return `<div class="heat" role="img" aria-label="時刻の分布">${counts.map((count, hour) => {
    const alpha = 0.08 + (count / max) * 0.8;
    return `<i style="background:rgba(56,189,248,${alpha.toFixed(2)})" title="${hour}時 ${fmt(count)}件"><b>${hour % 2 === 0 ? hour : ""}</b></i>`;
  }).join("")}</div>`;
}

export function spark(values) {
  const nums = values.map(Number).filter((n) => !Number.isNaN(n));
  if (nums.length < 2) return `<span class="mut">データ不足</span>`;
  const w = 80;
  const h = 22;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const pts = nums.map((n, i) => {
    const x = (i / (nums.length - 1)) * w;
    const y = h - 1 - ((n - min) / (max - min || 1)) * (h - 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const color = nums[nums.length - 1] >= nums[0] ? "var(--up)" : "var(--dn)";
  return `<svg class="spark" width="80" height="22" viewBox="0 0 80 22" aria-hidden="true"><polyline fill="none" stroke="${color}" stroke-width="1.6" points="${pts}"/></svg>`;
}

export function scatter(points) {
  if (!points.length) return `<p class="mut">データ不足</p>`;
  const w = 420;
  const h = 240;
  const pad = 28;
  const logs = points.map((p) => Math.log10(Math.max(Number(p.x) || 1, 1)));
  const ys = points.map((p) => Number(p.y) || 0);
  const minX = Math.min(...logs);
  const maxX = Math.max(...logs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const midX = logs.slice().sort((a, b) => a - b)[Math.floor(logs.length / 2)];
  const midY = ys.slice().sort((a, b) => a - b)[Math.floor(ys.length / 2)];
  const X = (v) => pad + ((v - minX) / (maxX - minX || 1)) * (w - pad * 2);
  const Y = (v) => h - pad - ((v - minY) / (maxY - minY || 1)) * (h - pad * 2);
  const dots = points.map((p) => {
    const x = X(Math.log10(Math.max(Number(p.x) || 1, 1)));
    const y = Y(Number(p.y) || 0);
    const right = x >= X(midX);
    const up = y <= Y(midY);
    const fill = right && up ? "#d6336c" : right ? "#1c7ed6" : up ? "#f76707" : "#868e96";
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${fill}"><title>${esc(p.label)} 量${fmt(p.x)} 値${fmt(p.y)}</title></circle>`;
  }).join("");
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="量と値の散布図">
    <line x1="${X(midX).toFixed(1)}" y1="${pad}" x2="${X(midX).toFixed(1)}" y2="${h - pad}" stroke="var(--bd)" stroke-dasharray="3 3"/>
    <line x1="${pad}" y1="${Y(midY).toFixed(1)}" x2="${w - pad}" y2="${Y(midY).toFixed(1)}" stroke="var(--bd)" stroke-dasharray="3 3"/>
    ${dots}
  </svg>`;
}

export function pill(text, kind = "") {
  return `<span class="pill ${kind}">${esc(text)}</span>`;
}

export function inferred() {
  return `<span class="pill in" title="データ側が推測と記しているものです">【推測】</span>`;
}

export function miss(value, digits = 0) {
  if (value == null || value === "" || Number.isNaN(Number(value))) return "データ不足";
  return fmt(value, digits);
}

export function xLink(url, label = "Xで開く") {
  if (!url) return "—";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return esc(label);
  } catch {
    return "—";
  }
  return `<a class="xbtn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}

export function chips(items) {
  if (!items.length) return "";
  return `<div class="chips">${items.map((item) => `<span class="chip">${esc(item)}</span>`).join("")}<button type="button" data-clear>絞り込みを解除</button></div>`;
}

export function table({ id, columns, rows, sort, dir, open, showExtra, limit }) {
  const shown = rows.slice(0, limit);
  const head = columns.map((col) => {
    const cls = [col.num ? "n" : "", col.main ? "" : "x", sort === col.key ? "sorted" : ""].filter(Boolean).join(" ");
    const arrow = sort === col.key ? (dir === "asc" ? " ▲" : " ▼") : "";
    return `<th class="${cls}" data-k="${esc(col.key)}" data-table="${esc(id)}">${esc(col.label)}${arrow}</th>`;
  }).join("");
  const body = shown.map((row, index) => {
    const rid = String(row._id ?? index);
    const isOpen = open?.has(rid);
    const cells = columns.map((col) => {
      const cls = [col.num ? "n" : "", col.main ? "m" : "x", col.title ? "t" : "", col.wrap ? "w" : ""].filter(Boolean).join(" ");
      return `<td class="${cls}" data-l="${esc(col.label)}">${col.html(row)}</td>`;
    }).join("");
    const detail = isOpen && row._detail ? `<tr class="dr"><td colspan="${columns.length}">${row._detail}</td></tr>` : "";
    return `<tr class="r${isOpen ? " open" : ""}" data-open="${esc(rid)}" data-table="${esc(id)}">${cells}</tr>${detail}`;
  }).join("");
  const extra = columns.filter((col) => !col.main).length;
  const more = shown.length < rows.length
    ? `<div class="bar-tools"><button type="button" data-more="${esc(id)}">さらに表示（残り ${fmt(rows.length - shown.length)} 件）</button><button type="button" data-all="${esc(id)}">全部見る（${fmt(rows.length)} 件）</button></div>`
    : `<p class="sm mut">${fmt(rows.length)} / ${fmt(rows.length)} 件を表示中</p>`;
  return `<div class="bar-tools"><span class="cnt">${fmt(shown.length)} / ${fmt(rows.length)} 件</span>${extra ? `<button type="button" data-cols="${esc(id)}">${showExtra ? "主な列だけ" : `列を増やす（あと ${extra} 列）`}</button>` : ""}</div>
    <div class="tw"><table id="${esc(id)}" class="cz${showExtra ? " show-x" : ""}"><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td class="mut">該当なし</td></tr>`}</tbody></table></div>${more}`;
}
