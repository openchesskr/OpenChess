// (v0.8.5, 사용자 요청) 오프닝 도감·마스터 도감 시작 연출 — 중앙 회로 칩을 클로즈업한 화면에서 칩 둘레에 각 갈래 방향을 가리키는 흐린 파셋 화살표를 띄운다.
//  화살표를 누르면 그 방향의 첫 갈래로 빠르게 날아간다(이동은 각 도감이 onGo에서 처리). 트리 캔버스(논리 좌표) 안에 그리므로 확대·이동을 함께 따른다.
//  화살표 모양은 facetIcons.jsx의 FacetArrow 부품(면 분할, 왼쪽 위 광원)을 방향별 좌표로 그대로 그린다(회전시키지 않아 광원이 유지된다).
import React from "react";
import { FacetArrow } from "./facetIcons.jsx";

const DIR_VEC = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
export const INTRO_ARROW_DIRS = DIR_VEC;
const BOX = 46;
const CSS = Object.entries(DIR_VEC).map(([d, [x, y]]) => `@keyframes oc-ia-${d}{0%,100%{transform:translate(0,0)}50%{transform:translate(${x * 5}px,${y * 5}px)}}.oc-ia-${d}{animation:oc-ia-${d} 1.5s ease-in-out infinite}`).join("")
  + ".oc-ia-btn{transition:opacity .45s ease}.oc-ia-btn:hover .oc-ia-g{opacity:.85}.oc-ia-g{opacity:.42;transition:opacity .2s ease}";

/** dirs: [{ dir: "N"|"E"|"S"|"W", label }], cx·cy: 칩 중심(논리 좌표), gap: 칩 중심에서 화살표 중심까지 거리. */
export function IntroDirArrows({ cx, cy, gap, dirs, show, onGo }) {
  return (
    <>
      <style>{CSS}</style>
      {dirs.map(({ dir, label }) => {
        const [ux, uy] = DIR_VEC[dir], c = BOX / 2, L = 15;
        return (
          <button key={dir} type="button" className="no-pan oc-ia-btn" aria-label={label} title={label} tabIndex={show ? 0 : -1} aria-hidden={!show}
            onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onGo(dir); }}
            style={{ position: "absolute", left: cx + ux * gap - c, top: cy + uy * gap - c, width: BOX, height: BOX, padding: 0, border: "none", background: "transparent", cursor: "pointer", zIndex: 4, opacity: show ? 1 : 0, pointerEvents: show ? "auto" : "none" }}>
            <svg className={"oc-ia-" + dir} width={BOX} height={BOX} viewBox={`0 0 ${BOX} ${BOX}`} aria-hidden="true" style={{ overflow: "visible", display: "block" }}>
              <g className="oc-ia-g" style={{ filter: "drop-shadow(0 1px 1px rgba(60,40,10,.35))" }}>
                <FacetArrow pts={[[c - ux * L, c - uy * L], [c + ux * L, c + uy * L]]} w={8} head={15} />
              </g>
            </svg>
          </button>
        );
      })}
    </>
  );
}
