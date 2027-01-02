// (v0.9.8) 시작 화면 튜토리얼(src/lib/startTour.js)의 포지션과 수가 진짜 체스 규칙에 맞는지 검사한다. 처음 온 사람이 배우는 첫 수이므로 틀리면 안 된다.
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { TOURS, sqXY, tourMove, tourPieces } from "../src/lib/startTour.js";
const fails = [], openings = readFileSync("src/data/openings.json", "utf8");
let moves = 0;
for (const [key, tour] of Object.entries(TOURS)) {
  let g = null, list = null;
  tour.steps.forEach((s, i) => {
    const at = `${key} ${i + 1}단계`, bad = (m) => fails.push(at + ": " + m);
    if (s.fen) { list = tourPieces(s.fen); try { g = new Chess(s.fen + " w - - 0 1"); } catch (e) { bad("FEN 오류 " + e.message); return; } }
    if (!g) { bad("첫 단계에 fen이 없음"); return; }
    const [f0, r0, n] = s.view, seen = (sq) => { const [f, r] = sqXY(sq); return f >= f0 && f < f0 + n && r >= r0 && r < r0 + n; };
    for (const mv of [s.move, s.reply].filter(Boolean)) {
      if (![mv.slice(0, 2), mv.slice(2, 4)].every(seen)) bad(mv + "가 보이는 칸 밖");
      try { g.move({ from: mv.slice(0, 2), to: mv.slice(2, 4) }); moves++; } catch { bad(mv + "는 둘 수 없는 수"); return; }
      list = tourMove(list, mv);
      const want = g.board().flat().filter(Boolean).map((p) => p.square + p.type + p.color).sort().join(), got = list.filter((p) => !p.gone).map((p) => p.sq + p.t + (p.w ? "w" : "b")).sort().join();
      if (want !== got) bad(mv + " 뒤 화면의 기물이 실제와 다름");
    }
    if (g.isCheckmate() !== !!s.mate) bad(s.mate ? "체크메이트가 아님" : "체크메이트인데 표시가 없음");
    if (s.mate) { const k = g.board().flat().find((p) => p && p.type === "k" && p.color === "b"); if (!seen(k.square)) bad("쓰러질 킹이 보이는 칸 밖"); }
    if (key === "puzzle" && s.fen && s.mate) { const one = new Chess(s.fen + " w - - 0 1"); const m = one.moves().filter((x) => x.endsWith("#")); if (m.length !== 1) bad("정답이 하나가 아님: " + m.join(" ")); }
    if (s.label && !openings.includes(`"name":"${s.label}"`)) bad("오프닝 이름 '" + s.label + "'이 사전에 없음");
    if (s.bar && !(s.bar.length === 2 && s.bar.every((v) => v > 0 && v < 1))) bad("bar 값 범위");
  });
}
if (fails.length) { console.error(`✗ check-start-tour 실패 (${fails.length}건)\n  ` + fails.join("\n  ")); process.exit(1); }
console.log(`✔ check-start-tour: 튜토리얼 ${Object.keys(TOURS).length}개의 수 ${moves}개가 모두 규칙에 맞고 체크메이트와 오프닝 이름도 맞음`);
