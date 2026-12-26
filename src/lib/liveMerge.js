// (v0.9.1) 매일 자동으로 갱신되는 자료(live-data 브랜치)와 앱에 들어 있는 자료를 합치는 순수 함수. 앱(liveData.js)·수집 스크립트·검사가 함께 쓴다.
//  · 받은 자료는 형식이 맞을 때만 쓴다. 하나라도 어긋나면 null을 돌려줘 앱에 든 자료를 그대로 보여 준다.
const isStr = (v, max = 160) => typeof v === "string" && v.length <= max;
const isInt = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "December 2026" → 그달 1일(화면에서 언어별 서식으로 보인다). */
export const monthDate = (s) => { const n = monthNo(s); return n ? new Date(Math.floor(n / 12), n % 12, 1) : null; };
export const monthNo = (s) => { const m = /^([A-Z][a-z]+) (\d{4})$/.exec(s || ""), i = m ? MONTHS.indexOf(m[1]) : -1; return i < 0 ? 0 : +m[2] * 12 + i; };

/** FIDE 순위표 형식 검사: 세 부문 모두 1~100위, 레이팅 내림차순. */
export function validFide(f) {
  if (!f || !monthNo(f.month) || !f.lists) return null;
  for (const k of ["standard", "rapid", "blitz"]) {
    const l = f.lists[k]; if (!Array.isArray(l) || l.length !== 100) return null;
    for (let i = 0; i < 100; i++) { const r = l[i]; if (!Array.isArray(r) || r[0] !== i + 1 || !isInt(r[1], 1, 1e10) || !isStr(r[2], 80) || !r[2] || !/^[A-Z]{3}$/.test(r[3]) || !isInt(r[4], 2000, 3100) || (i && r[4] > l[i - 1][4]) || !(r[5] == null || isInt(r[5], 1900, 2100))) return null; }
  }
  return f;
}
/** 두 순위표 중 최근 달 */
export const newerFide = (a, b) => (b && monthNo(b.month) > monthNo(a.month) ? b : a);

/** 한 회차 형식 검사(선수 번호·결과값·라운드) */
export function validEdition(e) {
  if (!e || !isStr(e.k, 60) || !isInt(e.y, 1850, 2100) || !isStr(e.ev) || !Array.isArray(e.evs) || !e.evs.every((x) => isStr(x)) || !["rr", "swiss", "ko", "match", "list"].includes(e.fmt) || !Array.isArray(e.pl) || !Array.isArray(e.g) || !e.g.length) return false;
  if (![e.site, e.d0, e.d1].every((x) => isStr(x)) || !isInt(e.cov, 0, 100) || !(e.win == null || (Array.isArray(e.win) && e.win.every((x) => isStr(x, 80))))) return false;
  const n = e.pl.length;
  if (!e.pl.every((p) => Array.isArray(p) && isStr(p[0], 80) && p[0] && isInt(p[1], 0, 4000) && isStr(p[2], 8) && isInt(p[3], 0, 1e5) && isInt(p[4], 0, 1e5))) return false;
  return e.g.every((g) => Array.isArray(g) && isInt(g[0], 0, 999) && isInt(g[1], 0, 9999) && isInt(g[2], 0, n - 1) && isInt(g[3], 0, n - 1) && g[2] !== g[3] && [-1, 0, 1, 2].includes(g[4]) && isStr(g[5], 4000) && isStr(g[6], 8) && (g[7] == null || isInt(g[7], 1, e.evs.length)));
}
export function validTournament(d, id) { return d && d.id === id && Array.isArray(d.eds) && d.eds.length && d.eds.every(validEdition) ? d : null; }

/** 대회 색인 형식 검사 */
export function validIndex(x) {
  if (!x || x.v !== 1 || !isStr(x.updated, 40) || !x.byId || typeof x.byId !== "object") return null;
  for (const [id, t] of Object.entries(x.byId)) {
    if (!/^[A-Za-z0-9_]{1,40}$/.test(id) || !t || !isStr(t.h, 40) || !Array.isArray(t.editions) || !t.editions.length || !Array.isArray(t.top) || !Array.isArray(t.results)) return null;
    if (!t.editions.every((e) => isInt(e[0], 1850, 2100) && isInt(e[1], 1, 1e5) && isInt(e[2], 1, 1e5) && Array.isArray(e[3]) && e[3].every((n) => isStr(n, 80)))) return null;
    if (!t.top.every((g) => isStr(g.w, 80) && isStr(g.b, 80) && isStr(g.mc, 4000) && isStr(g.r, 8) && isInt(g.y, 1850, 2100))) return null;
    if (!t.results.every((r) => isInt(r.y, 1850, 2100) && Array.isArray(r.winners) && r.winners.every((n) => isStr(n, 80)) && typeof r.score === "number")) return null;
    if (t.meta && !(isStr(t.meta.name, 80) && t.meta.name && isInt(t.meta.from, 1850, 2100) && isStr(t.meta.place, 80))) return null;
  }
  return x;
}

