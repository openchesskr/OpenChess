import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Cpu } from "./ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { GLYPH, MONO, useScramble, useGlitchFlicker } from "./OpenTextArt.jsx";
import { t, tx } from "../lib/i18n.js";

// (v0.7.2) 빠른 리뷰 전용 진입 연출 — 분석 진행률 0·25·50·75%마다 OPEN의 글자가 하나씩 켜지며
// OBSERVE → PRACTICE → EVALUATE → NEXT LEVEL 단어가 글리치와 함께 바뀐다. 분석이 끝나면
// NEXT LEVEL 확정 연출 뒤에 onDone을 불러 리뷰 화면으로 넘어간다. 이미 분석된 대국도 2~3초 동안 같은 연출을 보여 준다(v0.8.9). 애니메이션은 기기의 "애니메이션 줄이기"가 아니라 사이트 설정만 따른다.
// (v0.7.3) 단계는 분석 진행률이 아니라 시간 기준으로 한 칸씩 넘어간다 — 단계마다 최소 DWELL_MS씩 보여 줘서 분석이 빨리 끝나도 EVALUATE가 안 보이는 일이 없다.
const DWELL_MS = 700;
// (v0.7.4, 사용자 요청) 글자(O·P·E·N)가 거의 같은 시간씩 보이게 — 예전엔 분석 진행률(처음 25%가 엔진 준비로 가장 오래 걸림)에 맞춰 O가 대부분의 시간을 쓰고
// P·E·N이 1초 안에 몰려 지나갔다. 이제 단계 길이는 "예상 전체 시간 ÷ 4"(진행률로 계속 보정, MIN~MAX로 제한)로 정하고, 분석이 먼저 끝나면 남은 글자도 MIN씩 보여 준다.
const STAGE_MIN_MS = 1150, STAGE_MAX_MS = 6000, STAGE_DEFAULT_TOTAL_MS = 5200;
// (v0.8.9, 사용자 요청 "빠른 리뷰에 더 빨리 진입") 분석이 끝난 뒤 남은 글자는 짧게(DONE_STAGE_MS) 넘기고 확정 연출도 줄인다. 예전엔 분석이 끝나도 글자마다 1.15초 + 확정 1.42초를 더 기다렸다.
//  (사용자 요청) 이미 분석된 대국도 바로 넘기지 않고 네 글자를 고르게(CACHED_STAGE_MS) 켜는 2~3초 연출을 보여 준다.
const DONE_STAGE_MS = 260, CACHED_STAGE_MS = 560, FINALE_MS = 450, LEAVE_MS = 270;
// (v0.7.3) 게이지 막대 아래에 단계마다 붙는 이름 — 막대가 차기 시작하면 노이즈에서 풀려 나오고, 글리치 중에는 특수문자가 깜빡인다.
const GAUGE_LABELS = ["OPENING", "PUZZLE", "ENDGAME", "NETWORK"];
const WORDS = [
  { k: "O", w: "OBSERVE" },
  { k: "P", w: "PRACTICE" },
  { k: "E", w: "EVALUATE" },
  { k: "N", w: "NEXT LEVEL" },
];
const KEYFRAMES = `
@keyframes qr-jit{0%{transform:translate(0,0) skewX(0)}12%{transform:translate(-5px,1px) skewX(-8deg)}24%{transform:translate(4px,-2px) skewX(6deg)}36%{transform:translate(-2px,2px) skewX(0)}48%{transform:translate(6px,0) skewX(-5deg)}60%{transform:translate(-4px,-1px) skewX(4deg)}78%{transform:translate(2px,1px) skewX(0)}100%{transform:translate(0,0) skewX(0)}}
@keyframes qr-slice-a{0%{clip-path:inset(8% 0 78% 0)}20%{clip-path:inset(52% 0 20% 0)}40%{clip-path:inset(30% 0 52% 0)}60%{clip-path:inset(72% 0 6% 0)}80%{clip-path:inset(14% 0 66% 0)}100%{clip-path:inset(44% 0 36% 0)}}
@keyframes qr-slice-b{0%{clip-path:inset(60% 0 16% 0)}25%{clip-path:inset(10% 0 74% 0)}50%{clip-path:inset(66% 0 8% 0)}75%{clip-path:inset(26% 0 52% 0)}100%{clip-path:inset(40% 0 40% 0)}}
@keyframes qr-scan{from{background-position:0 0}to{background-position:0 6px}}
@keyframes qr-out{0%{transform:scaleY(1);opacity:1}60%{transform:scaleY(.04) scaleX(1.08);opacity:1}100%{transform:scaleY(.01) scaleX(1.3);opacity:0}}
@keyframes qr-caret{50%{opacity:0}}
`;

