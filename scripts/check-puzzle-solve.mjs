#!/usr/bin/env node
/** (v0.8.7 퍼즐 개편 3단계) 풀이 화면의 문제 수 / 진행 수 규칙(src/lib/puzzleQuiz.js)과 화면 연결(src/app/puzzle.jsx)을 검사한다 — prebuild 자동 실행.
 *  ① 진행 수는 자동으로 두어지고 문제 수에서만 멈춘다(옛 퍼즐은 전부 문제). ② 메이트를 잇는 다른 수는 정답 인정(accept),
 *  희생 테마 첫 수의 비슷한 대안(alts)은 오답으로 치지 않는다. ③ "문제 n / m"은 문제 수만 센다. ④ "왜 이 수인가" 문장·의도 힌트.
 *  ⑤ (4단계) 만들기 화면: 설명으로 문제 수 올리기(유일성 통과한 수만)·내리기, 트리 통계, 공개 조건(문제 수 2개 이상), 마법사 연결.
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
  // ⑤ (4단계) 만들기 화면: 설명으로 문제 수 올리기·내리기, 트리 통계, 공개 조건
  const mk = () => ({ children: [{ san: "e4", pass: true, q: 1, qv: 1, uq: 1, rule: "unique", why: ["tactic:fork"], children: [{ san: "e5", pass: true, children: [
    { san: "Nf3", pass: true, qv: 1, uq: 1, children: [{ san: "Nc6", pass: true, children: [{ san: "Bb5", pass: true, qv: 1, children: [] }] }] }] }] }] });
  const base = mk();
  const n1 = Q.setQuizNote(base, ["e4", "e5", "Nf3"], "  중앙을 지키며 전개  ");
  const nf = n1.children[0].children[0].children[0];
  ok(nf.q === 1 && nf.rule === "note" && nf.note === "중앙을 지키며 전개", "setQuizNote: 유일성을 통과한 진행 수가 설명으로 문제 수가 되지 않음: " + JSON.stringify(nf));
  ok(!base.children[0].children[0].children[0].q, "setQuizNote: 원래 트리를 바꿈(복사해야 함)");
  const n2 = Q.setQuizNote(n1, ["e4", "e5", "Nf3"], "");
  ok(!n2.children[0].children[0].children[0].q && !n2.children[0].children[0].children[0].note, "setQuizNote: 설명을 지워도 설명으로 올린 문제 수가 그대로");
  const bb = Q.setQuizNote(base, ["e4", "e5", "Nf3", "Nc6", "Bb5"], "아무 설명");
  ok(!bb.children[0].children[0].children[0].children[0].children[0].q, "setQuizNote: 유일성을 통과하지 못한 수(정답 여럿)를 설명만으로 문제 수로 올림");
  ok("x".repeat(500).length > Q.NOTE_MAX && Q.setQuizNote(base, ["e4"], "x".repeat(500)).children[0].note.length === Q.NOTE_MAX, "setQuizNote: 설명 길이 한도(NOTE_MAX)를 넘김");
  const off = Q.setQuizOn(base, ["e4"], false);
  ok(!off.children[0].q && off.children[0].qOff === 1, "setQuizOn(false): 문제 수를 진행 수로 내리지 않음");
  const on = Q.setQuizOn(off, ["e4"], true);
  ok(on.children[0].q === 1 && !on.children[0].qOff, "setQuizOn(true): 내린 수를 다시 문제 수로 올리지 못함");
  ok(Q.setQuizOn(base, ["e4", "e5", "Nf3", "Nc6", "Bb5"], true) === null, "setQuizOn: 유일성 미통과 수를 문제 수로 올림");
  const st = Q.quizTreeStats(base);
  ok(st.quiz === 1 && st.lines === 1 && st.noQuizLines === 0 && st.unjudged === 0, "quizTreeStats: 통계가 틀림: " + JSON.stringify(st));
  ok(Q.quizTreeStats({ children: [{ san: "a3", pass: true, children: [] }] }).noQuizLines === 1, "quizTreeStats: 문제 수 없는 라인을 못 셈");
  ok(!!Q.quizPublishBlock(st) && Q.quizPublishBlock({ ...st, quiz: 2 }) === null && !!Q.quizPublishBlock({ ...st, quiz: 3, unjudged: 1 }), "quizPublishBlock: 문제 수 2개 미만·판정 대기 막기가 틀림");
  for (const nd of [{ q: 1, rule: "note" }, { q: 1, rule: "anyMate" }, { q: 1, rule: "themeFirst" }, { q: 1 }, { qv: 1, qOff: 1 }, { qv: 1, uq: 1 }, { qv: 1 }, {}])
    ok(!!Q.quizStatusText(nd), "quizStatusText: 상태 문장 없음: " + JSON.stringify(nd));
  // 화면 연결(소스)
  const src = readFileSync(join(ROOT, "src/app/puzzle.jsx"), "utf8");
  ok(/const autoNext = !done && isUserPly && !wrong && !intro && allLines\.length > 0 \? autoMoveAt\(/.test(src), "puzzle.jsx: 자동 진행 후보에 reply 조건이 들어가면 애니메이션 중에 effect가 취소됨(또는 연결 없음)");
  ok(/const userToMove = [^;]*!autoNext/.test(src), "puzzle.jsx: 진행 수가 자동으로 두어지는 동안 사용자 입력이 막히지 않음");
  ok(/const m = matchUserMove\(curNode\.children, san\)/.test(src), "puzzle.jsx: 사용자 수 판정이 matchUserMove를 쓰지 않음");
  ok(/liveOn && engine && !wrong\.good/.test(src), "puzzle.jsx: 대안 수(good)에도 응징 응수를 보여 줌");
  ok(/if \(onPuzzleRatingEvent && avgRating\) onPuzzleRatingEvent\("loss"/.test(src.slice(src.indexOf("setMissCount((c) => c + 1)"))), "puzzle.jsx: 오답 레이팅 반영이 진짜 오답 분기에만 있지 않음");
  ok(/<PuzzleQuizStrip /.test(src), "puzzle.jsx: 문제 진행 줄(왜 이 수인가) 없음");
  ok(/onQuizEdit=\{wizQuizEdit\}/.test(src), "puzzle.jsx: 마법사 모식도에 문제 설정(onQuizEdit) 연결 없음");
  ok(/puzzleJudgeTree\(engine, g\.tree, wizSetup, wizFen/.test(src), "puzzle.jsx: 마법사에서 손으로 넣은 수를 판정하지 않음(puzzleJudgeTree)");
  ok(/!pcJudging && !wizQuizBlock\)/.test(src), "puzzle.jsx: 판정 중이거나 문제 수 2개 미만인데 만들기가 눌림");
  ok(/puzzleTidyTree\(pcGen\.tree/.test(src), "puzzle.jsx: 저장 전 자동 정리(puzzleTidyTree) 연결 없음");
} catch (e) { fails.push("실행 실패: " + (e && e.stack || e)); }
finally { rmSync(dir, { recursive: true, force: true }); }
if (fails.length) { console.error("✘ check-puzzle-solve 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-puzzle-solve: 진행 수 자동 진행, 메이트 정답 인정, 희생 대안 안내, 문제 n / m, 왜 이 수인가 연결, 만들기 화면 문제 설정·판정·공개 조건");
