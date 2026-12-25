// (v0.9.0, 사용자 요청) 학습 탭 "추가 학습"의 퍼즐을 퍼즐 탭에서 풀고 닫으면, 학습 탭의 떠나던 화면·자리로 돌아온다.
//  탭을 옮기면 학습 탭 화면이 사라지므로, 떠나는 순간의 자리를 남겼다가 다시 뜰 때 한 번만 꺼내 쓴다(다른 길로 학습 탭에 들어오면 쓰지 않는다).
//  { win: 창 스크롤, dash: 오른쪽 칸 스크롤(데스크톱), page: 옆으로 넘기는 페이지 번호(휴대폰), path: 레슨 경로 스크롤, lesson: 완료 화면에서 떠난 레슨 id | null }
let place = null;
export function saveLearnPlace(p) { place = p; }
/** 탭 막대 등 다른 길로 옮길 때 — 남긴 자리를 버린다. */
export function clearLearnPlace() { place = null; }
export function takeLearnPlace() { const p = place; place = null; return p; }
/** 스크롤 칸을 top까지 — 내용이 늦게 채워질 수 있어 닿을 때까지 최대 ms 동안 다시 맞춘다. 사용자가 만지면 그만둔다. 반환: 정리 함수 */
export function holdScroll(get, set, top, ms = 1600) {
  if (!(top > 0)) return () => { };
  let raf = 0, on = true; const t0 = performance.now();
  const stop = () => { on = false; cancelAnimationFrame(raf); for (const e of ["wheel", "touchstart", "pointerdown", "keydown"]) window.removeEventListener(e, stop, true); };
  const tick = () => { if (!on) return; if (Math.abs(get() - top) > 1) set(top); if (performance.now() - t0 > ms) stop(); else raf = requestAnimationFrame(tick); };
  for (const e of ["wheel", "touchstart", "pointerdown", "keydown"]) window.addEventListener(e, stop, true);
  tick();
  return stop;
}