// (v0.7.4, 사용자 요청 버그 수정) OPEN 글자를 글꼴 글자(블록 문자) 대신 SVG 도형으로 그린다 — 안드로이드 등 기기마다 블록 문자 글꼴의 폭·높이가 달라 글자 높이를 잘못 재면
// 게이지와 이름이 OPEN 글자 위에 겹쳐 보였다. 이제 글자 칸(0.6×1 단위)을 사각형으로 직접 그리고 viewBox로 폭에 맞춰 늘려, 글꼴과 무관하게 비율이 고정되고 겹칠 수 없다.
// 글리치 중 깜빡이는 특수문자·적/청 색 번짐·가로 밀림은 그대로 재현한다.
const CELL_W = 0.6, LETTER_GAP = 1.2;
function GlitchLetter({ ch, x, on, glitch, colors }) {
  const base = GLYPH[ch].join("\n");
  const art = useGlitchFlicker(base, glitch && on, 70, 0.16);
  const rows = art.split("\n");
  const fill = on ? colors.brassHi : "rgba(143,116,76,.45)";
  const layer = (color, dx, key, blend) => (
    <g key={key} fill={color} style={blend ? { mixBlendMode: "screen" } : undefined}>
      {rows.map((row, r) => {
        const off = dx ? dx + ((((row.charCodeAt(r % Math.max(1, row.length)) || 0) + r * 7) % 5) - 2) * 0.1 : 0;
        return Array.from(row).map((c, k) => (c === " " ? null : c === "█"
          ? <rect key={r + "-" + k} x={x + k * CELL_W + off} y={r} width={CELL_W + 0.012} height={1.012} />
          : <text key={r + "-" + k} x={x + k * CELL_W + off + CELL_W / 2} y={r + 0.82} fontSize="0.9" textAnchor="middle" fontFamily="monospace" fontWeight="700">{c}</text>));
      })}
    </g>
  );
  return <g>{layer(fill, 0, "m", false)}{glitch && on && [layer("#D9736A", -0.35, "r", true), layer("#6FA8DC", 0.35, "b", true)]}</g>;
}

function GlitchLetters({ glitch, lit, colors }) {
  const letters = ["O", "P", "E", "N"];
  let x = 0; const xs = letters.map((ch, i) => { const cur = x; x += GLYPH[ch][0].length * CELL_W + (i < 3 ? LETTER_GAP * CELL_W : 0); return cur; });
  return (
    <svg viewBox={"0 0 " + x.toFixed(2) + " 5"} role="img" aria-label="OPEN" style={{ display: "block", width: "100%", height: "auto", overflow: "visible", transform: "skewX(-6deg)", filter: lit.length ? "drop-shadow(0 0 5px rgba(196,154,80,.6))" : "none", animation: glitch ? "qr-jit .42s steps(2) 1" : "none" }}>
      {letters.map((ch, i) => <GlitchLetter key={ch} ch={ch} x={xs[i]} on={lit.includes(i)} glitch={glitch} colors={colors} />)}
    </svg>
  );
}

