#!/usr/bin/env node
/** (v0.9.6 재발 방지, BUGS.md BUG-388) 일반 리뷰 대기 화면의 그래프가 중간에 멈추지 않는지 검사한다.
 *   ① 펜(src/lib/revealPace.js): 채점된 수를 넘지 않고, 출발한 뒤로는 끝까지 서지 않는다. 백과 흑의 정확도 선도 이어서 자란다.
 *   ② 분석(common.jsx analyzeGame): 가짜 워커로 실제 코드를 돌린다. 답이 없거나 죽은 엔진에서도 모든 수가 채점되고, 닫은 리뷰는 바로 멈춘다.
 *   ③ 함께: 느린 포지션과 멈춘 워커를 섞고 펜을 실제 시간으로 돌려, 0.25초마다 나아갔는지 잰다. 먼저 내준 채점이 있어도 최종 결과는 그것이 없을 때와 같다.
 *   ④ 화면(review.jsx): 엔진이 재시작돼도 분석을 버리지 않고, 펜이 여유분이 줄면 분석에 다음 수를 부탁한다.
 *  npm run build 전에 prebuild로 자동 실행된다. 실행: node scripts/check-review-reveal.mjs
 */
import { build } from "esbuild";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Chess } from "chess.js";
import { revealAdvance, revealHungry, curveAt, REVEAL_AHEAD } from "../src/lib/revealPace.js";
const ROOT = new URL("../", import.meta.url).pathname, fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };

// ── ① 펜 ── supply(ms): 그때까지 채점된 수. hurry가 불리면 0.3초 뒤 막힌 수 하나가 더 온다(③에서 실제 코드로 확인)
const N = 80, DT = 1000 / 60;
const patterns = {
  "고르게 0.4초마다": (ms) => ms / 400, "느리게 1.2초마다": (ms) => ms / 1200, "아주 느리게 3.7초마다": (ms) => ms / 3700, "한꺼번에 20수씩": (ms) => Math.floor(ms / 6000) * 20,
  "10초 막혔다 전부": (ms) => (ms < 9000 ? ms / 300 : ms < 19000 ? 30 : N), "처음부터 전부": () => N,
};
for (const [name, f] of Object.entries(patterns)) {
  let pen = { pos: 0, v: 0, on: false }, target = 0, first = null, asked = null, slowest = 9, endAt = null, doneAt = null; const hist = [];
  for (let ms = 0; ms < 400000 && endAt == null; ms += DT) {
    target = Math.max(target, Math.min(N, Math.floor(f(ms))));
    if (asked != null && ms >= asked) { target = Math.min(N, target + 1); asked = null; }
    if (target && first == null) first = [ms, target];
    const rate = first ? (target - first[1]) / Math.max(500, ms - first[0]) : 0, was = pen;
    pen = revealAdvance(pen, target, N, rate, DT);
    if (asked == null && revealHungry(pen, target, N)) asked = ms + 300;
    ok(pen.pos >= was.pos && (pen.pos <= target - REVEAL_AHEAD + 1e-9 || target === N || !pen.on), name + ": 펜이 뒤로 가거나 채점을 앞지름");
    if (target === N && doneAt == null) doneAt = ms;
    if (pen.on) { hist.push(pen.pos); if (hist.length > 60 && pen.pos < N) slowest = Math.min(slowest, (pen.pos - hist[hist.length - 31]) / (30 * DT / 1000) / Math.min(0.5, rate * 1000 / 2)); }
    if (pen.pos >= N) endAt = ms;
  }
  ok(slowest > 0.95, name + ": 펜이 최소 속도의 " + (slowest * 100).toFixed(0) + "%까지 느려짐");
  ok(endAt != null && endAt - doneAt < N * 280, name + ": 분석이 끝난 뒤 펜이 끝까지 가지 못함");
}
{ // 두 진영의 정확도 선: 펜이 조금 나아가면 두 선도 늘 조금씩 자라고 건너뛰지 않는다
  const w = Array.from({ length: 40 }, (_, i) => i * 2), b = w.map((x) => x + 1), len = (p, l) => { const c = curveAt(p, l); return c.shown + c.grow; };
  for (let p = 0; p < 78; p += 0.05) for (const l of [w, b]) { const d = len(p + 0.05, l) - len(p, l); ok(d > 0.02 && d < 0.06, "정확도 선이 " + p.toFixed(2) + "에서 서거나 건너뜀"); }
}

