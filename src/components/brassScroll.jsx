// (v0.7.8, 사용자 요청) 분석 탭 다음 수 블록 창(analysis.jsx MoveTileWindow)의 스크롤바 디자인을 공용으로 — 가는 황동색 스크롤바 + 아래에 더 있을 때
//  창 밑 가운데에 뜨는 짧은 황동 막대(끝까지 내리면 사라짐). 사이트 전체는 기본 스크롤바를 숨기므로(index.css) 이 영역만 스타일로 다시 켠다.
//  성장 분석·최근 대국 열(growthHome.jsx)이 같은 디자인을 쓴다.
import { useEffect, useRef, useState } from "react";

export const BRASS_SCROLLBAR = { scrollbarWidth: "thin", scrollbarColor: "rgba(236,203,134,.45) transparent" };
const BRASS_SCROLL_CSS = ".oc-brass-scroll::-webkit-scrollbar{display:block;width:6px}.oc-brass-scroll::-webkit-scrollbar-thumb{background:rgba(236,203,134,.45);border-radius:3px}.oc-brass-scroll::-webkit-scrollbar-track{background:transparent}";
export function BrassScrollStyle() { return <style>{BRASS_SCROLL_CSS}</style>; }

/* 아래에 더 있음 표시 — 창 밑 가운데의 짧은 황동 막대 */
export function MoreBelowHint({ show, bottom = -11 }) {
  return show ? <div aria-hidden style={{ position: "absolute", left: "50%", bottom, transform: "translateX(-50%)", width: 44, height: 4, borderRadius: 2, pointerEvents: "none", background: "rgba(236,203,134,.45)" }} /> : null;
}

/* 세로 스크롤 영역 — style은 스크롤 칸(높이·여백), outerStyle은 바깥 틀. 내용이 넘칠 때 아래에 더 있으면 MoreBelowHint를 띄운다. */
export function BrassScrollArea({ children, style, outerStyle, className = "" }) {
  const ref = useRef(null);
  const [atEnd, setAtEnd] = useState(true);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const check = () => setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    if (ro) { ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild); }
    return () => { if (ro) ro.disconnect(); };
  }, []);
  return (
    <div style={{ position: "relative", minHeight: 0, minWidth: 0, ...outerStyle }}>
      <BrassScrollStyle />
      <div ref={ref} className={("oc-brass-scroll " + className).trim()} onScroll={(e) => { const el = e.currentTarget; setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 2); }}
        style={{ height: "100%", overflowY: "auto", overscrollBehavior: "contain", ...BRASS_SCROLLBAR, ...style }}>
        <div>{children}</div>
      </div>
      <MoreBelowHint show={!atEnd} bottom={-9} />
    </div>
  );
}

/* (v0.8.5, 사용자 요청) 빠른 이동용 황동 레일 — 도감 업적 목록 위. 가로로 긴 홈(track)에 지금 보이는 구간을 황동 손잡이로 보이고,
 *  홈을 누르거나 끌면 그 자리로 바로 이동한다. 대상 스크롤 영역(targetRef)은 가로(axis "x", 휴대폰 갈래 띠)든 세로(axis "y", 넓은 화면 갈래 목록)든 된다.
 *  marks: 대상 안의 [data-rail-mark] 요소(카테고리 머리글) 위치에 눈금과 이름을 붙인다 — 이름을 누르면 그 카테고리로 간다. */
