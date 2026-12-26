// (v0.9.0) 데크메이트 엔진 상위 수 검사 — ① 뒤에서 도는 계산의 순서(가짜 엔진), ② 진짜 Stockfish로 포지션이 바뀌는 동안 계속 계산하는지, ③ 그 결과가 카드 확률에 쓰이고 틀린 값은 버려지는지, ④ 교체 5장 고정, ⑤ 화면·서버 연결
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { Chess } from "chess.js";
import { DM_SWAPS, DM_START_TOP, DM_TOP_N, dmFenFor, dmInitState, dmPickLines, dmPlayable, dmRng, dmStep, dmSwapsLeft, dmTopMoves, dmWeights } from "../src/lib/deckmate.js";
import { createDmEngine, dmEngineLegal } from "../src/lib/deckmateEngine.js";

const fails = [], ok = (c, m) => { if (!c) fails.push(m); }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const START = new Chess().fen(), uciOf = (m) => m.from + m.to + (m.promotion || "");
const CHECKED = "4k3/4Q3/8/8/8/8/8/4K3 b - - 0 1";   // 흑이 체크를 당함 — 백 쪽으로 차례만 바꾸면 불법

// ① 가짜 엔진 — 같은 slot의 새 요청은 보던 것을 빈 결과로 끝낸다(useEngine과 같은 약속)
{
  const calls = []; let cur = null;
  const eng = { status: "loading", evaluateMulti(fen, d, n, ms, p, onLines, slot) {
    if (cur) { clearTimeout(cur.t); cur.res([]); }
    calls.push({ fen, n, ms, slot });
    return new Promise((res) => { const lines = new Chess(fen).moves({ verbose: true }).slice(0, n).map((m, i) => ({ uci: uciOf(m), cp: 50 - i })); const me = { res, t: setTimeout(() => { if (cur === me) cur = null; res(lines); }, ms / 30) }; cur = me; });
  } };
  const dm = createDmEngine(() => eng);
  dm.focus([{ fen: START, color: "w" }, { fen: START, color: "b" }]);
  await sleep(30); ok(!calls.length && dm.peek(START, "w") === null, "엔진이 준비되기 전에 계산을 청함");
  eng.status = "ready"; dm.focus([{ fen: START, color: "w" }, { fen: START, color: "b" }]);
  await sleep(120);
  ok(calls[0].fen === START && calls[1].fen === dmFenFor(START, "b") && calls[2].ms > calls[0].ms, "모든 포지션을 먼저 짧게 보고 다시 길게 보는 순서가 아님");
  ok((dm.peek(START, "w") || []).length === DM_TOP_N && (dm.peek(START, "b") || []).length, "계산한 상위 수를 꺼낼 수 없음");
  const e4 = new Chess(); e4.move("e4"); const n0 = calls.length, top = await dm.ready(e4.fen(), "w", 500);
  ok(top && top.length && calls[n0].fen === dmFenFor(e4.fen(), "w"), "급한 포지션을 먼저 보지 않음");
  { const d5 = new Chess(); d5.move("d4"); const pr = dm.ready(d5.fen(), "w", 500); dm.focus([{ fen: START, color: "w" }]); ok(await pr, "수를 내며 선택이 풀리면 기다리던 포지션의 계산이 취소됨"); }
  await sleep(1100); const done = calls.length; await sleep(150); ok(calls.length === done, "다 본 포지션을 끝없이 다시 봄");
  ok(calls.every((c) => dmEngineLegal(c.fen)), "불법 포지션을 엔진에 보냄");
  dm.focus([{ fen: "8/8/8/8/8/8/5k2/4r2K w - - 0 1", color: "b" }]); await sleep(60); ok(calls.every((c) => dmEngineLegal(c.fen)), "체크 중인 포지션의 차례를 그냥 바꿔 엔진에 보냄");
  dm.focus([{ fen: START, color: "w" }, { fen: "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1", color: "w" }]); await sleep(2); dm.stop(); const s = calls.length; await sleep(120);
  ok(calls.length === s && calls[s - 1].ms === 1, "대국이 끝났는데 계산이 멈추지 않음");
  ok(await dm.ready("4k3/8/8/8/8/8/3P4/4K3 w - - 0 1", "w", 40) === null, "결과가 없을 때 기다림이 끝나지 않음");
}

