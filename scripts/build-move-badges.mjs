#!/usr/bin/env node
/** (v0.9.5, 사용자 선택 A3안) 수 등급 아이콘 생성 — OpenChess가 직접 그린 둥근 십각형 파셋 배지(BUG-369: 예전 PNG는 chess.com 아이콘과 지나치게 비슷했다).
 *  · public/move-badges/<등급>.svg: 흰 십각형 테두리(헤더 티어 로고 TIER_DECAGON과 같은 모양) + 등급 색 면 분할 + 흰 기호
 *  · public/move-fx/<등급>.svg: 보드 칸 이펙트·레슨 단계에 크게 쓰는 기호만. 정사각형에 딱 맞게 자른다
 *  규칙(CLAUDE.md): 윤곽선 없이 채운 면으로만, 빛은 왼쪽 위. 색은 BADGE_HEX 한 곳(까다로운 수는 lib/theme.js T.tricky와 같다).
 *  실행: node scripts/build-move-badges.mjs [--check]   (--check: 파일이 이 코드의 결과와 같은지만 검사, check-move-fx가 부른다) */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
const ROOT = new URL("../", import.meta.url).pathname;
export const BADGE_HEX = { brilliant: "#26C2A3", only: "#749BBF", best: "#81B64C", excellent: "#81B64C", good: "#77915F", book: "#D5A47D", tricky: "#7966F4", inaccuracy: "#F7C631", mistake: "#FFA459", miss: "#FF7769", blunder: "#FA412D" };
// (v0.9.6, 사용자 요청) 등급이 아직 정해지지 않은 수(엔진 계산 중)의 바탕. 기호 대신 화면에서 흰 점 셋이 튄다(components/badges.jsx)
export const PENDING_HEX = "#9C9C9C";
const XMLNS = 'xmlns="http://www.w3.org/2000/svg"';
const n2 = (v) => String(+v.toFixed(2));
const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("").toUpperCase();
const poly = (pts, fill) => `<path d="M${pts.map((q) => n2(q[0]) + " " + n2(q[1])).join("L")}Z" fill="${fill}"/>`;
// 꼭짓점을 둥글린 다각형. 점의 세 번째 값은 그 꼭짓점만의 반지름
function round(pts, r) {
  const n = pts.length; let d = "";
  pts.forEach((b, i) => {
    const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const q = Math.min(b[2] ?? r, la / 2, lc / 2), at = (p, l) => n2(b[0] + (p[0] - b[0]) * q / l) + " " + n2(b[1] + (p[1] - b[1]) * q / l);
    d += (i ? "L" : "M") + at(a, la) + "Q" + n2(b[0]) + " " + n2(b[1]) + " " + at(c, lc);
  });
  return d + "Z";
}
const bez = (p, a, b, c, n = 9) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [0, 1].map((k) => u * u * u * p[k] + 3 * u * u * t * a[k] + 3 * u * t * t * b[k] + t * t * t * c[k]); });
// ── 기호. 모양(점 목록)과 그 위에 얹는 어두운 면. 좌표는 가운데가 (0, 0), 높이 약 55
const K = 0.338, u = (pts) => pts.map((p) => [p[0] * K, p[1] * K - 1.1, ...(p[2] != null ? [p[2]] : [])]);
const HOOK = u([[-37, -63, 2], ...bez([-37, -63], [-26, -74], [-12, -81], [3, -81]), ...bez([3, -81], [31, -81], [51, -64], [51, -39]), ...bez([51, -39], [51, -17], [38, -6], [28, 4]), ...bez([28, 4], [19, 12], [15, 16], [15, 22], 5), [15, 27, 1.2], [-17, 27, 1.2], [-17, 12],
  ...bez([-17, 12], [-17, -2], [-9, -9], [2, -18]), ...bez([2, -18], [11, -25], [16, -30], [16, -38]), ...bez([16, -38], [16, -45], [10, -49], [1, -49]), ...bez([1, -49], [-7, -49], [-14, -45], [-19, -40]).slice(0, -1), [-19, -40, 1.6]]);
