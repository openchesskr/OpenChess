// (v0.7.6, 사용자 요청) 성장 분석 영역 — 학습 탭에 있던 성장 분석(GrowthPanel)과 최근 대국 열을 분석 탭으로 옮겼다.
//  · 데스크톱: 분석 탭 아래쪽에 두 칼럼(왼쪽 성장 분석 · 오른쪽 최근 대국, 각각 안쪽 스크롤). (v0.7.8) 자동 리뷰는 화면에 보이기 전부터 백그라운드에서 돈다.
//  · 모바일: 분석 탭을 옆으로 넘기는 페이지로 — 1페이지 분석, 2페이지 성장 분석, 3페이지 최근 대국(SwipePager). 자동 리뷰는 넘겨 보기 전부터 백그라운드에서.
//  학습 탭은 레슨과 맞춤 학습(복습·추천 레슨, practice.jsx)으로 바뀌었다. useRecentSources는 두 탭이 같이 쓴다.
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useTabMemory } from "../lib/tabMemory.js";
import { T } from "../lib/theme.js";
import { useNarrow } from "./common.jsx";
import { GrowthPanel, useGrowthAutoReview } from "./growth.jsx";

const GROWTH_JUMP_TOP = 96;   // 위쪽 고정 머리말 아래로 성장 분석이 오도록 비우는 높이
export const GROWTH_BG_DELAY_MS = 6000;   // (v0.7.8) 접속 뒤 백그라운드 자동 리뷰 시작까지(엔진 부팅·첫 평가와 겹치지 않게)
import { SB_ON } from "../lib/supabaseClient.js";
import { RecentGameBoxes, GameFilterPills, profileGameRowToGame, fetchProfileGameRows } from "./gameHistory.jsx";
import { StatsViewToggle } from "../components/statsViewToggle.jsx";
import { computeRatingChanges } from "../lib/chesscom.js";
import { LoadingRows } from "../components/motionKit.jsx";
import { pickRecentGames, GROWTH_RECENT_GAMES, GROWTH_MAX_GAMES } from "../lib/recentGames.js";
import { t } from "../lib/i18n.js";
import { SwipePager } from "../components/swipePager.jsx";
import { OffscreenPause } from "../components/offscreenPause.jsx";
import { GOLD } from "../components/facetIcons.jsx";
import { FacetPieceShape } from "../components/pieceIcons.jsx";
import { BrassScrollArea } from "../components/brassScroll.jsx";
import { setItemRoomy } from "../lib/storageRoom.js";
import { isLite } from "../lib/perfMode.js";

