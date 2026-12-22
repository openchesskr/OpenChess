#!/usr/bin/env node
/** (v0.5.5 → v0.8.8 전체 보드로 다시 설계) 플레이 탭 미니게임 버튼 "무한 체크메이트 게임"·"백랭크 러시아워"에서 돌려 재생할 장면 → src/data/hubScenes.json
 *
 *  버튼마다 실제 8×8 보드가 다 보이므로, 장면도 잘라 낸 창이 아니라 보드 전체에서 그대로 성립하는 포지션이다(보이는 기물이 전부).
 *  기물이 서고 움직이는 칸은 이름·레이팅·가운데 육각형에 가리지 않는 칸뿐이다(src/lib/hubStage.js).
 *  - mate: src/data/attackPositions.json(마스터 대국의 메이트)에서 공격 측이 아래로 오게 돌리고(흑 공격이면 180도), 필요하면 좌우로 뒤집는다.
 *    무대 밖 기물은 빼고, 무대 밖에 있던 공격 측 킹은 무대 안 빈칸으로 옮긴다. 그 포지션에서 같은 수순이 합법이고, 상대가 어떻게 받아도
 *    같은 수 안에 메이트이며, 체크메이트로 끝나는 것만 남긴다.
 *  - rush: 게임과 같은 규칙 엔진(src/lib/rushHour.js)으로 8~4랭크에 엉킨 포지션을 만들고, 최소 수 풀이의 모든 움직임이 무대 안인 것만 남긴다.
 *  실행: node scripts/build-hub-scenes.mjs
 */
import fs from "node:fs";
import { Chess } from "chess.js";
import { rushSolve, rushApply } from "../src/lib/rushHour.js";
import { STAGE_COLS, STAGE_ROWS, stageOk } from "../src/lib/hubStage.js";