/** 같은 해 자료가 둘 다 있으면: 앱에 든 자료가 일부 대국뿐이거나 대국 수가 같거나 적으면 새 자료로 바꾼다. */
export const preferLive = (staticGames, staticPartial, liveGames) => !!staticPartial || liveGames >= staticGames;

/** 회차 데이터 합치기({ id, eds }) — 해 단위로 고른다. */
export function mergeTournament(base, live) {
  if (!live) return base; if (!base) return live;
  const sum = (d, y) => d.eds.filter((e) => e.y === y).reduce((a, e) => a + e.g.length, 0), use = new Set();
  for (const y of new Set(live.eds.map((e) => e.y))) { const old = base.eds.filter((e) => e.y === y); if (!old.length || preferLive(sum(base, y), old.every((e) => e.partial), sum(live, y))) use.add(y); }
  return { id: base.id, eds: [...base.eds.filter((e) => !use.has(e.y)), ...live.eds.filter((e) => use.has(e.y))].sort((a, b) => a.y - b.y || (a.d0 < b.d0 ? -1 : a.d0 > b.d0 ? 1 : 0)) };
}
/** 색인 합치기(연도 블록·집계 결과·대표 대국). live가 없으면 base 그대로. */
export function mergeIndex(base, live) {
  if (!live) return base;
  const byId = { ...base.byId };
  for (const [id, L] of Object.entries(live.byId)) {
    const B = byId[id];
    if (!B || !B.editions || !B.editions.length) { byId[id] = { games: L.editions.reduce((a, e) => a + e[1], 0), y0: L.editions[0][0], y1: L.editions[L.editions.length - 1][0], editions: L.editions, players: [], top: L.top, complete: L.results.filter((r) => r.sure), partial: L.results.filter((r) => !r.sure), winnerCheck: {}, pgn: 1 }; continue; }
    const old = new Map(B.editions.map((e) => [e[0], e])), use = L.editions.filter((e) => { const o = old.get(e[0]); return !o || preferLive(o[1], !B.pgn, e[1]); }), ys = new Set(use.map((e) => e[0]));
    if (!use.length) continue;
    const editions = [...B.editions.filter((e) => !ys.has(e[0])), ...use].sort((a, b) => a[0] - b[0]), res = L.results.filter((r) => ys.has(r.y)), keep = (l) => (l || []).filter((r) => !ys.has(r.y));
    byId[id] = { ...B, games: editions.reduce((a, e) => a + e[1], 0), y0: editions[0][0], y1: editions[editions.length - 1][0], editions, complete: [...keep(B.complete), ...res.filter((r) => r.sure)], partial: [...keep(B.partial), ...res.filter((r) => !r.sure)] };
  }
  return { ...base, byId };
}
/** 대회 목록 합치기: 새 회차가 생긴 대회는 끝난 해를 늘리고, 앱에 없는 대회(meta)는 새로 넣는다. */
export function mergeTours(tours, live) {
  if (!live) return tours;
  const have = new Set(tours.map((t) => t.id));
  const out = tours.map((t) => { const L = live.byId[t.id]; if (!L || t.to == null) return t; const y = L.editions[L.editions.length - 1][0]; if (y <= t.to) return t; const n = { ...t }; delete n.to; if (n.freq === "oneoff") delete n.freq; return n; });
  for (const [id, L] of Object.entries(live.byId)) if (!have.has(id) && L.meta) out.push({ id, name: L.meta.name, ko: L.meta.name, type: "elite", from: L.meta.from, place: L.meta.place || "various", cc: "", live: 1 });
  return out.sort((a, b) => a.from - b.from);
}
/** 선수 → 대회 검색 색인 합치기 */
export function mergeSearch(base, live) {
  if (!live || !Array.isArray(live.t) || !live.p || typeof live.p !== "object") return base;
  const t = [...base.t], at = live.t.map((id) => { let i = t.indexOf(id); if (i < 0) { t.push(id); i = t.length - 1; } return i; }), p = { ...base.p };
  for (const [name, list] of Object.entries(live.p)) {
    if (!Array.isArray(list)) return base;
    const m = new Map((p[name] || []).map((r) => [r[0], [...r]]));
    for (const [k, y] of list) { const i = at[k]; if (i == null || !isInt(y, 1850, 2100)) return base; const c = m.get(i); if (!c) m.set(i, [i, 1, y, y]); else if (y > c[3]) { c[1]++; c[3] = y; } }
    p[name] = [...m.values()];
  }
  return { t, p };
}
