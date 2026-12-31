// (v0.7.5) 마스터 상세 프로필 계산 공용 도구 — 선수별 PGN 묶음(build-master-profiles)과 저장소 안의 대국 DB(build-master-profiles-db)가 같은 계산을 쓴다.
//  입력 rec(그 선수 시점의 대국 한 판): { isW, res: "W"|"B"|"D", y(연도, 없으면 0), myElo, oppElo, opp(상대 표시 이름), moves(SAN 배열), eco(없으면 ""), ev(대회 이름 원문) }
//  출력 필드는 build-master-profiles.mjs 머리말 참고(n·y0·y1·wdl·w·b·peak·elo·fm·e4·d4·ecoW·ecoB·len·draw·opp·ev·best).
import { encodeMoves } from "../../src/lib/moveCodec.js";

const pct = (s, n) => (n ? Math.round((s / n) * 100) : 0);
/** 대회 이름에서 연도와 그 뒤(회차·장소)를 떼어 대회 계열 이름만 남긴다. */
export const eventSeries = (ev) => String(ev || "").replace(/\b(19|20)\d\d\b.*$/, "").replace(/\s+/g, " ").trim() || "?";

/** recs → 프로필(대국이 minGames보다 적으면 null). ecoName = { ECO 코드: 오프닝 이름 }. */
export function computeProfile(name, recs, ecoName, minGames = 20, all = false) {
  const P = { name, n: 0, y0: 9999, y1: 0, wdl: [0, 0, 0], w: [0, 0, 0], b: [0, 0, 0] };
  const eloByYear = new Map(), fm = new Map(), e4 = new Map(), d4 = new Map(), ecoW = new Map(), ecoB = new Map(), opp = new Map(), ev = new Map();
  let plies = 0, lenN = 0, peak = [0, 0]; const wins = [];
  const bump = (m, k, sc) => { const x = m.get(k) || [0, 0]; x[0]++; x[1] += sc; m.set(k, x); };
  for (const r of recs) {
    const { isW, res, y, myElo, oppElo, opp: oppName, moves } = r;
    if (res !== "W" && res !== "B" && res !== "D") continue;
    const sc = res === "D" ? 0.5 : (res === "W") === isW ? 1 : 0, ix = sc === 1 ? 0 : sc === 0.5 ? 1 : 2;
    P.n++; if (y) { P.y0 = Math.min(P.y0, y); P.y1 = Math.max(P.y1, y); } P.wdl[ix]++; (isW ? P.w : P.b)[ix]++;
    if (myElo) { if (y) eloByYear.set(y, Math.max(eloByYear.get(y) || 0, myElo)); if (myElo > peak[0]) peak = [myElo, y]; }
    if (moves.length) { plies += moves.length; lenN++; }
    const m0 = moves[0], m1 = moves[1];
    if (isW && m0) bump(fm, m0, sc);
    if (!isW && m0 === "e4" && m1) bump(e4, m1, sc);
    if (!isW && m0 === "d4" && m1) bump(d4, m1, sc);
    if (r.eco) bump(isW ? ecoW : ecoB, r.eco, sc);
    const o = opp.get(oppName) || [0, 0, 0, 0]; o[0]++; o[1 + ix]++; opp.set(oppName, o);
    const evName = eventSeries(r.ev);
    const e = ev.get(evName) || [0, 9999, 0]; e[0]++; if (y) { e[1] = Math.min(e[1], y); e[2] = Math.max(e[2], y); } ev.set(evName, e);
    if (sc === 1 && oppElo >= 2400 && moves.length >= 20) wins.push({ y, ev: evName, opp: oppName, oppElo, color: isW ? "w" : "b", moves });
  }
  if (P.n < minGames) return null;
  const top = (m, k, f) => [...m.entries()].sort((a, b) => b[1][0] - a[1][0]).slice(0, all ? undefined : k).map(([x, v]) => f(x, v));
  P.peak = peak; P.elo = [...eloByYear.entries()].sort((a, b) => a[0] - b[0]);
  P.fm = top(fm, 5, (x, v) => [x, v[0], pct(v[1], v[0])]); P.e4 = top(e4, 4, (x, v) => [x, v[0], pct(v[1], v[0])]); P.d4 = top(d4, 4, (x, v) => [x, v[0], pct(v[1], v[0])]);
  P.ecoW = top(ecoW, 6, (x, v) => [x, ecoName[x] || "", v[0], pct(v[1], v[0])]); P.ecoB = top(ecoB, 6, (x, v) => [x, ecoName[x] || "", v[0], pct(v[1], v[0])]);
  P.len = lenN ? Math.round(plies / lenN / 2) : 0; P.draw = pct(P.wdl[1], P.n);
  P.opp = [...opp.entries()].sort((a, b) => b[1][0] - a[1][0]).slice(0, all ? undefined : 8).map(([x, v]) => [x, v[0], v[1], v[2], v[3]]);
  P.ev = top(ev, 8, (x, v) => [x, v[0], v[1] === 9999 ? 0 : v[1], v[2]]);
  wins.sort((a, b) => b.oppElo - a.oppElo || b.moves.length - a.moves.length);
  // 같은 상대에게 거둔 승리는 2판까지만(레이팅 높은 한 명에게 몰리지 않게)
  const perOpp = new Map(), pick = [];
  for (const w of wins) { const c = perOpp.get(w.opp) || 0; if (c >= 2) continue; perOpp.set(w.opp, c + 1); pick.push(w); if (pick.length === 6) break; }
  P.best = pick.map((x) => [x.y, x.ev, x.opp, x.oppElo, x.color, encodeMoves(x.moves).code]);
  return P;
}

