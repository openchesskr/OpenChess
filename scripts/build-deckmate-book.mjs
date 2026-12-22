#!/usr/bin/env node
/**
 * (v0.8.7, 사용자 요청) 데크메이트 이론 카드 데이터 → src/data/deckmateBook.js
 *  오프닝 트리 스냅샷(src/data/snapTree.js, 포지션마다 많이 두는 수 상위 몇 개)을 포지션 키(bookPositionKey의 해시) → 이론 수 목록(많이 두는 순)으로 접는다.
 *  데크메이트 상태에는 수순이 없고 FEN만 있어(카드 교체로 차례를 넘기면 수순도 어긋난다) 포지션으로 찾는다. 서로 다른 수순이 같은 포지션이면 수를 합친다.
 *  사용: node scripts/build-deckmate-book.mjs   (snapTree.js를 새로 받으면 다시 돌린다. check-deckmate가 어긋나면 알려 준다)
 */
import { writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { SNAP } from "../src/data/snapTree.js";
import { bookPositionKey, ecoHash } from "../src/lib/ecoHash.js";

export function buildDeckmateBook(tree) {
  const map = new Map();
  for (const [line, node] of Object.entries(tree)) {
    const c = new Chess();
    let ok = true;
    for (const san of line ? line.split(" ") : []) { try { c.move(san); } catch { ok = false; break; } }
    if (!ok) continue;
    const key = ecoHash(bookPositionKey(c.fen()));
    const list = map.get(key) || [];
    for (const m of node.moves || []) {
      if (m.book === false) continue;
      try { const t = new Chess(c.fen()); const mv = t.move(m.san); if (!list.includes(mv.san)) list.push(mv.san); } catch { /* 불법 수는 버림 */ }
    }
    if (list.length) map.set(key, list);
  }
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => k + ":" + v.join(",")).join("|");
}

if (import.meta.url === "file://" + process.argv[1]) {
  const data = buildDeckmateBook(SNAP.tree);
  const out = "// (v0.8.7) 데크메이트 이론 카드 데이터 — scripts/build-deckmate-book.mjs가 src/data/snapTree.js에서 만든다. 손으로 고치지 말 것.\n" +
    "// 형식: \"포지션 해시:이론 수,이론 수,…|…\" (해시는 src/lib/ecoHash.js ecoHash(bookPositionKey(fen)), 수는 많이 두는 순)\n" +
    "export const DM_BOOK_DATA = " + JSON.stringify(data) + ";\n";
  writeFileSync(new URL("../src/data/deckmateBook.js", import.meta.url), out);
  console.log("데크메이트 이론 포지션", data.split("|").length, "개,", (out.length / 1024).toFixed(1), "KB → src/data/deckmateBook.js");
}
