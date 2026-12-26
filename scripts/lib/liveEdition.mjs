// (v0.9.1) Lichess 중계 대국 묶음 → 도감 회차 데이터(src/data/tournaments/<id>.json의 eds 한 칸과 같은 형식). scripts/update-live-data.mjs가 쓴다.
import { norm } from "./pgnParse.mjs";
const eloOf = (s) => { const n = parseInt(s, 10); return n > 0 && n < 3000 ? n : 0; };
const resCode = (r) => (r === "1-0" ? 2 : r === "0-1" ? 0 : r === "1/2-1/2" ? 1 : -1);
const pairKey = (a, b) => (a < b ? a + "\u0000" + b : b + "\u0000" + a);
const mode = (arr) => { const m = new Map(); arr.forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]; };
const keyOf = (n) => norm(n).split("").sort().join("");   // 낱말 순서·쉼표가 달라도 같은 이름("Erigaisi Arjun" = "Erigaisi, Arjun")

/** 같은 FIDE 번호(없으면 같은 글자)의 여러 표기를 하나로. known = 도감에 이미 있는 이름 목록(있으면 그 표기를 쓴다). */
export function nameResolver(games, known) {
  const kn = new Map(); for (const n of known) { if (/\d/.test(n)) continue; const k = keyOf(n); if (!kn.has(k) || (!kn.get(k).includes(",") && n.includes(","))) kn.set(k, n); }
  const by = new Map(), idOf = (t, c) => (t[c + "FideId"] && t[c + "FideId"] !== "0" ? "f" + t[c + "FideId"] : "n" + keyOf(t[c]));
  for (const { tags: t } of games) for (const c of ["White", "Black"]) { const k = idOf(t, c); if (!by.has(k)) by.set(k, []); by.get(k).push(t[c]); }
  const out = new Map(); for (const [k, list] of by) { const hit = list.map((n) => kn.get(keyOf(n))).find(Boolean); out.set(k, hit || mode([...list].sort((a, b) => (b.includes(",") ? 1 : 0) - (a.includes(",") ? 1 : 0)))); }
  return (t, c) => out.get(idOf(t, c)) || t[c];
}

