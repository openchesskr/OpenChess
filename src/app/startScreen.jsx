// (v0.9.8) 처음 온 사람에게 한 번만 보이는 시작 화면. 여는 조건은 App.jsx(startOpen), 검사는 scripts/check-first-visit.mjs.
//  (사용자 지정) 링크 미리보기 카드와 같은 디자인이다. 위는 홈 카드의 타일 모자이크와 이름판, 아래는 고를 수 있는 곳 네 군데의 카드. 카드를 고르면 그곳의 짧은 튜토리얼(startTour.jsx)이 펼쳐진다.
//  그림은 lib/posterArt.js를 링크 카드와 함께 쓴다. 휴대폰은 카드를 가로로 눕혀 쌓고(왼쪽 글, 오른쪽 그림), 데스크톱은 네 장을 나란히 세운다.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t, lang, WORD_BREAK } from "../lib/i18n.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { C } from "../lib/storeArt.js";
import { POSTER, mosaic } from "../lib/posterArt.js";
import { StartTour } from "./startTour.jsx";

const { cr, cr2, br, dk, dk2, go } = C;
// 바탕, 글자, 이름표 바탕, 이름표 글자는 링크 카드와 같은 짝
const CARDS = [
  { key: "learn", art: "learn", bg: cr, ink: dk, tag: dk, tagInk: cr, name: () => t("학습"), head: () => t("체스 배우기") },
  { key: "bot", art: "play", bg: dk, ink: cr, tag: go, tagInk: dk, name: () => t("플레이"), head: () => t("봇과 한 판") },
  { key: "puzzle", art: "puzzle", bg: go, ink: dk, tag: dk, tagInk: cr, name: () => t("퍼즐"), head: () => t("퍼즐 풀기") },
  { key: "browse", art: "analysis", bg: br, ink: cr, tag: cr, tagInk: dk, name: () => t("분석"), head: () => t("둘러보기") },
];
const FONT = (lang === "ko" ? "'Noto Sans KR'," : /^(en|es|uz)$/.test(lang) ? "'Noto Sans'," : "") + SITE_FONT;
const TIGHT = lang === "hi" ? "0" : "-.035em";

