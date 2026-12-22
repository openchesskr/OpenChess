import { useMemo } from "react";
import { DRAG_SCROLL_MULT } from "./theme.js";
/* (v0.8.8, 사용자 요청) 가로 한 줄 기보(분석·리뷰·퍼즐·마스터 대국)가 함께 쓰는 스크롤.
   - 터치: 브라우저 기본 스크롤(관성 포함)에 맡긴다. 요소에 STRIP_TOUCH(touch-action)를 준다.
   - 마우스: 끌면 픽셀 단위로 바로 따라오고, 놓으면 미끄러지다 멈춘다. 휠은 가로 스크롤로 바꾼다.
   - 누르기: 끌었을 때만 클릭을 막는다.
   BUG-280: 예전엔 줄마다 따로 만든 코드가 누르자마자 setPointerCapture를 걸어, 브라우저가 클릭을 수가 아니라 줄 전체로 보내
   수를 눌러도 이동하지 않았다(포인터 캡처는 실제로 끌기 시작한 뒤에만 건다). 또 CSS scroll-behavior: smooth가 끌 때마다
   부드러운 이동을 새로 시작해 스크롤이 끊겼다(이 줄에는 그 속성을 쓰지 않는다). */
export const STRIP_TOUCH = "pan-x pan-y";
const DRAG_START = 4;          // 이만큼 움직여야 끌기(그 전에는 클릭)
const GLIDE_MS = 260;          // 놓은 뒤 미끄러짐이 줄어드는 시간
const EASE_MS = 70;            // 휠·자동 이동이 목표에 다가가는 시간
const PAGE_SCROLL_HOLD = 250;  // 페이지를 스크롤하다 줄 위를 지날 때 휠을 가로채지 않는 시간
const lite = () => { const d = document.documentElement.dataset; return !!d && d.perf === "lite"; };   // 가벼운 모드는 미끄러짐 없이 바로 옮긴다

export function createDragScroll() {
  let el = null, raf = 0, pos = 0, target = null, vel = 0, last = 0, drag = null, moved = false, pageAt = -1e9;
  const max = () => Math.max(0, el.scrollWidth - el.clientWidth);
  const clamp = (x) => Math.max(0, Math.min(max(), x));
  const stop = () => { cancelAnimationFrame(raf); raf = 0; target = null; vel = 0; };
  const tick = (now) => {
    raf = 0;
    if (!el) return;
    const dt = Math.min(40, Math.max(1, now - last)); last = now;
    if (target != null) {
      pos += (target - pos) * (1 - Math.exp(-dt / EASE_MS));
      if (Math.abs(target - pos) < 0.5) { el.scrollLeft = target; stop(); return; }
    } else {
      pos += vel * dt; vel *= Math.exp(-dt / GLIDE_MS);
      if (Math.abs(vel) < 0.02 || pos <= 0 || pos >= max()) { el.scrollLeft = clamp(pos); stop(); return; }
    }
    el.scrollLeft = pos;   // 위치는 소수로 따로 들고 있는다(scrollLeft는 반올림될 수 있어 느린 구간에서 멈춘다)
    raf = requestAnimationFrame(tick);
  };
  const start = () => { if (raf) return; pos = el.scrollLeft; last = performance.now(); raf = requestAnimationFrame(tick); };
  const scrollTo = (left) => {
    if (!el || drag) return;
    const x = clamp(left);
    vel = 0;
    if (lite()) { stop(); el.scrollLeft = x; return; }
    target = x; start();
  };
  const onDown = (e) => {
    stop(); moved = false;
    if (e.pointerType === "touch" || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, left: el.scrollLeft, hist: [[e.timeStamp, e.clientX]] };
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!(e.buttons & 1)) { drag = null; return; }   // 줄 밖에서 버튼을 놓은 경우
    const dx = e.clientX - drag.x;
    if (!moved) { if (Math.abs(dx) < DRAG_START) return; moved = true; try { el.setPointerCapture(e.pointerId); } catch { /* noop */ } }
    el.scrollLeft = drag.left - dx * DRAG_SCROLL_MULT;
    drag.hist.push([e.timeStamp, e.clientX]); if (drag.hist.length > 5) drag.hist.shift();
  };
  const onUp = (e) => {
    const d = drag; drag = null;
    if (!d || !moved || lite()) return;
    const [t0, x0] = d.hist[0], [t1, x1] = d.hist[d.hist.length - 1];
    if (t1 > t0 && e.timeStamp - t1 < 60) { vel = -((x1 - x0) / (t1 - t0)) * DRAG_SCROLL_MULT; start(); }
  };
  const onCancel = () => { drag = null; };
  const onClick = (e) => { if (moved && e.detail) { e.preventDefault(); e.stopPropagation(); } moved = false; };   // detail 0 = 키보드로 누름
  const onWheel = (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) { stop(); return; }   // 확대·트랙패드 가로 스크롤은 브라우저에 맡긴다
    if (performance.now() - pageAt < PAGE_SCROLL_HOLD) return;
    const from = target != null ? target : el.scrollLeft, to = clamp(from + e.deltaY * (e.deltaMode ? 32 : 1.4));
    if (Math.abs(to - from) < 1) { if (target == null) return; }   // 끝에 닿으면 페이지가 스크롤된다
    e.preventDefault(); scrollTo(to);
  };
  const onPageScroll = (e) => { if (e.target === document) pageAt = performance.now(); };
  const listen = (on) => {
    const f = on ? "addEventListener" : "removeEventListener";
    el[f]("pointerdown", onDown); el[f]("pointermove", onMove); el[f]("pointerup", onUp); el[f]("pointercancel", onCancel);
    el[f]("click", onClick, true); el[f]("wheel", onWheel, { passive: false });
    window[f]("scroll", onPageScroll, { passive: true });
  };
  return {
    ref: (node) => {   // React ref 콜백(항상 같은 함수라 화면이 바뀔 때만 다시 연결된다)
      if (node === el) return;
      if (el) { stop(); drag = null; listen(false); }
      el = node;
      if (el) listen(true);
    },
    get el() { return el; },
    scrollTo,
  };
}
export function useDragScroll() { return useMemo(createDragScroll, []); }
