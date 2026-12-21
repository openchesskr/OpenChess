#!/usr/bin/env node
/** (v0.8.7 퍼즐 개편 3단계) 풀이 화면의 문제 수 / 진행 수 규칙(src/lib/puzzleQuiz.js)과 화면 연결(src/app/puzzle.jsx)을 검사한다 — prebuild 자동 실행.
 *  ① 진행 수는 자동으로 두어지고 문제 수에서만 멈춘다(옛 퍼즐은 전부 문제). ② 메이트를 잇는 다른 수는 정답 인정(accept),
 *  희생 테마 첫 수의 비슷한 대안(alts)은 오답으로 치지 않는다. ③ "문제 n / m"은 문제 수만 센다. ④ "왜 이 수인가" 문장·의도 힌트.
 */
import { build } from "esbuild";
import { mkdtempSync, rmSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("../", import.meta.url).pathname;
mkdirSync(join(ROOT, "node_modules/.gr"), { recursive: true });
const dir = mkdtempSync(join(ROOT, "node_modules/.gr/ps-"));
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };
try {
  const out = join(dir, "pq.mjs");
  await build({ entryPoints: [join(ROOT, "src/lib/puzzleQuiz.js")], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "error",
    loader: { ".js": "jsx", ".json": "json" }, define: { "import.meta.env": "{}" } });
  const Q = await import(out);
  const U = (san, q, ...r) => ({ san, pass: true, ...(q ? { q: 1 } : {}), children: r });
  const R = (san, ...u) => ({ san, pass: true, children: u });
  const tree = { children: [U("e4", 1, R("e5", U("Nf3", 0, R("Nc6", U("Bb5", 1)))))] };
  const legacy = { children: [U("e4", 0, R("e5", U("Nf3", 0)))] };
  ok(Q.treeHasQuiz(tree) === true && Q.treeHasQuiz(legacy) === false, "treeHasQuiz: 문제 표시 유무를 잘못 판단");
  // ① 자동 진행
  const nf3 = tree.children[0].children[0].children;
  ok(Q.autoMoveAt(nf3, true, "Nf3") === nf3[0], "autoMoveAt: 진행 수(Nf3)를 자동으로 두지 않음");
  ok(Q.autoMoveAt(tree.children, true, "e4") === null, "autoMoveAt: 문제 수(e4)를 자동으로 둠");
  ok(Q.autoMoveAt(legacy.children[0].children[0].children, false, "Nf3") === null, "autoMoveAt: 옛 퍼즐(문제 표시 없음)에서 수를 자동으로 둠");
  ok(Q.autoMoveAt([U("a3", 0), U("Nf3", 1)], true, "a3") === null, "autoMoveAt: 문제 수가 섞인 갈래를 자동으로 둠");
  // ② 정답 인정·대안 수
  const mateNode = { san: "Qh7#", pass: true, q: 1, accept: ["Qh7#", "Qg8#"], children: [] };
  const sacNode = { san: "Nxf7", pass: true, q: 1, alts: ["d4"], children: [] };
  ok((Q.matchUserMove([mateNode], "Qh7#") || {}).how === "exact", "matchUserMove: 트리의 수를 exact로 못 찾음");
  const acc = Q.matchUserMove([mateNode], "Qg8#");
  ok(acc && acc.how === "accept" && acc.node === mateNode, "matchUserMove: 메이트를 잇는 다른 수를 정답으로 인정하지 않음");
  ok((Q.matchUserMove([sacNode], "d4") || {}).how === "alt", "matchUserMove: 희생 테마 첫 수의 대안을 alt로 구분하지 않음");
  ok(Q.matchUserMove([sacNode], "h3") === null, "matchUserMove: 틀린 수를 정답·대안으로 처리함");
  ok(Q.matchUserMove([{ san: "Nxf7", pass: false, children: [] }], "Nxf7") === null, "matchUserMove: 통과 불가(pass:false) 수를 정답으로 처리함");
  // ③ 문제 n / m
  const line = ["e4", "e5", "Nf3", "Nc6", "Bb5"];
  const p0 = Q.quizProgress(tree, line, 0, true), p2 = Q.quizProgress(tree, line, 2, true), p4 = Q.quizProgress(tree, line, 4, true);
  ok(p0.idx === 1 && p0.total === 2, "quizProgress: 처음에 문제 1 / 2가 아님: " + JSON.stringify(p0));
  ok(p2.idx === 2 && p4.idx === 2 && p4.total === 2, "quizProgress: 진행 수(Nf3)를 문제로 셈: " + JSON.stringify([p2, p4]));
  ok(Q.quizProgress(tree, line, 0, false).total === 3, "quizProgress: 옛 퍼즐 방식(전부 문제)으로 세지 않음");
  // ④ 왜 이 수인가·힌트
  const w = Q.whyLines({ why: ["tactic:fork", "captureWin:Q", "zzz"], note: "제작자 설명" });
  ok(w.length === 3 && w[0] === "제작자 설명" && w.every((x) => x && !/undefined|null/.test(x)), "whyLines: 제작자 설명 우선·사실 문장 변환이 틀림: " + JSON.stringify(w));
  for (const k of ["mate", "forcedMate", "removeDefender", "sacrifice", "evasion", "threat:R", "defend:N", "tactic:skewer", "tactic:pinAbs", "tactic:discoveredAttack", "tactic:discoveredCheck", "tactic:doubleCheck", "tactic:backRank", "tactic:mateThreat", "tactic:promotion"])
    ok(!!Q.whyText(k), "whyText: 강한 사실 키 문장 없음: " + k);
  ok(!!Q.whyHint({ why: ["forcedMate"] }) && Q.whyHint({ why: [] }) === null, "whyHint: 의도 힌트가 틀림");
  // 화면 연결(소스)
  const src = readFileSync(join(ROOT, "src/app/puzzle.jsx"), "utf8");
  ok(/const autoNext = !done && isUserPly && !wrong && !intro && allLines\.length > 0 \? autoMoveAt\(/.test(src), "puzzle.jsx: 자동 진행 후보에 reply 조건이 들어가면 애니메이션 중에 effect가 취소됨(또는 연결 없음)");
  ok(/const userToMove = [^;]*!autoNext/.test(src), "puzzle.jsx: 진행 수가 자동으로 두어지는 동안 사용자 입력이 막히지 않음");
  ok(/const m = matchUserMove\(curNode\.children, san\)/.test(src), "puzzle.jsx: 사용자 수 판정이 matchUserMove를 쓰지 않음");
  ok(/liveOn && engine && !wrong\.good/.test(src), "puzzle.jsx: 대안 수(good)에도 응징 응수를 보여 줌");
  ok(/if \(onPuzzleRatingEvent && avgRating\) onPuzzleRatingEvent\("loss"/.test(src.slice(src.indexOf("setMissCount((c) => c + 1)"))), "puzzle.jsx: 오답 레이팅 반영이 진짜 오답 분기에만 있지 않음");
  ok(/<PuzzleQuizStrip /.test(src), "puzzle.jsx: 문제 진행 줄(왜 이 수인가) 없음");
} catch (e) { fails.push("실행 실패: " + (e && e.stack || e)); }
finally { rmSync(dir, { recursive: true, force: true }); }
if (fails.length) { console.error("✘ check-puzzle-solve 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-puzzle-solve: 진행 수 자동 진행, 메이트 정답 인정, 희생 대안 안내, 문제 n / m, 왜 이 수인가 연결");
