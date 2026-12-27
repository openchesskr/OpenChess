// 화면 캡처 → 기물 배치. 보드 찾기 순서와 판단 기준은 @scoriiu/fenshot 0.1.6의 recognize.js(MIT)를 따르고, 칸 분류에 모델 둘을 쓰는 부분은 OpenChess에서 더한 것이다.
//  브라우저(worker.js)와 검사 스크립트(scripts/check-board-scan.mjs)가 같은 코드를 쓴다.
import { boardness, findBlurredBoardCandidates, findChessboardCorners, snapCorners } from "./detect.js";
import { extractTiles } from "./tiles.js";
import { classifyTiles } from "./net.js";

export const SURE = 0.7;            // 칸의 확신이 이보다 낮으면 확인 화면에서 표시한다
const SETTLED_BOARDNESS = 0.8, CONTEST_MARGIN = 0.03, MAX_PASSES = 3, LABELS = "1KQRBNPkqrbnp";

function readProbs(probs) {
  const squares = [], confidence = [];
  // 모델의 칸 순서는 그림의 왼쪽 아래부터, 여기서는 왼쪽 위부터(화면 순서)로 바꾼다.
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    const at = ((7 - row) * 8 + col) * 13; let best = 0;
    for (let k = 1; k < 13; k++) if (probs[at + k] > probs[at + best]) best = k;
    squares.push(LABELS[best]); confidence.push(probs[at + best]);
  }
  // 확신이 낮은 칸이 흔치 않은 개수(퀸 2개, 룩, 비숍, 나이트 3개, 킹 2개)를 만들면 다음 후보를 쓴다. 화살표가 비숍을 덮어 퀸처럼 보이는 경우. 확신은 낮은 채로 두어 확인 화면에 표시된다.
  for (let i = 0; i < 64; i++) {
    const max = { K: 1, Q: 1, R: 2, B: 2, N: 2, P: 8 }[squares[i].toUpperCase()];
    const lastRow = max === 8 && (i < 8 || i > 55);   // 폰은 양 끝 줄에 있을 수 없다
    if (confidence[i] >= SURE || !max || (!lastRow && squares.filter((c) => c === squares[i]).length <= max)) continue;
    const at = ((7 - (i >> 3)) * 8 + (i % 8)) * 13, now = LABELS.indexOf(squares[i]); let next = now ? 0 : 1;
    for (let k = 1; k < 13; k++) if (k !== now && probs[at + k] > probs[at + next]) next = k;
    if (lastRow || probs[at + next] >= 0.15) squares[i] = LABELS[next];
  }
  return { squares: squares.join(""), confidence, min: Math.min(...confidence), mean: confidence.reduce((a, b) => a + b, 0) / 64 };
}

const reader = (net) => (gray, corners) => ({ ...readProbs(classifyTiles(net, extractTiles(gray, corners))), corners });

const count = (s, ch) => s.split(ch).length - 1;
const plausible = (r) => count(r.squares, "K") === 1 && count(r.squares, "k") === 1;
const pickBest = (reads) => reads.reduce((m, r) => (!m || r.mean > m.mean ? r : m), null);
const sameBox = (a, b) => a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;

/** 찾은 자리를 안쪽 격자선 7개에 맞춰 다듬는다. 색칠된 칸, 화살표, 옆의 평가 막대 때문에 칸의 10%쯤 어긋난 자리가 자주 나오고, 그러면 기물을 잘못 읽는다. */
export function alignToGrid(gray, box) {
  const { data, width: W, height: H } = gray, clip = (v, m) => Math.max(1, Math.min(m - 1, Math.round(v)));
  const axis = (a0, a1, b0, b1, vertical) => {
    const size = a1 - a0, cell = size / 8, lim = vertical ? W : H, from = clip(b0, vertical ? H : W), to = clip(b1, vertical ? H : W), lo = clip(a0 - cell, lim), hi = clip(a1 + cell, lim), edge = new Float32Array(lim + 2);
    for (let i = lo; i <= hi && i < lim; i++) { let sum = 0; for (let j = from; j < to; j++) { const p = vertical ? j * W + i : i * W + j; sum += Math.min(40, Math.abs(data[p] - data[p - (vertical ? 1 : W)])); } edge[i] = sum; }
    let best = null;
    for (let grow = -0.02; grow <= 0.0201; grow += 0.0025) for (let off = -0.2 * cell; off <= 0.2 * cell; off += 0.5) {
      const z = size * (1 + grow), at = a0 + off - (z - size) / 2; let sum = 0;
      for (let k = 1; k < 8; k++) { const i = Math.round(at + (z * k) / 8); if (i > 0 && i < lim) sum += Math.max(edge[i], edge[i - 1] * 0.98, edge[i + 1] * 0.98); }
      if (!best || sum > best.sum) best = { sum, at, z };
    }
    return best;
  };
  const x = axis(box.x0, box.x1, box.y0, box.y1, true), y = axis(box.y0, box.y1, box.x0, box.x1, false);
  return { x0: x.at, y0: y.at, x1: x.at + x.z, y1: y.at + y.z };
}
/** 바로 보이는 자리 몇 곳. 대부분의 캡처는 첫 자리에서 끝난다. */
function firstBoxes(gray) {
  const found = findChessboardCorners(gray); if (!found) return [];
  const s = snapCorners(gray, found), out = [];
  for (const b of [alignToGrid(gray, found), found, s]) if (!out.some((o) => sameBox(o, b))) out.push(b);
  return out;
}
const settled = (gray, r) => !!r && r.min >= SURE && plausible(r) && boardness(gray, r.corners) >= SETTLED_BOARDNESS;

