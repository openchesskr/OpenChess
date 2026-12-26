#!/usr/bin/env node
/** (v0.8.8, 사용자 요청) 학습 탭 "추가 학습" 퍼즐 등록(src/lib/studyPuzzle.js · api/_lib/studyPuzzles.js) 검사.
 *   · 은행의 모든 퍼즐이 OpenChess 퍼즐 본문으로 바뀐다: 정답이 합법, 테마는 학습하기가 맨 앞이고 메이트로 끝나면 게임 끝내기, 번호가 서로 겹치지 않음
 *   · 직전 수는 합법이고, 두면 정확히 문제 포지션이 된다(미리보기 애니메이션이 다른 판을 보여 주지 않게)
 *   · 서버는 레슨 id·Lichess id만 받고(본문을 보내도 무시), 이미 있는 퍼즐은 다시 쓰지 않으며, 번호가 부딪히면 다른 번호로 등록한다
 *   · 일반 퍼즐 올리기 길로는 study: id·학습하기 테마를 쓸 수 없다. SQL은 service_role만, 일일 퍼즐 후보·프로필 게시물·테마 정리에서 구분한다
 *  실행: node scripts/check-study-puzzles.mjs (prebuild로 자동 실행) */
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { allLessons, lessonById } from "../src/lib/lessons/curriculum.js";
import { studyItems, studyPuzzleData, studyThemes, lastMoveInto, STUDY_THEME } from "../src/lib/studyPuzzle.js";
import handler, { validatePuzzle, puzzleNoOf } from "../api/puzzle-share.js";
import { parseStudyRequest } from "../api/_lib/studyPuzzles.js";
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const rd = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const bank = JSON.parse(rd("src/data/lessonPuzzleBank.json"));

const byNo = new Map(); let n = 0, animated = 0;
for (const l of allLessons()) for (const it of studyItems(bank, l.id, [], [l])) {
  n++;
  const d = studyPuzzleData(it, { lessonId: l.id, name: l.title() });
  if (!d) { fails.push(l.id + ": 퍼즐 본문을 만들지 못함 " + it.fen); continue; }
  const c = new Chess(d.fen);
  if (d.mistakeSan) { animated++; c.move(d.mistakeSan); }
  if (c.fen().split(" ").slice(0, 4).join(" ") !== it.fen.split(" ").slice(0, 4).join(" ")) fails.push(l.id + ": 직전 수 뒤의 판이 문제 포지션과 다름 " + it.fen);
  for (const s of d.solution) c.move(s);   // 불법이면 던진다
  if (d.solution.length % 2 !== 1) fails.push(l.id + ": 정답이 내 수로 끝나지 않음 " + d.id);
  if (d.themes[0] !== STUDY_THEME || c.isCheckmate() !== d.themes.includes("checkmate")) fails.push(l.id + ": 테마가 틀림 " + d.themes + " " + d.id);
  if (!Array.isArray(d.setupSans) || d.setupSans.length) fails.push(l.id + ": setupSans가 빈 배열이 아니면 퍼즐 카드가 직전 수 대신 상대 쪽으로 뒤집힌 판을 보여 줌 " + d.id);
  const no = puzzleNoOf(d.id); if (byNo.has(no) && byNo.get(no) !== d.id) fails.push("번호 충돌 #" + no); byNo.set(no, d.id);
  if (JSON.stringify(d).length > 8000) fails.push("본문이 너무 큼 " + d.id);
}
ok(n > 900 && animated / n > 0.95, "직전 수가 붙은 퍼즐이 너무 적음(" + animated + "/" + n + ")");
ok(studyThemes("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", ["Ra8#"]).join() === "study,checkmate", "테마: 백랭크 메이트");
{ const m = lastMoveInto("rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3"); ok(m && m.san === "e4", "직전 수: 앙파상 칸이 있으면 그 폰의 두 칸 전진이어야 함"); }