// (v0.8.5, 사용자 요청: 새로고침해도 성장 분석을 즉시) OpenChess 대국 목록을 계정별로 기기에 남겨 두고, 새로고침하면 서버 응답을 기다리지 않고 그 목록으로 바로 시작한다
//  (리뷰 결과는 이미 기기 캐시에 있으므로 성장 분석이 곧장 그려진다). 서버 응답이 오면 새 목록으로 바꾸고 다시 저장한다. 최근 RECENT_ROWS_KEEP판만(저장 공간).
const RECENT_ROWS_PREFIX = "occ_recent_rows_v1:", RECENT_ROWS_KEEP = 40;
export function loadRecentRows(uid) {
  if (!uid) return null;
  try { const v = JSON.parse(window.localStorage.getItem(RECENT_ROWS_PREFIX + uid) || "null"); return Array.isArray(v) ? v.filter((x) => x && Array.isArray(x.sans) && x.sans.length > 0) : null; } catch { return null; }
}
function saveRecentRows(uid, rows) {
  if (!uid) return;
  try { setItemRoomy(window.localStorage, RECENT_ROWS_PREFIX + uid, JSON.stringify(rows.slice(0, RECENT_ROWS_KEEP))); } catch { /* 저장 공간 부족 등은 무시 */ }
}
export function useRecentSources({ user, uid, chesscom, ccName }) {
  const [rows, setRows] = useState(() => (SB_ON && uid ? loadRecentRows(uid) : null));
  useEffect(() => {
    if (!SB_ON || !uid) { setRows([]); return undefined; }
    let off = false; setRows(loadRecentRows(uid));
    fetchProfileGameRows(uid).then((r) => {
      if (off) return;
      const list = Array.isArray(r) ? r.filter((x) => Array.isArray(x.sans) && x.sans.length > 0) : [];
      setRows(list); saveRecentRows(uid, list);
    }).catch(() => { if (!off) setRows((prev) => prev || []); });
    return () => { off = true; };
  }, [uid]);
  const ocGames = useMemo(() => (rows || []).map((r) => profileGameRowToGame(r, user)), [rows, user]);
  const ccReady = !!(chesscom && chesscom.status === "ready");
  const ccGames = useMemo(() => (ccReady ? chesscom.games : []).filter((g) => g.timeClass !== "daily" && (g.rules || "chess") === "chess"), [ccReady, chesscom && chesscom.games]);
  const loading = rows == null || !!(chesscom && chesscom.status === "loading");
  // (v0.8.1, 사용자 요청) pool: 첫 5판(recent) 뒤로 더 지난 대국까지 최근순 GROWTH_MAX_GAMES판 — 성장 분석이 5판을 끝낸 뒤에도 이어서 분석한다.
  const pool = useMemo(() => pickRecentGames([...ocGames.map((g) => ({ game: g, owner: user })), ...(ccName ? ccGames.map((g) => ({ game: g, owner: ccName })) : [])], GROWTH_MAX_GAMES), [ocGames, ccGames, user, ccName]);
  const recent = useMemo(() => pool.slice(0, GROWTH_RECENT_GAMES), [pool]);
  return { ocGames, ccGames, ccReady, ocLoading: rows == null, ccLoading: !!(chesscom && chesscom.status === "loading"), loading, recent, pool };
}
export function GrowthGamesColumn({ view, setView, user, ccName, src, onOpenGame, onOpenGameAnalyze, loginCard }) {
  const [timeFilter, setTimeFilter] = useTabMemory("growth.timeFilter", "all"), [colorFilter, setColorFilter] = useTabMemory("growth.colorFilter", "all");   // (v0.7.5) 탭을 오가도 유지
  useEffect(() => { setTimeFilter("all"); setColorFilter("all"); }, [view]);
  const { ocGames, ccGames, ccReady } = src;
  const base = view === "oc" ? ocGames : ccGames;
  const games = useMemo(() => base.filter((g) => (timeFilter === "all" || g.timeClass === timeFilter) && (colorFilter === "all" || g.color === colorFilter)), [base, timeFilter, colorFilter]);
  const ratingChanges = useMemo(() => {
    if (view === "oc") { const m = new Map(); games.forEach((g) => { if (g._delta != null) m.set(g, g._delta); }); return m; }
    return ccReady ? computeRatingChanges(ccGames.filter((g) => timeFilter === "all" || g.timeClass === timeFilter)) : new Map();
  }, [view, games, ccGames, ccReady, timeFilter]);
  const loading = view === "oc" ? src.ocLoading : src.ccLoading;
  return (
    <div style={{ minWidth: 0 }}>
      {/* (v0.7.3) 프로필 페이지의 OpenChess / chess.com 토글이 없어져 이 열 맨 위로 옮겼다.
          (v0.7.4, 사용자 요청) "대국 출처" 글자를 없애고, 플랫폼 토글과 시간 규정 토글을 같은 높이(32px)로 한 줄에 둔다. 좁은 화면에서는 줄바꿈 대신 가로로 밀어 본다. */}
      {/* (v0.7.4, 사용자 요청) 플랫폼 토글은 한 줄 위로 올리고, 아래 줄에 시간 규정 · 흑/백 필터를 같은 디자인(같은 높이)으로 나란히 둔다. 좁은 화면에서는 줄바꿈 대신 가로로 밀어 본다. */}
      <div style={{ marginBottom: 8 }}>
        <span style={{ display: "inline-flex", background: "#EADBBB", borderRadius: 11 }}><StatsViewToggle value={view} onChange={setView} scale={1} /></span>
      </div>
      <div className="learn-games-toggles" style={{ display: "flex", alignItems: "center", flexWrap: "nowrap", gap: 8, marginBottom: 12, overflowX: "auto", scrollbarWidth: "none" }}>
        <GameFilterPills height={32} options={[["all", t("전체")], ["bullet", t("불릿")], ["blitz", t("블리츠")], ["rapid", t("래피드")], ["standard", t("스탠다드")]]} value={timeFilter} onChange={setTimeFilter} />
        <GameFilterPills height={32} options={[["all", t("전체")], ["w", t("백")], ["b", t("흑")]]} value={colorFilter} onChange={setColorFilter} />
      </div>
      {view === "oc" && !user ? loginCard : loading ? <LoadingRows lines={4} height={22} gap={12} label={t("불러오는 중…")} />
        : view === "cc" && !ccName ? <p style={{ fontSize: 13, color: "#C9B58C" }}>{t("설정 탭에서 chess.com 계정을 연동하면 최근 대국이 표시됨")}</p>
        : games.length ? <RecentGameBoxes games={games} ratingChanges={ratingChanges} username={view === "oc" ? user : ccName} resetKey={view + "|" + timeFilter + "|" + colorFilter} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} />
        : <p style={{ fontSize: 13, color: "#C9B58C" }}>{t("표시할 대국 없음")}</p>}
    </div>
  );
}

