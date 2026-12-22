// (v0.8.8, 사용자 요청) 유산 재생기 — 사이트의 디자인 원칙(소셜 게시물과 같은 상아색 카드 + 파셋 금색)으로 처음부터 다시 디자인했다. 부품은 legacyKit.jsx.
//  예전(v0.7.4)의 /about풍 HUD(자른 패널·십자선·스캔 라인·네온 테두리빛·영어 상태 줄·글리치)는 모두 없앴다.
//  · 열릴 때: 액자의 네 변이 바깥에서 들어와 맞물리고 귀마다 보석이 박힌다. 명판에는 지금 수가 새겨진다.
//  · 유산 수 직전 "주목": 나머지 기물이 흐려지고, 둘 기물이 살짝 들리며 출발 칸(금색)·도착 칸(등급 색) 네 귀에 삼각 쐐기가 맞물린다.
//  · 유산 수: 두 면짜리 띠가 자취로 남고, 도착하면 팔각 고리와 조각이 흩어지며 등급 배지가 찍힌다. 명판이 뒤집혀 등급이 새겨지고 양옆 월계수 잎이 돋는다.
//  · 아래: 한 수에 보석 하나인 진행 표시(유산 수는 등급 색 큰 보석, 눌러서 이동), 이전·재생/일시정지·다음. 키보드 ←/→, 스페이스, Esc.
// 수순 → 기물 위치 계산은 lib/legacyFrames.js(순수 함수), 연출 기준은 scripts/check-legacy-player.mjs가 지킨다.
import React, { useState, useEffect, useMemo, useRef, useLayoutEffect, useCallback, useContext } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X, Play, Pause, SkipBack, SkipForward, RotateCcw } from "./ocIcons.jsx";
import { t } from "../lib/i18n.js";
import { T, BOARD_SKINS, boardSquareBg } from "../lib/theme.js";
import { QCOLOR } from "../lib/moveKinds.js";
import { badgeIcon, postBadge, QLABEL } from "./badges.jsx";
import { PieceGlyph, SkinContext } from "./pieces.jsx";
import { moveNumber as moveNumberAt } from "../lib/chessRules.js";
import { entryRoot } from "../lib/legacyEntry.js";
import { buildFrames } from "../lib/legacyFrames.js";
import { isLite } from "../lib/perfMode.js";
import { GOLD } from "./facetIcons.jsx";
import { FRAME, LEGACY_MEDIA_BG, LEGACY_LINE, LEGACY_SOFT, EASE, legacyRamp, LegacyFrame, BoardLayer, CornerWedges, MoveTrail, LandingBurst, LegacyPlaque, LegacyCard, LegacyHeading, LegacyTrack, legacyBtn } from "./legacyKit.jsx";

const SPRING = { type: "spring", stiffness: 240, damping: 27, mass: 0.8 };
const HERO_SPRING = { type: "spring", stiffness: 120, damping: 20, mass: 1 };   // 유산 수는 조금 느리게(슬로모션)
const INTRO_MS = 1100;