// 카드 그림의 움직임(그림 안의 pa- 부분, lib/posterArt.js). 처음에 한 번 짜 맞춰지고(.in), 그 뒤로는 차례가 온 카드 한 장만(.go) 움직인다. 쉬는 카드는 animation이 아예 없어 기기가 일하지 않는다.
// 동작의 keyframes는 14초 기준이고 앞 25%(3.5초)에서 끝나 제자리로 돌아온다. TURN_MS 뒤에 .go를 뗀다.
const INTRO_MS = 1900, TURN_MS = 3900;
const ART_CSS = `
.in .pa-stair{animation:paStair .8s cubic-bezier(.2,.9,.25,1) backwards}.pa-i1{--k:1}.pa-i2{--k:2}.pa-i3{--k:3}
.in .pa-stair{animation-delay:calc(.15s + var(--k,0)*.1s)}
.in .pa-land{animation:paLand .5s cubic-bezier(.3,1.3,.5,1) calc(.6s + var(--k,0)*.1s) backwards}
.go .pa-hop{animation:paHop 14s calc(var(--k,0)*.34s) backwards}
.pa-sun{transform-origin:480px 168px}.in .pa-sun{animation:paSun .9s cubic-bezier(.2,.9,.3,1) .5s backwards}.go .pa-sun{animation:paGlow 14s}
@keyframes paStair{from{transform:translateY(470px)}}
@keyframes paLand{from{opacity:0;transform:translateY(-70px)}}
@keyframes paHop{0%{transform:none;animation-timing-function:cubic-bezier(.2,.7,.4,1)}2.2%{transform:translateY(-46px);animation-timing-function:cubic-bezier(.6,0,.8,.4)}4.4%{transform:none;animation-timing-function:ease-out}5.4%{transform:translateY(-9px);animation-timing-function:ease-in}6.4%,100%{transform:none}}
@keyframes paSun{from{transform:translateY(260px)}}
@keyframes paGlow{0%,7%{transform:scale(1)}12%{transform:scale(1.13)}20%,100%{transform:scale(1)}}
.in .pa-kb{animation:paKb0 .8s cubic-bezier(.2,.9,.3,1) .25s backwards}.go .pa-kb{animation:paKb 14s}
.in .pa-kw{animation:paKw0 .8s cubic-bezier(.2,.9,.3,1) .35s backwards}.go .pa-kw{animation:paKw 14s}
.pa-q0{transform-origin:0 0}.go .pa-q0{animation:paQ 14s}
.pa-q1{transform-origin:630px 630px}.go .pa-q1{animation:paQ 14s}
@keyframes paKb0{from{transform:translate(-330px,-120px)}}
@keyframes paKw0{from{transform:translate(330px,120px)}}
@keyframes paKb{0%{transform:none;animation-timing-function:cubic-bezier(.5,0,.2,1)}6%,13%{transform:translate(34px,34px);animation-timing-function:cubic-bezier(.5,0,.2,1)}20%,100%{transform:none}}
@keyframes paKw{0%,3%{transform:none;animation-timing-function:cubic-bezier(.5,0,.2,1)}9%,14%{transform:translate(-34px,-34px);animation-timing-function:cubic-bezier(.5,0,.2,1)}21%,100%{transform:none}}
@keyframes paQ{0%{transform:scale(1);animation-timing-function:cubic-bezier(.5,0,.2,1)}9%{transform:scale(1.34);animation-timing-function:cubic-bezier(.5,0,.2,1)}21%,100%{transform:scale(1)}}
.pa-jig{transform-origin:360px 250px;transform:rotate(-12deg)}.in .pa-jig{animation:paJig0 .8s cubic-bezier(.25,1.1,.4,1) .45s backwards}.go .pa-jig{animation:paJig 14s}
.pa-pk{transform-origin:525px 190px}.go .pa-pk{animation:paPk 14s}
@keyframes paJig0{from{transform:translate(90px,-420px) rotate(38deg)}}
@keyframes paJig{0%{transform:rotate(-12deg);animation-timing-function:cubic-bezier(.4,0,.2,1)}3%{transform:translate(-8px,-16px) rotate(-5deg);animation-timing-function:cubic-bezier(.5,0,.3,1)}8%{transform:translate(-42px,58px) scale(1.05) rotate(0);animation-timing-function:ease-in}9.4%,17%{transform:translate(-42px,58px) rotate(0);animation-timing-function:cubic-bezier(.4,0,.2,1)}23%,100%{transform:rotate(-12deg)}}
@keyframes paPk{0%,9.2%{transform:none}10.4%{transform:rotate(8deg)}12%{transform:rotate(-5deg)}13.6%,100%{transform:none}}
.pa-arrow{transform-origin:157.5px 472.5px}.in .pa-arrow{animation:paArrow0 .6s cubic-bezier(.2,.8,.3,1) .9s backwards}.go .pa-arrow{animation:paArrow 14s}
.go .pa-bishop{animation:paBishop 14s}
.pa-prey{transform-origin:472px 200px}.go .pa-prey{animation:paPrey 14s}
.pa-bar{transform-origin:0 630px}.in .pa-bar{animation:paBar0 .9s cubic-bezier(.2,.9,.3,1) .5s backwards}.go .pa-bar{animation:paBar 14s}
.go .pa-line{animation:paLine 14s}
@keyframes paArrow0{from{transform:scale(0)}}
@keyframes paArrow{0%{transform:none;opacity:1}1.6%{transform:none;opacity:0}1.7%{transform:scale(0);opacity:1;animation-timing-function:cubic-bezier(.2,.8,.3,1)}5.4%,9.5%{transform:none;opacity:1}11.5%,22%{transform:none;opacity:0}24.5%,100%{transform:none;opacity:1}}
@keyframes paBishop{0%,6.4%{transform:none;opacity:1;animation-timing-function:cubic-bezier(.5,0,.15,1)}10.6%,20%{transform:translate(315px,-315px);opacity:1}21.8%{transform:translate(315px,-315px);opacity:0}21.9%{transform:none;opacity:0}24.5%,100%{transform:none;opacity:1}}
@keyframes paPrey{0%,9%{transform:none;opacity:1}11%,21.8%{transform:scale(.6);opacity:0}24.5%,100%{transform:none;opacity:1}}
@keyframes paBar0{from{transform:scaleY(0)}}
@keyframes paBar{0%,10%{transform:none;animation-timing-function:cubic-bezier(.3,.9,.25,1)}15.5%,20%{transform:scaleY(1.3147);animation-timing-function:cubic-bezier(.5,0,.2,1)}25%,100%{transform:none}}
@keyframes paLine{0%,10%{transform:none;animation-timing-function:cubic-bezier(.3,.9,.25,1)}15.5%,20%{transform:translateY(-124px);animation-timing-function:cubic-bezier(.5,0,.2,1)}25%,100%{transform:none}}
`;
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
.oc-start-card:focus-visible,.oc-start-login:focus-visible{outline:4px solid #16B5A6;outline-offset:-6px;z-index:1}
@media (hover:hover){.oc-start-card:hover .oc-start-art svg{transform:scale(1.05)}}
.oc-start-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:62px;box-sizing:border-box;padding:8px 10px calc(8px + env(safe-area-inset-bottom)) 20px;background:${dk2};color:${cr2};font-size:12.5px;line-height:1.45}
.oc-start-foot p{margin:0;text-wrap:balance}
.oc-start-login{flex:none;min-height:44px;padding:0 16px;border:none;background:${cr};color:${dk};font:inherit;font-size:14px;font-weight:800;cursor:pointer;white-space:nowrap}
.oc-start .oc-qt{transform-box:fill-box;transform-origin:center;transition:transform 1.1s cubic-bezier(.6,0,.2,1)}
${ART_CSS}
.oc-start .oc-tl{transform-box:fill-box;transform-origin:center;animation:ocTl .42s cubic-bezier(.3,1.2,.5,1) backwards;animation-delay:calc(var(--i)*38ms)}
@keyframes ocTl{from{opacity:0;transform:scale(.7)}}
html[data-perf="lite"] .oc-start svg g{animation:none!important}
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