// ── ② 분석 ──
const sims = {};   // 시험 이름 → { made, mode(워커 번호, 지금까지 받은 일 수) → ok | hang | crash | 걸리는 시간(ms) }
const hash = (t) => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
// 평가는 포지션과 깊이로 정해진다: 얕으면 값이 흔들리고 깊이 20에서 확정
const linesAt = (fen, d, pv) => { const h = hash(fen.split(" ").slice(0, 2).join(" ")); return new Chess(fen).moves({ verbose: true }).slice(0, pv).map((x, i) => ({ uci: x.lan, pv: [x.lan], depth: d, mate: null, cp: (h % 120) - 60 - i * 25 + (20 - d) * ((h % 7) - 3) })); };
class FakeWorker {
  constructor(url) { this.sim = sims[url.slice(1)]; this.id = this.sim.made++; this.jobs = 0; }
  emit(s) { setTimeout(() => { if (!this.gone) this.onmessage({ data: s }); }, 0); }
  lines(d) { for (const [i, l] of linesAt(this.fen, d, this.pv).entries()) this.emit("info depth " + d + " multipv " + (i + 1) + " score cp " + l.cp + " pv " + l.uci); }
  finish() { clearTimeout(this.timer); this.busy = false; this.emit("bestmove " + (new Chess(this.fen).moves({ verbose: true })[0] || { lan: "(none)" }).lan); }
  postMessage(c) {
    if (this.gone) return;
    if (c === "uci") this.emit("uciok");
    else if (c === "stop") { if (this.busy) { this.lines(20); this.finish(); } }
    else if (c.startsWith("setoption name MultiPV")) this.pv = +c.split(" ").pop();
    else if (c.startsWith("position fen ")) this.fen = c.slice(13);
    else if (c.startsWith("go")) {
      const m = this.sim.mode(this.id, this.jobs++), top = +c.split(" ")[2];
      if (m === "hang") return;
      if (m === "crash") { setTimeout(() => { this.gone = true; this.onerror({}); }, 2); return; }
      this.busy = true;
      const ms = m === "ok" ? 0 : m * Math.min(1, top / 20); let d = ms ? 1 : top;
      const step = () => { this.lines(d); if (d >= top) this.finish(); else { d++; this.timer = setTimeout(step, ms / top); } };
      step();
    }
  }
  terminate() { this.gone = true; clearTimeout(this.timer); }
}
globalThis.Worker = FakeWorker;
const dir = mkdtempSync(join(ROOT, "node_modules/.reveal-check-")), file = join(dir, "common.mjs");
await build({ entryPoints: [join(ROOT, "src/app/common.jsx")], bundle: true, platform: "node", format: "esm", outfile: file, jsx: "automatic", logLevel: "error",
  loader: { ".jsx": "jsx", ".js": "jsx", ".png": "dataurl", ".json": "json", ".svg": "dataurl" }, external: ["react", "react-dom", "@supabase/*", "chess.js"], define: { "import.meta.env": "{}" } });
const { analyzeGame } = await import(file);
rmSync(dir, { recursive: true, force: true });
const sans = "e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#".split(" ");   // 에버그린 게임: 희생 확인이 여러 번 필요하다
async function run(name, mode, { mainHangs = false, cancelAfter = null, limit = 15000, movetime = 30, game = sans, pen: usePen = false, control = {} } = {}) {
  const key = name + usePen; sims[key] = { made: 0, mode };
  const engine = { profile: key, urls: ["/" + key], status: "ready", evaluateMulti: mainHangs ? () => new Promise(() => { }) : (fen, d, pv) => new Promise((r) => setTimeout(() => r(linesAt(fen, d, pv)), 200)) };
  let graded = 0, closed = false, over = false, hurries = 0, first = null, pen = { pos: 0, v: 0, on: false }, last = performance.now(), lastHurry = 0; const hist = [], t0 = Date.now(), G = game.length;
  const iv = usePen && setInterval(() => {   // review.jsx의 tick과 같은 순서
    const now = performance.now(), rate = first ? (graded - first[1]) / Math.max(500, now - first[0]) : 0;
    pen = revealAdvance(pen, graded, G, rate, Math.min(100, now - last)); last = now;
    if (revealHungry(pen, graded, G) && now - lastHurry >= 100) { lastHurry = now; hurries++; control.hurry(); }
    if (pen.on) hist.push([now, pen.pos]);
  }, 16);
  const r = await Promise.race([
    analyzeGame(game, engine, 20, undefined, movetime, (p, n) => { graded = n; if (!first) first = [performance.now(), n]; if (cancelAfter && n >= cancelAfter) closed = true; }, null, { foreground: true, cancelled: () => closed, control }),
    new Promise((res) => setTimeout(() => { over = true; res("timeout"); }, limit))]);
  const ms = Date.now() - t0;
  if (cancelAfter) { ok(r === null, name + ": 닫은 리뷰가 멈추지 않음"); return null; }
  if (over) { clearInterval(iv); fails.push(name + ": " + limit / 1000 + "초가 지나도 끝나지 않음(채점 " + graded + "/" + G + ")"); return null; }
  const pending = r.moves.filter((x) => x.kind === "pending" || x.acc == null).length;
  ok(r.moves.length === G && !pending, name + ": 채점되지 않은 수 " + (G - r.moves.length + pending) + "개");
  let note = "";
  if (usePen) {
    while (pen.pos < G && Date.now() - t0 < limit + 8000) await new Promise((res) => setTimeout(res, 50));
    clearInterval(iv);
    let worst = 9, where = 0, a = 0;
    for (let b = 0; b < hist.length; b++) { while (hist[b][0] - hist[a][0] > 250) a++; if (a && hist[b][1] < G && hist[a][0] - hist[0][0] > 400) { const v = (hist[b][1] - hist[a][1]) / (hist[b][0] - hist[a][0]) * 1000; if (v < worst) { worst = v; where = hist[b][1]; } } }
    ok(pen.pos >= G, name + ": 펜이 끝까지 가지 못함"); ok(worst > 0.3, name + ": " + where.toFixed(0) + "수째에서 펜이 초당 " + worst.toFixed(2) + "수까지 느려짐(사실상 멈춤)");
    note = ", 펜 최저 초당 " + worst.toFixed(2) + "수, 먼저 달라고 한 횟수 " + hurries;
  }
  console.log("  " + name + ": " + (ms / 1000).toFixed(1) + "초" + note);
  return r;
}
await run("메인 엔진이 답하지 않음", () => "ok", { mainHangs: true });   // 희생 확인 결과는 기억되므로 가장 먼저 돌린다
await Promise.all([
  run("정상", () => "ok"),
  run("워커 하나가 답하지 않음", (id, n) => (id === 0 && n >= 3 ? "hang" : "ok")),
  run("워커 하나가 죽음", (id, n) => (id === 0 && n >= 3 ? "crash" : "ok")),
  run("모든 워커가 죽음", (id, n) => (n >= 3 ? "crash" : "ok")),
  run("리뷰를 닫음", () => "ok", { cancelAfter: 5 }),
]);