function Board({ frame, move, flip, heroMove, kind, spotlight, landed, epoch, step, lastKind }) {
  const ref = useRef(null); const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return undefined;
    setW(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect();
  }, []);
  const skin = useContext(SkinContext), sk = BOARD_SKINS[skin.boardSkin] || BOARD_SKINS.classic;   // 피드 카드와 같은 내 보드·기물 스킨
  const lite = isLite(), cell = w / 8, R = legacyRamp(kind);
  const vx = (c) => (flip ? 7 - c : c), vy = (r) => (flip ? 7 - r : r);   // 화면 칸(0~7)
  const pct = (n) => n * 12.5 + "%";
  const mid = (sq) => [vx(sq[1]) + 0.5, vy(sq[0]) + 0.5];
  const heroPiece = spotlight && heroMove ? frame.find((p) => p.r === heroMove.from[0] && p.c === heroMove.from[1]) : null;
  return (
    <div ref={ref} style={{ position: "relative", width: "100%", aspectRatio: "1 / 1", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: "repeat(8,1fr)", gridTemplateRows: "repeat(8,1fr)" }}>
        {Array.from({ length: 64 }, (_, k) => { const r = vy(k >> 3), c = vx(k & 7); return <div key={k} style={boardSquareBg(sk, (r + c) % 2 === 0, r, c)} />; })}
      </div>
      {/* 방금 둔 수의 두 칸 — 도착한 유산 수는 등급 색 */}
      {move && [move.from, move.to].map((sq, i) => (
        <motion.span key={"ls" + epoch + "-" + step + i} aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: landed ? 0.62 : 0.5 }} transition={{ duration: 0.3 }}
          style={{ position: "absolute", left: pct(vx(sq[1])), top: pct(vy(sq[0])), width: "12.5%", height: "12.5%", background: landed ? R.l2 : GOLD.l2 }} />
      ))}
      <motion.div aria-hidden="true" initial={false} animate={{ opacity: spotlight ? 0.42 : 0 }} transition={{ duration: 0.45 }} style={{ position: "absolute", inset: 0, zIndex: 1, background: "#150C06", pointerEvents: "none" }} />
      {/* 연출은 유산의 핵심이라 가벼운 모드에서도 보인다(한 번만 재생되는 짧은 효과 — v0.7.7 BUG-175) */}
      <BoardLayer z={2}>
        {heroPiece && (
          <g key={"sp" + epoch}>
            <CornerWedges x={vx(heroMove.from[1])} y={vy(heroMove.from[0])} />
            <CornerWedges x={vx(heroMove.to[1])} y={vy(heroMove.to[0])} R={R} delay={0.35} />
          </g>
        )}
        {landed && move && <MoveTrail key={"tr" + epoch} from={mid(move.from)} to={mid(move.to)} R={R} />}
      </BoardLayer>
      <AnimatePresence>
        {cell > 0 && frame.map((p) => {
          const hero = heroPiece && p.id === heroPiece.id, mover = landed && move && p.r === move.to[0] && p.c === move.to[1];
          const sp = mover ? HERO_SPRING : SPRING, slide = lite ? { duration: 0.35, ease: "easeOut" } : sp;   // (v0.7.7) 가벼운 모드도 순간이동 대신 짧게 미끄러진다
          return (
            <motion.div key={p.id} initial={false} animate={{ left: pct(vx(p.c)), top: pct(vy(p.r)), opacity: spotlight && !hero ? 0.45 : 1, scale: hero ? 1.16 : 1 }} exit={{ opacity: 0, scale: 0.4 }}
              transition={{ left: slide, top: slide, opacity: { duration: 0.35 }, scale: { duration: 0.35, ease: EASE } }}
              style={{ position: "absolute", width: "12.5%", height: "12.5%", display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", zIndex: hero || mover ? 5 : 3, filter: hero ? "drop-shadow(0 " + (cell * 0.1).toFixed(1) + "px " + (cell * 0.07).toFixed(1) + "px rgba(0,0,0,.55))" : "none" }}>
              <PieceGlyph type={p.t} color={p.col} size={cell * 0.9} />
            </motion.div>
          );
        })}
      </AnimatePresence>
      <BoardLayer z={6}>
        {landed && move && <LandingBurst key={"lb" + epoch} x={mid(move.to)[0]} y={mid(move.to)[1]} R={R} />}
        {move && move.capture && !landed && !lite && <LandingBurst key={"cp" + epoch + "-" + step} x={mid(move.to)[0]} y={mid(move.to)[1]} R={GOLD} small />}
      </BoardLayer>
      {/* 수 아이콘 — 리뷰 보드와 같은 자리(도착 칸 우상단 모서리)·같은 크기(칸의 44%). 유산 수는 도착할 때 도장처럼 찍힌다 */}
      {move && lastKind && (
        <motion.span key={"bd" + epoch + "-" + step} aria-hidden="true" initial={landed ? { opacity: 0, scale: 2.4 } : false} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 20, delay: landed ? 0.3 : 0 }}
          style={{ position: "absolute", left: "min(calc(" + pct(vx(move.to[1]) + 1) + " - " + cell * 0.26 + "px), calc(100% - " + cell * 0.46 + "px))", top: "max(0px, calc(" + pct(vy(move.to[0])) + " - " + cell * 0.18 + "px))", width: cell * 0.44, height: cell * 0.44, zIndex: 7, borderRadius: "50%" }}>{badgeIcon(lastKind, Math.max(12, cell * 0.44))}</motion.span>
      )}
    </div>
  );
}

