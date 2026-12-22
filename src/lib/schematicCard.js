// (v0.8.8) 모식도 안에서 뜨는 카드(블록 상세·대회 회차 화면)의 공용 규칙 — 오프닝·마스터·업적·스킨 도감이 함께 쓴다.
//  ① 카드는 언제나 모식도 박스 "안"에 그린다(position: absolute, 박스 좌표). 놓일 수 있는 영역은 박스 안 ∩ 지금 화면에 보이는 부분이고,
//     카드가 그보다 크면 카드 안에서 스크롤한다 — 박스 밖으로 삐져나오지 않는다(BUG-290).
//  ② 카드 안에서 굴린 휠은 카드가 받는다. 박스의 휠 처리(모식도 이동)는 휠이 카드 위에서 났으면 비켜 준다(BUG-288). 카드에는 SCHEM_CARD 표식을 붙인다.
import { DEX_NAV_H } from "./dexPanel.js";

export const SCHEM_CARD = { "data-schem-card": "" };
const CARD_SEL = "[data-schem-card]";

/** 휠이 카드 위에서 났을 때의 처리. 카드 위면 true(모식도는 움직이지 않는다). 카드 안에 굴릴 곳이 없으면 뒤 화면이 굴러가지 않게 막는다. */
export function wheelOnCard(e, box) {
  const card = e.target && e.target.closest ? e.target.closest(CARD_SEL) : null;
  if (!card || !box.contains(card)) return false;
  if (e.ctrlKey || e.metaKey) { e.preventDefault(); return true; }   // 카드 위 확대 제스처로 페이지가 확대되지 않게
  const horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY);
  for (let el = e.target; el && el !== box; el = el.parentElement) {
    const cs = getComputedStyle(el), ov = horiz ? cs.overflowX : cs.overflowY;
    const max = horiz ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight, at = horiz ? el.scrollLeft : el.scrollTop, d = horiz ? e.deltaX : e.deltaY;
    if ((ov === "auto" || ov === "scroll") && max > 1 && (d < 0 ? at > 0 : at < max - 1)) return true;   // 이 칸이 굴러간다(브라우저 기본 동작)
  }
  e.preventDefault();
  return true;
}

/** 카드가 놓일 수 있는 영역(박스 좌표) — 박스 안 ∩ 화면에 보이는 부분. 보이는 부분이 너무 작으면 박스 전체를 쓴다. rect: 박스의 getBoundingClientRect. */
export function cardArea(rect, viewW, viewH, { fs = false, margin = 8, minH = 240 } = {}) {
  const bottomEdge = fs ? viewH : viewH - DEX_NAV_H;
  let top = Math.max(0, -rect.top), bottom = Math.min(rect.height, bottomEdge - rect.top);
  if (bottom - top < minH) { top = 0; bottom = rect.height; }
  return { left: margin, right: rect.width - margin, top: top + margin, bottom: bottom - margin };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
/** 블록(node) 옆에 카드(W×H, 배율 전 크기)를 놓을 자리. vertical이면 위·아래, 아니면 오른쪽·왼쪽. 어떤 입력이든 결과는 area를 벗어나지 않는다.
 *  → { left, top, scale, maxH(배율 전), side: "right"|"left"|"below"|"above", tail(카드 가장자리에서 꼬리 위치, 배율 전) } */
export function placeCard({ node, W, H, area, vertical, scale = 1, gap = 11 }) {
  const aw = area.right - area.left, ah = area.bottom - area.top;
  const sc = Math.min(scale, aw / W), w = W * sc;
  const cx = node.x + node.w / 2, cy = node.y + node.h / 2;
  if (vertical) {
    const below = area.bottom - (node.y + node.h + gap), above = node.y - gap - area.top;
    const side = H * sc <= below || below >= above ? "below" : "above";
    const h = Math.min(H * sc, ah);
    const left = clamp(cx - w / 2, area.left, area.right - w);
    const top = clamp(side === "below" ? node.y + node.h + gap : node.y - gap - h, area.top, area.bottom - h);
    return { left, top, scale: sc, maxH: ah / sc, side, tail: clamp((cx - left) / sc, 20, W - 20) };
  }
  const right = area.right - (node.x + node.w + gap), leftRoom = node.x - gap - area.left;
  const side = w <= right || right >= leftRoom ? "right" : "left";
  const h = Math.min(H * sc, ah);
  const left = clamp(side === "right" ? node.x + node.w + gap : node.x - gap - w, area.left, area.right - w);
  const top = clamp(cy - h / 2, area.top, area.bottom - h);
  return { left, top, scale: sc, maxH: ah / sc, side, tail: clamp((cy - top) / sc, 20, h / sc - 20) };
}

/** 보던 자리 기억 — 화면 가운데가 중심 칩에서 얼마나 떨어져 있었는지로 남긴다. 트리가 자라 칩의 절대 좌표가 바뀌거나 박스 크기가 달라져도 같은 곳을 본다(BUG-289). */
export function packView(pan, zoom, size, center) {
  if (!size || !size.w || !size.h || !(zoom > 0)) return null;
  return { dx: (size.w / 2 - pan.x) / zoom - center.x, dy: (size.h / 2 - pan.y) / zoom - center.y, z: zoom, w: size.w, h: size.h };
}
export function unpackView(v, center, size) {
  if (!v || ![v.dx, v.dy, v.z, v.w, v.h].every(Number.isFinite) || !(v.z > 0)) return null;
  const w = size && size.w ? size.w : v.w, h = size && size.h ? size.h : v.h;
  return { x: w / 2 - (center.x + v.dx) * v.z, y: h / 2 - (center.y + v.dy) * v.z, z: v.z, w, h };
}
/** 꺾은선의 앞쪽 dist만큼을 잘라 낸다 — 중심 칩에서 출발하는 점선이 칩 그림의 윤곽(테두리·핀) 위에 겹쳐 보이지 않게 칩 밖에서 시작한다. */
export const CHIP_CLEAR = 9;   // 칩 변에서 점선이 시작하는 곳까지(핀 4px + 여유)
export function trimPolyStart(pts, dist) {
  if (!pts || pts.length < 2) return pts;
  let left = dist;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], d = Math.hypot(x2 - x1, y2 - y1);
    if (d > left) { const k = left / d; return [[x1 + (x2 - x1) * k, y1 + (y2 - y1) * k], ...pts.slice(i)]; }
    left -= d;
  }
  return [pts[pts.length - 1], pts[pts.length - 1]];
}
export const polyLen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };
/** 꺾은선의 앞에서부터 len만큼만 — 점선이 칩에서 블록까지 흘러가는 연출에 쓴다. 마지막 점이 지금 위치다. */
export function polyPrefix(pts, len) {
  const out = [pts[0]]; let left = len;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], d = Math.hypot(x2 - x1, y2 - y1);
    if (d >= left) { const k = d ? left / d : 0; out.push([x1 + (x2 - x1) * k, y1 + (y2 - y1) * k]); return out; }
    out.push(pts[i]); left -= d;
  }
  return out;
}
