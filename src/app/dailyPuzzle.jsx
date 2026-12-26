// (v0.8.5, 사용자 요청) 일일 퍼즐 전용 화면 — 퍼즐 번호 하나에서 날짜로 고른 라인 하나(lib/dailyLine.js)만 푼다.
// (v0.9.0, 사용자 요청) 보드·애니메이션·수 아이콘·힌트는 일반 퍼즐 풀이 화면(puzzle.jsx PuzzleSolver)을 그대로 쓴다 — 순환 import를 피하려고 PuzzleTab이 Solver로 넘긴다.
//  · 1페이지(데스크톱 왼쪽): 날짜와 체스보드. 코치·설명 글은 없다.
//  · 2페이지(데스크톱 오른쪽): 퍼즐 정보 — 이름·오프닝·번호·라인·테마·차례, 찾을 내 수 진행(보석), 완료 표시·연속 일수
//  (v0.9.1, 사용자 요청) 2페이지에 오늘 이 일일 퍼즐을 푼 인원과 푼 친구, 친구에게 보내기(원래 퍼즐)를 함께 보여 준다.
//  · 풀면: 일일 퍼즐 완료(onSolved, id "daily:날짜") + 원래 퍼즐의 그 라인 풀이로도 인정(onLineSolved — 별·XP는 서버가 그 퍼즐의 실제 라인으로 확인)
import { useEffect, useMemo, useRef, useState } from "react";
import { T } from "../lib/theme.js";
import { t, WORD_BREAK } from "../lib/i18n.js";
import { SITE_FONT } from "../components/engineLines.jsx";
import { PieceGlyph } from "../components/pieces.jsx";
import { FacetCrown, FacetDiamond, GOLD, facetRamp } from "../components/facetIcons.jsx";
import { puzzleNo, puzzleShareSend, puzzleThemeLabel, usersProfiles } from "./common.jsx";
import { SB_ON, sbCount, sbSelect } from "../lib/supabaseClient.js";
import { FriendSharePane } from "../components/friendSharePane.jsx";
import { InfoRow } from "../components/infoRow.jsx";
import { isDailyLine, dailySolverPuzzle } from "../lib/dailyLine.js";

const ACCENT = "#C49A50";   // 사이트 금빛 갈색(T.brass)

/* 찾을 내 수 진행 — 찾은 수는 금빛 보석, 지금 찾을 수는 갈색 보석, 남은 수는 작은 어두운 보석 */
function DailyGems({ total, found, solved, size = 20 }) {
  return (
    <div role="list" aria-label={t("{0}/{1} 완료", solved ? total : found, total)} style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
      {Array.from({ length: total }, (_, i) => {
        const done = solved || i < found, cur = !solved && i === found;
        return (
          <svg key={i} role="listitem" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <FacetDiamond cx={12} cy={12} r={done || cur ? 10 : 7.5} R={done ? GOLD : cur ? facetRamp(ACCENT) : facetRamp("#6B5A45")} gem={done || cur} />
          </svg>
        );
      })}
    </div>
  );
}

/* 완료 표지 — 파셋 왕관 */
function DailyDoneMark({ size = 46 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <FacetCrown x={24} y={26} s={38} R={GOLD} />
    </svg>
  );
}

const fmtDate = (d) => String(d || "").replace(/-/g, "/");

/* 그날의 일일 퍼즐을 푼 사람 — 풀면 App onSolved가 puzzle_solvers에 "daily:날짜"의 번호로 한 사람당 한 줄을 남긴다(로그인한 사람만).
   count: 전체 인원(null = 아직 모름·실패), friends: 푼 친구의 프로필(먼저 푼 순서) */