/** onPick("learn" | "bot" | "puzzle" | "browse"): 튜토리얼을 마쳤거나 건너뛰었다. onLogin(): 로그인하지 않은 사람에게만 */
export function StartScreen({ onPick, onLogin }) {
  const [picked, setPicked] = useState(null), [turn, setTurn] = useState(-1);   // turn: -1이면 처음 짜 맞추는 중
  const art = useMemo(() => ({ tall: html(mosaic(8, 4)), wide: html(mosaic(24, 2, 3)), ...Object.fromEntries(CARDS.map((c) => [c.key, html(POSTER[c.art](true))])) }), []);
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    if (ref.current) ref.current.focus({ preventScroll: true });
    return () => { document.body.style.overflow = prev; };
  }, []);
  // 한 번에 카드 한 장씩 차례로 움직이고, 그때마다 모자이크의 사분원 두 칸이 90도 돈다. 튜토리얼이 열려 있거나 저사양 모드면 멈춘다.
  useEffect(() => {
    if (picked || document.documentElement.dataset.perf === "lite") return undefined;
    const id = setTimeout(() => {
      if (document.hidden) { setTurn((v) => v + 1); return; }
      const qs = ref.current ? [...ref.current.querySelectorAll(".oc-qt")].filter((q) => q.getClientRects().length) : [];
      for (let i = 0; i < 2 && qs.length; i++) { const q = qs.splice(Math.floor(Math.random() * qs.length), 1)[0], a = (+q.dataset.a || 0) + 90; q.dataset.a = a; q.style.transform = `rotate(${a}deg)`; }
      setTurn((v) => v + 1);
    }, turn < 0 ? INTRO_MS : TURN_MS);
    return () => clearTimeout(id);
  }, [turn, picked]);
  // 누른 카드가 그 자리에서 화면 전체로 펼쳐져 튜토리얼이 된다
  const pick = (c, e) => { const b = e.currentTarget.getBoundingClientRect(); setPicked({ card: c, rect: { t: Math.max(0, b.top), l: Math.max(0, b.left), r: Math.max(0, window.innerWidth - b.right), b: Math.max(0, window.innerHeight - b.bottom) } }); };
  const back = () => { const k = picked && picked.card.key; setPicked(null); requestAnimationFrame(() => { const b = ref.current && ref.current.querySelector(`[data-start="${k}"]`); if (b) b.focus({ preventScroll: true }); }); };
  // 키보드 초점은 이 화면 안에서만 돈다(뒤에 분석 탭이 있다)
  const onKey = (e) => {
    if (picked) return;
    if (e.key === "Escape") { onPick("browse"); return; }
    if (e.key !== "Tab" || !ref.current) return;
    const bs = [...ref.current.querySelectorAll("button")], first = bs[0], last = bs[bs.length - 1], a = document.activeElement;
    if (e.shiftKey && (a === first || a === ref.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  };
  return (
    <div ref={ref} className={"oc-start" + (turn < 0 ? " in" : "")} role="dialog" aria-modal="true" aria-labelledby="oc-start-title" tabIndex={-1} onKeyDown={onKey} style={{ wordBreak: WORD_BREAK }}>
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
        {CARDS.map((c, i) => (
          <button key={c.key} data-start={c.key} onClick={(e) => pick(c, e)} className="oc-start-card" style={{ background: c.bg, color: c.ink }}>
            <span className="oc-start-txt">
              <span className="oc-start-tag" style={{ background: c.tag, color: c.tagInk }}>{c.name()}</span>
              <b>{c.head()}</b>
            </span>
            <span className={"oc-start-art" + (!picked && turn >= 0 && turn % CARDS.length === i ? " go" : "")}><svg viewBox="0 0 630 630" preserveAspectRatio="xMidYMid slice" aria-hidden="true" dangerouslySetInnerHTML={art[c.key]} /></span>
          </button>
        ))}
      </div>
      <div className="oc-start-foot">
        <p>{t("가입 없이 바로 시작. 나중에 가입해도 푼 퍼즐과 끝낸 레슨은 그대로")}</p>
        {onLogin && <button className="oc-start-login" onClick={onLogin}>{t("로그인")}</button>}
      </div>
      {picked && <StartTour card={picked.card} rect={picked.rect} onBack={back} onDone={onPick} />}
    </div>
  );
}