let seed = 8808;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const ri = (n) => Math.floor(rand() * n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sqOf = (c, r) => "abcdefgh"[c] + (8 - r);
const stageCells = (mode) => { const out = []; for (let r = 0; r < STAGE_ROWS; r++) for (let c = 0; c < STAGE_COLS; c++) if (stageOk(mode, c, r)) out.push([c, r]); return out; };

// 공격 측이 방금 둔 상태(상대 차례)에서 남은 n수 안에 반드시 메이트인가
export function forcedMate(ch, n) {
  if (ch.isCheckmate()) return true;
  if (n <= 0 || ch.isDraw()) return false;
  for (const d of ch.moves()) {
    ch.move(d);
    let ok = false;
    for (const a of ch.moves()) { ch.move(a); ok = forcedMate(ch, n - 1); ch.undo(); if (ok) break; }
    ch.undo();
    if (!ok) return false;
  }
  return true;
}

function mateScenes(want) {
  const A = shuffle(JSON.parse(fs.readFileSync(new URL("../src/data/attackPositions.json", import.meta.url), "utf8")));
  const quota = { 1: Math.round(want * 0.25), 2: Math.round(want * 0.5), 3: want - Math.round(want * 0.25) - Math.round(want * 0.5) };
  const got = { 1: 0, 2: 0, 3: 0 }, out = [];
  for (const [fen, uci, , src] of A) {
    const line = uci.split(" "), n = (line.length + 1) / 2;
    if (!quota[n] || got[n] >= quota[n] || line.some((u) => u.length > 4)) continue;
    const att = fen.split(" ")[1], flip = att === "b", rows = new Chess(fen).board();
    for (const mirror of ri(2) ? [false, true] : [true, false]) {
      const disp = (sq) => { let c = sq.charCodeAt(0) - 97, r = 8 - +sq[1]; if (flip) { c = 7 - c; r = 7 - r; } return [mirror ? 7 - c : c, r]; };
      const moves = line.map((u) => [...disp(u.slice(0, 2)), ...disp(u.slice(2, 4))]);
      if (moves.some((m) => !stageOk("attack", m[0], m[1]) || !stageOk("attack", m[2], m[3]))) continue;
      // 흑 공격 포지션은 180도 돌리면 폰 방향까지 백 공격과 같아진다 — 규칙 확인은 색을 바꿔(공격 = 백) 하고, 그릴 때는 원래 색을 쓴다.
      const real = (x) => (flip ? (x === "w" ? "b" : "w") : x);
      const ch = new Chess(); ch.clear();
      const pieces = []; let attKing = false, defKing = false, kings = true;
      for (const row of rows) for (const x of row) {
        if (!x) continue;
        const [c, r] = disp(x.square);
        if (!stageOk("attack", c, r)) { if (x.type === "k" && x.color !== att) kings = false; continue; }
        if (x.type === "p" && r === 0) continue;
        ch.put({ type: x.type, color: real(x.color) }, sqOf(c, r)); pieces.push([x.color + x.type.toUpperCase(), c, r]);
        if (x.type === "k") { if (x.color === att) attKing = true; else defKing = true; }
      }
      if (!kings || !defKing || pieces.length < 7) continue;
      const tryLine = (extra) => {
        let g;
        try {
          const b = new Chess(ch.fen(), { skipValidation: true }); if (extra) b.put({ type: "k", color: "w" }, sqOf(...extra));
          g = new Chess(b.fen().split(" ")[0] + " w - - 0 1");
          const o = new Chess(b.fen().split(" ")[0] + " b - - 0 1"); if (o.inCheck()) return false;   // 상대가 이미 체크면 불법 포지션
        } catch { return false; }
        for (let i = 0; i < moves.length; i++) {
          const m = moves[i]; let mv = null;
          try { mv = g.move({ from: sqOf(m[0], m[1]), to: sqOf(m[2], m[3]) }); } catch { return false; }
          if (!mv || /[keq]/.test(mv.flags)) return false;
          if (i === 0 && !forcedMate(g, n - 1)) return false;
        }
        return g.isCheckmate();
      };
      let king = null;
      if (attKing) { if (!tryLine(null)) continue; }
      else {
        const occ = new Set([...pieces.map((p) => p[1] + "," + p[2]), ...moves.flatMap((m) => [m[0] + "," + m[1], m[2] + "," + m[3]])]);
        king = stageCells("attack").filter(([c, r]) => r >= 3 && !occ.has(c + "," + r)).reverse().slice(0, 6).find((k) => tryLine(k));
        if (!king) continue;
        pieces.push([att + "K", ...king]);
      }
      // 메이트 순간 킹 칸 — 수순 중에 킹이 움직였을 수 있다
      let k = pieces.find((p) => p[0] === (att === "w" ? "bK" : "wK")).slice(1);
      for (const m of moves) if (m[0] === k[0] && m[1] === k[1]) k = [m[2], m[3]];
      out.push({ p: pieces, m: moves, k, src }); got[n]++;
      break;
    }
    if (out.length >= want) break;
  }
  return out;
}

function rushScenes(want) {
  const out = [], seen = new Set(), cells = stageCells("rush");
  const idx = (c, r) => (7 - r) * 8 + c, loc = (i) => [i & 7, 7 - (i >> 3)];   // 보드 칸 ↔ 엔진 인덱스(rank0*8+file)
  for (let tries = 0; out.length < want && tries < 60000; tries++) {
    const board = new Array(64).fill(null);
    const kc = 4 + ri(3);
    board[idx(kc, 0)] = "bK";
    for (const dc of [-1, 0, 1]) board[idx(kc + dc, 1)] = "bP";
    const empty = (r0) => { const free = cells.filter(([c, r]) => r >= r0 && !board[idx(c, r)]); return free[ri(free.length)]; };
    const hs = empty(2); board[idx(...hs)] = "wR";
    const hero = idx(...hs);
    for (let i = 4 + ri(4); i > 0; i--) { const e = empty(2); if (e) board[idx(...e)] = "w" + "PPPNBR"[ri(6)]; }
    for (let i = 1 + ri(3); i > 0; i--) { const e = empty(1); if (e) board[idx(...e)] = "b" + "NBPR"[ri(4)]; }
    const start = { board, hero };
    const sol = rushSolve(start, 4, 30000);
    if (!sol || sol.par < 3) continue;
    let st = start, ok = true; const moves = [];
    for (const [a, b] of sol.line) {
      const res = rushApply(st, a, b);
      for (const e of res.events) { const f = loc(e.from), t = loc(e.to); if (!stageOk("rush", ...f) || !stageOk("rush", ...t)) ok = false; moves.push([...f, ...t]); }
      st = res.state;
    }
    if (!ok) continue;
    const key = hero + ":" + board.join(","); if (seen.has(key)) continue; seen.add(key);
    const pieces = []; board.forEach((x, i) => { if (x) pieces.push([x, ...loc(i)]); });
    let k = [kc, 0]; for (const m of moves) if (m[0] === k[0] && m[1] === k[1]) k = [m[2], m[3]];
    out.push({ p: pieces, m: moves, k, h: hs });
  }
  return out;
}

const mate = mateScenes(40), rush = rushScenes(24);
fs.writeFileSync(new URL("../src/data/hubScenes.json", import.meta.url), JSON.stringify({ mate, rush }));
console.log("mate", mate.length, "rush", rush.length);