/* 어두운 바탕 위 액자 + 명판 — 유산·대국 재생기와 새 게시물 미리보기가 같은 무대를 쓴다. */
export function LegacyStage({ kind, draw, plaque, children }) {
  return (
    <div style={{ background: LEGACY_MEDIA_BG, padding: plaque ? "14px 14px 10px" : 14 }}>
      <div data-legacy-frame="" style={{ position: "relative", padding: FRAME + "%", marginBottom: plaque ? 10 : 0 }}>
        <LegacyFrame kind={kind} draw={draw} />
        <div style={{ position: "relative" }}>{children}</div>
      </div>
      {plaque}
    </div>
  );
}
function Controls({ step, start, end, playing, onGo, onToggle }) {
  const finished = step >= end, label = playing ? t("일시정지") : finished ? t("다시 재생") : t("재생"), I = playing ? Pause : finished ? RotateCcw : Play;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <button type="button" onClick={() => onGo(step - 1)} disabled={step <= start} aria-label={t("이전 수")} className="press" style={legacyBtn(false, step <= start)}><SkipBack size={16} /></button>
      <button type="button" onClick={onToggle} className="press" style={legacyBtn(true, false)}><I size={16} />{label}</button>
      <button type="button" onClick={() => onGo(step + 1)} disabled={finished} aria-label={t("다음 수")} className="press" style={legacyBtn(false, finished)}><SkipForward size={16} /></button>
    </div>
  );
}
/* ←/→ 한 수씩, 스페이스 재생·일시정지 */
function usePlayerKeys(on, step, go, toggle) {
  useEffect(() => {
    if (!on) return undefined;
    const h = (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); go(step + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(step - 1); }
      else if (e.key === " ") { e.preventDefault(); toggle(); }
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  });
}

/* kind: 등급(best|only|brilliant), entry: 검증된 유산 항목. 모달·페이지 어디서든 같은 재생기.
   (v0.7.7) 대국 게시물(kind "game")은 한 수를 주목하는 연출 대신 처음부터 끝까지 넘겨 보는 기보 재생기(GamePostPlayer)로. */
