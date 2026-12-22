#!/usr/bin/env node
/** (v0.8.8, BUG-280) 가로 기보 줄 — 수를 누르면 이동하고, 끌면 픽셀 단위로 스크롤된다.
 *  ① lib/dragScroll.js를 가짜 요소로 돌려 본다: 누르기만 하면 포인터 캡처·클릭 막기 없음, 끌면 캡처하고 클릭을 막음, 터치는 건드리지 않음, 휠은 가로로.
 *  ② 기보 줄 네 곳(분석·리뷰·퍼즐·마스터)이 모두 그 공용 코드를 쓰고, 끊기는 CSS 부드러운 스크롤이나 자체 끌기 코드를 다시 넣지 않는다. */
import { readFileSync } from "node:fs";
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = { documentElement: {} };
let frames = []; globalThis.requestAnimationFrame = (f) => frames.push(f); globalThis.cancelAnimationFrame = () => { frames = []; };
const { createDragScroll } = await import("../src/lib/dragScroll.js");
const mk = () => { const h = {}; return { h, scrollWidth: 1000, clientWidth: 300, scrollLeft: 400, cap: 0, addEventListener: (k, f) => { h[k] = f; }, removeEventListener: (k) => { delete h[k]; }, setPointerCapture() { this.cap++; } }; };
const ev = (o) => ({ pointerType: "mouse", pointerId: 1, button: 0, buttons: 1, detail: 1, timeStamp: 0, stopped: false, preventDefault() { this.stopped = true; }, stopPropagation() {}, ...o });
const run = (n = 200) => { let t = performance.now(); for (let i = 0; i < n && frames.length; i++) { const f = frames; frames = []; t += 16; f.forEach((x) => x(t)); } };
{ const el = mk(), s = createDragScroll(); s.ref(el);
  el.h.pointerdown(ev({ clientX: 100 })); el.h.pointermove(ev({ clientX: 102 })); el.h.pointerup(ev({ clientX: 102 }));
  const c = ev({}); el.h.click(c);
  ok(el.cap === 0 && !c.stopped && el.scrollLeft === 400, "누르기만 했는데 포인터를 캡처하거나 클릭을 막음(수를 눌러도 이동 안 함)");
  el.h.pointerdown(ev({ clientX: 100 })); const seen = [];
  for (let i = 1; i <= 10; i++) { el.h.pointermove(ev({ clientX: 100 - i * 5, timeStamp: i * 16 })); seen.push(el.scrollLeft); }
  ok(el.cap === 1 && new Set(seen).size === 10, "끌 때 움직인 만큼 바로 스크롤되지 않음: " + seen.join());
  const at = el.scrollLeft; el.h.pointerup(ev({ clientX: 50, timeStamp: 165 })); const c2 = ev({}); el.h.click(c2); run();
  ok(c2.stopped, "끈 뒤 손을 뗀 자리의 수로 이동함"); ok(el.scrollLeft > at, "놓은 뒤 미끄러지지 않음");
  const t0 = el.scrollLeft; el.h.pointerdown(ev({ pointerType: "touch", clientX: 100 })); el.h.pointermove(ev({ pointerType: "touch", clientX: 20 })); const c3 = ev({}); el.h.click(c3);
  ok(el.scrollLeft === t0 && !c3.stopped, "터치 스크롤에 끼어듦");
  el.scrollLeft = 0; const w = ev({ deltaX: 0, deltaY: 100, deltaMode: 0 }); el.h.wheel(w); run(); ok(w.stopped && el.scrollLeft > 100, "휠이 가로로 스크롤되지 않음");
  el.scrollLeft = 0; const w2 = ev({ deltaX: 0, deltaY: -100, deltaMode: 0 }); el.h.wheel(w2); ok(!w2.stopped, "끝에서 휠이 페이지로 넘어가지 않음");
  s.ref(null); ok(!Object.keys(el.h).length, "화면에서 사라질 때 이벤트를 떼지 않음"); }
for (const [f, a, b] of [["common", "export function SequenceBar", "function editorEmptyBoard"], ["review", "function ReviewMoveStrip", "function ReviewMoveCell"], ["puzzle", "function PuzzlePgnBox", "const THEME_LABEL"], ["analysis", "function MasterPgnBox", "function ResultBar"]]) {
  const s = readFileSync(new URL("../src/app/" + f + ".jsx", import.meta.url), "utf8"), i = s.indexOf(a), body = s.slice(i, s.indexOf(b, i));
  ok(i > 0 && /useDragScroll\(\)/.test(body) && /ref=\{strip\.ref\}/.test(body) && /touchAction: STRIP_TOUCH/.test(body), a + ": 공용 스크롤(lib/dragScroll.js)을 쓰지 않음");
  ok(!/scrollBehavior|setPointerCapture|onPointerDown|behavior: "smooth"/.test(body), a + ": 자체 끌기 코드나 CSS 부드러운 스크롤이 다시 들어옴");
}
if (fails.length) { console.error("✗ check-notation-strip 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✓ check-notation-strip: 기보 줄 4곳 — 누르면 이동, 끌면 픽셀 단위 스크롤, 터치는 기본 스크롤");
