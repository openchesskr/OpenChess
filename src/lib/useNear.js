// (v0.9.0) 요소가 화면 근처에 있는지 — 보드를 여러 개 늘어놓는 목록(실수 기록·추가 학습)이 보이는 것만 움직이고, 멀리 있는 것은 멈추거나 늦게 그리게 한다.
import { useEffect, useState } from "react";
/** ref 요소가 화면(안쪽 스크롤 칸 포함)에 들어와 있으면 true. margin: 미리 켤 거리(px), once: 한 번 켜지면 계속 true. */
export function useNear(ref, { margin = 0, once = false } = {}) {
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver((es) => { const on = es[es.length - 1].isIntersecting; if (once) { if (on) { setNear(true); io.disconnect(); } } else setNear(on); }, { rootMargin: margin + "px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin, once]);
  return near;
}