export function LegacyPlayer(props) {
  const k = props.kind || (props.entry && props.entry.kind);
  return k === "game" ? <GamePostPlayer entry={props.entry} onKey={props.onKey} /> : <LegacyMovePlayer {...props} />;
}
function LegacyMovePlayer({ kind, entry, autoPlay = true, onKey }) {
  const { sans, moveIndex, playCount } = entry;
  const lite = isLite();
  const root = useMemo(() => entryRoot(entry), [entry]);
  const nameOf = (ply) => moveNumberAt(ply, root ? root.turn : "w") + sans[ply];
  const startCount = Math.max(0, moveIndex - (entry.beforeCount || 0));
  const endCount = Math.min(sans.length, moveIndex + Math.max(1, playCount || 1));
  const { frames, moves } = useMemo(() => buildFrames(sans.slice(0, endCount), root), [sans, endCount, root]);
  const [step, setStep] = useState(startCount), [playing, setPlaying] = useState(false), [introDone, setIntroDone] = useState(false), [epoch, setEpoch] = useState(0);
  const auto = useRef(autoPlay);
  useEffect(() => { const id = setTimeout(() => { setIntroDone(true); if (auto.current) setPlaying(true); }, lite ? 500 : INTRO_MS); return () => clearTimeout(id); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing || !introDone) return undefined;
    if (step >= endCount) { setPlaying(false); return undefined; }
    // (v0.7.7 버그 수정, 사용자 제보 "유산 재생이 지나치게 빠름") 재생 속도는 장식이 아니라 내용이라 가벼운 모드와 무관하게 같은 박자.
    const delay = step === moveIndex ? 1700 : step === moveIndex + 1 ? 2100 : 950;
    const id = setTimeout(() => setStep((s) => Math.min(endCount, s + 1)), delay);
    return () => clearTimeout(id);
  }, [playing, introDone, step, endCount, moveIndex]);
  // 열리는 동안 직접 넘기면 자동 재생은 시작하지 않는다
  const go = useCallback((n) => { auto.current = false; setIntroDone(true); setPlaying(false); setStep(Math.max(startCount, Math.min(endCount, n))); setEpoch((e) => e + 1); }, [startCount, endCount]);
  const toggle = () => { auto.current = false; setIntroDone(true); if (step >= endCount) { setStep(startCount); setEpoch((e) => e + 1); setPlaying(true); } else setPlaying((p) => !p); };
  usePlayerKeys(onKey, step, go, toggle);
  // 방금 둔 수의 등급 — 저장된 kinds(구버전은 없을 수 있음)에서, 없으면 유산 수 자리만 이 유산의 등급으로
  const saved = step > startCount && entry.kinds ? entry.kinds[step - 1] : null;
  const lastKind = step > startCount ? (saved && saved !== "pending" && QCOLOR[saved] ? saved : step - 1 === moveIndex ? kind : null) : null;
  const move = step > startCount ? moves[step - 1] : null;
  const spotlight = step === moveIndex && introDone, landed = step === moveIndex + 1;
  const steps = Array.from({ length: endCount - startCount }, (_, i) => startCount + 1 + i);
  return (
    <div style={{ width: "100%" }}>
      <LegacyStage kind={kind} draw={!lite}
        plaque={<LegacyPlaque turnKey={step + ":" + epoch + (spotlight ? "s" : "")} lit={landed} kind={kind} icon={landed ? badgeIcon(kind, 24) : null}
          title={step > startCount ? nameOf(step - 1) : t("시작 위치")} sub={landed ? QLABEL[kind] || kind : spotlight ? t("이 수에 주목") : null} />}>
        <Board frame={frames[Math.min(step, frames.length - 1)]} move={move} flip={entry.side === "b"} heroMove={moves[moveIndex]} kind={kind} spotlight={spotlight} landed={landed} epoch={epoch} step={step} lastKind={lastKind} />
      </LegacyStage>
      <div style={{ padding: "8px 12px 14px" }}>
        <LegacyTrack steps={steps} step={step} hero={moveIndex + 1} kind={kind} onGo={go} labelOf={(s) => nameOf(s - 1)} />
        <div style={{ height: 8 }} />
        <Controls step={step} start={startCount} end={endCount} playing={playing} onGo={go} onToggle={toggle} />
      </div>
    </div>
  );
}

/* (v0.7.7, 사용자 요청 "대국도 게시물로") 대국 게시물 재생기 — 같은 액자·명판으로 첫 수부터 마지막 수까지 넘겨 본다.
   진행은 막대(input range) 하나 + 이전·재생·다음, 아래에 기보(누르면 그 수로). 키보드 ←/→, 스페이스. */
