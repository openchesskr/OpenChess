#!/usr/bin/env node
/** (v0.7.8, 사용자 요청) 학습 탭 "추가 학습"(최근 본 레슨의 테마 퍼즐) 검사.
 *   · 모든 레슨이 테마를 갖고, 그 Lichess 테마는 서버 허용 목록(api/_lib/themePuzzles.js LICHESS_ANGLES) 안에 있으며 화면 이름이 있다
 *     (허용 목록 밖이면 서버가 400으로 거절해 블록이 비어 버린다)
 *   · Lichess 응답 해석(parseLichessPuzzle): 기보를 다시 두어 시작 포지션을 만들고 정답 UCI → SAN, 이상한 응답은 버림
 *   · 풀이 판정(puzzleMoveOk)·최근 레슨 목록(pushRecent)
 *  실행: node scripts/check-theme-puzzles.mjs (prebuild로 자동 실행) */
import { Chess } from "chess.js";
import { allLessons, allSubLessons, lessonById } from "../src/lib/lessons/curriculum.js";
import { readFileSync as rfs } from "node:fs";
import { lessonTheme, angleLabel, ANGLE_LABEL_KEYS, LESSON_THEME_IDS, recentThemeGroups, puzzleMoveOk, bankPuzzles, pushRecent, RECENT_MAX, lessonPositionKeys, puzzleHitsLesson, lessonHasPuzzles } from "../src/lib/lessonPuzzles.js";
import { LICHESS_ANGLES, parseAngles, parseLichessPuzzle, mergePuzzles, hasTheme } from "../api/_lib/themePuzzles.js";

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };
const lessons = allLessons(), ids = new Set(lessons.map((l) => l.id));
for (const id of LESSON_THEME_IDS) ok(ids.has(id), "테마 표에 커리큘럼에 없는 레슨: " + id);
for (const l of lessons) {
  const th = lessonTheme(l);
  if (!th || !th.angles.length) { fails.push(l.id + ": 테마 없음"); continue; }
  for (const a of th.angles) { ok(LICHESS_ANGLES.has(a), l.id + ": Lichess 테마 " + a + "가 서버 허용 목록에 없음"); ok(ANGLE_LABEL_KEYS.includes(a) && angleLabel(a) !== a, l.id + ": 테마 " + a + "의 화면 이름 없음"); }
}
for (const a of LICHESS_ANGLES) ok(ANGLE_LABEL_KEYS.includes(a), "허용 테마 " + a + "의 화면 이름 없음");
ok(parseAngles("fork,pin")?.join() === "fork,pin", "parseAngles: 정상 목록");
ok(parseAngles("fork,evil") === null && parseAngles("") === null && parseAngles("a,b,c,d,e") === null, "parseAngles: 모르는 테마·빈 값·5개 이상 거절");