// (v0.7.4, 사용자 요청) 게이지 한 칸이 가득 차는 순간, 그 칸 아래 이름이 글리치와 함께 바뀐다 — OPENING→OBSERVE, PUZZLE→PRACTICE, ENDGAME→EVALUATE, NETWORK→NEXT LEVEL.
function GaugeLabel({ idle, final, full, on, glitch, colors }) {
  const [burst, setBurst] = useState(false);
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) { firstRef.current = false; return undefined; }
    if (!full) return undefined;
    setBurst(true);
    const id = setTimeout(() => setBurst(false), 750);
    return () => clearTimeout(id);
  }, [full]);
  const text = full ? final : idle;
  const word = useScramble(text, on || full, 26, full ? 1 : 0);
  const shown = useGlitchFlicker(word, burst || (glitch && on), 70, burst ? 0.45 : 0.22);
  const hot = burst || (glitch && on);
  return (
    <div style={{ marginTop: 6, fontFamily: MONO, fontSize: full ? 10.5 : 9.5, fontWeight: 900, letterSpacing: ".08em", whiteSpace: "nowrap", textAlign: "center", color: full ? colors.text : on ? colors.brassHi : colors.soft, opacity: on || full ? 1 : 0.45,
      transform: burst ? "translateX(1.5px) skewX(-8deg)" : "none",
      textShadow: hot ? "-2px 0 #D9736A, 2px 0 #6FA8DC" : full ? "0 0 10px rgba(236,203,134,.7)" : on ? "0 0 8px rgba(196,154,80,.55)" : "none", transition: "color .25s, opacity .25s, font-size .2s" }}>{on || full ? shown : text}</div>
  );
}

// 한 글자(단계)가 보이는 시간 — 예상 전체 시간 ÷ 4(진행률로 보정), MIN~MAX 제한. 분석이 끝났으면 남은 단계는 MIN씩.
function stageLen(pct, done, elapsed, cached) {
  if (done) return cached ? CACHED_STAGE_MS : DONE_STAGE_MS;
  const est = pct >= 0.08 ? elapsed / pct : Math.max(STAGE_DEFAULT_TOTAL_MS, elapsed * 2.2);   // 아직 진행률이 없으면(엔진 준비 중) 지금까지 걸린 시간에 비례해 늘린다
  return Math.max(STAGE_MIN_MS, Math.min(STAGE_MAX_MS, est / 4));
}

