// (v0.9.4) 링크 미리보기 카드의 그림. 스토어 대표 이미지(storeArt.js)와 같은 2D 기물, 같은 크림·갈색·금색만 쓴다. 카드마다 630×630 그림 하나와 바탕색이 있다.
import { C, KNIGHT, piece, tiles } from "../../src/lib/storeArt.js";
import { POSTER, S, R, O, D, T, seq, board, half, star, arrow, P, quarter, tilt } from "../../src/lib/posterArt.js";
const { cr, cr2, tan, br, dk, dk2, go, go2, rd } = C;

/** 카드 → { bg: 왼쪽 바탕, ink: 문구, tag: 이름표 바탕, tagInk, art: 630×630 그림 } */
const light = { bg: cr, ink: dk, tag: dk, tagInk: cr }, dark = { bg: dk, ink: cr, tag: go, tagInk: dk }, gold = { bg: go, ink: dk, tag: dk, tagInk: cr }, brown = { bg: br, ink: cr, tag: cr, tagInk: dk }, sand = { bg: cr2, ink: dk, tag: br, tagInk: cr };
export const ART = {
  home: { ...light, full: () => `<svg viewBox="0 -6 1024 512" preserveAspectRatio="none" width="1200" height="630">${tiles()}</svg>` },
  // 평가 막대와 최선의 수 화살표
  analysis: { ...dark, art: POSTER.analysis },
  // 첫 수에서 갈라지는 가지
  openings: { ...light, art: () => { const lv = [[[60, 315]], [[230, 135], [230, 315], [230, 495]], [[415, 60], [415, 180], [415, 315], [415, 450], [415, 570]]], link = [[0, 0, 0], [0, 0, 1], [0, 0, 2], [1, 0, 0], [1, 0, 1], [1, 1, 2], [1, 2, 3], [1, 2, 4]];
    const box = (x, y, s, f, t, a, b) => R(x, y - s / 2, s, s, f) + P(t, x, y - s / 2, s, a, b);
    return R(0, 0, 630, 630, br) + quarter(420, 0, 210, 1, tan) + quarter(420, 420, 210, 2, go) + link.map(([l, i, j]) => { const [x1, y1] = lv[l][i], [x2, y2] = lv[l + 1][j], a = x1 + (l ? 90 : 110), m = (a + x2) / 2; return D(`M${a} ${y1 - 13}C${m} ${y1 - 13} ${m} ${y2 - 5} ${x2} ${y2 - 5}V${y2 + 5}C${m} ${y2 + 5} ${m} ${y1 + 13} ${a} ${y1 + 13}z`, l && i !== 1 ? cr2 : go); }).join("")
      + box(60, 315, 120, go, "pawn", dk, dk2) + box(230, 135, 100, cr, "knight", br, dk) + box(230, 315, 100, dk, "bishop", go, go2) + box(230, 495, 100, cr2, "pawn", br, dk)
      + [["bishop", cr2, br, dk], ["queen", dk, cr, tan], ["rook", go, dk, dk2], ["knight", dk, go, go2], ["pawn", cr, br, dk]].map(([t, f, a, b], i) => box(415, lv[2][i][1], 92, f, t, a, b)).join(""); } },
  // 햇살 앞에 선 왕과 월계수
  masters: { ...gold, art: () => R(0, 0, 630, 630, dk) + seq(12).map((i) => { const a = (i * 30 - 90) * Math.PI / 180, b = a + Math.PI / 12, q = 620; return D(`M315 330L${315 + q * Math.cos(a)} ${330 + q * Math.sin(a)}L${315 + q * Math.cos(b)} ${330 + q * Math.sin(b)}z`, i % 2 ? br : "#4A2E1A"); }).join("") + half(315, 330, 215, go, go2)
    + [-1, 1].map((s) => seq(8).flatMap((i) => [-1, 1].map((o) => { const f = 48 + i * 14, t = f * Math.PI / 180, q = 252 + o * 17, x = 315 + s * q * Math.sin(t), y = 330 + q * Math.cos(t); return tilt(s * (90 - f + o * 30), x, y, D(`M${x} ${y - 33}Q${x - 25} ${y} ${x} ${y + 33}z`, cr) + D(`M${x} ${y - 33}Q${x + 25} ${y} ${x} ${y + 33}z`, tan)); })).join("")).join("") + R(150, 540, 330, 90, tan) + R(315, 540, 165, 90, "#A8845A") + R(150, 540, 330, 12, cr2) + piece("king", 85, 126, 4.6, cr, cr2) },
  // 훈장 아홉 칸
  achievements: { ...brown, art: () => { const f = [[dk, 0], [cr2, 1], [go, 2], [cr, 3], [br, 4], [dk, 5], [go, 6], [dk, 7], [cr2, 8]]; return f.map(([bg, i]) => { const x = (i % 3) * 210, y = ((i / 3) | 0) * 210, c = x + 105, m = y + 105; const L = bg === dk || bg === br; const a = L ? go : br, b = L ? go2 : dk;
    const g = [() => half(c, m, 74, a, b) + star(c, m, 48, cr, cr2), () => D(`M${c} ${y + 28}L${c - 70} ${y + 52}V${m + 8}Q${c - 62} ${m + 62} ${c} ${y + 184}z`, a) + D(`M${c} ${y + 28}L${c + 70} ${y + 52}V${m + 8}Q${c + 62} ${m + 62} ${c} ${y + 184}z`, b) + P("rook", c - 50, y + 44, 100, cr, cr2), () => D(`M${c} ${y + 28}L${c - 62} ${m}L${c} ${y + 182}z`, dk) + D(`M${c} ${y + 28}L${c + 62} ${m}L${c} ${y + 182}z`, dk2) + D(`M${c} ${y + 28}L${c - 62} ${m}H${c}z`, br),
      () => D(`M${c - 60} ${y + 20}H${c - 14}L${c + 8} ${m}H${c - 34}z`, rd) + D(`M${c + 60} ${y + 20}H${c + 14}L${c - 8} ${m}H${c + 34}z`, "#7E3320") + half(c, m + 34, 52, go, go2) + star(c, m + 34, 32, cr, cr2), () => piece("queen", x + 15, y + 8, 1.8, cr, cr2), () => star(c, m + 4, 84, go, go2),
      () => D(`M${c - 58} ${y + 34}H${c}V${m + 38}Q${c - 58} ${m + 30} ${c - 58} ${y + 34}z`, dk) + D(`M${c + 58} ${y + 34}H${c}V${m + 38}Q${c + 58} ${m + 30} ${c + 58} ${y + 34}z`, dk2) + R(c - 9, m + 30, 18, 34, dk) + R(c - 40, m + 60, 80, 20, dk) + star(c, y + 80, 26, go, cr), () => half(c, m, 74, cr, cr2) + P("knight", c - 52, m - 56, 104, br, dk), () => D(`M${c - 76} ${y + 58}L${c - 38} ${m}L${c} ${y + 38}V${y + 166}H${c - 64}z`, go) + D(`M${c + 76} ${y + 58}L${c + 38} ${m}L${c} ${y + 38}V${y + 166}H${c + 64}z`, go2) + O(c, y + 142, 11, cr)][i];
    return R(x, y, 210.5, 210.5, bg) + g(); }).join(""); } },
  // 같은 나이트, 아홉 가지 옷
  skins: { ...sand, art: () => [[dk, cr, tan], [go, dk, dk2], [cr, br, dk], [br, go, go2], [cr2, rd, "#7E3320"], [dk, go, go2], [tan, cr, cr2], [dk2, tan, br], [go, cr, cr2]].map(([f, a, b], i) => { const x = (i % 3) * 210, y = ((i / 3) | 0) * 210; return R(x, y, 210.5, 210.5, f) + piece("knight", x + 11, y + 6, 1.88, a, b); }).join("") },
  // 체스판에서 빠져나온 퍼즐 조각
  puzzle: { ...gold, art: POSTER.puzzle },
  // 마주 앉은 두 폰의 말풍선
  social: { ...light, art: () => R(0, 0, 315, 630, br) + R(315, 0, 315, 630, go) + piece("pawn", -28, 210, 3.7, cr, cr2, 24) + piece("pawn", 288, 210, 3.7, dk, dk2, 24)
    + D("M52 62H282V206H150L104 252V206H52z", cr) + D("M167 62H282V206H167z", cr2) + star(167, 134, 48, go, go2) + `<g transform="translate(0 -54)">${D("M352 128H582V272H530V318L484 272H352z", dk)}${D("M467 128H582V272H530V318L484 272H467z", dk2)}${D("M467 246L415 194A30 30 0 0 1 467 170z", rd)}${D("M467 246L519 194A30 30 0 0 0 467 170z", "#7E3320")}</g>` },
  // 계단을 오르는 폰, 끝에는 퀸
  learn: { ...light, art: POSTER.learn },
  // 맞서는 두 왕
  play: { ...dark, art: POSTER.play },
  // 대국 시계
  standard: { ...sand, art: () => { const dial = (x, a, h, m) => O(x, 356, 112, dk2) + half(x, 356, 98, cr, cr2) + seq(12).map((i) => tilt(i * 30, x, 356, R(x - 4, 268, 8, i % 3 ? 12 : 24, br))).join("") + tilt(h, x, 356, D(`M${x - 9} 362L${x} 296L${x + 9} 362z`, dk)) + tilt(m, x, 356, D(`M${x - 7} 364L${x} 274L${x + 7} 364z`, a)) + O(x, 356, 11, dk);
    return R(0, 0, 630, 630, br) + R(0, 520, 630, 110, dk) + R(36, 210, 558, 318, go, 26) + D("M315 210H568A26 26 0 0 1 594 236V502A26 26 0 0 1 568 528H315z", go2) + R(110, 128, 120, 60, cr, 12) + R(150, 186, 40, 26, cr2) + R(400, 164, 120, 46, dk, 12) + dial(172, rd, 60, 0) + dial(458, rd, -40, 100) + R(66, 528, 90, 24, dk2) + R(474, 528, 90, 24, dk2); } },
  // 부채처럼 펼친 카드
  deckmate: { ...dark, art: () => { const card = (g, f, e, t, a, b, l) => tilt(g, 315, 760, R(190, 130, 250, 372, e, 24) + R(202, 142, 226, 348, f, 16) + piece(t, 215, 214, 2, a, b) + T(230, 196, 46, a, l)); return R(0, 0, 630, 630, br) + quarter(0, 0, 315, 0, "#5A3A24") + quarter(315, 315, 315, 2, go) + `<g transform="translate(88 100) scale(.72)">` + card(-31, cr2, dk, "pawn", br, dk, "P") + card(-10.5, dk, go, "bishop", go, go2, "B") + card(10.5, go, dk, "knight", dk, dk2, "N") + card(31, cr, rd, "queen", br, dk, "Q") + "</g>"; } },
  // 좌표가 적힌 판, 빛나는 e4
  coord: { ...brown, art: () => { const s = 140, x = 70, y = -0; return R(0, 0, 630, 630, dk) + board(x, y, 4, s, cr2, tan, 4) + ["c", "d", "e", "f"].map((c, i) => T(x + s * (i + .5), 612, 40, go, c)).join("") + [6, 5, 4, 3].map((n, i) => T(35, y + s * (i + .5) + 14, 40, go, n)).join("") + R(x + 2 * s, y + 2 * s, s, s, go) + D(`M${x + 2 * s} ${y + 3 * s}H${x + 3 * s}V${y + 2 * s}z`, go2) + T(x + 2.5 * s, y + 2.5 * s + 22, 68, dk, "e4")
    + [[2, 2, 0], [3, 2, 90], [3, 3, 180], [2, 3, 270]].map(([c, r, g]) => { const X = x + c * s, Y = y + r * s; return tilt(g, X, Y, D(`M${X - 18} ${Y - 18}H${X + 34}V${Y - 2}H${X - 2}V${Y + 34}H${X - 18}z`, dk)); }).join(""); } },
  // ㄱ자 발자국과 깃발
  knight: { ...light, art: () => { const b = [[1, 4], [4, 3], [2, 0], [0, 1], [5, 4], [4, 1]], hop = [[0, 5], [1, 3], [3, 2], [5, 1]]; const c = (v) => v * S + S / 2; return board(0, 0, 6, S, cr2, tan) + b.map(([x, y]) => R(x * S, y * S, S, S, dk) + D(`M${x * S} ${(y + 1) * S}L${(x + 1) * S} ${y * S}V${(y + 1) * S}z`, dk2)).join("")
    + hop.slice(1).map(([x, y], i) => { const [px, py] = hop[i], w = 11, vert = Math.abs(y - py) === 2; const X1 = c(px), Y1 = c(py), X2 = c(x), Y2 = c(y); return vert ? R(X1 - w, Math.min(Y1, Y2) - w, w * 2, Math.abs(Y2 - Y1) + w * 2, br) + R(Math.min(X1, X2) - w, Y2 - w, Math.abs(X2 - X1) + w * 2, w * 2, br) : R(Math.min(X1, X2) - w, Y1 - w, Math.abs(X2 - X1) + w * 2, w * 2, br) + R(X2 - w, Math.min(Y1, Y2) - w, w * 2, Math.abs(Y2 - Y1) + w * 2, br); }).join("") + hop.slice(1, 3).map(([x, y]) => half(c(x), c(y), 27, go, go2)).join("") + R(5 * S, S, S, S, go)
    + D(`M${5 * S + 30} ${S + 14}H${5 * S + 40}V${2 * S - 10}H${5 * S + 30}z`, dk) + D(`M${5 * S + 40} ${S + 16}L${5 * S + 92} ${S + 36}L${5 * S + 40} ${S + 58}z`, rd) + R(0, 5 * S, S, S, go) + piece("knight", -26, 5 * S - 72, 1.86, br, dk); } },
  // 무한 고리와 쓰러진 왕
  endless: { ...gold, art: () => { const L = 165, G = 465, cy = 262, q = 118, w = 31, al = Math.acos((2 * q) / (G - L)), arc = [], mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    for (let i = 0; i <= 60; i++) { const t = al + (i / 60) * (2 * Math.PI - 2 * al); arc.push([L + q * Math.cos(t), cy + q * Math.sin(t)]); }   // 왼쪽 고리. 두 원의 안쪽 접선이 가운데서 엇갈린다
    const other = arc.map(([x, y]) => [630 - x, y]).reverse(), a = arc[0], b = arc[60], c = other[0], d = other[60];
    const p = [...arc, mix(b, d, .5), ...[...other].reverse(), mix(c, a, .5)], N = p.length;   // 왼쪽 고리, 엇갈림, 오른쪽 고리, 엇갈림을 한 줄로 이은 닫힌 길
    const n = p.map((_, i) => { const u = p[(i + N - 1) % N], v = p[(i + 1) % N], l = Math.hypot(v[0] - u[0], v[1] - u[1]); return [-(v[1] - u[1]) / l * w, (v[0] - u[0]) / l * w]; });
    const band = (from, to, f) => { const k = []; for (let i = from; i <= to; i++) k.push(i % N); return D("M" + [...k.map((i) => [p[i][0] + n[i][0], p[i][1] + n[i][1]]), ...k.reverse().map((i) => [p[i][0] - n[i][0], p[i][1] - n[i][1]])].map((v) => v.map((x) => x.toFixed(1)).join(" ")).join("L") + "z", f); };
    return R(0, 0, 630, 630, dk) + band(0, 31, go2) + band(30, 61, go) + band(61, 92, cr2) + band(92, 123, cr) + band(123, 125, go2)
      + piece("king", 105, 200, 1.2, cr, cr2) + tilt(82, 465, 266, piece("king", 405, 203, 1.2, go, go2)) + R(165, 470, 300, 100, br, 50) + T(315, 544, 68, cr, "3:00") + [40, 100, 530, 590].map((x, i) => star(x, 520, 20, i % 2 ? go : cr2, i % 2 ? go2 : tan)).join(""); } },
  // 막힌 길을 빠져나가는 룩
  rush: { ...sand, art: () => { const car = (x, y, w, h, a, b, t) => R(x * S + 7, y * S + 7, w * S - 14, h * S - 14, a, 18) + (w > h ? D(`M${x * S + 7} ${(y + .5) * S}H${(x + w) * S - 7}V${(y + h) * S - 25}a18 18 0 0 1 -18 18H${x * S + 25}a18 18 0 0 1 -18 -18z`, b) : D(`M${(x + .5) * S} ${y * S + 7}H${(x + 1) * S - 25}a18 18 0 0 1 18 18V${(y + h) * S - 25}a18 18 0 0 1 -18 18H${(x + .5) * S}z`, b)) + (t ? P(t, (x + w / 2) * S - 44, (y + h / 2) * S - 44, 88, dk, dk2) : ""); return board(0, 0, 6, S, "#5A3A24", "#4A2E1A") + R(3 * S, 0, S, 4 * S, br)
    + R(0, 0, 630, S, dk) + P("king", 4 * S, 0, S, cr2, tan) + arrow(3.5 * S, 3.7 * S, 3.5 * S, 18, 38, go, go2)
    + car(0, 1, 3, 1, cr, cr2, "pawn") + car(4, 1, 1, 2, tan, "#A8845A", "knight") + car(5, 1, 1, 3, cr, cr2, "pawn") + car(0, 2, 1, 2, rd, "#7E3320", "bishop") + car(1, 2, 2, 1, tan, "#A8845A", "knight") + car(1, 3, 1, 2, cr2, tan, "queen") + car(4, 4, 2, 1, rd, "#7E3320", "pawn") + car(0, 5, 3, 1, tan, "#A8845A", "bishop") + car(4, 5, 2, 1, cr, cr2, "pawn") + car(3, 3.6, 1, 2.4, go, go2) + piece("rook", 3 * S - 5, 4.25 * S, 1.15, dk, dk2); } },
  // 형세 그래프와 수 등급
  review: { ...light, art: () => { const pt = [[0, 330], [90, 300], [180, 350], [262, 214], [350, 250], [430, 420], [520, 300], [630, 96]], line = pt.map((p) => p.join(" ")).join("L"); const badge = (x, y, r, a, b, t, i = cr) => D(`M${x - 7} ${y}L${x} ${y + r + 34}L${x + 7} ${y}z`, a) + O(x, y, r + 8, cr) + half(x, y, r, a, b) + (t === "*" ? star(x, y, r * .62, i, cr2) : T(x, y + r * .4, r * 1.16, i, t)); return R(0, 0, 630, 630, dk) + D(`M${line}V630H0z`, cr2) + pt.slice(1).map((p, i) => D(`M${pt[i].join(" ")}L${p.join(" ")}V630H${pt[i][0]}z`, i % 2 ? cr2 : cr)).join("") + R(0, 326, 630, 6, tan) + badge(262, 130, 50, go, go2, "!!", dk) + badge(430, 336, 50, rd, "#7E3320", "??") + badge(566, 66, 40, br, dk, "*") + R(0, 500, 630, 130, br) + ["pawn", "knight", "bishop", "rook", "queen", "king"].map((t, i) => P(t, i * S, 512, S, i % 2 ? go : cr, i % 2 ? go2 : tan)).join(""); } },
  // 선수 카드
  user: { ...brown, art: () => R(0, 0, 630, 630, go) + quarter(0, 420, 210, 3, go2) + quarter(420, 0, 210, 1, cr2) + tilt(5, 315, 315, R(128, 52, 390, 530, dk2, 30) + R(112, 44, 390, 530, cr, 30) + R(112, 44, 390, 330, dk, 30) + R(112, 330, 390, 50, dk) + half(307, 214, 134, br, "#5A3A24") + piece("pawn", 150, 64, 3.14, cr, cr2, 11) + R(112, 380, 390, 194, cr, 30) + R(112, 376, 390, 60, cr) + R(152, 414, 220, 26, dk, 13) + R(152, 456, 150, 18, tan, 9) + [0, 1, 2, 3].map((i) => star(172 + i * 56, 524, 25, i < 3 ? go : cr2, i < 3 ? go2 : tan)).join("") + half(446, 452, 34, rd, "#7E3320")) },
  // 폰이 나오는 초대장
  invite: { ...gold, art: () => R(0, 0, 630, 630, br) + seq(4).map((i) => quarter((i % 2) * 420, i < 2 ? 0 : 420, 210, [0, 1, 3, 2][i], "#5A3A24")).join("") + D("M60 300L315 96L570 300z", dk) + D("M60 300H570V566H60z", dk2) + R(150, 60, 330, 420, cr, 14) + R(315, 60, 165, 420, cr2) + piece("king", 150, 92, 1.7, br, dk) + piece("king", 310, 92, 1.7, go, go2) + D("M60 300L315 470L60 566z", go) + D("M570 300L315 470L570 566z", go2) + D("M60 566L315 392L570 566z", tan) + half(315, 470, 44, rd, "#7E3320") + star(315, 470, 25, cr, cr2) },
  // 액자에 걸린 한 수
  legacy: { ...dark, art: () => R(0, 0, 630, 630, cr2) + R(0, 540, 630, 90, br) + D("M225 0H405L600 540H30z", cr) + R(92, 66, 446, 412, go, 6) + D("M538 66V478H92L130 440H500V104z", go2) + R(130, 104, 370, 336, dk) + `<svg x="147" y="121" width="336" height="302" viewBox="0 0 336 302">${board(0, -17, 4, 84, tan, br)}${R(168, 67, 84, 84, go)}${arrow(42, 193, 196, 118, 22, cr, cr2)}${P("knight", 168, 67, 84, dk, dk2)}${P("king", 0, -17, 84, cr, cr2)}${P("rook", 252, 235, 84, cr, cr2)}</svg>` + R(235, 498, 160, 40, dk, 6) + star(315, 518, 13, go, go2) },
  // 로고의 나이트
  about: { ...light, art: () => R(0, 0, 630, 630, go) + quarter(0, 0, 315, 0, go2) + quarter(315, 315, 315, 2, br) + O(315, 315, 262, cr) + D("M315 53A262 262 0 0 1 315 577z", cr2) + `<g transform="translate(20 38) scale(1.08)">${KNIGHT}</g>` },
  // 폰이 점이 된 물음표
  faq: { ...brown, art: () => R(0, 0, 630, 630, cr) + quarter(420, 420, 210, 2, tan) + quarter(0, 0, 210, 0, cr2) + D("M150 216A165 165 0 1 1 371 371Q355 378 355 400V424H275V384Q275 322 328 302A88 88 0 1 0 227 216z", br) + D("M315 51A165 165 0 0 1 371 371Q355 378 355 400V424H315V310Q320 305 328 302A88 88 0 0 0 315 131z", dk) + piece("pawn", 217, 418, 1.96, go, go2) },
  // 방패를 단 문서
  legal: { ...sand, art: () => R(0, 0, 630, 630, dk) + quarter(0, 315, 315, 3, br) + R(130, 60, 350, 480, tan) + R(112, 44, 350, 480, cr) + D("M392 44L462 114H392z", tan) + [0, 1, 2, 3, 4, 5].map((i) => R(152, 130 + i * 52, [170, 270, 230, 270, 160, 120][i], 18, i ? cr2 : br, 9)).join("") + D("M432 290L306 332V440Q316 540 432 596z", go) + D("M432 290L558 332V440Q548 540 432 596z", go2) + piece("rook", 350, 346, 1.64, dk, dk2) },
  // 기물 손잡이가 달린 조절 막대
  setting: { ...light, art: () => R(0, 0, 630, 630, dk) + [[0, "king", 330, go, go2], [1, "knight", 90, cr, cr2], [2, "rook", 420, rd, "#7E3320"]].map(([i, t, x, a, b]) => { const y = 150 + i * 178; return R(50, y - 13, 530, 26, br, 13) + R(50, y - 13, x + 10, 26, a, 13) + O(x + 62, y, 78, dk) + half(x + 62, y, 68, a, b) + P(t, x + 14, y - 50, 96, dk, dk2); }).join("") },
};
