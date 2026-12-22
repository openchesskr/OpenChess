#!/usr/bin/env node
// (v0.8.7 퍼즐 개편 7단계) Lichess 전술 퍼즐 검사 — 변환기(src/lib/lichessPuzzle.js), 반입 스크립트, 반입된 조각 파일, 화면·서버 연결.
//  ① 변환: 첫 수 = 상대 실수, 내 수 = 문제 수(q), 메이트 마지막 수는 다른 메이트 수도 정답, 테마 → 이유 문장, 불법 수는 null
//  ② 반입 스크립트를 작은 CSV로 돌려 조각·색인 모양 확인(임시 폴더)
//  ③ public/lichess-puzzles/가 있으면 모든 조각의 형식과 표본 행의 수 합법성
//  ④ 화면·서버 연결(편집·XP·소셜이 Lichess 퍼즐에서 꺼지는지, 레이팅 RPC 경로)
import { readFileSync, existsSync, readdirSync, mkdirSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { lichessRowToPuzzle, themeWhy, openingTagsOf, pickLichess, bandOf, openingIndexKey, isLichessPuzzle, LC_THEME_KEYS } from "../src/lib/lichessPuzzle.js";

const ROOT = new URL("..", import.meta.url).pathname;
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };

// ① 변환
const SCHOLAR = ["Sch01", "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3", "g8f6 h5f7", 600, "mate mateIn1 opening oneMove", "Italian_Game"];
const BLACKBURNE = ["Blk01", "r1b1kbnr/pppp1ppp/8/4N1q1/2BnP3/8/PPPP1PPP/RNBQK2R w KQkq - 1 5", "e5f7 g5g2 h1f1 g2e4 c4e2 d4f3", 1400, "mate mateIn3 opening sacrifice", "Italian_Game Italian_Game_Blackburne_Shilling_Gambit"];
const FORK = ["Frk01", "r3k3/8/8/3N4/8/8/8/4K3 b - - 0 1", "a8a6 d5c7 e8d7 c7a6", 900, "fork advantage endgame short", ""];
{
  const p = lichessRowToPuzzle(SCHOLAR);
  ok(p && p.id === "lc:Sch01" && p.mistakeSan === "Nf6", "변환: 첫 수가 상대 실수(mistakeSan)가 아님");
  const n = p && p.tree.children[0];
  ok(n && n.san === "Qxf7#" && n.q === 1 && n.tag === "L1" && (n.why || []).includes("mate"), "변환: 메이트 1수 노드(q·태그·mate 이유)가 틀림");
  ok(isLichessPuzzle(p) && p.lichess.rating === 600 && p.opening === "Italian Game", "변환: Lichess 정보·오프닝 이름");
  const q = lichessRowToPuzzle(BLACKBURNE);
  const sans = []; let c = q && q.tree; while (c && c.children && c.children[0]) { c = c.children[0]; sans.push(c.san); }
  ok(q && q.mistakeSan === "Nxf7" && sans.join(" ") === "Qxg2 Rf1 Qxe4+ Be2 Nf3#", "변환: 블랙번 수순이 틀림 " + sans.join(" "));
  const first = q && q.tree.children[0];
  ok(first && first.q && first.why.includes("forcedMate") && first.why.includes("sacrifice"), "변환: 첫 문제 수의 이유(강제 메이트·희생)");
  ok(first && !first.children[0].q, "변환: 상대 수에 문제 표시가 붙음");
  ok(first && first.children[0].kind === "best", "변환: 상대 응수에 등급(kind)이 없음 — 풀이 화면이 응수마다 엔진 판정을 기다려 멈춤");
  const last = c;
  ok(last && last.q && last.tag === "L1" && last.why.includes("mate"), "변환: 마지막 메이트 수");
  const f = lichessRowToPuzzle(FORK);
  ok(f && f.tree.children[0].san === "Nc7+" && f.tree.children[0].why.includes("tactic:fork") && !f.opening, "변환: 포크 퍼즐");
  // 메이트를 거는 다른 수도 정답: Qb8#과 Re8#이 모두 메이트인 포지션
  const multi = lichessRowToPuzzle(["Mul01", "6k1/p4ppp/8/8/8/8/1Q3PPP/4R1K1 b - - 0 1", "a7a6 b2b8", 700, "mate mateIn1 backRankMate", ""]);
  const mn = multi && multi.tree.children[0];
  ok(mn && mn.san === "Qb8#" && mn.rule === "anyMate" && (mn.accept || []).includes("Re8#"), "변환: 다른 메이트 수(Re8#)를 정답으로 받지 않음 " + JSON.stringify(mn));
  ok(lichessRowToPuzzle(["Bad01", SCHOLAR[1], "g8f6 h5h8", 600, "", ""]) === null, "변환: 불법 수 행을 받아들임");
  ok(lichessRowToPuzzle(["x!", SCHOLAR[1], "g8f6 h5f7", 600, "", ""]) === null, "변환: 잘못된 id를 받아들임");
  ok(themeWhy(["pin", "deflection", "middlegame"]).join() === "tactic:pinAbs,lt:deflection", "테마 → 이유 키");
  ok(openingTagsOf("Italian Game: Two Knights Defense, Fried Liver Attack").join() === "Italian_Game,Italian_Game_Two_Knights_Defense", "오프닝 태그 규칙");
  ok(openingTagsOf("King's Pawn Game")[0] === "Kings_Pawn_Game", "오프닝 태그: 아포스트로피");
  ok(openingIndexKey({ Italian_Game: [["a", 6]] }, "Italian Game: Two Knights Defense") === "Italian_Game", "오프닝 색인: 계열로 물러남");
  ok(bandOf(1234) === 12 && bandOf(100) === 6 && bandOf(9999) === 26, "레이팅 구간");
  const rows = [["a1111", "", "", 800], ["b1111", "", "", 1500], ["c1111", "", "", 1550]];
  ok(pickLichess(rows, 1500, new Set(["b1111"]), () => 0)[0] === "c1111", "고르기: 푼 퍼즐 건너뛰기·가까운 레이팅");
  // 이유 문장 키가 puzzleQuiz.js에 모두 있는가
  const pq = readFileSync(join(ROOT, "src/lib/puzzleQuiz.js"), "utf8");
  for (const k of LC_THEME_KEYS) ok(new RegExp(`\\b${k}: t\\(`).test(pq), `puzzleQuiz.js LC_THEME에 ${k} 문장이 없음`);
  ok(/case "lt": return LC_THEME\(\)\[arg\]/.test(pq), "whyText가 lt: 키를 문장으로 바꾸지 않음");
}