function useDailySolvers(id, friendUids, done, myUid) {
  const [st, setSt] = useState({ id: null, count: null, friends: null });
  const fkey = (friendUids || []).slice().sort().join(",");
  useEffect(() => {
    if (!SB_ON) return undefined;
    let off = false; const base = "puzzle_solvers?no=eq." + puzzleNo(id);
    const load = async () => {
      const [count, friends] = await Promise.all([
        sbCount(base + "&select=uid").catch(() => null),
        !fkey ? [] : sbSelect(base + "&uid=in.(" + fkey + ")&select=uid&order=solved_at.asc").then(async (rows) => {
          const ids = (rows || []).map((r) => r.uid), pm = await usersProfiles(ids);
          return ids.filter((u) => pm[u]).map((u) => ({ uid: u, username: pm[u].username, pub: pm[u].pub || {} }));
        }).catch(() => null),
      ]);
      if (!off) setSt({ id, count, friends });
    };
    // 방금 풀었으면 내 기록이 저장될 시간을 잠깐 준다
    const timer = setTimeout(load, done ? 1200 : 0);
    return () => { off = true; clearTimeout(timer); };
  }, [id, fkey, done]);
  const cur = st.id === id ? st : { count: null, friends: null };
  return { friends: cur.friends, count: cur.count == null ? null : Math.max(cur.count, done && myUid ? 1 : 0) };
}
const SOLVER_ROWS = 3;
function DailySolvers({ count, friends, myUid, onOpenProfile }) {
  const [all, setAll] = useState(false);
  const shown = friends ? (all ? friends : friends.slice(0, SOLVER_ROWS)) : [];
  return (
    <div style={{ marginTop: 16 }}>
      <div className="flex items-center justify-between" style={{ gap: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 900, color: T.ink }}>{t("전체 해결 인원")}</span>
        <span style={{ fontSize: 17, fontWeight: 900, color: "#8A6A18", fontVariantNumeric: "tabular-nums" }}>{count == null ? "-" : t("{0}명", count.toLocaleString())}</span>
      </div>
      {myUid && friends && <div style={{ marginTop: 8, fontSize: 11.5, fontWeight: 800, color: T.inkSoft }}>{t("해결한 친구")}</div>}
      {myUid && friends && friends.length === 0 && <div style={{ marginTop: 4, fontSize: 12.5, color: T.inkSoft }}>{t("아직 푼 친구가 없습니다.")}</div>}
      {shown.map((f) => {
        const name = f.pub.nickname || f.pub.displayId || f.username || "";
        return (
          <button key={f.uid} type="button" onClick={() => onOpenProfile && onOpenProfile(f.username)} className="press" style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 44, padding: "4px 0", border: "none", background: "none", cursor: "pointer", textAlign: "left", fontFamily: SITE_FONT }}>
            {f.pub.photo ? <img src={f.pub.photo} alt="" loading="lazy" style={{ width: 32, height: 32, borderRadius: 9, objectFit: "cover", flexShrink: 0 }} />
              : <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: 9, flexShrink: 0, background: T.brass, color: "#241509", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900 }}>{(name || "?")[0].toUpperCase()}</span>}
            <span style={{ minWidth: 0, fontSize: 13.5, fontWeight: 800, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
          </button>
        );
      })}
      {friends && friends.length > SOLVER_ROWS && !all && <button type="button" onClick={() => setAll(true)} className="press" style={{ width: "100%", minHeight: 36, border: "1px solid #DCCBA8", borderRadius: 9, background: "none", color: "#6B4F22", fontSize: 12.5, fontWeight: 800, cursor: "pointer", fontFamily: SITE_FONT }}>{t("더 보기")} ({friends.length - SOLVER_ROWS})</button>}
    </div>
  );
}