function scanOnce(gray, read, boxes = firstBoxes(gray)) {
  const reads = boxes.map((c) => read(gray, c)), first = pickBest(reads);
  if (settled(gray, first)) return { ...first, reliable: true };
  for (const c of findBlurredBoardCandidates(gray, boxes)) reads.push(read(gray, c));
  const best = pickBest(reads);
  if (!best) return null;
  const contested = reads.some((r) => r.squares !== best.squares && r.mean >= best.mean - CONTEST_MARGIN);
  return { ...best, reliable: best.min >= SURE && !contested };
}

/** 찾은 자리를 단색으로 덮어 다음 번에는 다른 보드를 찾게 한다(페이지 장식용 빈 보드 등). */
function mask(gray, b) {
  const data = Float32Array.from(gray.data), x0 = Math.max(0, Math.floor(b.x0)), x1 = Math.min(gray.width, Math.ceil(b.x1));
  for (let y = Math.max(0, Math.floor(b.y0)); y < Math.min(gray.height, Math.ceil(b.y1)); y++) data.fill(128, y * gray.width + x0, y * gray.width + x1);
  return { ...gray, data };
}

function recognizeWith(gray, read) {
  let work = gray, fallback = null;
  for (let i = 0; i < MAX_PASSES; i++) {
    const r = scanOnce(work, read);
    if (!r) break;
    if (plausible(r)) return r;
    if (!fallback || (count(fallback.squares, "1") === 64 && count(r.squares, "1") < 64)) fallback = r;
    work = mask(work, r.corners);
  }
  return fallback && { ...fallback, reliable: false };
}

/** general: 여러 사이트의 기물을 아는 모델, openchess: OpenChess 스킨 전용 모델(모르는 기물에는 낮은 확신을 내도록 학습했다). 앞의 것이 자신 없을 때만 뒤의 것으로 다시 읽어 더 확신하는 쪽을 쓴다.
 *  @returns {{squares: string, confidence: number[], corners: object, reliable: boolean} | null} squares는 그림 그대로의 64칸(왼쪽 위부터, 빈칸은 1) */
export function recognizeBoard(gray, { general, openchess }) {
  const boxes = firstBoxes(gray), memo = (read) => { const seen = new Map(); return (g, c) => { if (g !== gray) return read(g, c); const k = [c.x0, c.y0, c.x1, c.y1].join(); if (!seen.has(k)) seen.set(k, read(g, c)); return seen.get(k); }; };
  const readGeneral = memo(reader(general)), readOpenchess = memo(reader(openchess));   // 같은 자리를 다시 계산하지 않는다
  for (const read of [readGeneral, readOpenchess]) { const r = boxes.length ? read(gray, boxes[0]) : null; if (settled(gray, r)) return { ...r, reliable: true }; }
  if (boxes.length) {   // 자리는 분명한데 몇 칸만 애매하면(화살표, 표식) 다른 자리를 더 찾지 않고 그 칸을 표시해 돌려준다
    const a = readGeneral(gray, boxes[0]), b = readOpenchess(gray, boxes[0]), r = b.mean > a.mean ? b : a;
    if (plausible(r) && r.mean >= 0.93 && boardness(gray, r.corners) >= 0.9) return { ...r, reliable: false };
  }
  for (const read of [readGeneral, readOpenchess]) { const r = pickBest(boxes.map((c) => read(gray, c))); if (settled(gray, r)) return { ...r, reliable: true }; }
  const a = recognizeWith(gray, readGeneral);
  if (a && a.reliable) return a;
  const b = recognizeWith(gray, readOpenchess), r = !a || (b && plausible(b) && b.mean > a.mean) ? b : a;
  return r && !plausible(r) && r.mean < 0.8 ? null : r;   // 보드가 아닌 곳을 읽은 것: 엉뚱한 배치 대신 자리를 직접 맞추게 한다
}
/** 자리를 정해 준 경우: 두 모델로 그 자리만 읽는다. */
export function readBoardAt(gray, corners, { general, openchess }) {
  const a = reader(general)(gray, corners), b = a.min >= SURE ? null : reader(openchess)(gray, corners);
  return { ...(b && b.mean > a.mean ? b : a), reliable: false };
}

/** 폰은 백이 아래, 흑이 위에 많다. 반대로 읽혔으면 흑 쪽에서 본 화면이다. 폰이 한쪽이라도 없으면 백 쪽으로 본다. */
export function looksFlipped(squares) {
  const mean = (ch) => { const rows = [...squares].flatMap((c, i) => (c === ch ? [i >> 3] : [])); return rows.length ? rows.reduce((a, b) => a + b, 0) / rows.length : null; };
  const w = mean("P"), b = mean("p");
  return w != null && b != null && w < b;
}
export const flipSquares = (s) => [...s].reverse().join("");

/** 64칸(백이 아래) + 차례 → FEN. 캐슬링 권리는 킹과 룩이 처음 자리에 있을 때만 준다. */
export function squaresToFen(s, turn) {
  const rows = s.match(/.{8}/g).map((r) => r.replace(/1+/g, (m) => m.length)).join("/");
  const at = (i, ch) => s[i] === ch, castle = (at(60, "K") && at(63, "R") ? "K" : "") + (at(60, "K") && at(56, "R") ? "Q" : "") + (at(4, "k") && at(7, "r") ? "k" : "") + (at(4, "k") && at(0, "r") ? "q" : "");
  return rows + " " + turn + " " + (castle || "-") + " - 0 1";
}

/** 적용할 수 있는 배치인지. 문제가 있으면 종류를 돌려준다. */
export function squaresProblem(s) {
  if (count(s, "K") !== 1 || count(s, "k") !== 1) return "king";
  return /[Pp]/.test(s.slice(0, 8) + s.slice(56)) ? "pawn" : null;
}
