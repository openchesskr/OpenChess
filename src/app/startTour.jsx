// (v0.9.8, 사용자 요청) 시작 화면에서 고른 카드가 펼쳐져 나오는 튜토리얼. 설명을 읽는 대신 한 수씩 직접 두어 본다. 내용은 lib/startTour.js.
//  기물을 누르고 금색 칸을 누르거나, 끌어다 놓는다. 다른 곳을 누르면 움직일 기물이 고개를 흔들어 알려 준다.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t, WORD_BREAK } from "../lib/i18n.js";
import { C, piece } from "../lib/storeArt.js";
import { arrow, quarter } from "../lib/posterArt.js";
import { TOURS, sqXY, tourMove, tourPieces } from "../lib/startTour.js";
import { playMoveSfx } from "../lib/prefs.js";

const { cr, cr2, tan, br, dk, dk2, go, go2 } = C;
const NAME = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const BAR = 36;   // 평가 막대의 너비. 막대가 있으면 판을 그만큼 줄여 기물을 가리지 않는다
const REPLY_MS = 620, SETTLE_MS = 460;
const html = (s) => ({ __html: s });

const CSS = `
.oc-tour{position:fixed;inset:0;z-index:301;display:grid;grid-template-rows:auto auto minmax(0,1fr);overflow:hidden auto;outline:none;animation:ocTourOpen .62s cubic-bezier(.7,0,.16,1) backwards}
@keyframes ocTourOpen{from{clip-path:inset(var(--t) var(--r) var(--b) var(--l))}to{clip-path:inset(0 0 0 0)}}
.oc-tour.out{opacity:0;transition:opacity .24s}
.oc-tour-bar{display:flex;align-items:center;justify-content:space-between;padding:calc(4px + env(safe-area-inset-top)) 8px 4px 8px}
.oc-tour-bar button{min-height:44px;padding:0 12px;border:none;background:none;color:inherit;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.oc-tour-board{position:relative;justify-self:center;width:min(100vw,54vh);aspect-ratio:1;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer}
.oc-tour-board svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.oc-tour-sq{position:absolute;padding:0;border:none;background:none;pointer-events:none;border-radius:0}
.oc-tour button:focus-visible{outline:4px solid #16B5A6;outline-offset:-5px}
.oc-tour-body{display:flex;flex-direction:column;min-height:0;padding:18px 20px calc(18px + env(safe-area-inset-bottom))}
.oc-tour-copy{animation:ocTourCopy .42s cubic-bezier(.2,.8,.3,1) .1s backwards}
@keyframes ocTourCopy{from{opacity:0;transform:translateX(26px)}}
.oc-tour-steps{display:flex;gap:5px;margin-bottom:12px}
.oc-tour-steps i{width:22px;height:8px;background:currentColor;opacity:.22;transform-origin:left;transition:opacity .3s}
.oc-tour-steps i.ok{opacity:1}
.oc-tour h2{margin:0;font-size:clamp(25px,7.4vw,34px);line-height:1.16;font-weight:900;text-wrap:balance}
.oc-tour-msg{display:grid;margin-top:9px;font-size:15.5px;line-height:1.5;font-weight:600}
.oc-tour-msg p{grid-area:1/1;margin:0;max-width:26em;text-wrap:balance;transition:opacity .26s,transform .32s cubic-bezier(.2,.8,.3,1)}
.oc-tour-msg p.hid{opacity:0;transform:translateY(9px)}
.oc-tour-msg p.was{opacity:0;transform:translateY(-9px)}
.oc-tour-next{align-self:stretch;margin-top:auto;min-height:54px;padding:0 24px;border:none;font:inherit;font-size:17px;font-weight:800;cursor:pointer;transition:opacity .24s,transform .34s cubic-bezier(.2,1.1,.3,1),visibility 0s}
.oc-tour-next.hid{opacity:0;transform:translateY(16px);visibility:hidden}
.oc-tour-pc{transition:transform .42s cubic-bezier(.3,.9,.3,1)}
.oc-tour-pc.drag{transition:none}
.oc-tour-in{animation:ocTourDrop .46s cubic-bezier(.3,1.2,.5,1) backwards;animation-delay:calc(var(--d)*34ms)}
@keyframes ocTourDrop{from{opacity:0;transform:translateY(-34px)}}
.oc-tour-act{transition:transform .34s cubic-bezier(.3,1.2,.4,1),opacity .2s;transform-origin:50px 89px}
.oc-tour-act.hint{animation:ocTourHint 2.4s ease-in-out 1s infinite}
@keyframes ocTourHint{0%,36%,100%{transform:none}10%{transform:translateY(-11px)}20%{transform:none}27%{transform:translateY(-4px)}}
.oc-tour-act.sel{transform:translateY(-9px) scale(1.07)}
.oc-tour-act.no{animation:ocTourNo .36s}
@keyframes ocTourNo{25%{transform:rotate(-9deg)}60%{transform:rotate(7deg)}}
.oc-tour-act.gone{opacity:0;transform:scale(.55);transition-delay:.14s}
.oc-tour-act.fall{transform:rotate(84deg) translate(-4px,0);transition:transform .7s cubic-bezier(.5,0,.3,1.25) .3s}
.oc-tour-goal{transform-box:fill-box;transform-origin:center;animation:ocTourGoal 1.7s ease-in-out infinite}
@keyframes ocTourGoal{50%{transform:scale(.84)}}
.oc-tour-burst g{transform-box:view-box;animation:ocTourBurst .72s cubic-bezier(.15,.7,.3,1) forwards}
@keyframes ocTourBurst{from{transform:scale(.2) rotate(-50deg);opacity:1}55%{opacity:1}to{transform:scale(1) rotate(0);opacity:0}}
.oc-tour-eval{transition:transform .9s cubic-bezier(.3,.9,.25,1)}
.oc-tour-arrow{transition:opacity .25s;animation:ocTourArrow .5s cubic-bezier(.2,.8,.3,1) .6s backwards}
@keyframes ocTourArrow{from{transform:scale(0)}}
.oc-tour-label{position:absolute;right:0;display:flex;align-items:center;padding:0 16px;background:${dk};color:${go};font-size:clamp(14px,2.1vh,20px);font-weight:800;animation:ocTourLabel .44s cubic-bezier(.2,.9,.3,1) backwards}
@keyframes ocTourLabel{from{transform:translateX(100%)}}
@media (max-width:599px) and (min-height:740px){.oc-tour-body{padding-top:28px}.oc-tour h2{font-size:clamp(30px,9.2vw,40px)}.oc-tour-msg{margin-top:14px;font-size:17.5px}.oc-tour-steps{margin-bottom:18px}.oc-tour-steps i{width:30px;height:9px}}
@media (min-width:600px) and (orientation:portrait){.oc-tour-body{padding:30px 36px 34px}.oc-tour h2{font-size:44px}.oc-tour-msg{font-size:20px}.oc-tour-bar{padding:10px 24px}}
@media (min-width:640px) and (orientation:landscape){
  .oc-tour{grid-template-columns:minmax(0,1fr) min(100vh,58vw);grid-template-rows:auto minmax(0,1fr)}
  .oc-tour-bar{grid-area:1/1;padding:clamp(4px,2vh,26px) clamp(8px,3vw,52px)}
  .oc-tour-board{grid-area:1/2/3/3;width:100%;align-self:center}
  .oc-tour-body{grid-area:2/1;justify-content:flex-end;padding:0 clamp(20px,3.9vw,66px) clamp(18px,7vh,72px)}
  .oc-tour h2{font-size:clamp(24px,3.7vw,62px);line-height:1.13}
  .oc-tour-msg{margin-top:clamp(8px,2vh,20px);font-size:clamp(14px,1.35vw,21px)}
  .oc-tour-steps{margin-bottom:clamp(10px,3vh,26px)}.oc-tour-steps i{width:34px;height:10px}
  .oc-tour-next{align-self:flex-start;margin-top:clamp(12px,4.4vh,42px);min-height:clamp(46px,7.4vh,64px);padding:0 34px;font-size:clamp(15px,1.3vw,20px)}
}
html[data-perf="lite"] .oc-tour-act.hint,html[data-perf="lite"] .oc-tour-goal,html[data-perf="lite"] .oc-tour-in{animation:none}
`;