// 서버
ok(parseStudyRequest([{ lesson: "t_fork", li: ["abc12"] }]) && !parseStudyRequest([{ lesson: "constructor" }]) && !parseStudyRequest([{ lesson: "nope" }]) && !parseStudyRequest([{ lesson: "b_board" }]) && !parseStudyRequest([{ lesson: "t_fork", li: ["a,b)&x=1"] }]) && !parseStudyRequest([]) && !parseStudyRequest(Array(4).fill({ lesson: "t_fork" })) && !parseStudyRequest([{ lesson: "t_fork", li: Array(11).fill("abc12") }]), "parseStudyRequest: 받을 값·거를 값");
for (const d of [{ id: "study:x", themes: ["sacrifice"] }, { id: "w9", themes: ["sacrifice"], study: "t_fork" }, { id: "w9", themes: ["study"] }]) ok(validatePuzzle(puzzleNoOf(d.id), { ...d, setupSans: ["e4"], tree: { children: [{ san: "e5", children: [] }] } }) !== null, "일반 퍼즐 올리기로 추가 학습 퍼즐을 흉내 낼 수 있음: " + JSON.stringify(d));
{
  Object.assign(process.env, { VITE_SUPABASE_URL: "https://sb.test", VITE_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "svc" });
  const db = new Map(), li = { puzzle_id: "abc12", fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", sol: ["Rd8#"] };
  let puts = 0; const real = globalThis.fetch, asked = [];
  const j = (o, status = 200) => new Response(JSON.stringify(o), { status });
  globalThis.fetch = async (url, opt = {}) => {
    const u = decodeURIComponent(String(url)); asked.push(u);
    if (u.includes("rate_limit_hit")) return j(false);
    if (u.includes("/theme_puzzles?")) return j([li]);
    if (u.includes("/puzzles?")) { const nos = /no=in\.\(([^)]*)\)/.exec(u)[1].split(",").map(Number); return j(nos.filter((x) => db.has(x)).map((x) => ({ no: x, id: db.get(x).id }))); }
    if (u.includes("/rpc/study_puzzles_put")) { puts++; const items = JSON.parse(opt.body).p_items; for (const x of items) if (!db.has(x.no)) db.set(x.no, x.data); return j(items.map((x) => ({ no: x.no, id: db.get(x.no).id }))); }
    return j({}, 404);
  };
  const call = async (body) => { const r = { code: 200, body: null, status(c) { r.code = c; return r; }, setHeader() { }, json(b) { r.body = b; return r; } }; await handler({ method: "POST", headers: {}, body }, r); return r; };
  try {
    const first = studyPuzzleData(studyItems(bank, "t_fork", [], [lessonById("t_fork")])[0], { lessonId: "t_fork", name: "x" });
    db.set(puzzleNoOf(first.id), { id: "someone-else" });   // 번호가 이미 다른 퍼즐의 것
    const body = { mode: "study", items: [{ lesson: "t_fork", li: ["abc12"], data: { id: "evil" } }] };
    const a = await call(body), before = puts, b = await call(body);
    const all = studyItems(bank, "t_fork", [li], [lessonById("t_fork")]);
    ok(a.code === 200 && a.body.puzzles.length === all.length && a.body.puzzles.every((x) => db.get(x.no) && db.get(x.no).id === x.id && x.no >= 100000 && x.no <= 999999), "등록: 카드의 모든 퍼즐이 6자리 번호를 받지 못함 " + JSON.stringify(a.body).slice(0, 200));
    const moved = a.body && a.body.puzzles.find((x) => x.ref === first.id);
    ok(moved && moved.id === first.id + "~1" && db.get(puzzleNoOf(first.id)).id === "someone-else", "등록: 번호가 부딪힌 퍼즐을 다른 번호로 옮기지 않거나 남의 퍼즐을 덮음");
    ok([...db.values()].every((d) => d.id !== "evil") && JSON.stringify(a.body.puzzles) !== "[]", "등록: 브라우저가 보낸 본문이 저장됨");
    ok(b.code === 200 && puts === before && b.body.puzzles.length === all.length, "등록: 이미 있는 퍼즐을 다시 씀");
    ok(asked.some((u) => u.includes("theme=in.(fork)")), "등록: Lichess 퍼즐을 그 레슨 테마로 제한하지 않음");
    ok((await call({ mode: "study", items: [{ lesson: "nope" }] })).code === 400, "등록: 없는 레슨을 받음");
    const gameRow = [...db.values()].find((d) => d.source === "game");
    ok(gameRow && !/lichess/i.test(JSON.stringify(gameRow)) && !("lichessRating" in gameRow), "등록: 가져온 포지션에 포지션·수순 말고 다른 정보(출처 이름·레이팅)가 남음");
  } finally { globalThis.fetch = real; }
}
// 연결
const sql = rd("supabase-setup.sql"), common = rd("src/app/common.jsx");
ok(JSON.parse(rd("vercel.json")).functions?.["api/puzzle-share.js"]?.includeFiles === "src/data/lessonPuzzleBank.json", "vercel.json: 퍼즐 은행이 서버 함수에 함께 올라가지 않음(배포 뒤 등록이 모두 실패)");
ok(/revoke all on function public\.study_puzzles_put\(jsonb\) from public, anon, authenticated;/.test(sql) && /grant execute on function public\.study_puzzles_put\(jsonb\) to service_role;/.test(sql) && /grant select on public\.theme_puzzles to service_role;/.test(sql), "SQL: study_puzzles_put·theme_puzzles 권한");
ok((sql.match(/p\.data ->> 'study' is null/g) || []).length === 2 && /z\.data ->> 'study' is null/.test(sql) && /\?\| array\['sacrifice', 'checkmate', 'study'\]/.test(sql), "SQL: 추가 학습 퍼즐이 일일 퍼즐 후보·프로필 게시물에 섞이거나 테마 정리에서 지워짐");
ok(/find\(\(k\) => k !== STUDY_THEME\) \|\| "sacrifice"/.test(common), "primaryTheme이 학습하기를 풀이 규칙 테마로 돌려줌");
ok(/data->>study=is\.null/.test(rd("src/app/puzzlePath.jsx")) && /data->>study=is\.null/.test(rd("src/app/shell.jsx")), "공개 퍼즐 목록·생성자 표가 추가 학습 퍼즐로 채워짐");
for (const k of ["solves", "likes", "reposts", "shares"]) ok(rd("src/app/shell.jsx").includes("puzzles?select=no," + k + "&" + k + "=gt.0"), "shell.jsx: " + k + " 조회가 0인 행까지 읽음(1000행 상한에 잘림, BUG-286)");
ok((rd("src/app/settings.jsx").match(/data->>study=is\.null/g) || []).length === 2, "settings.jsx: 개발자 일괄 재생성·중복 정리가 추가 학습 퍼즐을 건드림");
if (fails.length) { console.error("✗ check-study-puzzles 실패 (" + fails.length + "건)\n  " + fails.slice(0, 30).join("\n  ")); process.exit(1); }
console.log("✔ check-study-puzzles: 추가 학습 퍼즐 " + n + "개(고유 " + byNo.size + "개, 직전 수 " + animated + "개)의 본문·번호·테마, 서버 등록·충돌·사칭 방지·SQL 분리가 맞다");
