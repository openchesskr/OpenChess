// (v0.9.8) 링크 미리보기 카드(scripts/lib/shareArt.mjs)와 시작 화면(app/startScreen.jsx)이 함께 쓰는 2D 포스터 그림의 부품. 크림, 갈색, 금색의 면만 쓴다.
//  여기를 고치면 링크 카드 그림도 바뀐다: npm run share:cards
import { C, piece } from "./storeArt.js";
export const { cr, cr2, tan, br, dk, dk2, go, go2, rd } = C, S = 105;
export const R = (x, y, w, h, f, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"${rx ? ` rx="${rx}"` : ""}/>`;
export const O = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
export const D = (d, f) => `<path d="${d}" fill="${f}"/>`;
export const T = (x, y, s, f, t, a = "middle") => `<text x="${x}" y="${y}" font-size="${s}" font-weight="800" font-family="Outfit" text-anchor="${a}" fill="${f}">${t}</text>`;
export const seq = (n) => Array.from({ length: n }, (_, i) => i);
export const board = (x, y, n, s, a, b, m = n) => R(x, y, n * s, m * s, a) + seq(m).flatMap((r) => seq(n).filter((c) => (r + c) % 2).map((c) => R(x + c * s, y + r * s, s, s, b))).join("");
// 두 면으로 나눈 원, 방패, 별(왼쪽이 밝다)
export const half = (x, y, r, a, b) => O(x, y, r, a) + D(`M${x} ${y - r}A${r} ${r} 0 0 1 ${x} ${y + r}z`, b);
export const star = (x, y, r, a, b) => { const p = seq(10).map((i) => { const q = i % 2 ? r * .42 : r, t = -Math.PI / 2 + i * Math.PI / 5; return [x + q * Math.cos(t), y + q * Math.sin(t)]; }); return D("M" + p.map((v) => v.map((n) => n.toFixed(1)).join(" ")).join("L") + "z", a) + seq(5).map((i) => { const u = p[i * 2], v = p[(i * 2 + 1) % 10]; return D(`M${x} ${y}L${u[0].toFixed(1)} ${u[1].toFixed(1)}L${v[0].toFixed(1)} ${v[1].toFixed(1)}z`, b); }).join(""); };
export const arrow = (x1, y1, x2, y2, w, a, b) => { const l = Math.hypot(x2 - x1, y2 - y1), g = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI, h = w * 2.1; return `<g transform="translate(${x1} ${y1}) rotate(${g})">${D(`M0 ${-w / 2.6}L${l - h} ${-w / 2}V${-w * 1.35}L${l} 0H0z`, a)}${D(`M0 ${w / 2.6}L${l - h} ${w / 2}V${w * 1.35}L${l} 0H0z`, b)}</g>`; };
// 기물을 칸(x, y, 크기 s) 가운데에 놓는다
export const P = (t, x, y, s, a, b) => piece(t, x, y + s * .02, s / 100, a, b);
export const quarter = (x, y, s, k, f) => { const p = [[x, y, x + s, y, x, y + s], [x + s, y, x + s, y + s, x, y], [x + s, y + s, x, y + s, x + s, y], [x, y + s, x, y, x + s, y + s]][k]; return D(`M${p[0]} ${p[1]}L${p[2]} ${p[3]}A${s} ${s} 0 0 1 ${p[4]} ${p[5]}z`, f); };
export const tilt = (g, x, y, body) => `<g transform="rotate(${g} ${x} ${y})">${body}</g>`;

/** 630×630 그림. 링크 카드와 시작 화면이 같은 것을 쓴다. m을 참으로 부르면 움직일 부분마다 class를 붙인다(움직임은 app/startScreen.jsx의 CSS). 그냥 부르면 예전과 똑같은 문자열이라 링크 카드의 지문이 바뀌지 않는다. */
const mv = (m, c, s) => (m ? `<g class="${c}">${s}</g>` : s);
export const POSTER = {
  // 계단이 차례로 솟고, 폰부터 퀸까지 한 계단씩 뛰어오른다
  learn: (m) => R(0, 0, 630, 630, go) + mv(m, "pa-sun", O(480, 168, 138, cr)) + seq(4).map((i) => { const w = 157.5, h = 110 * (i + 1); return mv(m, "pa-stair pa-i" + i, R(i * w, 630 - h, w + .5, h, [cr2, tan, br, dk][i]) + R(i * w, 630 - h, w + .5, 14, [cr, cr2, tan, br][i])); }).join("")
    + [["pawn", 14, 392, 1.44, br, dk], ["knight", 168, 278, 1.5, cr, cr2], ["rook", 326, 172, 1.42, dk, dk2], ["queen", 474, 56, 1.5, br, dk]].map((a, i) => mv(m, "pa-land pa-i" + i, mv(m, "pa-hop pa-i" + i, piece(...a)))).join(""),
  // 두 킹이 대각선을 사이에 두고 다가섰다 물러난다
  play: (m) => R(0, 0, 630, 630, go) + D("M630 0V630H0z", br) + `<g>${mv(m, "pa-q0", quarter(0, 0, 210, 0, go2))}${mv(m, "pa-q1", quarter(420, 420, 210, 2, "#5A3A24"))}</g>` + mv(m, "pa-kb", piece("king", 20, 20, 3.5, dk, dk2)) + mv(m, "pa-kw", piece("king", 262, 252, 3.7, cr, cr2)),
  // 조각이 빈칸에 맞아 들어갔다가 다시 나온다
  puzzle: (m) => { const jig = (x, y, s, f) => { const u = s / 2, k = s * .15; return D(`M${x} ${y}H${x + u - k * .7}A${k} ${k} 0 1 1 ${x + u + k * .7} ${y}H${x + s}V${y + u - k * .7}A${k} ${k} 0 1 1 ${x + s} ${y + u + k * .7}V${y + s}H${x}z`, f); };
    const face = jig(252, 152, 210, go2) + D("M252 152H357V362H252z", go) + D("M357 90V152H335A31.5 31.5 0 0 1 357 90z", go) + piece("queen", 260, 158, 1.94, cr, cr2);
    return board(0, 0, 3, 210, tan, br) + jig(210, 210, 210, dk2) + (m ? mv(m, "pa-jig", face) : tilt(-12, 360, 250, face)) + mv(m, "pa-pk", piece("king", 440, 20, 1.7, dk, dk2)) + piece("rook", 20, 430, 1.7, cr, cr2) + piece("pawn", 440, 430, 1.7, dk, dk2); },
  // 화살표가 그어지고 비숍이 따라가 폰을 잡으면 평가 막대가 오른다
  analysis: (m) => board(0, 0, 6, S, cr2, br) + R(0, 0, 42, 630, dk2) + mv(m, "pa-bar", R(0, 236, 42, 394, cr)) + mv(m, "pa-line", R(0, 228, 42, 8, go))
    + R(S * 4, S, S, S, go) + mv(m, "pa-prey", P("pawn", S * 4, S, S, dk, dk2)) + P("rook", S * 3, 0, S, dk, dk2) + P("pawn", S * 5, S, S, dk, dk2) + P("king", S * 5, 0, S, dk, dk2)
    + mv(m, "pa-arrow", arrow(S * 1.5, S * 4.5, S * 4.28, S * 1.72, 32, go, go2)) + mv(m, "pa-bishop", P("bishop", S, S * 4, S, cr, tan)) + P("king", S * 4, S * 5, S, cr, tan) + P("pawn", S * 3, S * 4, S, cr, tan) + P("pawn", S * 5, S * 4, S, cr, tan),
};

/** 홈 카드와 같은 타일 모자이크(한 칸 100). 이름판이 크림색이라 바탕이 크림인 칸은 두지 않는다. 가운데 이름판이 덮을 자리도 그려 둔다. 칸마다 --i(놓이는 순서)가 있다. */
const MOSAIC = [
  ["bishop", dk, cr, tan], [0, cr2, br], ["rook", go, dk, dk2], [2, cr, tan], ["pawn", br, cr, cr2], [1, dk, go], ["queen", cr2, br, dk], ["#", dk, go], ["king", go, dk, dk2], [3, cr2, br], ["knight", dk, go, go2],
  [1, br, cr2], ["pawn", cr2, br, dk], [0, go, dk], ["#", cr, dk], ["bishop", br, go, go2], [2, cr2, dk], ["queen", go, dk, dk2], [3, dk, cr2], ["rook", br, cr, cr2],
];
// 모자이크의 사분원 칸은 제자리에서 90도씩 돈다(oc-qt)
export function mosaic(cols, rows, from = 0) {
  return `<clipPath id="oc-tile-${from}"><rect width="100.5" height="100.5"/></clipPath>` + seq(rows).flatMap((r) => seq(cols).map((c) => {
    const [k, bg, a, b] = MOSAIC[(from + c + r * 7) % MOSAIC.length], x = c * 100, y = r * 100;
    const body = k === "#" ? seq(4).flatMap((i) => seq(4).filter((j) => (i + j) % 2).map((j) => R(x + i * 25, y + j * 25, 25, 25, a))).join("") : typeof k === "number" ? `<g transform="translate(${x} ${y})" clip-path="url(#oc-tile-${from})"><g class="oc-qt">${R(0, 0, 100, 100, bg)}${quarter(0, 0, 100, k, a)}</g></g>` : piece(k, x + 4, y + 3, .92, a, b);
    return `<g class="oc-tl" style="--i:${Math.abs(c - (cols - 1) / 2) + r}">${R(x, y, 100.5, 100.5, bg)}${body}</g>`;
  })).join("");
}