function GamePostPlayer({ entry, onKey }) {
  const { sans } = entry;
  const root = useMemo(() => entryRoot(entry), [entry]);
  const turn = root ? root.turn : "w";
  const { frames, moves } = useMemo(() => buildFrames(sans, root), [sans, root]);
  const [step, setStep] = useState(0), [playing, setPlaying] = useState(false), [epoch, setEpoch] = useState(0);
  const end = sans.length, finished = step >= end;
  useEffect(() => {
    if (!playing) return undefined;
    if (step >= end) { setPlaying(false); return undefined; }
    const id = setTimeout(() => setStep((n) => Math.min(end, n + 1)), 900);
    return () => clearTimeout(id);
  }, [playing, step, end]);
  const go = useCallback((n) => { setPlaying(false); setStep(Math.max(0, Math.min(end, n))); setEpoch((e) => e + 1); }, [end]);
  const toggle = () => { if (finished) { setStep(0); setEpoch((e) => e + 1); setPlaying(true); } else setPlaying((p) => !p); };
  usePlayerKeys(onKey, step, go, toggle);
  const listRef = useRef(null);
  useEffect(() => {   // 기보 상자 안에서만 스크롤(scrollIntoView는 바깥 화면까지 움직인다)
    const box = listRef.current, el = box && box.querySelector("[data-cur='1']"); if (!el) return;
    const top = el.offsetTop - box.offsetTop; if (top < box.scrollTop) box.scrollTop = top; else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight;
  }, [step]);
  const m = entry.meta || {}, result = m.result && m.result !== "*" ? m.result : null;
  const counter = step + " / " + end;
  return (
    <div style={{ width: "100%" }}>
      <LegacyStage kind="game" draw={!isLite()}
        plaque={<LegacyPlaque turnKey={step + ":" + epoch} lit={finished} kind="game" title={finished && result ? result : step > 0 ? moveNumberAt(step - 1, turn) + sans[step - 1] : t("시작 위치")} sub={finished && result ? t("최종 결과") : counter} />}>
        <Board frame={frames[Math.min(step, frames.length - 1)]} move={step > 0 ? moves[step - 1] : null} flip={entry.side === "b"} heroMove={null} kind="game" spotlight={false} landed={false} epoch={epoch} step={step} lastKind={null} />
      </LegacyStage>
      <div style={{ padding: "8px 12px 14px" }}>
        <input type="range" min={0} max={end} value={step} onChange={(e) => go(parseInt(e.target.value, 10) || 0)} aria-label={t("수 이동")} style={{ width: "100%", margin: "4px 0 8px", accentColor: T.brass }} />
        <div ref={listRef} style={{ display: "flex", flexWrap: "wrap", gap: "2px 4px", maxHeight: 84, overflowY: "auto", overscrollBehavior: "contain", padding: "6px 8px", marginBottom: 12, borderRadius: 10, background: "#FBF5E8", border: "1px solid " + LEGACY_LINE }}>
          {sans.map((san, i) => {
            const cur = i + 1 === step, white = (turn === "w") === (i % 2 === 0);
            return (
              <button key={i} type="button" data-cur={cur ? "1" : "0"} onClick={() => go(i + 1)} style={{ border: "none", background: cur ? "linear-gradient(180deg,#ECCB86,#C49A50)" : "transparent", color: cur ? "#2A1B08" : T.ink, padding: "2px 5px", borderRadius: 5, cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, fontWeight: cur ? 900 : 700 }}>
                {(white || i === 0) && <span style={{ color: cur ? "inherit" : LEGACY_SOFT }}>{moveNumberAt(i, turn)}</span>}{san}
              </button>
            );
          })}
        </div>
        <Controls step={step} start={0} end={end} playing={playing} onGo={go} onToggle={toggle} />
      </div>
    </div>
  );
}

/** 카드 머리줄(배지 + 수 이름·대국 제목 + 설명) — 재생 창과 공유 링크 페이지가 같이 쓴다. */
export function legacyHeadOf(kind, entry, typeLabel) {
  const root = entryRoot(entry), m = entry.meta || {};
  return { icon: postBadge(kind, 30), title: kind === "game" ? (m.white || t("백")) + " vs " + (m.black || t("흑")) : moveNumberAt(entry.moveIndex, root ? root.turn : "w") + entry.sans[entry.moveIndex],
    sub: typeLabel || "" };
}
export const LEGACY_CARD_W = "clamp(280px, calc(100dvh - 290px), 460px)";   // 낮은 화면에서도 보드·버튼이 한 화면에 들어오게
export const legacyCloseBtn = { width: 30, height: 30, flexShrink: 0, borderRadius: 8, background: T.ebony2, color: T.ivory, border: "1px solid #000", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 };

/* 전체 화면 재생 — 기존 호출부(프로필·채팅·피드)가 그대로 쓰는 이름. */
export function LegacyRevealScreen({ typeInfo, entry, onClose }) {
  const kind = entry.kind === "game" ? "game" : (typeInfo && typeInfo.kind) || entry.kind || "best";
  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  const node = (
    <motion.div className="oc-modal-bg" role="dialog" aria-modal="true" aria-label={typeInfo ? typeInfo.label : t("유산")} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", padding: "16px 12px", overflowY: "auto", background: "rgba(10,6,3,.78)" }}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ opacity: 0, y: 22, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.97 }} transition={{ type: "spring", stiffness: 340, damping: 30 }}
        style={{ width: "100%", maxWidth: LEGACY_CARD_W, margin: "auto" }}>
        <LegacyCard head={<><LegacyHeading {...legacyHeadOf(kind, entry, typeInfo && typeInfo.label)} /><button type="button" onClick={onClose} aria-label={t("닫기")} className="press" style={legacyCloseBtn}><X size={15} /></button></>}>
          <LegacyPlayer kind={kind} entry={entry} onKey />
        </LegacyCard>
      </motion.div>
    </motion.div>
  );
  return typeof document !== "undefined" ? createPortal(node, document.body) : null;
}
