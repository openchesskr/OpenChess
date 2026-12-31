// (v0.9.0, 사용자 요청) 게시물 상세 화면 공용 2페이지 레이아웃 — 퍼즐 풀이·일일 퍼즐·유산·대국이 이 하나를 같이 쓴다.
//  · 데스크톱: 뷰포트 가운데를 기준으로 좌우 대칭 두 열(플레이 탭과 같은 양식). 두 열의 높이는 같다(오른쪽이 왼쪽 높이를 채운다).
//  · 모바일: 다른 탭과 같은 가로 넘김 2페이지(SwipePager).
//  apiRef.current.go(i): 모바일에서 페이지를 옮긴다(데스크톱에서는 두 쪽이 함께 보이므로 아무 일도 하지 않는다).
import { useEffect, useState } from "react";
import { SwipePager } from "./swipePager.jsx";

export const TWO_PANE_MIN = 900, TWO_PANE_GAP = 20, TWO_PANE_COL_W = 512;
const QUERY = "(min-width: " + TWO_PANE_MIN + "px)";

export function useTwoPane() {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia(QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(QUERY), on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}
/** 세로 스크롤바가 자리를 차지하는 브라우저에서는 본문 가운데가 뷰포트 가운데보다 스크롤바 폭의 절반만큼 왼쪽이다 — 그만큼(px)을 돌려준다. */
export function useViewportCenterShift(on) {
  const [shift, setShift] = useState(0);
  useEffect(() => {
    if (!on || typeof ResizeObserver === "undefined") return undefined;
    const de = document.documentElement;
    const measure = () => { const v = Math.max(0, Math.round((window.innerWidth - de.clientWidth) / 2)); setShift((p) => (p !== v ? v : p)); };
    const ro = new ResizeObserver(measure);
    ro.observe(de);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [on]);
  return on ? shift : 0;
}

/** left: 1페이지, right: 2페이지. inPage: 페이지 본문 안(스크롤바 폭 보정)인지, 전체 화면 창 안인지. stretch: 모바일에서도 두 페이지의 높이를 똑같이(긴 쪽에) 맞춘다 */
export function TwoPane({ wide, left, right, apiRef, inPage = true, stretch = false, colW = TWO_PANE_COL_W }) {
  const shift = useViewportCenterShift(wide && inPage);
  if (!wide) return <SwipePager label={false} stretch={stretch} apiRef={apiRef} pages={[{ key: "board", node: left }, { key: "info", node: right }]} />;
  return (
    <div data-two-pane="" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: TWO_PANE_GAP, maxWidth: "calc(2 * " + (typeof colW === "number" ? colW + "px" : colW) + " + " + TWO_PANE_GAP + "px)", margin: "0 auto", alignItems: "stretch", position: "relative", left: shift }}>
      <div style={{ minWidth: 0 }}>{left}</div>
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>{right}</div>
    </div>
  );
}
