// (v0.9.8) 처음 온 사람에게 한 번만 보이는 시작 화면. 여는 조건은 App.jsx(startOpen), 검사는 scripts/check-first-visit.mjs.
//  화면 전체가 체스판 한 귀퉁이다. 아래(데스크톱은 오른쪽) 네 칸이 고를 수 있는 곳이고, 오른쪽 아래 칸은 실제 판처럼 밝은 칸이다.
//  밝은 칸에는 흑단 기물, 어두운 칸에는 상아 기물을 놓아 칸과 기물이 서로를 드러낸다. 나머지 판은 어둠에 잠겨 제목의 바탕이 된다.
import React, { useEffect, useRef, useState } from "react";
import { t, WORD_BREAK } from "../lib/i18n.js";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { FacetPieceAt, IVORY, EBONY } from "../components/pieceIcons.jsx";

// 고르는 순서 = 읽는 순서. light: 밝은 칸
const SQUARES = [
  { key: "learn", piece: "P", light: true, title: () => t("체스 배우기"), sub: () => t("기물 움직임부터 한 단계씩") },
  { key: "bot", piece: "N", light: false, title: () => t("봇과 한 판"), sub: () => t("레이팅 400부터 상대 선택") },
  { key: "puzzle", piece: "Q", light: false, title: () => t("퍼즐 풀기"), sub: () => t("한 수로 끝내는 체크메이트부터") },
  { key: "browse", piece: "R", light: true, title: () => t("둘러보기"), sub: () => t("분석 보드로 이동") },
];
const LEAVE_MS = 300;

const CSS = `
.oc-start{--sq:50vw;position:fixed;inset:0;z-index:300;overflow-y:auto;overflow-x:hidden;background:${T.ebony};color:${T.ivoryHi};font-family:${SITE_FONT};display:flex;flex-direction:column}
.oc-start-ground{position:absolute;right:0;bottom:0;width:100%;height:100%;pointer-events:none;opacity:.5;
  background:conic-gradient(${T.ebony2} 25%,transparent 0 50%,${T.ebony2} 0 75%,transparent 0) right bottom/calc(var(--sq)*2) calc(var(--sq)*2)}
.oc-start-head{position:relative;flex:1 0 auto;display:flex;flex-direction:column;padding:calc(14px + env(safe-area-inset-top)) 20px 26px}
.oc-start-bar{display:flex;align-items:center;justify-content:space-between;min-height:44px}
.oc-start-brand{display:block;height:34px;width:auto}
.oc-start-login{min-height:44px;padding:0 4px;background:none;border:none;color:${T.brassHi};font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.oc-start-copy{margin-top:auto;padding-top:28px}
.oc-start-copy h1{margin:0;font-size:clamp(32px,9.6vw,44px);line-height:1.16;font-weight:800;letter-spacing:-.025em;text-wrap:balance}
.oc-start-copy p{margin:12px 0 0;max-width:30em;font-size:14.5px;line-height:1.55;color:${T.ivory};opacity:.86;text-wrap:balance}
.oc-start-board{position:relative;flex:none;align-self:flex-end;display:grid;grid-template-columns:var(--sq) var(--sq);grid-auto-rows:minmax(var(--sq),auto);padding-bottom:env(safe-area-inset-bottom);background:${T.boardDark}}
.oc-start-sq{position:relative;display:flex;flex-direction:column;justify-content:flex-end;gap:3px;min-width:0;padding:10px 14px 15px;border:none;border-radius:0;text-align:left;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .16s}
.oc-start-sq.lt{background:${T.boardLight};color:#3A2212}
.oc-start-sq.dk{background:${T.boardDark};color:#FFF8EA}
.oc-start-sq.on.lt{background:#EFD06A}
.oc-start-sq.on.dk{background:#A9812F}
.oc-start-sq:focus-visible{outline:3px solid #16B5A6;outline-offset:-5px}
.oc-start-sq svg{flex:1 1 0;min-height:0;width:100%;margin-bottom:6px;overflow:visible;display:block}
.oc-start-sq b{font-size:clamp(17px,calc(var(--sq)*.096),27px);line-height:1.2;font-weight:800;letter-spacing:-.02em}
.oc-start-sq small{font-size:clamp(12px,calc(var(--sq)*.058),16px);line-height:1.38;font-weight:500;opacity:.88}
.oc-start-pc{transition:transform .22s cubic-bezier(.2,.9,.3,1.2),opacity .2s;animation:ocStartPut .46s cubic-bezier(.3,1.25,.5,1) backwards}
.oc-start-sh{animation:ocStartSh .46s ease-out backwards}
@media (hover:hover){.oc-start-sq:hover .oc-start-pc{transform:translateY(-4px)}}
.oc-start-sq.on .oc-start-pc{transform:translateY(-7px)}
.oc-start-sq.off .oc-start-pc{opacity:.35}
@keyframes ocStartPut{from{opacity:0;transform:translateY(-26px)}}
@keyframes ocStartSh{from{opacity:0}}
@media (min-width:760px) and (orientation:landscape){
  .oc-start{--sq:min(50vh,30vw);flex-direction:row;overflow:hidden auto}
  .oc-start-head{flex:1 1 0;min-width:0;min-height:100%;box-sizing:border-box;padding:28px 40px 44px clamp(28px,5vw,76px)}
  .oc-start-copy h1{font-size:clamp(34px,4.5vw,68px);line-height:1.1}
  .oc-start-copy p{font-size:clamp(14.5px,1.25vw,18px);margin-top:18px;max-width:25em}
  .oc-start-sq{padding:calc(var(--sq)*.07) calc(var(--sq)*.08)}
}
@media (orientation:portrait) and (min-width:600px){.oc-start{--sq:min(50vw,34vh)}.oc-start-board{width:100%;grid-template-columns:1fr 1fr}.oc-start-ground{background-size:100vw calc(var(--sq)*2)}}
html[data-perf="lite"] :is(.oc-start-pc,.oc-start-sh){animation:none;transition:none}
`;