function DailyInfo({ puzzle, found, done, streak, myUid, friendUids, onOpenProfile, onFriendShared }) {
  const solvers = useDailySolvers(puzzle.id, friendUids, done, myUid);
  const total = (puzzle.line.length + 1) / 2, theme = (puzzle.themes || [])[0], white = puzzle.startFen.split(" ")[1] !== "b";
  return (
    <div style={{ background: T.paper, border: "1px solid #DCCBA8", borderRadius: 14, padding: 20, boxSizing: "border-box", display: "flex", flexDirection: "column", fontFamily: SITE_FONT, flex: "1 1 auto" }}>
      <div style={{ fontSize: 11.5, fontWeight: 800, color: T.brass }}>{t("퍼즐 정보")}</div>
      <div style={{ marginTop: 3, fontSize: 20, fontWeight: 900, color: T.ink, lineHeight: 1.3, wordBreak: WORD_BREAK }}>{puzzle.name || puzzle.opening || t("일일 퍼즐")}</div>
      <div style={{ marginTop: 14 }}>
        <InfoRow label={t("날짜")}>{fmtDate(puzzle.date)}</InfoRow>
        {puzzle.opening && puzzle.opening !== puzzle.name && <InfoRow label={t("오프닝")}>{puzzle.opening}</InfoRow>}
        {theme && <InfoRow label={t("테마")}>{puzzleThemeLabel(theme)}</InfoRow>}
        {puzzle.srcNo != null && <InfoRow label={t("퍼즐 번호")}>{"#" + puzzle.srcNo}</InfoRow>}
        <InfoRow label={t("라인")}>{t("라인 {0}", puzzle.lineNo)}</InfoRow>
        <InfoRow label={t("내 진영")}><span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><PieceGlyph type="K" color={white ? "w" : "b"} size={22} />{white ? t("백") : t("흑")}</span></InfoRow>
        <InfoRow label={t("연속 해결")} last>{t("{0}일", streak || 0)}</InfoRow>
      </div>
      <DailySolvers {...solvers} myUid={myUid} onOpenProfile={onOpenProfile} />
      <div style={{ marginTop: "auto", paddingTop: 18 }}>
        <div style={{ borderRadius: 12, padding: "14px 16px", background: "linear-gradient(180deg,#3A2516,#24150B)", border: "1px solid #6B4F22", display: "flex", alignItems: "center", gap: 14, minHeight: 78, boxSizing: "border-box" }}>
          {done && <DailyDoneMark />}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="flex items-center justify-between" style={{ gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 900, color: T.brassHi }}>{done ? t("일일 퍼즐 완료") : t("찾을 수")}</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: T.ivory }}>{(done ? total : Math.min(found, total)) + "/" + total}</span>
            </div>
            <DailyGems total={total} found={Math.min(found, total)} solved={done} />
          </div>
        </div>
      </div>
      {/* 보내는 것은 원래 퍼즐 전체(사용자 결정) — 기존 공유 카드와 공유 보상을 그대로 쓴다 */}
      {puzzle.srcNo != null && <FriendSharePane myUid={myUid} send={(toUid) => puzzleShareSend(puzzle.srcNo, myUid, toUid)} onSent={() => puzzle.srcId && onFriendShared && onFriendShared(puzzle.srcId)} style={{ marginTop: 12 }} />}
    </div>
  );
}

export function DailyPuzzleScreen({ Solver, puzzle, solved, streak, engine, liveOn, lineClearOn, myUid, onOpenAnalysis, onOpenAnalysisFen, onClose, onSolved, onLineSolved, friendUids, onOpenProfile, onFriendShared }) {
  const [found, setFound] = useState(0);
  const [doneNow, setDoneNow] = useState(false);
  const reportedRef = useRef(false);
  useEffect(() => { setFound(0); setDoneNow(false); reportedRef.current = false; }, [puzzle && puzzle.id]);
  const p = useMemo(() => (isDailyLine(puzzle) ? dailySolverPuzzle(puzzle) : null), [puzzle]);
  if (!p) return null;   // 옛 형식 객체는 호출부(PuzzleTab)가 걸러 낸다 — 여기선 방어만
  const done = !!(solved && solved.has(puzzle.id)) || doneNow;
  const handleSolved = () => {
    setDoneNow(true);
    if (reportedRef.current) return;   // 다시 풀기로 또 풀어도 한 번만 알린다
    reportedRef.current = true;
    if (onSolved) onSolved(puzzle.id);
    if (onLineSolved && puzzle.srcId && puzzle.srcTag) onLineSolved(puzzle.srcId, puzzle.srcTag, null);
  };
  return (
    <Solver key={p.id} daily puzzle={p} engine={engine} liveOn={liveOn} lineClearOn={lineClearOn} myUid={myUid} onOpenAnalysis={onOpenAnalysis} onOpenAnalysisFen={onOpenAnalysisFen}
      onClose={onClose} onLineSolved={handleSolved} onProgress={setFound}
      head={<div style={{ paddingRight: 40 }}>
        <div style={{ fontSize: 11.5, fontWeight: 800, color: T.brass }}>{t("일일 퍼즐")}</div>
        <div style={{ fontSize: 19, fontWeight: 900, color: T.ink, lineHeight: 1.25, fontFamily: SITE_FONT }}>{fmtDate(puzzle.date)}</div>
      </div>}
      rightPane={<DailyInfo puzzle={puzzle} found={found} done={done} streak={streak} myUid={myUid} friendUids={friendUids} onOpenProfile={onOpenProfile} onFriendShared={onFriendShared} />} />
  );
}