// ── ③ 함께 ──
const game2 = "d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Bxc3 bxc3 dxc4 Bxc4 Qc7 Bd3 e5 Qc2 Re8 Nxe5 Nxe5 dxe5 Qxe5 f3 Be6 e4 Rad8 Be2 b6 c4 Nd7 Bb2 Qg5 f4 Qg6 Rf3 f6 Rg3 Qf7 Rd1 Nf8 Rxd8 Rxd8 Qc3 Ng6 f5 Nh4".split(" ").slice(0, 36);
const speed = (id, n) => 400 + ((id * 7 + n * 5) % 6) * 150;
const o = { movetime: 1500, limit: 45000, game: game2 };
const same = (a, b) => a && b && JSON.stringify([a.moves, a.evalCp, a.whiteAcc, a.blackAcc]) === JSON.stringify([b.moves, b.evalCp, b.whiteAcc, b.blackAcc]);
const [plain, ...rest] = await Promise.all([
  run("기준(먼저 내주기 없음)", () => "ok", { game: game2 }),
  run("느린 포지션이 섞임", (id, n) => (n % 6 === 4 ? 6000 : speed(id, n)), { ...o, pen: true }),
  run("도중에 워커 하나가 멈춤", (id, n) => (id === 1 && n >= 4 ? "hang" : speed(id, n)), { ...o, pen: true }),
  run("한동안 모두 느림", (id, n) => (n >= 4 && n <= 6 ? 6000 : speed(id, n)), { ...o, pen: true }),
]);
ok(plain && plain.moves.some((m) => m.alts && m.alts.length), "나쁜 등급의 수에 대안 수(alts)가 저장되지 않음(성장 분석이 쓴다)");
rest.forEach((r, i) => ok(same(plain, r), "먼저 내준 채점이 최종 결과를 바꿈(" + i + ")"));

// ── ④ 화면 ──
const rv = readFileSync(join(ROOT, "src/app/review.jsx"), "utf8");
const at = rv.indexOf("analysisStartedRef.current = true; setErr(false);"), eff = rv.slice(at, rv.indexOf("}, [engine && engine.status", at));
ok(at > 0 && !/return \(\) =>/.test(eff) && /cancelled: closed/.test(eff) && /control: quick \? null : controlRef\.current/.test(eff), "review.jsx: 분석 effect가 엔진 상태가 바뀔 때 진행 중인 결과를 버리면 안 됨(닫을 때만 closedRef로)");
ok(/revealAdvance\(pen, target, N, rate, dt\)/.test(rv) && /revealHungry\(pen, target, N\)/.test(rv) && /hurryRef\.current\.hurry\(\)/.test(rv) && /controlRef=\{controlRef\}/.test(rv) && /curveAt\(progress, wPlies\)/.test(rv), "review.jsx: 펜이 revealPace로 움직이고 여유분이 줄면 분석에 다음 수를 부탁해야 함");

if (fails.length) { console.error("✗ 리뷰 그래프 멈춤 검사 실패 " + fails.length + "건\n  " + [...new Set(fails)].slice(0, 20).join("\n  ")); process.exit(1); }
console.log("✓ 리뷰 대기 화면의 그래프는 느린 포지션, 멈춘 엔진, 죽은 엔진이 있어도 중간에 멈추지 않음");
process.exit(0);