function Piece({ p, x, y, order, state, drag }) {
  const art = useMemo(() => html(piece(NAME[p.t], 0, 2, 1, p.w ? cr : dk, p.w ? cr2 : dk2)), [p.t, p.w]);
  return (
    <g className={"oc-tour-pc" + (drag ? " drag" : "")} style={{ transform: `translate(${x + (drag ? drag[0] : 0)}px,${y + (drag ? drag[1] : 0)}px)` }}>
      <g className="oc-tour-in" style={{ "--d": order }}><g className={"oc-tour-act " + state} dangerouslySetInnerHTML={art} /></g>
    </g>
  );
}

/** card: { key, bg, ink, tag, tagInk }, rect: 눌린 카드의 자리(펼쳐지는 시작점), onDone(key), onBack() */
export function StartTour({ card, rect, onDone, onBack }) {
  const tour = TOURS[card.key], [at, setAt] = useState(0), step = tour.steps[at];
  const [pieces, setPieces] = useState(() => tourPieces(tour.steps[0].fen));
  const [phase, setPhase] = useState("todo");   // todo → moving → done
  const [sel, setSel] = useState(false), [no, setNo] = useState(0), [drag, setDrag] = useState(null), [out, setOut] = useState(false);
  const ref = useRef(null), board = useRef(null), next = useRef(null), press = useRef(null), timers = useRef([]);
  const later = (f, ms) => timers.current.push(setTimeout(f, ms));
  useEffect(() => { if (ref.current) ref.current.focus({ preventScroll: true }); return () => timers.current.forEach(clearTimeout); }, []);
  useEffect(() => { if (phase === "done" && next.current) next.current.focus({ preventScroll: true }); }, [phase]);

  const [f0, r0, n] = step.view, from = step.move.slice(0, 2), to = step.move.slice(2, 4), last = at === tour.steps.length - 1;
  const xy = (sq) => { const [f, r] = sqXY(sq); return [(f - f0) * 100, (n - 1 - (r - r0)) * 100]; };
  const [fx, fy] = xy(from), [gx, gy] = xy(to);
  const play = () => {
    if (phase !== "todo") return;
    const take = pieces.some((p) => !p.gone && p.sq === to);
    setSel(false); setDrag(null); setPhase("moving"); setPieces((l) => tourMove(l, step.move)); playMoveSfx(take ? "x" : "");
    if (step.reply) { later(() => { setPieces((l) => tourMove(l, step.reply)); playMoveSfx(""); }, REPLY_MS); later(() => setPhase("done"), REPLY_MS + SETTLE_MS); }
    else later(() => setPhase("done"), SETTLE_MS);
  };
  const go1 = () => {
    if (last) { leave(); return; }
    const nx = tour.steps[at + 1];
    if (nx.fen) setPieces(tourPieces(nx.fen).map((p) => ({ ...p, id: at + 1 + p.id }))); else setPieces((l) => l.filter((p) => !p.gone));
    setAt(at + 1); setPhase("todo");
    if (ref.current) ref.current.focus({ preventScroll: true });
  };
  const leave = () => { if (out) return; setOut(true); later(() => onDone(card.key), 240); };
  const pad = step.bar ? BAR : 0, side = n * 100 + pad;
  const spot = (e) => { const b = board.current.getBoundingClientRect(), k = side / b.width; return [(e.clientX - b.left) * k - pad, (e.clientY - b.top) * k - pad / 2]; };
  const inSq = ([x, y], [a, b]) => x >= a && x < a + 100 && y >= b && y < b + 100;
  const down = (e) => {
    if (phase !== "todo" || (e.button || 0) > 0) return;
    const q = spot(e);
    if (inSq(q, [fx, fy])) { press.current = { q, was: sel, moved: false }; setSel(true); try { board.current.setPointerCapture(e.pointerId); } catch { } }
    else if (sel && inSq(q, [gx, gy])) play();
    else setNo((v) => v + 1);
  };
  const move = (e) => { const p = press.current; if (!p) return; const q = spot(e), d = [q[0] - p.q[0], q[1] - p.q[1]]; if (!p.moved && Math.hypot(d[0], d[1]) < 12) return; p.moved = true; setDrag(d); };
  const up = (e) => {
    const p = press.current; press.current = null; if (!p) return;
    if (p.moved) { const ok = e.type !== "pointercancel" && inSq(spot(e), [gx, gy]); setDrag(null); if (ok) play(); }
    else if (p.was) setSel(false);
  };
  const onKey = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); onBack(); return; }
    if (e.key !== "Tab" || !ref.current) return;
    const bs = [...ref.current.querySelectorAll("button")].filter((b) => !b.disabled), a = document.activeElement;
    if (e.shiftKey && (a === bs[0] || a === ref.current)) { e.preventDefault(); bs[bs.length - 1].focus(); }
    else if (!e.shiftKey && a === bs[bs.length - 1]) { e.preventDefault(); bs[0].focus(); }
  };
  useEffect(() => { if (!no) return undefined; const id = setTimeout(() => setNo(0), 380); return () => clearTimeout(id); }, [no]);

  const squares = useMemo(() => {
    let s = `<rect width="${n * 100}" height="${n * 100}" fill="${tan}"/>`;
    for (let r = 0; r < n; r++) for (let f = 0; f < n; f++) if ((f0 + f + r0 + r) % 2) s += `<rect x="${f * 100}" y="${(n - 1 - r) * 100}" width="100" height="100" fill="${br}"/>`;
    return html(s);
  }, [n, f0, r0]);
  const burst = useMemo(() => html(`<g style="transform-origin:${gx + 50}px ${gy + 50}px">${[0, 1, 2, 3].map((k) => quarter(gx + 50 - (k % 3 ? 0 : 110), gy + 50 - (k < 2 ? 110 : 0), 110, (k + 2) % 4, k % 2 ? go : cr)).join("")}</g>`), [gx, gy]);
  const arr = useMemo(() => html(`<g class="oc-tour-arrow" style="transform-origin:${fx + 50}px ${fy + 50}px">${arrow(fx + 50, fy + 50, gx + 50, gy + 50, 24, go, go2)}</g>`), [fx, fy, gx, gy]);
  const w = n * 100, white = step.bar ? step.bar[phase === "todo" ? 0 : 1] : 0, pct = (v) => (v / side) * 100 + "%", pos = (x, y) => ({ left: pct(x + pad), top: pct(y + pad / 2), width: pct(100), height: pct(100) });
  const ink = { background: card.tag, color: card.tagInk };
  return (
    <div ref={ref} className={"oc-tour" + (out ? " out" : "")} role="dialog" aria-modal="true" aria-labelledby="oc-tour-title" tabIndex={-1} onKeyDown={onKey}
      style={{ background: card.bg, color: card.ink, wordBreak: WORD_BREAK, "--t": rect.t + "px", "--r": rect.r + "px", "--b": rect.b + "px", "--l": rect.l + "px" }}>
      <style>{CSS}</style>
      <div className="oc-tour-bar">
        <button onClick={onBack}>{t("뒤로")}</button>
        <button onClick={leave}>{t("건너뛰기")}</button>
      </div>
      <div ref={board} className="oc-tour-board" style={{ background: dk2 }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <svg viewBox={`${-pad} ${-pad / 2} ${side} ${side}`} aria-hidden="true">
          <g dangerouslySetInnerHTML={squares} />
          {phase === "todo" ? <rect key={"g" + at} className="oc-tour-goal" x={gx} y={gy} width="100" height="100" fill={go} /> : <rect x={gx} y={gy} width="100" height="100" fill={go} />}
          {phase !== "todo" && <g key={"b" + at} className="oc-tour-burst" dangerouslySetInnerHTML={burst} />}
          {step.arrow && phase === "todo" && <g key={"a" + at} dangerouslySetInnerHTML={arr} />}
          {[...pieces].sort((a, b) => (a.id < b.id ? -1 : 1)).map((p, i) => {
            const [x, y] = xy(p.sq), me = phase === "todo" && p.sq === from && !p.gone;
            const state = p.gone ? "gone" : me ? (no ? "no" : sel ? "sel" : "hint") : step.mate && phase !== "todo" && p.t === "k" && !p.w ? "fall" : "";
            return <Piece key={p.id} p={p} x={x} y={y} order={i % 9} state={state} drag={me ? drag : null} />;
          })}
          {step.bar && <g transform={`translate(${-pad} ${-pad / 2})`}><rect width={pad} height={side} fill={dk2} /><rect className="oc-tour-eval" width={pad} height={side} fill={cr} style={{ transform: `translateY(${(1 - white) * side}px)` }} /><rect className="oc-tour-eval" y="-4" width={pad} height="8" fill={go} style={{ transform: `translateY(${(1 - white) * side}px)` }} /></g>}
        </svg>
        {step.label && phase === "done" && <span className="oc-tour-label" style={{ top: pct(200 + pad / 2), height: pct(100) }}>{step.label}</span>}
        {phase === "todo" && <button className="oc-tour-sq" style={pos(fx, fy)} aria-label={from} aria-pressed={sel} onClick={() => setSel(!sel)} />}
        {phase === "todo" && <button className="oc-tour-sq" style={pos(gx, gy)} aria-label={to} onClick={() => (sel ? play() : setNo(no + 1))} />}
      </div>
      <div className="oc-tour-body">
        <div key={at} className="oc-tour-copy">
          <div className="oc-tour-steps" role="img" aria-label={at + 1 + "/" + tour.steps.length}>{tour.steps.map((_, i) => <i key={i} className={i < at || (i === at && phase === "done") ? "ok" : ""} />)}</div>
          <h2 id="oc-tour-title">{step.head()}</h2>
          <div className="oc-tour-msg" aria-live="polite">
            <p className={phase === "todo" ? "" : "was"} aria-hidden={phase !== "todo"}>{step.todo()}</p>
            <p className={phase === "done" ? "" : "hid"} aria-hidden={phase !== "done"}>{step.done()}</p>
          </div>
        </div>
        <button ref={next} className={"oc-tour-next" + (phase === "done" ? "" : " hid")} disabled={phase !== "done"} style={ink} onClick={go1}>{last ? tour.cta() : t("다음")}</button>
      </div>
    </div>
  );
}
