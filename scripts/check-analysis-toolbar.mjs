#!/usr/bin/env node
/** (v0.6.4) 분석 탭 보드 위 버튼 줄과 보드 편집 화면, 프로필 카드 헤더의 레이아웃 규칙.
 *  ① 버튼 줄 순서는 복사 → 편집(펜 아이콘 + "편집" 글자) → 리뷰, 오른쪽 정렬. 예전의 FEN/PGN 붙여넣기 버튼은 없다(보드 편집 화면의 "불러오기"로 통합).
 *  ② 보드 편집 화면이 FEN은 편집 보드로, PGN은 분석 탭 기보로 불러온다(loadImport → pushSnap / onLoadPgn).
 *  ③ 프로필 카드 헤더(@아이디 + 프로필 편집 + 통계 토글)는 좁은 화면에서 겹치지 않게 줄바꿈·말줄임 규칙을 지킨다(BUG-067). */
import { readFileSync } from "node:fs";
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fails = [];
const learn = rd("src/app/analysis.jsx"), social = rd("src/app/social.jsx");
// ①
const iCopy = learn.indexOf("<NotationTools sans={sans}"), iEdit = learn.indexOf('title={t("보드 편집")} aria-label={t("보드 편집")}'), iRev = learn.indexOf("<BestMoveJumpButton title={t(\"기보 분석(리뷰)\")}");
if (!(iCopy > 0 && iEdit > iCopy && iRev > iEdit)) fails.push("분석 탭 버튼 순서가 복사 → 편집 → 리뷰가 아님");
if (!/<Pencil size=\{13\} \/>\{t\("편집"\)\}/.test(learn)) fails.push("편집 버튼이 펜 아이콘 + \"편집\" 글자가 아님");
if (/ClipboardPaste size=\{13\} \/><\/button>/.test(learn) || /title=\{t\("FEN\/PGN 붙여넣기"\)\}/.test(learn)) fails.push("분석 탭 상단에 붙여넣기 버튼이 남아 있음(보드 편집 화면으로 통합했음)");
if (/NotationTools sans=\{sans\}[^>]*onLoad/.test(learn)) fails.push("NotationTools가 다시 붙여넣기 기능(onLoadPgn/onLoadFen)을 받음");
// ②
const ed = learn.slice(learn.indexOf("function BoardEditorModal("));
if (!/const loadImport = /.test(ed) || !/pushSnap\(\{ board: p\.board, turn: p\.turn, rights: p\.rights, ep: p\.ep \|\| null \}\); setImportErr\(""\)/.test(ed) || !/onLoadPgn\(moves\)/.test(ed)) fails.push("보드 편집 화면에 FEN/PGN 불러오기(loadImport)가 없음");
if (!/onLoadPgn=\{\(moves\) => \{ onLoadPgn\(moves\); setEditorOpen\(false\); \}\}/.test(learn)) fails.push("편집 화면의 PGN 불러오기가 분석 탭 기보로 연결되지 않음");
// ②-2 (v0.8.8, 사용자 요청) 편집 도구 7개는 글자 없는 같은 크기의 정사각형 버튼, 기물 상자는 카드 없이 그 바로 아래
{ const row = (ed.match(/const toolRow = \([\s\S]*?\n  \);/) || [""])[0];
  if ((row.match(/\{toolBtn\(t\(/g) || []).length !== 7 || /<button/.test(row)) fails.push("보드 편집 도구 줄이 toolBtn 7개로만 이루어지지 않음");
  if (!/width: toolSq, height: toolSq/.test(ed) || !/title=\{label\} aria-label=\{label\}/.test(ed)) fails.push("보드 편집 도구 버튼이 정사각형이 아니거나 이름(title·aria-label)이 없음");
  if (!/\{boardEl\}\{toolRow\}\{paletteEl\}/.test(ed) || /const paletteCard/.test(ed)) fails.push("기물 상자가 도구 줄 바로 아래에 있지 않거나 바깥 카드로 감싸짐"); }
// ②-3 (v0.9.5, 사용자 요청) 유효하지 않은 포지션은 저장하지 못한다. 실제 대국에서 나온 포지션은 하나도 막지 않는다.
{
  if (!/const handleDone = \(\) => \{ if \(blockReason\) return;/.test(ed) || !/onClick=\{handleDone\} disabled=\{!!blockReason\}/.test(ed) || !/const blockReason = fenErr \|\| problem;/.test(ed)) fails.push("보드 편집 완료 버튼이 유효하지 않은 포지션을 막지 않음");
  const { positionProblem, cleanEp } = await import("../src/lib/positionCheck.js"), R = await import("../src/lib/chessRules.js"), { Chess } = await import("chess.js");
  const why = (fen) => { const p = R.parseFenFull(fen); return positionProblem(p.board, p.turn); };
  for (const [fen, word] of [["8/8/8/8/8/8/8/8 w - - 0 1", "백 킹"], ["4k3/8/8/8/8/8/8/3KK3 w - - 0 1", "백 킹"], ["8/8/8/8/8/8/8/4K3 w - - 0 1", "흑 킹"], ["3kk3/8/8/8/8/8/8/4K3 w - - 0 1", "흑 킹"],
    ["P3k3/8/8/8/8/8/8/4K3 w - - 0 1", "랭크"], ["4k3/8/8/8/8/8/8/p3K3 w - - 0 1", "랭크"], ["4k3/8/8/8/8/P7/PPPPPPPP/4K3 w - - 0 1", "8개"], ["4k3/8/8/NN6/NNNNNNN1/QQQQQQQQ/8/4K3 w - - 0 1", "16개"],
    ["4k3/8/8/8/8/Q7/PPPPPPPP/3QK3 w - - 0 1", "승격"], ["8/8/8/3kK3/8/8/8/8 w - - 0 1", "붙어"], ["4k3/8/8/8/8/8/4R3/4K3 w - - 0 1", "차례"], ["4k3/4r3/8/8/8/8/8/4K3 b - - 0 1", "차례"],
    ["4r1k1/8/8/8/7b/3n4/8/4K3 w - - 0 1", "셋"]]) if (!String(why(fen)).includes(word)) fails.push("막아야 할 포지션(" + word + "): " + fen + " → " + why(fen));
  for (const fen of ["4k3/8/8/8/8/8/4R3/4K3 b - - 0 1", "4r1k1/8/8/8/8/3n4/8/4K3 w - - 0 1", "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3", "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", "6k1/8/8/8/NNNNNNNN/NN6/8/6K1 w - - 0 1", "4k3/8/8/8/8/8/8/4K3 w - - 0 1"])
    if (why(fen)) fails.push("막으면 안 되는 포지션: " + fen + " → " + why(fen));
  let seed = 7, seen = 0; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let g = 0; g < 40; g++) { const c = new Chess(); for (let i = 0; i < 160 && !c.isGameOver(); i++) { const m = c.moves(); c.move(m[rnd(m.length)]); const f = c.fen(), p = R.parseFenFull(f); seen++;
    if (positionProblem(p.board, p.turn)) { fails.push("실제로 둔 포지션을 막음: " + f); g = 99; break; }
    if (p.ep && !cleanEp(p.board, p.turn, p.ep)) { fails.push("올바른 앙파상을 지움: " + f); g = 99; break; } } }
  const sp = R.parseFenFull(R.STANDARD_START_FEN); if (cleanEp(sp.board, "w", [2, 4]) || cleanEp(sp.board, "b", [5, 4])) fails.push("맞지 않는 앙파상이 남음");
  if (seen < 3000) fails.push("무작위 대국 포지션이 너무 적음: " + seen);
}
// ③
// (v0.7.5) 내 프로필 카드(MyProfileCard)는 새 프로필 편집 화면으로 대체돼 없어졌다 — 남은 프로필 헤더(/user 페이지의 @아이디 줄)가 같은 말줄임 규칙을 지키는지 본다.
const hdr = social.match(/minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" \}\}>\{pub \|\| pubUsername \? <>@/g) || [];
if (hdr.length < 1) fails.push("/user 페이지 헤더(@아이디)가 말줄임 규칙을 따르지 않음: " + hdr.length);
if (fails.length) { console.error("✖ check-analysis-toolbar 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-analysis-toolbar: 복사·편집·리뷰 순서와 편집 화면 불러오기 통합, 프로필 헤더 줄바꿈 규칙이 유지된다");
