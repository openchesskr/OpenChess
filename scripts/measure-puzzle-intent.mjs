#!/usr/bin/env node
/** (v0.8.7 퍼즐 개편, 개발 도구) 같은 포지션으로 개편 전 생성기(quiz:false·첫 수 2갈래)와 개편 후 생성기(판정 정리)를 둘 다 돌려
 *  라인 수·문제 수·진행 수·응수 갈래·문제 수 없는 라인을 비교한다.
 *  사용법: node scripts/measure-puzzle-intent.mjs [최대 사례 수]   (DEPTH=12 등으로 엔진 깊이 조절, 느림: 사례당 수십 초)
 *  엔진은 npm stockfish18(lite single)을 노드에서 직접 쓴다(analyze-puzzle-gen.mjs와 같은 방식). Lichess 채택률은 이 환경에서 못 받을 수 있다(없으면 엔진 평가만으로 갈래 선택).
 */
import { build } from "esbuild";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { Chess } from "chess.js";
const ROOT = new URL("../", import.meta.url).pathname;
mkdirSync(join(ROOT, "node_modules/.gr"), { recursive: true });
const dir = mkdtempSync(join(ROOT, "node_modules/.gr/m-"));
const out = join(dir, "common.mjs");
await build({ entryPoints: [join(ROOT, "src/app/common.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", logLevel: "error",
  loader: { ".jsx": "jsx", ".js": "jsx", ".png": "dataurl", ".json": "json", ".svg": "dataurl" }, external: ["react", "react-dom", "@supabase/*", "lucide-react", "chess.js"], define: { "import.meta.env": "{}" } });
const C = await import(out);
rmSync(dir, { recursive: true, force: true });
const { parseFenFull, stripSuffix } = await import(ROOT + "src/lib/chessRules.js");

class Eng {
  constructor() { this.p = spawn("node", [ROOT + "node_modules/stockfish18/bin/stockfish-18-lite-single.js"]); this.buf = ""; this.cb = null; this.q = Promise.resolve();
    this.p.stdout.on("data", (d) => { this.buf += d; let i; while ((i = this.buf.indexOf("\n")) >= 0) { const l = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); if (this.cb) this.cb(l); } });
    this.send("uci"); this.send("setoption name Hash value 64"); }
  send(s) { this.p.stdin.write(s + "\n"); }
  run(fen, depth, mpv) { const job = () => new Promise((res) => { const lines = {}; this.cb = (l) => {
      if (l.startsWith("info") && / multipv /.test(l) && / score /.test(l) && / pv /.test(l)) { const m = l.match(/depth (\d+).* multipv (\d+) score (cp|mate) (-?\d+).* pv (.*)$/); if (m) { const pv = m[5].split(" "); lines[m[2]] = { depth: +m[1], cp: m[3] === "cp" ? +m[4] : null, mate: m[3] === "mate" ? +m[4] : null, uci: pv[0], pv }; } }
      if (l.startsWith("bestmove")) { this.cb = null; res(Object.keys(lines).sort((a, b) => a - b).map((k) => lines[k])); } };
    this.send("setoption name MultiPV value " + mpv); this.send("position fen " + fen); this.send("go depth " + Math.min(depth, +(process.env.DEPTH || 12))); });
    const r = this.q.then(job); this.q = r.catch(() => { }); return r; }
}
const eng = new Eng();
const engine = { profile: "node", urls: [], status: "ready",
  evaluateMulti: (fen, d, n) => eng.run(fen, d, n),
  evaluate: async (fen, d) => { const L = await eng.run(fen, d, 1); return L[0] ? { cp: L[0].cp, mate: L[0].mate, pv: L[0].pv } : null; } };

// ── 사례: 오프닝 수순에서 유명한 희생(표준 시작 포지션, 사용자 퍼즐과 같은 경로) + 메인 퍼즐 경로의 마스터 대국 포지션 ──
const OPENING = [
  { name: "프라이드 리버 Nxf7", sans: "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5".split(" "), first: "Nxf7", theme: "sacrifice" },
  { name: "르갈 함정 Nxe5", sans: "e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6".split(" "), first: "Nxe5", theme: "sacrifice" },
  { name: "블랙번 실링 Nxf7", sans: "e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5".split(" "), first: "Nxf7", theme: "sacrifice" },
  { name: "이탈리안 Bxf7+", sans: "e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O Nxe4 Re1 d5".split(" "), first: "Bxd5", theme: "sacrifice" },
];
const PATH = (await import(ROOT + "src/data/puzzlePath.json", { with: { type: "json" } })).default;
const chapter = (id) => (Object.values(PATH).find((c) => c[0] === id) || [null, []])[1];
const pathCases = [...chapter("sac").filter((r) => r[3]).slice(0, 4).map((r) => ({ fen: r[0], uci: r[1], theme: "sacrifice", name: "마스터 희생 " + r[3] })),
  ...chapter("m3").filter((r) => r[3]).slice(0, 4).map((r) => ({ fen: r[0], uci: r[1], theme: "checkmate", name: "마스터 3수 메이트 " + r[3] }))];
const MAX = +(process.argv[2] || 99);
const cases = [...OPENING, ...pathCases].slice(0, MAX);

const rows = [];
// 트리 모양 재기: 라인 수·문제 수·문제 수 없는 라인·상대 노드 최대 갈래·응수 가지점
function shape(tree) {
  let lines = 0, noQ = 0, maxRep = 0, points = 0, q = 0, auto = 0;
  (function w(ns, depth, qSeen) {
    for (const n of ns) {
      if (n.pass === false) continue;
      const kids = (n.children || []).filter((k) => k.pass !== false);
      const qs = qSeen || !!n.q;
      if (depth % 2 === 0) { if (n.q) q++; else auto++; }
      if (depth % 2 === 0 && kids.length) { maxRep = Math.max(maxRep, kids.length); if (kids.length > 1) points++; }
      if (!kids.length) { lines++; if (!qs) noQ++; }
      w(kids, depth + 1, qs);
    }
  })(tree.children, 0, false);
  return { lines, noQ, maxRep, points, q, auto };
}
for (const cs of cases) {
  const fenRoot = cs.fen ? parseFenFull(cs.fen) : null;
  const pre = cs.sans || [];
  let first = cs.first || null;
  if (!first && cs.uci) { const c = new Chess(cs.fen); const mv = c.move({ from: cs.uci.slice(0, 2), to: cs.uci.slice(2, 4), promotion: cs.uci[4] }); first = mv && mv.san; }
  const t0 = Date.now();
  const base = { ...C.puzzleThemeOpts(cs.theme), firstSan: first };
  // 개편 전(판정 정리 없음·첫 수 2갈래) vs 개편 후(기본값)
  const old = await C.genPuzzleTree(engine, pre, { ...base, quiz: false, firstBranches: 2 }, undefined, fenRoot).catch((e) => { console.error(e); return null; });
  const now = await C.genPuzzleTree(engine, pre, base, undefined, fenRoot).catch((e) => { console.error(e); return null; });
  const a = old ? shape(old.tree) : null, b = now ? shape(now.tree) : null;
  const sec = Math.round((Date.now() - t0) / 1000);
  rows.push({ name: cs.name, theme: cs.theme, sec, before: a, after: b, mateOk: !now || cs.theme !== "checkmate" || now.lines.every((l) => /#$/.test(l.solution[l.solution.length - 1])) });
  console.log(`· ${cs.name}: 라인 ${a ? a.lines : "✗"} → ${b ? b.lines : "✗(불성립)"} · 문제 수 ${b ? b.q : 0} · 진행 수 ${b ? b.auto : 0} · 응수 최대 ${b ? b.maxRep : 0}갈래 · 가지점 ${b ? b.points : 0} · ${sec}s`);
  if (now) for (const l of now.lines) {
    const path = []; let ns = now.tree.children; const marks = [];
    for (const san of l.solution) { const n = ns.find((k) => k.san === san); if (!n) break; marks.push(path.length % 2 === 0 ? (n.q ? "◆" + san + (n.rule !== "unique" ? "(" + n.rule + ")" : "") : "·" + san) : san); path.push(san); ns = n.children || []; }
    console.log("    " + l.tag + ": " + marks.join(" "));
  }
}
const ok = rows.filter((r) => r.before && r.after);
if (rows.length) {
  const avg = (f) => (ok.reduce((s, r) => s + f(r), 0) / Math.max(1, ok.length)).toFixed(1);
  console.log("\n══ 합계 (" + rows.length + "개 퍼즐) ══");
  console.log(`불성립(문제 수 0): ${rows.filter((r) => r.before && !r.after).length}개`);
  console.log(`퍼즐당 평균 라인: ${avg((r) => r.before.lines)} → ${avg((r) => r.after.lines)}`);
  console.log(`문제 수 없는 라인: ${ok.reduce((s, r) => s + r.after.noQ, 0)} (0이어야 함) · 응수 3갈래 이상 노드가 있는 퍼즐: ${ok.filter((r) => r.after.maxRep > 2).length} · 가지점 3곳 이상: ${ok.filter((r) => r.after.points > 2).length}`);
  console.log(`퍼즐당 문제 수 평균 ${avg((r) => r.after.q)} · 진행 수 평균 ${avg((r) => r.after.auto)} · 문제 수 1개뿐인 퍼즐 ${ok.filter((r) => r.after.q < 2).length}개 · 메이트로 안 끝나는 메이트 퍼즐 ${rows.filter((r) => !r.mateOk).length}개`);
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(rows, null, 1));
}
eng.send("quit"); process.exit(0);