function LoginCard({ openAuth }) {
  return (
    <div style={{ borderRadius: 14, border: "1px solid #3E2F21", background: "#2A1F16", padding: "20px 16px", textAlign: "center" }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: "#F1E6D0" }}>{t("로그인하면 내 프로필과 최근 대국을 볼 수 있음")}</div>
      <div className="flex items-center justify-center" style={{ gap: 8, marginTop: 14 }}>
        <button onClick={() => openAuth && openAuth("login")} className="press" style={{ padding: "9px 18px", borderRadius: 10, border: "1px solid " + T.brass, background: "transparent", color: T.brassHi, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>{t("로그인")}</button>
        <button onClick={() => openAuth && openAuth("signup")} className="press" style={{ padding: "9px 18px", borderRadius: 10, border: "none", background: T.brass, color: "#241509", fontSize: 13, fontWeight: 800, cursor: "pointer" }}>{t("회원가입")}</button>
      </div>
    </div>
  );
}

// 화면에 한 번이라도 들어오면 true(그 뒤로는 계속 true) — 데스크톱에서 성장 분석 자동 리뷰를 시작하는 신호
function useSeenOnce(ref) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen) return undefined;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return undefined; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: "120px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);   // eslint-disable-line react-hooks/exhaustive-deps
  return seen;
}

/* (v0.7.7) 데스크톱 분석 탭: 보드 분석 영역과 성장 분석 영역을 나누는 금색 선.
   선은 가운데로 갈수록 진해지는 금빛 머리카락 선 두 갈래(바깥쪽은 투명하게 사라짐)이고, 가운데에 파셋 마름모 보석과 작은 보석 둘을 둔다(아이콘 규칙: 면 분할·왼쪽 위 광원). */
function GoldDivider() {
  const line = (dir) => ({ flex: 1, height: 1, background: "linear-gradient(" + dir + ", rgba(196,154,80,0), rgba(196,154,80,.55) 70%, #ECCB86)", boxShadow: "0 0 6px rgba(236,203,134,.18)" });
  return (
    <div role="separator" aria-hidden="true" style={{ display: "flex", alignItems: "center", gap: 10, margin: "0 auto", maxWidth: 980, padding: "0 24px" }}>
      <span style={line("90deg")} />
      <svg width="64" height="16" viewBox="0 0 64 16" style={{ flexShrink: 0, display: "block" }}>
        {/* (v0.8.4, 사용자 요청) 마름모 대신 기물 — 가운데 나이트, 양옆 폰 */}
        <g transform="translate(5 3) scale(.42)" opacity=".8"><FacetPieceShape type="P" R={GOLD} /></g>
        <g transform="translate(24.5 -.5) scale(.7)"><FacetPieceShape type="N" R={GOLD} /></g>
        <g transform="translate(49 3) scale(.42)" opacity=".8"><FacetPieceShape type="P" R={GOLD} /></g>
      </svg>
      <span style={line("270deg")} />
    </div>
  );
}

