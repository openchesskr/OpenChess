#!/usr/bin/env node
/** (v0.8.7 퍼즐 개편 1단계, 개발 도구) 지금 생성기(genPuzzleTree)가 만든 퍼즐 트리를 새 판정기(puzzleQuizVerdict)로 재서
 *  "이유 없는 문제 수"와 "쓸데없는 라인"이 얼마나 되는지, 새 규칙을 적용하면 라인이 얼마나 줄어드는지 숫자로 보여 준다.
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
const pathCases = [...chapter("sac").slice(0, 4).map((r) => ({ fen: r[0], uci: r[1], theme: "sacrifice", name: "마스터 희생 " + r[3] })),
  ...chapter("m3").slice(0, 4).map((r) => ({ fen: r[0], uci: r[1], theme: "checkmate", name: "마스터 3수 메이트 " + r[3] }))];
const MAX = +(process.argv[2] || 99);
const cases = [...OPENING, ...pathCases].slice(0, MAX);

const rows = [];
for (const cs of cases) {
  const fenRoot = cs.fen ? parseFenFull(cs.fen) : null;
  const pre = cs.sans || [];
  let first = cs.first || null;
  if (!first && cs.uci) { const c = new Chess(cs.fen); const mv = c.move({ from: cs.uci.slice(0, 2), to: cs.uci.slice(2, 4), promotion: cs.uci[4] }); first = mv && mv.san; }
  const t0 = Date.now();
  const gen = await C.genPuzzleTree(engine, pre, { ...C.puzzleThemeOpts(cs.theme), firstSan: first }, undefined, fenRoot).catch((e) => { console.error(e); return null; });
  if (!gen || !gen.lines || !gen.lines.length) { console.log("✗ 생성 실패:", cs.name); continue; }
  // 내 차례 노드마다 판정(그 자리 후보를 다시 계산)
  const userNodes = []; let oppBranchPoints = 0;
  async function walk(node, path) {
    const kids = (node.children || []).filter((k) => k.pass !== false);
    const depth = path.length;
    if (depth % 2 === 1 && kids.length > 1) oppBranchPoints++;   // 내 수 뒤 상대 응수가 여러 갈래
    for (const k of kids) {
      if (depth % 2 === 0) {   // k = 내 수
        const before = [...pre, ...path];
        const cands = await C.puzzleCandidatesAt(engine, before, null, fenRoot).catch(() => null);
        // 생성기가 고른 수를 1등으로 맞춰 판정(대부분 같다)
        const ordered = cands ? [...cands].sort((a, b) => (stripSuffix(a.san) === stripSuffix(k.san) ? -1 : stripSuffix(b.san) === stripSuffix(k.san) ? 1 : 0)) : null;
        const v = C.puzzleQuizVerdict(ordered, before, k.san, fenRoot, { themeFirst: cs.theme === "sacrifice" && depth === 0 });
        k._q = v.q; k._v = v;
        userNodes.push({ san: k.san, depth, q: v.q, uniq: v.uniq, why: v.why, weak: v.weak });
      }
      await walk(k, [...path, k.san]);
    }
  }
  await walk(gen.tree, []);
  // 새 규칙 적용 추정: 문제 수 없는 라인 버림 → 같은 내 정답으로 이어지는 상대 응수 합침 → 상대 노드 2갈래·라인 4개 상한
  function prune(node, depth) {
    const kids = (node.children || []).filter((k) => k.pass !== false);
    if (!kids.length) return [[]];
    let groups = kids;
    if (depth % 2 === 1) {   // 상대 응수 갈래: 다음 내 수(정답)가 같은 응수는 하나로
      const seen = new Set(); groups = [];
      for (const k of kids) { const nxt = ((k.children || [])[0] || {}).san || ""; const key = stripSuffix(nxt); if (seen.has(key)) continue; seen.add(key); groups.push(k); }
      groups = groups.slice(0, 2);
    }
    const res = [];
    for (const k of groups) for (const tail of prune(k, depth + 1)) res.push([k, ...tail]);
    return res;
  }
  const after = prune(gen.tree, 0).filter((ln) => ln.some((n) => n._q)).slice(0, 4);
  const q = userNodes.filter((u) => u.q).length;
  const noUniq = userNodes.filter((u) => !u.uniq.unique).length;
  const noIntent = userNodes.filter((u) => !u.why.length).length;
  rows.push({ name: cs.name, theme: cs.theme, sec: Math.round((Date.now() - t0) / 1000), lines: gen.lines.length, oppBranchPoints, userNodes: userNodes.length, q, noUniq, noIntent, afterLines: after.length, nodes: userNodes });
  console.log(`· ${cs.name}: 라인 ${gen.lines.length} → ${after.length} · 내 수 ${userNodes.length}개 중 문제 수 ${q} (유일성 탈락 ${noUniq}, 의도 탈락 ${noIntent}) · ${Math.round((Date.now() - t0) / 1000)}s`);
  for (const u of userNodes.slice(0, 8)) console.log(`    ${u.q ? "◆" : "·"} ${u.san.padEnd(7)} 차이 ${String(u.uniq.gap).padStart(5)}%p(${u.uniq.reason}) 이유 [${u.why.join(", ") || "-"}]${u.weak.length ? " 약함 [" + u.weak.join(", ") + "]" : ""}`);
}
const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
if (rows.length) {
  const U = sum("userNodes");
  console.log("\n══ 합계 (" + rows.length + "개 퍼즐) ══");
  console.log(`퍼즐당 평균 라인: ${(sum("lines") / rows.length).toFixed(1)} → ${(sum("afterLines") / rows.length).toFixed(1)} (새 규칙 추정)`);
  console.log(`내 수 ${U}개 중 문제 수 ${sum("q")} (${Math.round(sum("q") / U * 100)}%) · 유일성 탈락 ${sum("noUniq")} (${Math.round(sum("noUniq") / U * 100)}%) · 의도 탈락 ${sum("noIntent")} (${Math.round(sum("noIntent") / U * 100)}%)`);
  console.log(`지금 트리에서 "이유 없는 문제"(유일성 또는 의도 탈락)로 출제되던 수: ${U - sum("q")}개 (${Math.round((U - sum("q")) / U * 100)}%)`);
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(rows, null, 1));
}
eng.send("quit"); process.exit(0);
