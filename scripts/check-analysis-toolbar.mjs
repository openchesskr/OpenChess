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
// ③
// (v0.7.5) 내 프로필 카드(MyProfileCard)는 새 프로필 편집 화면으로 대체돼 없어졌다 — 남은 프로필 헤더(/user 페이지의 @아이디 줄)가 같은 말줄임 규칙을 지키는지 본다.
const hdr = social.match(/minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" \}\}>\{pub \|\| pubUsername \? <>@/g) || [];
if (hdr.length < 1) fails.push("/user 페이지 헤더(@아이디)가 말줄임 규칙을 따르지 않음: " + hdr.length);
if (fails.length) { console.error("✖ check-analysis-toolbar 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-analysis-toolbar: 복사·편집·리뷰 순서와 편집 화면 불러오기 통합, 프로필 헤더 줄바꿈 규칙이 유지된다");