// Lichess 응답 해석
{
  const p = parseLichessPuzzle({ game: { pgn: "e4 e5 Qh5 Nc6 Bc4 Nf6" }, puzzle: { id: "Ab12C", solution: ["h5f7"], rating: 900, themes: ["mateIn1", "opening"] } });
  ok(p && p.sol.join() === "Qxf7#" && p.fen === new Chess("r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4").fen() && Object.keys(p).join() === "id,fen,sol", "parseLichessPuzzle: 스콜라 메이트 해석(포지션과 수순만 남김)");
  ok(parseLichessPuzzle({ game: { pgn: "e4 e5" }, puzzle: { id: "Zz99", solution: ["a1a8"] } }) === null, "parseLichessPuzzle: 불법 정답 버림");
  ok(parseLichessPuzzle({ game: { pgn: "e4 e5 Kxe8" }, puzzle: { id: "Zz99", solution: ["e1e2"] } }) === null, "parseLichessPuzzle: 불법 기보 버림");
  ok(parseLichessPuzzle({ game: { pgn: "e4" }, puzzle: { id: "bad id!", solution: ["e7e5"] } }) === null, "parseLichessPuzzle: 이상한 id 버림");
  const m = mergePuzzles({ puzzles: [{ id: "a", fen: "x", sol: ["e4"] }, { id: "b", fen: "y", sol: ["d4"] }] }, [{ id: "a", fen: "x", sol: ["e4"] }], 5);
  ok(m.length === 2 && m[0].id === "a", "mergePuzzles: id 중복 제거");
  const mt = mergePuzzles({ puzzles: [{ id: "c", fen: "x", sol: ["e4"], themes: ["fork"] }, { id: "d", fen: "y", sol: ["d4"], themes: ["smotheredMate", "mateIn2"] }] }, [{ id: "e", fen: "z", sol: ["c4"] }], 5, "smotheredMate");
  ok(mt.map((x) => x.id).join() === "e,d" && mt.every((x) => Object.keys(x).join() === "id,fen,sol"), "mergePuzzles: 다른 테마의 옛 행은 버리고(BUG-199) 포지션과 수순만 준다");
  ok(hasTheme({ puzzle: { themes: ["fork"] } }, "fork") && !hasTheme({ puzzle: { themes: ["pin"] } }, "fork") && !hasTheme({ puzzle: {} }, "fork"), "hasTheme: 요청한 테마가 아닌 응답은 받지 않음(BUG-199)");
}
// 최근 레슨 → 퍼즐 묶음, 풀이 판정, 최근 목록
{
  const g = recentThemeGroups(["t_fork", "z_forksq", "m_smothered"], lessonById, 3);
  ok(g.length === 3 && g[0].angle === "fork" && g[2].angle === "smotheredMate" && !g[2].own && g.every((x) => x.lessonId), "recentThemeGroups: 레슨마다 하나(v0.7.9)");
  const f = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1";
  ok(puzzleMoveOk(f, "Ra8#", ["Ra8#"], 0) && !puzzleMoveOk(f, "Ra7", ["Ra8#"], 0), "puzzleMoveOk: 정답·오답");
  ok(puzzleMoveOk("6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1", "Rb8#", ["Ra8#"], 0), "puzzleMoveOk: 마지막 수는 다른 메이트도 정답");
  let r = []; for (let i = 0; i < 12; i++) r = pushRecent(r, "l" + i); r = pushRecent(r, "l5");
  ok(r.length === RECENT_MAX && r[0] === "l5" && new Set(r).size === r.length && pushRecent(r, "bad id!").join() === r.join(), "pushRecent: 맨 앞·중복 없음·최대 개수·이상한 id 무시");
}
// (v0.7.9, BUG-199 · v0.9.0, BUG-323·324) 레슨 퍼즐 은행 — 모두 합법이고, 레슨까지 배운 것만으로 풀 수 있는 문제만 있다.
{
  const saved = JSON.parse(rfs(new URL("../src/data/lessonPuzzleBank.json", import.meta.url), "utf8"));
  const at = Object.fromEntries(lessons.map((l) => [l.id, l.index]));
  // 단계별 난이도 위쪽 한계(실전 포지션의 공개 퍼즐 레이팅)와 내 수의 개수
  const CAP = { s_rules: 850, s_good: 950, s_inacc: 1000, s_mistake: 1050, s_blunder: 1100, s_miss: 1150, s_tactic: 1250, s_calc: 1350, s_plan: 1350, s_endgame: 1500, s_brill: 1500, s_rep: 1500 };
  const LEN = { s_rules: 2, s_good: 2, s_inacc: 2, s_mistake: 2, s_blunder: 2, s_miss: 2, s_tactic: 3, s_calc: 3, s_plan: 3, s_endgame: 4, s_brill: 4, s_rep: 3 };
  const FIRST_MOVE_ONLY = new Set(["r_castle", "r_enpassant"]);   // 그 수 하나만 찾는 문제 — 뒤 수순이 없으니 난이도 한계를 두지 않는다
  const CAP_LESSON = { o_develop: 1000 };
  const PIECE = { b_rook: "r", b_bishop: "b", b_queen: "q", b_knight: "n", b_pawn: "p", b_king: "k" };
  const pos = new Map();
  for (const l of lessons) {
    const rows = saved[l.id] || [];
    if (!lessonHasPuzzles(l)) { ok(!rows.length, l.id + ": 풀 수 있는 퍼즐이 없는 레슨인데 은행에 퍼즐이 있음"); continue; }
    ok(rows.length >= 5, l.id + ": 추가 학습 퍼즐이 " + rows.length + "개(최소 5)");
    for (const r of rows) {
      const where = l.id + " " + r[0];
      let c; try { c = new Chess(r[0]); } catch { ok(false, where + ": FEN 오류"); continue; }
      const key = r[0].split(" ").slice(0, 2).join(" "); ok(!pos.has(key), where + ": 다른 레슨(" + pos.get(key) + ")과 같은 포지션"); pos.set(key, l.id);
      const mv = []; let legal = true;
      for (const x of String(r[1]).split(" ")) { try { mv.push(c.move(x)); } catch { legal = false; break; } }
      ok(legal && mv.length % 2 === 1, where + ": 정답 수순이 합법이 아니거나 내 수로 끝나지 않음 " + r[1]); if (!legal) continue;
      const mine = mv.filter((_, i) => i % 2 === 0);
      ok(["r", "b"].includes(r[2]), where + ": 출처 표시 오류");
      if (r[2] === "r") {
        let p = null; try { p = new Chess(r[4][0]); p.move(r[4][1]); } catch { p = null; }
        ok(p && p.fen().split(" ").slice(0, 4).join(" ") === r[0].split(" ").slice(0, 4).join(" "), where + ": 직전 수를 두어도 문제 포지션이 되지 않음");
        if (!FIRST_MOVE_ONLY.has(l.id)) ok(r[5] > 0 && r[5] <= (CAP_LESSON[l.id] || CAP[l.stage]), where + ": 난이도 " + r[5] + "가 이 단계의 한계를 넘음");
      }
      ok(mine.length <= LEN[l.stage], where + ": 내 수가 " + mine.length + "개 — 이 단계에는 너무 긺");
      // 아직 배우지 않은 규칙·개념이 필요한 문제는 안 된다
      const need = (id, on, what) => { if (on && at[id] > l.index) ok(false, where + ": 아직 배우지 않은 " + what + "이(가) 필요함 — " + r[1]); };
      need("r_mate", c.isCheckmate(), "체크메이트"); need("n_checks", c.isCheckmate() && mine.length > 1, "여러 수 메이트"); need("c_mate3", c.isCheckmate() && mine.length > 2, "3수 메이트");
      need("r_castle", mine.some((m) => m.san.startsWith("O-O")), "캐슬링"); need("r_enpassant", mine.some((m) => m.flags.includes("e")), "앙파상"); need("r_promotion", mine.some((m) => m.promotion), "프로모션");
      if (PIECE[l.id]) ok(mine.length === 1 && mine[0].piece === PIECE[l.id] && mine[0].captured, where + ": 이 레슨의 기물로 잡는 한 수 문제가 아님 " + r[1]);
      if (l.id === "r_castle") ok(mine[0].san.startsWith("O-O"), where + ": 캐슬링 문제가 아님");
      if (l.id === "r_enpassant") ok(mine[0].flags.includes("e"), where + ": 앙파상 문제가 아님");
      if (l.motif) ok(new Chess(r[0]).turn() === l.side, where + ": 그 오프닝을 두는 쪽의 문제가 아님");
    }
  }
  for (const id of Object.keys(saved)) ok(ids.has(id), "은행에 커리큘럼에 없는 레슨 " + id);
  const g = bankPuzzles(saved, "m_smothered");
  ok(g.length >= 5 && g.every((p) => p.source === "game" && p.prev && p.prev.fen && p.prev.san), "bankPuzzles: 실전 포지션의 출처·직전 수를 읽지 못함");
  ok(puzzleMoveOk("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", "Ra8+", ["Re1+"], 0, [["Re1+", "Ra8+"]]), "puzzleMoveOk: 은행 퍼즐의 다른 정답(oks)");
}

