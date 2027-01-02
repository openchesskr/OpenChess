// (v0.9.8) 처음 온 사람에게 한 번만 보이는 시작 화면. 여는 조건은 App.jsx(startOpen), 검사는 scripts/check-first-visit.mjs.
//  (사용자 지정) 링크 미리보기 카드와 같은 디자인이다. 위는 홈 카드의 타일 모자이크와 이름판, 아래는 고를 수 있는 곳 네 군데의 카드.
//  그림은 lib/posterArt.js를 링크 카드와 함께 쓴다. 휴대폰은 카드를 가로로 눕혀 쌓고(왼쪽 글, 오른쪽 그림), 데스크톱은 네 장을 나란히 세운다.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t, lang, WORD_BREAK } from "../lib/i18n.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { C } from "../lib/storeArt.js";
import { POSTER, mosaic } from "../lib/posterArt.js";

const { cr, cr2, br, dk, dk2, go } = C;
// 바탕, 글자, 이름표 바탕, 이름표 글자는 링크 카드와 같은 짝
const CARDS = [
  { key: "learn", art: "learn", bg: cr, ink: dk, tag: dk, tagInk: cr, name: () => t("학습"), head: () => t("체스 배우기") },
  { key: "bot", art: "play", bg: dk, ink: cr, tag: go, tagInk: dk, name: () => t("플레이"), head: () => t("봇과 한 판") },
  { key: "puzzle", art: "puzzle", bg: go, ink: dk, tag: dk, tagInk: cr, name: () => t("퍼즐"), head: () => t("퍼즐 풀기") },
  { key: "browse", art: "analysis", bg: br, ink: cr, tag: cr, tagInk: dk, name: () => t("분석"), head: () => t("둘러보기") },
];
const LEAVE_MS = 320;
const FONT = (lang === "ko" ? "'Noto Sans KR'," : /^(en|es|uz)$/.test(lang) ? "'Noto Sans'," : "") + SITE_FONT;
const TIGHT = lang === "hi" ? "0" : "-.035em";

const CSS = `
.oc-start{position:fixed;inset:0;z-index:300;overflow:hidden auto;background:${dk2};font-family:${FONT};display:flex;flex-direction:column;outline:none}
.oc-start-top{position:relative;flex:none;height:calc(50vw + env(safe-area-inset-top));background:${br};overflow:hidden}
.oc-start-top>svg{position:absolute;left:0;bottom:0;width:100%;height:100%;display:block}
.oc-start-top>svg.wide{display:none}
.oc-start-plate{position:absolute;left:25%;right:25%;bottom:12.5vw;height:25vw;background:${cr};color:${br};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center}
.oc-start-word{display:block;background:${dk};-webkit-mask:url(/OpenChessLogo.webp) no-repeat;mask:url(/OpenChessLogo.webp) no-repeat;--w:128px;width:var(--w);height:calc(var(--w)*.2295);-webkit-mask-size:calc(var(--w)*1.3115) auto;mask-size:calc(var(--w)*1.3115) auto;-webkit-mask-position:calc(var(--w)*-.3115) calc(var(--w)*-.1189);mask-position:calc(var(--w)*-.3115) calc(var(--w)*-.1189)}
.oc-start-plate h1{margin:0;font-size:17px;line-height:1.2;font-weight:900;letter-spacing:${TIGHT};text-wrap:balance}
.oc-start-cards{flex:1 0 auto;display:grid;grid-auto-rows:minmax(98px,1fr)}
.oc-start-card{--a:calc((100vh - 50vw - 62px)/4);position:relative;display:grid;grid-template-columns:minmax(0,1fr) clamp(98px,var(--a),44vw);padding:0;border:none;border-radius:0;font:inherit;text-align:left;cursor:pointer;overflow:hidden;-webkit-tap-highlight-color:transparent}
@supports (height:100dvh){.oc-start-card{--a:calc((100dvh - 50vw - 62px)/4)}}
.oc-start-txt{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-end;min-width:0;padding:10px 12px clamp(12px,2.1vh,18px) 20px}
.oc-start-tag{font-size:12.5px;line-height:1.2;font-weight:700;padding:4px 8px 5px;margin-bottom:9px;white-space:nowrap}
.oc-start-txt b{font-size:clamp(25px,7.6vw,34px);line-height:1.14;font-weight:900;letter-spacing:${TIGHT};text-wrap:balance}
.oc-start-art{position:relative;overflow:hidden;min-height:100%}
.oc-start-art svg{position:absolute;inset:0;width:100%;height:100%;display:block;transition:transform .32s cubic-bezier(.2,.8,.3,1)}
.oc-start-card:after{content:"";position:absolute;inset:0;background:${dk2};opacity:0;transition:opacity .2s;pointer-events:none}
.oc-start-card.off:after{opacity:.62}
.oc-start-card.on .oc-start-art svg{transform:scale(1.09)}
.oc-start-card:focus-visible,.oc-start-login:focus-visible{outline:4px solid #16B5A6;outline-offset:-6px;z-index:1}
@media (hover:hover){.oc-start-card:hover .oc-start-art svg{transform:scale(1.05)}}
.oc-start-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:62px;box-sizing:border-box;padding:8px 10px calc(8px + env(safe-area-inset-bottom)) 20px;background:${dk2};color:${cr2};font-size:12.5px;line-height:1.45}
.oc-start-foot p{margin:0;text-wrap:balance}
.oc-start-login{flex:none;min-height:44px;padding:0 16px;border:none;background:${cr};color:${dk};font:inherit;font-size:14px;font-weight:800;cursor:pointer;white-space:nowrap}
.oc-start .oc-tl{transform-box:fill-box;transform-origin:center;animation:ocTl .42s cubic-bezier(.3,1.2,.5,1) backwards;animation-delay:calc(var(--i)*38ms)}
@keyframes ocTl{from{opacity:0;transform:scale(.7)}}
html[data-perf="lite"] .oc-start .oc-tl{animation:none}
@media (min-width:600px) and (orientation:portrait){
  .oc-start-plate h1{font-size:32px}.oc-start-word{--w:230px}.oc-start-plate{gap:10px}
  .oc-start-txt{padding:24px 24px 30px 36px}.oc-start-txt b{font-size:46px}.oc-start-tag{font-size:17px;padding:6px 12px 7px;margin-bottom:14px}
  .oc-start-foot{padding-left:36px;font-size:15px}
}
@media (min-width:760px) and (orientation:landscape){
  .oc-start-top{flex:1 1 0;height:auto;min-height:0}
  .oc-start-top>svg{display:none}.oc-start-top>svg.wide{display:block}
  .oc-start-plate{left:50%;right:auto;bottom:0;height:100%;aspect-ratio:2/1;width:auto;transform:translateX(-50%);gap:clamp(4px,1.6vh,18px)}
  .oc-start-word{--w:clamp(140px,19vw,350px)}
  .oc-start-plate h1{font-size:clamp(18px,2.3vw,42px)}
  .oc-start-cards{flex:none;grid-auto-rows:auto;grid-template-columns:repeat(4,minmax(0,1fr))}
  .oc-start-card{grid-template-columns:none;grid-template-rows:min(25vw,46vh) auto}
  .oc-start-art{order:-1}
  .oc-start-txt{padding:clamp(10px,1.5vw,28px) clamp(12px,1.7vw,32px) clamp(12px,1.9vw,34px)}
  .oc-start-txt b{font-size:clamp(19px,2.35vw,44px)}
  .oc-start-tag{font-size:clamp(11.5px,1.05vw,19px);margin-bottom:clamp(6px,.8vw,14px);padding:.3em .65em .36em}
  .oc-start-foot{min-height:60px;padding:8px clamp(12px,1.7vw,32px);font-size:clamp(12.5px,1.05vw,17px)}
}
@media (max-height:480px) and (orientation:landscape){.oc-start-top{display:none}.oc-start-cards{flex:1 0 auto}}
`;
const html = (s) => ({ __html: s });

