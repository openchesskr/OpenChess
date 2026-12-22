// (v0.8.8, BUG-277) 같은 계정으로 여러 탭을 열어 두었을 때 진행 정보·프로필을 탭끼리 맞춘다.
//  진행 정보는 통째로 저장되므로(user_progress 한 행), 오래 열어 둔 탭이 자기 옛 값으로 저장하면 다른 탭에서 푼 퍼즐·설정이 사라졌다.
//  → 한 탭이 저장하면 같은 내용을 다른 탭에 보내고(BroadcastChannel), 받은 탭은 그 값으로 바꾼다. 받은 값과 같으면 다시 저장하지 않는다(왕복 방지).
// 검사: scripts/check-session-sync.mjs
const NAME = "occ_account_sync";
let channel;
function chan() {
  if (channel !== undefined) return channel;
  try { channel = typeof BroadcastChannel !== "undefined" && typeof window !== "undefined" ? new BroadcastChannel(NAME) : null; } catch { channel = null; }
  return channel;
}
/** 키 순서와 상관없는 비교용 문자열(서버 jsonb는 키 순서를 바꿔 돌려준다). */
export function stable(v) {
  if (v === undefined) return "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}";
}
const last = { progress: null, profile: null };   // 이 탭이 마지막으로 보냈거나 받은 값
/** 이미 다른 곳에 저장돼 있는 값으로 기억한다(서버에서 막 읽었거나 다른 탭에서 받음). */
export function rememberSynced(kind, uid, value) { last[kind] = uid ? uid + "|" + stable(value) : null; }
/** 새 값이면 true를 돌려주고 다른 탭에 보낸다. 기억한 값과 같으면 false(저장할 필요 없음). */
export function shareIfChanged(kind, uid, value) {
  const sig = uid + "|" + stable(value);
  if (last[kind] === sig) return false;
  last[kind] = sig;
  const c = chan();
  if (c) { try { c.postMessage({ kind, uid, value: JSON.parse(JSON.stringify(value)) }); } catch { /* 닫힌 채널 */ } }
  return true;
}
export function onTabMessage(fn) {
  const c = chan();
  if (!c) return () => { };
  const h = (e) => { const d = e.data; if (d && d.uid && (d.kind === "progress" || d.kind === "profile") && d.value && typeof d.value === "object") fn(d); };
  c.addEventListener("message", h);
  return () => c.removeEventListener("message", h);
}