/** games: [{ tags, code, n(부호화된 수), stage, ko }] · meta: { k, y, label, nw } · on: 아직 진행 중. 둘 대국이 없으면 null. */
export function buildLiveEdition(games, meta, known, on) {
  const seen = new Set(), played = games.filter((g) => { const t = g.tags, u = t.GameURL || [t.White, t.Black, t.Round, t.Date, g.stage, g.code].join("|"); if (seen.has(u)) return false; seen.add(u); return t.White && t.Black && t.White !== "?" && t.Black !== "?" && resCode(t.Result) >= 0; });
  if (!played.length) return null;
  const name = nameResolver(played, known), stages = [...new Set(played.map((g) => g.stage || ""))];
  // 본 경기 이름표가 아직 없으면(예: 조별 리그만 끝난 대회) 가장 큰 단계를 본 경기로 둔다
  const main = stages.includes("") ? "" : mode(played.map((g) => g.stage)), evs = stages.filter((s) => s !== main).sort();
  const koRank = new Map([...new Set(played.map((g) => g.ko).filter(Boolean))].sort((a, b) => a - b).map((x, i) => [x, i + 1]));
  let rows = played.map((g, i) => {
    const t = g.tags, m = /^(\d+)(?:\.(\d+))?/.exec(String(t.Round || "").trim());
    return { i, rd: g.ko ? koRank.get(g.ko) : m ? +m[1] : 0, bd: !g.ko && m && m[2] ? +m[2] : 0, w: name(t, "White"), b: name(t, "Black"), r: resCode(t.Result), code: g.code, n: g.n, eco: /^[A-E]\d\d$/.test(t.ECO || "") ? t.ECO : "", st: g.stage === main ? 0 : evs.indexOf(g.stage) + 1,
      we: eloOf(t.WhiteElo), be: eloOf(t.BlackElo), wt: t.WhiteTitle || "", bt: t.BlackTitle || "", when: (t.UTCDate || t.Date || "") + (t.UTCTime || ""), date: /^\d{4}\.\d\d\.\d\d$/.test(t.Date || "") ? t.Date : /^\d{4}\.\d\d\.\d\d$/.test(t.UTCDate || "") ? t.UTCDate : "" };
  }).filter((r) => r.w !== r.b);
  if (koRank.size) {   // 녹아웃: 보드 번호 자리에 그 짝의 몇 번째 국인지 적는다(대진표가 3국째부터 타이브레이크로 표시)
    const cnt = new Map(); rows.sort((a, b) => a.rd - b.rd || (a.when < b.when ? -1 : a.when > b.when ? 1 : a.i - b.i));
    for (const r of rows) { const k = r.rd + pairKey(r.w, r.b), c = (cnt.get(k) || 0) + 1; cnt.set(k, c); r.bd = c; }
  }
  const count = (list) => { const m = new Map(); for (const r of list) m.set(pairKey(r.w, r.b), (m.get(pairKey(r.w, r.b)) || 0) + 1); return m; };
  const mainRows = () => rows.filter((r) => r.st === 0);
  let nMain = new Set(mainRows().flatMap((r) => [r.w, r.b])).size, pc = count(mainRows()), need = (nMain * (nMain - 1)) / 2, cov = need ? pc.size / need : 0;
  let fmt = koRank.size ? "ko" : nMain === 2 ? "match" : cov >= 0.8 && nMain <= 24 && nMain >= 3 ? "rr" : mainRows().filter((r) => r.rd > 0).length >= mainRows().length * 0.7 && nMain >= 12 ? "swiss" : nMain <= 24 && cov >= 0.5 ? "rr" : "list";
  let win = null;
  const per = pc.size ? mode([...pc.values()]) : 1;
  if (fmt === "rr" && !meta.nw && [...pc.values()].some((c) => c > per)) {   // 공동 1위 결정전 — 순위 점수에 섞이지 않게 별도 단계로
    evs.push("Tiebreak"); const cnt = new Map();
    for (const r of [...rows].sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : a.i - b.i))) { if (r.st) continue; const k = pairKey(r.w, r.b), c = (cnt.get(k) || 0) + 1; cnt.set(k, c); if (c > per) r.st = evs.length; }
    pc = count(mainRows());
  }
  const P = new Map(), pl = (nm, elo, title) => { let p = P.get(nm); if (!p) { p = { name: nm, elo: 0, title: "", s2: 0, n: 0 }; P.set(nm, p); } if (elo > p.elo) p.elo = elo; if (title) p.title = title; return p; };
  for (const r of rows) { const a = pl(r.w, r.we, r.wt), b = pl(r.b, r.be, r.bt); if (r.st) continue; a.n++; b.n++; a.s2 += r.r; b.s2 += 2 - r.r; }
  const players = [...P.values()].sort((a, b) => b.s2 - a.s2 || b.elo - a.elo || (a.name < b.name ? -1 : 1)), idx = new Map(players.map((p, i) => [p.name, i]));
  if (!on && !meta.nw && fmt !== "ko" && players.length) {
    const tied = players.filter((p) => p.n && p.s2 === players[0].s2).map((p) => p.name), tb = rows.filter((r) => /tiebreak|playoff/i.test(evs[r.st - 1] || "") && tied.includes(r.w) && tied.includes(r.b));
    if (tied.length > 1 && tb.length) { const s = new Map(tied.map((n) => [n, 0])); for (const r of tb) { s.set(r.w, s.get(r.w) + r.r); s.set(r.b, s.get(r.b) + 2 - r.r); } const e = [...s.entries()].sort((a, b) => b[1] - a[1]); if (e[0][1] > e[1][1]) win = [e[0][0]]; }
  }
  const eq = new Set(pc.values()), dates = rows.map((r) => r.date).filter(Boolean).sort();
  const site = mode(played.map((g) => g.tags.Site || "").filter((s) => s && s !== "?" && !/https?:|chess\.com|lichess/i.test(s))) || "";
  rows.sort((a, b) => a.st - b.st || a.rd - b.rd || a.bd - b.bd || a.i - b.i);
  const ed = { k: meta.k, y: meta.y, ev: meta.label, evs, site, d0: dates[0] || "", d1: dates[dates.length - 1] || "", fmt, dbl: fmt === "rr" && per === 2 ? 1 : 0, cov: Math.round(cov * 100), complete: fmt === "rr" && !on && cov === 1 && eq.size === 1 ? 1 : 0,
    rounds: Math.max(0, ...rows.filter((r) => !r.st).map((r) => r.rd)), pl: players.map((p) => [p.name, p.elo, p.title, p.s2, p.n]), g: rows.map((r) => { const a = [r.rd, r.bd, idx.get(r.w), idx.get(r.b), r.r, r.code, r.eco]; if (r.st) a.push(r.st); return a; }) };
  if (on) ed.on = 1; if (meta.nw) ed.nw = 1; if (win) ed.win = win;
  const top = rows.filter((r) => r.n >= 24 && !r.st).map((r) => ({ r, hi: Math.max(r.we, r.be), lo: Math.min(r.we, r.be) })).sort((a, b) => b.hi - a.hi || b.lo - a.lo).slice(0, 8)
    .map(({ r }) => ({ id: "lv_" + meta.id + "_" + meta.k + "_" + rows.indexOf(r), w: r.w, b: r.b, we: r.we || null, be: r.be || null, y: meta.y, r: r.r === 2 ? "1-0" : r.r === 0 ? "0-1" : "1/2-1/2", ev: meta.label, mc: r.code }));
  return { ed, top };
}