// (v0.8.1, 사용자 요청) 레슨에 나온 포지션의 퍼즐은 추가 학습에 다시 나오지 않는다 — 은행이 이미 거르고, 화면(themePuzzles.jsx)도 한 번 더 거른다.
//  Lichess 퍼즐 고유번호(#id)는 화면에 보이지 않는다.
{
  const bank = JSON.parse(rfs(new URL("../src/data/lessonPuzzleBank.json", import.meta.url), "utf8"));
  for (const l of lessons) {
    const keys = lessonPositionKeys(l);
    if (!keys.size) fails.push(l.id + ": 레슨 포지션을 하나도 못 찾음(lessonPositionKeys)");
    for (const p of bankPuzzles(bank, l.id)) if (puzzleHitsLesson(p, keys)) { fails.push(l.id + ": 추가 학습 퍼즐이 레슨에 나온 포지션을 다시 냄 — " + p.fen); break; }
  }
  const l0 = lessons.find((x) => x.steps().some((s) => s.kind === "move")), s0 = l0.steps().find((s) => s.kind === "move");
  ok(puzzleHitsLesson({ fen: s0.fen, sol: [] }, lessonPositionKeys(l0)), "puzzleHitsLesson: 레슨 시작 판을 알아보지 못함");
  const sub = allSubLessons()[0]; ok(lessonPositionKeys(sub).size > 0, "서브 레슨 포지션 키가 비어 있음");
  const ui = rfs(new URL("../src/app/themePuzzles.jsx", import.meta.url), "utf8");
  ok(/studyItems\(bank, g\.lessonId, \[\], lessons\)/.test(ui) && /puzzleHitsLesson\(p, keys\)/.test(rfs(new URL("../src/lib/studyPuzzle.js", import.meta.url), "utf8")), "themePuzzles.jsx: 화면에서 레슨 포지션 퍼즐을 거르지 않음");
  ok(!/LICHESS_API|loadLichess/.test(ui), "themePuzzles.jsx: 난이도를 고를 수 없는 바깥 퍼즐을 추가 학습에 다시 섞음(v0.9.0 사용자 요청)");
  ok(!/"[^"\n]*Lichess[^"\n]*"/.test(ui.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")), "themePuzzles.jsx: 추가 학습 화면에 Lichess 이름이 보임(v0.8.9 사용자 요청)");
}

if (fails.length) { console.error("✗ check-theme-puzzles 실패 (" + fails.length + "건)\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-theme-puzzles: 레슨 " + lessons.length + "개의 테마가 서버 허용 목록 안에 있고, Lichess 해석·풀이 판정이 맞다");