/** ECO → 오프닝 이름(openings.json 트리에서 가장 먼저 나오는 = 가장 일반적인 이름). */
export function ecoNameTable(tree) {
  const ecoName = {};
  for (const node of Object.values(tree)) for (const m of node.moves || []) if (m.eco && m.name && !ecoName[m.eco]) ecoName[m.eco] = m.name;
  return ecoName;
}

/** (v0.9.4, BUG-366) 프로필 a에, a에 없는 해의 대국만으로 계산한 프로필 b(computeProfile의 all = true)를 더한다. 두 쪽의 대국이 겹치지 않아야 한다.
 *  전적, 엘로, 평균 길이는 정확한 합이다. 목록(수, 오프닝, 상대, 대회)은 a가 상위 몇 개만 갖고 있어, a에 있는 항목에 b를 더하고 b에만 있는 항목은 a의 가장 적은 항목보다 많을 때만 넣는다. */
export function mergeProfiles(a, b) {
  const add = (x, y) => x.map((v, i) => v + y[i]), half = (p, n) => Math.round((p * n) / 50) / 2;
  const list = (A, B, k, nameOf, join, count) => {
    const m = new Map(); for (const x of A) { let k = nameOf(x); while (m.has(k)) k += "#"; m.set(k, x); }   // a의 줄은 이름이 비슷해도 하나도 잃지 않는다
    const floor = A.length < k ? 0 : Math.min(...A.map(count));
    for (const y of B) { const x = m.get(nameOf(y)); if (x) m.set(nameOf(y), join(x, y)); else if (count(y) > floor) m.set(nameOf(y), y); }
    return [...m.values()].sort((x, y) => count(y) - count(x)).slice(0, k);
  };
  const rate = (i) => (x, y) => { const n = x[i] + y[i], r = [...x]; r[i] = n; r[i + 1] = pct(half(x[i + 1], x[i]) + half(y[i + 1], y[i]), n); return r; };
  const who = (s) => { const [sur, g = ""] = s.toLowerCase().split(","); return sur.trim().split(/[ -]/)[0] + "|" + g.trim().slice(0, 1); };
  const P = { ...a, n: a.n + b.n, y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1), wdl: add(a.wdl, b.wdl), w: add(a.w, b.w), b: add(a.b, b.b), peak: b.peak[0] > a.peak[0] ? b.peak : a.peak };
  P.elo = [...a.elo, ...b.elo].sort((x, y) => x[0] - y[0]);
  for (const [f, k] of [["fm", 5], ["e4", 4], ["d4", 4]]) P[f] = list(a[f], b[f], k, (x) => x[0], rate(1), (x) => x[1]);
  for (const f of ["ecoW", "ecoB"]) P[f] = list(a[f], b[f], 6, (x) => x[0], rate(2), (x) => x[2]);
  P.opp = list(a.opp, b.opp, 8, (x) => who(x[0]), (x, y) => [x[0], ...add(x.slice(1), y.slice(1))], (x) => x[1]);
  P.ev = list(a.ev, b.ev, 8, (x) => x[0], (x, y) => [x[0], x[1] + y[1], Math.min(x[2] || 9999, y[2] || 9999), Math.max(x[3], y[3])], (x) => x[1]);
  P.len = Math.round((a.len * a.n + b.len * b.n) / P.n); P.draw = pct(P.wdl[1], P.n);
  const per = new Map(); P.best = [...a.best, ...b.best].sort((x, y) => y[3] - x[3]).filter((x) => { const c = per.get(who(x[2])) || 0; per.set(who(x[2]), c + 1); return c < 2; }).slice(0, 6);
  return P;
}