/** onPick("learn" | "bot" | "puzzle" | "browse"), onLogin() */
export function StartScreen({ onPick, onLogin }) {
  const [picked, setPicked] = useState(null);
  const ref = useRef(null), timer = useRef(0), pickRef = useRef(onPick); pickRef.current = onPick;
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    if (ref.current) ref.current.focus({ preventScroll: true });
    return () => { document.body.style.overflow = prev; clearTimeout(timer.current); };
  }, []);
  const pick = (k) => { if (picked) return; setPicked(k); timer.current = setTimeout(() => pickRef.current(k), LEAVE_MS); };
  // 키보드 초점은 이 화면 안에서만 돈다(뒤에 분석 탭이 있다)
  const onKey = (e) => {
    if (e.key === "Escape") { pick("browse"); return; }
    if (e.key !== "Tab" || !ref.current) return;
    const bs = [...ref.current.querySelectorAll("button")], first = bs[0], last = bs[bs.length - 1], a = document.activeElement;
    if (e.shiftKey && (a === first || a === ref.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  };
  return (
    <div ref={ref} className="oc-start" role="dialog" aria-modal="true" aria-labelledby="oc-start-title" tabIndex={-1} onKeyDown={onKey} style={{ outline: "none" }}>
      <style>{CSS}</style>
      <div className="oc-start-ground" aria-hidden="true" />
      <div className="oc-start-head">
        <div className="oc-start-bar">
          <img className="oc-start-brand" src="/OpenChessLogo.webp" alt="OpenChess" />
          <button className="oc-start-login" onClick={onLogin}>{t("로그인")}</button>
        </div>
        <div className="oc-start-copy">
          <h1 id="oc-start-title" style={{ wordBreak: WORD_BREAK }}>{t("첫 수를 둘 차례")}</h1>
          <p style={{ wordBreak: WORD_BREAK }}>{t("가입 없이 바로 시작. 나중에 가입해도 푼 퍼즐과 끝낸 레슨은 그대로")}</p>
        </div>
      </div>
      <div className="oc-start-board">
        {SQUARES.map((s, i) => (
          <button key={s.key} data-start={s.key} onClick={() => pick(s.key)} className={"oc-start-sq " + (s.light ? "lt" : "dk") + (picked ? (picked === s.key ? " on" : " off") : "")}>
            <svg viewBox="0 0 100 100" aria-hidden="true">
              {/* 빛이 왼쪽 위에서 오므로 그림자는 오른쪽 아래로 눕는다 */}
              <path className="oc-start-sh" style={{ animationDelay: 0.12 + i * 0.09 + "s" }} d="M28 92 L72 92 L96 84 L84 77 L60 80Z" fill="#1B1009" opacity={s.light ? 0.16 : 0.3} />
              <g className="oc-start-pc" style={{ animationDelay: 0.12 + i * 0.09 + "s" }}><FacetPieceAt type={s.piece} cx={50} cy={s.piece === "P" ? 56 : 50} h={s.piece === "P" ? 74 : 86} R={s.light ? EBONY : IVORY} /></g>
            </svg>
            <b style={{ wordBreak: WORD_BREAK }}>{s.title()}</b>
            <small style={{ wordBreak: WORD_BREAK }}>{s.sub()}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