// ② 진짜 Stockfish 18 Lite
{
  const p = spawn(process.execPath, [createRequire(import.meta.url).resolve("stockfish18/package.json").replace("package.json", "bin/stockfish-18-lite-single.js")]);
  let job = null, buf = "", queue = [];
  const send = () => { if (job || !queue.length) return; job = queue.shift(); p.stdin.write(`setoption name MultiPV value ${job.n}\nposition fen ${job.fen}\ngo depth ${job.d} movetime ${job.ms}\n`); };
  p.stdout.on("data", (d) => { buf += d; const ls = buf.split("\n"); buf = ls.pop(); for (const l of ls) { if (!job) continue; const m = l.match(/multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/); if (m) job.lines[m[1] - 1] = { uci: m[4], [m[2]]: +m[3] }; if (l.startsWith("bestmove")) { const j = job; job = null; j.res(j.dead ? [] : j.lines.filter(Boolean)); send(); } } });
  p.stdin.write("uci\n");
  const eng = { status: "ready", evaluateMulti: (fen, d, n, ms) => new Promise((res) => { queue = queue.filter((q) => (q.res([]), false)); if (job) { job.dead = true; p.stdin.write("stop\n"); } queue.push({ fen, d, n, ms, res, lines: [] }); send(); }) };
  const dm = createDmEngine(() => eng);
  let st = dmInitState(dmRng(5)), plies = 0, used = 0;
  for (let i = 0; i < 6; i++) {
    const c = st.fen.split(" ")[1], ways = dmPlayable(new Chess(st.fen), st.piles[c].hand); if (!ways.length) break;
    const pick = ways[i % ways.length], g = new Chess(st.fen); g.move(pick.move);
    const now = await dm.ready(st.fen, c, 8000), next = await dm.ready(g.fen(), c, 8000);
    ok(now && next, "진짜 엔진이 포지션을 계산하지 못함");
    ok(dmTopMoves(st.fen, c, now).map(uciOf).join() === now.join() && dmTopMoves(g.fen(), c, next).length === next.length, "엔진 상위 수가 그대로 쓰이지 않음"); used++;
    const r = dmStep(st, plies, c, "play", pick.cards.map((x) => x.id), dmRng(i), { pick: pick.pick, top: { now, next } }); ok(r.ok, "엔진 결과를 넣으면 수가 안 됨"); if (!r.ok || r.outcome) break; st = r.state; plies++;
  }
  ok(used >= 4, "진짜 엔진 대국이 이어지지 않음");
  const chk = await dm.ready(CHECKED, "w", 8000); ok(chk === null || chk.length, "체크 포지션에서 엔진이 멈춤");
  const after = await dm.ready(START, "w", 8000); ok(after && after.length, "체크 포지션 뒤에 엔진이 이어지지 않음");
  dm.stop(); p.kill();
}

// ③ 확률에 반영 · 틀린 값 거르기
{
  const w = dmWeights(START, "w", 0, ["g1h3", "b1a3"]); ok(w.N > w.Q && w.h > w.e && w.a > w.d && w[3] > w[4], "엔진 상위 수의 글자가 더 잘 나오지 않음");
  const base = dmTopMoves(START, "w").map(uciOf).join();
  for (const bad of [["e2e5"], ["zz"], [null, 3], "e2e4", {}, [], ["e7e5"]]) ok(dmTopMoves(START, "w", bad).map(uciOf).join() === base, "합법이 아닌 상위 수를 받아들임");
  ok(dmTopMoves(START, "w", new Chess().moves({ verbose: true }).map(uciOf)).length === DM_TOP_N, "상위 수를 정해진 개수보다 많이 받음");
  ok(dmPickLines([{ uci: "a", cp: 300 }, { uci: "b", cp: 280 }, { uci: "c", cp: 250 }, { uci: "d", cp: 210 }, { uci: "e", cp: 150 }]).join("") === "abcd", "최선과 1점 넘게 차이 나는 수가 상위 수에 들어옴");
  ok(dmPickLines([{ uci: "a", cp: 30 }, { uci: "b", cp: 20 }, { uci: "a", cp: 10 }]).join("") === "ab", "같은 수가 상위 수에 두 번 들어옴");
  for (const c of ["w", "b"]) ok(dmTopMoves(START, c, DM_START_TOP[c]).length === DM_START_TOP[c].length, "첫 포지션 상위 수 목록 오류");
}

// ④ 교체는 늘 5장씩 3번 — x·+를 낸 뒤에도
{
  const FEN = "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 30", s0 = dmInitState(dmRng(3));
  const st = { ...s0, fen: FEN, piles: { ...s0.piles, w: { ...s0.piles.w, hand: ["e", "x", "d", "5", "K", "Q", "R", "1", "2", "+", "~"].map((ch, i) => ({ id: "t" + i, ch })) } } };
  const r = dmStep(st, 40, "w", "play", ["t0", "t1", "t2", "t3"], dmRng(1)); ok(DM_SWAPS === 15 && r.ok && r.move.san === "exd5" && dmSwapsLeft(r.state, "w") === 15 && !("bonus" in r), "수를 둔 뒤 교체 기회가 3번(5장씩)이 아님");
}

// ⑤ 연결
{
  const f = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8"), ui = f("src/app/deckmate.jsx"), api = f("api/_lib/deckmate.js");
  ok((ui.match(/= useDmEngine\(/g) || []).length === 2 && /eng\.ready\(next/.test(ui), "두 대국 화면이 뒤에서 도는 엔진을 쓰지 않음");
  ok(/uciList\(top && top\.now\)/.test(api) && /color === turn \? top : \{\}/.test(api), "서버가 보낸 사람 것이 아닌 손패에 상위 수를 쓰거나 모양을 거르지 않음");
}
if (fails.length) { console.error("✘ check-deckmate-engine:\n  " + [...new Set(fails)].join("\n  ")); process.exit(1); }
console.log("✔ check-deckmate-engine: 대국 내내 Stockfish 계산(급한 포지션 먼저, 짧게 → 길게, 대국 끝나면 멈춤), 카드 확률 반영, 틀린 상위 수 거르기, 교체 5장 고정");
process.exit(0);
