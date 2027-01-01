#!/usr/bin/env node
/** (v0.9.6 재발 방지, BUGS.md BUG-388) 일반 리뷰 대기 화면의 그래프가 멈추지 않는지 검사한다.
 *   ① 펜(src/lib/revealPace.js): 채점이 고르게, 몰려서, 띄엄띄엄 와도 뒤로 가거나 채점된 수를 넘어 확정선을 그리지 않고, 그릴 것이 남아 있으면 서지 않으며, 분석이 끝나면 정해진 시간 안에 끝까지 간다.
 *   ② 분석(common.jsx analyzeGame): 가짜 워커로 실제 코드를 돌린다. 답이 없는 워커, 죽은 워커, 모두 죽은 풀, 답이 없는 메인 엔진에서도 모든 수가 채점되고, 닫은 리뷰는 바로 멈춘다.
 *   ③ 화면(review.jsx): 엔진이 재시작돼도 분석을 버리지 않고, 기다리는 동안 움직이는 표시가 있다.
 *  npm run build 전에 prebuild로 자동 실행된다. 실행: node scripts/check-review-reveal.mjs
 */
import { build } from "esbuild";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Chess } from "chess.js";
import { revealAdvance, revealTipWin, REVEAL_LEAD } from "../src/lib/revealPace.js";
const ROOT = new URL("../", import.meta.url).pathname, fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };

// ── ① 펜 ──
const N = 80, DT = 1000 / 60;
const patterns = {
  "고르게 0.4초마다": (ms) => ms / 400, "느리게 1.2초마다": (ms) => ms / 1200, "한꺼번에 20수씩": (ms) => Math.floor(ms / 6000) * 20,
  "10초 멈췄다 전부": (ms) => (ms < 3000 ? ms / 300 : ms < 13000 ? 10 : N), "처음부터 전부": () => N,
};
for (const [name, f] of Object.entries(patterns)) {
  let pos = 0, doneAt = null, endAt = null, still = 0, worst = 0;
  for (let ms = 0; ms < 200000 && endAt == null; ms += DT) {
    const target = Math.min(N, Math.floor(f(ms))), next = revealAdvance(pos, target, N, DT);
    if (target === N && doneAt == null) doneAt = ms;
    ok(next >= pos, name + ": 펜이 뒤로 감"); ok(next <= Math.min(N, target + REVEAL_LEAD) + 1e-9, name + ": 펜이 계산 중인 칸을 넘음");
    if (next - pos < 0.0005 && pos < target) { still += DT; worst = Math.max(worst, still); } else still = 0;
    pos = next; if (pos >= N) endAt = ms;
  }
  ok(worst === 0, name + ": 그릴 수가 남았는데 펜이 " + worst.toFixed(0) + "ms 섬");
  ok(endAt != null && endAt - doneAt < N * 280, name + ": 분석이 끝난 뒤 펜이 끝까지 가지 못함");
}
{ // 고르게 오는 동안은 0.5초 창마다 눈에 띄게 움직인다(계단식으로 섰다 가지 않는다)
  let pos = 0, minMove = 9; const hist = [];
  for (let ms = 0; ms < 20000; ms += DT) { pos = revealAdvance(pos, Math.floor(ms / 400), N, DT); hist.push(pos); if (ms > 2000) minMove = Math.min(minMove, pos - hist[hist.length - 31]); }
  ok(minMove > 0.25, "0.4초마다 채점되는데 0.5초 동안 " + minMove.toFixed(2) + "칸만 움직임");
}
ok(revealTipWin(3.5, 3, [50, 50, 50, 60], { 4: 80 }) === 70, "계산 중인 칸은 엔진의 지금 평가를 따라가야 함");
ok(revealTipWin(3.5, 3, [50, 50, 50, 60, 99], null) === 60, "평가가 없는데 값을 지어냄");
ok(revealTipWin(2.5, 3, [50, 50, 50, 60], { 3: 0 }) === 55, "채점된 칸은 확정 값으로 그려야 함");

