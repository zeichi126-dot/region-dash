export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

export function fmt(value, digits = 0) {
  if (value == null || value === "" || Number.isNaN(Number(value))) return "—";
  return Number(value).toLocaleString("ja-JP", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });
}

export function pct(part, whole, digits = 1) {
  if (!whole) return "—";
  return `${((Number(part) / Number(whole)) * 100).toLocaleString("ja-JP", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })}%`;
}

export function fmtJst(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function fmtJstDate(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function safeUrl(value) {
  try {
    const url = new URL(String(value ?? "").trim());
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    /* 相対URLや壊れた文字列はリンクにしない */
  }
  return "";
}

export function xUserUrl(handle) {
  const name = String(handle ?? "").trim().replace(/^@/, "");
  return /^[A-Za-z0-9_]{1,30}$/.test(name) ? `https://x.com/${name}` : "";
}

export function xPostUrl(id) {
  const text = String(id ?? "");
  return /^\d{5,25}$/.test(text) ? `https://x.com/i/status/${text}` : "";
}

export function shortDest(url) {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    const text = parsed.host + path;
    return text.length > 42 ? `${text.slice(0, 40)}…` : text;
  } catch {
    const text = String(url ?? "");
    return text.length > 42 ? `${text.slice(0, 40)}…` : text;
  }
}

export function clip(value, max) {
  const text = String(value ?? "");
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
