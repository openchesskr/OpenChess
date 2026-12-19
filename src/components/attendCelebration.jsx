// (v0.8.4, 사용자 요청) 하루(KST) 처음 접속할 때 전체 화면 연속 출석 애니메이션.
//  순서: 어두운 화면 → 큰 파셋 불꽃이 튀어 오르며 타오름(불티가 위로 날림) → 일수 숫자가 어제 값에서 오늘 값으로 넘어가며 커짐
//        → 출석 계단(7일 한 주기: 폰·나이트·비숍·룩·퀸·킹·OC 나이트 코인이 점점 높은 받침 위에)이 왼쪽부터 금빛으로 서고 오늘 기물이 마지막에 내려앉음 → "계속" 버튼.
//  7일째(7의 배수 날)는 OC 나이트 코인 칸: 로그인했으면 서버(attend_check_in)가 그날 코인을 지급하고(gainCoins), 계단 아래에 보상이 튀어 오른다.
//  App.jsx가 서버 출석 결과(또는 lib/attendance.js attendTick 결과, from → to)를 넘겨 띄우고, 닫히면 헤더 불꽃(StreakCount ignite)이 한 번 타오른다.
//  첫 화면 번들에 넣지 않는다(하루 한 번만 쓰임): lazyScreens.jsx "attend".
//  불꽃·불티·계단 기물과 받침은 파셋 규칙(채운 면만, 빛은 왼쪽 위, facetRamp 6단계, 하이라이트 하나): check-facet-icons ZONES에 등록.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FacetSpark, GOLD, facetRamp } from "./facetIcons.jsx";
import { FacetPieceShape } from "./pieceIcons.jsx";
import { SITE_FONT } from "./engineLines.jsx";
import { T } from "../lib/theme.js";
import { t, tx } from "../lib/i18n.js";
import { isLite } from "../lib/perfMode.js";
import { attendLadder, ATTEND_WEEK_COINS } from "../lib/attendance.js";

const EMBER = facetRamp("#E8742F");
const CORE = facetRamp("#F5C04A");
const ASH = facetRamp("#5E4A38");
const STEP_LIT = facetRamp("#8A4A22");   // 쌓은 칸 받침(불빛 받은 나무)
const STEP_DIM = facetRamp("#3A2A1E");   // 아직 오르지 않은 칸 받침
const P = (pts) => "M" + pts.map((p) => p.join(" ")).join("L") + "Z";

/** 큰 파셋 불꽃: 바깥 불꽃 5면(왼쪽 위가 가장 밝음) + 속불 2면 + 보석 하이라이트 하나. viewBox 120x150. */
function AttendFlame({ size = 150 }) {
  return (
    <svg viewBox="0 0 120 150" width={size} height={size * 1.25} aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
      <path d={P([[62, 4], [46, 54], [60, 100]])} fill={EMBER.l1} />
      <path d={P([[46, 54], [32, 34], [20, 66], [14, 92], [60, 100]])} fill={EMBER.l2} />
      <path d={P([[14, 92], [20, 119], [38, 139], [60, 147], [60, 100]])} fill={EMBER.l3} />
      <path d={P([[62, 4], [60, 100], [106, 90], [98, 58], [80, 30]])} fill={EMBER.l3} />
      <path d={P([[60, 100], [106, 90], [100, 118], [82, 138], [60, 147]])} fill={EMBER.l4} />
      <path d={P([[60, 64], [46, 94], [44, 118], [60, 137]])} fill={CORE.l1} />
      <path d={P([[60, 64], [60, 137], [76, 118], [75, 94]])} fill={CORE.l3} />
      <path d={P([[54, 98], [58, 104], [54, 110], [50, 104]])} fill={CORE.gem} />
    </svg>
  );
}

/** 위로 날아오르는 작은 파셋 불티. */
function Ember({ x, delay, size, drift }) {
  return (
    <motion.span aria-hidden="true"
      initial={{ opacity: 0, y: 0, x: 0, scale: 0.6 }}
      animate={{ opacity: [0, 1, 1, 0], y: [0, -90, -170, -230], x: [0, drift * 0.4, drift, drift * 1.2], scale: [0.6, 1, 0.85, 0.5] }}
      transition={{ duration: 2.4, delay, repeat: Infinity, repeatDelay: 0.4, ease: "easeOut" }}
      style={{ position: "absolute", left: "calc(50% + " + x + "px)", bottom: 34, display: "inline-flex", pointerEvents: "none" }}>
      <FacetSpark size={size} R={delay % 0.6 < 0.3 ? CORE : EMBER} />
    </motion.span>
  );
}

