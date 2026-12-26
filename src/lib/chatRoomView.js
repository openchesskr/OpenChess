// (v0.9.1) 채팅 대화 목록의 순수 계산 — 미리보기 종류, 시간 구간, 이름 검색, 사람별 색. 화면은 components/chatRooms.jsx, 검사는 scripts/check-chat-rooms.mjs.

/** 사진 없는 사람의 색(밝은 면, 어두운 면). 흰 글자가 읽히는 어두운 색만 둔다. */
export const PEER_TONES = [["#9A7633", "#74551F"], ["#4C8446", "#33622F"], ["#4F719E", "#365379"], ["#7F60A8", "#5D4284"], ["#AD5D44", "#843F2B"], ["#3F8087", "#2A5E64"], ["#A3517A", "#7A3658"], ["#6B7440", "#4D552A"]];
export function peerTone(id) { let h = 2166136261; for (const c of String(id || "")) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 15; return PEER_TONES[(h >>> 0) % PEER_TONES.length]; }

const KINDS = [["reward", "share_reward"], ["puzzle", "puzzle_no"], ["legacy", "legacy_slot"], ["review", "review_id"], ["invite", "pvp_invite_id"], ["poll", "poll"], ["cobo", "cobo"], ["quiz", "quiz"], ["roulette", "roulette"], ["emoji", "emoji"]];
export function roomPreview(m, myUid) {
  const k = KINDS.find(([, f]) => m[f] != null && m[f] !== false && m[f] !== ""), kind = k ? k[0] : "text";
  return { kind, mine: m.from_uid === myUid && kind !== "reward" };
}

/** 목록에 적을 시간의 구간. 하루가 넘으면 달력 날짜로 어제인지 본다. */
export function listTimeOf(iso, now) {
  const at = new Date(iso), s = Math.max(0, (now - at.getTime()) / 1000), n = new Date(now), day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (s < 60) return ["now", 0];
  if (s < 3600) return ["min", Math.floor(s / 60)];
  const days = Math.round((day(n) - day(at)) / 864e5);
  if (days < 1) return ["hour", Math.floor(s / 3600)];
  if (days === 1) return ["yesterday", 1];
  return at.getFullYear() === n.getFullYear() ? ["date", days] : ["year", days];
}
const flat = (x) => String(x || "").normalize("NFC").toLowerCase().replace(/\s+/g, "");
export function nameMatches(q, names) { const k = flat(q).replace(/^@/, ""); return !k || names.some((n) => flat(n).includes(k)); }

// ---- 채팅방 화면 ----
const dayNo = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
/** [오늘로부터 며칠 전, 올해인지] */
export function dayGapOf(iso, now) { const a = new Date(iso), n = new Date(now); return [Math.max(0, dayNo(n) - dayNo(a)), a.getFullYear() === n.getFullYear()]; }
const GROUP_MS = 3 * 60e3;
const joined = (a, b) => !!a && !!b && a.from_uid === b.from_uid && !a.share_reward && !b.share_reward && dayNo(new Date(a.created_at)) === dayNo(new Date(b.created_at)) && new Date(b.created_at) - new Date(a.created_at) <= GROUP_MS;
/** 이 메시지가 날이 바뀐 첫 메시지인지, 한 사람이 3분 안에 이어 보낸 묶음의 처음과 끝인지. */
export function msgPlace(msgs, i) {
  const m = msgs[i], prev = msgs[i - 1], next = msgs[i + 1];
  return { newDay: !prev || dayNo(new Date(prev.created_at)) !== dayNo(new Date(m.created_at)), first: !joined(prev, m), last: !joined(m, next) };
}
/** Enter로 보낼지. 한글 조합 중이면 보내지 않고, 손가락으로 쓰는 기기는 줄을 바꾼다(한 줄 명령어는 보낸다). */
export function enterSends({ key, shift, composing, touch, text }) { return key === "Enter" && !shift && !composing && (!touch || (/^\//.test(text) && !text.includes("\n"))); }
