#!/usr/bin/env node
/** (v0.8.7 퍼즐 개편) 문제 수 판정기(src/app/common.jsx puzzleMoveUniqueness·puzzleMoveIntent·puzzleQuizVerdict) 고정 사례 검사 — prebuild 자동 실행.
 *  "이유 있는 수만 묻는다"(PUZZLE_PLAN_v087.md): ① 2등 수와 차이가 작은 수, ② 약한 사실(되잡기·동가 교환·체크만)뿐인 수는 문제 수가 되지 않는다.
 *  엔진 없이: 유일성은 가짜 후보(평가치)로, 의도는 실제 포지션으로 검사한다.
 */
import { build } from "esbuild";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("../", import.meta.url).pathname;
mkdirSync(join(ROOT, "node_modules/.gr"), { recursive: true });
const dir = mkdtempSync(join(ROOT, "node_modules/.gr/pi-"));
const fails = [];
try {
  const out = join(dir, "common.mjs");
  await build({ entryPoints: [join(ROOT, "src/app/common.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", logLevel: "error",
    loader: { ".jsx": "jsx", ".js": "jsx", ".png": "dataurl", ".json": "json", ".svg": "dataurl" }, external: ["react", "react-dom", "@supabase/*", "chess.js"], define: { "import.meta.env": "{}" } });
  const C = await import(out);
  const { parseFenFull } = await import(join(ROOT, "src/lib/chessRules.js"));
  const ok = (cond, msg) => { if (!cond) fails.push(msg); };
  const cp = (v) => ({ ev: { cp: v } });              // 백 관점 cp
  const mate = (win, plies) => ({ ev: { mate: 1, win, plies } });
  // ① 유일성(백 차례)
  const U = (cands) => C.puzzleMoveUniqueness(cands, true);
  ok(U([cp(40), cp(30)]).unique === false, "유일성: +0.40 vs +0.30(거의 같음)이 유일한 수로 판정됨");
  ok(U([cp(300), cp(-40)]).unique === true, "유일성: +3.00 vs -0.40(뚜렷한 차이)이 유일하지 않다고 판정됨");
  ok(U([cp(900), cp(700)]).unique === false, "유일성: 이미 크게 이긴 포지션의 +9 vs +7(승률 차이 작음)이 유일한 수로 판정됨");
  ok(U([cp(50)]).reason === "forced" && U([cp(50)]).unique === false, "유일성: 둘 수 있는 수가 하나뿐인데 문제 수로 판정됨");
  ok(U([mate("w", 3), cp(150)]).unique === true, "유일성: 메이트 vs 메이트 아님이 유일하지 않다고 판정됨");
  ok(U([mate("w", 3), cp(600)]).unique === true, "유일성: 유일한 메이트 수 vs 크게 이기기만 하는 수(+6)가 유일하지 않다고 판정됨(승률 차이만 봄)");
  ok(U([mate("w", 3), mate("w", 5)]).unique === false, "유일성: 메이트가 여러 개(비슷한 길이)인데 유일한 수로 판정됨");
  ok(U([mate("w", 1), mate("w", 9)]).unique === true, "유일성: 가장 빠른 메이트가 한참 빠른데 유일하지 않다고 판정됨");
  ok(C.puzzleMoveUniqueness([cp(-300), cp(40)], false).unique === true, "유일성: 흑 차례 관점 변환이 틀림(흑 -3.00 vs 백 +0.40)");
  // ② 의도(실제 포지션)
  const I = (fen, san) => C.puzzleMoveIntent([], san, parseFenFull(fen));
  const fork = I("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "Nc7+");
  ok(fork.strong.some((k) => k.startsWith("tactic:fork")), "의도: 나이트 포크(Nc7+)를 강한 사실로 못 잡음: " + JSON.stringify(fork));
  const quiet = I("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "a3");
  ok(quiet.strong.length === 0, "의도: 아무 이유 없는 수(1.a3)에 강한 사실이 붙음: " + JSON.stringify(quiet));
  const mateIt = I("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "Ra8#");
  ok(mateIt.strong.includes("mate"), "의도: 체크메이트를 강한 사실로 못 잡음");
  const freeQ = I("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1", "Rxd5");
  ok(freeQ.strong.some((k) => k.startsWith("captureWin")), "의도: 공짜 퀸 잡기를 강한 사실로 못 잡음: " + JSON.stringify(freeQ));
  // ③ 종합: 강한 사실이 있어도 유일하지 않으면 문제 수가 아니다
  const v = C.puzzleQuizVerdict([{ san: "Nc7+", ...cp(400) }, { san: "Nf6+", ...cp(390) }], [], "Nc7+", parseFenFull("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1"));
  ok(v.q === false, "종합: 대안 수와 차이가 없는데 문제 수로 판정됨");
  const v2 = C.puzzleQuizVerdict([{ san: "Nc7+", ...cp(500) }, { san: "Nf6+", ...cp(0) }], [], "Nc7+", parseFenFull("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1"));
  ok(v2.q === true, "종합: 유일하고 이유(포크) 있는 수가 문제 수가 아님");
  // ④ (2026-12-21 사용자 결정) 메이트가 여러 개면 메이트 잇는 수 모두 정답, 희생 테마 첫 수는 유일성 예외(의도는 필요)
  const mfen = parseFenFull("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1");
  const vm = C.puzzleQuizVerdict([{ san: "Ra7", ...mate("w", 3) }, { san: "Rb8+", ...mate("w", 3) }, { san: "Kf2", ...cp(300) }], [], "Ra7", mfen);
  ok(vm.rule === "anyMate" && vm.accept.length === 2 && vm.accept.includes("Rb8+"), "메이트 여러 개: 메이트 잇는 수를 모두 정답으로 받지 않음: " + JSON.stringify(vm));
  const nfen = parseFenFull("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1");
  const vt = C.puzzleQuizVerdict([{ san: "Nc7+", ...cp(400) }, { san: "Nf6+", ...cp(390) }], [], "Nc7+", nfen, { themeFirst: true });
  ok(vt.q === true && vt.rule === "themeFirst", "희생 테마 첫 수가 유일성 예외로 문제 수가 되지 않음");
  ok(JSON.stringify(vt.alts) === '["Nf6+"]', "희생 테마 첫 수: 비슷한 대안 수(alts)를 기록하지 않음: " + JSON.stringify(vt.alts));
  const vq = C.puzzleQuizVerdict([{ san: "a3", ...cp(30) }, { san: "a4", ...cp(25) }], [], "a3", parseFenFull("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"), { themeFirst: true });
  ok(vq.q === false, "테마 첫 수 예외라도 의도 없는 수(1.a3)가 문제 수로 판정됨");
  // ⑤ (2단계) 트리 정리 puzzleQuizPrune — 표준 시작 포지션에서 실제 수로 만든 가짜 트리(엔진 없이)
  const U_ = (san, q, ...replies) => ({ san, pass: true, ...(q ? { q: 1 } : {}), children: replies });
  const R_ = (san, ...users) => ({ san, pass: true, children: users });
  const P = (kids, extra = {}) => C.puzzleQuizPrune(kids, { preSans: [], fenRoot: null, userColor: "w", ...extra });
  const leaves = (ns) => { let c = 0; (function w(a) { for (const n of a) { if (!(n.children || []).length) c++; else w(n.children); } })(ns); return c; };
  // 같은 정답(Nf3)으로 이어지는 응수 c5는 가지가 되지 않고, 다른 정답(d4)으로 이어지는 e6은 가지가 된다
  const t1 = P([U_("e4", 1, R_("e5", U_("Nf3", 1)), R_("c5", U_("Nf3", 1)), R_("e6", U_("d4", 1)))]);
  ok(JSON.stringify(t1[0].children.map((r) => r.san)) === '["e5","e6"]', "정리: 같은 정답으로 이어지는 응수가 가지로 남음: " + JSON.stringify(t1[0].children.map((r) => r.san)));
  // 문제 수가 없는 라인은 버린다(e4도 진행 수 → e5 라인에는 문제 수 없음)
  const t2 = P([U_("e4", 0, R_("e5", U_("Nf3", 0)), R_("c5", U_("d4", 1)))]);
  ok(t2.length === 1 && t2[0].children.length === 1 && t2[0].children[0].san === "c5", "정리: 문제 수 없는 라인이 남음: " + JSON.stringify(t2));
  // 마지막 문제 수 뒤 정리된 포지션이면 거기서 끝낸다
  const t3 = P([U_("e4", 1, R_("e5", U_("Nf3", 0, R_("Nc6", U_("Bb5", 0)))))]);
  ok(t3.length === 1 && t3[0].children.length === 0, "정리: 마지막 문제 수 뒤의 진행 수가 그대로 남음: " + JSON.stringify(t3));
  // 메이트 퍼즐(keepTail)은 끝까지 남긴다
  const t3m = P([U_("e4", 1, R_("e5", U_("Nf3", 0, R_("Nc6", U_("Bb5", 0)))))], { keepTail: true });
  ok(t3m[0].children.length === 1 && t3m[0].children[0].children[0].children.length === 1, "정리: 메이트 퍼즐의 끝 수순이 잘림");
  // 문제 수가 하나도 없으면 퍼즐 불성립
  ok(P([U_("e4", 0, R_("e5", U_("Nf3", 0)))]).length === 0, "정리: 문제 수 없는 트리가 남음");
  // 가지점 2곳·라인 4개 상한
  const t4 = P([U_("e4", 1,
    R_("e5", U_("Nf3", 1, R_("Nc6", U_("Bb5", 1, R_("a6", U_("Ba4", 1)), R_("Nf6", U_("O-O", 1)))), R_("d6", U_("d4", 1)))),
    R_("c5", U_("c3", 1, R_("d5", U_("exd5", 1)), R_("Nf6", U_("e5", 1)))))]);
  let pts = 0, maxR = 0; (function w(ns) { for (const n of ns) { const r = n.children || []; maxR = Math.max(maxR, r.length); if (r.length > 1) pts++; for (const x of r) w(x.children || []); } })(t4);
  ok(pts <= 2 && maxR <= 2 && leaves(t4) <= 4, `정리: 상한 위반(가지점 ${pts}, 최대 갈래 ${maxR}, 라인 ${leaves(t4)})`);
  ok(C.puzzleQuizCount({ children: t1 }) === 3, "문제 수 세기가 틀림");
  // (4단계) 만들기 화면 자동 정리: 정리 + 새 리프에 태그, 리프가 아니게 된 노드의 태그는 뗌, 기존 태그 유지
  const tt = { children: [U_("e4", 1, R_("e5", U_("Nf3", 0, R_("Nc6", { ...U_("Bb5", 0), tag: "L1" }))), R_("c5", { ...U_("d4", 0), tag: "L2" }))] };
  const td = C.puzzleTidyTree(tt, { preSans: [], fenRoot: null }, 2);
  ok(td && td.tree.children.length === 1 && td.tree.children[0].children.length === 0 && td.tree.children[0].tag === "L3" && td.seq === 3, "자동 정리: 문제 수 없는 라인을 버리고 새 리프에 태그를 이어 붙이지 않음: " + JSON.stringify(td));
  ok(C.puzzleTidyTree({ children: [U_("e4", 0, R_("e5", U_("Nf3", 0)))] }, {}, 0) === null, "자동 정리: 문제 수 없는 트리에서 null을 돌려주지 않음");
} catch (e) { fails.push("판정기 실행 실패: " + (e && e.stack || e)); }
finally { rmSync(dir, { recursive: true, force: true }); }
if (fails.length) { console.error("✘ check-puzzle-intent 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-puzzle-intent: 문제 수 판정(유일성 승률 차이·메이트, 강한/약한 사실, 종합) ·트리 정리(같은 정답 응수 합침·문제 수 없는 라인 버림·끝 정리·상한) 고정 사례 통과");
