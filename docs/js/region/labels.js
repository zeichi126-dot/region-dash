import { esc } from "../format.js";

export const TEMPLATE_LABELS = {
  rapan_parking: "ラパン・駐車場",
  gouryu_station: "合流・駅",
  honto_sasou: "ホントに誘う",
  dm_muyokka: "無許可DM",
  kao_up: "顔アップ",
  nanpa_machi: "ナンパ待ち",
  movie_vivant: "映画に誘う",
  ramen_invite: "ラーメンに誘う",
  takuno_invite: "宅飲みに誘う",
  hamatta_parking: "ハマった駐車場",
  address_tease: "住所のチラ見せ",
  busu_tease: "ブス自称",
  nurse_hospital: "看護師",
  self_intro_list: "自己紹介リスト",
  like_bait: "いいね誘導",
  vague_hookup: "曖昧な募集",
  dotakyan: "ドタキャン",
};

export const AGE_BUCKETS = ["<3h", "3-12h", "12-24h", "24-72h", "3-14d", ">14d"];

export function list(value) {
  return Array.isArray(value) ? value : [];
}

export function templateLabel(id) {
  return TEMPLATE_LABELS[id] || id || "—";
}

export function roleLabel(role) {
  return {
    target: "対象",
    similar: "類似",
    b_or_contact_account: "連絡先",
    thread_reply_third_party: "第三者リプ",
  }[role] || role || "—";
}

export function depthLabel(depth) {
  return {
    timeline: "タイムライン",
    search_hits_only: "検索のみ",
    profile_only: "プロフィールのみ",
  }[depth] || depth || "—";
}

export function roleTone(role) {
  return {
    target: "gold",
    similar: "slate",
    b_or_contact_account: "coral",
    thread_reply_third_party: "sky",
  }[role] || "slate";
}

export function guessBadge(on) {
  if (!on) return "";
  return `<span class="badge tone-coral" title="APIの事実ではなく、データ側が推測と記しているものです">推測</span>`;
}

export function categoryInfo(category) {
  const raw = String(category || "");
  const inferred = /inferred/i.test(raw);
  const key = raw.replace(/\(inferred\)/ig, "").trim();
  const label = {
    dating_app_affiliate: "出会い系アプリ",
    dating_chat_affiliate: "出会い系チャット",
    lead_form_to_LINE: "LINE誘導フォーム",
    dating_site_referral_list: "出会い系まとめ",
    unknown: "不明",
    unknown_redirector: "不明なリダイレクト",
  }[key] || key || "—";
  return { label, inferred, key };
}

export function categoryHtml(category) {
  const info = categoryInfo(category);
  return `${esc(info.label)} ${guessBadge(info.inferred)}`;
}

export function hoursToArray(hours) {
  const counts = Array.from({ length: 24 }, () => 0);
  for (const [key, value] of Object.entries(hours || {})) {
    const hour = Number(key);
    if (hour >= 0 && hour <= 23) counts[hour] = Number(value) || 0;
  }
  return counts;
}
