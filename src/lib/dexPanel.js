// (v0.6.3) 도감 모식도 뷰포트 높이. (v0.8.8, 사용자 요청) 정사각형에 가깝게 — 남은 화면 높이에 맞추던 것을, 폭의 90%까지 늘린다.
//  다만 박스 전체가 한 화면(하단 내비게이션 위)에 들어오는 높이는 넘지 않는다 — 넘으면 어느 스크롤 위치에서도 모식도 전체를 볼 수 없다.
//  좁은 화면은 폭의 90%가 남은 화면 높이보다 작아 예전처럼 남은 화면을 채운다(이미 세로로 길다).
import { useLayoutEffect, useState } from "react";
export const DEX_NAV_H = 66;
export const DEX_PANEL_RATIO = 0.9;
export function dexPanelHeight(innerHeight, boxTop, vertical, reserve = 0, boxW = 0) {
  const fit = innerHeight - boxTop - reserve - (DEX_NAV_H + (vertical ? 8 : 0));
  const tall = Math.min(boxW * DEX_PANEL_RATIO, innerHeight - reserve - DEX_NAV_H - 16);
  return Math.max(400, Math.round(Math.max(fit, tall)));
}
// reserve: 박스 아래에 따로 두는 요소가 차지하는 높이. 박스 top은 문서 기준(스크롤 위치와 무관)으로 잰다.
export function useFitPanelHeight(boxRef, vertical, initial = 640, reserve = 0) {
  const [panelH, setPanelH] = useState(initial);
  useLayoutEffect(() => {
    const compute = () => { const el = boxRef.current; if (!el || el.classList.contains("schematic-fs")) return; const r = el.getBoundingClientRect(); if (!r.width) return; setPanelH(dexPanelHeight(window.innerHeight, r.top + window.scrollY, vertical, reserve, r.width)); };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, [vertical, reserve]); // eslint-disable-line react-hooks/exhaustive-deps
  return panelH;
}