/** onPick("learn" | "bot" | "puzzle" | "browse"), onLogin() */
export function StartScreen({ onPick, onLogin }) {
  const [picked, setPicked] = useState(null);
  const art = useMemo(() => ({ tall: html(mosaic(8, 4)), wide: html(mosaic(24, 2, 3)), ...Object.fromEntries(CARDS.map((c) => [c.key, html(POSTER[c.art]())])) }), []);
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
    <div ref={ref} className="oc-start" role="dialog" aria-modal="true" aria-labelledby="oc-start-title" tabIndex={-1} onKeyDown={onKey} style={{ wordBreak: WORD_BREAK }}>
      <style>{CSS}</style>
      <div className="oc-start-top">
        <svg viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true" dangerouslySetInnerHTML={art.tall} />
        <svg className="wide" viewBox="0 0 2400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" dangerouslySetInnerHTML={art.wide} />
        <div className="oc-start-plate">
          <span className="oc-start-word" role="img" aria-label="OpenChess" />
          <h1 id="oc-start-title">{t("첫 수를 둘 차례")}</h1>
        </div>
      </div>
      <div className="oc-start-cards">
        {CARDS.map((c) => (
          <button key={c.key} data-start={c.key} onClick={() => pick(c.key)} className={"oc-start-card" + (picked ? (picked === c.key ? " on" : " off") : "")} style={{ background: c.bg, color: c.ink }}>
            <span className="oc-start-txt">
              <span className="oc-start-tag" style={{ background: c.tag, color: c.tagInk }}>{c.name()}</span>
              <b>{c.head()}</b>
            </span>
            <span className="oc-start-art"><svg viewBox="0 0 630 630" preserveAspectRatio="xMidYMid slice" aria-hidden="true" dangerouslySetInnerHTML={art[c.key]} /></span>
          </button>
        ))}
      </div>
      <div className="oc-start-foot">
        <p>{t("가입 없이 바로 시작. 나중에 가입해도 푼 퍼즐과 끝낸 레슨은 그대로")}</p>
        <button className="oc-start-login" onClick={onLogin}>{t("로그인")}</button>
      </div>
    </div>
  );
}