/** 출석 계단 한 칸: 받침(윗면 밝음, 앞면 어두움) 위에 기물. 쌓은 칸은 금빛 기물, 아직인 칸은 흐린 재색 기물. 오늘 칸은 위에서 내려앉으며 빛이 번진다. */
function LadderStep({ step, index, delay }) {
  const h = 10 + index * 6;                       // 받침 높이: 오른쪽으로 갈수록 높아지는 계단
  const P2 = step.lit ? STEP_LIT : STEP_DIM;
  const R = step.lit ? GOLD : ASH;
  const coin = step.type === "COIN";   // 7일째: OC 나이트 코인 그림(사이트 코인 이미지, 아직이면 흑백)
  const piece = coin
    ? <img src="/oc-coin.png" alt="" aria-hidden="true" width={34} height={34} style={{ display: "block", objectFit: "contain", filter: step.lit ? "drop-shadow(0 2px 4px rgba(0,0,0,.45))" : "grayscale(1) brightness(.55)" }} />
    : (
      <svg viewBox="0 0 24 24" width={34} height={34} aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
        <FacetPieceShape type={step.type} R={R} />
      </svg>
    );
  return (
    <div className="flex flex-col items-center" style={{ flex: 1, minWidth: 0 }}>
      <div style={{ position: "relative", width: 34, height: 34, marginBottom: -2 }}>
        {step.today && <motion.span aria-hidden="true" initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: [0, 0.95, 0.35], scale: [0.4, 1.7, 1.3] }} transition={{ duration: 0.9, delay: delay + 0.15 }}
          style={{ position: "absolute", inset: -6, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,194,102,.85), rgba(255,194,102,0) 68%)" }} />}
        <motion.div style={{ position: "relative", opacity: step.lit || coin ? 1 : 0.42 }}
          initial={step.lit ? (step.today ? { y: -46, opacity: 0, scale: 1.3 } : { y: 8, opacity: 0 }) : false}
          animate={{ y: 0, opacity: step.lit || coin ? 1 : 0.42, scale: 1 }}
          transition={step.today ? { type: "spring", stiffness: 380, damping: 13, delay } : { duration: 0.32, ease: [0.22, 0.9, 0.32, 1], delay }}>
          {piece}
        </motion.div>
      </div>
      <svg viewBox={"0 0 40 " + (h + 6)} width="100%" height={h + 6} preserveAspectRatio="none" aria-hidden="true" style={{ display: "block" }}>
        <path d={"M2 0H38L40 6H0Z"} fill={P2.l1} />
        <path d={"M0 6H20V" + (h + 6) + "H0Z"} fill={P2.l3} />
        <path d={"M20 6H40V" + (h + 6) + "H20Z"} fill={P2.l4} />
      </svg>
      <span style={{ marginTop: 6, fontSize: 12, fontWeight: 900, color: step.today ? "#FFC266" : step.lit ? "rgba(250,242,226,.8)" : "rgba(235,221,196,.38)" }}>{step.n}</span>
    </div>
  );
}

const NUM_AT = 1.15;     // 숫자가 넘어가는 시각(초)
const WEEK_AT = 1.55;    // 요일 칸이 불붙기 시작하는 시각

