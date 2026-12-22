// (v0.7.4, 사용자 요청) 일일 퀘스트 카드 — 학습 탭에서 플레이 탭으로 옮기면서 학습 탭 전용 파일(learn.jsx)에서 분리했다.
// KST 자정 갱신 카운트다운, 오프닝 퀘스트 개별 리롤, 완료 표기는 이 카드가 화면에 나타날 때 애니메이션으로 공개(seen 플래그). 로직·디자인은 v0.7.3 그대로.
import { useState, useEffect, useMemo, useRef } from "react";
import { Check, RotateCcw, Puzzle, CalendarCheck, BookMarked, Timer, Sparkles, ListChecks, Swords, Lock, ChevronLeft, ChevronRight } from "../components/ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { motion } from "framer-motion";
import { SITE_FONT } from "../components/engineLines.jsx";
import { CoinIcon, DEFAULT_QUEST_OPENINGS, questLabelNode, questOpeningMovesText } from "./common.jsx";
import { t, tx, lang } from "../lib/i18n.js";
import { resetClock } from "../lib/questReset.js";
import { MarqueeText } from "../components/keywordScroll.jsx";
import { FacetDiamond, GOLD, facetRamp } from "../components/facetIcons.jsx";
// 다음 KST 자정까지 남은 밀리초
function msUntilKstMidnight(now) {
  now = now || new Date();
  const kst = now.getTime() + 9 * 3600e3;
  const nextMid = (Math.floor(kst / 86400e3) + 1) * 86400e3;
  return nextMid - kst;
}
// (버그) 각 활동 퀘스트를 개별적으로 하루 1회씩 리롤 — 다른 오프닝 플레이 퀘스트로 교체.
// 이미 완료(claimed)한 퀘스트나 이미 리롤한 퀘스트는 교체할 수 없다. 바꿀 오프닝이 없으면 그대로 둔다.
function rerollQuestOpening(dq, idx, recentOpenings) {
  if (!dq || !dq.quests) return dq;
  const rerolled = dq.rerolled || {};
  if (rerolled[idx]) return dq;                        // 이 퀘스트는 이미 리롤함
  if (dq.claimed && dq.claimed["cc_" + idx]) return dq; // 이미 완료한 퀘스트는 리롤 불가
  const q = dq.quests[idx];
  if (!q) return dq;
  const usedOpenings = dq.quests.filter((x) => x.type === "opening").map((x) => x.opening);
  const exclude = new Set([...(dq.banned || []), ...usedOpenings]);
  const pool = [...new Set([...(recentOpenings || []), ...DEFAULT_QUEST_OPENINGS])].filter(Boolean).filter((n) => !exclude.has(n));
  if (!pool.length) return dq;
  const next = pool[Math.floor(Math.random() * pool.length)];
  const quests = dq.quests.map((x, i) => (i === idx ? { type: "opening", opening: next } : x));
  const banned = q.type === "opening" ? [...(dq.banned || []), q.opening] : (dq.banned || []);
  return { ...dq, quests, banned, rerolled: { ...rerolled, [idx]: true } };
}
// (17차→18차) 일일 퀘스트 카드 — 학습 탭으로 분리. KST 자정 갱신 카운트다운, 오프닝 퀘스트 1회 리셋,
// 완료 표기는 학습 탭에 최초 진입할 때 애니메이션으로 공개(seen 플래그).
function fmtRemainHMS(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return String(Math.floor(s / 3600)).padStart(2, "0") + ":" + String(Math.floor((s % 3600) / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}
// fill(v0.7.8): 데스크톱 플레이 탭에서 옆의 일반 대국·데크메이트 블록과 위아래 끝을 맞추려고 칸 높이를 채운다(남는 높이는 퀘스트 줄 사이에 고르게).
// grow(v0.8.8, 사용자 요청): 데스크톱 격자에서 칸이 높아져도 줄 사이가 벌어지지 않게, 줄·보상 블록과 그 안의 아이콘·글자를 같은 비율(k)로 키운다
//  (줄 사이 간격은 플레이 퀘스트와 같은 8px 고정). k는 카드 높이에서 고정된 머리띠·여백을 뺀 값을 기준 높이로 나눈 것.
const GROW_FIXED = 140, GROW_ROW = 72, GROW_REWARD = 104, GROW_MAX = 1.7;
// compact(v0.8.0): 모바일 넘김 페이지에서 플레이 퀘스트와 합쳐 옆 플레이 페이지 높이에 맞추려고 줄·머리띠를 촘촘하게(내용은 같음).
export function DailyQuestCard({ dailyQuest, setDailyQuest, recentOpenings, onOpenOpening, hasChesscom, highlight, fill = false, compact = false, grow = false }) {
  const dq = dailyQuest;
  // (v0.8.0 버그 수정) 하이라이트 줄로의 스크롤은 배지를 누를 때(nonce) 한 번만 — 예전엔 ref 콜백(렌더마다 새 함수)에서 scrollIntoView를 불러,
  //  카운트다운 때문에 1초마다 다시 그려질 때마다 그 줄로 다시 끌려가 다른 곳으로 스크롤할 수 없었다.
  const hiRef = useRef(null);
  useEffect(() => {
    if (!highlight) return undefined;
    const id = setTimeout(() => { try { if (hiRef.current) hiRef.current.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" }); } catch { } }, 220);
    return () => clearTimeout(id);
  }, [highlight && highlight.nonce]);
  const [remain, setRemain] = useState(msUntilKstMidnight());
  useEffect(() => { const iv = setInterval(() => setRemain(msUntilKstMidnight()), 1000); return () => clearInterval(iv); }, []);
  // (버그 수정) questOpeningMovesText는 표에 없는 이름이면 오프닝 트리를 처음부터 훑는(BFS) 탐색을
  // 한다 — 이 카드는 갱신 카운트다운 때문에 1초마다 리렌더되므로, 매 렌더마다 다시 돌리지 않도록
  // 퀘스트 목록이 실제로 바뀔 때만(리롤·자정 갱신) 계산해 둔다.
  const openingMovesTexts = useMemo(() => (dq && dq.quests ? dq.quests.map((q) => q.type === "opening" ? questOpeningMovesText(q.opening) : null) : []), [dq && dq.quests]);
  // (UX1) 완료됐지만 아직 확인(seen)하지 않은 퀘스트 — 진입 직후엔 미완료처럼 보여주다가 잠시 후
  // 클리어 애니메이션과 함께 완료 상태로 전환하고, 애니메이션이 끝나면 seen으로 기록한다.
  const [revealed, setRevealed] = useState({});
  useEffect(() => {
    if (!dq) return;
    const keys = ["puzzle", "dailypuzzle", "cc_0", "cc_1", "cc_2"].filter((k) => dq.claimed[k] && !(dq.seen || {})[k]);
    if (!keys.length) return;
    const t1 = setTimeout(() => setRevealed((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, true])) })), 400);
    const t2 = setTimeout(() => setDailyQuest((d) => d ? { ...d, seen: { ...(d.seen || {}), ...Object.fromEntries(keys.map((k) => [k, true])) } } : d), 2100);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [dq && dq.date, dq && JSON.stringify(dq.claimed)]);
  const cardRef = useRef(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = cardRef.current; if (!grow || !el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => { const v = Math.min(GROW_MAX, Math.max(1, (e.contentRect.height - GROW_FIXED) / (5 * GROW_ROW + GROW_REWARD))); setK((p) => (Math.abs(p - v) > 0.01 ? v : p)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [grow, !!dq]);
  if (!dq) return null;
  const z = (n) => Math.round(n * k * 10) / 10;   // 줄 안의 크기 — 모두 같은 비율로
  const seen = dq.seen || {};
  const shownDone = (k) => dq.claimed[k] && (seen[k] || revealed[k]);
  const clearing = (k) => revealed[k] && !seen[k];
  const allDone = dq.claimed.puzzle && dq.claimed.dailypuzzle && [0, 1, 2].every((i) => dq.claimed["cc_" + i]);
  const doneCount = (dq.claimed.puzzle ? 1 : 0) + (dq.claimed.dailypuzzle ? 1 : 0) + [0, 1, 2].filter((i) => dq.claimed["cc_" + i]).length;
  // (v0.7.3, 사용자 요청) 일일 퀘스트 보드 — 그라데이션 없이 단색 면과 얇은 테두리로만 구성하고, 아이콘은 가는 선(1.75) 하나로 통일, 색은 채도를 낮춘 4색(강청·호박·세이지·황동)만 쓴다.
  // 퀘스트마다 아이콘 칸은 "그 색 14% 면 + 40% 테두리 + 같은 색 선 아이콘"이고, 완료하면 세이지 초록 면과 체크로 바뀐다. 로직(공개 연출·하이라이트·리롤)은 그대로다.
  // (사용자 요청) 분석 탭 퀘스트 배지를 눌러 들어왔을 때, 해당 오프닝 퀘스트 줄에 눈에 띄는 하이라이트 애니메이션을 재생하고 화면에 보이도록 스크롤한다.
  const INK = "rgba(90,58,34,.10)", SURFACE = "rgba(255,255,255,.55)", LINE = "#D6C29A", BRASS = "#A8842F", SAGE = "#3F7A3A", MUTED = "#7A6648";
  const reset = resetClock(lang);
  const row = ({ k: key, Icon, title, sub, progress, extras, highlighted, hue }) => {
    const done = shownDone(key), flash = clearing(key);
    const tone = done ? SAGE : hue;
    return (
      <motion.div ref={highlighted ? hiRef : undefined}
        layout={false}
        // (v0.8.0, 사용자 요청) 분석 탭 퀘스트 배지로 들어왔을 때 — 두 번 튀어 오르고, 금빛 띠가 테두리를 따라 돌며
        animate={flash ? { scale: [1, 1.03, 1] } : highlighted ? { scale: [1, 1.035, 1, 1.035, 1] } : { scale: 1 }}
        transition={highlighted && !flash ? { duration: 1.3, delay: 0.45, ease: "easeInOut" } : { duration: 0.45 }}
        style={{ position: "relative", display: "flex", alignItems: "center", gap: compact ? 10 : z(12), padding: compact ? "7px 10px" : z(11) + "px " + z(12) + "px", borderRadius: z(12), ...(grow ? { height: "100%", boxSizing: "border-box" } : null),
          background: done ? "#E4EFD8" : highlighted ? "#FFF8E6" : SURFACE, border: (highlighted ? "2px solid " : "1px solid ") + (highlighted ? BRASS : done ? "#A9C589" : LINE) }}>
        {highlighted && <QuestSpotlight />}
        <span style={{ position: "relative", width: compact ? 32 : z(40), height: compact ? 32 : z(40), borderRadius: compact ? 10 : z(12), flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: tone + "24", border: "1px solid " + tone + "66" }}>
          {done ? <Check size={compact ? 17 : z(20)} strokeWidth={2.4} color={SAGE} /> : <Icon size={compact ? 17 : z(20)} color={tone} strokeWidth={1.75} />}
          {flash && <Sparkles size={15} color={BRASS} className="dq-spark" style={{ position: "absolute", top: -7, right: -7 }} />}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          {/* (v0.8.3) 퀘스트 내용은 한 줄. 넘치면 분석 탭 오프닝 이름처럼 왕복 */}
          <MarqueeText bounce height={compact ? 17 : z(18)} style={{ fontSize: compact ? 13 : z(13.5), fontWeight: 700, color: done ? "#3F7A3A" : "#3A2516" }}>{title}</MarqueeText>
          {sub && <div style={{ fontSize: z(11.5), color: done ? "#5E8A52" : MUTED, marginTop: z(2), lineHeight: 1.35, ...(grow ? { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } : null) }}>{sub}</div>}
          {progress != null && !done && (
            <div style={{ height: z(5), borderRadius: 3, background: INK, marginTop: compact ? 5 : z(6), overflow: "hidden" }}>
              <motion.div initial={{ width: 0 }} animate={{ width: Math.round(progress * 100) + "%" }} transition={{ duration: 0.7, ease: [0.22, 0.9, 0.32, 1] }} style={{ height: "100%", background: hue, borderRadius: 3 }} />
            </div>
          )}
        </div>
        {extras}
        {/* (v0.1.2) 개별 퀘스트 클리어 보상을 XP에서 OC 나이트 코인으로 바꿈. */}
        <span className="flex items-center gap-1" style={{ flexShrink: 0, fontSize: z(12), fontWeight: 700, color: done ? "#5E8A52" : "#8A6C2F", background: INK, border: "1px solid " + LINE, borderRadius: 999, padding: z(3) + "px " + z(9) + "px " + z(3) + "px " + z(10) + "px" }}>+10 <CoinIcon size={z(14)} /></span>
      </motion.div>
    );
  };
  // 데스크톱(grow)은 줄이 칸 높이를 똑같이 나눠 가진다
  const slot = (id, o) => <div key={id} style={grow ? { flex: "1 1 auto" } : undefined}>{row(o)}</div>;
  return (
    <div ref={cardRef} data-daily-quest="" style={{ marginBottom: fill ? 0 : 16, borderRadius: 16, overflow: "hidden", border: "1px solid " + LINE, background: "#F1E6D0", boxShadow: "0 3px 0 #B59A6E", ...(fill ? { height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column" } : null) }}>
      <style>{"@keyframes dqSpark{0%{transform:scale(.3) rotate(0);opacity:0}40%{opacity:1}100%{transform:scale(1.4) rotate(90deg);opacity:0}} .dq-spark{animation:dqSpark .9s ease-out 1}"}</style>
      {/* 머리띠 */}
      <div className="flex items-center justify-between" style={{ gap: 8, padding: compact ? "9px 12px" : "13px 14px", background: "rgba(255,255,255,.35)", borderBottom: "1px solid " + LINE, flexWrap: "wrap" }}>
        <div className="flex items-center" style={{ gap: 10, minWidth: 0 }}>
          <span style={{ width: 36, height: 36, borderRadius: 11, display: "flex", alignItems: "center", justifyContent: "center", background: BRASS + "24", border: "1px solid " + BRASS + "66" }}><ListChecks size={19} color={BRASS} strokeWidth={1.75} /></span>
          <div>
            <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: ".24em", color: BRASS }}>DAILY QUEST</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#2A1B0E", lineHeight: 1.15 }}>{t("일일 퀘스트")}</div>
          </div>
        </div>
        <div className="flex items-center" style={{ gap: 7, flexWrap: "wrap" }}>
          {/* (v0.8.8, 사용자 요청) n/5 알약은 없애고, 남은 시간 옆에 초기화 시각을 고른 언어의 표준시로 보여 준다(초기화 순간은 모두 같은 KST 자정 — lib/questReset.js) */}
          <span role="timer" aria-label={t("초기화까지 {0}, 매일 {1}", fmtRemainHMS(remain), reset)} title={t("매일 {0} 초기화", reset)} style={{ display: "flex", flexDirection: grow ? "row" : "column", alignItems: grow ? "center" : "flex-end", gap: grow ? 6 : 1, fontSize: 11.5, fontWeight: 600, fontFamily: SITE_FONT, color: MUTED, background: INK, border: "1px solid " + LINE, borderRadius: grow ? 999 : 10, padding: grow ? "3px 10px" : "4px 9px", lineHeight: 1.25, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Timer size={12} strokeWidth={1.9} /><b style={{ color: "#5A3A22", fontWeight: 800 }}>{fmtRemainHMS(remain)}</b></span>
            {grow && <span aria-hidden="true" style={{ width: 1, height: 11, background: LINE }} />}
            <span style={{ fontSize: grow ? 11.5 : 10.5 }}>{reset}</span>
          </span>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: compact ? 6 : 8, padding: compact ? 10 : 12, ...(fill && !compact ? { flex: 1, justifyContent: grow ? undefined : "space-evenly" } : null), ...(compact ? { flex: 1, minHeight: 0, overflowY: "auto" } : null) }}>
        {slot("puzzle", { k: "puzzle", Icon: Puzzle, hue: "#3E7CC4", title: t("새 퍼즐 {0}회 풀기", dq.puzzleTarget), sub: dq.puzzleCount + "/" + dq.puzzleTarget, progress: dq.puzzleTarget ? Math.min(1, dq.puzzleCount / dq.puzzleTarget) : 0 })}
        {/* (v0.2.2 UI#4) 두 번째 퀘스트는 항상 '오늘의 퍼즐 풀기'로 고정 — 퍼즐 탭 맨 위 오늘의 퍼즐을 풀면 완료된다. */}
        {slot("dailypuzzle", { k: "dailypuzzle", Icon: CalendarCheck, hue: "#C47A1E", title: t("일일 퍼즐 풀기"), sub: t("소셜 탭 맨 위 ‘일일 퍼즐’ 풀기") })}
        {(dq.quests || []).map((q, i) => {
          const isOpening = q.type === "opening";
          // (버그) 각 퀘스트를 개별적으로 1회씩 리롤 — 이미 리롤했거나 이미 완료한 퀘스트는 불가.
          const canReroll = !((dq.rerolled || {})[i]) && !dq.claimed["cc_" + i];
          const highlighted = isOpening && !!highlight && highlight.opening === q.opening;
          return (
            // (사용자 요청) key에 highlight.nonce를 섞어, 같은 오프닝을 배지로 연달아 눌러도 매번 새로 마운트되어 하이라이트 애니메이션이 다시 재생되게 한다.
            <div key={i + (highlighted ? "-" + highlight.nonce : "")} onClick={() => isOpening && onOpenOpening && onOpenOpening(q.opening)} className={isOpening ? "press" : undefined} style={{ cursor: isOpening ? "pointer" : "default", ...(grow ? { flex: "1 1 auto" } : null) }}>
              {row({ k: "cc_" + i, Icon: isOpening ? BookMarked : Swords, hue: "#3F8A57", title: questLabelNode(q), sub: !hasChesscom ? t("설정에서 chess.com 계정 연동 필요") : (isOpening ? openingMovesTexts[i] : null), highlighted,
                /* 이 퀘스트만 다른 오프닝 플레이 퀘스트로 교체(퀘스트당 1회) — 교체된 오프닝은 그날 다시 안 나옴 */
                extras: canReroll ? (
                  <button onClick={(e) => { e.stopPropagation(); setDailyQuest((d) => rerollQuestOpening(d, i, recentOpenings)); }} className="press" title={t("이 퀘스트만 교체 (퀘스트당 1회)")} aria-label={t("이 퀘스트만 교체 (퀘스트당 1회)")}
                    style={{ flexShrink: 0, width: z(28), height: z(28), borderRadius: z(9), border: "1px solid " + LINE, background: INK, color: MUTED, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><RotateCcw size={z(14)} strokeWidth={1.9} /></button>
                ) : null })}
            </div>
          );
        })}
      </div>
      <QuestRewardTrack count={doneCount} claimed={!!dq.bonusClaimed} z={z} />
    </div>
  );
}

/* (v0.8.8, 사용자 요청) 모든 퀘스트 완료 보상 — 게임의 시즌 보상 길처럼: 어두운 판 위로 마디 다섯 개가 이어지고, 끝에 보상 코인이 놓인다.
   끝낸 만큼 금빛 길이 차오르고 마디 보석이 켜진다. 다음 마디는 숨 쉬듯 커졌다 작아지고, 다 채우면 코인이 빛 조각과 함께 떠오른다. 모두 단색 면. */
const RW = { bg: "#2E1D10", edge: "#17100A", line: "#5C4224", cream: "#F7EBCF", soft: "#BFA67A" };
function QuestRewardTrack({ count, claimed, z }) {
  const all = count >= 5, node = z(20), coin = z(46), dim = facetRamp("#6B543A");
  const state = all ? (claimed ? t("획득 완료") : t("획득")) : t("{0}개 남음", 5 - count);
  return (
    <div data-quest-reward="" style={{ flexShrink: 0, margin: "0 12px 12px", padding: z(12) + "px " + z(14) + "px", borderRadius: z(12), display: "flex", alignItems: "center", gap: z(12), background: RW.bg, border: "1px solid " + (all ? GOLD.l2 : RW.line), boxShadow: "0 3px 0 " + RW.edge }}>
      <style>{"@keyframes rwNext{0%,100%{transform:scale(.86)}50%{transform:scale(1.12)}} .rw-next{animation:rwNext 1.6s ease-in-out infinite} @keyframes rwCoin{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}} .rw-coin{animation:rwCoin 2s ease-in-out infinite} @keyframes rwBit{0%,100%{opacity:0;transform:scale(.4)}50%{opacity:1;transform:scale(1)}} .rw-bit{animation:rwBit 1.8s ease-in-out infinite} html[data-perf=\"lite\"] :is(.rw-next,.rw-coin,.rw-bit){animation:none}"}</style>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: z(13.5), fontWeight: 800, color: RW.cream, letterSpacing: "-.01em" }}>{t("모든 퀘스트 완료 보상")}</span>
          <span style={{ flexShrink: 0, fontSize: z(11.5), fontWeight: 800, color: all ? GOLD.l1 : RW.soft }}>{state}</span>
        </div>
        {/* 길 — 마디 다섯 개. 앞 구간(왼쪽 끝 → 첫 마디)부터 마디마다 하나씩 */}
        <div role="progressbar" aria-valuemin={0} aria-valuemax={5} aria-valuenow={count} aria-label={t("모든 퀘스트 완료 보상")} style={{ display: "flex", alignItems: "center", marginTop: z(12), height: node }}>
          {[0, 1, 2, 3, 4].map((i) => {
            const on = i < count, next = i === count;
            return (
              <div key={i} style={{ flex: 1, display: "flex", alignItems: "center", minWidth: 0 }}>
                <span style={{ flex: 1, height: z(7), background: RW.edge, borderRadius: i === 0 ? "4px 0 0 4px" : 0, overflow: "hidden" }}>
                  <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: on ? 1 : 0 }} transition={{ duration: 0.28, delay: on ? i * 0.14 : 0, ease: "easeOut" }} style={{ display: "block", height: "100%", transformOrigin: "0 50%", background: GOLD.l3, boxShadow: "inset 0 " + z(2) + "px 0 " + GOLD.l1 }} />
                </span>
                <span className={next ? "rw-next" : undefined} style={{ flexShrink: 0, width: node, height: node, margin: "0 -" + z(2) + "px", position: "relative", zIndex: 1, display: "flex" }}>
                  <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><FacetDiamond cx={12} cy={12} r={11.5} R={on ? GOLD : dim} gem={on} /></svg>
                </span>
              </div>
            );
          })}
          <span style={{ width: z(16), height: z(7), background: RW.edge, overflow: "hidden", borderRadius: "0 4px 4px 0" }}><motion.span initial={{ scaleX: 0 }} animate={{ scaleX: all ? 1 : 0 }} transition={{ duration: 0.28, delay: all ? 0.7 : 0 }} style={{ display: "block", height: "100%", transformOrigin: "0 50%", background: GOLD.l3, boxShadow: "inset 0 " + z(2) + "px 0 " + GOLD.l1 }} /></span>
        </div>
      </div>
      <div style={{ flexShrink: 0, position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: z(3) }}>
        <span className={all && !claimed ? "rw-coin" : undefined} style={{ position: "relative", display: "flex", opacity: all ? 1 : 0.78 }}>
          <CoinIcon size={coin} />
          {claimed && <span aria-hidden="true" style={{ position: "absolute", right: -z(4), bottom: -z(2), width: z(18), height: z(18), borderRadius: "50%", background: "#3F7A3A", border: "2px solid " + RW.bg, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center" }}><Check size={z(11)} color="#FFFFFF" /></span>}
        </span>
        <b style={{ fontSize: z(12.5), fontWeight: 900, fontFamily: SITE_FONT, color: all ? GOLD.l1 : RW.cream, lineHeight: 1 }}>+100</b>
        {all && [[-6, 2, 0], [44, -4, 0.6], [40, 30, 1.1]].map(([x, y, d], i) => <svg key={i} className="rw-bit" viewBox="0 0 24 24" width={z(10)} height={z(10)} aria-hidden="true" style={{ position: "absolute", left: z(x), top: z(y), animationDelay: d + "s" }}><FacetDiamond cx={12} cy={12} r={11} R={GOLD} gem={false} /></svg>)}
      </div>
    </div>
  );
}

// (v0.7.4, 사용자 요청) 플레이 퀘스트 — 일일 퀘스트 바로 아래의 같은 크림색 블록. 일반 대국·미니게임에서 조건을 달성하면 클리어된다.
// (v0.7.6, 사용자 요청) 초기화 없는 한 번짜리 목표 + 퀘스트당 코인 보상. 로그인했으면 서버가 센 진행값(playQuest.server)과 수령 여부(claimed)를 보여 준다(lib/playQuest.js).
// (v0.7.8, 사용자 요청) "장" 단위 — 우상단 "n장"과 < > 버튼으로 앞뒤 장을 넘겨 보고, 앞 장을 모두 깨야 열리는 장은 자물쇠로 잠가 보여 준다. 처음엔 지금 진행 중인 장을 연다.
//  fill: 데스크톱 플레이 탭에서 옆의 미니게임 블록과 위아래를 맞추려고 칸 높이를 채운다(퀘스트 줄이 남는 높이를 나눠 가짐).
import { PLAY_QUEST_CHAPTERS, normalizePlayQuest, questDone, clearedCount, chapterUnlocked, currentChapter } from "../lib/playQuest.js";
export function PlayQuestCard({ playQuest, loggedIn, fill = false, compact = false }) {
  const INK = "rgba(90,58,34,.10)", LINE = "#D6C29A", BRASS = "#A8842F", SAGE = "#3F7A3A", MUTED = "#7A6648";
  const s = playQuest && playQuest.server ? playQuest : normalizePlayQuest(playQuest);
  const claimed = new Set((s.server && s.claimed) || []);
  const cur = currentChapter(s), total = PLAY_QUEST_CHAPTERS.length;
  const [view, setView] = useState(cur);
  useEffect(() => { setView(cur); }, [cur]);   // 장을 다 깨면 다음 장으로 넘어간다
  const quests = PLAY_QUEST_CHAPTERS[view - 1] || [];
  const locked = !chapterUnlocked(s, view);
  const done = clearedCount(s, view), all = !locked && done === quests.length;
  const navBtn = (dir, disabled) => {
    const Icon = dir < 0 ? ChevronLeft : ChevronRight;
    return (
      <button onClick={() => !disabled && setView((v) => Math.min(total, Math.max(1, v + dir)))} disabled={disabled} className="press" aria-label={dir < 0 ? t("이전 장") : t("다음 장")} title={dir < 0 ? t("이전 장") : t("다음 장")}
        style={{ width: 26, height: 26, borderRadius: 8, border: "1px solid " + LINE, background: INK, color: disabled ? "#BFAE8C" : "#5A3A22", cursor: disabled ? "default" : "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1, flexShrink: 0 }}><Icon size={14} /></button>
    );
  };
  return (
    <div style={{ marginBottom: fill ? 0 : 16, borderRadius: 16, overflow: "hidden", border: "1px solid " + LINE, background: "#F1E6D0", boxShadow: "0 3px 0 #B59A6E", ...(fill ? { height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column" } : null) }}>
      <div className="flex items-center justify-between" style={{ gap: 8, padding: compact ? "9px 12px" : "13px 14px", background: "rgba(255,255,255,.35)", borderBottom: "1px solid " + LINE }}>
        <div className="flex items-center" style={{ gap: 10, minWidth: 0 }}>
          <span style={{ width: 36, height: 36, borderRadius: 11, display: "flex", alignItems: "center", justifyContent: "center", background: BRASS + "24", border: "1px solid " + BRASS + "66" }}><Swords size={19} color={BRASS} strokeWidth={1.75} /></span>
          <div>
            <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: ".24em", color: BRASS }}>PLAY QUEST</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#2A1B0E", lineHeight: 1.15 }}>{t("플레이 퀘스트")}</div>
          </div>
        </div>
        {/* (v0.7.8, 사용자 요청) n/5 대신 "n장" + 이전·다음 장 버튼 */}
        <div className="flex items-center" style={{ gap: 6, flexShrink: 0 }}>
          {navBtn(-1, view <= 1)}
          <span className="flex items-center gap-1" style={{ minWidth: 46, justifyContent: "center", fontSize: 12.5, fontWeight: 800, fontFamily: SITE_FONT, color: locked ? MUTED : all ? SAGE : "#8A6C2F", background: INK, border: "1px solid " + LINE, borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap" }}>
            {locked && <Lock size={11} color={MUTED} />}{t("{0}장", view)}
          </span>
          {navBtn(1, view >= total)}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: compact ? 6 : 8, padding: compact ? 10 : 12, ...(fill ? { flex: 1, minHeight: 0, overflowY: "auto" } : null) }}>
        {quests.map((q) => {
          const curN = Math.min(q.target, q.count(s)), ok = !locked && questDone(q, s), tone = locked ? "#9A8A6E" : ok ? SAGE : "#3E7CC4";
          return (
            <div key={q.key} style={{ display: "flex", alignItems: "center", gap: compact ? 10 : 12, padding: compact ? "7px 10px" : "11px 12px", borderRadius: 12, background: locked ? "rgba(90,58,34,.06)" : ok ? "#E4EFD8" : "rgba(255,255,255,.55)", border: "1px solid " + (ok ? "#A9C589" : LINE), ...(fill ? { flex: 1 } : null) }}>
              <span style={{ width: compact ? 32 : 40, height: compact ? 32 : 40, borderRadius: compact ? 10 : 12, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: tone + "24", border: "1px solid " + tone + "66" }}>
                {locked ? <Lock size={compact ? 15 : 18} color={tone} /> : ok ? <Check size={compact ? 17 : 20} strokeWidth={2.4} color={SAGE} /> : <Swords size={compact ? 17 : 20} color={tone} strokeWidth={1.75} />}
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: locked ? MUTED : ok ? "#3F7A3A" : "#3A2516", lineHeight: 1.3 }}>{q.title()}</div>
                {locked ? <div style={{ fontSize: 11, color: MUTED, marginTop: 3 }}>{t("{0}장을 모두 클리어하면 열림", view - 1)}</div> : !ok && (
                  <div style={{ height: 5, borderRadius: 3, background: INK, marginTop: 8, overflow: "hidden" }}>
                    <motion.div initial={false} animate={{ width: Math.round((curN / q.target) * 100) + "%" }} transition={{ duration: 0.6, ease: [0.22, 0.9, 0.32, 1] }} style={{ height: "100%", background: tone, borderRadius: 3 }} />
                  </div>
                )}
              </div>
              <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                {!locked && <span style={{ fontSize: 12, fontWeight: 700, fontFamily: SITE_FONT, color: ok ? "#5E8A52" : MUTED, background: INK, border: "1px solid " + LINE, borderRadius: 999, padding: "3px 10px" }}>{ok ? (claimed.has(q.key) ? t("완료") : t("클리어")) : curN + "/" + q.target}</span>}
                <span className="flex items-center gap-1" style={{ fontSize: 11.5, fontWeight: 700, fontFamily: SITE_FONT, color: claimed.has(q.key) ? "#5E8A52" : locked ? MUTED : "#8A6C2F", opacity: claimed.has(q.key) || locked ? 0.75 : 1 }}>+{q.coins} <CoinIcon size={13} /></span>
              </div>
            </div>
          );
        })}
      </div>
      {/* (v0.8.1, 사용자 요청) 플레이 퀘스트 아래 설명 문구 삭제 */}
    </div>
  );
}
// (v0.8.0, 사용자 요청) 분석 탭 수 블록의 퀘스트 배지로 들어온 퀘스트 줄 표시 — 테두리를 따라 도는 금빛 띠(.dq-ring). (v0.8.8, 사용자 요청) 줄 위 이름표는 없앴고, 다른 탭에 다녀오면 표시도 사라진다(App이 questHighlight를 지움).
//  띠는 이 줄이 하이라이트인 동안 계속 돌아 다른 줄과 확실히 구분된다(가벼운 모드에선 세 바퀴만). 아이콘은 파셋 세트(CLAUDE.md).
function QuestSpotlight() {
  return (
    <>
      {/* 테두리를 도는 빛 — conic-gradient 띠를 mask로 테두리 모양만 남긴다(카드 면은 단색 규칙 그대로, 이 효과만 덧씌움) */}
      <style>{".dq-ring{position:absolute;inset:-5px;border-radius:16px;padding:3px;pointer-events:none;overflow:hidden;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)} .dq-ring>i{position:absolute;left:50%;top:50%;width:160%;aspect-ratio:1;translate:-50% -50%;background:conic-gradient(from 0deg,rgba(245,213,138,0) 0deg,#F5D58A 50deg,#C9A45C 95deg,rgba(201,164,92,0) 140deg,rgba(245,213,138,0) 360deg);animation:dqRing 1.6s linear infinite} @keyframes dqRing{to{rotate:360deg}} html[data-perf=\"lite\"] .dq-ring>i{animation-iteration-count:3}"}</style>
      <span className="dq-ring" aria-hidden="true"><i /></span>
    </>
  );
}
