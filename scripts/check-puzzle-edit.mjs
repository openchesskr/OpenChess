#!/usr/bin/env node
/** (v0.8.7) 퍼즐 라인 편집 구조 검사 — prebuild에서 자동 실행.
 *  ⑤ BUG-267 재발 방지: 화면 라인과 서버 라인 수가 같은 트리(재조정 > qtree > tree)를 보고, 풀이 화면은 서버 본문을 받아 쓴다.
 *  ④ BUG-266 재발 방지: 생성자 편집 저장은 서버 검증 경로(creator_save)만 — 브라우저 직접 RPC 금지, 검증 RPC는 service_role 전용.
 *  ① BUG-265 재발 방지: FEN 포지션 퍼즐의 라인 편집은 그 FEN 기준으로 수를 검사·제안해야 한다.
 *     extendPuzzleLeaf는 fenRoot를 받아 boardOfRoot로 보드를 만들고(boardFromSans 금지), puzzle.jsx의 모든 puzzleCandidatesAt 호출은 fenRoot를 넘긴다.
 *  ② 퍼즐 마법사 3단계(라인 편집, 사용자 요청): 초안 트리를 서버 저장 없이 편집 — 편집 켜짐, 자동 이어 가기·되돌리기·처음 생성 상태로 연결,
 *     체크메이트 유형은 모든 라인이 체크메이트로 끝나야 만들기 가능, 자동 이어 가기는 내 수를 한 갈래로(firstBranches: 1).
 */
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../src/app/puzzle.jsx", import.meta.url), "utf8");
const common = readFileSync(new URL("../src/app/common.jsx", import.meta.url), "utf8");
const fails = [];
const fnBody = (name) => { const i = src.indexOf("function " + name + "("); if (i < 0) return ""; const j = src.indexOf("\n}\n", i); return src.slice(i, j); };
// ①
const ext = fnBody("extendPuzzleLeaf");
if (!ext) fails.push("extendPuzzleLeaf를 찾지 못함");
else {
  if (!/function extendPuzzleLeaf\([^)]*fenRoot/.test(ext)) fails.push("extendPuzzleLeaf가 fenRoot를 받지 않음(BUG-265: FEN 퍼즐 수 추가가 표준 시작 포지션 기준으로 검사됨)");
  if (/boardFromSans\(/.test(ext)) fails.push("extendPuzzleLeaf가 boardFromSans(표준 시작 포지션)를 씀 — boardOfRoot(fenRoot, ...)로(BUG-265)");
  if (!/boardOfRoot\(fenRoot,/.test(ext)) fails.push("extendPuzzleLeaf가 boardOfRoot(fenRoot, ...)로 보드를 만들지 않음(BUG-265)");
}
for (const m of src.matchAll(/= extendPuzzleLeaf\([^\n;]*|wizApply\(extendPuzzleLeaf\([^\n;]*/g)) {
  if (!/fenRoot\)|wizFen\)/.test(m[0])) fails.push("extendPuzzleLeaf 호출이 fenRoot를 넘기지 않음(BUG-265): " + m[0]);
}
for (const m of src.matchAll(/puzzleCandidatesAt\(engine,[^;]*?\)/g)) {
  if (!/fenRoot|wizFen/.test(m[0])) fails.push("puzzleCandidatesAt 호출이 fenRoot를 넘기지 않음(BUG-265): " + m[0]);
}
// ②
const wizBlock = src.slice(src.indexOf("3. 퍼즐 라인 편집"), src.indexOf("4. 공개 설정"));
if (!wizBlock) fails.push("마법사 3단계(라인 편집) 블록을 찾지 못함");
else {
  if (/canEdit=\{false\}/.test(wizBlock)) fails.push("마법사 3단계 라인 편집이 꺼져 있음(canEdit={false})");
  for (const k of ["onAddMove={wizAddMove}", "onDeleteMove={wizDeleteMove}", "onCutSubtree={wizCut}", "onAddSibling={wizAddSibling}", "onAutoExtend={wizAutoExtend}", "onClick={wizUndo}", "onClick={wizReset}"])
    if (!wizBlock.includes(k)) fails.push("마법사 3단계에 " + k + " 연결이 없음");
}
if (!/const wizMateBroken = /.test(src) || !/const pcCanSubmit = [^;]*!wizMateBroken/.test(src)) fails.push("체크메이트 유형 편집 뒤 라인이 체크메이트로 끝나는지 확인(wizMateBroken)이 만들기 버튼 조건에 없음");
if (!/firstBranches: 1/.test(fnBody("PuzzleTab") || src)) fails.push("자동 이어 가기가 내 수를 한 갈래로 제한하지 않음(firstBranches: 1)");
if (!/firstBranches > 1 \? 2 : 1/.test(common)) fails.push("genPuzzleTree가 firstBranches 옵션을 따르지 않음");
// ④ BUG-266 재발 방지: 생성자 편집 저장은 서버 검증 경로(api/puzzle-share creator_save → service_role 전용 puzzle_creator_save_verified)만.
{
  const api = readFileSync(new URL("../api/puzzle-share.js", import.meta.url), "utf8");
  const sql = readFileSync(new URL("../supabase-setup.sql", import.meta.url), "utf8");
  const quiz = readFileSync(new URL("../src/lib/puzzleQuiz.js", import.meta.url), "utf8");
  if (/sbRpc\(\s*["']puzzle_creator_save/.test(src)) fails.push("브라우저가 puzzle_creator_save RPC를 직접 부름(BUG-266: 수 검증 없이 트리 저장)");
  if (!/mode:\s*"creator_save"/.test(src)) fails.push("puzzleCreatorSave가 api/puzzle-share creator_save로 저장하지 않음(BUG-266)");
  if (!/mode === "creator_save"/.test(api) || !/function creatorSave\(/.test(api)) fails.push("api/puzzle-share에 creator_save 경로가 없음(BUG-266)");
  const cs = api.slice(api.indexOf("function creatorSave("), api.indexOf("function creatorSave(") + 4000);
  for (const k of ["treeLegal(", "linesLegal(", "rootPosition("]) if (!cs.includes(k)) fails.push("creator_save가 " + k + ") 검증을 하지 않음(BUG-266)");
  if (/create or replace function public\.puzzle_creator_save\(/.test(sql)) fails.push("supabase-setup.sql에 옛 puzzle_creator_save(브라우저 직접 호출)가 되살아남(BUG-266)");
  if (!/grant execute on function public\.puzzle_creator_save_verified\([^)]*\) to service_role/.test(sql)) fails.push("puzzle_creator_save_verified가 service_role 전용으로 grant되지 않음(BUG-266)");
  if (/grant execute on function public\.puzzle_creator_save_verified\([^)]*\) to [^;]*authenticated/.test(sql)) fails.push("puzzle_creator_save_verified가 authenticated에 열림(BUG-266)");
  const nA = (api.match(/NOTE_MAX\s*=\s*(\d+)/) || [])[1], nQ = (quiz.match(/NOTE_MAX\s*=\s*(\d+)/) || [])[1];
  if (!nA || nA !== nQ) fails.push("제작자 설명 길이 한도가 서버(" + nA + ")와 화면(" + nQ + ")에서 다름");
}
// ⑤ (v0.8.7 5단계, BUG-267) 화면 라인 = 서버 라인 수: 같은 우선순위(재조정 > 다시 분류본 qtree > 원본 tree)로 고르고, 풀이 화면은 서버 본문을 받아 쓴다.
{
  const sql = readFileSync(new URL("../supabase-setup.sql", import.meta.url), "utf8");
  const api = readFileSync(new URL("../api/puzzle-share.js", import.meta.url), "utf8");
  const lc = sql.slice(sql.indexOf("create or replace function public._puzzle_line_count"), sql.indexOf("end; $$;", sql.indexOf("create or replace function public._puzzle_line_count")));
  const iq = lc.indexOf("v_data -> 'qtree'"), it = lc.indexOf("jsonb_typeof(v_data -> 'tree')");
  if (iq < 0 || it < 0 || iq > it) fails.push("서버 _puzzle_line_count가 다시 분류본(qtree)을 원본 tree보다 먼저 보지 않음(BUG-267: 화면과 라인 수 어긋남)");
  const pto = common.slice(common.indexOf("export function puzzleTreeOf"), common.indexOf("export function treeLinesOf"));
  if (!(pto.indexOf("p.qtree") > 0 && pto.indexOf("p.qtree") < pto.indexOf("if (p.tree)"))) fails.push("puzzleTreeOf가 qtree를 원본 tree보다 먼저 보지 않음(BUG-267)");
  if (!/puzzleFetch\(puzzleNo\(puzzle\.id\)\)/.test(src) || !/overrideTree \|\| remoteTree \|\| puzzleTreeOf\(puzzle\)/.test(src)) fails.push("풀이 화면이 서버 본문 트리를 받아 쓰지 않음(BUG-267: 로컬 사본이 옛 트리)");
  if (!/p_data := p_data - 'qtree'/.test(sql) || !/delete d\.qtree/.test(api)) fails.push("퍼즐 올리기가 qtree를 걸러내지 않음(올리는 사람이 임의 정리본으로 라인 수를 정할 수 있음)");
  if (!/data = \(data - 'qtree'\)/.test(sql)) fails.push("생성자 트리 편집이 옛 다시 분류본(qtree)을 버리지 않음");
  if (!/grant execute on function public\.puzzle_quiz_save_verified\([^)]*\) to service_role;/.test(sql) || /puzzle_quiz_save_verified\([^)]*\) to [^;]*authenticated/.test(sql)) fails.push("puzzle_quiz_save_verified가 service_role 전용이 아님");
  if (!/function qtreeVerdict\(/.test(api) || !/qtreeVerdict\(stored\.tree, qtree\)/.test(api)) fails.push("quiz_classify가 qtree를 원본의 부분 트리로 검증하지 않음");
}
// ⑥ (v0.8.7 퍼즐 개편 6단계) 퍼즐 레이팅은 서버가 정한다 — 브라우저가 계산한 값이 공개 프로필·리더보드에 다시 올라가지 않게.
{
  const { readFileSync: rf } = await import("node:fs");
  const app = rf(new URL("../src/App.jsx", import.meta.url), "utf8");
  const pz = rf(new URL("../src/app/puzzle.jsx", import.meta.url), "utf8");
  const shell = rf(new URL("../src/app/shell.jsx", import.meta.url), "utf8");
  const sq = rf(new URL("../supabase-setup.sql", import.meta.url), "utf8");
  const guard = (sq.match(/function public\._profiles_pub_guard\(\)[\s\S]*?end; \$\$;/) || [""])[0];
  if (!/v_pub := v_pub \|\| coalesce\(\(select jsonb_build_object\('puzzleRating', rating\) from public\.puzzle_rating_state/.test(guard)) fails.push("공개 프로필 puzzleRating을 서버 값(puzzle_rating_state)으로 덮어쓰지 않음");
  const fn = (sq.match(/function public\.puzzle_rating_result\([\s\S]*?end; \$\$;/) || [""])[0];
  if (!/_puzzle_gain_cap\(v_uid, v_new - v_me\)/.test(fn)) fails.push("(BUG-271) 퍼즐 결과에 하루 상승 상한(_puzzle_gain_cap)이 없음");
  if (!/from public\.puzzle_rating_events where uid = v_uid and no = p_no/.test(fn)) fails.push("puzzle_rating_result가 퍼즐마다 첫 결과 한 번만 반영하지 않음");
  if (!/v_creator = v_uid/.test(fn)) fails.push("puzzle_rating_result가 내가 만든 퍼즐을 빼지 않음");
  if (!/least\(1800, greatest\(800, coalesce\(p_hint/.test(fn)) fails.push("puzzle_rating_result가 난이도 힌트를 800~1800으로 자르지 않음");
  if (/srcNo/.test(fn.replace(/--[^\n]*/g, ""))) fails.push("(BUG-269) puzzle_rating_result가 본문 srcNo로 퍼즐 번호를 바꿈(내 퍼즐 제외 우회)");
  if (!/from public\.puzzle_rating_state where uid = v_uid for update/.test(fn)) fails.push("(BUG-269) 사용자 레이팅 행을 잠그지 않음");
  if (!/'prate:c:' \|\| v_uid/.test(fn)) fails.push("(BUG-269) 같은 생성자 퍼즐 하루 한도가 없음");
  for (const t of ["puzzle_rating_state", "puzzle_difficulty", "puzzle_rating_events"]) if (!new RegExp(`revoke all on public\\.${t} from public, anon, authenticated;`).test(sq)) fails.push(`${t} 표가 브라우저에 열려 있음`);
  if (!/'puzzleRating', public\._puzzle_rating_ensure\(v_uid\)/.test(sq)) fails.push("economy_get이 서버 퍼즐 레이팅을 돌려주지 않음");
  if (!/export const puzzleRatingResult = [^\n]*"puzzle_rating_result"/.test(shell)) fails.push("shell.jsx에 puzzleRatingResult가 없음");
  const ev = (app.match(/const onPuzzleRatingEvent = useCallback\([\s\S]*?\}, \[uid\]\);/) || [""])[0];
  if (!ev || !/if \(uid\) \{[\s\S]*rewards\.add\("rate"/.test(ev) || !/kind === "rate" \? puzzleRatingResult\(/.test(app) || !/if \(kind === "rate"\) \{ if \(r\.rating != null[^\n]*setPuzzleRating\(Number\(r\.rating\)\)/.test(app) || /if \(uid\) \{[^}]*puzzleEloUpdate/.test(ev)) fails.push("로그인 사용자의 퍼즐 레이팅을 브라우저가 계산함(서버 응답만 반영해야 함)");
  if (!/e\.puzzleRating != null[^\n]*setPuzzleRating\(/.test(app)) fails.push("applyEconomy가 서버 퍼즐 레이팅을 반영하지 않음");
  if ((pz.match(/onPuzzleRatingEvent\("(win|loss)", avgRating, ratingNo\)/g) || []).length !== 2) fails.push("풀이 화면이 레이팅 이벤트에 퍼즐 번호(ratingNo)를 넘기지 않음");
}
// ③ 실제 동작(BUG-265): puzzle.jsx를 노드용으로 묶어 흑 차례 FEN 퍼즐에 수를 추가해 본다 — 그 FEN 기준이면 받아들이고, fenRoot 없이(옛 동작)면 거부된다.
if (!fails.length) {
  const { build } = await import("esbuild");
  const { mkdtempSync, mkdirSync, rmSync } = await import("node:fs");
  const { join } = await import("node:path");
  const ROOT = new URL("../", import.meta.url).pathname;
  mkdirSync(join(ROOT, "node_modules/.gr"), { recursive: true });
  const dir = mkdtempSync(join(ROOT, "node_modules/.gr/pe-"));
  try {
    const out = join(dir, "p.mjs");
    await build({ entryPoints: [join(ROOT, "src/app/puzzle.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", logLevel: "error",
      loader: { ".jsx": "jsx", ".js": "jsx", ".png": "dataurl", ".json": "json", ".svg": "dataurl", ".css": "empty" }, external: ["react", "react-dom", "react-dom/*", "@supabase/*", "chess.js", "framer-motion"], define: { "import.meta.env": "{}" } });
    const P = await import(out);
    const { parseFenFull } = await import(join(ROOT, "src/lib/chessRules.js"));
    const fen = parseFenFull("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 3");
    const tree = { san: "", children: [{ san: "Qxg4", pass: true, children: [{ san: "fxg4", pass: true, children: [] }] }] };
    const r = P.extendPuzzleLeaf(tree, [], ["Qxg4", "fxg4"], "Bc5", 0, fen);
    if (r.error) fails.push("흑 차례 FEN 퍼즐에서 합법 수(...Bc5) 추가가 거부됨: " + r.error);
    else if (!(r.tree.children[0].children[0].children[0] || {}).tag) fails.push("FEN 퍼즐 라인 끝(흑 수)에 라인 태그가 붙지 않음");
    const r2 = P.addSiblingBranch(tree, ["Qxg4"], { san: "Nf3", kind: null }, 1);
    if (r2.error || r2.tree.children[0].children.length !== 2) fails.push("상대 응수 갈래 추가 실패");
  } catch (e) { fails.push("퍼즐 편집 함수 실행 검사 실패: " + (e && e.message)); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
if (fails.length) { console.error("✘ check-puzzle-edit 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-puzzle-edit: FEN 퍼즐 편집은 FEN 기준(BUG-265), 마법사 3단계 초안 편집(추가·삭제·갈래·잘라내기·자동 이어 가기·되돌리기) 연결, 퍼즐 레이팅 서버화(6단계)");