export default function QuickReviewIntro({ done, gradedCount, total, colors, onDone }) {
  const pct = total ? Math.min(1, gradedCount / total) : 0;
    // 화면에 보이는 단계(shown)는 목표(target)를 향해 한 칸씩, 단계마다 최소 DWELL_MS를 채우고 넘어간다.
  const [shown, setShown] = useState(0);
  const [glitch, setGlitch] = useState(true);
  const [finale, setFinale] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const mountedAt = useRef(Date.now());
  // 들어오자마자(또는 캐시를 읽는 짧은 순간 뒤에) 이미 끝나 있었는지 — 한 번 정해지면 바뀌지 않는다
  const cachedRef = useRef(null);
  if (done && cachedRef.current == null) cachedRef.current = Date.now() - mountedAt.current < 900;
  const cached = !!cachedRef.current;

  const stageStartRef = useRef(Date.now());
  useEffect(() => { stageStartRef.current = Date.now(); }, [shown]);
  // 지금 단계의 경과(0~0.96) — 게이지 칸이 단계 시간 동안 차오르다가 다음 단계가 시작될 때 가득 찬다.
  const [frac, setFrac] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setFrac(Math.min(0.96, (Date.now() - stageStartRef.current) / stageLen(pct, done, Date.now() - mountedAt.current, cached))), 90);
    return () => clearInterval(id);
  }, [pct, done]);
  useEffect(() => {
    if (shown >= 3) return undefined;
    if (shown >= 2 && !done) return undefined;   // EVALUATE는 분석이 끝날 때까지 머문다(NEXT LEVEL은 끝나야 켜짐)
    const len = stageLen(pct, done, Date.now() - mountedAt.current, cached);
    const remaining = Math.max(0, len - (Date.now() - stageStartRef.current));
    const id = setTimeout(() => setShown((v) => Math.min(3, v + 1)), remaining);
    return () => clearTimeout(id);
  }, [shown, pct, done]);

  // 단계가 바뀔 때마다 글리치 한 번, 그리고 가끔 불규칙하게 잔글리치.
  useEffect(() => {
    setGlitch(true);
    const id = setTimeout(() => setGlitch(false), 440);
    return () => clearTimeout(id);
  }, [shown, finale]);
  useEffect(() => {
    if (done) return undefined;
    const id = setInterval(() => { setGlitch(true); setTimeout(() => setGlitch(false), 260); }, 2300);
    return () => clearInterval(id);
  }, [done]);

  // 끝났을 때: NEXT LEVEL까지 보여 준 뒤 확정 연출로 넘긴다(캐시된 결과도 같다).
  useEffect(() => {
    if (!done || shown < 3) return undefined;
    setFinale(true);
    const t1 = setTimeout(() => setLeaving(true), FINALE_MS);
    const t2 = setTimeout(onDone, FINALE_MS + LEAVE_MS);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [done, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const lit = finale ? [0, 1, 2, 3] : Array.from({ length: shown + 1 }, (_, i) => i);
  const pctText = Math.round(pct * 100);

  return (
    <div style={{ flex: "1 1 auto", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px max(24px, env(safe-area-inset-right)) 24px max(24px, env(safe-area-inset-left))", position: "relative", overflow: "hidden", boxSizing: "border-box", minWidth: 0 }}>
      <style>{KEYFRAMES}</style>
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0.35, backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,.35) 0px, rgba(0,0,0,.35) 1px, transparent 1px, transparent 3px)", animation: "qr-scan .5s linear infinite" }} />
      <div style={{ position: "relative", width: "100%", maxWidth: 340, minWidth: 0, textAlign: "center", animation: leaving ? "qr-out .27s ease-in forwards" : "none" }}>
        {/* (v0.7.4, 사용자 요청) OPEN 위쪽 UI는 모두 없앴다 — 단계 단어는 아래 게이지 이름이 글리치와 함께 바뀌며 보여 준다. */}
        <GlitchLetters glitch={glitch} lit={lit} colors={colors} />
        <div data-phase={shown} style={{ display: "flex", gap: 4, margin: "40px 0 0" }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctText} aria-label={t("빠른 리뷰 분석 중")}>
          {WORDS.map((w, i) => {
            const real = Math.max(0, Math.min(1, pct * 4 - i));
            const fill = finale ? 1 : i < shown ? 1 : i === shown ? Math.max(frac, real) : 0;
            const full = fill >= 1;
            return (
              <div key={w.k} style={{ flex: 1 }}>
                <div style={{ height: 6, background: colors.panel, border: "1px solid " + colors.border, overflow: "hidden", transform: "skewX(-18deg)" }}>
                  <div style={{ height: "100%", width: fill * 100 + "%", background: "linear-gradient(90deg," + colors.brass + "," + colors.brassHi + ")", transition: "width .2s linear" }} />
                </div>
                <GaugeLabel idle={GAUGE_LABELS[i]} final={w.w} full={full} on={fill > 0 || shown >= i} glitch={glitch} colors={colors} />
              </div>
            );
          })}
        </div>
      </div>
      {/* (v0.7.4, 사용자 요청) "분석 중 n%"는 가운데 묶음에서 완전히 분리해 화면 맨 아래에 고정한다. */}
      <div className="flex items-center justify-center gap-1" style={{ position: "absolute", left: 0, right: 0, bottom: "max(28px, calc(env(safe-area-inset-bottom) + 20px))", fontSize: 12, fontWeight: 700, color: colors.soft, animation: leaving ? "qr-out .27s ease-in forwards" : "none" }}>{tx("{0} 분석 중 {1}", <Cpu size={12} />, pctText)}%</div>
    </div>
  );
}
