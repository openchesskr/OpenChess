// (v0.9.4, BUG-356) 계정 데이터(진행 정보 user_progress, 프로필 profiles.pub) 저장. 두 값은 한 행에 통째로 저장된다.
//  예전엔 ① 저장이 실패하면(연결 끊김, 로그인 토큰 만료) 버려져 다음 접속 때 서버의 옛 값으로 되돌아갔고, ② 오래 켜 둔 기기가 저장하면 그동안 다른 기기가 저장한 기록을 덮었다.
//  → 저장하지 못한 변경만 이 기기에 적어 두고(outbox) 연결되면 다시 보낸다. 실패했거나, 화면을 떠났거나, 마지막 저장에서 오래 지났으면 서버 값을 먼저 읽어 합친 뒤 저장한다.
// 검사: scripts/check-account-sync.mjs
import { stable } from "./tabSync.js";

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const same = (a, b) => a === b || stable(a) === stable(b);
const later = (a, b) => (a == null ? b : b == null ? a : b > a ? b : a);
const itemKey = (x) => (isObj(x) && x.id != null ? "id:" + stable(x.id) : stable(x));

/* 목록: 서버 목록에서 내가 지운 것을 빼고 내가 더한 것을 넣는다. 같은 id의 항목은 내가 고쳤으면 내 것. */
function mergeList(base, mine, theirs) {
  const b = new Map(base.map((x) => [itemKey(x), x])), m = new Map(mine.map((x) => [itemKey(x), x])), seen = new Set(theirs.map(itemKey));
  const kept = theirs.filter((x) => m.has(itemKey(x)) || !b.has(itemKey(x))).map((x) => { const k = itemKey(x), v = m.get(k); return v !== undefined && !same(v, b.get(k)) ? v : x; });
  // 최신 것을 앞에 넣는 목록이 있어, 내가 앞쪽에 더한 것은 앞에 둔다
  const front = [], back = []; let shared = false;
  for (const x of mine) { const k = itemKey(x); if (b.has(k)) shared = true; else if (!seen.has(k)) (shared ? back : front).push(x); }
  return shared ? [...front, ...kept, ...back] : [...kept, ...front];
}
const streak = (mine, theirs) => {
  const a = mine || {}, b = theirs || {}, d = later(a.lastDate, b.lastDate);
  const win = a.lastDate !== b.lastDate ? (a.lastDate === d ? a : b) : (a.count | 0) >= (b.count | 0) ? a : b;
  return { ...win, best: Math.max(a.best | 0, b.best | 0) };
};
/* { id: 항목 } 묶음. 항목 안(수순, 갈래)은 섞지 않고 통째로 고른다. */
const byItem = (b, m, s) => {
  const out = {}; b = b || {}; m = m || {}; s = s || {};
  for (const k of new Set([...Object.keys(s), ...Object.keys(m)])) { const v = same(m[k], b[k]) ? s[k] : m[k]; if (v !== undefined) out[k] = v; }
  return out;
};
/* 항목끼리 섞으면 앞뒤가 맞지 않게 되는 값 */
const FIELD = {
  legacies: byItem, archivedPuzzles: byItem,
  attendStreak: (_b, m, s) => streak(m, s),
  dailyPuzzleStreak: (_b, m, s) => streak(m, s),
  dailyPuzzleHideDate: (_b, m, s) => later(m, s),
  dailyPuzzleLastShownAt: (_b, m, s) => later(m, s),
  playQuest: (b, m, s) => { const out = mergeValue(b, m, s); for (const k of Object.keys(out)) if (typeof out[k] === "number") out[k] = Math.max(Number((m || {})[k]) || 0, Number((s || {})[k]) || 0); return out; },
  dailyQuest: (b, m, s) => {
    if (!isObj(m) || !isObj(s)) return m || s;
    if (m.date !== s.date) return m.date > s.date ? m : s;
    if (!same(m.quests, s.quests)) return m;   // 두 기기가 다른 퀘스트를 뽑은 날
    return { ...mergeValue(isObj(b) && b.date === m.date ? b : {}, m, s), puzzleCount: Math.max(m.puzzleCount | 0, s.puzzleCount | 0) };
  },
};
/** base: 두 쪽이 갈라지기 전 값 · mine: 이 기기 · theirs: 서버. 한쪽만 바꿨으면 바뀐 쪽, 둘 다 바꿨으면 목록과 묶음은 합치고 나머지는 이 기기 값. */
export function mergeValue(base, mine, theirs) {
  if (same(mine, theirs) || same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {}, out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { const v = mergeValue(b[k], mine[k], theirs[k]); if (v !== undefined) out[k] = v; }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) return mergeList(Array.isArray(base) ? base : [], mine, theirs);
  return mine;
}
/** 바뀐 칸만 { 칸: { b: 갈라지기 전, v: 지금 } }. 없으면 null. */
export function diffAccount(base, mine) {
  const out = {}; let n = 0;
  for (const k of new Set([...Object.keys(base), ...Object.keys(mine)])) if (!same(base[k], mine[k])) { out[k] = { b: base[k], v: mine[k] }; n++; }
  return n ? out : null;
}
export function applyDiff(theirs, diff) {
  const out = { ...theirs };
  for (const [k, { b, v }] of Object.entries(diff || {})) {
    const r = same(v, theirs[k]) || same(theirs[k], b) || !FIELD[k] ? mergeValue(b, v, theirs[k]) : FIELD[k](b, v, theirs[k]);
    if (r === undefined) delete out[k]; else out[k] = r;
  }
  return out;
}

