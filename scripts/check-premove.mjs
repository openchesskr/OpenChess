#!/usr/bin/env node
/** (v0.9.5) 프리무브(src/lib/premove.js) 검사.
 *   ① 무작위 대국: 프리무브로 입력한 수는 체스 규칙(chess.js)에서 합법일 때만 두어지고, 합법인 수는 모두 입력할 수 있다.
 *   ② 여러 개 쌓기, 되잡기, 캐슬링, 승격의 미리보기 보드.
 *   ③ 대국 화면: 내 차례에만 나가고, 못 두게 되면 모두 취소하고, 승격 창이 차례를 넘겨 수를 두지 않는다(BUG-382). */
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { boardOfRoot, epTarget, parseFenFull, startBoard } from "../src/lib/chessRules.js";
import { canPremoveTo, isPromotion, legalSan, premoveBoard, premoveDests } from "../src/lib/premove.js";
const fails = [], need = (ok, msg) => { if (!ok && fails.length < 12) fails.push(msg); };
const rc = (sq) => [8 - +sq[1], "abcdefgh".indexOf(sq[0])], mv = (s, promo) => ({ from: rc(s.slice(0, 2)), to: rc(s.slice(2, 4)), promo });
// ①
let seed = 20270101; const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
let tried = 0, refused = 0;
for (let g = 0; g < 30; g++) {
  const c = new Chess(), sans = [];
  for (let i = 0; i < 90 && !c.isGameOver(); i++) {
    const color = c.turn(), board = boardOfRoot(null, sans), pos = { board, sans, rights: null, ep: epTarget(sans), color };
    const legal = new Map(c.moves({ verbose: true }).map((m) => [m.from + m.to + (m.promotion ? m.promotion.toUpperCase() : ""), m.san]));
    for (const key of legal.keys()) { const m = mv(key); need(canPremoveTo(board, m.from, m.to, color), "합법인 수를 프리무브로 입력할 수 없음: " + key + " / " + c.fen()); }
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) for (const to of premoveDests(board, r, f, color)) {
      const promo = isPromotion(board, [r, f], to) ? "N" : undefined;
      const key = "abcdefgh"[f] + (8 - r) + "abcdefgh"[to[1]] + (8 - to[0]) + (promo || ""), got = legalSan(pos, { from: [r, f], to, promo }), want = legal.get(key) || null;
      tried++; if (!want) refused++;
      // 핀에 걸린 기물까지 세어 출발 파일을 더 적는 표기(Nfxe5)는 서버도 같은 수로 읽으므로 같은 수로 본다
      const same = got === want || (!!got && !!want && new Chess(c.fen()).move(got).san === want);
      need(same, "프리무브 " + key + ": 규칙 " + want + ", 화면 " + got + " / " + c.fen());
    }
    const all = [...legal.values()], san = all[rnd(all.length)]; c.move(san); sans.push(san);
  }
}
need(tried > 20000 && refused > 1000, "무작위 대국 시험이 너무 적음 " + tried + "/" + refused);
// ②
const at = (b, sq) => { const [r, c] = rc(sq), p = b[r][c]; return p ? p.c + p.t : ""; };
const s0 = startBoard(), line = [mv("g1f3"), mv("g2g3"), mv("f1g2"), mv("e1g1")];
for (let i = 0; i < line.length; i++) need(canPremoveTo(premoveBoard(s0, line.slice(0, i), "w"), line[i].from, line[i].to, "w"), (i + 1) + "번째 프리무브를 이어서 입력할 수 없음");
const b1 = premoveBoard(s0, line, "w");
need(at(b1, "g1") === "wK" && at(b1, "f1") === "wR" && at(b1, "h1") === "" && at(b1, "e1") === "" && at(b1, "g2") === "wB", "이어 둔 프리무브와 캐슬링의 미리보기가 다름");
need(at(s0, "g1") === "wN", "미리보기가 실제 보드를 바꿈");
need(canPremoveTo(s0, rc("d1"), rc("d2"), "w"), "내 기물이 있는 칸(되잡기)에 입력할 수 없음");
need(!canPremoveTo(s0, rc("e7"), rc("e5"), "w") && !canPremoveTo(s0, rc("e2"), rc("e5"), "w"), "상대 기물이나 움직일 수 없는 모양을 입력할 수 있음");
const pf = parseFenFull("8/P6k/8/8/8/8/8/K7 b - - 0 1").board;
need(at(premoveBoard(pf, [mv("a7a8", "N")], "w"), "a8") === "wN", "승격 미리보기가 고른 기물이 아님");
need(at(premoveBoard(pf, [mv("b7b8", "Q"), mv("a1b1")], "w"), "b1") === "wK", "잡힌 기물의 프리무브 때문에 뒤 수가 보이지 않음");
// ③
const src = readFileSync(new URL("../src/app/play.jsx", import.meta.url), "utf8"), part = (a, b) => { const i = src.indexOf(a); return i < 0 ? "" : src.slice(i, src.indexOf(b, i)); };
const fire = part("// 내 차례가 되면 첫 프리무브를 둔다", "const addPremove");
need(/if \(!userToMove \|\| !premoves\.length\) return;/.test(fire) && /const san = legalSan\(/.test(fire) && /if \(!san\) \{ clearPremoves\(\); return; \}/.test(fire), "프리무브를 내 차례에 합법인지 확인하고 두지 않음");
need(/sans\.length <= last\.ply\) return;/.test(fire), "늦게 도착한 예전 수순에서 다음 프리무브가 나갈 수 있음");
need(/if \(step !== "playing" \|\| result\) \{ clearPremoves\(\)/.test(fire), "대국이 끝나도 프리무브가 남음");
const promo = part("const completePromo", "const onSquareClick");
need(/if \(!userToMove\) \{[^\n]*return; \}/.test(promo) && /legalSan\(/.test(promo), "BUG-382: 승격을 확정할 때 차례와 합법성을 확인하지 않음");
need(/if \(!keepSel\) \{[^}]*setPromoPrompt\(null\)/.test(part("const go = useCallback", "sendMoveReliably")), "BUG-382: 수를 둬도 승격 창이 남음");
if (fails.length) { console.error("✖ check-premove:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-premove: 무작위 대국의 프리무브 " + tried + "개가 체스 규칙과 일치(" + refused + "개는 취소), 쌓기·되잡기·캐슬링·승격 확인");