/* 분석 탭 전체 — analysisNode(기존 분석 화면)에 성장 분석·최근 대국을 붙인다. focusActive(집중 분석 중)면 성장 분석은 숨긴다(모바일은 1페이지만).
   props: user, uid, openAuth, chesscom, ccName, onOpenGame, onOpenGameAnalyze, growthUid, growthGames, me, onOpenTitle, engine, reviewSpeed, quickReview */
let growthJumpDone = 0;   // 이미 처리한 이동 요청 — 탭을 다시 열 때 또 2페이지로 끌려가지 않게 모듈에 둔다
export function AnalysisWithGrowth({ analysisNode, focusActive, growthJump = 0, ...p }) {
  const mobile = useNarrow(720);
  const src = useRecentSources({ user: p.user, uid: p.uid, chesscom: p.chesscom, ccName: p.ccName });
  const [view, setView] = useTabMemory("growth.view", "oc");
  const [pageIdx, setPageIdx] = useState(0);
  const [mobileSeen, setMobileSeen] = useState(false);
  useEffect(() => { if (pageIdx === 1) setMobileSeen(true); }, [pageIdx]);   // 2페이지(성장 분석)가 한 번이라도 보였는지
  const deskRef = useRef(null);
  const deskSeen = useSeenOnce(deskRef);
  const visible = mobile ? mobileSeen : deskSeen;
  // (v0.7.8, 사용자 요청) 성장 분석은 스크롤하지 않아도(화면에 보이기 전에도) 백그라운드에서 자동으로 대국을 모아 분석해 둔다.
  //  접속 직후에는 엔진 부팅·분석 탭 첫 평가와 겹치지 않게 GROWTH_BG_DELAY_MS만 기다렸다가 시작한다(화면에 먼저 보이면 그때 바로 시작).
  //  자동 리뷰는 이 컴포넌트(분석 탭 전체)가 들고 있어 집중 분석 중이라 성장 분석 영역이 빠져 있어도 멈추지 않는다.
  const [bgOn, setBgOn] = useState(false);
  useEffect(() => { const id = setTimeout(() => setBgOn(true), GROWTH_BG_DELAY_MS); return () => clearTimeout(id); }, []);
  const auto = useGrowthAutoReview({ recent: src.recent, pool: src.pool, engine: p.engine, reviewSpeed: p.reviewSpeed, quick: p.quickReview, active: bgOn || visible });
  // (v0.8.5, 사용자 요청) 2·3페이지(성장 분석·최근 대국)의 금색 검색(대국 보기) 버튼을 누르면 보드가 있는 위로 데려간다 — 휴대폰은 1페이지로 넘기고, PC는 맨 위로 스크롤.
  const pagerApi = useRef(null);
  // (v0.8.6 렉 수정) 함수 정체성을 고정한다(최신 값은 ref로 읽음) — 렌더마다 새 함수면 성장 분석(GrowthPanel memo)이 수를 둘 때마다 다시 그려진다.
  const latestRef = useRef(null);
  latestRef.current = { onOpenGame: p.onOpenGame, onOpenGameAnalyze: p.onOpenGameAnalyze, onOpenTitle: p.onOpenTitle, mobile };
  const openGameTop = useCallback((...args) => {
    const L = latestRef.current;
    if (L.onOpenGame) L.onOpenGame(...args);
    const smooth = !isLite();
    if (L.mobile && pagerApi.current) pagerApi.current.go(0, smooth);
    try { window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" }); } catch { window.scrollTo(0, 0); }
  }, []);
  const openGameAnalyze = useCallback((...args) => { const f = latestRef.current.onOpenGameAnalyze; return f ? f(...args) : undefined; }, []);
  const openTitle = useCallback((...args) => { const f = latestRef.current.onOpenTitle; return f ? f(...args) : undefined; }, []);
  // (v0.8.9, 사용자 요청) 학습 탭에서 "성장 분석 보기"로 들어오면 정확히 2페이지에 맞춘다 — 휴대폰은 2번째 페이지로, PC는 성장 분석 영역으로 스크롤.
  //  탭의 마지막 스크롤 복원(App switchTab)과 늦게 그려지는 보드가 위치를 밀어내므로 잠깐 동안 몇 번 다시 맞추고, 사용자가 직접 움직이면 바로 그만둔다.
  const gridRef = useRef(null);
  useEffect(() => {
    if (!growthJump || growthJump === growthJumpDone || focusActive) return undefined;
    const align = () => {
      if (mobile) { window.scrollTo(0, 0); if (pagerApi.current) pagerApi.current.go(1, false); return; }
      const el = gridRef.current; if (el) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - GROWTH_JUMP_TOP));
    };
    const stop = () => { ids.forEach(clearTimeout); evs.forEach((e) => window.removeEventListener(e, stop)); growthJumpDone = growthJump; };
    const evs = ["wheel", "touchstart", "pointerdown", "keydown"];
    const ids = [0, 60, 160, 350, 700, 1200].map((ms) => setTimeout(align, ms));
    ids.push(setTimeout(stop, 1250));
    evs.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    align();
    return stop;
  }, [growthJump, focusActive, mobile]);
  const growthNode = <GrowthPanel uid={p.growthUid || null} games={p.growthGames} me={p.me} onOpenTitle={p.onOpenTitle ? openTitle : undefined} recent={src.recent} pool={src.pool} gamesLoading={src.loading} engineStatus={p.engine ? p.engine.status : "off"} auto={auto} visible={visible} onOpenGameAnalyze={p.onOpenGameAnalyze ? openGameAnalyze : undefined} onOpenGame={p.onOpenGame ? openGameTop : undefined} />;
  const gamesNode = <GrowthGamesColumn view={view} setView={setView} user={p.user} ccName={p.ccName} src={src} onOpenGame={p.onOpenGame ? openGameTop : undefined} onOpenGameAnalyze={p.onOpenGameAnalyze} loginCard={<LoginCard openAuth={p.openAuth} />} />;
  if (mobile) {
    const pages = [{ key: "analysis", node: analysisNode }];
    if (!focusActive) pages.push({ key: "growth", node: growthNode }, { key: "games", node: gamesNode });
    return <SwipePager pages={pages} onIndexChange={setPageIdx} apiRef={pagerApi} />;
  }
  const H = "calc(100dvh - 160px)";
  return (
    <>
      {analysisNode}
      {!focusActive && (
        <section ref={deskRef} aria-label={t("성장 분석")} className="analysis-growth" style={{ marginTop: 44 }}>
          {/* (v0.7.7, 사용자 요청) 보드 분석과 성장 분석 사이의 금색 구분선 — 가운데 마름모 보석에서 양쪽으로 가늘게 사라지는 선 */}
          <GoldDivider />
          {/* (v0.7.7 렉 수정) 스크롤로 화면 밖에 있을 때는 장식 애니메이션·반복 타이머를 멈춘다 */}
          <div ref={gridRef} aria-hidden="true" />
          <OffscreenPause style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 20, height: H, minHeight: 520, marginTop: 36 }}>
            {/* (v0.7.8, 사용자 요청) 두 열 모두 다음 수 블록 창과 같은 황동 스크롤바(+ 아래에 더 있음 표시) — components/brassScroll.jsx */}
            <BrassScrollArea className="learn-dash-scroll" style={{ paddingRight: 10 }}>{growthNode}</BrassScrollArea>
            <BrassScrollArea className="learn-dash-scroll" style={{ paddingRight: 10 }}>{gamesNode}</BrassScrollArea>
          </OffscreenPause>
        </section>
      )}
    </>
  );
}