export const OUTBOX_KEY = "occ_outbox_v1:";
export const FRESH_MS = 60 * 1000;            // 마지막으로 서버와 맞춘 뒤 이만큼 지나면 다시 읽고 저장. 두 기기를 함께 켜 두고 이보다 빨리 번갈아 쓰면 나중 것이 이긴다
export const PULL_MS = 60 * 1000;             // 화면으로 돌아왔을 때 이만큼 지났으면 받아 온다
const WAITS = [4000, 15000, 60000, 300000];
/** 다시 보내도 같은 답인 거절(잘못된 값). 로그인 만료(401), 권한(403), 시간 초과, 요청 제한, 서버 오류는 아니다. */
export const isRejected = (status) => status === 400 || status === 409 || status === 413 || status === 422;

/** (v0.9.7, BUG-361) 서버 없이 켠 앱이 기기에 남은 값으로 시작할 때, 저장하지 못한 변경을 되돌려 "마지막으로 서버와 맞춘 값"을 얻는다(undo). redo는 기기 값에 그 변경을 얹는다. */
export function patchDiff(value, diff, side) {
  const out = { ...value };
  for (const [k, d] of Object.entries(diff || {})) { if (d[side] === undefined) delete out[k]; else out[k] = d[side]; }
  return out;
}

