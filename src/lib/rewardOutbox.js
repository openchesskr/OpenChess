// (v0.9.7, BUG-390) 퍼즐 라인(XP), 퍼즐 레이팅, 레슨 완료(코인)를 서버에 알리는 대기 줄.
//  예전엔 연결이 끊긴 채 풀면 요청이 실패한 것으로 끝나, 푼 기록은 계정에 남는데 보상과 레이팅은 영영 반영되지 않았다(푼 라인은 다시 알리지 않으므로).
//  → 이 기기에 먼저 적고 보낸 뒤 답을 받으면 지운다. 금액과 조건, 중복 확인은 모두 서버가 하므로 같은 것을 두 번 보내도 한 번만 반영된다.
//  연결돼 있고 밀린 것이 없으면 예전처럼 바로 보낸다. 검사: scripts/check-reward-outbox.mjs
export const REWARD_KEY = "occ_rewards_v1:";
const MAX = 500;
// 밀린 것을 이어 보낼 때의 간격(ms). 서버의 짧은 시간 한도(라인 12초 3회, 레이팅 10초 5회)에 걸리지 않는 값
export const GAP = { line: 4500, rate: 2200, lesson: 500 };
const WAITS = [4000, 15000, 60000, 300000], LATE_MS = 15000;
const idOf = (x) => JSON.stringify(x.key);

/** 실패한 뒤 할 일: { wait: 다시 보낼 때까지(ms, null이면 점점 길게), limit: 이만큼 실패하면 버림(없으면 계속) } | { drop: true } */
export function afterFailure(kind, res, err) {
  if (err) {
    const msg = String(err.message || ""), st = err.status;
    if (/too fast/.test(msg)) return { wait: 13000 };
    if (/daily limit/.test(msg)) return { wait: 3600000 };
    if (/puzzle not found/.test(msg)) return { wait: 60000, limit: 5 };   // 방금 만든 퍼즐이 아직 올라가지 않았을 수 있다
    return st >= 400 && st < 500 && ![401, 403, 408, 429].includes(st) ? { drop: true } : { wait: null };
  }
  if (!res) return { wait: null };                                        // 로그인이 아직 되살아나지 않음
  if (res.error) return /rate/.test(res.error) ? { wait: 600000 } : { drop: true };
  if (kind === "rate" && res.reason === "rate") return { wait: 12000, limit: 2 };
  return null;
}

/** io: { send(kind, args) → 서버 답, canSend(uid) → 그 계정으로 보낼 수 있는지, done(kind, args, res, late), idle() → 밀린 것을 다 보냄, storage, now, later(fn, ms) → 취소 함수 } */
export function createRewardOutbox(io) {
  const mem = {}, state = {};
  let broken = false;
  const key = (kind, uid) => REWARD_KEY + kind + ":" + uid;
  const read = (kind, uid) => { const k = key(kind, uid); if (broken) return mem[k] || []; try { const v = JSON.parse(io.storage().getItem(k)); return Array.isArray(v) ? v.filter((x) => x && Array.isArray(x.key)) : []; } catch { return mem[k] || []; } };
  const write = (kind, uid, list) => { const k = key(kind, uid); mem[k] = list; try { if (list.length) io.storage().setItem(k, JSON.stringify(list)); else io.storage().removeItem(k); } catch { broken = true; } };
  const st = (kind, uid) => (state[key(kind, uid)] ||= { busy: false, cancel: null, fails: 0, sent: 0 });
  const wait = (kind, uid, ms) => { const s = st(kind, uid); if (s.cancel) s.cancel(); s.cancel = io.later(() => { s.cancel = null; run(kind, uid); }, ms); };
  async function run(kind, uid) {
    const s = st(kind, uid);
    if (s.busy || !io.canSend(uid)) return;
    if (s.cancel) { s.cancel(); s.cancel = null; }
    const item = read(kind, uid)[0]; if (!item) return;
    s.busy = true;
    let res = null, err = null;
    try { res = await io.send(kind, item.args); } catch (e) { err = e || new Error("failed"); }
    s.busy = false;
    const again = afterFailure(kind, res, err), tries = (item.tries | 0) + 1;
    if (again && !again.drop && !(again.limit && tries >= again.limit)) {
      write(kind, uid, read(kind, uid).map((x) => (idOf(x) === idOf(item) ? { ...x, tries } : x)));
      wait(kind, uid, again.wait == null ? WAITS[Math.min(s.fails++, WAITS.length - 1)] : again.wait);
      return;
    }
    s.fails = 0;
    write(kind, uid, read(kind, uid).filter((x) => idOf(x) !== idOf(item)));
    if (!again) io.done(kind, item.args, res, io.now() - item.at > LATE_MS, uid);
    if (read(kind, uid).length) { s.sent++; wait(kind, uid, GAP[kind]); } else if (s.sent) { s.sent = 0; io.idle(); }
  }
  return {
    /** 보낼 것을 더한다. key가 같으면(같은 라인) 한 번만 담는다. */
    add(kind, uid, id, args) {
      const list = read(kind, uid), item = { key: id, args, at: io.now() };
      if (!list.some((x) => idOf(x) === idOf(item))) write(kind, uid, [...list, item].slice(0, MAX));
      const s = st(kind, uid); if (!s.cancel) run(kind, uid);   // 기다리는 중이면 차례가 왔을 때 함께 간다
    },
    /** 연결이 돌아왔거나 로그인이 확인됐다: 밀린 것을 보낸다. */
    resume(uid) { for (const kind of Object.keys(GAP)) { st(kind, uid).fails = 0; if (read(kind, uid).length) { st(kind, uid).sent++; run(kind, uid); } } },
    waiting: (uid) => Object.keys(GAP).reduce((n, kind) => n + read(kind, uid).length, 0),
  };
}
