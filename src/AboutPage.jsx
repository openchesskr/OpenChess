import React, { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence, useInView, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Search, GraduationCap, Library, Puzzle, Target, Crown, Users, ArrowRight, Sparkles, Palette, MousePointer, Zap, Wrench, Shield, ChevronLeft, ChevronRight, Send, Compass, Rocket, Star, Gem, Pin, Share2, Pencil, Play, Trophy, Lock, ChevronDown, ShieldCheck, Eye, BookOpen, History, BarChart3, ClipboardList, Check, Settings, MessageCircle, Swords, Flame, TrendingUp, ScanLine, Wifi, WifiOff, materialIcon } from "./components/ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)

import { t, tx, lang, WORD_BREAK } from "./lib/i18n.js";
import { LOOP, usePerfLite, isLite } from "./lib/perfMode.js";
import LangSwitch from "./components/LangSwitch.jsx";
import { AsciiMarquee, ScrambleText } from "./components/OpenTextArt.jsx";
import { FacetDiamond, GOLD, facetRamp } from "./components/facetIcons.jsx";
import { DeckAttackFace } from "./components/deckmateCards.jsx";
import { DeckCardFace, DeckCardSlot } from "./components/deckmateAnim.jsx";
import { QCOLOR } from "./lib/moveKinds.js";
import { CutPanel, Tag, Sys, Brackets, AsciiRule, KIT_CSS, StatusTicker, AmbientLayer, FooterMark, useAutoCycle, FloatGlyph, EqBars, cut, para, octagon } from "./components/AboutKit.jsx";
import { usePageTitle } from "./lib/pageTitle.js";
// (v0.1.2 기능) 사이트를 소개하는 별도 페이지(/about) — App.jsx의 무거운 초기화(엔진 워커, Supabase
// 클라이언트, 계정 상태 등)와 완전히 분리된 가벼운 정적 컴포넌트로 둔다(main.jsx에서 경로에 따라
// App 대신 이 컴포넌트를 렌더링). 그래서 여기서 쓰는 색 토큰·장식 모티프는 App.jsx의 T 객체·
// BOARD_GLOSS·GeoBackdrop을 그대로 가져오지 않고, 같은 톤을 내도록 필요한 값만 옮겨 적었다
// (기존 사이트와 시각적으로 통일되게).
const T = {
  ebony: "#1B1009", ebony2: "#2E1B10",
  ivory: "#EBDDC4", ivoryHi: "#FAF2E2",
  ink: "#5A3A22", inkSoft: "#B8A78C",
  brass: "#C49A50", brassHi: "#ECCB86",
};
// (기존 BOARD_GLOSS와 동일한 금색 광택 테두리 — 보드·모식도 등 사이트 전역에서 쓰는 것과 같은 처리)
const GLOSS_BORDER = {
  clipPath: "polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 12px 100%, 0 calc(100% - 12px))",
  border: "2px solid transparent",
  borderImage: "linear-gradient(135deg, #F3DFAE, #C49A50 45%, #8A6C2F) 1",
  boxShadow: "0 0 0 1px rgba(196,154,80,.3), inset 0 1px 3px rgba(255,255,255,.4), inset 0 -2px 5px rgba(0,0,0,.3)",
};
// 브라스 그러데이션 원 — 마스코트 초상(SpeechBubble 아바타·히어로 MILKU)을 감싸는 원형 배경 전용.
// (v0.1.3) 실제 티어 배지(App.jsx TierLogoDisc)는 흰색 십각형으로 바뀌었지만, 이 원은 티어가 아니라
// 마스코트 초상 프레임이라 그대로 둔다 — 아래 TierBadgeShape이 실제 티어 배지 쪽만 맞춰 바꾼다.
const GOLD_DISC = {
  borderRadius: "50%",
  background: "radial-gradient(70% 70% at 32% 28%," + T.brassHi + "," + T.brass + " 68%,#8A6C2F 100%)",
  border: "1px solid #6E5424",
  boxShadow: "inset 0 1px 2px rgba(255,255,255,.5), inset 0 -3px 6px rgba(0,0,0,.25), 0 2px 6px rgba(0,0,0,.35)",
};
// (v0.1.3 UI) App.jsx TierLogoDisc와 동일한 흰색 십각형 배지 — 이 페이지의 티어 스트립·승급 데모도
// 실제 사이트와 같은 모양으로 보여준다(같은 rx/ry 비율의 십각형 좌표 계산도 그대로 옮겨 적음).
// (사용자 요청) App.jsx/pieces.jsx의 TIER_DECAGON_PATH와 동일한 라운딩 알고리즘 — 이 페이지는
// App.jsx의 다른 모듈을 가져오지 않는 독립된 정적 페이지라 좌표 계산을 그대로 옮겨 적은 것처럼,
// 라운딩 계산도 그대로 옮겨 적는다(각 꼭짓점을 인접한 두 변을 따라 cornerRadius만큼 안쪽으로 들어간
// 두 점 사이를, 원래 꼭짓점을 제어점으로 삼는 2차 베지어 곡선으로 이어 붙인다).
function roundedPolygonPath(pts, r) {
  const n = pts.length;
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let d = "";
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
    const dPrev = dist(cur, prev), dNext = dist(cur, next);
    const rr = Math.min(r, dPrev / 2, dNext / 2);
    const a = [cur[0] + (prev[0] - cur[0]) / dPrev * rr, cur[1] + (prev[1] - cur[1]) / dPrev * rr];
    const b = [cur[0] + (next[0] - cur[0]) / dNext * rr, cur[1] + (next[1] - cur[1]) / dNext * rr];
    d += (i === 0 ? "M " : "L ") + a[0].toFixed(2) + "," + a[1].toFixed(2) + " ";
    d += "Q " + cur[0].toFixed(2) + "," + cur[1].toFixed(2) + " " + b[0].toFixed(2) + "," + b[1].toFixed(2) + " ";
  }
  return d + "Z";
}
const TIER_DECAGON_PATH = (() => {
  const rx = 46, ry = 50;
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + i * (Math.PI / 5);
    return [50 + rx * Math.cos(a), 50 + ry * Math.sin(a)];
  });
  return roundedPolygonPath(pts, 6);
})();
function TierBadgeShape({ size, children }) {
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
        <path d={TIER_DECAGON_PATH} fill="#FFFFFF" stroke="#D8CFB8" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>{children}</div>
    </div>
  );
}

function Diamond({ x, y, size = 16, opacity = 0.18 }) {
  return <g className="ab-diamond" opacity={opacity} style={{ transformBox: "fill-box", transformOrigin: "center", animationDelay: -((x * 7 + y * 3) % 9) + "s" }}><FacetDiamond cx={x + size / 2} cy={y + size / 2} r={size * 0.7} R={GOLD} /></g>;
}
// (기존 GeoBackdrop과 같은 계열의 옅은 와이어프레임 다이아몬드 배경 — 톤을 맞추되 더 절제된 밀도로.
function Backdrop() {
  return (
    <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 1200 2400" preserveAspectRatio="xMidYMin slice" style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none" }}>
      <defs><pattern id="ab-grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="#C49A50" strokeWidth="0.6" opacity="0.09" /></pattern></defs>
      <rect width="1200" height="2400" fill="url(#ab-grid)" />
      <circle cx="980" cy="180" r="320" fill="none" stroke={T.brass} strokeWidth="1" opacity="0.08" />
      <circle cx="120" cy="900" r="260" fill="none" stroke={T.brass} strokeWidth="1" opacity="0.06" strokeDasharray="2 9" />
      <circle cx="1080" cy="1500" r="300" fill="none" stroke={T.brass} strokeWidth="1" opacity="0.07" />
      <Diamond x={90} y={340} size={26} /><Diamond x={1040} y={480} size={18} opacity={0.12} />
      <Diamond x={60} y={1200} size={20} opacity={0.1} /><Diamond x={1120} y={1000} size={24} opacity={0.12} />
      <Diamond x={200} y={1900} size={22} opacity={0.1} /><Diamond x={980} y={2100} size={16} opacity={0.1} />
    </svg>
  );
}

// (v0.1.2 기능) 페이지 전반에 애니메이션을 많이 쓰고 싶다는 요청 — 스크롤로 보일 때마다(페이지를
// 넘겨 처음 등장할 때도 포함, 아래 Pager의 translateX 슬라이드가 곧 "뷰포트 안으로 들어옴"이라
// whileInView가 그대로 반응한다) 살짝 떠오르며 나타나는 하나의 재사용 wrapper로 통일한다.
// (v0.1.3 기능) "스크롤해서 Y좌표가 바뀌면 계속 재생되도록(1회성 아님)" 요청 — viewport once 기본값을
// false로 바꿔, 화면 밖으로 나갔다가 다시 들어올 때마다 매번 다시 재생되게 한다(whileInView는
// once:false일 때 뷰포트를 벗어나면 자동으로 initial 상태로 되돌아갔다가 재진입 시 다시 재생됨).
function Reveal({ children, delay = 0, y = 16, once = false }) {
  return (
    <motion.div initial={{ opacity: 0, y, skewX: -4 }} whileInView={{ opacity: 1, y: 0, skewX: 0, x: isLite() ? 0 : [-9, 6, -3, 0] }} viewport={{ once: once || isLite(), amount: 0.25 }} transition={{ duration: 0.6, delay, ease: [0.22, 0.9, 0.32, 1], x: { duration: 0.42, delay, times: [0, 0.35, 0.7, 1] } }}>
      {children}
    </motion.div>
  );
}

// ============================================================ 마스코트 ============================================================
// (v0.1.4 기능) "마스코트 이미지는 선이 깔끔한 이미지만 쓰고, 이모티콘(스티커)용 이미지는 쓰지 말 것"
// 이라는 요청 — App.jsx가 분석 탭 등 실제 UI 전반에서 이미 쓰고 있는 MASCOT_ART(플랫 벡터 일러스트,
// 표정별 12종)를 그대로 재사용한다. public/emoji/*.png(스케치풍 스티커, 이모티콘 선택 창 전용)와는
// 완전히 다른 자산 — App.jsx에 인라인 base64로 박혀 있던 걸 이 페이지(무거운 초기화가 없는 정적
// 컴포넌트)에서도 가볍게 쓸 수 있도록 public/mascot/*.webp 파일로 그대로 추출해 둔 것을 가리킨다.
function Mascot({ char = "milku", expr = "great", size = 72 }) {
  return <img className="ab-bob" src={"/mascot/" + char + "_" + expr + ".webp"} alt="" style={{ width: size, height: size, objectFit: "contain", animationDelay: -(size % 7) * 0.4 + "s" }} />;
}

// (기존 MascotBubble과 동일한 시각 언어 — 원형 초상 + 이름표 + 말풍선)
function SpeechBubble({ mascot, name, children, align = "left" }) {
  const right = align === "right";
  return (
    <Reveal>
      <div className="flex items-start" style={{ gap: 14, flexDirection: right ? "row-reverse" : "row" }}>
        <div style={{ width: 78, height: 78, flexShrink: 0, clipPath: octagon(15), position: "relative", background: "linear-gradient(135deg," + T.brassHi + "," + T.brass + " 55%,#8A6C2F)" }}>
          <span aria-hidden="true" className="ab-spin" style={{ background: "conic-gradient(from 0deg, " + T.brassHi + ", transparent 28%, " + T.brass + " 55%, transparent 78%, " + T.brassHi + ")", opacity: 0.85 }} />
          <div style={{ position: "relative", margin: 2, height: "calc(100% - 4px)", clipPath: octagon(13), display: "flex", alignItems: "center", justifyContent: "center", background: "radial-gradient(70% 70% at 32% 28%,#5A3A22,#20140B)" }}><Mascot char={mascot.char} expr={mascot.expr} size={62} /></div>
        </div>
        <CutPanel chase cutSize={12} style={{ flex: 1 }} bodyStyle={{ padding: "11px 16px 14px" }}>
          <div style={{ marginBottom: 4 }}><Sys color={T.brassHi}>{name}</Sys></div>
          <p style={{ color: T.ivory, fontSize: 13, lineHeight: 1.7, margin: 0 }}>{children}</p>
        </CutPanel>
      </div>
    </Reveal>
  );
}

// 섹션 사이 구분선 — 사이트 전역 장식(브라스 다이아몬드)과 같은 모티프 + 워드마크 반복.
function SectionDivider() {
  return <Reveal y={0}><AsciiRule label="OPENCHESS" /></Reveal>;
}

// (v0.1.3 기능) "실제 웹사이트 화면 스크린샷도 많이 사용해 달라"는 요청 — 게스트 모드로 각 탭을
// 직접 캡처해 public/about/에 넣어둔 실제 스크린샷을, 폰 베젤 느낌의 액자(GLOSS_BORDER 재사용)에
// 담아 보여준다. 세로로 긴 원본을 그대로 넣으면 액자가 너무 길어지므로 고정 높이 + object-fit:cover
// (상단 정렬)로 헤더~핵심 UI가 보이는 부분만 잘라 보여준다.
function PhoneFrame({ src, alt, tilt = 0, delay = 0 }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.85, rotate: tilt + (tilt >= 0 ? 7 : -7), y: 18 }} whileInView={{ opacity: 1, scale: 1, rotate: tilt, y: 0 }} viewport={{ once: false, amount: 0.4 }} transition={{ duration: 0.55, delay, ease: [0.22, 0.9, 0.32, 1] }}>
      <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 4, repeat: LOOP(), ease: "easeInOut", delay }}
        style={{ borderRadius: 2, padding: 5, background: "linear-gradient(160deg,#3A2516,#20140B)", ...GLOSS_BORDER, boxShadow: GLOSS_BORDER.boxShadow + ", 0 20px 40px -16px rgba(0,0,0,.65)" }}>
        <div style={{ borderRadius: 2, overflow: "hidden", border: "1px solid #000", height: 340 }}>
          <img src={src} alt={alt} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top center", display: "block" }} />
        </div>
      </motion.div>
    </motion.div>
  );
}

// (v0.1.3 기능) "체스 웹사이트니까 사이사이에 체스보드를 많이 넣어달라"는 요청 — 실제 기물 이미지
// (App.jsx PieceGlyph와 같은 자산)로 8x8 보드를 그리고, 지정된 한 수를 무한 반복 슬라이드로
// 시연하는 장식용 미니 보드. 스크롤로 들어올 때마다 살짝 튀어오르며 등장하고(Reveal과 같은 방식,
// once:false), 등장 후에는 은은하게 위아래로 떠 있으며, 그 안의 기물은 스크롤과 무관하게 항상
// 같은 수를 반복 재생한다 — 페이지 전체가 "계속 움직이고 있다"는 인상을 준다.
// (v0.1.4 UI) "체스보드가 너무 간소하다 — 디테일을 더 넣어달라"는 요청 — 단색 사각형 대신 결이
// 보이는 원목 질감(가는 줄무늬 그러데이션 두 겹 + 미세한 밝기 편차)을 칸마다 깔고, 실제 체스 사이트처럼
// 가장자리에 파일(a~h)·랭크(1~8) 좌표를 옅게 새겨 넣는다. 보드 전체에는 네 모서리가 살짝 어두워지는
// 비네트를 얹어 입체감을 준다.
const SQ_LIGHT_BG = "repeating-linear-gradient(100deg, rgba(255,255,255,.16) 0px, rgba(255,255,255,.16) 1px, transparent 1px, transparent 3px), linear-gradient(155deg,#F2E1BE,#E8D2A6 55%,#DDC38F)";
const SQ_DARK_BG = "repeating-linear-gradient(100deg, rgba(0,0,0,.14) 0px, rgba(0,0,0,.14) 1px, transparent 1px, transparent 3px), linear-gradient(155deg,#8C5D38,#7C4F2E 55%,#68401F)";
const DECO_PIECE_SRC = {
  wP: "/pieces/classic/white-pawn.webp", wN: "/pieces/classic/white-knight.webp", wB: "/pieces/classic/white-bishop.webp", wR: "/pieces/classic/white-rook.webp", wQ: "/pieces/classic/white-queen.webp", wK: "/pieces/classic/white-king.webp",
  bP: "/pieces/classic/black-pawn.webp", bN: "/pieces/classic/black-knight.webp", bB: "/pieces/classic/black-bishop.webp", bR: "/pieces/classic/black-rook.webp", bQ: "/pieces/classic/black-queen.webp", bK: "/pieces/classic/black-king.webp",
};
const dpct = (n) => (n / 8 * 100) + "%";
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
function DecoBoard({ size = 148, pieces = [], move, caption, tilt = 0, delay = 0 }) {
  // (v0.2.2 UX#1 후속) 이 페이지엔 DecoBoard가 10개 넘게 동시에 마운트돼 있고, 예전엔 화면 밖에 있는
  // 보드도 계속 무한 반복 애니메이션(위아래 둥실임 + 수 이동)을 돌리고 있었다 — 스크롤 중엔 매 프레임
  // 그만큼의 transform 애니메이션이 동시에 재계산·합성돼야 해, 특히 "유명한 오프닝들"처럼 보드가
  // 많이 몰린 구간에서 스크롤이 심하게 버벅였다. useInView로 실제로 화면에 보이는 보드만 애니메이션을
  // 돌리고, 화면 밖으로 나가면 애니메이션을 완전히 멈춰(정지 상태로) CPU/GPU 부담을 줄인다.
  const wrapRef = useRef(null);
  const inView = useInView(wrapRef, { amount: 0.3, margin: "200px 0px 200px 0px" });
  return (
    <motion.div ref={wrapRef} initial={{ opacity: 0, scale: 0.8, rotate: tilt + (tilt >= 0 ? 8 : -8) }} whileInView={{ opacity: 1, scale: 1, rotate: tilt }} viewport={{ once: false, amount: 0.5 }} transition={{ duration: 0.6, delay, ease: [0.22, 0.9, 0.32, 1] }}
      style={{ width: size, flexShrink: 0 }}>
      <motion.div animate={inView ? { y: [0, -7, 0] } : { y: 0 }} transition={inView ? { duration: 3.6, repeat: LOOP(), ease: "easeInOut", delay } : { duration: 0.3 }} style={{ willChange: "transform" }}>
        <div style={{ position: "relative", borderRadius: 2, overflow: "hidden", ...GLOSS_BORDER }}>
          <div style={{ position: "relative", width: "100%", aspectRatio: "1/1" }}>
            {Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => {
              const light = (r + c) % 2 === 0;
              return (
                <div key={r + "_" + c} style={{ position: "absolute", top: dpct(r), left: dpct(c), width: "12.5%", height: "12.5%", background: light ? SQ_LIGHT_BG : SQ_DARK_BG, backgroundBlendMode: "overlay, normal" }}>
                  {c === 0 && <span style={{ position: "absolute", top: 1, left: 2, fontSize: Math.max(6, size * 0.052), fontWeight: 800, lineHeight: 1, color: light ? "rgba(124,79,46,.65)" : "rgba(232,210,166,.55)" }}>{8 - r}</span>}
                  {r === 7 && <span style={{ position: "absolute", bottom: 1, right: 2, fontSize: Math.max(6, size * 0.052), fontWeight: 800, lineHeight: 1, color: light ? "rgba(124,79,46,.65)" : "rgba(232,210,166,.55)" }}>{FILES[c]}</span>}
                </div>
              );
            }))}
            {/* 네 모서리를 살짝 어둡게 눌러주는 비네트 — 원목 보드 특유의 입체감 */}
            <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", boxShadow: "inset 0 0 14px rgba(0,0,0,.35)" }} />
            {/* (버그 수정) img에 퍼센트 padding을 직접 주면 그 퍼센트가 자기 자신이 아니라 컨테이닝
                블록(보드 전체) 너비 기준으로 계산돼, 칸 하나(12.5%)보다 padding이 커져 콘텐츠 영역이
                찌그러지며 기물이 안 보였다 — 칸 크기의 셀 wrapper(flex 중앙 정렬) 안에 기물 이미지를
                그 비율(78%)로 넣는 방식으로 바꿔, 실제 보드(Board/PieceGlyph)와 동일하게 안전히 맞춘다. */}
            {pieces.map((p, i) => (
              <div key={i} style={{ position: "absolute", top: dpct(p.r), left: dpct(p.c), width: "12.5%", height: "12.5%", display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box" }}>
                <img src={DECO_PIECE_SRC[p.piece]} alt="" style={{ width: "78%", height: "78%", objectFit: "contain", filter: "drop-shadow(0 2px 2px rgba(0,0,0,.5))" }} />
              </div>
            ))}
            {move && (
              // (v0.2.2 UX#1) 예전엔 top/left(레이아웃 속성)를 무한 애니메이션해, "유명한 오프닝들"
              // 갤러리처럼 보드가 여러 개면 매 프레임 리플로우가 겹쳐 스크롤·애니메이션이 버벅였다 —
              // 시작 칸에 고정해 두고 transform(x/y translate, GPU 합성)만 애니메이션해 레이아웃을
              // 건드리지 않게 바꾼다. 이동 칸 수만큼 자기 크기(=한 칸)의 배수로 옮긴다.
              <motion.div
                initial={{ x: 0, y: 0 }}
                animate={inView ? { x: (move.to[1] - move.from[1]) * 100 + "%", y: (move.to[0] - move.from[0]) * 100 + "%" } : { x: 0, y: 0 }}
                transition={inView ? { duration: 1.1, repeat: LOOP(), repeatType: "reverse", repeatDelay: 0.9, ease: [0.4, 1.1, 0.5, 1] } : { duration: 0.3 }}
                style={{ position: "absolute", top: dpct(move.from[0]), left: dpct(move.from[1]), width: "12.5%", height: "12.5%", display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", zIndex: 2, willChange: "transform" }}>
                <img src={DECO_PIECE_SRC[move.piece]} alt="" style={{ width: "78%", height: "78%", objectFit: "contain", filter: "drop-shadow(0 3px 3px rgba(0,0,0,.55))" }} />
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>
      {caption && <div style={{ marginTop: 10, textAlign: "center" }}><span style={{ fontSize: 10.5, fontWeight: 800, color: T.brassHi, background: "rgba(0,0,0,.35)", borderRadius: 2, padding: "4px 11px", border: "1px solid " + T.brass, display: "inline-block" }}>{caption}</span></div>}
    </motion.div>
  );
}
// (v0.1.4 기능) "체스보드에 더 다양한 포지션 — 그랜드마스터 명경기, 유명한 오프닝 함정을 정확히
// 재현해 달라"는 요청 — 추상적인 3기물 예시 대신, 실제로 존재하는 유명 대국·트랩의 SAN 기보를
// python-chess로 그대로 재현해 뽑아낸 최종 FEN + 마지막 수를 그대로 옮겨 적는다(스크래치패드에서
// 기보 전체를 한 수씩 합법성 검증까지 마친 결과 — 6개 전부 마지막 수까지 완전히 합법이었고, 5개는
// 실제 체크메이트로 끝난다). FEN → 보드 배치 변환은 아래 piecesFromFEN이 코드에서 직접 계산해,
// 좌표를 손으로 옮겨적다 생기는 오류 여지를 없앤다.
function algToRC(alg) {
  const file = alg.charCodeAt(0) - 97, rank = parseInt(alg[1], 10);
  return [7 - (rank - 1), file];
}
function piecesFromFEN(fen, excludeAlg) {
  const excludeRC = excludeAlg ? algToRC(excludeAlg) : null;
  const out = [];
  fen.split(" ")[0].split("/").forEach((row, r) => {
    let c = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { c += parseInt(ch, 10); continue; }
      if (excludeRC && excludeRC[0] === r && excludeRC[1] === c) { c += 1; continue; }
      out.push({ piece: (ch === ch.toUpperCase() ? "w" : "b") + ch.toUpperCase(), r, c });
      c += 1;
    }
  });
  return out;
}
function famousDeco(pos) {
  return { pieces: piecesFromFEN(pos.fen, pos.move.to), move: { piece: pos.move.piece, from: algToRC(pos.move.from), to: algToRC(pos.move.to) }, caption: pos.caption };
}
const POS_FOOLSMATE = { fen: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3", move: { piece: "bQ", from: "d8", to: "h4" }, caption: t("폴스 메이트: 세계 최단 체크메이트 (단 2수)") };
const POS_SCHOLARSMATE = { fen: "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4", move: { piece: "wQ", from: "h5", to: "f7" }, caption: t("스칼라스 메이트: 초보자 함정의 대명사") };
const POS_LEGALSTRAP = { fen: "rn1q1bnr/ppp1kB1p/3p2p1/3NN3/4P3/8/PPPP1PPP/R1BbK2R b KQ - 2 7", move: { piece: "wN", from: "c3", to: "d5" }, caption: t("레갈의 함정: 비숍을 미끼로 던지는 고전 트랩") };
const POS_FRIEDLIVER = { fen: "r1bq1b1r/ppp3pp/2n1k3/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R w KQ - 2 8", move: { piece: "bK", from: "f7", to: "e6" }, caption: t("프라이드 리버 어택: 나이트 희생으로 왕을 끌어냅니다") };
const POS_IMMORTAL = { fen: "r1bk3r/p2pBpNp/n4n2/1p1NP2P/6P1/3P4/P1P1K3/q5b1 b - - 1 23", move: { piece: "wB", from: "d6", to: "e7" }, caption: t("불멸의 게임: 안더센 vs 키제리츠키, 1851") };
const POS_OPERA = { fen: "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17", move: { piece: "wR", from: "d1", to: "d8" }, caption: t("오페라 게임: 모피 vs 브런즈윅 공작, 이수아르 백작, 1858") };
const DECO_A = famousDeco(POS_FOOLSMATE);
const DECO_B = famousDeco(POS_SCHOLARSMATE);
const DECO_C = famousDeco(POS_LEGALSTRAP);
const DECO_D = famousDeco(POS_FRIEDLIVER);
const DECO_E = famousDeco(POS_IMMORTAL);
const DECO_F = famousDeco(POS_OPERA);
// (v0.1.3 기능) 버전 기록 페이지에도 데코 보드를 재사용 — 버전마다 순서대로 하나씩 돌려 써서 같은
// 장면이 매 페이지 반복되지 않게 한다.
const DECO_LIST = [DECO_A, DECO_B, DECO_C, DECO_D, DECO_E, DECO_F];
// 카테고리별로 배경에 옅게 깔아 둘 기물 — 각 카테고리 성격에 어울리는 기물을 하나씩 골랐다.
const CAT_PIECE = { feature: "wQ", ui: "wB", ux: "wN", perf: "wR", fix: "bK", security: "bR" };

// (about 페이지 기능) "유명한 오프닝들" 갤러리 전용 — 도감 탭이 인식하는 대표 오프닝(App.jsx의
// OPENING_LIST) 중 특히 잘 알려진 8개를 골라, 그 오프닝의 정석 수순을 실제로 두어 도달하는 최종
// 국면을 FEN으로 그대로 옮겨 적었다(모두 손으로 한 수씩 검증). DECO_LIST(유명한 명경기·트랩)와는
// 별개로, 여기서는 "명경기"가 아니라 "오프닝 그 자체"를 소개하는 게 목적이라 완전히 새로 분리해 둔다.
const POS_ITALIAN = { fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3", move: { piece: "wB", from: "f1", to: "c4" }, caption: t("이탈리안 게임") };
const POS_RUYLOPEZ = { fen: "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3", move: { piece: "wB", from: "f1", to: "b5" }, caption: t("루이 로페즈") };
const POS_SICILIAN = { fen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2", move: { piece: "bP", from: "c7", to: "c5" }, caption: t("시실리안 디펜스") };
const POS_GRUNFELD = { fen: "rnbqkb1r/ppp1pp1p/5np1/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq d6 0 4", move: { piece: "bP", from: "d7", to: "d5" }, caption: t("그룬펠드 디펜스") };
const POS_FRENCH = { fen: "rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", move: { piece: "bP", from: "e7", to: "e6" }, caption: t("프렌치 디펜스") };
const POS_CAROKANN = { fen: "rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", move: { piece: "bP", from: "c7", to: "c6" }, caption: t("카로칸 디펜스") };
const POS_QUEENSGAMBIT = { fen: "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq c3 0 2", move: { piece: "wP", from: "c2", to: "c4" }, caption: t("퀸즈 갬빗") };
const POS_KINGSGAMBIT = { fen: "rnbqkbnr/pppp1ppp/8/4p3/4PP2/8/PPPP2PP/RNBQKBNR b KQkq f3 0 2", move: { piece: "wP", from: "f2", to: "f4" }, caption: t("킹스 갬빗") };
const OPENING_DECO_LIST = [POS_ITALIAN, POS_RUYLOPEZ, POS_SICILIAN, POS_GRUNFELD, POS_FRENCH, POS_CAROKANN, POS_QUEENSGAMBIT, POS_KINGSGAMBIT].map(famousDeco);
function FamousOpeningsSection() {
  return (
    <section>
      <Reveal>
        <div className="flex items-center justify-center gap-2" style={{ marginBottom: 6 }}>
          <Library size={14} color={T.brass} />
          <span style={{ fontSize: 11, fontWeight: 800, color: T.brass, letterSpacing: ".08em" }}>OPENING</span>
        </div>
        <h3 style={{ fontSize: 21, fontWeight: 900, color: T.ivoryHi, margin: "0 0 8px", textAlign: "center" }}>{t("유명한 오프닝")}</h3>
        <p style={{ fontSize: 13, color: T.inkSoft, lineHeight: 1.75, margin: "0 0 26px", textAlign: "center", maxWidth: 520, marginLeft: "auto", marginRight: "auto" }}>{t("이탈리안 게임부터 킹스 갬빗까지. 도감 탭의 대표 오프닝 정석 수순을 실제 기보 그대로 체스보드에 재현합니다")}</p>
      </Reveal>
      <div className="flex items-start justify-center flex-wrap" style={{ gap: 28 }}>
        {OPENING_DECO_LIST.map((deco, i) => (
          <DecoBoard key={deco.caption} {...deco} size={118} tilt={i % 2 === 0 ? -6 : 6} delay={(i % 4) * 0.06} />
        ))}
      </div>
    </section>
  );
}

function TierStrip() {
  const tiers = [
    { key: "iron", label: t("아이언"), img: "/iron-pawn.webp" },
    { key: "bronze", label: t("브론즈"), img: "/bronze-knight.webp" },
    { key: "silver", label: t("실버"), img: "/silver-bishop.webp" },
    { key: "gold", label: t("골드"), img: "/gold-rook.webp" },
    { key: "diamond", label: t("다이아몬드"), img: "/diamond-queen.webp" },
    { key: "master", label: t("마스터"), img: "/master-king.webp" },
    { key: "grandmaster", label: t("그랜드마스터"), img: "/gm-piece.webp" },
  ];
  return (
    <div style={{ overflowX: "auto", paddingBottom: 4 }}>
      <motion.div className="flex items-end" style={{ gap: 14, minWidth: 560, padding: "6px 2px 2px" }}
        initial="hidden" whileInView="show" viewport={{ once: false, amount: 0.3 }}
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}>
        {tiers.map((t, i) => (
          <motion.div key={t.key} className="flex flex-col items-center" style={{ gap: 6, flex: 1 }}
            variants={{ hidden: { opacity: 0, y: 20, scale: 0.7 }, show: { opacity: 1, y: 0, scale: 1 } }} transition={{ duration: 0.4, ease: [0.22, 0.9, 0.32, 1] }}>
            <span className="ab-wave" style={{ display: "inline-flex", animationDelay: i * 0.45 + "s" }}><TierBadgeShape size={56 + i * 3}>
              <img src={t.img} alt={t.label} style={{ width: "72%", height: "72%", objectFit: "contain" }} />
            </TierBadgeShape></span>
            <span style={{ fontSize: 9.5, fontWeight: 800, fontStyle: "italic", color: T.brassHi, whiteSpace: "nowrap", fontFamily: "ui-monospace,monospace" }}>{"T" + (i + 1) + " ▸ "}{t.label}</span>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}

// (about 페이지 기능) 최종 티어인 그랜드마스터만 따로 떼어 소개하는 카드 — 실제 티어 로직
// (App.jsx TIER_XP_REQ)에서 그대로 가져온 정확한 달성 조건과, 실제로 구현된 세 가지 혜택
// (오로라 배지·프레스티지 별 / 코인으로 못 사는 전용 보드 스킨 자동 해금 / 친구·검색·리더보드
// 강조 표시)을 그대로 설명한다 — 아직 만들지 않은 기능을 마치 있는 것처럼 적지 않는다.
const GM_AURORA = "linear-gradient(120deg,#B983FF,#6EE7C8 50%,#FF8FD1)";
// (about 페이지 기능) "코인으로 살 수 없는 전용 체스보드·기물 스킨" 혜택 문구를 말로만 설명하지
// 않고, 실제 상점에서 쓰는 것과 똑같은 이미지(App.jsx BOARD_SKINS.grandmaster·PIECE_SKINS.
// grandmaster가 가리키는 파일)로 미리 보여준다. 보드는 8x8 통짜 이미지라 4x4 조각만 잘라 보여줘도
// 질감이 충분히 드러난다.
function GrandmasterSkinPreview() {
  return (
    <div className="flex items-center" style={{ gap: 14 }}>
      <div style={{ width: 76, height: 76, borderRadius: 2, overflow: "hidden", flexShrink: 0, ...GLOSS_BORDER }}>
        <div style={{ width: "100%", height: "100%", backgroundImage: "url(/boards/grandmaster-board.jpg)", backgroundSize: "200% 200%", backgroundPosition: "0% 0%" }} />
      </div>
      <div className="flex items-center" style={{ gap: 4 }}>
        {["/pieces/grandmaster/white-queen.webp", "/pieces/grandmaster/black-knight.webp", "/pieces/grandmaster/white-rook.webp"].map((src) => (
          <div key={src} style={{ width: 52, height: 52, borderRadius: 2, background: "rgba(0,0,0,.28)", border: "1px solid #4A3521", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <img src={src} alt="" style={{ width: "78%", height: "78%", objectFit: "contain" }} />
          </div>
        ))}
      </div>
    </div>
  );
}
function GrandmasterCard() {
  return (
    <Reveal>
      <div className="ab-fx" style={{ position: "relative", clipPath: cut(26), padding: "2px", background: GM_AURORA, filter: "drop-shadow(0 20px 40px rgba(185,131,255,.3))" }}>
        <div style={{ clipPath: cut(25), padding: "32px 28px", background: "linear-gradient(160deg,#241a33,#150C05 55%,#0f1f1a)" }}>
          <div className="flex items-center flex-wrap" style={{ gap: 28 }}>
            <motion.div initial={{ opacity: 0, scale: 0.8, rotate: -6 }} whileInView={{ opacity: 1, scale: 1, rotate: 0 }} viewport={{ once: false, amount: 0.5 }} transition={{ duration: 0.6, ease: [0.22, 0.9, 0.32, 1] }}
              style={{ flex: "0 0 auto", width: 168, margin: "0 auto" }}>
              <motion.img src="/gm-trophy-web.webp" alt={t("그랜드마스터 트로피")} loading="lazy" animate={{ y: [0, -9, 0] }} transition={{ duration: 3.6, repeat: LOOP(), ease: "easeInOut" }}
                style={{ width: "100%", display: "block", filter: "drop-shadow(0 14px 24px rgba(0,0,0,.6))" }} />
            </motion.div>
            <div style={{ flex: "1 1 300px", minWidth: 260 }}>
              <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
                <Crown size={15} color="#E8C6FF" />
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", backgroundImage: GM_AURORA, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{t("최종 티어")}</span>
              </div>
              <h3 className="ab-glitch" style={{ fontSize: 26, fontWeight: 900, fontStyle: "italic", color: T.ivoryHi, margin: "0 0 10px", display: "inline-block" }}>{t("그랜드마스터")}</h3>
              <p style={{ fontSize: 13, color: T.inkSoft, lineHeight: 1.75, margin: "0 0 16px" }}>{t("아이언에서 시작해 여섯 단계를 모두 넘어야 도달하는 일곱 번째, 마지막 티어입니다")}</p>
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.brassHi, letterSpacing: ".04em", marginBottom: 6 }}>{t("달성 조건")}</div>
                <p style={{ fontSize: 12.5, color: T.ivory, lineHeight: 1.75, margin: 0 }}>{tx("퍼즐을 풀어 누적 {0}를 모으면(아이언→브론즈→실버→골드→다이아몬드→마스터 순서로 전부 돌파) 도달합니다. 이후에도 XP는 계속 쌓이고, {1}마다 프레스티지 별(★) 1개가 추가됩니다", <b style={{ color: T.brassHi }}>200,000 XP</b>, <b style={{ color: T.brassHi }}>100,000 XP</b>)}</p>
              </div>
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.brassHi, letterSpacing: ".04em", marginBottom: 6 }}>{t("그랜드마스터만의 혜택")}</div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: T.ivory, lineHeight: 1.85 }}>
                  <li>{t("오로라처럼 일렁이는 전용 그러데이션 배지와 프레스티지 별(★) 카운터로 구분됩니다")}</li>
                  <li>{t("코인으로 살 수 없는 전용 체스보드, 기물 스킨이 티어 달성과 동시에 해금됩니다. 상점에서 바로 장착할 수 있습니다")}</li>
                  <li>{t("친구 목록, 유저 검색, 티어 리더보드에서 골드빛 테두리와 왕관 아이콘으로 강조됩니다")}</li>
                </ul>
              </div>
              <GrandmasterSkinPreview />
            </div>
          </div>
        </div>
      </div>
    </Reveal>
  );
}

// 페이지1 — 소개(히어로+기능+티어+CTA). 기존에 만들어 둔 내용을 그대로 페이저의 첫 페이지로 옮겼다.
// (about 페이지 기능) ilust-2·3·4처럼 액자에 담긴 일러스트는 등장(Reveal/motion) 애니메이션에
// 더해, 계속 은은하게 위아래로 떠 있는 연출(DecoBoard·PhoneFrame과 같은 방식)을 얹어 정지된
// 그림이 아니라 페이지가 늘 살아있는 느낌을 준다. delay를 다르게 줘 셋이 같은 박자로 움직이지
// 않게 한다.
function FloatImg({ src, alt, delay = 0 }) {
  return (
    <motion.div initial={{ clipPath: "inset(0 0 100% 0)" }} whileInView={{ clipPath: "inset(0 0 0% 0)" }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.8, ease: [0.22, 0.9, 0.32, 1] }}>
      <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 3.6, repeat: LOOP(), ease: "easeInOut", delay }}>
        <img src={src} alt={alt} loading="lazy" style={{ width: "100%", display: "block" }} />
      </motion.div>
    </motion.div>
  );
}
// (신규 기능) 사용자 요청 — 첫 페이지 배너와 히어로 카드 사이의 비어 보이던 공간을, 큼직한 타이포
// 그래피로 채운다. Pager는 각 페이지 내부(overflowY:auto)에서 스크롤되므로 window 기준
// useScroll/scrollYProgress는 이 레이아웃에서 정확히 동작하지 않는다 — 페이지 전반에서 이미 검증된
// whileInView(IntersectionObserver 기반이라 어느 요소가 스크롤되든 항상 정확) 패턴을 그대로 써서,
// 단어마다 스크롤로 들어올 때 다른 방향·크기로 튀어오르게 한다(한 번만이 아니라 다시 스크롤해
// 지나갈 때마다 반복 재생).
function KineticWord({ children, index, accent }) {
  return (
    <motion.span
      initial={{ opacity: 0, y: 40, scale: 0.82, rotate: index % 2 === 0 ? -4 : 4 }}
      whileInView={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
      viewport={{ once: false, amount: 0.6 }}
      transition={{ duration: 0.65, delay: index * 0.08, ease: [0.22, 0.9, 0.32, 1] }}
      style={{
        display: "inline-block",
        fontSize: "clamp(30px, 7.5vw, 68px)",
        fontWeight: 900,
        letterSpacing: "-.02em",
        lineHeight: 1.08,
        color: accent ? T.brassHi : T.ivoryHi,
        textShadow: accent ? "0 2px 20px rgba(196,154,80,.4)" : "0 2px 14px rgba(0,0,0,.3)",
      }}
    >{children}</motion.span>
  );
}
function KineticTagline() {
  const words = [
    { t: t("생각하고,"), accent: false },
    { t: t("분석하고,"), accent: false },
    { t: t("성장하는"), accent: true },
    { t: t("체스."), accent: true },
  ];
  return (
    <div style={{ padding: "18px 4px 44px", textAlign: "center", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0 .32em" }}>
      {words.map((w, i) => <KineticWord key={w.t} index={i} accent={w.accent}>{w.t}</KineticWord>)}
    </div>
  );
}
// ============================================================ 소개 페이지 (v0.7.0 개편: 탭별 챕터) ============================================================
// 챕터 머리말 — 큰 번호 워터마크 + 가는 금선으로 "책의 장" 같은 리듬을 만든다.
function Chapter({ no, eyebrow, title, desc, id }) {
  return (
    <Reveal>
      <header id={id} style={{ position: "relative", textAlign: "center", margin: "0 auto 40px", maxWidth: 600, scrollMarginTop: 80 }}>
        <FloatGlyph ch={"♞♜♝♛♚♟".charAt((parseInt(no, 10) || 0) % 6)} style={{ left: -6, top: 4 }} />
        <FloatGlyph ch={"♟♚♛♝♜♞".charAt((parseInt(no, 10) || 0) % 6)} style={{ right: -6, top: 14, fontSize: 28 }} delay={1.6} />
        <span aria-hidden="true" className="ab-flicker" style={{ position: "absolute", left: "50%", top: -40, transform: "translateX(-50%) skewX(-8deg)", fontSize: 120, fontWeight: 900, fontStyle: "italic", lineHeight: 1, color: "transparent", WebkitTextStroke: "1px rgba(196,154,80,.2)", fontFamily: "ui-monospace,monospace", pointerEvents: "none", userSelect: "none", whiteSpace: "nowrap" }}>{no}</span>
        <div style={{ position: "relative" }}>
          <div className="flex items-center justify-center" style={{ gap: 10, marginBottom: 12 }}>
            <Sys style={{ opacity: 0.7 }}>{"CH."}{no}</Sys>
            <Tag solid><ScrambleText text={String(eyebrow)} loopMs={9000} /></Tag>
          </div>
          <h2 className="ab-glitch ab-burst" style={{ fontSize: "clamp(25px, 4.2vw, 34px)", fontWeight: 900, fontStyle: "italic", color: T.ivoryHi, margin: "0 0 12px", letterSpacing: "-.015em", lineHeight: 1.25, display: "inline-block" }}>{title}</h2>
          <motion.div aria-hidden="true" initial={{ width: 0 }} whileInView={{ width: 64 }} viewport={{ once: false, amount: 0.6 }} transition={{ duration: 0.6, delay: 0.25, ease: [0.22, 0.9, 0.32, 1] }} className="ab-shimmer" style={{ height: 4, margin: "0 auto 14px", clipPath: para(4), background: "linear-gradient(90deg," + T.brass + "," + T.brassHi + ",#FAF2E2," + T.brassHi + "," + T.brass + ")" }} />
          {desc && <p style={{ fontSize: 13.5, color: T.inkSoft, lineHeight: 1.85, margin: 0, wordBreak: WORD_BREAK }}>{desc}</p>}
        </div>
      </header>
    </Reveal>
  );
}
const GLASS = { background: "linear-gradient(155deg, rgba(58,37,22,.62), rgba(27,16,9,.5))", border: "1px solid rgba(196,154,80,.2)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.06), 0 18px 40px -24px rgba(0,0,0,.7)", backdropFilter: "blur(6px)", clipPath: "polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 14px 100%, 0 calc(100% - 14px))" };



// (v0.9.7) 이번 버전(최신)의 핵심: 상대 차례에 준비하는 데크메이트. 왼쪽 큰 칸은 보드와 카드 칸이 함께 움직인다(1.e4 뒤 상대가 생각하는 동안 N f 3을 올림 → 미리보기 → ...e5 → Nf3).
//  오른쪽 두 칸: 보낸 의견에 답장이 붙음, 끊긴 동안 쌓인 기록이 연결되면 반영됨. 아래 긴 칸: 바뀐 손패 구성을 종류별로 펼침.
const AHEAD_POS = (() => {
  const back = ["R", "N", "B", "Q", "K", "B", "N", "R"], out = [];
  for (let f = 0; f < 8; f++) out.push(["b" + back[f], f, 0], ["bP", f, 1], ["wP", f, 6], ["w" + back[f], f, 7]);
  return out;
})();
const AHEAD_CARDS = ["N", "f", "3"];
function DeckAheadDemo() {
  const [k, cycRef] = useAutoCycle(10, 900), f = isLite() ? 5 : k;   // 0 빈 칸, 1~3 카드, 4~5 미리보기, 6 상대 수, 7 그대로 유지, 8~9 내 수
  const placed = f >= 8 ? 0 : Math.min(f, 3), ready = f >= 3 && f < 8, black = f >= 6, mine = f >= 8, tr = isLite() ? "none" : "left .45s cubic-bezier(.3,.9,.3,1), top .45s cubic-bezier(.3,.9,.3,1)";
  const sq = (x, y) => ({ position: "absolute", width: "12.5%", height: "12.5%", left: dpct(x), top: dpct(y) });
  return (
    <div ref={cycRef} aria-hidden="true" style={{ marginTop: 20, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 24 }}>
      <div style={{ flex: "3 1 250px", maxWidth: 440, marginInline: "auto", aspectRatio: "1 / 1", position: "relative", boxShadow: "0 0 0 4px #2E1B10, 0 0 0 6px " + T.brass }}>
        {Array.from({ length: 64 }, (_, i) => { const x = i % 8, y = i >> 3, d = (x + y) % 2, hot = ready && ((x === 6 && y === 7) || (x === 5 && y === 5)); return (
          <span key={i} style={{ ...sq(x, y), background: hot ? (d ? "#58813C" : "#79A65A") : d ? "#7C4F2E" : "#E8D2A6", transition: "background .25s" }}>
            {x === 0 && <b style={{ position: "absolute", left: 2, top: 1, fontSize: 9, lineHeight: 1, color: d ? "#E8D2A6" : "#7C4F2E" }}>{8 - y}</b>}
            {y === 7 && <b style={{ position: "absolute", right: 2, bottom: 1, fontSize: 9, lineHeight: 1, color: d ? "#E8D2A6" : "#7C4F2E" }}>{FILES[x]}</b>}
          </span>); })}
        {AHEAD_POS.map(([p, x, y], i) => {
          const at = p === "wP" && x === 4 ? [4, 4] : p === "bP" && x === 4 && black ? [4, 3] : p === "wN" && x === 6 && mine ? [5, 5] : [x, y];
          return <img key={i} src={DECO_PIECE_SRC[p]} alt="" loading="lazy" style={{ ...sq(at[0], at[1]), padding: "1%", boxSizing: "border-box", objectFit: "contain", transition: tr }} />;
        })}
        {ready && <motion.img key={f > 5 ? "b" : "a"} src={DECO_PIECE_SRC.wN} alt="" initial={{ left: isLite() ? dpct(5) : dpct(6), top: isLite() ? dpct(5) : dpct(7) }} animate={isLite() ? undefined : { left: [dpct(6), dpct(5), dpct(5)], top: [dpct(7), dpct(5), dpct(5)] }} transition={{ duration: 1.2, times: [0, 0.6, 1], ease: "easeInOut", repeat: LOOP() }}
          style={{ ...sq(6, 7), padding: "1%", boxSizing: "border-box", objectFit: "contain", opacity: 0.6 }} />}
      </div>
      <div style={{ flex: "1 1 170px", minWidth: 0 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "7px 16px", clipPath: para(8), background: f === 6 || f === 7 ? T.brassHi : "#3A2414", color: f === 6 || f === 7 ? "#2E1B10" : T.ivory, fontSize: 12.5, fontWeight: 800, transition: "background .25s, color .25s" }}>{f === 6 || f === 7 ? t("내 차례") : t("상대 차례")}</div>
        <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 10, maxWidth: 230, padding: 12, background: ready ? "#26361A" : "#1B1009", clipPath: octagon(10), transition: "background .25s" }}>
          {AHEAD_CARDS.map((c, i) => (
            <span key={c} style={{ position: "relative", aspectRatio: "22 / 31" }}>
              <span style={{ position: "absolute", inset: 0 }}><DeckCardSlot dark /></span>
              <span style={{ position: "absolute", inset: 0, opacity: i < placed ? 1 : 0, transform: i < placed ? "none" : mine ? "translateY(-26px)" : "translateY(30px) rotate(6deg)", transition: isLite() ? "none" : "transform .35s cubic-bezier(.2,1.3,.4,1), opacity .2s" }}><DeckCardFace label={c} /></span>
            </span>))}
        </div>
        <div style={{ marginTop: 12, height: 42, fontSize: 36, lineHeight: 1.15, fontWeight: 900, fontStyle: "italic", color: mine ? T.brassHi : "#B8E08E", opacity: f >= 3 ? 1 : 0, transition: "opacity .2s, color .25s" }}>Nf3</div>
      </div>
    </div>
  );
}
function FeedbackDemo() {
  const [k, cycRef] = useAutoCycle(5, 1000), f = isLite() ? 4 : k;
  const line = (w, c) => <span style={{ display: "block", height: 7, width: w, background: c, clipPath: para(2), marginTop: 8 }} />;
  const box = (on, x) => ({ width: "82%", boxSizing: "border-box", padding: "12px 14px 14px", clipPath: octagon(9), opacity: on ? 1 : 0, transform: on ? "none" : "translateX(" + x + "px)", transition: isLite() ? "none" : "transform .4s cubic-bezier(.2,1.2,.3,1), opacity .25s" });
  return (
    <div ref={cycRef} aria-hidden="true" style={{ marginTop: 18, display: "grid", gap: 10 }}>
      <div style={{ ...box(f >= 1, 24), justifySelf: "end", background: "#E8D2A6", color: "#3A2212" }}><span style={{ fontSize: 12, fontWeight: 900 }}>{t("제안")}</span>{line("92%", "#B08C5A")}{line("60%", "#B08C5A")}</div>
      <div style={{ ...box(f >= 3, -24), background: "#3F5A2B", color: "#EAF6DC" }}><span style={{ fontSize: 12, fontWeight: 900 }}>{t("OpenChess의 답장")}</span>{line("74%", "#8FC46A")}</div>
    </div>
  );
}
function OfflineDemo() {
  const [k, cycRef] = useAutoCycle(7, 850), f = isLite() ? 6 : k, on = f >= 4, n = Math.min(f, 3);   // 1~3 끊긴 채 하나씩 쌓임, 4부터 연결되어 차례로 반영
  return (
    <div ref={cycRef} aria-hidden="true" style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 14 }}>
      <span style={{ width: 62, height: 62, flexShrink: 0, clipPath: octagon(14), background: on ? "#2F5668" : "#3A2414", display: "inline-flex", alignItems: "center", justifyContent: "center", transition: "background .3s" }}>{on ? <Wifi size={32} color="#8FD0EA" /> : <WifiOff size={32} color="#A08A70" />}</span>
      <div style={{ flex: 1, minWidth: 0, display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8 }}>
        {[0, 1, 2].map((i) => { const has = i < n, done = has && f >= 4 + i; return (
          <span key={i} style={{ height: 62, clipPath: octagon(9), display: "inline-flex", alignItems: "center", justifyContent: "center", background: done ? "#8FC46A" : has ? "#6E5434" : "#23160D", transition: "background .25s" }}>
            <span style={{ display: "inline-flex", transform: has ? "none" : "scale(.3)", opacity: has ? 1 : 0, transition: isLite() ? "none" : "transform .35s cubic-bezier(.2,1.4,.4,1), opacity .2s" }}>{done ? <Check size={26} color="#1F3312" /> : <Puzzle size={26} color="#ECCB86" />}</span>
          </span>); })}
      </div>
    </div>
  );
}
const HAND_GROUPS = [[t("기물"), ["R", "N", "Q"]], [t("열"), ["a", "d", "f"]], [t("행"), ["1", "4", "5"]], [t("결합"), ["x", "x", "+"]], [t("공격"), ["ban"]]];
function HandDemo() {
  return (
    <div aria-hidden="true" style={{ marginTop: 18, display: "flex", flexWrap: "wrap", gap: "18px clamp(16px, 2.4vw, 26px)" }}>
      {HAND_GROUPS.map(([name, cards], g) => (
        <div key={g}>
          <div style={{ display: "flex", gap: 6 }}>
            {cards.map((c, i) => (
              <motion.span key={i} initial={isLite() ? false : { opacity: 0, y: 26, rotate: 8 }} whileInView={{ opacity: 1, y: 0, rotate: 0 }} viewport={{ once: false, amount: 0.3 }} transition={{ duration: 0.4, delay: (g * 3 + i) * 0.05, ease: [0.2, 1.1, 0.3, 1] }} style={{ width: "clamp(41px, 5vw, 50px)", aspectRatio: "22 / 31", display: "block" }}>
                {g === 4 ? <DeckAttackFace kind={c} /> : <DeckCardFace label={c} />}
              </motion.span>))}
          </div>
          <div style={{ marginTop: 8, fontSize: 12.5, fontWeight: 800, color: g > 2 ? T.brassHi : T.inkSoft }}>{name} {cards.length}</div>
        </div>))}
    </div>
  );
}
function NewPanel({ color, i, span = 1, rows = 1, Icon, tag, title, desc, children }) {
  return (
    <motion.div initial={{ opacity: 0, y: 22 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: false, amount: 0.3 }} transition={{ duration: 0.5, delay: i * 0.07, ease: [0.22, 0.9, 0.32, 1] }}
      whileHover={{ y: -4, transition: { duration: 0.2 } }} style={{ gridColumn: "span " + span, gridRow: "span " + rows, minWidth: 0 }} className="about-bento">
      <CutPanel chase tilt accent={color} cutSize={20} style={{ height: "100%" }} className="ab-glitch" bodyStyle={{ padding: "22px 22px 24px", position: "relative", overflow: "hidden", boxSizing: "border-box", height: "100%" }}>
        <Brackets color={color} />
        <div aria-hidden="true" style={{ position: "absolute", right: -30, top: -30, width: 140, height: 140, borderRadius: "50%", background: "radial-gradient(circle, " + color + "30, transparent 70%)" }} />
        <div className="flex items-center" style={{ gap: 10, marginBottom: 14, position: "relative" }}>
          <span style={{ width: 40, height: 40, clipPath: octagon(10), background: color + "33", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon size={20} color={color} /></span>
          <Tag color={color}>{tag}</Tag>
        </div>
        <h3 style={{ fontSize: 18, fontWeight: 900, fontStyle: "italic", color: T.ivoryHi, margin: "0 0 8px", position: "relative", lineHeight: 1.35, wordBreak: WORD_BREAK }}>{title}</h3>
        <p style={{ fontSize: 12.8, color: T.inkSoft, lineHeight: 1.8, margin: 0, position: "relative", wordBreak: WORD_BREAK }}>{desc}</p>
        {children && <div style={{ position: "relative" }}>{children}</div>}
      </CutPanel>
    </motion.div>
  );
}
function WhatsNew({ version }) {
  return (
    <section id="new" style={{ scrollMarginTop: 80 }}>
      <Chapter no="NEW" eyebrow={"v" + version + " " + t("업데이트")} title={t("기다리는 동안 다음 수를 준비합니다")} desc={t("상대 차례에도 카드를 올려놓는 데크메이트와, 의견에 답장하고 끊겨도 이어지는 앱을 만나 보세요.")} />
      <div className="about-bento-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 14 }}>
        <NewPanel i={0} span={2} rows={2} color="#A9D67C" Icon={Swords} tag={t("데크메이트")} title={t("상대 차례에 올려놓고, 보드에서 미리 봅니다")} desc={t("카드가 둘 수 있는 수가 되면 기물이 먼저 움직여 보여 줍니다. 상대가 둔 뒤에도 카드는 그 자리에 남습니다.")}><DeckAheadDemo /></NewPanel>
        <NewPanel i={1} color="#E8C46A" Icon={MessageCircle} tag={t("의견")} title={t("의견을 보내면 답장이 옵니다")} desc={t("설정의 문의하기에서 바로 보내고, 답장은 알림으로 받습니다.")}><FeedbackDemo /></NewPanel>
        <NewPanel i={2} color="#8FD0EA" Icon={Wifi} tag={t("오프라인")} title={t("연결이 끊겨도 기록은 남습니다")} desc={t("끊긴 동안 푼 퍼즐과 보상이 다시 연결되면 계정에 반영됩니다.")}><OfflineDemo /></NewPanel>
        <NewPanel i={3} span={3} color="#E39A5C" Icon={Library} tag={t("손패")} title={t("공격 카드는 1장, 결합 카드는 3장")} desc={t("모든 대국에서 같은 구성으로 시작하고, 조커는 절반쯤 덜 나옵니다.")}><HandDemo /></NewPanel>
      </div>
    </section>
  );
}

// 스킨 컬렉션 — 실제 스킨 세트의 기물 이미지를 보여준다.
const SKIN_SHOWCASE = [
  { id: "deco", label: t("아르데코") }, { id: "coral", label: t("산호와 진주") }, { id: "forest", label: t("단풍 숲") },
  { id: "stars", label: t("별자리") }, { id: "crystal", label: t("크리스털 주얼") },
];
function SkinSets() {
  return (
    <div className="flex flex-wrap justify-center" style={{ gap: 14 }}>
      {SKIN_SHOWCASE.map((k, i) => (
        <motion.div key={k.id} className="ab-sheen" initial={{ opacity: 0, y: 24, rotate: i % 2 ? 2 : -2 }} whileInView={{ opacity: 1, y: 0, rotate: 0 }} viewport={{ once: false, amount: 0.3 }} transition={{ duration: 0.5, delay: i * 0.07, ease: [0.22, 0.9, 0.32, 1] }}
          whileHover={{ y: -6, transition: { duration: 0.2 } }}
          style={{ ...GLASS, flex: "1 1 160px", maxWidth: 190, borderRadius: 2, padding: "16px 12px 14px", textAlign: "center" }}>
          <div className="flex items-end justify-center" style={{ height: 76, marginBottom: 10 }}>
            {["white-pawn", "black-knight", "white-queen"].map((f, j) => (
              <img key={f} src={"/pieces/" + k.id + "/" + f + ".webp"} alt="" loading="lazy" style={{ height: j === 2 ? 74 : 60, width: "auto", marginLeft: j ? -10 : 0, filter: "drop-shadow(0 6px 8px rgba(0,0,0,.5))" }} />
            ))}
          </div>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: T.ivoryHi }}>{k.label}</div>
        </motion.div>
      ))}
    </div>
  );
}

// ---------- 폰 액자 · 실제 앱 화면 ----------
// 실제 사이트(게스트 모드)에서 찍은 스크린샷을 폰 액자에 담는다. 마우스를 올리면 살짝 기울어지는 3D 틸트.
// (v0.7.8, 사용자 요청) 언어마다 그 언어로 찍은 화면을 보여 준다 — public/about/v3/<언어>/<이름>.webp (scripts/capture-about-shots.mjs로 매 버전 다시 찍음, check-about-shots가 빠진 파일 검사)
const SHOT = (n) => "/about/v3/" + lang + "/" + n + ".webp";
function Phone({ src, alt, width = 240, tilt = 0, style, children }) {
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), { stiffness: 140, damping: 16 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-9, 9]), { stiffness: 140, damping: 16 });
  const onMove = (e) => { const r = e.currentTarget.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width - 0.5); my.set((e.clientY - r.top) / r.height - 0.5); };
  const onLeave = () => { mx.set(0); my.set(0); };
  return (
    <div style={{ perspective: 900, width, maxWidth: "100%", ...style }}>
      <motion.div onMouseMove={onMove} onMouseLeave={onLeave} style={{ rotateX: rx, rotateY: ry, rotateZ: tilt, transformStyle: "preserve-3d" }}>
        <div style={{ position: "relative", borderRadius: width * 0.15, padding: Math.max(5, width * 0.03), background: "linear-gradient(160deg,#5A3E27,#1F130B 55%,#3A2516)", border: "1px solid rgba(236,203,134,.55)", boxShadow: "0 30px 60px -22px rgba(0,0,0,.85), 0 0 0 1px rgba(0,0,0,.6), inset 0 1px 1px rgba(255,255,255,.25)" }}>
          <div style={{ position: "relative", borderRadius: width * 0.12, overflow: "hidden", aspectRatio: "540 / 1088", background: "#1B1009" }}>
            {src && <img src={src} alt={alt || ""} loading="lazy" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
            {children}
            <span aria-hidden="true" className="ab-sweep" style={{ opacity: 0.55 }} />
            <span aria-hidden="true" style={{ position: "absolute", top: 6, left: "50%", transform: "translateX(-50%)", width: "26%", height: 5, borderRadius: 3, background: "rgba(0,0,0,.65)" }} />
            <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(115deg, rgba(255,255,255,.1), transparent 38%)", pointerEvents: "none" }} />
          </div>
        </div>
      </motion.div>
    </div>
  );
}
// 폰 옆에 떠 있는 작은 칩(실제 UI 부품을 축소 재현)
function FloatChip({ children, x, y, delay = 0, rot = 0, z = 3 }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.5 + delay, duration: 0.5, ease: [0.22, 0.9, 0.32, 1] }}
      style={{ position: "absolute", ...x, ...y, zIndex: z }}>
      <motion.div animate={{ y: [0, -9, 0] }} transition={{ duration: 3.4 + delay * 2, repeat: LOOP(), ease: "easeInOut", delay }}
        style={{ rotate: rot, display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 2, background: "linear-gradient(160deg,#3A2516,#20140B)", border: "1px solid rgba(236,203,134,.45)", boxShadow: "0 14px 28px -12px rgba(0,0,0,.8)", whiteSpace: "nowrap" }}>
        {children}
      </motion.div>
    </motion.div>
  );
}
const MOVE_IMG = (k) => "/move-badges/" + k.toLowerCase() + ".svg";
const HERO_SHOTS = [
  { n: "study-board", label: t("분석") }, { n: "dex-tree", label: t("도감") }, { n: "dex-skin", label: t("스킨 뽑기") }, { n: "play", label: t("플레이") }, { n: "learn", label: t("학습") },
];
function HeroPhones() {
  const [i, setI] = useState(0);
  useEffect(() => { const id = setInterval(() => setI((v) => (v + 1) % HERO_SHOTS.length), 3200); return () => clearInterval(id); }, []);
  const cur = HERO_SHOTS[i], nxt = HERO_SHOTS[(i + 1) % HERO_SHOTS.length];
  return (
    <div style={{ position: "relative", width: 330, maxWidth: "100%", height: 560, margin: "0 auto" }}>
      <span aria-hidden="true" className="ab-spin" style={{ inset: "6%", borderRadius: "50%", border: "1px dashed rgba(236,203,134,.3)", zIndex: 0, animationDuration: "50s" }}>
        <span style={{ position: "absolute", left: "50%", top: -4, width: 8, height: 8, marginLeft: -4, borderRadius: "50%", background: T.brassHi, boxShadow: "0 0 12px " + T.brassHi }} />
      </span>
      <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: "52%", width: 360, height: 360, transform: "translate(-50%,-50%)", borderRadius: "50%", background: "radial-gradient(circle, rgba(236,203,134,.28), transparent 68%)", filter: "blur(10px)" }} />
      <div style={{ position: "absolute", right: -26, top: 54, opacity: 0.55, filter: "blur(.4px)" }}>
        <AnimatePresence mode="wait"><motion.div key={nxt.n} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}><Phone src={SHOT(nxt.n)} width={170} tilt={9} /></motion.div></AnimatePresence>
      </div>
      <div style={{ position: "absolute", left: 14, top: 0 }}>
        <Phone width={250} tilt={-3}>
          <AnimatePresence mode="popLayout">
            <motion.img key={cur.n} src={SHOT(cur.n)} alt={cur.label} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -60, opacity: 0 }} transition={{ duration: 0.55, ease: [0.22, 0.9, 0.32, 1] }}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          </AnimatePresence>
        </Phone>
      </div>
      <div className="flex items-center justify-center" style={{ position: "absolute", left: 14, width: 250, bottom: 0, gap: 6 }}>
        {HERO_SHOTS.map((h, k) => <span key={h.n} style={{ width: k === i ? 22 : 6, height: 6, borderRadius: 3, background: k === i ? T.brassHi : "rgba(196,154,80,.35)", transition: "all .3s" }} />)}
      </div>
      <FloatChip x={{ left: -8 }} y={{ top: 70 }} delay={0.1} rot={-4}>
        <img src={MOVE_IMG("Brilliant")} alt="" style={{ width: 24, height: 24 }} /><span style={{ fontSize: 12, fontWeight: 800, color: "#7FD6D2" }}>{t("탁월한 수")}</span><span style={{ fontSize: 12, fontWeight: 900, color: T.ivoryHi, fontFamily: "ui-monospace,monospace" }}>+1.8</span>
      </FloatChip>
      <FloatChip x={{ right: -4 }} y={{ top: 8 }} delay={0.3} rot={5}>
        <img src="/oc-coin.png" alt="" style={{ width: 22, height: 22 }} /><span style={{ fontSize: 13, fontWeight: 900, color: T.brassHi }}>+10</span>
      </FloatChip>
      <FloatChip x={{ left: -12 }} y={{ bottom: 120 }} delay={0.5} rot={3}>
        <TierBadgeShape size={30}><img src="/iron-pawn.webp" alt="" style={{ width: "70%", height: "70%", objectFit: "contain" }} /></TierBadgeShape>
        <div><div style={{ fontSize: 11, fontWeight: 800, color: T.ivoryHi }}>{t("아이언")} 5</div><div style={{ width: 70, height: 4, borderRadius: 2, background: "rgba(255,255,255,.15)", marginTop: 3 }}><div style={{ width: "62%", height: "100%", borderRadius: 2, background: "linear-gradient(90deg," + T.brass + "," + T.brassHi + ")" }} /></div></div>
      </FloatChip>
      <FloatChip x={{ right: -6 }} y={{ bottom: 60 }} delay={0.7} rot={-5}>
        <span style={{ fontSize: 10, fontWeight: 900, letterSpacing: ".08em", color: "#F0B93A", border: "1px solid #F0B93A", borderRadius: 6, padding: "2px 6px" }}>LEGENDARY</span>
      </FloatChip>
    </div>
  );
}

// 스크린샷 띠(천천히 흘러가는 갤러리)
function ShotStrip() {
  const names = ["study-board", "dex-tree", "play", "dex-skin", "learn", "dex-ach", "study-moves", "dex-pieces", "settings", "learn-2", "dex-masters", "dex-sets"];
  const row = [...names, ...names];
  return (
    <div style={{ position: "relative", overflow: "hidden", margin: "0 -20px", padding: "26px 0 34px", maskImage: "linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)" }}>
      <div className="about-strip" style={{ display: "flex", gap: 18, width: "max-content" }}>
        {row.map((n, i) => (
          <div key={i} className="ab-lift" style={{ flex: "0 0 auto", transform: "rotate(" + (i % 2 ? 2.2 : -2.2) + "deg) translateY(" + (i % 2 ? 10 : -6) + "px)" }}>
            <Phone src={SHOT(n)} width={132} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- 앱 둘러보기(탭) ----------
// 실제 앱 하단 바와 같은 6개 탭. 탭을 누르면 그 화면의 실제 스크린샷과 설명이 바뀐다.
function EvalDemo() {
  const [n, setN] = useState(0);
  const evs = [[0.32, "e4", "Book"], [1.8, "Nf5", "Brilliant"], [0.4, "Qd2", "Good"], [-1.1, "h4", "Mistake"], [-4.6, "Qxb7", "Blunder"]];
  useEffect(() => { const id = setInterval(() => setN((v) => (v + 1) % evs.length), 1800); return () => clearInterval(id); }, []);
  const [ev, mv, cls] = evs[n];
  const pct = Math.max(4, Math.min(96, 50 + ev * 9));
  return (
    <div style={{ marginTop: 18, padding: 14, borderRadius: 2, background: "linear-gradient(160deg,#3A2516,#20140B)", border: "1px solid #4A3521" }}>
      <div style={{ position: "relative", height: 24, borderRadius: 6, background: "#101010", overflow: "hidden", border: "1px solid #000" }}>
        <motion.div animate={{ width: pct + "%" }} transition={{ type: "spring", stiffness: 120, damping: 18 }} style={{ position: "absolute", left: 0, top: 0, bottom: 0, background: "#fff" }} />
        <span style={{ position: "absolute", left: 8, top: 3, fontSize: 12, fontWeight: 900, color: "#111", fontFamily: "ui-monospace,monospace", mixBlendMode: "normal" }}>{(ev > 0 ? "+" : "") + ev.toFixed(2)}</span>
      </div>
      <div className="flex items-center" style={{ gap: 10, marginTop: 12 }}>
        <AnimatePresence mode="wait"><motion.img key={cls} src={MOVE_IMG(cls)} alt="" initial={{ scale: 0.3, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 16 }} style={{ width: 30, height: 30 }} /></AnimatePresence>
        <span style={{ fontFamily: "ui-monospace,monospace", fontSize: 14, fontWeight: 900, color: T.ivoryHi }}>{n + 1}. {mv}</span>
        <span style={{ fontSize: 11.5, color: T.inkSoft }}>{t("수를 둘 때마다 평가가 바뀝니다")}</span>
      </div>
    </div>
  );
}
function PuzzleDemo() {
  const [step, setStep] = useState(0);   // 0 대기 · 1 정답
  useEffect(() => { const id = setInterval(() => setStep((v) => (v + 1) % 2), 2600); return () => clearInterval(id); }, []);
  const themes = [[t("기물 희생하기"), "#D9736A"], [t("게임 끝내기"), "#8FB55E"]];   // (v0.8.3) 테마 두 가지
  return (
    <div style={{ borderRadius: 2, padding: 16, background: SQ_LIGHT_BG, border: "2px solid #8A6C2F", boxShadow: "0 24px 44px -20px rgba(0,0,0,.8)", color: "#3A2516", maxWidth: 360, margin: "0 auto", position: "relative" }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
        <div className="flex items-center" style={{ gap: 8 }}>
          <TierBadgeShape size={34}><img src="/iron-pawn.webp" alt="" style={{ width: "70%", height: "70%", objectFit: "contain" }} /></TierBadgeShape>
          <div><div style={{ fontSize: 12, fontWeight: 900 }}>{t("아이언")} 5</div><div style={{ width: 90, height: 4, borderRadius: 2, background: "rgba(90,58,34,.2)", marginTop: 3 }}><motion.div animate={{ width: step ? "46%" : "28%" }} style={{ height: "100%", borderRadius: 2, background: "#C49A50" }} /></div></div>
        </div>
        <span className="flex items-center" style={{ gap: 5, fontSize: 12, fontWeight: 900, background: "rgba(58,37,22,.9)", color: T.brassHi, borderRadius: 2, padding: "4px 10px" }}><img src="/oc-coin.png" alt="" style={{ width: 16, height: 16 }} />800</span>
      </div>
      <div className="flex flex-wrap" style={{ gap: 6, marginBottom: 12 }}>
        {themes.map(([l, c], i) => <span key={l} style={{ fontSize: 11, fontWeight: 800, color: i === 1 ? "#fff" : "#3A2516", background: i === 1 ? c : "rgba(58,37,22,.08)", border: "1px solid " + c, borderRadius: 2, padding: "3px 10px" }}>{l}</span>)}
      </div>
      <div className="flex justify-center" style={{ position: "relative" }}>
        <DecoBoard {...DECO_B} size={200} caption={null} />
        <AnimatePresence>
          {step === 1 && (
            <motion.div initial={{ opacity: 0, y: 14, scale: 0.7 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}
              style={{ position: "absolute", right: 4, top: -6, display: "flex", alignItems: "center", gap: 6, background: "linear-gradient(180deg,#8FB55E,#5F8A3A)", color: "#fff", borderRadius: 2, padding: "6px 12px", fontSize: 13, fontWeight: 900, boxShadow: "0 8px 18px -6px rgba(0,0,0,.5)" }}>
              <Check size={15} />{t("정답!")} <span style={{ fontFamily: "ui-monospace,monospace" }}>+18 XP</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div style={{ marginTop: 12, fontSize: 11.5, fontWeight: 700, textAlign: "center", opacity: 0.75 }}>{t("라인을 끝까지 풀면 경험치가 들어옵니다")}</div>
    </div>
  );
}
const QUESTS = [
  { k: "q1", label: t("새 퍼즐 2회 풀기"), sub: "0/2" }, { k: "q2", label: t("일일 퍼즐 풀기"), sub: t("퍼즐 탭 맨 위 '일일 퍼즐' 풀기") },
  { k: "q3", label: t("외부 사이트에서 게임 3회 승리"), sub: t("설정에서 외부 사이트 계정 연동 필요") },
];
function QuestDemo() {
  const [done, setDone] = useState({});
  const [step, questRef] = useAutoCycle(QUESTS.length + 2, 1200); // 퀘스트를 차례로 완료 → 보상 → 처음으로(자동 반복)
  useEffect(() => { if (step === 0) setDone({}); else if (step <= QUESTS.length) setDone((d) => ({ ...d, [QUESTS[step - 1].k]: true })); }, [step]);
  const n = Object.keys(done).filter((k) => done[k]).length;
  return (
    <div ref={questRef} style={{ borderRadius: 2, padding: 14, background: SQ_LIGHT_BG, border: "2px solid #8A6C2F", color: "#3A2516", flex: 1 }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 900 }}>{t("일일 퀘스트")}</span>
        <span style={{ fontSize: 11, color: "rgba(58,37,22,.6)" }}>{t("눌러서 완료 처리해 볼 수 있습니다")}</span>
      </div>
      {QUESTS.map((q) => {
        const on = !!done[q.k];
        return (
          <button key={q.k} onClick={() => setDone((d) => ({ ...d, [q.k]: !d[q.k] }))} className="press no-swipe" style={{ width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", marginBottom: 6, borderRadius: 2, border: "1px solid rgba(90,58,34,.25)", background: on ? "rgba(143,181,94,.22)" : "rgba(255,255,255,.4)", cursor: "pointer", fontFamily: "inherit", color: "inherit" }}>
            <span style={{ width: 22, height: 22, borderRadius: "50%", border: "2px solid " + (on ? "#5F8A3A" : "rgba(90,58,34,.4)"), background: on ? "#5F8A3A" : "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{on && <Check size={13} color="#fff" />}</span>
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontSize: 12.5, fontWeight: 800, textDecoration: on ? "line-through" : "none", opacity: on ? 0.6 : 1 }}>{q.label}</span><span style={{ display: "block", fontSize: 10.5, opacity: 0.6 }}>{q.sub}</span></span>
            <span className="flex items-center" style={{ gap: 3, fontSize: 12, fontWeight: 900 }}>+10<img src="/oc-coin.png" alt="" style={{ width: 15, height: 15 }} /></span>
          </button>
        );
      })}
      <div className="flex items-center" style={{ gap: 10, marginTop: 8, padding: "10px 12px", borderRadius: 2, border: "1px solid " + (n === QUESTS.length ? "#C49A50" : "rgba(90,58,34,.3)"), background: n === QUESTS.length ? "rgba(196,154,80,.25)" : "rgba(255,255,255,.3)" }}>
        <motion.img animate={n === QUESTS.length ? { rotate: [0, -12, 12, 0], scale: [1, 1.2, 1] } : {}} src="/oc-coin.png" alt="" style={{ width: 30, height: 30 }} />
        <div style={{ flex: 1 }}><div style={{ fontSize: 12.5, fontWeight: 900 }}>{t("모든 퀘스트 완료 보상")}</div><div style={{ fontSize: 10.5, opacity: 0.65 }}>{tx("OC 나이트 코인 {0}개, {1}/{2} 완료", 100, n, QUESTS.length)}</div></div>
      </div>
    </div>
  );
}
const TIER_DEMO = [
  { img: "/iron-pawn.webp", name: t("아이언"), max: 500 }, { img: "/bronze-knight.webp", name: t("브론즈"), max: 2000 }, { img: "/silver-bishop.webp", name: t("실버"), max: 10000 }, { img: "/gold-rook.webp", name: t("골드"), max: 50000 },
];
function XpDemo() {
  const [xp, setXp] = useState(180);
  const [ti, setTi] = useState(0);
  const cur = TIER_DEMO[ti];
  const solve = () => setXp((v) => { const nv = v + 90; if (nv >= cur.max) { setTi((x) => (x + 1) % TIER_DEMO.length); return 0; } return nv; });
  const [tick, xpRef] = useAutoCycle(1000000, 1300); // 보이는 동안 1.3초마다 퍼즐을 하나씩 푼 것처럼 경험치가 차오른다(자동 반복)
  useEffect(() => { if (tick > 0) solve(); }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={xpRef} style={{ borderRadius: 2, padding: 16, background: "linear-gradient(160deg,#3A2516,#20140B)", border: "1px solid #4A3521", flex: 1, display: "flex", flexDirection: "column" }}>
      <div style={{ fontSize: 13, fontWeight: 900, color: T.ivoryHi, marginBottom: 12 }}>{t("경험치와 티어")}</div>
      <div className="flex items-center" style={{ gap: 14, flex: 1 }}>
        <AnimatePresence mode="popLayout"><motion.div key={ti} initial={{ scale: 0.4, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 15 }}>
          <TierBadgeShape size={72}><img src={cur.img} alt="" style={{ width: "70%", height: "70%", objectFit: "contain" }} /></TierBadgeShape>
        </motion.div></AnimatePresence>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 900, color: T.ivoryHi }}>{cur.name}</div>
          <div style={{ height: 8, borderRadius: 4, background: "rgba(255,255,255,.12)", margin: "7px 0 5px", overflow: "hidden" }}><motion.div animate={{ width: Math.min(100, xp / cur.max * 100) + "%" }} transition={{ type: "spring", stiffness: 120, damping: 18 }} style={{ height: "100%", background: "linear-gradient(90deg," + T.brass + "," + T.brassHi + ")" }} /></div>
          <div style={{ fontSize: 11, color: T.inkSoft, fontFamily: "ui-monospace,monospace" }}>{xp.toLocaleString()} / {cur.max.toLocaleString()} XP</div>
        </div>
      </div>
      <button onClick={solve} className="press no-swipe" style={{ marginTop: 12, padding: "10px 0", borderRadius: 2, border: "none", cursor: "pointer", fontFamily: "inherit", fontWeight: 900, fontSize: 13, color: "#241509", background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", boxShadow: "0 3px 0 #7A5E22" }}>{t("퍼즐 풀기")} +90 XP</button>
    </div>
  );
}
const RARITIES = [["COMMON", "#9DB28A"], ["RARE", "#6FA8DC"], ["EPIC", "#B98CFF"], ["LEGENDARY", "#F0B93A"]];
function KitCell({ children, delay = 0 }) {
  return <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: false, amount: 0.2 }} transition={{ duration: 0.5, delay, ease: [0.22, 0.9, 0.32, 1] }} className="ab-lift" style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>{children}</motion.div>;
}

function MoveGrid() {
  const [hot, hotRef] = useAutoCycle(11, 1100); // 수 등급 아이콘을 하나씩 돌아가며 강조(자동 반복)
  const MOVES = [["Brilliant", t("탁월한 수")], ["Only", t("유일한 수")], ["Tricky", t("까다로운 수")], ["Best", t("최선의 수")], ["Excellent", t("우수한 수")], ["Good", t("좋은 수")], ["Book", t("이론")], ["Inaccuracy", t("부정확")], ["Mistake", t("실수")], ["Miss", t("놓친 수")], ["Blunder", t("블런더")]];
  return (
    <div style={{ ...GLASS, borderRadius: 2, padding: 16, flex: 1 }}>
      <div style={{ fontSize: 13, fontWeight: 900, color: T.ivoryHi, marginBottom: 12 }}>{t("수 등급")}</div>
      <div ref={hotRef} style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0,1fr))", gap: 8 }}>
        {MOVES.map(([k, l], i) => (
          <motion.div key={k} whileHover={{ y: -4, scale: 1.08 }} initial={{ opacity: 0, scale: 0.6 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: false, amount: 0.5 }} transition={{ delay: i * 0.04, type: "spring", stiffness: 300, damping: 18 }} style={{ textAlign: "center" }}>
            <img src={MOVE_IMG(k)} alt="" style={{ width: "62%", maxWidth: 38, aspectRatio: "1/1", transition: "transform .3s, filter .3s", transform: hot % MOVES.length === i ? "scale(1.28)" : "none", filter: hot % MOVES.length === i ? "drop-shadow(0 0 9px rgba(236,203,134,.9))" : "none" }} />
            <div style={{ fontSize: 9.5, fontWeight: 800, color: T.inkSoft, marginTop: 4, lineHeight: 1.3 }}>{l}</div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
function RarityDemo() {
  const [hotR, rarRef] = useAutoCycle(RARITIES.length, 1300); // 등급 배지를 하나씩 돌아가며 빛낸다(자동 반복)
  return (
    <div style={{ ...GLASS, borderRadius: 2, padding: 16, flex: 1 }}>
      <div style={{ fontSize: 13, fontWeight: 900, color: T.ivoryHi, marginBottom: 12 }}>{t("스킨 등급")}</div>
      <div ref={rarRef} className="flex flex-wrap" style={{ gap: 8, marginBottom: 14 }}>
        {RARITIES.map(([r, c], ri) => <motion.span key={r} animate={{ scale: hotR === ri ? 1.14 : 1 }} whileHover={{ scale: 1.1, rotate: -2 }} style={{ fontSize: 11, fontWeight: 900, letterSpacing: ".1em", color: c, border: "1px solid " + c, background: c + "1A", borderRadius: 8, padding: "4px 10px", boxShadow: hotR === ri ? "0 0 22px " + c : "0 0 14px -4px " + c, transition: "box-shadow .3s" }}>{r}</motion.span>)}
      </div>
      <div className="flex items-center" style={{ gap: 10, padding: "10px 12px", borderRadius: 2, background: "rgba(0,0,0,.25)", border: "1px solid #4A3521" }}>
        <img src="/oc-coin.png" alt="" style={{ width: 26, height: 26 }} />
        <div style={{ flex: 1 }}><div style={{ fontSize: 12.5, fontWeight: 900, color: T.ivoryHi }}>{t("1회 뽑기")}</div><div style={{ fontSize: 11, color: T.inkSoft }}>{t("중복이면 150코인 환급")}</div></div>
        <span style={{ fontSize: 14, fontWeight: 900, color: T.brassHi, fontFamily: "ui-monospace,monospace" }}>500</span>
      </div>
    </div>
  );
}

// ---------- 탭 챕터 ----------
// 하단 바와 같은 6개 탭을 챕터 하나씩으로 풀어서 소개한다. 위쪽의 탭 바를 누르면 해당 챕터로 이동한다.
// (v0.7.8, 사용자 요청) 아이콘·이름을 실제 하단 탭바(app/shell.jsx TABS, App.jsx 탭 버튼)와 똑같이 — 분석 analytics · 플레이 Play · 소셜 groups · 학습 school · 도감 Library · 설정 Settings.
const TabAnalytics = materialIcon("analytics"), TabSocial = materialIcon("groups"), TabSchool = materialIcon("school");
const TAB_META = [
  { id: "study", Icon: TabAnalytics, label: t("분석") }, { id: "play", Icon: Play, label: t("플레이") }, { id: "puzzle", Icon: TabSocial, label: t("소셜") },
  { id: "learn", Icon: TabSchool, label: t("학습") }, { id: "dex", Icon: Library, label: t("도감") }, { id: "settings", Icon: Settings, label: t("설정") },
];
function ChapterNav({ scrollRef }) {
  const [cur, setCur] = useState(-1);
  useEffect(() => {
    const root = scrollRef.current; if (!root) return undefined;
    const onScroll = () => {
      let at = -1;
      TAB_META.forEach((m, i) => { const el = document.getElementById("ch-" + m.id); if (el && el.getBoundingClientRect().top < window.innerHeight * 0.45) at = i; });
      setCur(at);
    };
    root.addEventListener("scroll", onScroll, { passive: true }); onScroll();
    return () => root.removeEventListener("scroll", onScroll);
  }, [scrollRef]);
  const go = (id) => { const el = document.getElementById("ch-" + id); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
  return (
    <div className="no-swipe ab-fx" style={{ position: "sticky", top: 10, zIndex: 6, margin: "0 auto 8px", maxWidth: 540, clipPath: cut(12), background: "linear-gradient(135deg,rgba(236,203,134,.5),rgba(196,154,80,.15) 50%,rgba(196,154,80,.4))", filter: "drop-shadow(0 12px 22px rgba(0,0,0,.6))" }}>
      <div style={{ margin: 1.5, clipPath: cut(12), background: "rgba(22,12,6,.92)", backdropFilter: "blur(10px)", display: "flex", padding: 4, gap: 2 }}>
        {TAB_META.map((m, i) => {
          const on = i === cur;
          return (
            <button key={m.id} onClick={() => go(m.id)} className="press ab-glitch" aria-label={m.label} style={{ position: "relative", flex: 1, minWidth: 0, clipPath: para(7), background: "transparent", border: "none", cursor: "pointer", padding: "8px 2px 6px", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, color: on ? "#241509" : T.brass, fontFamily: "inherit", transition: "color .2s" }}>
              {on && <motion.span layoutId="chnav-hi" transition={{ type: "spring", stiffness: 380, damping: 30 }} style={{ position: "absolute", inset: 0, clipPath: para(7), background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", zIndex: 0 }} />}
              <m.Icon size={18} style={{ position: "relative", zIndex: 1 }} />
              <span style={{ position: "relative", zIndex: 1, fontSize: 10, fontWeight: 800, fontStyle: "italic" }}>{m.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
function PhoneFan({ shots }) {
  const w = shots.length === 1 ? 250 : shots.length === 2 ? 206 : 178;
  return (
    <div className="flex items-start justify-center flex-wrap" style={{ gap: "18px " + (shots.length === 3 ? 14 : 22) + "px", flex: "0 1 auto" }}>
      {shots.map((x, i) => (
        <motion.figure key={x.n} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: false, amount: 0.2 }} transition={{ duration: 0.55, delay: i * 0.1, ease: [0.22, 0.9, 0.32, 1] }}
          style={{ margin: 0, marginTop: i % 2 ? 36 : 0, width: w, maxWidth: "100%", textAlign: "center" }}>
          <Phone src={SHOT(x.n)} alt={x.cap} width={w} tilt={i % 2 ? 2 : -2} />
          <figcaption style={{ marginTop: 12, fontSize: 11, fontWeight: 700, color: T.inkSoft, lineHeight: 1.5, fontFamily: "ui-monospace,monospace" }}>{"▸ "}{x.cap}</figcaption>
        </motion.figure>
      ))}
    </div>
  );
}
function TabChapter({ id, no, Icon, label, title, lead, shots = [], blocks, extra, flip }) {
  return (
    <section id={"ch-" + id} style={{ scrollMarginTop: 84, marginBottom: 100, contentVisibility: "auto", containIntrinsicSize: "auto 1100px" }}>
      <Chapter no={no} eyebrow={label} title={title} desc={lead} />
      <div className="flex items-start flex-wrap justify-center" style={{ gap: 44, flexDirection: flip ? "row-reverse" : "row" }}>
        {shots.length > 0 && <PhoneFan shots={shots} />}
        <div style={{ flex: "1 1 340px", minWidth: 280, maxWidth: shots.length ? 470 : 720, margin: shots.length ? 0 : "0 auto", display: "flex", flexDirection: "column", gap: 10 }}>
          {blocks.map((b, i) => (
            <motion.div key={b[0]} initial={{ opacity: 0, x: flip ? -22 : 22 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: false, amount: 0.35 }} transition={{ duration: 0.45, delay: i * 0.05, ease: [0.22, 0.9, 0.32, 1] }}>
              <CutPanel chase tilt chaseDelay={-((i * 1.9 + 0.7) % 8)} cutSize={10} className="ab-glitch" bodyStyle={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "14px 16px 15px 0", background: "linear-gradient(100deg,rgba(25,16,9,.98),rgba(40,26,15,.96))" }}>
                <Brackets pulse delay={i * 0.4} size={7} inset={5} />
                <span className="ab-wave" style={{ position: "relative", flexShrink: 0, alignSelf: "stretch", width: 46, display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: 2, fontSize: 19, fontWeight: 900, fontStyle: "italic", color: T.brass, fontFamily: "ui-monospace,monospace", borderRight: "1px solid rgba(196,154,80,.22)", animationDelay: (i * 0.6) + "s" }}>
                  {String(i + 1).padStart(2, "0")}
                  <span aria-hidden="true" className="ab-vscan" style={{ animationDelay: -(i * 0.9) + "s" }} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <h4 className="ab-burst-glow" style={{ margin: "0 0 5px", fontSize: 15.5, fontWeight: 900, fontStyle: "italic", color: T.ivoryHi, animationDelay: -((i * 2.3) % 7) + "s, " + (i * 0.5) + "s" }}>{b[0]}</h4>
                  <span aria-hidden="true" className="ab-shimmer" style={{ display: "block", height: 2, width: 34, margin: "0 0 7px", background: "linear-gradient(90deg," + T.brass + "," + T.brassHi + ",#FAF2E2," + T.brassHi + "," + T.brass + ")", animationDelay: -(i * 0.7) + "s" }} />
                  <p style={{ margin: 0, fontSize: 13.3, color: T.inkSoft, lineHeight: 1.85 }}>{b[1]}</p>
                </div>
              </CutPanel>
            </motion.div>
          ))}
        </div>
      </div>
      {extra && <div style={{ marginTop: 44 }}>{extra}</div>}
    </section>
  );
}

// (v0.7.8, 사용자 요청) 최상단 소개 — OpenChess의 네 글자 O·P·E·N으로 사이트 전체를 설명한다(위쪽 상태 줄의 네 문구와 같은 순서).
const OPEN_ROWS = [
  { ch: "O", word: "OBSERVE", title: t("내 수를 봅니다"), desc: t("두는 즉시 엔진 평가와 수 등급이 나옵니다.") },
  { ch: "P", word: "PRACTICE", title: t("실력을 익힙니다"), desc: t("내 대국으로 만든 퍼즐, 레슨, 미니게임으로 연습합니다.") },
  { ch: "E", word: "EVALUATE", title: t("대국을 평가합니다"), desc: t("게임 리뷰와 성장 분석으로 강점과 약점을 짚습니다.") },
  { ch: "N", word: "NEXT LEVEL", title: t("다음 단계로 갑니다"), desc: t("티어, 칭호, 친구와 함께 꾸준히 올라갑니다.") },
];
function OpenInitials() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 8, maxWidth: 500, marginBottom: 26 }}>
      {OPEN_ROWS.map((r, i) => (
        <div key={r.ch} className="ab-glitch" style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "9px 10px", clipPath: cut(8), background: "linear-gradient(150deg, rgba(58,37,22,.75), rgba(27,16,9,.6))", border: "1px solid rgba(196,154,80,.22)", minWidth: 0 }}>
          <span className="ab-burst" style={{ flexShrink: 0, width: 34, height: 34, clipPath: para(5), display: "inline-flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", color: "#241509", fontSize: 20, fontWeight: 900, fontStyle: "italic", animationDelay: -(i * 1.7) + "s" }}>{r.ch}</span>
          <span style={{ minWidth: 0 }}>
            <span style={{ display: "block", fontFamily: "ui-monospace,monospace", fontSize: 9.5, fontWeight: 800, letterSpacing: ".14em", color: T.brass }}>{r.word}</span>
            <span style={{ display: "block", fontSize: 13, fontWeight: 900, color: T.ivoryHi, lineHeight: 1.3 }}>{r.title}</span>
            <span style={{ display: "block", fontSize: 11.5, color: T.inkSoft, lineHeight: 1.5, marginTop: 2 }}>{r.desc}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function IntroPage({ version, onOpenHistory, scrollRef }) {
  return (
    <div>
      <div onMouseMove={(e) => { if (isLite()) return; const el = e.currentTarget, x = e.clientX, y = e.clientY; if (el.__raf) return; el.__raf = requestAnimationFrame(() => { el.__raf = 0; const r = el.getBoundingClientRect(); el.style.setProperty("--hx", (x - r.left) + "px"); el.style.setProperty("--hy", (y - r.top) + "px"); }); }} style={{ position: "relative", width: "100%", overflow: "hidden" }}>
        <span aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "radial-gradient(360px circle at var(--hx, 70%) var(--hy, 30%), rgba(236,203,134,.13), transparent 70%)" }} />
        <span aria-hidden="true" className="ab-sweep" style={{ height: "14%", opacity: 0.8 }} />
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, backgroundImage: "repeating-conic-gradient(rgba(196,154,80,.055) 0% 25%, transparent 0% 50%)", backgroundSize: "72px 72px", maskImage: "radial-gradient(70% 80% at 70% 40%, #000, transparent 75%)", WebkitMaskImage: "radial-gradient(70% 80% at 70% 40%, #000, transparent 75%)" }} />
        <motion.img src="/ilust-1-web.webp" alt="" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 0.13, scale: [1, 1.06, 1] }} transition={{ opacity: { duration: 1 }, scale: { duration: 20, repeat: LOOP(), ease: "easeInOut" } }}
          style={{ position: "absolute", left: 0, top: 0, width: "60%", height: "100%", objectFit: "cover", maskImage: "linear-gradient(90deg,#000,transparent)", WebkitMaskImage: "linear-gradient(90deg,#000,transparent)" }} />
        <div style={{ position: "relative", maxWidth: 1040, margin: "0 auto", padding: "52px 20px 36px" }}>
          <div className="flex items-center flex-wrap" style={{ gap: 36 }}>
            <div style={{ flex: "1 1 400px", minWidth: 280 }}>
              <Reveal><StatusTicker /></Reveal>
              <Reveal><button onClick={onOpenHistory} className="press ab-glitch" style={{ display: "inline-flex", alignItems: "center", gap: 10, clipPath: para(9), padding: "7px 22px 7px 14px", border: "none", background: "rgba(236,203,134,.14)", color: T.brassHi, fontSize: 12, fontWeight: 800, fontStyle: "italic", cursor: "pointer", marginBottom: 22, fontFamily: "ui-monospace,monospace" }}>
                <span style={{ background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", color: "#241509", clipPath: para(5), padding: "2px 12px", fontSize: 11, fontWeight: 900 }}>v{version}</span>
                {"▸ "}{t("새 소식 보기")} <ArrowRight size={13} />
              </button></Reveal>
              <Reveal delay={0.05}><h1 className="ab-burst-b" style={{ fontSize: "clamp(40px, 7vw, 66px)", fontWeight: 900, fontStyle: "italic", color: T.ivoryHi, lineHeight: 1.05, margin: "0 0 12px", letterSpacing: "-.025em" }}>Open<span style={{ backgroundImage: "linear-gradient(100deg," + T.brassHi + "," + T.brass + ")", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>Chess</span></h1></Reveal>
              <Reveal delay={0.08}><p style={{ fontSize: "clamp(17px, 2.3vw, 21px)", fontWeight: 800, color: T.ivoryHi, lineHeight: 1.45, margin: "0 0 14px", maxWidth: 480, wordBreak: WORD_BREAK }}>{t("내 수를 보고, 익히고, 평가해서 다음 단계로 가는 체스 플랫폼")}</p></Reveal>
              <Reveal delay={0.1}><p style={{ fontSize: 14.5, color: T.ivory, opacity: 0.85, lineHeight: 1.85, margin: "0 0 20px", maxWidth: 480 }}>{t("OpenChess는 분석, 플레이, 소셜, 학습, 도감을 한곳에 모은 체스 플랫폼입니다. 이름의 네 글자 O, P, E, N이 실력을 키우는 순서입니다. 가입하지 않아도 쓸 수 있고 모두 무료입니다.")}</p></Reveal>
              <Reveal delay={0.12}><OpenInitials /></Reveal>
              <Reveal delay={0.15}><div className="flex items-center flex-wrap" style={{ gap: 10, marginBottom: 30 }}>
                <a href="/" className="press ab-sheen ab-glint ab-breathe" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "15px 28px", borderRadius: 0, clipPath: "polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%)", fontStyle: "italic", background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", color: "#241509", fontWeight: 900, fontSize: 15, textDecoration: "none", boxShadow: "0 4px 0 #7A5E22, 0 16px 34px -10px rgba(236,203,134,.5)" }}>{tx("무료로 시작하기 {0}", <ArrowRight size={16} />)}</a>
                <a href="#ch-study" onClick={(e) => { e.preventDefault(); const el = document.getElementById("ch-study"); if (el) el.scrollIntoView({ behavior: "smooth" }); }} className="press" style={{ display: "inline-flex", alignItems: "center", padding: "15px 22px", borderRadius: 2, border: "1px solid rgba(196,154,80,.45)", background: "rgba(27,16,9,.45)", backdropFilter: "blur(6px)", color: T.ivory, fontWeight: 700, fontSize: 14, textDecoration: "none" }}>{t("앱 둘러보기")}</a>
              </div></Reveal>
              
            </div>
            <div style={{ flex: "1 1 340px", minWidth: 300 }}><HeroPhones /></div>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "0 20px 72px" }}>
        <div style={{ margin: "-4px -20px 40px" }}><AsciiMarquee /></div>
        <ShotStrip />

        <div style={{ height: 24 }} />
        <WhatsNew version={version} />

        <section style={{ maxWidth: 640, margin: "72px auto 72px" }}>
          <SpeechBubble mascot={{ char: "milku", expr: "wink" }} name={t("MILKU 코치")}>{t("그냥 두기만 해서는 실력이 늘지 않습니다. 그 수가 왜 좋았고 왜 나빴는지까지 같이 봐야 합니다. 앱의 탭 여섯 개를 차례로 소개합니다.")}</SpeechBubble>
        </section>

        <div style={{ margin: "0 -20px 28px" }}><AsciiMarquee reverse dim /></div>
        <ChapterNav scrollRef={scrollRef} />
        <div style={{ height: 40 }} />

        <TabChapter id="study" no="01" Icon={TabAnalytics} label={t("분석")} title={t("두는 즉시 평가가 나옵니다")}
          lead={t("분석 탭이 사이트의 기본 화면입니다. 보드에서 수를 두면 엔진이 바로 평가를 계산합니다.")}
          shots={[{ n: "study-board", cap: t("수를 두면 평가 바가 움직입니다") }, { n: "study-moves", cap: t("추천 수와 오프닝 이름") }, { n: "study-3", cap: t("평가치순으로 정렬된 수 목록") }]}
          blocks={[
            [t("평가 바"), t("보드 위의 막대가 지금 누가 얼마나 유리한지 보여 줍니다. 수를 둘 때마다 숫자가 바뀝니다. 엔진은 Stockfish 19이고, 기기가 느리면 설정에서 Lite로 바꿀 수 있습니다.")],
            [t("이론 수와 오프닝 이름"), t("둔 수가 이론이면 오프닝 이름이 같이 뜹니다. 1.e4 다음에는 King's Pawn Game이 나오는 식입니다. 이론에서 벗어난 시점도 바로 보입니다.")],
            [t("수 추천과 수 등급"), t("다음에 둘 만한 수를 목록으로 보여주고, 둔 수에는 탁월한 수부터 블런더까지 등급이 붙습니다. 아이콘은 직접 그렸습니다.")],
            [t("외부 사이트 연동"), t("설정에서 외부 사이트 아이디를 연결하면 실제로 둔 대국을 불러옵니다. 어디서 수가 무너졌는지 그 대국에서 바로 확인할 수 있습니다.")],
          ]}
          extra={<div className="about-kit" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 16, maxWidth: 820, margin: "0 auto" }}>
            <KitCell><div style={{ ...GLASS, borderRadius: 2, padding: "16px 16px 18px", flex: 1 }}><div style={{ fontSize: 13, fontWeight: 900, color: T.ivoryHi }}>{t("평가 바 미리보기")}</div><EvalDemo /></div></KitCell>
            <KitCell delay={0.08}><MoveGrid /></KitCell>
          </div>} />

        <TabChapter id="play" no="02" Icon={Play} label={t("플레이")} title={t("대국도 연습도 여기서 합니다")} flip
          lead={t("플레이 탭에서 대국과 퍼즐, 데크메이트, 미니게임을 바로 시작합니다.")}
          shots={[{ n: "play", cap: t("움직이는 보드 버튼에서 모드를 고릅니다") }, { n: "play-game", cap: t("일반 대국은 시간 제한부터 정합니다") }]}
          blocks={[
            [t("일반 대국"), t("시간 제한을 불릿, 블리츠, 래피드, 스탠더드 중에서 고릅니다. 로그인하면 레이팅이 쌓이고, 봇이나 친구와도 둘 수 있습니다.")],
            [t("프리무브"), t("프리무브를 켜 두면 상대 차례에 다음 수를 미리 입력할 수 있습니다. 여러 수를 쌓을 수 있고, 내 차례가 되면 하나씩 둡니다.")],
            [t("좌표 인지 게임"), t("칸 이름을 보고 그 칸을 빨리 누르는 게임입니다. 좌표가 눈에 익어야 기보를 읽는 속도가 오릅니다.")],
            [t("나이트 레이스"), t("나이트를 최소한의 이동으로 목표 칸까지 보냅니다. 나이트 움직임에 감을 잡으려고 넣었습니다.")],
            [t("무한 체크메이트 게임"), t("체크메이트 문제가 끝없이 이어집니다. 한 수 앞을 보는 습관을 들이는 용도입니다.")],
            [t("백랭크 러시아워"), t("백랭크 메이트를 노리는 짧은 문제를 빠르게 이어서 풉니다.")],
            [t("일일 퀘스트"), t("매일 갱신됩니다. 퍼즐 풀기, 일일 퍼즐 풀기, 외부 사이트 대국 같은 항목을 끝내면 코인을 받고, 전부 끝내면 보너스 코인이 나옵니다.")],
          ]} />

        <TabChapter id="puzzle" no="03" Icon={TabSocial} label={t("소셜")} title={t("내 대국의 명장면이 퍼즐이 됩니다")}
          lead={t("소셜 탭에서는 매일 하나씩 나오는 일일 퍼즐, 번호로 찾는 퍼즐, 직접 만든 퍼즐을 풀고 친구들과 게시물을 나눕니다.")}
          blocks={[
            [t("두 가지 테마"), t("기물 희생하기와 게임 끝내기. 실전 대국의 수로 직접 만듭니다.")],
            [t("라인 단위로 풉니다"), t("정답 한 수만 맞히는 방식이 아닙니다. 이어지는 라인을 끝까지 풀어야 경험치가 들어옵니다.")],
            [t("번호로 공유합니다"), t("퍼즐마다 번호가 있어서 번호나 날짜로 바로 찾을 수 있습니다. 친구에게 보내면 친구가 푼 만큼 경험치를 일부 받습니다.")],
            [t("직접 만듭니다"), t("로그인하면 퍼즐을 직접 만들어서 공개하거나 비공개로 둘 수 있습니다.")],
          ]}
          extra={<PuzzleDemo />} />

        <TabChapter id="learn" no="04" Icon={TabSchool} label={t("학습")} title={t("매일 조금씩 하게 됩니다")} flip
          lead={t("학습 탭은 레슨과 실수 복습, 추가 학습을 모아 둔 곳입니다.")}
          shots={[{ n: "learn", cap: t("레슨") }, { n: "learn-2", cap: t("실수 복습과 추가 학습") }]}
          blocks={[
            [t("레슨"), t("수 등급의 의미대로 짠 12단계 138개 레슨을 하나씩 엽니다. 두 코치가 지난 레슨을 짚어 주고 개념을 설명한 뒤 문제를 내며, 친구가 배우는 레슨도 경로에 보입니다.")],
            [t("실수 복습과 추가 학습"), t("최근 대국에서 실수한 포지션을 다시 풀고, 레슨 주제에 맞춘 추가 학습 퍼즐을 풉니다. 성장 분석은 분석 탭에서 봅니다.")],
          ]}
          extra={<div className="about-kit" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 16, maxWidth: 820, margin: "0 auto" }}>
            <KitCell><QuestDemo /></KitCell>
            <KitCell delay={0.08}><XpDemo /></KitCell>
          </div>} />

        <TabChapter id="dex" no="05" Icon={Library} label={t("도감")} title={t("모으고 키우는 곳입니다")}
          lead={t("도감 탭에는 오프닝, 마스터, 업적, 스킨이 들어 있습니다. 네 곳 모두 회로 모식도에서 찾아봅니다.")}
          shots={[{ n: "dex-tree", cap: t("오프닝 트리") }, { n: "dex-ach", cap: t("업적과 칭호") }, { n: "dex-skin", cap: t("스킨 뽑기 상자") }]}
          blocks={[
            [t("오프닝 트리"), t("1.e4, 1.d4, 1.c4, 1.Nf3 네 갈래로 뻗는 트리입니다. 각 수의 채택률, 평가, 이름을 볼 수 있고, 실전에서 둔 만큼 해금됩니다.")],
            [t("마스터"), t("마스터들의 대국을 모아 두었습니다. 이름으로 찾을 수 있습니다.")],
            [t("업적과 칭호"), t("업적을 이루면 칭호를 얻습니다. 이탈리안 게임, 루이 로페즈처럼 오프닝마다 단계가 있고, 블록을 누르면 조건과 진행도가 보입니다. 히든 칭호는 얻기 전까지 ???로 나옵니다.")],
            [t("스킨 뽑기"), t("상자에서 1회 500코인, 5회 2,400코인으로 기물을 뽑습니다. 이미 가진 기물이 나오면 150코인이 돌아오고, 한 세트의 6종을 다 모으면 그 세트의 보드가 열립니다. 추첨은 서버가 합니다.")],
            [t("티어"), t("퍼즐을 풀어 쌓은 경험치로 아이언부터 그랜드마스터까지 일곱 단계를 오릅니다.")],
          ]}
          extra={<div>
            <div className="flex items-center justify-center flex-wrap" style={{ gap: 20, marginBottom: 44 }}>
              <Phone src={SHOT("dex-pieces")} alt={t("기물 도감")} width={200} tilt={-2} />
              <Phone src={SHOT("dex-sets")} alt={t("세트 도감")} width={200} tilt={2} style={{ marginTop: 30 }} />
              <Phone src={SHOT("dex-masters")} alt={t("마스터 도감")} width={200} tilt={-1} />
            </div>
            <SkinSets />
            <div className="flex justify-center" style={{ marginTop: 22 }}><div style={{ maxWidth: 420, width: "100%" }}><RarityDemo /></div></div>
            <div style={{ height: 70 }} />
            <FamousOpeningsSection />
            <div style={{ height: 70 }} />
            <div id="tiers"><TierStrip /></div>
            <div style={{ marginTop: 44 }}><GrandmasterCard /></div>
          </div>} />

        <TabChapter id="settings" no="06" Icon={Settings} label={t("설정")} title={t("내 환경에 맞춥니다")} flip
          lead={t("설정 탭에서 바꿀 수 있는 것들입니다.")}
          shots={[{ n: "settings", cap: t("언어와 분석 엔진") }, { n: "settings-2", cap: t("리뷰 속도와 퍼즐 설정") }, { n: "settings-3", cap: t("시각 효과와 개발진") }]}
          blocks={[
            [t("계정과 언어"), t("로그인하면 진도가 계정에 저장되어 다른 기기에서도 이어서 할 수 있습니다. 한국어를 포함해 7개 언어를 지원합니다.")],
            [t("분석 엔진"), t("Stockfish 19, 19 Lite, 18, 18 Lite, 17.1 중에서 고릅니다. 기기가 느리면 Lite가 낫습니다. 리뷰 속도는 더 빠르게, 평균, 더 정확하게 중에서 정합니다.")],
            [t("시각 효과와 소리"), t("수 등급 이펙트, 퍼즐 클리어 애니메이션, 배경음악, 효과음을 각각 켜고 끌 수 있습니다.")],
            [t("외부 사이트 연동"), t("아이디를 연결하면 대국이 동기화되고, 퀘스트와 칭호 조건에도 반영됩니다.")],
          ]} />

        <SectionDivider />
        <div style={{ margin: "0 -20px 44px" }}><AsciiMarquee reverse dim /></div>

        <Reveal>
          <div style={{ maxWidth: 360, margin: "0 auto", borderRadius: 2, overflow: "hidden", ...GLOSS_BORDER }}>
            <FloatImg src="/ilust-4-web.webp" alt="MILKU vs KOKOA" />
          </div>
        </Reveal>

        <section className="flex items-center flex-wrap" style={{ gap: 28, maxWidth: 760, margin: "56px auto 0" }}>
          <div style={{ flex: "1 1 300px", minWidth: 260 }}>
            <SpeechBubble mascot={{ char: "kokoa", expr: "happy" }} name={t("KOKOA 코치")} align="right">{t("친구를 추가해서 채팅하고, 프로필에서 서로의 풀이 수와 칭호를 볼 수 있습니다. 퍼즐을 공유하면 친구가 푼 만큼 경험치도 일부 받습니다.")}</SpeechBubble>
          </div>
          <motion.div initial={{ opacity: 0, scale: 0.85, rotate: 5 }} whileInView={{ opacity: 1, scale: 1, rotate: 0 }} viewport={{ once: false, amount: 0.4 }} transition={{ duration: 0.55, ease: [0.22, 0.9, 0.32, 1] }}
            style={{ flex: "0 0 auto", width: 190, maxWidth: "100%", margin: "0 auto", borderRadius: 2, overflow: "hidden", ...GLOSS_BORDER }}>
            <FloatImg src="/ilust-2-web.webp" alt={t("MILKU와 KOKOA의 악수")} delay={0.4} />
          </motion.div>
        </section>

        <Reveal delay={0.05}>
          <section className="flex items-center flex-wrap" style={{ gap: 28, marginTop: 72, padding: "40px 32px", borderRadius: 2, background: "radial-gradient(90% 120% at 100% 0%, rgba(236,203,134,.16), transparent 60%), linear-gradient(160deg,#3A2516,#20140B)", ...GLOSS_BORDER, justifyContent: "space-between" }}>
            <div style={{ flex: "1 1 260px", minWidth: 220 }}>
              <Sys style={{ opacity: 0.8 }}><ScrambleText text="[ NEXT LEVEL ▸ READY ]" /></Sys>
              <h3 style={{ fontSize: 28, fontWeight: 900, fontStyle: "italic", color: T.ivoryHi, margin: "8px 0 8px" }}>{t("지금 시작")}</h3>
              <p style={{ fontSize: 13.5, color: T.inkSoft, margin: 0 }}>{t("가입하지 않고 게스트로도 둘러볼 수 있습니다.")}</p>
            </div>
            <div className="flex items-center" style={{ gap: 18 }}>
              <Mascot char="kokoa" expr="celebrate" size={72} />
              <a href="/" className="press ab-sheen ab-glint ab-breathe" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "14px 26px", borderRadius: 0, clipPath: "polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%)", fontStyle: "italic", background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", color: "#241509", fontWeight: 900, fontSize: 14.5, textDecoration: "none", boxShadow: "0 4px 0 #7A5E22", whiteSpace: "nowrap" }}>{tx("무료로 시작하기 {0}", <ArrowRight size={16} />)}</a>
            </div>
          </section>
        </Reveal>

        <div className="flex items-center justify-center" style={{ marginTop: 40 }}>
          <DecoBoard {...DECO_E} size={124} tilt={0} />
        </div>
        <FooterMark />
      </div>
    </div>
  );
}

// ============================================================ 버전 기록 페이지 ============================================================
// (v0.1.2 기능) 접속 시 뜨는 공지 모달은 화면이 좁아 항목을 짧게 요약해서만 보여준다 — 여기서는
// 같은 내용을 카테고리(기능/UI/UX/성능/버그 수정/보안)로 나누고 조금 더 풀어서 설명한다. 공지
// 모달의 CHANGELOG 배열(App.jsx)과 이 배열은 서로 다른 목적(모달=한 줄 요약, 이 페이지=상세 기록)을
// 가지므로 의도적으로 분리해 두었다 — 새 버전을 낼 때는 두 곳 모두에 항목을 추가해야 한다.
const CAT = {
  feature: { label: t("기능"), Icon: Sparkles, color: "#8FB55E" },
  ui: { label: "UI", Icon: Palette, color: "#6FA8DC" },
  ux: { label: "UX", Icon: MousePointer, color: "#B98CFF" },
  perf: { label: t("성능"), Icon: Zap, color: T.brassHi },
  fix: { label: t("버그 수정"), Icon: Wrench, color: "#E0995F" },
  security: { label: t("보안"), Icon: Shield, color: "#D9736A" },
};
const VERSION_HISTORY = [
  {
    version: "0.9.7", date: "2027.01.02",
    summary: t("상대 차례에도 데크메이트의 다음 수를 준비하고, 앱 안에서 의견을 보내고, 연결이 끊겨도 기록을 이어 갑니다."),
    highlight: { kind: "icon", Icon: Swords, color: T.brassHi, label: t("상대 차례에 미리 올려놓는 데크메이트 카드.") },
    sections: [
      { cat: "feature", items: [
        t("설정 맨 아래의 문의하기에서 버그와 제안을 바로 보낼 수 있습니다. 답장이 오면 알림으로 알려 드립니다."),
        t("데크메이트에서 상대 차례에도 카드를 미리 올려놓을 수 있습니다. 상대가 둔 뒤에도 카드는 그대로 남습니다."),
        t("데크메이트의 공격 카드는 늘 1장, 결합 카드는 늘 3장입니다. 조커는 절반쯤 덜 나옵니다."),
      ] },
      { cat: "ui", items: [
        t("카드가 둘 수 있는 수가 되면 데크메이트 보드에서 그 수가 미리 움직입니다. 보드에 좌표도 나옵니다."),
      ] },
      { cat: "ux", items: [
        t("데크메이트에서 교체하는 동안 올려 둔 카드가 그대로 남습니다."),
      ] },
      { cat: "fix", items: [
        t("연결 없이 앱을 켜도 로그인이 유지됩니다. 그동안의 기록은 다시 연결되면 계정에 합쳐집니다."),
        t("연결이 끊긴 동안 푼 퍼즐의 XP와 레이팅, 레슨 보상이 사라지던 문제를 고쳤습니다."),
      ] },
      { cat: "security", items: [
        t("소셜 로그인만 하고 가입을 마치지 않은 계정의 이메일은 마지막 로그인에서 30일이 지나면 지웁니다."),
      ] },
    ],
  },
  {
    version: "0.9.6", date: "2027.01.02",
    summary: t("게임 리뷰의 그래프가 멈추지 않고 이어지고, 크게 이기던 대국을 내준 수를 블런더로 짚어 줍니다."),
    highlight: { kind: "icon", Icon: Zap, color: T.brassHi, label: t("처음부터 끝까지 이어서 그려지는 리뷰 그래프.") },
    sections: [
      { cat: "feature", items: [
        t("크게 이기던 대국을 한 수로 놓치면 블런더로 표시합니다. 예전에는 실수로 나오던 수이고, 저장된 리뷰에도 적용됩니다."),
        t("데크메이트의 공격 카드는 3턴에 한 번만 쓸 수 있습니다. 다시 쓸 때까지 남은 턴이 카드에 숫자로 나옵니다."),
      ] },
      { cat: "ui", items: [
        t("수 등급을 계산하는 동안 회색 십각형 배지가 나옵니다."),
      ] },
      { cat: "fix", items: [
        t("일반 리뷰를 기다리는 동안 그래프가 중간에 멈추지 않습니다. 평가치와 두 사람의 정확도가 끝까지 이어서 그려집니다."),
        t("도감에서 이름이 비슷한 다른 선수가 한 사람으로 합쳐지던 문제를 고쳤습니다. 마스터를 누르면 그 선수의 페이지가 열립니다."),
        t("핀에 걸린 기물 때문에 기보에 필요 없는 출발 칸이 붙던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.9.5", date: "2027.01.02",
    summary: t("프리무브로 대국이 빨라지고, 수 등급과 기본 기물이 새 모습이 됐습니다. 무승부 판정도 체스 규칙과 똑같이 맞췄습니다."),
    highlight: { kind: "icon", Icon: Swords, color: T.brassHi, label: t("상대 차례에 미리 쌓아 두는 프리무브.") },
    sections: [
      { cat: "feature", items: [
        t("대국 중 상대 차례에 다음 수를 미리 둘 수 있습니다(프리무브). 여러 수를 쌓아 두면 내 차례마다 하나씩 둡니다."),
        t("까다로운 수(!?) 등급이 생겼습니다. 최선은 아니어도 전술이나 함정으로 상대를 시험하는 수에 붙습니다."),
        t("수 설명과 소셜 게시물을 신고하거나 글쓴이를 차단할 수 있습니다. 차단한 사람의 글은 보이지 않고 랜덤 매칭에서도 만나지 않습니다."),
      ] },
      { cat: "ui", items: [
        t("수 등급 배지 11종을 면으로 나눈 십각형으로 새로 그렸습니다."),
        t("기본 기물을 새로 디자인했습니다. 예전 기본 기물은 OpenChess 기념 스킨이 되어 정식 출시 전에 가입한 분께 드립니다."),
        t("앱을 켤 때 나오는 화면의 바탕색과 그림을 앱 아이콘과 같게 맞췄습니다."),
      ] },
      { cat: "ux", items: [
        t("검색, 채팅, 친구, 프로필 페이지의 오른쪽 위에 돌아가기 버튼을 넣었습니다. 여러 페이지를 옮겨 다녀도 처음 있던 화면으로 한 번에 돌아갑니다."),
        t("게임 리뷰의 최선의 수 보기가 지금 보드에 있는 포지션에서 둘 수를 보여 줍니다. 다음 버튼도 길게 만들었습니다."),
        t("보드 편집에서 킹이 없거나 체크가 잘못된 포지션은 저장되지 않고, 이유를 알려 줍니다."),
      ] },
      { cat: "perf", items: [
        t("빠른 리뷰가 빨라졌습니다. 답이 굳은 포지션은 끝까지 기다리지 않고 넘어갑니다."),
      ] },
      { cat: "fix", items: [
        t("기물이 부족해 아무도 이길 수 없는 대국이 무승부로 끝나지 않던 문제를 고쳤습니다. 50수 규칙과 같은 포지션 반복도 정확히 셉니다."),
        t("상대에게 킹만 남았는데 시간 초과로 지던 문제를 고쳤습니다. 이제 무승부가 됩니다."),
        t("실시간 미니게임에서 2분 넘게 자리를 비우면 자동으로 패배합니다. 레이팅 대국을 일부러 중단시켜 점수를 지키던 길도 막았습니다."),
        t("승격할 기물을 고르지 않고 다른 수를 두면, 상대 차례에 내 수가 한 번 더 두어지던 문제를 고쳤습니다."),
      ] },
      { cat: "security", items: [
        t("다른 사람의 아이디로 보이게 꾸밀 수 있던 문제를 막았습니다."),
      ] },
    ],
  },
  {
    version: "0.9.4", date: "2026.12.31",
    summary: t("링크마다 다른 미리보기 카드를 만들고, 연결이 끊긴 동안의 기록과 대국 수를 지킵니다."),
    highlight: { kind: "icon", Icon: Share2, color: T.brassHi, label: t("선수마다 따로 그린 링크 미리보기 카드.") },
    sections: [
      { cat: "ui", items: [
        t("링크를 보내면 주소마다 다른 미리보기 카드가 뜹니다. 보낸 사람이 쓰는 언어에 맞춰 일곱 언어로 나옵니다."),
        t("마스터 363명의 페이지는 선수마다 카드가 따로 있습니다. 대국의 한 장면과 최고 레이팅을 담았습니다."),
        t("휴대폰에서 글자를 입력하는 동안 하단 탭을 숨겨 자리를 넓혔습니다."),
        t("옆으로 밀어서 이동하는 안내를 버튼과 제목을 가리지 않는 자리로 옮겼습니다."),
      ] },
      { cat: "perf", items: [
        t("글꼴을 다 받을 때까지 기다리지 않고 첫 화면을 바로 보여 줍니다."),
      ] },
      { cat: "fix", items: [
        t("연결이 끊긴 동안 바뀐 기록을 기기에 남겨 두었다가, 다시 연결되면 계정에 저장합니다. 여러 기기의 기록도 합쳐서 저장합니다."),
        t("실시간 대국에서 연결이 끊긴 순간 둔 수가 사라지던 문제를 고쳤습니다. 다시 연결되면 그 수를 보냅니다."),
        t("연결이 끊긴 채 새 화면을 열면 앱 대신 오류 화면이 뜨던 문제를 고쳤습니다. 다시 연결되면 이어서 열립니다."),
        t("유수포프, 코르치노이, 브루손의 마스터 페이지가 둘로 나뉘어 있던 문제를 고쳤습니다. 전적도 하나로 합쳤습니다."),
        t("일부 마스터의 이름이 다른 사람 이름이나 잘린 이름으로 나오던 문제를 고쳤습니다."),
        t("블라인드 대국의 기권, 무승부, 체크메이트 안내가 다른 언어에서도 한국어로 나오던 문제를 고쳤습니다."),
        t("로그인하면 chess.com 아이디를 바꾼 날짜가 지워지던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.9.3", date: "2026.12.27",
    summary: t("앱 아이콘을 새로 디자인하고, Google Play에 올릴 소개 글과 그림을 여섯 언어로 준비했습니다."),
    highlight: { kind: "icon", Icon: Palette, color: T.brassHi, label: t("크림색 바탕에 담은 새 나이트 아이콘.") },
    sections: [
      { cat: "ui", items: [
        t("앱 아이콘을 새로 디자인했습니다. 크림색 바탕에 면으로 나눈 나이트를 담았습니다."),
        t("Android와 iOS 앱, 휴대폰 홈 화면에 추가한 웹사이트가 모두 같은 아이콘을 씁니다."),
      ] },
      { cat: "feature", items: [
        t("Google Play 공개를 준비하고 있습니다. 한국어, 영어, 일본어, 중국어, 스페인어, 힌디어로 소개 글과 화면 사진을 만들었습니다."),
      ] },
    ],
  },
  {
    version: "0.9.2", date: "2026.12.27",
    summary: t("이미지 스캔이 기기 안에서 바로 읽고, 가입 동의와 개인정보 안내, 오픈소스 표기를 정식으로 갖췄습니다."),
    highlight: { kind: "icon", Icon: ScanLine, color: T.brassHi, label: t("사진을 보내지 않고 기기 안에서 읽는 이미지 스캔.") },
    sections: [
      { cat: "feature", items: [
        t("이미지 스캔을 새로 만들었습니다. 캡처한 이미지를 서버로 보내지 않고 기기 안에서 바로 읽습니다."),
        t("OpenChess와 다른 체스 사이트의 보드 캡처를 읽습니다. 확실하지 않은 칸은 표시해 주고, 눌러서 바로 고칠 수 있습니다."),
        t("가입할 때 이용약관과 개인정보처리방침에 동의하는 단계가 생겼습니다. 이미 가입한 분에게는 동의 창이 한 번 나옵니다."),
        t("사용한 오픈소스와 라이선스를 볼 수 있는 화면이 생겼습니다."),
      ] },
      { cat: "perf", items: [
        t("데크메이트 실시간 대전에서 카드 교체가 빨라졌습니다. 여러 장을 연달아 눌러도 한 번에 모아 처리합니다."),
      ] },
      { cat: "security", items: [
        t("개인정보처리방침에 저장하는 정보와 보관 위치, 이용하는 외부 서비스를 더 자세히 적었습니다."),
        t("실물 체스판 사진과 기보 용지 스캔, 다른 언어로 쓴 글의 자동 번역은 외부 AI 서비스의 이용 조건 때문에 중단했습니다."),
      ] },
      { cat: "fix", items: [
        t("이미지 스캔으로 만든 포지션에서 킹이나 룩이 처음 자리에 없어도 캐슬링할 수 있던 문제를 고쳤습니다."),
        t("소셜 계정으로 처음 가입할 때 출석 창과 공지가 아이디 설정 창을 덮던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.9.1", date: "2026.12.26",
    summary: t("채팅을 새로 다듬고, 마스터 도감이 스스로 최신 기록을 받아 옵니다. 데크메이트의 교체 규칙도 바뀌었습니다."),
    highlight: { kind: "icon", Icon: MessageCircle, color: T.brassHi, label: t("친구가 지금 무엇을 하는지 보이는 채팅방.") },
    sections: [
      { cat: "feature", items: [
        t("채팅 목록에서 이름으로 대화를 찾고 새 대화를 바로 시작할 수 있습니다. 새 메시지는 목록에 바로 나타납니다."),
        t("친구가 지금 무엇을 하는지 채팅방에 보입니다. 퍼즐 푸는 중, 데크메이트 하는 중처럼 나오고, 하는 일이 없으면 온라인으로 표시됩니다."),
        t("마스터 도감의 랭킹과 국제대회 기록이 하루 두 번 자동으로 갱신됩니다."),
        t("퍼즐, 유산, 대국 화면에서 친구에게 바로 보낼 수 있습니다. 일일 퍼즐에는 푼 사람 수와 푼 친구가 보입니다."),
        t("친구에게 공유한 퍼즐을 친구가 풀면 두 사람 모두 추가 XP를 받습니다."),
        t("데크메이트의 교체 기회가 한 턴에 3번으로 바뀌었습니다. 기회마다 카드를 5장까지 바꿀 수 있습니다."),
      ] },
      { cat: "ui", items: [
        t("채팅방에 날짜와 시각, 읽음 표시를 넣고 이어서 보낸 메시지를 한 묶음으로 보여 줍니다."),
        t("이모티콘 창을 버튼에 붙는 작은 말풍선으로 바꿨습니다."),
      ] },
      { cat: "fix", items: [
        t("데크메이트에서 폰이 잡는 수를 출발 열 카드 없이 둘 수 있던 문제를 고쳤습니다. exd5는 e, d, 5 카드로 둡니다."),
        t("채팅에서 한글을 조합하는 중에 Enter를 누르면 메시지가 먼저 보내지던 문제를 고쳤습니다."),
        t("탁월한 수의 빨간 화살표가 폰에도 그려지던 문제를 고쳤습니다."),
        t("티어가 바뀔 때 티어 이름과 레이팅이 사각형으로 보이던 문제를 고쳤습니다."),
        t("잘못 저장된 별명 때문에 채팅과 검색 화면이 멈추던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.9.0", date: "2026.12.26",
    summary: t("데크메이트에 시간 역행을 비롯한 새 카드가 생기고, 메인 퍼즐이 2,304문제로 늘었습니다."),
    highlight: { kind: "icon", Icon: History, color: T.brassHi, label: t("상대의 수를 되돌리는 시간 역행 카드.") },
    sections: [
      { cat: "feature", items: [
        t("데크메이트의 손패 구성을 새로 정했습니다. 기물, 열, 행 카드가 3장씩이고 공격 카드도 늘 3장 있습니다."),
        t("데크메이트에 구분, 조커, 잠금, 시간 역행 카드가 생겼습니다. 시간 역행은 상대가 방금 둔 수를 되돌립니다."),
        t("데크메이트를 두는 동안 Stockfish가 좋은 수를 계산하고, 그 수에 필요한 카드가 더 잘 나옵니다. 교체는 한 턴에 5장입니다."),
        t("메인 퍼즐이 150문제에서 2,304문제로 늘었습니다. 지금까지 푼 기록은 그대로입니다."),
        t("오프닝 도감에서 전적을 누르면 그 오프닝으로 둔 최근 대국이 카드로 열립니다."),
        t("안드로이드와 iOS 앱을 준비하고 있습니다. 일일 퍼즐, 채팅, 친구 요청, 대국 신청 알림과 진동이 들어갈 예정입니다."),
      ] },
      { cat: "ui", items: [
        t("퍼즐, 유산, 대국 화면을 같은 모양으로 맞췄습니다. 넓은 화면은 좌우 두 열, 휴대폰은 옆으로 넘기는 두 페이지입니다."),
        t("데스크톱 소셜 피드를 신문처럼 엇갈린 두 열로 배치했습니다."),
        t("퍼즐 보드를 키웠고, 실수 기록과 추가 학습의 모든 문제에 보드가 보입니다."),
      ] },
      { cat: "ux", items: [
        t("데크메이트가 끝나면 일반 대국처럼 결과 카드가 뜨고 리뷰로 이어집니다."),
        t("추가 학습에는 그 레슨까지 배운 내용으로 풀 수 있는 문제만 나옵니다. 문제를 풀고 닫으면 보던 자리로 돌아옵니다."),
        t("레슨에서 같은 문제를 다시 풀던 단계를 없애고 새 내용을 넣었습니다."),
      ] },
      { cat: "fix", items: [
        t("데크메이트에서 같은 포지션이 세 번 나와도 무승부가 되지 않던 문제를 고쳤습니다."),
        t("엔진이 계산하는 동안 채팅과 친구 창이 가끔 열리지 않던 문제를 고쳤습니다."),
        t("소셜 피드에서 관심 없음을 눌렀을 때 되돌리기가 보이지 않던 문제를 고쳤습니다."),
        t("흑 차례로 시작하는 퍼즐의 수 번호가 어긋나던 문제를 고쳤습니다."),
      ] },
      { cat: "security", items: [
        t("비밀번호 재설정 창이 어느 계정인지 먼저 보여 줍니다."),
        t("잘못된 데이터 때문에 일일 퍼즐 화면이 깨질 수 있던 문제를 막았습니다."),
      ] },
    ],
  },
  {
    version: "0.8.9", date: "2026.12.25",
    summary: t("데크메이트가 카드를 끌어 놓는 게임으로 바뀌고, 유산에 코치 해설이 붙었으며, 빠른 리뷰가 빨라졌습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("카드를 끌어 두는 데크메이트, 한 차례 30초.") },
    sections: [
      { cat: "feature", items: [
        t("데크메이트에서 카드를 끌어 카드 칸이나 체스판에 놓아 낼 수 있습니다. 한 차례는 30초입니다."),
        t("데크메이트에 승진 카드와 캐슬링 카드가 생겼습니다. 둘 수 있을 때 손패에 자동으로 들어옵니다."),
        t("한 기기에서 둘이 번갈아 두는 데크메이트가 생겼습니다. 메이트 러시는 없어졌습니다."),
        t("데크메이트에서 지금 손패로 둘 수 있는 수를 볼 수 있습니다."),
        t("유산을 재생하면 코치가 그 수를 해설합니다. 백의 수는 MILKU가, 흑의 수는 KOKOA가 맡습니다."),
        t("최근 대국 블록에 실수와 블런더 개수도 함께 표시합니다."),
      ] },
      { cat: "ui", items: [
        t("데크메이트 화면을 게임 테이블처럼 새로 꾸미고, 손패를 두 단 받침대에 올렸습니다."),
        t("유산과 대국 재생 화면의 장식을 걷어 내고 보드가 잘 보이게 했습니다."),
        t("승격할 기물을 고르는 창을 보드 크기에 맞춘 2x2 배열로 바꿨습니다."),
        t("미니게임 버튼 아래쪽에 크림색 바탕을 깔아 글자가 또렷하게 보입니다."),
        t("학습 탭의 레슨 영역과 추가 학습 블록을 더 길게 늘렸습니다."),
      ] },
      { cat: "ux", items: [
        t("이미 분석한 대국도 짧은 분석 애니메이션을 거쳐 리뷰로 들어갑니다."),
        t("성장 요약 그래프의 마커가 마우스를 바로 따라옵니다."),
        t("소셜 탭의 전술 퍼즐을 없앴습니다."),
      ] },
      { cat: "perf", items: [
        t("빠른 리뷰가 더 빨리 끝납니다. 분석 깊이는 그대로입니다."),
        t("데크메이트 봇이 수를 고를 때 화면이 잠깐 멈추던 문제를 줄였습니다."),
      ] },
      { cat: "fix", items: [
        t("핀에 걸린 기물이 있는 대국에서 리뷰의 정확도와 수 등급이 틀리던 문제를 고쳤습니다. 해당 대국은 다시 분석합니다."),
        t("데크메이트에서 금지 카드와 다른 카드를 함께 고르면 화면이 멈추던 문제를 고쳤습니다."),
        t("학습 탭의 성장 분석 보기가 다른 화면을 열던 문제를 고쳤습니다."),
        t("리뷰 코치의 체크메이트 안내가 반말로 나오던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.8.8", date: "2026.12.23",
    summary: t("여섯 탭을 모두 다시 다듬고, 업적과 스킨 도감을 회로 모식도로, 유산 재생 화면을 금색 액자로 새로 디자인했습니다."),
    highlight: { kind: "icon", Icon: Library, color: T.brassHi, label: t("도감 네 곳이 하나의 회로로 이어졌습니다.") },
    sections: [
      { cat: "feature", items: [
        t("채팅, 친구, 검색, 프로필을 작은 창에서 새 창으로 뺄 수 있습니다. 새 창은 데스크톱에 맞춘 넓은 화면으로 열립니다."),
        t("한 탭에서 로그인하거나 로그아웃하면 같은 브라우저의 다른 탭에도 바로 반영되고, 진행 상황도 탭끼리 맞춰집니다."),
        t("업적과 스킨 도감이 오프닝, 마스터와 같은 회로 모식도로 바뀌었습니다. 분석 탭에 다녀와도 보던 자리가 그대로 남습니다."),
        t("추가 학습의 모든 퍼즐에 고유번호가 생겼습니다. 실수 복습은 문제를 푼 뒤에 답을 보여 줍니다."),
        t("지난 업데이트를 모아 보는 개발자 기록 페이지가 생겼습니다. 설정 탭 개발진 블록에서 열 수 있습니다."),
      ] },
      { cat: "ui", items: [
        t("유산 재생 화면을 새로 디자인했습니다. 금색 액자 안에서 그 수에 시선이 모이고, 기물이 도착하면 등급 색의 보석 조각이 퍼집니다."),
        t("플레이 탭 미니게임 버튼의 장면과 일일 퀘스트, 보상 길을 새로 그렸습니다."),
        t("데스크톱 소셜 탭은 게시물을 한 줄에 두 개씩 보여 주고, 랭킹을 미니게임과 퍼즐로 묶었습니다."),
        t("보드 편집 도구를 아이콘 버튼으로 통일하고, 기물 상자를 키워 보드 아래로 옮겼습니다."),
        t("계정 센터의 네 묶음을 같은 상자에 담고, 복사 버튼을 정사각형 아이콘 버튼으로 통일했습니다."),
      ] },
      { cat: "ux", items: [
        t("휴대폰 대국 요약에서 수 아이콘과 숫자를 프로필 이미지에 맞춰 정렬하고, 리뷰의 이미지 카드와 하이라이트 카드 공유를 없앴습니다."),
      ] },
      { cat: "fix", items: [
        t("접속할 때 서버가 잠깐 불안정하면 로그아웃되던 문제를 고쳤습니다."),
        t("탭을 여러 개 열어 두거나 다시 로그인하면 예전 정보가 최신 진행을 덮어쓰던 문제를 고쳤습니다."),
        t("기보에서 수를 눌러도 이동하지 않고, 끌어서 넘기면 뚝뚝 끊기던 문제를 고쳤습니다."),
        t("로그인하지 않으면 플레이 탭 사용자 퍼즐 목록이 비어 보이던 문제를 고쳤습니다."),
        t("카카오톡 같은 앱 안의 브라우저에서 MID 복사 버튼이 반응하지 않던 문제를 고쳤습니다."),
        t("좁은 휴대폰 화면에서 일반 대국의 시간 버튼이 카드 밖으로 넘치던 문제를 고쳤습니다."),
        t("일본어와 중국어에서 플레이 버튼의 설명이 보드에 겹치던 문제를 고쳤습니다."),
        t("영어, 스페인어, 힌디어, 우즈베크어에서 도감 탭의 이름이 오프닝으로 나오던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.8.7", date: "2026.12.22",
    summary: t("데크메이트 실시간 대전과 게임 단계, 금지 카드가 생기고, 퍼즐은 이유 있는 수만 묻도록 새로워졌습니다."),
    highlight: { kind: "icon", Icon: Puzzle, color: T.brassHi, label: t("이유 있는 수만 묻는 퍼즐, 사람과 겨루는 데크메이트.") },
    sections: [
      { cat: "feature", items: [
        t("데크메이트 실시간 대전이 열렸습니다. 랜덤 매칭과 친구 도전으로 사람과 겨루고, 결과는 레이팅과 랭킹에 반영됩니다."),
        t("데크메이트에 게임 단계가 생겼습니다. 오프닝에는 이론 카드로 많이 두는 수를 바로 두고, 미들게임부터 x, + 카드와 상대의 다음 수 글자를 막는 금지 카드가 나옵니다."),
        t("데크메이트 카드가 포지션에 맞춰 나옵니다. 움직일 수 없는 기물 카드는 나오지 않고, 교체하면 괜찮은 수를 만들 카드가 잘 나오며, 엔드게임에는 승진 카드와 킹 카드가 잘 나옵니다."),
        t("데크메이트에서 차례를 넘기는 일이 없어졌습니다. 차례마다 교체를 3번까지 할 수 있고, 카드를 다 모아도 둘 수 있는 수가 없으면 무승부, 체크 중이면 패배입니다."),
        t("퍼즐이 새로워졌습니다. 꼭 그 수여야 하는 이유가 있는 수만 문제로 내고, 나머지 수는 자동으로 두며, 정답을 맞히면 왜 그 수인지 알려 줍니다."),
        t("전술 퍼즐 3만 문제가 들어왔습니다. 소셜 탭에서 풀 수 있고, 라인 퍼즐에서 같은 오프닝의 전술 퍼즐로 이어집니다."),
        t("퍼즐 만들기에서 라인을 자유롭게 고칠 수 있습니다. 수와 갈래를 넣고 빼며, 수마다 문제로 낼지 정하고 설명을 붙일 수 있습니다."),
      ] },
      { cat: "ui", items: [
        t("데크메이트 카드를 놓는 칸이 카드 모양 빈칸으로 바뀌고, 덱에서 카드가 날아오는 연출과 효과음, 손패 정렬 버튼이 생겼습니다."),
      ] },
      { cat: "security", items: [
        t("퍼즐 레이팅을 서버에서 계산합니다. 같은 퍼즐을 반복해 풀거나 값을 바꿔 레이팅을 올리는 일을 막았습니다."),
        t("레이팅 대국을 혼자 무승부로 끝내 레이팅을 지키는 문제를 막았습니다."),
      ] },
      { cat: "fix", items: [
        t("좁은 휴대폰 화면에서 데크메이트 손패가 화면 밖으로 넘치던 문제를 고쳤습니다."),
        t("FEN 포지션 퍼즐의 라인을 고칠 때 맞는 수가 불법 수로 거부되던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.8.6", date: "2026.12.20",
    summary: t("카드 체스 데크메이트가 열리고, 소셜 게시물과 채팅 카드가 금색 디자인으로 통일됐습니다."),
    highlight: { kind: "icon", Icon: Gem, color: T.brassHi, label: t("카드 한 장이 한 수, 데크메이트.") },
    sections: [
      { cat: "feature", items: [
        t("카드로 기보를 만들어 두는 카드 체스 데크메이트가 열렸습니다. 봇 대전 3단계와 2분 동안 한 수 메이트를 만드는 메이트 러시를 즐길 수 있습니다."),
      ] },
      { cat: "ui", items: [
        t("소셜 탭 퍼즐, 유산, 대국 게시물이 금색을 쓴 같은 배경으로 바뀌었습니다. 키워드는 왼쪽 아래, 게시 날짜는 오른쪽 아래에 표시합니다."),
        t("소셜 탭 맨 위에 일일 퍼즐이 오고, 새 게시물은 검색창 옆 원형 + 버튼으로, 필터는 게시물 종류 줄 오른쪽으로 옮겼습니다."),
        t("채팅에 공유한 퍼즐, 유산, 리뷰, 퀴즈, 투표, 대국 신청 카드를 소셜 게시물과 같은 디자인으로 맞췄습니다."),
        t("플레이 탭 일반 대국 버튼은 대국이 끝나면 이긴 쪽 자리에 왕관을 보여 주고, 버튼 글자를 가운데로 옮겼습니다."),
      ] },
      { cat: "ux", items: [
        t("집중 분석 밖에서 대국 보기로 불러온 대국은 첫 수부터 보드에 놓입니다."),
        t("집중 분석 커뮤니티 웹 검색은 기사만 보여 주고, 성장 분석 애니메이션 화면을 정리했습니다."),
      ] },
      { cat: "perf", items: [
        t("분석 탭에서 수를 둘 때 생기던 렉을 줄였습니다."),
      ] },
      { cat: "fix", items: [
        t("성장 분석 퍼포먼스 레이팅이 지나치게 높게 나오던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.8.5", date: "2026.12.19",
    summary: t("업적을 달성하면 코인을 받고, 일일 퍼즐과 플레이 탭, 도감이 새로워졌습니다."),
    highlight: { kind: "icon", Icon: Trophy, color: T.brassHi, label: t("업적 단계마다 OC 나이트 코인.") },
    sections: [
      { cat: "feature", items: [
        t("업적을 달성하면 OC 나이트 코인을 받습니다. 새로 달성한 업적이 있으면 도감 탭 업적 버튼에 빨간 점이 뜹니다."),
        t("일일 퍼즐을 새로 시작합니다. 이제 퍼즐 하나에서 라인 하나만 골라 전용 화면에서 풉니다."),
        t("메인 퍼즐 경로에서도 친구가 지금 푸는 단계에 친구 프로필이 표시됩니다."),
        t("성장 분석의 실수 블록이 화면 가운데에 오면 보드에서 실수를 재생하고, 대신 둘 수 있는 수를 누르면 그 수를 두며 이유를 알려 줍니다."),
        t("새로 접속하면 분석 탭 보드를 비우고, 6시간 안에 보던 기보가 있으면 불러오기를 제안합니다."),
      ] },
      { cat: "ui", items: [
        t("플레이 탭 버튼을 새로 디자인했습니다. 퍼즐 버튼은 여러 퍼즐의 해결 수순을 재생하고, 미니게임 버튼은 체스보드 전체를 보여 줍니다."),
        t("퍼즐 허브의 메인 퍼즐 경로를 레슨과 같은 디자인으로 바꾸고, 사용자 퍼즐은 소셜 탭과 같은 검색과 필터를 씁니다."),
        t("친구 프로필은 알약 하나에 사진을 3장까지 모아 보여 주고, 더 많으면 +N으로 표시합니다."),
        t("오프닝, 마스터 도감 시작 화면이 칩을 가까이 비추고 갈래 방향 화살표를 보여 줍니다. 블록을 누르면 금색 점선으로 경로를 보여 줍니다."),
        t("설정 탭에 소셜 블록이 생겨 친구 프로필 표시와 차단 목록을 한곳에서 관리합니다."),
        t("성장 분석 실수 블록 보드에 실수, 최선 같은 수 등급 아이콘이 나오고, 마스터 스타일 그래프 색을 사이트 색으로 맞췄습니다."),
      ] },
      { cat: "ux", items: [
        t("업적 목록에 빠른 이동 막대, 달성한 업적으로 이동 버튼, 달성한 업적만 보기가 생겼습니다."),
        t("다른 언어 자동 번역은 내가 쓴 소개글과 메모에는 적용하지 않습니다."),
        t("다른 앱이나 탭으로 가면 배경음악이 멈추고, 헤더 연속 출석을 누르면 출석 애니메이션을 다시 볼 수 있습니다."),
        t("통계가 없는 수에는 통계 문구를 숨기고, SPACE 키워드는 엔드게임에서 붙지 않습니다."),
      ] },
      { cat: "fix", items: [
        t("FEN으로 만든 퍼즐이 일일 퍼즐로 뽑히면 열리지 않던 문제를 고쳤습니다."),
        t("일일 퍼즐 복사본이 공개 퍼즐 목록에 섞이던 문제를 고쳤습니다."),
        t("성장 분석에서 대신 둘 수 있는 수의 이유가 틀리게 나오던 문제를 고쳤습니다."),
        t("휴대폰 설정 탭에서 리뷰 속도 글자가 칸 밖으로 넘치던 문제를 고쳤습니다."),
      ] },
      { cat: "security", items: [
        t("업적 보상 코인을 부정하게 받을 수 없도록 서버 확인을 강화했습니다."),
      ] },
    ],
  },
  {
    version: "0.8.4", date: "2026.12.14",
    summary: t("매일 출석하면 OC 나이트 코인을 받고, 분석 탭 성장 분석과 플레이 탭 배치가 새로워졌습니다."),
    highlight: { kind: "icon", Icon: Flame, color: T.brassHi, label: t("7일 출석마다 OC 나이트 코인 100개.") },
    sections: [
      { cat: "feature", items: [
        t("하루 첫 접속 때 연속 출석 애니메이션이 나옵니다. 출석 계단을 7일 오르면 OC 나이트 코인 100개를 받습니다."),
        t("분석 탭 수 블록에 RELOCATE 키워드가 생겼습니다. 오프닝이 지난 포지션에서 잡기, 체크, 위협 없이 기물을 옮긴 수에 붙습니다."),
        t("퍼포먼스 레이팅을 리뷰하지 않아도 자동으로 계산하고, 분석한 대국이 늘 때마다 갱신합니다."),
      ] },
      { cat: "perf", items: [
        t("휴대폰 분석 탭에서 수를 둘수록 느려지던 렉을 줄였습니다."),
      ] },
      { cat: "ui", items: [
        t("플레이 탭 블록 배치를 새로 정리했습니다. 일반 대국, 퍼즐, 데크메이트가 같은 크기로 놓이고 두 열이 화면 가운데에 맞춰집니다."),
        t("일반 대국 블록에 재생 중인 마스터 대국의 대국자와 레이팅이 나옵니다."),
        t("분석 탭 성장 분석을 더 읽기 쉽게 다시 디자인했습니다. 정확도 그래프는 최근 대국이 오른쪽에 오고 마커로 대국을 고를 수 있습니다."),
        t("성장 분석의 주요 실수는 기물이 움직인 칸 주변만 확대해 보여 줍니다."),
      ] },
      { cat: "ux", items: [
        t("헤더 출석 불꽃이 살아 움직이고, 최근 대국 알림을 옆으로 밀면 남은 알림까지 한 번에 멈춥니다."),
        t("TEMPO LOSS 키워드는 오프닝 단계 포지션에만 붙습니다."),
        t("대국 기록에서 탁월한 수, 유일한 수 아이콘을 누르면 설명이 나오고, 레이팅 변동이 0이면 +0으로 표시합니다."),
      ] },
      { cat: "fix", items: [
        t("새로고침하면 분석 탭 보드 포지션이 사라지던 문제를 고쳤습니다."),
        t("수 블록의 퀘스트 배지에 마우스를 올리면 사라지던 문제를 고쳤습니다."),
        t("성장 분석의 최근 변화가 가장 오래된 대국으로 계산되던 문제를 고쳤습니다."),
        t("로그아웃해도 헤더 연속 출석 일수가 남아 있던 문제를 고쳤습니다."),
        t("휴대폰에서 성장 분석 일부 화면이 깨져 보이던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.8.3", date: "2026.12.12",
    summary: t("플레이 탭에 단계별 메인 퍼즐이 생기고, 우즈베크어를 지원합니다. 분석 탭은 더 빨라졌습니다."),
    highlight: { kind: "icon", Icon: Puzzle, color: T.brassHi, label: t("메인 퍼즐 150문제.") },
    sections: [
      { cat: "feature", items: [
        t("사이트 언어에 우즈베크어가 추가되어 모두 7개 언어를 지원합니다."),
        t("플레이 탭에 퍼즐 버튼이 생겼습니다. 단계가 오를수록 어려워지는 메인 퍼즐 150문제와 사용자가 만든 퍼즐을 풀 수 있습니다."),
        t("퍼즐 종류를 기물 희생하기와 게임 끝내기 두 가지로 정리했습니다."),
        t("도감 마스터에 2026 세계선수권 결과를 반영했습니다. 자보히르 신다로프가 19대 세계 챔피언입니다."),
      ] },
      { cat: "perf", items: [
        t("분석 탭에서 수를 빠르게 넘겨도 렉이 걸리지 않습니다."),
      ] },
      { cat: "ui", items: [
        t("분석 탭 성장 분석 페이지를 다른 페이지와 같은 디자인으로 바꿨습니다."),
        t("데크메이트 버튼을 처음 크기로 되돌리고, 매칭 화면 대기 표시를 크림색으로 바꿨습니다."),
      ] },
      { cat: "ux", items: [
        t("일일 퀘스트 내용이 한 줄로 보이고, 길면 옆으로 흘러갑니다."),
        t("분석 탭 수 블록의 퍼즐 생성 버튼을 없앴습니다."),
      ] },
      { cat: "fix", items: [
        t("다른 탭에 다녀오면 분석 탭 엔진이 멈추던 문제를 고쳤습니다."),
        t("퍼즐에서 정답보다 빠른 체크메이트를 두면 오답으로 처리되던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.8.2", date: "2026.12.05",
    summary: t("분석 탭에서 수를 둘 때 생기던 렉과 깜빡임을 크게 줄였습니다."),
    highlight: { kind: "icon", Icon: Zap, color: T.brassHi, label: t("수를 두면 보드가 먼저, 수 블록은 바로 뒤따라.") },
    sections: [
      { cat: "perf", items: [
        t("분석 탭에서 수를 둘 때 휴대폰에서 생기던 렉을 크게 줄였습니다. 보드가 먼저 움직이고 수 블록이 바로 뒤따릅니다."),
      ] },
      { cat: "ux", items: [
        t("오프닝 레슨 다음 레슨의 지난 레슨 요약에 진영 안내 대신 주요 수순이 나옵니다."),
      ] },
      { cat: "fix", items: [
        t("분석 탭에서 수를 둘 때마다 숫자와 화면이 깜빡이던 문제를 고쳤습니다."),
        t("수를 둔 직후 평가 막대와 수 등급이 잠깐 이전 포지션 값으로 보이던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.8.1", date: "2026.11.29",
    summary: t("학습 탭 레슨이 훨씬 길어지고 오프닝마다 하위 변화 레슨이 생겼습니다. 빠른 리뷰는 더 빨라지고, 코치 봇을 이기면 히든 칭호를 얻습니다."),
    highlight: { kind: "icon", Icon: BookOpen, color: T.brassHi, label: t("오프닝 하위 변화 레슨 68개.") },
    sections: [
      { cat: "feature", items: [
        t("학습 탭 오프닝 레파토리에 오프닝마다 하위 변화 레슨이 2개씩, 모두 68개 생겼습니다. 주요 레슨을 끝내면 열리고, 건너뛰어도 다음 레슨으로 넘어갑니다."),
        t("오프닝 레슨이 1.e4, 1...e5처럼 수 번호를 붙여 설명하고, 상대의 주요 응수를 맞히는 문제가 생겼습니다."),
        t("모든 레슨의 분량을 크게 늘렸습니다. 복습 문제가 많아지고 앞에서 배운 레슨의 문제도 섞여 나와, 레슨 진척도를 처음부터 다시 시작합니다."),
        t("KOKOA 봇을 이기면 히든 칭호 '깊은 숲의 안내인', MILKU 봇을 이기면 '체스의 정점'을 얻습니다."),
        t("성장 분석이 최근 5판을 분석한 뒤에도 최대 30판까지 이어서 분석합니다."),
        t("이기고 있던 대국을 3회 동형 반복으로 비기게 한 수는 부정확이나 실수로 평가하고, 높은 수준의 봇은 이기고 있을 때 반복을 피합니다."),
      ] },
      { cat: "ui", items: [
        t("미니게임 4종 아이콘과 플레이 탭 모드 소개 장면을 새로 디자인했습니다."),
        t("매칭 화면과 봇 선택 화면을 다시 디자인했습니다."),
        t("소셜 탭 랭킹을 종목 아이콘, 메달, 프로필 사진으로 다시 디자인했습니다."),
        t("학습 탭 1단계, 8단계, 12단계 배지를 새로 디자인했습니다."),
        t("화면 글자의 구분 기호를 쉼표와 쌍점으로 정리했습니다."),
      ] },
      { cat: "ux", items: [
        t("상단 헤더에 연속 출석 일수가 보이고, 누르면 소셜 탭으로 갑니다."),
        t("소셜 탭 랭킹을 아래로 내리면 끝없이 더 불러오고, 플레이 탭 모드의 랭킹 버튼은 소셜 탭의 그 종목 랭킹으로 바로 갑니다."),
        t("추가 학습 퍼즐에 레슨에서 이미 나온 포지션은 다시 나오지 않습니다."),
        t("집중 분석의 해설을 커뮤니티로 바꾸고, 웹 검색 결과를 20개까지 보여 줍니다."),
        t("소셜 탭 게시물 체스보드를 더 키우고 친구 퍼즐 현황 블록을 정리했습니다."),
      ] },
      { cat: "perf", items: [
        t("빠른 리뷰가 훨씬 빨라졌습니다. 휴대폰에서 분석 시간이 40% 가까이 줄었습니다."),
      ] },
      { cat: "fix", items: [
        t("분석 탭에서 수를 둘 때 보드가 깜빡이던 문제를 고쳤습니다."),
        t("휴대폰 성장 분석 자동 리뷰가 멈추거나, 화면을 끈 사이 '좋음'만 가득한 결과를 남기던 문제를 고쳤습니다."),
        t("집중 분석 전체 통계의 대국을 눌러도 기보를 불러오지 못하던 문제를 고쳤습니다."),
        t("분석 탭 수 블록의 퀘스트 배지를 눌러도 퀘스트 화면이 보이지 않던 문제를 고쳤습니다."),
        t("소셜 탭 랭킹에 [object Object]가 보이던 문제를 고쳤습니다."),
        t("휴대폰 플레이 탭 데크메이트 카드에서 글자가 겹치던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.8.0", date: "2026.11.27",
    summary: t("플레이 탭에 탈과 피셔의 기풍을 닮은 두 코치 봇이 생기고, 소셜 탭 리더보드가 한 블록으로 모였습니다. 분석 탭은 더 빠르고 가벼워졌습니다."),
    highlight: { kind: "icon", Icon: Crown, color: T.brassHi, label: t("탈의 기풍 KOKOA 2705, 피셔의 기풍 MILKU 2785.") },
    sections: [
      { cat: "feature", items: [
        t("플레이 탭에 미하일 탈의 기풍으로 두는 KOKOA 봇(2705)과 바비 피셔의 기풍으로 두는 MILKU 봇(2785)이 생겼습니다. 그랜드마스터 봇은 2700입니다."),
        t("소셜 탭 리더보드를 한 블록에서 옆으로 넘겨 일반 대국, 미니게임, 퍼즐 XP, 퍼즐 레이팅, 칭호 순위를 보고, 전체 순위와 친구 순위를 나눠 봅니다."),
        t("새 게시물에서 유산과 대국도 이미지로 스캔하고, OpenChess 대국과 chess.com 대국을 골라 불러옵니다. 대국을 고르면 대국자와 결과가 자동으로 채워집니다."),
        t("플레이 탭의 각 모드 화면이 /play/standard처럼 고유 주소를 가집니다."),
        t("분석 탭 수 키워드에 갬빗, 이른 퀸, 피앙케토, 중앙, 공간 등 포지션의 성격을 알려 주는 키워드 10종이 추가되었습니다."),
        t("소셜 탭에 하루 한 번 처음 들어오면 연속 출석 애니메이션이 나옵니다."),
      ] },
      { cat: "ui", items: [
        t("플레이 탭 모드 소개 박스를 모드마다 고유한 애니메이션 장면으로 다시 디자인했습니다."),
        t("데크메이트 블록에 카드가 Bxf7+ 기보가 되고 체스판 위에서 희생이 펼쳐지는 애니메이션이 생겼습니다."),
        t("봇 수준 버튼을 크림색, 갈색, 금색으로 다시 디자인하고, 높은 수준일수록 더 화려하게 꾸몄습니다."),
        t("분석 탭의 계산 중 안내를 코치와 미니 체스판 애니메이션이 있는 상자로 다시 디자인했습니다."),
        t("소셜 탭 게시물의 체스보드를 더 키우고, 유산 게시물의 별자리에 유산 색 전류가 흐르며, 대국 게시물 배경을 새로 디자인했습니다."),
        t("일일 퀘스트 완료 알림을 일일 퀘스트 블록과 같은 디자인으로 바꿨습니다."),
        t("학습 탭 레슨의 일부 체스 용어를 우리말로 바꿨습니다. 예를 들어 캔디데이트 무브는 후보 수, 익스체인지 새크리파이스는 교환 희생이 되었습니다."),
      ] },
      { cat: "ux", items: [
        t("소셜 탭 검색창을 일일 퍼즐 아래로 옮기고, 게시물 머리줄과 날짜 표기를 깔끔하게 정리했습니다."),
        t("휴대폰 플레이 탭에서 퀘스트 페이지의 높이를 플레이 페이지에 맞췄습니다."),
        t("빠른 리뷰가 Stockfish 18 Lite로 분석합니다."),
      ] },
      { cat: "perf", items: [
        t("휴대폰 분석 탭에서 수를 둘 때 생기던 렉을 크게 줄였습니다."),
        t("분석 탭 수 블록의 평가치와 통계가 훨씬 빨리 뜹니다."),
        t("사이트 이미지 용량을 크게 줄이고 한 번 받은 파일은 다시 받지 않게 해 화면이 더 빨리 뜹니다."),
      ] },
      { cat: "fix", items: [
        t("휴대폰 집중 분석에서 1.e4 같은 수에도 마스터 대국이 바로 뜹니다."),
        t("분석 탭 수 키워드에서 최선의 수에도 LOW-LEVEL이 붙던 문제를 고쳤습니다."),
        t("일일 퀘스트의 chess.com 글자가 다시 하늘색 링크가 되었습니다. 데스크톱은 웹사이트, 휴대폰은 앱으로 엽니다."),
        t("일일 퍼즐이 없거나 불러오지 못하면 계속 로딩 중으로 보이던 문제를 고쳤습니다."),
        t("리뷰 화면의 '1.e4 분석 중' 띄어쓰기를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.7.9", date: "2026.11.21",
    summary: t("학습 탭 레슨이 두 코치의 대화와 지난 레슨 복습으로 이어지고, 새 단계 '계산과 조합'과 모든 레슨의 추가 학습 퍼즐이 생겼습니다. 첫 화면도 더 빨라졌습니다."),
    highlight: { kind: "icon", Icon: GraduationCap, color: T.brassHi, label: t("두 코치가 대화로 가르치는 레슨 138개, 12단계.") },
    sections: [
      { cat: "feature", items: [
        t("학습 탭 레슨에서 보드 없는 설명은 MILKU와 KOKOA 두 코치가 말풍선을 주고받는 대화로 나옵니다."),
        t("레슨의 객관식 문제 앞에서 코치가 그 개념을 먼저 설명합니다."),
        t("모든 레슨이 지난 레슨 요약과 복습 문제, 이번 레슨과 이어지는 설명으로 시작합니다."),
        t("새 단계 '계산과 조합'이 생겼습니다. 2수 메이트, 조용한 수, 3수 메이트, 내주고 메이트, 메이트 위협 막기를 배웁니다."),
        t("레슨이 더 길어졌습니다. 복습 문제가 같은 포지션을 반복하지 않고 모양을 바꾼 새 포지션으로 나옵니다."),
        t("모든 레슨이 추가 학습 퍼즐을 가집니다. 레슨을 마치면 완료 화면에서 그 레슨의 테마 퍼즐을 바로 풉니다."),
        t("분석 탭 집중 분석의 커뮤니티 블록이 구글 검색 결과처럼 미리보기 이미지와 함께 10개까지 보여 줍니다."),
        t("집중 분석 댓글 블록을 유튜브 댓글창처럼 바꿨습니다."),
        t("집중 분석 전체 통계를 추천 대국과 최근 대국으로 나누고, 대국을 OpenChess 안에서 바로 보고 리뷰합니다."),
      ] },
      { cat: "ui", items: [
        t("체스 기물과 체스보드 아이콘을 새로 그리고, 레슨 아이콘과 도감 업적 아이콘을 다시 디자인했습니다."),
        t("도감의 마스터와 대회 카드를 핵심 정보가 한눈에 보이게 다시 디자인했습니다."),
        t("플레이 탭의 미니게임과 일반 대국 화면을 데스크톱에 맞는 2단 배치로 바꾸고 더 세련되게 다듬었습니다."),
        t("소셜 탭 게시물의 체스보드를 키우고, 퍼즐, 유산, 대국마다 다른 배경을 씁니다."),
        t("학습 탭의 체스 용어를 원문 발음으로 바꿨습니다. 예를 들어 질식 메이트는 스모더드 메이트가 되었습니다."),
      ] },
      { cat: "ux", items: [
        t("소셜 게시물의 만든 사람이나 날짜가 비어 있으면 openchesskr과 오늘 날짜로 표시합니다."),
      ] },
      { cat: "perf", items: [
        t("처음 접속할 때 받는 파일을 크게 줄여 첫 화면이 더 빨리 뜹니다."),
        t("번역 파일을 나눠 한국어가 아닌 언어에서도 첫 화면이 더 빨리 뜹니다."),
      ] },
      { cat: "security", items: [
        t("웹 검색 미리보기 서버의 보안을 강화했습니다."),
      ] },
      { cat: "fix", items: [
        t("학습 탭 추가 학습에서 스모더드 메이트 같은 드문 테마의 퍼즐이 나오지 않던 문제를 고쳤습니다."),
        t("도감 모식도를 25% 배율에서 움직이면 트리 일부가 깨져 보이던 문제를 고쳤습니다."),
        t("설정하지 않은 로그인 방법의 버튼이 보이던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.7.8", date: "2026.11.16",
    summary: t("학습 탭을 수 등급에 맞춘 11단계 레슨 트리로 다시 짜고 레슨을 133개로 늘렸습니다. 최근 본 레슨의 테마 퍼즐과 집중 분석의 전체 통계, 커뮤니티 블록이 생겼습니다."),
    highlight: { kind: "icon", Icon: GraduationCap, color: T.brassHi, label: t("레슨 133개, 수 등급에 맞춘 11단계 레슨 트리.") },
    sections: [
      { cat: "feature", items: [
        t("학습 탭의 레슨 트리를 수 등급의 의미에 맞춰 11단계로 다시 짰습니다. 규칙과 기초 이론에서 시작해 좋은 습관, 흔한 실수, 기본 전술, 전략, 정확한 엔드게임, 희생과 메이트 패턴을 거쳐 마지막에 오프닝 레파토리를 배웁니다."),
        t("레슨이 87개에서 133개로 늘었고 모든 레슨이 더 길어졌습니다. 확인 문제와 설명 없이 다시 푸는 복습이 붙었습니다."),
        t("학습 탭 추가 학습에서 최근에 본 레슨의 테마에 맞는 퍼즐을 바로 풉니다."),
        t("레슨 경로에서 친구들이 지금 배우는 레슨 옆에 친구의 프로필 사진이 표시됩니다."),
        t("분석 탭 집중 분석에 전체 통계가 생겼습니다. 최고 레이팅 대국과 최근 대국을 모아 보여 줍니다."),
        t("집중 분석 해설에 커뮤니티 블록이 생겼습니다. 그 수의 오프닝 이름으로 찾은 웹 문서와 YouTube 영상을 함께 보여 줍니다."),
        t("분석 탭의 탁월한 수, 실수, 블런더, 체크메이트 수순 블록에서 바로 퍼즐을 만듭니다."),
        t("플레이 퀘스트가 3장으로 늘었습니다. 앞 장을 모두 깨면 다음 장이 열립니다."),
        t("소셜 탭 오른쪽에 퍼즐 XP와 퍼즐 레이팅 리더보드, 친구들의 퍼즐 현황이 생겼습니다."),
        t("게시물 메뉴에서 남의 게시물을 신고하거나 숨기고, 내 게시물을 삭제합니다."),
        t("퍼즐 만들기의 라인 편집에서 실시간 엔진 평가와 후보 수를 보며 수를 추가합니다."),
      ] },
      { cat: "ui", items: [
        t("학습 탭 오른쪽은 실수 복습과 추가 학습 두 블록만 남겼고, 두 블록 모두 체스보드를 맨 위에 크게 보여 줍니다."),
        t("분석 탭 수 블록에 조건에 맞는 키워드를 모두 표시하고 수 블록의 높이를 통일했습니다."),
        t("소셜 탭 퍼즐 티어 박스를 티어 여정과 같은 팔각형 디자인으로 바꾸고, 퍼즐 게시물에 테마별 배경 애니메이션과 게시 날짜를 더했습니다."),
        t("플레이 탭에 출시 예정인 데크메이트 블록을 두고, 일일 퀘스트 완료 보상 자리에 코인을 크게 표시합니다."),
        t("도감 탭의 모든 구역이 /book 한 주소를 쓰고 도감 영역이 더 높아졌습니다."),
        t("소개 페이지에 OpenChess 네 글자 카드와 언어별 스크린샷, 새 배경 효과를 더했습니다."),
      ] },
      { cat: "ux", items: [
        t("학습 탭 코치는 눌러야 말풍선이 열리고, 다음에 배울 레슨을 알려 줍니다."),
        t("성장 분석이 화면에 보이지 않아도 백그라운드에서 최근 대국을 분석합니다."),
        t("설정 탭의 차단 목록을 블록 안에서 바로 보고, 더보기로 전체 목록을 엽니다."),
        t("버전 기록의 문장을 자연스럽게 다듬고 5개 언어로 번역했습니다."),
      ] },
      { cat: "fix", items: [
        t("분석 탭에서 탁월한 수가 엔진 깊이에 따라 다른 등급으로 바뀌던 문제를 고쳤습니다."),
        t("소셜 탭에서 퍼즐을 누르면 오류 화면이 뜨던 문제를 고쳤습니다."),
        t("수 키워드가 기준을 바꿀 때마다 달라지던 문제와 퀘스트 배지를 눌러도 플레이 탭으로 가지 않던 문제를 고쳤습니다."),
        t("긴 대국의 집중 분석에서 커뮤니티 블록이 사라지던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.7.7", date: "2026.11.15",
    summary: t("새 게시물 버튼으로 퍼즐, 유산, 대국을 한 화면에서 올리고, 레슨이 87개로 크게 늘었습니다. 게임 끝내기 퍼즐 테마가 생기고 렉과 엔진 끊김도 고쳤습니다."),
    highlight: { kind: "icon", Icon: Send, color: T.brassHi, label: t("퍼즐, 유산, 대국을 새 게시물 한 화면에서 올립니다.") },
    sections: [
      { cat: "feature", items: [
        t("소셜 탭의 새 게시물 버튼으로 퍼즐, 유산, 대국을 전체 화면 하나에서 올립니다. 유산과 대국도 퍼즐처럼 PGN, FEN 코드나 chess.com 대국으로 만들 수 있습니다."),
        t("대국도 게시물로 올릴 수 있습니다. 피드의 대국 필터로 모아 보고, 첫 수부터 마지막 수까지 넘겨 보는 재생 화면으로 봅니다."),
        t("퍼즐 테마에 게임 끝내기가 생겼습니다. 체크메이트 수순의 수를 골라 퍼즐을 만들고, 같은 체크메이트 장면의 퍼즐이 너무 많이 생기지 않게 막습니다."),
        t("레슨에 전술 심화, 중반 전략, 엔드게임 심화, 체크메이트 패턴 네 단계가 생겼고, 레슨은 42개에서 87개로, 오프닝 레슨은 13개에서 34개로 늘었습니다."),
        t("모든 레슨에 연습과 확인 문제가 늘었습니다. 오프닝 레슨에는 첫 수 맞히기와 코치 설명 없이 처음부터 다시 두는 복습이 생겼습니다."),
      ] },
      { cat: "ui", items: [
        t("소셜 탭 위쪽의 일일 퍼즐 제목 자리에 연속 출석 일수와 새 게시물 버튼을 두었습니다."),
        t("소셜 탭의 퍼즐과 유산 게시물이 모두 작성자의 프로필 사진과 아이디를 같은 형식으로 보여 줍니다."),
        t("데스크톱 분석 탭에서 보드 분석과 성장 분석 사이에 금색 선과 여백을 두어 영역을 나눴습니다."),
        t("유산 미리보기의 남색 바탕과 금색 액자를 되살렸습니다."),
      ] },
      { cat: "ux", items: [
        t("도감 탭은 첫 화면 없이 바로 오프닝 도감으로 열리고, 다시 돌아오면 마지막으로 보던 구획과 위치, 배율이 그대로 남아 있습니다."),
      ] },
      { cat: "perf", items: [
        t("화면 밖 애니메이션을 멈추고 불필요한 화면 측정을 줄여 사이트 전체의 렉을 줄였고, 기기에 맞는 수만큼만 분석 엔진을 띄웁니다."),
      ] },
      { cat: "fix", items: [
        t("엔진 연결이 수시로 끊겨 새로고침해야 하던 문제를 고쳤습니다."),
        t("모바일에서 성장 분석이 작동하지 않던 문제를 고쳤습니다."),
        t("유산 재생이 지나치게 빠르고 탁월한 수 연출이 나오지 않던 문제를 고쳤습니다."),
        t("마스터 이름이 다른 선수와 섞이거나 대표 이름이 잘못 보이던 문제와 성장 곡선 축 글자가 겹치던 문제를 고쳤습니다."),
      ] },
      { cat: "security", items: [
        t("보드 사진 인식은 로그인한 뒤에만 쓸 수 있고, 번역 요청 횟수를 제한합니다."),
        t("탈퇴 예정 계정은 서버에서 차단하고 숨기며, 탈퇴해도 상대의 대국 기록과 신고 기록은 남깁니다."),
        t("퍼즐을 올릴 때 서버가 체크메이트 수순과 중복 규칙을 다시 확인해 우회할 수 없게 했습니다."),
      ] },
    ],
  },
  {
    version: "0.7.6", date: "2026.11.14",
    summary: t("퍼즐 탭이 유산까지 함께 보는 소셜 탭이 되고, 학습 탭에 맞춤 학습이, 그랜드마스터마다 마스터 페이지가 생겼습니다. 분석 탭의 수 블록에는 키워드가 자동으로 붙고 도감 첫 화면도 새로 디자인했습니다."),
    highlight: { kind: "icon", Icon: Users, color: T.brassHi, label: t("퍼즐과 유산을 소셜 탭 한 피드에서 봅니다.") },
    sections: [
      { cat: "feature", items: [
        t("학습 탭에 맞춤 학습이 생겼습니다. 최근 대국에서 실수한 포지션을 다시 풀어 보는 복습과, 약점에 맞춘 추가 학습 레슨을 추천합니다."),
        t("레슨은 학습 탭으로, 성장 분석은 분석 탭으로 옮겼습니다. 성장 분석은 데스크톱에서는 분석 탭 아래에, 모바일에서는 2, 3페이지에 있습니다."),
        t("퍼포먼스 레이팅을 성장 분석 맨 위에서 최근 5판 기준으로 보여 줍니다."),
        t("퍼즐 탭이 소셜 탭이 됐습니다. 퍼즐과 유산을 한 피드에서 넘겨 보고, 좋아요와 리포스트, 공유를 할 수 있습니다."),
        t("/user 페이지에 소셜 섹션이 생겼습니다. 올린 게시물은 최신순으로, 리포스트한 게시물은 리포스트한 순서대로 보여 줍니다."),
        t("그랜드마스터마다 고유 주소의 마스터 페이지가 생겼습니다. 마스터 통계, 마스터 대국, 마스터 스타일, 도감에서 이름을 누르면 열립니다."),
        t("분석 탭의 수 블록마다 그 포지션을 분석한 키워드가 자동으로 하나씩 붙습니다."),
        t("플레이 퀘스트가 날마다 초기화되지 않는 목표가 됐고, 클리어하면 코인 보상을 받습니다."),
      ] },
      { cat: "ui", items: [
        t("도감 첫 화면을 사이트 색으로 꾸민 진열장 카드 네 장으로 다시 디자인했습니다. 데스크톱에서는 카드가 화면 높이를 채웁니다."),
        t("데스크톱 분석 탭의 다음 수 블록은 6개까지 보이고, 나머지는 블록 안에서 스크롤합니다."),
        t("연두색 리뷰 버튼을 예전 모양으로 되돌렸습니다."),
      ] },
      { cat: "ux", items: [
        t("도감 안쪽 화면 위에 구획 전환 줄이 생겨, 첫 화면으로 돌아가지 않고 다른 구획으로 바로 넘어갑니다."),
      ] },
      { cat: "fix", items: [
        t("리뷰 기보에 체크와 체크메이트 기호가 표시되지 않던 문제를 고쳤습니다."),
        t("채팅의 리뷰 보기 버튼과 /review 링크가 열리지 않던 문제를 고쳤습니다."),
        t("도감 첫 화면의 오프닝 해금률이 늘 0%로 보이던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.7.5", date: "2026.11.12",
    summary: t("도감 탭에 새 레슨과 오프닝 레파토리가 생기고, 사이트의 모든 아이콘을 OpenChess 고유 디자인으로 다시 그렸습니다. Stockfish 19와 통합 검색, 업적이 더해지고 리뷰와 티어 여정, 학습 탭도 새로워졌습니다."),
    highlight: { kind: "icon", Icon: GraduationCap, color: T.brassHi, label: t("도감 탭에서 레슨을 끝낼 때마다 코인을 받습니다.") },
    sections: [
      { cat: "feature", items: [
        t("도감 탭에 레슨을 새로 만들었습니다. 수 등급 색으로 꾸민 6단계 42개 레슨이 마름모 경로로 이어지고, 레슨을 하나 끝낼 때마다 코인 20개를 받습니다."),
        t("레슨 6단계에 오프닝 레파토리 13개를 넣었습니다. 블록에는 오프닝 이름이, 배경에는 그 오프닝의 기보와 대표 기물이 흐릅니다."),
        t("리뷰 코치가 정석 수의 의도와 이론을 벗어난 뒤의 계획, 아이솔레이티드 폰 같은 14가지 폰 구조를 알려 줍니다."),
        t("마스터 상세 프로필을 117명 더 채워 모두 366명이 됐습니다."),
        t("분석 엔진에 Stockfish 19 Lite와 Stockfish 19를 추가했고, 빠른 리뷰는 Stockfish 19 Lite로 합니다."),
        t("기보 용지 사진을 스캔해 수순을 불러옵니다. 손글씨를 잘못 읽은 수는 체스 규칙에 맞게 바로잡습니다."),
        t("검색에서 유저, 오프닝, 마스터, 퍼즐, 업적을 한 번에 찾습니다. 검색 바 아래 분류 버튼으로 하나만 골라 찾을 수도 있습니다."),
        t("프로필에 업적 섹션이 생겼습니다. 달성한 업적 수와 직접 고른 대표 칭호 2개를 보여 주고, 프로필 편집 화면도 새로 디자인했습니다."),
        t("분석 탭의 주요 분기점과 수 추천 이유도 내 언어로 자동 번역합니다."),
      ] },
      { cat: "ui", items: [
        t("사이트의 모든 아이콘을 면을 나눠 빛을 표현한 OpenChess 고유 아이콘으로 다시 그렸습니다."),
        t("학습 탭 첫 페이지가 자동 분석 과정을 실제 포지션과 수 판정으로 보여 주고, 분석 통계는 차례로 나타나며 은은하게 움직입니다."),
        t("티어 여정을 레슨과 같은 길 형태로 다시 만들었습니다. 구간마다 기물 타일이 이어지고, 어두운 전시실 같은 배경에 티어마다 고유한 빛이 들어옵니다."),
        t("도감 첫 화면 카드 네 장을 사이트 공통 재질로 다시 디자인하고, 마스터 카드에 수록 선수 수를 표시합니다."),
      ] },
      { cat: "ux", items: [
        t("새로고침하면 처음부터 원래 있던 탭이 열리고, 탭을 옮겨 다녀도 보드 방향과 필터, 보던 화면과 스크롤 위치가 그대로 남습니다."),
        t("내 대국을 리뷰하면 내가 둔 진영이 항상 아래에 옵니다. 리뷰 코치 말풍선은 높이가 고정돼 수를 넘겨도 보드와 버튼이 흔들리지 않습니다."),
      ] },
      { cat: "fix", items: [
        t("프로필 편집이 저장되지 않던 문제를 고쳤습니다."),
        t("기물을 희생하는 뛰어난 수가 탁월한 수로 표시되지 않던 문제를 고쳤습니다."),
        t("둘 수 있는 수가 하나뿐인 강제 수는 유일한 수로 표시하지 않습니다."),
        t("/review 링크를 열면 리뷰 대신 다른 화면으로 넘어가던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.7.4", date: "2026.11.09",
    summary: t("성장 분석을 새로 만들고, 유산을 게시물로 바꿨습니다. 플레이 퀘스트가 생기고 티어 승급과 티어 여정, 도감도 새 디자인이 됐습니다."),
    highlight: { kind: "icon", Icon: Crown, color: T.brassHi, label: t("성장 분석이 최근 대국 5판을 알아서 분석합니다.") },
    sections: [
      { cat: "feature", items: [
        t("성장 분석을 새로 만들었습니다. 최근 대국 5판을 컴퓨터가 알아서 리뷰해 성장 요약, 약점 진단, 지금 고칠 한 가지, 실수 기록, 마스터 스타일로 보여 줍니다."),
        t("실수 기록은 한 수씩 블록으로 보여 줍니다. 승률이 얼마나 떨어졌는지, 왜 떨어졌는지, 대신 둘 수 있었던 수는 무엇인지 알려 줍니다."),
        t("유산이 게시물이 됐습니다. 최대 200개까지 쌓이고, 좋아요와 리포스트, 친구에게 보내기를 할 수 있으며 한 줄 가로 스크롤로 넘겨 봅니다."),
        t("유산에 공유 링크가 생겼습니다. openchess.kr/legacy/고유번호 주소로 로그인 없이 볼 수 있고, 남의 유산도 채팅으로 보낼 수 있습니다."),
        t("유산 재생기를 처음부터 다시 만들었습니다. 금색 액자가 그려지며 열리고, 유산 수 직전에 나머지 기물이 어두워지며 표적이 잡힌 뒤 도착하면 등급 배지가 튀어 오릅니다."),
        t("플레이 탭에 플레이 퀘스트가 생겼습니다. 일반 대국과 미니게임에서 조건을 달성하면 클리어되고, 한국 시간 자정에 새로 시작합니다."),
        t("프로필 카드를 띄우던 곳은 모두 내 /user 페이지로 이어지고, 그 페이지의 설정(세로 점 세 개) 버튼에서 프로필을 편집합니다."),
        t("데스크톱의 검색, 프로필, 친구, 채팅 창에 확대 버튼을 넣었습니다. 누르면 화면 거의 전체 크기로 커집니다."),
      ] },
      { cat: "ui", items: [
        t("티어 승급 연출을 처음부터 다시 만들었습니다. 원근 격자 무대에서 링이 차오르고 부서진 뒤, 새 기물이 내리꽂히며 이름이 글자마다 켜집니다."),
        t("티어 여정을 티어마다 한 장씩 쌓이는 연대기로 바꿨습니다. 티어마다 직접 그린 고유한 배경과 구간 사다리가 있고, 화면 크기에 맞춰 배치가 바뀝니다."),
        t("도감 첫 화면의 카드 네 장을 테마마다 색과 무늬가 다른 포스터형으로 다시 디자인했습니다."),
        t("집중 분석 모드에 사이트 톤으로 직접 만든 스크롤바를 넣었습니다."),
        t("학습 탭을 다듬었습니다. 최근 대국 박스는 시간 규정을 플레이 탭과 같은 표기로 보여 주고 흑백 필터가 생겼으며, 칭호는 이름 아래 한 줄로 따로 표시합니다."),
        t("빠른 리뷰 진입 연출을 다듬었습니다. 게이지가 찰 때마다 아래 이름이 글리치와 함께 바뀌고, 글자마다 비슷한 시간 동안 보입니다."),
        t("성장 요약 타일의 폰트와 정렬을 정리했습니다. 숫자가 칸 밖으로 넘쳐 옆 칸과 겹치던 문제를 없앴습니다."),
      ] },
      { cat: "ux", items: [
        t("모바일에서 빠른 리뷰를 쓰면 정확도가 나오는 화면으로 먼저 들어갑니다."),
        t("모바일에서 플레이 탭도 게임과 퀘스트를 학습 탭과 같은 두 페이지 스와이프로 보여 줍니다. 탭 상단의 제목은 모두 없앴습니다."),
        t("/about 소개 페이지에서 다른 서비스 이름을 모두 지웠고, 모든 버전 설명과 업데이트 소식, 개발자 기록을 존댓말 문장으로 통일했습니다."),
      ] },
      { cat: "fix", items: [
        t("집중 분석에서 마스터 통계에서 해설로 버튼을 눌러도 반쯤 넘어가다 멈추던 문제를 고쳤습니다."),
        t("데스크톱의 검색, 프로필, 친구, 채팅 창 안에서 마우스 휠로 가로 스크롤이 안 되던 문제를 고쳤습니다."),
        t("안드로이드 기기의 빠른 리뷰 화면에서 게이지와 이름이 OPEN 글자 위에 겹치던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.7.3", date: "2026.11.07",
    summary: t("학습 탭과 레슨, 유산이 새로워졌습니다. 사이트 곳곳에 움직임이 더해지고, 리뷰 코치와 수 등급, 퍼즐 생성도 다듬었습니다."),
    highlight: { kind: "icon", Icon: Crown, color: T.brassHi, label: t("유산은 이제 내 대국 리뷰에서 만듭니다.") },
    sections: [
      { cat: "feature", items: [
        t("학습 탭을 새로 짰습니다. 성장 분석, 일일 퀘스트 보드, 최근 대국 큰 박스를 한 화면에 놓고, 모바일에서는 세 페이지를 옆으로 넘겨 봅니다."),
        t("레슨 로드맵을 게임식 세로 경로로 바꿨습니다. 원형 노드가 굽이치며 이어지고, 풀던 레슨에는 진행 링이, 지금 할 레슨에는 시작 말풍선이 붙습니다."),
        t("유산을 내 대국 리뷰에서 만듭니다. 내가 둔 최선, 유일, 탁월 수에서 유산으로 남기기를 누르면 프로필에 저장됩니다. 유산 마법사와 열 때의 진입 연출은 없앴습니다."),
        t("일일 퀘스트를 모두 끝내면 코인 100개를 받습니다."),
        t("퍼즐 생성이 탁월한 수를 더 잘 찾고, 라인이 이상한 위치에서 끊기던 문제가 줄었습니다."),
      ] },
      { cat: "ui", items: [
        t("유산 칸을 더 크게 키워 포지션이 잘 보이게 했습니다. 에게해 청색 대리석, 금 액자, 그리스 키 띠, 월계수로 고대 그리스 양식을 입혔습니다."),
        t("일일 퀘스트 보드를 게임 퀘스트처럼 다시 디자인했습니다."),
        t("칭호 크기를 75%로 줄이고 가로 폭에 맞춰 놓았습니다."),
        t("사이트 곳곳에 움직임을 더했습니다. 탭 전환 페이드, 하단 탭 표시선, 모달 열림, 숫자 카운트업, 맨 위로 버튼, 불러오는 중 스켈레톤을 넣었습니다."),
        t("빠른 리뷰 연출을 다듬었습니다. 모바일에서 OPEN이 잘리지 않고, 네 단계가 비슷한 시간 동안 보이며, 게이지 아래에 OPENING, PUZZLE, ENDGAME, NETWORK 이름이 효과와 함께 나옵니다."),
      ] },
      { cat: "ux", items: [
        t("리뷰 코치 설명을 모두 합니다체로 맞췄습니다. 체크메이트 수에는 종류별 설명이 나오고, 체크메이트를 누르면 킹을 노리는 기물과 막힌 칸이 표시됩니다."),
        t("수 등급을 다시 살폈습니다. 이미 승부가 난 평가치에서는 유일한 수와 블런더가 매겨지지 않고, 직전 희생에 이어지는 희생도 탁월로 인정합니다."),
      ] },
      { cat: "fix", items: [
        t("리뷰에서 자유 탐색으로 기보에 없는 수를 두면 수 번호가 NaN으로 나오던 문제를 고쳤습니다."),
        t("리뷰 코치 전술 연출에서 기물이 칸 정중앙으로 가지 않고 크기가 어색하던 문제를 고쳤습니다."),
        t("희생 퍼즐의 첫 수 탐색이 후보를 앞에서 잘라 탁월한 수를 놓치던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.7.2", date: "2026.11.06",
    summary: t("리뷰 코치가 전술과 포지션의 특징을 설명하고, 전술 용어를 누르면 기물이 움직이는 연출이 나옵니다. 빠른 리뷰도 더 빨라졌습니다."),
    highlight: { kind: "icon", Icon: Target, color: T.brassHi, label: t("전술 용어를 누르면 기물이 직접 움직입니다.") },
    sections: [
      { cat: "feature", items: [
        t("빠른 리뷰를 더 빠르게 만들었습니다. 포지션마다 탐색 시간을 줄이고 분석 엔진을 더 일찍 준비합니다."),
        t("빠른 리뷰에 전용 진입 연출을 넣었습니다. OBSERVE, PRACTICE, EVALUATE, NEXT LEVEL이 글리치와 함께 바뀌며 분석 진행률을 보여 줍니다."),
        t("리뷰 코치가 전술을 설명합니다. 포크, 핀, 스큐어, 디스커버드 어택과 체크, 더블 체크, 백랭크, 메이트 위협, 승격, 통과폰을 알려 줍니다."),
        t("설명 속 전술 용어를 누르면 기물이 출발 칸에서 도착 칸으로 움직이는 모습과 전술별 화살표가 나옵니다. 위협, 연결, 수비자 제거 설명에도 같은 이동 연출이 붙었습니다."),
        t("나쁜 수의 원인도 설명합니다. 그 수 뒤에 상대가 얻는 전술, 핀에 걸린 기물을 움직인 경우, 놓친 최선 수의 전술을 알려 줍니다."),
        t("조용한 수도 설명합니다. 루프트, 킹 주변이 약해지는 수, 전초기지, 7번째 줄 룩, 폰이 열어 준 길, 중앙 폰, 새 통과폰, 겹폰과 고립폰, 킹 활성화를 짚어 줍니다."),
      ] },
      { cat: "ux", items: [
        t("코치 말풍선 제목에 수 번호를 붙였습니다. 예를 들어 10.Na4 추가했습니다. 우수한 수로 표시됩니다."),
        t("코치 설명을 모두 같은 문체로 맞추고 특수 기호를 뺐습니다. 코치 카드의 계획 버튼은 없앴습니다."),
        t("회원 탈퇴가 7일 유예 방식으로 바뀌었습니다. 탈퇴를 요청한 뒤 7일 안에 다시 로그인하면 취소할 수 있고, 기간이 지나면 모든 기록이 자동으로 삭제됩니다."),
      ] },
      { cat: "perf", items: [
        t("저사양 기기용 성능 모드를 넣었습니다. 구형 기기에서는 자동으로 켜지고, 화면이 느려지면 장식 효과를 줄이며 분석 탭의 엔진 라인 갱신도 늦춥니다."),
      ] },
      { cat: "fix", items: [
        t("코치 카드의 다음과 보기 버튼이 번역되지 않던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.7.1", date: "2026.10.30",
    summary: t("디자인을 전체적으로 다듬고 유산을 새로 만들었습니다. 채팅 퀴즈와 오프닝 룰렛, 빠른 리뷰, 해설 영상도 더했습니다."),
    highlight: { kind: "icon", Icon: Crown, color: T.brassHi, label: t("유산이 체스보드 위에서 살아 움직입니다.") },
    sections: [
      { cat: "feature", items: [
        t("채팅 + 메뉴에 퀴즈를 넣었습니다. PGN이나 FEN 포지션에서 최선의 수를 오지선다로 맞히고, 답한 뒤에는 선택지마다 평가치를 보여 줍니다."),
        t("오프닝 룰렛을 넣었습니다. 정한 수까지의 오프닝을 오프닝 도감에서 룰렛을 돌려 뽑습니다."),
        t("빠른 리뷰를 넣었습니다. 켜면 Stockfish 18 Lite와 depth 15로 고정하고, 연출 없이 바로 리뷰 화면을 엽니다. 리뷰 속도는 depth 15, 20, 25 세 단계가 됐습니다."),
        t("유산을 다시 만들었습니다. 포지션 전체를 체스보드로 보여 주고, 재생할 때 기물마다 다른 잡기 연출이 나옵니다. 폰은 박치기, 나이트는 점프, 비숍은 저격, 룩은 검기, 퀸은 폭발입니다."),
        t("집중 분석 해설에 댓글 블록과, 그 수까지의 수순으로 찾은 영상 목록을 넣었습니다."),
      ] },
      { cat: "ui", items: [
        t("유산 수 아이콘은 칸 오른쪽 위에 도장처럼 찍히고, 수 등급 이펙트로 이어집니다. 유산 만들기 화면도 새로 디자인했습니다."),
        t("미니게임 로비, 일반 대국 정산 카드, 오프닝 엠블럼과 왕관 아이콘을 다시 디자인했습니다."),
        t("작은 글자를 키우고 탭 제목을 통일했습니다."),
      ] },
      { cat: "ux", items: [
        t("외부 사이트 최근 대국 알림을 좌우로 쓸어서 닫을 수 있습니다. 계정 센터에서 연동된 외부 사이트 아이디를 볼 수 있습니다."),
        t("헤더 버튼과 작은 버튼의 터치 영역을 넓혔습니다."),
      ] },
      { cat: "fix", items: [
        t("유산 재생 화면의 보드가 작게 나오던 문제를 고쳤습니다."),
      ] },
      { cat: "security", items: [
        t("다른 사용자 프로필의 잘못된 유산 데이터로 화면이 깨질 수 있던 문제를 막았습니다."),
        t("모의 공격을 93건으로 늘렸습니다."),
      ] },
    ],
  },
  {
    version: "0.7.0", date: "2026.10.19",
    summary: t("보안을 전면적으로 손봤습니다. 경험치, 코인, 스킨을 서버가 보증하고 뽑기 연출도 다듬었습니다."),
    highlight: { kind: "icon", Icon: ShieldCheck, color: "#8FB55E", label: t("경험치와 코인은 서버가 계산합니다.") },
    sections: [
      { cat: "feature", items: [
        t("경험치, 코인, 가진 스킨을 서버가 계산해서 저장합니다. 개발자 도구로 값을 고쳐도 반영되지 않습니다."),
        t("스킨 뽑기의 추첨, 가격, 중복 환급, 보드 해금을 서버가 처리합니다."),
        t("퍼즐 라인 경험치, 일일 퀘스트와 레슨 코인, 티어 승급 코인은 서버가 정답과 규칙을 확인한 뒤에 지급합니다."),
        t("봇 대국 결과, 퍼즐 공유, 복기 저장은 서버가 체스 규칙으로 다시 검증한 뒤에 기록합니다."),
        t("리더보드에는 서버가 확인한 경험치만 올라갑니다."),
      ] },
      { cat: "ui", items: [
        t("뽑기 연출을 전체 화면으로 재생합니다. 하단 바가 연출을 가리지 않습니다."),
        t("뽑기 연출의 오른쪽 위에 건너뛰기 버튼을 달았습니다."),
        t("/about 페이지를 소개와 버전 기록 두 페이지로 다시 만들었습니다. 소개는 앱의 탭 여섯 개를 챕터로 나눠 설명하고, 버전 기록은 한 페이지에서 아래로 내려갈수록 오래된 버전이 나옵니다."),
      ] },
      { cat: "ux", items: [
        t("로그인하지 않은 게스트는 둘러보기만 할 수 있습니다. 경험치와 코인 보상은 받지 못합니다."),
        t("혼자 하는 미니게임의 최고 기록 순위 탭을 없앴습니다."),
        t("프로필 사진은 업로드로만 바꿀 수 있습니다. 외부 주소를 입력하는 칸은 없앴습니다."),
      ] },
      { cat: "fix", items: [
        t("뽑기 결과에서 카드가 많으면 확인 버튼이 화면 밖으로 잘리던 문제를 고쳤습니다."),
      ] },
      { cat: "security", items: [
        t("데이터베이스 함수를 전부 기본 차단으로 잠그고 필요한 것만 열었습니다."),
        t("로그인, 계정 복구, 번역, 보드 스캔 같은 주요 요청에 횟수 제한을 걸었습니다."),
        t("엄격한 콘텐츠 보안 정책(CSP)과 HSTS를 적용했습니다."),
        t("진행 중인 대국은 참가자와 친구만 볼 수 있게 했습니다."),
        t("미니게임 점수, 채팅 공유 보상, 프로필 정보를 위조하는 방법을 막았습니다."),
        t("모의 공격 84건을 빌드할 때마다 돌립니다."),
      ] },
    ],
  },
  {
    version: "0.6.9", date: "2026.10.18",
    summary: t("스킨 뽑기, 기물 수집, 보드 해금, 스킨 도감 개편했습니다."),
    highlight: { kind: "icon", Icon: Gem, color: T.brassHi, label: t("스킨 뽑기와 기물 수집, 보드 해금했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("스킨 뽑기 추가했습니다. 도감 스킨 페이지 맨 위의 상자에서 1회 500코인, 5회 2400코인으로 기물 스킨 획득했습니다."),
        t("한 번에 기물 하나가 나옵니다. 이미 가진 기물이면 150코인 환급했습니다."),
        t("한 세트의 기물 6종을 모두 모으면 그 세트의 보드 해금했습니다. 해금 연출 재생했습니다."),
        t("스킨 세트 5종 추가했습니다. 아르데코, 산호와 진주, 단풍 숲, 별자리, 크리스털 주얼 추가했습니다. 등급은 Common, Rare, Epic, Legendary 추가했습니다."),
        t("스킨 도감을 세트 장착, 기물 도감, 세트 도감 3개 탭으로 개편했습니다. 못 얻은 기물은 기본 모양으로 표시합니다."),
        t("푸른 바다 스킨과 플레이 탭의 스킨 화면 삭제했습니다. 그랜드마스터 스킨은 도감의 전용 세트로 이동했습니다."),
        t("오프닝 실수 분석을 학습 탭으로 이동했습니다. 색별로 반복해 둔 수순 중 평가가 크게 떨어지는 수를 찾습니다."),
        t("신규 칭호 17개와 히든 칭호 추가했습니다. 못 얻은 히든 칭호의 이름과 조건은 ???로 표시합니다. 오프닝 칭호의 퍼즐 조건 대폭 완화했습니다."),
        t("/user 페이지에 장착한 칭호 표시합니다. 칭호를 누르면 도감 업적 화면에서 해당 칭호가 흔들리며 표시합니다."),
        t("친구 목록 오른쪽에 점 3개 메뉴 추가했습니다. 친구를 누르면 /user 페이지로 이동했습니다."),
      ] },
      { cat: "ui", items: [
        t("뽑기 연출 추가했습니다. 주변이 어두워지며 상자가 화면 중앙으로 이동하고, 흔들린 뒤 열리며 빛이 퍼짐 추가했습니다."),
        t("스킨 페이지 디자인 개편했습니다. 어두운 유리 패널과 등급색 포인트 추가했습니다."),
        t("칭호 배너 개선했습니다. 기물 위치, 이니셜 글꼴, 퀸 투명도, 인도 디펜스 계열 인도 국기 엠블럼 추가했습니다."),
        t("/user 페이지의 플랫폼 분리 토글과 채팅 버튼을 헤더로 이동했습니다."),
      ] },
    ],
  },
  {
    version: "0.6.8", date: "2026.10.18",
    summary: t("칭호 전면 개편, 업적 화면, 도감 테마 카드, 집중 분석 2단 배치했습니다."),
    highlight: { kind: "icon", Icon: Trophy, color: T.brassHi, label: t("칭호 241개, 업적 화면, 도감 테마 카드 추가했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("칭호 전면 개편했습니다. 오프닝 숙련, 활동, 대국/레이팅, 희귀 4갈래 53계열 241개, 오프닝 칭호는 13종에서 27종으로 확대했습니다."),
        t("도감의 칭호를 업적으로 변경했습니다. 새로 얻은 칭호는 업적 화면에서 처음 볼 때 달성 연출 재생, 칭호 획득 팝업은 삭제했습니다."),
        t("안 얻은 칭호는 해금 조건과 진척도 게이지 표시합니다. 얻은 칭호는 꾹 누르거나 왼쪽으로 밀면 표시합니다."),
        t("도감 구역별 주소 추가했습니다. /opening, /master, /achievement, /skin 추가했습니다. 도감 탭은 테마 카드 첫 화면에서 시작했습니다."),
        t("집중 분석을 데스크톱에서 2단으로 배치했습니다. 왼쪽에 보드와 수 정보, 오른쪽에 탐색, 유저 통계, 마스터 통계, 해설 추가했습니다."),
        t("칭호의 계열, 단계 이름은 오프닝 이름을 제외하고 선택한 언어로 표시합니다."),
      ] },
      { cat: "ui", items: [
        t("칭호 배너 재디자인했습니다. 오프닝은 국기, 이니셜 엠블럼, 단계가 오를수록 윤곽 두께와 장식이 늘고 5단계는 체스판이 금빛으로 점멸 추가했습니다."),
        t("도감 첫 화면을 테마 카드 목록으로 변경했습니다. 업적 화면은 왼쪽 갈래 목록과 오른쪽 배너, 모바일은 위쪽 가로 목록 추가했습니다."),
        t("도감 각 페이지의 ‹ 버튼을 검색창 왼쪽에 배치하고 상단 테마 버튼 삭제했습니다."),
        t("데스크톱 검색, 친구, 채팅 창을 끌 때 내용이 창과 함께 움직이도록 개선했습니다."),
        t("팝업 닫기 버튼을 불투명 공통 스타일로 통일했습니다. 로그인 팝업 로고를 좌상단으로 옮기고 확대했습니다. 설정 하단 링크 사이 쉼표 삭제했습니다."),
      ] },
      { cat: "fix", items: [
        t("도감 탭에서 로그인, 프로필 팝업이 검색창에 가려지던 문제를 수정했습니다."),
      ] },
    ],
  },
  {
    version: "0.6.7", date: "2026.10.16",
    summary: t("프로필 최근 10판 퍼포먼스 레이팅, 개발자 도구 정리, 흰 화면 방지했습니다."),
    highlight: { kind: "icon", Icon: Trophy, color: T.brassHi, label: t("프로필 최근 10판 퍼포먼스 레이팅 추가했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("프로필에 최근 10판 퍼포먼스 레이팅 추가했습니다. OpenChess, 외부 사이트 모두 전체 기간 전적 아래에 표시합니다."),
        t("퍼포먼스 레이팅은 상대, 본인 레이팅과 무관하게 수의 질만으로 계산 추가했습니다. 이론, 탁월한 수, 유일한 수는 올리고 블런더는 내리되 영향은 제한했습니다."),
        t("리뷰해서 분석이 저장된 대국만 반영했습니다. 분석된 대국이 3판 미만이면 표시하지 않습니다. OpenChess 대국도 리뷰하면 분석이 서버에 저장했습니다."),
        t("리뷰 요약 화면의 퍼포먼스 레이팅 삭제했습니다. 한 판 값은 오차가 커서 여러 판을 합친 값으로만 표시합니다."),
      ] },
      { cat: "ui", items: [
        t("설정의 개발자 도구를 카드 하나로 통합했습니다. 개발자 모드 토글을 이 카드로 옮기고 다른 토글과 같은 크기로 변경, 도구는 기능별 4개 묶음으로 접고 펼침 추가했습니다."),
        t("320px 폭 화면에서 헤더의 계정 칩이 잘리던 문제를 수정했습니다. 헤더 아이콘 버튼의 터치 범위 확대했습니다."),
        t("분석 탭 엔진 수순의 오른쪽 끝에 페이드를 넣어 옆으로 이어짐을 표시합니다."),
        t("시간 규정 표기를 '불릿'으로 통일, 값이 없을 때 긴 줄표 대신 '-' 표시합니다."),
      ] },
      { cat: "perf", items: [
        t("접속 중 첫 화면이 나오기 전에 어두운 시작 화면과 로고 표시합니다."),
      ] },
      { cat: "fix", items: [
        t("접속하자마자 흰 화면이 뜨던 문제를 수정했습니다. 화면 오류가 나면 안내와 새로고침 버튼을 표시하고, 배포 직후 파일을 못 찾으면 한 번 자동 새로고침 추가했습니다."),
        t("개발자 도구 카드의 불필요한 '}' 글자와 공동 개발자 '추가' 버튼 찌그러짐 수정했습니다."),
      ] },
    ],
  },
  {
    version: "0.6.6", date: "2026.10.13",
    summary: t("집중 분석 개편, 마스터 통계, 내 통계, 마스터 트리 개선했습니다."),
    highlight: { kind: "icon", Icon: Trophy, color: T.brassHi, label: t("집중 분석 4페이지, 마스터 통계, 내 통계, 마스터 트리 6줄 배치했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("집중 분석 개편했습니다. 뒤로가기 줄에 기보를 두어 지나온 수를 눌러 이동, 수 이름 표시, 보드 확대, 보드 아래 수 키워드, 탐색, 유저 통계, 마스터 통계, 해설 4페이지 좌우 스크롤 추가했습니다."),
        t("마스터 통계 추가했습니다. 조건에 맞는 마스터 대국 전부 열람(10판씩 페이지) 추가했습니다. 승률, 채택률, 승점 획득 확률 요약, 결과, 레이팅, 연도 필터, 최신순, 레이팅순 정렬, 선수, 대회 검색 추가했습니다."),
        t("마스터 통계의 대회 이름을 누르면 마스터 트리의 해당 대회로 이동했습니다."),
        t("내 통계 추가했습니다. OpenChess, 외부 사이트 대국을 토글로 나눠 보고, 내가 그 수를 둔 대국만 승률, 채택률, 승점 획득 확률, 필터로 확인했습니다. OpenChess 대국은 100판 제한 없이 전부 반영했습니다."),
        t("마스터 트리 추가했습니다. 블록을 누르면 중심 회로에서 그 블록까지 푸른 점선이 이어짐 추가했습니다. 시작 연출은 50% 배율에서 중심 칩부터 그려진 뒤 100%로 확대했습니다."),
        t("마스터 트리 서쪽을 '주요 그랜드마스터'로 바꾸고 레이팅 높은 선수를 중심에 가깝게 6줄로 배치했습니다. 남쪽에 '랭킹' 표기, 북쪽 타이틀전 예정 블록 삭제했습니다."),
        t("마스터 트리 검색 드롭다운을 오프닝 트리와 같은 디자인으로 통일했습니다. 마스터는 이름 아래에 챔피언 대수, 챔피언 도전자, FIDE 순위를 표시하고, 결과를 눌렀을 때만 이동 연출 재생했습니다."),
        t("FIDE 그랜드 스위스처럼 대진표가 비어 있던 대회도 마스터 대국 데이터로 회차별 대국 목록 열람 추가했습니다."),
        t("엔진 라인을 현재 도달한 깊이만큼 길게 표시합니다. 엔진이 멈추면 5초 간격으로 점검해 자동 재 시작했습니다."),
      ] },
      { cat: "ui", items: [
        t("집중 분석의 오프닝 실수 분석 삭제했습니다. 학습 탭으로 옮겨 다시 만들 예정 추가했습니다."),
        t("분석 탭 추가했습니다. 현재 수 블록에도 평가치, 키워드 표시, 수 블록은 가능한 만큼 전부 표시, 긴 오프닝 이름은 자동으로 흘러감, 말풍선은 고정 크기에서 '자세히 보기'로 펼침 추가했습니다."),
        t("오프닝 트리 도감 해금률을 영역 아래로 이동했습니다. 도감 트리 연출 중 확대, 전체 화면 버튼을 숨기고 페이드 인, 전체 화면 전환 시 중심 유지합니다."),
        t("사이트 전체의 구분 기호 ', '와 '•'를 쉼표로 통일했습니다."),
      ] },
      { cat: "perf", items: [
        t("분석 탭 보드 조작 렉을 완화했습니다. 마스터 트리 25% 배율 드래그가 프레임당 0.23초에서 0.02초로 단축했습니다."),
      ] },
      { cat: "fix", items: [
        t("오프닝 트리 시작 연출 깜빡임, 내 통계에 상대가 둔 수의 대국이 섞이던 문제, 탐색 페이지 다음 수 오류, 일부 마스터 국적 깃발 누락 수정했습니다."),
      ] },
    ],
  },
  {
    version: "0.6.5", date: "2026.10.12",
    summary: t("마스터 트리 대회, 프로필, 사용자 글 자동 번역, 데스크톱 하단 창, 리뷰 코치 개선했습니다."),
    highlight: { kind: "icon", Icon: Trophy, color: T.brassHi, label: t("마스터 트리 대회 220곳, 대국 8만 7천 판, 데스크톱 하단 창 추가했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("도감 마스터 트리에 대회 220여 곳과 대국 약 8만 7천 판 추가했습니다. 대회 회차별 순위, 크로스테이블, 녹아웃 대진표, 대국 목록 열람 추가했습니다."),
        t("마스터 트리 검색 추가했습니다. 대회 이름, 개최지, 마스터 이름(영어, 한국어)으로 찾고, 맞지 않는 항목은 흐리게 표시합니다."),
        t("마스터 상세 프로필 249명 추가했습니다. 전적, 백흑 성적, 레이팅 추이, 즐겨 두는 오프닝, 자주 만난 상대, 대표 대국 추가했습니다."),
        t("수 설명, 소개글 등 입력 텍스트 자동 번역(채팅 제외) 추가했습니다. 설정의 언어 블록에서 끄고 켬 추가했습니다."),
        t("데스크톱에서 채팅, 검색, 친구, 프로필을 하단 창으로 여러 개 동시에 열기 추가했습니다. 접기, 끌어 옮기기, 새로고침 후 복원 지원합니다."),
        t("리뷰 코치 설명 개선했습니다. 잡는 수, 체크 수 설명 추가, 과보호, 잠재 위협은 실제 공격받는 기물에만 표시, 모든 언어로 번역 추가했습니다."),
      ] },
      { cat: "ui", items: [
        t("무승부 표기를 ½ 대신 0.5로 통일했습니다."),
        t("대국 목록 버튼을 금색 돋보기(대국 보기)와 연두색 별(리뷰)로 통일했습니다."),
        t("시각 효과, 대회 연도, 대국 필터 선택을 사이트 자체 드롭다운으로 교체했습니다."),
        t("마스터 트리 대회 키워드 칩을 없애고 검색창 옆에 처음 화면으로 되돌리는 버튼 추가했습니다."),
        t("설정 탭 하단 정리했습니다. FAQ, 이용약관, 개인정보처리방침, 문의하기 링크와 SNS 아이콘, 개발진 블록과 큰 개발자 모드 토글 추가했습니다. 문의하기는 팝업 없이 바로 메일 작성 추가했습니다."),
      ] },
      { cat: "perf", items: [
        t("마스터 트리 드래그 렉 해소 추가했습니다. 화면 밖 항목은 그리지 않아 한 프레임 약 0.6초가 0.03초로 단축했습니다."),
      ] },
      { cat: "fix", items: [
        t("영어 화면의 '1.Nc3Analyzing' 붙어 쓰기와 다른 언어 화면에 남던 한글 단위, 고정 폭 표 깨짐을 수정했습니다."),
        t("리뷰 코치의 '수비자 제거' 오탐과 좋은 수에 '손실 예정' 문구가 붙던 모순 수정했습니다."),
      ] },
      { cat: "security", items: [
        t("보드 사진 인식 호출 횟수 제한했습니다. 번역 저장소가 다른 글로 오염되지 않도록 차단했습니다."),
      ] },
    ],
  },
  {
    version: "0.6.4", date: "2026.10.9",
    summary: t("성장 분석, 하이라이트 카드, 모식도 전체 화면, 스마트폰 뒤로가기, 계정 삭제 정리했습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("성장 분석, 하이라이트 카드, 모식도 전체 화면, 계정 삭제 안내합니다.") },
    sections: [
      { cat: "feature", items: [
        t("학습 탭에 '성장 분석' 추가했습니다. 내 실수를 모아 보여 주는 약점 지도, 틀린 포지션을 간격을 두고 다시 푸는 복습 카드, 나와 닮은 마스터를 13가지 기준으로 비교하는 마스터 스타일 추가했습니다. 마스터 이름을 검색해 원하는 마스터와도 비교 추가했습니다."),
        t("게임 리뷰 공유에 '하이라이트 카드' 추가했습니다. 한 판에서 가장 극적인 수 3개를 보드 그림과 승률 흐름으로 한 장에 담습니다."),
        t("도감 오프닝 트리, 마스터 트리와 퍼즐 모식도에 전체 화면 보기 추가했습니다. 왼쪽 위 버튼으로 켜고 끔 추가했습니다."),
        t("스마트폰 뒤로가기 지원합니다. 화면을 한 단계씩 닫고 홈에서는 한 번 더 누르면 종료했습니다. 앱에서 외부 링크는 시스템 브라우저, 메일 앱, 외부 사이트 앱으로 열기 추가했습니다."),
        t("계정 및 데이터 삭제 안내 페이지(/account-deletion) 추가했습니다. 탈퇴하면 진행 중이던 대국은 기권 처리되고 내가 만든 퍼즐도 함께 삭제했습니다."),
      ] },
      { cat: "ui", items: [
        t("분석 탭 보드 위 버튼을 복사, 편집, 리뷰 순서로 정리하고 편집 버튼에 글자 추가했습니다. FEN/PGN 붙여넣기는 보드 편집 화면의 '불러오기'로 통합했습니다."),
        t("보드 편집 화면을 새로 디자인했습니다. 보드 중심 배치, 도구, 기물, 차례, 불러오기, FEN 카드 추가했습니다."),
        t("도감 마스터 이름을 모든 언어에서 영어로 통일했습니다."),
      ] },
      { cat: "fix", items: [
        t("체크메이트 뒤 상대가 나가 끝나지 않은 대국이 새 매칭을 막던 문제를 수정했습니다. 결과 확정 요청이 실패하면 다시 시도 추가했습니다."),
        t("탈퇴한 계정이 만든 퍼즐에 작성자 아이디가 남던 문제를 수정했습니다."),
        t("좁은 화면에서 프로필 카드 위쪽 아이디가 버튼과 겹치던 문제를 수정했습니다. 통계 토글은 왼쪽, 프로필 편집은 오른쪽 정렬했습니다."),
      ] },
    ],
  },
  {
    version: "0.6.3", date: "2026.10.6",
    summary: t("마스터 도감, 수 등급 보드 효과, 앱스토어 출시 준비, 탁월한 수 판정 보정했습니다."),
    highlight: { kind: "icon", Icon: Trophy, color: T.brassHi, label: t("마스터 도감, FIDE 상위 100위, 수 등급 효과, 앱스토어 준비 추가했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("앱스토어 출시 준비 추가했습니다. 로그인을 시스템 브라우저로 처리하고 앱 링크로 돌아오도록 연결, 체스 엔진은 필요할 때 내려받도록 변경했습니다."),
        t("모든 수의 등급(탁월, 최선, 실수 등)을 보드 위 효과로 표시합니다. 설정에서 모두, 탁월/유일만, 끔 중에서 선택했습니다."),
        t("도감에 '마스터' 탭 추가했습니다. 세계 챔피언 계보와 대회(우승자, 마스터 대국 DB 집계, 대표 대국), 회로도 모양의 마스터 트리, FIDE 스탠다드, 래피드, 블리츠 상위 100위 랭킹, 대국 DB 최고 레이팅 상위 900명 마스터 추가했습니다."),
        t("마스터 이름을 한글로 표기하고 국적을 국기 이모지로 표시합니다. 최고 레이팅 알약 왼쪽에 MAX 표시합니다."),
      ] },
      { cat: "ui", items: [
        t("'외부로 공유' 화면을 모든 곳에서 같은 모양으로 통일했습니다."),
        t("플레이 탭의 미니게임 이름, 레이팅 배치를 정리하고, 일반 대국 카드에 레이팅 줄(배치를 마친 분류만)과 타임 컨트롤 분류별 레이팅 알약 추가했습니다. 상단의 '내 기록, 래피드' 제목 삭제했습니다."),
        t("오프닝 트리의 보이는 영역과 드래그 감도를 마스터 트리와 같게 통일하고, 마스터 트리에 확대, 축소(100% 기준)와 모바일 두 손가락 확대 추가했습니다."),
        t("마스터 트리의 챔피언, 랭킹, 마스터 블록 디자인을 새로 다듬고 고급 서체로 교체했습니다. 가운데 칩에서 사방으로 전류가 흐르는 효과 추가했습니다."),
      ] },
      { cat: "fix", items: [
        t("탁월한 수 판정이 체크메이트가 걸린 상황에서 독이 든 희생을 통과시키던 문제를 수정했습니다."),
        t("모바일에서 마스터 상세 카드가 잘려 보이던 문제를 수정했습니다."),
      ] },
    ],
  },
  {
    version: "0.6.2", date: "2026.10.2",
    summary: t("타임 컨트롤별 레이팅, /user 성취도 정리, FEN 모드 엔진 수정, 희생 퍼즐 첫 수 보정, 보드 편집 뒤집기 추가했습니다."),
    highlight: { kind: "icon", Icon: Wrench, color: T.brassHi, label: t("타임 컨트롤별 레이팅, /user 성취도, FEN 모드 엔진, 희생 퍼즐 추가했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("봇과 둔 대국도 내 일반 대국 기록에 저장했습니다. 기록에 기간별 레이팅 변동 그래프 추가했습니다."),
        t("/user 페이지에서 미니게임 기록을 일반 대국보다 위에 표시합니다. 일반 대국에 외부 사이트 대국 통계와 같은 UI로 대국 기록(시간 규정, 색 필터, 전체 기간 전적, 레이팅 그래프, 최근 대국 목록) 추가했습니다. 실시간 대국과 봇 대국 모두 포합니다."),
        t("일반 대국 레이팅을 타임 컨트롤(불렛, 블리츠, 래피드, 스탠다드)별로 분리했습니다. 타임 컨트롤 선택 화면의 분류 이름 옆에 레이팅 표시, 랭킹도 분류별 탭으로 구분 추가했습니다. 기존 일반 대국 레이팅은 초기화 추가했습니다."),
      ] },
      { cat: "ui", items: [
        t("한국어 외 모든 언어에서 글자 크기를 줄여, 번역 문구가 길어져도 화면이 일그러지지 않도록 보정했습니다."),
        t("나이트 레이스 보드 아래 색 범례 삭제했습니다."),
        t("모든 미니게임 상단 강화했습니다. 짙은 상단 바와 큰 뒤로가기 버튼, 큰 점수(30px)와 앞선 쪽 왕관 표시, 굵은 시간 막대, 큰 라운드 점, 내 수, 상대 수, 남은 시간을 담은 정보 줄 추가했습니다."),
        t("/user 페이지의 XP, 퍼즐 레이팅, 레슨, 총 대국 요약과 일반 대국(타임 컨트롤별), 미니게임 기록을 카드로 묶어 정리했습니다."),
        t("보드 편집 화면에 보드 뒤집기 버튼 추가했습니다."),
      ] },
      { cat: "ux", items: [
        t("채팅에서 이미 누른 하트를 다시 더블클릭하면 하트 해제했습니다."),
      ] },
      { cat: "fix", items: [
        t("분석 탭 FEN 모드에서 평가치가 0.00으로 남고 엔진 라인이 비던 문제를 수정했습니다. 엔진 준비가 늦으면 이미 켜진 엔진으로 바로 분석했습니다."),
        t("퍼즐 만들기에서 FEN 포지션의 '기물 희생하기'가 희생이 아닌 최선수를 정답으로 만들던 문제를 수정했습니다. 탁월한 수(희생)를 먼저 찾아 첫 수로 고정하고, 없으면 안내합니다."),
      ] },
    ],
  },
  {
    version: "0.6.1", date: "2026.10.1",
    summary: t("일반 대국 랭킹, 나이트 레이스 개선, 무한 체크메이트 대폭 확장, 공개 데이터 통계 표시 수정했습니다."),
    highlight: { kind: "icon", Icon: Trophy, color: T.brassHi, label: t("일반 대국 랭킹, 나이트 레이스 최단 경로 화살표, 체크메이트 포지션 수천 개, 상대 진행 상황 표시합니다.") },
    sections: [
      { cat: "feature", items: [
        t("일반 대국 전적, 레이팅, 랭킹 추가했습니다. 랜덤 매칭 결과가 미니게임과 같은 형태의 랭킹에 반영했습니다."),
        t("나이트 레이스 혼자 플레이에서 목표에 못 닿으면 정산 전에 최단 경로를 금색 화살표로 표시합니다."),
        t("무한 체크메이트 포지션을 수천 개로 확대했습니다. 백랭크, 스모더드 등 다양한 체크메이트 모양을 고르게 출제하며, 한 번 나온 포지션은 모두 소진하기 전까지 다시 나오지 않습니다."),
        t("무한 체크메이트 대전에서 상대의 진행 상황(수순 탐색 중, 정확한 수순, 실패, 체크메이트 성공) 표시합니다."),
        t("무한 체크메이트 동점 시 결과 화면 전에 등급별 성공 수를 하나씩 비교하는 정산 화면 추가했습니다."),
      ] },
      { cat: "ui", items: [
        t("프로필의 통계 전환 버튼을 'OpenChess', '외부 사이트' 글자로 변경했습니다."),
        t("미니게임 랭킹 화면의 중복된 '로비' 버튼 삭제했습니다."),
        t("미니게임 육각형 엠블럼에서 'MiniGame' 글자 삭제했습니다."),
      ] },
      { cat: "ux", items: [
        t("/user 페이지 우상단 X 버튼을 점 3개 메뉴(신고, 차단)로 교체했습니다. 좌상단에 @아이디 표시합니다."),
        t("신고 사유를 체크박스로 중복 선택했습니다. 개발자 모드에서 신고자, 신고 대상 아이디와 신고 내용(최근 대화 포함) 열람 추가했습니다."),
        t("채팅창 상단에 '최근 활동' 표시합니다. 신고, 차단 버튼을 점 3개 메뉴로 통합했습니다."),
        t("채팅의 모든 요소(카드, 알림 포함)에 반응 가능 추가했습니다. 더블클릭하면 하트 반응 추가했습니다. 반응 이모지를 말풍선에 붙여 표시합니다."),
        t("나이트 레이스 이동 수 제한 삭제했습니다. 제한시간 안이면 몇 수든 이동 가능 추가했습니다."),
      ] },
      { cat: "fix", items: [
        t("분석 탭 수 블록의 공개 데이터 통계가 '- / -'로 남거나 채택률 막대가 비던 문제를 수정했습니다. 통계 조회가 실패하면 자동으로 다시 시도 추가했습니다."),
        t("나이트 레이스 거리 판정 연출이 칸에서 어긋나던 문제를 수정했습니다."),
        t("대국 신청 카드의 띄어쓰기 오류를 수정했습니다. '끝난 대국'을 '대국 종료됨'으로 표기합니다."),
      ] },
    ],
  },
  {
    version: "0.6.0", date: "2026.10.1",
    summary: t("다국어 지원, 신고, 차단 확대, 개인정보처리방침, 이용약관, 분석 탭 개선, 앱 출시 준비 추가했습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("5개 언어 선택, 체스 용어 표준 번역, 프로필 신고, 차단, 개인정보처리방침, 이용약관, 분석 탭 개선했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("다국어 지원합니다. 설정 탭에서 English, 日本語, 中文(简体), Español, हिन्दी 선택했습니다."),
        t("체스 용어(체크메이트, 앙파상, 캐슬링 등)를 언어별 표준 용어로 번역 추가했습니다."),
        t("프로필 화면에서 사용자를 신고하거나 차단할 수 있습니다. 차단은 설정 탭의 '차단 목록'에서 풀 수 있습니다."),
        t("개인정보처리방침(/privacy)과 이용약관(/terms) 페이지를 만들었습니다. 회원가입 화면과 설정 탭에서 바로 갈 수 있습니다."),
      ] },
      { cat: "ui", items: [
        t("분석 탭 보드를 더 크게 표시합니다. 엔진 라인, 평가치 막대도 같은 폭으로 확대했습니다."),
        t("수 블록의 키워드가 끝에서 되돌아오지 않고 같은 순서로 계속 흘러갑니다."),
        t("설정 탭 정리했습니다. 계정, 언어 카드를 맨 위로 이동, '통제 칸 표시'를 시각 효과로 통합했습니다."),
        t("외부 사이트 로고 이미지를 글자 표기로 바꿨습니다."),
      ] },
      { cat: "ux", items: [
        t("날짜, 숫자 표기가 선택한 언어에 맞춰 표시됩니다."),
        t("처음 접속하면 기기 언어로 자동 설정 추가했습니다. 직접 선택하면 그 언어로 고정했습니다."),
        t("엔진 depth가 한 단계 깊어질 때마다 수 블록 평가치, 정렬 갱신했습니다."),
        t("레슨 본문, 오프닝 설명 일부는 한국어로 표시됩니다. 순차 번역 예정 추가했습니다."),
      ] },
      { cat: "perf", items: [
        t("수 블록의 공개 데이터 통계를 위쪽 블록부터 도착하는 대로 표시합니다."),
        t("화면마다 파일을 나눠 내부 구조를 정리했습니다. 쓰는 방법은 그대로입니다."),
      ] },
      { cat: "fix", items: [
        t("번역 화면의 복수형, 대소문자, 문장 연결 오류를 수정했습니다. 체스 용어 표기 전수 점검 추가했습니다."),
        t("차단이 채팅에만 적용되던 문제를 고쳤습니다. 이제 차단하면 친구 요청과 도전장도 막히고, 친구 추천에도 나오지 않습니다."),
        t("공유 링크와 초대 링크가 항상 openchess.kr 주소로 만들어집니다."),
      ] },
    ],
  },
  {
    version: "0.5.9", date: "2026.9.30",
    summary: t("도전장 전송 오류를 고치고, 수 등급 판정을 다듬고, 사이트 문구를 한 형식으로 맞췄습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("도전장 전송을 고치고, 탁월한 수, 유일한 수와 이론 수 판정을 바로잡고, 문구 형식을 통일했습니다.") },
    sections: [
      { cat: "ux", items: [
        t("사이트 전체 문구를 짧은 명사형으로 통일하고, 중요하지 않은 안내 문구는 지웠습니다."),
        t("업데이트 내역, FAQ, 공지 문구를 전부 다시 정리했습니다."),
      ] },
      { cat: "fix", items: [
        t("친구에게 대국, 미니게임 도전장이 전송되지 않던 문제를 고쳤습니다."),
        t("게임 리뷰와 분석에서 탁월한 수, 유일한 수가 빠지던 문제를 고쳤습니다. 탁월한 수는 엔진이 희생 뒤의 수순까지 확인한 다음 판정합니다."),
        t("게임 리뷰에서 이론 수가 비이론 수로 나오던 문제를 고쳤습니다. 수순이 바뀌어 같은 포지션에 온 경우와 이름 있는 오프닝(ECO) 포지션도 이론으로 인식합니다."),
        t("나이트 레이스의 '최소 수'가 실제보다 크게 표시되던 문제를 고쳤습니다. 기물을 잡아 지름길이 생기는 라운드는 내지 않습니다."),
        t("친구와 미니게임을 하다가 새로고침하면 사이트가 멈추고 패배로 처리되던 문제를 고쳤습니다. 새로고침해도 미니게임 화면으로 돌아옵니다."),
      ] },
    ],
  },
  {
    version: "0.5.8", date: "2026.9.27",
    summary: t("미니게임 재대국, 상대 프로필 표시, 7전 4선승제 나이트 레이스를 넣었습니다."),
    highlight: { kind: "icon", Icon: Trophy, color: T.brassHi, label: t("미니게임 재대국과 상대 프로필 표시, 좌표 게임 난이도(×1, ×2, ×3), 나이트 레이스 7전 4선승제와 거리 판정 연출을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("미니게임 대전 결과 화면에서 재대국을 신청할 수 있습니다. 받은 사람은 화면 위 알림에서 수락하거나 거절합니다."),
        t("좌표 인지 게임 혼자 하기에 난이도가 생겼습니다. 하(×1), 중(좌표 없음, ×2), 상(좌표 없음, 흑 시점, ×3)이고, 기록은 맞힌 개수에 배율을 곱합니다."),
        t("나이트 레이스가 7전 4선승제가 됐습니다. 1, 2라운드는 방해 기물이 없고 7라운드에는 상대 퀸이 나옵니다. 제한 시간은 10초에서 시작해 라운드마다 2.5초씩 늘어납니다."),
      ] },
      { cat: "ui", items: [
        t("상대가 누른 칸, 상대 나이트, 상대 점수 옆에 상대의 프로필 사진을 보여 줍니다."),
        t("나이트 레이스에서 둘 다 목표에 닿지 못하면 금빛이 퍼지며 더 가까이 간 나이트에 왕관이 씌워집니다."),
        t("게임 리뷰의 정확도 그래프가 휴대폰과 데스크톱 모두에서 한 화면에 들어옵니다."),
        t("좌표 인지 게임 결과 화면에 '맞힌 개수 × 배율' 애니메이션을 넣고, 보드 아래 색 범례는 뺐습니다."),
      ] },
      { cat: "ux", items: [
        t("좌표 인지 게임을 혼자 하는 중에도 다시 시작할 수 있습니다."),
        t("좌표 인지 게임에서 여러 칸을 한꺼번에 누르지 못하게 막았습니다."),
        t("채팅 도전장이 실패하면 이유를 보여 줍니다. 백랭크 러시아워 안내 문구도 읽기 쉽게 고쳤습니다."),
      ] },
      { cat: "fix", items: [
        t("좌표 인지 게임 대전에서 마지막 라운드가 끝나도 결과 화면이 뜨지 않던 문제를 고쳤습니다."),
        t("채팅 /play에 화면에 보이는 미니게임 이름을 쓰면 신청이 되지 않던 문제를 고쳤습니다."),
        t("새로 가입한 계정의 회원 번호가 비어 친구 검색에 나오지 않던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.5.7", date: "2026.9.27",
    summary: t("채팅을 메신저처럼 바꿨습니다. 답장, 반응, 검색, 보드 미리보기, 수 투표, 같이 보기, /play 미니게임 대결이 생겼습니다."),
    highlight: { kind: "icon", Icon: Send, color: T.brassHi, label: t("채팅에 답장, 반응, 검색, 보드 미리보기, 수 투표, 같이 보기, 명령어 자동 완성, /play 미니게임을 넣고 첫 로딩을 빠르게 했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("채팅 메시지를 길게 누르면 답장, 이모지 반응, 복사, 신고를 할 수 있습니다. 위로 올리면 이전 메시지를 불러오고, 대화 안에서 검색도 됩니다."),
        t("FEN이나 수순을 보내면 작은 보드로 보여 줍니다. 수 투표와 친구와 함께 두는 같이 보기 보드도 생겼습니다."),
        t("/play knight처럼 입력하면 대화 중인 친구에게 미니게임 4종 중 하나로 대결을 신청합니다. 친구가 수락하면 바로 시작합니다."),
        t("분석 탭 FEN 모드에서도 추천 화살표가 나옵니다."),
        t("나이트 레이스 5라운드를 상대 퀸이 나오는 어려운 포지션으로 고정했습니다."),
      ] },
      { cat: "ui", items: [
        t("블라인드 대국의 수를 말풍선으로 보여 줍니다. 백은 크림색, 흑은 갈색 바탕에 금색 글씨와 기물 아이콘을 씁니다."),
        t("체스 대국과 미니게임 도전장 카드 디자인을 하나로 맞췄습니다."),
        t("데스크톱의 미니게임, 랭킹, 설정 화면과 플레이 탭 상점 배치를 정리했습니다."),
        t("대국 요약 알림에서 바뀐 전적 숫자를 강조합니다. 분석 탭의 퀘스트 표시는 금빛 고리와 광택으로 바꿨습니다."),
      ] },
      { cat: "ux", items: [
        t("채팅 명령어를 정리했습니다. '/'를 입력하면 명령어가 걸러 보이고, /help는 나에게만 보이며, 블라인드 대국은 /blind로 준비한 뒤 시작합니다."),
        t("FEN 모드에서 흑이 먼저 두면 기보가 1...부터 시작합니다."),
        t("좋은 수 이펙트에서 기물이 한 번 더 움직이던 연출을 없앴습니다."),
        t("사용자 차단과 불쾌한 메시지 신고 기능을 넣었습니다."),
      ] },
      { cat: "perf", items: [
        t("처음 접속할 때 받는 용량을 절반 이하로 줄였습니다."),
      ] },
      { cat: "security", items: [
        t("채팅 메시지와 리뷰 기록을 다른 사람이 고칠 수 없게 막았습니다."),
      ] },
      { cat: "fix", items: [
        t("메시지가 많은 대화에서 최신 메시지가 보이지 않던 문제를 고쳤습니다."),
        t("채팅 도전장을 수락해도 대국에 들어가지 못하거나 엉뚱한 화면이 열리던 문제를 고쳤습니다."),
        t("나이트 레이스에서 풀 수 없던 라운드를 고쳤습니다. 기물이 지키는 칸을 실제 체스 규칙과 똑같이 계산합니다."),
      ] },
    ],
  },
  {
    version: "0.5.6", date: "2026.9.26",
    summary: t("외부 사이트 대국 요약 알림을 넣고 도감 오프닝 트리를 다듬었습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("대국 요약 알림, 새 도감 트리, 전적 칩, 대국 종료 이펙트, 미니게임 드래그 이동을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("외부 사이트 대국이 끝나면 요약 알림이 뜹니다. 결과, 상대, 오프닝과 그 오프닝의 전적, 승률 변화를 보여 주고 검색, 리뷰 버튼을 줍니다. 접속하지 않은 동안 둔 대국은 다음 접속 때 차례로 보여 줍니다."),
        t("대국 종료 이펙트를 넣었습니다. 체크메이트(승자, 패자), 스테일메이트, 3회 동형 반복마다 다른 연출이 나옵니다."),
        t("도감 수 블록에 외부 사이트에서 내가 둔 전적과 승률을 보여 줍니다."),
        t("미니게임 보드에서 기물을 끌어서 옮길 수 있습니다."),
      ] },
      { cat: "ui", items: [
        t("도감 오프닝 트리의 블록, 이름표, 연결선을 다시 배치했습니다. 겹치지 않게 하고 이름표는 늘 블록 위에 둡니다."),
        t("수 이펙트 이름표를 '탁월한 수'처럼 바꾸고 가운데에 맞췄습니다. 칸에 뜨는 기호도 수 등급 아이콘과 같게 했습니다."),
        t("미니게임 준비 화면을 정리했습니다. 규칙 설명은 오른쪽 위 ? 버튼을 누르면 말풍선으로 나옵니다."),
        t("분석 탭 수 블록의 일일 퀘스트 표시를 두루마리 모양으로 바꿨습니다."),
        t("도감 수 카드와 데스크톱 플레이 탭 버튼을 작게 줄였습니다."),
      ] },
      { cat: "ux", items: [
        t("내 퍼즐이 오늘의 퍼즐로 뽑히면 팝업 대신 알림 창에 번호와 함께 알려 줍니다. 도감 잠금 해제 알림은 없앴습니다."),
        t("퍼즐을 틀리면 빨간 X 이펙트가 나옵니다. 좋은 수 이펙트는 끝까지 재생한 뒤 다음 수로 넘어갑니다."),
        t("도감 트리를 끌면 관성으로 미끄러지고, 두 손가락, Ctrl+휠, 더블클릭으로 확대할 수 있습니다. 백랭크 러시아워의 힌트는 없앴습니다."),
      ] },
      { cat: "perf", items: [
        t("도감 오프닝 트리를 여는 시간을 크게 줄였습니다."),
        t("수 이펙트와 대국 종료 이펙트를 GPU로 재생해 20% 빨라졌습니다."),
      ] },
      { cat: "fix", items: [
        t("기기에서 '애니메이션 줄이기'를 켜면 사이트 애니메이션이 멈추던 문제를 고쳤습니다. 배포 전에 자동으로 검사합니다."),
        t("개발자가 추가한 이론 수가 도감에서 이론으로 표시되지 않던 문제를 고쳤습니다. 배포 전에 자동으로 검사합니다."),
        t("도감 수 카드가 화면 밖으로 잘리던 문제와 최근 대국의 레이팅 변화가 잘못 나오던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.5.5", date: "2026.9.25",
    summary: t("플레이 탭을 새로 꾸미고, 수 등급 이펙트와 상대 나이트 잡기를 넣었습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("새 플레이 탭, 수 등급 이펙트, 상대 나이트 잡기, 라운드별 제한 시간, 시각 효과, 미니게임 설정을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("탁월한 수, 유일한 수, 최선의 수를 두면 칸이 등급 색으로 빛나고, 이름표가 떴다가 작은 배지로 줄어듭니다. 분석, 학습, 퍼즐 탭, 게임 리뷰, 무한 체크메이트 게임에서 나옵니다."),
        t("무한 체크메이트 게임에서 둔 수를 엔진이 바로 채점합니다. 탁월, 유일, 최선이면 이펙트가 나옵니다."),
        t("나이트 레이스에서 상대 나이트를 잡을 수 있습니다. 잡힌 쪽은 그 라운드가 끝납니다."),
        t("설정 탭에 '시각 효과'(수 등급 이펙트, 기본 켜짐)와 '미니게임 설정'(상대 기물이 지키는 칸 표시, 기본 꺼짐)을 넣었습니다."),
      ] },
      { cat: "ui", items: [
        t("일반 대국과 미니게임을 한 화면에 모았습니다. 미니게임 4종은 가운데 로고 둘레의 버튼으로 두고, 버튼 안의 보드에서 각 게임 장면이 재생됩니다."),
        t("일반 대국 버튼의 보드에서 마스터 대국이 무작위로 재생됩니다. 누르면 따로 뜨는 창에서 시간을 고릅니다."),
        t("미니게임 이름을 나이트 레이스, 백랭크 러시아워, 무한 체크메이트 게임으로 바꾸고, 미니게임 화면 배경을 크림색으로 통일했습니다."),
        t("좌표 인지 게임을 넣었습니다. 칸을 고르면 조준경이 뜨고, 정답은 초록 ✓, 오답은 빨간 X로 나옵니다. 무한 체크메이트 게임도 둔 칸에 ✓, X를 띄우고 등급은 보드 위 아이콘으로 보여 줍니다."),
        t("나이트 레이스에서 나이트가 잡히면 지키던 기물이 날아와 잡는 연출이 나옵니다. 목표 칸은 금색 별로 표시합니다."),
      ] },
      { cat: "ux", items: [
        t("나이트 레이스 제한 시간이 1라운드 5초에서 라운드마다 늘어납니다(최대 17초). 후반에는 기물이 최대 5쌍 나오고 목표까지 거리도 멀어집니다."),
        t("나이트 레이스는 도착, 포획 장면을 끝까지 보여 준 뒤 결과 화면을 띄웁니다. 혼자 할 때는 내 진영 기물을 보여 주지 않습니다."),
        t("나이트 레이스와 백랭크 러시아워에서 상대 기물이 지키는 칸은 기본으로 숨깁니다."),
      ] },
      { cat: "fix", items: [
        t("미니게임 무작위 매칭이 대기 없이 곧바로 패배로 처리되던 문제를 고쳤습니다. 배포 전에 자동으로 검사합니다."),
        t("무한 체크메이트 게임이 시작하자마자 멈추던 문제를 고쳤습니다."),
        t("무한 체크메이트 버튼 속 장면이 메이트가 아닌데도 메이트로 넘어가던 문제를 고쳤습니다."),
        t("백랭크 러시아워 봇 대전의 결과가 늦게 뜨던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.5.4", date: "2026.9.24",
    summary: t("미니게임 레이팅, 전적, 랭킹을 넣었습니다."),
    highlight: { kind: "icon", Icon: Trophy, color: T.brassHi, label: t("미니게임 레이팅, 전체, 친구 랭킹, 로비 전적 바, 결과 화면 레이팅 변화를 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("미니게임마다 레이팅이 생겼습니다. 1200점에서 시작해 무작위 매칭 승패로 오르내리고, 처음 20판은 변동 폭이 큽니다."),
        t("미니게임 랭킹이 생겼습니다. 시작 화면의 '랭킹' 버튼에서 레이팅과 혼자 하기 기록 순위를 전체, 친구 기준으로 봅니다. 레이팅 순위에는 무작위 매칭을 3판 마쳐야 오릅니다."),
        t("혼자 하기 최고 기록을 계정에 저장해 다른 기기에서도 이어집니다. 로그인 전에 세운 기록은 로그인할 때 합쳐집니다."),
        t("친구에게 하는 도전은 친선전입니다. 전적에만 남고 레이팅은 바뀌지 않습니다."),
        t("나이트 레이스 규칙을 넣었습니다. 상대 기물 칸에 닿으면 그 기물을 잡고(그 기물이 막던 칸이 풀림), 상대 기물이 지키는 빨간 칸에 들어가면 라운드가 끝나며, 내 색 기물이 있는 칸에는 들어갈 수 없습니다."),
        t("나이트 레이스 승패 규칙을 넣었습니다. 더 적은 수로 도착한 쪽이 이기고, 같으면 먼저 도착한 쪽이 이깁니다."),
        t("러시아워 규칙을 넣었습니다. 주인공 룩이 상대 기물이 지키는 칸에 들어가면 바로 잡히고 라운드가 끝납니다(혼자 할 때는 실패 화면에서 다시 도전)."),
      ] },
      { cat: "ux", items: [
        t("나이트 레이스를 더 어렵게 했습니다. 첫 라운드부터 상대 기물이 나오고 목표까지 최소 3~6수가 걸립니다. 2라운드부터는 가장 짧은 길이 위험한 칸으로 막혀 돌아가거나 잡아야 합니다. 이동 수 제한은 최소 수 +1이고, 제한 시간은 25초에서 15초로 줄였습니다."),
      ] },
      { cat: "ui", items: [
        t("미니게임 시작 화면 위쪽에 내 레이팅, 전적(승, 패, 무, 연승), 혼자 하기 최고 기록과 랭킹 버튼을 두었습니다."),
        t("실시간 대전 결과 화면에 레이팅 변동 폭을 보여 줍니다."),
        t("프로필에 미니게임별 레이팅, 전적, 혼자 하기 최고 기록이 나옵니다. 스페셜 미니게임 목록에도 게임별 레이팅을 보여 줍니다."),
        t("나이트 레이스에서 잡을 수 있는 상대 기물은 금빛 고리로 깜빡이고, 잡힌 나이트는 흐려지며 빨간 X가 뜹니다."),
        t("나이트 레이스와 러시아워는 라운드가 끝나면 결과 화면을 띄웁니다. 결과, 이동 수, 걸린 시간을 비교하고 승리 이유, 누적 점수, 다음 라운드까지 남은 시간을 보여 줍니다."),
      ] },
      { cat: "fix", items: [
        t("일일 퍼즐이 뜨지 않던 문제를 고쳤습니다. 오늘의 퍼즐이 비어 있으면 퍼즐 탭에 들어갈 때 바로 채웁니다."),
        t("분석 탭에서 FEN 모드를 끝내면 사이트가 멈추던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.5.3", date: "2026.9.24",
    summary: t("새 미니게임 러시아워와 공격 모드를 넣고, 미니게임 연출을 강화했습니다."),
    highlight: { kind: "icon", Icon: Puzzle, color: T.brassHi, label: t("새 미니게임 러시아워와 공격 모드, 미니게임 카운트다운, 효과음, 진동, 애니메이션, 새 결과 화면을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("새 미니게임 '러시아워'를 넣었습니다. 내 기물 사이에 갇힌 룩(왕관 표시)을 빼내 상대 백랭크에서 체크메이트하는 게임입니다. 다른 기물은 실제 규칙대로 움직이고, 상대 수비 기물은 방금 움직인 내 기물이 공격 범위에 들어오면 잡습니다."),
        t("러시아워 모드를 넣었습니다. 혼자 풀기(쉬움, 보통, 어려움 46레벨, 최단 수 기준 별 3개, 되돌리기, 처음부터, 위험 칸 보기, 힌트), 봇 대전, 실시간 대전, 친구 도전이 있습니다. 대전은 3판 2선승제로, 같은 퍼즐을 동시에 풀어 더 적은 수로(같으면 더 빨리) 푼 쪽이 이깁니다."),
        t("새 미니게임 '공격 모드'를 넣었습니다. 3분 동안 강제 체크메이트 포지션('공격 기회')이 계속 나오고, 메이트를 더 많이 시킨 쪽이 이깁니다. 틀리면 정답 칸을 보여 주고 다음 기회로 넘어갑니다."),
        t("공격 기회에 등급을 매겼습니다. S는 1수, A는 2수, B는 3수, C는 4수 메이트이고, 퍼즐 레이팅이 낮을수록 높은 등급이 나올 확률이 큽니다. 동점이면 낮은 등급 성공 수부터 비교하고, 그래도 같으면 레이팅이 높은 쪽이 이깁니다. 봇 대전은 쉬움, 보통, 어려움으로 나눴습니다."),
        t("미니게임 4종에 혼자 하기를 넣었습니다. 좌표 인지 게임은 30초 동안 맞힌 수, 나이트 경주는 5라운드 동안 도착한 횟수(같으면 걸린 시간), 공격 모드는 3분 동안 메이트한 수, 러시아워는 레벨 풀이로 겨룹니다. 최고 기록은 기기에 저장하고 새 기록을 세우면 화면에 알려 줍니다."),
        t("공격 기회 포지션 295개로 시작했습니다. 마스터 대국에서 뽑아 엔진으로 검증했고, 개발자가 공개 퍼즐 데이터나 FEN으로 더 넣을 수 있습니다."),
      ] },
      { cat: "ui", items: [
        t("미니게임 4종의 시작 화면 배치를 통일했습니다. 규칙 안내 아래에 '혼자 하기, 봇과 하기, 무작위 매칭'을, 그 아래에 '친구와 하기' 목록을 둡니다."),
        t("미니게임 4종의 라운드가 시작되기 전에 3, 2, 1 카운트다운이 나옵니다. 실시간 대전은 두 사람이 동시에 시작합니다."),
        t("점수가 오르면 숫자가 튀어 오르는 점수판, 라운드 결과 배너, 남은 시간이 적으면 빨갛게 깜빡이는 시간 막대를 넣었습니다."),
        t("나이트 경주의 나이트와 러시아워의 기물이 칸 사이를 미끄러지듯 움직입니다."),
        t("결과 화면을 새로 만들었습니다. 이기면 금빛 입자가 흩날리고, 라운드별 기록과 게임별 통계(평균, 최고 반응 속도, 평균 이동 수, 최단 도착 시간, 등급별 성공 수)를 보여 줍니다. 봇 대전은 '다시 하기'를 지원합니다."),
      ] },
      { cat: "ux", items: [
        t("미니게임에 효과음과 진동을 넣었습니다. 카운트다운, 정답, 오답, 라운드 승패, 최종 승리에 나오고, 설정의 효과음 켜기, 끄기와 볼륨을 따릅니다."),
        t("틀리거나 위험한 칸으로 가면 보드가 좌우로 흔들립니다."),
        t("미니게임 4종의 봇을 쉽게 조정했습니다. 좌표 인지 봇은 반응이 느려지고, 나이트 경주 봇은 느리게 움직이며 실수도 하고, 러시아워, 공격 모드 봇은 시간이 더 걸리고 더 자주 실패합니다."),
      ] },
      { cat: "fix", items: [
        t("좌표 인지 게임 봇 대전에서 앞 라운드의 봇 클릭이 다음 라운드로 넘어가 새 라운드가 봇 득점으로 끝나던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.5.2", date: "2026.9.22",
    summary: t("캐슬링 권리 검증을 고치고, 퍼즐 포지션 분류를 다듬고, 새 기능 6가지를 넣었습니다."),
    highlight: { kind: "icon", Icon: Shield, color: T.brassHi, label: t("캐슬링 권리 검증 누락을 고치고 퍼즐 국면 판정을 다듬었습니다. 일일 퍼즐 연속 기록과 배지, 실력에 맞춘 퍼즐 난이도, 오프닝 트리의 내 승률 표시, 프로필 약점 리포트, 리뷰 공유 이미지 카드, PvP 관전 모드를 넣었습니다.") },
    sections: [
      { cat: "security", items: [
        t("표준 시작 위치의 모든 대국과 퍼즐에서 킹이 제자리를 떠났다 돌아오면 캐슬링이 다시 가능해지던 규칙 위반을 고쳤습니다. 실시간 대국에서 악용될 수 있던 문제였습니다."),
      ] },
      { cat: "fix", items: [
        t("퍼즐을 오프닝, 미들게임, 엔드게임으로 나누는 기준을 다듬었습니다. 실전 대국에서 나온 퍼즐은 진행된 수를 반영하고, 남은 기물이 적으면 늘 엔드게임으로 봅니다."),
        t("퍼즐 탭에서 풀이 카드를 닫으면 목록 맨 위로 올라가던 문제를 고쳤습니다. 이제 스크롤 위치를 그대로 둡니다."),
        t("FEN 퍼즐 이름을 바꾼 뒤 카드를 닫으면 원래 이름으로 돌아가던 문제를 고쳤습니다."),
        t("개발자와 공동 개발자가 퍼즐 작성자를 회수하거나 넘기면 성공으로 표시되지만 실제로는 바뀌지 않던 문제를 고쳤습니다."),
        t("같은 포지션의 퍼즐이 다른 번호로 또 만들어지던 문제를 고쳤습니다. 수순이 달라도, FEN 표기가 달라도 기존 퍼즐로 안내합니다. 개발자 도구 '퍼즐 컨트롤 센터'에 중복 정리 기능을 넣었습니다."),
        t("FEN 퍼즐의 라인을 모두 풀어도 카드가 초록색으로 바뀌지 않던 문제를 고쳤습니다."),
        t("퍼즐을 자동으로 만들 때 캐슬링 뒤 룩, 킹이 다시 움직이는 수를 '기물 꺼내기'로 잘못 보고 후보에서 빼던 문제를 고쳤습니다."),
      ] },
      { cat: "feature", items: [
        t("게임 리뷰 코치 카드에 '계획' 버튼을 넣었습니다. 엔진이 이후 포지션을 분석해 여러 수에 걸친 기물 재배치 경로를 보여 줍니다."),
        t("일일 퍼즐 연속 기록과 배지를 넣었습니다. 퍼즐 탭에 불꽃 아이콘이 나오고 최고 기록도 따로 저장합니다."),
        t("실력에 맞춘 퍼즐 난이도를 넣었습니다. 최근 정답률과 풀이 경험치에 맞춰 목표 레이팅을 자동으로 조정합니다."),
        t("도감 오프닝 트리 블록에 외부 사이트 전적으로 계산한 내 승률을 색으로 보여 줍니다."),
        t("프로필의 외부 사이트 통계에 '약점 리포트'를 넣었습니다. 리뷰한 대국을 모아 블런더가 잦은 오프닝을 보여 줍니다."),
        t("리뷰 공유 이미지 카드를 넣었습니다. OpenChess 로고, 기물 아이콘, 상대 프로필 사진과 레이팅, 수별 색 흐름, 수 등급별 목록이 들어갑니다."),
        t("PvP 관전 모드를 넣었습니다. 친구 목록에서 대국 중인 친구의 관전 버튼을 누르면 들어갑니다."),
      ] },
    ],
  },
  {
    version: "0.5.1", date: "2026.9.13",
    summary: t("Stockfish 18 연결 실패를 고치고, 시간 초과를 서버가 판정하게 하고, 미니게임 전체 화면을 넣었습니다."),
    highlight: { kind: "icon", Icon: Shield, color: T.brassHi, label: t("Stockfish 18 연결 실패, 퍼즐 이름이 되돌아가는 문제, 실시간 대국 시간 초과 뒤 남는 대국을 근본적으로 고쳤습니다. FEN 모드 다음 수와 수 등급 아이콘의 정확도, 이미지 스캔 속도와 진행률을 개선하고, 캐슬링 권리 자동 해제, 승격 선택 창의 색, 크기, 위치 개선, 미니게임 전체 화면 레이아웃 재설계를 했습니다.") },
    sections: [
      { cat: "fix", items: [
        t("Stockfish 18을 고르면 늘 '연결 실패'로 멈추던 문제를 고쳤습니다. 신경망 파일을 사이트와 같은 곳에서 직접 받도록 바꾸고, 설정 탭에 시작 안내를 넣었습니다."),
        t("퍼즐 이름을 바꾼 뒤에도 '내가 만든 퍼즐'과 오늘의 퍼즐에 예전 이름이 보이던 문제를 고쳤습니다."),
        t("실시간 대국에서 시간이 다 된 뒤 상대가 결과를 알리지 않고 나가면 대국이 서버에 남던 문제를 고쳤습니다. 서버가 두 사람의 남은 시간을 직접 기억해, 접속 여부와 관계없이 결과를 확정합니다."),
        t("분석 탭 FEN 모드의 '다음 수' 칸이 비거나 상관없는 오프닝 문구가 섞이던 문제를 고쳤습니다. 이제 엔진 후보 수를 보여 줍니다."),
        t("FEN 모드에서 '다음 수' 블록과 현재 수 블록의 등급이 서로 다르던 문제를 고쳤습니다."),
        t("이미지 스캔 중 인식 엔진이 잠시 과부하로 실패하면 자동으로 다시 시도합니다."),
        t("폰 승격 선택 창에 늘 검은 기물만 나오던 문제를 고쳤습니다. 승격하는 쪽의 색으로 보여 줍니다."),
      ] },
      { cat: "perf", items: [
        t("이미지 스캔을 빠르게 했습니다. 사진을 줄이고 더 압축하며, 다시 시도는 동시에 처리합니다."),
      ] },
      { cat: "feature", items: [
        t("이미지 스캔 진행률(%)을 실시간으로 보여 줍니다."),
        t("보드 편집기에서 킹이나 룩이 시작 칸을 벗어나면 캐슬링 권리가 자동으로 꺼집니다. 제자리로 돌아와도 되살아나지 않습니다."),
      ] },
      { cat: "ui", items: [
        t("FEN 모드 위쪽의 안내 상자를 없애고, 종료 버튼을 FEN 코드 줄로 옮겼습니다."),
        t("폰 승격 선택 창의 버튼을 키우고 8×8 판 한가운데에 띄웁니다."),
        t("둘 수 있는 수가 1~2개뿐인 포지션에서 엔진 상위 줄이 쓸데없이 빈 공간을 차지하던 문제를 고쳤습니다."),
        t("좌표 인지 게임과 나이트 경주를 전체 화면 레이아웃으로 새로 짰습니다. 모바일에서는 내 보드는 아래, 상대 보드는 위에 두어 스크롤 없이 두 보드가 다 보입니다."),
        t("좌표 인지 게임을 보드 하나로 합쳤습니다. 내 클릭은 금색 테두리, 상대 클릭은 파란 테두리로 보이고, 좌표축과 시작 배치 기물을 보여 줍니다. 틀려도 라운드는 끝나지 않습니다."),
        t("나이트 경주를 보드 하나로 합치고, 목표 칸을 중심으로 대칭 배치했습니다. 방해 칸 대신 상대 색 기물(비숍, 룩)을 두고, 그 기물이 공격하는 칸은 빨갛게 보여 줍니다."),
      ] },
    ],
  },
  {
    version: "0.5.0", date: "2026.9.12",
    summary: t("상점 탭을 플레이 탭으로 바꾸고 실시간 미니게임 2가지를 넣었습니다."),
    highlight: { kind: "icon", Icon: Target, color: T.brassHi, label: t("상점 탭을 플레이 탭으로 바꾸고, 실시간 미니게임 '좌표 인지 게임'과 '나이트 경주'를 넣었습니다. 채택률과 모바일 엔진 라인 표시 등의 버그도 고쳤습니다.") },
    sections: [
      { cat: "feature", items: [
        t("상점 탭을 플레이 탭으로 바꿨습니다. 분석 탭의 PLAY 버튼과 같은 대국 설정 화면이 열리고, 아래로 내리면 기존 상점(보드, 기물 스킨)이 나옵니다."),
        t("플레이 페이지 위쪽에 일반/스페셜 전환 버튼을 넣었습니다."),
        t("스페셜 미니게임 '좌표 인지 게임'을 넣었습니다. 보드 아래에 나온 좌표를 읽고 상대보다 먼저 그 칸을 누르는 게임입니다."),
        t("스페셜 미니게임 '나이트 경주'를 넣었습니다. 5판 3선승제로 목표 칸에 먼저 닿으면 이기고, 라운드가 갈수록 방해 칸이 늘어납니다."),
        t("미니게임 2가지에 봇 대전과 친구 도전을 넣었습니다. 봇과는 서버를 거치지 않고 바로 겨룹니다."),
      ] },
      { cat: "ui", items: [
        t("플레이 탭에도 위쪽 헤더와 아래쪽 탭 바가 나옵니다. 대국 중에 다른 탭으로 가도 대국은 이어집니다."),
        t("스페셜 미니게임 목록을 한 줄에 한 게임씩 보여 주고, 게임마다 아이콘 색을 다르게 했습니다."),
        t("미니게임 보드와 기물에 지금 장착한 스킨을 씁니다."),
        t("좌표 인지 게임에서 정답은 초록, 오답은 빨강으로 반짝입니다. 틀려도 계속 시도할 수 있습니다."),
        t("나이트 경주에 상대 보드를 넣었습니다. 봇도 한 수씩 움직입니다."),
        t("미니게임 점수 아래에 라운드별 승패를 점으로 보여 줍니다."),
        t("아래쪽 탭 순서를 분석, 플레이, 퍼즐, 학습, 도감, 설정으로 바꿨습니다."),
        t("데스크톱 도감 탭의 오프닝 모식도 영역을 넓혔습니다."),
      ] },
      { cat: "fix", items: [
        t("분석 탭 공개 데이터 채택률(%)의 반올림 오차를 고쳤습니다. 소수점 둘째 자리까지 보여 줍니다."),
        t("모바일 분석 탭에 엔진 라인(상위 3줄)이 나오지 않던 문제를 고쳤습니다."),
        t("퍼즐 삭제 버튼이 듣지 않던 문제와 FEN 퍼즐 이름 변경이 저장되지 않던 문제를 고쳤습니다."),
        t("같은 원인으로 실패하던 계정 탈퇴, 채팅 메시지 수정과 대화 삭제, 실시간 대국 대기열과 초대 취소도 이제 제대로 됩니다."),
        t("내 퍼즐이 오늘의 퍼즐로 뽑혀도 알림이 오지 않던 문제를 고쳤습니다."),
        t("퍼즐 만들기 1단계에서 PGN, FEN을 넣고 '확인'을 눌러도 반응이 없던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.4.9", date: "2026.9.9",
    summary: t("일일 퍼즐을 커뮤니티 퍼즐에서 자동으로 뽑고, FEN 퍼즐에 이름을 붙이고, 분석 탭 보드를 키웠습니다."),
    highlight: { kind: "icon", Icon: Zap, color: T.brassHi, label: t("일일 퍼즐을 커뮤니티에서 자동으로 뽑고, FEN 퍼즐 이름을 정해 보여 주며, 분석 탭 보드를 키우고 흔들림을 잡았습니다.") },
    sections: [
      { cat: "feature", items: [
        t("FEN 퍼즐 이름을 만든 사람과 개발자가 직접 정할 수 있습니다. 수 설명과 같은 금칙어 검사를 거칩니다."),
        t("FEN 퍼즐 풀이 카드에 FEN 코드를 보여 주고, 누르면 학습 탭에서 그 포지션을 엽니다."),
        t("일일 퍼즐을 뽑는 방식을 바꿨습니다. 오프닝 테마를 미리 등록하는 대신, 공개된 커뮤니티 퍼즐 가운데 아직 뽑히지 않았고 인기 점수가 가장 높은 퍼즐을 매일 고릅니다."),
        t("내 퍼즐이 일일 퍼즐로 뽑히면 알림과 함께 OC 나이트 코인을 줍니다. 접속하지 않은 동안 뽑혔다면 다음 접속 때 '받기' 팝업이 뜹니다."),
      ] },
      { cat: "ui", items: [
        t("분석 탭 메인 보드가 모바일에서 360px로 고정되던 문제를 고쳤습니다. 카드 폭에 맞춰 커지고, 보드 아래 버튼도 커졌습니다."),
        t("퍼즐 카드의 레이팅 배지를 풀이 카드와 같은 모양으로 맞췄습니다."),
        t("퍼즐 테마 카드 배경에 있던 장식용 수 기호를 없앴습니다."),
        t("퍼즐 풀이 카드의 제작자 아이디를 키우고, 누르면 프로필로 갑니다."),
        t("퍼즐 풀이 카드의 코치 말풍선 토글을 없앴습니다. 기본으로 숨기고 설정 탭에서만 바꿉니다."),
        t("채팅 말풍선에 최대 폭을 두고 자동으로 줄을 바꿉니다."),
        t("/user 페이지의 친구 요청 상태 문구를 없애고 아이콘만 보여 줍니다."),
        t("설정 탭 개발자 패널의 '2주 오프닝 테마' 등록 화면을 자동 선정 내역 확인과 즉시 실행 버튼으로 바꿨습니다."),
      ] },
      { cat: "perf", items: [
        t("채택률 상위 후보 수의 공개 데이터 통계를 누르기 전에 미리 불러 둡니다."),
        t("일일 퍼즐이 기존 커뮤니티 퍼즐 데이터를 그대로 써서, 기기에서 엔진을 다시 돌리지 않습니다."),
        t("Stockfish 18 엔진 파일을 외부 저장소로 옮겨 배포 용량을 줄였습니다."),
      ] },
      { cat: "ux", items: [
        t("공개 데이터 통계가 오기 전에는 판수, 채택률 자리에 로딩 표시가 나옵니다."),
        t("채팅 블라인드 대국에서 같은 사람이 연달아 수를 입력하지 못하게 막았습니다."),
      ] },
      { cat: "fix", items: [
        t("분석 탭의 판수(a/b) 표기가 말줄임으로 잘리고 채택률 오른쪽 여백이 모자라던 문제를 고쳤습니다."),
        t("평가 막대와 엔진 라인이 나타나고 사라질 때 보드가 흔들리던 문제를 고쳤습니다. 높이를 고정했습니다."),
        t("엔진 라인이 생기거나 순위가 바뀔 때 보드가 흔들리던 문제와, 수 블록 키워드 개수에 따라 보드 크기가 달라지던 문제를 고쳤습니다."),
        t("평가 막대의 '탐색 상태' 말풍선이 나오지 않던 문제를 고쳤습니다."),
        t("일일 퍼즐 팝업이나 풀이 카드에서 집중 분석에 들어갔다 나오면 학습 탭 첫 화면으로 가던 문제를 고쳤습니다. 들어오기 전 화면으로 돌아갑니다."),
        t("퍼즐 카드의 수 재생 애니메이션에서 기물을 잡는 순간이 보이지 않던 문제를 고쳤습니다."),
        t("FEN 퍼즐에서 컴퓨터가 응수할 때 모든 기물이 잠깐 보이던 문제와, 풀이 카드의 FEN 코드를 처음 누르면 반응이 없던 문제를 고쳤습니다."),
        t("짧고 단순한 퍼즐의 레이팅이 지나치게 높게 매겨지던 문제를 줄였습니다. 기물 수의 비중을 낮추고, 라인 길이와 응수 갈래 수의 비중을 높였습니다."),
        t("채팅 블라인드 대국에서 /draw가 상대 동의 없이 무승부로 처리되던 문제를 고쳤습니다."),
        t("소개 페이지 버전 기록에 빠져 있던 v0.4.8 항목을 채웠습니다."),
      ] },
    ],
  },
  {
    version: "0.4.8", date: "2026.9.6",
    summary: t("채팅 블라인드 대국을 넣고, FEN 모드 리뷰를 되살리고, 리뷰 카드를 통일했습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("채팅으로 두는 블라인드 대국을 넣고, FEN 모드 리뷰를 되살리고, 리뷰 카드를 통일했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("채팅 블라인드 대국을 넣었습니다. '1.e4'처럼 수 번호를 붙인 SAN을 보내면 시작하고, 차례에 맞는 합법 수만 받습니다. 체크메이트와 무승부를 자동으로 판정하고 /resign, /draw, /eval을 지원합니다."),
        t("블라인드 대국 중에는 뒤에서 depth를 높여 가며 분석합니다. /eval을 입력하면 그때까지 계산한 평가치와 depth를 보여 줍니다."),
      ] },
      { cat: "fix", items: [
        t("학습 탭 FEN 모드에서 대국 리뷰(/review)로 들어가는 기능을 되살렸습니다."),
        t("채팅 입력창에 '/'만 쳐도 쓸 수 있는 명령어를 안내합니다."),
        t("퍼즐 컨트롤 센터의 손상 검사를 강화했습니다. 트리와 라인 구조는 멀쩡해도 수순이 불법인 퍼즐까지 찾아냅니다."),
      ] },
      { cat: "ui", items: [
        t("채팅 리뷰 카드의 외부 사이트 대국 표시를 /user 프로필의 외부 사이트 통계 행과 같게 맞췄습니다."),
      ] },
    ],
  },
  {
    version: "0.4.7", date: "2026.9.5",
    summary: t("실시간 대국 무승부와 재대국, 수 설명 좋아요, 싫어요를 넣었습니다."),
    highlight: { kind: "icon", Icon: Wrench, color: T.brassHi, label: t("실시간 대국 무승부와 재대국, 수 설명 좋아요, 싫어요를 넣고 여러 버그를 고쳤습니다.") },
    sections: [
      { cat: "feature", items: [
        t("실시간 대국에 무승부 제안을 넣었습니다. 상대가 봇이 아니면 '다시 설정' 대신 무승부 제안 버튼이 나오고, 제안받은 쪽은 아래쪽 알림에서 수락하거나 거절합니다."),
        t("실시간 대국 중에 나가려고 하면 바로 기권 처리하지 않고 확인 창을 띄웁니다."),
        t("대국 결과 팝업의 '재대국' 버튼이 작동합니다. 봇과는 같은 조건으로 바로 시작하고, 실시간 대국은 상대에게 신청합니다."),
        t("채팅 이모티콘 상자를 키웠습니다. MILKU와 KOKOA 이모티콘 12개씩을 한 판(6×4)에서 고릅니다."),
        t("수 설명에 좋아요, 싫어요를 누를 수 있고, 인기순, 오래된 순, 최신순으로 정렬합니다."),
        t("개발자 도구 '퍼즐 컨트롤 센터'를 넣었습니다. 손상된 퍼즐을 한꺼번에 검사해 지우고, 번호를 지정한 퍼즐을 관리합니다."),
      ] },
      { cat: "ui", items: [
        t("수 키워드(TOP LEVEL 등) 설명 말풍선을 키워드 옆에 꼬리를 달아 띄웁니다."),
        t("OC 나이트 코인 아이콘을 바꿨습니다."),
      ] },
      { cat: "fix", items: [
        t("분석 탭 체스보드가 수를 둘 때마다 살짝 흔들리던 문제를 고쳤습니다. 크기를 고정했습니다."),
        t("위쪽 헤더 버튼의 테두리가 잘리던 문제를 고치고, 프로필 버튼 높이를 알림 버튼과 맞췄습니다."),
        t("이미 친구인 사람의 프로필에서는 '친구 요청' 버튼이 나오지 않습니다."),
        t("친구 요청 문구가 길어지면 /user 페이지 요소가 밀리던 문제를 고쳤습니다."),
        t("받을 사람 아이디에 대문자가 있으면 퍼즐 작성자 넘기기가 실패하던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.4.6", date: "2026.9.4",
    summary: t("/play 앙파상 버그를 고치고, 표준 시작 위치로 고정하고, 친구 초대 링크와 새 프로필을 넣었습니다."),
    highlight: { kind: "icon", Icon: Wrench, color: T.brassHi, label: t("/play 앙파상 버그를 고치고, 친구 초대 링크와 프로필, 채팅을 개선했습니다.") },
    sections: [
      { cat: "security", items: [
        t("/play는 항상 표준 시작 위치에서만 시작합니다. 보드 편집이나 FEN, PGN 불러오기로 위치가 달라지면 PLAY 버튼이 꺼집니다."),
      ] },
      { cat: "fix", items: [
        t("보드 편집기에서 앙파상이 가능한 포지션을 만들고 /play를 열면 앙파상이 잘못 적용되던 문제를 고쳤습니다."),
        t("이미지 스캔 모델 이름이 바뀌어도 자동으로 다른 모델로 넘어갑니다."),
        t("'푼 퍼즐' 카드에 좋아요, 리포스트, 공유 버튼이 없고 눌러도 이동하지 않던 문제를 고쳤습니다."),
        t("채팅방 고정은 한 번에 하나만 할 수 있습니다."),
        t("개발자가 다른 사람의 퍼즐을 지우지 못하던 문제와 퍼즐 작성자 넘기기, 회수가 실패하던 문제를 고쳤습니다."),
        t("외부 사이트 대국 리뷰의 오프닝 이름이 사이트의 다른 곳과 다르던 문제를 고쳤습니다."),
        t("퍼즐 탭 말풍선이 화면 가장자리에서 잘리던 문제를 고쳤습니다."),
        t("퍼즐을 오프닝, 미들게임, 엔드게임으로 나누는 기준을 조정했습니다."),
        t("프로필 버튼 정렬과 /user 티어 여정 화면이 겹치던 문제를 고쳤습니다."),
        t("/analysis와 /learn 주소가 서로 뒤바뀌어 있던 문제를 고쳤습니다."),
        t("학습 탭에 처음 들어갈 때 화면이 순간적으로 확대되던 문제를 고쳤습니다."),
        t("공개 데이터 통계를 서버에 캐시합니다. 학습 탭 채택률 애니메이션이 시작되기까지 걸리던 5~10초를 크게 줄였습니다."),
      ] },
      { cat: "feature", items: [
        t("친구 초대 링크를 개선했습니다. 전체 링크를 보여 주고, 복사 버튼 아래에 공유 버튼을 두었습니다."),
        t("채팅 프로필 사진에 접속 중 표시를 넣었습니다."),
        t("퍼즐 정렬에 '인기순'을 넣었습니다. 좋아요, 리포스트, 공유를 사람 단위로 합쳐 점수를 매깁니다."),
        t("학습, 집중 분석, 도감의 수 키워드(NORMAL, TOP LEVEL 등)를 누르면 뜻을 말풍선으로 보여 줍니다."),
        t("사용자 검색에서 앞글자만 쳐도 후보가 바로 나옵니다. '#MID' 9자를 다 입력하지 않아도 됩니다."),
      ] },
      { cat: "ui", items: [
        t("MID를 프로필 사진 아래에 '#ABCDE1234' 형태로 보여 줍니다."),
        t("'푼 퍼즐'을 가로로 넘겨 모두 볼 수 있습니다."),
        t("위쪽 헤더에 금색 경계선을 넣고, 버튼 높이와 정렬을 맞췄습니다."),
        t("학습 탭 수 블록의 채택률 게이지 폭을 줄이고, 판수와 채택률 사이 간격을 넓혔습니다."),
        t("도감 오프닝 모식도의 수 블록 상세 카드를 두 배로 키웠습니다."),
        t("설정 탭에 개발진 블록을 넣었습니다. 왕관 아이콘을 없애고 개발자, 공동 개발자 표시를 아이콘으로 바꿨습니다."),
        t("십각형 티어 이미지를 키우고 꼭짓점을 둥글게 다듬었습니다. 티어 여정 화면은 화면 전체 비율로 보여 줍니다."),
        t("채팅방 위쪽의 프로필 사진과 아이디를 1.5배로 키우고, 누르면 프로필로 갑니다."),
        t("채팅 리뷰 공유 카드를 프로필 '최근 대국' 행과 같은 비율로 바꿨습니다. /help는 명령어 목록 카드로 남깁니다."),
        t("설정 탭 프로필 카드의 '문제 a/b개 정답' 문구를 없앴습니다."),
        t("/user 페이지의 순위 배지와 국적 상자를 없앴습니다. 데스크톱에서는 티어와 퍼즐 레이팅을 왼쪽 사용자 정보 아래에 늘 보여 줍니다."),
      ] },
    ],
  },
  {
    version: "0.4.5", date: "2026.9.3",
    summary: t("매칭 대기 화면에 궤도 애니메이션을 넣고, 상대 찾기가 곧바로 패배로 끝나던 버그를 고쳤습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brilliant, label: t("매칭 대기 화면에 궤도 애니메이션을 넣고, '대국 상대 찾기'가 곧바로 패배로 끝나던 버그를 고쳤습니다.") },
    sections: [
      { cat: "feature", items: [
        t("매칭 대기 화면의 궤도 애니메이션을 다듬었습니다. 반지름이 다른 궤도 위를 수 아이콘이 천체처럼 돌고, 구성은 직전 대국을 반영합니다."),
      ] },
      { cat: "fix", items: [
        t("'동작 줄이기' 설정을 켜면 궤도 애니메이션이 멈추던 문제를 고쳤습니다."),
        t("도감 탭이 오프닝 정보를 한꺼번에 요청해 오류가 되풀이되던 문제를 고쳤습니다."),
        t("'대국 상대 찾기'를 누르면 대기 화면 없이 곧바로 '패배' 화면이 뜨던 문제를 고쳤습니다."),
        t("대기열에서 기다리는 중에 '대기열 합류에 실패했어요' 오류가 뜨던 문제를 고쳤습니다."),
        t("서로 동시에 친구 요청을 보내 자동으로 친구가 되면, 먼저 보낸 사람에게도 알림을 보냅니다."),
        t("상대가 오래 생각하는 동안 새로고침하거나 다른 화면에 갔다 오면 기권 처리되던 문제를 고쳤습니다."),
        t("결과 팝업의 '대국 리뷰 보기' 버튼이 반응하지 않던 문제를 고쳤습니다."),
        t("체크메이트로 끝난 대국에서 상대가 결과를 확인하지 않고 나가면 '대국 상대 찾기'가 끝난 대국으로 돌아가던 문제를 서버에서 고쳤습니다."),
        t("친구 검색창에 #MID로 찾는 방법을 안내합니다."),
        t("일부 화면의 글꼴이 IBM Plex Sans KR이 아니던 문제를 고쳤습니다."),
      ] },
      { cat: "ui", items: [
        t("'대국 리뷰 보기' 버튼을 연두색 바탕에 흰 별 아이콘으로 바꿨습니다."),
        t("학습 탭 수 블록에서 공개 데이터 대국 수 통계가 숫자가 올라가는 애니메이션으로 나옵니다. 채택률은 소수점 둘째 자리까지 보여 줍니다."),
      ] },
    ],
  },
  {
    version: "0.4.4", date: "2026.9.2",
    summary: t("퍼즐 만들기의 핵심 버그를 고치고, 언더프로모션, MID 친구 초대 링크, 프로필 페이지를 넣었습니다."),
    highlight: { kind: "icon", Icon: Wrench, color: T.brassHi, label: t("퍼즐 만들기 핵심 버그 수정과 함께 언더프로모션, MID 친구 초대 링크, 프로필 페이지를 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("집중 분석에서 실수, 부정확한 수, 탁월한 수의 '퍼즐 만들기'를 누르면 퍼즐 카드로 바로 들어갑니다."),
        t("계정 센터의 MID(회원 번호) 형식을 영문 5자리와 숫자 4자리(예: ABCDE1234)로 정했습니다."),
        t("사용자 검색창에서 '#MID'로 찾을 수 있습니다."),
        t("계정 센터에 친구 초대 링크를 넣었습니다."),
        t("다른 사용자의 프로필을 고유 주소(openchess.kr/user/회원번호) 페이지로 보여 줍니다."),
        t("/play 대국이 끝나면 결과 팝업이 뜹니다. 결과와 이유, 상대 정보, 코치 한마디, 대국 리뷰 버튼이 들어 있습니다."),
      ] },
      { cat: "ui", items: [
        t("퍼즐 카드 배지(오프닝, PGN, 국면, FEN)를 한데 모으고, 6자리 번호는 왼쪽, 레이팅은 오른쪽, 공유 버튼은 오른쪽 아래에 두었습니다."),
        t("프로필 페이지를 데스크톱에서 2단으로 배치했습니다. 접속 중인 사용자는 사진 테두리에 물결이 퍼집니다."),
        t("/play 매칭 대기 화면을 전체 화면 전용 화면으로 바꿨습니다."),
        t("/play 친구 목록을 드롭다운 대신 늘 펼쳐 둡니다."),
      ] },
      { cat: "fix", items: [
        t("새 포지션인데도 '이미 있는 퍼즐'이라며 거부되던 퍼즐 만들기의 핵심 문제를 고쳤습니다."),
        t("퍼즐을 풀다가 폰이 마지막 줄에 닿으면 승격할 기물(퀸, 룩, 비숍, 나이트)을 고를 수 있습니다."),
        t("채팅 '/play 3' 명령이 반응하지 않던 문제를 고쳤습니다. 시간을 잘못 입력하면 안내를 보여 줍니다."),
        t("실시간 대국 중에 새로고침하거나 다른 화면에 갔다가 /play로 돌아오면 대국을 이어서 둡니다."),
        t("실시간 대국에서 수가 서버에 반영되지 않고 화면만 어긋나던 문제를 고쳤습니다."),
        t("방금 만든 퍼즐의 작성자 표시가 비어 있던 문제를 고쳤습니다."),
        t("끝나지 않은 실시간 대국이 남아 /play에 들어가도 매칭 화면으로 가지 못하던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.4.3", date: "2026.8.31",
    summary: t("소셜 로그인과 계정 센터를 넣고 /play를 새로 설계했습니다."),
    highlight: { kind: "icon", Icon: Shield, color: T.brassHi, label: t("소셜 로그인과 계정 센터(MID)를 넣고 /play를 새로 설계했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("소셜 로그인을 넣었습니다."),
        t("계정 센터를 넣었습니다. 로그인 수단(이메일, 소셜 계정)을 연결하거나 해제하고, 로그아웃과 계정 탈퇴를 할 수 있습니다. 헤더의 프로필 메뉴와 설정 탭에서 들어갑니다."),
        t("/play 설정 화면을 새로 설계했습니다. 불릿, 블리츠, 래피드, 스탠더드 시간 설정을 한 화면에 모았습니다."),
        t("'친구와 플레이하기'를 드롭다운 대신 펼쳐지는 카드 목록으로 바꿨습니다."),
        t("친구에게 대국을 신청하면 사이트 어디에 있든 위쪽에 알림 배너가 뜨고, 채팅에도 카드로 남습니다."),
        t("실시간 대국 매칭 대기 화면에 레이더 애니메이션과 기다린 시간을 보여 줍니다."),
        t("/faq 페이지를 만들었습니다. 설정 탭의 '문의 / FAQ' 카드에서 들어갑니다."),
      ] },
      { cat: "ux", items: [
        t("30분 동안 활동이 없으면 자동으로 로그아웃되던 규칙을 없앴습니다. 같은 기기에서는 로그인이 유지됩니다."),
        t("채팅 명령어 미리보기는 정확히 '/help'를 입력했을 때만 보여 줍니다."),
      ] },
      { cat: "ui", items: [
        t("퍼즐 카드 높이를 고정했습니다."),
      ] },
      { cat: "fix", items: [
        t("친구 초대를 수락하면 실제 상대 대신 기기 안의 봇과 대국하던 문제를 고쳤습니다."),
        t("방치된 실시간 대국 때문에 무작위 매칭이 응답 없는 상대와 이어지던 문제를 고쳤습니다."),
        t("학습 탭 이미지 스캔의 불러올 곳 선택 메뉴가 반응하지 않던 문제를 고쳤습니다."),
        t("'내 파일에서 선택'을 누르면 사진 앱이 열리던 문제를 고쳤습니다."),
        t("기물 희생하기 테마 퍼즐이 저장되지 않던 문제를 고쳤습니다. 고른 수의 바로 앞 수는 컴퓨터가 자동으로 둡니다."),
        t("실시간 대국에서 신청을 받아들이거나 재대국할 때 화면이 멈추던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.4.2", date: "2026.8.30",
    summary: t("/play 실시간 대국과 접속 중 표시를 넣었습니다."),
    highlight: { kind: "icon", Icon: Users, color: T.brassHi, label: t("/play 실시간 대국(무작위 매칭, 친구 초대)과 실시간 접속 표시를 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("/play 실시간 대국을 넣었습니다. 무작위 매칭이나 친구 목록에서 상대를 고릅니다."),
        t("봇 대국과 실시간 대국 모두 위쪽에서 시간 설정(불릿, 블리츠, 래피드, 클래식, 무제한)을 고릅니다."),
        t("친구와 프로필 카드에 실시간 접속 여부(초록 점)와 최근 접속 시간을 보여 줍니다. 외부 사이트 최근 접속 시간도 함께 나옵니다."),
        t("프로필 카드에서 외부 사이트 통계를 고르면 사진, 아이디, 소개, 국적, 시간 규정별 레이팅을 그 사이트 기준으로 보여 줍니다."),
        t("퍼즐을 공개, 비공개로 정할 수 있습니다. 만든 뒤에도 풀이 화면에서 바꿀 수 있습니다."),
        t("퍼즐 시작 포지션(오프닝, 미들게임, 엔드게임) 배지를 달고, 정렬과 필터 기준으로도 씁니다."),
        t("/about 첫 화면에 스크롤하면 움직이는 큰 타이포그래피 문구를 넣었습니다."),
      ] },
      { cat: "ui", items: [
        t("퍼즐 카드와 풀이 화면의 좋아요, 리포스트, 공유 버튼을 왼쪽에 모으고 순서를 맞췄습니다."),
        t("학습 탭 PLAY 버튼 디자인을 통일했습니다."),
        t("프로필 카드의 칭호 표시를 없앴습니다. 칭호를 얻을 때 뜨는 축하 팝업은 그대로입니다."),
      ] },
      { cat: "fix", items: [
        t("이미지 스캔이 늘 실패하던 문제를 고쳤습니다."),
        t("이미지 스캔에서 '내 파일에서 선택'을 누르면 사진 앱이 열리던 문제를 고쳤습니다."),
        t("모바일에서 말풍선과 드롭다운이 화면 가장자리에서 잘리던 문제를 고쳤습니다."),
        t("퍼즐 만들기 마법사에서 기물 희생하기 테마를 고르면 3단계 미리보기가 그 수 직전의 위치를 보여 줍니다."),
      ] },
    ],
  },
  {
    version: "0.4.1", date: "2026.8.28",
    summary: t("소개 페이지를 새로 디자인하고, 버전 표시 버그를 고치고, FEN 퍼즐, 리뷰, 퍼즐 레이팅, 새 퍼즐 탭을 넣었습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("/about 페이지를 새로 디자인하고, 버전 표시 버그를 고치고, FEN 퍼즐, 리뷰를 일반 대국과 같게 맞추고, 퍼즐 레이팅과 새 퍼즐 탭을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("게임 리뷰와 분석 탭에서 FEN(임의 포지션)으로 시작해도 최선, 탁월, 유일한 수 판정을 일반 대국과 똑같이 합니다."),
        t("모든 퍼즐에 시작 포지션의 FEN 코드를 붙였습니다."),
        t("공개 퍼즐 레이팅을 넣었습니다. 라인을 끝까지 풀면 오르고 틀리면 내려가며, 프로필 카드에 나옵니다."),
        t("퍼즐 탭을 새로 꾸몄습니다. 추천, 미해결, 해결 완료 3분할과 오프닝별 가로 스크롤을 없애고, 난이도에 맞는 순서로 보여 주는 목록을 들였습니다."),
        t("퍼즐 만들기를 분석 탭 보드 편집기에서 퍼즐 탭으로 옮기고, '퍼즐 풀기/퍼즐 만들기' 선택 상자를 넣었습니다."),
        t("퍼즐 만들기에서 고른 외부 사이트 대국에 '선택됨' 표시를 합니다."),
        t("유산 만들기 화면을 퍼즐 만들기 마법사와 같은 배치로 맞췄습니다."),
        t("퍼즐을 만든 사람은 풀이 화면 2페이지(모식도)에서 자기 퍼즐을 지울 수 있습니다. 지우기 전에 한 번 더 확인합니다."),
        t("이미지 스캔이 PGN 기보와 FEN 코드 사진(책, 스크린샷, 메모)도 읽어 냅니다."),
        t("집중 분석에서 탁월한 수(희생)일 때 금색 화살표를 없애고, 희생된 기물이 공격받는 빨간 화살표를 보여 줍니다."),
        t("PLAY 버튼을 넣었습니다. 학습 탭 보드 아래 뒤집기, 초기화, 뒤로, 앞으로 버튼과 같은 줄에 있고, 지금 보드로 대국을 시작합니다."),
        t("PLAY 페이지 위쪽에 로고를, 보드 아래 내 정보 줄에 프로필 사진과 아이디를 보여 줍니다."),
      ] },
      { cat: "ui", items: [
        t("/about 첫 화면(히어로)을 새로 디자인하고 '기능 둘러보기' 버튼을 넣었습니다."),
        t("퍼즐 카드를 세로로 늘리고, 미리보기 보드를 카드 폭에 맞는 정사각형으로 키웠습니다."),
        t("퍼즐 탭 정렬 화면을 정리했습니다. 검색창 옆 깔때기 아이콘에서 정렬 기준(추천순, 최신순, 레이팅순)을 고릅니다."),
        t("PGN, FEN 퍼즐은 레이팅 배지 왼쪽에 눈에 띄게 표시합니다."),
        t("퍼즐 레이팅 아이콘을 아래쪽 탭의 퍼즐 아이콘과 같게 맞췄습니다."),
        t("'번호로 풀기', 오프닝, 작성자 검색창, 필터 버튼의 높이를 맞췄습니다."),
        t("퍼즐 풀이 화면의 작성자 표시에서 '제작, '을 빼고 아이디만 보여 줍니다."),
        t("학습 탭 수 블록의 키워드를 한 줄로 보여 주고, 넘치면 천천히 흘러가게 했습니다."),
      ] },
      { cat: "fix", items: [
        t("화면 구석과 /about에 나오는 버전 번호가 실제 배포 버전보다 늦던 문제를 고쳤습니다."),
        t("퍼즐 탭에서 퍼즐을 누르면 화면이 멈추던 문제를 고쳤습니다."),
        t("FEN으로 만든 퍼즐을 누르면 화면이 멈추던 문제를 고쳤습니다."),
        t("정렬, 필터 드롭다운과 말풍선이 화면 가장자리에서 잘리거나 잔상이 남던 문제를 고쳤습니다."),
        t("퍼즐 카드 레이팅 말풍선이 엉뚱한 자리에 잠깐 나타나던 문제를 고쳤습니다."),
        t("퍼즐 만들기 1단계에서 알아볼 수 없는 입력에는 '잘못된 기보 형식입니다.'라고 안내합니다."),
        t("게임 리뷰의 희생 경고 화살표에서 폰이 잡는 방향이 반대로 그려지던 문제를 고쳤습니다."),
        t("집중 분석 수 설명에서 수 번호 없는 SAN이 링크로 잡히던 문제를 고쳤습니다."),
        t("PLAY 페이지 봇이 '생각하는 중...'에서 멈추던 문제를 고쳤습니다."),
        t("레이팅 2800 봇이 나쁜 수를 자주 두던 문제를 고쳤습니다. 레이팅이 높을수록 최선의 수에 가깝게 둡니다."),
        t("퍼즐 삭제가 서버에서도 실제로 적용되도록 고치고, 다른 사람의 퍼즐을 지울 수 있던 권한 오류를 막았습니다."),
        t("집중 분석에서 다른 수로 옮긴 뒤 '←'를 누르면 홈이 아니라 바로 전 집중 분석으로 돌아갑니다."),
      ] },
    ],
  },
  {
    version: "0.4.0", date: "2026.8.28",
    summary: t("탭 이름을 바꾸고, 메인 퀘스트를 레슨 시스템으로 새로 짰습니다."),
    highlight: { kind: "icon", Icon: Compass, color: T.brassHi, label: t("메인 퀘스트를 전부 새로 짜고 레슨 시스템을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("탭 이름을 바꿨습니다. 예전 '학습'은 '분석'으로, 예전 '퀘스트'는 '학습'으로 부릅니다."),
        t("메인 퀘스트를 챕터 목록에서, 갈래가 있는 나무 모양 로드맵을 차례로 여는 '레슨' 시스템으로 바꿨습니다."),
        t("퍼즐 탭의 오프닝 검색과 작성자 검색을 검색창 하나로 합치고 정렬 옵션을 넣었습니다."),
        t("수 설명에 나온 수를 누르면 그 수까지 이동합니다."),
        t("퍼즐 카드와 오늘의 퍼즐 팝업의 기보에서 수를 누르면 집중 분석으로 들어갑니다."),
        t("검색, 친구, 채팅, 프로필 창 등을 브라우저 뒤로 가기로 닫을 수 있습니다."),
      ] },
      { cat: "fix", items: [
        t("여러 화면에서 따로 하던 수 등급 판정을 하나로 합치고, 탁월한 수 판정 규칙 일부를 보완했습니다."),
        t("퍼즐 탭에서 일일 퍼즐을 누르면 버벅이거나 멈추던 문제를 고쳤습니다."),
      ] },
      { cat: "ui", items: [
        t("퍼즐 카드와 일일 퍼즐 팝업 기보의 밑줄을 없애고, 분석 탭 아이콘을 바꿨습니다."),
      ] },
    ],
  },
  {
    version: "0.3.9", date: "2026.8.21",
    summary: t("데스크톱 리뷰 화면의 배치를 새로 짰습니다."),
    highlight: { kind: "icon", Icon: Rocket, color: T.brassHi, label: t("데스크톱 리뷰 화면의 배치를 새로 짰습니다.") },
    sections: [
      { cat: "feature", items: [
        t("게임 리뷰를 데스크톱 전체 화면 전용 배치로 바꾸고 체스보드를 키웠습니다."),
        t("리뷰 정확도 그래프를 새로 꾸몄습니다. 계산 중 안내, 확정 알림, 구간별 등급을 보여 줍니다."),
        t("체스판에서 기물을 끄는 조작을 다듬었습니다. 끄는 방향과 속도로 도착 칸을 판단합니다."),
        t("Stockfish 18(정식) 분석 엔진을 넣고 목록 맨 위에 두었습니다."),
      ] },
      { cat: "fix", items: [
        t("오프닝 이름을 고치면 그 오프닝의 퍼즐 이름에도 바로 반영합니다."),
        t("도감 오프닝 트리에 이론 수를 더하면 바로 반영합니다."),
        t("같은 수순으로 게임 리뷰를 다시 열어도 진입 애니메이션이 재생됩니다."),
        t("체스판 사진 스캔을 되살렸습니다."),
        t("일일 퀘스트의 외부 사이트 링크가 앱을 열지 못하던 문제를 고쳤습니다."),
      ] },
      { cat: "ui", items: [
        t("사이트 전체 글꼴을 IBM Plex Sans KR로 통일했습니다. 로그인하면 설정 탭에서 프로필 미리보기를 보여 줍니다."),
      ] },
    ],
  },
  {
    version: "0.3.8", date: "2026.8.19",
    summary: t("리뷰 진입 애니메이션과 정확도 체계를 새로 만들었습니다."),
    highlight: { kind: "icon", Icon: Zap, color: T.brassHi, label: t("리뷰 진입 애니메이션과 정확도 체계를 전면 개편했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("게임 리뷰 진입 화면을 새로 꾸몄습니다. 일러스트가 차례로 나타나고 수마다 등급 아이콘이 뜹니다."),
        t("리뷰 정확도 계산 방식을 새로 설계했습니다. 대국이 길수록 수 하나가 정확도에 미치는 영향을 줄였습니다. /about에 수식과 그래프를 소개하는 섹션을 넣었습니다."),
        t("리뷰 화면을 새로고침하면 보던 수에서 이어 봅니다."),
        t("프로필 소개글을 넣었습니다. 프로필 카드와 사용자 검색 결과에 나옵니다."),
        t("설정 탭에 '리뷰 설정' 카드를 넣었습니다. 리뷰 속도를 '더 빠르게'(depth=20)와 '더 정확하게' 중에서 고릅니다."),
        t("설정 탭에 '퍼즐 설정' 카드를 넣었습니다. LINE CLEAR, PUZZLE CLEAR 애니메이션과 퍼즐 풀이 중 코치 표시를 설정합니다."),
        t("프로필 카드 위쪽의 OpenChess, 외부 사이트 아이콘으로 통계를 바꿔 봅니다. 내 프로필 카드는 헤더의 내 아이디를 눌러 엽니다."),
        t("LINE CLEAR 배너를 PUZZLE CLEAR와 같은 디자인으로 맞췄습니다."),
      ] },
      { cat: "perf", items: [
        t("게임 리뷰에서 포지션마다 분석하는 시간을 늘려 복잡한 포지션의 정확도를 높였습니다."),
        t("체스판 사진 스캔의 인식률을 높였습니다."),
      ] },
      { cat: "ui", items: [
        t("라인, 퍼즐 클리어 배너에 전용 글꼴을 쓰고 화면 가운데에 띄웁니다. PUZZLE CLEAR 글자가 튕기는 연출을 넣었습니다."),
        t("모바일 리뷰의 엔진 라인 글자를 키우고 왼쪽에 맞췄습니다. 단계별 정확도 말풍선이 잘리던 문제를 고쳤습니다."),
        t("모바일에서 백과 흑의 정확도 그래프를 각각 다른 줄에 크게 보여 줍니다."),
        t("평가치 그래프의 0.0 점선을 더 눈에 띄게 했습니다."),
        t("설정 탭의 내 프로필 카드 위쪽 라벨에 내 아이디를 보여 줍니다."),
      ] },
      { cat: "ux", items: [
        t("리뷰 요약 화면의 '기다리지 않고 바로 리뷰 시작' 버튼을 없앴습니다."),
        t("정확도 증감 숫자에 %를 붙이고, 백, 흑 정확도 상자 오른쪽 아래에도 보여 줍니다."),
      ] },
      { cat: "fix", items: [
        t("리뷰 페이지를 닫았다가 다시 열면 화면이 멈추던 문제를 고쳤습니다."),
        t("리뷰 진입 화면의 그래프가 특정 대국에서 멈췄다가 한꺼번에 그려지던 문제를 고쳤습니다."),
        t("평가치 그래프의 표시를 빠르게 끌면 엔진 라인이 멈추던 문제를 고쳤습니다."),
        t("정확도가 실제보다 높게 나오고 백, 흑 차이가 작게 나오던 문제를 고쳤습니다."),
        t("체크메이트로 끝난 대국의 리뷰에서 마지막 수 아이콘이 '분석 중'에 멈춰 있던 문제를 고쳤습니다."),
        t("같은 대국을 다시 열면 정확도가 조금씩 달라지던 문제를 고쳤습니다."),
        t("일부 포지션의 분석이 실패해 정확도 계산에서 빠지던 문제를 줄였습니다."),
        t("LINE CLEAR와 PUZZLE CLEAR 애니메이션이 겹치던 문제를 고쳤습니다."),
        t("무난한 수가 대부분인 대국에서 블런더 하나로 정확도가 지나치게 떨어지던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.3.7", date: "2026.8.18",
    summary: t("퍼즐을 누르면 흰 화면이 뜨던 오류를 고쳤습니다."),
    highlight: { kind: "icon", Icon: Wrench, color: T.brassHi, label: t("퍼즐을 누르면 흰 화면이 뜨던 오류를 고쳤습니다.") },
    sections: [
      { cat: "fix", items: [
        t("퍼즐 탭에서 퍼즐을 누르면 흰 화면이 뜨며 사이트가 멈추던 문제를 고쳤습니다."),
        t("헤더 로고 아래 버전 표기가 실제 배포 버전보다 늦던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.3.6", date: "2026.8.18",
    summary: t("기보에서 수를 눌러 이동하는 기능과 라인, 퍼즐 클리어 애니메이션을 넣었습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("기보에서 수를 눌러 이동하는 기능과 라인, 퍼즐 클리어 애니메이션을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("퍼즐 풀이 화면, 일일 퍼즐 팝업, 도감 오프닝 트리의 기보에서 수를 누르면 그 수순이 들어간 학습 탭으로 갑니다."),
        t("라인을 깨면 LINE CLEAR 배너가, 퍼즐을 모두 깨면 별 3개와 PUZZLE CLEAR 연출이 나옵니다."),
        t("퍼즐 탭에 오프닝, 작성자 필터를 넣었습니다. 태그를 여러 개 고를 수 있습니다."),
        t("유산(Legacy) 블록에 좋아요를 누를 수 있습니다."),
        t("이론 수 이름을 바꾸면 그 이름을 앞에 붙여 쓰는 하위 오프닝 이름도 자동으로 바뀝니다."),
      ] },
      { cat: "ui", items: [
        t("학습 탭의 펜, 리뷰 버튼을 복사, 붙여넣기 버튼과 같은 크기와 간격으로 맞췄습니다."),
        t("채팅에 공유한 퍼즐 블록을 퍼즐 탭과 같은 카드 모양으로 바꿨습니다."),
        t("프로필 카드의 외부 사이트 레이팅 표기를 정리하고, 레이팅 변동 그래프에 '1일' 옵션을 넣었습니다."),
        t("모바일 리뷰 화면의 코치 말풍선을 줄이고 평가치 그래프를 넣었습니다."),
        t("왼쪽 위 OpenChess 로고를 누르면 openchess.kr로 갑니다."),
      ] },
      { cat: "ux", items: [
        t("퀘스트 탭에서 일일 퀘스트를 메인 퀘스트 위에 보여 줍니다."),
        t("학습 탭에서 둘 수 있는 수가 1~2개뿐인 포지션은 엔진 라인과 평가 바를 보여 주지 않습니다."),
        t("보드 편집기 이미지 스캔에서 이미 찍어 둔 사진(갤러리)을 고를 수 있습니다."),
      ] },
      { cat: "perf", items: [
        t("집중 학습의 오프닝 실수 분석을 빠르게 했습니다."),
      ] },
      { cat: "security", items: [
        t("다른 사람 이름으로 유산 좋아요를 누르거나 취소할 수 있던 권한 우회를 막았습니다."),
      ] },
    ],
  },
  {
    version: "0.3.5", date: "2026.8.16",
    summary: t("보드 편집기와 FEN 리뷰 자유 탐색을 넣었습니다."),
    highlight: { kind: "icon", Icon: Pencil, color: T.brassHi, label: t("보드 편집기와 FEN 리뷰 자유 탐색을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("학습 탭에 체스보드 편집기(펜 아이콘)를 넣었습니다. 팔레트에서 기물을 골라 놓거나 끌어서 옮깁니다."),
        t("보드 편집기에 이미지 스캔을 넣었습니다. 체스판 사진을 올리면(모바일은 카메라 촬영) 포지션을 알아봅니다."),
        t("FEN 포지션 리뷰에서도 보드를 직접 움직여 가상의 수를 자유롭게 따라가 볼 수 있습니다."),
        t("학습 탭 FEN 모드에서도 평가 바와 엔진 상위 줄을 보여 줍니다."),
        t("게임 리뷰가 설정 탭 '분석 엔진'에서 고른 엔진(Stockfish 18 Lite / 17.1)을 씁니다."),
        t("리뷰 티켓 제도를 없앴습니다. 게임 리뷰 횟수에 제한이 없습니다."),
      ] },
      { cat: "ui", items: [
        t("설정 탭 여기저기에 흩어져 있던 개발자 전용 도구를 한곳에 모았습니다."),
        t("(개발자 전용) 퍼즐 모식도에 라인 수를 더할 때 평가치 순으로 정렬된 후보 수에서 고릅니다."),
        t("퍼즐 풀이 화면의 '다음 라인 풀기' 버튼을 없앴습니다."),
        t("채팅 목록에서 알림을 끈 상대에게 알림 꺼짐 아이콘을 보여 줍니다."),
        t("학습 탭 FEN 모드의 스테일메이트와 3회 동형 반복 무승부 판정이 제대로 작동합니다."),
        t("학습 탭 보드 위의 '분석' 버튼을 연두색 별 모양 리뷰 버튼으로 바꿨습니다."),
        t("퍼즐 공유 링크를 openchess.kr/puzzle/(번호)-(라인) 형식으로 바꿨습니다."),
      ] },
      { cat: "fix", items: [
        t("채팅에 공유한 리뷰 카드에 openchess.kr/review/.. 주소를 넣고, 그 주소로 바로 들어갈 때 생기던 오류를 고쳤습니다."),
        t("내 퍼즐을 편집해 저장한 직후 다시 편집하면 실패하던 문제를 고쳤습니다."),
        t("유산 재생에서 유산 수가 나타난 뒤 위아래로 흔들리던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.3.4", date: "2026.8.13",
    summary: t("게임 리뷰 공유를 넣고 정확도를 다듬었습니다."),
    highlight: { kind: "icon", Icon: Share2, color: T.brassHi, label: t("게임 리뷰 공유를 넣고 정확도를 다듬었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("게임 리뷰 공유 버튼(모바일, 데스크톱)을 넣었습니다. 메신저나 SNS 같은 다른 앱으로 보낼 수 있습니다."),
        t("채팅 /review 명령어를 넣었습니다. '/review -recent'를 입력하면 가장 최근 외부 사이트 대국을 리뷰합니다."),
        t("채팅 대화 목록을 길게 누르면(데스크톱은 오른쪽 클릭) 고정하거나 고정을 풉니다."),
        t("퍼즐 라인을 깨면 자동으로 다음 라인으로 넘어갑니다."),
        t("새 퍼즐을 만드는 기준을 강화했습니다. 3점 이상의 기물 이득이 몇 수 뒤까지 유지되어야 합니다."),
        t("코치 코멘트에 체크메이트 전용 설명을 넣었습니다."),
        t("퍼즐 풀이 카드에 처음 만든 사람을 보여 줍니다."),
        t("게임 리뷰와 퍼즐 풀이 창의 고유 주소를 공유할 수 있습니다."),
        t("퍼즐 공유 시트에서 메신저나 SNS로 바로 공유합니다."),
        t("학습 탭 '수 설명' 개수 제한을 등급마다 다르게 적용합니다."),
      ] },
      { cat: "ui", items: [
        t("코치 코멘트에서 유일한 수, 탁월한 수 문장 끝에 기보 표기(!, !!)를 붙입니다."),
        t("유산 만들기, 전체 보기, 공유 창을 모바일에서 전체 화면으로 보여 줍니다."),
        t("채팅 메시지 수정, 삭제 메뉴의 위치를 바꿨습니다."),
        t("채팅에 공유한 유산 카드를 프로필 카드와 같은 디자인으로 맞췄습니다."),
        t("유산 재생 애니메이션에서 유산 수가 위에서 떨어지듯 나타납니다."),
        t("퍼즐 라인 버튼에서 푼 라인은 초록 ✓로, 풀고 있는 라인은 금색 테두리로 보여 줍니다."),
      ] },
      { cat: "perf", items: [
        t("게임 리뷰가 depth 20에 더 안정적으로 닿도록 시간 배분 방식을 바꿨습니다."),
      ] },
      { cat: "fix", items: [
        t("리뷰에서 수의 등급과 평가치가 늦게 뜨던 문제를 고쳤습니다."),
        t("집중 학습에서 탁월한 수가 처음에 좋은 수로 표시되던 문제를 고쳤습니다."),
        t("채팅 메시지 수정, 삭제가 실패하면 아무 안내 없이 되돌아가던 문제를 고쳤습니다."),
        t("유산 재생에서 타이핑 화면으로 바뀔 때 위치가 어긋나던 문제를 고쳤습니다."),
        t("일일 퀘스트의 외부 사이트 링크가 모바일에서 웹사이트로만 열리던 문제를 고쳤습니다."),
        t("리뷰한 대국이 '리뷰한 대국만' 필터에서 보이지 않던 문제를 고쳤습니다."),
        t("퍼즐을 틀렸을 때 상대가 응징하는 수가 보이지 않던 문제를 고쳤습니다."),
        t("유산 수가 다 나타나기 전에 주변 수가 무너지는 연출이 시작되던 문제를 고쳤습니다."),
        t("도감 오프닝 트리의 수 설명 카드가 화면 밖으로 잘리던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.3.3", date: "2026.8.12",
    summary: t("프로필에 유산(Legacy)을 들였습니다."),
    highlight: { kind: "icon", Icon: Gem, color: T.brassHi, label: t("프로필에 유산(Legacy)을 들였습니다.") },
    sections: [
      { cat: "feature", items: [
        t("프로필에 '유산'을 넣었습니다. 자랑스러운 대국의 한 수를 암석판에 룬 문자처럼 새겨 전시합니다."),
        t("퍼즐과 라인마다 난이도 레이팅(100~3000)을 매겼습니다. 수순 길이와 얽힌 기물 수 등을 반영합니다."),
        t("퍼즐 풀이 화면에 라인 번호를 고르는 버튼을 넣었습니다."),
        t("퍼즐 모식도에서 아직 풀지 않은 라인도 끝까지 모양을 확인할 수 있습니다."),
        t("기물 끌기 인식을 다듬어, 빠르고 대충 끈 움직임도 알아봅니다."),
        t("티어 리더보드에 경험치가 없는 계정도 보여 줍니다."),
        t("유산 재생을 넣었습니다. PGN 기보를 타이핑하는 연출 뒤에 체스보드로 재생하고, 재생한 모든 수의 등급 아이콘을 보여 줍니다."),
        t("유산을 어느 수부터 보여 줄지(지정한 수 앞 1~7수) 정할 수 있습니다."),
        t("유산 이력을 넣었습니다. 지워지거나 덮어쓴 유산을 '더보기'에서 볼 수 있습니다."),
        t("유산을 채팅으로 공유할 수 있습니다. 유산 블록에 공유(종이비행기) 아이콘을 넣었습니다."),
        t("학습 탭에 FEN을 붙여 넣으면 그 포지션부터 이어 두는 FEN 모드를 넣었습니다."),
        t("그랜드마스터 티어에 오르면 프로필 사진과 티어 로고의 십각형 테두리에 무지개 그라데이션이 들어갑니다."),
        t("일일 퀘스트의 오프닝 문구에 백, 흑 색을 표시합니다."),
      ] },
      { cat: "perf", items: [
        t("모바일에서 도감 오프닝 트리가 버벅이던 문제를 고쳤습니다. 화면에 보이는 블록만 그립니다."),
        t("빠르게 스크롤할 때 미리 그려 두는 블록 범위를 넓혔습니다."),
      ] },
      { cat: "ui", items: [
        t("퍼즐 모식도의 기본 배율을 조정하고, 평가치 숫자 대신 등급 이름을 보여 줍니다."),
        t("추천 퍼즐을 데스크톱에서도 한 줄 가로 스크롤로 보여 줍니다."),
        t("친구 창을 모바일에서 전체 화면으로 엽니다."),
        t("채팅 대화에 들어가면 위쪽에 뒤로 가기, 상대 프로필 사진, 아이디만 보여 줍니다."),
        t("유산 블록을 금색, 갈색의 둥근 사각형으로 바꿨습니다. 종류별로 세로 3열에 두고 같은 종류는 같은 줄에 놓습니다."),
        t("퀘스트 완료, 칭호 획득, 티어 승급 팝업의 제목 글꼴을 바꿨습니다."),
        t("도감 탭 모식도 위 안내 문구를 없애고, 도감 해금률을 소수점 둘째 자리까지 보여 줍니다."),
        t("퍼즐 탭 '일일 퍼즐' 글자 크기를 '추천 퍼즐'과 같게 맞추고, 아이콘을 달력으로 바꿨습니다."),
        t("유산 재생 화면을 정리했습니다. 배경, 안내 문구, 등급 이름, 서체를 기보 서체와 맞추고, 체스보드 칸이 반짝이는 연출을 넣었습니다."),
        t("데스크톱 프로필의 '자주 두는 첫 수' 크기를 고쳤습니다."),
        t("유산 블록의 편집(✎) 아이콘은 왼쪽 아래, 공유 아이콘은 오른쪽 아래에 두었습니다."),
      ] },
      { cat: "ux", items: [
        t("도감 오프닝 트리의 빈 공간에 들어가면 스크롤이 갑자기 빨라지던 현상을 줄였습니다."),
        t("유산 만들기에서 '외부 사이트 대국에서 선택'을 누르면 새 창 대신 아래에 최근 대국을 보여 줍니다."),
        t("도감 수 카드에서 오프닝 이름을 눌러 집중 학습에 들어갔다가 닫으면 도감 탭으로 돌아옵니다."),
        t("체스보드에서 기물이 있는 칸이면 어디를 눌러도 끌기를 시작합니다."),
        t("데스크톱에서는 오른쪽 클릭으로도 채팅 메시지 수정, 삭제 메뉴를 엽니다."),
      ] },
      { cat: "fix", items: [
        t("채팅 메시지 메뉴가 가려지거나 겹치던 문제를 고쳤습니다."),
        t("도감 오프닝 트리의 수 카드가 아래쪽 메뉴 위로 삐져나오던 문제를 고쳤습니다."),
        t("퍼즐 탭에서 기물 끌기가 잘 안 되던 문제를 고쳤습니다."),
        t("개발자가 추가한 이론 수가 도감 모식도에 나타나지 않던 문제를 고쳤습니다."),
        t("퍼즐 탭 티어 표시에서 그랜드마스터 별 개수가 티어 이름과 겹치던 문제를 고쳤습니다."),
        t("도감 오프닝 트리에 처음 들어갈 때 가운데 회로 칩 위치를 바로잡았습니다."),
        t("모바일에서 외부 사이트 링크가 늘 같은 방식으로 열리도록 고쳤습니다."),
        t("모바일에서 알림 카드와 수 아이콘 말풍선이 잘리던 문제를 고쳤습니다."),
        t("유산 수 아이콘의 금색 테두리 크기, 정렬, 겹침 문제를 고쳤습니다."),
        t("유산 수 뒤에 더 재생할 수가 없으면 체스보드 확대가 풀리지 않던 문제를 고쳤습니다."),
        t("채팅에서 퍼즐 '전달'이 실패하면 안내 문구를 보여 줍니다."),
      ] },
    ],
  },
  {
    version: "0.3.2", date: "2026.8.12",
    summary: t("도감 오프닝 트리를 새로 설계했습니다."),
    highlight: { kind: "icon", Icon: Compass, color: T.brassHi, label: t("도감 오프닝 트리를 완전히 새로 디자인했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("도감 오프닝 트리를 새로 설계했습니다. 블록이 겹치지 않고 모든 수에 오프닝 이름을 보여 줍니다."),
        t("오프닝 트리에서 수를 누르면 가운데에서 그 수까지 파란 선이 흐릅니다."),
        t("일일 퍼즐로 뽑힌 적 있는 퍼즐에는 뽑힌 날짜를 보여 줍니다."),
      ] },
      { cat: "ui", items: [
        t("채팅, 프로필, 검색 창을 모바일에서 전체 화면으로 엽니다."),
        t("집중 학습 화면의 평가치와 등급 글자색을 진한 크림색으로 바꿨습니다."),
        t("모바일 추천 퍼즐을 점선 테두리 안에서 한 줄 가로 스크롤로 보여 줍니다."),
        t("일일 퍼즐 캐러셀을 크림색 디자인으로 맞췄습니다."),
        t("말풍선(채팅 메시지 메뉴 포함)이 화면 가장자리에서 잘리던 문제를 고쳤습니다."),
        t("오프닝 트리의 끌기와 스크롤 속도를 높였습니다."),
        t("퍼즐 카드 격자의 크기를 맞췄습니다."),
        t("헤더의 친구, 채팅, 알림 배지가 가려지던 문제를 고쳤습니다."),
        t("스테일메이트와 3회 동형 반복 무승부는 기보 끝에 ½-½로 표시합니다."),
      ] },
      { cat: "fix", items: [
        t("아군 폰이 지키는 칸으로 가는 수를 잘못 판정하던 문제를 고쳤습니다."),
        t("퍼즐 풀이 중 정답을 맞힌 뒤에도 평가 막대가 계속 움직이던 문제를 고쳤습니다."),
        t("채팅에서 @아이디로 연 프로필 창이 닫아도 다시 열리던 문제를 고쳤습니다."),
        t("친구 목록에서 채팅을 시작하면 상대 프로필 사진이 나오지 않던 문제를 고쳤습니다."),
        t("오프닝 트리를 끄는 동안 화면이 튀던 문제를 고쳤습니다."),
        t("오프닝 트리의 일부 수에서 이름이 보이지 않거나 'Main Line'으로만 나오던 문제를 고쳤습니다."),
        t("채팅 목록에서 이미 읽은 대화에 안 읽음 표시가 남던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.3.1", date: "2026.8.10",
    summary: t("퍼즐 만들기와 검색을 빠르게 하고 마스터 통계 검색을 넣었습니다."),
    highlight: { kind: "icon", Icon: Zap, color: T.brassHi, label: t("퍼즐 만들기와 검색 속도를 크게 높였습니다.") },
    sections: [
      { cat: "feature", items: [
        t("마스터 통계에서 선수 이름으로 검색할 수 있고, 자동 완성을 지원합니다."),
        t("외부 사이트 통계에 리뷰한 대국만 모아 보는 체크박스를 넣었습니다."),
        t("퍼즐을 번호나 날짜로 찾을 때 아직 열어 보지 않은 퍼즐도 추천에 나옵니다."),
      ] },
      { cat: "perf", items: [
        t("마스터 대국 데이터를 정리해, 오프닝 초반일수록 다양하게, 깊이 들어갈수록 적게 보여 줍니다."),
        t("일일 퍼즐 캐러셀을 더 빨리 불러옵니다."),
        t("퍼즐 만들기와 검색 속도를 높였습니다."),
      ] },
      { cat: "ui", items: [
        t("'이 수가 두어진 마스터 대국'을 '마스터 통계'로 이름을 바꿨습니다."),
        t("일일 퍼즐 캐러셀 카드 간격을 고정하고, 일일 퍼즐 알림 팝업을 키웠습니다."),
        t("집중 학습 화면의 평가치와 등급을 수 이름 옆에 크림색으로 보여 줍니다."),
      ] },
      { cat: "fix", items: [
        t("집중 학습 '마스터 대국' 목록이 포지션과 상관없이 5판만 나오던 문제를 고쳤습니다."),
        t("마스터 통계의 정렬, 페이지 버튼이 반응하지 않던 문제를 고쳤습니다."),
        t("퍼즐 풀이 모식도의 블록이 겹치던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.3.0", date: "2026.8.9",
    summary: t("마스터 대국 데이터를 늘리고, 터치 끌기와 '수비자 제거' 전술 설명을 넣었습니다."),
    highlight: { kind: "icon", Icon: Crown, color: T.brassHi, label: t("마스터 대국 데이터를 대거 추가했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("실제로 유명한 오프닝 변형 233개(루이 로페즈 마셜, 시칠리안 나이도르프 6.Bg5 등)를 넣었습니다."),
        t("집중 학습 '마스터 대국' 목록에 GM 대국 수천 판을 넣었습니다."),
        t("모바일에서 터치로 기물을 끌어 옮길 수 있습니다."),
        t("코치에 '수비자 제거' 전술 코멘트를 넣었습니다."),
        t("엔진 분석 중 순위가 바뀌면 수 블록이 끊기지 않고 부드럽게 자리를 옮깁니다."),
      ] },
      { cat: "fix", items: [
        t("퍼즐에서 상대의 최선 응수 대신 다른 수가 남던 문제를 고쳤습니다."),
        t("퍼즐이 체크메이트까지 정확히 끝나도록 종료 조건을 보완했습니다."),
      ] },
      { cat: "perf", items: [
        t("퍼즐을 더 빨리 만듭니다."),
        t("게임 리뷰가 전체 분석이 끝나기를 기다리지 않고 수마다 채점 결과를 바로 보여 줍니다."),
      ] },
      { cat: "ui", items: [
        t("학습 탭 '수 설명'을 해설 상자 안에 합치고, 세로 화면에 맞춰 자동으로 바뀝니다."),
        t("OC 나이트 코인과 리뷰 티켓 아이콘을 키웠습니다."),
        t("본문 글자색을 갈색 톤으로 바꾸고 조금 더 굵게 했습니다."),
      ] },
    ],
  },
  {
    version: "0.2.9", date: "2026.8.4",
    summary: t("일일 퀘스트 완료 팝업과 리뷰 실시간 평가치를 넣었습니다."),
    highlight: { kind: "icon", Icon: Target, color: T.brassHi, label: t("일일 퀘스트 완료 팝업을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("게임 리뷰의 평가 막대가 실시간 엔진 1순위 평가를 따라 움직입니다."),
        t("일일 퀘스트 5개를 모두 끝내면 팝업이 뜹니다. 퀘스트 하나를 끝낼 때도 위쪽에 알림이 나옵니다."),
        t("티어 승급과 새 칭호 획득을 카드 모양 팝업으로 바꿨습니다. 시간이 지나거나 바깥을 누르면 닫힙니다."),
        t("사이트 기본 글꼴을 IBM Plex Sans KR로 바꿨습니다."),
        t("리뷰 티켓 사용 규칙을 정했습니다. 대국을 리뷰로 열 때마다 1장을 쓰고, 한 번 연 대국은 다시 볼 때 무료입니다."),
        t("개발자 전용 설정 화면을 한데 모았습니다. OC 코인, 리뷰 티켓, 경험치를 직접 조정합니다."),
        t("리뷰 티켓 아이콘 이미지를 바꾸고, 리뷰 로딩 화면에 삽화 3장을 차례로 보여 줍니다."),
        t("로그인한 사용자라면 누구나 학습 탭 '수 설명'을 쓸 수 있습니다."),
      ] },
      { cat: "perf", items: [
        t("학습 탭 엔진 분석을 깊게 했습니다. 첫 결과를 0.7초 만에 보여 준 뒤 5초 동안 더 깊이 탐색합니다."),
        t("게임 리뷰 화면에도 현재 포지션의 엔진 라인과 평가치를 보여 줍니다."),
      ] },
    ],
  },
  {
    version: "0.2.8", date: "2026.8.2",
    summary: t("MILKU와 KOKOA의 코멘트를 강화(MEC)했습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("MILKU와 KOKOA의 코멘트를 강화했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("MILKU와 KOKOA가 정석 수를 뺀 거의 모든 수에 구체적인 이유(MEC)를 설명합니다. 위협, 위협 대처, 과보호, 예방 수, 연결, 중첩, 교환, 재전개 등을 다룹니다."),
        t("퍼즐 풀이 중 코치 말풍선이 걸린 기물을 짚어 주는 실질적인 힌트를 줍니다."),
        t("애니메이션이 있는 설명(위협, 위협 대처, 과보호, 예방 수, 연결, 중첩)에 밑줄을 긋고, 누르면 해당 칸을 강조합니다."),
        t("기물이 걸렸을 때 정확한 칸 좌표를 알려 주고, 예방 수 설명에는 상대가 노리던 칸 좌표를 보여 줍니다."),
        t("체크메이트를 강제하는 수순에서는 메이트까지 남은 수를 알려 줍니다."),
        t("상대 기물을 단순히 되잡는 수는 '유일한 수'로 표시하지 않습니다."),
        t("탁월한 수 설명을 자세히 했습니다. 희생한 기물과 위험에 놓인 기물을 구분합니다."),
        t("게임 리뷰 자유 탐색 중 실제 기보의 수를 두면 다시 분석하지 않고 원래 결과를 보여 줍니다."),
        t("일일 퍼즐 캐러셀을 사용자가 그린 스케치대로 새로 짰습니다. 카드는 정사각형이고 체스보드는 약 3배 커졌습니다."),
        t("모바일 게임 리뷰에서 기보 줄을 밀어 넘길 수 있습니다."),
        t("퍼즐 풀이 화면에 코치 말풍선 보이기, 숨기기 버튼을 넣었습니다."),
        t("일일 퀘스트 알림 창 왼쪽 달력에 오늘의 퍼즐 포지션을 보여 줍니다."),
      ] },
      { cat: "perf", items: [
        t("일일 퍼즐 캐러셀 미리보기 보드를 더 빨리 불러옵니다."),
        t("엔진 추천 수 줄의 타이핑 애니메이션을 없애고, 계산한 수순을 바로 보여 줍니다."),
        t("엔진 해시 테이블을 키워, 짧은 시간에도 더 깊이 탐색합니다."),
        t("학습 탭 엔진 계산을 개선했습니다. 라인, 평가치, 아이콘을 먼저 보여 준 뒤 5초 동안 더 깊이 계산합니다."),
        t("'n수 후까지 탐색 중'의 depth 표시 오차를 고쳤습니다."),
      ] },
      { cat: "fix", items: [
        t("엔진 추천 수 줄이 2개만 나오고 늘어나지 않던 문제, 끝까지 나오지 않던 문제, 특정 수순(앙파상 포함)에서 끊기던 문제를 고쳤습니다."),
        t("엔진 추천 수 줄을 밀어도 반응하지 않던 문제를 고쳤습니다."),
        t("퍼즐 풀이 중 평가 막대가 0.00에서 멈추던 문제를 고쳤습니다."),
        t("일일 퍼즐 캐러셀 카드 모양이 스크롤 중에 바뀌던 문제와 마우스 클릭이 듣지 않던 문제를 고쳤습니다."),
        t("이기고 있는데도 교환을 피하라고 안내하던 문제를 고쳤습니다."),
        t("MILKU, KOKOA 코멘트의 조사(을/를, 이/가) 오류를 고쳤습니다."),
        t("'전체' 레이팅 그래프에서 대국이 적은 시간 규정이 수직선으로 그려지던 문제를 고쳤습니다."),
        t("퍼즐 창의 X 버튼을 누르면 사이트 전체가 멈추던 문제를 고쳤습니다."),
        t("게임 리뷰 기보 줄을 끌어 스크롤할 때 뻑뻑하던 문제를 고쳤습니다."),
        t("상대 기물을 잡는 수에 '재전개' 설명이 붙던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.2.7", date: "2026.7.29",
    summary: t("일일 퍼즐 캐러셀 화면을 넣었습니다."),
    highlight: { kind: "icon", Icon: Puzzle, color: T.brassHi, label: t("일일 퍼즐 캐러셀 화면을 넣었습니다.") },
    sections: [
      { cat: "ui", items: [
        t("일일 퍼즐 화면을 좌우로 넘기는 캐러셀로 새로 짜고 날짜를 고를 수 있게 했습니다."),
        t("일일 퍼즐 알림 창을 달력 다이어리 모양으로 바꿨습니다."),
      ] },
      { cat: "feature", items: [
        t("캐러셀에서 고른 날짜의 퍼즐 아래에 푼 사람 수를 보여 줍니다."),
        t("일일 퍼즐 이름을 다른 퍼즐과 같은 방식(예: 'Italian Game, 4.Ng5')으로 보여 줍니다."),
        t("일일 퍼즐에도 고유 번호를 붙였습니다. 채팅 공유와 '번호로 풀기'를 지원합니다."),
      ] },
      { cat: "fix", items: [
        t("엔진이 준비되기 전에 실제로 출제되지 않은 일일 퍼즐이 보이던 문제를 고쳤습니다."),
        t("채팅에서 '/puzzle 000000'으로 없는 번호를 보내면 아예 보내지지 않게 막았습니다."),
        t("퍼즐 모식도에서 푼 라인의 마지막 수가 '라인 N' 표시에 가려지던 문제를 고쳤습니다."),
        t("퍼즐 창에 들어가자마자 평가 막대가 작동합니다."),
        t("일일 퍼즐 캐러셀 카드를 눌러도 반응이 없던 문제를 고쳤습니다."),
        t("퍼즐 힌트가 단계마다 겹쳐 보이던 문제를 고쳤습니다. 1단계는 도착 칸, 2단계는 움직일 기물을 알려 줍니다."),
        t("리뷰 화면에서 수를 빠르게 넘기면 엔진 추천 수 줄이 중간에 끊기던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.2.6", date: "2026.7.28",
    summary: t("게임 리뷰 페이지를 되살리고, 탁월한 수 판정을 보완하고, 외부 사이트 통계를 개선했습니다."),
    highlight: { kind: "icon", Icon: Wrench, color: T.brassHi, label: t("게임 리뷰 페이지를 되살렸습니다.") },
    sections: [
      { cat: "fix", items: [
        t("게임 리뷰(/review)에 들어가면 흰 화면만 뜨던 문제를 고쳤습니다."),
        t("탁월한 수 판정을 보완했습니다. 안전한 대안이 있는 희생은 탁월한 수에서 뺍니다."),
        t("집중 학습 미니보드에서 캐슬링을 재생하면 룩이 움직이지 않던 문제를 고쳤습니다."),
        t("엔진 추천 수 줄이 타이핑 도중 멈추던 문제와 빠르게 옮길 때 줄이 어긋나던 문제를 고쳤습니다."),
        t("모바일에서 수 아이콘 설명, 채팅 길게 누르기 메뉴, 알림 카드가 화면 가장자리에서 잘리던 문제를 고쳤습니다."),
        t("'가장 많이 둔 오프닝'의 '백 n수', '흑 n수' 표시가 맞지 않던 문제를 고쳤습니다."),
        t("외부 사이트 대국이 많은 계정에서 특정 시간 규정 대국이 빠지던 문제와 그 시간 규정 그래프가 그려지지 않던 문제를 고쳤습니다."),
      ] },
      { cat: "ux", items: [
        t("도감, 기보, 엔진 추천 수 줄을 끌어 스크롤할 때의 반응을 좋게 했습니다."),
      ] },
      { cat: "ui", items: [
        t("'자주 두는 수'와 집중 학습의 수 표시에 새 서체를 썼습니다."),
        t("'백 n수', '흑 n수' 배지를 오프닝 이름 위 따로 된 줄에 금색으로 보여 줍니다."),
        t("레이팅 변동 그래프 '전체' 모드의 색 투명도를 조정하고 범례 글자를 줄였습니다."),
        t("퍼즐 탭의 푼 퍼즐 목록을 오프닝별로 한 줄씩 가로로 넘겨 봅니다."),
        t("퍼즐 힌트 애니메이션을 다듬었습니다."),
      ] },
      { cat: "feature", items: [
        t("가장 많이 둔 오프닝을 이름으로 보여 주고, 그 아래에 흑 레퍼토리 오프닝을 보여 줍니다."),
        t("퍼즐 화면을 새로 꾸몄습니다. 푼 퍼즐도 오프닝별로 묶고 좋아요, 리포스트를 보여 줍니다."),
        t("채팅에서 연달아 보낸 메시지 묶음의 첫 줄에 프로필 사진을 보여 주고, 누르면 프로필로 갑니다."),
        t("외부 사이트 통계를 시간 규정뿐 아니라 흑, 백으로도 나눠 봅니다."),
        t("'자주 두는 첫 수'를 백, 흑 두 상자로 나눠 보여 줍니다."),
        t("레이팅 변동 그래프에 축과 눈금선을 넣고 아래 영역을 채웠습니다. 그래프를 끌면 그 지점의 정보를 보여 줍니다."),
        t("집중 학습 '이 수가 두어진 내 대국' 목록에서 시간 규정과 진영을 고를 수 있습니다."),
        t("외부 사이트 통계는 로그인할 때만 새로 불러오고 그 뒤에는 캐시를 씁니다."),
      ] },
    ],
  },
  {
    version: "0.2.5", date: "2026.7.24",
    summary: t("엔진 라인과 기보를 마우스로 끌어 스크롤할 수 있습니다."),
    highlight: { kind: "icon", Icon: MousePointer, color: T.brassHi, label: t("엔진 라인과 기보를 마우스로 끌어 스크롤할 수 있습니다.") },
    sections: [
      { cat: "fix", items: [
        t("엔진 추천 수 줄과 학습 탭 기보 줄이 길 때 마우스로 끌어 스크롤되지 않던 문제를 고쳤습니다."),
        t("엔진이 깊이 계산해 줄이 길어질 때 화면은 그대로 두고 뒷부분만 늘어나던 문제를 고쳤습니다."),
        t("줄을 끌다가 손을 떼면 수가 실행되던 문제를 고쳤습니다."),
      ] },
      { cat: "ui", items: [
        t("엔진 추천 수 줄의 뒷부분이 더 있으면 오른쪽 끝에 그림자를 보여 줍니다."),
        t("티어 여정 지도의 배경 이미지를 고화질로 바꿨습니다."),
      ] },
    ],
  },
  {
    version: "0.2.4", date: "2026.7.24",
    summary: t("공개 데이터 퍼즐 DB로 일일 퍼즐을 만들고, 리뷰와 학습의 엔진을 나눴습니다."),
    highlight: { kind: "icon", Icon: Puzzle, color: T.brassHi, label: t("공개 데이터 퍼즐 DB로 만드는 오늘의 퍼즐을 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("게임 리뷰 전용 엔진을 고정하고 학습 탭과 엔진을 나눴습니다."),
        t("집중 학습에서 수 등급 아이콘을 판정하는 깊이를 늘렸습니다(최대 5초)."),
        t("일일 퍼즐을 공개 퍼즐 데이터베이스로 다시 짰습니다. 2주마다 테마가 바뀝니다."),
      ] },
      { cat: "perf", items: [
        t("게임 리뷰를 더 빨리 엽니다. 앱이 켜져 있는 동안 미리 준비해 둡니다."),
        t("긴 기보를 빠르게 넘기면 이전 위치 계산이 밀리던 문제를 고쳤습니다."),
      ] },
      { cat: "fix", items: [
        t("게임 리뷰에서 최선의 수를 두어도 평가치가 흔들리던 문제를 고쳤습니다."),
        t("엔진 추천 수가 타이핑 도중 멈추던 문제를 고쳤습니다."),
      ] },
      { cat: "ui", items: [
        t("학습 탭 다음 수 블록이 평가치 순위가 바뀔 때 부드럽게 자리를 옮깁니다."),
      ] },
    ],
  },
  {
    version: "0.2.3", date: "2026.7.24",
    summary: t("탁월한 수 판정을 보완하고, 긴 대국에서도 속도를 유지합니다."),
    highlight: { kind: "icon", Icon: Zap, color: T.brassHi, label: t("긴 대국에서도 늘 같은 속도로 동작합니다.") },
    sections: [
      { cat: "fix", items: [
        t("탁월한 수 판정을 4가지 상황별로 보완했습니다."),
        t("게임 리뷰에서 최선의 수를 두어도 평가치가 잠깐 바뀌었다가 돌아오던 문제를 고쳤습니다."),
        t("리뷰 페이지 자유 탐색 수의 등급이 학습 탭과 다르던 문제를 고쳤습니다."),
        t("일일 퍼즐 탭 첫 화면에 전날 퍼즐이 남아 있던 문제를 고쳤습니다."),
      ] },
      { cat: "perf", items: [
        t("긴 기보를 두거나 빠르게 넘기면 뒤로 갈수록 느려지던 문제를 고쳤습니다."),
      ] },
      { cat: "feature", items: [
        t("스테일메이트와 3회 동형 반복 무승부를 알아봅니다."),
        t("티어가 오르면 여정 지도에서 OC 나이트 코인 보너스를 줍니다."),
        t("마스터 대국 목록에 없는 유명 대국을 개발자가 직접 등록할 수 있습니다."),
      ] },
      { cat: "ui", items: [
        t("티어 여정 지도의 닫기 버튼을 오른쪽 위에 고정했습니다."),
        t("학습 탭 메인 체스판의 잡힌 기물과 기물 점수 표시를 없앴습니다."),
        t("집중 학습 미니보드에서 금색과 빨간색 화살표가 겹치던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.2.2", date: "2026.7.23",
    summary: t("엔진 라인 계산을 빠르게 했습니다."),
    highlight: { kind: "icon", Icon: Zap, color: T.brassHi, label: t("엔진 라인 계산을 빠르게 했습니다.") },
    sections: [
      { cat: "perf", items: [
        t("학습 탭 엔진 추천 수(엔진 라인) 계산 시간을 크게 줄였습니다."),
        t("소개 페이지(/about) '유명한 오프닝들' 갤러리에서 여러 보드가 함께 움직일 때의 부하를 줄였습니다."),
      ] },
      { cat: "fix", items: [
        t("학습 탭 다음 수 블록의 수 등급 아이콘과 실제로 둔 뒤의 아이콘이 다르던 문제를 고쳤습니다."),
      ] },
      { cat: "feature", items: [
        t("오늘의 퀘스트 두 번째 항목을 '오늘의 퍼즐 풀기'로 고정했습니다."),
        t("티어 리더보드에서 내 순위를 금색 윤곽선으로 보여 줍니다."),
        t("게임 리뷰에서 탁월한 수(언더프로모션 제외)를 두면 체스판 위에 표시합니다."),
        t("외부 사이트를 연동한 계정은 실제 대국 통계로 '자주 두는 첫 수'를 보여 줍니다."),
      ] },
      { cat: "ui", items: [
        t("프로필 카드를 정리했습니다. 티어는 흰 십각형 로고 하나로 보여 줍니다."),
        t("퍼즐 탭에서 아직 안 푼 퍼즐을 오프닝별 점선 영역에 담아 가로로 넘겨 봅니다."),
        t("학습 탭 제안 화살표를 모든 후보 수 가운데 상위 3수로 늘렸습니다."),
        t("게임 리뷰 코치 설명에서 탁월한 수의 희생 기물을 짚어 줍니다."),
      ] },
      { cat: "ux", items: [
        t("'가장 많이 둔 오프닝'에 백의 1~6번째 수까지 반영합니다."),
        t("도감 오프닝 모식도의 설명 카드가 블록을 가리지 않도록 옮겼습니다."),
        t("도감 오프닝 트리 가운데 회로 칩을 누르면 전기 효과음이 납니다."),
        t("그랜드마스터 보드 스킨에 주기적으로 빛이 스치는 애니메이션을 넣었습니다."),
        t("설정 탭 사운드 카드의 설명 문구를 정리했습니다."),
      ] },
    ],
  },
  {
    version: "0.2.1", date: "2026.7.23",
    summary: t("리뷰 보드 자유 탐색과 수 등급 아이콘 설명을 넣었습니다."),
    highlight: { kind: "icon", Icon: MousePointer, color: "#B98CFF", label: t("리뷰 보드에서 자유롭게 탐색할 수 있습니다.") },
    sections: [
      { cat: "feature", items: [
        t("게임 리뷰 보드에서 기보에 없는 수를 자유롭게 두고 평가를 확인합니다."),
        t("게임 리뷰, 학습 탭, 퍼즐의 수 등급 아이콘을 누르면 등급 설명을 보여 줍니다."),
        t("게임 리뷰 요약에 나오지 않은 수 등급과 오프닝, 엔드게임 단계도 늘 보여 줍니다."),
        t("게임 리뷰 보드에 연동한 외부 사이트의 프로필 사진을 보여 줍니다."),
        t("평가치 그래프의 점을 수 등급에 맞춰 정리했습니다. 그래프를 누르거나 끌면 그 수로 옮겨 갑니다."),
        t("세로 평가 막대를 모든 화면에서 보드 옆에 늘 보여 줍니다."),
      ] },
      { cat: "ux", items: [
        t("평가치를 +/- 부호 대신 유리한 쪽의 위치로 보여 줍니다."),
        t("게임 리뷰에서 뒤로 가기를 누르면 들어왔던 화면으로 돌아갑니다."),
        t("게임 리뷰의 등급별 개수를 누르면 그 등급이 처음 나온 수로 갑니다."),
        t("코치 설명 카드의 Retry 버튼을 없애고 Show 버튼 아이콘을 바꿨습니다."),
      ] },
      { cat: "fix", items: [
        t("평가치 그래프가 데스크톱에서 찌그러지던 문제를 고쳤습니다."),
        t("체크메이트로 끝난 대국의 평가치가 이상한 숫자로 나오던 문제를 고쳤습니다."),
        t("엔진 추천 수가 잠깐 겹쳐 깜빡이던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.2.0", date: "2026.7.22",
    summary: t("새 게임 리뷰 페이지와 일일 퍼즐을 넣었습니다."),
    highlight: { kind: "icon", Icon: Sparkles, color: T.brassHi, label: t("새 게임 리뷰 페이지를 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("게임 리뷰를 외부 사이트 같은 전체 화면 /review 페이지로 새로 만들었습니다."),
        t("일일 퍼즐을 넣었습니다. 매일 자정에 바뀝니다."),
        t("업데이트 공지는 버전마다 처음 접속할 때 한 번만 보여 줍니다. 설정 탭 개발 기록에서 다시 볼 수 있습니다."),
        t("게임 리뷰와 프로필 최근 대국 목록에 양쪽 선수의 실제 이름을 보여 줍니다."),
        t("게임 리뷰와 학습 탭 체스판에 잡힌 기물과 기물 점수 차이를 보여 줍니다."),
        t("분석 엔진 선택지를 늘렸습니다. 기존 2종에 가장 강한 엔진을 더했습니다."),
      ] },
      { cat: "perf", items: [
        t("수 등급 아이콘이 확정되는 속도를 앞당겼습니다."),
        t("게임 리뷰에 걸리는 시간을 크게 줄였습니다."),
        t("학습 탭 후보 수 블록이 더 빨리 나타납니다."),
      ] },
      { cat: "ux", items: [
        t("학습 탭 '분석' 버튼을 누르면 새 게임 리뷰 화면으로 갑니다."),
      ] },
      { cat: "fix", items: [
        t("백이 크게 앞설 때 평가 막대 도움말 아이콘이 흰 바탕에 묻히던 문제를 고쳤습니다."),
        t("연동한 외부 사이트 아이디의 대소문자가 잘못 표시되던 문제를 고쳤습니다."),
        t("기물을 희생해 압박하는 탁월한 수 판정이 캐슬링과 폰 이동에서는 작동하지 않던 문제를 고쳤습니다."),
        t("모바일 '문의하기'에서 메일 양식이 채워지지 않던 문제를 고쳤습니다."),
        t("일일 퍼즐 알림과 업데이트 공지가 겹쳐 공지를 닫을 수 없던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.1.5", date: "2026.7.18",
    summary: t("그랜드마스터 배지를 되살리고, 애니메이션과 채팅 입력 중 표시를 넣었습니다."),
    highlight: { kind: "img", src: "/gm.png", label: t("그랜드마스터 배지를 되살렸습니다.") },
    sections: [
      { cat: "ux", items: [
        t("퍼즐 탭, 퀘스트 탭, 상점 탭, 친구, 검색 목록에 부드럽게 나타나는 애니메이션을 넣었습니다."),
        t("친구 요청을 수락, 거절하거나 알림을 지우면 항목이 자연스럽게 사라집니다."),
        t("집중 학습에서 퍼즐을 자동으로 만드는 동안의 진행률 표시를 다듬었습니다."),
        t("채팅에서 상대가 입력 중이면 말풍선에 점 3개를 보여 줍니다."),
      ] },
      { cat: "feature", items: [
        t("체스판에 나무 결 질감과 파일(a~h), 랭크(1~8) 좌표를 넣었습니다."),
        t("체스판 장식에 폴스 메이트, 스칼라스 메이트, 레갈의 함정, 프라이드 리버 어택 등을 넣었습니다."),
        t("외부 사이트 계정을 연동할 때 쓸 수 있는 기능(대국 자동 동기화, 게임 리뷰 정확도 등)을 안내합니다."),
        t("채팅에서 내가 보낸 메시지를 길게 눌러 고치거나 지울 수 있습니다."),
        t("채팅에 공유한 퍼즐 카드에 보낸 시각을 보여 주고, 길게 눌러 지울 수 있습니다."),
        t("배경음악(드뷔시 '달빛')과 블록, 체스판 클릭 효과음을 넣었습니다."),
        t("버전 기록에서 빠져 있던 v0.1.2, v0.1.3 항목을 채웠습니다."),
      ] },
      { cat: "fix", items: [
        t("그랜드마스터 티어 배지에 기물 대신 오로라 사진이 나오던 문제를 고쳤습니다."),
        t("티어 여정 지도가 모바일에서 오른쪽으로 밀려 잘리던 문제를 고쳤습니다."),
        t("퍼즐 풀이 화면과 카드의 '공유' 버튼 글자가 두 줄로 잘리던 문제를 고쳤습니다."),
        t("계정을 바꾸거나 로그아웃한 뒤에도 이전 계정의 퍼즐, 프로필 기록이 남던 문제를 고쳤습니다."),
      ] },
      { cat: "ui", items: [
        t("마스코트 그림을 학습 탭 등 다른 화면과 맞췄습니다."),
        t("티어 여정 지도에서 그랜드마스터(마지막 티어)를 가운데에 두어 강조합니다."),
      ] },
    ],
  },
  {
    version: "0.1.4", date: "2026.7.18",
    summary: t("소개 페이지에 유명 오프닝 갤러리와 그랜드마스터 카드를 넣었습니다."),
    highlight: { kind: "img", src: "/gm-trophy-web.webp", label: t("그랜드마스터 카드를 넣었습니다.") },
    sections: [
      { cat: "feature", items: [
        t("소개 페이지에 이탈리안 게임, 루이 로페즈, 시실리안 디펜스, 그룬펠드 디펜스 등 유명 오프닝 갤러리를 넣었습니다."),
        t("그랜드마스터 티어 소개 카드를 넣었습니다. 달성 조건(누적 200,000 XP 등)을 안내합니다."),
        t("그랜드마스터에 오르면 코인으로 살 수 없는 전용 체스보드와 기물 스킨을 줍니다."),
        t("친구 목록, 사용자 검색, 티어 리더보드에서 그랜드마스터에게 금색 테두리를 둘러 줍니다."),
        t("프로필 '오프닝별 승률' 목록을 갈래마다 접거나 펼칠 수 있습니다."),
        t("퍼즐 이름을 '오프닝 이름, 수'(예: Italian Game, 4.Ng5) 형식으로 통일했습니다."),
      ] },
      { cat: "ui", items: [
        t("MILKU, KOKOA 일러스트 4장을 소개 페이지에 실었습니다."),
        t("위쪽 페이지 안내 바를 없애고 좌우 화살표 버튼으로 페이지를 넘깁니다."),
        t("퍼즐 카드 위쪽 라벨에 가장 상위의 오프닝 이름만 보여 줍니다."),
        t("헤더 로고 아래 버전 표기 위치를 조정하고, 누르면 소개 페이지로 갑니다."),
      ] },
      { cat: "fix", items: [
        t("오프닝 이름이 길어도 퍼즐 카드 높이를 똑같이 유지합니다."),
        t("티어 여정 지도에서 스크롤이 멈추면 등장 애니메이션이 깜빡이던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.1.3", date: "2026.7.17",
    summary: t("엔진 상위 3줄 분석을 넣고 티어 여정 지도를 새로 꾸몄습니다."),
    highlight: { kind: "shot", src: "/about/screenshot-study.webp", label: t("엔진 상위 3줄을 분석합니다."), tilt: -3 },
    sections: [
      { cat: "feature", items: [
        t("학습 탭 메인 보드에 엔진이 추천하는 상위 3줄과 평가치를 보여 줍니다."),
        t("평가 막대에 소수점 둘째 자리까지 보여 주고, 유리한 쪽에 맞춰 위치와 색을 바꿉니다."),
        t("위쪽 기보를 가로로 넘기고, 수가 늘면 가장 최근 수로 자동으로 옮겨 갑니다."),
        t("프로필 버튼 카드에 메인 퀘스트 진척도와 푼 퍼즐 목록을 보여 줍니다."),
        t("소개 페이지(/about)의 스크롤 애니메이션을 늘렸습니다."),
        t("티어 여정 지도를 새로 꾸몄습니다. 지나온 구간은 노란 선과 초록 ✓로 표시합니다."),
      ] },
      { cat: "ui", items: [
        t("퍼즐 공유 버튼을 더 눈에 띄게 했습니다."),
        t("헤더의 티어 진행 막대를 없앴습니다. 자세한 진행도는 로고를 눌러 확인합니다."),
      ] },
      { cat: "fix", items: [
        t("프로필 '푼 퍼즐' 블록이 찌그러지던 문제를 고치고, 5개까지 가로로 넘겨 봅니다."),
        t("퍼즐, 도감 모식도를 옮기는 중에 멈추던 문제를 고쳤습니다."),
        t("퍼즐에서 컴퓨터가 응징하는 수의 아이콘이 깜빡이던 문제를 고쳤습니다."),
        t("학습 탭에서 같은 수의 평가치가 자리마다 다르게 나오던 문제를 고쳤습니다."),
        t("일부 스마트폰에서 학습 탭 화면이 옆으로 밀려 잘리던 문제를 고쳤습니다."),
        t("일부 일일 퀘스트에서 완료 조건 기보가 보이지 않던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.1.2", date: "2026.7.16",
    summary: t("퍼즐 오답 때 응징 수를 보여 주는 시연과 /about 페이지를 넣었습니다."),
    highlight: { kind: "shot", src: "/about/screenshot-puzzle.webp", label: t("오답 때 응징 수를 시연합니다."), tilt: 3 },
    sections: [
      { cat: "feature", items: [
        t("퍼즐을 틀리면 곧바로 되돌리지 않고 상대의 응징 수를 먼저 보여 줍니다."),
        t("퍼즐 모식도와 도감 오프닝 트리에서 빈 공간을 잡고도 끌어 옮길 수 있습니다."),
        t("일일 퀘스트 4개의 보상을 경험치에서 OC 나이트 코인으로 바꿨습니다."),
        t("사이트 소개 /about 페이지를 만들었습니다. 좌우로 넘기며 핵심 기능을 살펴봅니다."),
      ] },
      { cat: "fix", items: [
        t("일부 퀘스트에서 오프닝 이름 자리에 '오프닝'만 나오던 문제를 고쳤습니다."),
        t("퍼즐에서 컴퓨터의 첫 수 아이콘이 잠깐 '계산 중'으로 나오던 문제를 고쳤습니다."),
      ] },
      { cat: "ui", items: [
        t("티어 로고 원을 줄이고 사이트 분위기에 맞는 금색으로 바꿨습니다."),
        t("헤더 경험치 게이지를 로고 아래로 옮기고 현재 버전을 보여 줍니다."),
      ] },
    ],
  },
  {
    version: "0.1.1", date: "2026.7.16",
    summary: t("티어 UI 이미지를 새로 만들고 버그를 고쳤습니다."),
    highlight: { kind: "tierPromo" },
    sections: [
      { cat: "feature", items: [
        t("퍼즐 카드와 풀이 화면의 공유 아이콘을 '공유 수 표시'와 '공유하기' 두 개로 나눴습니다."),
        t("퍼즐이 테마 태그를 두 개 함께 가지면 카드에 함께 보여 줍니다."),
        t("티어 화면을 실제 기물 이미지로 새로 짰습니다."),
        t("티어가 오르면 화면이 어두워지며 이전 티어가 사라지고 새 티어가 나타납니다."),
      ] },
      { cat: "fix", items: [
        t("퍼즐 좋아요, 리포스트를 취소해도 숫자가 줄지 않던 문제를 고쳤습니다."),
        t("채팅 버튼을 누르면 화면이 멈추던 문제를 고쳤습니다."),
        t("다른 사람이 같은 퍼즐을 올리면 먼저 붙인 태그가 사라지던 문제를 고쳤습니다."),
        t("스마트폰 브라우저에서 홈 화면에 추가하면 파비콘 대신 글자 아이콘이 뜨던 문제를 고쳤습니다."),
      ] },
      { cat: "ui", items: [
        t("도감 탭 오프닝 트리의 대표 이름표 위치를 조정했습니다."),
      ] },
    ],
  },
  {
    version: "0.1.0", date: "2026.7.16",
    summary: t("퍼즐 공유와 리포스트, 공개 프로필 기록을 넣었습니다."),
    highlight: { kind: "shot", src: "/about/screenshot-puzzle.webp", label: t("퍼즐 공유하기를 넣었습니다."), tilt: -3 },
    sections: [
      { cat: "feature", items: [
        t("퍼즐을 친구에게 공유할 수 있습니다. 카드와 풀이 화면에 종이비행기 아이콘을 넣었습니다."),
        t("공유한 퍼즐을 친구가 풀면 친구가 얻은 경험치의 10%를 공유한 사람에게 줍니다."),
        t("퍼즐 리포스트를 넣었습니다."),
        t("사용자 검색과 프로필에서 메인 퀘스트 진척도와 푼 퍼즐 목록을 볼 수 있습니다."),
      ] },
      { cat: "ui", items: [
        t("퍼즐 카드와 풀이 화면에 리포스트 수와 공유 수를 좋아요 수 옆에 보여 줍니다."),
        t("퍼즐 테마 3종의 카드 배경 무늬를 수 등급 배지와 같은 색과 기호로 바꿨습니다."),
      ] },
      { cat: "fix", items: [
        t("도감 탭 대표 오프닝(이탈리안 게임, 루이 로페즈 등) 이름표 위치가 어긋나던 문제를 고쳤습니다."),
        t("실수를 응징하는 수가 탁월한 수이기도 하면 같은 퍼즐이 두 번 분류되던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.0.6", date: "2026.7.15",
    summary: t("티어 시스템을 넣고 도감 탭 성능과 안정성을 높였습니다."),
    highlight: { kind: "tierStrip" },
    sections: [
      { cat: "feature", items: [
        t("레벨 시스템을 아이언부터 그랜드마스터까지 각 5단계로 나뉜 티어로 바꿨습니다."),
        t("사용자 검색창에서 친구의 친구와 상위 티어 선수를 추천합니다."),
      ] },
      { cat: "perf", items: [
        t("외부 사이트 대국이 많은 계정에서 도감 탭 오프닝 트리가 버벅이던 문제를 고쳤습니다."),
        t("학습 탭 실시간 평가가 몇 배 빨라졌습니다."),
      ] },
      { cat: "ui", items: [
        t("도감 탭 오프닝 검색을 개선했습니다. 이름에 검색어가 들어간 오프닝을 모두 보여 줍니다."),
        t("퍼즐 탭 아이콘을 퍼즐 조각 모양으로 바꿨습니다."),
        t("내 프로필에서 메인 퀘스트 진척도와 푼 퍼즐 정보를 외부 사이트 대국 기록보다 앞에 보여 줍니다."),
      ] },
      { cat: "fix", items: [
        t("오프닝, 퍼즐 모식도를 확대, 축소하면 트리 전체가 사라지던 문제를 고쳤습니다."),
        t("도감 탭에서 수를 누르면 화면이 흔들리거나 끌 때 트리가 튀던 문제를 고쳤습니다."),
        t("체스 규칙 2건을 바로잡았습니다. 폰이 한 칸씩 두 번에 나눠 전진해도 앙파상이 되던 오류 등입니다."),
        t("내 프로필 오프닝별 승률 목록에서 이름이 길고 깊게 중첩되면 글자가 겹치던 문제를 고쳤습니다."),
        t("학습 탭 수 등급 판정, 로그인, 로그아웃 때의 데이터 처리, 알림 반영 등 여러 오류를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.0.5", date: "2026.7.14",
    summary: t("서버 보안을 강화하고 실시간 알림과 채팅을 넣었습니다."),
    highlight: { kind: "icon", Icon: Shield, color: "#D9736A", label: t("서버 보안을 강화했습니다.") },
    sections: [
      { cat: "security", items: [
        t("다른 사람이 내 퍼즐의 풀이 수와 좋아요 수를 조작할 수 있던 문제를 고쳤습니다."),
        t("다른 사람 이름으로 가짜 알림(칭호 획득, 레벨 업 등)을 보낼 수 있던 문제를 고쳤습니다."),
        t("친구가 아닌 사람에게 채팅을 보낼 수 있던 문제를 고쳤습니다."),
      ] },
      { cat: "perf", items: [
        t("알림, 친구 요청, 채팅창을 주기적으로 확인하는 대신 실시간(Realtime) 구독으로 바꿨습니다."),
      ] },
    ],
  },
  {
    version: "0.0.4", date: "2026.7.13",
    summary: t("학습 탭 실시간 분석과 게임 리뷰 속도를 개선했습니다."),
    highlight: { kind: "shot", src: "/about/screenshot-study.webp", label: t("학습 탭에서 실시간으로 분석합니다."), tilt: 3 },
    sections: [
      { cat: "perf", items: [
        t("게임 리뷰(전체 기보 분석) 속도가 크게 빨라졌습니다."),
        t("체스판에서 수를 둘 때마다 실시간 분석이 느려지던 문제를 개선했습니다."),
      ] },
      { cat: "fix", items: [
        t("모바일에서 긴 오프닝 이름이 잘리던 문제를 고쳤습니다."),
        t("퍼즐을 만들다가 다른 화면으로 가면 처음부터 다시 만들어야 하던 문제를 고쳤습니다."),
        t("퍼즐 풀이 화면에 풀 수 없는 수가 함께 나오던 문제를 고쳤습니다."),
        t("퍼즐에서 컴퓨터의 첫 수 표시가 금방 사라지던 문제를 고쳤습니다."),
        t("퍼즐 풀이 중 '처음부터'를 누르면 살펴본 내용까지 사라지던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.0.3", date: "2026.7.13",
    summary: t("나침반 모양의 오프닝 트리를 넣었습니다."),
    highlight: { kind: "shot", src: "/about/screenshot-dex.webp", label: t("나침반 모양의 오프닝 트리를 넣었습니다."), tilt: -3 },
    sections: [
      { cat: "ui", items: [
        t("도감 탭 오프닝 트리를 나침반 모양으로 새로 짰습니다. 1.e4, 1.d4, 1.c4, 1.Nf3이 동서남북 네 방향으로 뻗어 나갑니다."),
      ] },
      { cat: "fix", items: [
        t("트리를 그리는 동안 화면이 흔들리거나 버벅이던 문제를 고쳤습니다."),
        t("수를 누르면 뜨는 설명 카드가 확대, 축소할 때 잘리거나 커지던 문제를 고쳤습니다."),
      ] },
    ],
  },
  {
    version: "0.0.2", date: "2026.7.12",
    summary: t("실시간 분석 성능을 높였습니다."),
    highlight: { kind: "icon", Icon: Zap, color: T.brassHi, label: t("실시간 분석 성능을 높였습니다.") },
    sections: [
      { cat: "fix", items: [
        t("게임 리뷰(전체 기보 분석)가 기보가 길수록 느려지다 멈추던 문제를 고쳤습니다."),
      ] },
      { cat: "perf", items: [
        t("실시간 분석의 정확도와 속도를 높였습니다."),
      ] },
    ],
  },
  {
    version: "0.0.1", date: "2026.7.11",
    summary: t("모바일 화면을 정리하고 쓰기 편하게 다듬었습니다."),
    highlight: { kind: "shot", src: "/about/screenshot-quest.webp", label: t("곳곳을 세세하게 다듬었습니다."), tilt: 3 },
    sections: [
      { cat: "ui", items: [
        t("모바일 위쪽 메뉴가 잘리던 문제를 고치고 전체를 정리했습니다."),
        t("학습 탭 체스판을 키웠습니다."),
        t("상점과 설정 탭 화면을 정리했습니다."),
        t("로그인, 회원가입 창에 애니메이션을 넣었습니다."),
      ] },
      { cat: "feature", items: [
        t("대국 기록에 래피드, 블리츠, 불릿 시간 규정과 레이팅 변화를 보여 줍니다."),
        t("도감 탭에 오프닝 이름을 보여 줍니다."),
      ] },
      { cat: "ux", items: [
        t("집중 학습 모드에서 수를 누르면 그 수의 학습 화면으로 갑니다."),
        t("검색어를 입력하자마자 결과를 보여 줍니다."),
      ] },
      { cat: "fix", items: [
        t("마스터 대국 기록이 보이지 않던 문제를 고쳤습니다."),
        t("퍼즐 탭에서 퍼즐이 아래쪽 메뉴에 가려지던 문제와 모바일에서 추천 퍼즐이 나오지 않던 문제를 고쳤습니다."),
      ] },
      { cat: "perf", items: [
        t("외부 사이트 계정을 연동하면 대국이 많아도 정보를 빠르게 보여 줍니다."),
      ] },
    ],
  },
  {
    version: "0.0.0", date: "2026.7.10",
    summary: t("OpenChess 베타 서비스를 시작했습니다."),
    highlight: { kind: "icon", Icon: Rocket, color: "#8FB55E", label: t("OpenChess 베타를 출시했습니다.") },
    sections: [
      { cat: "feature", items: [
        t("오프닝 학습과 퍼즐 풀이를 핵심 기능으로 베타 서비스를 시작했습니다."),
      ] },
    ],
  },
];
// (v0.1.2 기능) 참고 이미지처럼 "마스코트가 말풍선으로 설명하고, 그 아래 실제로 어떻게 보이는지
// 이미지·애니메이션으로 보여주는" 구성 — 버전마다 대표 기능 하나를 뽑아 아이콘 펄스, 실제 티어
// 이미지, 또는 승급 연출을 그대로 재현한 미니 데모로 보여준다.
const PROMO_TIERS = [
  { img: "/iron-pawn.webp", label: t("아이언 승급") },
  { img: "/bronze-knight.webp", label: t("브론즈 승급") },
  { img: "/silver-bishop.webp", label: t("실버 승급") },
  { img: "/gold-rook.webp", label: t("골드 승급") },
];
// v0.1.1에서 새로 생긴 "티어가 오르면 화면이 바뀌며 승급하는" 연출을, 실제 사이트에서 쓰는 것과
// 같은 시각 언어(GOLD_DISC)로 축소 재현한다 — 일정 간격으로 다음 티어로 자동 순환.
function TierPromoDemo() {
  const [i, setI] = useState(0);
  useEffect(() => { const id = setInterval(() => setI((v) => (v + 1) % PROMO_TIERS.length), 2200); return () => clearInterval(id); }, []);
  const cur = PROMO_TIERS[i];
  return (
    <Reveal>
      <div style={{ margin: "8px 0 28px", padding: "22px 16px", borderRadius: 2, background: "linear-gradient(160deg,#241509,#150C05)", ...GLOSS_BORDER, overflow: "hidden", position: "relative", height: 132 }}>
        <AnimatePresence mode="popLayout">
          <motion.div key={i} initial={{ x: 90, opacity: 0, scale: 0.7 }} animate={{ x: 0, opacity: 1, scale: 1 }} exit={{ x: -90, opacity: 0, scale: 0.7 }} transition={{ duration: 0.55, ease: [0.22, 0.9, 0.32, 1] }}
            style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <TierBadgeShape size={76}>
              <img src={cur.img} alt="" style={{ width: "70%", height: "70%", objectFit: "contain" }} />
            </TierBadgeShape>
            <span style={{ fontSize: 11.5, fontWeight: 800, color: T.brassHi }}>{cur.label}</span>
          </motion.div>
        </AnimatePresence>
      </div>
    </Reveal>
  );
}
// 사진 자산이 없는 항목(공유·보안·속도 등 개념적인 기능)은 아이콘을 크게 띄우고 은은한 펄스
// 애니메이션을 줘서 "그냥 텍스트"보다 시각적으로 보여준다.
function IconHighlight({ Icon, color, label }) {
  return (
    <Reveal>
      <div className="flex flex-col items-center" style={{ gap: 10, margin: "8px 0 28px" }}>
        <motion.div animate={{ boxShadow: ["0 0 0 0 " + color + "55", "0 0 0 16px " + color + "00"] }} transition={{ duration: 1.8, repeat: LOOP(), ease: "easeOut" }}
          style={{ width: 92, height: 92, borderRadius: "50%", background: "radial-gradient(70% 70% at 32% 28%,#FFFFFF22," + color + "22)", border: "1px solid " + color, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <motion.div animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 1.8, repeat: LOOP(), ease: "easeInOut" }}>
            <Icon size={38} color={color} />
          </motion.div>
        </motion.div>
        <span style={{ fontSize: 11.5, fontWeight: 800, color }}>{label}</span>
      </div>
    </Reveal>
  );
}
// (v0.1.3 기능) "게임 내 스크린샷도 사용해 달라"는 요청 — 실제 화면과 관련된 버전(공유 기능→퍼즐 탭,
// 실시간 분석→학습 탭, 오프닝 트리 개편→도감 탭 등)에는 아이콘 펄스 대신 그 탭의 실제 스크린샷을
// PhoneFrame에 담아 보여준다.
function ShotHighlight({ src, label, tilt = 0 }) {
  return (
    <Reveal>
      <div className="flex flex-col items-center" style={{ gap: 10, margin: "8px 0 28px" }}>
        <div style={{ width: 168 }}><PhoneFrame src={src} alt={label} tilt={tilt} /></div>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: T.brassHi }}>{label}</span>
      </div>
    </Reveal>
  );
}
// (v0.1.4 기능) 그랜드마스터 배지 복구를 소개하는 v0.1.4 하이라이트 전용 — 로고 원본(gm.png,
// 기물+"GM" 워드마크 합성본)을 IconHighlight와 같은 펄스 글로우로 감싸되, 작은 반복 배지(TierBadgeShape)
// 안에 욱여넣지 않고 워드마크가 실제로 읽히는 크기로 그대로 보여준다.
function ImageHighlight({ src, label }) {
  return (
    <Reveal>
      <div className="flex flex-col items-center" style={{ gap: 10, margin: "8px 0 28px" }}>
        <motion.div animate={{ boxShadow: ["0 0 0 0 " + T.brass + "55", "0 0 0 16px " + T.brass + "00"] }} transition={{ duration: 1.8, repeat: LOOP(), ease: "easeOut" }}
          style={{ width: 120, height: 120, borderRadius: "50%", background: "radial-gradient(70% 70% at 32% 28%,#FFFFFF22," + T.brass + "22)", border: "1px solid " + T.brass, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <img src={src} alt="" style={{ width: "78%", height: "78%", objectFit: "contain" }} />
        </motion.div>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: T.brassHi }}>{label}</span>
      </div>
    </Reveal>
  );
}
function VersionHighlight({ h }) {
  if (!h) return null;
  if (h.kind === "icon") return <IconHighlight Icon={h.Icon} color={h.color} label={h.label} />;
  if (h.kind === "img") return <ImageHighlight src={h.src} label={h.label} />;
  if (h.kind === "shot") return <ShotHighlight src={h.src} label={h.label} tilt={h.tilt} />;
  if (h.kind === "tierStrip") return (
    <Reveal><div style={{ margin: "8px 0 28px", padding: "18px 14px", borderRadius: 2, background: "linear-gradient(160deg,#241509,#150C05)", ...GLOSS_BORDER }}><TierStrip /></div></Reveal>
  );
  if (h.kind === "tierPromo") return <TierPromoDemo />;
  return null;
}

// ============================================================ 버전 기록 페이지 (v0.7.0 재설계) ============================================================
// 위에서부터: 통계 → 필터·검색 줄 → 최신 버전 대형 카드 → 시리즈(0.6.x, 0.5.x …)별 타임라인. 이전 버전은 눌러서 펼친다.
const eraOf = (ver) => ver.split(".").slice(0, 2).join(".");
const CAT_ORDER = ["feature", "ui", "ux", "perf", "fix", "security"];
const dateNum = (d) => parseInt(d.replace(/\D/g, ""), 10);
function HStat({ n, label, sub }) {
  return (
    <CutPanel chase tilt cutSize={12} className="ab-glitch" style={{ flex: "1 1 150px", minWidth: 140 }} bodyStyle={{ padding: "14px 18px 15px" }}>
      <Sys style={{ opacity: 0.7 }}>{label}</Sys>
      <div style={{ fontSize: 32, fontWeight: 900, fontStyle: "italic", color: T.brassHi, fontFamily: "ui-monospace,monospace", lineHeight: 1, margin: "10px 0 6px", textShadow: "-2px 0 rgba(217,115,106,.35), 2px 0 rgba(111,168,220,.3)" }}><ScrambleText text={String(n)} style={{ fontSize: "inherit", fontWeight: "inherit" }} /></div>
      {sub && <div style={{ fontSize: 10.5, color: T.inkSoft, fontFamily: "ui-monospace,monospace" }}>{sub}</div>}
    </CutPanel>
  );
}
function CatPill({ cat, active, count, onClick }) {
  const c = cat === "all" ? { label: t("전체"), color: T.brassHi, Icon: null } : CAT[cat];
  return (
    <button onClick={onClick} className="press ab-sheen" style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 6, clipPath: para(8), padding: "7px 18px", cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 800, fontStyle: "italic", border: "none",
      background: active ? "linear-gradient(180deg," + c.color + "," + c.color + "CC)" : "rgba(255,255,255,.05)", color: active ? "#241509" : c.color }}>
      {c.Icon && <c.Icon size={12} />}{c.label}{count != null && <span style={{ fontSize: 10.5, opacity: 0.75, fontFamily: "ui-monospace,monospace" }}>{count}</span>}
    </button>
  );
}
function ItemList({ sections, big }) {
  return (
    <div style={{ position: "relative", paddingLeft: big ? 4 : 0 }}>
      {sections.map((s) => {
        const c = CAT[s.cat];
        return s.items.map((x, i) => (
          <motion.div key={s.cat + i} initial={{ opacity: 0, x: -14 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.4, delay: Math.min(i, 8) * 0.04, ease: [0.22, 0.9, 0.32, 1] }} className="flex items-start" style={{ gap: 10, padding: big ? "9px 0" : "6px 0" }}>
            <span title={c.label} style={{ flexShrink: 0, marginTop: big ? 3 : 2, width: big ? 22 : 19, height: big ? 22 : 19, clipPath: octagon(5), background: c.color + "30", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><c.Icon size={big ? 12 : 10.5} color={c.color} /></span>
            <span style={{ minWidth: 0, fontSize: big ? 14 : 12.8, color: T.ivory, lineHeight: 1.75 }}>{x}</span>
          </motion.div>
        ));
      })}
    </div>
  );
}
function LatestCard({ v, secs }) {
  return (
    <motion.section className="ab-fx" initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 0.9, 0.32, 1] }} style={{ marginBottom: 60, filter: "drop-shadow(0 24px 40px rgba(236,203,134,.18))" }}>
      <CutPanel chase accent={T.brassHi} cutSize={30} bodyStyle={{ position: "relative", overflow: "hidden", padding: "30px 28px 26px", background: "radial-gradient(90% 80% at 100% 0%, rgba(236,203,134,.16), transparent 60%), linear-gradient(160deg,#2E1B10,#160C06)" }}>
        <Brackets color={T.brassHi} size={12} inset={10} />
        <span aria-hidden="true" style={{ position: "absolute", right: -10, top: -34, fontSize: 190, fontWeight: 900, fontStyle: "italic", lineHeight: 1, color: "transparent", WebkitTextStroke: "1px rgba(196,154,80,.16)", fontFamily: "ui-monospace,monospace", pointerEvents: "none", userSelect: "none" }}>{eraOf(v.version)}</span>
        <div className="flex items-center flex-wrap" style={{ gap: 12, marginBottom: 16, position: "relative" }}>
          <Tag solid>{t("최신")}</Tag>
          <Sys style={{ opacity: 0.8 }}>{v.date}</Sys>
        </div>
        <div className="flex items-center flex-wrap" style={{ gap: 26, position: "relative" }}>
          <div style={{ flex: "1 1 320px", minWidth: 260 }}>
            <div className="ab-glitch ab-burst" style={{ display: "inline-block", fontSize: "clamp(44px, 9vw, 70px)", fontWeight: 900, fontStyle: "italic", lineHeight: 1, marginBottom: 14, color: T.brassHi, textShadow: "-3px 0 rgba(217,115,106,.45), 3px 0 rgba(111,168,220,.4), 0 0 30px rgba(236,203,134,.3)" }}>
              <ScrambleText text={"v" + v.version} style={{ fontSize: "inherit", fontWeight: "inherit", letterSpacing: "-.02em" }} />
            </div>
            <p style={{ margin: 0, fontSize: 17, fontWeight: 800, color: T.ivoryHi, lineHeight: 1.6, maxWidth: 440 }}>{v.summary}</p>
          </div>
          {v.highlight && v.highlight.kind === "icon" && (
            <div style={{ flex: "0 0 auto", margin: "0 auto" }}><VersionHighlight h={v.highlight} /></div>
          )}
        </div>
        <div aria-hidden="true" style={{ height: 6, margin: "22px 0 16px", background: "repeating-linear-gradient(100deg," + T.brass + " 0 10px, transparent 10px 16px)", opacity: 0.35 }} />
        <div style={{ position: "relative" }}><ItemList sections={secs} big /></div>
      </CutPanel>
    </motion.section>
  );
}
function EraBlock({ era, rows, openSet, toggle, forceOpen }) {
  const last = rows[rows.length - 1].v.date, first = rows[0].v.date;
  return (
    <section id={"era-" + era.replace(".", "-")} style={{ position: "relative", marginBottom: 54, scrollMarginTop: 130, contentVisibility: "auto", containIntrinsicSize: "auto 700px" }}>
      <div className="flex items-end" style={{ gap: 16, marginBottom: 18, position: "relative" }}>
        <span className="ab-glitch ab-flicker" style={{ fontSize: 68, fontWeight: 900, fontStyle: "italic", lineHeight: 0.85, color: "transparent", WebkitTextStroke: "1.5px " + T.brass, letterSpacing: "-.03em", fontFamily: "ui-monospace,monospace" }}>{era}</span>
        <div style={{ paddingBottom: 4 }}>
          <Sys style={{ opacity: 0.75 }}>{"SERIES"}</Sys>
          <div style={{ fontSize: 14, fontWeight: 900, fontStyle: "italic", color: T.ivoryHi, marginTop: 2 }}>{tx("{0} 시리즈", era)}</div>
          <div style={{ fontSize: 11, color: T.inkSoft, fontFamily: "ui-monospace,monospace" }}>{tx("버전 {0}개", rows.length)}, {last}{last !== first ? " → " + first : ""}</div>
        </div>
        <span aria-hidden="true" style={{ flex: 1, height: 6, marginBottom: 10, background: "repeating-linear-gradient(100deg," + T.brass + " 0 8px, transparent 8px 14px)", opacity: 0.3 }} />
      </div>
      <div style={{ position: "relative", paddingLeft: 18, marginLeft: 6 }}>
        <motion.span aria-hidden="true" initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true, amount: 0.05 }} transition={{ duration: 1, ease: [0.22, 0.9, 0.32, 1] }} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 2, transformOrigin: "top", background: "linear-gradient(180deg,rgba(236,203,134,.75),rgba(196,154,80,.18))" }} />
        {rows.map(({ v, secs }, i) => {
          const open = forceOpen || openSet.has(v.version);
          const cnt = secs.reduce((n, s) => n + s.items.length, 0);
          return (
            <div id={"v" + v.version.replace(/\./g, "-")} key={v.version} style={{ position: "relative", marginBottom: 10, scrollMarginTop: 130 }}>
              <motion.span aria-hidden="true" initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true, amount: 0.5 }} transition={{ type: "spring", stiffness: 320, damping: 16, delay: Math.min(i, 6) * 0.05 }} style={{ position: "absolute", left: -28, top: 20, width: 12, height: 12, rotate: 45, background: open ? T.brassHi : T.ebony, border: "2px solid " + T.brass, boxShadow: open ? "0 0 10px " + T.brass : "none" }} />
              <CutPanel cutSize={12} accent={open ? T.brass : undefined} bodyStyle={{ overflow: "hidden", background: open ? "linear-gradient(160deg,rgba(58,37,22,.98),rgba(27,16,9,.98))" : undefined }}>
                <button onClick={() => toggle(v.version)} aria-expanded={open} className="press ab-glitch" style={{ width: "100%", textAlign: "left", background: "transparent", border: "none", cursor: "pointer", padding: "14px 18px", display: "flex", alignItems: "center", gap: 14, fontFamily: "inherit" }}>
                  <span style={{ flexShrink: 0, width: 70, fontSize: 16, fontWeight: 900, fontStyle: "italic", color: T.brassHi, fontFamily: "ui-monospace,monospace" }}>v{v.version}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: T.ivoryHi, lineHeight: 1.55 }}>{v.summary}</span>
                    <span className="flex items-center flex-wrap" style={{ gap: 8, marginTop: 6 }}>
                      <span style={{ fontSize: 10.5, color: T.inkSoft, fontFamily: "ui-monospace,monospace" }}>{v.date}</span>
                      {secs.map((s) => <span key={s.cat} title={CAT[s.cat].label} style={{ width: 8, height: 5, clipPath: para(2), background: CAT[s.cat].color }} />)}
                      <span style={{ fontSize: 10.5, color: T.inkSoft, fontFamily: "ui-monospace,monospace" }}>{tx("{0}개 변경", cnt)}</span>
                    </span>
                  </span>
                  <ChevronDown size={16} color={T.brass} style={{ flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform .25s" }} />
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div key="b" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 0.9, 0.32, 1] }} style={{ overflow: "hidden" }}>
                      <div style={{ padding: "2px 18px 18px 18px", borderTop: "1px dashed rgba(196,154,80,.25)", marginTop: 2 }} className="about-era-body">
                        {v.mascot && <div style={{ margin: "12px 0" }}><SpeechBubble mascot={v.mascot.intro} name={v.mascot.intro.name} align={v.mascot.intro.align}>{v.mascot.intro.text}</SpeechBubble></div>}
                        <ItemList sections={secs} />
                        {v.mascot && <div style={{ marginTop: 14 }}><SpeechBubble mascot={v.mascot.outro} name={v.mascot.outro.name} align={v.mascot.outro.align}>{v.mascot.outro.text}</SpeechBubble></div>}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </CutPanel>
            </div>
          );
        })}
      </div>
    </section>
  );
}
function HistoryPage() {
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [openSet, setOpenSet] = useState(() => new Set());
  const norm = q.trim().toLowerCase();
  const searching = filter !== "all" || norm !== "";
  const catCounts = useMemo(() => { const m = {}; VERSION_HISTORY.forEach((v) => v.sections.forEach((s) => { m[s.cat] = (m[s.cat] || 0) + s.items.length; })); return m; }, []);
  const total = useMemo(() => Object.values(catCounts).reduce((a, b) => a + b, 0), [catCounts]);
  const view = useMemo(() => VERSION_HISTORY.map((v) => {
    const hit = (x) => !norm || String(x).toLowerCase().includes(norm) || v.version.includes(norm);
    const secs = v.sections.filter((s) => filter === "all" || s.cat === filter).map((s) => ({ cat: s.cat, items: s.items.filter(hit) })).filter((s) => s.items.length);
    return { v, secs };
  }).filter((r) => r.secs.length), [filter, norm]);
  const showLatest = !searching && view.length && view[0].v.version === VERSION_HISTORY[0].version;
  const rest = showLatest ? view.slice(1) : view;
  const eras = useMemo(() => { const out = []; rest.forEach((r) => { const e = eraOf(r.v.version); const g = out[out.length - 1]; if (g && g.era === e) g.rows.push(r); else out.push({ era: e, rows: [r] }); }); return out; }, [rest]);
  const toggle = (ver) => setOpenSet((s) => { const n = new Set(s); n.has(ver) ? n.delete(ver) : n.add(ver); return n; });
  const allOpen = rest.length > 0 && rest.every((r) => openSet.has(r.v.version));
  const jumpEra = (e) => { const el = document.getElementById("era-" + e.replace(".", "-")); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const first = VERSION_HISTORY[VERSION_HISTORY.length - 1], latest = VERSION_HISTORY[0];
  const allEras = useMemo(() => { const s = []; VERSION_HISTORY.forEach((v) => { const e = eraOf(v.version); if (!s.includes(e)) s.push(e); }); return s; }, []);
  return (
    <div style={{ maxWidth: 820, margin: "0 auto", padding: "56px 20px 96px" }}>
      <Reveal>
        <div style={{ textAlign: "center", marginBottom: 30 }}>
          <div className="flex items-center justify-center" style={{ gap: 10, marginBottom: 14 }}>
            <span style={{ width: 28, height: 1, background: T.brass, opacity: 0.6 }} />
            <History size={14} color={T.brass} />
            <Sys><ScrambleText text="[ CHANGELOG ]" /></Sys>
            <span style={{ width: 28, height: 1, background: T.brass, opacity: 0.6 }} />
          </div>
          <h2 style={{ fontSize: "clamp(30px, 5vw, 44px)", fontWeight: 900, fontStyle: "italic", color: T.ivoryHi, margin: "0 0 12px", letterSpacing: "-.02em" }}>{t("버전 기록")}</h2>
          <p style={{ fontSize: 14, color: T.inkSoft, lineHeight: 1.8, margin: 0 }}>{tx("지금까지 낸 버전은 {0}개입니다. 아래로 내려갈수록 오래된 버전입니다.", VERSION_HISTORY.length)}</p>
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <div className="flex flex-wrap" style={{ gap: 12, marginBottom: 30 }}>
          <HStat n={VERSION_HISTORY.length} label={t("공개한 버전")} sub={"v" + first.version + " → v" + latest.version} />
          <HStat n={total} label={t("누적 변경")} sub={tx("기능 {0}건", catCounts.feature || 0)} />
          <HStat n={first.date.split(".").slice(0, 2).join(".")} label={t("첫 공개")} sub={first.date} />
          <HStat n={latest.date.split(".").slice(1).join(".")} label={t("최근 공개")} sub={latest.date} />
        </div>
      </Reveal>

      {/* 필터·검색 줄 — 위에 붙어서 따라온다 */}
      <div className="no-swipe" style={{ position: "sticky", top: 0, zIndex: 5, margin: "0 -20px 26px", padding: "10px 20px 12px", background: "linear-gradient(180deg, rgba(27,16,9,.97), rgba(27,16,9,.85))", backdropFilter: "blur(8px)", borderBottom: "1px solid rgba(196,154,80,.15)" }}>
        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 8, scrollbarWidth: "none" }}>
          <CatPill cat="all" active={filter === "all"} onClick={() => setFilter("all")} />
          {CAT_ORDER.filter((c) => catCounts[c]).map((c) => <CatPill key={c} cat={c} count={catCounts[c]} active={filter === c} onClick={() => setFilter(filter === c ? "all" : c)} />)}
        </div>
        <div className="flex items-center" style={{ gap: 8 }}>
          <input className="ab-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("변경 내용 검색")} aria-label={t("검색")}
            style={{ flex: 1, minWidth: 0, background: "rgba(0,0,0,.3)", border: "1px solid rgba(196,154,80,.3)", borderRadius: 2, padding: "8px 16px", color: T.ivoryHi, fontSize: 13, fontFamily: "inherit", outline: "none" }} />
          {!searching && (
            <button onClick={() => setOpenSet(allOpen ? new Set() : new Set(rest.map((r) => r.v.version)))} className="press" style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 800, color: "#241509", background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", border: "none", borderRadius: 2, padding: "8px 14px", cursor: "pointer" }}>{allOpen ? t("모두 접기") : t("모두 펼치기")}</button>
          )}
        </div>
        {!searching && (
          <div style={{ display: "flex", gap: 6, overflowX: "auto", marginTop: 9, scrollbarWidth: "none" }}>
            {allEras.map((e) => <button key={e} onClick={() => jumpEra(e)} className="press" style={{ flexShrink: 0, fontSize: 11, fontWeight: 800, fontFamily: "ui-monospace,monospace", color: T.brass, background: "transparent", border: "1px solid rgba(196,154,80,.25)", borderRadius: 8, padding: "2px 9px", cursor: "pointer" }}>{e}</button>)}
          </div>
        )}
      </div>

      {showLatest && <LatestCard v={view[0].v} secs={view[0].secs} />}

      {view.length === 0 && <div style={{ textAlign: "center", padding: "50px 0", color: T.inkSoft, fontSize: 14 }}>{t("조건에 맞는 변경 내용이 없습니다.")}</div>}

      {eras.map((g) => <EraBlock key={g.era} era={g.era} rows={g.rows} openSet={openSet} toggle={toggle} forceOpen={searching} />)}

      <div style={{ textAlign: "center", padding: "28px 0 8px" }}>
        <DecoBoard {...DECO_F} size={110} caption={null} />
        <FooterMark />
      </div>
    </div>
  );
}

// ============================================================ 페이저 (2페이지) ============================================================
// 소개 ↔ 버전 기록. 손가락/마우스로 옆 페이지를 당겨 넘길 수 있고, 헤더 아래의 탭으로도 전환한다.
// 각 페이지는 독립된 세로 스크롤 영역이라 페이지마다 실제 내용 길이와 무관하게 딱 맞는다.
const PAGES_META = [{ key: "intro", label: t("사이트 소개"), Icon: Compass }, { key: "history", label: t("버전 기록"), Icon: History }];
const LATEST_VERSION = VERSION_HISTORY[0].version;

export default function AboutPage() {
  usePageTitle(t("사이트 소개"));
  usePerfLite(); // 가벼운 모드로 바뀌면 다시 그려 무한 반복 모션을 멈춘다
  // 공지 모달의 "자세히 보기"(?page=2)나 #history로 들어오면 버전 기록 페이지부터 보여준다.
  const initialPage = useMemo(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("page");
      if (q === "2" || window.location.hash === "#history") return 1;
    } catch { }
    return 0;
  }, []);
  const [page, setPage] = useState(initialPage);
  const pagerRef = useRef(null);
  const dragRef = useRef(null);
  const [dragPx, setDragPx] = useState(0);
  const dragging = !!dragRef.current;
  const total = PAGES_META.length;
  const goTo = (n) => {
    const np = Math.max(0, Math.min(total - 1, n));
    setPage(np);
    try { window.history.replaceState(null, "", np === 1 ? "/about?page=2" : "/about"); } catch { }
  };
  const onPointerDown = (e) => {
    if (e.target.closest && e.target.closest("a, button, .no-swipe")) return;
    dragRef.current = { x: e.clientX, w: pagerRef.current ? pagerRef.current.clientWidth : 380 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => { if (!dragRef.current) return; setDragPx(e.clientX - dragRef.current.x); };
  const onPointerUp = () => {
    const st = dragRef.current; dragRef.current = null;
    if (!st) { setDragPx(0); return; }
    const threshold = st.w * 0.16;
    if (dragPx <= -threshold && page < total - 1) goTo(page + 1);
    else if (dragPx >= threshold && page > 0) goTo(page - 1);
    setDragPx(0);
  };
  // 페이지를 넘길 때마다 새 페이지는 항상 맨 위부터 보이도록.
  const pageElRefs = useRef([]);
  const introScrollRef = useRef(null);
  useEffect(() => { const el = pageElRefs.current[page]; if (el) el.scrollTo({ top: 0, behavior: "auto" }); }, [page]);
  // 읽은 만큼 차오르는 상단 진행 막대(글리치 머리 부분이 깜빡인다).
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const el = pageElRefs.current[page]; if (!el) return undefined;
    const on = () => { const m = el.scrollHeight - el.clientHeight; setProgress(m > 0 ? Math.min(1, el.scrollTop / m) : 0); };
    on(); el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, [page]);

  return (
    <div style={{ position: "relative", height: "100vh", display: "flex", flexDirection: "column", background: "radial-gradient(70% 40% at 80% 0%, rgba(196,154,80,.1), transparent 70%), linear-gradient(180deg,#241509,#1B0F07 40%,#1B1009)", color: T.ivory, fontFamily: "'IBM Plex Sans KR', 'Noto Sans Devanagari', 'Noto Sans JP', 'Noto Sans SC', sans-serif", overflow: "hidden" }}>
      <style>{""+KIT_CSS+"@media (max-width: 560px){.about-era-body{padding-left:18px !important}}@keyframes about-strip{to{transform:translateX(-50%)}}.about-strip{animation:about-strip 70s linear infinite}.about-strip:hover{animation-play-state:paused}@media (max-width: 720px){.about-bento-grid{grid-template-columns:minmax(0,1fr) !important}.about-bento{grid-column:span 1 !important}.about-kit{grid-template-columns:minmax(0,1fr) !important}}"}</style>
      <Backdrop />
      <AmbientLayer rich />
      <header style={{ position: "relative", zIndex: 2, flexShrink: 0, borderBottom: "1px solid rgba(0,0,0,.6)", background: "linear-gradient(180deg,#3A2516,#2A1810)" }}>
        <div className="flex items-center justify-between" style={{ maxWidth: 1000, margin: "0 auto", padding: "12px 20px" }}>
          <img className="ab-glitch" src="/OpenChessLogo.webp" alt="OpenChess" style={{ display: "block", height: 32, width: "auto", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.5))" }} />
          <span style={{ marginLeft: "auto", marginRight: 10 }}><LangSwitch /></span>
          <a href="/" className="press ab-sheen ab-glint" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 2, background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", color: "#241509", fontWeight: 800, fontSize: 13, textDecoration: "none" }}>{tx("시작하기 {0}", <ArrowRight size={14} />)}</a>
        </div>
        {/* 탭 — 현재 페이지 아래에 금색 밑줄이 미끄러져 이동 */}
        <nav role="tablist" className="flex items-center justify-center" style={{ gap: 6, padding: "0 20px 10px" }}>
          {PAGES_META.map((m, i) => {
            const on = page === i;
            return (
              <button key={m.key} role="tab" aria-selected={on} onClick={() => goTo(i)} className="press"
                style={{ clipPath: para(10), position: "relative", display: "inline-flex", alignItems: "center", gap: 7, padding: "8px 22px", borderRadius: 0, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 800, color: on ? "#241509" : T.brassHi, background: on ? "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")" : "rgba(196,154,80,.08)", boxShadow: on ? "0 4px 14px -4px rgba(236,203,134,.55)" : "inset 0 0 0 1px rgba(196,154,80,.3)", transition: "background .2s, color .2s" }}>
                <m.Icon size={14} />{m.label}
                {i === 1 && <span style={{ fontSize: 10, fontFamily: "ui-monospace,monospace", opacity: 0.85 }}>v{LATEST_VERSION}</span>}
              </button>
            );
          })}
        </nav>
      </header>
      <div aria-hidden="true" style={{ position: "relative", zIndex: 2, flexShrink: 0, height: 3, background: "rgba(196,154,80,.12)" }}>
        <div style={{ width: progress * 100 + "%", height: "100%", background: "linear-gradient(90deg,#8A6C2F," + T.brass + "," + T.brassHi + ")", boxShadow: "0 0 10px " + T.brass, transition: "width .08s linear", position: "relative" }}>
          <span style={{ position: "absolute", right: 0, top: -2, width: 14, height: 7, background: T.brassHi, boxShadow: "0 0 12px " + T.brassHi, clipPath: "polygon(0 0,100% 0,60% 100%,0 100%)", animation: "ab-progress-head .9s steps(1) infinite" }} />
        </div>
      </div>

      <div ref={pagerRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp} onPointerCancel={onPointerUp}
        style={{ position: "relative", zIndex: 1, flex: 1, minHeight: 0, overflow: "hidden", touchAction: "pan-y" }}>
        <div style={{ display: "flex", width: total * 100 + "%", height: "100%", transform: "translateX(calc(" + (-page * 100) / total + "% + " + dragPx + "px))", transition: dragging ? "none" : "transform .38s cubic-bezier(.22,.9,.32,1)" }}>
          <div ref={(el) => { pageElRefs.current[0] = el; introScrollRef.current = el; }} style={{ width: 100 / total + "%", flexShrink: 0, height: "100%", overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch" }}><IntroPage version={LATEST_VERSION} onOpenHistory={() => goTo(1)} scrollRef={introScrollRef} /></div>
          <div ref={(el) => (pageElRefs.current[1] = el)} style={{ width: 100 / total + "%", flexShrink: 0, height: "100%", overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch" }}><HistoryPage /></div>
        </div>
      </div>
    </div>
  );
}