export function BrassRail({ targetRef, axis = "x", deps = [], ariaLabel }) {
  const trackRef = useRef(null);
  const [st, setSt] = useState({ pos: 0, size: 1, marks: [] });
  const dragRef = useRef(false);
  const measure = () => {
    const el = targetRef.current; if (!el) return;
    const full = axis === "x" ? el.scrollWidth : el.scrollHeight, view = axis === "x" ? el.clientWidth : el.clientHeight, at = axis === "x" ? el.scrollLeft : el.scrollTop;
    const base = el.getBoundingClientRect();
    const marks = [...el.querySelectorAll("[data-rail-mark]")].map((m) => {
      const r = m.getBoundingClientRect();
      const off = (axis === "x" ? r.left - base.left : r.top - base.top) + at;
      return { key: m.getAttribute("data-rail-key") || m.textContent, label: m.getAttribute("data-rail-mark"), frac: full > 0 ? off / full : 0, off };
    });
    setSt({ pos: full > 0 ? at / full : 0, size: full > 0 ? Math.min(1, view / full) : 1, marks });
  };
  useEffect(() => {
    const el = targetRef.current; if (!el) return undefined;
    measure();
    const on = () => measure();
    el.addEventListener("scroll", on, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => measure()) : null;
    if (ro) { ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild); }
    return () => { el.removeEventListener("scroll", on); if (ro) ro.disconnect(); };
  }, [targetRef, axis, ...deps]);   // eslint-disable-line react-hooks/exhaustive-deps
  const scrollToFrac = (frac, smooth) => {
    const el = targetRef.current; if (!el) return;
    const full = axis === "x" ? el.scrollWidth : el.scrollHeight;
    const v = Math.max(0, frac * full);
    el.scrollTo(axis === "x" ? { left: v, behavior: smooth ? "smooth" : "auto" } : { top: v, behavior: smooth ? "smooth" : "auto" });
  };
  const fracAt = (clientX) => { const r = trackRef.current.getBoundingClientRect(); return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) - st.size / 2; };
  const onDown = (e) => { if (!trackRef.current) return; dragRef.current = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { } scrollToFrac(fracAt(e.clientX), false); };
  const onMove = (e) => { if (dragRef.current) scrollToFrac(fracAt(e.clientX), false); };
  const onUp = () => { dragRef.current = false; };
  if (st.size >= 0.999) return null;   // 넘치지 않으면 레일이 필요 없다
  const left = Math.min(1 - st.size, st.pos) * 100, width = Math.max(6, st.size * 100);
  return (
    <div style={{ margin: "2px 2px 10px", userSelect: "none" }}>
      <div ref={trackRef} role="scrollbar" aria-orientation="horizontal" aria-label={ariaLabel} aria-valuenow={Math.round(st.pos * 100)} aria-valuemin={0} aria-valuemax={100} tabIndex={0}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onKeyDown={(e) => { if (e.key === "ArrowRight") scrollToFrac(st.pos + st.size * 0.8, true); else if (e.key === "ArrowLeft") scrollToFrac(st.pos - st.size * 0.8, true); }}
        style={{ position: "relative", height: 14, cursor: "pointer", touchAction: "none" }}>
        {/* 홈: 어두운 홈 + 위쪽 얇은 그림자(파인 느낌) */}
        <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 4, height: 6, borderRadius: 3, background: "rgba(0,0,0,.38)", boxShadow: "inset 0 1px 1px rgba(0,0,0,.6), 0 1px 0 rgba(255,255,255,.05)" }} />
        {st.marks.map((m) => <div key={"t" + m.key} aria-hidden="true" style={{ position: "absolute", left: m.frac * 100 + "%", top: 2, width: 2, height: 10, borderRadius: 1, background: "rgba(236,203,134,.35)" }} />)}
        {/* 손잡이: 황동 막대 */}
        <div aria-hidden="true" style={{ position: "absolute", left: left + "%", width: width + "%", top: 2, height: 10, borderRadius: 5, background: "linear-gradient(180deg,#F3DFAE,#C49A50 55%,#8A6C2F)", boxShadow: "0 1px 2px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.45)", transition: dragRef.current ? "none" : "left .12s linear" }} />
      </div>
      {st.marks.length > 0 && (
        <div style={{ position: "relative", height: 16, marginTop: 3 }}>
          {st.marks.map((m, i) => {
            const nextFrac = i + 1 < st.marks.length ? st.marks[i + 1].frac : 1;
            return (
              <button key={"l" + m.key} type="button" onClick={() => scrollToFrac(m.frac, true)}
                style={{ position: "absolute", left: m.frac * 100 + "%", maxWidth: Math.max(0, (nextFrac - m.frac) * 100) + "%", top: 0, padding: "0 3px", border: "none", background: "transparent", cursor: "pointer", fontSize: 10, fontWeight: 800, color: "#D9C189", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "16px" }}>{m.label}</button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* (v0.9.0, 사용자 요청) 창 전체가 스크롤되는 화면에서 한 구역(targetRef)만 재는 세로 황동 스크롤 바 — oc-brass-scroll과 같은 굵기·색. 데스크톱 소셜 피드의 오른쪽에 쓴다.
 *  부모(위에 붙는 머리, position: sticky) 바로 아래에서 화면 아래(탭바 위)까지 서고, 끌거나 홈을 누르면 그 자리로 창을 스크롤한다. 스크롤마다 React를 다시 그리지 않게 DOM에 바로 쓴다. */
export function BrassPageBar({ targetRef, bottomInset = 0, gap = 0, right = 0, ready = true, ariaLabel }) {
  const barRef = useRef(null), thumbRef = useRef(null), geo = useRef(null), drag = useRef(null);
  useEffect(() => {
    let raf = 0;
    const paint = () => {
      raf = 0;
      const bar = barRef.current, thumb = thumbRef.current, el = targetRef.current;
      if (!bar || !thumb) return;
      if (!el) { bar.style.visibility = "hidden"; geo.current = null; return; }   // 보여 줄 게시물이 없음
      const head = bar.parentElement.getBoundingClientRect(), box = el.getBoundingClientRect();
      const top = head.bottom + gap, view = window.innerHeight - bottomInset - top;   // 머리 아래로 피드가 보이는 높이
      const stuckView = window.innerHeight - bottomInset - (head.height + gap);        // 머리가 위에 붙었을 때의 높이
      const max = box.height - stuckView;                                             // 창을 이만큼 내리면 피드 끝
      const on = view > 60 && max > 4;
      bar.style.visibility = on ? "visible" : "hidden";
      if (!on) { geo.current = null; return; }
      const thumbH = Math.max(36, Math.min(view - 8, view * (stuckView / box.height)));
      const pos = Math.max(0, Math.min(1, (top - box.top) / max));
      bar.style.height = view + "px";
      thumb.style.height = thumbH + "px";
      thumb.style.transform = "translateY(" + pos * (view - thumbH) + "px)";
      bar.setAttribute("aria-valuenow", String(Math.round(pos * 100)));
      geo.current = { max, room: view - thumbH, stuckRoom: Math.max(1, stuckView - Math.max(36, Math.min(stuckView - 8, stuckView * (stuckView / box.height)))), origin: window.scrollY + box.top - (head.height + gap) };   // origin: 피드 첫머리가 머리 바로 아래 오는 창 스크롤 값
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
    ask();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(ask) : null;
    if (ro) { if (targetRef.current) ro.observe(targetRef.current); if (barRef.current) ro.observe(barRef.current.parentElement); }
    return () => { if (raf) cancelAnimationFrame(raf); window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask); if (ro) ro.disconnect(); };
  }, [targetRef, bottomInset, gap, ready]);   // ready: 피드가 나중에 그려지면 그때 다시 잰다
  const go = (frac, smooth) => { const g = geo.current; if (g) window.scrollTo({ top: g.origin + Math.max(0, Math.min(1, frac)) * g.max, behavior: smooth ? "smooth" : "auto" }); };
  const onDown = (e) => {
    const g = geo.current; if (!g) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
    const th = thumbRef.current.getBoundingClientRect();
    if (e.clientY < th.top || e.clientY > th.bottom) go((e.clientY - barRef.current.getBoundingClientRect().top - th.height / 2) / Math.max(1, g.room), true);   // 홈을 누르면 그 자리로
    else drag.current = { y: e.clientY, at: window.scrollY };
  };
  // 끈 거리만큼만 움직인다 — 끄는 도중 머리가 위에 붙으면 막대 자체가 올라가므로, 막대 안의 위치로 계산하면 스크롤이 튄다
  const onMove = (e) => { const g = geo.current, d = drag.current; if (d && g) window.scrollTo({ top: Math.min(g.origin + g.max, d.at + ((e.clientY - d.y) / g.stuckRoom) * g.max), behavior: "auto" }); };
  const onUp = () => { drag.current = null; };
  return (
    <div ref={barRef} role="scrollbar" aria-orientation="vertical" aria-label={ariaLabel} aria-valuenow={0} aria-valuemin={0} aria-valuemax={100} tabIndex={0} data-brass-page-bar=""
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onKeyDown={(e) => { const d = e.key === "ArrowDown" || e.key === "PageDown" ? 1 : e.key === "ArrowUp" || e.key === "PageUp" ? -1 : 0; if (d) { e.preventDefault(); window.scrollBy({ top: d * (e.key[0] === "P" ? 600 : 120), behavior: "smooth" }); } }}
      style={{ position: "absolute", top: "calc(100% + " + gap + "px)", right, width: 14, visibility: "hidden", cursor: "pointer", touchAction: "none" }}>
      <div ref={thumbRef} style={{ width: 6, margin: "0 auto", borderRadius: 3, background: "rgba(236,203,134,.45)" }} />
    </div>
  );
}
