#!/usr/bin/env node
/** (v0.8.7 퍼즐 개편 5단계, 개발 도구) 옛 퍼즐(정답 트리에 문제 표시가 없음)을 판정기로 다시 분류해 qtree로 저장한다.
 *  원본 tree는 그대로 두고, 풀이 화면(puzzleTreeOf)과 서버 라인 수(_puzzle_line_count)는 qtree가 있으면 그걸 쓴다.
 *  사용법(개발자 PC, 서버 키가 필요해 이 저장소의 CI·빌드에서는 돌지 않는다):
 *    SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/reclassify-legacy-puzzles.mjs [--apply] [--limit N]
 *  --apply 없이 돌리면 바꾸지 않고 퍼즐마다 "라인 전 → 후, 문제 수"만 출력한다. 저장 전에 서버 API와 같은 검증(qtreeVerdict)을 거친다.
 *  개발자 재조정(app_content puzzleOverrides) 트리가 있는 퍼즐은 건너뛴다(그 화면에서 개발자가 직접 분류). DEPTH=12 등으로 엔진 깊이 조절.
 */
import { build } from "esbuild";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Chess } from "chess.js";
const ROOT = fileURLToPath(new URL("../", import.meta.url));   // (BUG-298) .pathname은 Windows에서 "/C:/..."가 돼 파일을 못 찾는다
const mod = (p) => import(pathToFileURL(join(ROOT, p)).href);
mkdirSync(join(ROOT, "node_modules/.gr"), { recursive: true });
const dir = mkdtempSync(join(ROOT, "node_modules/.gr/m-"));
const out = join(dir, "common.mjs");
await build({ entryPoints: [join(ROOT, "src/app/common.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", logLevel: "error",
  loader: { ".jsx": "jsx", ".js": "jsx", ".png": "dataurl", ".json": "json", ".svg": "dataurl" }, external: ["react", "react-dom", "@supabase/*", "lucide-react", "chess.js"], define: { "import.meta.env": "{}" } });
const C = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });
const { parseFenFull, stripSuffix } = await mod("src/lib/chessRules.js");

class Eng {
  constructor() { this.p = spawn("node", [join(ROOT, "node_modules/stockfish18/bin/stockfish-18-lite-single.js")]); this.buf = ""; this.cb = null; this.q = Promise.resolve();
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
const { qtreeVerdict } = await mod("api/puzzle-share.js");
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) { console.error("SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 환경변수가 필요함"); eng.p.kill(); process.exit(1); }
const APPLY = process.argv.includes("--apply");
const LIMIT = +(process.argv[process.argv.indexOf("--limit") + 1] || 0) || Infinity;
const H = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
const get = async (path) => { const r = await fetch(URL_ + "/rest/v1/" + path, { headers: H }); if (!r.ok) throw new Error(path + " " + r.status); return r.json(); };
const ov = ((await get("app_content?key=eq.global&select=value"))[0] || {}).value || {};
const overrides = ov.puzzleOverrides || {};
const hasQ = (n) => !!(n && (n.q || (n.children || []).some(hasQ)));
let done = 0, saved = 0, skipped = 0, failed = 0;
for (let page = 0; done < LIMIT; page++) {
  const rows = await get("puzzles?select=no,data&data->>study=is.null&order=no.asc&limit=200&offset=" + page * 200);
  if (!rows.length) break;
  for (const { no, data } of rows) {
    if (done >= LIMIT) break;
    if (!data || !data.tree || typeof data.tree !== "object" || hasQ(data.tree) || data.qtree || (overrides[no] && overrides[no].tree)) { skipped++; continue; }
    done++;
    const preSans = [...(data.setupSans || []), data.mistakeSan].filter(Boolean);
    const fenRoot = !(data.setupSans && data.setupSans.length) && data.fen ? parseFenFull(data.fen) : null;
    const themes = Array.isArray(data.themes) ? data.themes : data.theme ? [data.theme] : [];
    const th = themes.includes("checkmate") ? "checkmate" : "sacrifice";
    try {
      const r = await C.puzzleClassifyLegacy(engine, data.tree, preSans, fenRoot, { themeFirst: !!C.puzzleThemeOpts(th).requireMaterialRecovery, checkmate: th === "checkmate" });
      if (!r) { console.log(no, "문제 수 없음, 그대로 둠"); continue; }
      const why = qtreeVerdict(data.tree, r.tree);
      if (why) { console.log(no, "검증 실패:", why); failed++; continue; }
      console.log(no, `라인 ${r.before.lines} → ${r.after.lines}, 문제 수 ${r.after.quiz}`);
      if (APPLY) {
        const s = await fetch(URL_ + "/rest/v1/rpc/puzzle_quiz_save_verified", { method: "POST", headers: H, body: JSON.stringify({ p_actor: null, p_no: no, p_qtree: r.tree }) });
        if (!s.ok) { console.log(no, "저장 실패", s.status); failed++; } else saved++;
      }
    } catch (e) { console.log(no, "오류", e && e.message); failed++; }
  }
}
console.log(`대상 ${done}개, 저장 ${saved}개, 실패 ${failed}개, 건너뜀 ${skipped}개${APPLY ? "" : " (--apply 없이 미리 보기만)"}`);
eng.p.kill();