// ── ② 분석 ──
const made = []; let mode = () => "ok";   // mode(워커 번호, 지금까지 받은 일 수) → ok | hang | crash
class FakeWorker {
  constructor() { this.id = made.length; this.jobs = 0; made.push(this); }
  emit(s) { setTimeout(() => { if (!this.gone) this.onmessage({ data: s }); }, 0); }
  postMessage(c) {
    if (this.gone) return;
    if (c === "uci") this.emit("uciok");
    else if (c.startsWith("setoption name MultiPV")) this.pv = +c.split(" ").pop();
    else if (c.startsWith("position fen ")) this.fen = c.slice(13);
    else if (c.startsWith("go")) {
      const m = mode(this.id, this.jobs++);
      if (m === "hang") { this.stuck = true; return; }
      if (m === "crash") { setTimeout(() => { this.gone = true; this.onerror({}); }, 2); return; }
      const mv = new Chess(this.fen).moves({ verbose: true }).slice(0, this.pv);
      mv.forEach((x, i) => this.emit("info depth 20 multipv " + (i + 1) + " score cp " + (20 - i * 15) + " pv " + x.lan));
      this.emit("bestmove " + (mv[0] ? mv[0].lan : "(none)"));
    }
  }
  terminate() { this.gone = true; }
}
globalThis.Worker = FakeWorker;
const dir = mkdtempSync(join(ROOT, "node_modules/.reveal-check-")), file = join(dir, "common.mjs");
await build({ entryPoints: [join(ROOT, "src/app/common.jsx")], bundle: true, platform: "node", format: "esm", outfile: file, jsx: "automatic", logLevel: "error",
  loader: { ".jsx": "jsx", ".js": "jsx", ".png": "dataurl", ".json": "json", ".svg": "dataurl" }, external: ["react", "react-dom", "@supabase/*", "chess.js"], define: { "import.meta.env": "{}" } });
const { analyzeGame } = await import(file);
rmSync(dir, { recursive: true, force: true });
const sans = "e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#".split(" ");   // 에버그린 게임: 희생 확인이 여러 번 필요하다
let round = 0;
async function run(name, m, { mainHangs = false, cancelAfter = null, limit = 15000 } = {}) {
  mode = m; made.length = 0;
  const mainLines = (fen, d, pv) => Promise.resolve(new Chess(fen).moves({ verbose: true }).slice(0, pv).map((x, i) => ({ uci: x.lan, pv: [x.lan], depth: d, cp: 20 - i * 15, mate: null })));
  const engine = { profile: "test" + round++, urls: ["/fake.js"], status: "ready", evaluateMulti: mainHangs ? () => new Promise(() => { }) : mainLines };
  let graded = 0, closed = false, live = 0; const t0 = Date.now();
  const r = await Promise.race([
    analyzeGame(sans, engine, 20, undefined, 30, (p, n) => { graded = n; if (cancelAfter && n >= cancelAfter) closed = true; }, null, { foreground: true, cancelled: () => closed, onLive: () => { live++; } }),
    new Promise((res) => setTimeout(() => res("timeout"), limit))]);
  const ms = Date.now() - t0;
  if (cancelAfter) { ok(r === null, name + ": 닫은 리뷰가 멈추지 않음"); return; }
  if (r === "timeout") { fails.push(name + ": " + limit / 1000 + "초가 지나도 끝나지 않음(채점 " + graded + "/" + sans.length + ")"); return; }
  const pending = r.moves.filter((x) => x.kind === "pending").length;
  ok(r.moves.length === sans.length && !pending, name + ": 채점되지 않은 수 " + (sans.length - r.moves.length + pending) + "개");
  ok(live > 0, name + ": 계산 중인 평가(onLive)가 전달되지 않음");
  console.log("  " + name + ": " + (ms / 1000).toFixed(1) + "초");
}
await run("메인 엔진이 답하지 않음", () => "ok", { mainHangs: true });   // 희생 확인 결과는 기억되므로 가장 먼저 돌린다
await run("정상", () => "ok");
await run("워커 하나가 답하지 않음", (id, n) => (id === 0 && n >= 3 ? "hang" : "ok"));
await run("워커 하나가 죽음", (id, n) => (id === 0 && n >= 3 ? "crash" : "ok"));
await run("모든 워커가 죽음", (id, n) => (n >= 3 ? "crash" : "ok"));
await run("리뷰를 닫음", () => "ok", { cancelAfter: 5 });

// ── ③ 화면 ──
const rv = readFileSync(join(ROOT, "src/app/review.jsx"), "utf8");
const at = rv.indexOf("analysisStartedRef.current = true; setErr(false);"), eff = rv.slice(at, rv.indexOf("}, [engine && engine.status", at));
ok(at > 0 && !/return \(\) =>/.test(eff) && /cancelled: closed/.test(eff) && /onLive: quick \? null/.test(eff), "review.jsx: 분석 effect가 엔진 상태가 바뀔 때 진행 중인 결과를 버리면 안 됨(닫을 때만 closedRef로)");
ok(/revealAdvance\(pos, target, N, dt\)/.test(rv) && /animation: "revealScan/.test(rv) && /animation: "revealTip/.test(rv) && /badgeIcon\("pending", dotBox\)/.test(rv), "review.jsx: 기다리는 동안 움직이는 표시(훑는 빛, 펜 끝, 계산 중 배지)가 빠짐");

if (fails.length) { console.error("✗ 리뷰 그래프 멈춤 검사 실패 " + fails.length + "건\n  " + [...new Set(fails)].slice(0, 20).join("\n  ")); process.exit(1); }
console.log("✓ 리뷰 대기 화면의 그래프는 채점이 밀리거나 워커가 죽어도 멈추지 않음");
process.exit(0);