const DOT = [[-5.8, 14.6], [5.8, 14.6], [5.8, 26.3], [-5.8, 26.3]], BAR = [[-6.3, -28.5], [6.3, -28.5], [5.2, 8], [-5.2, 8]];
const mv = (pts, x) => pts.map((p) => [p[0] + x, ...p.slice(1)]);
const bang = (x) => ({ shapes: [[mv(BAR, x), 1.6], [mv(DOT, x), 1.6]], shades: [[mv([[0, -40], [20, -40], [20, 11], [0, 11]], x), 0], [mv([[8, 12], [8, 28], [-8, 28]], x), 0]] });
const ask = (x) => ({ shapes: [[mv(HOOK, x), 0.4], [mv(DOT, x), 1.6]], shades: [[mv([[3, -40], [30, -40], [30, -1], [10, -4], [-1, -6], [5, -18]], x), 0], [mv([[-1, -6], [10, -4], [30, -1], [8, 12], [-1, 12]], x), 1], [mv([[8, 12], [8, 28], [-8, 28]], x), 0]] });
const star = () => { const o = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, R = i % 2 ? 13.2 : 30; return [R * Math.cos(a), R * Math.sin(a) + 2, i % 2 ? 1 : 3]; }), c = [0, 2]; return { shapes: [[o, 2]], shades: [[0, 1, 0], [2, 3, 1], [3, 4, 0], [4, 5, 1], [6, 7, 0], [8, 9, 0]].map(([a, b, t]) => [[o[a], o[b], c], t]) }; };
const cross = () => { const a = 7, b = 24, w = a * 1.25, o = [[-b, -b + w], [-b + w, -b], [0, -a * 1.3], [b - w, -b], [b, -b + w], [a * 1.3, 0], [b, b - w], [b - w, b], [0, a * 1.3], [-b + w, b], [-b, b - w], [-a * 1.3, 0]].map((q, i) => [...q, i % 3 === 2 ? 0.8 : 2.4]); return { shapes: [[o, 2]], shades: [[[[0, 0], [40, -40], [40, 0]], 0], [[[0, 0], [40, 0], [40, 40], [0, 40]], 1], [[[0, 0], [-40, 40], [0, 40]], 0]] }; };
const page = (s) => [[-28, -19, 2], [-14, -21, 5], [-2, -15, 1.5], [-2, 22, 1.5], [-14, 16.5, 5], [-28, 18, 2]].map(([x, y, r]) => [x * -s, y, r]);
const GLYPH = {
  // !?는 오른쪽으로, ?!는 왼쪽으로 똑같이 2만큼(사용자 요청) — 물음표 아래쪽이 비어 있어 폭 가운데에 두면 반대로 치우쳐 보인다
  brilliant: [bang(-8.9), bang(8.9)], only: [bang(0)], tricky: [bang(-14.4), ask(7.8)], inaccuracy: [ask(-13.5), bang(15.6)], mistake: [ask(-2.4)],
  // 두 물음표는 한 글자처럼 붙인다 — 뒤 글자가 앞 글자 밑으로 들어가고 그 사이만 얇게 띄운다(over)
  blunder: [{ ...ask(10.6), under: mv(HOOK, -15.4) }, ask(-15.4)],
  best: [star()], miss: [cross()],
  excellent: [{ shapes: [[[[-27, -5], [-15.5, -5], [-15.5, 23], [-27, 23]], 2.4]], shades: [[[[-21, 9], [-10, -6], [-10, 30], [-27, 30]], 0]] },
    { shapes: [[[[-11.5, -4], [-3, -12], [1, -27, 4], [9, -26, 4], [11, -17, 4], [8, -7, 2], [23, -7, 4], [27, -1, 4], [21, 20, 5], [15, 24, 3], [-3, 24, 3], [-11.5, 20, 2]], 3]], shades: [[[[8, -7], [30, -9], [30, 8], [2, 8]], 0], [[[2, 8], [30, 8], [24, 30], [-14, 30]], 1], [[[4, -30], [14, -30], [8, -7], [2, -5]], 0]] }],
  good: [{ shapes: [[[[-27, 2], [-19, -6.5], [-7.5, 5], [18.5, -22], [27, -13.5], [-7.5, 22]], 2.2]], shades: [[[[-7.5, 5], [18.5, -22], [30, -12], [-7.5, 25]], 0], [[[-7.5, 13.5], [23, -18], [30, -12], [-7.5, 25]], 1]] }],
  book: [{ shapes: [[page(-1), 2]], shades: [[[[-12, -30], [0, -30], [0, 30], [-12, 30]], 0]] }, { shapes: [[page(1), 2]], shades: [[[[2, -30], [40, -30], [40, 30], [2, 30]], 0], [[[15, -30], [40, -30], [40, 30], [15, 30]], 1]] }],
};
// 바깥으로 g만큼 부풀린 모양(글자 사이를 띄우는 데 쓴다)
const grow = (pts, g) => pts.map((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], c = pts[(i + 1) % pts.length], dx = c[0] - a[0], dy = c[1] - a[1], m = Math.hypot(dx, dy) || 1; return [p[0] + dy / m * g, p[1] - dx / m * g]; });
function glyphSvg(kind, c) {
  const tint = [mix(c, "#FFFFFF", 0.8), mix(c, "#FFFFFF", 0.66)];
  return GLYPH[kind].map((g, i) => {
    const d = g.shapes.map(([p, r]) => round(p, r)).join("");
    const mask = g.under ? `<mask id="m${i}" maskUnits="userSpaceOnUse" x="-40" y="-40" width="80" height="80">${poly([[-40, -40], [40, -40], [40, 40], [-40, 40]], "#FFFFFF")}${poly(grow(g.under, 1.5), "#000000")}</mask>` : "";
    return `${mask}<clipPath id="g${i}"><path d="${d}"/></clipPath><g${g.under ? ` mask="url(#m${i})"` : ""}><path d="${d}" fill="#FFFFFF"/><g clip-path="url(#g${i})">${g.shades.map(([p, t]) => poly(p, tint[t])).join("")}</g></g>`;
  }).join("");
}
const deca = (rx, ry) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5; return [50 + rx * Math.cos(a), 50 + ry * Math.sin(a)]; });
export function badgeSvg(kind) {
  const c = BADGE_HEX[kind] || PENDING_HEX, O = deca(47.5, 49.5), I = deca(41.5, 43.5), path = round(I, 6);
  const faces = [[[2, 3, 4, 5, 6, 7], mix(c, "#000000", 0.09)], [[4, 5, 6], mix(c, "#000000", 0.2)], [[8, 9, 0], mix(c, "#FFFFFF", 0.24)]];
  return `<svg ${XMLNS} width="256" height="256" viewBox="0 0 100 100"><path d="${round(O, 7)}" fill="#D9C79F"/><path d="${round(O.map(([x, y]) => [50 + (x - 50) * 0.985 - 0.5, 50 + (y - 50) * 0.985 - 0.5]), 7)}" fill="#FFFDF6"/>`
    + `<clipPath id="b"><path d="${path}"/></clipPath><path d="${path}" fill="${c}"/><g clip-path="url(#b)">${faces.map(([ix, f]) => poly(ix.map((i) => I[i]), f)).join("")}</g>${GLYPH[kind] ? `<g transform="translate(50 50) scale(.98)">${glyphSvg(kind, c)}</g>` : ""}</svg>\n`;
}
// 기호만 — 기호에 딱 맞는 정사각형. ratio는 아이콘 속 비율 × 0.95(common.jsx MOVE_FX의 glyph)
export function fxBox(kind) {
  const p = GLYPH[kind].flatMap((g) => g.shapes.flatMap(([q]) => q)), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), s = Math.max(x1 - x0, y1 - y0);
  return { x: (x0 + x1 - s) / 2, y: (y0 + y1 - s) / 2, s };
}
export function fxSvg(kind) {
  const { x, y, s } = fxBox(kind);
  return `<svg ${XMLNS} width="384" height="384" viewBox="${[x, y, s, s].map(n2).join(" ")}">${glyphSvg(kind, BADGE_HEX[kind])}</svg>\n`;
}
export function moveBadgeFiles() { return [["public/move-badges/pending.svg", badgeSvg("pending")], ...Object.keys(BADGE_HEX).flatMap((k) => [["public/move-badges/" + k + ".svg", badgeSvg(k)], ["public/move-fx/" + k + ".svg", fxSvg(k)]])]; }
if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  mkdirSync(ROOT + "public/move-badges", { recursive: true });
  const check = process.argv.includes("--check"); let stale = 0;
  for (const [f, svg] of moveBadgeFiles()) {
    if (!check) writeFileSync(ROOT + f, svg);
    else if (!existsSync(ROOT + f) || readFileSync(ROOT + f, "utf8") !== svg) { stale++; console.error("✖ " + f + "가 이 코드의 결과와 다름 — node scripts/build-move-badges.mjs를 실행할 것"); }
  }
  if (stale) process.exit(1);
  if (!check) console.log(Object.keys(BADGE_HEX).map((k) => k + " " + (fxBox(k).s / 100 * 0.98 * 0.95).toFixed(2)).join(", "));
}