// ② 반입 스크립트(작은 CSV)
{
  mkdirSync(join(ROOT, "node_modules/.gr"), { recursive: true });
  const dir = mkdtempSync(join(ROOT, "node_modules/.gr/lc-"));
  try {
    const head = "PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags";
    const line = (r, rd = 75, pop = 95, nb = 5000) => [r[0], r[1], r[2], r[3], rd, pop, nb, r[4], "https://lichess.org/x", r[5]].join(",");
    const csv = [head, line(SCHOLAR), line(BLACKBURNE), line(FORK), line(["Low01", ...SCHOLAR.slice(1)], 75, 95, 10), line(["Bad02", SCHOLAR[1], "g8f6 h5h8", 650, "mate", ""])].join("\n") + "\n";
    writeFileSync(join(dir, "p.csv"), csv);
    const out = join(dir, "out");
    execFileSync(process.execPath, [join(ROOT, "scripts/build-lichess-puzzles.mjs"), join(dir, "p.csv"), "--out", out, "--target", "100"], { stdio: "pipe" });
    const meta = JSON.parse(readFileSync(join(out, "meta.json"), "utf8"));
    ok(meta.count === 3, `반입: 기준(풀이 수)·불법 수를 거른 뒤 3문제여야 함 (${meta.count})`);
    const r14 = JSON.parse(readFileSync(join(out, "r14.json"), "utf8"));
    ok(r14.length === 1 && r14[0][0] === "Blk01", "반입: 구간 조각 파일");
    const idx = JSON.parse(readFileSync(join(out, "openings.json"), "utf8"));
    ok((idx.Italian_Game || []).length === 2 && (idx.Italian_Game_Blackburne_Shilling_Gambit || [])[0][1] === 14, "반입: 오프닝 색인");
  } catch (e) { fails.push("반입 스크립트 실행 실패: " + (e.stderr ? String(e.stderr).slice(0, 300) : e.message)); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

// ③ 반입된 조각 파일
const PUB = join(ROOT, "public/lichess-puzzles");
let shipped = 0;
if (existsSync(PUB)) {
  const meta = JSON.parse(readFileSync(join(PUB, "meta.json"), "utf8"));
  ok(/CC0/.test(meta.license || "") && /lichess/i.test(meta.source || ""), "meta.json에 출처·라이선스(CC0)가 없음");
  const ids = new Set();
  for (const f of readdirSync(PUB).filter((x) => /^r\d+\.json$/.test(x))) {
    const band = Number(f.slice(1, -5));
    const rows = JSON.parse(readFileSync(join(PUB, f), "utf8"));
    rows.forEach((r, i) => {
      if (ids.has(r[0])) fails.push(`${f}: id 중복 ${r[0]}`); ids.add(r[0]);
      if (bandOf(r[3]) !== band) fails.push(`${f}: ${r[0]} 레이팅 ${r[3]}이 구간과 다름`);
      if (i % 25 === 0 && !lichessRowToPuzzle(r)) fails.push(`${f}: ${r[0]} 변환 실패(불법 수·형식)`);
    });
    shipped += rows.length;
  }
  ok(shipped === meta.count, `조각 파일 문제 수(${shipped})가 meta.count(${meta.count})와 다름`);
  const idx = JSON.parse(readFileSync(join(PUB, "openings.json"), "utf8"));
  for (const [tag, list] of Object.entries(idx)) for (const [id] of list) if (!ids.has(id)) { fails.push(`openings.json ${tag}: 없는 퍼즐 ${id}`); break; }
}

// ④ 화면·서버 연결
{
  const pz = readFileSync(join(ROOT, "src/app/puzzle.jsx"), "utf8");
  const app = readFileSync(join(ROOT, "src/App.jsx"), "utf8");
  const shell = readFileSync(join(ROOT, "src/app/shell.jsx"), "utf8");
  const sql = readFileSync(join(ROOT, "supabase-setup.sql"), "utf8");
  ok(/const lc = isLichessPuzzle\(puzzle\);/.test(pz), "풀이 화면이 Lichess 퍼즐을 구분하지 않음");
  // (BUG-270) 열기 함수는 PuzzleTab의 조기 반환(if (active) return <PuzzleSolver …>)보다 위에 있어야 한다 — 아래에 두면 풀이 화면을 그리는 순간 "정의 전 접근" 오류로 퍼즐 탭이 깨진다.
  const defAt = pz.indexOf("const openNextLichess = async"), retAt = pz.indexOf("\n  if (active) return <PuzzleSolver key=");
  ok(defAt > 0 && retAt > 0 && defAt < retAt, "(BUG-270) openNextLichess가 PuzzleTab의 if (active) return 아래에 정의됨(풀이 화면 진입 시 오류)");
  ok(/if \(lc\) \{ canEdit = false;/.test(pz), "Lichess 퍼즐에서 편집·소셜이 꺼지지 않음(개발자 편집이 다른 퍼즐 번호에 저장될 수 있음)");
  ok(/if \(lc\) return;[^\n]*puzzleFetch|if \(lc\) return;\s*\n\s*setRemoteTree|lc \? null : puzzleFetch/.test(pz) || /if \(lc\) \{ setRemoteTree\(null\); return; \}/.test(pz), "Lichess 퍼즐에서 서버 본문(puzzleFetch)을 받아 트리를 바꿀 수 있음(번호 충돌)");
  ok(/if \(lc\) \{ setCreatorInfo\(null\); return; \}/.test(pz), "Lichess 퍼즐에서 생성자 조회를 함(번호 충돌)");
  ok(/typeof no === "string" && no\.startsWith\("lc:"\)/.test(app) && /lichessPuzzleResult\(/.test(app), "레이팅 이벤트가 Lichess 퍼즐을 서버 RPC로 보내지 않음");
  ok(/export const lichessPuzzleResult = [^\n]*"lichess_puzzle_result"/.test(shell), "shell.jsx에 lichessPuzzleResult가 없음");
  const fn = (sql.match(/function public\.lichess_puzzle_result\([\s\S]*?end; \$\$;/) || [""])[0];
  ok(fn && /from public\.lichess_puzzles where id = p_id/.test(fn) && /from public\.lichess_rating_events where uid = v_uid and id = p_id/.test(fn) && /for update/.test(fn), "lichess_puzzle_result가 반입 표의 레이팅·첫 결과·행 잠금을 쓰지 않음");
  ok(/revoke all on public\.lichess_puzzles from public, anon, authenticated;/.test(sql), "lichess_puzzles 표가 브라우저에 열려 있음");
  // (BUG-271) 정답이 공개된 문제라 결과는 서버가 연 기록(2초 이상)·레이팅 차 500 이내·하루 상승 상한 안에서만 센다
  ok(/from public\.lichess_puzzle_starts where uid = v_uid and id = p_id/.test(fn) && /interval '2 seconds'/.test(fn) && /v_pz > v_me \+ 500/.test(fn), "(BUG-271) lichess_puzzle_result가 연 기록·최소 시간·레이팅 차 제한을 확인하지 않음");
  ok(/_puzzle_gain_cap\(v_uid, v_new - v_me\)/.test(fn) && /'prate:l:' \|\| v_uid, 150, 86400/.test(fn), "(BUG-271) Lichess 결과에 하루 상승 상한·하루 개수 한도가 없음");
  const lineFn = (sql.match(/function public\.puzzle_rating_result\([\s\S]*?end; \$\$;/) || [""])[0];
  ok(/_puzzle_gain_cap\(v_uid, v_new - v_me\)/.test(lineFn), "(BUG-271) 라인 퍼즐 결과에 하루 상승 상한이 없음");
  ok(/if \(myUid\) lichessPuzzleStart\(p\.lichess\.id\)/.test(pz), "(BUG-271) 문제를 열 때 서버에 연 기록을 남기지 않음(로그인 사용자의 결과가 세지지 않음)");
}

if (fails.length) { console.error("✘ check-lichess-puzzles 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log(`✔ check-lichess-puzzles: 변환(상대 실수·문제 수·메이트 대안·테마 이유)·반입 스크립트·조각 파일 ${shipped ? shipped.toLocaleString() + "문제" : "(아직 반입 전)"}·화면/서버 연결`);