export function AttendCelebration({ from = 0, to = 1, gainCoins = 0, loggedIn = false, onClose }) {
  const lite = isLite();
  const [shown, setShown] = useState(from);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setShown(to), NUM_AT * 1000);
    const b = setTimeout(() => setReady(true), (WEEK_AT + 0.9) * 1000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [to]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const ladder = useMemo(() => attendLadder(to), [to]);
  const litBefore = ladder.steps.filter((w) => w.lit && !w.today).length;
  const embers = useMemo(() => (lite ? [] : Array.from({ length: 9 }, (_, i) => ({ x: Math.round((i - 4) * 13 + (i % 2 ? 5 : -5)), delay: 0.5 + i * 0.27, size: 7 + (i % 3) * 3, drift: (i % 2 ? 1 : -1) * (10 + i * 3) }))), [lite]);
  // (v0.8.5, 사용자 요청) 기록이 끊겼을 때의 "기록이 끊겨 오늘부터 다시 시작" 문구는 띄우지 않는다.
  const left = 7 - (to % 7);   // 다음 코인 칸까지 남은 날(오늘이 7일째면 7)
  const sub = gainCoins > 0 ? null
    : to % 7 === 0 && !loggedIn ? tx("로그인 시 7일째마다 OC 나이트 코인 {0}개", ATTEND_WEEK_COINS)
    : tx("{0}일 더 출석 시 OC 나이트 코인 {1}개", left, ATTEND_WEEK_COINS);
  const rewardAt = WEEK_AT + 0.12 * litBefore + 0.75;
  if (typeof document === "undefined") return null;
  return createPortal(
    <motion.div role="dialog" aria-modal="true" aria-label={t("{0}일 연속", to)}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
      style={{ position: "fixed", inset: 0, zIndex: 120, display: "flex", flexDirection: "column", fontFamily: SITE_FONT, color: T.ivoryHi, overflow: "hidden",
        padding: "calc(24px + env(safe-area-inset-top, 0px)) 22px calc(22px + env(safe-area-inset-bottom, 0px))",
        background: "radial-gradient(90% 60% at 50% 38%, #4A2512 0%, #2A150A 48%, " + T.ebony + " 100%)" }}>
      <div className="flex flex-col items-center justify-center" style={{ flex: 1, minHeight: 0, width: "100%", maxWidth: 420, margin: "0 auto" }}>
        {/* 불꽃과 뒤쪽 빛 번짐, 위로 날아오르는 불티 */}
        <div style={{ position: "relative", width: 240, height: 230, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
          <motion.div aria-hidden="true" initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: [0, 1, 0.7], scale: [0.3, 1.25, 1] }} transition={{ duration: 1.2, delay: 0.15 }}
            style={{ position: "absolute", left: "50%", bottom: 0, width: 300, height: 300, marginLeft: -150, borderRadius: "50%", background: "radial-gradient(circle, rgba(232,116,47,.55) 0%, rgba(232,116,47,.18) 38%, rgba(232,116,47,0) 66%)", pointerEvents: "none" }} />
          {embers.map((e, i) => <Ember key={i} {...e} />)}
          <motion.div initial={{ scale: 0, y: 40, rotate: -10 }} animate={{ scale: 1, y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 240, damping: 12, delay: 0.2 }}
            style={{ position: "relative", transformOrigin: "50% 100%" }}>
            <motion.div animate={lite ? undefined : { scaleY: [1, 1.07, 0.97, 1.04, 1], scaleX: [1, 0.97, 1.03, 0.98, 1], rotate: [0, -1.5, 1, -0.5, 0] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut", delay: 1 }} style={{ transformOrigin: "50% 95%" }}>
              <AttendFlame size={148} />
            </motion.div>
          </motion.div>
        </div>
        {/* 일수 숫자: 어제 값 → 오늘 값 */}
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.55 }} style={{ marginTop: 10, textAlign: "center" }}>
          <motion.div animate={shown === to && from !== to ? { scale: [1, 1.22, 1] } : undefined} transition={{ duration: 0.5, ease: [0.22, 1.2, 0.36, 1] }}
            style={{ position: "relative", height: 96, overflow: "hidden", display: "flex", justifyContent: "center" }}>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span key={shown} initial={{ y: "90%", opacity: 0 }} animate={{ y: "0%", opacity: 1 }} exit={{ y: "-90%", opacity: 0 }} transition={{ duration: 0.42, ease: [0.2, 0.8, 0.3, 1] }}
                style={{ display: "inline-block", fontSize: 92, lineHeight: "96px", fontWeight: 900, letterSpacing: "-.02em",
                  color: shown === to ? "#FFC266" : T.ivoryHi, textShadow: shown === to ? "0 0 28px rgba(232,116,47,.7), 0 4px 0 rgba(0,0,0,.35)" : "0 4px 0 rgba(0,0,0,.35)", transition: "color .35s, text-shadow .35s" }}>
                {shown}
              </motion.span>
            </AnimatePresence>
          </motion.div>
          <div style={{ fontSize: 22, fontWeight: 900, color: "#FFC266", marginTop: 2 }}>{t("연속 출석")}</div>
        </motion.div>
        {/* 이번 주 7칸 */}
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: WEEK_AT - 0.35 }}
          style={{ marginTop: 26, width: "100%", padding: "14px 12px 16px", borderRadius: 16, background: "rgba(14,8,4,.45)", boxShadow: "inset 0 0 0 1px rgba(196,154,80,.28)" }}>
          <div className="flex" style={{ gap: 3, alignItems: "flex-end" }}>
            {ladder.steps.map((w, i) => <LadderStep key={w.n} step={w} index={i} delay={w.today ? WEEK_AT + 0.12 * litBefore + 0.2 : w.lit ? WEEK_AT + 0.12 * i : 0} />)}
          </div>
          {sub && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, delay: WEEK_AT + 0.6 }}
            style={{ marginTop: 12, textAlign: "center", fontSize: 13.5, fontWeight: 700, color: "rgba(250,242,226,.82)" }}>{sub}</motion.div>}
          {/* 7일째 보상: 코인과 +금액이 튀어 오른다 */}
          {gainCoins > 0 && (
            <motion.div initial={{ opacity: 0, y: 10, scale: 0.6 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 360, damping: 14, delay: rewardAt }}
              className="flex items-center justify-center" style={{ marginTop: 12, gap: 8 }}>
              <img src="/oc-coin.png" alt="" aria-hidden="true" width={26} height={26} style={{ objectFit: "contain" }} />
              <span style={{ fontSize: 20, fontWeight: 900, color: "#FFC266", textShadow: "0 0 14px rgba(255,194,102,.55)" }}>+{gainCoins}</span>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: "rgba(250,242,226,.82)" }}>{t("7일 출석 보상")}</span>
            </motion.div>
          )}
        </motion.div>
      </div>
      <motion.button type="button" onClick={onClose} className="press"
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: ready ? 1 : 0.55, y: 0 }} transition={{ duration: 0.35, delay: 0.8 }}
        style={{ width: "100%", maxWidth: 420, margin: "18px auto 0", height: 52, borderRadius: 14, border: "none", cursor: "pointer", fontFamily: SITE_FONT, fontSize: 17, fontWeight: 900, letterSpacing: ".02em",
          color: "#2A1406", background: "linear-gradient(180deg,#FFC266,#E8742F)", boxShadow: "0 5px 0 #9A4416, 0 14px 30px -10px rgba(232,116,47,.6)" }}>
        {t("계속")}
      </motion.button>
    </motion.div>,
    document.body
  );
}