/** io: { read(kind, uid) → 서버 값, write(kind, uid, value, extra), canSend() → 지금 보낼 수 있는지(로그인됨), refresh() → 토큰 갱신, storage, now, later(fn, ms) → 취소 함수 } */
export function createAccountSync(io) {
  const cur = {}, subs = new Set(); let offlineUid = null;
  const box = (kind, uid) => OUTBOX_KEY + kind + ":" + uid;
  const load = (kind, uid) => { try { const d = JSON.parse(io.storage().getItem(box(kind, uid))); return isObj(d) ? d : null; } catch { return null; } };
  const keep = (s) => {   // 이 기기에 적어 둔다. 앱이 그대로 꺼져도 다음에 켤 때 이어진다
    try {
      const d = diffAccount(s.base, s.mine), st = io.storage();
      if (d) { s.kept = JSON.stringify(d); st.setItem(box(s.kind, s.uid), s.kept); }
      else if (s.kept != null) { if (st.getItem(box(s.kind, s.uid)) === s.kept) st.removeItem(box(s.kind, s.uid)); s.kept = null; }
      return !!d;
    } catch { return !same(s.base, s.mine); }
  };
  const open = (kind, uid, base) => {
    if (cur[kind] && cur[kind].cancel) cur[kind].cancel();
    return (cur[kind] = { kind, uid, base, mine: base, extra: undefined, stale: true, at: 0, tries: 0, busy: false, cancel: null, kept: null });
  };
  const live = (s) => cur[s.kind] === s;
  const retry = (s) => { if (s.cancel) s.cancel(); s.cancel = io.later(() => { s.cancel = null; push(s); }, WAITS[Math.min(s.tries++, WAITS.length - 1)]); };
  async function push(s) {
    if (s.busy || !live(s) || s.uid === offlineUid || !io.canSend()) return;
    if (s.cancel) { s.cancel(); s.cancel = null; }
    s.busy = true;
    try {
      while (live(s) && keep(s)) {
        const sent = s.mine; let out = sent;
        if (s.stale || io.now() - s.at > FRESH_MS) { const srv = (await io.read(s.kind, s.uid)) || {}; if (!live(s)) return; out = applyDiff(srv, diffAccount(s.base, sent)); }
        await io.write(s.kind, s.uid, out, s.extra);
        if (!live(s)) return;
        const now = applyDiff(out, diffAccount(sent, s.mine));   // 보내는 사이 또 바뀐 것
        const news = !same(now, s.mine);
        s.base = out; s.mine = now; s.stale = false; s.at = io.now(); s.tries = 0;
        if (news) subs.forEach((f) => f({ kind: s.kind, uid: s.uid, value: now }));
      }
    } catch (e) {
      if (!live(s)) return;
      s.stale = true;
      if (isRejected(e && e.status)) { console.warn("[account-sync] 서버가 받지 않는 값:", s.kind, e.message); s.base = s.mine; keep(s); return; }
      if (e && e.status === 401 && s.tries === 0) { s.tries = 1; try { if (await io.refresh(s.uid)) { s.busy = false; await push(s); return; } } catch { /* 아래에서 다시 시도 */ } }
      retry(s);
    } finally { s.busy = false; }
  }
  /* 다른 기기가 저장한 것을 받아 온다. 이 기기의 저장하지 못한 변경은 그대로 얹는다. */
  async function pull(s) {
    if (s.busy || !live(s) || s.uid === offlineUid || !io.canSend()) return;
    s.busy = true;
    try {
      const srv = (await io.read(s.kind, s.uid)) || {}; if (!live(s)) return;
      const now = applyDiff(srv, diffAccount(s.base, s.mine)), news = !same(now, s.mine);
      s.base = srv; s.mine = now; s.stale = false; s.at = io.now();
      if (news) subs.forEach((f) => f({ kind: s.kind, uid: s.uid, value: now }));
    } catch { /* 다음 저장 때 다시 읽는다 */ } finally { s.busy = false; }
  }
  return {
    /** 서버에서 막 읽은 값을 알려 준다. 이 기기에 저장하지 못한 변경이 남아 있으면 합친 값을 돌려준다. */
    loaded(kind, uid, theirs) {
      const s = open(kind, uid, theirs); s.real = true; const d = load(kind, uid);
      s.at = io.now(); s.stale = false;
      if (d) { try { s.mine = applyDiff(theirs, d); } catch { s.mine = theirs; } s.kept = null; try { s.kept = io.storage().getItem(box(kind, uid)); } catch { } io.later(() => push(s), 1500); }
      return s.mine;
    },
    /** (v0.9.7, BUG-361) 서버 없이 그 계정으로 시작한다. 이 기기에 저장된 값(cached: { progress, profile })에 저장하지 못한 변경을 얹어 돌려준다.
     *  뒤이어 처음 save한 값을 기준으로 삼아, 그 뒤의 변경만 적어 둔다. 기준이 없으면 모든 칸이 바뀐 것으로 보여 다른 기기의 기록을 덮는다. */
    offline(uid, cached) {
      for (const k of Object.keys(cur)) { if (cur[k].cancel) cur[k].cancel(); delete cur[k]; }
      offlineUid = uid;
      const out = {}; for (const kind of Object.keys(cached)) out[kind] = patchDiff(cached[kind], load(kind, uid), "v");
      return out;
    },
    /** 서버에서 읽은 계정 값으로 화면을 바꿨거나 로그아웃했다. 이때부터 다시 서버에 보낸다. */
    async online() { if (!offlineUid) return; offlineUid = null; await Promise.all(Object.values(cur).filter((s) => s.real && keep(s)).map(push)); },
    /** 다음 save가 기준으로 쓰이는지(바뀐 값이 아니므로 다른 탭에 보내지 않는다). */
    isBaseline: (kind, uid) => offlineUid === uid && !(cur[kind] && cur[kind].uid === uid),
    /** 지금 값. 서버 값과 다르면 보낸다. */
    save(kind, uid, value, extra) {
      let s = cur[kind];
      if (s && s.real && s.uid === uid && uid === offlineUid) return;   // 서버 값은 왔고 화면은 아직 기기 기록이다. 저장하면 서버 값을 옛 값으로 되돌린다
      if (!s || s.uid !== uid) { s = open(kind, uid, offlineUid === uid ? patchDiff(value, load(kind, uid), "b") : {}); if (offlineUid === uid) { try { s.kept = io.storage().getItem(box(kind, uid)); } catch { /* 저장소 없음 */ } } }
      s.mine = value; if (extra !== undefined) s.extra = extra;
      if (keep(s)) return push(s);
    },
    /** 연결이 돌아왔거나 화면으로 돌아왔을 때: 1분 넘게 지났으면 다른 기기의 변경을 받고, 밀린 것을 바로 보낸다. 진행 정보가 먼저(프로필의 푼 문제 수 등이 진행 정보에서 나온다). */
    async resume() { for (const kind of ["progress", "profile"]) { const s = cur[kind]; if (!s) continue; s.tries = 0; if (s.stale && io.now() - s.at > PULL_MS) await pull(s); if (live(s) && keep(s)) await push(s); } },
    /** 화면을 떠남: 그 사이 다른 기기가 저장했을 수 있다. */
    left() { for (const s of Object.values(cur)) s.stale = true; },
    pending: () => Object.values(cur).some((s) => !same(s.base, s.mine)),
    onMerged(f) { subs.add(f); return () => subs.delete(f); },
  };
}
