// (v0.6.0, App.jsx 분할) 여러 탭이 함께 쓰는 공용 컴포넌트·훅·함수
// 동작 변경 없이 App.jsx에서 그대로 옮겼다(REFACTOR_NOTES.md Phase 3 참고).
import { FacetLeaf, FacetCrown, FacetDiamond, taperedStem, facetRamp, GOLD as FACET_GOLD } from "../components/facetIcons.jsx";
import { TitlePieceIcon, hasTitlePieceGlyph } from "../components/pieceIcons.jsx";
import { autoMoveKeywords, placementKey } from "../lib/moveKeywords.js";
import { gamePhaseOf } from "../lib/gamePhase.js";
import { normalizeReviewGame } from "../lib/reviewGame.js";
import { materialIcon } from "../components/ocIcons.jsx";
import React, { useRef, useEffect, useState, useCallback, useMemo, createContext, useContext, useLayoutEffect, useId } from "react";
import { engineLineGapMs, isLite } from "../lib/perfMode.js";
import { isSameOriginUrl } from "../lib/engineDownload.js";
import { isNativeApp, openExternal } from "../lib/nativeApp.js";
import { MOVE_FX_MODES, DEFAULT_MOVE_FX_MODE, normalizeMoveFxMode, moveFxModeFromSaved, moveFxKindOn } from "../lib/moveFxPrefs.js";
import { canWebShare, copyText, shareTargets, webShare } from "../lib/share.js";
import { motion } from "framer-motion";
import { MOTION_EASE, FILES, BOARD_SKINS, PIECE_SKINS, BOARD_GLOSS, boardSquareBg, T, DRAG_SCROLL_MULT } from "../lib/theme.js";
import { sbClient, SB_ON, SB_TOKEN, sbSelect, sbRpc, sbUpsert, sbInsert, sbPatch } from "../lib/supabaseClient.js";
import { apiUrl, SITE_URL } from "../lib/siteConfig.js";
import { moveTactics, replyTactics, pinnedMoveFact, bestMoveTactic, checkmateInfo } from "../lib/mecTactics.js";
import { strategicFact } from "../lib/mecStrategy.js";
import { structureFactInGame } from "../lib/mecPawnStructure.js";
import { structurePhrase } from "../lib/mecStructureText.js";
import { openingMoveFact } from "../lib/mecOpenings.js";
import { positionKey, isRepetitionDraw, sanSrc, stripSuffix, fenOfRoot, boardOfRoot, plyIsWhite, uciToSan, decorateSan, pvUciToSans, sansToUci, boardFromSans, sansToFen, applySan, decorateLine, startBoard, boardToFen, castleRightsStr, sqName, countLegalMoves, updateCastleRights, epTargetFromMoveInfo, plyMoveNum, moveNumber, canMove, replayFromFen, replaySans, exposesKing, kingPos, legalDests, MAX_SEARCH_DEPTH, parseFenFull, looksLikeFen } from "../lib/chessRules.js";
import { matePliesOf, moverAttackTargets, stickyBrilliant, ownPriorMoveWasSacrifice, posEvalToWhite, materialDiff, isDevelopingMove, pvLosesMaterial, sacrificeCaptureUci, sacPoisonVerdict, pvRegainsMaterial, isSacrifice, staticSacrificeSans, hangingLossSq, gradeMoveKind, winPctFromCp, NEW_ACC_PENALTY_MULT, stdev, newAccuracyFromAvgLoss, sharpLossMultiplier, newCumulativeAccuracy, VAL, seeSquare, canCaptureSquareLegally, countLegalCapturesOnSquare, lva, fixForcedOnlyMoves } from "../lib/moveQuality.js";
import { lichessFetchWithRetry, LICHESS_API, lichessSinceParam, LICHESS_STATS_WINDOW_MONTHS, WIKI_API } from "../lib/lichessApi.js";
import { bookPositionKey, isEcoBookPosition } from "../lib/ecoBook.js";
import { chesscomDisplayUsername, extractChesscomGameId, loadChesscomCache, saveChesscomCache } from "../lib/chesscom.js";
import { parsePgnSans, sansToPgnText, parsePgnMoves } from "../lib/pgn.js";
import { ccGameKey } from "../lib/ccGameToast.js";
import { buildDailyLine, isDailyLine } from "../lib/dailyLine.js";
import { mateWhiteWins, SITE_FONT, EvalBar, SEQ_FONT } from "../components/engineLines.jsx";
import { PieceGlyph, SkinContext, TierLogoDisc } from "../components/pieces.jsx";
import { QCOLOR } from "../lib/moveKinds.js";
import { badgeIcon, QLABEL } from "../components/badges.jsx";
import { Crown, X, Camera, Image as ImageIcon, FolderOpen, Cloud, ScanLine, Cpu, Check, ThumbsUp, Star, Lock, Share2, Copy, Send, Heart, Repeat2, Puzzle, Flame, BookOpen, Users, Coins, Trophy, Target, Swords, TrendingUp, Zap, Rocket, Hourglass, Sun, Moon, Sword, Handshake, MoonStar, Compass, Library, Medal, Gem, Sparkles, Timer, Clock, ChevronsUp } from "../components/ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { TITLE_OPENINGS, titleDef, seriesAccent, openingSide } from "../lib/titles.js";
import { OpeningEmblem } from "../components/titleEmblems.jsx";
import { createPortal } from "react-dom";
import { SCHEMATIC_BOX_W, SCHEMATIC_BOX_H, ROOT_ORDER, DIR_OF_ROOT, SCHEMATIC_ZOOM_LABEL_BASE } from "../lib/schematicGeometry.js";
import { layoutDexTree, DEX_LAYOUT, dexEdgeGeometry, placeDexLabels } from "../lib/dexTreeLayout.js";
import { tierFromXp, tierGradientCss, TIERS } from "../lib/tierSystem.js";
import { puzzleAverageRating } from "../lib/puzzleRating.js";
import { poolFallbackWorker, isConstrainedDevice, poolSizeFor } from "../lib/enginePool.js";

import { t, tx, lcLatin, lang } from "../lib/i18n.js";
import { KO_TITLE_TEXT, KO_TITLE_CATEGORY, KO_OPENING_TIERS } from "../lib/titleKoText.js";
import { LoadingRows } from "../components/motionKit.jsx";
import { SNAP } from "../data/snapTree.js";   // (v0.7.9) 오프닝 이론 트리 스냅샷 — 별도 청크(data-snap)
// (v0.1.4 버그 수정) AnimatePresence의 popLayout 모드는 퇴장 애니메이션 동안 레이아웃을 측정하려고
// 직계 자식에 ref를 직접 꽂는다 — FadeIn이 일반 함수 컴포넌트라 그 ref를 못 받아 React가 경고를
// 냈다(분석 탭 수 블록 목록에서 발견). forwardRef로 감싸 motion.div에 그대로 전달한다.
// (v0.7.7 렉 수정) layout 기본값을 끔 — framer-motion의 layout은 감싼 컴포넌트가 다시 그려질 때마다 위치를 재려고 강제 레이아웃(getBoundingClientRect)을
//  일으킨다. 엔진 평가가 초당 10번씩 분석 탭을 다시 그리면서 FadeIn마다 매번 레이아웃을 재 분석 탭이 초당 70번 레이아웃을 계산했다(메인 스레드 70~80% 점유).
//  순위 이동 애니메이션이 필요한 곳만 layout과 layoutDependency(순서가 바뀔 때만 재라는 값)를 함께 넘긴다.
export const FadeIn = React.forwardRef(function FadeIn({ children, index = 0, y = 12, layout = false, layoutDependency, lift = false, className, style }, ref) {
  return (
    <motion.div ref={ref} layout={layout} layoutDependency={layoutDependency} initial={{ opacity: 0, y }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, scale: 0.97 }}
      whileHover={lift && !isLite() ? { y: -3, transition: { duration: 0.18, ease: MOTION_EASE } } : undefined}
      transition={{ duration: 0.32, delay: Math.min(index, 12) * 0.035, ease: MOTION_EASE }} className={className} style={style}>
      {children}
    </motion.div>
  );
});
const ENGINE_BASE = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.BASE_URL) ? import.meta.env.BASE_URL : "/";
/* (v0.2.4 개편 → v0.3.5 통합 → 8z5dbt 세션 기능 추가) 엔진 선택 — 예전엔 "분석"(학습/퍼즐 탭 및
   사이트 전반)과 "게임 리뷰"가 서로 다른 엔진을 썼다("full", Stockfish 16을 게임 리뷰 전용 고정
   엔진으로 사람 최상급 수준까지 세기를 제한해 썼다). 사용자 요청으로 이제 게임 리뷰도 설정 탭에서
   고른 분석 엔진을 그대로 쓰도록 통합하고, Stockfish 16("full" 프로필)은 완전히 폐기했다
   (engine/stockfish-nnue-16* 파일·npm 별칭도 함께 제거 — scripts/copy-engine.mjs, package.json
   참고). "lite"(Stockfish 18 Lite, 기기 종류와 무관하게 기본값), "full17"(Stockfish 17.1, 정식
   대형 신경망 — 약 80MB, 여러 조각으로 나눠 받는다), "full18"(Stockfish 18 정식 대형 신경망, 셋 중
   가장 강력함 — 약 108MB, 마찬가지로 조각으로 나눠 받는다) 중에서 설정 탭에서 고를 수 있고, 이후에는
   그 선택을 기억한다. */
export const ENGINE_PROFILES = {
  // (v0.7.5, 사용자 요청) Stockfish 19 — 엔진 목록 맨 위. Lite는 빠른 리뷰 전용 엔진이기도 하다(lib/prefs.js QUICK_REVIEW_ENGINE).
  lite19: {
    id: "lite19", label: "Stockfish 19 Lite",
    urls: [ENGINE_BASE + "engine/lite19/stockfish-19-lite-single.js", "https://cdn.jsdelivr.net/npm/stockfish@19.0.1/bin/stockfish-19-lite-single.js"],
    mtUrl: ENGINE_BASE + "engine/lite19/stockfish-19-lite.js",
  },
  // 정식 대형 신경망(~99MB) — 18 정식과 같은 방식(같은 출처 조각 이어붙이기, scripts/copy-engine.mjs)
  full19: {
    id: "full19", label: "Stockfish 19",
    urls: [ENGINE_BASE + "engine/19/boot-single.js"],
    bootTimeoutMs: 240000,
    parts: 2,
  },
  lite: {
    id: "lite", label: "Stockfish 18 Lite",
    urls: [ENGINE_BASE + "engine/lite/stockfish-18-lite-single.js", "https://cdn.jsdelivr.net/npm/stockfish@18.0.8/bin/stockfish-18-lite-single.js"],
    mtUrl: ENGINE_BASE + "engine/lite/stockfish-18-lite.js",
  },
  // (v0.2.0 기능) 분석 엔진 중 최고 성능 — Stockfish 17.1의 정식(비-Lite) 대형 신경망 빌드. 신경망
  // 파일이 npm 배포 용량 제한 때문에 여러 조각으로 쪼개져 있어(scripts/copy-engine.mjs 참고),
  // 조각을 이어 붙이는 부트스트랩 스크립트(boot-single.js/boot-mt.js)를 거쳐 불러온다 — 용량이 큰
  // 만큼 같은 출처(public/engine) 파일만 쓰고 CDN 폴백은 두지 않는다(실패하면 다른 프로필처럼
  // 엔진이 "연결 실패" 상태가 될 뿐, 앱 자체는 계속 정상 동작한다).
  // (버그 수정) 로더 스크립트는 조각 파일 이름(base-part-N.wasm)을 "자기 자신을 실행 중인 워커의
  // location"에서 유추하는데, importScripts로 불러와도 워커의 location은 그 워커를 처음 만들 때
  // 준 URL(boot-single.js) 그대로다 — 그래서 "boot-single-part-0.wasm"(존재하지 않음)을 찾다가
  // 실패했다. 그 스크립트는 self.location.hash가 있으면 그 값을 실제 신경망 파일명으로 우선
  // 사용하므로, URL 뒤에 "#진짜파일명.wasm"을 붙여 워커를 만들면(importScripts 이후에도 hash는
  // 그대로 유지된다) 같은 폴더의 조각 파일을 정확히 찾아낸다.
  full17: {
    id: "full17", label: "Stockfish 17.1",
    urls: [ENGINE_BASE + "engine/17/boot-single.js#stockfish-17.1-single-a496a04.wasm"],
    mtUrl: ENGINE_BASE + "engine/17/boot-mt.js#stockfish-17.1-8e4d048.wasm",
    parts: 6,   // 부팅 타임아웃을 넉넉히 주기 위한 표시(engineBootList 참고) — 실제 조각 이어붙이기는 boot-*.js 안에서 처리된다.
  },
  // (8z5dbt 세션 기능) 셋 중 가장 강력한 엔진 — Stockfish 18의 정식(비-Lite) 대형 신경망 빌드. npm
  // 패키지가 이 빌드는 조각내지 않고 wasm 파일 하나(~108MB)로만 배포해서, Vercel의 배포 파일당
  // 100MB 제한을 넘는다.
  // (v0.4.9, 폐기됨) 빌드 시점마다 100MB 미만 조각으로 직접 쪼개 public/engine/18에 뒀었는데(단일+
  // 멀티스레드 두 빌드 합쳐 약 216MB라 매 배포마다 다시 패키징돼 Vercel Deployment Storage 10GB
  // 무료 한도 초과의 주범이 됨), 그래서 Vercel Blob 업로드로 옮겼다.
  // (v0.5.1, 폐기됨) Vercel Blob → GitHub Release로 외부 저장소를 두 번 옮겨 봤지만 둘 다 실패했다 —
  // Blob은 원인 불명의 다운로드 실패(재업로드해도 URL 동일, 194MB 전송까지 Network 탭으로 확인됐는데도
  // 몇 분이 지나도 끝나지 않음), GitHub Release는 애초에 브라우저 fetch용 CORS 헤더 자체를 보내지
  // 않아(release-assets.githubusercontent.com 응답에 Access-Control-Allow-Origin이 없음 — curl로
  // 직접 확인) 모든 시도가 브라우저에서 조용히 막혔다. 외부 저장소가 계속 새로운 종류의 문제를 만들어,
  // 사용자 요청으로 원래 방식(같은 출처에서 직접 서빙)으로 되돌렸다 — 같은 출처면 CORS 문제 자체가
  // 없다. v0.4.9 때와 다른 점은 이제 멀티스레드(mtUrl) 빌드를 포기해서(이전 세션에서 이미 결정 —
  // 신뢰성이 스레드 성능 이득보다 중요하다고 판단) 배포 용량 증가분이 절반(~108MB)뿐이라는 것 — 이미
  // 같은 방식으로 서빙 중인 17.1(~80MB)과 비슷한 수준이라, 그 프로필이 이미 감수하고 있는 위험과
  // 다르지 않다. 조각 나누기·재조립은 scripts/copy-engine.mjs가 빌드마다 다시 만든다(자세한 내용은
  // 그 스크립트의 주석 참고) — 17.1과 달리 stockfish18 npm 로더는 조각 재조립 기능을 자체 지원하지
  // 않아 self.fetch를 가로채는 방식을 쓴다.
  full18: {
    id: "full18", label: "Stockfish 18",
    urls: [ENGINE_BASE + "engine/18/boot-single.js"],
    // 신경망이 108MB라 느린 회선에서는 받는 데 시간이 걸릴 수 있어 넉넉히 둔다(v0.5.1).
    bootTimeoutMs: 240000,
    // analyzePoolSize/getAnalysisPool이 이 프로필을 "무거운 프로필"로 식별해 게임 리뷰용 풀 부팅
    // 경합을 줄이도록(HEAVY_ENGINE_POOL_SIZE·HEAVY_ENGINE_BOOT_BATCH) parts를 그대로 쓴다(17.1과
    // 같은 처리 — 실제 조각 수는 scripts/copy-engine.mjs가 계산하지만, 여기서는 "무겁다"는 표시로만
    // 쓰이므로 정확한 개수가 아니어도 무방하다).
    parts: 2,
  },
};
// (v0.2.4) 설정 탭에서 고를 수 있는 분석 엔진 — v0.3.5부터 게임 리뷰도 이 중에서 고른 엔진을 그대로 쓴다.
// (v0.3.9 재조정) 사용자 요청 — Stockfish 18(정식, 셋 중 가장 강력함)을 목록 맨 위로.
// (v0.7.5, 사용자 요청) Stockfish 19 Lite·19를 목록 맨 위에.
export const ANALYSIS_ENGINE_IDS = ["lite19", "full19", "full18", "lite", "full17"];
// Lichess Explorer가 로그인(OAuth 토큰)을 요구하므로, 토큰을 서버에만 보관하는
// /api/lichess 프록시(Vercel 서버리스 함수, api/lichess.js)를 거쳐 호출한다.

// (v0.0.5 성능) 알림·채팅·친구요청처럼 "다른 유저 행동으로 내 화면이 바뀌어야 하는" 데이터는 3~30초
// 폴링 대신 Postgres 변경을 실시간으로 밀어받는다. filter는 PostgREST 문법 그대로(예: "to_uid=eq.<uid>").
// 소켓이 끊긴 채 조용히 죽는 경우를 대비해 아주 느슨한 간격(fallbackMs)으로 안전망 재조회도 겸한다.
// (v0.1.1 버그 수정) 채널 이름을 table+filter로만 지었더니, 서로 다른 컴포넌트가 완전히 같은
// table+filter를 동시에 구독하는 경우(예: 헤더의 "안읽은 채팅" 배지와, 채팅창을 열었을 때 그
// 안에서 또 구독하는 ChatPanel — 둘 다 "chat_messages, to_uid=eq.<나>"를 구독) 정확히 같은
// Realtime 채널 토픽을 같은 소켓에 두 번 join하게 됐다. 서버가 기존 join을 강제로 끊어내고
// 클라이언트는 그걸 다시 재연결하려 시도하는 과정이 계속 반복되며(서로가 서로를 계속 밀어냄) 짧은
// 간격으로 무한히 재연결·재구독이 일어나 CPU를 계속 잡아먹었다 — 이게 "채팅 버튼을 누르면
// 사이트가 먹통이 된다"는 신고의 원인이었다. 훅이 마운트될 때마다 항상 다른 채널 이름을 쓰도록
// 인스턴스별 고유 id를 더해, 같은 table+filter를 여러 컴포넌트가 동시에 구독해도 서로 다른
// 채널(같은 postgres_changes 필터를 각자 독립적으로 받는)로 취급되게 한다.
let rtChanSeq = 0;
export function useRealtimeTable(table, filter, onEvent, enabled, fallbackMs) {
  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;
  const chanIdRef = useRef(null);
  if (chanIdRef.current == null) chanIdRef.current = ++rtChanSeq;
  useEffect(() => {
    if (!enabled || !sbClient || !filter) return;
    const channel = sbClient
      .channel("rt:" + table + ":" + filter + ":" + chanIdRef.current)
      .on("postgres_changes", { event: "*", schema: "public", table, filter }, (payload) => cbRef.current && cbRef.current(payload))
      .subscribe();
    const id = fallbackMs ? setInterval(() => cbRef.current && cbRef.current(null), fallbackMs) : null;
    return () => { sbClient.removeChannel(channel); if (id) clearInterval(id); };
  }, [table, filter, enabled, fallbackMs]);
}
/* 실제 ECO 트리 스냅샷 — 데이터는 src/data/snapTree.js(v0.7.9, 별도 청크). */
export { SNAP };
/* 편집 오버레이 — 주요분기·마스코트·집중분석 상세 */
const OVERLAY = {
  "": { mascot: t("백의 첫 수. e4는 개방적, 공격적, d4는 전략적, 폐쇄적") },
  "e4 e5 Nf3 Nc6 Bc4": {
    majorBranch: true,
    branchNote: t("이탈리안 게임의 갈림길. 흑 …Bc5(지우코 피아노, 조용한 전략전) 또는 …Nf6(투 나이츠, 날카로운 전술전). 채택률 비슷"),
  },
  "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5": {
    branchNote: t("4.Ng5는 f7 직접 위협. 평가를 지키는 수는 사실상 4...d5뿐"),
    mascotByMove: { "Bc5": t("트랙슬러 카운터어택. f7을 내주고 f2를 맞받는 함정 수") },
  },
};
// (성능, 사용자 요청 → v0.5.1 추가 단축) 이미지 스캔 인식 시간 단축 — 휴대폰 카메라 사진은 흔히
// 3000px 이상·수 MB인데, 체스판 배치나 PGN/FEN 텍스트를 읽는 데는 그렇게 큰 해상도가 필요 없다.
// 업로드 전송량과 비전 모델의 처리 시간(이미지가 클수록 더 많은 타일/토큰으로 나눠 처리됨)을 함께
// 줄이기 위해, 서버로 보내기 전에 클라이언트에서 먼저 적당한 크기로 축소·재압축한다. 이미 충분히
// 작거나(축소해도 이득이 없음) 축소에 실패하면(구형 브라우저 등) 원본 파일을 그대로 쓴다 — 인식
// 성공 여부에는 영향이 없고 속도만 개선된다.
// (v0.5.1 성능, 사용자 요청) maxSide를 1280→768로 더 낮췄다 — Gemini를 비롯한 비전 모델은 이미지를
// 내부적으로 ~768px 단위 타일로 잘라 처리하는데, 1280px는 그 경계를 넘어 2x2(4타일)로 처리돼
// 768px 이하(1타일)보다 토큰 수·처리 시간이 몇 배로 늘어난다. 체스판은 8x8 격자라는 단순한 구조라
// 768px로도 칸 하나당 90px 이상 확보되어 인식에 충분하고, 아래 재시도 로직(isSanePieceCounts 등)이
// 여전히 오독을 걸러낸다.
// (v0.5.1 성능, 사용자 요청 → 추가 단축) quality를 0.85→0.72로 더 낮췄다 — JPEG 압축률은 Gemini
// 쪽 이미지 토큰 수(픽셀 크기로 결정됨)에는 영향이 없지만, 업로드 바이트 수(클라이언트→우리 서버,
// 우리 서버→Gemini 두 구간 모두)를 줄여 왕복 전송 시간을 단축한다. 체스판은 색이 단순히 나뉜 8x8
// 격자라 압축률을 더 낮춰도(자잘한 사진 디테일이 뭉개지는 것과 달리) 칸·기물의 윤곽 자체는 여전히
// 뚜렷하게 남는다.
async function downscaleImageFile(file, maxSide = 768, quality = 0.72) {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return null;
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { return null; }
  try {
    const scale = maxSide / Math.max(bitmap.width, bitmap.height);
    if (scale >= 1) return null; // 이미 충분히 작음 — 축소할 필요 없음
    const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, w, h);
    return await new Promise((resolve) => canvas.toBlob((blob) => resolve(blob || null), "image/jpeg", quality));
  } catch { return null; }
  finally { if (bitmap.close) bitmap.close(); }
}
// (v0.4.2 기능) 사용자 요청 — 이미지 스캔이 체스판 배치뿐 아니라 PGN/FEN 텍스트 사진도 인식하도록
// 서버(api/scan-board.js)가 확장됐다. 보드 편집기·퍼즐 만들기 마법사 양쪽에서 재사용하는 공용 호출
// 함수 — 파일을 base64로 읽어 서버에 보내고, { type:"board", fen_board } 또는
// { type:"text", recognized_text }를 그대로 돌려준다(실패 시 throw).
// (v0.5.1 기능, 사용자 요청) 진행도를 퍼센티지로 실시간 표시 — onProgress(0~100)를 부른다. 다만
// 실제로 "진행률"이라는 신호를 우리가 직접 관찰할 수 있는 구간은 업로드(클라이언트→우리 서버)뿐이다
// (fetch의 요청 바디 전송률을 알 수 없어 XMLHttpRequest의 upload.onprogress로 바꿨다 — fetch API는
// 표준적으로 업로드 진행률 이벤트를 제공하지 않는다). 그 뒤 우리 서버가 Gemini 응답을 기다리는
// 구간은 이 클라이언트 입장에선 완전히 블랙박스라(중간 진행 신호가 전혀 오지 않는 단일 응답) 실제
// 값이 아니라 "아직 진행 중"이라는 인상을 주기 위한 흉내(서서히 90%까지 다가가되 다 채우지는 않고,
// 실제 응답이 오면 그제서야 100%로 점프) — 업로드 구간까지는 실측값, 그 뒤는 추정치라는 걸 분명히
// 해 둔다.
export async function scanImageFile(file, onProgress) {
  // (v0.7.7 BUG-072) 이미지 인식은 로그인 사용자 전용(서버가 401로 거절) — 보내기 전에 안내한다.
  if (!SB_TOKEN) throw new Error(t("이미지 인식은 로그인 후 사용 가능"));
  const report = (p) => onProgress && onProgress(Math.max(0, Math.min(100, Math.round(p))));
  report(2);
  const shrunk = await downscaleImageFile(file);
  const effectiveFile = shrunk || file;
  report(10);
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(effectiveFile);
  });
  const m = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl || "");
  if (!m) throw new Error(t("이미지를 읽지 못함"));
  report(14);
  const body = JSON.stringify({ image: m[2], mediaType: m[1] });
  const data = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let simTimer = null;
    xhr.open("POST", apiUrl("/api/scan-board"));
    xhr.setRequestHeader("content-type", "application/json");
    xhr.setRequestHeader("Authorization", "Bearer " + SB_TOKEN);   // (v0.7.7 BUG-072) 로그인 필수
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      report(14 + (e.loaded / e.total) * 36); // 업로드 구간: 14~50% (실측)
    };
    xhr.upload.onloadend = () => {
      // 업로드는 끝났지만 서버가 Gemini 응답을 기다리는 동안은 신호가 없다 — 50%에서 시작해
      // 90%까지 점점 느려지며 다가가는 것처럼 흉내 내다가(가짜), 실제 응답이 오면 곧장 100%.
      let p = 50;
      simTimer = setInterval(() => { p += (90 - p) * 0.08; report(p); }, 250);
    };
    xhr.onload = () => {
      if (simTimer) clearInterval(simTimer);
      let parsed = null;
      try { parsed = JSON.parse(xhr.responseText); } catch { }
      if (xhr.status < 200 || xhr.status >= 300 || !parsed) { reject(new Error(xhr.status === 401 ? t("이미지 인식은 로그인 후 사용 가능") : (parsed && parsed.error) || t("이미지 인식 실패"))); return; }
      report(100);
      resolve(parsed);
    };
    xhr.onerror = () => { if (simTimer) clearInterval(simTimer); reject(new Error(t("네트워크 오류로 이미지 인식 실패"))); };
    xhr.send(body);
  });
  return data;
}
export function snapNode(sans) { return SNAP.tree[sans.join(" ")] || null; }
function overlayAt(sans) { return OVERLAY[sans.join(" ")] || null; }
/* ── (20차 기능1) 퍼즐 트리 생성 ──
   기존의 고정 3라인(최선/차선/채택) 대신, 다양한 응수에 대한 대응력을 기르도록 "분기 트리"를 만든다.
  , 상대 차례: 최선 응수에 더해 채택률·평가치 혼합 점수 상위 응수를 골라 최대 3갈래로 분기.
  , 사용자 차례: 최선의 수와 우수한 대안 수(pass=true, 이 수로만 다음 단계 진행 가능)에 더해,
     실전에서 자주 두어지지만 통과할 수 없는 유혹 수(pass=false)를 모식도 표시용으로 함께 담는다.
  , 각 노드에 수 체계 등급(kind)·백 관점 평가치(ev)·채택률(adopt, %)을 기록해 풀이 화면의 모식도가
     엔진·네트워크 없이도 그대로 표기할 수 있게 한다.
  , 라인 종료 규칙(예전 genAdvantageLine과 동일): 사용자 수 뒤 사용자 관점 평가가 target(cp) 이상이면 종료.
     테마별 추가 조건 — requireMaterialRecovery(희생: 희생한 기물 점수를 실질적으로 회복해야 종료),
     requireCapture(응징: 실제로 기물을 잡아내는 수가 나와야 종료). 첫 수 이후의 전개하는 수/캐슬링이
     최선이 되면 그 앞에서 끊고, 라인은 항상 사용자 수로 끝맺는다.
   반환: { tree: { children }, lines: [{ tag, solution }] } — lines는 통과 가능한 리프 경로(검증·구버전 호환용). */
export const PUZZLE_PASS_KINDS = ["brilliant", "best", "only", "excellent"];   // 사용자 진영에서 '통과'되는 수 체계
// (20차 기능3) 테마별 자동 생성 기본값 — "확실한 이점"의 기준(target, 백분 폰 단위 cp)과 종료 조건.
// 퍼즐마다 target은 CONTENT.puzzleOverrides[no].target로 덮어쓸 수 있다(개발자가 직접 설정하는 기본값).
// (신규) puzzleType — "positional"(포지션 우위, 기본값)은 기존과 동일하게 시작 대비 cp 이득
// (target)을 기준으로 종료한다. "material"(기물 우위)은 "수비자 제거"처럼 최선의 수만 이어지지만
// 명확한 기물 이득을 보는 전술 전용 — cp 기준 없이, 기물 점수가 실제로 유리해지는 순간(matGain > 0)
// 바로 라인을 끝낸다(그 전술이 끝난 뒤 바로 퍼즐을 종료해야 한다는 요청).
// (v0.8.3, 사용자 요청) 퍼즐 테마는 기물 희생하기·게임 끝내기 두 가지만 — 우위 점하기(advantage)·실수 응징하기(punish)는 없앴다.
const PUZZLE_THEME_OPTS = {
  sacrifice: { target: 110, maxPlies: 8, requireMaterialRecovery: true, puzzleType: "positional" },
  // (v0.7.7, 사용자 요청) 게임 끝내기 — 체크메이트 수순의 한 수(firstSan)부터 실제 체크메이트(#)까지. 모든 정답 라인이 체크메이트로 끝나야 한다(lib/matePuzzle.js).
  checkmate: { target: 0, maxPlies: 16, requireMate: true, maxNodes: 60, puzzleType: "mate" },
};
export function puzzleThemeOpts(theme, overrideTarget, overridePuzzleType) {
  const base = PUZZLE_THEME_OPTS[theme] || PUZZLE_THEME_OPTS.sacrifice;
  return {
    ...base,
    ...(overrideTarget != null ? { target: overrideTarget } : null),
    ...(overridePuzzleType != null ? { puzzleType: overridePuzzleType } : null),
  };
}
function puzzleUciOf(board, san, color) {
  const info = sanSrc(board, stripSuffix(san), color);
  if (!info || !info.from) return "";
  return FILES[info.from[1]] + (8 - info.from[0]) + FILES[info.to[1]] + (8 - info.to[0]);
}
// 부모 포지션의 PV(착수자 관점) → 그 수를 둔 뒤 포지션의 백 관점 평가({cp}|{mate,win,plies})
function puzzlePvEvToWhite(pv, moverWhite) {
  if (!pv) return null;
  if (pv.mate != null) return { mate: pv.mate * (moverWhite ? 1 : -1), win: (pv.mate > 0) === moverWhite ? "w" : "b", plies: Math.max(0, matePliesOf(pv.mate) - 1) };
  return pv.cp != null ? { cp: pv.cp * (moverWhite ? 1 : -1) } : null;
}
// (v0.3.1 성능) cur 위치를 REVIEW_DEPTH·REVIEW_MOVETIME_MS로 멀티PV 평가하는 원본 호출만 따로 뗀
// 헬퍼 — genPuzzleTree의 expand()가 "이 위치의 평가"(종료 판정용)와 "이 위치의 후보 수 목록"(다음
// 분기용)에 같은 위치를 두 번 엔진에 묻던 중복 호출을 하나로 합치기 위해 puzzleCandidatesAt에서
// 분리했다(아래 puzzleCandidatesAt이 이미 계산해 둔 결과를 pvsIn으로 받으면 재호출하지 않는다).
async function evalPositionMulti(engine, cur, fenRoot) {
  try { return await engine.evaluateMulti(fenOfRoot(fenRoot, cur), REVIEW_DEPTH, 6, REVIEW_MOVETIME_MS); } catch { return null; }
}
// (20차 기능1) cur 위치의 후보 수들을 등급·채택률·평가치와 함께 수집 — genPuzzleTree와 개발자의
// "한 수 추가" 기능(extendPuzzleLeaf)이 함께 쓰는 공용 헬퍼.
export async function puzzleCandidatesAt(engine, cur, pvsIn, fenRoot) {
  const brd = boardOfRoot(fenRoot, cur);
  const moverWhite = plyIsWhite(cur.length, fenRoot ? fenRoot.turn : "w");
  const color = moverWhite ? "w" : "b";
  // (v0.2.6 버그 수정) 예전엔 여기서 얕은 depth(11)로 평가해 저장한 등급·평가치가, 나중에 게임
  // 리뷰와 같은 더 깊은 depth로 다시 매겨지면 서로 달라져(예: 최선의 수인데 평가치가 미묘하게
  // 바뀜) 보였다 — 게임 리뷰와 동일한 REVIEW_DEPTH·REVIEW_MOVETIME_MS로 평가해 한 번 저장해 두면
  // 이후 어디서 다시 봐도 항상 같은 값이 나온다.
  const pvs = pvsIn || await evalPositionMulti(engine, cur, fenRoot);
  if (!pvs || !pvs.length || !pvs[0] || !pvs[0].uci) return null;
  const bestCp = cpOfLine(pvs[0]);
  const adoptBy = {};
  try { const lc = fenRoot ? null : await fetchLichess(cur, false); if (lc && lc.moves) for (const mv of lc.moves) adoptBy[stripSuffix(mv.san)] = mv.adopt; } catch { /* 채택률 데이터 없음 허용 */ }
  const cands = []; const seen = new Set();
  // (v0.5.9 BUG-038) 탁월 후보는 엔진으로 희생을 확인한다(같은 엔진, 리뷰와 같은 depth).
  const sacEval = (fen) => engine.evaluate(fen, REVIEW_DEPTH, undefined, REVIEW_MOVETIME_MS);
  for (let i = 0; i < pvs.length; i++) {
    const pv = pvs[i];
    if (!pv || !pv.uci) continue;
    const san = uciToSan(brd, pv.uci, color); if (!san) continue;
    const k = stripSuffix(san); if (seen.has(k)) continue; seen.add(k);
    const mvCp = cpOfLine(pv);
    const loss = i === 0 ? 0 : Math.max(0, bestCp - mvCp);
    // (v0.4.0 버그 수정) 다른 네 판정 경로(classifyMoveKindDetailed·analyzeGame·분석 탭·자유 탐색)와
    // 달리 이 퍼즐 후보 판정에만 "직전 자신의 수가 이미 희생이었다면 이어지는 콤보 수는 다시 탁월로
    // 중복 태그하지 않는다"는 규칙이 빠져 있었다 — 사이트 전체가 같은 기준으로 탁월한 수를 매기도록 통일한다.
    // (v0.5.9 BUG-037) 등급 규칙은 gradeMoveKind 하나로 — 퍼즐 후보는 유일한 수를 따로 매기지 않는다(secondCp 생략).
    const kind = await gradeMoveKindConfirmed({ loss, matched: i === 0, bestCp, playedCp: mvCp, priorSac: ownPriorMoveWasSacrifice(cur, color, fenRoot), san }, { fenRoot, prevSans: cur, san, color, evaluate: sacEval });
    cands.push({ san, kind, loss, adopt: adoptBy[k] ?? null, ev: puzzlePvEvToWhite(pv, moverWhite), uci: pv.uci, mate: pv.mate != null ? pv.mate : null });   // (v0.7.7) mate: 둘 차례 관점 메이트 수(게임 끝내기)
  }
  // 엔진 후보에 없는 실전 최다 채택 수 1개 보강(채택률 10% 이상일 때만) — 자식 포지션 1회 평가로 등급 판정
  const topAdopt = Object.entries(adoptBy).filter(([k]) => !seen.has(k)).sort((a, b) => b[1] - a[1])[0];
  if (topAdopt && topAdopt[1] >= 10 && sanSrc(brd, topAdopt[0], color)) {
    const san = decorateSan(brd, topAdopt[0], color);
    try {
      const evc = await engine.evaluate(fenOfRoot(fenRoot, [...cur, san]), REVIEW_DEPTH, undefined, REVIEW_MOVETIME_MS);
      if (evc) {
        const mvCp = evc.mate != null ? (evc.mate > 0 ? -100000 : 100000) : -(evc.cp || 0);   // 자식 평가는 상대 관점 → 부호 반전
        const loss = Math.max(0, bestCp - mvCp);
        const kind = await gradeMoveKindConfirmed({ loss, matched: false, bestCp, playedCp: mvCp, priorSac: ownPriorMoveWasSacrifice(cur, color, fenRoot), san }, { fenRoot, prevSans: cur, san, color, evaluate: sacEval });
        cands.push({ san, kind, loss, adopt: topAdopt[1], ev: posEvalToWhite(evc, [...cur, san], fenRoot), uci: puzzleUciOf(brd, san, color), mate: evc.mate != null && evc.mate < 0 ? -evc.mate : null });
      }
    } catch { }
  }
  return cands;
}
// (v0.6.2 BUG-055) 희생 테마 퍼즐의 첫 수 찾기 — FEN 포지션 전용(PGN은 게임 채점이 고른 탁월한 수를 쓴다).
// 예전엔 FEN 모드가 첫 수를 지정하지 않고 genPuzzleTree에 맡겨, 희생이 아닌 엔진 최선수(예: 3kr3/5R2/7p/p4K1B/P7/7P/8/8 w의 1.Rg7)가
// "기물 희생하기" 퍼즐의 정답 라인으로 만들어졌다. 이제 ① 엔진 상위 후보 중 탁월한 수와 ② 엔진 상위권 밖이라도 정적으로 희생인 모든 합법 수
// (1.Rc7처럼 최선수가 아니어서 MultiPV에 안 잡히는 희생)를 직접 평가해, 사이트 전체와 같은 규칙(gradeMoveKindConfirmed)으로 탁월한 수가 된 것만 고른다.
// 없으면 null — 호출부가 "희생이 없는 포지션"이라고 알려야 하며, 희생이 아닌 수로 대신 만들지 않는다.
const SAC_SEARCH_MAX_EXTRA = 14;   // (v0.7.3) 10 → 14(위 정렬로 유망한 수부터 평가하므로 꼬리를 조금 더 본다)
// 희생은 "최선수보다 조금 못한 수"인 경우가 많아(손실 ≤ 70cp면 탁월) 얕은 탐색의 평가 노이즈에 판정이 뒤집힌다(1.Rc7: 1.5초 탐색 −1.2 → 깊은 탐색 −0.5).
// 사용자가 직접 누른 단발 작업이고 평가할 수가 몇 개뿐이라, 이 탐색만 리뷰보다 깊게(후보마다 5초) 돌려 최선수와 같은 깊이로 비교한다.
const SAC_SEARCH_MOVETIME_MS = 5000;
export async function findSacrificeFirstMove(engine, preSans, fenRoot) {
  const pool = await getAnalysisPool(engine.profile, engine.urls);
  const workers = pool.length ? pool : [engine];
  let wi = 0; const nextWorker = () => workers[wi++ % workers.length];
  const color = plyIsWhite(preSans.length, fenRoot ? fenRoot.turn : "w") ? "w" : "b";
  let pvs = null;
  try { pvs = await nextWorker().evaluateMulti(fenOfRoot(fenRoot, preSans), MAX_SEARCH_DEPTH, 6, SAC_SEARCH_MOVETIME_MS); } catch { }
  if (!pvs || !pvs.length || !pvs[0] || !pvs[0].uci) return null;
  const bestCp = cpOfLine(pvs[0]);
  const brilliant = [];   // { san, loss }
  const cands = (await puzzleCandidatesAt(nextWorker(), preSans, pvs, fenRoot)) || [];
  for (const c of cands) if (c.kind === "brilliant") brilliant.push({ san: c.san, loss: c.loss });
  const seen = new Set(cands.map((c) => stripSuffix(c.san)));
  // 엔진 상위 후보에 없는 정적 희생 수 — 합법 수를 전부 만들어 isSacrifice로 걸러낸 뒤, 둔 뒤 포지션을 평가한다.
  const brd = boardOfRoot(fenRoot, preSans);
  const ep = fenRoot ? replayFromFen(fenRoot, preSans).ep : null;
  // (v0.7.3 버그 수정) 정적 희생 후보를 보드 순서(a8→h1) 그대로 앞에서 10개만 평가해, 후보가 많은 포지션(퀸·룩이 여러 곳을 잡을 수 있는 중반)에서는 진짜 탁월한 수가
  // 순서 때문에 평가조차 못 받고 버려졌다("탁월한 수를 못 찾는다"). 유망한 순서로 정렬한다 — 체크가 먼저, 그다음 희생하는 기물 가치가 큰 수(퀸 희생 > 룩 > 비숍·나이트), 그다음 잡는 수.
  const SAC_RANK = { Q: 9, R: 5, B: 3, N: 3, K: 0 };
  const sacScore = (san) => (/[+#]/.test(san) ? 100 : 0) + (SAC_RANK[san[0]] || 0) * 4 + (san.includes("x") ? 2 : 0);
  const extras = staticSacrificeSans(brd, color, ep).filter((san) => !seen.has(stripSuffix(san))).sort((a, b) => sacScore(b) - sacScore(a));
  const sacEval = (fen) => nextWorker().evaluate(fen, REVIEW_DEPTH, undefined, REVIEW_MOVETIME_MS);
  const graded = await Promise.all(extras.slice(0, SAC_SEARCH_MAX_EXTRA).map(async (san) => {
    try {
      const evc = await nextWorker().evaluate(fenOfRoot(fenRoot, [...preSans, san]), MAX_SEARCH_DEPTH, undefined, SAC_SEARCH_MOVETIME_MS);
      if (!evc || (evc.cp == null && evc.mate == null)) return null;
      const mvCp = evc.mate != null ? (evc.mate > 0 ? -100000 : 100000) : -(evc.cp || 0);   // 자식 평가는 상대 관점 → 부호 반전
      const loss = Math.max(0, bestCp - mvCp);
      const kind = await gradeMoveKindConfirmed({ loss, matched: false, bestCp, playedCp: mvCp, priorSac: ownPriorMoveWasSacrifice(preSans, color, fenRoot), san }, { fenRoot, prevSans: preSans, san, color, evaluate: sacEval });
      return kind === "brilliant" ? { san, loss } : null;
    } catch { return null; }
  }));
  for (const g of graded) if (g) brilliant.push(g);
  if (!brilliant.length) return null;
  brilliant.sort((a, b) => a.loss - b.loss);
  return brilliant[0].san;
}
// ═══════════ (v0.8.7 퍼즐 개편) 문제 수 판정 — "이유 있는 수만 묻는다" (PUZZLE_PLAN_v087.md) ═══════════
//  내 차례의 정답 수는 두 관문을 모두 지나야 문제 수(q)가 된다. 못 지나면 진행 수(자동으로 두어짐).
//   ① 유일성: 1등 수와 2등 수의 둘 차례 관점 승률 차이가 PUZZLE_UNIQUE_GAP(%p) 이상. 메이트가 1등 수 하나뿐이면 유일. 둘 다 메이트면 2등이 한참 느릴 때만.
//   ② 의도: 이 수에 강한 MEC 사실(메이트·수비자 제거·전술·기물 이득·회피·실제 이득 위협·위태로운 기물 지키기)이 있어야 한다.
//      약한 사실(되잡기·동가 교환·체크만·상대적 핀·통과 폰)만 있으면 의도로 치지 않는다. 제작자 설명(node.note)은 화면 쪽에서 따로 인정한다.
export const PUZZLE_UNIQUE_GAP = 15;
const PUZZLE_STRONG_TACTICS = new Set(["doubleCheck", "discoveredCheck", "fork", "skewer", "pinAbs", "discoveredAttack", "backRank", "mateThreat", "promotion"]);
// 후보 평가(백 관점 ev)를 둘 차례 관점 승률(0~100)로. 메이트는 이기는 쪽 100·지는 쪽 0, 메이트까지 반수(plies)도 함께.
function puzzleMoverWin(ev, moverWhite) {
  if (!ev) return null;
  const me = moverWhite ? "w" : "b";
  if (ev.mate != null) return { win: ev.win === me ? 100 : 0, mate: ev.win === me, plies: ev.plies != null ? ev.plies : Math.abs(ev.mate) * 2 };
  if (ev.cp == null) return null;
  return { win: winPctFromCp(ev.cp * (moverWhite ? 1 : -1)), mate: false };
}
/** ① 유일성. cands: puzzleCandidatesAt 결과(엔진 순위). 정답은 cands[0](생성기의 선택). → { unique, gap, reason } */
export function puzzleMoveUniqueness(cands, moverWhite) {
  if (!cands || !cands.length) return { unique: false, gap: 0, reason: "noCands" };
  if (cands.length < 2) return { unique: false, gap: 0, reason: "forced" };   // 둘 수 있는 수가 하나뿐이면 찾을 게 없다
  const best = puzzleMoverWin(cands[0].ev, moverWhite);
  if (!best) return { unique: false, gap: 0, reason: "noEval" };
  let second = null;
  for (const c of cands.slice(1)) { const w = puzzleMoverWin(c.ev, moverWhite); if (w && (!second || w.win > second.win || (w.win === second.win && w.mate && second.mate && w.plies < second.plies))) second = w; }
  if (!second) return { unique: true, gap: 100, reason: "onlyEvaluated" };
  // 메이트로 가는 수가 이것 하나뿐이면(2등은 이기기만 하는 수) 유일하다 — 크게 이긴 포지션이라 승률 차이가 작아도 "메이트를 찾는 것"이 문제의 핵심이다
  if (best.mate && !second.mate) return { unique: true, gap: Math.round((best.win - second.win) * 10) / 10, reason: "onlyMate" };
  if (best.mate && second.mate) {
    const slower = second.plies - best.plies;
    return { unique: slower >= 4, gap: slower >= 4 ? PUZZLE_UNIQUE_GAP : 0, reason: slower >= 4 ? "fastestMate" : "manyMates" };
  }
  const gap = Math.round((best.win - second.win) * 10) / 10;
  return { unique: gap >= PUZZLE_UNIQUE_GAP, gap, reason: gap >= PUZZLE_UNIQUE_GAP ? "gap" : "close" };
}
/** ② 의도. 이 수가 만드는 사실을 강한 것(strong)·약한 것(weak) 키로 나눈다. 키는 화면에서 다국어 문장으로 바꾼다. */
export function puzzleMoveIntent(sansBefore, san, fenRoot) {
  const strong = [], weak = [];
  const color = plyIsWhite(sansBefore.length, fenRoot ? fenRoot.turn : "w") ? "w" : "b";
  try {
    if (/#$/.test(san)) return { strong: ["mate"], weak };
    if (removeDefenderFact(sansBefore, san, color, fenRoot)) strong.push("removeDefender");
    // 기물을 내주는 수(희생) — 엔진이 1등으로 고른 수가 희생이면 "왜 내주는가"가 곧 문제의 핵심이다(평가 확인은 유일성 관문이 한다)
    if (isSacrifice(boardOfRoot(fenRoot, sansBefore), san, color)) strong.push("sacrifice");
    const fenBefore = fenOfRoot(fenRoot, sansBefore);
    for (const tac of moveTactics(fenBefore, san) || []) {
      if (!tac || !tac.kind) continue;
      (PUZZLE_STRONG_TACTICS.has(tac.kind) ? strong : weak).push("tactic:" + tac.kind);
    }
    const cap = captureFact(sansBefore, san, color, fenRoot);
    if (cap) (cap.win ? strong : weak).push((cap.win ? "captureWin:" : "captureTrade:") + cap.piece);
    if (recaptureFact(sansBefore, san, color, fenRoot)) weak.push("recapture");
    if (evasionFact(sansBefore, san, color, fenRoot)) strong.push("evasion");
    const ctl = controlFacts(sansBefore, san, color, fenRoot);
    for (const th of ctl.threats) strong.push("threat:" + th.piece);
    for (const df of ctl.defends) if (VAL[df.piece] >= 3) strong.push("defend:" + df.piece); else weak.push("defend:" + df.piece);
    if (/\+$/.test(san) && !strong.length) weak.push("check");
  } catch { }
  return { strong: [...new Set(strong)], weak: [...new Set(weak)] };
}
/** 두 관문 종합 → { q, why(강한 사실 키), uniq, accept(정답으로 받을 수 목록) }
 *  (2026-12-21 사용자 결정) ① 메이트 퍼즐: 강제 메이트를 이어 가는 수가 여러 개면 그 수들을 모두 정답으로 받고 문제 수로 인정한다(accept).
 *  ② 희생 퍼즐: 테마 수(첫 수, opts.themeFirst)는 유일성 검사 없이 의도만 있으면 문제 수. 대안 수는 풀이 화면에서 "좋은 수지만 이 퍼즐의 답은 아님"으로 안내. */
export function puzzleQuizVerdict(cands, sansBefore, san, fenRoot, opts = {}) {
  const moverWhite = plyIsWhite(sansBefore.length, fenRoot ? fenRoot.turn : "w");
  const uniq = puzzleMoveUniqueness(cands, moverWhite);
  const intent = puzzleMoveIntent(sansBefore, san, fenRoot);
  // 강제 메이트로 들어가는 수 — 그 자체로 분명한 이유다(체크 같은 약한 사실만 있어도)
  const top = cands && cands[0] && stripSuffix(cands[0].san) === stripSuffix(san) ? puzzleMoverWin(cands[0].ev, moverWhite) : null;
  if (top && top.mate && !intent.strong.includes("mate")) intent.strong.push("forcedMate");
  let accept = [san], rule = uniq.unique ? "unique" : null;
  if (!uniq.unique && top && top.mate && uniq.reason === "manyMates") {
    accept = (cands || []).filter((c) => { const w = puzzleMoverWin(c.ev, moverWhite); return w && w.mate; }).map((c) => c.san);
    rule = "anyMate";
  }
  // 희생 테마 첫 수: 승률 차이가 작은 다른 좋은 수(alts)는 오답으로 치지 않고 "좋은 수지만 이 퍼즐의 답은 아님"으로 안내한다
  let alts = [];
  if (!rule && opts.themeFirst) {
    rule = "themeFirst";
    const b = puzzleMoverWin(cands && cands[0] && cands[0].ev, moverWhite);
    if (b) alts = (cands || []).slice(1).filter((c) => { const w = puzzleMoverWin(c.ev, moverWhite); return w && b.win - w.win < PUZZLE_UNIQUE_GAP; }).map((c) => c.san);
  }
  return { q: !!rule && intent.strong.length > 0, why: intent.strong, weak: intent.weak, uniq, accept, rule, alts };
}
// (v0.8.7 퍼즐 개편 2단계) 라인 끝 포지션이 아직 정리되지 않았는가 — 상대가 바로 이득을 보는 잡기·체크로 끝남·희생 퍼즐에서 기물 미회수.
//  genPuzzleTree(상한에서 더 이어 갈지)와 puzzleQuizPrune(마지막 문제 수 뒤 어디까지 남길지)이 같은 기준을 쓴다.
export function puzzlePosUnsettled(sans, fenRoot, userColor, recovery = false, startMat = 0) {
  try {
    const brd = boardOfRoot(fenRoot, sans);
    if (hangingLossSq(brd, userColor, null).loss >= 2) return true;
    if (/\+$/.test(sans[sans.length - 1] || "")) return true;
    if (recovery && materialDiff(brd, userColor) < Math.min(0, startMat)) return true;
  } catch { }
  return false;
}
export const PUZZLE_MAX_REPLIES = 2, PUZZLE_MAX_BRANCH_POINTS = 2, PUZZLE_MAX_LINES = 4;
/** 판정이 끝난 트리(내 수 노드에 q 표시)를 "이유 있는 수만 묻는다" 규칙으로 정리한다. 엔진 없이 동작(검사 스크립트가 직접 부른다).
 *  ① 문제 수가 하나도 없는 라인은 버린다. ② 마지막 문제 수 뒤로는 포지션이 정리될 때까지만 남긴다(메이트 퍼즐은 체크메이트까지 그대로).
 *  ③ 상대 응수 가지: 최선 응수(첫 번째)는 남기고, 나머지는 그 뒤에 문제 수가 있고 내 다음 수가 이미 남긴 응수와 다를 때만 — 노드당 최대 2갈래.
 *  ④ 응수가 갈라지는 지점은 얕은 곳부터 2곳까지, 라인은 4개까지. 반환: 정리된 children(빈 배열이면 퍼즐 불성립).
 *  ctx: { preSans, fenRoot, userColor, recovery, startMat, keepTail(메이트 퍼즐) } */
export function puzzleQuizPrune(children, ctx) {
  const { preSans = [], fenRoot = null, userColor = "w", recovery = false, startMat = 0, keepTail = false } = ctx || {};
  const live = (ns) => (ns || []).filter((n) => n && n.pass !== false);
  const hasQ = (n) => !!n.q || live(n.children).some(hasQ);
  // 내 수 노드 하나를 정리한다(path = 이 수까지의 수순). 남길 것이 없으면 null.
  function user(n, path, qAbove) {
    const q = qAbove || !!n.q;
    const out = { ...n };
    const replies = [];
    for (const r of live(n.children)) {
      const rp = [...path, r.san];
      const kids = live(r.children).map((u) => user(u, [...rp, u.san], q)).filter(Boolean);
      if (kids.length) replies.push({ ...r, children: kids });
    }
    const useful = replies.filter(hasQ);
    if (!useful.length) {
      if (!q) return null;                                   // 이 라인에는 문제 수가 없다
      if (keepTail || !replies.length) { out.children = replies.slice(0, 1).map((r) => ({ ...r, children: r.children.slice(0, 1) })); return out; }
      // 마지막 문제 수 뒤: 정리된 포지션이면 여기서 끝, 아니면 최선 응수 한 줄로 정리될 때까지
      if (!puzzlePosUnsettled([...preSans, ...path], fenRoot, userColor, recovery, startMat)) { out.children = []; return out; }
      out.children = [{ ...replies[0], children: replies[0].children.slice(0, 1) }];
      return out;
    }
    const kept = [];
    const nextKey = (r) => stripSuffix((r.children[0] || {}).san || "");
    const first = replies[0];
    if (hasQ(first) || q) kept.push(first);
    for (const r of replies) {
      if (kept.length >= PUZZLE_MAX_REPLIES) break;
      if (kept.includes(r) || !hasQ(r)) continue;
      if (kept.some((k) => nextKey(k) === nextKey(r))) continue;   // 같은 내 정답으로 이어지는 응수는 가지로 만들지 않는다
      kept.push(r);
    }
    out.children = kept;
    return out;
  }
  let roots = live(children).map((n) => user(n, [n.san], false)).filter(Boolean);
  // ④ 가지점·라인 상한 — 얕은 곳부터 세서 넘치는 가지점은 최선 응수 하나로
  let points = 0;
  const queue = roots.map((n) => n);
  while (queue.length) {
    const n = queue.shift();
    const reps = n.children || [];
    if (reps.length > 1) { if (points >= PUZZLE_MAX_BRANCH_POINTS) n.children = reps.slice(0, 1); else points++; }
    for (const r of n.children || []) for (const u of r.children || []) queue.push(u);
  }
  if (roots.length > 1) roots = roots.slice(0, PUZZLE_MAX_LINES);
  let leaves = 0;
  (function cap(ns) {
    for (const n of ns) {
      const reps = n.children || [];
      if (!reps.length) { leaves++; continue; }
      n.children = reps.filter((r, i) => i === 0 || leaves < PUZZLE_MAX_LINES - 1);
      for (const r of n.children) cap(r.children || []);
    }
  })(roots);
  return roots;
}
/** 트리의 문제 수 개수(내 수 노드의 q) */
export function puzzleQuizCount(tree) {
  let c = 0;
  (function w(ns) { for (const n of ns || []) { if (n.pass === false) continue; if (n.q) c++; w(n.children); } })(tree && tree.children);
  return c;
}
/** (v0.8.7 퍼즐 개편 4단계) 판정 결과를 내 수 노드에 적는다. qv: 판정함(다시 판정하지 않음). uq: 유일성은 통과(이유만 없음 — 제작자 설명으로 문제 수로 올릴 수 있음).
 *  문제 수면 q·why·rule(+accept·alts). 제작자가 직접 정한 것(qOff: 문제에서 뺌, rule "note": 설명으로 올림)은 덮어쓰지 않는다. */
export function applyQuizVerdict(node, v) {
  if (!node || !v) return node;
  node.qv = 1;
  if (v.uniq && v.uniq.unique) node.uq = 1; else delete node.uq;
  if (node.qOff || node.rule === "note") return node;
  if (!v.q) { delete node.q; delete node.why; delete node.rule; delete node.accept; delete node.alts; return node; }
  node.q = 1; node.why = v.why; node.rule = v.rule;
  if (v.accept && v.accept.length > 1) node.accept = v.accept; else delete node.accept;
  if (v.alts && v.alts.length) node.alts = v.alts; else delete node.alts;
  return node;
}
/** (v0.8.7 4단계) 만들기 화면 "자동 정리" — 편집한 트리를 생성기와 같은 규칙(puzzleQuizPrune)으로 정리하고,
 *  새로 리프가 된 노드에 라인 태그를 이어 붙인다(기존 태그는 그대로, 리프가 아니게 된 노드의 태그는 뗀다).
 *  ctx는 puzzleQuizPrune과 같고 userColor·startMat은 비우면 preSans·fenRoot로 계산한다. 반환 { tree, seq } 또는 null(정리하면 남는 라인이 없음) */
export function puzzleTidyTree(tree, ctx, seq = 0, opts = {}) {
  const c = { ...(ctx || {}) };
  const pre = c.preSans || [];
  if (!c.userColor) c.userColor = plyIsWhite(pre.length, c.fenRoot ? c.fenRoot.turn : "w") ? "w" : "b";
  if (c.startMat == null) c.startMat = materialDiff(boardOfRoot(c.fenRoot || null, pre), c.userColor);
  const children = puzzleQuizPrune(JSON.parse(JSON.stringify((tree && tree.children) || [])), c);
  if (!children.length) return null;
  let next = seq;
  // opts.inheritTags(옛 퍼즐 다시 분류): 새로 리프가 된 노드는 원래 트리에서 그 아래 첫 리프의 태그를 물려받는다 —
  //  잘린 라인은 원래 라인의 앞부분이므로 그 라인을 이미 푼 기록(태그 기준)이 그대로 이어지고, 서버도 원래 태그만 받는다.
  const firstLeafTag = (path) => {
    let n = { children: (tree && tree.children) || [] };
    for (const san of path) { n = (n.children || []).find((k) => k && k.pass !== false && stripSuffix(k.san) === stripSuffix(san)); if (!n) return null; }
    while (n) { const k = (n.children || []).filter((x) => x && x.pass !== false); if (!k.length) return n.tag || null; n = k[0]; }
    return null;
  };
  const used = new Set();
  (function retag(ns, path) {
    for (const n of ns) {
      const p2 = [...path, n.san];
      const kids = (n.children || []).filter((k) => k && k.pass !== false);
      if (kids.length) { delete n.tag; retag(kids, p2); continue; }
      if (opts.inheritTags) { const tg = n.tag || firstLeafTag(p2); if (tg && !used.has(tg)) { n.tag = tg; used.add(tg); continue; } }
      if (!n.tag || used.has(n.tag)) n.tag = "L" + (++next);
      used.add(n.tag);
    }
  })(children, []);
  return { tree: { ...tree, children }, seq: next };
}
/** (v0.8.7 퍼즐 개편 5단계) 옛 퍼즐(문제 표시 없음) 다시 분류 — 내 수를 전부 판정기로 판정하고 같은 규칙으로 정리한다.
 *  원본 트리는 그대로 두고 정리본(qtree)을 돌려준다. 태그는 원래 태그만 쓴다(inheritTags). 반환 { tree, before, after } 또는 null(문제 수가 하나도 없음). */
export async function puzzleClassifyLegacy(engine, tree, preSans, fenRoot, opts = {}) {
  const j = await puzzleJudgeTree(engine, tree, preSans, fenRoot, { themeFirst: !!opts.themeFirst, isCancelled: opts.isCancelled });
  if (opts.isCancelled && opts.isCancelled()) return null;
  const td = puzzleTidyTree(j.tree, { preSans, fenRoot, recovery: !!opts.themeFirst, keepTail: !!opts.checkmate }, 0, { inheritTags: true });
  if (!td) return null;
  const count = (t) => treeLinesOf(t).length;
  return { tree: td.tree, before: { lines: count(tree) }, after: { lines: count(td.tree), quiz: puzzleQuizCount(td.tree) } };
}
/** (v0.8.7 4단계) 아직 판정하지 않은(qv 없는) 내 수 노드를 엔진으로 판정한다 — 마법사에서 손으로 넣은 수·옛 퍼즐 편집용.
 *  tree는 바꾸지 않고 새 트리를 돌려준다. opts.themeFirst: 첫 수(희생 테마)는 유일성 예외. 반환 { tree, judged(판정한 노드 수) } */
export async function puzzleJudgeTree(engine, tree, preSans, fenRoot, opts = {}) {
  const out = JSON.parse(JSON.stringify(tree || { children: [] }));
  const todo = [];
  (function walk(ns, path) {
    for (const n of ns || []) {
      if (!n || n.pass === false) continue;
      if (path.length % 2 === 0 && !n.qv) todo.push({ n, path });
      walk(n.children, [...path, n.san]);
    }
  })(out.children, []);
  let judged = 0;
  for (const { n, path } of todo) {
    if (opts.isCancelled && opts.isCancelled()) break;
    const before = [...preSans, ...path];
    let cands = null;
    try { cands = await puzzleCandidatesAt(engine, before, undefined, fenRoot); } catch { cands = null; }
    if (!cands || !cands.length) { applyQuizVerdict(n, { q: false, uniq: null }); judged++; continue; }   // 후보를 못 얻으면 진행 수로(판정 대기에 묶이지 않게)
    const k = stripSuffix(n.san);
    const mine = cands.find((c) => stripSuffix(c.san) === k) || { san: n.san, ev: n.ev };
    const ordered = [mine, ...cands.filter((c) => stripSuffix(c.san) !== k)];
    applyQuizVerdict(n, puzzleQuizVerdict(ordered, before, n.san, fenRoot, { themeFirst: !!opts.themeFirst && path.length === 0 }));
    judged++;
  }
  return { tree: out, judged };
}
// (UX) onProgress(0~1) — 트리 확장 중 지금까지 만든 노드 수를 maxNodes 대비 대략적인 진행률로
// 알려준다. 최종 노드 수는 미리 알 수 없어(재귀적으로 조건에 따라 가지치기) 정확한 %는 아니지만,
// "퍼즐을 생성하는 중입니다" 게이지가 완전히 멈춰 있지 않고 자연스럽게 움직이는 정도로는 충분하다.
export async function genPuzzleTree(engine, preSans, opts, onProgress, fenRoot) {
  const { maxPlies = 8, target = 160, requireMaterialRecovery = false, requireCapture = false,
    firstSan = null, maxNodes = 34, tagSeq = 0, puzzleType = "positional", requireMate = false, firstBranches = 1, quiz = true } = opts || {};
  // (v0.8.7 퍼즐 개편 2단계) quiz: 내 수마다 문제 수 판정(q·why·accept·rule)을 달고, 끝나면 puzzleQuizPrune으로 정리한다.
  //  false면 판정 표시만 달고 정리하지 않는다(마법사 "자동 이어 가기"처럼 이미 정한 라인 중간을 채울 때). firstBranches 기본값 1(첫 수도 정답은 하나).
  // (v0.7.7) 게임 끝내기(requireMate)도 첫 수(체크메이트 수순에서 고른 수)가 있어야 한다.
  if (requireMate && !firstSan) return null;
  // (v0.6.2 BUG-055) 희생 테마(requireMaterialRecovery)는 첫 수가 탁월한 수로 지정돼야만 의미가 있다 — 지정 없이 부르면 희생이 아닌 최선수로
  // "희생 퍼즐"이 만들어지므로(1.Rg7 사례) 만들지 않는다. 호출부는 findSacrificeFirstMove(FEN) 또는 게임 채점(PGN)으로 firstSan을 넘긴다.
  if (requireMaterialRecovery && !firstSan) return null;
  const userColor = plyIsWhite(preSans.length, fenRoot ? fenRoot.turn : "w") ? "w" : "b";
  const startMat = materialDiff(boardOfRoot(fenRoot, preSans), userColor);
  let nodeCount = 0;
  // (v0.3.0 성능) 예전엔 트리의 모든 노드를 단일 엔진(engine, FIFO 큐 하나)으로 순서대로 평가해,
  // 형제 가지(예: 상대 응수 최대 3갈래)가 서로 독립적인데도 하나씩 차례로만 계산됐다 — 라인이
  // 깊어질수록(maxPlies) 노드 수가 그만큼 늘어나 생성 시간이 거의 선형으로 길어졌다. 게임 리뷰
  // (analyzeGame)와 같은 전용 워커 풀(getAnalysisPool)을 빌려 써서, 서로 다른 가지의 노드 평가를
  // 여러 워커에 나눠 동시에 돌린다 — depth·movetime(정확도)은 전혀 건드리지 않고 병렬도만큼 순수하게
  // 시간을 줄인다. 풀 부팅이 실패하면(드묾) 기존처럼 단일 engine으로 폴백한다.
  const pool = await getAnalysisPool(engine.profile, engine.urls);
  const workers = pool.length ? pool : [engine];
  let wIdx = 0;
  const nextWorker = () => workers[wIdx++ % workers.length];
  // (v0.3.0 기능) "실질적인 이득" 판정 개선 — 예전엔 매 수를 둔 뒤의 절대 평가치(cp)만으로 종료
  // 여부를 판단해, 시작 포지션이 이미 유리했으면 한 수 만에 끝나버리고(그 유리함이 그대로
  // target을 넘겨버림), 반대로 거의 균형인 포지션에서 서서히 조여가는 수순은 target을 넘기지
  // 못한 채 maxPlies·maxNodes 상한에 먼저 걸려 라인이 뚝 끊겼다. 퍼즐 시작 포지션의 평가치를
  // 미리 한 번 재서(startCp), 이후로는 "시작 대비 실제로 얻어낸 cp 이득"을 기준으로 삼는다.
  let startCp = 0;
  // (v0.3.1 성능) startCp(시작 포지션 평가)와 그 포지션의 후보 수 목록(맨 처음 expand() 호출이
  // 곧바로 필요로 하는 것)은 결국 같은 포지션을 같은 depth·movetime으로 두 번 묻는 셈이었다 —
  // evaluateMulti 한 번으로 합쳐 아래 expand()에 그대로 넘긴다(firstSan 분기는 다른 포지션에서
  // 시작하므로 이 결과를 쓰지 않는다).
  let rootPvs = null;
  try {
    rootPvs = await nextWorker().evaluateMulti(fenOfRoot(fenRoot, preSans), REVIEW_DEPTH, 6, REVIEW_MOVETIME_MS);
    const se = rootPvs && rootPvs[0];
    if (se) startCp = se.mate != null ? (se.mate > 0 ? 100000 : -100000) : (se.cp || 0);
  } catch { }
  // (v0.1.4 기능) "퍼즐이 생성되는 과정을 애니메이션으로 미리 보여달라"는 요청 — 진행률 숫자만 보내던
  // 것을, 지금 막 탐색해 늘어난 수순(path)도 함께 실어 보낸다. 집중 분석 화면이 이 path로 미니 보드를
  // 그 자리에서 계속 갱신하며, 실제로 트리가 만들어지는 과정을 그대로 시각화할 수 있게 한다.
  // (병렬화로 여러 가지가 동시에 끝나므로 이 path가 항상 한 줄로 매끄럽게 이어지지는 않지만,
  // 진행률(%) 자체는 여전히 정확하다.)
  const bumpNode = (path, inSettle) => { nodeCount++; if (inSettle) settleCount++; onProgress && onProgress(Math.min(0.95, nodeCount / maxNodes), path); };
  // depth = 루트(사용자의 첫 수를 둘 위치)로부터의 반수. 짝수 = 사용자 차례.
  // (v0.3.0 기능) forceMate — 이 가지가 이미 "상대가 강제 메이트당하는 수순"에 들어섰다는 표시.
  // 한 번 true가 되면 자손 노드에도 그대로 물려줘, 실제 체크메이트(#)가 나올 때까지는 maxPlies
  // 상한을 무시하고 계속 확장한다(요청: "메이트 수순에 돌입하면 반드시 그 가지가 체크메이트까지
  // 이어지도록"). maxNodes(전체 노드 예산)는 폭주 방지용 안전망으로 그대로 유지한다.
  // (v0.7.3 버그 수정, 사용자 제보) 라인이 이상한 위치에서 끊기던 문제. 깊이 상한(maxPlies)이나 노드 상한(maxNodes)에서 그냥 잘라 내면, 마지막 사용자 수 바로 뒤에
  // 상대가 이득을 보는 잡기가 남아 있거나(교환이 끝나지 않음·퀸이 공격받는 채) 체크 중이거나 희생 퍼즐인데 아직 기물을 못 되찾은 위치에서 라인이 끝났다
  // (실측: 자동 생성 라인의 약 30~40%가 이런 미해결 위치로 끝남). 이제 그런 위치에서는 상한을 조금(SETTLE_EXTRA_PLIES수·SETTLE_EXTRA_NODES노드) 넘겨서라도
  // 정리가 끝날 때까지 이어 간다 — 정리된 위치에서는 예전처럼 상한에서 멈춘다.
  // 정리(settling)용 노드는 본 예산(maxNodes)과 따로 센다 — 형제 가지가 동시에 본 예산을 다 써 버려도 미해결 라인은 자기 몫(SETTLE_EXTRA_NODES)만큼 이어 갈 수 있다.
  const SETTLE_EXTRA_PLIES = 4, SETTLE_EXTRA_NODES = 24;
  let settleCount = 0;
  const leafUnsettled = (cur) => puzzlePosUnsettled(cur, fenRoot, userColor, requireMaterialRecovery, startMat);
  // 내 수 노드에 문제 수 판정을 단다. cands = 그 자리 후보(엔진 순위), 고른 수를 맨 앞으로 맞춰 판정한다.
  const markQuiz = (node, cands, before, themeFirst = false) => {
    if (!cands || !cands.length) return;
    const k = stripSuffix(node.san);
    const mine = cands.find((c) => stripSuffix(c.san) === k) || { san: node.san, ev: node.ev };
    const ordered = [mine, ...cands.filter((c) => stripSuffix(c.san) !== k)];
    applyQuizVerdict(node, puzzleQuizVerdict(ordered, before, node.san, fenRoot, { themeFirst }));
  };
  async function expand(cur, depth, sawUserCapture, forceMate, pvsIn, settling = false) {
    const isUserTurn = depth % 2 === 0;
    // 상대 차례 노드는 뒤따르는 사용자 응수가 있어야만 살아남는다(없으면 아래에서 버려진다) — 그러니 사용자 응수가 상한(maxPlies)을 넘는 상대 노드는 만들지도 않는다.
    // (예전엔 이 노드를 평가해 만들어 놓고 버려, 라인이 사용자 수 직후(상대의 되잡기 직전)에서 끊겼고 엔진 호출도 낭비였다.)
    const overDepth = !forceMate && (isUserTurn ? depth >= maxPlies : depth + 1 >= maxPlies);
    if (overDepth || nodeCount >= maxNodes) {
      // 상한에 닿았다 — 마지막 사용자 수(상대 차례) 위치가 미해결이면 더 이어 가고, 이어 가기 시작했으면(settling) 사용자 응수까지 이어 정리한다.
      const room = depth + 1 < maxPlies + SETTLE_EXTRA_PLIES && settleCount < SETTLE_EXTRA_NODES;
      const go = room && (isUserTurn ? settling : leafUnsettled(cur));
      if (!go) return [];
      settling = true;
    }
    let cands = await puzzleCandidatesAt(nextWorker(), cur, pvsIn, fenRoot);
    if (!cands || !cands.length) return [];
    const allCands = cands;   // (v0.8.7) 유일성 판정은 거르기 전 후보 전체로(전개 수가 2등이면 그 차이를 봐야 한다)
    // (15차) 첫 수 이후로 전개하는 수/캐슬링은 라인을 이어가지 않는다(전술적으로 배울 게 없음).
    // (v0.3.0 버그 수정) 이 필터가 상대 응수(!isUserTurn)에도 그대로 걸려 있었다 — 트레이니의
    // 두 번째 이후 수가 "그냥 기물 전개"라 배울 게 없다는 취지인데, depth>=1이 상대 차례에도
    // 참이라 실제로는 "상대의 최선(또는 유일한) 응수가 하필 마이너 기물을 홈스퀘어에서 움직이는
    // 수"인 경우(체크에 대응해 기물을 처음 전개시켜 막는 흔한 상황 등)에도 그 응수가 통째로
    // 걸러졌다. 남은 후보 중 최상위가 무조건 plausible[0]으로 채택되니, 진짜 최선 응수가
    // 사라지고 훨씬 나쁜(때론 블런더급) 수만 유일한 갈래로 남는 원인이었다 — 이 필터는
    // 사용자 차례에만 적용한다.
    if (isUserTurn && (depth >= 1 || firstSan) && !settling && !requireMate) cands = cands.filter((c) => !isDevelopingMove(c.uci, c.san));   // (v0.7.7) 메이트 수순에서는 캐슬링·전개도 메이트 수일 수 있다   // (v0.7.3) 정리 중에는 전개·캐슬링도 필요한 응수일 수 있어 거르지 않는다
    if (!cands.length) return [];
    const canBranch = nodeCount + 2 < maxNodes;
    let chosen;
    if (isUserTurn) {
      let passables = cands.filter((c) => PUZZLE_PASS_KINDS.includes(c.kind));
      // (v0.7.7) 게임 끝내기: 강제 메이트를 이어 가는 수만, 가장 빠른 메이트부터
      if (requireMate) passables = passables.filter((c) => c.mate != null && c.mate > 0).sort((a, b) => a.mate - b.mate);
      if (!passables.length) return [];
      // 통과 가능한 대안 수 분기는 퍼즐의 핵심인 첫 수(depth 0)에서만 — 깊은 수에서까지 사용자 대안으로
      // 분기하면 "상대 응수가 다른" 라인 대신 "내 수만 다른" 라인이 늘어나 대응력 훈련 목적이 흐려진다.
      // (버그 수정, 사용자 제보) FEN 기반 사용자 생성 퍼즐은 첫 수에서까지 이렇게 2갈래로 갈라지면
      // "정답이 두 개"인 것처럼 보여 혼란스럽다 — FEN 퍼즐(fenRoot 있음)은 항상 최선 수 1갈래로만
      // 진행하고, 기존 방식(자동 생성 퍼즐, 표준 시작 위치)은 그대로 둔다.
      // (v0.8.7) firstBranches: 1이면 첫 수도 한 갈래만(마법사 "자동 이어 가기"는 이미 정한 라인의 중간에서 이어 가므로 내 수가 둘로 갈라지면 안 된다)
      chosen = passables.slice(0, canBranch && depth === 0 && !fenRoot && !requireMate && firstBranches > 1 ? 2 : 1);
      // (버그 수정) 예전엔 여기서 "유혹 수"(실전에서 자주 두어지지만 통과할 수 없는 수)를 모식도에
      // 막힌 가지로 보여주려고 일부러 끼워 넣었는데, 실제로는 사용자가 그 가지를 시도해 보면(고스트를
      // 눌러 두어 보게 되므로) 어디로도 이어지지 않는 리프가 그대로 모식도에 남아 "풀 수 없는 라인이
      // 표시된다"는 혼란만 남겼다. 통과 가능한 수만 분기에 남긴다.
    } else {
      // 상대 응수: 최선 응수는 반드시 포함 + 채택률·평가치 혼합 점수 상위 — 최대 3갈래.
      // 큰 손실 수는 실전 채택률이 유의미할 때만 라인으로 인정한다(황당한 블런더 응수 방지).
      const plausible = cands.filter((c, i) => i === 0 || c.loss <= 250 || (c.adopt || 0) >= 5);
      const blend = (c) => (c.adopt || 0) * 2 + Math.max(0, 300 - c.loss) / 15;
      const ranked = [...plausible].sort((a, b) => blend(b) - blend(a));
      chosen = [plausible[0]];
      for (const c of ranked) { if (chosen.length >= (canBranch ? 3 : 1)) break; if (!chosen.includes(c)) chosen.push(c); }
    }
    // (v0.3.0 성능) 예전엔 이 for...await 루프가 형제 가지를 하나씩 순서대로 확장해, 노드 예산
    // (maxNodes) 초과 여부를 매 가지마다 정확히 확인할 수 있었다. Promise.all로 동시에 확장하면
    // 그 정밀한 순서 제어는 느슨해지지만(형제들이 서로의 진행 상황을 못 보고 거의 동시에 시작),
    // expand() 진입부의 nodeCount 체크가 각 가지 내부에서 여전히 살아 있어 예산을 크게 벗어나지는
    // 않는다 — 정확한 상한보다 실제 생성 속도가 훨씬 중요한 트레이드오프.
    const results = await Promise.all(chosen.map(async (c) => {
      const pass = isUserTurn ? PUZZLE_PASS_KINDS.includes(c.kind) : true;
      const node = { san: c.san, kind: c.kind, ev: c.ev, adopt: c.adopt, pass, children: [] };
      if (isUserTurn && pass) { try { markQuiz(node, allCands, cur); } catch { } }
      const cur2 = [...cur, c.san];
      bumpNode(cur2, settling);
      if (!pass) return node;   // 막힌 가지(표시 전용)는 더 확장하지 않는다
      if (isUserTurn) {
        const captured = sawUserCapture || c.san.includes("x");
        let terminal = /#$/.test(c.san);   // 체크메이트로 즉시 종료
        let childForceMate = forceMate;
        let settleHere = settling;
        let pvs2 = null;
        if (!terminal) {
          // (v0.3.1 성능) 예전엔 여기서 cur2 위치를 단일PV로 한 번 평가해(종료 판정용) 두고, 곧이어
          // (!terminal이면) expand(cur2,...)가 puzzleCandidatesAt으로 같은 cur2 위치를 멀티PV로 또
          // 평가했다 — 같은 포지션을 같은 depth·movetime으로 두 번 묻는 중복 호출이었다. 멀티PV로
          // 한 번만 묻고 1순위 줄(pvs2[0])을 종료 판정에 쓰고, 그대로 아래 expand()에 넘겨 다시
          // 묻지 않게 한다.
          pvs2 = await evalPositionMulti(nextWorker(), cur2, fenRoot);
          const ev2 = pvs2 && pvs2[0];
          if (ev2) {
            const evw = posEvalToWhite(ev2, cur2, fenRoot); if (evw) node.ev = evw;   // 자식 포지션 직접 평가로 갱신(더 정확)
            if (ev2.mate != null && ev2.mate < 0) {
              // (v0.3.0 기능) 상대(둘 차례)가 강제 메이트당하는 수순을 찾았다고 여기서 곧장 끝내지
              // 않는다 — 실제 체크메이트(#)가 나오는 수까지 이 가지를 계속 확장해서, "이겼다"는
              // 평가치만 보여주고 끊기지 않고 마무리하는 수순 전체를 보여준다.
              childForceMate = true;
            } else {
              const userCp = -(ev2.cp || 0);                                 // 상대 관점 → 사용자 관점
              // (v0.3.0 기능) "실질적인 이득" = 절대 cp가 아니라 시작 대비 얻어낸 cp(cpGain) 기준.
              const cpGain = userCp - startCp;
              const matGain = materialDiff(boardOfRoot(fenRoot, cur2), userColor) - startMat;
              const matOk = !requireMaterialRecovery || materialDiff(boardOfRoot(fenRoot, cur2), userColor) >= Math.min(0, startMat);
              const capOk = !requireCapture || captured;
              // (신규) 퍼즐 종류에 따라 종료 기준이 다르다. "포지션 우위"(기본값)는 기존과 동일하게
              // cp 이득(cpGain >= target)에 더해 기물점수도 실제로 유리해졌을 때만(matGain > 0)
              // 인정한다 — 기물 변동 없이 포지션만 조금씩 좋아지는 수순은 아직 "실질적인 이득"으로
              // 치지 않는다. "기물 우위"(수비자 제거처럼 최선의 수만 이어지지만 명확한 기물 이득을
              // 보는 전술)는 cp 기준 없이, 기물 점수가 실제로 유리해지는 순간 곧바로 끝낸다.
              const gainOk = puzzleType === "material" ? matGain > 0 : (cpGain >= target && matGain > 0);
              // (사용자 요청) 새 종료 조건 — 기물 이득 3점 이상 + 평가치가 절대값으로 2점(200cp)
              // 이상 유리 + 그 기물 이득이 최소 5수 뒤까지도 유지된다면, 기존 target(누적 cp 이득)
              // 기준을 만족하지 못했더라도 곧바로 그 수에서 라인을 끝낸다. 순간적으로만 유리해
              // 보였다가 몇 수 뒤 상대의 반격(예: 되잡기·핀 풀림)으로 다시 기물이 정리되는 얕은
              // 전술은 "5수 유지" 검증에서 걸러진다. 지속 여부는 이 위치(cur2)에서 이미 받아 둔
              // pvs2[0].pv(엔진이 예상하는 이후 진행)를 그대로 시뮬레이션해 확인하므로 엔진을
              // 추가로 호출하지 않는다 — 그 PV가 5수보다 짧으면(막다른 강제 수순 등) 지속을 증명할
              // 수 없다고 보고 인정하지 않는다(기존 gainOk 기준으로만 판단).
              const MATERIAL_LOCK_MIN_GAIN = 3, MATERIAL_LOCK_MIN_CP = 200, MATERIAL_LOCK_PLIES = 5;
              let materialLockOk = false;
              if (matGain >= MATERIAL_LOCK_MIN_GAIN && userCp >= MATERIAL_LOCK_MIN_CP) {
                const futurePv = pvs2 && pvs2[0] && pvs2[0].pv;
                const futureSans = futurePv ? pvUciToSans(cur2, futurePv, MATERIAL_LOCK_PLIES, fenRoot) : [];
                if (futureSans.length >= MATERIAL_LOCK_PLIES) {
                  materialLockOk = true;
                  let sim = cur2;
                  for (const s of futureSans) {
                    sim = [...sim, s];
                    if (materialDiff(boardOfRoot(fenRoot, sim), userColor) - startMat < MATERIAL_LOCK_MIN_GAIN) { materialLockOk = false; break; }
                  }
                }
              }
              if ((gainOk || materialLockOk) && matOk && capOk) {
                // (v0.7.3) 이득 기준을 채웠어도 상대가 바로 이득을 보는 잡기가 남아 있으면(예: Bxb7 뒤에 퀸이 폰에게 공격받는 채) 그 자리에서 끝내지 않고 정리될 때까지 이어 간다.
                if (depth + 1 < maxPlies + SETTLE_EXTRA_PLIES && settleCount < SETTLE_EXTRA_NODES && leafUnsettled(cur2)) settleHere = true;
                else terminal = true;
              }
            }
          }
        }
        if (requireMate && !terminal && !childForceMate) return null;   // (v0.7.7) 게임 끝내기: 메이트가 풀린 가지는 버린다
        if (!terminal) node.children = await expand(cur2, depth + 1, captured, childForceMate, pvs2, settleHere);
        // 상대 응수가 만들어지지 않아도(깊이 상한 등) 사용자 수로 끝나는 리프이므로 그대로 둔다
        return node;
      } else {
        node.children = await expand(cur2, depth + 1, sawUserCapture, forceMate, undefined, settling);
        if (!node.children.some((k) => k.pass !== false)) return null;   // 상대 수로 끝나는 가지는 버린다(항상 사용자 수로 끝맺음)
        return node;
      }
    }));
    return results.filter(Boolean);
  }
  let children;
  if (firstSan) {
    // 희생(탁월한 수) 테마: 첫 수는 지정된 탁월한 수로 고정하고 그 이후부터 분기한다
    const brd = boardOfRoot(fenRoot, preSans);
    const color = plyIsWhite(preSans.length, fenRoot ? fenRoot.turn : "w") ? "w" : "b";
    if (!sanSrc(brd, stripSuffix(firstSan), color)) return null;
    const node = { san: firstSan, kind: requireMate ? "best" : "brilliant", ev: null, adopt: null, pass: true, children: [] };
    const cur2 = [...preSans, firstSan];
    bumpNode(cur2);
    let firstEv = null;
    try { firstEv = await nextWorker().evaluate(fenOfRoot(fenRoot, cur2), REVIEW_DEPTH, undefined, REVIEW_MOVETIME_MS); node.ev = posEvalToWhite(firstEv, cur2, fenRoot); } catch { }
    // (v0.7.7) 게임 끝내기: 고른 수 뒤에 상대가 강제 메이트를 당해야 한다(아니면 만들지 않는다)
    if (requireMate && !/#$/.test(firstSan) && !(firstEv && firstEv.mate != null && firstEv.mate < 0)) return null;
    // 지정된 첫 수도 판정한다 — 희생 테마의 첫 수는 유일성 예외(themeFirst, 2026-12-21 사용자 결정)
    try { markQuiz(node, await puzzleCandidatesAt(nextWorker(), preSans, rootPvs, fenRoot), preSans, requireMaterialRecovery); } catch { }
    try {
      const lc = fenRoot ? null : await fetchLichess(preSans, false);
      const hit = lc && lc.moves && lc.moves.find((m) => stripSuffix(m.san) === stripSuffix(firstSan));
      if (hit) node.adopt = hit.adopt;
    } catch { }
    if (!/#$/.test(firstSan)) node.children = await expand(cur2, 1, firstSan.includes("x"), requireMate || undefined);
    children = [node];
  } else {
    children = await expand(preSans, 0, false, undefined, rootPvs);
  }
  // (v0.7.7) 게임 끝내기: 모든 정답 라인이 체크메이트(#)로 끝나야 한다 — 노드 예산에 걸려 메이트 전에 끊긴 가지는 잘라 낸다.
  if (requireMate && children) {
    const keep = (n, userTurn) => {
      if (n.pass === false) return false;
      const kids = (n.children || []).filter((k) => keep(k, !userTurn));
      n.children = kids;
      return userTurn ? (/#$/.test(n.san) || kids.length > 0) : kids.length > 0;
    };
    children = children.filter((n) => keep(n, true));
  }
  if (!children || !children.some((n) => n.pass !== false)) return null;
  // (v0.8.7) 문제 수 규칙으로 정리 — 문제 수 없는 라인 버림, 같은 정답으로 이어지는 응수 합침, 가지·라인 상한, 마지막 문제 수 뒤는 정리까지만
  if (quiz) {
    children = puzzleQuizPrune(children, { preSans, fenRoot, userColor, recovery: requireMaterialRecovery, startMat, keepTail: requireMate });
    if (!children.length) return null;
  }
  const tree = { children };
  const lines = [];
  // (20차 기능3) tagSeq부터 이어서 번호를 매긴다 — 이 퍼즐이 재생성 전에 이미 발급했던 태그 번호
  // 이후부터 시작해, 재생성으로 예전 해결 기록의 태그 문자열과 우연히 같은 번호가 나와 완전히 다른
  // 새 라인이 "이미 해결됨"으로 잘못 표시되는 것을 막는다.
  (function tagLeaves(node, path) {
    const kids = (node.children || []).filter((k) => k.pass !== false);
    if (!kids.length) {
      if (path.length) { node.tag = "L" + (tagSeq + lines.length + 1); lines.push({ tag: node.tag, solution: path }); }
      return;
    }
    for (const k of kids) tagLeaves(k, [...path, k.san]);
  })(tree, []);
  if (!lines.length) return null;
  onProgress && onProgress(1);
  return { tree, lines, seq: tagSeq + lines.length, quiz: puzzleQuizCount(tree) };
}
/* ============================================================ 라이브 Lichess Explorer ============================================================ */
export const _lichessCache = new Map(); // url -> { t, data }
const _lichessInflight = new Map(); // url -> Promise — 같은 주소를 동시에 두 번 부르지 않게(미리 가져오기와 화면 표시가 겹칠 때)
export function lichessFetchJson(url) {
  const hit = _lichessCache.get(url);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return Promise.resolve(hit.data); // 10분 캐시(되돌리기·재방문 시 재요청·레이트리밋 방지)
  const pending = _lichessInflight.get(url);
  if (pending) return pending;
  const p = (async () => {
    const data = await (await lichessFetchWithRetry(url)).json();
    _lichessCache.set(url, { t: Date.now(), data });
    return data;
  })().finally(() => { _lichessInflight.delete(url); });
  _lichessInflight.set(url, p);
  return p;
}
// (v0.8.3) 주소 만들기를 따로 — 분석 탭이 캐시에 이미 있는지 먼저 확인할 수 있게(lichessCachedFresh).
export function lichessUrl(sans, master) {
  const uci = sansToUci(sans).join(",");
  const url = master
    ? LICHESS_API + "?master=1&play=" + uci + "&moves=14&topGames=0"
    : LICHESS_API + "?play=" + uci + "&moves=20&topGames=0&recentGames=0&speeds=bullet,blitz,rapid,classical&ratings=1000,1200,1400,1600,1800,2000,2200,2500&since=" + lichessSinceParam(LICHESS_STATS_WINDOW_MONTHS);
  return url;
}
export function lichessCachedFresh(sans, master) { const hit = _lichessCache.get(lichessUrl(sans, master)); return !!hit && Date.now() - hit.t < 10 * 60 * 1000; }
export async function fetchLichess(sans, master) {
  const url = lichessUrl(sans, master);
  const j = await lichessFetchJson(url);
  const posTotal = (j.white || 0) + (j.draws || 0) + (j.black || 0);
  const moves = (j.moves || []).map((m) => {
    const tot = (m.white || 0) + (m.draws || 0) + (m.black || 0);
    // (버그 수정, 사용자 제보) "채택률(%) 표시가 정확한 소수점 단위를 안 보여주고 반올림된 값만
    // 나온다" — 화면(MoveTile)은 소수점 둘째 자리까지 보여주는데(useCountUp decimals=2), 정작 여기서
    // 원본 비율을 미리 소수점 첫째 자리로 반올림해(.toFixed(1)) 저장해 뒀던 게 원인이다 — 예를 들어
    // 실제 12.347%인 수가 여기서 먼저 12.3으로 반올림된 뒤 화면에 "12.30%"로 표시돼, 둘째 자리는
    // 항상 의미 없는 0이었다. 반올림 없이 원래 비율을 그대로 저장해 화면에서 실제 소수점 둘째 자리까지
    // 쓸 수 있게 한다(자르는 방식으로 표시하는 것은 아래 useCountUp에서 처리).
    return { san: m.san, games: tot, adopt: posTotal ? (100 * tot / posTotal) : 0, name: m.opening ? m.opening.name : null, wdl: { w: m.white || 0, d: m.draws || 0, b: m.black || 0 } };
  });
  // (v0.8.0, 사용자 요청: 수 블록 통계를 빨리) 이 목록이 이 포지션에서 둔 수를 빠짐없이 담았는지 — 기본 상한(12)보다 적게 왔거나 수별 판수 합이 전체 판수와 같으면
  //  잘린 게 아니다. 그러면 목록에 없는 수는 0판이라, 분석 탭이 수마다 다음 포지션을 따로 물어보지 않아도 된다(요청 수·대기 시간 감소).
  const sum = moves.reduce((a, m) => a + m.games, 0);
  const complete = moves.length < 12 || (posTotal > 0 && sum === posTotal);
  return { posTotal, opening: j.opening || null, moves, wdl: { w: j.white || 0, d: j.draws || 0, b: j.black || 0 }, master: !!master, complete };
}
async function fetchWiki(name) {
  if (!name) return null;
  const tries = [name, name.split(":").pop().trim(), name.split(",")[0].trim()];
  for (const t of tries) {
    try {
      const res = await fetch(WIKI_API + encodeURIComponent(t.replace(/ /g, "_")));
      if (!res.ok) continue;
      const j = await res.json();
      if (j.extract && j.type !== "disambiguation") return { title: j.title, extract: j.extract, url: j.content_urls && j.content_urls.desktop ? j.content_urls.desktop.page : null };
    } catch (_) {}
  }
  return null;
}
const BRANCH = {
  "": t("백의 첫 수. 게임 전체 성격(개방/폐쇄, 전술/전략)을 정하는 최상위 분기"),
  "e4": t("흑의 선택지: 1...e5(오픈 게임), c5(시칠리안), e6(프렌치), c6(카로칸)"),
  "e4 e5 Nf3": t("흑 e5 방어: 2...Nc6(정통), Nf6(페트로프), d6(필리도르)"),
  "e4 e5 Nf3 Nc6": t("백의 공격 플랜: 3.Bb5(루이 로페즈, 구조적 압박) vs 3.Bc4(이탈리안, 빠른 f7 공략)"),
  "e4 e5 Nf3 Nc6 Bc4": t("이탈리안의 성격: 3...Bc5(지우코 피아노, 전략전) vs 3...Nf6(투 나이츠, 전술전)"),
  "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5": t("프라이드 리버: f7 위협에 4...d5만 사실상 유일한 정수"),
  "e4 e5 Nf3 Nc6 Bb5": t("루이 로페즈 핵심: 3...a6(모펀 메인) vs 3...Nf6(베를린 디펜스)"),
  "e4 c5": t("안티-시칠리안: 2.Nf3(오픈 시칠리안) vs 2.Nc3 / c3 / Bc4(폐쇄, 알라핀 등)"),
  "e4 c5 Nf3": t("오픈 시칠리안: 2...d6(나이도르프/드래곤), Nc6(스벤니/클래식), e6(타이마노프/카안)"),
  "e4 e6 d4 d5": t("프렌치 구조: 3.Nc3, Nd2(타라쉬), e5(어드밴스), exd5(익스체인지)로 폰 구조가 갈림"),
  "e4 c6 d4 d5": t("카로칸 구조: 3.Nc3/Nd2(클래시컬), e5(어드밴스), exd5(익스체인지), f3(핀란드)"),
  "d4": t("흑의 응수: 1...d5(정통 폐쇄) vs 1...Nf6(인디언, 초현대적 중앙 양보)"),
  "d4 d5 c4": t("퀸스 갬빗: 2...e6(QGD), c6(슬라브), dxc4(QGA)"),
  "d4 Nf6 c4": t("인디언 디펜스: 2...e6(님조/QID), g6(KID/그륀펠트), c5(베노니)"),
  "d4 Nf6 c4 e6 Nc3": t("3...Bb4(님조-인디언, 핀) vs 3...d5(QGD 전환)"),
  "d4 Nf6 c4 g6 Nc3": t("3...d5(그륀펠트, 중앙 반격) vs 3...Bg7→d6(킹스 인디언, 폐쇄 공격)"),
};
/* ============================================================ 개발자 콘텐츠 오버레이 (공용 서버 저장) ============================================================ */
export const DEV_ACCOUNT = "openchesskr";
// (18차 UI1) 아이디 옆 역할 아이콘 — 개발자 👑, 공동 개발자 🔧. username(소문자 정규형)으로 판정한다.
export function roleIcon(username) {
  if (!username) return "";
  if (username === DEV_ACCOUNT) return " 👑";
  if (Array.isArray(CONTENT.codev) && CONTENT.codev.includes(username)) return " 🔧";
  return "";
}
const SYM2KIND = [["??", "blunder"], ["?!", "inaccuracy"], ["!!", "brilliant"], ["☆", "best"], ["★", "best"], ["👍", "excellent"], ["✅️", "good"], ["✅", "good"], ["?", "mistake"], ["!", "only"]];
function splitSym(tok) { for (const [sym, kind] of SYM2KIND) { if (tok.endsWith(sym)) return { san: tok.slice(0, -sym.length), kind }; } return { san: tok, kind: null }; }
export let CONTENT = { treeAdds: {}, forceKind: {}, branches: {}, branches18: {}, recommends: {}, explains: {}, names: {}, unbook: {}, mainline: {}, codev: [], puzzleOverrides: {} };
let CONTENT_SEEDED = false;
// 외부 대국 데이터베이스의 "Openings" 카테고리(파일명 자체가 세부 변형 이름인 zip들)에서 뽑아낸 대표
// 수순 — scripts/build-theory-book.mjs 로 생성. 각 항목 { moves:[san,...], name } 을
// seedContent()에서 이론 수 체계(CONTENT.treeAdds/names)에 풀어 넣는다.
const THEORY_BOOK = /*__THEORYBOOK__*/ [{"moves":["d4","g6","c4","Bg7","Nc3","d6","e4","Nc6","Be3","e5","d5","Nce7","g4","f5","gxf5","gxf5","Qh5+","Ng6","exf5","Qh4","Qf3","N6e7","Bd3","Nh6"],"name":"Modern"},{"moves":["d4","c5","d5","e5","e4","d6","Nc3","Be7","Nf3","Bg4","h3","Bxf3","Qxf3","Bg5","Bxg5","Qxg5","Nb5","Qd8","Qg4","Kf8","Nxd6","Nf6","Qc8","Qxc8"],"name":"Semi Benoni"},{"moves":["d4","Nf6","Bg5","Ne4","Bf4","c5","f3","Qa5+","c3","Nf6","d5","Qb6","Bc1","e6","e4","exd5","exd5","Bd6","Na3","O-O","Nc4","Re8+","Kf2","Qc7"],"name":"Trompowsky 2.Ne4"},{"moves":["d4","Nf6","Bg5","e6","e4","h6","Bxf6","Qxf6","c3","d6","Bd3","g6","Ne2","Bg7","O-O","O-O","f4","Qe7","Nd2","Nd7","Nf3"],"name":"Trompowsky2e6"},{"moves":["d4","Nf6","Bg5","d5","Bxf6","exf6","e3","Bd6","c4","dxc4","Bxc4","O-O","Nc3","f5","Nf3","Nd7","O-O","Nf6","Qc2","c6","Rfd1","Qe7"],"name":"Trompowsky Other"},{"moves":["d4","Nf6","Nf3","e6","Bg5","c5","e3","Be7","Nbd2","b6","Bd3","Bb7","O-O","O-O","c3","cxd4","exd4","d6","Re1","Nbd7","a4","a6","h3"],"name":"Torre2e6"},{"moves":["d4","Nf6","Nf3","g6","Bg5","Bg7","Nbd2","O-O","c3","d6","e4","c5","dxc5","dxc5","Bc4","Nc6","O-O","Qc7","Qe2","h6","Bxf6","exf6","Nh4","g5"],"name":"Torre2g6"},{"moves":["d4","Nf6","Nf3","e6","Bf4","c5","e3","Nc6","c3","d5","Nbd2","Bd6","Bg3","O-O","Bd3","b6","e4","Be7","e5","Nh5","Ng5","Bxg5","Qxh5","g6"],"name":"London2e6"},{"moves":["d4","Nf6","Nf3","g6","Bf4","Bg7","e3","O-O","Be2","d6","h3","Nbd7","O-O","Qe8","c4","e5","Bh2","Ne4","Nbd2","Nxd2","Qxd2","e4","Ne1","f5"],"name":"London2g6"},{"moves":["d4","Nf6","c4","e6","g3","Bb4+","Bd2","Qe7","Bg2","Nc6","Nf3","Bxd2+","Nbxd2","d6","O-O","O-O","e4","e5","d5","Nb8","Ne1","a5","Nd3","Na6"],"name":"Catalan 3.Bb4"},{"moves":["d4","Nf6","c4","e6","g3","c5","d5","exd5","cxd5","d6","Nc3","g6","Bg2","Bg7","Nf3","O-O","O-O","Re8","Bf4","a6","a4","Nh5","Bg5","Qc7"],"name":"Catalan3c5"},{"moves":["d4","Nf6","c4","e6","g3","d5","Bg2","dxc4","Nf3","a6","O-O","Nc6","e3","Bd7","Qe2","b5","b3","cxb3","axb3","Be7"],"name":"Catalan Open"},{"moves":["d4","Nf6","c4","e6","g3","d5","Bg2","Be7","Nf3","O-O","O-O","dxc4","Qc2","a6","a4","Bd7","Qxc4","Bc6","Bg5","Bd5","Qc2","Be4","Qc1","h6"],"name":"Catalan Closed"},{"moves":["d4","Nf6","c4","Nc6","Nf3","e6","Nc3","Bb4","Qc2","d6","Bd2","O-O","a3","Bxc3","Bxc3","Qe7","e3","e5","d5","Nb8","Nd2","c6","e4"],"name":"Black Knight Tango"},{"moves":["d4","Nf6","c4","e5","dxe5","Ng4","Nf3","Bc5","e3","Nc6","Be2","O-O","O-O","Re8","Nc3","Ngxe5","Nxe5","Nxe5","b3","a5","Bb2","Ra6","Ne4","Ba7"],"name":"Budapest Gambit"},{"moves":["d4","Nf6","c4","d6","Nc3","Nbd7","e4","e5","Nf3","Be7","Be2","O-O","O-O","c6","Re1","a6","Bf1","b5","a3","Bb7"],"name":"Old Indian"},{"moves":["d4","Nf6","c4","c5","d5","e5","Nc3","d6","e4","Be7","Bd3","O-O","Nge2","Ne8","O-O","Bg5","a3","Bxc1","Qxc1","Nd7"],"name":"Czech Benoni"},{"moves":["d4","Nf6","c4","c5","d5","b5","cxb5","a6","bxa6","g6","Nc3","Bxa6","e4","Bxf1","Kxf1","d6","Nf3","Bg7","g3","O-O","Kg2","Nbd7","a4","Ra6"],"name":"Benko Gambit"},{"moves":["d4","Nf6","c4","e6","Nf3","c5","d5","exd5","cxd5","d6","Nc3","g6","e4","Bg7","Be2","O-O","O-O","Re8","Nd2","Na6","f3","Nc7","a4","b6"],"name":"Modern Benoni 6.Nf3"},{"moves":["d4","Nf6","c4","c5","d5","e6","Nc3","exd5","cxd5","d6","e4","g6","f4","Bg7","Bb5+","Nfd7","a4","O-O","Nf3","Na6","O-O","Nb4","Re1","a6"],"name":"Modern Benoni6e4"},{"moves":["d4","f5","g3","Nf6","Bg2","g6","Nf3","Bg7","O-O","O-O","c4","d6","Nc3","Qe8","d5","Na6","Rb1","Bd7","b4","c6","dxc6","bxc6","a3","Nc7"],"name":"Dutch Leningrad"},{"moves":["d4","e6","c4","f5","g3","Nf6","Bg2","Be7","Nf3","O-O","O-O","d6","Nc3","Ne4","Qc2","Nxc3","Qxc3","a5","b3","Nc6","Bb2","Bf6","Rad1","Qe8"],"name":"Dutch Classical"},{"moves":["d4","f5","c4","Nf6","Nc3","g6","g3","Bg7","Bg2","O-O","Nf3","d6","O-O"],"name":"Dutch 3.Nc3"},{"moves":["d4","f5","Nc3","Nf6","Bg5","d5","Bxf6","exf6","e3","Be6","Bd3","Nc6","a3","Qd7","Nge2","O-O-O","b4","Ne7","Nc1"],"name":"Dutch Other"},{"moves":["d4","Nf6","Nf3","g6","g3","Bg7","Bg2","O-O","O-O","d5","c4","c6","cxd5","cxd5","Nc3","Nc6","Ne5","e6","Nxc6","bxc6","Bf4","Nh5","Be3"],"name":"Grunfeld Fianchetto"},{"moves":["d4","Nf6","c4","g6","Nc3","d5","Nf3","Bg7","Qb3","dxc4","Qxc4","O-O","e4","a6","Be2","b5","Qb3","c5","dxc5","Be6","Qc2","Nbd7","Be3","Rc8"],"name":"Grunfeld 4.Nf3"},{"moves":["d4","Nf6","c4","g6","Nc3","d5","Bf4","Bg7","e3","O-O","Rc1","c5","dxc5","Be6","Nf3","Nc6","Be2","Ne4","Nd4","Nxd4","exd4","Nxc3","bxc3","dxc4"],"name":"Grunfeld Other"},{"moves":["d4","Nf6","c4","g6","Nc3","d5","cxd5","Nxd5","e4","Nxc3","bxc3","Bg7","Bc4","c5","Ne2","Nc6","Be3","O-O","O-O","Bg4","f3","Na5","Bd3","cxd4"],"name":"Grunfeld Exchange"},{"moves":["d4","Nf6","c4","e6","Nf3","Bb4+","Bd2","Qe7","g3","Nc6","Bg2","Bxd2+","Nbxd2","d6","O-O","a5","e4","e5","d5","Nb8","Ne1","O-O","Nd3","Na6"],"name":"Bogo 4.Bd2"},{"moves":["d4","Nf6","c4","e6","Nf3","Bb4+","Nbd2","O-O","a3","Be7","e4","d6","Be2","Nfd7","b4","e5","d5","a5","Bb2","c6","O-O","cxd5","cxd5","Nb6"],"name":"Bogo 4.Nbd2"},{"moves":["d4","Nf6","c4","e6","Nf3","b6","a3","Bb7","Nc3","d5","cxd5","Nxd5","Qc2","Nxc3","bxc3","Be7","e4","O-O","Bd3","c5","O-O","Qc7","Qe2","Nd7"],"name":"QID4a3"},{"moves":["d4","Nf6","c4","e6","Nf3","b6","Nc3","Bb7","a3","d5","cxd5","Nxd5","Qc2","Nxc3","bxc3","Be7","e4","O-O","Bd3","c5","O-O","Qc8","Qe2","Ba6"],"name":"QID 4.Nc3"},{"moves":["d4","Nf6","c4","e6","Nf3","b6","e3","Bb7","Bd3","d5","O-O","Bd6","Nc3","O-O","b3","Nbd7","Bb2","a6","Rc1","Qe7","cxd5","exd5","Ne2","Ne4"],"name":"QID4e3"},{"moves":["d4","Nf6","c4","e6","Nf3","b6","Bf4","Bb7","e3","Be7","h3","O-O","Nc3","d5","cxd5","Nxd5","Nxd5","Bxd5","Bd3","Bb4+","Ke2","Bd6","Bxd6","cxd6"],"name":"QID Other"},{"moves":["d4","Nf6","c4","e6","Nf3","b6","g3","Ba6","b3","Bb4+","Bd2","Be7","Bg2","c6","Bc3","d5","Ne5","Nfd7","Nxd7","Nxd7","Nd2","O-O","O-O","Rc8"],"name":"QID4g3-Ba6"},{"moves":["d4","Nf6","c4","e6","Nf3","b6","g3","Bb7","Bg2","Be7","O-O","O-O","Nc3","Ne4","Qc2","Nxc3","Qxc3","c5","Rd1","d6","b3","Bf6","Bb2","Qe7"],"name":"QID4g 3.Other"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","Nf3","b6","Bg5","Bb7","e3","h6","Bh4","g5","Bg3","Ne4","Qc2","Bxc3+","bxc3","d6","Bd3","f5","d5","Nd7"],"name":"Nimzo 4.Nf3"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","a3","Bxc3+","bxc3","c5","e3","Nc6","Bd3","O-O","Ne2","b6","e4","Ne8","O-O","Ba6","f4","f5","exf5","exf5"],"name":"Nimzo Saemisch"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","Bg5","h6","Bh4","c5","d5","d6","e3","Bxc3+","bxc3","e5","Bd3","e4","Bc2"],"name":"Nimzo Leningrad"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","f3","d5","a3","Bxc3+","bxc3","c5","cxd5","Nxd5","dxc5","Qa5","e4","Ne7","Be3","O-O","Qb3","Qc7","Bb5","Nec6"],"name":"Nimzo4f3"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","Bd2","O-O","Nf3","b6","e3","Bb7","Bd3","d5","O-O"],"name":"Nimzo Other4"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","Qc2","O-O","a3","Bxc3+","Qxc3","b6","Bg5","Bb7","f3","h6","Bh4","d5","e3","Nbd7","cxd5","Nxd5","Bxd8","Nxc3"],"name":"Nimzo Cl 4.O-O"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","Qc2","c5","dxc5","O-O","a3","Bxc5","Nf3","b6","Bf4","Bb7","Rd1","Nc6","e3","Nh5","Bg3","f5","Be2","Rc8"],"name":"Nimzo Cl4c5"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","Qc2","d5","cxd5","exd5","Bg5","h6","Bh4","c5","dxc5","g5","Bg3","Ne4","e3","Qa5","Ne2","Bf5","Be5","O-O"],"name":"Nimzo Cl Other"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","e3","O-O","Bd3","d5","Nf3","c5","O-O","Nc6","a3","Bxc3","bxc3","dxc4","Bxc4","Qc7","Bb2","e5","h3","Bf5"],"name":"Nimzo Rub 4.O-O"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","e3","c5","Bd3","Nc6","Ne2","cxd4","exd4","d5","cxd5","Nxd5","O-O","O-O","Bc2","Bd6","Ne4","Be7","a3"],"name":"Nimzo Rub4c5"},{"moves":["d4","Nf6","c4","e6","Nc3","Bb4","e3","b6","Ne2","Ba6","a3","Bxc3+","Nxc3","d5","b3","O-O","Be2","Nc6","a4","dxc4","bxc4","Na5"],"name":"Nimzo Rub Other"},{"moves":["d4","Nf6","c4","g6","Nc3","Bg7","e4","d6","Be2","O-O","Bg5","c5","d5","h6","Bf4","e6","dxe6","Bxe6","Bxd6","Re8","Nf3","Nc6","O-O","Nd4"],"name":"KID Averbakh"},{"moves":["d4","Nf6","c4","g6","Nf3","Bg7","g3","O-O","Bg2","d6","O-O","Nc6","Nc3","a6","b3","Rb8","Nd5","Nh5","Bb2","e6","Nc3","b5","d5","Ne7"],"name":"KID Fianchetto"},{"moves":["d4","Nf6","c4","g6","Nc3","Bg7","e4","d6","f4","O-O","Nf3","c5","d5","e6","Be2","exd5","cxd5","Re8","e5","dxe5","fxe5","Ng4","Bg5","Qb6"],"name":"KID4pawns"},{"moves":["d4","Nf6","c4","g6","Nc3","Bg7","e4","d6","f3","O-O","Be3","e5","d5","c6","Qd2","cxd5","cxd5","a6","Bd3","Nbd7","Nge2","b5","O-O","Nb6"],"name":"KID Saemisch"},{"moves":["d4","Nf6","c4","g6","Nc3","Bg7","e4","d6","Nf3","O-O","Be2","e5","O-O","Nc6","d5","Ne7","Ne1","Nd7","Be3","f5","f3","f4","Bf2","g5"],"name":"KID Classical"},{"moves":["d4","Nf6","c4","g6","Nc3","Bg7","e4","d6","Nf3","O-O","Be2","e5","O-O","Na6","Be3","Ng4","Bg5","Qe8","dxe5","dxe5","h3","h6","Bd2","Nf6"],"name":"KID Other7"},{"moves":["d4","Nf6","c4","g6","Nc3","Bg7","e4","d6","Nf3","O-O","Be2","e5","d5","a5","Bg5","h6","Bh4","Na6","Nd2","Qe8","O-O","Nh7","a3","Bd7"],"name":"KID Petrosian"},{"moves":["d4","Nf6","c4","g6","Nc3","Bg7","e4","d6","Nf3","O-O","h3","e5","d5","a5","Bg5","Na6","Nd2","Qe8","Be2","Nd7","a3"],"name":"KID Other56"},{"moves":["d4","d5","Bg5","h6","Bh4","c6","e3","Qb6","Qc1","e5","Nf3","e4","Nfd2","Ne7","c4","Nf5","Bg3","Nxg3","hxg3","Be6","Nc3","Be7","Be2","O-O"],"name":"Hodgson"},{"moves":["d4","d5","Nf3","Nf6","e3","e6","Bd3","c5","b3","Nc6","Bb2","Bd6","Nbd2","O-O","O-O","b6","Ne5","Bb7","f4","Rc8","a3","Ne7"],"name":"Colle"},{"moves":["d4","d5","c4","Bf5","Nc3","e6","Nf3","c6","Qb3","Qb6","c5","Qc7","Bf4","Qc8","Nh4","Nf6","Nxf5","exf5","e3","Be7"],"name":"QG Sym-Baltic"},{"moves":["d4","d5","c4","e5","dxe5","d4","Nf3","Nc6","g3","Nge7","Bg2","Ng6","O-O","Ngxe5","Nxe5","Nxe5","b3","Bc5","Bb2","O-O","Nd2","a5","Ne4","Ba7"],"name":"QG-Albin"},{"moves":["d4","d5","c4","Nc6","Nf3","Bg4","cxd5","Bxf3","gxf3","Qxd5","e3","e5","Nc3","Bb4","Bd2","Bxc3","bxc3","Qd6","Rb1","b6","f4","exf4","e4","Nge7"],"name":"QG-Chigorin"},{"moves":["d4","d5","c4","c6","Nf3","Nf6","Qc2","dxc4","Qxc4","Bf5","g3","e6","Bg2","Nbd7","O-O","Be7","Nc3","O-O","Re1","Ne4","Qb3","Qb6","Nh4","Bxh4"],"name":"Slav Other34"},{"moves":["d4","d5","c4","c6","cxd5","cxd5","Nc3","Nf6","Nf3","Nc6","Bf4","Bf5","e3","e6","Bd3","Bxd3","Qxd3","Bd6","Bxd6","Qxd6","O-O","O-O","Rfc1","Rfc8"],"name":"Slav Exchange"},{"moves":["d4","d5","c4","c6","Nf3","Nf6","Nc3","a6","c5","Nbd7","Bf4","Nh5","Bd2","Nhf6","Bf4","Nh5","Bd2","Nhf6","Rc1","g6","h3","Bg7","Bf4"],"name":"Slav4a6"},{"moves":["d4","d5","c4","c6","Nf3","Nf6","Nc3","dxc4","a4","e6","e3","c5","Bxc4","Nc6","O-O","cxd4","exd4","Be7","Qe2","O-O","Rd1","Nb4","Bg5","h6"],"name":"Slav Other5"},{"moves":["d4","d5","c4","c6","Nf3","Nf6","Nc3","dxc4","a4","Bf5","e3","e6","Bxc4","Bb4","O-O","O-O","Qe2","Nbd7","e4","Bg6","Bd3","Bh5","e5","Nd5"],"name":"Slav Main"},{"moves":["d4","d5","c4","dxc4","e4","e5","Nf3","exd4","Bxc4","Nc6","O-O","Be6","Bxe6","fxe6","Qb3","Qd7","Qxb7","Rb8","Qa6","Nf6","Nbd2","Bd6","b3","O-O"],"name":"QGA3e4"},{"moves":["d4","d5","c4","dxc4","Nf3","a6","e3","Bg4","Bxc4","e6","h3","Bh5","Nc3","Nc6","O-O","Nf6","Re1","Be7","g4","Bg6","e4","O-O","a3"],"name":"QGA Other3"},{"moves":["d4","d5","c4","dxc4","Nf3","Nf6","e3","Bg4","Bxc4","e6","h3","Bh5","Nc3","Nbd7","O-O","Bd6","e4","e5","g4","Bg6","dxe5","Nxe5","Nxe5","Bxe5"],"name":"QGA Other4"},{"moves":["d4","d5","c4","dxc4","Nf3","Nf6","e3","e6","Bxc4","c5","O-O","a6","a4","Nc6","Qe2","cxd4","Rd1","Be7","exd4","O-O","Nc3","Nb4","Ne5","Bd7"],"name":"QGA Main"},{"moves":["d4","d5","c4","e6","Nc3","c6","e4","dxe4","Nxe4","Bb4+","Bd2","Qxd4","Bxb4","Qxe4+","Be2","Na6","Ba5","b6","Qd6","Bd7","Bc3","f6","Nf3","Nh6"],"name":"QGD Other34"},{"moves":["d4","d5","c4","e6","Nc3","c5","cxd5","exd5","Nf3","Nc6","g3","Nf6","Bg2","Be7","O-O","O-O","Bg5","cxd4","Nxd4","h6","Be3","Re8","Rc1","Bf8"],"name":"QGD Tarrasch"},{"moves":["d4","d5","c4","e6","Nc3","Nf6","cxd5","exd5","Bg5","Be7","e3","O-O","Bd3","c6","Qc2","Nbd7","Nge2","Re8","O-O","Nf8","f3","Be6","Rad1","Rc8"],"name":"QGD Exchange"},{"moves":["d4","d5","c4","e6","Nc3","Be7","Nf3","Nf6","Bf4","O-O","e3","c5","dxc5","Bxc5","Qc2","Nc6","a3","Qa5","Rd1","Be7","Be2","dxc4","Bxc4","Nh5"],"name":"QGD 5.Bf4"},{"moves":["d4","d5","c4","e6","Nc3","c5","e3","Nf6","Nf3","Nc6","a3","a6","dxc5","Bxc5","b4","Ba7","Bb2","O-O","Qc2","Qe7","Rd1","Rd8","Be2","dxc4"],"name":"Semi Tarr5e3-Nc6"},{"moves":["d4","Nf6","c4","e6","Nf3","d5","Nc3","c5","cxd5","Nxd5","e4","Nxc3","bxc3","cxd4","cxd4","Bb4+","Bd2","Bxd2+","Qxd2","O-O","Bc4","Nd7","O-O","b6"],"name":"Semi Tarrasch Main"},{"moves":["d4","d5","c4","c6","Nf3","Nf6","Nc3","e6","Qb3","dxc4","Qxc4","b5","Qd3","a6"],"name":"Semi Slav Other5"},{"moves":["d4","d5","c4","c6","Nf3","Nf6","Nc3","e6","Bg5","h6","Bxf6","Qxf6","e3","Nd7","Bd3","dxc4","Bxc4","g6","O-O","Bg7"],"name":"Semi Slav Botvinnik"},{"moves":["d4","d5","c4","c6","Nc3","Nf6","e3","e6","Nf3","Nbd7","Qc2","Bd6","Bd3","O-O","O-O","dxc4","Bxc4","b5","Be2","Bb7","Rd1","Qc7","e4","e5"],"name":"Semi Slav Meran"},{"moves":["d4","d5","c4","e6","Nc3","Nf6","Bg5","Nbd7","e3","c6","Nf3","Qa5","Nd2","Bb4","Qc2","O-O","Be2","e5","O-O","exd4","Nb3","Qc7","Nxd4","dxc4"],"name":"QGD Ortho Other4"},{"moves":["d4","d5","c4","e6","Nc3","Nf6","Bg5","Be7","e3","O-O","Nf3","Nbd7","Rc1","c6","Bd3","dxc4","Bxc4","Nd5","Bxe7","Qxe7","O-O","Nxc3","Rxc3","e5"],"name":"QGD Ortho Main"},{"moves":["e4","b6","d4","Bb7","Bd3","e6","Nf3","c5","c3","Nf6","Qe2","Be7","O-O","Nc6","a3","Na5","Nbd2","c4","Bc2","Qc7","Re1","O-O","Rb1","Rae8"],"name":"Owen Defense"},{"moves":["e4","Nc6","Nf3","d6","d4","Nf6","Nc3","Bg4","Be3","e6","h3","Bh5","d5","exd5","exd5","Ne5","g4","Nxf3+","Qxf3","Bg6","O-O-O","Be7","Qg2","Nd7"],"name":"Nimzo Defense"},{"moves":["e4","d5","exd5","Qxd5","Nc3","Qd6","d4","Nf6","Nf3","a6","g3","Bg4","Bg2","Nc6","O-O","O-O-O","d5","Ne5","Bf4","Nxf3+","Bxf3","Bxf3","Qxf3","e5"],"name":"Scand 3.Qd6-Qd8"},{"moves":["e4","d5","exd5","Qxd5","Nc3","Qa5","d4","Nf6","Nf3","Bf5","Bc4","e6","Bd2","Bb4","a3","Bxc3","Bxc3","Qb6","O-O","Nc6","a4","a5","Bb5","O-O"],"name":"Scand 2.Qxd5-3Qa5"},{"moves":["e4","d5","exd5","Nf6","d4","Nxd5","c4","Nb6","Nf3","g6","Nc3","Bg7","c5","Nd5","Bc4","c6","Qb3","O-O","O-O","Nxc3","bxc3","b5","cxb6","axb6"],"name":"Scand 2.Nf6-3d4"},{"moves":["e4","d5","exd5","Nf6","Nf3","Nxd5","d4","g6","c4","Nb6","Nc3","Bg7","c5","Nd5","Bc4","c6","O-O","O-O","Re1","Bg4","Bg5","Nf6","h3"],"name":"Scand 2.Nf 6.Other"},{"moves":["e4","Nf6","Nc3","d5","exd5","Nxd5","Bc4","Nb6","Bb3","Nc6","Nf3","Bf5","O-O","e6","d4","Be7","Bf4","O-O","h3","Bf6"],"name":"Alekhine 2.Nc3-d5"},{"moves":["e4","Nf6","e5","Nd5","c4","Nb6","d4","d6","exd6","cxd6","Nc3","g6","Be3","Bg7","Rc1","O-O","b3","Bf5","Nf3","d5","c5","Nc8","Be2","Nc6"],"name":"Alekhine Other3"},{"moves":["e4","Nf6","e5","Nd5","d4","d6","c4","Nb6","exd6","cxd6","Nc3","g6","Be3","Bg7","Rc1","O-O","b3","Nc6","d5","Ne5","Be2","f5","f4","Ng4"],"name":"Alekhine Exchange"},{"moves":["e4","Nf6","e5","Nd5","d4","d6","c4","Nb6","f4","dxe5","fxe5","Nc6","Be3","Bf5","Nc3","e6","Nf3","Be7","Be2","O-O","O-O","f6","exf6","Bxf6"],"name":"Alekhine 4.Pawns"},{"moves":["e4","Nf6","e5","Nd5","d4","d6","Nf3","Bg4","Be2","e6","O-O","Be7","c4","Nb6","Nc3","O-O","Be3","Nc6","exd6","cxd6","d5","exd5","Nxd5","Nxd5"],"name":"Alekhine Modern"},{"moves":["e4","g6","d4","Bg7","Nf3","d6","Bc4","Nf6","Qe2","O-O","O-O","Bg4","Nbd2","Nc6","c3","e5","h3","Bxf3","Nxf3","exd4","cxd4","d5","exd5","Nxd5"],"name":"Modern 3.Nf3"},{"moves":["e4","g6","d4","Bg7","Nc3","d6","Be3","a6","Qd2","b5","f3","Nd7","h4","h5","Nh3","Bb7","Ng5"],"name":"Modern 3.Nc3-d6"},{"moves":["e4","g6","d4","Bg7","Nc3","c6","Nf3","d5","h3","dxe4","Nxe4","Nf6","Nxf6+","exf6","Bc4","O-O","O-O","Nd7","Re1","Nb6","Bb3","a5","a3","a4"],"name":"Modern 3.Nc3-c6"},{"moves":["e4","g6","d4","Bg7","Nc3","a6","Be3","b5","Qd2","Bb7","f3","d6","h4","h5","Nh3","Nd7","Ng5","Ngf6","a4","b4","Ne2","a5"],"name":"Modern 3.Nc 3.Other"},{"moves":["e4","g6","d4","Bg7","c3","d6","Nf3","Nf6","Bd3","O-O","O-O","Nc6","h3","e5","Re1","Re8","Nbd2"],"name":"Modern Other3"},{"moves":["e4","d6","d4","Nf6","Bd3","e5","c3","d5","dxe5","Nxe4","Nf3","Nc6","Nbd2","Nc5","Bb1","Bg4","b4","Ne6","Qa4","Bh5","O-O","Qd7","b5","Ncd8"],"name":"Pirc Other White3"},{"moves":["e4","d6","d4","Nf6","Nc3","e5","Nf3","Nbd7","Bc4","Be7","O-O","O-O","Re1","c6","a4","a5","h3","Nb6","Ba2","Nfd7","Be3","exd4","Bxd4","Nc5"],"name":"Pirc Other Black3"},{"moves":["e4","d6","d4","Nf6","Nc3","g6","f4","Bg7","Nf3","O-O","Bd3","Nc6","O-O","e5","fxe5","dxe5","d5","Nd4","Nxe5","Nxe4","Bxe4","Bxe5","Bf4","Bg7"],"name":"Pirc Austrian"},{"moves":["e4","d6","d4","Nf6","Nc3","g6","Be3","c6","Qd2","b5","Bd3","Nbd7","Nf3","e5","dxe5","dxe5","h3","Bb7","O-O","Bg7","a4","a6","Ne2","Qe7"],"name":"Pirc Other White4"},{"moves":["e4","d6","d4","Nf6","Nc3","g6","Nf3","Bg7","Be2","O-O","O-O","c6","a4","Qc7","h3","e5","dxe5","dxe5","Be3","Nh5","Bc4","Nf4"],"name":"Pirc Classical"},{"moves":["e4","c6","c4","d5","exd5","cxd5","cxd5","Nf6","Nc3","Nxd5","Nf3","Nc6","Bb5","e6","O-O","Be7","d4","O-O","Re1","Bd7","Bd3","Rc8","a3","Bf6"],"name":"Caro-Kann2c4"},{"moves":["e4","c6","Nc3","d5","Nf3","Bg4","h3","Bxf3","Qxf3","e6","d3","Nd7","Bd2","Ngf6","g4","h6","O-O-O","Bb4"],"name":"Caro-Kann 2.Knight"},{"moves":["e4","c6","d4","d5","exd5","cxd5","Bd3","Nc6","c3","Nf6","Bf4","Bg4","Qb3","Qd7","Nd2","e6","Ngf3","Bd6","Bxd6","Qxd6","O-O","O-O","Rae1","Bxf3"],"name":"Caro-Kann Ex"},{"moves":["e4","c6","d4","d5","exd5","cxd5","c4","Nf6","Nc3","e6","Nf3","Bb4","cxd5","Nxd5","Bd2","Nc6","Bd3","O-O","O-O","Be7","a3","Bf6","Qc2","g6"],"name":"Caro-Kann Pan-Bot"},{"moves":["e4","c6","d4","d5","e5","Bf5","Nf3","e6","Be2","Nd7","O-O","Ne7","Nbd2","h6","Nb3","g5","Ne1","Qc7","Nd3","Ng6","Be3","O-O-O"],"name":"Caro-Kann Adv"},{"moves":["e4","c6","d4","d5","Nc3","dxe4","Nxe4","Nf6","Nxf6+","exf6","c3","Bd6","Bd3","O-O","Qc2","Re8+","Ne2","h5","O-O","h4","h3","Nd7","Bd2","Nf8"],"name":"Caro-Kann 4.Nf6"},{"moves":["e4","c6","d4","d5","Nc3","dxe4","Nxe4","Nd7","Nf3","Ngf6","Nxf6+","Nxf6","Bc4","Bf5","O-O","e6","c3","Be7","Re1","O-O","Bg5","h6"],"name":"Caro-Kann 4.Nd7"},{"moves":["e4","c6","d4","d5","Nc3","dxe4","Nxe4","Bf5","Ng3","Bg6","h4","h6","Nf3","Nd7","h5","Bh7","Bd3","Bxd3","Qxd3","e6","Bd2","Ngf6","O-O-O","Be7"],"name":"Caro-Kann Classic"},{"moves":["e4","e6","d3","d5","Nd2","Nf6","Ngf3","c5","g3","Nc6","Bg2","Be7","O-O","O-O","Re1","b5","e5","Nd7","Nf1","a5","h4","b4"],"name":"French KIA"},{"moves":["e4","e6","Nf3","d5","Nc3","Nf6","e5","Nfd7","d4","c5","dxc5","Nc6","Bf4","Bxc5","Bd3","f6","exf6","Nxf6","O-O","O-O","Ne5","Bd7","Qe2","Qe7"],"name":"French Other2"},{"moves":["e4","e6","d4","d5","exd5","exd5","Nf3","Nf6","Bd3","Bd6","O-O","O-O","Bg5","Bg4","Nbd2","Nbd7","c3","c6","Qc2","Qc7","Rfe1","Rfe8","Bh4","Bh5"],"name":"French Exchange"},{"moves":["e4","e6","d4","d5","Bd3","dxe4","Bxe4","Nf6","Bf3","c5","Ne2","Nc6","Be3","cxd4","Nxd4","Ne5","Nc3","a6","Qe2","Nxf3+","Qxf3","e5","Nb3","Bb4"],"name":"French Schlechter"},{"moves":["e4","e6","d4","d5","e5","c5","c3","Nc6","Nf3","Qb6","a3","c4","Nbd2","Na5","Be2","Bd7","O-O","Ne7","Rb1","Qc7","Re1","Nc8","Nf1","Nb6"],"name":"French Advance"},{"moves":["e4","e6","d4","d5","Nd2","Be7","Ngf3","Nf6","e5","Nfd7","Bd3","c5","c3","Nc6","O-O","g5","dxc5","g4","Nd4","Ndxe5","Bb5","Bd7","N2b3","h5"],"name":"Fr Tarrasch Other3"},{"moves":["e4","e6","d4","d5","Nd2","c5","exd5","Qxd5","Ngf3","cxd4","Bc4","Qd6","O-O","Nf6","Nb3","Nc6","Nbxd4","Nxd4","Nxd4","a6","Re1","Qc7","Bb3","Bd6"],"name":"Fr Tarrasch3c5"},{"moves":["e4","e6","d4","d5","Nd2","Nf6","e5","Nfd7","Bd3","c5","c3","Nc6","Ne2","cxd4","cxd4","f6","exf6","Nxf6","Nf3","Bd6","O-O","Qc7","Bg5","O-O"],"name":"Fr Tarrasch 3.Nf6"},{"moves":["e4","e6","d4","d5","Nc3","dxe4","Nxe4","Nd7","Nf3","Ngf6","Nxf6+","Nxf6","Bd3","c5","dxc5","Bxc5","O-O","O-O","Bg5","b6","Qe2","Bb7","Rad1","Qc7"],"name":"French Rubinstein"},{"moves":["e4","e6","d4","d5","Nc3","Bb4","exd5","exd5","Bd3","Nc6","a3","Bxc3+","bxc3","Nge7","Qh5","Be6","Rb1","b6","Nf3","Qd7","Ng5","O-O-O","Nxe6","Qxe6+"],"name":"Fr Winawer Other W4"},{"moves":["e4","e6","d4","d5","Nc3","Bb4","e5","Ne7","a3","Bxc3+","bxc3","c5","Qg4","O-O","Bd3","Nbc6","Qh5","Ng6","Nf3","Qc7","Be3","c4","Bxg6","fxg6"],"name":"Fr Winawer Other B4"},{"moves":["e4","e6","d4","d5","Nc3","Bb4","e5","c5","a3","Bxc3+","bxc3","Ne7","Qg4","Qc7","Qxg7","Rg8","Qxh7","cxd4","Ne2","Nbc6","f4","Bd7","Qd3","dxc3"],"name":"Fr Winawer Main"},{"moves":["e4","e6","d4","d5","Nc3","Nf6","e5","Nfd7","f4","c5","Nf3","Nc6","Be3","a6","Qd2","b5","dxc5","Bxc5","Bxc5","Nxc5","Qf2","Qb6","Bd3","b4"],"name":"French Steinitz"},{"moves":["e4","e6","d4","d5","Nc3","Nf6","Bg5","Bb4","e5","h6","Bd2","Bxc3","bxc3","Ne4","Qg4","g6","Bd3","Nxd2","Kxd2","c5","Nf3","Nc6","Qf4","Qa5"],"name":"French Mac Cutcheon"},{"moves":["e4","e6","d4","d5","Nc3","Nf6","Bg5","dxe4","Nxe4","Be7","Bxf6","gxf6","Nf3","f5","Nc3","a6","g3","b5","Bg2","Bb7","O-O","O-O","Ne5","Bxg2"],"name":"French Burn"},{"moves":["e4","e6","d4","d5","Nc3","Nf6","Bg5","Be7","e5","Nfd7","Bxe7","Qxe7","f4","a6","Nf3","c5","Qd2","Nc6","dxc5","Nxc5","Bd3","b5","O-O","b4"],"name":"French Classical"},{"moves":["e4","c5","b3","Nc6","Bb2","d6","Bb5","Bd7","f4","a6","Bxc6","Bxc6","d3","e6","Nf3","Nf6","O-O","Be7","Nbd2","O-O","Qe1"],"name":"Sicilian Misc2"},{"moves":["e4","c5","f4","Nc6","Nf3","g6","Bb5","Bg7","Bxc6","bxc6","d3","d6","O-O","Nf6","Nc3","O-O","Qe1"],"name":"Sicilian2f4"},{"moves":["e4","c5","d4","cxd4","c3","dxc3","Nxc3","Nc6","Nf3","d6","Bc4","e6","O-O","Nf6","Qe2","Be7","Rd1","e5","h3","O-O","Be3","Be6","Bxe6","fxe6"],"name":"Sicilian Smith-Morra"},{"moves":["e4","c5","c3","e6","d4","d5","exd5","exd5","Nf3","Nc6","Bb5","Bd6","dxc5","Bxc5","O-O","Ne7","Nbd2","O-O","Nb3","Bb6","Re1"],"name":"Sicilian Alapin Other2"},{"moves":["e4","c5","c3","Nf6","e5","Nd5","d4","cxd4","Nf3","Nc6","cxd4","d6","Bc4","Nb6","Bb5","dxe5","Nxe5","Bd7","Nxd7","Qxd7","Nc3","e6","O-O","Be7"],"name":"Sicilian Alapin 2.Nf6"},{"moves":["e4","c5","c3","d5","exd5","Qxd5","d4","Nf6","Nf3","Bg4","Be2","e6","O-O","Nc6","h3","Bh5","Be3","cxd4","cxd4","Be7","Nc3","Qd6","Qb3","O-O"],"name":"Sicilian Alapin2d5"},{"moves":["e4","c5","Nc3","e6","g3","Nc6","Bg2","g6","d3","Bg7","Be3","d6","Qd2","Rb8","Nge2","Nd4","O-O","Ne7","Bh6","O-O","Bxg7","Kxg7","Nxd4","cxd4"],"name":"Sicilian 2.Nc3-e6"},{"moves":["e4","c5","Nc3","d6","f4","g6","Nf3","Bg7","Bc4","Nc6","O-O","e6","d3","Nge7","Qe1","O-O","f5","gxf5","Qh4","fxe4","dxe4","Ng6","Qh5","Nce5"],"name":"Sicilian 2.Nc3-d6"},{"moves":["e4","c5","Nc3","Nc6","f4","g6","Nf3","Bg7","Bb5","Nd4","O-O","Nxb5","Nxb5","d5","exd5","a6","Nc3","Nf6","d4","c4","Qe2","b5","Re1","O-O"],"name":"Sicilian Grand Prix"},{"moves":["e4","c5","Nc3","Nc6","Bb5","Nd4","Nf3","a6","Bd3","g6","O-O","Bg7","Re1","d6","Nxd4","cxd4","Ne2","e5","c3","dxc3","dxc3","Ne7","Be3"],"name":"Sicilian Closed Other3"},{"moves":["e4","c5","Nc3","Nc6","g3","g6","Bg2","Bg7","d3","d6","Be3","e6","Qd2","Rb8","Nge2","Nd4","O-O","Ne7","Nd1","O-O","c3","Nxe2+","Qxe2","b5"],"name":"Sicilian Closed Main"},{"moves":["e4","c5","Nf3","g6","d4","cxd4","Nxd4","Bg7","Nc3","Nc6","Be3","Nf6","Bc4","O-O","Bb3","d6","f3","Bd7","Qd2","Nxd4","Bxd4","b5","h4","a5"],"name":"Sicilian 2.Nf 3.Other2"},{"moves":["e4","c5","Nf3","Nc6","Bb5","g6","O-O","Bg7","c3","Nf6","Re1","O-O","d4","cxd4","cxd4","d5","e5","Ne4","Nc3","Nxc3","bxc3","Na5","Bg5"],"name":"Sicilian Rossolimo"},{"moves":["e4","c5","Nf3","Nc6","d4","cxd4","Nxd4","Qb6","Nb3","Nf6","Nc3","e6","Be3","Qc7","a3","a6","f4","d6","Be2","b5"],"name":"Sic 2.Nc6-4Qc7-4Qb6"},{"moves":["e4","c5","Nf3","Nc6","d4","cxd4","Nxd4","e5","Nb5","d6","N1c3","a6","Na3","b5","Nd5","Nge7","c4","Nd4","Be3","Nxd5","cxd5","Be7","Bd3","O-O"],"name":"Sicilian Lowenthal"},{"moves":["e4","c5","Nf3","Nc6","d4","cxd4","Nxd4","Nf6","Nc3","g6","Be3","Bg7","Bc4","O-O","Bb3","d6","f3","Bd7","Qd2","Nxd4","Bxd4","b5"],"name":"Sicilian 2.Nc 6.Other5"},{"moves":["e4","c5","Nf3","Nc6","d4","cxd4","Nxd4","g6","c4","Bg7","Be3","Nf6","Nc3","O-O","Be2","d6","O-O","Bd7","Qd2","Nxd4","Bxd4","Bc6","f3","a5"],"name":"Sicilian Accel Dragon"},{"moves":["e4","c5","Nf3","Nc6","d4","cxd4","Nxd4","Nf6","Nc3","e5","Ndb5","d6","Bg5","a6","Na3","b5","Nd5","Be7","Bxf6","Bxf6","c3","O-O","Nc2","Bg5"],"name":"Sicilian Sveshnikov"},{"moves":["e4","c5","Nf3","e6","d4","cxd4","Nxd4","a6","Be2","Nf6","Nc3","Qc7","O-O","Nc6","Be3","Bb4","Na4","Be7","Nxc6","bxc6","Nb6","Rb8","Nxc8","Qxc8"],"name":"Sicilian Kan Other5"},{"moves":["e4","c5","Nf3","e6","d4","cxd4","Nxd4","a6","c4","Nf6","Nc3","Qc7","a3","b6","Be3","Bb7","f3","d6","Be2","Nbd7","O-O","Be7","Rc1","O-O"],"name":"Sicilian Kan5c4"},{"moves":["e4","c5","Nf3","e6","d4","cxd4","Nxd4","a6","Nc3","Qc7","Bd3","Nf6","O-O","d6","Kh1","Nbd7","f4","b5","Qe2","Bb7","Bd2","Be7","b4","O-O"],"name":"Sicilian Kan 5.Nc3"},{"moves":["e4","c5","Nf3","e6","d4","cxd4","Nxd4","a6","Bd3","Bc5","Nb3","Ba7","Qe2","Nc6","Be3","d6","O-O","Nf6","c4","O-O","Nc3","e5","Bxa7","Rxa7"],"name":"Sicilian Kan 5.Bd3"},{"moves":["e4","c5","Nf3","e6","d4","cxd4","Nxd4","Nc6","Nxc6","bxc6","Bd3","Nf6","O-O","d5","Nd2","Be7","Qe2","O-O","c4"],"name":"Sicilian Taimanov Other5"},{"moves":["e4","c5","Nf3","e6","d4","cxd4","Nxd4","Nc6","Nb5","d6","c4","Nf6","N1c3","a6","Na3","Be7","Be2","O-O","O-O","b6","Be3","Bb7","Qb3","Nd7"],"name":"Sicilian Taimanov 5.Nb5"},{"moves":["e4","c5","Nf3","e6","d4","cxd4","Nxd4","Nc6","Nc3","Qc7","Be3","a6","Qd2","Nf6","O-O-O","Bb4","f3","Ne5","Nb3","b5","Qe1","Be7","f4","Ng6"],"name":"Sicilian Taimanov Main"},{"moves":["e4","c5","Nf3","d6","Bb5+","Bd7","Bxd7+","Qxd7","O-O","Nc6","c3","Nf6","Re1","e6","d4","cxd4","cxd4","d5","e5","Ne4","Nbd2","Nxd2","Bxd2","Be7"],"name":"Sicilian Moscow"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Qxd4","Nc6","Bb5","Bd7","Bxc6","Bxc6","Nc3","Nf6","Bg5","e6","O-O-O","Be7","Rhe1","O-O","Kb1","Qa5","Qd2","Qa6"],"name":"Sicilian2d6-4Qxd4"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","g6","f3","Bg7","Be3","O-O","Qd2","Nc6","O-O-O","d5","exd5","Nxd5","Nxc6","bxc6","Bd4","e5"],"name":"Sicilian Dragon Other6"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","g6","Be2","Bg7","O-O","O-O","Be3","Nc6","Nb3","Be6","f4","Qc8","Kh1","Rd8","Bg1","d5"],"name":"Sic Dragon 6.Be2-6Bc4"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","g6","Be3","Bg7","f3","O-O","Qd2","Nc6","O-O-O","d5","exd5","Nxd5","Nxc6","bxc6","Bd4","e5"],"name":"Sicilian Dragon Yugoslav"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","Nc6","Be2","e5","Nb3","Be7","O-O","O-O","Be3","a5","a4","Nb4","f4","Be6","Kh1","Rc8"],"name":"Sicilian Classical Other6"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","Nc6","Bc4","e6","Be3","a6","Qe2","Qc7","O-O-O","Na5","Bd3","b5","a3","Rb8","g4","Nd7"],"name":"Sicilian Classical Sozin"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","Nc6","Bg5","e6","Qd2","a6","O-O-O","Bd7","f4","b5","Bxf6","gxf6","Kb1","Qb6","Nxc6","Bxc6"],"name":"Sicilian Richter-Rauzer"},{"moves":["e4","c5","Nf3","e6","d4","cxd4","Nxd4","Nf6","Nc3","d6","Be2","Be7","O-O","O-O","f4","Nc6","Be3","a6","a4","Qc7","Kh1","Re8","Bf3"],"name":"Sicilian Scheveningen"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","a6","a4","e5","Nf3","Be7","Bg5","Be6","Bxf6","Bxf6","Nd5","Nd7","Bc4","Rc8","Qe2","Nb6"],"name":"Sicilian Najdorf6a4"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","a6","g3","e5","Nde2","Be7","Bg2","O-O","O-O","b5","Nd5","Nxd5","Qxd5","Ra7","Be3","Rb7"],"name":"Sicilian Najdorf6g3"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","a6","f3","e5","Nb3","Be6","Be3","Be7","Qd2","O-O","O-O-O","Nbd7","g4","b5","g5","b4"],"name":"Sicilian Najdorf6f3"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","a6","f4","e5","Nf3","Nbd7","a4","Be7","Bd3","O-O","O-O","exf4","Kh1","Nc5","Bxf4","Bg4"],"name":"Sicilian Najdorf6f4"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","a6","Bc4","e6","Bb3","b5","O-O","Be7","Qf3","Qc7","Qg3","O-O","Bh6","Ne8","Rad1","Bd7"],"name":"Sicilian Najdorf 6.Bc4"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","a6","Be3","e5","Nb3","Be6","f3","Be7","Qd2","O-O","O-O-O","Nbd7","g4","b5","g5","b4"],"name":"Sicilian Najdorf 6.Be3"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","a6","Be2","e5","Nb3","Be7","O-O","O-O","Be3","Be6","Qd2","Nbd7","a4","Rc8","a5","Qc7"],"name":"Sicilian Najdorf 6.Be2"},{"moves":["e4","c5","Nf3","d6","d4","cxd4","Nxd4","Nf6","Nc3","a6","Bg5","e6","f4","Be7","Qf3","Qc7","O-O-O","Nbd7","g4","b5","Bxf6","Nxf6","g5","Nd7"],"name":"Sicilian Najdorf 6.Bg5"},{"moves":["e4","e5","d4","exd4","Qxd4","Nc6","Qe3","Nf6","Nc3","Bb4","Bd2","O-O","O-O-O","Re8","Qg3","Rxe4","a3","Bd6","f4","Re8","Bd3","Bf8","Nf3","d5"],"name":"Center Game-Danish"},{"moves":["e4","e5","Bc4","Nf6","d3","Nc6","Nf3","Bc5","c3","d6","Bb3","a6","Nbd2","Ba7","h3","O-O","Nf1"],"name":"Bishops Opening"},{"moves":["e4","e5","f4","exf4","Nf3","g5","h4","g4","Ne5","Nf6","Bc4","d5","exd5","Bd6","d4","Nh5","O-O","Qxh4","Qe1","Qxe1","Rxe1","O-O","Nc3","Bf5"],"name":"Kings Gambit"},{"moves":["e4","e5","Nc3","Nf6","f4","d5","fxe5","Nxe4","Nf3","Be7","Qe2","Nxc3","dxc3","c5","Bf4","Nc6","O-O-O","Be6","h4","h6","g3","Qa5","Kb1","O-O-O"],"name":"Vienna"},{"moves":["e4","e5","Nf3","f5","Nxe5","Qf6","d4","d6","Nc4","fxe4","Nc3","Qg6","Ne3","Nf6","Be2","c6","O-O","Be7","f3","exf3"],"name":"Latvian-Elephant"},{"moves":["e4","e5","Nf3","d6","d4","exd4","Nxd4","Nf6","Nc3","Be7","Be2","O-O","O-O","Re8","f4","Bf8","Bf3","c5","Nb3","Nc6","Re1","a5","a4","Nb4"],"name":"Philidor"},{"moves":["e4","e5","Nf3","Nf6","Nc3","Nc6","Bb5","Bb4","O-O","O-O","d3","d6","Bg5","Bxc3","bxc3","Qe7","Re1","Nd8","d4","Ne6","Bc1","Rd8","Bf1","Nf8"],"name":"Petroff Other3"},{"moves":["e4","e5","Nf3","Nf6","Nxe5","d6","Nf3","Nxe4","d4","d5","Bd3","Bd6","O-O","O-O","c4","c6","Nc3","Nxc3","bxc3","dxc4","Bxc4","Bf5","Bg5","Qa5"],"name":"Petroff Main"},{"moves":["e4","e5","Nf3","Nc6","c3","Nf6","d4","Nxe4","d5","Ne7","Nxe5","Ng6","Nxg6","hxg6","Bd3","Nf6","O-O","Be7","Re1","O-O","c4"],"name":"Ponziani"},{"moves":["e4","e5","Nf3","Nc6","Nc3","Bc5","Nxe5","Nxe5","d4","Bd6","dxe5","Bxe5","Bd3","Nf6","O-O","O-O","f4","Bd4+","Kh1","Bxc3"],"name":"Three Knights"},{"moves":["e4","e5","Nf3","Nc6","Nc3","Nf6","d4","exd4","Nxd4","Bb4","Nxc6","bxc6","Bd3","d5","exd5","cxd5","O-O","O-O","Bg5","c6","Qf3","Be7","h3","h6"],"name":"Four Knights"},{"moves":["e4","e5","Nf3","Nc6","d4","exd4","c3","d5","exd5","Qxd5","cxd4","Bg4","Be2","Bb4+","Nc3","Bxf3","Bxf3","Qc4","Bxc6+","bxc6","Qe2+","Qxe2+","Kxe2","O-O-O"],"name":"Goring Gambit"},{"moves":["e4","e5","Nf3","Nc6","d4","exd4","Bc4","Nf6","e5","d5","Bb5","Ne4","Nxd4","Bd7","Bxc6","bxc6","O-O","Bc5","f3","Ng5","f4","Ne4","Be3","Bb6"],"name":"Scotch Gambit"},{"moves":["e4","e5","Nf3","Nc6","d4","exd4","Nxd4","Qf6","Be3","Bc5","c3","Nge7","Bc4","O-O","O-O","b6","Qd2","Qg6","Nxc6","Qxc6","Bxc5","Qxc5","Na3"],"name":"Scotch Other4"},{"moves":["e4","e5","Nf3","Nc6","d4","exd4","Nxd4","Nf6","Nxc6","bxc6","e5","Qe7","Qe2","Nd5","c4","Ba6","b3","g6","f4","Bg7","Qf2","Nb6","Ba3","Qe6"],"name":"Scotch 4.Nf6"},{"moves":["e4","e5","Nf3","Nc6","d4","exd4","Nxd4","Bc5","Be3","Qf6","c3","Nge7","Bc4","Ne5","Be2","Qg6","O-O","d6","f3","O-O","Kh1","Bb6","a4","N5c6"],"name":"Scotch 4.Bc5"},{"moves":["e4","e5","Nf3","Nc6","Bc4","Be7","d4","d6","dxe5","dxe5","Qxd8+","Bxd8","Nc3","Nf6","Be3","O-O","Bc5","Re8","Ng5","Be6","Nxe6","fxe6","f3"],"name":"Hungarian"},{"moves":["e4","e5","Nf3","Nc6","Bc4","Nf6","d3","Bc5","c3","d6","O-O","O-O","Re1","a5","h3","h6","Nbd2","Be6","Bb5","Qb8","Nf1","Qa7","Re2","a4"],"name":"Two Knights"},{"moves":["e4","e5","Nf3","Nc6","Bc4","Bc5","c3","Nf6","d3","d6","O-O","O-O","Re1","a5","h3","h6","Nbd2","Be6","Bb5","Qb8","Nf1","Qa7","Be3"],"name":"Giuoco Piano"},{"moves":["e4","e5","Nf3","Nc6","Bb5","Nge7","O-O","g6","c3","Bg7","d4","exd4","cxd4","d5","exd5","Nxd5","Re1+","Be6","Bg5","Qd6","Nbd2","O-O","Ne4","Qb4"],"name":"Ruy Lopez Other3"},{"moves":["e4","e5","Nf3","Nc6","Bb5","Bc5","O-O","Nd4","Nxd4","Bxd4","c3","Bb6","d4","c6","Ba4","d6","Na3","Nf6","Bg5","h6","Bxf6","Qxf6","d5","Bd7"],"name":"Ruy Lopez Classical"},{"moves":["e4","e5","Nf3","Nc6","Bb5","f5","d3","fxe4","dxe4","Nf6","O-O","Bc5","Bxc6","bxc6","Nxe5","O-O","Nc3","d6","Na4","Qe8","Nd3","Bg4","Qe1","Bd4"],"name":"Ruy Lopez Schliemann"},{"moves":["e4","e5","Nf3","Nc6","Bb5","Nf6","O-O","Nxe4","d4","Nd6","Bxc6","dxc6","dxe5","Nf5","Qxd8+","Kxd8","Nc3","Ke8","h3","h5","Bf4","Be7","Rad1","Be6"],"name":"Ruy Lopez Berlin"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Bxc6","dxc6","O-O","f6","d4","exd4","Nxd4","c5","Nb3","Qxd1","Rxd1","Bg4","f3","Be6","Be3","b6","Nc3","Bd6"],"name":"Ruy Lopez Exchange"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","d6","O-O","Bd7","c3","g6","d4","Bg7","Re1","Nf6","Nbd2","O-O","h3","Re8","Bc2","a5","Nf1","a4"],"name":"Ruy Lopez Mod Steinitz"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","d3","b5","Bb3","Be7","O-O","O-O","Re1","d6","c3","Na5","Bc2","c5","Nbd2","Nc6","Nf1","Re8"],"name":"Ruy Lopez Other5"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Nxe4","d4","b5","Bb3","d5","dxe5","Be6","c3","Bc5","Nbd2","O-O","Bc2","Nxf2","Rxf2","f6"],"name":"Ruy Lopez Open"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Bc5","c3","b5","Bb3","d6","d4","Bb6","a4","Bg4","h3","Bh5","Bg5","Rb8","axb5","axb5"],"name":"Ruy Moeller-Stein Def"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","b5","Bb3","Bb7","d3","Be7","Nc3","O-O","a3","d6","Re1","Qd7","Ne2","Nd8","Ng3","Ne6"],"name":"Ruy Lopez Archangelsk"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Be7","d3","b5","Bb3","d6","a3","O-O","Nc3","Na5","Ba2","Be6","b4","Bxa2","Rxa2","Nc6"],"name":"Ruy Lopez Other6"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Be7","Re1","b5","Bb3","O-O","a4","Bb7","d3","d6","Nbd2","Na5","Ba2","c5","Nf1","b4"],"name":"Ruy Lopez Anti Marshall"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Be7","Re1","b5","Bb3","O-O","c3","d5","exd5","Nxd5","Nxe5","Nxe5","Rxe5","c6","d4","Bd6"],"name":"Ruy Lopez Marshall"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Be7","Re1","b5","Bb3","d6","c3","O-O","d4","Bg4","Be3","exd4","cxd4","Na5","Bc2","Nc4"],"name":"Ruy Lopez Other9"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Be7","Re1","b5","Bb3","d6","c3","O-O","h3","Nd7","d4","Bf6","a4","Bb7","Na3","exd4"],"name":"Ruy Lopez Kar-Smy-Khol"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Be7","Re1","b5","Bb3","d6","c3","O-O","h3","Nb8","d4","Nbd7","Nbd2","Bb7","Bc2","Re8"],"name":"Ruy Lopez Breyer"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Be7","Re1","b5","Bb3","d6","c3","O-O","h3","Bb7","d4","Re8","Nbd2","Bf8","a4","h6"],"name":"Ruy Lopez Flohr-Zaitsev"},{"moves":["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Be7","Re1","b5","Bb3","d6","c3","O-O","h3","Na5","Bc2","c5","d4","Qc7","Nbd2","cxd4"],"name":"Ruy Lopez Chigorin"},{"moves":["c4","b6","Nc3","Bb7","e4","e6","Nf3","Bb4","Bd3","Ne7","O-O","O-O","Bc2","f5","Qe2","Bxc3","dxc3"],"name":"English1b6"},{"moves":["c4","f5","Nc3","Nf6","g3","g6","Bg2","Bg7","d3","O-O","e4","d6","Nge2","Nc6","O-O","e5","Nd5","Nxd5","cxd5","Ne7"],"name":"English1f5"},{"moves":["c4","c6","Nf3","d5","e3","Nf6","Nc3","e6","b3","Bd6","Bb2","O-O","Be2","e5","cxd5","cxd5","Nb5","Nc6","Nxd6","Qxd6","d4","e4","Ne5","Nd7"],"name":"English1c6"},{"moves":["c4","g6","Nc3","Bg7","g3","e5","Bg2","d6","d3","f5","e3","Nf6","Nge2","O-O","O-O","c6"],"name":"English1g6"},{"moves":["Nf3","Nf6","c4","b6","g3","c5","Bg2","Bb7","O-O","g6","Nc3","Bg7","d4","cxd4","Qxd4","d6","Rd1","Nbd7","Be3","Rc8","Rac1","O-O","Qh4","a6"],"name":"Eng Sym Double Fianchetto"},{"moves":["Nf3","Nf6","c4","e6","g3","b6","Bg2","Bb7","O-O","c5","Nc3","Be7","d4","cxd4","Qxd4","d6","Rd1","a6","b3","Nbd7","e4","Qc7","Ba3","Nc5"],"name":"English Sym Hedgehog"},{"moves":["d4","Nf6","c4","c5","Nf3","cxd4","Nxd4","e5","Nb5","d5","cxd5","Bc5","e3","O-O","N5c3","e4","Be2","Qe7","a3","Rd8","b4","Bd6","Bb2","a5"],"name":"English Sym3d4"},{"moves":["Nf3","Nf6","c4","c5","Nc3","e6","g3","b6","Bg2","Bb7","O-O","Be7","d4","cxd4","Qxd4","d6","Bg5","a6","Bxf6","Bxf6","Qf4","O-O","Rfd1","Be7"],"name":"English Sym Other B3"},{"moves":["Nf3","Nf6","c4","c5","Nc3","Nc6","g3","g6","Bg2","Bg7","O-O","O-O","d4","cxd4","Nxd4","Nxd4","Qxd4","d6","Qd3","a6","Bd2","Rb8","Rac1","Bd7"],"name":"English Sym Four Knights"},{"moves":["c4","c5","Nc3","Nc6","g3","g6","Bg2","Bg7","Nf3","Nf6","O-O","O-O","d4","cxd4","Nxd4","Nxd4","Qxd4","d6","Qd3","a6","Bd2","Rb8","Rac1","Bd7"],"name":"English Sym Main"},{"moves":["Nf3","d5","c4","e6","g3","Nf6","Bg2","Be7","O-O","O-O","b3","c5","Bb2","Nc6","e3","b6","Nc3","Bb7","cxd5","Nxd5","Nxd5","Qxd5","d4"],"name":"English1e6-2Nf3-d5"},{"moves":["c4","e6","Nc3","d5","d4","Nf6","cxd5","exd5","Bg5","c6","e3","Be7","Bd3","Nbd7","Qc2","Nh5","Bxe7","Qxe7","Nge2","g6","O-O-O","Nb6","Kb1","Ng7"],"name":"English1e6-2Nc3-d5"},{"moves":["c4","Nf6","Nc3","e6","e4","d5","e5","d4","exf6","dxc3","bxc3","Qxf6","d4","e5","Nf3","exd4","Bg5","Qe6+","Be2","Be7","cxd4","Bxg5","Nxg5","Qe7"],"name":"English Flohr-Mikenas"},{"moves":["Nf3","Nf6","c4","e6","Nc3","d5","d4","Be7","Bg5","O-O","e3","h6","Bh4","b6","Be2","Bb7","Bxf6","Bxf6","cxd5","exd5","b4","c6","O-O","Qd6"],"name":"English1e 6.Main"},{"moves":["c4","e5","g3","Nf6","Bg2","d5","cxd5","Nxd5","Nc3","Nb6","Nf3","Nc6","O-O","Be7","a3","O-O","b4","Be6","Rb1","f6","d3","a5","b5","Nd4"],"name":"English Sic Rev2g3"},{"moves":["c4","e5","Nc3","Bb4","Nd5","Be7","d4","d6","e4","Nf6","Nxe7","Qxe7","f3","exd4","Qxd4","Nc6","Qc3","O-O","Ne2","Nh5","g4","Qh4+","Kd1","Nf6"],"name":"English Sic Rev Other B2"},{"moves":["c4","e5","Nc3","Nf6","Nf3","Nc6","g3","d5","cxd5","Nxd5","Bg2","Nb6","O-O","Be7","a3","O-O","b4","Be6","Rb1","f6","d3"],"name":"English Sic Rev 4.Knights"},{"moves":["c4","e5","Nc3","Nf6","g3","d5","cxd5","Nxd5","Bg2","Nb6","Nf3","Nc6","O-O","Be7","d3","O-O","Be3","Be6","Rc1","f5","a3"],"name":"English Sic Rev Bremen"},{"moves":["c4","e5","Nc3","Nc6","g3","g6","Bg2","Bg7","e3","d6","Nge2","Be6","Nd5","Qd7","Qa4"],"name":"English Sic Rev Closed"},{"moves":["c4","Nf6","g3","g6","Bg2","Bg7","Nc3","O-O","e4","d6","Nge2","c5","O-O","Nc6","d3","a6","h3","Rb8","a4","Ne8","Be3","Nc7","d4","cxd4"],"name":"English 1.Nf6-2g3"},{"moves":["Nf3","Nf6","c4","g6","g3","Bg7","Bg2","O-O","O-O","d6","d4","Nc6","Nc3","a6","h3","Rb8","Be3","b5","Nd2","Bd7","Rc1","e5","dxe5","Nxe5"],"name":"English 1.Nf6-2Nf3"},{"moves":["c4","Nf6","Nc3","g6","g3","Bg7","Bg2","O-O","Nf3","d6","O-O","e5","d3","Nc6","Rb1","a5","a3","h6","b4","axb4","axb4","Be6","b5","Ne7"],"name":"English 1.Nf6-2Nc3"},{"moves":["Nf3","d5","b3","Nf6","Bb2","e6","e3","Be7","c4","O-O","Nc3","c5","cxd5","exd5","d4","Nc6","Be2"],"name":"Reti2b3"},{"moves":["Nf3","d5","c4","e6","g3","Nf6","Bg2","Be7","O-O","O-O","b3","c5","Bb2","Nc6","e3","b6","Nc3","Bb7","cxd5","Nxd5","Nxd5","Qxd5","d4"],"name":"Reti2c4"},{"moves":["Nf3","d5","g3","Nf6","Bg2","e6","O-O","Be7","d3","O-O","Nbd2","c5","e4","Nc6","Re1","b5","e5","Nd7","Nf1","a5","h4","b4","N1h2","a4"],"name":"Reti KIA"},{"moves":["f4","d5","Nf3","Nf6","e3","g6","b3","Bg7","Bb2","O-O","Be2","c5","O-O","Nc6","Ne5","Qc7","Nxc6","Qxc6","Bf3","Bf5","d3"],"name":"Bird"},{"moves":["b3","e5","Bb2","Nc6","e3","Nf6","Bb5","Bd6","Na3","Na5","Be2","a6","c4","O-O","Nc2","Re8","d3","b5","Nf3","bxc4","dxc4"],"name":"Nimzowitsch-Larsen"},{"moves":["b4","e5","Bb2","Bxb4","Bxe5","Nf6","Nf3","O-O","e3","d5","Be2","c5","O-O","Nc6","Bb2","Re8","d3","Ba5","Nbd2","Bc7","c4","dxc4"],"name":"Sokolsky"},{"moves":["Nc3","d5","e4","d4","Nce2","e5","Ng3","Be6","Nf3","f6","Bb5+","c6","Ba4","Na6","Bb3","Bxb3","axb3","d3","O-O","Nb4","cxd3"],"name":"Dunst"}];
function seedContent() {
  if (CONTENT_SEEDED) return; CONTENT_SEEDED = true;
  const addMove = (posKey, san, kind) => {
    if (!CONTENT.treeAdds[posKey]) CONTENT.treeAdds[posKey] = [];
    if (!CONTENT.treeAdds[posKey].some((x) => x.san === san)) CONTENT.treeAdds[posKey].push({ san });
    const fk = posKey + "|" + san; if (kind && !(fk in CONTENT.forceKind)) CONTENT.forceKind[fk] = kind;
  };
  // 다미아노 디펜스: 1.e4 e5 2.Nf3 f6 3.Nxe5 fxe5 4.Qh5+  (2.Nc3는 3.Nxe5가 불가능하므로 정수인 Nf3로 수록)
  addMove("e4 e5 Nf3", "f6", "mistake");
  addMove("e4 e5 Nf3 f6", "Nxe5", "brilliant");
  addMove("e4 e5 Nf3 f6 Nxe5", "fxe5", "inaccuracy");
  addMove("e4 e5 Nf3 f6 Nxe5 fxe5", "Qh5+", "best");
  if (!("e4 e5 Nf3 f6 Nxe5 fxe5|Qh5+" in CONTENT.mainline)) CONTENT.mainline["e4 e5 Nf3 f6 Nxe5 fxe5|Qh5+"] = true;
  if (!("e4 e5 Nf3 f6 Nxe5|fxe5" in CONTENT.mainline)) CONTENT.mainline["e4 e5 Nf3 f6 Nxe5|fxe5"] = true;
  if (!("e4 e5 Nf3 f6|Nxe5" in CONTENT.mainline)) CONTENT.mainline["e4 e5 Nf3 f6|Nxe5"] = true;
  if (!("e4 e5 Nf3 f6 Nxe5 fxe5|Qh5+" in CONTENT.explains)) CONTENT.explains["e4 e5 Nf3 f6 Nxe5 fxe5|Qh5+"] = t("다미아노 디펜스 응징의 핵심. 4.Qh5+ 더블 어택으로 e5 폰 회수, 흑 킹 노출");
  // 폴란드 오프닝(1.b4)·폰지아니(1.e4 e5 2.Nf3 Nc6 3.c3) 이론 수 지정
  if (!("|b4" in CONTENT.forceKind)) CONTENT.forceKind["|b4"] = "book";
  addMove("e4 e5 Nf3 Nc6", "c3", "book");
  if (!("e4 e5 Nf3 Nc6|c3" in CONTENT.explains)) CONTENT.explains["e4 e5 Nf3 Nc6|c3"] = t("폰지아니 오프닝. d4를 준비하며 중앙을 노리는 고전 정석");
  // 카로칸: 백의 3번째 수를 분기점으로, 3.Nc3를 메인 라인으로
  CONTENT.mainline["e4 c6 d4 d5|Nc3"] = true;
  // 스칸디나비안 디펜스(1.e4 d5) — 스냅샷에서 누락되어 보강
  addMove("e4", "d5", "book");
  addMove("e4 d5", "exd5", "book");
  addMove("e4 d5 exd5", "Qxd5"); addMove("e4 d5 exd5", "Nf6");
  addMove("e4 d5 exd5 Qxd5", "Nc3", "book");
  addMove("e4 d5 exd5 Qxd5 Nc3", "Qa5"); addMove("e4 d5 exd5 Qxd5 Nc3", "Qd6"); addMove("e4 d5 exd5 Qxd5 Nc3", "Qd8");
  CONTENT.mainline["e4 d5|exd5"] = true; CONTENT.mainline["e4 d5 exd5|Qxd5"] = true; CONTENT.mainline["e4 d5 exd5 Qxd5|Nc3"] = true;
  if (!("e4 d5" in CONTENT.explains)) CONTENT.explains["e4 d5"] = t("스칸디나비안 디펜스. 흑이 d5로 중앙을 바로 교환해 빠르게 전개. 백은 2.exd5 뒤 퀸/나이트 회수 라인으로 분기");
  // 외부 마스터 게임 기반 이론 라인(THEORY_BOOK) 반영 — 각 라인을 한 수씩 훑으며
  // addMove로 이론 등록하고, 마지막 수의 도착 위치에만 이름을 붙인다(중간 위치는 이미 다른
  // 라인이 이름을 갖고 있을 수 있어 덮어쓰지 않음).
  for (const entry of THEORY_BOOK) {
    let posKey = "";
    entry.moves.forEach((san, i) => {
      addMove(posKey, san);
      if (i === entry.moves.length - 1 && entry.name) {
        const nk = posKey + "|" + san;
        if (!(nk in CONTENT.names)) CONTENT.names[nk] = entry.name;
      }
      posKey = posKey ? posKey + " " + san : san;
    });
  }
}
// (v0.7.5) 예전 레슨 시드(seedLessons, CONTENT.lessons)는 지웠다 — 새 레슨은 코드에 고정된 커리큘럼(src/lib/lessons/curriculum.js)이다.
seedContent();
export async function loadContent() {
  const defaults = { treeAdds: {}, forceKind: {}, branches: {}, branches18: {}, recommends: {}, explains: {}, names: {}, unbook: {}, mainline: {}, codev: [], puzzleOverrides: {} };
  try {
    if (SB_ON) {
      try { const rows = await sbSelect("app_content?key=eq.global&select=value"); if (rows && rows.length && rows[0].value) { CONTENT = { ...defaults, ...rows[0].value }; delete CONTENT.lessons; delete CONTENT.keywords; CONTENT_SEEDED = false; seedContent(); try { window.localStorage.setItem("occ_content", JSON.stringify(rows[0].value)); } catch { } return; } } catch { }
    }
    let raw = null;
    if (typeof window !== "undefined" && window.storage) { const r = await window.storage.get("occ_content", true); raw = r && r.value; }
    if (!raw) { try { raw = window.localStorage.getItem("occ_content"); } catch { } }
    if (raw) { const d = JSON.parse(raw); CONTENT = { ...defaults, ...d }; delete CONTENT.lessons; delete CONTENT.keywords; CONTENT_SEEDED = false; seedContent(); }
  } catch { }
}
// (v0.5.6 버그 수정 BUG-015) 강제 등급(forceKind)은 개발자가 입력한 표기 그대로("Qh5") 저장되는데, 실제 수 표기에는 체크·메이트 기호가
// 붙을 수 있다("Qh5+") — 예전엔 글자가 완전히 같을 때만 찾아 이론 지정이 조용히 무시됐다. 표기 그대로 → 기호를 뗀 것 → 기호를 붙인
// 것 순으로 찾는다(isUnbooked·nameOverride가 이미 기호를 떼고 비교하는 것과 같은 기준).
export function forceKindFor(key, san) {
  const fk = CONTENT.forceKind, base = key + "|";
  const bare = stripSuffix(san);
  return fk[base + san] || fk[base + bare] || fk[base + bare + "+"] || fk[base + bare + "#"] || null;
}
export function addsFor(key) { return CONTENT.treeAdds[key] || []; }
// (v0.5.6 버그 수정 BUG-015) 개발자가 추가한 수를 후보 목록에 끼워 넣을 때 쓰는 단 하나의 모양 — 예전엔 곳곳에서 { san, dev: true }처럼
// 이론 여부(book) 없이 끼워 넣어, 이론 수로 추가한 수가 도감 블록·카드에서 이론이 아닌 수(계산 중)로 보였다. 이론 여부는 isBookMoveAt
// (unbook → forceKind → 개발자 추가 이론 → 스냅샷)이 정한다. scripts/check-theory-merge.mjs가 다른 모양으로 끼워 넣는 코드를 막는다.
export function devAddEntry(key, a) { return { san: a.san, name: a.name || undefined, book: isBookMoveAt(key, a.san), adopt: null, games: null, dev: true }; }
export function mergeDevAdds(key, list) {
  const out = list ? list.slice() : [];
  const seen = new Set(out.map((m) => stripSuffix(m.san)));
  for (const a of addsFor(key)) { const k = stripSuffix(a.san); if (!seen.has(k)) { out.push(devAddEntry(key, a)); seen.add(k); } }
  return out;
}
/* 개발자 오버라이드: 수 이름 / 키워드 / '이론 수에서 삭제' */
export function nameOverride(key, san) { const v = CONTENT.names[key + "|" + stripSuffix(san)]; return v === undefined ? null : v; }
// (버그 수정) 오프닝 이름을 구하던 lastNamedOpening/firstNamedOpening/openingNameOf(퍼즐 이름 짓기 등에
// 쓰임)는 정적 스냅샷의 원본 ECO 이름(nd.opening.name)만 보고 개발자가 수정한 이름(nameOverride)은
// 전혀 반영하지 않았다 — cascadeRenameOpeningDescendants(위)가 자손 갱신에 쓰는 것과 같은 우선순위
// 규칙(오버라이드 우선, 없으면 원본)을 여기서도 공유해, 오프닝 이름을 고치면 그 즉시(별도 마이그레이션
// 없이) 그 이름을 참조하는 모든 곳(퍼즐 이름 포함)에 실시간으로 반영되게 한다.
export function effectiveOpeningNameAt(path) {
  const nd = snapNode(path);
  if (!nd || !nd.opening || !nd.opening.name) return null;
  const parentKey = path.slice(0, -1).join(" ");
  const lastSan = path[path.length - 1];
  return nameOverride(parentKey, lastSan) ?? nd.opening.name;
}
export function isUnbooked(key, san) { return !!CONTENT.unbook[key + "|" + stripSuffix(san)]; }
// (버그 수정) 어떤 포지션(keyStr: 수순을 공백으로 이은 키)의 특정 수(san)가 '이론'인지 판정한다.
// 예전엔 게임 리뷰(analyzeGame)가 정적 스냅샷 트리(SNAP.tree)만 보고 book을 판정해서, 개발자 모드에서
// 새로 추가한 이론 수(CONTENT.treeAdds의 theory)나 강제 지정(forceKind "book")이 이론으로 잡히지
// 않았다(예: 개발자가 스칸디나비안 3수까지 이론으로 등록해도 리뷰에선 우수/최선으로 나옴). LearnTab의
// 병합 규칙(2310행 등)과 동일하게 맞춘다: unbook이면 제외 → forceKind "book"이거나 개발자 추가
// 이론이면 이론 → 그 외엔 (강제 지정이 없을 때) 스냅샷 트리의 book 플래그를 따른다.
// (v0.5.9 BUG-039) 위 규칙은 "수순 경로"(keyStr)로만 찾아서, 같은 포지션을 다른 수 순서로 만든 대국(수순 전환)에서는 이론 수가
// 비이론으로 떴다 — 예: 1.e4 g6 2.d4는 데이터에 1.d4 g6 2.e4로만 있어 리뷰에서 비이론. 마스터 대국 5,000판(첫 30수)에서 이론 수 2,326개
// (약 6%)가 이렇게 빠졌고 한 번 빠지면 이어지는 수까지 줄줄이 빠졌다. 경로로 못 찾으면 "이 수를 둔 뒤의 포지션이 이론 포지션인가"로
// 다시 본다(chess.com과 같은 포지션 기준). 또 스냅샷이 포지션마다 상위 5수·10수까지만 담아 1...g6(모던)·1.Nf3 d5(레티) 같은 이름 있는
// 오프닝도 비이론이었다 — ECO 오프닝 목록(lichess chess-openings, CC0)이 지나는 포지션도 이론으로 본다(src/lib/ecoBook.js).
// 개발자가 이 경로에서 명시적으로 뺀 수(unbook·이론 아닌 강제 등급)는 그대로 빠지고, 어느
// 경로에서든 명시적으로 뺀 포지션은 다른 경로의 이론으로도 되살리지 않는다. scripts/check-book-transposition.mjs가 검사한다.
function isBookMoveAtPath(keyStr, san) {
  if (isUnbooked(keyStr, san)) return false;
  const forced = forceKindFor(keyStr, san);
  if (forced === "book") return true;
  if (addsFor(keyStr).some((a) => stripSuffix(a.san) === stripSuffix(san) && a.theory)) return true;
  if (forced != null) return false;
  const node = SNAP.tree[keyStr];
  const snapMv = node && node.moves ? node.moves.find((x) => stripSuffix(x.san) === stripSuffix(san)) : null;
  return !!(snapMv && snapMv.book);
}
// 수순 경로 + 수 → 둔 뒤 포지션 키(기물 배치·차례·캐슬링 권리). 앙파상 칸은 뺀다 — sansToFen은 잡을 폰이 없어도 두 칸 전진마다
// 앙파상 칸을 적어, 1.e4 g6 2.d4(d3)와 1.d4 g6 2.e4(e3)가 다른 포지션으로 보였다.
const _bookPosAfterCache = new Map();
function bookPosAfter(keyStr, san) {
  const ck = keyStr + "|" + stripSuffix(san);
  if (_bookPosAfterCache.has(ck)) return _bookPosAfterCache.get(ck);
  let pos = null;
  try {
    const prev = keyStr ? keyStr.split(" ") : [];
    const board = boardFromSans(prev);
    const color = prev.length % 2 === 0 ? "w" : "b";
    if (sanSrc(board, san, color)) pos = bookPositionKey(sansToFen([...prev, san]));
  } catch { pos = null; }
  if (_bookPosAfterCache.size > 50000) _bookPosAfterCache.clear();
  _bookPosAfterCache.set(ck, pos);
  return pos;
}
// 이론 포지션 색인 — 스냅샷·개발자 추가·강제 등급·unbook의 모든 (경로, 수)를 둔 뒤 포지션으로 모은다. CONTENT가 바뀌면(불러오기·개발자
// 편집 bumpContent) invalidateBookIndex로 다시 만든다.
let _bookPosIndex = null, _bookIndexVer = 0;
export function invalidateBookIndex() { _bookIndexVer++; }
function bookPosIndex() {
  if (_bookPosIndex && _bookPosIndex.content === CONTENT && _bookPosIndex.ver === _bookIndexVer) return _bookPosIndex;
  const pairs = new Map();
  const addPair = (k, san) => { if (k != null && san) pairs.set(k + "|" + stripSuffix(san), [k, san]); };
  for (const [k, node] of Object.entries(SNAP.tree)) for (const m of (node && node.moves) || []) if (m.book) addPair(k, m.san);
  for (const [k, list] of Object.entries(CONTENT.treeAdds || {})) for (const a of list || []) addPair(k, a.san);
  for (const fk of [...Object.keys(CONTENT.forceKind || {}), ...Object.keys(CONTENT.unbook || {})]) { const i = fk.lastIndexOf("|"); if (i >= 0) addPair(fk.slice(0, i), fk.slice(i + 1)); }
  const book = new Set(), no = new Set();
  for (const [k, san] of pairs.values()) {
    const pos = bookPosAfter(k, san);
    if (!pos) continue;
    if (isBookMoveAtPath(k, san)) book.add(pos);
    else { const f = forceKindFor(k, san); if (isUnbooked(k, san) || (f != null && f !== "book")) no.add(pos); }
  }
  _bookPosIndex = { content: CONTENT, ver: _bookIndexVer, book, no };
  return _bookPosIndex;
}
export function isBookMoveAt(keyStr, san) {
  if (keyStr == null) return false;
  if (isBookMoveAtPath(keyStr, san)) return true;
  // 이 경로에서 개발자가 명시적으로 뺀 수는 포지션 기준으로도 되살리지 않는다
  if (isUnbooked(keyStr, san)) return false;
  const forced = forceKindFor(keyStr, san);
  if (forced != null && forced !== "book") return false;
  const pos = bookPosAfter(keyStr, san);
  if (!pos) return false;
  const idx = bookPosIndex();
  if (idx.no.has(pos)) return false;
  // 앱 이론 데이터(스냅샷·개발자 추가)의 포지션이거나, 이름 있는 오프닝(ECO) 수순이 지나는 포지션이면 이론(src/lib/ecoBook.js)
  return idx.book.has(pos) || isEcoBookPosition(pos);
}
/* ============================================================ chess.com 프로필 빅데이터 ============================================================ */
export async function fetchChesscomProfile(username) {
  const u = username.toLowerCase().trim();
  const pr = await fetch("https://api.chess.com/pub/player/" + u);
  if (!pr.ok) throw new Error("no-player");
  const p = await pr.json();
  let rapid = null, blitz = null, bullet = null, games = 0;
  try {
    const sr = await fetch("https://api.chess.com/pub/player/" + u + "/stats");
    if (sr.ok) {
      const s = await sr.json();
      const rec = (x) => x && x.record ? (x.record.win || 0) + (x.record.loss || 0) + (x.record.draw || 0) : 0;
      rapid = s.chess_rapid && s.chess_rapid.last ? s.chess_rapid.last.rating : null;
      blitz = s.chess_blitz && s.chess_blitz.last ? s.chess_blitz.last.rating : null;
      bullet = s.chess_bullet && s.chess_bullet.last ? s.chess_bullet.last.rating : null;
      games = rec(s.chess_rapid) + rec(s.chess_blitz) + rec(s.chess_bullet);
    }
  } catch (_) { }
  // (신규 기능) 사용자 요청 — chess.com 최근 접속 시간 표시. chess.com 공개 API가 player 응답에
  // last_online(초 단위 유닉스 타임스탬프)을 그대로 제공한다.
  return { username: chesscomDisplayUsername(p, u), avatar: p.avatar || null, name: p.name || null, country: p.country ? p.country.split("/").pop() : null, rapid, blitz, bullet, games, lastOnline: p.last_online ? p.last_online * 1000 : null };
}
// (v0.5.6) chess.com API 대국 한 판 → 앱 내부 대국 객체. useChessCom의 월별 전체 받기와 실시간 폴링(새로 끝난
// 대국 감지, 대국 요약 알림용)이 같은 변환을 쓰도록 한곳에 둔다. PGN이 없으면 null.
function ccGameFromApi(g, u, url) {
  if (!g.pgn) return null;
  const userIsWhite = g.white && g.white.username && g.white.username.toLowerCase() === u;
  const side = userIsWhite ? g.white : g.black;
  const res2 = side && side.result;
  const result = res2 === "win" ? "win" : (["checkmated", "resigned", "timeout", "lose", "abandoned"].includes(res2) ? "loss" : "draw");
  // (19차 기능6) ECO URL(g.eco)에서 오프닝 이름 슬러그를 뽑아 저장 — 칭호 조건의 오프닝별 플레이 횟수 집계에 사용.
  // (버그 보충) 레이팅 증감치·정확도 표기를 위해 이 대국에서의 내 레이팅(side.rating),
  // 타임클래스(레이팅 풀이 종류별로 나뉘므로 증감 계산 시 같은 클래스끼리만 비교해야 함),
  // chess.com이 게임 리뷰로 계산해 둔 정확도(g.accuracies, 있는 경우만)를 함께 저장한다.
  const acc = g.accuracies ? (userIsWhite ? g.accuracies.white : g.accuracies.black) : null;
  // (v0.2.0 기능) 백·흑 각각의 실제 플레이어(닉네임)와 그 대국 당시 레이팅 — chess.com
  // 원본 API 응답(g.white/g.black)엔 원래 양쪽 다 있었는데, 예전엔 내 쪽(side)만 남기고
  // 상대 쪽은 이 루프를 벗어나며 그대로 버려졌다. 프로필의 대국 기록과 /review 양쪽에서
  // 상대 이름·레이팅까지 보여주려면 이 시점에 양쪽을 그대로 저장해 둬야 한다.
  // (사용자 요청) chess.com이 ECO URL에서 붙인 자체 오프닝 이름(ecoOpeningName)은 우리
  // 오프닝 트리(openingNameOf — 가장 많이 둔 오프닝·오프닝별 승률·일일 퀘스트·칭호
  // 집계가 모두 쓰는 기준, 위 ccFamilyCounts와 같은 이유)와 세분화 깊이·표기가 달라 같은
  // 대국이 리뷰 화면(오프닝 배너)에서만 다른 이름으로 보였다 — 저장 시점부터 openingNameOf로
  // 통일해, 이후 이 opening 필드를 쓰는 모든 화면(리뷰 오프닝 배너 등)이 같은 이름을 쓰게 한다.
  const ccMoves = parsePgnSans(g.pgn);
  return { moves: ccMoves, color: userIsWhite ? "w" : "b", result, endTime: g.end_time || null, opening: openingNameOf(ccMoves), rating: (side && side.rating != null) ? side.rating : null, timeClass: g.time_class || null, timeControl: g.time_control || null, rules: g.rules || "chess", accuracy: acc != null ? acc : null,
    white: { username: (g.white && g.white.username) || null, rating: (g.white && g.white.rating != null) ? g.white.rating : null },
    black: { username: (g.black && g.black.username) || null, rating: (g.black && g.black.rating != null) ? g.black.rating : null },
    id: extractChesscomGameId(g.url), // (v0.3.4 기능) 게임 리뷰 고유 URL의 chess.com 식별자
    __month: url };
} // App의 내 계정 인스턴스만 실시간 폴링(프로필 모달의 남의 계정은 한 번만 받는다)
export function useChessCom(username, opts) {
  const [state, setState] = useState({ status: "idle", games: [], stillFetching: false });
  useEffect(() => {
    if (!username) { setState({ status: "idle", games: [], stillFetching: false }); return; }
    let cancelled = false;
    const u = username.toLowerCase().trim();
    // (v0.2.6 성능) 예전엔 이 훅이 마운트될 때마다(새로고침·다른 탭 갔다 오기 등) 계정 개설 이후
    // 전체 기간의 모든 달을 처음부터 다시 받았다 — 대국이 아주 많은 계정은 그 자체로도 오래 걸렸고,
    // 더 심각하게는 "끝까지 받기 전에 사용자가 다른 곳으로 이동"하는 일이 흔해(오래 기다리다 지쳐서)
    // 매번 처음부터 다시 시작하다 또 중단되길 반복했다 — 오래된 달(그 안에 몰려 있는 특정 시간
    // 규정 대국들)을 영영 못 받아, 그 시간 규정 데이터가 계속 안 보이는 게 근본 원인이었다(대국이
    // 매우 많은 계정에서 특정 시간 규정 데이터가 아예 안 보이는 문제).
    // localStorage에 계정별로 대국 목록 + 이미 다 받은 달 목록을 캐싱해 두고, 캐시가 있으면
    // 네트워크 요청 전에 즉시 그 내용을 그대로 보여준다("로그인할 때만 다시 로드"하는 효과) — 그
    // 뒤 백그라운드로는 한 번도 못 받은 달과, 마지막으로 받았던 달(그 사이 실시간으로 새로 끝난
    // 대국이 쌓였을 수 있음)만 다시 받아 병합한다. 달 하나를 처리할 때마다 즉시 캐시에 저장해 두므로,
    // 계정이 너무 커서 끝까지 못 받고 화면을 벗어나도 다음 방문에서 그만큼은 이어받아 결국 전체가
    // 채워진다.
    const cached = loadChesscomCache(u);
    let games = cached ? cached.games.slice() : [];
    const fetchedSet = new Set(cached ? cached.fetchedMonths : []);
    setState(games.length ? { status: "ready", games, stillFetching: true } : { status: "loading", games: [], stillFetching: true });
    (async () => {
      try {
        const arc = await fetch("https://api.chess.com/pub/player/" + u + "/games/archives");
        if (!arc.ok) throw new Error("archives " + arc.status);
        const aj = await arc.json();
        // (19차 기능6) 칭호 조건에 오프닝별 chess.com 플레이 횟수를 반영하기 위해
        // 최근 12개월이 아니라 계정 개설 이후 전체 기간의 모든 아카이브를 불러온다.
        const allMonths = (aj.archives || []);
        // 마지막으로 받았던 달은 그때는 "이번 달"처럼 아직 진행 중이었을 수 있어 그 사이 새로 끝난
        // 실시간 대국이 쌓였을 수 있다 — 그 달만 다시 받고, 그보다 이전 달들(이미 완결된 달)은
        // 다시 받지 않는다. 캐시에 아예 없던(새로 생긴) 달은 당연히 전부 받는다.
        const latestMonth = allMonths.length ? allMonths[allMonths.length - 1] : null;
        const monthsToFetch = allMonths.filter((m) => !fetchedSet.has(m) || m === latestMonth);
        // (버그 수정) chess.com의 archives 목록은 오래된 달부터 최신 달 순으로 온다 — 그대로 불러오면
        // 대국이 많은 계정에서 "최근 대국"이 표시되기까지 전체 기간을 다 불러올 때까지 기다려야 했다.
        // 최신 달부터 거꾸로 불러오고, 달 하나를 불러올 때마다 즉시 화면에 반영(status:"ready")해
        // 나머지 과거 달은 백그라운드에서 이어서 불러오는 동안에도 최근 대국부터 바로 보이게 한다.
        const ordered = monthsToFetch.slice().reverse();
        // (버그 수정) 한 달씩 순서대로 기다리며 받다 보니, 대국이 아주 많아(수백 달 분량) 달 개수가
        // 많은 계정은 최근 몇 달치를 받는 데도 초 단위로 시간이 걸렸다 — 그 사이엔 특정 시간 규정
        // (예: 최근엔 안 둔 불릿)이 실제로는 더 최근 달에 있는데도 아직 그 달까지 못 받아 그래프에
        // "대국이 없다"고 잘못 보이는 것처럼 느껴졌다. 최신 달부터 여러 달을 동시에(배치) 요청해
        // 같은 시간에 훨씬 더 많은 달을 받아 오도록 병렬화했다 — 기본 필터 기간(6개월~1년)이 대개
        // 한 배치 안에 다 들어가, 처음 열자마자 최근 데이터가 거의 곧바로 채워진다.
        const BATCH_SIZE = 10;
        for (let i = 0; i < ordered.length; i += BATCH_SIZE) {
          if (cancelled) return;
          const batch = ordered.slice(i, i + BATCH_SIZE);
          const results = await Promise.all(batch.map(async (url) => {
            try {
              const r = await fetch(url); if (!r.ok) return null;
              const j = await r.json();
              return { url, list: j.games || [] };
            } catch { return null; }
          }));
          if (cancelled) return;
          for (const res of results) {
            if (!res) continue; // 실패한 달은 fetchedSet에 넣지 않아 다음 방문 때 다시 시도된다.
            const { url, list } = res;
            games = games.filter((g) => g.__month !== url); // 이 달을 다시 받는 것이므로 이전 몫을 들어냄
            for (const g of list) {
              const cg = ccGameFromApi(g, u, url);
              if (cg) games.push(cg);
            }
            fetchedSet.add(url);
          }
          if (!cancelled) {
            setState({ status: "ready", games: [...games], stillFetching: true });
            saveChesscomCache(u, { games, fetchedMonths: Array.from(fetchedSet) });
          }
        }
        if (!cancelled) {
          setState({ status: "ready", games, stillFetching: false });
          saveChesscomCache(u, { games, fetchedMonths: Array.from(fetchedSet) });
        }
      } catch (e) { if (!cancelled) { if (!games.length) setState({ status: "error", games: [], stillFetching: false }); else setState({ status: "ready", games, stillFetching: false }); } }
    })();
    return () => { cancelled = true; };
  }, [username]);
  // (v0.5.6 기능, 사용자 요청) 실시간 감지 — 위 효과는 계정이 바뀔 때(=접속할 때)만 돌아, OpenChess를 켜 둔 채
  // chess.com에서 둔 대국은 새로고침 전까지 들어오지 않았다. opts.live면 화면이 보이는 동안 1분마다(그리고 탭으로
  // 돌아올 때) 이번 달 아카이브 하나만 다시 받아, 새로 끝난 대국이 있을 때만 목록에 더한다(대국 요약 알림이 이걸 본다).
  const live = !!(opts && opts.live);
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    if (!username || !live) return;
    const u = username.toLowerCase().trim();
    let stop = false, busy = false;
    const poll = async () => {
      if (stop || busy || document.visibilityState !== "visible") return;
      const cur = stateRef.current;
      if (cur.status !== "ready" || cur.stillFetching) return; // 첫 받기가 끝난 뒤에만
      busy = true;
      try {
        const d = new Date();
        const url = "https://api.chess.com/pub/player/" + u + "/games/" + d.getUTCFullYear() + "/" + String(d.getUTCMonth() + 1).padStart(2, "0");
        const r = await fetch(url);
        if (!r.ok || stop) return;
        const j = await r.json();
        if (stop) return;
        const now = stateRef.current;
        if (now.status !== "ready" || now.stillFetching) return;
        const have = new Set(now.games.map(ccGameKey));
        const add = (j.games || []).map((g) => ccGameFromApi(g, u, url)).filter((g) => g && !have.has(ccGameKey(g)));
        if (!add.length) return;
        const games = [...now.games, ...add];
        setState({ ...now, games });
        const cache = loadChesscomCache(u);
        saveChesscomCache(u, { games, fetchedMonths: cache ? cache.fetchedMonths : [] });
      } catch { } finally { busy = false; }
    };
    const iv = setInterval(poll, 60000);
    const onVis = () => { if (document.visibilityState === "visible") poll(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearInterval(iv); document.removeEventListener("visibilitychange", onVis); };
  }, [username, live]);
  const analyze = useCallback((pathSans, opts) => {
    // (20차) 기보에 +/#가 보존되므로, 출처(체스닷컴 PGN vs 분석 탭 buildSan)에 따른 접미사 차이에 흔들리지 않게 기호를 떼고 비교.
    // (v0.2.2 UI#6#5) opts.excludeBullet — 집중 분석 모드의 오프닝 실수 분석에서는 불릿 대국을 제외한다
    // (초단기 대국의 오프닝 실수는 진짜 실수라기보다 시간 압박에서 비롯된 경우가 많아 학습 신호가 약함).
    const gs = state.games.filter((g) => (!(opts && opts.excludeBullet) || g.timeClass !== "bullet") && g.moves.length >= pathSans.length && pathSans.every((s, i) => stripSuffix(g.moves[i]) === stripSuffix(s)));
    if (!gs.length) return null;
    let w = 0, d = 0, l = 0; const next = {}, nextRes = {};
    for (const g of gs) {
      if (g.result === "win") w++; else if (g.result === "loss") l++; else d++;
      const nx = g.moves[pathSans.length];
      if (nx) { next[nx] = (next[nx] || 0) + 1; if (!nextRes[nx]) nextRes[nx] = { w: 0, d: 0, l: 0 }; if (g.result === "win") nextRes[nx].w++; else if (g.result === "loss") nextRes[nx].l++; else nextRes[nx].d++; }
    }
    const top = Object.entries(next).map(([s, n]) => ({ san: s, n, w: nextRes[s].w, d: nextRes[s].d, l: nextRes[s].l, wr: Math.round(100 * nextRes[s].w / n) })).sort((a, b) => b.n - a.n).slice(0, 3);
    // 오프닝 실수 분석용: 이 수순 이후의 실제 진행 라인(최대 15수)을 빈도순으로
    const lines = {};
    for (const g of gs) { const seq = g.moves.slice(pathSans.length, 15); if (!seq.length) continue; const k = seq.join(" "); if (!lines[k]) lines[k] = { seq, count: 0, color: g.color }; lines[k].count++; }
    const topLines = Object.values(lines).sort((a, b) => b.count - a.count).slice(0, 5);
    return { total: gs.length, w, d, l, winRate: Math.round(100 * w / gs.length), top, lines: topLines };
  }, [state.games]);
  // (v0.0.6 성능) 도감 오프닝 트리는 잠금 여부를 매기려고 노드마다(최대 4000개) analyze()를 불러
  // 왔는데, analyze는 매번 전체 대국(state.games)을 처음부터 훑는다 — 대국이 몇 천 판인 계정은
  // 트리 한 번 그릴 때마다 "노드 수 × 대국 수" 규모의 연산이 걸려 그게 바로 "체스닷컴 대국이 많으면
  // 렉 걸리는" 원인이었다. 대국이 바뀔 때 한 번만, 모든 대국의 모든 수순 접두어(prefix)를 문자열
  // Set에 담아 두면, 그 뒤로는 노드마다 O(1) 조회 한 번으로 "이 수순이 실제로 둔 적 있는가"를 알 수 있다.
  // (신규 기능, 사용자 요청) "내 승률" 오버레이용 prefixStats(접두어별 승/무/패)도 같은 이유로 필요한데,
  // (코드 리뷰 지적) 처음엔 이 목적으로 game.moves 전체를 한 번 더 도는 별도 useMemo를 뒀다 —
  // prefixSet과 완전히 같은 순회를 두 번(대국 전체의 모든 반수 × 2) 하는 중복이라, 한 루프에서
  // 둘 다 채우도록 합쳤다.
  const { prefixSet, prefixStats } = useMemo(() => {
    const set = new Set(), map = new Map();
    for (const g of state.games) {
      let key = "";
      for (let i = 0; i < g.moves.length; i++) {
        const s = stripSuffix(g.moves[i]);
        key = i === 0 ? s : key + " " + s;
        set.add(key);
        let st = map.get(key);
        if (!st) { st = { n: 0, w: 0, d: 0, l: 0 }; map.set(key, st); }
        st.n++;
        if (g.result === "win") st.w++; else if (g.result === "loss") st.l++; else st.d++;
      }
    }
    return { prefixSet: set, prefixStats: map };
  }, [state.games]);
  // (v0.0.6 성능) 예전엔 매 렌더 { ...state, analyze }로 새 객체를 만들어 반환해, 이 훅을 쓰는 상위
  // 컴포넌트가 다른 이유로 리렌더될 때마다(도감 트리와 무관해도) chesscom 참조 자체가 바뀌었다 —
  // 이 참조가 OpeningSchematic의 items useMemo 의존성에 들어 있어, chesscom이 바뀐 게 없어도 매번
  // 수천 개 노드를 처음부터 다시 계산하게 만드는 또 다른 렉의 원인이었다. state/analyze/prefixSet이
  // 실제로 바뀔 때만 새 참조가 나오도록 고정한다.
  return useMemo(() => ({ ...state, analyze, prefixSet, prefixStats }), [state, analyze, prefixSet, prefixStats]);
}
// ============================================================ (v0.5.9 BUG-038) 희생의 엔진 확인 ============================================================
// isSacrifice(정적 판정)가 참인 탁월 후보만 엔진으로 한 번 더 확인한다 — 둔 뒤 엔진 수순에서 실제로 기물을 내주는가(pvLosesMaterial),
// 아니면 받으면 상대가 1점 이상 손해라 못 받는 "독이 든" 희생인가(sacrificeCaptureUci로 따 간 포지션을 평가). 원리는 moveQuality.js 참고.
// 결과는 "포지션 FEN|수" 단위로 캐시해 게임 리뷰·분석 탭·집중 학습·퍼즐이 같은 수에 항상 같은 답을 낸다.
// evaluate(fen) → { cp|mate, pv } — 호출부가 가진 엔진(리뷰 풀·분석 풀·공용 엔진)을 넘긴다. 없으면 App 루트가 등록한 공용 엔진을 쓴다.
const sacConfirmCache = new Map();          // key → true | false(확정) | Promise(확인 중)
export const sacConfirmListeners = new Set();      // 확인이 끝날 때마다 알림(동기 채점 화면이 다시 그리도록)
let sacConfirmDefaultEval = null;
export function setSacConfirmEvaluator(fn) { sacConfirmDefaultEval = fn; }
function sacConfirmKey(fenRoot, prevSans, san) { return fenOfRoot(fenRoot, prevSans) + "|" + stripSuffix(san); }
export function sacVerdict(fenRoot, prevSans, san) { const v = sacConfirmCache.get(sacConfirmKey(fenRoot, prevSans, san)); return typeof v === "boolean" ? v : undefined; }
function confirmSacrifice({ fenRoot, prevSans, san, color, evaluate }) {
  const key = sacConfirmKey(fenRoot, prevSans, san);
  const hit = sacConfirmCache.get(key);
  if (hit !== undefined) return typeof hit === "boolean" ? Promise.resolve(hit) : hit;
  const ev = evaluate || sacConfirmDefaultEval;
  if (!ev) return Promise.resolve(undefined);
  const p = (async () => {
    const board = boardOfRoot(fenRoot, prevSans);
    const enemy = color === "w" ? "b" : "w";
    const after = applySan(board, san, color);
    const a = await ev(fenOfRoot(fenRoot, [...prevSans, san]));
    if (!a || (a.cp == null && a.mate == null)) return undefined;
    if (a.pv && pvLosesMaterial(board, after, a.pv, color)) return true;             // ① 실제로 내준다
    const capUci = sacrificeCaptureUci(board, san, color);
    const capSan = capUci ? uciToSan(after, capUci, enemy) : null;
    if (!capSan) return false;
    const c = await ev(fenOfRoot(fenRoot, [...prevSans, san, capSan]));              // ② 따 간 포지션(다시 둔 쪽 차례)
    if (!c || (c.cp == null && c.mate == null)) return undefined;
    const afterCap = applySan(after, capSan, enemy);
    // ② 독이 든 희생인가(순수 함수 — moveQuality.js). (v0.7.5 BUG-160) 되찾는 첫 수가 체크(강제 전술)인지도 넘긴다.
    const firstIsCheck = () => { try { return !!(c.pv && c.pv[0] && /\+|#/.test(uciToSan(afterCap, c.pv[0], color) || "")); } catch { return false; } };
    return sacPoisonVerdict(a, c, () => !!(c.pv && pvRegainsMaterial(board, afterCap, c.pv, color)), firstIsCheck);
  })().catch(() => undefined).then((v) => {
    if (typeof v === "boolean") { sacConfirmCache.set(key, v); sacConfirmListeners.forEach((f) => { try { f(); } catch { } }); }
    else sacConfirmCache.delete(key);   // 엔진이 답하지 못함 — 다음에 다시 시도
    return v;
  });
  sacConfirmCache.set(key, p);
  return p;
}
// 동기 채점(분석 탭 후보 블록·FEN 모드·도감)용 isSac — 정적 판정이 참이면 캐시된 엔진 확인 결과를 쓰고, 아직 없으면 확인을 요청한 뒤
// 일단 탁월이 아닌 것으로 둔다(확인이 끝나면 useSacConfirmTick이 화면을 다시 그린다).
export function sacCheckSync(fenRoot, prevSans, san, color, board) {
  return () => {
    if (!isSacrifice(board || boardOfRoot(fenRoot, prevSans), san, color)) return false;
    const v = sacVerdict(fenRoot, prevSans, san);
    if (v === undefined) confirmSacrifice({ fenRoot, prevSans, san, color });
    return v === true;
  };
}
export function useSacConfirmTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((t) => t + 1); sacConfirmListeners.add(f); return () => { sacConfirmListeners.delete(f); }; }, []);
  return tick;
}
// 비동기 채점용 — 정적 판정으로 매긴 등급이 희생 때문에 탁월이 됐을 때만 엔진 확인을 기다리고, 가짜 희생이면 희생 없이 다시 매긴다.
// 엔진이 답하지 못하면(드묾) 정적 판정을 그대로 둔다. args는 gradeMoveKind 인자(isSac 제외), sac는 confirmSacrifice 인자.
export async function gradeMoveKindConfirmed(args, sac) {
  // (v0.8.1, 사용자 요청) 3회 동형 반복으로 비기는 수인지 — 호출부가 따로 넘기지 않았으면 지나온 수순으로 직접 판정한다(대국 실시간 채점·리뷰 자유 탐색·퍼즐 등)
  if (args.repDraw === undefined) args = { ...args, repDraw: isRepetitionDraw(sac.prevSans || [], sac.san, sac.fenRoot) };
  const board = boardOfRoot(sac.fenRoot, sac.prevSans);
  const withSac = gradeMoveKind({ ...args, isSac: () => isSacrifice(board, sac.san, sac.color) });
  if (withSac !== "brilliant") return withSac;
  const noSac = gradeMoveKind({ ...args, isSac: () => false });
  if (noSac === "brilliant") return withSac;   // 언더프로모션 — 희생과 무관하게 탁월
  const v = await confirmSacrifice(sac);
  return v === false ? noSac : withSac;
}
// 대안 없는 단순 되잡기(recaptureFact.onlyCandidate)인지 — gradeMoveKind가 유일한 수 후보일 때만 부르도록 함수로 넘긴다.
export function singleRecaptureCheck(prevSans, san, color, fenRoot) {
  return () => { const rc = recaptureFact(prevSans, san, color, fenRoot); return !!(rc && rc.onlyCandidate); };
}
// 앱 전역 엔진(useEngine) — 보드 컴포넌트 깊숙한 곳(미니게임)에서도 수 등급을 매길 수 있게 컨텍스트로 내려 준다.
export const EngineContext = createContext(null);
// 엔진 호출 워치독 — 워커가 멈춰도 분석이 영영 정지하지 않도록 일정 시간 후 null로 진행.
function withTimeout(p, ms) { return Promise.race([Promise.resolve(p), new Promise((res) => setTimeout(() => res(null), ms))]); }
const cpOfLine = (l) => l ? (l.mate != null ? (l.mate > 0 ? 100000 : -100000) : (l.cp != null ? l.cp : 0)) : 0;
// 독립 보조 워커 — useEngine(메인 엔진, React 상태 보유)과 달리 상태 없이 여러 개를 동시에 띄울 수
// 있다. 원래는 analyzeGame(게임 리뷰) 전용으로 evaluateMulti만 지원했는데, 분석 탭의 실시간 후보 수
// 평가(useMergedMoves)도 같은 방식의 병렬 풀이 필요해져 useEngine과 동일한 프로토콜(단일 PV
// evaluate + onProgress, MultiPV evaluateMulti)을 둘 다 지원하도록 넓혔다.
export function bootAnalysisWorker(urls, bootTimeoutMs = 4000) {
  return new Promise((resolve) => {
    let idx = 0, booted = false, worker = null, handle = null;
    const queue = []; let running = false, swallowBest = 0;
    // (버그 수정) analyzeGame(게임 리뷰)는 배치 하나가 끝나면 풀을 바로 버려서, 작업 하나가 응답 없이
    // 멈춰도(엔진 hiccup 등) 그 배치만 늦어질 뿐이었다 — 분석 탭 실시간 평가(useMergedMoves)는 같은
    // 풀을 세션 내내 재사용하므로, 워치독 없이는 한 번 멈춘 워커가 세션 끝까지 그 자리만큼 풀을 영구히
    // 줄여버린다. useEngine의 워치독(548-557행)과 동일한 방식 — 제한 시간 안에 bestmove가 없으면
    // 부분 결과로 마무리하고 'stop'을 보내며, 그래도 응답이 없으면 큐를 강제로 흘려보낸다.
    const settle = (job, val) => { if (job.settled) return; job.settled = true; clearTimeout(job.watch); clearTimeout(job.hardWatch); clearTimeout(job.softTimer); job.resolve(val); };
    // (v0.2.4 성능) useEngine의 supersede와 동일한 패턴 — 같은 slot의 새 요청이 오면 이전 요청을
    // 큐에서 즉시 치운다(실행 중이면 "stop"으로 중단). 풀에서 특정 자리(pool[0] 등)를 매번 같은
    // 용도로 재사용하는 호출부(리뷰 엔진 라인 패널 등)가 빠른 수 넘김에도 밀리지 않게 해 준다.
    function supersede(slot) {
      if (slot == null) return;
      const i = queue.findIndex((j) => j.slot === slot);
      if (i < 0) return;
      const job = queue[i];
      if (i === 0 && running) {
        settle(job, job.multi ? [] : null);
        try { worker && worker.postMessage("stop"); } catch (_) { }
        // (v0.2.7 버그 수정) useEngine.supersede(위 782행 부근, v0.2.6에서 이미 고침)와 똑같은 원인이
        // 여기 남아 있었다 — "stop"을 보내자마자 큐에서 바로 빼고 running을 되돌리면, 곧이어 pump()가
        // 다음 요청의 "position"/"go"를 같은 워커에 즉시 보낸다. 그런데 방금 멈추라고 한 이전 탐색의
        // bestmove는 아직 도착 전이라, 그 사이 뒤늦게 오는 이전 탐색의 info 줄들이 handleLine에서
        // "지금 큐 맨 앞"(=새로 들어온 다음 요청)의 lines 버퍼에 그대로 섞여 들어갔다 — 전혀 다른
        // 포지션의 PV가 새 MultiPV 줄에 합쳐져 pvUciToSans가 그 지점에서 실패하며 끊기고, 엔진 라인이
        // 끝까지 다 써지지 않고 중간에 멈춘 것처럼 보이는 원인이었다(/review에서 빠르게 수를 넘길 때
        // 특히 잘 재현됨 — getAnalysisPool을 쓰는 review-lines 슬롯이 이 supersede를 탄다). 이 자리를
        // 곧장 비우지 않고 큐에 그대로 남겨 두면(호출자는 위 settle로 이미 즉시 진행), 진짜 bestmove가
        // 와야 아래 handleLine의 bestmove 분기가 자연스럽게 shift·pump한다(그 분기의 settle은 이미
        // 처리된 job에는 no-op이라 안전) — 그 전까지 도착하는 뒤늦은 info 줄은 여전히 이미 settle된
        // 이 자리로만 흘러가 다음 요청과 섞이지 않는다. swallowBest는 여기서 건드리지 않는다 — 이
        // 자리는 shift되지 않은 채 남아 있어 실제 bestmove가 정상적인 bestmove 분기로 자연스럽게
        // 소비되므로(useEngine의 동일 수정과 같은 이유), swallowBest++까지 하면 그 실제 bestmove가
        // 도리어 무시되며 큐가 running=true인 채로 영영 멈추는 새로운 버그가 생긴다.
      } else {
        settle(job, job.multi ? [] : null);
        queue.splice(i, 1);
      }
    }
    function pump() {
      if (running || !queue.length) return; running = true;
      const job = queue[0];
      job.cmds.forEach((c) => worker.postMessage(c));
      // (버그 수정) MultiPV 요청(job.multi)은 이제 "go" 명령에 movetime을 직접 넣지 않는다(아래
      // evaluateMulti 참고) — 대신 여기서 요청한 순위(multipvTarget) 전부가 적어도 한 번씩 보고될
      // 때까지 기다렸다가 "stop"을 보낸다. 느린 기기(특히 모바일)에서는 낮은 순위(3순위 등) 줄이
      // 원래의 movetime 안에 단 한 번도 보고되지 못한 채 엔진이 스스로 멈춰버려, 그 줄이 짧게
      // 잘리는 게 아니라 통째로 빠진(job.lines에 그 키 자체가 없는) 채 확정되곤 했다 — 화면에는
      // "엔진 라인이 3개가 아니라 2개만 뜨고 다시 늘어나지 않는" 것처럼 보였다. movetime을 다 채운
      // 시점에도 아직 모자란 순위가 있으면 150ms 간격으로 재확인하며 계속 기다리고, 다 나오는 즉시
      // stop을 보낸다 — 이미 다 나온 흔한 경우(빠른 기기)는 movetime 시점에 바로 멈추므로 체감
      // 속도에 변화가 없다. 혹시 정말 오래 걸리는 극단적인 경우에도 아래 워치독(mt+4000)이 그대로
      // 최종 안전망 역할을 한다.
      if (job.multi && job.mt) {
        const trySoftStop = () => {
          if (queue[0] !== job || job.settled) return;
          if (Object.keys(job.lines).length >= job.multipvTarget) { try { worker.postMessage("stop"); } catch (_) { } }
          else job.softTimer = setTimeout(trySoftStop, 150);
        };
        job.softTimer = setTimeout(trySoftStop, job.mt);
      }
      job.watch = setTimeout(() => {
        if (queue[0] !== job || job.settled) return;
        settle(job, job.multi ? Object.keys(job.lines).sort((a, b) => a - b).map((k) => job.lines[k]) : job.last);
        try { worker.postMessage("stop"); } catch (_) { }
        job.hardWatch = setTimeout(() => {
          if (queue[0] !== job) return;
          queue.shift(); running = false; swallowBest++; pump();
        }, 1500);
        // (v0.3.8 버그 수정) hardBuffer — 게임 리뷰(analyzeGame)처럼 이 워치독이 곧 "채점(gradeIdx)이
        // 전부 멈춰서는" 자리인 호출부는, 기본 4000ms 여유가 실제로 아주 가끔(엔진 워커가 그 순간
        // 멈춰버린 것으로 보이는 드문 경우) 통째로 낭비된다 — 어차피 이 시점엔 그 포지션이 정상
        // 응답을 못 준 것으로 확정하고 넘어가는 참이므로, 그 호출부만 더 짧은 여유를 요청할 수 있게
        // 열어 둔다(생략하면 기존과 동일한 4000ms — 다른 호출부는 전혀 영향받지 않는다).
      }, job.mt ? job.mt + (job.hardBuffer != null ? job.hardBuffer : 4000) : 15000);
    }
    function handleLine(line) {
      const job = queue[0]; if (!job) return;
      const sc = line.match(/score (cp|mate) (-?\d+)/);
      if (line.startsWith("info") && job.multi) {
        const mp = line.match(/multipv (\d+)/);
        // (v0.2.1) 예전엔 " pv " 뒤 첫 수만 뽑았다(analyzeGame은 최선수 UCI 하나만 필요) — /review
        // 엔진 라인처럼 전체 수순이 필요한 곳을 위해, useEngine과 동일하게 " pv " 이후 전체 PV(공백
        // 구분 UCI 목록)를 함께 담는다. analyzeGame은 uci/cp/mate만 읽으므로 영향받지 않는다.
        const pvIdx = line.indexOf(" pv ");
        const pvList = pvIdx >= 0 ? line.slice(pvIdx + 4).trim().split(/\s+/) : null;
        const dm = line.match(/^info depth (\d+)/);
        if (mp && pvList && pvList.length && sc) {
          job.lines[parseInt(mp[1], 10)] = { uci: pvList[0], pv: pvList, depth: dm ? parseInt(dm[1], 10) : null, cp: sc[1] === "cp" ? parseInt(sc[2], 10) : null, mate: sc[1] === "mate" ? parseInt(sc[2], 10) : null };
          // (v0.2.1) 실시간 스트리밍 — depth가 깊어질 때마다(throttle ~90ms) 현재 라인들을 흘려보낸다.
          if (job.onLines) { const now = Date.now(); if (!job.lastLinesEmit || now - job.lastLinesEmit >= engineLineGapMs()) { job.lastLinesEmit = now; job.onLines(Object.keys(job.lines).sort((a, b) => a - b).map((k) => job.lines[k])); } }
        }
      } else if (sc && !job.multi) {
        job.last = sc[1] === "mate" ? { mate: parseInt(sc[2], 10) } : { cp: parseInt(sc[2], 10) };
        { const pvIdx = line.indexOf(" pv "); if (pvIdx >= 0) job.last.pv = line.slice(pvIdx + 4).trim().split(/\s+/); }   // (v0.5.9 BUG-038) 위 useEngine과 같음
        if (job.onProgress) { const dm = line.match(/^info depth (\d+)/); job.onProgress({ ...job.last, depth: dm ? parseInt(dm[1], 10) : null }); }
      }
      if (line.startsWith("bestmove")) {
        if (swallowBest > 0) { swallowBest--; return; } // 워치독이 강제로 흘려보낸 작업의 뒤늦은 응답 무시
        const done = queue.shift(); running = false;
        if (done) settle(done, done.multi ? Object.keys(done.lines).sort((a, b) => a - b).map((k) => done.lines[k]) : done.last);
        pump();
      }
    }
    function tryNext() {
      if (idx >= urls.length) { resolve(null); return; }
      const url = urls[idx++];
      try {
        let w;
        if (url.startsWith("/") || isSameOriginUrl(url)) w = new Worker(url);
        else { const blob = new Blob(["importScripts('" + url + "');"], { type: "text/javascript" }); w = new Worker(URL.createObjectURL(blob)); }
        w.onmessage = (e) => {
          const line = typeof e.data === "string" ? e.data : "";
          if (!booted && (line.includes("uciok") || line.includes("Stockfish"))) {
            booted = true; worker = w;
            resolve(handle = {
              dead: false,   // (v0.7.7) 부팅 뒤 워커가 죽으면(메모리 부족 등) true — getAnalysisPool이 빼고 새로 띄운다
              evaluate(fen, d, onProgress, mt, slot) {
                return new Promise((res) => {
                  supersede(slot);
                  queue.push({ resolve: res, multi: false, last: null, onProgress, mt, slot, cmds: ["setoption name MultiPV value 1", "position fen " + fen, "go depth " + d + (mt ? " movetime " + mt : "")] });
                  pump();
                });
              },
              evaluateMulti(fen, d, multipv, mt, onLines, slot, hardBuffer) {
                return new Promise((res) => {
                  supersede(slot);
                  // (버그 수정) movetime을 "go" 명령에 직접 넣지 않는다 — pump()의 soft-stop 타이머가
                  // multipvTarget개 순위가 전부 보고될 때까지 기다렸다가 stop을 보낸다(위 pump() 참고).
                  queue.push({ resolve: res, multi: true, lines: {}, onLines, mt, multipvTarget: multipv, slot, hardBuffer, cmds: ["setoption name MultiPV value " + multipv, "position fen " + fen, "go depth " + d] });
                  pump();
                });
              },
              terminate() { handle.dead = true; try { w.terminate(); } catch (_) { } while (queue.length) { const j = queue.shift(); settle(j, j.multi ? [] : null); } running = false; },   // (v0.7.7) 기다리던 작업이 영영 멈추지 않게
            });
          }
          handleLine(line);
        };
        // (v0.7.7 엔진 끊김 수정) 부팅이 끝난 뒤 죽은 워커(모바일 메모리 부족으로 브라우저가 종료 등)는 예전엔 풀에 그대로 남아,
        //  그 워커로 가는 작업이 전부 워치독 시간(수 초)을 기다렸다 빈 결과로 끝났다 — 자동 리뷰·실시간 분석이 멈춘 것처럼 보였다.
        //  죽었다고 표시하고 대기 중 작업을 즉시 빈 결과로 돌려준다(getAnalysisPool이 이 워커를 빼고 새로 띄운다).
        w.onerror = () => {
          try { w.terminate(); } catch (_) { }
          if (!booted) { tryNext(); return; }
          if (handle) handle.dead = true;
          while (queue.length) { const j = queue.shift(); settle(j, j.multi ? [] : null); }
          running = false;
        };
        w.postMessage("uci");
        // (성능) useEngine 싱글턴과 동일한 이유(위 Hash 주석 참고) — 다만 이 풀은 기기 코어 수만큼
        // 워커를 띄우므로(analyzePoolSize) 워커당 크기를 32MB로 더 보수적으로 잡아, 코어가 많은
        // 기기에서도 총 메모리 사용량이 과하게 불어나지 않게 한다.
        w.postMessage("setoption name Hash value 32");
        w.postMessage("isready");
        setTimeout(() => { if (!booted) { try { w.terminate(); } catch (_) { } tryNext(); } }, bootTimeoutMs);
      } catch (_) { tryNext(); }
    }
    tryNext();
  });
}
// (v0.2.0 성능) 실시간 수 아이콘·게임 리뷰 둘 다 예전엔 필요할 때마다 워커 풀을 새로 띄우고
// 끝나면 바로 버렸다 — 매번 신경망을 새로 내려받아(브라우저 캐시로 네트워크는 빠르지만) 다시
// 컴파일해야 해서, 신경망이 큰 프로필(특히 17.1)일수록 "요청 → 실제로 계산 시작"까지의 부팅
// 비용이 목표 응답 시간(수 0.3초, 리뷰 1초)보다 커지기 쉬웠다. 프로필별로 풀을 딱 한 번만 만들어
// 세션 내내 재사용한다 — depth·movetime(정확도)은 절대 건드리지 않고, 부팅을 한 번만 치르고 나면
// 그 뒤로는 병렬도만큼 순수하게 시간을 줄인다.
// (v0.2.4 버그 수정) 예전엔 프로필 하나만 유지하는 단일 슬롯 캐시라, 분석 엔진(lite/full17)과
// 게임 리뷰 전용 엔진(당시 "full", Stockfish 16)이 서로 다른 프로필이라는 이유만으로 상대 풀을 매번
// 통째로 정리하고 새로 띄웠다 — 분석 탭을 쓰다가 리뷰를 열면 분석 탭 풀이 꺼지고, 리뷰를 닫고 분석
// 탭에 돌아오면 또 분석 탭 풀을 새로 띄우는 식으로 서로를 밀어내며(thrashing) 부팅 비용을 반복해서
// 치렀다. 프로필별로 풀을 따로 유지하고 절대 서로를 정리하지 않아(탭을 오가도 이미 띄운 풀은 그대로
// 살아있다) 이 문제를 없앴는데, (v0.3.5) 게임 리뷰가 사용자가 고른 분석 엔진(lite/full17)을 그대로
// 쓰도록 통합된 뒤로는 애초에 프로필이 갈릴 일 자체가 없어져 이 캐시 분리는 더 단순한 이유로만
// 남았다 — 리뷰가 열려 있는 동안에도 분석 탭 풀을 매번 새로 띄우지 않는다.
const analysisPoolCache = new Map(); // profile -> Promise<worker[]>
// (성능) 풀 크기 — 기기가 가진 코어 수만큼 그대로 다 쓴다. 발열·CPU 점유율은 감수하더라도(사용자
// 요청) 렉 없이 최대 성능을 내는 쪽을 택한다 — 예전처럼 프로필별로 낮게 캡을 걸어 코어를 남겨두지
// 않는다. 비정상적으로 큰 값이 보고되는 극단적인 경우에 대비한 넉넉한 안전 상한(32)만 둔다.
// (v0.3.9 버그 수정) 단, 신경망이 커서 조각(-part-N.wasm)째로 fetch+컴파일해야 하는 프로필(full17/
// full18, ENGINE_PROFILES의 parts)은 예외다 — getAnalysisPool은 Promise.all로 풀 크기만큼 워커를
// 한꺼번에 부팅해 전부 끝나야 리뷰를 시작하는데, 코어 수(최대 32)만큼 띄우면 같은 100MB급 파일을
// 그만큼 중복으로 동시에 받고 동시에 컴파일해야 해 대역폭·CPU 경합으로 부팅 자체가 훨씬 오래 걸리고
// (저사양 기기는 메모리 압박까지 겹친다) — 사용자가 Stockfish 18(정식)+depth 25로 리뷰를 돌렸을 때
// 몇몇 수의 아이콘이 계속 "계산 중"에 머물고 엔진 라인도 첫 movetime 안에 안 뜨던 원인이 바로 이
// 부팅 지연이었다(헤드리스 브라우저로 재현·실측함 — 워커 하나만 놓고 재보면 초당 탐색 노드 수는
// Lite와 사실상 동일했다. 즉 탐색 자체가 느린 게 아니라 "리뷰 시작 전 부팅"이 병목이었다). 가벼운
// Lite는 기존처럼 코어 수를 그대로 쓴다.
// (v0.3.9 버그 수정, 2차) 신경망이 큰 프로필의 풀을 2로 고정했더니, 부팅 자체는 빨라졌지만 이번엔
// 실제 채점 단계의 병렬도가 2로 확 줄어(예전엔 최대 32) 게임 하나 전체를 그 적은 일꾼 수로 나눠
// 처리하느라 총 소요 시간이 크게 늘었다 — depth 25처럼 포지션당 시간이 오래 걸리는 설정에서는 이
// 처리량 저하가 오히려 "몇몇 수가 계속 계산 중에 머무는 것처럼 느껴진다"는 재신고로 이어졌을 수
// 있다. 부팅 경합(동시에 몇 개나 100MB급 파일을 받고 컴파일하는지)과 최종 처리량(풀 크기)을 분리해,
// 최종 풀은 좀 더 키우되(4) 실제 부팅은 한 번에 HEAVY_ENGINE_BOOT_BATCH개씩만 순차적으로 진행한다 —
// 동시 경합은 예전 2워커 수준으로 낮게 유지하면서, 다 부팅된 뒤의 처리량은 2배로 키운 절충안이다.
const HEAVY_ENGINE_BOOT_BATCH = 2;
// (v0.7.7 렉·엔진 끊김·모바일 성장 분석 수정) 풀 크기를 기기에 맞춘다.
//  실측(Chromium): Lite 워커 하나가 약 75~95MB, 정식 대형 신경망(17·18·19) 워커 하나가 약 580MB를 쓴다. 예전엔 Lite를 코어 수만큼(휴대폰 8개 = 약 600MB,
//  16코어 데스크톱 16개), 대형을 4개(약 2.3GB) 띄웠고 앱 시작 직후 미리 부팅까지 했다. 휴대폰에서는 메모리 부족으로 브라우저가 워커나 탭 자체를 강제로
//  종료해 "엔진 연결 끊김 → 새로고침"과 "모바일 성장 분석이 아예 안 됨"이 됐고, 데스크톱에서는 모든 코어가 동시에 탐색해 화면(메인 스레드)이 밀렸다.
//  · 화면과 메인 엔진 몫으로 코어 2개를 남긴다(데스크톱 Lite 최대 8).
//  · 휴대폰·메모리 4GB 이하: Lite 2개, 대형 신경망은 풀 없이 메인 엔진 하나로(0 → 호출부가 메인 엔진으로 대신한다).
//  · 기기 메모리(navigator.deviceMemory)의 1/4을 풀 전체 상한으로 둔다.
// poolSizeFor·isConstrainedDevice는 순수 함수라 src/lib/enginePool.js에 둔다(scripts/check-engine-health.mjs가 검사).
export { isConstrainedDevice, poolSizeFor };
export function analyzePoolSize(profile) {
  const prof = ENGINE_PROFILES[profile];
  return poolSizeFor({
    cores: (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 4,
    heavy: !!(prof && prof.parts),
    constrained: isConstrainedDevice(),
    memGB: typeof navigator !== "undefined" && typeof navigator.deviceMemory === "number" ? navigator.deviceMemory : null,
  });
}
const poolBootTimeout = (prof) => (prof && prof.bootTimeoutMs) || (prof && prof.parts ? 45000 : 4000);   // (v0.7.7) 대형 신경망은 4초 안에 부팅이 안 돼 늘 실패했다
async function bootWorkersStaggered(urls, size, batch, timeoutMs) {
  const out = [];
  for (let i = 0; i < size; i += batch) {
    const n = Math.min(batch, size - i);
    const group = await Promise.all(Array.from({ length: n }, () => bootAnalysisWorker(urls, timeoutMs)));
    out.push(...group);
  }
  return out.filter(Boolean);
}
export function getAnalysisPool(profile, urls) {
  const cached = analysisPoolCache.get(profile);
  if (cached) {
    // (v0.7.7) 죽은 워커는 빼고, 빈자리는 뒤에서 새로 띄워 채운다. 모두 죽었으면 풀을 처음부터 다시 만든다.
    return cached.then((ws) => {
      const alive = ws.filter((w) => w && !w.dead);
      if (alive.length === ws.length) return ws;
      if (!alive.length) { analysisPoolCache.delete(profile); return getAnalysisPool(profile, urls); }
      const missing = ws.length - alive.length, prof = ENGINE_PROFILES[profile];
      ws.splice(0, ws.length, ...alive);
      Promise.all(Array.from({ length: missing }, () => bootAnalysisWorker(urls, poolBootTimeout(prof)))).then((nw) => { for (const w of nw) if (w) ws.push(w); });
      return ws;
    });
  }
  // (v0.7.7) 메모리가 빠듯한 기기에서는 다른 프로필의 풀(엔진을 바꾸기 전 것)을 정리해 두 벌이 동시에 메모리를 차지하지 않게 한다.
  //  풀이 없는 프로필(휴대폰의 대형 신경망 = 크기 0)을 부를 때는 다른 풀을 건드리지 않는다(자동 리뷰가 쓰는 Lite 풀을 죽이지 않게).
  const size = analyzePoolSize(profile);
  if (size > 0 && isConstrainedDevice()) for (const [k, pr] of analysisPoolCache) if (k !== profile) pr.then((ws) => { if (!ws.length) return; analysisPoolCache.delete(k); ws.forEach((w) => w && w.terminate && w.terminate()); }).catch(() => {});
  const prof = ENGINE_PROFILES[profile];
  const promise = size <= 0 ? Promise.resolve([])
    : (prof && prof.parts)
      ? bootWorkersStaggered(urls, size, HEAVY_ENGINE_BOOT_BATCH, poolBootTimeout(prof))
      : Promise.all(Array.from({ length: size }, () => bootAnalysisWorker(urls, poolBootTimeout(prof)))).then((ws) => ws.filter(Boolean));
  analysisPoolCache.set(profile, promise);
  return promise;
}
// (버그 수정) 리뷰 페이지가 pool[0](간혹 pool[1])만 계속 재사용해 온 게, "엔진 라인이 끝까지 타이핑
// 안 된다"는 문제가 여러 차례 고쳤다는데도 계속 재발한 진짜 원인 중 하나였다 — 실시간 엔진 라인
// 스트리밍(review-lines, idx 0)과 그 외 보조 기능(유일한 수 응징, 블런더 응징, 탁월한 수 설명,
// 자유 탐색 채점 등)이 전부 같은 워커 하나의 FIFO 큐에 몰려, 보조 기능의 900ms짜리 평가 하나가
// 진행 중이면 정작 화면에 매 depth마다 갱신돼야 할 라인 스트리밍이 그만큼 밀렸다(타이핑 자체가
// 멈춘 게 아니라 데이터가 늦게 도착해 멈춘 것처럼 보였다). idx 0은 review-lines 전용으로 항상
// 고정해 절대 다른 기능과 겹치지 않게 하고, 나머지 idx는 그 뒤의 워커들에만 분산시킨다(풀 크기가
// 작아 겹치더라도 idx 0과는 절대 겹치지 않는다). 풀이 통째로 없으면(부팅 실패) engine으로 폴백한다.
export function poolWorker(pool, idx, engine) {
  if (!pool || !pool.length) return poolFallbackWorker(engine);   // (v0.6.2 BUG-054) 풀 워커와 같은 인자 순서의 어댑터 — src/lib/enginePool.js
  if (idx <= 0 || pool.length === 1) return pool[0];
  return pool[1 + ((idx - 1) % (pool.length - 1))];
}
// 게임 전체를 한 수씩 분석. 핵심: 같은 포지션에서 "엔진 최선수 vs 실제 둔 수"를 비교해 손실을 구한다.
// 실제 최선수를 뒀을 때 손실이 정확히 0이 되어, 얕은 depth 탐색 노이즈로 인한 가짜 실수가 사라진다.
// (분석 최적화) 각 포지션을 '딱 한 번'만 단일 PV로 평가해 캐싱한다. 예전엔 둔 수가 1순위가 아니면
// "둔 뒤 포지션"을 추가로 평가했는데, 그 포지션은 다음 반복에서 또 평가돼(중복) 시간이 2배 가까이 들었다.
// posEval[i] 하나로 최선수 손실(둔 수==1순위면 0)과 다음 포지션 평가치를 모두 얻는다. movetime 상한으로
// 포지션당 시간을 제한해 전체 분석 시간을 예측 가능하게 한다.
// (v0.3.4 기능) fenRoot — 표준 시작 위치를 전제하던 이 함수를, 분석 탭 "FEN 모드"에서 임의
// 위치부터 둔 수순을 리뷰할 때도 재사용할 수 있도록 시작 위치를 선택적으로 받는다(parseFenFull이
// 돌려주는 {board, turn, rights, ep} 형태). 안 넘기면(기존 모든 호출부) 예전과 완전히 같이 표준
// 시작 위치·백선수를 가정한다 — 하위 호환. sanSrc/isSacrifice처럼 board를 직접 받는 판정은 이
// 함수가 넘겨주는 실제 board(fenRoot부터 재생된)를 그대로 쓰므로 자동으로 올바르다. (v0.4.1
// 기능) recaptureFact처럼 sans 배열만 받아 내부적으로 다시 보드를 재생하는 보조 판정 함수들도
// boardOfRoot/fenOfRoot(fenRoot가 없으면 기존 표준 시작 위치 동작 그대로)로 바뀌어 fenRoot를
// 정확히 반영한다 — "유일한 수" 강등 같은 부가 등급 보정도 이제 fenRoot 리뷰에서 정확히 걸린다.
// isBookMoveAt(이론 수 판정)만은 표준 시작 위치 전제 DB 자체가 임의 FEN에 대응되지 않아 fenRoot일
// 때 건너뛴다.
const REVIEW_ALTS_KINDS = ["inaccuracy", "mistake", "blunder", "miss"];   // (v0.7.4) moves[].alts를 저장하는 등급
// (v0.8.1, 사용자 요청 "빠른 리뷰를 더 빠르게, 특히 모바일") opts.quick — 빠른 리뷰 전용 최적화(일반 리뷰는 예전 그대로):
//  ① 이론 수 사이의 포지션(그 포지션으로 들어온 수와 거기서 둔 수가 모두 이론 수)은 채점에 엔진 평가가 필요 없어(둘 다 "이론"으로 매김)
//     그래프·평가치용으로 짧게(QUICK_BOOK_MT_MULT)만 보고, 그만큼 전체 시간 예산에서도 뺀다(아낀 시간을 다른 포지션에 몰아주지 않는다).
//  ② MultiPV 3 → 2: 1·2순위만으로 유일한 수·날카로움을 계산한다(3순위는 날카로움 보정의 표본 하나 — 빠른 리뷰에서는 생략). 같은 깊이에 더 빨리 닿는다.
//  ③ 휴대폰 분석 풀은 enginePool.poolSizeFor가 빠른 리뷰(Lite)에서 메모리가 넉넉한 기기만 3개로 늘린다(getAnalysisPool은 프로필별 하나라 그대로 공유).
const QUICK_BOOK_MT_MULT = 0.25, QUICK_MULTIPV = 2;
export async function analyzeGame(fullSans, engine, depth, onProgress, movetime = 250, onMove, fenRoot, opts = null) {
  const quick = !!(opts && opts.quick);
  // (20차) 분석 결과의 수 표기가 항상 체크(+)/체크메이트(#) 기호를 갖도록 수순을 보정해 둔다.
  fullSans = decorateLine(fullSans);
  const N = fullSans.length;
  const startColor = fenRoot ? fenRoot.turn : "w";
  // (v0.3.8) MultiPV-3: 각 포지션을 한 번만 평가해 최선수(pv0)·2순위(pv1)·3순위(pv2)를 함께 얻는다
  // (중복 평가 없음). 2순위와의 격차로 "유일한 수(Great)"를 판정하고, 1·2·3순위 평가의 표준편차로
  // 독립 정확도 체계의 "날카로움 보정"을 계산한다. movetime 상한으로 시간이 폭주하지 않게 한다.
  const posEval = new Array(N + 1); // { cp: 최선(둘 차례 관점), best: 최선 UCI, second: 2순위 평가치|null, third: 3순위 평가치|null }
  // (버그 수정) 워커 하나로 포지션을 순서대로 평가하면 총 분석 시간이 포지션 수(N+1)에 정비례해
  // 늘어나 긴 대국일수록 끝없이 느려진다. depth·movetime(정확도)은 손대지 않고, 같은 엔진 프로필의
  // 전용 워커를 여러 개 띄워 포지션들을 나눠 동시에 계산해 총 시간만 줄인다.
  const fens = new Array(N + 1);
  // (버그 수정) MultiPV=3을 고정으로 요청했는데, 실제 그 포지션의 합법수가 1~2개뿐이면(외통 직전
  // 외길 응수, 유일한 되잡기 등) 엔진은 절대 3순위 줄을 내놓지 못한다. pump()의 소프트 스톱은 "요청한
  // 순위 전부가 나올 때까지" 기다리므로, 이런 포지션은 movetime을 다 채우고도 계속 기다리다 결국
  // 하드 워치독(movetime+4000ms)에 걸려서야 끝난다 — 게다가 실패로 잡혀(!lines[0]) 한 번 더
  // 재시도까지 하므로 포지션 하나가 최대 (movetime+4000)×2(≈10초 안팎)를 통째로 잡아먹는다. 채점
  // (gradeIdx)은 반드시 순서대로만 진행되므로, 이 포지션 하나가 리뷰 진입 애니메이션 전체를 몇 초씩
  // 멈춰 세웠다가 밀려 있던 뒤 수들을 한꺼번에 쏟아내는(사용자 보고 "그래프가 한꺼번에 그려짐") 원인이었다.
  // 실제 합법수 개수를 미리 세어 두고 MultiPV 목표를 그 이상 요구하지 않으면, 소프트 스톱이 movetime
  // 안에 정상적으로 끝난다(탐색 깊이·movetime 자체는 전혀 건드리지 않으므로 정확도에 영향 없음).
  const legalCounts = new Array(N + 1);
  // (v0.8.1, 사용자 요청) repAfter[i] — i번째 수로 3회 동형 반복 무승부가 됐는가(엔진은 FEN만 봐서 모른다). gradeMoveKind repDraw로 넘긴다.
  const repAfter = new Array(N).fill(false);
  {
    // (20차 기능5) 매 반복마다 sansToFen(fullSans.slice(0,i))로 처음부터 다시 재생하면 O(n²)가 되어
    // 기보가 길어질수록 분석이 급격히 느려진다 — 보드를 한 번만 만들어 한 수씩 전진시키며 재사용한다.
    // (버그 수정) 캐슬링 권리·앙파상도 같은 이유로 매번 처음부터 다시 계산(sansToFen이 하듯)하지
    // 않고, 이 한 번의 순회 안에서 함께 누적한다 — 매 수의 sanSrc 결과 하나로 rights 갱신과 그
    // 수가 진짜 더블 푸시였는지(다음 위치의 ep) 판정을 모두 얻으므로 추가 순회가 필요 없다.
    let board = fenRoot ? fenRoot.board : startBoard(), rights = fenRoot ? fenRoot.rights : { K: true, Q: true, k: true, q: true }, ep = fenRoot ? fenRoot.ep : null;
    const posSeen = new Map([[positionKey(board, startColor), 1]]);
    for (let i = 0; i <= N; i++) {
      fens[i] = boardToFen(board, i, castleRightsStr(rights), ep ? sqName(ep[0], ep[1]) : "-", startColor);
      const color = plyIsWhite(i, startColor) ? "w" : "b";
      legalCounts[i] = countLegalMoves(board, color, ep);
      if (i < N) {
        const info = sanSrc(board, fullSans[i], color);
        rights = updateCastleRights(rights, info, color);
        ep = epTargetFromMoveInfo(info);
        board = applySan(board, fullSans[i], color);
        const pk = positionKey(board, color === "w" ? "b" : "w"), pc = (posSeen.get(pk) || 0) + 1;
        posSeen.set(pk, pc);
        repAfter[i] = pc >= 3;
      }
    }
  }
  // (v0.8.1) 빠른 리뷰: 이론 수 사이 포지션 표시(lightPos[i] — 포지션 i로 들어온 수와 i에서 둔 수가 모두 이론 수)
  const lightPos = new Array(N + 1).fill(false);
  if (quick && !fenRoot) {
    const isBook = fullSans.map((san, i) => { try { return isBookMoveAt(fullSans.slice(0, i).join(" "), san); } catch { return false; } });
    for (let i = 0; i < N; i++) lightPos[i] = isBook[i] && (i === 0 || isBook[i - 1]);
  }
  const lightCount = lightPos.filter(Boolean).length;
  // (버그 수정) 예전엔 풀의 첫 자리로 앱 전역에서 공유하는 메인 엔진(engine.evaluateMulti)을 "유휴
  // 상태이므로" 그대로 재사용했는데, 이 가정이 항상 맞지는 않았다 — 집중 분석의 실수 분석
  // (useFocusAnalysis)처럼 게임 리뷰 모달과 무관하게 같은 큐에 평가를 계속 넣는 경로가 있어, 이미
  // 보드에 긴 기보·많은 후보 수가 떠 있던 상태였다면 그 배경 작업 뒤에서 게임 리뷰의 워커 한 자리가
  // 계속 대기해 전체 분석이 느려졌다. 메인 엔진 큐를 아예 재사용하지 않고 완전히 독립된 워커들로만
  // 풀을 구성한다(부팅 실패로 하나도 못 띄우면 그때만 메인 엔진으로 폴백).
  // (성능) 이 풀은 세션 내내 재사용되는 공용 풀(getAnalysisPool)이다 — 리뷰할 때마다 새로 띄우고
  // 버리면 신경망을 매번 다시 컴파일해야 해 오히려 느려진다. 첫 리뷰만 부팅 비용을 치르고, 그
  // 이후로는 이미 떠 있는 워커를 그대로 재사용한다.
  const dedicated = await getAnalysisPool(engine.profile, engine.urls);
  const workers = dedicated.length ? dedicated : [{ evaluateMulti: engine.evaluateMulti }];
  // (v0.5.9 BUG-038) 희생 엔진 확인용 평가 — 리뷰와 같은 depth에 기본 movetime의 4배 상한. 결과는 { cp|mate, pv }.
  // 리뷰 풀 워커가 아니라 메인 엔진으로 돌린다 — 풀 워커 큐에 끼우면 뒤에 줄 선 포지션 평가가 withTimeout(대기 시간 포함)에 걸려
  // 실패할 수 있다(풀이 없을 때만 폴백 워커 = 메인 엔진). 바깥 withTimeout을 두지 않는다 — 차례가 오기 전에 끝나 버려 14.Kf1이 확인
  // 없이 정적 판정으로 남았다. 멈춘 엔진은 작업별 워치독이 정리한다.
  let flushWait = null;
  const sacTried = new Set();
  // (v0.8.1, BUG-222) engine.sacTimeoutMs가 있으면(백그라운드 자동 리뷰) 그 시간 안에 답이 없을 때 확인을 포기한다 — 메인 엔진이 분석 탭 심화 탐색으로 바쁘면
  //  채점 전체가 그 뒤에서 멈췄다. 리뷰 화면은 기존대로 끝까지 기다린다.
  const sacTimeoutMs = engine && Number.isFinite(engine.sacTimeoutMs) ? engine.sacTimeoutMs : null;
  const sacEval = async (fen) => {
    const run = (dedicated.length ? engine : workers[0]).evaluateMulti(fen, depth, 1, movetime * 4);
    const lines = sacTimeoutMs ? await Promise.race([run, new Promise((r) => setTimeout(() => r(null), sacTimeoutMs))]) : await run;
    return lines && lines[0] ? lines[0] : null;
  };
  // (v0.3.0 성능) 예전엔 포지션 N+1개를 전부 평가(await Promise.all)한 "다음"에야 채점 루프를 한
  // 번에 돌려 결과를 통째로 반환했다 — 그래서 화면(ReviewPage)은 분석이 100% 끝날 때까지 진행률
  // 막대만 보여줄 수 있었다. 여기서는 포지션이 하나 끝날 때마다(work-stealing이라 순서 없이 끝남)
  // "다음으로 채점 가능한 수"가 있는지 즉시 확인해 그 자리에서 채점하고(gradeIdx가 항상 0부터
  // 순서대로 진행), onMove로 그때까지의 부분 결과를 흘려보낸다. 실제 엔진 탐색량(depth·movetime)은
  // 전혀 건드리지 않고, 화면이 결과를 "기다리는" 방식만 바꾼다 — moves[i] 채점은 posEval[i]와
  // posEval[i+1]이 둘 다 준비돼야 하므로(최선수 일치 시 다음 포지션 평가치를 이어받는 보정 때문),
  // 그 둘이 갖춰지는 순서대로 진행된다(대개 앞에서부터 순서대로 끝나지만, 몇 수 앞서 끝나도
  // gradeIdx가 따라잡을 때까지 큐잉되므로 안전하다).
  const moves = [], wLoss = [], bLoss = [], wSharp = [], bSharp = [], wKind = [], bKind = [];
  const graphCp = new Array(N + 1), evalDisp = new Array(N + 1);
  let gradeBoard = fenRoot ? fenRoot.board : startBoard(), gradeIdx = 0;
  // (v0.3.4 기능) posEvalToWhite(전역, sansAfter.length%2로 백 차례를 판정)는 표준 시작 위치를
  // 전제하고 앱 전체에서 널리 쓰이므로 그대로 두고, fenRoot가 있을 때만 이 함수 안에서 같은 계산을
  // startColor 기준으로 다시 한다(그 전역 함수는 건드리지 않아 다른 호출부에 영향이 없다).
  function computeDisplay(i) {
    const whiteToMove = plyIsWhite(i, startColor);
    graphCp[i] = whiteToMove ? posEval[i].cp : -posEval[i].cp; // 백 관점 시퀀스
    if (fenRoot) {
      const s = whiteToMove ? 1 : -1;
      const ev = { cp: posEval[i].cp, mate: posEval[i].mate };
      evalDisp[i] = (ev.cp == null && ev.mate == null) ? null : (ev.mate != null ? { mate: ev.mate * s, win: (ev.mate > 0) === (s === 1) ? "w" : "b", plies: matePliesOf(ev.mate) } : { cp: (ev.cp || 0) * s });
    } else {
      evalDisp[i] = posEvalToWhite({ cp: posEval[i].cp, mate: posEval[i].mate }, fullSans.slice(0, i));
    }
  }
  function gradeOne(i) {
    const moverWhite = plyIsWhite(i, startColor);
    const brd = gradeBoard;
    const color = moverWhite ? "w" : "b";
    const playedSan = stripSuffix(fullSans[i]);
    const bestCp = posEval[i].cp;                         // 이 포지션의 최선(둔 사람 관점)
    // (기능) MEC의 기물 교환 유·불리 판정(exchangeFact)이 순수 기물 점수차 대신 실제 형세를 쓸 수
    // 있도록, 이 수를 두기 직전 평가(mover 관점, 메이트면 ±100000으로 뭉갬)를 함께 들고 다닌다.
    const moveBeforeCp = posEval[i].mate != null ? (posEval[i].mate > 0 ? 1e5 : -1e5) : bestCp;
    const bestSan = posEval[i].best ? uciToSan(brd, posEval[i].best, color) : null;
    // (v0.3.8 버그 수정) 체크메이트로 게임을 끝내는 수는 엔진의 1순위 추천 수와 SAN이 다르더라도
    // (외통이 여러 갈래인 국면) 이 포지션에서 나올 수 있는 최선의 결과(즉시 승리)라 matched와 똑같이
    // 취급한다 — 그렇지 않으면 이 수를 둔 뒤 포지션은 합법수가 하나도 없어 엔진이 영원히 평가를
    // 못 내놓으므로(posEval[i+1].ok가 계속 false), 아래 matched 분기를 안 타는 한 채점이
    // "분석 중"(pending)에 영원히 멈춰 리뷰 페이지 마지막 수의 수 체계 아이콘이 표시되지 않았다.
    const matched = !!(bestSan && stripSuffix(bestSan) === playedSan) || /#/.test(fullSans[i]);
    // (v0.2.4 버그 수정) 둔 수가 엔진 최선수와 일치하면(matched) 다음 포지션은 바로 그 최선수를 둔
    // 뒤의 포지션이라, 이론상 평가치는 이번 포지션 최선수 평가치의 부호만 뒤집힌 값과 같아야 한다
    // (손실 0). 하지만 포지션마다 병렬 풀에서 독립적으로 다시 검색하다 보니(같은 depth·movetime
    // 목표라도 실제로 도달한 depth가 매번 조금씩 달라질 수 있음) 두 검색이 서로 다른 값을 내놓을 수
    // 있어, 최선 수를 뒀는데도 그래프·코치 카드 평가치가 흔들려 보였다. 최선 수를 그대로 따라간
    // 구간은 다음 포지션의 cp를 이번 포지션 값에서 부호만 뒤집어 이어받아 항상 일관되게 만든다
    // (그 포지션의 최선수·2순위는 다음 수 채점에 그대로 필요하므로 건드리지 않는다 — cp만 이어받음).
    // 메이트 국면은 부호만으로는 안 맞을 수 있어(수순이 한 칸 줄어듦) 대상에서 제외한다.
    if (matched && posEval[i].ok && posEval[i].mate == null && posEval[i + 1] && posEval[i + 1].ok && posEval[i + 1].mate == null) {
      posEval[i + 1].cp = -bestCp;
    }
    // (버그 수정) 엔진이 이 포지션(또는 둔 수 판정에 필요한 다음 포지션)을 평가하지 못했으면 채점을
    // 건너뛴다. 예전엔 평가 실패 시 cp=0으로 취급돼 loss=0 → '최선의 수' → 정확도 100이 되어, 엔진이
    // 멎은 환경에서 백·흑 정확도가 모두 100으로 잘못 나왔다. 이런 수는 정확도 집계에서 뺀다
    // (lossWinPct: null — 실제로 평가하지 못했으니 손실을 지어내지 않는다).
    // (v0.3.9 구조적 안전장치, 사용자 요청) 이 분기에 들어오는 시점엔 이미 evaluateMulti의 재시도까지
    // 전부 끝난 뒤다(tryFlush는 posEval[i]·posEval[i+1]이 둘 다 확정된 뒤에만 gradeOne을 부른다) —
    // 즉 "아직 계산 중"이 아니라 "계산을 이미 포기한" 최종 상태인데도 여기서 kind를 "pending"으로
    // 남기면, 리뷰가 다 끝난(resultDone) 뒤에도 그 수만 영원히 "계산 중"(3-dot 애니메이션)으로 뜨는
    // 채로 다시는 안 바뀌었다 — 실제로 어딘가 아직 계산 중이라는 착각을 주는 구조적 버그였다.
    // "pending"은 오직 "이 수가 아직 채점되지 않은 상태"만 뜻해야 하며, moves 배열에는 애초에
    // gradeOne이 성공적으로든 이렇게 실패로든 한 번 push한 수만 들어오므로(아직 채점 전인 수는
    // 배열에 아예 없음 — 리뷰 화면은 그 경우 "n.SAN을 분석 중입니다..." 문구로 따로 안내한다) 이
    // 분기가 moves 배열에 pending을 넣는 유일한 자리였다. 중립적인 표시 등급(good)으로 즉시
    // 확정해, 리뷰 창에서 "계산 중"인 채로 영영 안 바뀌는 수가 구조적으로 나올 수 없게 한다.
    // (v0.5.9 BUG-039) 이론 수 여부는 엔진과 무관하다 — 예전엔 엔진 평가가 실패한 수를 이론 판정보다 먼저 "좋음"으로 확정해, 워커가
    // 바쁠 때(평가 시간 초과) 이론 수가 무작위로 비이론(좋음)으로 떴다. 이론 수면 평가가 없어도 이론으로 매기고 정확도에서도 감점 0.
    const bookMove = !fenRoot && isBookMoveAt(fullSans.slice(0, i).join(" "), fullSans[i]);
    if (!posEval[i].ok || (!matched && !posEval[i + 1].ok)) {
      if (bookMove) {
        moves.push({ ply: i, san: fullSans[i], white: moverWhite, kind: "book", acc: 100, lossWinPct: 0, sharp: 0, best: null, beforeCp: posEval[i].ok ? moveBeforeCp : null });
        if (moverWhite) { wLoss.push(0); wSharp.push(0); wKind.push("book"); } else { bLoss.push(0); bSharp.push(0); bKind.push("book"); }
      } else moves.push({ ply: i, san: fullSans[i], white: moverWhite, kind: "good", acc: null, lossWinPct: null, sharp: null, best: null, beforeCp: posEval[i].ok ? moveBeforeCp : null });
      gradeBoard = applySan(gradeBoard, fullSans[i], color);
      return;
    }
    // 둔 수가 엔진 최선수면 손실 0(노이즈 제거), 아니면 둔 뒤 포지션(= posEval[i+1], 상대 관점) 부호 반전
    const playedCp = matched ? bestCp : -posEval[i + 1].cp;
    const loss = Math.max(0, bestCp - playedCp);
    // 등급 — 규칙은 gradeMoveKind 하나로(v0.5.9 BUG-037). '최선의 수'(별)는 엔진 1순위 수를 실제로 뒀을 때만, 승부가 기울었는지는
    // 두기 전(bestCp) 기준, 직전 자신의 수가 이미 탁월(희생)이면 이어지는 콤보 수는 다시 탁월로 태그하지 않는다(v0.2.6).
    let kind;
    // (v0.5.9 BUG-038) 희생 판정은 엔진 확인(confirmSacrifice)까지 거친다 — 확인 결과가 아직 없으면 확인을 시작하고 이 수의 채점을
    // 미룬다(tryFlush가 그 Promise를 기다렸다가 다시 부른다). 엔진이 끝내 답하지 못하면 정적 판정을 쓴다(sacTried).
    let sacWait = null;
    const isSac = () => {
      if (!isSacrifice(brd, fullSans[i], color)) return false;
      const v = sacVerdict(fenRoot, fullSans.slice(0, i), fullSans[i]);
      if (v !== undefined) return v;
      if (sacTried.has(i)) return true;
      sacTried.add(i);
      sacWait = confirmSacrifice({ fenRoot, prevSans: fullSans.slice(0, i), san: fullSans[i], color, evaluate: sacEval });
      return true;
    };
    if (bookMove) kind = "book";
    else kind = gradeMoveKind({
      loss, matched, bestCp, playedCp, secondCp: posEval[i].second == null ? null : posEval[i].second,
      isSac, priorSac: i >= 2 && moves[i - 2].kind === "brilliant",
      singleRecapture: singleRecaptureCheck(fullSans.slice(0, i), fullSans[i], color, fenRoot),
      oppJustErred: i >= 1 && ["mistake", "blunder"].includes(moves[i - 1].kind), san: fullSans[i], repDraw: repAfter[i],
    });
    if (sacWait && kind === "brilliant") return sacWait;
    // (v0.8.1) 3회 동형 반복으로 비겨 등급이 내려간 수는 정확도도 "무승부(0.00)가 된 수"로 계산한다(엔진의 둔 뒤 평가는 반복을 모른다)
    const repDrawn = repAfter[i] && ["inaccuracy", "mistake"].includes(kind) && bestCp >= 100;
    // (v0.3.4 유지) best/only/brilliant/book로 분류된 수는 원 손실(엔진 depth 노이즈로 미세하게
    // 남을 수 있음)과 무관하게 정확도 계산에서 감점하지 않는다 — 예전 chess.com 근사 체계의 규칙을
    // 그대로 물려받는다(이 판정 자체는 "어떤 수가 감점 대상인지"이지, 손실→정확도 변환 공식과는 무관).
    const noPenalty = ["best", "only", "brilliant", "book"].includes(kind);
    const winBefore = winPctFromCp(bestCp), winAfter = winPctFromCp(repDrawn ? 0 : playedCp);
    const lossWinPct = noPenalty ? 0 : Math.max(0, winBefore - winAfter) * NEW_ACC_PENALTY_MULT;
    // (v0.3.8 기능) 독립 정확도 체계의 "날카로움" — 이 수를 두기 전 포지션에서 엔진 상위 1·2·3위
    // 후보 수 평가(승률%)가 서로 얼마나 퍼져 있는지(표준편차). 후보가 2개 미만(사실상 강제수)이면
    // 고를 여지가 없었다는 뜻이라 가장 무난한 포지션(0)으로 둔다.
    const sharpCands = [bestCp, posEval[i].second, posEval[i].third].filter((v) => v != null).map(winPctFromCp);
    const sharp = sharpCands.length >= 2 ? stdev(sharpCands) : 0;
    // 단일 수 정확도(향후 개별 표시용, 날카로움 보정까지 반영) — 실제 정확도 집계는 누적값을 쓰는
    // 아래 wLoss/bLoss·newCumulativeAccuracy가 맡는다.
    const acc = newAccuracyFromAvgLoss(lossWinPct * sharpLossMultiplier(sharp));
    // (v0.2.0 기능) /review 페이지가 "최선의 수는 Xx였어요" 코멘트·"수 보기" 화살표를 보여주려면
    // 실제로 둔 수와 다른 최선수만 있으면 된다 — 이미 최선수를 뒀다면(matched) 굳이 같은 수를
    // 다시 "더 나은 수"로 제안할 필요가 없어 null로 둔다.
    // (v0.7.4, 사용자 요청) 부정확·실수·놓친 수·블런더에는 엔진 상위 후보 수와 그 수를 뒀을 때의 승률(둔 사람 관점, 평가치를 로지스틱 곡선으로 바꾼 값)을 저장한다
    // — 성장 분석의 "대신 둘 수 있는 수". 크기를 줄이려고 나쁜 등급에만 두고, 이 수 자신은 뺀다. 옛 결과에는 없다(그 경우 best만 보여 준다).
    let alts;
    if (REVIEW_ALTS_KINDS.includes(kind) && posEval[i].cands) {
      alts = posEval[i].cands.map((c) => ({ san: uciToSan(brd, c.uci, color), win: Math.round(winPctFromCp(c.cp) * 10) / 10 })).filter((a) => a.san && stripSuffix(a.san) !== playedSan);
      if (!alts.length) alts = undefined;
    }
    moves.push({ ply: i, san: fullSans[i], white: moverWhite, kind, acc, lossWinPct, sharp, best: matched ? null : bestSan, beforeCp: moveBeforeCp, ...(alts ? { alts } : null) });
    if (moverWhite) { wLoss.push(lossWinPct); wSharp.push(sharp); wKind.push(kind); } else { bLoss.push(lossWinPct); bSharp.push(sharp); bKind.push(kind); }
    gradeBoard = applySan(gradeBoard, fullSans[i], color);
  }
  // (v0.3.0 성능) EvalGraph는 evalWin.length를 x축 스케일로 쓴다 — 아직 안 끝난 구간을 그냥 잘라
  // 넘기면(slice) 수 하나가 채점될 때마다 배열 길이가 늘어나 그래프 전체가 매번 다시 스케일되며
  // 흔들려 보인다. 실제 게임 길이(N+1)로 항상 고정된 배열을 만들고, 아직 채점 안 된 구간은 지금까지의
  // 마지막 값으로 채워 넣어(평평하게 이어짐) 그래프 선이 스케일 변화 없이 오른쪽으로 "채워지는"
  // 모양으로만 자라도록 한다.
  function paddedTo(arr, fillIdx) {
    const out = new Array(N + 1);
    const last = arr[fillIdx];
    for (let k = 0; k <= N; k++) out[k] = k <= fillIdx ? arr[k] : last;
    return out;
  }
  function tryFlush() {
    if (!posEval[0] || flushWait) return;
    if (graphCp[0] === undefined) computeDisplay(0);
    while (gradeIdx < N && posEval[gradeIdx] && posEval[gradeIdx + 1]) {
      const wait = gradeOne(gradeIdx);
      if (wait) { flushWait = wait.then(() => { flushWait = null; tryFlush(); }); return; }   // 희생 엔진 확인 대기(v0.5.9 BUG-038)
      computeDisplay(gradeIdx + 1);
      gradeIdx++;
      if (onMove) {
        const filledCp = paddedTo(graphCp, gradeIdx);
        onMove({ moves, evalWin: filledCp.map(winPctFromCp), evalCp: filledCp, evalDisp: paddedTo(evalDisp, gradeIdx) }, gradeIdx, N);
      }
    }
  }
  // (v0.3.4 성능) 사용자 요청 — depth 20(REVIEW_DEPTH)이 더 안정적으로 실제로 찍히게 하되, 전체
  // 리뷰 시간은 예전(포지션마다 movetime 고정 상한)의 약 1.1~1.2배로만 유지한다. 예전엔 모든
  // 포지션이 똑같이 movetime 하나로 잘렸는데, 실제로는 대부분의 조용한 포지션이 depth 20에 그보다
  // 훨씬 일찍 도달해(엔진이 스스로 멈춤) 그 남는 시간이 그냥 버려지고, 정작 후보 수가 많은 복잡한
  // 중반전 포지션 몇 개만 그 짧은 상한 안에 depth 20을 못 찍어 정확도가 떨어졌다.
  // "이 게임 전체에 쓸 총 시간 예산"(병렬 워커 수를 감안한 벽시계 기준 예산)을 미리 잡아 두고, 매
  // 포지션마다 "남은 예산 ÷ 남은 포지션 수"를 그 포지션의 movetime으로 새로 계산해서 쓴다 — 쉬운
  // 포지션이 일찍 끝내고 남긴 여유를 다음 어려운 포지션이 자동으로 이어받는 식이다(실제 체스
  // 엔진들이 대국 중 스스로 하는 시간 관리와 같은 원리). 한 포지션이 예산을 통째로 집어삼키지
  // 않도록 상한(기본 movetime의 6배)을, 예산이 바닥나도 최소한의 탐색은 보장하는 하한(기본
  // movetime의 0.4배)을 둔다. workers.length개가 항상 동시에 도는 work-stealing 구조라, "벽시계
  // 예산"은 (포지션 수 ÷ 워커 수) × movetime × 여유율로 잡는다.
  // (v0.3.4 버그 수정) 상한을 너무 넉넉히 주면(예: 6배) 그 포지션 하나가 오래 걸리는 동안 gradeIdx가
  // 그 자리에 완전히 멈춰(아래 gradeOne은 gradeBoard·moves[i-1]·moves[i-2]에 의존해 반드시 순서대로
  // 채점해야 한다), 그 뒤로 이미 평가가 다 끝나 있는 포지션 여러 개까지 한꺼번에 대기하게 된다 —
  // "몇몇 수의 수 체계 아이콘·평가치가 미리 계산돼 있지 않고, 마치 그 수까지 왔을 때에야 계산이
  // 시작되는 것처럼 보이는" 사용자 보고 증상의 정체다. depth 20을 더 채우려는 목적과 이 정체 현상을
  // 완화하려는 목적이 서로 상충해, 상한을 4배로 다소 보수적으로 잡는다.
  // (v0.3.8 버그 수정) 이 상한과는 별개로, 리뷰 진입 애니메이션의 그래프가 "멈춰 있다가 갑자기
  // 한꺼번에 그려지는" 진짜 원인은 따로 있었다 — 아래 legalCounts 주석 참고(MultiPV 목표를 실제
  // 합법수 이상으로 요구해 소프트 스톱이 하드 워치독까지 가던 문제). 그 진짜 원인을 고쳤으므로 이
  // 상한은 원래의 정확도 우선 값(4배)을 그대로 유지했었다.
  // (v0.3.9 재조정, 사용자 재보고) "진행 퍼센테이지는 90%를 넘어가는데 애니메이션은 그대로 멈춰
  // 있다" — nextIdx는 포지션을 항상 순서대로(0,1,2,...) 배정하지만, 워커별 실제 완료 시각은
  // work-stealing이라 순서가 없다. 이른 인덱스(특히 gradeIdx가 막 시작하는 0~수 개)가 하필 느린
  // 워커에 걸리면, 뒤쪽 포지션 여러 개가 이미 다 끝나 doneCount 기반 진행률만 훌쩍 앞서가는 동안
  // gradeIdx(=화면에 실제로 보이는 진행)는 그 하나에 완전히 멈춰 있을 수 있다 — 위에서 이미 배제한
  // 하드 실패 케이스(엔진 완전 멈춤)와 달리, 이건 그냥 "느린 포지션이 movetime 상한(4배)까지 정상적으로
  // 다 쓰는" 흔한 경우라 재시도로도 못 잡는다. 이 상한 자체를 낮추면 그런 느린 포지션 하나가 막을 수
  // 있는 최대 시간이 그만큼 줄어(가장 직접적인 완화책), depth 정확도와 다시 한번 타협해 2.5배로 낮춘다.
  const REVIEW_BUDGET_FACTOR = 1.15, REVIEW_PER_POS_CAP_MULT = 2.5, REVIEW_PER_POS_FLOOR_MULT = 0.4;
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const workersLen = Math.max(1, workers.length);
  // (v0.8.1) 빠른 리뷰는 이론 수 사이 포지션을 짧게 보므로 예산도 그만큼 줄인다(남는 시간을 다른 포지션에 넘기지 않아 전체가 빨리 끝난다)
  const fullCount = (N + 1) - lightCount;
  const wallBudgetMs = ((fullCount + lightCount * QUICK_BOOK_MT_MULT) / workersLen) * movetime * REVIEW_BUDGET_FACTOR;
  const startTs = now();
  const nextMovetime = (doneSoFar) => {
    const remainingBudget = Math.max(0, wallBudgetMs - (now() - startTs));
    const remainingPositions = Math.max(1, (N + 1) - lightCount - doneSoFar);
    const fairShare = (remainingBudget * workersLen) / remainingPositions;
    return Math.round(Math.min(movetime * REVIEW_PER_POS_CAP_MULT, Math.max(movetime * REVIEW_PER_POS_FLOOR_MULT, fairShare)));
  };
  let nextIdx = 0, doneCount = 0, doneFull = 0;
  async function runWorker(w) {
    for (;;) {
      const i = nextIdx++; if (i > N) return;
      const light = lightPos[i];
      const mt = light ? Math.max(60, Math.round(movetime * QUICK_BOOK_MT_MULT)) : nextMovetime(doneFull);
      // (v0.3.8 기능) 독립 정확도 체계의 "날카로움 보정"이 후보 1·2·3위 평가를 다 필요로 해 MultiPV를
      // 2→3으로 늘렸다 — 그만큼 포지션마다 엔진 호출이 조금 더 걸린다(리뷰 정확도가 최우선이므로
      // 감수한다, 위 REVIEW_BUDGET_FACTOR가 알아서 나머지 시간 배분을 흡수한다). 다만 실제 합법수가
      // 3개 미만인 포지션엔 그 이상을 요구하지 않는다(위 legalCounts 주석 참고) — 안 그러면 소프트
      // 스톱이 절대 나올 수 없는 3순위 줄을 기다리다 하드 워치독까지 가서 포지션 하나가 몇 초씩
      // gradeIdx를 막는다.
      const multipvTarget = Math.max(1, Math.min(quick ? QUICK_MULTIPV : 3, legalCounts[i]));
      // (v0.3.8 버그 수정) 사용자 보고 — 리뷰 진입 애니메이션의 그래프가 "멈춰 있다가 갑자기
      // 한꺼번에 그려지는" 문제를 Playwright로 실제 재현해 보니, 극히 드물게(약 40포지션에 1~2개
      // 꼴) 워커가 이 포지션 하나에서 멈춰(엔진 자체 문제로 추정 — 합법수 부족 때문은 아님, 위에서
      // 이미 배제했다) 기본 4000ms 여유를 통째로 날리고, 재시도까지 한 번 더 날려 포지션 하나가
      // 10초 가까이 gradeIdx를 막는 경우를 확인했다. 이 여유는 "엔진이 완전히 멈췄다"고 확정하고
      // 다음으로 넘어가기 전 마지막으로 기다려 주는 안전망일 뿐이라, 짧게 줄여도 정상적으로 끝나는
      // 나머지 포지션들(soft-stop이 movetime 근처에서 정상적으로 멈추는 대다수)에는 전혀 영향이
      // 없다 — 이 호출부(리뷰 전용)만 hardBuffer로 더 짧은 여유(1500ms)를 요청한다.
      const REVIEW_HARD_BUFFER_MS = 1500;
      let lines = await withTimeout(w.evaluateMulti(fens[i], depth, multipvTarget, mt, undefined, undefined, REVIEW_HARD_BUFFER_MS), mt + REVIEW_HARD_BUFFER_MS + 100);
      // (v0.3.4 버그 수정 → v0.3.9 강화) 몇몇 포지션이 타임아웃(워커가 그 순간 다른 요청으로 바빴거나
      // 일시적으로 응답이 늦었을 뿐인 경우가 대부분)으로 실패하면, 예전엔 그 자리에서 그대로
      // "pending"으로 영영 남아 그 수의 등급·평가치가 다시는 채워지지 않고 정확도 집계에서도
      // 통째로 빠졌다(표본이 줄어들수록 조화평균이 남은 값에 더 민감해져, 정확도 재보정 실측 때도
      // 이 탈락 자체가 결과를 왜곡하는 게 확인됐다). 재시도를 1회→2회로 늘린다 — 실제로 계산
      // 불가능한 포지션은 거의 없고 대부분 일시적 부하 때문이라, 재시도 한 번 더로 회복되는
      // 경우가 늘어난다(그래도 실패하면 여전히 pending — 존재하지 않는 값을 지어내진 않는다).
      for (let retry = 0; retry < 2 && (!lines || !lines[0]); retry++) {
        lines = await withTimeout(w.evaluateMulti(fens[i], depth, multipvTarget, mt, undefined, undefined, REVIEW_HARD_BUFFER_MS), mt + REVIEW_HARD_BUFFER_MS + 100);
      }
      const p0 = lines && lines[0], p1 = lines && lines[1], p2 = lines && lines[2];
      // ok: 이 포지션을 엔진이 실제로 평가했는지. 타임아웃/엔진 미응답이면 p0가 없어 ok=false.
      // (v0.2.1 버그 수정) cp만 남기면(cpOfLine이 메이트를 ±100000으로 뭉갠 값) /review 코치 카드가
      // "M5"/"#" 대신 "+1000.00"을 표시했다 — mate 여부를 따로 보존해 표시용 변환(posEvalToWhite)이
      // 다시 M수로 되돌릴 수 있게 한다. 그래프용 graphCp는 여전히 cpOfLine의 큰 수를 그대로 쓴다(그래프는
      // 승률로만 변환되므로 문제없다).
      posEval[i] = { cp: cpOfLine(p0), mate: p0 && p0.mate != null ? p0.mate : null, best: p0 && p0.uci, second: p1 ? cpOfLine(p1) : null, third: p2 ? cpOfLine(p2) : null, ok: !!p0,
        // (v0.7.4) 상위 후보 수(UCI)와 평가 — 나쁜 등급의 수에서 "대신 둘 수 있는 수"를 보여 주려고 이 수 채점 때 SAN·승률로 바꿔 함께 저장한다(moves[].alts).
        cands: [p0, p1, p2].filter((l) => l && l.uci).map((l) => ({ uci: l.uci, cp: cpOfLine(l) })) };
      doneCount++; if (!light) doneFull++;
      onProgress && onProgress(doneCount / (N + 1));
      tryFlush();
    }
  }
  await Promise.all(workers.map(runWorker));
  tryFlush(); // 안전망 — 위에서 이미 다 흘려보냈어야 하지만, 마지막 자리가 비는 경우를 대비해 한 번 더.
  while (flushWait) await flushWait;   // 남은 희생 엔진 확인이 끝나 채점이 모두 흘러갈 때까지(v0.5.9 BUG-038)
  // (성능) 여기서 워커를 끄지 않는다 — getAnalysisPool이 세션 내내 재사용하도록 관리한다(프로필을
  // 바꾸면 그때 이전 풀이 정리된다).
  // (v0.2.1) 마지막 수가 체크메이트(#)면 종료 포지션은 엔진이 평가를 못 준다(둘 수가 없음) — cp 0으로 남아
  // 코치 카드가 "+0.00", 평가치 바·그래프가 무승부처럼 보였다. 실제 승패로 채워 "1-0"/"0-1"과 완승 막대로 표시한다.
  if (N > 0 && /#/.test(fullSans[N - 1])) {
    const winnerWhite = plyIsWhite(N - 1, startColor);
    evalDisp[N] = { mate: 0, win: winnerWhite ? "w" : "b", plies: 0 };
    graphCp[N] = winnerWhite ? 100000 : -100000;
  }
  // (v0.3.8) 게임 전체 정확도 = h(n)을 그 진영이 둔 마지막 수까지(n=전체) 평가한 값 — 구간 정확도와
  // 완전히 같은 누적 계산이며, "전체 구간"이라는 특수 케이스일 뿐이다.
  return { moves, whiteAcc: newCumulativeAccuracy(wLoss, wSharp, wLoss.length, true, wKind), blackAcc: newCumulativeAccuracy(bLoss, bSharp, bLoss.length, true, bKind), evalWin: graphCp.map(winPctFromCp), evalCp: graphCp, evalDisp };
}
// (v0.2.1 기능) 수 체계 아이콘을 누르면 그 등급의 조건·설명을 말풍선으로 보여준다(나무위키 "체스닷컴" 수 등급 참고).
const QDESC = {
  brilliant: t("기물을 희생하면서도 포지션을 유리하게 이끄는, 찾기 어려운 최상의 수"),
  only: t("두지 않으면 포지션이 크게 나빠지는, 사실상 유일하게 좋은 수"),
  best: t("엔진이 계산한 그 포지션의 가장 좋은 수"),
  excellent: t("최선은 아니지만 평가치 손실이 거의 없는 훌륭한 수"),
  good: t("무난하게 좋은 수. 포지션을 크게 해치지 않음"),
  inaccuracy: t("더 나은 수가 있었던, 평가치 손실이 약간 있는 수"),
  miss: t("상대 실수로 생긴 기회를 살리지 못한 수"),
  mistake: t("평가치를 눈에 띄게 떨어뜨려 불리해진 수"),
  blunder: t("승패를 뒤집을 만큼 평가치를 크게 잃은 치명적인 실수"),
  book: t("정석(오프닝 이론)에 등록된 이론 수"),
  pending: t("엔진이 분석 중"),
};
// (디자인) chess.com 대국의 타임클래스를 한글 표기로 통일 — 프로필/집중분석의 대국 목록에서 공용.
export const TIME_CLASS_LABEL = { rapid: t("래피드"), blitz: t("블리츠"), bullet: t("불릿"), standard: t("스탠다드"), daily: t("일일") };
// (v0.8.2 렉 수정) Number.toLocaleString은 부를 때마다 숫자 형식기(Intl.NumberFormat)를 새로 만들어 느리다 — 숫자가 올라가는 연출이
//  프레임마다 부르므로(수 블록마다 2개) 휴대폰에서 눈에 띄는 시간을 먹었다. 형식기 하나를 만들어 두고 계속 쓴다.
const FMT_FULL = typeof Intl !== "undefined" ? new Intl.NumberFormat("en-US") : null;
export function fmtFull(n) { return n == null ? "-" : FMT_FULL ? FMT_FULL.format(Number(n)) : Number(n).toLocaleString("en-US"); }
export function moverEval(m, ply) {
  const sgn = ply % 2 === 0 ? 1 : -1;
  if (m.live) return (m.live.mate != null ? (mateWhiteWins(m.live.mate, m.live.win) ? 1e5 : -1e5) : m.live.cp) * sgn;
  if (m.evalCp != null) return m.evalCp * sgn;
  if (m.mate != null) return (m.mate > 0 ? 1e5 : -1e5) * sgn;
  return null;
}
function hasRealEval(m) { return !!m.live || m.evalCp != null || m.mate != null; }
// (v0.7.6) 수 키워드의 반복 판정용 — 수순(sans)에서 나온 모든 포지션의 배치 키. 표준 시작에서 재생한 마지막 보드가 지금 보드와 다르면(FEN 시작 등) 판정하지 않는다(null).
const _kwHistCache = new Map();
function keywordHistory(sans, board) {
  if (!sans || !sans.length || !board) return null;
  const key = sans.join(" ");
  if (_kwHistCache.has(key)) return _kwHistCache.get(key);
  let out = null;
  try {
    let b = startBoard(); const set = new Set([placementKey(b, "w")]);
    sans.forEach((s, i) => { const c = i % 2 === 0 ? "w" : "b"; b = applySan(b, s, c); set.add(placementKey(b, c === "w" ? "b" : "w")); });
    out = placementKey(b, sans.length % 2 === 0 ? "w" : "b") === placementKey(board, sans.length % 2 === 0 ? "w" : "b") ? set : null;
  } catch { out = null; }
  if (_kwHistCache.size > 64) _kwHistCache.clear();
  _kwHistCache.set(key, out);
  return out;
}
// kwPool(v0.7.8 BUG-180): 수 키워드의 형제 비교(날카로운 수 gap·유연한 수 nearBest·손실)에 쓸 후보 묶음 — 분석 탭은 이 포지션에서 지금까지 평가된 모든 수
//  (기준 전체/마스터 목록의 합집합)를 넘겨, 기준을 바꿔 목록이 달라져도 키워드가 같게 나오게 한다. 없으면 moves 자신.
// (v0.8.0) 수 키워드에 쓸 수 있는 확정 평가인지 — 엔진 탐색 도중의 임시 값(live.prov)은 아니다. liveOnly(라이브 분석 중)면 정적 스냅샷 평가도 아니다.
export function kwSettled(m, liveOnly) { return m.live ? !m.live.prov : !liveOnly; }
export function assignTiers(moves, ply, board, keyStr, sans, kwPool, kwOpts) {
  const liveOnly = !!(kwOpts && kwOpts.liveOnly);
  const color = ply % 2 === 0 ? "w" : "b";
  const evals = moves.map((m) => moverEval(m, ply)).filter((v) => v != null);
  const best = evals.length ? Math.max(...evals) : null;
  // 최선의 수는 반드시 1개 이하 — 평가치가 가장 높은 수(argmax)만 "엔진 1순위를 둔 수"(matched)로 친다. 그 수가 이론 수면
  // 최선은 어떤 수에도 붙지 않는다(이론 수는 아래에서 먼저 book으로 빠진다).
  let argmaxIdx = -1, argmaxVal = null;
  moves.forEach((m, i) => { const v = moverEval(m, ply); if (v != null && (argmaxVal == null || v > argmaxVal)) { argmaxVal = v; argmaxIdx = i; } });
  // (v0.5.9 BUG-037) 유일한 수 — 게임 리뷰와 같은 기준(2순위와 1.2점 이상 차이, gradeMoveKind)으로 매긴다. 2순위는 형제 수 중
  // 두 번째로 높은 평가치다. 예전엔 "나쁘지 않은 수가 정확히 1개, 나머지는 전부 부정확 이하"라는 다른 정의를 썼는데, 형제 수가
  // 승부가 기운 위치 완화(부정확→좋음)를 먼저 거쳐 좋은 수로 바뀌면 유일한 수가 사라졌다. 이론 수가 있는 위치, 아직 평가가 없는
  // 형제 수가 있는 동안에는 매기지 않는다(secondCp 모름).
  // 형제 수가 하나도 없으면(아직 후보가 1개만 들어온 경우 등) 2순위를 "없음"이 아니라 "모름"으로 둔다 — 유일한 수를 섣불리 매기지 않게.
  const anyBook = moves.some((m) => (keyStr != null ? (forceKindFor(keyStr, m.san) === "book" || isBookMoveAt(keyStr, m.san)) : !!m.book));
  const pendingSibling = moves.some((m) => moverEval(m, ply) == null);
  const others = moves.filter((_, i) => i !== argmaxIdx).map((m) => moverEval(m, ply)).filter((v) => v != null);
  const secondCp = anyBook || pendingSibling || !others.length ? undefined : Math.max(...others);
  // (v0.7.6, 사용자 요청) 모든 수 블록에 그 포지션을 분석한 자동 키워드(v0.7.8: 맞는 것 전부 kwAutoAll, 대표 kwAuto)를 붙인다 — lib/moveKeywords.js. 개발자 지정 키워드는 없앴다.
  //  형제 수 평가로 "날카로운 수"(이 수만 좋음: gap)·"유연한 수"(좋은 수가 여럿: nearBest)를, 수순으로 반복·대칭(history·prevSan)을 판단한다.
  // (v0.8.0, 사용자 요청) 키워드용 평가는 확정 값만(kwSettled) — 임시 값이면 kwPool의 같은 수의 마지막 확정 값, 그것도 없으면 "모름"(그 조건만 건너뜀).
  //  예전엔 낮은 depth의 흔들리는 값·다른 목록의 낡은 값이 섞여, 등급은 최선인데 키워드는 LOW-LEVEL인 모순이 생겼다.
  const poolBy = new Map((kwPool || []).filter((pm) => kwSettled(pm, liveOnly)).map((pm) => [stripSuffix(pm.san), pm]));
  const evs = moves.map((m) => { if (kwSettled(m, liveOnly)) return moverEval(m, ply); const pm = poolBy.get(stripSuffix(m.san)); return pm ? moverEval(pm, ply) : null; });
  const allEval = evs.every((v) => v != null);
  // 키워드용 비교 묶음 — 지금 목록 + kwPool(목록에 없는 수만 더함, 지금 목록의 최신 평가가 우선)
  const poolEv = new Map(moves.map((m, i) => [stripSuffix(m.san), evs[i]]));
  for (const [k, pm] of poolBy) { if (poolEv.get(k) == null) { const v = moverEval(pm, ply); if (v != null) poolEv.set(k, v); } }
  const poolVals = [...poolEv.values()].filter((v) => v != null);
  const kwBest = poolVals.length ? Math.max(...poolVals) : best;
  const nearBest = kwBest == null ? null : poolVals.filter((v) => kwBest - v <= 30).length;
  const history = keywordHistory(sans, board);
  const prevSan = sans && sans.length ? sans[sans.length - 1] : null;
  const withKw = (m, i, out) => {
    const mv = evs[i];
    const self = stripSuffix(m.san);
    const others = [...poolEv.entries()].filter(([k, v]) => k !== self && v != null).map(([, v]) => v);
    const gapCp = allEval && mv != null && others.length ? mv - Math.max(...others) : null;
    const kwAutoAll = autoMoveKeywords({ san: m.san, color, board, lossCp: mv != null && kwBest != null ? Math.max(0, kwBest - mv) : null, isBest: mv != null && kwBest != null && mv >= kwBest, gapCp, nearBest, evalCp: mv, kind: out.kind,
      adopt: m.allAdopt !== undefined ? m.allAdopt : m.adopt, masterAdopt: m.masterAdopt, masterTop: !!m.masterTop, book: !!out.book, name: m.name || null, prevSan, history, ply });   // (v0.7.8 BUG-180) 기준(전체/마스터)과 무관한 전체 채택률
    return { ...out, kwAuto: kwAutoAll[0], kwAutoAll };   // (v0.7.8, 사용자 요청) 조건에 맞는 키워드 전부 — kwAuto는 대표(첫) 키워드
  };
  return moves.map((m, i) => withKw(m, i, gradeTier(m, i)));
  function gradeTier(m, i) {
    const forced = keyStr != null ? forceKindFor(keyStr, m.san) : null;
    if (forced) return { ...m, kind: forced, book: forced === "book", forced: true };
    // (v0.5.6 버그 수정 BUG-015) 이론 판정은 isBookMoveAt 하나로 — 예전엔 여기만 스냅샷의 book 플래그만 봐서, 개발자가 추가한 이론 수
    // (treeAdds의 theory)가 트리엔 이론으로 들어가 있는데 등급은 이론이 아니게(계산 중·좋은 수 등) 매겨졌다.
    const isBook = keyStr != null ? isBookMoveAt(keyStr, m.san) : !!m.book;
    if (isBook) return { ...m, kind: "book", book: true };
    const mv = moverEval(m, ply);
    if (mv == null || best == null) return { ...m, kind: hasRealEval(m) ? "good" : "pending", book: false };
    const matched = i === argmaxIdx;
    const kind = gradeMoveKind({
      loss: best - mv, matched, bestCp: best, playedCp: mv, secondCp: matched ? secondCp : undefined,
      // 엔진 확인된 희생만(v0.5.9 BUG-038) — 확인 전엔 탁월로 치지 않고, 끝나면 호출부가 useSacConfirmTick으로 다시 그린다.
      isSac: () => !!(board && sans) && sacCheckSync(null, sans, m.san, color, board)(), priorSac: !!sans && ownPriorMoveWasSacrifice(sans, color),
      singleRecapture: () => { if (!sans) return false; const rc = recaptureFact(sans, m.san, color); return !!(rc && rc.onlyCandidate); }, san: m.san,
      repDraw: !!sans && isRepetitionDraw(sans, m.san, null),   // (v0.8.1) 이 수로 3회 동형 반복 무승부
    });
    return { ...m, kind: sans ? stickyBrilliant(null, sans, m.san, kind) : kind, book: false };   // (v0.7.8 BUG-177) depth가 바뀌어도 탁월 유지
  }
}
/* (UI2) 화면 폭에 맞춰 보드 크기를 산출 — 모바일에서 보드가 잘리지 않게 함 */
// (UI1) 세로로 긴 모바일 화면 여부 — 상단 헤더 크기/여백을 줄이는 데 사용
export function useNarrow(bp = 480) {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.innerWidth <= bp);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: " + bp + "px)");
    const onChange = () => setNarrow(mq.matches);
    onChange();
    if (mq.addEventListener) mq.addEventListener("change", onChange); else mq.addListener(onChange);
    return () => { if (mq.removeEventListener) mq.removeEventListener("change", onChange); else mq.removeListener(onChange); };
  }, [bp]);
  return narrow;
}
// (버그 수정, 사용자 제보) 예전엔 일반 useRef 객체를 돌려줬다 — 그 ref가 실제로 어떤 DOM 노드에
// "처음" 붙는 순간이, 이 hook의 useEffect가 도는 시점(컴포넌트 마운트 시점, deps=[max]라 그 뒤로는
// 다시 안 돎)보다 한참 뒤일 수 있다는 게 문제였다. 예를 들어 리뷰 페이지는 분석 대기 화면(그 안엔
// 이 ref가 붙을 보드 자체가 아직 없음)을 먼저 그리고, 분석이 끝난 뒤에야 실제 보드가 있는 화면으로
// 넘어간다 — 그 시점엔 이미 useEffect가 (ref.current가 null이던 그 순간에) 딱 한 번 실행되고 끝나
// 있어, ResizeObserver 자체가 아예 설치되지 못한 채 크기가 초기 추정값(320)에 영원히 멎어 있었다
// (모바일에선 320이 우연히 봐줄 만한 값이라 티가 안 났지만, 데스크톱처럼 훨씬 큰 컨테이너에서는
// 보드가 부자연스럽게 작게 고정되는 버그로 드러났다). 콜백 ref로 바꾸면 React가 그 DOM 노드를
// "실제로 붙이는 순간"(그게 언제든, 몇 번째 렌더든) 그 즉시 측정·관찰을 시작할 수 있어 이 순서
// 문제가 구조적으로 사라진다.
export function useBoardSize(max = 360, frame = 42) {
  const [size, setSize] = useState(Math.min(max, 320));
  const elRef = useRef(null);
  const roRef = useRef(null);
  const debounceRef = useRef(null);
  // (버그·모바일) Board 래퍼는 격자 바깥에 프레임(안쪽 여백 20 + 패딩 20 + 테두리 ~2 ≈ 42px)을 더한다.
  // 이 프레임을 빼지 않으면 board+프레임이 컨테이너를 넘쳐(모바일 가로 오버플로) 보드 오른쪽이 잘려 보였다.
  const measure = useCallback(() => {
    const FRAME = frame;   // 기본 42는 여유를 넉넉히 둔 값(실제 틀은 안쪽 여백 20 + 테두리 2 = 22). 폭을 더 쓰고 싶은 화면은 24까지 줄여 쓴다.
    const el = elRef.current; if (!el) return;
    const w = el.clientWidth; if (w <= 0) return;
    const next = Math.max(160, Math.floor((Math.min(max, w) - FRAME) / 8) * 8);
    // (버그 수정, 사용자 재제보) 값이 실제로 달라질 때만 setState한다 — 같은 값으로 다시 커밋해도
    // 화면에는 아무 차이가 없지만, 그 자체가 하위 트리를 한 번 더 리렌더시켜 또 다른 ResizeObserver
    // 콜백을 유발할 수 있다(연쇄 반응의 씨앗을 남기지 않기 위함).
    setSize((prev) => (prev === next ? prev : next));
  }, [max, frame]);
  // (버그 수정, 사용자 제보) 분석 탭에서 수를 둘 때마다 보드가 미세하게 커졌다 작아졌다 했다 — 한 수를
  // 두면 캡션·수 블록·정확도 표시 등 보드 옆·아래 요소들이 거의 같은 렌더 사이클 안에서 잇따라 자기
  // 크기를 바꾸는데, 그 각각의 중간 단계마다 ResizeObserver가 따로 콜백을 발화시켜(레이아웃이 완전히
  // 안정되기 전의) 일시적인 폭을 읽어버리는 경우가 있었다 — 이 폭이 8px 격자 경계 바로 근처에 있으면
  // Math.floor 결과가 그 중간 프레임 한 번만 다르게 나와, 눈에는 보드가 수를 둘 때마다 잠깐씩 크기가
  // "조금씩" 바뀌는 것처럼 보였다. ResizeObserver 콜백을 즉시 반영하지 않고 짧게 모아(debounce) 레이아웃이
  // 완전히 가라앉은 뒤의 최종 폭 하나만 반영하면 이 중간 프레임들이 걸러진다.
  // (버그 재보고 → 재조정) 하단 수 블록에 수 키워드 칩이 많이 뜨는 포지션일수록 이 흔들림이 다시
  // 보인다는 재제보 — 그런 포지션은 DOM이 더 크고 리렌더 단계도 더 늘어나(키워드 칩·통계 fetch
  // 도착 등이 서로 다른 시점에 겹쳐 들어옴) 100ms 안에 레이아웃이 다 가라앉지 못하고 debounce
  // 타이머가 만료돼 중간값을 커밋한 뒤 뒤늦게 최종값으로 한 번 더 바뀌는(=눈에 보이는 흔들림) 경우가
  // 있었다 — 여유를 더 둔다.
  const scheduleMeasure = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(measure, 220);
  }, [measure]);
  const setRef = useCallback((el) => {
    if (roRef.current) { roRef.current.disconnect(); roRef.current = null; }
    elRef.current = el;
    if (el) {
      measure(); // 첫 측정은 지연 없이 바로 반영해, 처음 그려질 때부터 정확한 크기로 보이게 한다.
      if (typeof ResizeObserver !== "undefined") { roRef.current = new ResizeObserver(scheduleMeasure); roRef.current.observe(el); }
    }
  }, [measure, scheduleMeasure]);
  useEffect(() => {
    window.addEventListener("resize", scheduleMeasure);
    return () => { window.removeEventListener("resize", scheduleMeasure); if (roRef.current) roRef.current.disconnect(); if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [scheduleMeasure]);
  return [size, setRef];
}
/* ============================================================ 잡힌 기물 · 기물 점수차 ============================================================ */
// (v0.2.0 기능) 시작 기물 수와 현재 보드에 남은 기물 수를 비교해 "상대가 잡은 기물"과 기물 점수
// 차이를 계산한다. 캐슬링·프로모션 등은 board 자체(2D 배열)에 이미 반영돼 있으므로 그대로 세면 된다.
const MATERIAL_START_COUNT = { P: 8, N: 2, B: 2, R: 2, Q: 1 };
function capturedInfo(board) {
  const have = { w: { P: 0, N: 0, B: 0, R: 0, Q: 0 }, b: { P: 0, N: 0, B: 0, R: 0, Q: 0 } };
  for (const row of board) for (const p of row) { if (p && p.t !== "K") have[p.c][p.t]++; }
  const byWhite = [], byBlack = []; // byWhite = 백이 잡은(사라진 흑) 기물들, byBlack = 흑이 잡은(사라진 백) 기물들
  let wVal = 0, bVal = 0;
  for (const t of ["Q", "R", "B", "N", "P"]) {
    wVal += have.w[t] * VAL[t]; bVal += have.b[t] * VAL[t];
    for (let i = 0; i < MATERIAL_START_COUNT[t] - have.b[t]; i++) byWhite.push(t);
    for (let i = 0; i < MATERIAL_START_COUNT[t] - have.w[t]; i++) byBlack.push(t);
  }
  return { byWhite, byBlack, diff: wVal - bVal };
}
// 점수 동등하면 diff===0이라 숫자가 아예 안 뜨고(요청사항), 유리한 쪽에서만 이 컴포넌트가 diff>0으로 호출된다.
// (v0.2.1 기능) player가 주어지면(리뷰 페이지처럼 실제 대국 정보가 있는 경우) 왼쪽에 아바타·닉네임·
// 레이팅을, 오른쪽에 잡힌 기물·기물 점수차를 표시한다 — 데이터가 없는 호출부(분석 탭 등)는 player를
// 안 넘기므로 잡힌 기물만 왼쪽 정렬로 그대로 보인다.
function CapturedRow({ pieces, color, diff, textColor, player }) {
  if (!pieces.length && !diff && !player) return null;
  const ORDER = { Q: 0, R: 1, B: 2, N: 3, P: 4 };
  const sorted = [...pieces].sort((a, b) => ORDER[a] - ORDER[b]);
  const material = (
    <div className="flex items-center" style={{ gap: 1 }}>
      {sorted.map((t, i) => <PieceGlyph key={i} type={t} color={color} size={16} />)}
      {diff > 0 && <span style={{ fontSize: 11.5, fontWeight: 800, color: textColor, marginLeft: 4, fontFamily: SITE_FONT }}>+{diff}</span>}
    </div>
  );
  if (!player) return <div className="flex items-center" style={{ gap: 8, minHeight: 20 }}>{material}</div>;
  return (
    <div className="flex items-center justify-between" style={{ gap: 8, minHeight: 20 }}>
      <span className="flex items-center" style={{ gap: 6, minWidth: 0 }}>
        <ReviewAvatar src={player.avatar} side={player.side} size={20} />
        <span style={{ fontSize: 11, fontWeight: 700, color: textColor, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{player.name}{player.rating != null ? " (" + player.rating + ")" : ""}</span>
      </span>
      {material}
    </div>
  );
}
// (v0.2.0 기능) 잡힌 기물·점수차 스트립을 위·아래에 얹은 Board 래퍼 — 분석 탭 메인 보드·리뷰
// 화면(모바일·데스크톱)에서 공용으로 쓴다. Board 자체의 prop 계약은 그대로 두고 감싸기만 한다.
// (v0.2.1 기능) topInfo/bottomInfo({name,rating})가 있으면 flip에 맞춰 위/아래 줄에 그대로 넘긴다 —
// 리뷰 페이지의 메인 보드에서만 실제 대국 데이터가 있을 때 사용하고, 없는 호출부는 undefined로 둔다.
// (v0.2.1 기능) leftOfBoard가 있으면(리뷰 페이지의 세로 평가치 막대) Board 자체의 왼쪽에만 나란히
// 놓는다 — 위아래 CapturedRow는 그대로 전체 폭을 쓰고, 막대는 오직 Board 높이에만 맞춰지므로
// 그 세로 중앙(0.0)이 항상 보드의 4·5행 사이에 온다. boardRef는 Board를 바로 감싸는 칸에 붙어,
// 모바일에서 useBoardSize가 (막대·잡힌 기물 줄이 아니라) 보드 몫의 실제 폭만 재도록 한다.
// (v0.2.3 UI) hideMaterial: 분석 탭 메인 보드처럼 잡힌 기물·기물 점수차를 아예 보여주지 않아야 하는
// 호출부용 — 리뷰 페이지는 기존대로 계속 표시한다(기본값 false).
export function BoardWithMaterial({ board, flip, textColor = "rgba(255,255,255,.7)", topInfo, bottomInfo, leftOfBoard, boardRef, hideMaterial, ...boardProps }) {
  const info = useMemo(() => capturedInfo(board), [board]);
  const top = flip
    ? { pieces: info.byWhite, color: "b", diff: Math.max(0, info.diff) }
    : { pieces: info.byBlack, color: "w", diff: Math.max(0, -info.diff) };
  const bottom = flip
    ? { pieces: info.byBlack, color: "w", diff: Math.max(0, -info.diff) }
    : { pieces: info.byWhite, color: "b", diff: Math.max(0, info.diff) };
  const boardEl = <Board board={board} flip={flip} {...boardProps} />;
  // (v0.2.1) 세로 평가치 막대가 있으면 프로필·잡힌 기물 줄을 막대(22)+간격(8)=30px만큼 들여, 막대가 아닌
  // 실제 체스보드에 좌우로 정렬한다.
  const capInset = leftOfBoard ? 30 : 0;
  return (
    <div>
      {!hideMaterial && <div style={{ marginLeft: capInset }}><CapturedRow pieces={top.pieces} color={top.color} diff={top.diff} textColor={textColor} player={topInfo} /></div>}
      {leftOfBoard ? (
        <div className="flex items-stretch" style={{ gap: 8 }}>
          {leftOfBoard}
          <div ref={boardRef} style={{ flex: 1, minWidth: 0 }}>{boardEl}</div>
        </div>
      ) : (boardRef ? <div ref={boardRef}>{boardEl}</div> : boardEl)}
      {!hideMaterial && <div style={{ marginLeft: capInset }}><CapturedRow pieces={bottom.pieces} color={bottom.color} diff={bottom.diff} textColor={textColor} player={bottomInfo} /></div>}
    </div>
  );
}
/* ============================================================ 보드 ============================================================ */
// (v0.2.6 기능) 퍼즐 3단계 힌트용 오버레이 — hintTo(1단계, 도착 칸 반짝임)·hintFrom(2단계, 움직일
// 기물 흔들림)·hintPathSq(3단계, 행마법 경로를 따라 순서대로 반짝이는 현재 칸)는 Board를 쓰는
// 다른 화면(분석 탭 등)에는 항상 undefined라 아무 영향이 없다.
// (버그 수정) hintPathProgress(0~1) — 경로 칸이 목적지에 얼마나 가까운지를 나타내, 그 칸의
// 그라데이션 오버레이 농도(opacity)를 정한다. 넘기지 않으면 항상 옅은 농도로 표시된다.
// (v0.2.7 버그 수정) 예전엔 radial-gradient(circle...)라 칸 모서리는 15% 농도까지 옅어져 정사각형
// 칸 안에 둥근 빛 덩어리 하나만 떠 있는 것처럼(원 모양) 보였다 — 칸 전체를 고르게 채우는 진한
// 금색 대각선 그라데이션으로 바꾸고, 아래 HINT_GOLD_GLOW(외곽 발광 box-shadow)를 더해 훨씬 강하게 빛나 보이게 한다.
const HINT_GOLD_GRADIENT = "linear-gradient(135deg, rgba(255,229,150,.98), rgba(216,163,58,.97))";
const HINT_GOLD_GLOW = "0 0 16px 5px rgba(255,196,64,.9), inset 0 0 10px rgba(255,255,255,.55)";
// (v0.5.5 기능, 사용자 요청) 수 등급 이펙트 — 탁월한 수·유일한 수·최선의 수를 두면(체스닷컴 게임 리뷰와 같은 연출) 도착 칸이 등급
// 색으로 진하게 덮이고 가운데에 큰 흰 기호(!!, !, ★)가, 오른쪽 위에 등급 이름 알약("탁월한 수")이 뜬다. 약 1.1초 뒤 알약이
// 오른쪽 위 원형 배지로 줄어들며 색이 바뀌고, 칸 색·큰 기호가 평소 하이라이트로 가라앉는다 — 끝 모습이 Board의 평소 배지와
// 같은 자리·크기라 이펙트가 사라져도 이어져 보인다. 설정 탭 "시각 효과"에서 끌 수 있다(VisualPrefsContext).
// (v0.6.3, 사용자 요청) 수 등급 이펙트 표시 범위(모두 / 탁월·유일만 / 끔) — 판정 로직은 src/lib/moveFxPrefs.js. moveFx(불리언)는 "이펙트를 하나라도 쓰는가"(= off가 아님)라,
// 대국 종료 이펙트처럼 등급과 무관한 곳은 그대로 이 값을 본다.
export { MOVE_FX_MODES, DEFAULT_MOVE_FX_MODE, normalizeMoveFxMode, moveFxModeFromSaved, moveFxKindOn };
export const VisualPrefsContext = createContext({ moveFx: true, moveFxMode: DEFAULT_MOVE_FX_MODE });
// (v0.5.6) 가운데 큰 기호는 글꼴 문자(!!)·lucide 별 대신, 수 체계 아이콘 PNG에서 흰 기호만 그대로 떼어낸 이미지(public/move-fx/)를
// 쓴다 — 아이콘과 모양이 똑같다. 이미지는 기호에 딱 맞게 잘라 정사각형 가운데에 둔 것이고, glyph는 그 한 변이 칸의 몇 배인지다
// (원래 아이콘 속 비율 0.632·0.653을 그대로 유지해 !!·!·★의 상대 크기가 아이콘과 같다).
export const MOVE_FX = {
  brilliant: { label: t("탁월한 수"), src: "/move-fx/brilliant.png", glyph: 0.6 },
  only: { label: t("유일한 수"), src: "/move-fx/only.png", glyph: 0.6 },
  best: { label: t("최선의 수"), src: "/move-fx/best.png", glyph: 0.62 },
  // (v0.6.3, 사용자 요청) 나머지 등급도 같은 형식(등급 색 칸 + 큰 흰 기호 + 이름 알약 → 배지). 기호 이미지는 scripts/build-move-fx-glyphs.py가
  // 수 체계 아이콘에서 떼어 만들고, glyph(기호 한 변 ÷ 칸)는 그 스크립트가 출력한 아이콘 속 비율 × 0.95다.
  excellent: { label: t("우수한 수"), src: "/move-fx/excellent.png", glyph: 0.55 },
  good: { label: t("좋은 수"), src: "/move-fx/good.png", glyph: 0.66 },
  book: { label: t("이론"), src: "/move-fx/book.png", glyph: 0.63 },
  inaccuracy: { label: t("부정확"), src: "/move-fx/inaccuracy.png", glyph: 0.6 },
  mistake: { label: t("실수"), src: "/move-fx/mistake.png", glyph: 0.6 },
  miss: { label: t("놓친 수"), src: "/move-fx/miss.png", glyph: 0.54 },
  blunder: { label: t("블런더"), src: "/move-fx/blunder.png", glyph: 0.63 },
};
// 이펙트는 1.3초만 뜨므로 처음 재생 때 이미지를 받느라 기호가 빠지지 않게 미리 받아 둔다(세 장 합쳐 약 22KB).
if (typeof window !== "undefined") Object.values(MOVE_FX).forEach((d) => { const im = new Image(); im.src = d.src; });
// (v0.5.6, 사용자 요청 "조금만 빠르게") 1.34초 → 1.08초(약 20% 단축).
const MOVE_FX_IN = 0.1, MOVE_FX_HOLD = 0.9, MOVE_FX_END = 1.08;   // 초 — 나타남 / 알약이 배지로 줄어들기 시작 / 끝
export const MOVE_FX_MS = Math.round(MOVE_FX_END * 1000) + 40;
// 알약 폭 — 글자 폭을 캔버스로 재서 글자에 딱 맞춘다(재지 못하면 글자 수로 어림).
let moveFxCanvas = null;
function moveFxTextWidth(text, fs) {
  try {
    moveFxCanvas = moveFxCanvas || document.createElement("canvas");
    const g = moveFxCanvas.getContext("2d");
    g.font = "900 " + fs + "px " + SITE_FONT;
    return g.measureText(text).width * 0.98;
  } catch { return text.length * fs; }
}
// 칸을 덮는 진한 등급 색은 기물 위에 깔렸다가 끝에서 사라진다 — 끝난 뒤의 옅은 칸 색(기물 아래)은 호출부가 따로 깐다.
// cell: 칸 한 변(px). vc·vr: 화면상 열·줄(0~7) — 오른쪽 가장자리 칸에선 알약을 왼쪽으로 펼치고, 맨 윗줄에서 보드 밖이 잘리는
// 보드(clipTop)에선 알약·배지를 칸 안으로 내린다.
export function MoveClassFx({ kind, cell, vc = 0, vr = 0, clipTop = false }) {
  const def = MOVE_FX[kind];
  const color = QCOLOR[kind];
  if (!def || !color) return null;
  return (
    <SquareFx color={color} label={def.label} cell={cell} vc={vc} vr={vr} clipTop={clipTop} badge={badgeIcon(kind, cell * 0.38)}
      glyph={/* 아이콘처럼 기호 바로 아래로 짧게 떨어지는 진한 그림자를 준다. */
        <img src={def.src} alt="" draggable={false} width={cell * def.glyph} height={cell * def.glyph}
          style={{ display: "block", filter: "drop-shadow(0 " + Math.max(1, cell * 0.022).toFixed(1) + "px 0 rgba(0,0,0,.28))" }} />} />
  );
}
// (v0.5.6) 칸 이펙트 공통 틀 — 수 등급 이펙트(MoveClassFx)와 대국 종료 이펙트(GameEndFx)가 함께 쓴다. 칸을 color로 진하게 덮고
// 가운데에 큰 glyph, 오른쪽 위에 label 알약을 띄웠다가, 알약이 badge를 담은 원형 배지로 줄어든다. timing: [나타남, 유지 끝, 전체](초).
// (v0.5.6 성능, 사용자 제보 "모션이 덜 부드럽다") framer-motion은 opacity·transform(문자열)·clipPath·filter만 브라우저 합성기(WAAPI,
// GPU)로 돌리고, 그 밖의 값(left·width·backgroundColor, 그리고 x·scale 같은 개별 transform)은 매 프레임 JS로 계산한다. 예전엔
// 알약을 left·width·backgroundColor로 줄여, 엔진 평가로 보드가 자주 다시 그려지는 동안 프레임이 밀려 끊겨 보였다. 이제 모든 움직임을
// 합성기 값으로만 만든다 — 알약은 폭을 고정한 채 clipPath로 오른쪽 끝 원만 남기고 transform으로 배지 자리까지 옮기며, 색 변화는
// 흰 알약 위에 등급 색 층을 opacity로 겹친다. 그림자는 clipPath에 잘리지 않도록 바깥 래퍼의 drop-shadow로 준다.
const FX_EASE = [0.4, 0, 0.2, 1];
// 합성기(WAAPI)로 도는 키프레임 애니메이션에 ease를 하나만 주면 framer가 그 곡선을 "전체 타임라인"에 걸어 times가 틀어진다(구간
// 비율이 휘어 기호가 일찍 사라지는 등) — 구간마다 같은 곡선을 주도록 키프레임 수 - 1개짜리 배열로 넘긴다.
export const fxEase = (n, e = FX_EASE) => Array.from({ length: n - 1 }, () => e);
function SquareFx({ color, label, labelColor, glyph, badge, cell, vc = 0, vr = 0, clipTop = false, timing = [MOVE_FX_IN, MOVE_FX_HOLD, MOVE_FX_END] }) {
  const D = timing[2], a = timing[0] / D, b = timing[1] / D;
  const bs = cell * 0.44 + 4;                     // 배지 바깥 지름(테두리 포함) — Board 평소 배지와 같다
  const top = clipTop && vr === 0 ? cell * 0.03 : -cell * 0.18;
  const badgeLeft = clipTop && vc === 7 ? cell - bs - cell * 0.03 : cell * 1.18 - bs;
  const fs = Math.max(9, cell * 0.22), padX = cell * 0.17;
  const pillW = Math.max(bs, moveFxTextWidth(label, fs) + padX * 2);
  const pillLeft = vc >= 5 ? badgeLeft + bs - pillW : cell * 0.3;
  const cut = (pillW - bs).toFixed(2);
  const shift = (badgeLeft - (pillLeft + pillW - bs)).toFixed(2);   // 알약 오른쪽 끝 원 → 배지 자리
  const clipOpen = "inset(0px 0px 0px 0px round 999px)", clipBadge = "inset(0px 0px 0px " + cut + "px round 999px)";
  const tf = (x, sc) => "translateX(" + x + "px) scale(" + sc + ")";
  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, zIndex: 7, pointerEvents: "none" }}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: [0, 0.9, 0.9, 0] }} transition={{ duration: D, times: [0, a, b, 1], ease: fxEase(4, "easeOut") }}
        style={{ position: "absolute", inset: 0, background: color, willChange: "opacity" }} />
      <motion.div initial={{ opacity: 0, transform: "scale(0.5)" }} animate={{ opacity: [0, 1, 1, 0, 0], transform: ["scale(0.5)", "scale(1)", "scale(1)", "scale(0.8)", "scale(0.8)"] }}
        transition={{ duration: D, times: [0, a, b, b + 0.08, 1], ease: [[0.2, 0.9, 0.3, 1.15], "linear", "easeIn", "linear"] }}
        style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", willChange: "transform, opacity" }}>
        {glyph}
      </motion.div>
      <div style={{ position: "absolute", left: pillLeft, top, width: pillW, height: bs, zIndex: 2, filter: "drop-shadow(0 2px 3px rgba(0,0,0,.33))" }}>
        <motion.div initial={{ opacity: 0, transform: tf(0, 0.6), clipPath: clipOpen }}
          animate={{ opacity: [0, 1, 1, 1], transform: [tf(0, 0.6), tf(0, 1), tf(0, 1), tf(shift, 1)], clipPath: [clipOpen, clipOpen, clipOpen, clipBadge] }}
          transition={{ duration: D, times: [0, a, b, 1], ease: fxEase(4) }}
          style={{ position: "absolute", inset: 0, borderRadius: 999, background: "#fff", overflow: "hidden", transformOrigin: vc >= 5 ? "100% 50%" : "0% 50%", willChange: "transform, clip-path, opacity" }}>
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 1] }} transition={{ duration: D, times: [0, b, 1], ease: fxEase(3) }}
            style={{ position: "absolute", inset: 2, borderRadius: 999, background: color }} />
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0, 0] }} transition={{ duration: D, times: [0, a, b, b + 0.05, 1], ease: fxEase(5, "linear") }}
            style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: labelColor || color, fontSize: fs, fontWeight: 900, whiteSpace: "nowrap", fontFamily: SITE_FONT, letterSpacing: "-0.02em" }}>{label}</motion.span>
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 1] }} transition={{ duration: D, times: [0, b + 0.1, 1], ease: fxEase(3, "linear") }}
            style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: bs, display: "flex", alignItems: "center", justifyContent: "center" }}>{badge}</motion.span>
        </motion.div>
      </div>
    </div>
  );
}
// ---- (v0.5.6, 사용자 요청 — chess.com 대국 종료 연출 참고) 대국 종료 이펙트 ----
// 체크메이트: 진 킹 칸은 빨강 + 큰 "#" + "체크메이트" 알약 → 빨간 배지, 이긴 킹 칸은 초록 + 큰 흰 왕관 + "승자"
// 알약 → 초록 배지. 스테일메이트·3회 동형 반복: 두 킹 칸 모두 회색 + 큰 "½" + "스테일메이트"/"3회 동형" 알약 → 회색 ½ 배지.
// 이펙트가 끝나면 배지는 두 킹 칸 오른쪽 위에 그대로 남는다(GameEndBadge).
export const GAME_END_COLOR = { mate: "#DD4B3E", win: "#7FB14B", draw: "#9A948C" };
const GAME_END_IN = 0.14, GAME_END_HOLD = 1.25, GAME_END_END = 1.5;
export const GAME_END_MS = Math.round(GAME_END_END * 1000) + 60;
export const END_FX_GAP_MS = 450, END_FX_WAIT_MS = 2500;
// (v0.5.6, 사용자 요청) 체크메이트 기호는 그냥 "#" 문자로(무승부의 "½"와 같은 모양).
function MateGlyph({ size, color = "#fff" }) {
  return <span style={{ display: "block", color, fontSize: size, fontWeight: 900, lineHeight: 1, fontFamily: "'Nunito', 'Arial Black', " + SITE_FONT, textShadow: "0 1px 0 rgba(0,0,0,.2)" }}>#</span>;
}
function HalfGlyph({ size, color = "#fff" }) {
  return <span style={{ display: "block", color, fontSize: Math.round(size * 0.62), fontWeight: 900, lineHeight: 1, fontFamily: "'Nunito', 'Arial Black', " + SITE_FONT, letterSpacing: "-0.04em", textShadow: "0 1px 0 rgba(0,0,0,.2)" }}>0.5</span>;
}
function gameEndRole(endFx, pieceColor) {
  if (!endFx) return null;
  if (endFx.kind === "checkmate") return pieceColor === endFx.loser ? "mate" : "win";
  if (endFx.kind === "stalemate" || endFx.kind === "threefold") return "draw";
  return null;
}
function gameEndBadgeIcon(role, px) {
  if (role === "mate") return <MateGlyph size={px * 0.8} />;
  if (role === "win") return <Crown size={px * 0.78} color="#fff" fill="#fff" strokeWidth={1.6} />;
  return <HalfGlyph size={px * 0.78} />;
}
export function GameEndFx({ role, endFx, cell, vc, vr, clipTop }) {
  const color = GAME_END_COLOR[role];
  const label = role === "mate" ? t("체크메이트") : role === "win" ? t("승자") : endFx.kind === "stalemate" ? t("스테일메이트") : t("3회 동형");
  const glyph = role === "mate" ? <MateGlyph size={cell * 0.62} />
    : role === "win" ? <Crown size={cell * 0.6} color="#fff" fill="#fff" strokeWidth={1.4} style={{ filter: "drop-shadow(0 1px 0 rgba(0,0,0,.25))" }} />
    : <HalfGlyph size={cell * 0.62} />;
  return <SquareFx color={color} label={label} labelColor={role === "draw" ? "#6F6962" : color} glyph={glyph} badge={gameEndBadgeIcon(role, cell * 0.38)}
    cell={cell} vc={vc} vr={vr} clipTop={clipTop} timing={[GAME_END_IN, GAME_END_HOLD, GAME_END_END]} />;
}
// 이펙트가 끝난 뒤 킹 칸 오른쪽 위에 남는 배지(수 등급 배지와 같은 자리·크기).
// left: 마지막 수를 킹이 둬서 오른쪽 위에 수 등급 배지가 이미 있으면 왼쪽 위로 옮긴다.
function GameEndBadge({ role, cell, left }) {
  return (
    <div aria-hidden="true" style={{ position: "absolute", top: -cell * 0.18, [left ? "left" : "right"]: -cell * 0.18, width: cell * 0.44, height: cell * 0.44, borderRadius: "50%", background: GAME_END_COLOR[role], display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #fff", boxShadow: "0 2px 5px rgba(0,0,0,.55)", pointerEvents: "none", zIndex: 6 }}>
      {gameEndBadgeIcon(role, cell * 0.38)}
    </div>
  );
}
// (v0.7.2) 기물 이동 오버레이 — 리뷰의 전술·위협 연출이 "이 수로 기물이 출발 칸에서 도착 칸으로 움직이는" 모습을 보여 줄 때 쓴다.
// slide = { from:[r,c], to:[r,c], piece:{t,c}, key, ms }. 호출부는 출발 칸의 기물을 뺀 보드를 넘기고, 이 오버레이가 그 기물을 미끄러뜨린다.
// (v0.7.3 버그 수정) 전술 연출에서 기물이 칸 정중앙으로 가지 않고 크기도 평소 기물과 달랐다. 원인 둘:
//  ① 위치를 size로 계산한 고정 픽셀(cell*열)로 잡았는데, 실제 격자 폭은 size와 다르다(좌표·평가치 막대 여백, maxWidth:100% 축소) —
//     그만큼 열이 갈수록 어긋나 칸 중앙을 벗어났다(화살표는 17차에 칸 단위 viewBox로 고쳤지만 이 기물만 픽셀이었다).
//  ② 크기를 cell*0.86으로 그려, 보드 위의 일반 기물(cell*0.74)보다 16% 컸다.
// 이제 위치는 칸 한 개 크기(12.5%)의 상자를 퍼센트 translate로 옮기고(실제 렌더 폭과 무관), 기물 크기는 일반 기물과 같은 값(pieceSize)을 받는다.
function SlidePiece({ slide, flip, pieceSize, pieceSkin }) {
  const [go, setGo] = useState(false);
  useLayoutEffect(() => {
    setGo(false); let r1 = 0, r2 = 0;
    r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setGo(true)); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [slide.key]);
  const pos = ([r, c]) => { const [vr, vc] = flip ? [7 - r, 7 - c] : [r, c]; return [vc * 100, vr * 100]; };
  const [x0, y0] = pos(slide.from), [x1, y1] = pos(slide.to);
  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 18 }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: "12.5%", height: "12.5%", display: "flex", alignItems: "center", justifyContent: "center",
        transform: "translate(" + (go ? x1 : x0) + "%," + (go ? y1 : y0) + "%)", transition: go ? "transform " + (slide.ms || 520) + "ms cubic-bezier(.22,.9,.32,1)" : "none", filter: "drop-shadow(0 6px 10px rgba(0,0,0,.5))" }}>
        <PieceGlyph type={slide.piece.t} color={slide.piece.c} size={pieceSize} pieceSkin={pieceSkin} />
      </div>
    </div>
  );
}
export function Board({ board, flip, size = 336, arrows = [], haloSquares = [], slideMove, legalTargets = [], selected, onSquareClick, onPieceDrag, onDrop, onMove, evalCp, evalDepth, showCoords = true, showEval = true, interactive = true, lastQ, wrongAt, boardSkin, pieceSkin, belowEval, hintTo, hintFrom, hintPathSq, hintPathProgress, gridRef: externalGridRef, reserveEvalGap = false, endFx }) {
  const haloSet = useMemo(() => new Set((haloSquares || []).map(([r, c]) => r + "," + c)), [haloSquares]);
  const ctx = useContext(SkinContext);
  const sk = BOARD_SKINS[boardSkin || ctx.boardSkin] || BOARD_SKINS.classic;
  // (v0.2.2 UX#4) 그랜드마스터 보드 스킨에만 주기적으로 지나가는 광택(빛 sweep)을 얹는다.
  const isGmBoard = (boardSkin || ctx.boardSkin) === "grandmaster";
  const effPieceSkin = pieceSkin || ctx.pieceSkin;
  const cell = Math.floor(size / 8);
  const inner = cell * 8;
  const rows = flip ? [...board].reverse().map((r) => [...r].reverse()) : board;
  const tx = (r, c) => (flip ? [7 - r, 7 - c] : [r, c]);
  const px = (r, c) => { const [vr, vc] = flip ? [7 - r, 7 - c] : [r, c]; return [vc * cell + cell / 2, vr * cell + cell / 2]; };
  const targetSet = new Set(legalTargets.map(([r, c]) => r + "," + c));
  // (v0.5.5) 수 등급 이펙트 — lastQ가 탁월·유일·최선으로 새로 바뀌면 한 번 재생한다(처음 그려질 때는 재생하지 않는다).
  // (v0.5.7, 사용자 요청) 예전엔 보드가 바뀐 직후면 출발 칸에서 기물이 미끄러져 들어오는 연출(MoveFxSlide)을 함께 재생했다 —
  // 사용자가 직접 둔 수는 기물이 이미 도착 칸에 놓인 뒤라, 같은 이동을 한 번 더 보여 줘 어색했다. 이동 연출을 빼고 칸 이펙트만 재생한다.
  const { moveFx: moveFxOn, moveFxMode } = useContext(VisualPrefsContext);
  const lastQKey = lastQ && lastQ.to ? lastQ.to[0] + "," + lastQ.to[1] + ":" + lastQ.kind : "";
  const [moveFxState, setMoveFxState] = useState(null); // { id, to, kind }
  // (v0.5.6) 대국 종료 이펙트 — endFx({ kind: "checkmate", loser } | { kind: "stalemate" | "threefold" })가 새로 생기면 두 킹 칸에서
  // 한 번 재생하고(처음 그려질 때부터 있던 종료는 재생 없이 배지만), 끝나면 배지만 남긴다. 재생 여부는 수 등급 이펙트와 같은 설정을 따른다.
  // (v0.5.6, 사용자 요청) 마지막 수의 수 등급 이펙트가 먼저 끝까지 재생되고, 잠시(END_FX_GAP_MS) 쉰 뒤에 종료 이펙트가 재생된다.
  // 등급이 아직 계산 중("pending")이면 최대 END_FX_WAIT_MS까지 기다린다. 기다리는 동안 킹 칸에는 배지도 그리지 않는다(endPending).
  const endKey = endFx && endFx.kind ? endFx.kind + ":" + (endFx.loser || "") : "";
  const endKeyRef = useRef(undefined);
  const [endAnimId, setEndAnimId] = useState(null);
  const [endPending, setEndPending] = useState(null); // 종료가 정해진 시각(ms) — 재생 대기 중
  useLayoutEffect(() => {
    const prev = endKeyRef.current;
    endKeyRef.current = endKey;
    if (!endKey) { setEndAnimId(null); setEndPending(null); return; }
    if (prev === undefined || prev === endKey) return;
    setEndAnimId(null);
    setEndPending(moveFxOn ? Date.now() : null);
  }, [endKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastQPending = !!(lastQ && lastQ.kind === "pending");
  useEffect(() => {
    if (!endPending || moveFxState) return undefined;          // 수 등급 이펙트가 재생 중이면 끝날 때(moveFxState → null)까지 기다린다
    const waitGrade = lastQPending && Date.now() - endPending < END_FX_WAIT_MS;
    const t = setTimeout(() => {
      if (waitGrade) { setEndPending((v) => (v ? v - 1 : v)); return; } // 다시 확인(값을 살짝 바꿔 effect를 다시 돌린다)
      setEndPending(null); setEndAnimId(Date.now());
    }, waitGrade ? 150 : END_FX_GAP_MS);
    return () => clearTimeout(t);
  }, [endPending, moveFxState, lastQPending]);
  useEffect(() => {
    if (!endAnimId) return undefined;
    const t = setTimeout(() => setEndAnimId(null), GAME_END_MS);
    return () => clearTimeout(t);
  }, [endAnimId]);
  // (v0.8.6 렉 수정, 사용자 요청) 수 등급 이펙트 시작을 layout effect의 setState(보드만 한 번 더 그리는 별도 커밋, 칠하기 전 동기)에서
  //  "렌더 중 이전 값과 비교해 state 조정"으로 옮겼다 — 같은 렌더 안에서 다시 계산돼 수를 둘 때 커밋이 하나 줄어든다.
  //  처음 그려질 때는 재생하지 않고(fxKey 초기값 = 지금 값), 등급이 비면("") 진행 중인 이펙트를 그대로 둔다(예전과 같은 규칙).
  // (v0.5.6 버그 수정 BUG-009·010) 켜고 끄는 건 설정 탭 토글만 정한다(기기의 "애니메이션 줄이기"는 보지 않는다).
  const [fxKey, setFxKey] = useState(lastQKey);
  if (fxKey !== lastQKey) {
    setFxKey(lastQKey);
    if (lastQKey) setMoveFxState(!moveFxOn || !moveFxKindOn(moveFxMode, lastQ.kind) ? null : { id: Date.now(), to: lastQ.to, kind: lastQ.kind });
  }
  useEffect(() => {
    if (!moveFxState) return undefined;
    const t = setTimeout(() => setMoveFxState(null), MOVE_FX_MS);
    return () => clearTimeout(t);
  }, [moveFxState]);
  // (v0.3.0 기능) 모바일 드래그 무브 — 기물의 draggable(네이티브 HTML5 드래그)은 터치에서 아예
  // 동작하지 않는다(dragstart/drop 이벤트가 터치로는 발생하지 않음). 그래서 지금까지 모바일에서는
  // 탭으로 선택 → 탭으로 목적지 지정만 가능했다. 마우스·터치·펜을 모두 아우르는 Pointer Events로
  // 직접 드래그를 구현해, 기물을 손가락으로 집어 옮기는 제스처를 desktop 마우스 드래그와 동일하게
  // onPieceDrag/onDrop 콜백으로 연결한다(호출부는 손댈 필요 없음 — 기존 prop 그대로 재사용).
  const gridRef = useRef(null);
  // (v0.5.4 버그 수정, 사용자 제보 "분석 탭 FEN 모드를 종료하면 사이트가 먹통") 격자 ref 콜백을 렌더마다
  // 새로 만들면 React가 매 커밋마다 옛 콜백(null)→새 콜백(el)을 다시 불러, externalGridRef가 state setter
  // (setPromoGridEl 등)인 곳에서는 null→el로 state가 매번 두 번 바뀌며 다시 렌더를 불렀다 — FEN 모드 종료처럼
  // 여러 state가 한꺼번에 바뀌는 순간 이 되먹임이 끝나지 않아 "Maximum update depth exceeded"로 화면이
  // 멈췄다. 콜백을 고정해 요소가 실제로 붙거나 떨어질 때만 불리게 한다.
  const externalGridRefRef = useRef(externalGridRef);
  externalGridRefRef.current = externalGridRef;
  const setGridEl = useCallback((el) => {
    gridRef.current = el;
    const ext = externalGridRefRef.current;
    if (typeof ext === "function") ext(el); else if (ext) ext.current = el;
  }, []);
  // externalGridRef 자체가 바뀌면(드묾) 이미 붙어 있는 요소를 새 쪽에도 한 번 알려 준다.
  useEffect(() => {
    if (!gridRef.current || !externalGridRef) return;
    if (typeof externalGridRef === "function") externalGridRef(gridRef.current); else externalGridRef.current = gridRef.current;
  }, [externalGridRef]);
  const dragStartRef = useRef(null);       // { r, c, x, y } — pointerdown 시점
  const suppressClickRef = useRef(false);  // 드래그가 실제로 일어났으면 뒤이어 오는 합성 click을 무시
  // (v0.3.9 버그 수정) 사용자 신고 "기물이 너무 무겁게 끌려온다" — ptrDrag에 손가락 좌표(x,y)까지
  // 담아 pointermove마다(초당 수십 번) setState로 갱신하고 있었다. React state 변경은 이 Board
  // 컴포넌트 전체(8x8 칸·기물·화살표 SVG 등)를 매번 다시 렌더링시키므로, 손가락이 움직일 때마다
  // 보드 전체가 통째로 재조정(reconciliation)돼 고스트가 눈에 띄게 뒤처져 따라오고(무겁게 느껴짐),
  // 메인 스레드가 그 렌더링으로 바빠 실제 pointer 이벤트 처리·판정까지 밀리는 부작용까지 있었다 —
  // "근처에 끌고 와서 놓아도 착수가 안 된다"는 신고의 실제 원인 중 하나로 보인다(고스트가 시각적으로
  // 뒤처지니 사용자가 놓는 시점을 실제 손가락 위치와 다르게 판단하게 되는 것도 한몫한다). ptrDrag는
  // 이제 "어느 칸을 드래그 중인지"(r,c, 원본 기물 옅게 표시용)만 담고, 드래그 임계값을 넘는 그
  // 순간에만 딱 한 번 setState한다 — 그 이후 손가락 좌표는 ghostPosRef(순수 ref)에만 쓰고, 고스트
  // DOM 엘리먼트(ghostElRef)의 style.left/top을 pointermove 핸들러에서 직접 갱신해(React 렌더링을
  // 거치지 않는 명령형 DOM 조작) 60fps로 부드럽게 따라오면서도 보드 전체는 다시 그리지 않는다.
  const [ptrDrag, setPtrDrag] = useState(null); // { r, c } — 드래그 임계값을 넘겼을 때만 채워짐(고스트 존재 여부·원본 기물 딤 처리용)
  const ghostPosRef = useRef({ x: 0, y: 0 });    // 최신 손가락 좌표 — React state를 거치지 않는다
  const ghostElRef = useRef(null);               // 고스트 DOM 엘리먼트 — pointermove마다 직접 style을 갱신
  // (사용자 요청) 드래그 인식을 조금 더 빠르게(더 적은 이동만으로 탭과 구분) 하기 위해 5px→4px로
  // 살짝 낮췄다 — 단순 탭(거의 0px 이동)과는 여전히 뚜렷이 구분되면서, 드래그 의도를 더 일찍 반응한다.
  // (v0.3.9 재조정, 정정 → 재재조정, 재정정) 이 값을 올렸다 내렸다 했는데 방향 자체가 잘못됐었다 —
  // DRAG_THRESHOLD는 "드래그를 시작한 걸로 인식하는 데 필요한 최소 이동 거리"라, 이 값을 올리면
  // 짧고 가볍게(대충) 툭 옮기는 드래그일수록 오히려 이 문턱을 못 넘어 아예 드래그로 인식되지 않고
  // 무시된다(사용자가 실제로 "오히려 더 안 된다"고 재신고한 원인) — "대충 움직여도 잘 되게"는
  // 드래그 "시작"은 최대한 쉽게(문턱을 낮게), 드래그 "종료 지점" 판정만 관대하게(DROP_TOLERANCE·
  // DRAG_LOOKAHEAD_MS를 높게) 조정해야 하는, 서로 반대 방향인 두 값이었다. 재요청으로 두 지점 모두
  // 지금보다 훨씬 더 관대하게 — 시작 문턱은 1px까지 더 내린다(사실상 손이 닿는 순간 바로 드래그로
  // 반응).
  const DRAG_THRESHOLD = 1;
  // (사용자 요청) "빠르고 부정확하게 드래그해도 인식되도록" — 예전엔 손을 뗀 지점이 보드 칸 안에
  // 정확히 들어와야만 그 칸으로 인식하고, 조금이라도 벗어나면(빠른 드래그일수록 흔함 — 손가락이
  // 목표 칸을 살짝 지나치거나, pointermove 샘플링 간격 때문에 마지막 좌표가 칸 경계 바로 밖에서
  // 잡힘) 제자리로 취소됐다. 보드 가장자리 바깥으로 칸 하나의 40%만큼은 허용 오차로 두고, 그 안에서
  // 벗어난 지점은 가장 가까운 칸으로 스냅한다 — 그보다 훨씬 많이 벗어나면(보드 밖 다른 UI를 누른
  // 경우) 여전히 취소로 처리한다. (v0.3.9 재조정) "대충 움직여도 잘 움직여지게" 더 둔감히 — 40%에서
  // 70%로 넓힌다. (v0.3.9 재재조정 → 재요청) 이건 보드 "가장자리 바깥"에만 적용되는 관용치라(칸과
  // 칸 사이 내부 경계와는 무관 — 보드 밖은 그 이상 더 벗어날 다음 칸이 없으므로 계속 키워도
  // 모호해지지 않는다) 재요청대로 한 칸을 넘어(120%) 더 넓힌다.
  const DROP_TOLERANCE = 1.2 / 8;
  const squareFromClient = (clientX, clientY) => {
    const el = gridRef.current; if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const relX = (clientX - rect.left) / rect.width, relY = (clientY - rect.top) / rect.height;
    if (relX < -DROP_TOLERANCE || relX >= 1 + DROP_TOLERANCE || relY < -DROP_TOLERANCE || relY >= 1 + DROP_TOLERANCE) return null;
    const clampedX = Math.min(1 - 1e-6, Math.max(0, relX)), clampedY = Math.min(1 - 1e-6, Math.max(0, relY));
    const vc = Math.min(7, Math.max(0, Math.floor(clampedX * 8))), vr = Math.min(7, Math.max(0, Math.floor(clampedY * 8)));
    return flip ? [7 - vr, 7 - vc] : [vr, vc];
  };
  // (사용자 요청 → 여러 차례 재조정 → v0.3.9 재설계) 드래그 무브 성공률·조작감 개선의 역사 — 처음엔
  // 손을 뗀 좌표를 속도 방향으로 짧게 밀어서(외삽) 그 지점이 속한 칸 하나를 찾는 방식이었다(45ms →
  // 100 → 150 → 250ms, 클램프도 반 칸 → 1칸까지 계속 키움). 매번 "그래도 안 된다"는 재신고가
  // 이어져 원인을 다시 보니 진짜 병목은 고스트 렌더링(위 moveGhostTo 참고)이었고, 그걸 고친 뒤로는
  // 외삽이 크면 오히려 엉뚱한 칸으로 착수를 시도해 조용히 취소되는 부작용만 컸다. 이제는 "한 지점을
  // 밀어서 찾기" 대신 아래 resolveDropSquare가 진행 방향의 후보 칸 자체를 몇 개 두고 직접 채점한다.
  const onPiecePointerDown = (e, r, c) => {
    if (!interactive || !onPieceDrag) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
    dragStartRef.current = { r, c, x: e.clientX, y: e.clientY, hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
    onPieceDrag([r, c]);
  };
  // 고스트 DOM을 pointermove에서 직접(React 렌더링 없이) 옮긴다 — Board 그리드는 position:relative라
  // 그리드 기준 상대좌표로 변환해야 한다(고스트가 fixed가 아니라 그리드 내부 absolute이므로).
  const moveGhostTo = (clientX, clientY) => {
    ghostPosRef.current = { x: clientX, y: clientY };
    const el = ghostElRef.current, grid = gridRef.current;
    if (el && grid) {
      const rect = grid.getBoundingClientRect();
      el.style.left = (clientX - rect.left) + "px";
      el.style.top = (clientY - rect.top - cell * 0.5) + "px";
    }
  };
  const onPiecePointerMove = (e) => {
    const d = dragStartRef.current; if (!d) return;
    e.preventDefault();
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!ptrDrag && Math.hypot(dx, dy) < DRAG_THRESHOLD) return; // 임계값 전엔 탭일 수도 있으니 아직 고스트를 안 띄운다
    d.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (d.hist.length > 4) d.hist.shift(); // 최근 속도만 반영 — 드래그 전체 평균이 아니라 놓기 직전 방향이 중요하다
    moveGhostTo(e.clientX, e.clientY);
    if (!ptrDrag) setPtrDrag({ r: d.r, c: d.c }); // 딱 한 번만(임계값을 처음 넘는 순간) — 이후엔 ref/DOM만 갱신
  };
  // (v0.3.9 기능) 사용자 요청 — "한 지점을 속도 방향으로 밀어서 그 지점이 속한 칸을 찾는" 방식(위
  // DRAG_LOOKAHEAD_MS 히스토리) 대신, 드래그 진행 방향의 후보 칸을 미리 몇 개(0·1·2칸 앞) 추려두고
  // "손을 뗀 실제 지점"이 그 후보 칸 중심에서 얼마나 떨어져 있는지로 직접 채점한다. 허용 거리(칸
  // 단위)는 항상 그 칸 자체는 보장하는 기본값(BASE, 칸 안 어디서 놓아도 항상 통과)에 속도가 빠를수록
  // 커지는 보너스를 더한다 — "빠를수록 목표 칸에 조금 못 미쳐 놓아도 인정"이 정확히 이 보너스다.
  // 후보를 가장 먼(2칸 앞) 것부터 검사해, 허용 거리 안에 드는 가장 먼 칸을 우선한다(빠른 드래그일수록
  // 실제로 더 먼 칸을 의도했을 가능성이 높으므로).
  const DROP_TOLERANCE_BASE_CELLS = 0.75;   // 칸 하나 전체(대각선 모서리까지)를 항상 보장하는 기본 허용치
  const DROP_TOLERANCE_SPEED_SCALE = 30;    // 칸/ms 단위 속도 1당 늘어나는 허용치(칸 단위) — 실기기 실측치는 아니고 대략적인 값이라 체감에 따라 조정 필요
  const DROP_TOLERANCE_SPEED_CAP_CELLS = 1.5; // 속도 보너스 자체의 상한 — 아무리 빨라도 2칸 앞 후보 중심까지만 닿을 수 있게
  const resolveDropSquare = (d, clientX, clientY) => {
    const el = gridRef.current; if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const cellW = rect.width / 8, cellH = rect.height / 8;
    const relX = clientX - rect.left, relY = clientY - rect.top;
    const hist = d.hist || [];
    let vx = 0, vy = 0;
    if (hist.length >= 2) {
      const first = hist[0], last = hist[hist.length - 1];
      const dt = last.t - first.t;
      if (dt > 0) { vx = (last.x - first.x) / dt; vy = (last.y - first.y) / dt; }
    }
    const speed = Math.hypot(vx, vy) / Math.min(cellW, cellH); // 칸/ms — 화면 크기와 무관하게 일정한 속도 단위
    // (버그 수정) 전진 후보(step 1·2)의 허용 거리에도 기본치(BASE)를 그대로 더하면, 속도가 거의
    // 0인 정밀한 드래그조차 칸 경계 근처에서 놓았을 뿐인데 그 기본치만으로 옆 칸 중심까지 닿아버려
    // (기본치 0.75칸이면 경계에서 옆 칸 중심까지의 거리 0.5~1칸 상당을 이미 커버함) 엉뚱한 칸으로
    // 잘못 스냅됐다(직접 계산해 재현·확인함) — "제자리 칸(step 0)"만 항상 그 칸 전체를 보장하는
    // 기본치를 쓰고, 그보다 앞선 후보(step 1·2)는 오직 속도 보너스만으로 허용 거리를 정해 실제로
    // 빠르게 그 방향으로 움직였을 때만 인정되게 한다.
    const speedBonusCells = Math.min(DROP_TOLERANCE_SPEED_CAP_CELLS, speed * DROP_TOLERANCE_SPEED_SCALE);
    const dirLen = Math.hypot(vx, vy) || 1;
    const ux = vx / dirLen, uy = vy / dirLen; // 드래그 진행 방향의 단위 벡터(속도 0이면 방향 없음 → 전진 후보는 허용 거리도 0이라 무해함)
    for (let step = 2; step >= 0; step--) {
      const tolCells = step === 0 ? DROP_TOLERANCE_BASE_CELLS : speedBonusCells;
      const tolerancePx = tolCells * Math.min(cellW, cellH);
      const colF = relX / cellW + ux * step, rowF = relY / cellH + uy * step;
      const vc = Math.min(7, Math.max(0, Math.floor(colF))), vr = Math.min(7, Math.max(0, Math.floor(rowF)));
      const centerX = (vc + 0.5) * cellW, centerY = (vr + 0.5) * cellH;
      const dist = Math.hypot(relX - centerX, relY - centerY);
      if (dist <= tolerancePx) return flip ? [7 - vr, 7 - vc] : [vr, vc];
    }
    return null; // 후보 세 칸 중 어느 것도 허용 거리 안에 없다 — 보드 밖 등 명백히 벗어난 경우
  };
  // (v0.3.9 버그 수정) 사용자 신고 — 빠르게 휙 던지듯 하는 드래그일수록 오히려 드래그로 거의
  // 인식되지 않았다. wasDragging을 ptrDrag(=onPiecePointerMove가 한 번이라도 호출돼야 채워짐)로만
  // 판단했는데, 아주 빠른 제스처는 pointerdown과 pointerup 사이에 브라우저가 pointermove 이벤트를
  // 단 한 번도 발생시키지 않는 경우가 실제로 흔하다(이벤트 좌표가 코얼레싱되거나, 한 프레임 안에
  // 다운→업이 다 끝나는 경우) — 그러면 DRAG_THRESHOLD를 아무리 낮춰도 애초에 그 값을 비교할 기회
  // 자체가 없어 항상 "드래그 아님"으로 남았다. pointerup 시점에 시작점(d.x,d.y)과 최종 지점의 거리도
  // 함께 확인해, 중간에 move 이벤트가 한 번도 없었더라도 최종 이동 거리가 문턱을 넘으면 드래그로
  // 인정한다.
  const endPiecePointerDrag = (e, drop) => {
    const d = dragStartRef.current;
    const wasDragging = !!ptrDrag || (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) >= DRAG_THRESHOLD);
    dragStartRef.current = null;
    setPtrDrag(null);
    if (!d) return;
    if (drop && wasDragging) {
      suppressClickRef.current = true;   // 실제로 옮긴 드래그 뒤에 따라오는 합성 click(재선택처럼 보임) 무시
      const target = resolveDropSquare(d, e.clientX, e.clientY) || squareFromClient(e.clientX, e.clientY);
      onDrop && onDrop(target || [d.r, d.c]);   // 보드 바깥에 놓으면 제자리(불법 수 취급 → 취소)로
    }
    // 임계값을 못 넘긴 단순 탭이면 onDrop을 부르지 않는다 — pointerdown의 onPieceDrag가 이미
    // 선택 상태를 만들어 뒀으므로(기존 탭-선택과 동일한 효과), 그대로 두면 충분하다.
  };
  const onPiecePointerUp = (e) => endPiecePointerDrag(e, true);
  const onPiecePointerCancel = (e) => endPiecePointerDrag(e, false);
  return (
    <div className="mx-auto select-none" style={{ width: inner + 20, maxWidth: "100%", boxSizing: "border-box", padding: 10, borderRadius: 12, background: "linear-gradient(160deg,#3A2516,#241509)", boxShadow: "0 18px 40px -18px rgba(0,0,0,.8), inset 0 1px 0 rgba(255,255,255,.06)", border: "1px solid #000" }}>
      {/* (사용자 재제보 — "보드 좌표를 아예 고정하라") 분석 탭 메인 보드처럼 showEval이 forcedPosition에
          따라 켜졌다 꺼졌다 하는 자리에서는, 꺼질 때 이 자리가 통째로 사라져 그 아래 엔진 라인·
          그리드가 위로 들썩였다 — 그런 호출부만 reserveEvalGap=true로 켜서, 켜져 있든 꺼져 있든 항상
          같은 고정 높이(막대 18px + 테두리 2px + 여백 8px = 28px)의 틀로 감싼다.
          (버그 수정, 사용자 재제보) 이 reserveEvalGap을 처음엔 모든 Board() 호출부에 무조건 적용했는데,
          Board는 퍼즐 카드 미리보기처럼 showEval이 늘 false로 고정된(따라서 흔들릴 일 자체가 없는)
          곳에도 두루 쓰인다 — 그런 곳까지 이 빈 28px 틀을 강제로 넣었더니, 평가치 막대 없이 보드
          그리드만 있어야 할 자리 위에 쓸데없는 여백이 생겨 보드가 카드 안에서 아래로 치우쳐(정중앙이
          아니게) 보이는 새 회귀를 만들었다. reserveEvalGap을 기본 false로 두고 꺼짐이 실제로 흔들림을
          일으킬 수 있는 호출부에서만 명시적으로 켠다.
          (버그 수정, 사용자 재제보) 이 틀에 overflow:hidden도 함께 줬을 때는, EvalBar 안의 "n수 후까지
          탐색 중.." 도움말 말풍선(tipOpen)이 이 24px 높이 틀보다 위로 튀어나오도록 position:absolute,
          bottom:24로 떠 있는 오버레이라 — overflow:hidden이 그 말풍선까지 통째로 잘라내 눌러도 안 뜨는
          것처럼 보이는 회귀였다. 이 틀의 목적은 "높이를 고정해 아래 요소가 안 흔들리게" 뿐이므로
          overflow는 visible로 두고 height만 고정한다(높이 고정 자체는 overflow와 무관하게 동작한다). */}
      {reserveEvalGap
        ? <div style={{ height: 28 }}>{showEval && <EvalBar cp={evalCp} width={inner} depth={evalDepth} />}</div>
        : (showEval && <EvalBar cp={evalCp} width={inner} depth={evalDepth} />)}
      {/* (v0.1.3 기능) 분석 탭 메인 보드에서 평가치 바와 보드 사이에 엔진 상위 3줄을 끼워 넣기
          위한 자리 — Board는 여러 화면에서 재사용되므로 이 슬롯을 안 쓰는 곳은 그대로다. */}
      {belowEval}
      {/* (버그) 예전에는 각 칸을 flex row 안의 고정 px(width:cell,height:cell)로 두었는데, 이 그리드를
          담는 바깥 레이아웃이 계산된 폭보다 조금이라도 좁아지면(반응형 계산 오차 등) flex-shrink가
          가로 폭만 줄이고 세로 높이는 그대로 둬 칸이 정사각형이 아니게 눌렸다 — 좌표 라벨이 칸 경계를
          벗어나고, 칸 하나에 꽉 채운 SVG 화살표(viewBox 0 0 8 8, preserveAspectRatio="none")도 가로세로
          비율이 달라진 상자에 맞춰 늘어나며 왜곡됐다(바다 스킨처럼 이어진 이미지 텍스처에서 특히 눈에
          띔). aspectRatio:"1/1"인 CSS 그리드로 바꾸면 실제 렌더링 폭이 얼마로 계산되든 높이가 항상
          똑같이 따라가 칸이 항상 정사각형으로 유지된다. */}
      <div ref={setGridEl} style={{ position: "relative", borderRadius: 4, overflow: "visible", ...BOARD_GLOSS, boxSizing: "border-box", width: inner, maxWidth: "100%", aspectRatio: "1 / 1", display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gridTemplateRows: "repeat(8, 1fr)",
        // (사용자 요청) 보드 위(또는 그 언저리)에서 손가락을 움직이면 항상 기물 드래그만 되고 페이지
        // 상하 스크롤로는 새지 않도록, 칸 하나하나가 아니라 보드 전체에 touch-action:none을 건다 —
        // 예전엔 기물 도형 크기(cell*0.74)만큼만 이 속성이 걸려 있어, 손가락이 기물을 살짝 벗어난
        // 지점(같은 칸 안이라도)에서 시작하면 그 즉시 브라우저가 스크롤로 먼저 채가 버렸다.
        touchAction: interactive && onPieceDrag ? "none" : undefined }}>
        {isGmBoard && <div className="gm-board-shine" aria-hidden="true" />}
        {rows.map((row, ri) => row.map((p, ci) => {
          const [r, c] = tx(ri, ci); const light = (r + c) % 2 === 0;
          const isSel = selected && selected[0] === r && selected[1] === c;
          const isTarget = targetSet.has(r + "," + c);
          const coordCol = sk.image ? "rgba(255,255,255,.9)" : (light ? sk.dark : sk.light);
          // (사용자 요청, 버그 수정) 드래그 시작 판정을 기물 도형 크기의 작은 하위 div가 아니라 칸
          // 전체로 넓힌다 — 예전엔 손가락이 기물 그림을 정확히 짚어야만 드래그가 시작돼, 빠르게
          // 잡거나 살짝 벗어나 짚으면(특히 좁은 모바일 화면·작은 폰 기물에서 흔함) "드래그가 잘 안
          // 된다"는 문제로 이어졌다.
          const draggable = interactive && !!onPieceDrag && !!p;
          const fxHere = moveFxState && moveFxState.to[0] === r && moveFxState.to[1] === c && lastQ && lastQ.kind === moveFxState.kind ? moveFxState : null;
          const endRole = p && p.t === "K" ? gameEndRole(endFx, p.c) : null;
          const pieceEl = p && <PieceGlyph type={p.t} color={p.c} size={cell * 0.74} pieceSkin={effPieceSkin} style={{ cursor: draggable ? "grab" : "default", transformOrigin: "50% 90%", opacity: ptrDrag && ptrDrag.r === r && ptrDrag.c === c ? 0.25 : 1, animation: hintFrom && hintFrom[0] === r && hintFrom[1] === c ? "hintPieceWobble .6s ease-in-out infinite" : "none" }} />;
          return (
            <div key={ri + "_" + ci}
              onClick={interactive && onSquareClick ? () => { if (suppressClickRef.current) { suppressClickRef.current = false; return; } onSquareClick([r, c]); } : undefined}
              onPointerDown={draggable ? (e) => onPiecePointerDown(e, r, c) : undefined}
              onPointerMove={draggable ? onPiecePointerMove : undefined}
              onPointerUp={draggable ? onPiecePointerUp : undefined}
              onPointerCancel={draggable ? onPiecePointerCancel : undefined}
              // (버그 수정) 기물을 하단(받침 기준) 정렬했더니, 폰처럼 짧은 기물은 칸 위쪽에 큰 빈
              // 공간이 남아 정중앙이 아니라 아래로 치우쳐 보였다(특히 바다 스킨처럼 기물 높이 편차가
              // 큰 스킨에서 두드러짐) — 모든 기물을 칸의 실제 정중앙에 오도록 되돌린다.
              style={{ minWidth: 0, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", ...boardSquareBg(sk, light, r, c), position: "relative", cursor: interactive && onSquareClick ? "pointer" : "default", boxShadow: isSel ? "inset 0 0 0 3px " + T.only : isTarget ? "inset 0 0 0 3px rgba(62,124,196,.45)" : "none", zIndex: fxHere || (endRole && endAnimId) ? 7 : undefined }}>
              {/* (버그 수정) 좌표 글자 크기가 칸 크기와 무관하게 9px로 고정돼 있어, 보드가 커지면
                  (특히 텍스처가 있는 바다 스킨에서) 칸에 비해 좌표가 지나치게 작아 보이고 위치도
                  왜곡된 것처럼 어색해 보였다 — 다른 장식 요소들처럼 칸 크기(cell)에 비례하도록 맞춘다. */}
              {showCoords && ci === 0 && <span style={{ position: "absolute", top: 1, left: 2, fontSize: Math.max(9, cell * 0.15), fontWeight: 800, color: coordCol, textShadow: sk.image ? "0 1px 2px rgba(0,0,0,.65)" : "none" }}>{8 - r}</span>}
              {showCoords && ri === 7 && <span style={{ position: "absolute", bottom: 0, right: 2, fontSize: Math.max(9, cell * 0.15), fontWeight: 800, color: coordCol, textShadow: sk.image ? "0 1px 2px rgba(0,0,0,.65)" : "none" }}>{FILES[c]}</span>}
              {/* (버그 수정) 기물이 하단 정렬로 바뀌면서, top/left 없이 정적 위치에 의존하던 이 점도
                  칸 바닥 쪽으로 딸려 내려가 버렸다 — 칸 정중앙에 고정되도록 명시적으로 중앙 정렬한다. */}
              {isTarget && <span style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: cell * 0.3, height: cell * 0.3, borderRadius: "50%", background: "rgba(62,124,196,.4)", pointerEvents: "none" }} />}
              {/* (기능) 예방 수 시각화 — 방어 대상 칸에 금색 그라데이션 테두리(피스는 가리지 않는 링
                  형태)를 씌운다. hintTo(전체 채움)와 달리 이미 기물이 놓인 칸도 자연스럽게 강조해야 해
                  border-image 링 + glow만 쓴다. */}
              {haloSet.has(r + "," + c) && (
                <div style={{ position: "absolute", inset: cell * 0.03, borderRadius: 6, border: Math.max(2, cell * 0.055) + "px solid transparent", borderImage: "linear-gradient(135deg, #FFE596, #D8A33A) 1", boxShadow: HINT_GOLD_GLOW, pointerEvents: "none", zIndex: 5 }} />
              )}
              {fxHere && <div style={{ position: "absolute", inset: 0, background: QCOLOR[fxHere.kind], opacity: 0.5, pointerEvents: "none" }} />}
              {fxHere && <MoveClassFx key={"fx" + fxHere.id} kind={fxHere.kind} cell={cell} vc={ci} vr={ri} />}
              {endRole && !endPending && (endAnimId ? <GameEndFx key={"end" + endAnimId} role={endRole} endFx={endFx} cell={cell} vc={ci} vr={ri} /> : <GameEndBadge role={endRole} cell={cell} left={!!(lastQ && lastQ.to && lastQ.to[0] === r && lastQ.to[1] === c && QCOLOR[lastQ.kind])} />)}
              {!fxHere && lastQ && lastQ.to && lastQ.to[0] === r && lastQ.to[1] === c && QCOLOR[lastQ.kind] && (
                <>
                  <div style={{ position: "absolute", inset: 0, background: QCOLOR[lastQ.kind], opacity: 0.5, pointerEvents: "none" }} />
                  {/* (UI5) 수 블록과 동일한 아이콘(badgeIcon)으로 통일 — 예전엔 QSYM 텍스트/이모지를 따로 썼음 */}
                  <div style={{ position: "absolute", top: -cell * 0.18, right: -cell * 0.18, width: cell * 0.44, height: cell * 0.44, borderRadius: "50%", background: QCOLOR[lastQ.kind], color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, border: "2px solid #fff", boxShadow: "0 2px 5px rgba(0,0,0,.55)", pointerEvents: "none", zIndex: 6 }}>{badgeIcon(lastQ.kind, cell * 0.38)}</div>
                </>
              )}
              {/* (v0.5.6, 사용자 요청) 오답 표시 — 예전 분홍 ✕ 배지 대신 좌표 인지 게임의 오답 이펙트(빨간 칸 + X, ccResult 튀어나옴)와 똑같이.
                  칸에 기물이 있어 가운데 흰 X는 흰 기물에 묻히므로, 무한 체크메이트 게임의 오답 표시처럼 X를 칸 오른쪽 위 빨간 원에 넣는다.
                  빨간 칸은 기물 아래, X 원은 기물 위. 퍼즐·학습 탭 모두 이 표시를 쓴다. */}
              {wrongAt && wrongAt[0] === r && wrongAt[1] === c && (
                <>
                  <style>{COORD_GRID_CSS}</style>
                  <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: COORD_NG_BG, boxShadow: "inset 0 0 0 2px " + T.blunder, animation: "ccResult 280ms cubic-bezier(.2,.9,.3,1.3) both", pointerEvents: "none", zIndex: 0 }} />
                  <span aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "flex-start", justifyContent: "flex-end", animation: "ccResult 280ms cubic-bezier(.2,.9,.3,1.3) both", pointerEvents: "none", zIndex: 8 }}>
                    <span style={{ margin: "3% 3% 0 0", width: "38%", height: "38%", borderRadius: "50%", background: T.blunder, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 1px 3px rgba(0,0,0,.35)" }}>
                      <X size={Math.max(9, cell * 0.26)} color="#fff" strokeWidth={3.4} />
                    </span>
                  </span>
                </>
              )}
              {/* (버그 수정) 두어야 할 칸을 가느다란 윤곽선(inset box-shadow)만으로 표시해 눈에 잘
                  안 띄었다 — 칸 전체를 금색 그라데이션으로 덧씌워 훨씬 또렷하게 보이도록 했다. 이
                  칸은 힌트가 향하는 최종 목적지이므로 항상 가장 진한 농도(HINT_GOLD_GRADIENT)로 채운다. */}
              {hintTo && hintTo[0] === r && hintTo[1] === c && (
                <div style={{ position: "absolute", inset: cell * 0.04, borderRadius: 6, background: HINT_GOLD_GRADIENT, boxShadow: HINT_GOLD_GLOW, animation: "hintSquarePulse 1.1s ease-in-out infinite", pointerEvents: "none", zIndex: 4 }} />
              )}
              {/* (버그 수정) 행마법 경로 칸도 작은 원형 점 대신 칸 전체를 금색 그라데이션으로 덧씌우되,
                  목적지 칸에 가까워질수록(hintPathProgress: 0→1) 바깥쪽 div의 opacity로 농도를 점점
                  진하게 만든다 — 경로를 따라갈수록 색이 짙어지며 목적지로 이어지는 느낌을 준다. */}
              {hintPathSq && hintPathSq[0] === r && hintPathSq[1] === c && (
                <div key={hintPathSq[0] + "," + hintPathSq[1]} style={{ position: "absolute", inset: cell * 0.04, opacity: Math.max(0.35, Math.min(1, hintPathProgress || 0.35)), pointerEvents: "none", zIndex: 5 }}>
                  <div style={{ position: "absolute", inset: 0, borderRadius: 6, background: HINT_GOLD_GRADIENT, boxShadow: HINT_GOLD_GLOW, animation: "hintSquarePop .38s ease-out" }} />
                </div>
              )}
              {/* (버그 수정) 움직여야 할 기물이 옆으로 미끄러지듯(translateX) 흔들려 부자연스러웠다 —
                  마치 기물 윗부분을 손으로 잡고 흔드는 것처럼, 아래쪽(받침)을 축으로 각도만 조금씩
                  바뀌며 흔들리도록 lineShake(좌우 이동) 대신 새 hintPieceWobble(회전)로 바꿨다. */}
              {/* (v0.3.0 기능) 네이티브 draggable 대신 칸(위 div)에 Pointer Events를 달아 마우스·터치
                  모두에서 드래그가 동작하게 한다(사용자 요청으로 이제 기물 도형이 아니라 칸 전체가
                  드래그 시작점 — 위 draggable/touchAction 참고). 드래그 중인 기물은 살짝 옅게 만들고,
                  실제 기물은 아래 고스트로 대신 보여준다. */}
              {pieceEl}
            </div>
          );
        }))}
        {/* (v0.3.0 기능) 드래그 중인 기물을 손가락/커서 위치를 따라다니는 고스트로 보여준다 — 그리드
            div(position:relative, overflow:visible) 안에 절대 위치로 그려 fixed-positioning이 조상의
            transform 때문에 어긋나는(흔한 CSS 함정) 문제를 피한다. 손가락에 가려 안 보이지 않도록
            칸 절반 높이만큼 위로 띄운다. */}
        {ptrDrag && gridRef.current && (() => {
          const gp = board[ptrDrag.r][ptrDrag.c];
          if (!gp) return null;
          // 이 블록은 ptrDrag가 {r,c}로 바뀌는 최초 한 번만 렌더된다(그 이후 좌표 갱신은 moveGhostTo가
          // ghostElRef를 통해 직접 DOM에 쓴다) — 그 첫 렌더 시점의 좌표를 ghostPosRef에서 그대로 읽는다.
          const rect = gridRef.current.getBoundingClientRect();
          const gx = ghostPosRef.current.x - rect.left, gy = ghostPosRef.current.y - rect.top - cell * 0.5;
          return (
            <div ref={ghostElRef} style={{ position: "absolute", left: gx, top: gy, transform: "translate(-50%,-50%)", zIndex: 20, pointerEvents: "none", filter: "drop-shadow(0 8px 14px rgba(0,0,0,.5))" }}>
              <PieceGlyph type={gp.t} color={gp.c} size={cell * 0.86} pieceSkin={effPieceSkin} />
            </div>
          );
        })()}
        {slideMove && <SlidePiece slide={slideMove} flip={flip} pieceSize={cell * 0.74} pieceSkin={effPieceSkin} />}
        {/* (17차) 화살표 끝이 칸 중앙에서 어긋나던 문제 — 픽셀 좌표(cell 값) 대신 보드 칸 단위(0~8)의
            논리 좌표계를 viewBox로 선언해, 실제 렌더링 크기(반응형 축소 등)와 무관하게 항상 정확히 칸
            중앙을 가리키도록 한다. */}
        <svg viewBox="0 0 8 8" preserveAspectRatio="none" width="100%" height="100%" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {arrows.map((a, i) => {
            const pxu = (r, c) => { const [vr, vc] = flip ? [7 - r, 7 - c] : [r, c]; return [vc + 0.5, vr + 0.5]; };
            const [x1, y1] = pxu(a.from[0], a.from[1]); const [x2, y2] = pxu(a.to[0], a.to[1]);
            const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
            const ux = dx / len, uy = dy / len;
            // (18차 UI3) 채택률(또는 평가치) 차이가 화살표에서 분간되지 않던 문제 — 두께 범위를 크게
            // 벌리고(0.05~0.19), 불투명도도 비례(0.45~0.95)시켜 인기·우수한 수가 한눈에 도드라지게 한다.
            // weight(0~1, 이미 정규화됨)가 있으면 그대로 쓰고, 없으면 예전처럼 adopt(0~60%)에서 계산한다.
            const isDanger = a.kind === "danger" || a.kind === "threatAttacker";
            // (R7 기능) "위협" 애니메이션의 공격자 화살표는 danger와 같은 굵고 붉은 스타일을, 수비자
            // 화살표는 같은 굵기의 초록색(T.good)을 쓴다 — 둘 다 채택률·평가치와 무관한 고정 강조 화살표다.
            const isDefender = a.kind === "threatDefender";
            const isTactic = a.kind === "tactic"; // (v0.7.2) 전술 연출 화살표 — 색·점선을 호출부가 정한다
            const t = Math.min(1, Math.max(0, a.weight != null ? a.weight : (a.adopt || 0) / 60));
            // (v0.2.2 기능) 탁월한 수의 "내 기물이 공격받는다" 경고 화살표는 채택률·평가치와 무관하게
            // 항상 눈에 띄게 두껍고 진하게, 색은 확실한 붉은색(T.danger)으로 그린다.
            const w = isTactic ? (a.width || 0.11) : (isDanger || isDefender) ? 0.11 : 0.05 + t * 0.14;
            // (기능) 예방 수 애니메이션 — 수비자 화살표가 뜨는 순간 공격자 화살표를 지우지 않고
            // fading 플래그만 얹어 옅게(거의 사라지듯) 남겨, "수비자가 나타나며 공격자가 사라진다"는
            // 전환이 느껴지게 한다.
            const op = a.fading ? 0.12 : ((isDanger || isDefender || isTactic) ? 0.92 : 0.45 + t * 0.5);
            const head = (isDanger || isDefender || isTactic) ? 0.32 : 0.28 + t * 0.14;    // 화살촉도 두께에 비례
            const bx = x2 - ux * head, by = y2 - uy * head;  // 샤프트 끝(=화살촉 밑변 중심)
            const nx = -uy, ny = ux;                          // 수직 단위벡터
            const hw = head * 0.62;                           // 화살촉 반폭
            const pts = (x2) + "," + (y2) + " " + (bx + nx * hw) + "," + (by + ny * hw) + " " + (bx - nx * hw) + "," + (by - ny * hw);
            const col = isTactic ? (a.color || T.danger) : isDanger ? T.danger : isDefender ? T.good : T.arrow;
            return (
              <g key={i} opacity={op} style={{ transition: "opacity .5s ease" }}>
                <line x1={x1} y1={y1} x2={bx} y2={by} stroke={col} strokeWidth={w} strokeLinecap="round" strokeDasharray={isTactic && a.dash ? "0.2 0.16" : undefined} />
                <polygon points={pts} fill={col} />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
// (사용자 요청, v0.3.3) 유산(Legacy) 암석판에 새겨지는 수 표기는 Google Fonts의 Merriweather로.
export const LEGACY_FONT = "'Merriweather', 'Noto Sans KR', serif";
// (18차 UX3) 수를 되돌리거나 기보를 클릭해 이전 수로 돌아가도 이후 수들(future)이 기보에서 사라지지 않고
// 흐리게 계속 표시되며, 현재 수만 볼드로 강조된다. future 수를 클릭하면 그 수까지 다시 진행한다.
// (v0.1.3 버그 수정) 기보가 길어지면 flex-wrap으로 줄바꿈돼 이 바의 높이가 계속 늘어나며 아래
// 보드를 밀어냈다 — 한 줄로 고정하고(flexWrap:nowrap) 넘치는 만큼은 좌우 스크롤로 보게 한다.
export function SequenceBar({ sans, future = [], onJump, drawn, startColor, font }) {
  const seqFont = font || SEQ_FONT;
  // (20차) 보드 상단 기보에 체크(+)/체크메이트(#) 기호가 항상 표시되도록 표기 직전에 보정한다.
  const all = useMemo(() => decorateLine([...sans, ...(future || [])]), [sans.join(" "), (future || []).join(" ")]);
  // (v0.1.3 기능) 기보가 길어져 화면에 다 안 담기면, 수를 둘 때마다 자동으로 오른쪽(최신 수)으로
  // 스크롤해 지금 두고 있는 수가 항상 보이게 한다.
  // (버그 수정) scrollIntoView는 이 바만이 아니라 조상 스크롤 컨테이너를 전부 훑어 다 같이 스크롤
  // 시킨다 — 모바일 실기기에서 페이지 전체가 오른쪽으로 밀려나며 보드가 화면 밖으로 잘려 보이는
  // 왜곡의 원인이었다. 이 바 자신(scrollRef)의 scrollLeft만 직접 계산해 옮기고, 다른 조상은 절대
  // 건드리지 않는다.
  const scrollRef = useRef(null);
  const curSpanRef = useRef(null);
  // (v0.8.2 렉 수정) 위치 읽기(offsetLeft 등)를 다음 프레임 직전(requestAnimationFrame)으로 미룬다 — effect 안에서 바로 읽으면
  //  수를 둔 직후 아직 다른 갱신이 줄 서 있는 상태에서 브라우저가 화면 배치를 한 번 더 강제로 계산했다(휴대폰에서 수십 ms).
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      const span = curSpanRef.current;
      if (span) el.scrollLeft = Math.max(0, span.offsetLeft + span.offsetWidth - el.clientWidth);
      else el.scrollLeft = el.scrollWidth;
    });
    return () => cancelAnimationFrame(raf);
  }, [sans.join(" ")]);
  // (v0.2.5 버그 수정) 엔진 라인과 같은 이유로 이 기보 줄도 overflow-x:auto의 브라우저 기본 스크롤에만
  // 기대고 있어 데스크톱 마우스로는 스크롤이 거의 안 됐다 — 포인터 이벤트로 직접 scrollLeft를 옮기는
  // 드래그 스크롤을 추가한다. 각 수는 개별 span에 onJump(i+1) onClick이 걸려 있어(줄 전체가 아니라
  // 수마다), 드래그로 실제 스크롤을 했을 때(moved) 캡처 단계(onClickCapture)에서 그 클릭을 막아 손을
  // 뗀 자리의 수로 잘못 점프하지 않게 한다.
  const dragRef = useRef(null);
  const onPointerDown = (e) => {
    dragRef.current = { x: e.clientX, scrollLeft: scrollRef.current ? scrollRef.current.scrollLeft : 0, moved: false };
    if (e.currentTarget.setPointerCapture) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ } }
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 3) d.moved = true;
    if (scrollRef.current) scrollRef.current.scrollLeft = d.scrollLeft - dx * DRAG_SCROLL_MULT;
  };
  const onClickCapture = (e) => {
    if (dragRef.current && dragRef.current.moved) { e.preventDefault(); e.stopPropagation(); }
    dragRef.current = null;
  };
  const dragHandlers = { onPointerDown, onPointerMove, onPointerCancel: () => { dragRef.current = null; }, onClickCapture };
  if (!all.length) return <div style={{ color: T.ivoryHi, fontWeight: 700, fontSize: 13.5, fontFamily: seqFont, letterSpacing: ".02em" }}><span style={{ opacity: .72 }}>{t("시작 위치")}</span></div>;
  if (!onJump) {
    const parts = []; all.slice(0, sans.length).forEach((san, i) => { if (plyIsWhite(i, startColor)) parts.push(plyMoveNum(i, startColor) + "." + san); else if (parts.length) parts[parts.length - 1] += " " + san; else parts.push(plyMoveNum(i, startColor) + "..." + san); });
    // (사용자 요청) 스테일메이트·3회 동형 반복을 별도 알림 박스로 띄우지 않고, 기보 표시 창 맨
    // 끝에 결과 기호(½-½)만 덧붙인다.
    if (drawn) parts.push("0.5-0.5");
    return <div ref={scrollRef} {...dragHandlers} style={{ flex: "1 1 auto", minWidth: 0, overflowX: "auto", whiteSpace: "nowrap", color: T.ivoryHi, fontWeight: 700, fontSize: 13.5, fontFamily: seqFont, letterSpacing: ".02em", WebkitOverflowScrolling: "touch", scrollBehavior: "smooth", userSelect: "none", WebkitUserSelect: "none", touchAction: "pan-y" }}>{parts.join("  ")}</div>;
  }
  const cur = sans.length - 1; // 현재(마지막으로 둔) 수의 인덱스
  return (
    <div ref={scrollRef} className="flex items-center no-pan" {...dragHandlers} style={{ flex: "1 1 auto", minWidth: 0, color: T.ivoryHi, fontSize: 13.5, fontFamily: seqFont, letterSpacing: ".02em", gap: "0 2px", flexWrap: "nowrap", overflowX: "auto", whiteSpace: "nowrap", WebkitOverflowScrolling: "touch", scrollBehavior: "smooth", userSelect: "none", WebkitUserSelect: "none", touchAction: "pan-y" }}>
      {all.map((san, i) => {
        const isCur = i === cur;
        const isFuture = i > cur;
        return (
          <span key={i} ref={isCur ? curSpanRef : undefined} style={{ whiteSpace: "nowrap", opacity: isFuture ? 0.45 : 1 }}>
            {(i === 0 || plyIsWhite(i, startColor)) && <span style={{ fontWeight: isCur ? 800 : 500 }}>{plyMoveNum(i, startColor) + (plyIsWhite(i, startColor) ? "." : "...")}</span>}
            <span onClick={() => onJump(i + 1)} className="press" style={{ cursor: "pointer", padding: "1px 3px", borderRadius: 4, fontWeight: isCur ? 800 : 500, color: isCur ? T.brassHi : T.ivoryHi, background: isCur ? "rgba(196,154,80,.18)" : "transparent" }}>{san}</span>
            {i < all.length - 1 ? (plyIsWhite(i, startColor) ? " " : "  ") : ""}
          </span>
        );
      })}
      {/* (사용자 요청) 스테일메이트·3회 동형 반복을 별도 알림 박스로 띄우지 않고, 기보 표시 창 맨
          끝에 결과 기호(½-½)만 덧붙인다. */}
      {drawn && <span style={{ whiteSpace: "nowrap", fontWeight: 800, color: T.brassHi, padding: "1px 3px" }}>0.5-0.5</span>}
    </div>
  );
}
function editorEmptyBoard() { return Array.from({ length: 8 }, () => Array(8).fill(null)); }
const CIRCLE_BADGE_DESC_W = 220;
// (v0.8.4, 사용자 요청) children을 주면 원형 배지 대신 그 내용(아이콘 + 숫자 등)을 눌러 같은 설명 말풍선을 연다(분석 탭 3페이지 탁월·유일 수 개수).
export function CircleBadge({ kind, big, descOnClick, children }) {
  const [descOpen, setDescOpen] = useState(false);
  // (사용자 요청, 버그 수정) 예전엔 position:absolute + safeAreaDx 가로 보정만 썼는데, 이 아이콘이
  // overflow:hidden인 조상(가로 스크롤 카드 등) 안에 있으면 보정 계산이 맞아도 말풍선 자체가 그
  // 조상 경계에서 잘렸다(도감 수 카드·알림 카드와 같은 근본 원인) — position:fixed로 바꿔 뷰포트
  // 좌표를 직접 계산하면 어떤 조상의 overflow와도 무관하게 항상 화면 안에 온전히 그려진다.
  const [descPos, setDescPos] = useState(null); // { left, top, bottom, tailX, openDown }
  const anchorRef = useRef(null);
  const sz = big ? 36 : 26;
  // (v0.2.1) descOnClick — 아이콘을 클릭하면 등급 이름 + 조건/설명을 담은 말풍선을 토글한다.
  const toggleDesc = (e) => {
    e.stopPropagation();
    setDescOpen((v) => {
      const next = !v;
      if (next && anchorRef.current) {
        const rect = anchorRef.current.getBoundingClientRect();
        const margin = 10;
        const cx = rect.left + rect.width / 2;
        const left = Math.max(margin, Math.min(cx - CIRCLE_BADGE_DESC_W / 2, window.innerWidth - CIRCLE_BADGE_DESC_W - margin));
        // 화면 위쪽 절반의 아이콘이면 말풍선을 아래로, 아래쪽 절반이면 위로 열어 항상 화면 중앙
        // 쪽을 향하게 한다(세로로 잘리지 않도록).
        const openDown = rect.top < window.innerHeight / 2;
        setDescPos({
          left,
          top: openDown ? rect.bottom + 9 : undefined,
          bottom: openDown ? undefined : window.innerHeight - rect.top + 9,
          tailX: cx - left,
          openDown,
        });
      }
      return next;
    });
  };
  useEffect(() => {
    if (!descOpen) return;
    const onScroll = () => setDescOpen(false);
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [descOpen]);
  return (
    <span style={{ position: "relative", flexShrink: 0, lineHeight: 0 }}>
      {children ? <span ref={anchorRef} role="button" tabIndex={0} onClick={toggleDesc} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggleDesc(e); }} style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer", lineHeight: "normal" }}>{children}</span>
        : <span ref={anchorRef} onClick={descOnClick ? toggleDesc : undefined} style={{ width: sz, height: sz, borderRadius: "50%", background: QCOLOR[kind], color: "#fff", border: "2px solid rgba(255,255,255,.55)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 4px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.4)", cursor: descOnClick ? "pointer" : "default" }}>{badgeIcon(kind, sz - 4)}</span>}
      {descOpen && (descOnClick || children) && descPos && (
        <>
          <span onClick={(e) => { e.stopPropagation(); setDescOpen(false); }} style={{ position: "fixed", inset: 0, zIndex: 40 }} />
          <span style={{ position: "fixed", left: descPos.left, top: descPos.top, bottom: descPos.bottom, width: CIRCLE_BADGE_DESC_W, padding: "10px 12px", borderRadius: 10, background: T.ivoryHi, border: "1px solid " + QCOLOR[kind], boxShadow: "0 8px 20px -6px rgba(0,0,0,.55)", zIndex: 41, display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span style={{ width: 22, height: 22, borderRadius: "50%", background: QCOLOR[kind], display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{badgeIcon(kind, 18)}</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: QCOLOR[kind] }}>{QLABEL[kind]}</span>
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: T.ink, lineHeight: 1.5, whiteSpace: "normal" }}>{QDESC[kind]}</span>
            {/* 말풍선 꼬리 — tailX(뷰포트 기준 팝업 left로부터 기준 아이콘 중심까지 거리)를 그대로
                써서, 팝업이 화면 가장자리에서 얼마나 밀렸든 항상 기준 아이콘을 가리킨다. */}
            <span style={{ position: "absolute", ...(descPos.openDown ? { top: -7 } : { bottom: -7 }), left: descPos.tailX, transform: "translateX(-50%) rotate(45deg)", width: 12, height: 12, background: T.ivoryHi, ...(descPos.openDown ? { borderLeft: "1px solid " + QCOLOR[kind], borderTop: "1px solid " + QCOLOR[kind] } : { borderRight: "1px solid " + QCOLOR[kind], borderBottom: "1px solid " + QCOLOR[kind] }) }} />
          </span>
        </>
      )}
    </span>
  );
}
// (v0.4.1 기능, item 3 후속) 사용자 요청 — 퍼즐 레이팅 배지를 누르면 "퍼즐 레이팅 : n" 말풍선이 뜨게.
// CircleBadge의 안전 영역 배치 로직(position:fixed + 화면 가장자리 margin 클램프 + 화면 위/아래
// 절반에 따라 열리는 방향을 바꿔 항상 화면 중앙 쪽을 향함)을 그대로 재사용하는 범용 버전 —
// 모바일 좁은 화면에서도 말풍선이 잘리지 않는다.
export function ClickInfoBadge({ children, text, content, width = 180, align = "center" }) {
  const [open, setOpen] = useState(false);
  const toggle = (e) => { e.stopPropagation(); setOpen((v) => !v); };
  // (사용자 요청) 예전엔 클릭한 배지의 위/아래·좌우로 붙여 열고 화면 가장자리에서만 안쪽으로
  // 당겨 보정했는데, 배지가 화면 아주 가장자리(특히 모바일 좁은 화면의 카드 구석)에 있으면 그
  // 보정만으로는 여전히 살짝 잘리는 경우가 있었다. 앵커 위치와 완전히 무관하게 항상 뷰포트
  // 정중앙의 안전 영역(상하좌우 16px 여백 확보, 그 안에서 넘치면 자체 스크롤)에 띄우면 배지가
  // 화면 어디에 있든, 화면이 아무리 좁든 구조적으로 잘릴 수가 없다.
  useEffect(() => {
    if (!open) return;
    const onScroll = () => setOpen(false);
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [open]);
  const popup = open && (
    <>
      <span onClick={(e) => { e.stopPropagation(); setOpen(false); }} style={{ position: "fixed", inset: 0, zIndex: 9998, background: "rgba(10,6,3,.2)" }} />
      <span style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: "min(" + width + "px, calc(100vw - 32px))", maxHeight: "calc(100vh - 32px)", overflowY: "auto", padding: "10px 13px", borderRadius: 10, background: T.ivoryHi, border: "1px solid " + T.brass, boxShadow: "0 12px 28px -6px rgba(0,0,0,.6)", zIndex: 9999, fontSize: 12, fontWeight: 800, color: T.ink, textAlign: align, display: "block" }}>
        {content || text}
      </span>
    </>
  );
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <span onClick={toggle} style={{ cursor: "pointer", display: "inline-flex" }}>{children}</span>
      {popup && typeof document !== "undefined" && createPortal(popup, document.body)}
    </span>
  );
}
// (v0.4.2 기능) 사용자 요청 — 이미지 스캔 버튼을 누르면 곧장 OS 파일 선택창을 띄우는 대신, 먼저
// "카메라로 촬영/갤러리에서 선택/내 파일에서 선택/Google Photo에서 선택" 중 어디서 이미지를 가져올지
// 고르게 한다. 모바일에서 <input type=file accept="image/*">가 브라우저·기기에 따라 곧장 Google
// Photos 같은 특정 앱으로만 열리던 문제 — capture 속성 유무로 카메라와 일반 선택을 구분하고, 나머지
// 세 선택지는(웹 표준상 OS 파일 선택창 자체가 무엇을 보여줄지는 웹 코드가 강제할 수 없어) 각각 독립된
// <input type=file>로 열어, 최소한 "카메라 촬영"만은 항상 확실히 분리되고 나머지도 사용자가 원하는
// 경로를 먼저 명시적으로 고른 뒤 OS 선택창이 뜨게 한다.
export function ImageSourceMenu({ onFile, disabled, label = t("이미지 스캔"), busy, busyLabel = t("인식하는 중..."), buttonStyle, iconOnly }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const camRef = useRef(null), galRef = useRef(null), fileRef = useRef(null), gphotoRef = useRef(null);
  const openMenu = (e) => {
    e.stopPropagation();
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const margin = 10, w = 208;
      const left = Math.max(margin, Math.min(rect.left, window.innerWidth - w - margin));
      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const spaceAbove = rect.top - margin;
      const openDown = spaceBelow >= spaceAbove;
      setPos({ left, top: openDown ? rect.bottom + 6 : undefined, bottom: openDown ? undefined : window.innerHeight - rect.top + 6 });
    }
    setOpen(true);
  };
  useEffect(() => {
    if (!open) return;
    const onScroll = () => setOpen(false);
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [open]);
  const pick = (ref) => { setOpen(false); ref.current && ref.current.click(); };
  const onChange = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    // (버그 수정) "내 파일에서 선택"이 진짜 파일 탐색기를 열도록 accept에서 image/* MIME을 뺐더니,
    // 기기에 따라 file.type이 비어 있거나(특히 .heic) 정확하지 않을 수 있다 — MIME이 이미지가
    // 아니어도 확장자가 이미지 확장자면 그대로 인식하도록 fallback을 둔다.
    const looksLikeImage = (file.type && file.type.startsWith("image/")) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name || "");
    if (looksLikeImage) onFile(file);
  };
  const menu = open && pos && (
    <>
      {/* (버그 수정, 사용자 제보) 학습 탭 보드 편집기(BoardEditorModal, zIndex 95)처럼 이 메뉴보다
          z-index가 높은 모달 안에서 열리면, document.body에 붙는 이 포털(기존 80/81)이 그 모달의
          배경 뒤에 완전히 가려져 버튼을 눌러도 아무 반응이 없는 것처럼 보였다 — 이 앱에서 가장 높은
          기존 z-index(툴팁의 9999)보다도 위로 올려, 어떤 모달 안에서 열리든 항상 맨 위에 보이게 한다. */}
      <span onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 10080 }} />
      <div style={{ position: "fixed", left: pos.left, top: pos.top, bottom: pos.bottom, width: 208, zIndex: 10081, background: "linear-gradient(180deg,#3A2516,#241509)", border: "1px solid " + T.brass, borderRadius: 10, padding: 5, boxShadow: "0 10px 24px -8px rgba(0,0,0,.6)", display: "flex", flexDirection: "column", gap: 1 }}>
        {[[t("카메라로 촬영"), Camera, camRef], [t("갤러리에서 선택"), ImageIcon, galRef], [t("내 파일에서 선택"), FolderOpen, fileRef], [t("Google Photo에서 선택"), Cloud, gphotoRef]].map(([lb, Icon, ref]) => (
          <button key={lb} onClick={() => pick(ref)} className="press" style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 9px", borderRadius: 7, background: "transparent", border: "none", color: T.ivoryHi, fontSize: 12.5, fontWeight: 700, cursor: "pointer", textAlign: "left" }}>
            <Icon size={14} color={T.brassHi} />{lb}
          </button>
        ))}
      </div>
    </>
  );
  return (
    <>
      <input ref={camRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={onChange} />
      <input ref={galRef} type="file" accept="image/*" style={{ display: "none" }} onChange={onChange} />
      {/* (버그 수정, 사용자 제보) v0.4.2에서 확장자를 추가했지만 "image/*" MIME도 그대로 남겨 뒀던
          탓에 실패했다 — Android Chrome은 accept 목록에 "image/*"가 하나라도 있으면 확장자를 몇 개를
          더 나열해도 여전히 이미지 전용 인텐트(ACTION_PICK, 기본 처리 앱이 대개 Google Photo)로
          연다. "내 파일에서 선택"이 진짜 파일 탐색기(기기 저장소)를 열게 하려면 accept에서
          "image/*"를 완전히 빼고 확장자만 남겨야 한다 — 그래야 이미지 전용 인텐트가 아니라
          일반 문서 선택 인텐트(ACTION_GET_CONTENT, 파일 탐색기)로 열린다. */}
      <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif" style={{ display: "none" }} onChange={onChange} />
      <input ref={gphotoRef} type="file" accept="image/*" style={{ display: "none" }} onChange={onChange} />
      <button ref={btnRef} onClick={openMenu} disabled={disabled} title={iconOnly ? label : undefined} className="press" style={buttonStyle}>
        <ScanLine size={13} /> {!iconOnly && (busy ? busyLabel : label)}
      </button>
      {menu && typeof document !== "undefined" && createPortal(menu, document.body)}
    </>
  );
}
// (v0.4.1 기능, item 6) 사용자 요청 — 퍼즐/유산 만들기 2단계의 후보 수 버튼을 꾹 누르면(모바일) 또는
// 마우스를 올려두면(데스크톱) 미니 체스보드 블록을 띄워 그 수를 애니메이션으로 재생한다. AnimatedMove가
// loopMs 간격으로 스스로 반복 재생하므로, 이 컴포넌트는 마우스가 올라가 있거나(hover) 손가락을 떼지
// 않은(long-press) 동안만 그 컴포넌트를 마운트해 두면 "올려둔 동안 반복 재생"이 자연히 만족된다.
export function MoveLongPressPreview({ priorSans, san, kind, children, flip, boardSize = 148 }) {
  const [show, setShow] = useState(false);
  const [pos, setPos] = useState(null);
  const anchorRef = useRef(null);
  const pressTimerRef = useRef(null);
  const openPreview = () => {
    if (anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect();
      const margin = 10, w = boardSize + 24;
      const left = Math.max(margin, Math.min(rect.left + rect.width / 2 - w / 2, window.innerWidth - w - margin));
      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const spaceAbove = rect.top - margin;
      const openDown = spaceBelow >= spaceAbove;
      setPos({ left, top: openDown ? rect.bottom + 8 : undefined, bottom: openDown ? undefined : window.innerHeight - rect.top + 8 });
    }
    setShow(true);
  };
  const closePreview = () => setShow(false);
  const onTouchStart = (e) => { pressTimerRef.current = setTimeout(openPreview, 400); };
  const onTouchEnd = () => { clearTimeout(pressTimerRef.current); closePreview(); };
  useEffect(() => {
    if (!show) return;
    const onScroll = () => closePreview();
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [show]);
  useEffect(() => () => clearTimeout(pressTimerRef.current), []);
  // (버그 수정, 사용자 제보) position:fixed는 조상 중 transform이 걸린 요소(퍼즐 카드를 감싸는
  // FadeIn의 motion.div 등)가 있으면 뷰포트가 아니라 그 조상 기준으로 계산돼, 모바일에서 화면
  // 가장자리 계산이 어긋나거나 그 조상의 overflow에 잘려 보였다 — ClickInfoBadge와 동일하게
  // document.body로 포털을 띄워 항상 실제 뷰포트 기준으로 정확히, 잘리지 않게 그린다.
  const preview = show && pos && (
    <div style={{ position: "fixed", left: pos.left, top: pos.top, bottom: pos.bottom, zIndex: 9999, background: "linear-gradient(180deg,#3A2516,#241509)", border: "1px solid " + T.brass, borderRadius: 12, padding: 9, boxShadow: "0 12px 30px -8px rgba(0,0,0,.6)", pointerEvents: "none" }}>
      <div className="flex items-center justify-center gap-2" style={{ marginBottom: 7 }}>
        <span style={{ width: 17, height: 17, borderRadius: "50%", flexShrink: 0, background: QCOLOR[kind], color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{badgeIcon(kind, 12)}</span>
        <span style={{ fontFamily: SITE_FONT, fontWeight: 800, fontSize: 12, color: T.ivoryHi }}>{san}</span>
      </div>
      <AnimatedMove key={priorSans.length + san} sans={priorSans} san={san} size={boardSize} loopMs={1500} flip={!!flip} />
    </div>
  );
  return (
    <span ref={anchorRef} style={{ position: "relative", display: "inline-flex" }}
      onMouseEnter={openPreview} onMouseLeave={closePreview}
      onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}
      onContextMenu={(e) => { if (show) e.preventDefault(); }}>
      {children}
      {preview && typeof document !== "undefined" && createPortal(preview, document.body)}
    </span>
  );
}
/* ============================================================ 마스코트 MILKU(흰 머리) · KOKOA(검은 머리) ============================================================
   제원 님이 올린 12개 이모트. 비우면 벡터 폴백이 표시됩니다.
   (v0.5.7 성능) 예전엔 base64 data URI(약 32만 자)로 이 파일에 박아 넣어, 첫 화면에 안 쓰여도 메인 번들과 함께 매번 받았다 —
   /about 소개 페이지가 이미 쓰던 public/mascot/*.webp(바이트 단위로 같은 파일)를 가리키도록 바꿨다. 처음 뜰 때 빈칸으로
   깜박이지 않게 앱이 뜬 뒤 유휴 시간에 미리 받아 둔다(preloadMascotArt). */
export const MASCOT_ART = {
  milku_great: "/mascot/milku_great.webp",
  milku_wink: "/mascot/milku_wink.webp",
  milku_surprise: "/mascot/milku_surprise.webp",
  milku_think: "/mascot/milku_think.webp",
  milku_sad: "/mascot/milku_sad.webp",
  milku_sleep: "/mascot/milku_sleep.webp",
  kokoa_happy: "/mascot/kokoa_happy.webp",
  kokoa_celebrate: "/mascot/kokoa_celebrate.webp",
  kokoa_surprise: "/mascot/kokoa_surprise.webp",
  kokoa_think: "/mascot/kokoa_think.webp",
  kokoa_angry: "/mascot/kokoa_angry.webp",
  kokoa_sleep: "/mascot/kokoa_sleep.webp",
};
const HAS_MASCOT_ART = Object.values(MASCOT_ART).some(Boolean);
function MascotAvatar({ size = 44, name = "milku" }) {
  const milku = name === "milku";
  const hair = milku ? "#EFE7D8" : "#3A2A1E";
  const skin = "#F3D8B8";
  const jacket = milku ? "#EDE6D8" : "#2A1C12";
  const line = "#2A1A0E";
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" style={{ flexShrink: 0, filter: "drop-shadow(0 3px 4px rgba(0,0,0,.35))" }}>
      <ellipse cx="24" cy="45" rx="12" ry="2.6" fill="rgba(0,0,0,.25)" />
      <path d="M14 44 h20 l-2-9 h-16 z" fill={jacket} stroke={line} strokeWidth="1.1" />
      <path d="M24 35 l-3 9 h6 z" fill={milku ? "#fff" : "#1C120B"} />
      <circle cx="24" cy="20" r="9" fill={skin} stroke={line} strokeWidth="1" />
      <path d="M15 19 c-1-8 5-12 9-12 c4 0 10 4 9 12 c-2-3-4-4-4-4 c-3 2-7 2-10 1 c0 0-2 1-4 3z" fill={hair} stroke={line} strokeWidth="1" />
      <path d="M16 12 l3 3 l3-4 l3 4 l3-3 l1 4 l-14 0z" fill={milku ? "#F4EFE6" : "#C9A23A"} stroke={line} strokeWidth=".9" strokeLinejoin="round" />
      <circle cx="20.5" cy="20.5" r="1.3" fill={line} /><circle cx="27.5" cy="20.5" r="1.3" fill={line} />
      <path d="M21 25 q3 2 6 0" fill="none" stroke={line} strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}
const EMO_FALLBACK = { milku: { happy: "wink", celebrate: "great", angry: "surprise" }, kokoa: { wink: "happy", great: "celebrate", sad: "surprise" } };
export function Mascot({ name = "milku", emotion = "great", size = 44, style }) {
  let emo = emotion;
  if (!MASCOT_ART[name + "_" + emo]) emo = (EMO_FALLBACK[name] && EMO_FALLBACK[name][emo]) || (name === "kokoa" ? "happy" : "wink");
  const src = MASCOT_ART[name + "_" + emo] || "";
  if (src) return <img src={src} alt="" style={{ width: size, height: size, objectFit: "contain", flexShrink: 0, filter: "drop-shadow(0 2px 3px rgba(0,0,0,.35))", ...style }} />;
  return <MascotAvatar size={Math.round(size * 0.92)} name={name} />;
}
// (v0.7.1 디자인) 탭 상단 제목 — 퍼즐·학습·설정이 각자 다른 크기·여백으로 쓰던 제목을 한 곳으로 모은다. 제목 아래 짧은 브라스 막대가 탭의 시작점을
// 알려 준다. lead는 제목 앞에 놓는 그림(퍼즐 탭의 마스코트). 새 문구가 없어 번역 추가는 필요 없다.
// (v0.7.4, 사용자 요청) 탭 상단의 제목(퍼즐·학습·설정)과 장식은 모든 화면에서 없앴다 — 하단 탭바·상단 메뉴에 이미 이름이 있다.
export function MascotBubble({ text, ply, mascot = "milku", emotion = "great", stacked = false }) {
  const label = mascot === "kokoa" ? "KOKOA" : "MILKU";
  // (사용자 요청) stacked — 설명이 길어질 걸 대비해, 마스코트를 작게 줄여 좌상단에 라벨과 나란히
  // 붙이고 본문은 그 아래 다음 줄부터 전체 폭으로 펼친다(가로로 긴 기존 레이아웃 대신).
  if (stacked) {
    return (
      <div style={{ background: "linear-gradient(180deg,#3A2516,#241509)", borderRadius: 14, padding: "10px 13px", border: "1px solid #000", boxShadow: "inset 0 1px 0 rgba(255,255,255,.05)" }}>
        <div className="flex items-center gap-2" style={{ marginBottom: 6 }}>
          <Mascot name={mascot} emotion={emotion} size={40} />
          <div style={{ color: T.brassHi, fontSize: 11, fontWeight: 800 }}>{ply > 0 ? t("{0} 진행, {1}", (moveNumber(ply - 1)), label) : t("{0} 코치", (label))}</div>
        </div>
        <p style={{ color: T.ivory, fontSize: 12.5, lineHeight: 1.5 }}>{text}</p>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2" style={{ background: "linear-gradient(180deg,#3A2516,#241509)", borderRadius: 14, padding: "11px 13px", border: "1px solid #000", boxShadow: "inset 0 1px 0 rgba(255,255,255,.05)" }}>
      <Mascot name={mascot} emotion={emotion} size={88} />
      <div style={{ minWidth: 0 }}>
        <div style={{ color: T.brassHi, fontSize: 11, fontWeight: 800, marginBottom: 3 }}>{ply > 0 ? t("{0} 진행, {1}", (moveNumber(ply - 1)), label) : t("{0} 코치", (label))}</div>
        <p style={{ color: T.ivory, fontSize: 12.5, lineHeight: 1.5 }}>{text}</p>
      </div>
    </div>
  );
}
/* ============================================================ 집중 분석 모드 ============================================================ */
export function AnimatedMove({ sans, san, size = 140, extraArrows = [], loopMs = 2000, flip = false, badge = null, fenRoot = null }) {
  const skCtx = useContext(SkinContext);
  const sk = BOARD_SKINS[skCtx.boardSkin] || BOARD_SKINS.classic;
  const cell = Math.floor(size / 8);
  const inner = cell * 8;
  // (버그 수정, 사용자 제보) FEN 기반 사용자 생성 퍼즐에서 컴퓨터가 응수할 때 보드에 갑자기 전체
  // 기물이 표시되는 버그 — 이 컴포넌트는 원래 표준 시작 위치만 전제해 sans를 boardFromSans로
  // 재생했는데, FEN 퍼즐의 sans는 "이 FEN부터 둔 수순"이라 표준 시작 위치 기준으로 재생하면 전혀
  // 다른(대개 원래 기물이 그대로 남아 있는 표준 초기 배치에 가까운) 보드가 나왔다. fenRoot가 있으면
  // boardOfRoot로, 없으면 기존처럼 boardFromSans로 재생한다.
  const before = useMemo(() => (fenRoot ? boardOfRoot(fenRoot, sans) : boardFromSans(sans)), [sans.join(" "), fenRoot]);
  const color = fenRoot ? (plyIsWhite(sans.length, fenRoot.turn) ? "w" : "b") : (sans.length % 2 === 0 ? "w" : "b");
  const geo = useMemo(() => sanSrc(before, san, color), [before, san, color]);
  const [cyc, setCyc] = useState(0);     // 재생 사이클
  const [slid, setSlid] = useState(false);
  // 사이클마다: 원위치(전환 없음)로 두고 → 다음 두 프레임 뒤 목표로 슬라이드 → 항상 원좌표에서 시작
  // (버그 수정) 예전엔 이 리셋을 useEffect(페인트 이후 실행)로 했다 — cyc가 바뀌는 순간의 리렌더는
  // "cap"+cyc 키가 바뀌어 잡힌 기물 칸의 PieceGlyph가 새로 마운트되는데, 그 시점엔 slid가 아직 이전
  // 사이클의 값(true)으로 남아 있어(리셋 effect가 페인트 뒤에야 실행되므로) opacity:0으로 마운트된
  // 프레임이 화면에 그대로 찍힐 수 있었다 — 이게 "간헐적으로 잡히는 기물이 안 보이는" 원인이었다.
  // 페인트 전에 동기적으로 실행되는 useLayoutEffect로 바꿔, cyc가 바뀐 리렌더에서 slid가 항상 먼저
  // false로 리셋된 상태로 페인트되도록 한다.
  useLayoutEffect(() => {
    setSlid(false); let r1 = 0, r2 = 0;
    r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setSlid(true)); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [cyc, san, sans.join(" ")]);
  useEffect(() => { if (!loopMs) return; const id = setInterval(() => setCyc((c) => c + 1), loopMs); return () => clearInterval(id); }, [loopMs, san, sans.join(" ")]);
  if (!geo || !geo.from) return <Board board={fenRoot ? boardOfRoot(fenRoot, [...sans, san]) : boardFromSans([...sans, san])} flip={flip} size={size} showEval={false} showCoords={false} interactive={false} />;
  const fr = geo.from, to = geo.to; const mp = before[fr[0]][fr[1]];
  const dv = (r, c) => (flip ? [7 - r, 7 - c] : [r, c]);   // 보드좌표 → 표시좌표
  const tx = (vr, vc) => (flip ? [7 - vr, 7 - vc] : [vr, vc]);
  const rows = flip ? [...before].reverse().map((r) => [...r].reverse()) : before;
  const [dfr0, dfr1] = dv(fr[0], fr[1]); const [dto0, dto1] = dv(to[0], to[1]);
  // (버그 수정) 예전엔 geo.from/to가 캐슬링일 때도 킹의 출발·도착 칸만 담고 있어(sanSrc가 캐슬링을
  // 킹 이동으로만 기록) 룩은 이 컴포넌트가 전혀 모르는 존재였다 — 그리드가 항상 "이동 전(before)"
  // 보드를 그대로 그리면서 킹 자리만 지우고 절대위치 오버레이로 슬라이드시켰을 뿐이라, 룩은 자기
  // 원래 칸에 그대로 남아 "안 움직이는 것"처럼 보였다. 캐슬링이면 룩의 출발·도착 칸도 함께 계산해
  // 킹과 똑같은 방식(원래 칸은 그리드에서 숨기고, 절대위치 오버레이가 슬라이드)으로 애니메이션한다.
  const isCastle = !!geo.castle;
  const rookFr = isCastle ? [fr[0], geo.castle === "k" ? 7 : 0] : null;
  const rookTo = isCastle ? [fr[0], geo.castle === "k" ? 5 : 3] : null;
  const rp = isCastle ? before[rookFr[0]][rookFr[1]] : null;
  const [drf0, drf1] = isCastle ? dv(rookFr[0], rookFr[1]) : [0, 0];
  const [drt0, drt1] = isCastle ? dv(rookTo[0], rookTo[1]) : [0, 0];
  const rookDxPct = isCastle ? (drt1 - drf1) * 100 : 0, rookDyPct = isCastle ? (drt0 - drf0) * 100 : 0;
  // (버그 수정) Board와 동일하게 px(cell) 대신 그리드 전체 대비 퍼센트로 옮겨 슬라이드 이동을 계산 —
  // 이동 기물 요소 자신의 너비(12.5% = 칸 1개)를 기준으로 translate(N*100%)하면 실제 렌더 크기와
  // 무관하게 항상 정확히 N칸만큼 이동한다.
  const dxPct = (dto1 - dfr1) * 100, dyPct = (dto0 - dfr0) * 100;
  const pxu = (r, c) => { const [vr, vc] = dv(r, c); return [vc + 0.5, vr + 0.5]; };  // 화살표용 보드 칸 단위(0~8) 좌표
  // (v0.2.3 버그 수정) 탁월한 수의 금색(idea) 화살표와 빨간색(danger) 화살표가 같은 두 칸을 잇는 경우
  // (예: 내가 방금 둔 기물이 상대 기물 X를 반격하는 동시에 X도 내 기물을 위협하는 상호 공격) 두 화살표가
  // 정확히 같은 선 위에 정반대 방향으로 겹쳐 그려져 구분이 안 됐다 — 같은 두 칸을 잇는 화살표끼리
  // 묶어(칸 좌표 쌍을 방향 무관하게 정규화한 키), 그 선의 중심선을 기준으로 수직 방향으로 대칭
  // 평행이동시켜 나란한 두 선으로 보이게 한다.
  // (v0.5.5 버그 수정) 예전엔 이 묶음을 useMemo로 계산했는데, 위의 `if (!geo || !geo.from) return` 조기 반환
  // 뒤에 있어 수가 해석 불가 ↔ 가능으로 바뀌는 순간 훅 개수가 달라져 React가 "Rendered more hooks" 오류로
  // 화면을 통째로 날릴 수 있었다(extraArrows 기본값 []가 매 렌더 새 배열이라 메모 효과도 없었음) — 일반 계산으로.
  const arrowGroups = new Map();
  extraArrows.forEach((a, i) => {
    const fk = a.from[0] + "," + a.from[1], tk = a.to[0] + "," + a.to[1];
    const key = fk < tk ? fk + "|" + tk : tk + "|" + fk;
    if (!arrowGroups.has(key)) arrowGroups.set(key, []);
    arrowGroups.get(key).push(i);
  });
  const OFFSET_STEP = 0.16;
  const offsetArrows = extraArrows.map((a, i) => {
    const [x1, y1] = pxu(a.from[0], a.from[1]); const [x2, y2] = pxu(a.to[0], a.to[1]);
    const fk = a.from[0] + "," + a.from[1], tk = a.to[0] + "," + a.to[1];
    const key = fk < tk ? fk + "|" + tk : tk + "|" + fk;
    const idxInGroup = arrowGroups.get(key);
    if (!idxInGroup || idxInGroup.length < 2) return { ...a, x1, y1, x2, y2 };
    const slot = idxInGroup.indexOf(i);
    const centered = slot - (idxInGroup.length - 1) / 2;   // 그룹 중심선 기준 대칭 위치(-0.5, +0.5, ...)
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const px = -dy / len, py = dx / len;   // 선분에 수직인 단위벡터
    const off = centered * OFFSET_STEP;
    return { ...a, x1: x1 + px * off, y1: y1 + py * off, x2: x2 + px * off, y2: y2 + py * off };
  });
  return (
    <div>
      {/* (UI4) Board와 정확히 같은 padding/width 공식을 써서 퍼즐에서 애니메이션↔인터랙티브 보드 전환 시
          바깥 박스 크기가 바뀌어(도합 16px 차이) 보드가 "흔들리는" 것처럼 보이던 문제를 없앤다. */}
      {/* (버그 수정) Board와 마찬가지로 flex row 고정 px 대신 aspectRatio 그리드로 바꾸고, 겹쳐 그리는
          이동 기물·배지·화살표도 그리드 전체 대비 퍼센트/논리 좌표(0~8)로 옮겨, 컨테이너가 좁아져도
          (집중분석·퍼즐 화면 등) 칸이 정사각형을 벗어나거나 좌표·화살표가 어긋나지 않게 한다. */}
      <div style={{ width: inner + 20, maxWidth: "100%", padding: 10, borderRadius: 12, background: "linear-gradient(160deg,#3A2516,#241509)", border: "1px solid #000", margin: "0 auto", boxSizing: "border-box" }}>
        <div style={{ position: "relative", borderRadius: 4, overflow: "hidden", ...BOARD_GLOSS, boxSizing: "border-box", width: inner, maxWidth: "100%", aspectRatio: "1 / 1", display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gridTemplateRows: "repeat(8, 1fr)" }}>
          {rows.map((row, vr) => row.map((p, vc) => {
            const [r, c] = tx(vr, vc); const light = (r + c) % 2 === 0;
            const hideFrom = (r === fr[0] && c === fr[1]) || (isCastle && r === rookFr[0] && c === rookFr[1]);
            const isTo = r === to[0] && c === to[1];
            return (
              <div key={vr + "_" + vc} style={{ minWidth: 0, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", ...boardSquareBg(sk, light, r, c), boxShadow: (hideFrom || isTo) ? "inset 0 0 0 2px rgba(62,124,196,.6)" : "none" }}>
                {p && !hideFrom && <PieceGlyph key={"cap" + cyc} type={p.t} color={p.c} size={cell * 0.72} style={{ opacity: isTo && slid ? 0 : 1, transform: isTo && slid ? "scale(.2) rotate(8deg)" : "scale(1)", transition: isTo ? "opacity .22s ease .44s, transform .22s ease .44s" : "none" }} />}
              </div>
            );
          }))}
          {mp && <div key={cyc} style={{ position: "absolute", top: (dfr0 / 8 * 100) + "%", left: (dfr1 / 8 * 100) + "%", width: "12.5%", height: "12.5%", display: "flex", alignItems: "center", justifyContent: "center", transform: slid ? "translate(" + dxPct + "%," + dyPct + "%)" : "translate(0,0)", transition: slid ? "transform .6s cubic-bezier(.4,1.1,.5,1)" : "none", zIndex: 5 }}><PieceGlyph type={mp.t} color={mp.c} size={cell * 0.72} /></div>}
          {/* (버그 수정) 캐슬링일 때 룩도 킹과 똑같은 방식으로 슬라이드시킨다 */}
          {isCastle && rp && <div key={"rook" + cyc} style={{ position: "absolute", top: (drf0 / 8 * 100) + "%", left: (drf1 / 8 * 100) + "%", width: "12.5%", height: "12.5%", display: "flex", alignItems: "center", justifyContent: "center", transform: slid ? "translate(" + rookDxPct + "%," + rookDyPct + "%)" : "translate(0,0)", transition: slid ? "transform .6s cubic-bezier(.4,1.1,.5,1)" : "none", zIndex: 5 }}><PieceGlyph type={rp.t} color={rp.c} size={cell * 0.72} /></div>}
          {/* (18차 UX10) 컴퓨터가 두는 첫 수에도 수 체계 아이콘을 표기 */}
          {badge && QCOLOR[badge] && <div style={{ position: "absolute", top: ((dto0 - 0.16) / 8 * 100) + "%", left: ((dto1 + 0.7) / 8 * 100) + "%", width: "5.25%", height: "5.25%", borderRadius: "50%", background: QCOLOR[badge], color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #fff", boxShadow: "0 2px 5px rgba(0,0,0,.55)", zIndex: 6, opacity: slid ? 1 : 0, transition: "opacity .25s ease .5s" }}>{badgeIcon(badge, cell * 0.34)}</div>}
          <svg viewBox="0 0 8 8" preserveAspectRatio="none" width="100%" height="100%" style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: slid ? 1 : 0, transition: "opacity .3s .5s" }}>
            {/* (v0.2.2 기능) "내 기물이 공격받는다" 경고 화살표(danger) 색을 T.blunder(벽돌빛 갈색)에서
                확실한 붉은색(T.danger)으로 교체 — 리뷰 페이지의 같은 화살표와 색을 통일한다. */}
            <defs><marker id="dgr" markerUnits="strokeWidth" markerWidth="3" markerHeight="3" refX="2.83" refY="1.5" orient="auto"><path d="M0,0 L3,1.5 L0,3 Z" fill={T.danger} /></marker><marker id="idea" markerUnits="strokeWidth" markerWidth="3" markerHeight="3" refX="2.83" refY="1.5" orient="auto"><path d="M0,0 L3,1.5 L0,3 Z" fill={T.brass} /></marker></defs>
            {offsetArrows.map((a, i) => <line key={i} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke={a.kind === "danger" ? T.danger : T.brass} strokeWidth={0.1} strokeLinecap="round" markerEnd={"url(#" + (a.kind === "danger" ? "dgr" : "idea") + ")"} />)}
          </svg>
        </div>
      </div>
    </div>
  );
}
// (기능) 탁월한 수(희생) 뒤 "기물 점수를 되찾을 수 있는지" 엔진 PV로 판단하던 로직을 지우는 대신,
// color 진영의 기물 중 지금 상대에게 안전하게 잡힐 수 있는(SEE상 순손실이 나는) 기물 전부를 찾아,
// 그 각각을 실제로 잡을 수 있는 상대 기물마다 화살표 하나씩을 만든다 — "이후 수순을 두면 기물을
// 되찾는다"는 텍스트 설명 대신, 지금 당장 무엇이 위험한 상태인지를 보드 위에서 직접 보여준다.
// (버그 수정, 사용자 제보) ① 폰 공격자 판정에서 전진 방향이 반대로 계산돼 있었다(예: 백 폰이 실제로는
// 절대 잡을 수 없는, 자기 전진 방향과 반대쪽에서 잡는다고 표시됨) — canMove(P)와 이 파일의 다른
// 올바른 폰 방향 계산들(예: seeSquare가 쓰는 lva)과 같은 dir 공식(백=-1, 흑=+1)으로 통일했다.
// ② 사용자 요청 — 이 칸을 지키는 내 기물(수비자) 수가 실제로 그 칸을 노리는 상대 기물(공격자) 수보다
// 적으면(수비자<공격자, 즉 다 막아도 결국 하나는 뚫려 진짜로 위험한 상태) 공격하는 모든 기물에서
// 화살표를 그리고, 그렇지 않으면(수비자가 충분해 동가 이상 교환은 막히는 상태) 희생한 기물보다 값이
// 낮은 공격자에서만 화살표를 그린다(더 싼 기물로 잡아도 이득이라는 뜻이라 여전히 위험하기 때문).
export function hangingPieceArrows(board, color) {
  const enemy = color === "w" ? "b" : "w";
  const out = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== color || p.t === "K") continue;
    if (!(seeSquare(board, r, c, enemy) > 0 && canCaptureSquareLegally(board, r, c, enemy))) continue;
    const attackers = [];
    const dir = enemy === "w" ? -1 : 1;
    for (let rr = 0; rr < 8; rr++) for (let cc = 0; cc < 8; cc++) {
      const ap = board[rr][cc]; if (!ap || ap.c !== enemy) continue;
      const can = ap.t === "P" ? (Math.abs(cc - c) === 1 && r - rr === dir) : canMove(board, ap.t, enemy, rr, cc, r, c, true);
      if (can) attackers.push({ from: [rr, cc], val: VAL[ap.t] });
    }
    const defenders = countLegalCapturesOnSquare(board, r, c, color);
    const showAll = defenders < attackers.length;
    for (const a of attackers) {
      if (showAll || a.val < VAL[p.t]) out.push({ from: a.from, to: [r, c], kind: "danger" });
    }
  }
  return out;
}
// (버그 수정) PIECE_KOR 값("킹"·"퀸"·"룩"·"비숍"·"폰"은 받침 있음, "나이트"만 받침 없음)에 조사를
// 하드코딩해 붙이면(예: 항상 "를") 받침 있는 기물 이름에는 "룩를"처럼 문법이 깨졌다 — 유니코드
// 완성형 한글의 마지막 글자 코드로 받침 유무를 계산해 조사를 올바르게 골라 붙인다.
export function hasBatchim(word) {
  if (!word) return false;
  const code = word.charCodeAt(word.length - 1);
  // (v0.5.6) 숫자로 끝나면 읽는 소리로 — 영·일·삼·육·칠·팔은 받침 있음("퍼즐 #10이", "#12가").
  if (code >= 48 && code <= 57) return "013678".includes(word[word.length - 1]);
  if (code < 0xAC00 || code > 0xD7A3) return false; // 한글 완성형 범위 밖(영문 등)이면 받침 없는 쪽으로
  return (code - 0xAC00) % 28 !== 0;
}
const josaEunNeun = (w) => w + (hasBatchim(w) ? "은" : "는");
const josaEulReul = (w) => w + (hasBatchim(w) ? "을" : "를");
export const josaGwaWa = (w) => w + (hasBatchim(w) ? "과" : "와");
/* ============================================================ 자체 포지션 평가 AI (FEN·PGN 결합) ============================================================
   Stockfish 기반 수 등급 판정(brilliant~blunder)은 그대로 유지한다 — 이 평가 체계는 그 등급을
   대체하지 않고, MILKU·KOKOA의 코멘트에 "왜 그런지" 근거를 덧붙이는 보조 신호로만 쓴다. 세 갈래를
   하나의 사실 목록으로 합친다.
   1) FEN 기반 — 기물 점수차(materialDiff, 기존 함수 재사용), 기물 긴장(양쪽에서 지금 안전하게
      잡힐 수 있는 기물 전체 — 위 sacrificedPieceKor가 쓰는 seeSquare+canCaptureSquareLegally
      탐색과 같은 원리지만, 가장 큰 손실 하나만 보지 않고 양쪽 전부를 모은다).
   2) PGN 기반 — 기물별 이동 횟수(미개발 기물 파악), 캐슬링/앙파상 권리(replaySans가 이미 누적
      계산해 두는 값을 그대로 재사용).
   3) 나쁜 수 이후 — 상대의 응징 수순(새 엔진 로직을 만들지 않고 기존 genPunishLine 재사용).
*/
// FEN 기반 — 기물 긴장. color 진영과 상대 진영 양쪽에서 지금 SEE상 순손실(>0)이 나는(=안전하게
// 잡힐 수 있는) 기물을 전부 모은다.
export function tensionFacts(board, color) {
  const enemy = color === "w" ? "b" : "w";
  const mine = [], theirs = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.t === "K") continue;
    if (p.c === color) {
      const loss = seeSquare(board, r, c, enemy);
      if (loss > 0 && canCaptureSquareLegally(board, r, c, enemy)) mine.push({ sq: [r, c], piece: p.t, val: loss });
    } else {
      const gain = seeSquare(board, r, c, color);
      if (gain > 0 && canCaptureSquareLegally(board, r, c, color)) theirs.push({ sq: [r, c], piece: p.t, val: gain });
    }
  }
  mine.sort((a, b) => b.val - a.val); theirs.sort((a, b) => b.val - a.val);
  return { mine, theirs };
}
// 캐슬링/앙파상 권리 — replaySans가 매 수마다 이미 누적 계산해 두는 rights/ep를 그대로 재사용한다
// (sansToFen과 같은 캐시를 공유하므로 별도 재계산 비용이 거의 없다).
function castleEpFacts(sans, color, fenRoot) {
  const { rights, ep } = fenRoot ? replayFromFen(fenRoot, sans) : replaySans(sans);
  const enemy = color === "w" ? "b" : "w";
  const mineHas = color === "w" ? (rights.K || rights.Q) : (rights.k || rights.q);
  const enemyHas = enemy === "w" ? (rights.K || rights.Q) : (rights.k || rights.q);
  return { myCastleRights: mineHas, enemyCastleRights: enemyHas, epAvailable: !!ep };
}
// (버그 수정) useEngine 훅이 돌려주는 인스턴스와 getAnalysisPool의 워커 래퍼는 evaluateMulti
// 인자 순서가 다르다 — 전자는 (fen,depth,multipv,movetime,onProgress,onLines,slot) 7개, 후자는
// onProgress가 아예 없는 (fen,d,multipv,mt,onLines,slot) 6개. 이 차이를 모르고 그대로 호출하면
// slot 문자열이 워커 래퍼에서는 onLines 자리에 들어가 나중에 함수처럼 호출되며 크래시할 수 있다
// (undefined가 아니라 실제 문자열이 그 자리에 들어가므로). useEngine 인스턴스만 갖는 status
// 필드로 두 종류를 구분해 각자 맞는 인자 개수로 호출한다.
export function callEvaluateMulti(engine, fen, depth, multipv, movetime, slot) {
  if ("status" in engine) return engine.evaluateMulti(fen, depth, multipv, movetime, undefined, undefined, slot);
  return engine.evaluateMulti(fen, depth, multipv, movetime, undefined, slot);
}
/* ============================================================ MEC — Move Evaluation Codification (FEN·PGN 기반 재구축) ============================================================
   (재설계) 처음엔 "오프닝 원칙 위반 여부"를 판정했는데, 실전에서 문제가 드러났다 — 퀸이 나이트에게
   그냥 잡히는 블런더에 "공격받지도 않는 룩 걱정에 폰 뒤에 숨어라"는 무관한 원칙을 갖다 붙이는 식으로,
   추상적인 원칙과 실제 이 수의 인과관계가 없는데도 마치 원인인 것처럼 보였다. 그래서 "원칙 위반
   판정" 접근을 버리고, 이 수가 실제로 만들어내는 구체적인 사실만 코드화하는 쪽으로 다시 세웠다 —
   판정(옳다/그르다)이 아니라 사실(FEN상 지금 뭘 위협·방어하는지, PGN상 몇 수를 썼는지)만 보여주고,
   해석은 그 사실들의 우선순위(아래 순서)로 자연스럽게 드러나게 한다. 예: 블런더의 원인은 대개
   tensionFacts(진짜 걸린 기물)가 최상위로 이미 말해주므로, 더 이상 무관한 스타일 조언이 끼어들
   여지가 없다.
   1) FEN — 기물 긴장(tensionFacts, 최우선 — 진짜 걸린 기물이야말로 대부분의 블런더의 실제 원인).
   2) FEN — 회피·반격(evasionFact, 아래) — 걸려 있던 고가치 기물을 안전한 칸으로 옮기면 회피,
      그러면서 상대의 동가·고가 기물까지 새로 노리면 반격.
   3) FEN — 이 수가 새로 만든 위협·방어(controlFacts, 아래) — "비숍이 이제 f7을 노린다", "이 수가
      위태롭던 폰을 미리 지킨다" 같은, 이동한 기물의 실제 공격/방어 범위에 근거한 사실.
   4) PGN — 템포 낭비(tempoWasteFact, 아래) — 한 번에 갈 수 있던 폰을 두 수에 나눠 감.
   5) PGN — 캐슬링/앙파상은 판정 없이 정보로만(권리를 잃었다/퀸사이드라 a폰이 약하다).
   여러 수에 걸친 기물 재배치 계획(엔진 PV 기반)은 비용이 커서 다루지 않는다(v0.7.2에 버튼과 코드를 삭제).
   각 사실은 매번 같은 문장이면 기계적으로 들려서(MEC_PHRASES) 여러 표현을 두고 ply로 순환시킨다.
*/
const MEC_OPENING_PLY_LIMIT = 24; // 한 진영 기준 12수 안팎 — 캐슬링 권리 상실 안내는 이 구간에서만.
// FEN 기반 — 이 수가 새로 만든 통제력. 이동한 기물이 도착 칸에서 실제로 공격 가능한 칸들을 훑어,
// 상대 기물이면 위협(SEE상 순이득이 있을 때만 — 그냥 막혀 있는 공격은 위협이 아니다), 내 기물이면
// "이 수 덕분에 새로 안전해졌는지"(이 수 전엔 뺏길 수 있었는데 지금은 아님)만 방어로 인정한다.
function controlFacts(sansBeforeMove, san, color, fenRoot) {
  const enemy = color === "w" ? "b" : "w";
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || info.castle) return { threats: [], defends: [] };
  const after = applySan(before, san, color);
  const [tr, tc] = info.to;
  const mover = after[tr][tc];
  if (!mover) return { threats: [], defends: [] };
  const threats = [], defends = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (r === tr && c === tc) continue;
    const controllable = mover.t === "P"
      ? (Math.abs(c - tc) === 1 && (color === "w" ? r === tr - 1 : r === tr + 1))
      : canMove(after, mover.t, color, tr, tc, r, c, true);
    if (!controllable) continue;
    const target = after[r][c];
    if (target && target.c === enemy && target.t !== "K") {
      if (seeSquare(after, r, c, color) > 0) threats.push({ sq: [r, c], piece: target.t });
    } else if (target && target.c === color) {
      const wasWeak = seeSquare(before, r, c, enemy) > 0;
      const stillWeak = seeSquare(after, r, c, enemy) > 0;
      if (wasWeak && !stillWeak) defends.push({ sq: [r, c], piece: target.t });
    }
  }
  return { threats, defends };
}
// PGN 기반 — 시작 위치 기물마다 "색+종류+시작칸" id를 부여하고 수순 전체를 다시 재생하며 몇 번
// 움직였는지 센다(sansToUci와 동일한 재생 방식 — 캐슬링은 킹·룩 둘 다 세고, 프로모션은 같은 기물의
// 정체성을 유지한 채 승격). id는 곧 "시작 칸"이므로, 한 번도 안 움직인 기물은 counts에 없다. grid도
// 함께 돌려줘(현재 각 칸에 놓인 기물의 id) 아래 MEC 판정이 "이 기물이 몇 번째로 움직이는 건지"를
// 이 수를 두기 직전 상태 기준으로 바로 조회할 수 있게 한다. firstMovePly는 그 기물이 시작 칸을 처음
// 떠난 수의 인덱스(그 시점 보드를 재구성해, "그때 곧장 지금 칸으로 갈 수 있었는지" 같은 판정에 쓴다).
function pieceMoveState(sans, fenRoot) {
  let board = fenRoot ? fenRoot.board : startBoard();
  const grid = {};
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = board[r][c]; if (p) grid[r + "," + c] = p.c + p.t + sqName(r, c); }
  const counts = {}, firstMovePly = {};
  const bump = (id, ply) => { if (!id) return; if (!counts[id] && ply != null) firstMovePly[id] = ply; counts[id] = (counts[id] || 0) + 1; };
  sans.forEach((s, i) => {
    const color = plyIsWhite(i, fenRoot ? fenRoot.turn : "w") ? "w" : "b";
    const info = sanSrc(board, s, color);
    if (!info) return;
    if (info.castle) {
      const rank = color === "w" ? 7 : 0;
      const kFrom = rank + ",4", kTo = rank + "," + (info.castle === "k" ? 6 : 2);
      const rFrom = rank + "," + (info.castle === "k" ? 7 : 0), rTo = rank + "," + (info.castle === "k" ? 5 : 3);
      bump(grid[kFrom], i); bump(grid[rFrom], i);
      grid[kTo] = grid[kFrom]; delete grid[kFrom];
      grid[rTo] = grid[rFrom]; delete grid[rFrom];
    } else {
      const [fr, fc] = info.from, [tr, tc] = info.to;
      const fromKey = fr + "," + fc, toKey = tr + "," + tc;
      bump(grid[fromKey], i);
      grid[toKey] = grid[fromKey]; delete grid[fromKey];
    }
    board = applySan(board, s, color);
  });
  return { grid, counts, firstMovePly }; // counts: id("wNb1" 등) -> 움직인 횟수, grid: "r,c" -> 그 칸의 현재 id
}
// PGN 기반 — 템포 낭비(폰). (재설계) 예전엔 같은 폰의 "두 번째" 전진마다 매번 "그때 두 칸 갈 수 있었다"고 지적했는데, 이러면
// 낭비를 저지른 그 수(첫 전진)가 아니라 한참 뒤 무관한 후속 수에마다 반복해서 붙는 게 어색하고, 첫
// 전진이 상대 기물을 쫓아내는 등 실질적인 이득이 있었어도(예: 진짜로는 좋은 수인데도) 무조건 낭비로
// 몰았다. 이제 "두 칸 갈 수 있었는데 한 칸만 간 바로 그 수"에만, 그리고 그 수 자체가 이미 나쁜 등급
// (kind)이고 상대 기물을 쫓아내는 등 새 위협을 전혀 만들지 않았을 때만 붙인다 — 좋은 수거나 뭔가를
// 얻어낸 수라면 애초에 "낭비"라고 부를 수 없다.
function tempoWasteFact(sansBeforeMove, san, color, kind, fenRoot) {
  if (MEC_GOOD_KINDS.includes(kind)) return null; // 좋은 수엔 낭비랄 게 없다
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(board, san, color);
  if (!info || info.piece !== "P" || info.isCap || info.castle) return null;
  const [fr, fc] = info.from, [tr, tc] = info.to;
  const startRank = color === "w" ? 6 : 1;
  if (fr !== startRank || Math.abs(tr - fr) !== 1) return null; // 홈 랭크에서 한 칸만 나간 이동만 대상
  const dir = color === "w" ? -1 : 1;
  const twoStepR = fr + 2 * dir;
  if (board[twoStepR] && board[twoStepR][fc]) return null; // 두 칸째가 애초에 막혀 있었으면 낭비가 아니다
  const ctrl = controlFacts(sansBeforeMove, san, color, fenRoot);
  if (ctrl.threats.length) return null; // 상대 기물을 쫓아내는 등 새 위협을 만들었다면 낭비가 아니다
  return { kind: "tempo" };
}
// PGN 기반 — 나이트·비숍의 비효율적인 전개(템포 낭비). 이미 한 번 이상 움직인 기물이 이번 수로
// (1) 정확히 자기 시작 칸으로 되돌아가거나(개발한 걸 완전히 무르는 것), (2) 상대 폰에게 쫓겨(그
// 폰이 지금 이 기물이 있던 칸을 공격 중이라 밀려난 것) 다른 칸으로 옮기는데, 그 도착 칸이 사실
// 시작 칸에서 곧장 한 수만에 갈 수 있는 자리였다면(=시작 칸을 처음 떠난 그 순간의 보드를 다시
// 만들어 확인) — 상대에게 폰 한 수로 템포를 거저 내주며 같은 자리에 두 수를 들여 도착한 셈이다.
// 좋은 수(kind가 이미 좋음)면 그럴 만한 이유가 있었을 가능성이 높으므로 지적하지 않는다.
function pieceDetourFact(sansBeforeMove, san, color, kind, fenRoot) {
  if (MEC_GOOD_KINDS.includes(kind)) return null;
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(board, san, color);
  if (!info || info.castle || !["N", "B"].includes(info.piece)) return null;
  const { grid, counts, firstMovePly } = pieceMoveState(sansBeforeMove, fenRoot);
  const id = grid[info.from[0] + "," + info.from[1]];
  if (!id || !counts[id]) return null; // 이 기물의 첫 이동이면 대상이 아니다
  const originSq = id.slice(2); // "wNb1" -> "b1"
  const originC = FILES.indexOf(originSq[0]), originR = 8 - parseInt(originSq[1], 10);
  const [fr, fc] = info.from, [tr, tc] = info.to;
  if (tr === originR && tc === originC) return { kind: "returned", piece: info.piece };
  const enemy = color === "w" ? "b" : "w";
  const dir = enemy === "w" ? -1 : 1; // 상대 폰이 전진하는 방향
  const pr = fr - dir;
  const chasedByPawn = (fc > 0 && board[pr] && board[pr][fc - 1] && board[pr][fc - 1].c === enemy && board[pr][fc - 1].t === "P")
    || (fc < 7 && board[pr] && board[pr][fc + 1] && board[pr][fc + 1].c === enemy && board[pr][fc + 1].t === "P");
  if (!chasedByPawn) return null;
  const ply = firstMovePly[id];
  if (ply == null) return null;
  const originBoard = boardOfRoot(fenRoot, sansBeforeMove.slice(0, ply));
  const directCap = !!originBoard[tr][tc];
  if (!canMove(originBoard, info.piece, color, originR, originC, tr, tc, directCap)) return null;
  return { kind: "detour", piece: info.piece };
}
// FEN 기반 — 회피/반격. 가치가 높은(폰 제외) 내 기물이 이 수를 두기 전부터 SEE상 걸려 있었는데,
// 이 수가 바로 그 기물을 움직여 더 이상 안전하게 잡히지 않는 칸으로 옮겼다면 "회피". 그 와중에
// 도착 칸에서 상대의 가치가 같거나 더 높은 기물을 SEE상 이득 있게 새로 노린다면 한 단계 더 적극적인
// FEN 기반 — 단순 되잡기. 상대의 직전 수가 어떤 칸에서 캡처였고, 이번 수도 같은 칸을 잡는
// 캡처라면 "기물을 교환한 것뿐"이라는 가장 직관적인 이유를 짚어준다. 되잡을 수 있는 내 기물이
// 이 자리 하나뿐이면(대안이 없어 굳이 설명할 필요가 없을 만큼 명백한 수) onlyCandidate를 함께
// 돌려준다 — "유일한 수" 등급 판정이 이런 수를 제외하는 데 재사용한다.
function recaptureFact(sansBeforeMove, san, color, fenRoot) {
  if (!sansBeforeMove.length) return null;
  const enemy = color === "w" ? "b" : "w";
  const lastSan = sansBeforeMove[sansBeforeMove.length - 1];
  const prevBoard = boardOfRoot(fenRoot, sansBeforeMove.slice(0, -1));
  const oppInfo = sanSrc(prevBoard, lastSan, enemy);
  if (!oppInfo || !oppInfo.isCap) return null;
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(board, san, color);
  if (!info || !info.isCap || info.castle) return null;
  if (info.to[0] !== oppInfo.to[0] || info.to[1] !== oppInfo.to[1]) return null;
  const captured = board[info.to[0]][info.to[1]];
  if (!captured) return null; // 이 수 자체가 앙파상이면(도착 칸이 비어 있음) 대상 아님
  const onlyCandidate = countLegalCapturesOnSquare(board, info.to[0], info.to[1], color) === 1;
  return { piece: info.piece, capturedPiece: captured.t, onlyCandidate };
}
// "반격" — 그냥 도망만 간 게 아니라 되받아친 것이다.
function evasionFact(sansBeforeMove, san, color, fenRoot) {
  const enemy = color === "w" ? "b" : "w";
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || info.castle || info.piece === "P") return null;
  const [fr, fc] = info.from, [tr, tc] = info.to;
  if (seeSquare(before, fr, fc, enemy) <= 0) return null; // 애초에 걸려 있지 않았으면 회피가 아니다
  // (R1/R2와의 역할 분리) 이 기물을 위협하는 상대의 최소가치 공격자가 이 기물과 같은 가치라면,
  // 그건 일방적인 "위협"이 아니라 대등한 "교환 요청"(exchangeOfferFact) 상황이다 — 그 요청에
  // 응하지 않고 물러나는 건 "위협을 피한다"가 아니라 "교환 요청을 거절한다"고 표현해야 하므로
  // (exchangeOfferResponseFact가 담당), 여기서는 그 경우를 회피 판정에서 제외한다.
  const mainAttacker = lva(before, fr, fc, enemy);
  if (mainAttacker && VAL[mainAttacker.t] === VAL[info.piece]) return null;
  const after = applySan(before, san, color);
  if (seeSquare(after, tr, tc, enemy) > 0) return null; // 옮긴 자리도 여전히 잡히면 회피 실패
  const mover = after[tr][tc];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (r === tr && c === tc) continue;
    const target = after[r][c];
    if (!target || target.c !== enemy || target.t === "K") continue;
    if (VAL[target.t] < VAL[mover.t]) continue;
    if (!canMove(after, mover.t, color, tr, tc, r, c, true)) continue;
    if (seeSquare(after, r, c, color) > 0) return { kind: "counter", piece: info.piece, target: target.t };
  }
  return { kind: "evade", piece: info.piece };
}
// FEN 기반 — 폰끼리 교환. 이 수가 폰으로 폰을 잡는 수(앙파상 포함)라면, 잡은 뒤 내 폰이 중앙에
// 더 가까워졌는지(같은 자리 유지 포함)로 좋은/나쁜 선택을 가른다 — "폰 교환은 사이드에서 중앙
// 쪽으로 하라"는 원칙을 SEE 없이 파일 거리만으로 그대로 코드화한 것.
function pawnTradeFact(sansBeforeMove, san, color, fenRoot) {
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(board, san, color);
  if (!info || info.piece !== "P" || !info.isCap || info.castle) return null;
  const [tr, tc] = info.to;
  const isEp = !board[tr][tc]; // 캡처인데 도착 칸이 비어 있으면 앙파상
  const capturedR = isEp ? (color === "w" ? tr + 1 : tr - 1) : tr;
  const captured = isEp ? { t: "P" } : board[tr][tc];
  if (!captured || captured.t !== "P") return null; // 폰끼리 교환일 때만
  const fromSq = FILES[info.from[1]] + (8 - info.from[0]);
  const capturedSq = FILES[tc] + (8 - capturedR);
  const fromDist = Math.abs(info.from[1] - 3.5), toDist = Math.abs(tc - 3.5);
  return { fromSq, capturedSq, good: toDist <= fromDist };
}
// FEN 기반 — 상호 폰 긴장. 이 수(폰을 잡지 않는 전진)가 내 폰을 상대 폰과 서로 대각선으로 마주보게
// 만들면(둘 다 서로를 잡을 수 있는 상태 — 아직 어느 쪽도 잡지 않은 순수 긴장) 그 자체를 사실로
// 짚어준다. 폰의 대각선 캡처는 서로 마주보면 항상 상호적이라, 한쪽만 확인하면 된다.
function pawnTensionFact(sansBeforeMove, san, color, fenRoot) {
  const enemy = color === "w" ? "b" : "w";
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(board, san, color);
  if (!info || info.piece !== "P" || info.isCap || info.castle) return null;
  const after = applySan(board, san, color);
  const [tr, tc] = info.to;
  const dir = color === "w" ? -1 : 1;
  for (const dc of [-1, 1]) {
    const er = tr + dir, ec = tc + dc;
    if (er < 0 || er > 7 || ec < 0 || ec > 7) continue;
    const target = after[er][ec];
    if (target && target.c === enemy && target.t === "P") return true;
  }
  return false;
}
// 같은 사실을 매번 똑같은 문장으로만 말하면 기계적으로 들려서, 유형별로 여러 표현을 두고 이 수의
// ply(=sansBeforeMove.length)로 순환시킨다(REVIEW_COACH_COPY가 등급별 코멘트를 ply로 순환시키는
// 것과 같은 방식) — 매번 랜덤하게 바뀌진 않지만, 대국을 훑어보는 동안 문구가 다양해진다. 기물
// 이름(PIECE_KOR)은 "나이트"만 받침이 없어 조사가 갈리므로, 직접 붙이지 않고 josa* 헬퍼를 쓴다.
// (v0.7.2) 전술 이름(문장·번역에 같은 표기를 쓴다)과 탐지 결과 → 문장 변환.
const tacName = (k) => lcLatin(({ fork: t("포크"), skewer: t("스큐어"), discoveredAttack: t("디스커버드 어택"), discoveredCheck: t("디스커버드 체크"), doubleCheck: t("더블 체크"), promotion: t("승격") })[k] || k);
const PKU = (c) => PIECE_KOR[String(c).toUpperCase()];
// 핀을 건 기물(s)과 묶인 기물(x)이 이루는 직선의 종류 — 같은 파일이면 파일 문자, 같은 랭크면 랭크 번호, 아니면 대각선.
const pinLine = (q) => !q || !q.s || !q.x ? null : q.s[0] === q.x[0] ? { kind: "file", name: q.s[0] } : q.s[1] === q.x[1] ? { kind: "rank", name: q.s[1] } : { kind: "diag" };
function mecTacticPhrase(tac, seed) {
  switch (tac.kind) {
    case "fork": return MEC_PHRASES.fork(PKU(tac.piece), PKU(tac.targets[0].type), PKU(tac.targets[1].type), seed);
    case "pinAbs": return MEC_PHRASES.pinAbs(PKU(tac.piece), PKU(tac.pinned), seed, pinLine(tac.squares));
    case "pinRel": return MEC_PHRASES.pinRel(PKU(tac.piece), PKU(tac.pinned), PKU(tac.behind), seed);
    case "skewer": return MEC_PHRASES.skewer(PKU(tac.piece), PKU(tac.front), PKU(tac.back), seed);
    case "discoveredAttack": return MEC_PHRASES.discoveredAttack(PKU(tac.piece), PKU(tac.slider), PKU(tac.target), seed);
    case "discoveredCheck": return MEC_PHRASES.discoveredCheck(PKU(tac.piece), PKU(tac.by), seed);
    case "doubleCheck": return MEC_PHRASES.doubleCheck(seed);
    case "backRank": return MEC_PHRASES.backRank(PKU(tac.piece), seed);
    case "mateThreat": return MEC_PHRASES.mateThreat(tac.san, seed);
    case "promotion": return MEC_PHRASES.promotion(PKU(tac.piece), seed);
    case "passedPawn": return MEC_PHRASES.passedPawn(tac.left, tac.squares.to, seed);
    default: return null;
  }
}
const MEC_POOR_KINDS = ["inaccuracy", "mistake", "miss", "blunder"];
const tacticKeyword = (k) => ({ fork: t("포크"), pinAbs: t("핀"), pinRel: t("핀"), skewer: t("스큐어"), discoveredAttack: t("디스커버드 어택"), discoveredCheck: t("디스커버드 체크"), doubleCheck: t("더블 체크"), backRank: t("백랭크"), mateThreat: t("체크메이트"), promotion: t("승격"), passedPawn: t("통과폰") })[k] || null;
function mecStrategyPhrase(f, good, seed) {
  switch (f.kind) {
    case "luft": return MEC_PHRASES.luft(seed);
    case "shield": return MEC_PHRASES.shield(good, seed);
    case "outpost": return MEC_PHRASES.outpost(PKU(f.piece), f.squares.to, seed);
    case "seventh": return MEC_PHRASES.seventh(PKU(f.piece), seed);
    case "openLine": return MEC_PHRASES.openLine(PKU(f.piece), seed);
    case "centerPawn": return MEC_PHRASES.centerPawn(f.square, seed);
    case "centerControl": return MEC_PHRASES.centerControl(f.square, seed);
    case "passedCreated": return MEC_PHRASES.passedCreated(f.square, seed);
    case "doubled": return MEC_PHRASES.doubled(good, seed);
    case "isolated": return MEC_PHRASES.isolated(good, seed);
    case "kingActivation": return MEC_PHRASES.kingActivation(seed);
    case "kingWalk": return MEC_PHRASES.kingWalk(good, seed);
    case "passiveMinor": return MEC_PHRASES.passiveMinor(PKU(f.piece), f.count, seed);
    case "wingSpace": return MEC_PHRASES.wingSpace(f.file, f.side === "queen" ? t("퀸사이드") : t("킹사이드"), seed);
    default: return null;
  }
}
export function mecPick(variants, seed) { return variants[((seed % variants.length) + variants.length) % variants.length]; }
// FEN 기반 — 공짜 기물을 잡지 않고도 좋은 수. 상대의 방치된(공짜로 잡을 수 있는) 기물이 있는데
// 이 수가 그걸 잡지 않았고, 그런데도 이 수의 Stockfish 등급이 나쁘지 않다면(MEC_GOOD_KINDS)
// "잡지 않았지만 여전히 좋은 수"임을 짚어준다. bestSan(호출부가 activeMove.best로 넘김 — 실제
// 둔 수가 엔진 최선수가 아닐 때만 채워짐)이 바로 그 기물을 잡는 수라면, 잡는 게 객관적으로
// 최선이었다는 사실까지 구체적으로 밝힌다.
const MEC_GOOD_KINDS = ["brilliant", "best", "only", "excellent", "good", "book"];
function declinedCaptureFact(sansBeforeMove, san, color, kind, bestSan, fenRoot) {
  if (!MEC_GOOD_KINDS.includes(kind)) return null;
  const enemy = color === "w" ? "b" : "w";
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info) return null;
  // (BUG-078) 이 수가 기물을 잡거나 체크를 거는 수면 "공짜 기물을 안 잡았다"는 말은 맞지 않는다.
  if (info.isCap || /[+#]$/.test(san)) return null;
  const hanging = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = before[r][c]; if (!p || p.c !== enemy || p.t === "K") continue;
    if (seeSquare(before, r, c, color) > 0 && canCaptureSquareLegally(before, r, c, color)) hanging.push({ sq: [r, c], piece: p.t });
  }
  if (!hanging.length) return null;
  const capturedThisSq = info.isCap ? info.to.join(",") : null;
  const stillHanging = hanging.filter((h) => h.sq.join(",") !== capturedThisSq);
  if (!stillHanging.length) return null; // 이 수가 이미 그 기물을 잡았다 — 해당 없음
  let wasBestCapture = false;
  if (bestSan) {
    const bestInfo = sanSrc(before, bestSan, color);
    if (bestInfo && bestInfo.isCap && stillHanging.some((h) => h.sq.join(",") === bestInfo.to.join(","))) wasBestCapture = true;
  }
  return { piece: stillHanging[0].piece, wasBestCapture };
}
// FEN 기반(재료 우위) + 등급 기반 — 기물 교환의 전략적 타당성. 동가 교환(N-N, B-B, R-R, Q-Q 등 —
// 폰끼리 교환은 pawnTradeFact가 이미 다루므로 여기서는 뺀다)일 때, 이 수를 두기 전 기물 점수차로
// 유리/불리를 가르고, 그 상황에서 교환하는 게 원칙적으로 맞는 선택인지를 실제 등급과 대조한다 —
// 유리하면 교환은 단순화 전략으로 원래 좋고, 불리하면 원래 피해야 하지만 예외(최선 이상=불가피,
// 우수/좋음=그래도 괜찮은 선택)를 인정한다. 등급이 그 기대와 어긋나면(유리한데 나쁜 교환, 불리한데
// 나쁜 교환) 반대로 "목적 없는 교환"이었다는 신호로 본다.
// (버그 수정) "이기고 있다/지고 있다"는 원래 실제 포지션 평가(승패 형세)를 뜻하는데, 예전엔
// materialDiff(순수 기물 점수차)로만 판정했다 — 포지션이 확실히 유리해도(예: +0.7) 기물 점수 자체는
// 팽팽하거나 살짝 밀리는 국면이 흔해서, 이기고 있는데도 "지고 있을 때는 교환을 피하는 게 좋다"는
// 엉뚱한 문구가 나왔다. 이 수를 두기 직전 엔진 평가(beforeCp, mover 관점 — 양수면 이 수를 두는
// 쪽이 유리)가 있으면 그걸로 유·불리를 가르고, 평가가 없을 때만(자유 탐색 등) materialDiff로 대체한다.
function exchangeFact(sansBeforeMove, san, color, kind, beforeCp, fenRoot) {
  if (!kind) return null;
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(board, san, color);
  if (!info || !info.isCap || info.castle || info.piece === "P") return null;
  const captured = board[info.to[0]][info.to[1]];
  if (!captured || VAL[captured.t] !== VAL[info.piece]) return null; // 동가 교환일 때만
  const diff = beforeCp != null ? beforeCp : materialDiff(board, color) * 100;
  if (Math.abs(diff) < 40) return null; // 팽팽하면 유·불리 프레이밍이 적용되지 않는다
  const ahead = diff > 0;
  const good = MEC_GOOD_KINDS.includes(kind);
  const strong = ["brilliant", "best", "only"].includes(kind);
  return { ahead, good, strong };
}
// fr,fc의 기물(board 기준 color 소유)이 tr,tc 칸을 공격/방어할 수 있는지 — canCaptureSquareLegally처럼
// 보드 전체를 훑는 게 아니라, 이미 알고 있는 특정 기물 하나에 대해서만 확인하는 버전.
function attacksSquareRaw(board, fr, fc, tr, tc, color) {
  const p = board[fr][fc]; if (!p || p.c !== color) return false;
  if (fr === tr && fc === tc) return false;
  if (p.t === "P") { const dir = color === "w" ? -1 : 1; return tr - fr === dir && Math.abs(tc - fc) === 1; }
  if (p.t === "K") return Math.abs(tr - fr) <= 1 && Math.abs(tc - fc) <= 1;
  return canMove(board, p.t, color, fr, fc, tr, tc, true);
}
// (BUG-078) 이 수가 상대 기물을 잡는 수인데도 코치가 잡은 사실을 한마디도 안 하고 엉뚱한 사실(안 잡은 폰, 잠재 위협,
// 방치된 다른 기물)을 대표 문장으로 내던 문제 — 잡는 수는 "무엇을 얻었는가"가 가장 먼저 말해야 할 사실이다.
// 잡기 전 SEE가 양수면 순이득(공짜·방어 부족), 0이면 대등 교환, 음수면 손해 보는 교환(희생은 다른 경로가 설명).
function captureFact(sansBeforeMove, san, color, fenRoot) {
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || !info.isCap || info.castle) return null;
  const captured = before[info.to[0]][info.to[1]];
  if (!captured || captured.t === "K") return null;   // 앙파상은 폰 교환 쪽(pawnTradeFact)이 다룬다
  const gain = seeSquare(before, info.to[0], info.to[1], color);
  return { piece: captured.t, win: gain > 0, hang: gain > 0 && !(countAttackers(before, info.to[0], info.to[1], color === "w" ? "b" : "w") > 0) };
}
// (신규) "수비자 제거"(Remove the Defender) — 이 수가 상대 기물을 잡았는데, 잡힌 그 기물이 다른
// 상대 기물 Y를 지키고 있었다면(=Y 칸을 되잡을 수 있었다면), 그 수비자가 사라지며 Y가 공짜로(SEE상
// 순이득) 잡히게 된다. 이 수를 두기 전에는 Y가 이미 공짜로 잡히는 상태가 아니었어야(=이 수가 원인)
// 하고, 이 수를 둔 뒤에는 실제로 합법적으로 잡을 수 있어야 한다. 대부분 이어지는 수가 최선의 수뿐인
// 명확하고 강력한 전술이라, mecFacts에서 다른 어떤 사실보다 우선한다.
function removeDefenderFact(sansBeforeMove, san, color, fenRoot) {
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || !info.isCap || info.castle) return null;
  const enemy = color === "w" ? "b" : "w";
  const [dr, dc] = info.to;   // 잡힌(=사라진 수비자) 기물이 있던 칸
  const removedDefender = before[dr][dc];
  if (!removedDefender || removedDefender.c !== enemy) return null;
  const after = applySan(before, san, color);
  // (BUG-077) 잡은 기물이 바로 되잡히는 수는 "수비자 제거"가 아니라 그냥 교환이다 — 상대가 되잡느라 한 수를
  // 쓰면 Y를 가져갈 틈도 사라진다. 잡은 칸에 상대가 합법적으로 되잡을 수 없을 때만 인정한다.
  if (canCaptureSquareLegally(after, dr, dc, enemy)) return null;
  let best = null;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (r === dr && c === dc) continue;
    const y = before[r][c];
    if (!y || y.c !== enemy || y.t === "K") continue;
    if (!attacksSquareRaw(before, dr, dc, r, c, enemy)) continue;      // 방금 잡힌 기물이 Y를 지키고 있었는가
    if (seeSquare(before, r, c, color) > 0) continue;                  // 이 수 전에도 이미 공짜로 잡혔다면 이 수 덕분이 아니다
    const gain = seeSquare(after, r, c, color);
    if (gain > 0 && canCaptureSquareLegally(after, r, c, color)) {
      if (!best || gain > best.gain) best = { targetSq: [r, c], targetPiece: y.t, defenderSq: [dr, dc], gain };
    }
  }
  if (!best) return null;
  return { targetSq: best.targetSq, targetPiece: best.targetPiece, defenderSq: best.defenderSq, attackers: threatSquareDetail(after, best.targetSq, color).attackers };
}
/* ============================================================ MEC Reference(사용자 제공, 16수 기준) 반영 ============================================================
   R1 교환 요청, R2 요청 수락/거절, R3·R11 재전개/재배치, R4 직접 예방 수, R5 다음 수 캐슬링 예고,
   R6 전개 표현, R8 위협 대처/과보호, R9 간접 예방 수, R10 교환론, R12 캐슬링 전용 평가, R13 잠재 위협,
   R14 오픈 파일, R15 폰 희생. R7(위협 밑줄+화살표 애니메이션)은 UI 성격이 달라 이번엔 제외.
*/
// R1 — 교환 요청. 이 수가(폰·킹 제외) 상대의 같은 가치 기물이 공격할 수 있는 칸으로 기물을 옮겼다면,
// 그 상대 기물이 핀에 걸려 실제로는 못 잡는 특수한 경우가 아닌 한 이건 "위협"이 아니라 "교환
// 요청"이다 — 잡히면 나도 똑같이 되잡을 수 있어 일방적인 위협이 아니라 대등한 제안이기 때문이다.
// 그 칸이 아군에 보호받고 있으면(잡혀도 바로 되잡음) "교환 요청", 보호받지 못하면(그리고 이 수
// 자체가 탁월한 수가 아니면) 그냥 "공짜로 내주는" 것이다.
function exchangeOfferFact(sansBeforeMove, san, color, kind, fenRoot) {
  const enemy = color === "w" ? "b" : "w";
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || info.castle || info.piece === "P" || info.piece === "K") return null;
  const after = applySan(before, san, color);
  const [tr, tc] = info.to;
  const mover = after[tr][tc];
  if (!mover) return null;
  let attacker = null;
  for (let r = 0; r < 8 && !attacker; r++) for (let c = 0; c < 8; c++) {
    if (r === tr && c === tc) continue;
    const p = after[r][c]; if (!p || p.c !== enemy || VAL[p.t] !== VAL[mover.t]) continue;
    const canAttack = p.t === "P" ? (Math.abs(c - tc) === 1 && (enemy === "w" ? r === tr - 1 : r === tr + 1)) : canMove(after, p.t, enemy, r, c, tr, tc, true);
    if (canAttack && !exposesKing(after, r, c, tr, tc, enemy, null)) { attacker = p; break; }
  }
  if (!attacker) return null;
  const offered = !(seeSquare(after, tr, tc, enemy) > 0); // 상대가 잡아도 순손실 없음 = 되잡음
  if (offered) return { offered: true, piece: mover.t };
  if (kind === "brilliant") return null; // 탁월한 수의 희생은 이미 다른 경로로 설명된다
  // (BUG-077) "지켜 주는 기물 없이 공짜로 내줌"은 실제로 지키는 기물이 하나도 없을 때만 맞다. 지키는 기물이 있는데
  // 공격자가 더 많아 손해를 보는 경우(예: 폰이 지키는 나이트에 나이트·비숍이 겹침)는 별도 문구를 쓴다.
  return { offered: false, piece: mover.t, guarded: countAttackers(after, tr, tc, color) > 0 };
}
// R2 — 교환 요청에 대한 응답. 상대의 직전 수가 exchangeOfferFact의 "교환 요청"이었고, 그 요청이
// 걸린 내 기물을 이번 수로 잡으면 "수락", 그 기물을 다른 칸으로 옮겨 대치를 풀면 "거절"로 판정한다.
function exchangeOfferResponseFact(sansBeforeMove, san, color, fenRoot) {
  if (!sansBeforeMove.length) return null;
  const enemy = color === "w" ? "b" : "w";
  const lastSan = sansBeforeMove[sansBeforeMove.length - 1];
  const prevSans = sansBeforeMove.slice(0, -1);
  let offer;
  try { offer = exchangeOfferFact(prevSans, lastSan, enemy, fenRoot); } catch { return null; }
  if (!offer || !offer.offered) return null;
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const oppInfo = sanSrc(boardOfRoot(fenRoot, prevSans), lastSan, enemy);
  if (!oppInfo) return null;
  const [orr, occ] = oppInfo.to;
  const offerer = board[orr][occ];
  if (!offerer) return null;
  let mySq = null;
  for (let r = 0; r < 8 && !mySq; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c]; if (!p || p.c !== color || VAL[p.t] !== VAL[offerer.t]) continue;
    const canAttack = p.t === "P" ? (Math.abs(c - occ) === 1 && (color === "w" ? r === orr - 1 : r === orr + 1)) : canMove(board, p.t, color, r, c, orr, occ, true);
    if (canAttack) mySq = [r, c];
  }
  if (!mySq) return null;
  const info = sanSrc(board, san, color);
  if (!info || info.castle) return null;
  if (info.isCap && info.to[0] === orr && info.to[1] === occ) return { accepted: true, piece: offerer.t };
  if (info.from[0] === mySq[0] && info.from[1] === mySq[1]) return { accepted: false, piece: offerer.t };
  return null;
}
// R3/R11 — 오프닝 단계 판정(나이트·비숍 네 개가 모두 홈 칸을 떠났고 캐슬링도 마쳤으면 종료).
function isOpeningPhase(sansBeforeMove, color, fenRoot) {
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const homeRow = color === "w" ? 7 : 0;
  for (const [t, cols] of [["N", [1, 6]], ["B", [2, 5]]]) {
    for (const c of cols) { const p = board[homeRow][c]; if (p && p.c === color && p.t === t) return true; }
  }
  const castled = sansBeforeMove.some((s, i) => (plyIsWhite(i, fenRoot ? fenRoot.turn : "w") ? "w" : "b") === color && /^O-O/.test(s));
  return !castled;
}
// R3/R11 — 재전개/재배치. 같은 나이트·비숍을 3번 이상(2번까지는 흔한 정상 전개로 보고 무시) 움직였는데
// 그 수 자체가 좋은 수라면, 여러 번 움직인 이유(더 나은 자리를 찾아가는 것)를 짚어준다. 오프닝
// 단계에서는 "재전개", 그 이후에는 "재배치"로 용어만 바꾼다. 상대 기물을 잡는 수는 목적이 캡처지
// 자리 찾기가 아니므로 제외한다.
function redeployFact(sansBeforeMove, san, color, kind, fenRoot) {
  if (!MEC_GOOD_KINDS.includes(kind)) return null;
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(board, san, color);
  if (!info || info.castle || info.isCap || !["N", "B"].includes(info.piece)) return null;
  const { grid, counts } = pieceMoveState(sansBeforeMove, fenRoot);
  const id = grid[info.from[0] + "," + info.from[1]];
  if (!id || (counts[id] || 0) < 2) return null;
  return { opening: isOpeningPhase(sansBeforeMove, color, fenRoot), piece: info.piece };
}
// (공용) attackerColor 진영이 지금 이 칸(r,c)을 실제로 공격(캡처 가능한 방식으로)하는 기물이 몇
// 개인지 센다 — overprotectFact가 여러 과보호 후보 중 "상대 공격자가 많은 기물"부터 우선하는 데 쓴다.
function countAttackers(board, r, c, attackerColor) {
  let n = 0;
  for (let rr = 0; rr < 8; rr++) for (let cc = 0; cc < 8; cc++) {
    if (rr === r && cc === c) continue;
    const p = board[rr][cc]; if (!p || p.c !== attackerColor) continue;
    const can = p.t === "P" ? (Math.abs(cc - c) === 1 && (attackerColor === "w" ? rr === r + 1 : rr === r - 1)) : canMove(board, p.t, attackerColor, rr, cc, r, c, true);
    if (can) n++;
  }
  return n;
}
// (공용) enemy 진영이 이 board에서 폰이나 기물로 (r,c) 칸에 도달할 수 있는지 — 도달할 수 있다면
// 그 기물 종류들을 모아 돌려준다. 폰은 전진(1·2칸, 막혀 있지 않을 때)과 대각선 캡처를 모두 고려한다.
function enemyCanReach(board, r, c, enemy) {
  const out = [];
  const dir = enemy === "w" ? -1 : 1, startR = enemy === "w" ? 6 : 1;
  const destOccupied = !!board[r][c];
  for (let rr = 0; rr < 8; rr++) for (let cc = 0; cc < 8; cc++) {
    const p = board[rr][cc]; if (!p || p.c !== enemy) continue;
    if (p.t === "P") {
      if (destOccupied) { if (Math.abs(cc - c) === 1 && rr + dir === r) out.push({ type: "P", from: [rr, cc] }); }
      else if (cc === c && rr + dir === r) out.push({ type: "P", from: [rr, cc] });
      else if (cc === c && rr === startR && rr + 2 * dir === r && !board[rr + dir][cc]) out.push({ type: "P", from: [rr, cc] });
    } else if (canMove(board, p.t, enemy, rr, cc, r, c, destOccupied)) out.push({ type: p.t, from: [rr, cc] });
  }
  return out;
}
// (공용) 상대가 pieceType 기물로 (r,c)에 실제로 도달했다고 가정했을 때, 그 기물이 안전하며(내가
// 못 잡거나 잡아도 손해) 내 기물(폰 제외) 중 하나를 SEE상 이득 있게 공격하는지 확인한다.
function wouldThreatenIfEnemyReaches(board, r, c, pieceType, color) {
  const enemy = color === "w" ? "b" : "w";
  const hypo = board.map((row) => row.slice());
  hypo[r][c] = { c: enemy, t: pieceType };
  if (seeSquare(hypo, r, c, color) > 0 && canCaptureSquareLegally(hypo, r, c, color)) return null;
  for (let rr = 0; rr < 8; rr++) for (let cc = 0; cc < 8; cc++) {
    if (rr === r && cc === c) continue;
    const target = hypo[rr][cc]; if (!target || target.c !== color || target.t === "K") continue;
    const controllable = pieceType === "P" ? (Math.abs(cc - c) === 1 && (enemy === "w" ? rr === r - 1 : rr === r + 1)) : canMove(hypo, pieceType, enemy, r, c, rr, cc, true);
    if (controllable && seeSquare(hypo, rr, cc, enemy) > 0) return { sq: [rr, cc], piece: target.t };
  }
  return null;
}
// R4 — 직접 예방 수. 이 수가(캡처가 아닌) 빈 칸을 선점했는데, 이 수가 없었다면 상대가 폰이나
// 기물로 바로 그 칸에 와서(다음 수) 내 기물을 새로 위협할 수 있었다면 "직접 예방 수"다. 시각화용으로
// 상대가 그 칸에 들어왔을 진입 경로(attackerFrom→sq)와, 그걸 막은 내 응수 경로(이 수 자체의
// from→to, sq와 동일)도 함께 돌려준다.
function directPreventionFact(sansBeforeMove, san, color, fenRoot) {
  const enemy = color === "w" ? "b" : "w";
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || info.castle || info.isCap) return null;
  const [tr, tc] = info.to;
  for (const cand of enemyCanReach(before, tr, tc, enemy)) {
    const threatened = wouldThreatenIfEnemyReaches(before, tr, tc, cand.type, color);
    if (threatened) return { piece: cand.type, sq: [tr, tc], targetPiece: threatened.piece, attackerFrom: cand.from, myFrom: info.from, myTo: [tr, tc] };
  }
  return null;
}
// R9 — 간접 예방 수. 이 수(폰의 비캡처 전진)가 새로 대각선으로 컨트롤하게 된 빈 칸 중, 원래는
// 상대가 안전하게 갈 수 있었지만(갔다면 내 기물을 위협했을 것) 이 폰 때문에 더 이상 안전하지
// 않게 된 칸이 있다면 "간접 예방 수"다. 시각화용으로 상대의 진입 경로(attackerFrom→sq)와, 지금
// 그 칸을 컨트롤하는 내 기물의 칸에서 그 칸까지의 경로(myFrom→sq, myFrom은 이 수의 도착 칸)도 돌려준다.
function indirectPreventionFact(sansBeforeMove, san, color, fenRoot) {
  const enemy = color === "w" ? "b" : "w";
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || info.castle || info.piece !== "P" || info.isCap) return null;
  const [tr, tc] = info.to;
  const dir = color === "w" ? -1 : 1;
  for (const dc of [-1, 1]) {
    const r = tr + dir, c = tc + dc;
    if (r < 0 || r > 7 || c < 0 || c > 7 || before[r][c]) continue;
    for (const cand of enemyCanReach(before, r, c, enemy)) {
      const threatened = wouldThreatenIfEnemyReaches(before, r, c, cand.type, color);
      if (!threatened) continue;
      const after = applySan(before, san, color);
      const afterHypo = after.map((row) => row.slice());
      afterHypo[r][c] = { c: enemy, t: cand.type };
      if (seeSquare(afterHypo, r, c, color) > 0 && canCaptureSquareLegally(afterHypo, r, c, color)) {
        return { piece: cand.type, sq: [r, c], targetPiece: threatened.piece, attackerFrom: cand.from, myFrom: [tr, tc], myTo: [r, c] };
      }
    }
  }
  return null;
}
// R13 — 잠재 위협. 이 수 자체가 SEE상 순이득 있는 "진짜 위협"을 만들지 못했더라도, 상대 기물(폰
// 제외)에 새로 공격자 하나를 추가했다면 그 자체로 "잠재 위협"이다. 미는 기물(비숍·룩·퀸)이면 첫
// 번째로 막힌 상대 기물 뒤에 놓인 기물까지(한 겹만) 대상에 포함한다 — 앞의 기물이 사라지거나
// 비키면 그 즉시 노출되는 배터리이기 때문이다.
function latentThreatFact(sansBeforeMove, san, color, fenRoot) {
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || info.castle || info.piece === "P" || info.piece === "K") return null;
  const after = applySan(before, san, color);
  const [tr, tc] = info.to;
  if (!after[tr][tc]) return null;
  // (v0.8.4) 공격 대상 찾기는 lib/moveQuality.js moverAttackTargets로 일원화(수 키워드 RELOCATE와 같은 판정). real(SEE 이득)은 진짜 위협이라 제외.
  const out = moverAttackTargets(after, tr, tc, color).filter((x) => !x.real);
  if (!out.length) return null;
  out.sort((a, b) => VAL[b.piece] - VAL[a.piece]);
  return { piece: out[0].piece };
}
// R8 — 과보호. 이 수가 이미 안전한(SEE상 안 걸린) 아군 기물에 새로 방어자를 하나 더 붙였다면(그
// 기물이 아직 실제 위협을 받는 상태는 아니었음) "과보호"다. 이미 걸려 있던 기물을 안전하게 만드는
// controlFacts.defends("위협 대처")와는 반대로, 위협이 없는데 미리 대비하는 수다. 대상 후보가 여럿이면
// (버그 수정) 아직 전개되지 않은(시작 칸에 그대로 있는) 기물은 후보에서 가장 낮은 우선순위로 미룬다 —
// 예전엔 공격자 수·기물 가치만으로 정렬해, 나이트 하나가 우연히 폰과 퀸을 동시에 "컨트롤"하면(둘 다
// 공격자 0으로 동률) 기물 가치가 높다는 이유만으로 아직 한 번도 안 움직인 퀸을 "과보호 대상"으로
// 짚는 경우가 있었다 — 누가 봐도 실제로 의미 있는 대상은 그 자리에서 진짜로 지켜지는 폰 쪽이었다.
// 전개된 기물끼리는 여전히 공격자 수 내림차순, 그다음 기물 가치 내림차순으로 우선한다.
function overprotectFact(sansBeforeMove, san, color, fenRoot) {
  const enemy = color === "w" ? "b" : "w";
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || info.castle) return null;
  const after = applySan(before, san, color);
  const [tr, tc] = info.to;
  const mover = after[tr][tc];
  if (!mover || mover.t === "K") return null;   // (BUG-078) 킹 이동은 "과보호"가 아니다(킹이 퀸·폰을 '지킨다'는 말은 어색)
  const { grid, counts } = pieceMoveState(sansBeforeMove, fenRoot);
  const candidates = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (r === tr && c === tc) continue;
    const target = after[r][c]; if (!target || target.c !== color || target.t === "K") continue;
    const controllable = mover.t === "P" ? (Math.abs(c - tc) === 1 && (color === "w" ? r === tr - 1 : r === tr + 1)) : canMove(after, mover.t, color, tr, tc, r, c, true);
    if (!controllable) continue;
    const wasWeak = seeSquare(before, r, c, enemy) > 0;
    if (wasWeak) continue; // 이미 위협받던 기물이면 controlFacts.defends("위협 대처") 몫이다
    const id = grid[r + "," + c];
    const developed = !!(id && counts[id]);
    // (BUG-079) "과보호"는 상대가 실제로 노리는(공격자가 있는) 기물을 안전한 채로 더 지키는 경우만. 아무도 노리지 않는 기물에
    // 방어자를 붙이는 건 과보호가 아니라 그냥 전개의 부산물이라 오프닝마다 "과보호"가 붙던 문제를 막는다.
    const atk = countAttackers(after, r, c, enemy);
    if (atk < 1) continue;
    candidates.push({ piece: target.t, sq: [r, c], attackers: atk, val: VAL[target.t], developed });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => (b.developed - a.developed) || (b.attackers - a.attackers) || (b.val - a.val));
  return { piece: candidates[0].piece, sq: candidates[0].sq };
}
// R14 — 오픈/세미오픈 파일. 룩이 이동한 파일에 폰이 아예 없으면 오픈 파일, 상대 폰만 남아 있으면
// (내 폰은 없음) 세미오픈 파일이다.
function openFileFact(sansBeforeMove, san, color, fenRoot) {
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || info.castle || info.piece !== "R") return null;
  const after = applySan(before, san, color);
  const tc = info.to[1];
  let mine = 0, theirs = 0;
  for (let r = 0; r < 8; r++) { const p = after[r][tc]; if (p && p.t === "P") { if (p.c === color) mine++; else theirs++; } }
  if (mine > 0) return null; // 내 폰이 남아 있으면 오픈도 세미오픈도 아니다
  return { open: theirs === 0 };
}
// (공용) 특정 파일이 color 진영 기준 오픈(양쪽 폰 없음)/세미오픈(내 폰만 없음)인지 — connectionFact가
// 룩의 "중첩" 여부를 판정하는 데 openFileFact와 같은 기준으로 재사용한다.
function fileIsOpenOrSemi(board, file, color) {
  let mine = 0, theirs = 0;
  for (let r = 0; r < 8; r++) { const p = board[r][file]; if (p && p.t === "P") { if (p.c === color) mine++; else theirs++; } }
  return mine === 0;
}
// (기능) "연결" — 한 진영의 룩 2개 또는 나이트 2개가 서로의 캡처 가능 칸에 있어 서로를 지켜주는
// 상태. 이 수로 그 연결이 새로 생겼을 때만(이 수 이전엔 이 기물이 짝과 연결돼 있지 않았는데 이
// 수로 연결됐을 때) 짚어준다 — 이미 오래전부터 연결돼 있던 상태를 매 수마다 반복해서 짚지 않기
// 위함. 룩이 같은 파일(세로)로 연결됐고 그 파일이 오픈/세미오픈 파일이면 "연결" 대신 "중첩"으로
// 구분한다(가로로 연결되거나 파일이 막혀 있으면 그냥 "연결"). 이 수 자체가 룩·나이트를 움직인
// 경우만 대상으로 한다 — 다른 기물이 사이 폰을 치워 우연히 연결이 생긴 경우는 다루지 않는다.
function connectionFact(sansBeforeMove, san, color, fenRoot) {
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info || info.castle) return null;
  const piece = info.piece;
  if (piece !== "R" && piece !== "N") return null;
  const after = applySan(before, san, color);
  const [tr, tc] = info.to;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (r === tr && c === tc) continue;
    const p = after[r][c]; if (!p || p.c !== color || p.t !== piece) continue;
    if (!canMove(after, piece, color, tr, tc, r, c, true)) continue;
    if (canMove(before, piece, color, info.from[0], info.from[1], r, c, true)) continue; // 이미 연결돼 있었다
    const stacked = piece === "R" && tc === c && fileIsOpenOrSemi(after, tc, color);
    return { partnerSq: [r, c], stacked };
  }
  return null;
}
// R15 — 폰 희생. 이 수를 두기 전 내 폰 중 상대에게 안전하게 잡힐 수 있는 게 있었는데, 이 수가 그
// 폰을 지키지도 옮기지도 잡지도 않고 그대로 두었고(이 수 자체는 좋은 수), 이 수를 둔 뒤에도 여전히
// 안전하게 잡힐 수 있는 상태라면 "폰 희생"이다.
function pawnSacrificeFact(sansBeforeMove, san, color, kind, fenRoot) {
  if (!MEC_GOOD_KINDS.includes(kind)) return null;
  const enemy = color === "w" ? "b" : "w";
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(before, san, color);
  if (!info) return null;
  const hangingPawns = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = before[r][c]; if (!p || p.c !== color || p.t !== "P") continue;
    if (seeSquare(before, r, c, enemy) > 0 && canCaptureSquareLegally(before, r, c, enemy)) hangingPawns.push([r, c]);
  }
  if (!hangingPawns.length) return null;
  const movedFrom = info.from ? info.from.join(",") : null;
  const stillHanging = hangingPawns.filter((sq) => sq.join(",") !== movedFrom);
  if (!stillHanging.length) return null;
  const after = applySan(before, san, color);
  const [hr, hc] = stillHanging[0];
  if (!(seeSquare(after, hr, hc, enemy) > 0 && canCaptureSquareLegally(after, hr, hc, enemy))) return null; // 이 수가 결국 그 폰을 지켰다
  return { sq: FILES[hc] + (8 - hr) };
}
// R5 — 다음 수 캐슬링 예고. 캐슬링 권리가 있는 상태에서, 이 수를 두기 전엔 경로에 다른 기물이
// 있어 아직 캐슬링이 불가능했는데 이 수로 그 경로가 완전히 비어 다음 수에 캐슬링이 가능해졌다면
// 짚어준다.
function nextMoveCastleFact(sansBeforeMove, san, color, fenRoot) {
  const rightsInfo = castleEpFacts(sansBeforeMove, color, fenRoot);
  if (!rightsInfo.myCastleRights) return null;
  const before = boardOfRoot(fenRoot, sansBeforeMove);
  const kp = kingPos(before, color);
  const couldBefore = kp && legalDests(before, kp[0], kp[1], color, null).some(([r, c]) => c === 2 || c === 6);
  if (couldBefore) return null;
  const after = boardOfRoot(fenRoot, [...sansBeforeMove, san]);
  const kp2 = kingPos(after, color);
  const canNow = kp2 && legalDests(after, kp2[0], kp2[1], color, null).some(([r, c]) => c === 2 || c === 6);
  return !!canNow;
}
// R6 — 전개. 폰·킹을 제외한 기물이 처음으로 홈 칸을 떠나는 수라면 "전개했다"는 표현을, 그 수의
// 등급이 좋으면 "적절한 칸"이라는 표현까지 덧붙인 문장을 만든다. mecFacts가 최종적으로 고른 문장
// 앞에 이 문장을 붙여, "전개 + 그 수가 만드는 실제 위협/방어"가 하나의 글로 이어지게 한다.
function developmentNote(sansBeforeMove, san, color, kind, fenRoot) {
  const board = boardOfRoot(fenRoot, sansBeforeMove);
  const info = sanSrc(board, san, color);
  if (!info || info.castle || info.piece === "P" || info.piece === "K") return null;
  const { grid, counts } = pieceMoveState(sansBeforeMove, fenRoot);
  const id = grid[info.from[0] + "," + info.from[1]];
  if (!id || counts[id]) return null; // 이 기물의 첫 이동일 때만
  const [tr, tc] = info.to;
  const sq = FILES[tc] + (8 - tr);
  const pieceKor = PIECE_KOR[info.piece];
  const seed = sansBeforeMove.length;
  return MEC_GOOD_KINDS.includes(kind)
    ? mecPick([t("{0:을/를} 적절한 칸인 {1}에 전개했습니다.", pieceKor, sq), t("적절한 칸 {1:으로/로} {0:을/를} 전개했습니다.", pieceKor, sq), t("{0:을/를} {1}에 전개했으며, 적절한 칸입니다.", pieceKor, sq)], seed)
    : mecPick([t("{0:을/를} {1}에 전개했습니다.", pieceKor, sq), t("{1:으로/로} {0:을/를} 전개했습니다.", pieceKor, sq), t("{0:을/를} {1:으로/로} 옮겨 전개했습니다.", pieceKor, sq)], seed);
}
// R12 — 캐슬링 전용 평가. 좋은 수면 항상 같은 취지의 긍정 문구를, 나쁜 수인데 다른 사실로 원인을
// 못 찾았으면 "엔진에 의하면" 키워드로 대체한다.
function castleQualityGoodPhrase(seed) {
  return mecPick([t("킹의 안전을 도모하는 것은 대부분의 상황에서 좋은 선택입니다."), t("캐슬링으로 킹을 안전한 곳에 두는 건 언제나 우선순위가 높은 선택입니다."), t("킹을 미리 안전지대로 옮겨두는 좋은 선택입니다.")], seed);
}
// R7 — 위협 시각화용 데이터. "위협"(ctrl.threats)이 실제로 mecFacts의 대표 사실로 뽑혔을 때만, 그
// 칸을 노리는 내 공격자 전부와 그 칸을 지키는 상대 수비자 전부를 모아 돌려준다(ReviewCoachCard가
// 이 데이터로 밑줄+클릭 애니메이션을 만든다). 이 수 자체가 만든 위협인지와 무관하게, "지금 이 칸을
// 둘러싼 실제 공격/방어 구도가 어떤지"를 그대로 보여주는 것이 목적이라 이동한 기물 하나만 보지
// 않고 판을 전부 훑는다.
function threatSquareDetail(board, sq, color) {
  const enemy = color === "w" ? "b" : "w";
  const [tr, tc] = sq;
  const attackers = [], defenders = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (r === tr && c === tc) continue;
    const p = board[r][c]; if (!p) continue;
    if (p.c === color) {
      const can = p.t === "P" ? (Math.abs(c - tc) === 1 && (color === "w" ? r === tr + 1 : r === tr - 1)) : canMove(board, p.t, color, r, c, tr, tc, true);
      if (can) attackers.push([r, c]);
    } else {
      const can = p.t === "P" ? (Math.abs(c - tc) === 1 && (enemy === "w" ? r === tr + 1 : r === tr - 1)) : canMove(board, p.t, enemy, r, c, tr, tc, true);
      if (can) defenders.push([r, c]);
    }
  }
  return { targetSq: [tr, tc], attackers, defenders };
}
const MEC_PHRASES = {
  mine: (sq, p, s) => mecPick([t("{0}에 있는 {1:을/를} 잃게 됩니다.", sq, p), t("{0}의 {1:을/를} 이대로 두면 잃게 됩니다.", sq, p), t("지금대로면 {0}에 있는 {1:을/를} 잃습니다.", sq, p)], s),
  mineOk: (sq, p, s) => mecPick([t("{0}에 있는 {1:이/가} 당장 위험하지만, 엔진에 의하면 문제없는 수입니다.", sq, p), t("{0}의 {1:이/가} 위험을 안고 있지만, 엔진에 의하면 괜찮은 수입니다.", sq, p), t("{0}의 {1:을/를} 잃을 수 있어도, 엔진에 의하면 좋은 수입니다.", sq, p)], s),
  threat: (p, s) => mecPick([t("이 수는 상대 {0:을/를} 위협합니다.", p), t("상대 {0:이/가} 이 수의 위협을 받고 있습니다.", p), t("이제 상대 {0:을/를} 위협하고 있습니다.", p)], s),
  preexistingTheirs: (p, s) => mecPick([t("상대 {0:이/가} 걸려 있습니다. 잡을 기회입니다.", p), t("상대 {0:을/를} 잡을 수 있는 상황입니다.", p), t("아직 상대 {0:이/가} 방치돼 있습니다. 놓치지 말아야 합니다.", p)], s),
  declinedCapture: (p, s) => mecPick([t("{0:을/를} 잡지 않았지만 여전히 좋은 수입니다.", p), t("{0:을/를} 잡을 수도 있었지만, 이 수도 충분히 좋습니다.", p), t("당장 {0:을/를} 안 잡아도 이 수면 충분합니다.", p)], s),
  declinedBestCapture: (p, s) => mecPick([t("상대 {0:을/를} 잡는 게 최선이었지만, 이 수도 여전히 좋습니다.", p), t("사실 {0:을/를} 잡을 수 있었습니다. 그래도 이 수 역시 좋은 선택입니다.", p), t("{0:을/를} 잡는 게 최선이었으며, 다만 이 수도 나쁘지 않습니다.", p)], s),
  exchangeAheadGood: (s) => mecPick([t("유리한 상황에서의 기물 교환은 게임을 쉽고 안정적으로 풀어가는 좋은 방법입니다."), t("이기고 있을 때 기물을 교환해 상황을 단순하게 만드는 좋은 선택입니다."), t("유리할 때는 기물을 바꿔가며 안정적으로 승리를 굳히는 게 좋습니다.")], s),
  exchangeBehindForced: (s) => mecPick([t("지고 있을 때는 기물 교환을 피하는 게 좋지만, 이 교환은 불가피한 최선의 선택이었습니다."), t("기물 교환은 원래 피해야 하는 상황이지만, 이 교환만큼은 어쩔 수 없는 최선이었습니다."), t("지고 있는 상황에서도 이 교환은 최선으로 불가피했습니다.")], s),
  exchangeBehindGood: (s) => mecPick([t("지고 있을 때는 기물 교환을 피하는 게 좋지만, 이 교환은 좋은 선택이었습니다."), t("원래는 피해야 할 기물 교환이지만, 이번엔 괜찮은 선택이었습니다."), t("지고 있는 상황이라도 이 교환만큼은 나쁘지 않은 선택이었습니다.")], s),
  exchangeAheadBad: (s) => mecPick([t("유리한 상황이라도 목적 없는 기물 교환은 손해가 될 수 있습니다. 기물 교환은 목적을 갖고 해야 합니다."), t("이기고 있어도 이 교환은 아쉬운 선택이었습니다. 기물 교환에는 목적이 있어야 합니다."), t("유리한 상황을 단순화하려던 거라면, 이번 교환은 아쉬운 선택이었습니다.")], s),
  exchangeBehindBad: (s) => mecPick([t("지고 있는 상황에서는 기물 교환을 피하는 게 좋은데, 이 교환은 아쉬운 선택이었습니다. 기물 교환은 목적을 갖고 해야 합니다."), t("지고 있을 때 기물을 바꾸면 역전 기회도 함께 줄어들습니다. 이 교환은 아쉬운 선택이었습니다."), t("역전을 노려야 할 때 목적 없이 기물을 교환한 건 아쉬운 선택입니다.")], s),
  defend: (p, s) => mecPick([t("위태롭던 아군 {0:을/를} 위협 대처로 지켜냈습니다.", p), t("상대 위협에 대한 위협 대처로, 덕분에 {0:이/가} 더 이상 위험하지 않습니다.", p), t("{0:을/를} 안전하게 지키는 위협 대처입니다.", p)], s),
  evade: (p, s) => mecPick([t("{0:이/가} 위협을 피해 안전한 자리로 갔습니다.", p), t("{0:을/를} 안전한 칸으로 피신시켰습니다.", p), t("이 수로 {0}에 대한 위협을 피했습니다.", p)], s),
  counter: (p, tgt, s) => mecPick([t("위협을 피하면서 상대 {1:을/를} 반격합니다.", p, tgt), t("피하는 동시에 상대 {1:을/를} 노리는 반격입니다.", p, tgt), t("{0:을/를} 피신시키면서 상대 {1}까지 반격했습니다.", p, tgt)], s),
  pawnTension: (s) => mecPick([t("서로 폰을 노리고 있습니다."), t("폰끼리 서로 위협하고 있습니다."), t("이 폰과 상대 폰이 서로를 겨누고 있습니다.")], s),
  pawnTrade: (from, captured, good, s) => mecPick(good ? [t("{0}폰과 {1}폰을 교환하는 것은 좋은 선택입니다.", from, captured), t("중앙 쪽으로 잡은 {0}폰과 {1}폰의 교환은 괜찮습니다.", from, captured), t("{0}폰이 {1}폰을 잡은 건 중앙을 지키는 좋은 선택입니다.", from, captured)] : [t("{0}폰과 {1}폰을 교환하는 것은 좋지 않은 선택입니다.", from, captured), t("사이드 쪽으로 잡은 {0}폰과 {1}폰의 교환은 아쉽습니다.", from, captured), t("{0}폰이 {1}폰을 잡은 건 중앙에서 멀어지는 아쉬운 선택입니다.", from, captured)], s),
  tempo: (s) => mecPick([t("이 폰을 처음에 두 칸 전진시켰으면 한 수를 아낄 수 있었습니다."), t("한 번에 두 칸 갈 수 있었는데 나눠서 전진했습니다."), t("이 폰, 처음부터 두 칸 밀었으면 템포를 아꼈을 것입니다.")], s),
  pieceReturned: (p, s) => mecPick([t("{0:이/가} 시작 칸으로 그대로 돌아갔습니다. 그동안의 전개가 무의미해졌습니다.", p), t("애써 전개한 {0:이/가} 다시 시작 칸으로 돌아갔습니다.", p), t("{0:이/가} 원래 자리로 되돌아가며 한 수를 낭비했습니다.", p)], s),
  pieceDetour: (p, s) => mecPick([t("{0:이/가} 상대 폰에 쫓겨 옮긴 자리, 사실 처음부터 한 수에 갈 수 있었습니다.", p), t("상대 폰에게 쫓기느라 {0:이/가} 두 수를 들여서야 도착했습니다. 처음부터 한 수면 됐습니다.", p), t("상대 폰 한 수에 템포를 내주며 {0:이/가} 돌아갔으며, 원래 한 번에 갈 수 있는 자리였습니다.", p)], s),
  castleLost: (s) => mecPick([t("이 수로 캐슬링 권리를 잃었습니다."), t("캐슬링 권리가 이 수로 사라졌습니다."), t("이제 캐슬링을 할 수 없게 됐습니다.")], s),
  queensideNote: (s) => mecPick([t("퀸사이드 캐슬링은 a열 폰이 보호받지 못해 킹사이드보다 조금 덜 안전합니다."), t("퀸사이드로 캐슬링했습니다. a열 폰이 다소 약점이 될 수 있습니다."), t("퀸사이드 캐슬링이며, 킹사이드보다는 살짝 덜 안전합니다.")], s),
  exchangeOffered: (p, s) => mecPick([t("{0:을/를} 상대의 같은 기물이 공격할 수 있는 칸으로 옮겨, 교환을 요청했습니다.", p), t("상대와 동가 기물로 맞바꾸자는 교환 요청입니다.", p), t("{0:이/가} 상대 기물과 서로 마주 보고 있으며, 교환 요청입니다.", p)], s),
  exchangeLosing: (p, s) => mecPick([t("{0:을/를} 지켜 주는 기물이 부족해서, 교환이 이어지면 손해입니다.", p), t("교환이 이어지면 {0:이/가} 손해를 보는 자리로 옮겼습니다.", p), t("{0:이/가} 교환되면 손해입니다. 지켜 주는 기물이 부족합니다.", p)], s),
  captureFree: (p, s) => mecPick([t("지켜 주는 기물이 없던 상대 {0:을/를} 얻었습니다.", p), t("상대 {0:을/를} 공짜로 얻었습니다.", p), t("방치된 상대 {0:을/를} 잡았습니다.", p)], s),
  captureWin: (p, s) => mecPick([t("교환 끝에 상대 {0:을/를} 얻었습니다.", p), t("상대 {0:을/를} 잡았으며, 순이득입니다.", p), t("상대 {0:을/를} 얻었습니다. 교환이 이어져도 이득입니다.", p)], s),
  captureTrade: (p, s) => mecPick([t("상대 {0:을/를} 잡아 대등하게 교환했습니다.", p), t("상대 {0:을/를} 잡아 기물을 맞바꿨습니다.", p), t("상대 {0:을/를} 잡으며 교환했습니다.", p)], s),
  checkForce: (s) => mecPick([t("체크로 상대의 응수를 강제했습니다."), t("체크이며, 상대는 킹을 지키는 수밖에 없습니다."), t("체크로 주도권을 잡았습니다.")], s),
  // (v0.7.2) 전술 — 이 수가 만든 것(A)
  fork: (p, a, b, s) => mecPick([t("{0:이/가} 상대 {1:과/와} {2:을/를} 동시에 노립니다. 포크입니다.", p, a, b), t("포크이며, {0:이/가} 상대 {1:과/와} {2:을/를} 한꺼번에 공격합니다.", p, a, b), t("{0:이/가} 상대 {1:과/와} {2:을/를} 한 번에 노리는 포크입니다. 둘 다 지키기는 어렵습니다.", p, a, b)], s),
  // (v0.7.3, 사용자 요청) "그 줄을 누르고 있다"를 "□파일을 장악하고 있습니다"로 — line은 핀이 걸린 직선(file=파일 문자, rank=랭크 번호, diag=대각선).
  pinAbs: (p, x, s, line) => mecPick([t("{0:이/가} 상대 {1:을/를} 킹 앞에 묶었습니다. 핀입니다.", p, x), t("핀이며, 상대 {1:은/는} 킹을 지키느라 움직일 수 없습니다.", p, x),
    line && line.kind === "file" ? t("상대 {1:이/가} 킹 앞에서 핀에 걸렸으며, {0:이/가} {2}파일을 장악하고 있습니다.", p, x, line.name)
      : line && line.kind === "rank" ? t("상대 {1:이/가} 킹 앞에서 핀에 걸렸으며, {0:이/가} {2}랭크를 장악하고 있습니다.", p, x, line.name)
      : t("상대 {1:이/가} 킹 앞에서 핀에 걸렸으며, {0:이/가} 그 대각선을 장악하고 있습니다.", p, x)], s),
  pinRel: (p, x, y, s) => mecPick([t("{0:이/가} 상대 {1:을/를} 뒤에 있는 {2} 앞에 묶었습니다. 핀입니다.", p, x, y), t("핀이며, 상대 {1:이/가} 움직이면 뒤의 {2:을/를} 잃을 수 있습니다.", p, x, y), t("상대 {1:은/는} 뒤의 {2:을/를} 지키느라 함부로 움직일 수 없는 핀 상태입니다.", p, x, y)], s),
  skewer: (p, x, y, s) => mecPick([t("{0:이/가} 상대 {1:을/를} 먼저 노리며, 비키면 뒤의 {2:을/를} 잡을 수 있는 스큐어입니다.", p, x, y), t("스큐어이며, 상대 {1:이/가} 피하면 뒤의 {2:이/가} 그대로 노출됩니다.", p, x, y), t("상대 {1:을/를} 앞세워 뒤의 {2}까지 노리는 스큐어입니다.", p, x, y)], s),
  discoveredAttack: (m, sl, tg, s) => mecPick([t("{0:이/가} 비키는 순간 뒤에 있던 {1:이/가} 상대 {2:을/를} 노립니다. 디스커버드 어택입니다.", m, sl, tg), t("디스커버드 어택이며, {0:이/가} 길을 열어 {1:이/가} 상대 {2:을/를} 겨눕니다.", m, sl, tg), t("{0:을/를} 움직여 {1}의 공격선을 열었습니다. 디스커버드 어택입니다. 상대 {2:이/가} 노려집니다.", m, sl, tg)], s),
  discoveredCheck: (m, by, s) => mecPick([t("{0:이/가} 비키면서 {1:이/가} 체크를 걸었습니다. 디스커버드 체크입니다.", m, by), t("디스커버드 체크이며, {0:을/를} 움직인 틈에 {1:이/가} 상대 킹을 노립니다.", m, by), t("{0:을/를} 옮기자 뒤의 {1:이/가} 체크를 겁니다. 디스커버드 체크입니다.", m, by)], s),
  doubleCheck: (s) => mecPick([t("두 기물이 동시에 체크를 걸었습니다. 더블 체크라 킹이 움직일 수밖에 없습니다."), t("더블 체크이며, 막거나 잡을 수 없고 킹이 직접 피해야 합니다."), t("체크가 두 곳에서 옵니다. 더블 체크는 킹이 움직여야만 풀립니다.")], s),
  backRank: (p, s) => mecPick([t("상대 킹이 마지막 랭크에 갇혀 있어서 {0}의 체크가 위협적입니다. 백랭크 약점입니다.", p), t("백랭크 약점이며, 킹이 도망갈 칸이 없어서 {0:으로/로} 체크를 걸었습니다.", p), t("킹이 마지막 랭크에서 빠져나갈 틈이 없습니다. {0:으로/로} 체크해 압박합니다. 백랭크 약점입니다.", p)], s),
  mateThreat: (m, s) => mecPick([t("다음 수에 {0}, 즉 체크메이트를 노립니다.", m), t("체크메이트 위협입니다. 막지 않으면 {0} 한 수로 끝납니다.", m), t("체크메이트 위협을 만들었습니다. 다음 수 {0} 위협을 막아야 합니다.", m)], s),
  promotion: (p, s) => mecPick([t("폰이 {0:으로/로} 승격했습니다.", p), t("끝까지 전진한 폰이 {0:으로/로} 승격했습니다.", p), t("승격으로 {0:을/를} 새로 얻었습니다.", p)], s),
  passedPawn: (n, sq, s) => mecPick([t("막을 폰이 없는 통과폰입니다. 승격까지 {0}칸 남았습니다.", n, sq), t("통과폰이 {1}까지 전진했으며, 승격까지 {0}칸입니다.", n, sq), t("상대 폰이 막지 못하는 통과폰을 밀었습니다. 승격까지 {0}칸 남았습니다.", n, sq)], s),
  // (v0.7.2) 나쁜 수의 원인(B) — 상대가 얻는 것
  replyMate: (m, s) => mecPick([t("이 수를 두면 상대가 {0:으로/로} 바로 체크메이트입니다.", m), t("상대에게 {0}, 체크메이트를 허용했습니다.", m), t("{0} 한 수로 체크메이트가 나는 자리를 내줬습니다.", m)], s),
  replyTactic: (m, name, s) => mecPick([t("이 수 뒤에 상대가 {0:으로/로} {1:을/를} 걸 수 있습니다.", m, name), t("상대에게 {0}의 {1} 기회를 열어 줬습니다.", m, name), t("상대의 {0} {1:이/가} 가능해졌습니다.", m, name)], s),
  pinnedMove: (p, y, s) => mecPick([t("핀에 걸린 {0:을/를} 움직여서 뒤의 {1:이/가} 그대로 노출됐습니다.", p, y), t("{0:은/는} {1:을/를} 지키려 핀에 걸려 있었는데, 움직여서 {1:이/가} 공격받습니다.", p, y), t("핀을 무시하고 {0:을/를} 움직여서 {1:을/를} 위험에 빠뜨렸습니다.", p, y)], s),
  // (v0.7.2) 놓친 수의 전술(C)
  missedMate: (m, s) => mecPick([t("더 좋은 수는 {0}였습니다. 바로 체크메이트였습니다.", m), t("{0:으로/로} 체크메이트를 낼 수 있었습니다.", m), t("놓친 수가 있으며, {0} 한 수로 체크메이트입니다.", m)], s),
  missedTactic: (m, name, s) => mecPick([t("더 좋은 수는 {0}였습니다. {1:을/를} 걸 수 있었습니다.", m, name), t("{0:으로/로} {1:을/를} 걸 수 있었는데 놓쳤습니다.", m, name), t("{1:이/가} 가능했으며, 더 좋은 수는 {0}였습니다.", m, name)], s),
  // (v0.7.2) 전략·구조(D) — 전술이 없는 조용한 수
  luft: (s) => mecPick([t("킹 앞에 루프트라는 숨 쉴 칸을 만들어 마지막 랭크 체크메이트 위협을 줄였습니다."), t("폰을 움직여 킹이 피할 칸을 열었습니다. 백랭크 위험이 줄어듭니다."), t("킹에게 도망갈 칸이 생겼습니다. 마지막 랭크 약점을 미리 막은 수입니다.")], s),
  shield: (good, s) => mecPick(good ? [t("킹 앞의 폰을 움직여 킹 주변이 약해졌지만, 엔진에 의하면 괜찮은 수입니다."), t("킹 앞 폰을 밀어 킹 주변에 빈틈이 생겼지만, 엔진에 의하면 감수할 만합니다.")] : [t("킹 앞의 폰을 움직여서 킹 주변이 약해졌습니다."), t("킹을 지키던 폰을 밀어 킹 주변에 빈틈이 생겼습니다.")], s),
  outpost: (p, sq, s) => mecPick([t("{0:이/가} 상대 폰이 몰아낼 수 없는 {1}의 전초기지에 자리 잡았습니다.", p, sq), t("{1}에 있는 {0:은/는} 폰이 받쳐 주고 상대 폰이 건드릴 수 없는 전초기지입니다.", p, sq), t("{0:을/를} 전초기지 {1}에 세웠습니다. 쫓아낼 폰이 없습니다.", p, sq)], s),
  seventh: (p, s) => mecPick([t("{0:이/가} 상대 진영의 7번째 랭크까지 올라왔습니다. 폰과 킹을 압박합니다.", p), t("{0:을/를} 7번째 랭크에 세워 상대 폰을 노립니다.", p), t("7번째 랭크에 올라온 {0}, 상대를 안쪽에서 압박합니다.", p)], s),
  openLine: (p, s) => mecPick([t("폰을 움직여 {0}의 길을 열었습니다.", p), t("{0:이/가} 활동할 수 있도록 폰이 비켜 줬습니다.", p), t("폰이 비키면서 {0}의 활동 범위가 넓어졌습니다.", p)], s),
  centerPawn: (sq, s) => mecPick([t("폰으로 중앙 {0:을/를} 차지했습니다.", sq), t("중앙 {0:을/를} 폰으로 점령해 공간을 확보했습니다.", sq), t("{0}에 폰을 세워 중앙을 장악하려 합니다.", sq)], s),
  centerControl: (sq, s) => mecPick([t("폰이 중앙의 {0:을/를} 노려 중앙 통제를 돕습니다.", sq), t("중앙의 {0} 칸을 폰으로 압박했습니다.", sq), t("폰으로 중앙 {0:을/를} 지켜보며 상대 기물의 진입을 막습니다.", sq)], s),
  passedCreated: (sq, s) => mecPick([t("{0}에 통과폰이 생겼습니다. 막을 상대 폰이 없습니다.", sq), t("이 수로 {0}의 폰이 통과폰이 됐습니다.", sq), t("상대 폰이 막지 못하는 통과폰이 새로 생겼습니다.")], s),
  doubled: (good, s) => mecPick(good ? [t("폰이 겹쳤지만, 엔진에 의하면 감수할 만한 수입니다."), t("더블폰이 생겼습니다. 폰 구조는 약해지지만 엔진에 의하면 괜찮습니다.")] : [t("잡으면서 같은 파일에 폰이 두 개가 됐습니다. 더블폰이라 폰 구조가 약해집니다."), t("폰이 겹쳐서 폰 구조가 약해졌습니다.")], s),
  isolated: (good, s) => mecPick(good ? [t("폰이 외톨이가 됐습니다. 고립폰이지만 엔진에 의하면 감수할 만합니다."), t("고립폰이 생겼지만 엔진에 의하면 괜찮은 수입니다.")] : [t("옆에서 지켜 줄 폰이 없는 고립폰이 생겼습니다."), t("폰이 외톨이가 돼서 지키기 어려워졌습니다.")], s),
  kingActivation: (s) => mecPick([t("엔드게임이라 킹을 중앙 쪽으로 보내 직접 싸우게 합니다."), t("킹을 활용하는 게 중요한 엔드게임입니다. 킹이 중앙으로 다가갔습니다."), t("킹이 중앙으로 나와 폰과 기물을 거듭니다.")], s),
  kingWalk: (good, s) => mecPick(good ? [t("킹이 마지막 랭크을 벗어났지만, 엔진에 의하면 괜찮은 수입니다."), t("킹이 앞으로 나와 노출될 수 있지만 엔진에 의하면 감수할 만합니다.")] : [t("킹이 마지막 랭크을 벗어나 앞으로 나왔습니다. 공격에 노출될 수 있습니다."), t("킹이 안전한 자리를 떠나 위험해졌습니다.")], s),
  passiveMinor: (p, n, s) => mecPick([t("{0:이/가} 갈 수 있는 칸이 {1}칸뿐이라 활동성이 떨어집니다.", p, n), t("{0:은/는} 움직일 칸이 {1}칸밖에 없어 답답한 자리입니다.", p, n)], s),
  wingSpace: (file, side, s) => mecPick([t("측면의 {0}열 폰을 앞으로 밀어 {1} 공간을 넓힙니다.", file, side), t("{1}에서 {0}폰을 전진시켜 공간을 확보했습니다.", file, side)], s),
  exchangeFreeGive: (p, s) => mecPick([t("{0:을/를} 아무 대가 없이 상대에게 내주는 수입니다.", p), t("지켜주는 기물 없이 {0:을/를} 공짜로 내줬습니다.", p), t("{0:이/가} 공짜로 잡히는 자리로 갔습니다.", p)], s),
  exchangeAccepted: (p, s) => mecPick([t("상대의 교환 요청을 받아들여 {0:을/를} 잡았습니다.", p), t("교환 요청을 수락하고 {0:을/를} 그대로 잡았습니다.", p), t("{0:을/를} 잡으며 교환 요청을 받아들였습니다.", p)], s),
  exchangeDeclined: (p, s) => mecPick([t("상대의 교환 요청을 거절하고 기물을 물렸습니다.", p), t("교환에 응하지 않고 {0:을/를} 노리던 기물을 피신시켰습니다.", p), t("상대와의 교환을 거절하는 수입니다.", p)], s),
  recapture: (p, s) => mecPick([t("상대 {0:을/를} 되잡아서 기물 상황을 유지했습니다.", p), t("상대가 잡은 자리에서 {0:을/를} 그대로 되잡았습니다.", p), t("되잡기로 기물 상황을 다시 맞췄습니다.", p)], s),
  redeployOpening: (p, s) => mecPick([t("{0:을/를} 여러 번 움직였지만, 더 나은 자리로 재전개하는 수입니다.", p), t("같은 {0:을/를} 반복해서 움직였지만, 최적의 위치로 재전개했습니다.", p), t("{0:을/를} 최적의 위치로 재전개하는 수입니다.", p)], s),
  redeployMidgame: (p, s) => mecPick([t("{0:을/를} 여러 번 움직였지만, 더 나은 자리로 재배치하는 수입니다.", p), t("같은 {0:을/를} 반복해서 움직였지만, 최적의 위치로 재배치했습니다.", p), t("{0:을/를} 최적의 위치로 재배치하는 수입니다.", p)], s),
  noObviousReason: (s) => mecPick([t("직관적인 이득은 찾기 어렵지만, 엔진에 의하면 좋은 수입니다."), t("설명하긴 어렵지만, 엔진에 의하면 좋은 수입니다."), t("엔진에 의하면 좋은 수입니다.")], s),
  preventDirect: (sq, blocker, targetP, s) => mecPick([t("상대가 {0}에 {1:을/를} 뒀다면 {2:을/를} 위협받았을 것이며, 먼저 {0:을/를} 선점하는 예방 수입니다.", sq, PIECE_KOR[blocker], PIECE_KOR[targetP]), t("{0:을/를} 상대 {1:은/는} 차지했다면 {2:을/를} 위협받았을 것입니다. 미리 막는 예방 수입니다.", sq, PIECE_KOR[blocker], PIECE_KOR[targetP]), t("예방 수이며, 상대 {1:은/는} {0}에 왔다면 {2:을/를} 위협받았을 것입니다.", sq, PIECE_KOR[blocker], PIECE_KOR[targetP])], s),
  preventIndirect: (sq, blocker, targetP, s) => mecPick([t("{0}의 컨트롤을 늘린 예방 수이며, 상대 {1:이/가} 여기 와서 {2:을/를} 위협하는 걸 간접적으로 막았습니다.", sq, PIECE_KOR[blocker], PIECE_KOR[targetP]), t("간접 예방 수이며, 상대 {1:이/가} {0}에 왔다면 {2:을/를} 위협받았을 것입니다.", sq, PIECE_KOR[blocker], PIECE_KOR[targetP]), t("직접 막지는 않았지만 {0}의 컨트롤을 늘린 예방 수로 상대 {1}의 진입을 막았습니다.", sq, PIECE_KOR[blocker], PIECE_KOR[targetP])], s),
  nextCastle: (s) => mecPick([t("이 수로 다음 수에 캐슬링이 가능해졌습니다."), t("다음 수에는 캐슬링을 할 수 있습니다."), t("이제 다음 수에 캐슬링이 가능합니다.")], s),
  overprotect: (p, s) => mecPick([t("{0:이/가} 아직 위협받지 않았지만 미리 과보호했습니다.", p), t("당장 위협은 없지만 {0:을/를} 미리 지키는 기물을 늘렸으며, 과보호입니다.", p), t("{0:이/가} 위협받진 않지만 과보호하는 수입니다.", p)], s),
  latentThreat: (p, s) => mecPick([t("상대 {0:을/를} 노리는 공격자를 하나 더 늘렸으며, 아직 잡을 수는 없지만 잠재 위협입니다.", p), t("당장 잡히진 않지만 상대 {0:이/가} 잠재 위협을 받고 있습니다.", p), t("상대 {0:을/를} 향한 잠재 위협을 만드는 수입니다.", p)], s),
  openFile: (s) => mecPick([t("룩을 오픈 파일에 배치했습니다."), t("이 파일엔 폰이 하나도 없어서, 룩을 오픈 파일에 세웠습니다."), t("룩을 완전히 열린 파일에 배치하는 좋은 수입니다.")], s),
  semiOpenFile: (s) => mecPick([t("룩을 세미오픈 파일에 배치했습니다."), t("내 폰은 없고 상대 폰만 남은 세미오픈 파일에 룩을 세웠습니다."), t("룩을 세미오픈 파일에 배치해 상대 폰에 잠재 위협을 줍니다.")], s),
  connect: (p, s) => mecPick([t("{0:을/를} 서로 지켜주는 연결을 만들었습니다.", p), t("다른 {0:과/와} 연결돼 서로를 지켜줍니다.", p), t("{0:이/가} 짝과 연결되어 서로 보호하는 관계가 됐습니다.", p)], s),
  stacked: (s) => mecPick([t("룩 두 개가 오픈 파일에서 중첩됐습니다."), t("같은 파일에서 룩끼리 중첩되어 서로를 지켜줍니다."), t("룩 중첩으로 그 파일을 강하게 장악했습니다.")], s),
  pawnSac: (sq, s) => mecPick([t("{0}폰이 위협받고 있지만 지키지 않았으며, 폰 희생입니다.", sq), t("{0}폰을 지키는 대신 희생하는 수입니다.", sq), t("위협받는 {0}폰을 그대로 두고 폰 희생을 택했습니다.", sq)], s),
  castleBadFallback: (s) => mecPick([t("엔진에 의하면 지금은 캐슬링이 좋은 타이밍이 아닙니다."), t("엔진에 의하면 이 캐슬링은 아쉬운 타이밍입니다."), t("엔진에 의하면 지금 캐슬링하기엔 좋지 않은 순간입니다.")], s),
  // (v0.7.3, 사용자 요청) 체크메이트 고유 문구 — 어떤 종류의 체크메이트인지 서술한다. 모든 문장에 "체크메이트"가 들어가 그 단어에 밑줄·클릭 연출이 붙는다.
  // 수비자 제거·체크메이트는 최우선 규칙이라 무작위 변주 대신 종류별 고정 문구를 쓴다(같은 종류는 매번 같은 문구).
  removeDefender: () => t("수비자 제거 전술은 간단하지만 매우 강력합니다."),
  checkmateBackRank: () => t("백랭크 체크메이트입니다. 킹이 마지막 랭크에 갇혀 앞의 칸이 모두 자기 기물로 막혀 있어 피할 수 없습니다."),
  checkmateSmothered: () => t("질식 체크메이트입니다. 킹 주변이 모두 자기 기물로 막혀 있어 나이트의 체크를 피할 수 없습니다."),
  checkmateDouble: () => t("더블 체크로 완성한 체크메이트입니다. 두 기물이 동시에 체크를 걸어 킹이 직접 피해야 하는데 갈 칸이 없습니다."),
  checkmateLadder: () => t("사다리 체크메이트입니다. 두 기물이 이웃한 두 선을 나눠 막아 킹이 피할 칸이 없습니다."),
  checkmate: (p) => t("{0:이/가} 건 체크를 막거나 피할 수 없는 체크메이트입니다. 킹의 도망칠 칸이 모두 막혀 이 수로 게임이 끝납니다.", p),
};
// 위 갈래를 우선순위대로 합쳐 문장 후보 목록을 만든다(엔진 불필요, 즉시 계산) — 걸린 기물이 있으면
// 그게 가장 시급한 사실이라 항상 먼저 오고, 그다음 회피/반격, 폰 교환/긴장(폰 특유의 사실), 이 수가
// 만든 구체적 위협/방어, 마지막이 일반적인 캐슬링/템포 정보다. 호출부(ReviewCoachCard)는 이 중
// 맨 앞 하나만 코멘트에 붙인다. kind·bestSan은 declinedCaptureFact(공짜 기물을 안 잡고도 좋은 수)
// 판정에만 쓰이며, 넘기지 않으면(다른 호출부) 그 판정만 자연히 건너뛴다.
// (v0.7.5 BUG-151) 칸 이름(c4)뿐 아니라 한글이 바로 붙은 파일 문자("c폰"·"e파일")도 대문자로 바꾸지 않는다 — 한국어 문장의 둘째 문장이 "e폰과 d폰을…"으로 시작하면 "E폰"이 됐다.
const capSentences = (x) => x.replace(/(^|[.!?]\s+)([a-záéíóúñ])(?![1-8가-힣])/g, (m, pre, ch) => pre + ch.toLocaleUpperCase());
// (v0.7.5) 정석 수(book) 설명 — 일반 MEC(mecFacts)는 정석 수에 쓰지 않는다(이론 수에 "위협·과보호" 같은 사실은 어울리지 않음).
// 오프닝 레파토리(lib/mecOpenings.js)의 그 수의 의도 + 이론을 벗어나는 수면 그 오프닝의 중반 계획 + 이 수로 새로 생긴 폰 구조를 한 글로 잇는다.
// futureSans = 그 대국의 이어지는 실제 수(자유 탐색·마지막 수면 빈 배열). 첫 수는 "이론을 벗어나는지", 두 수는 "구조가 곧 사라지는지" 판단에 쓴다.
export function mecBookFacts(sansBeforeMove, san, futureSans, fenRoot) {
  const parts = [], nextSan = futureSans && futureSans[0];
  try {
    const of = openingMoveFact(sansBeforeMove.map(stripSuffix), stripSuffix(san), nextSan ? stripSuffix(nextSan) : null, fenRoot);
    if (of) { parts.push(of.idea); if (of.plan) parts.push(of.plan); }
  } catch { /* 레파토리 조회 실패 */ }
  try {
    const sp = structurePhrase(structureFactInGame(sansBeforeMove, san, fenRoot, futureSans));
    if (sp) parts.push(sp);
  } catch { /* 구조 탐지 실패 */ }
  return parts.length ? [capSentences(parts.join(" "))] : [];
}
export function mecFacts(sansBeforeMove, san, color, kind, bestSan, beforeCp, threatOut, fenRoot, futureSans) {
  const seed = sansBeforeMove.length;
  const beforeBoard = boardOfRoot(fenRoot, sansBeforeMove);
  const board = boardOfRoot(fenRoot, [...sansBeforeMove, san]);
  const facts = [];
  // (사용자 요청) 체크메이트 — MEC의 어떤 규칙보다도 최우선으로 확인한다(바로 아래 수비자 제거보다도
  // 위). 게임이 그 자리에서 끝나는 궁극의 사실이라 다른 어떤 사실을 설명할 이유도 없다. 탁월한
  // 수(희생으로 외통을 만든 경우)·유일한 수(외통으로 가는 유일한 길이었던 경우)는 각각 전용 고정
  // 문구로, 그 외 등급은 일반 체크메이트 고정 문구로 대체한다(수비자 제거와 같은 이유로 무작위
  // 변주 없이 매번 같은 문구).
  if (/#$/.test(san)) {
    if (threatOut) threatOut.keyword = t("체크메이트");
    // (v0.7.3) 체크메이트는 등급(탁월·유일 등)과 무관하게 종류별 고유 문구로 설명하고, 용어를 누르면 킹을 공격한 기물과 킹 주변 9칸을 겨누는 기물의 공격 칸을 보여 준다.
    const info = checkmateInfo(fenOfRoot(fenRoot, sansBeforeMove), san);
    if (info && threatOut) threatOut.tactic = info;
    const mateMoveInfo = sanSrc(beforeBoard, san, color);
    const mp = mateMoveInfo ? PIECE_KOR[mateMoveInfo.piece] : lcLatin(t("기물"));
    const type = info && info.mate;
    return [type === "backRank" ? MEC_PHRASES.checkmateBackRank() : type === "smothered" ? MEC_PHRASES.checkmateSmothered() : type === "double" ? MEC_PHRASES.checkmateDouble()
      : type === "ladder" ? MEC_PHRASES.checkmateLadder() : MEC_PHRASES.checkmate(mp)];
  }
  // (신규) 수비자 제거 — 다른 어떤 사실보다 먼저 확인한다. 대부분 이어지는 수가 최선의 수뿐인
  // 명확하고 강력한 전술이라, 이게 있으면 다른 사실은 밀어내고 고정 문구 하나로 대체한다.
  const removeDef = removeDefenderFact(sansBeforeMove, san, color, fenRoot);
  if (removeDef) {
    if (threatOut) { threatOut.removeDefender = removeDef; threatOut.keyword = t("수비자 제거"); }
    return [MEC_PHRASES.removeDefender(seed)];
  }
  const t_ = tensionFacts(board, color);
  const moveInfo = sanSrc(beforeBoard, san, color);
  // (버그 수정) 이 수 자체가 동가 이상으로 기물을 잡는 수였다면(예: 나이트를 잡은 비숍), 그 도착
  // 칸이 곧 되잡힐 수 있는 것은 원래 그 교환이 완성되는 것일 뿐 새로 위태로워진 게 아니다 —
  // tensionFacts.mine이 "이 기물을 지킬 수를 찾아야 한다"고 경고하지 않도록 그 칸을 제외한다(이
  // 교환의 유불리는 아래 exchangeFact가 대신 설명한다).
  let fairTradeSq = null;
  if (moveInfo && moveInfo.isCap && !moveInfo.castle) {
    const captured = beforeBoard[moveInfo.to[0]][moveInfo.to[1]];
    if (captured && VAL[captured.t] >= VAL[moveInfo.piece]) fairTradeSq = moveInfo.to.join(",");
  }
  // R2 > R1 > 기존 tensionFacts.mine 순으로, 이 수 자체가 만든 "내 기물의 안위" 관련 사실 하나만
  // 고른다. R2(상대의 직전 교환 요청에 대한 수락/거절)가 우선이고, 그게 아니면 R1(이 수 자체가 새로
  // 만든 교환 요청/공짜로 내줌)을, 그것도 아니면 이 수와 무관하게 이미 걸려 있던 tensionFacts.mine을
  // 쓴다. R3/R11(재전개/재배치)이 같은 수에 함께 적용되면(예: 교환 요청을 거절하며 원래 자리로
  // 재전개) 하나의 글로 잇는다 — 없으면 재전개/재배치 단독으로라도 이 자리를 채운다.
  const offerResponse = exchangeOfferResponseFact(sansBeforeMove, san, color, fenRoot);
  const redeploy = redeployFact(sansBeforeMove, san, color, kind, fenRoot);
  const redeployPhrase = redeploy && (redeploy.opening ? MEC_PHRASES.redeployOpening(PIECE_KOR[redeploy.piece], seed) : MEC_PHRASES.redeployMidgame(PIECE_KOR[redeploy.piece], seed));
  if (offerResponse) {
    const base = offerResponse.accepted ? MEC_PHRASES.exchangeAccepted(PIECE_KOR[offerResponse.piece], seed) : MEC_PHRASES.exchangeDeclined(PIECE_KOR[offerResponse.piece], seed);
    facts.push(redeployPhrase ? base + " " + redeployPhrase : base);
  } else {
    // (BUG-078) 상대 기물을 잡는 수는 "교환 제안"이 아니라 잡은 결과(되잡기·획득·교환)가 대표 사실이다.
    let capFact = captureFact(sansBeforeMove, san, color, fenRoot);
    // 잡고서 그 기물을 그대로 뺏기는 나쁜 수(블런더 등)는 "획득"으로 포장하지 않고 아래 기존 경로(걸린 기물 경고)에 맡긴다.
    if (capFact && moveInfo && !MEC_GOOD_KINDS.includes(kind) && seeSquare(board, moveInfo.to[0], moveInfo.to[1], color === "w" ? "b" : "w") > 0) capFact = null;
    const recapEarly = capFact ? recaptureFact(sansBeforeMove, san, color, fenRoot) : null;
    const offer = capFact ? null : exchangeOfferFact(sansBeforeMove, san, color, kind, fenRoot);
    if (capFact) {
      const cp = PIECE_KOR[capFact.piece];
      if (recapEarly) facts.push(MEC_PHRASES.recapture(PIECE_KOR[recapEarly.capturedPiece], seed));
      else facts.push(capFact.win ? (capFact.hang ? MEC_PHRASES.captureFree(cp, seed) : MEC_PHRASES.captureWin(cp, seed)) : MEC_PHRASES.captureTrade(cp, seed));
      if (redeployPhrase) facts[0] += " " + redeployPhrase;
    }
    else if (offer) facts.push(offer.offered ? MEC_PHRASES.exchangeOffered(PIECE_KOR[offer.piece], seed) : (offer.guarded ? MEC_PHRASES.exchangeLosing(PIECE_KOR[offer.piece], seed) : MEC_PHRASES.exchangeFreeGive(PIECE_KOR[offer.piece], seed)));
    else {
      const mine = fairTradeSq ? t_.mine.filter((x) => x.sq.join(",") !== fairTradeSq) : t_.mine;
      // (BUG-079) 엔진이 좋은 수로 평가한 수에 "손실 예정"이라고만 하면 평가와 모순이다 — 좋은 수면 "위험하지만 괜찮음"으로.
      if (mine.length) facts.push((MEC_GOOD_KINDS.includes(kind) ? MEC_PHRASES.mineOk : MEC_PHRASES.mine)(FILES[mine[0].sq[1]] + (8 - mine[0].sq[0]), PIECE_KOR[mine[0].piece], seed));
      else {
        // 되잡기 — 상대가 방금 잡은 자리를 그대로 되잡는 것뿐인 수는 별다른 위협·방어 사실 없이도
        // "왜 좋은 수인지"가 명확하므로, noObviousReason으로 떨어지기 전에 여기서 짚어준다.
        const recap = recaptureFact(sansBeforeMove, san, color, fenRoot);
        if (recap) facts.push(MEC_PHRASES.recapture(PIECE_KOR[recap.capturedPiece], seed));
        else if (redeployPhrase) facts.push(redeployPhrase);
      }
    }
  }
  const evasion = evasionFact(sansBeforeMove, san, color, fenRoot);
  if (evasion) facts.push(evasion.kind === "counter" ? MEC_PHRASES.counter(PIECE_KOR[evasion.piece], PIECE_KOR[evasion.target], seed) : MEC_PHRASES.evade(PIECE_KOR[evasion.piece], seed));
  // R4/R9 — 예방 수(직접 > 간접). 위에서 더 급한 전술적 사실(교환/회피)을 못 찾았을 때만 확인한다.
  // (기능) 시각화용 — 이 사실이 facts[0]으로 뽑히면 threatOut.prevent에 방어 대상 칸(halo), 상대
  // 진입 경로(attacker), 내 응수 경로(defender)를 담아 준다(ReviewPage의 클릭 애니메이션이 사용).
  if (!facts.length) {
    const directPrev = directPreventionFact(sansBeforeMove, san, color, fenRoot);
    if (directPrev) {
      facts.push(MEC_PHRASES.preventDirect(FILES[directPrev.sq[1]] + (8 - directPrev.sq[0]), directPrev.piece, directPrev.targetPiece, seed));
      if (threatOut) { threatOut.prevent = { targetSq: directPrev.sq, attackerFrom: directPrev.attackerFrom, myFrom: directPrev.myFrom, myTo: directPrev.myTo }; threatOut.keyword = t("예방 수"); }
    } else {
      const indirectPrev = indirectPreventionFact(sansBeforeMove, san, color, fenRoot);
      if (indirectPrev) {
        facts.push(MEC_PHRASES.preventIndirect(FILES[indirectPrev.sq[1]] + (8 - indirectPrev.sq[0]), indirectPrev.piece, indirectPrev.targetPiece, seed));
        if (threatOut) { threatOut.prevent = { targetSq: indirectPrev.sq, attackerFrom: indirectPrev.attackerFrom, myFrom: indirectPrev.myFrom, myTo: indirectPrev.myTo }; threatOut.keyword = t("예방 수"); }
      }
    }
  }
  const pawnTrade = pawnTradeFact(sansBeforeMove, san, color, fenRoot);
  if (pawnTrade) facts.push(MEC_PHRASES.pawnTrade(pawnTrade.fromSq, pawnTrade.capturedSq, pawnTrade.good, seed));
  else if (pawnTensionFact(sansBeforeMove, san, color, fenRoot)) facts.push(MEC_PHRASES.pawnTension(seed));
  // 기물(폰 제외) 동가 교환의 전략적 타당성 — 유리할 때 교환은 원래 좋고, 불리할 때는 원래 피해야
  // 하지만 예외(최선 이상=불가피, 우수/좋음=그래도 괜찮음)를 인정한다. 기대와 등급이 어긋나면
  // "목적 없는 교환"이었다는 반대 프레이밍을 쓴다(R10 — 비숍쌍 유지·상대 폰 구조 약화 근거는 등급이
  // 이미 그 판단을 반영하고 있으므로, 여기서는 그 등급이 곧 "어느 근거가 우세했는지"의 증거로 쓰인다).
  const exchange = exchangeFact(sansBeforeMove, san, color, kind, beforeCp, fenRoot);
  if (exchange) {
    if (exchange.ahead) facts.push(exchange.good ? MEC_PHRASES.exchangeAheadGood(seed) : MEC_PHRASES.exchangeAheadBad(seed));
    else facts.push(exchange.good ? (exchange.strong ? MEC_PHRASES.exchangeBehindForced(seed) : MEC_PHRASES.exchangeBehindGood(seed)) : MEC_PHRASES.exchangeBehindBad(seed));
  }
  const ctrl = controlFacts(sansBeforeMove, san, color, fenRoot);
  // (버그 수정) 상대 기물이 걸려 있어도, 그게 방금 이 수 자체가 새로 위협한 기물(ctrl.threats와
  // 같은 칸)이라면 "잡을 기회예요"(원래부터 있던 약점을 챙기는 뉘앙스)가 아니라 "노려요"(이 수가
  // 방금 만든 위협)라고 하는 게 맞다 — 상대 차례가 지나야 실제로 잡을 수 있는데 "잡을 기회"라고
  // 하면 지금 당장 잡을 수 있는 것처럼 들려 어색하다는 지적. 이 수와 무관하게 이미 걸려 있던
  // 기물(다른 칸)만 "잡을 기회" 문구를 쓴다. 그중에서도 이 수 자체의 등급이 좋으면(declined),
  // "놓쳤다"는 뉘앙스의 "잡을 기회예요" 대신 "잡지 않았지만 여전히 좋은 수"로 프레이밍한다. 아무
  // 진짜 위협·기회도 없으면 마지막으로 R13(잠재 위협 — 아직 SEE상 이득은 없지만 공격자를 하나 더
  // 늘린 상태)을 확인한다.
  const justThreatenedSq = ctrl.threats.length ? ctrl.threats[0].sq.join(",") : null;
  const preexistingTheirs = t_.theirs.filter((x) => x.sq.join(",") !== justThreatenedSq);
  const declined = declinedCaptureFact(sansBeforeMove, san, color, kind, bestSan, fenRoot);
  if (ctrl.threats.length) {
    // R7 — 이 위협이 지금 이 수의 대표 사실(facts[0])로 뽑힐 참이면(=여기까지 아무것도 못 찾았으면)
    // 시각화용 공격자/수비자 정보를 threatOut에 담아 준다. sq가 상대 기물의 칸이므로, 내(color) 쪽이
    // "공격자"가 되도록 threatSquareDetail에 color를 그대로 넘긴다.
    if (!facts.length && threatOut) { threatOut.detail = threatSquareDetail(board, ctrl.threats[0].sq, color); threatOut.keyword = t("위협"); }
    facts.push(MEC_PHRASES.threat(PIECE_KOR[ctrl.threats[0].piece], seed));
  }
  else if (declined) facts.push(declined.wasBestCapture ? MEC_PHRASES.declinedBestCapture(PIECE_KOR[declined.piece], seed) : MEC_PHRASES.declinedCapture(PIECE_KOR[declined.piece], seed));
  else if (preexistingTheirs.length) facts.push(MEC_PHRASES.preexistingTheirs(PIECE_KOR[preexistingTheirs[0].piece], seed));
  else {
    const latent = latentThreatFact(sansBeforeMove, san, color, fenRoot);
    if (latent) facts.push(MEC_PHRASES.latentThreat(PIECE_KOR[latent.piece], seed));
  }
  // R8 — 위협 대처(이미 걸려 있던 기물을 지키는 것, 기존 ctrl.defends) vs 과보호(걸리지 않은 기물을
  // 미리 지키는 것, 새 overprotectFact) 구분. 이번엔 sq가 "내" 기물의 칸이므로, threatSquareDetail을
  // enemy 기준으로 뒤집어 넘겨야 상대(진짜 위협하는 쪽)가 빨간 공격자, 내가 초록 수비자로 올바르게
  // 표시된다(R7과 반대 — 예전엔 과보호에 color를 그대로 넘겨 색이 뒤바뀌어 있었다).
  const enemy2 = color === "w" ? "b" : "w";
  if (ctrl.defends.length) {
    if (!facts.length && threatOut) { threatOut.detail = threatSquareDetail(board, ctrl.defends[0].sq, enemy2); threatOut.keyword = t("위협 대처"); }
    facts.push(MEC_PHRASES.defend(PIECE_KOR[ctrl.defends[0].piece], seed));
  }
  else {
    const overprotect = overprotectFact(sansBeforeMove, san, color, fenRoot);
    if (overprotect) {
      // (기능) 이 사실이 facts[0]으로 뽑히면(=여기까지 아무것도 못 찾았으면) 시각화용 공격자/수비자
      // 정보를 threatOut에 담아 준다(R7과 같은 애니메이션을 과보호에도 재사용).
      if (!facts.length && threatOut) { threatOut.detail = threatSquareDetail(board, overprotect.sq, enemy2); threatOut.keyword = t("과보호"); }
      facts.push(MEC_PHRASES.overprotect(PIECE_KOR[overprotect.piece], seed));
    } else {
      // (기능) "연결"/"중첩" — 위협·과보호 어느 쪽도 아닐 때만 확인한다(더 급한 사실을 밀어내지 않도록).
      const connection = connectionFact(sansBeforeMove, san, color, fenRoot);
      if (connection && moveInfo) {
        if (!facts.length && threatOut) { threatOut.connect = { sqA: moveInfo.to, sqB: connection.partnerSq }; threatOut.keyword = connection.stacked ? t("중첩") : t("연결"); }
        facts.push(connection.stacked ? MEC_PHRASES.stacked(seed) : MEC_PHRASES.connect(PIECE_KOR[moveInfo.piece], seed));
      }
    }
  }
  if (tempoWasteFact(sansBeforeMove, san, color, kind, fenRoot)) facts.push(MEC_PHRASES.tempo(seed));
  const detour = pieceDetourFact(sansBeforeMove, san, color, kind, fenRoot);
  if (detour) facts.push(detour.kind === "returned" ? MEC_PHRASES.pieceReturned(PIECE_KOR[detour.piece], seed) : MEC_PHRASES.pieceDetour(PIECE_KOR[detour.piece], seed));
  // R14 — 오픈/세미오픈 파일.
  const openFile = openFileFact(sansBeforeMove, san, color, fenRoot);
  if (openFile) facts.push(openFile.open ? MEC_PHRASES.openFile(seed) : MEC_PHRASES.semiOpenFile(seed));
  // R15 — 폰 희생.
  const pawnSac = pawnSacrificeFact(sansBeforeMove, san, color, kind, fenRoot);
  if (pawnSac) facts.push(MEC_PHRASES.pawnSac(pawnSac.sq, seed));
  if (sansBeforeMove.length < MEC_OPENING_PLY_LIMIT) {
    if (/^O-O-O/.test(san)) facts.push(MEC_PHRASES.queensideNote(seed));
    else if (!/^O-O/.test(san)) {
      const before = castleEpFacts(sansBeforeMove, color, fenRoot);
      const after = castleEpFacts([...sansBeforeMove, san], color, fenRoot);
      if (before.myCastleRights && !after.myCastleRights) facts.push(MEC_PHRASES.castleLost(seed));
      // R5 — 다음 수 캐슬링 예고(권리를 잃은 수가 아닐 때만 의미가 있다).
      else if (nextMoveCastleFact(sansBeforeMove, san, color, fenRoot)) facts.push(MEC_PHRASES.nextCastle(seed));
    }
  }
  // (v0.7.2) 전술(A·B·C) — chess.js로 독립 검증한 결과만 쓴다(src/lib/mecTactics.js).
  //  · 좋은 등급의 수: 이 수가 만든 전술(포크·핀·스큐어·디스커버드·더블 체크·백랭크·메이트 위협·승격·통과폰)이 있으면 대표 사실이 된다.
  //    잡는 수는 잡은 결과 문장 뒤에 이어 붙이고, 그 외에는 기존 사실을 대신한다(시각화용 threatOut은 새 전술 정보로 교체).
  //  · 나쁜 등급의 수: 이 수 뒤에 상대가 얻는 전술·메이트(B), 핀에 걸린 기물을 움직인 경우(B), 놓친 최선 수의 전술(C)을 기존 설명 뒤에 덧붙인다.
  try {
    const fenBefore = fenOfRoot(fenRoot, sansBeforeMove);
    if (MEC_GOOD_KINDS.includes(kind)) {
      const tac = moveTactics(fenBefore, san)[0];
      const phrase = tac ? mecTacticPhrase(tac, seed) : null;
      if (phrase) {
        if (!facts.length) facts.push(phrase);
        else if (moveInfo && moveInfo.isCap) facts[0] = facts[0] + " " + phrase;
        else { facts[0] = phrase; if (threatOut) for (const k of Object.keys(threatOut)) delete threatOut[k]; }
        if (threatOut) {
          threatOut.tactic = { kind: tac.kind, squares: tac.squares };
          // 문장 속 전술 용어 하나에만 밑줄을 그어 누르면 연출이 나오게 한다(MecKeywordLine). 문장에 용어가 없으면 평범한 문장으로 둔다.
          const kw = tacticKeyword(tac.kind);
          if (kw && facts[0].toLowerCase().includes(kw.toLowerCase())) threatOut.keyword = kw;
        }
      }
    } else if (MEC_POOR_KINDS.includes(kind)) {
      const extra = [];
      const pm = pinnedMoveFact(fenBefore, san);
      if (pm) { extra.push(MEC_PHRASES.pinnedMove(PKU(pm.piece), PKU(pm.exposed), seed)); if (threatOut) threatOut.tactic = { kind: "pinnedMove", squares: pm.squares }; }
      else {
        const rt = replyTactics(fenOfRoot(fenRoot, [...sansBeforeMove, san]));
        if (rt) { extra.push(rt.kind === "mate" ? MEC_PHRASES.replyMate(rt.san, seed) : MEC_PHRASES.replyTactic(rt.san, tacName(rt.kind), seed)); if (threatOut) threatOut.tactic = { kind: "reply:" + rt.kind, san: rt.san, squares: rt.squares }; }
      }
      if (bestSan && stripSuffix(bestSan) !== stripSuffix(san)) {
        const bt = bestMoveTactic(fenBefore, bestSan);
        if (bt) extra.push(bt.kind === "mate" ? MEC_PHRASES.missedMate(bt.san, seed) : MEC_PHRASES.missedTactic(bt.san, tacName(bt.kind), seed));
      }
      if (extra.length) { if (facts.length) facts[0] = facts[0] + " " + extra.join(" "); else facts.push(extra.join(" ")); }
    }
  } catch { /* 전술 탐지 실패는 기존 설명만 보여 준다 */ }
  // (v0.7.5) 폰 구조(E) — 이 수로 이름 있는 폰 구조(IQP·칼스바드·마로치 등)가 새로 생기면 그 구조와 양쪽의 일반적인 계획을 알려 준다.
  //  전술·메이트 위협이 대표 사실이면 문장이 길어지지 않게 붙이지 않는다. 구조 문장을 붙인 수에는 아래 전략(D)의 고립폰·겹폰 문장을 겹쳐 쓰지 않는다.
  const isCapMove = !!(moveInfo && moveInfo.isCap);
  let structureSaid = false;
  try {
    const tacticLead = !!(threatOut && threatOut.tactic && !String(threatOut.tactic.kind).startsWith("reply:"));
    const sf = tacticLead ? null : structureFactInGame(sansBeforeMove, san, fenRoot, futureSans);
    const sp = sf ? structurePhrase(sf) : null;
    if (sp) { if (facts.length) facts[0] = facts[0] + " " + sp; else facts.push(sp); structureSaid = true; if (threatOut) threatOut.structure = { kind: sf.kind, side: sf.side, squares: sf.squares }; }
  } catch { /* 구조 탐지 실패는 기존 설명만 보여 준다 */ }
  // (v0.7.2) 전략·구조(D) — 위에서 아무 사실도 못 찾은 조용한 수에만 적용한다(src/lib/mecStrategy.js).
  if (!structureSaid && (!facts.length || isCapMove)) {
    try {
      const good = MEC_GOOD_KINDS.includes(kind), poor = MEC_POOR_KINDS.includes(kind);
      const st = strategicFact(fenOfRoot(fenRoot, sansBeforeMove), san, good ? "good" : poor ? "poor" : "neutral");
      const phrase = st ? mecStrategyPhrase(st, good || !poor, seed) : null;
      // 잡는 수에는 폰 구조 변화(새 통과폰·겹폰·고립폰)만 잡은 결과 뒤에 이어 붙인다.
      if (phrase && (!facts.length || (isCapMove && ["passedCreated", "doubled", "isolated"].includes(st.kind)))) {
        if (facts.length) facts[0] = facts[0] + " " + phrase; else facts.push(phrase);
        if (threatOut) threatOut.strategy = { kind: st.kind, squares: st.squares };
      }
    } catch { /* 전략 탐지 실패는 기존 설명만 보여 준다 */ }
  }
  // R6 — 전개. 이 기물의 첫 이동이면, 최종적으로 고른 문장(facts[0]) 앞에 "전개했다" 문장을 붙여
  // 하나의 글로 잇는다. 붙일 다른 사실이 없으면 전개 문장 하나만 남긴다.
  const devNote = developmentNote(sansBeforeMove, san, color, kind, fenRoot);
  // (BUG-078) 전개 문장과 뒤 문장이 마침표 없이 붙어("…나이트 전개 당장 위협은 없지만…") 한 문장처럼 읽히던 것을 분리한다.
  if (devNote) { if (facts.length) facts[0] = devNote.replace(/[.!?]+$/, "") + ". " + facts[0]; else facts.push(devNote); }
  // R12 — 캐슬링은 판단 기준이 다르다. 좋은 수면 고정된 긍정 평가로 다른 사실을 전부 대체하고(퀸사이드면
  // 안전성 안내를 이어 붙인다), 나쁜 수인데 위에서 아무 원인도 못 찾았으면 "엔진에 의하면"으로 대체한다.
  if (/^O-O/.test(san)) {
    if (MEC_GOOD_KINDS.includes(kind)) {
      const good = castleQualityGoodPhrase(seed);
      facts.length = 0;
      // 캐슬링 문장이 위의 모든 사실을 대신하므로, 그 사실들이 채운 시각화 데이터(전술·용어)도 함께 지운다.
      if (threatOut) for (const k of Object.keys(threatOut)) delete threatOut[k];
      facts.push(/^O-O-O/.test(san) ? good + " " + MEC_PHRASES.queensideNote(seed) : good);
    } else if (!facts.length) facts.push(MEC_PHRASES.castleBadFallback(seed));
  } else if (!facts.length && /\+$/.test(san) && MEC_GOOD_KINDS.includes(kind)) {
    facts.push(MEC_PHRASES.checkForce(seed));
  } else if (!facts.length && MEC_GOOD_KINDS.includes(kind)) {
    // R2/R3의 "엔진에 의하면" 취지를 일반화 — 좋은 수인데 위 어떤 사실도 찾지 못했으면, 설명할 수
    // 있는 직관적인 이유가 없다는 사실 자체를 명시한다.
    facts.push(MEC_PHRASES.noObviousReason(seed));
  }
  // (v0.7.2) 코치 말풍선에는 특수 기호를 쓰지 않는다(이전에는 유일한 수·탁월한 수 문장 끝에 "!"·"!!"를 붙였다).
  // 영어·스페인어는 기물 이름(소문자)·칸으로 시작하는 문장이 있어, 문장 첫 글자를 대문자로(칸 좌표 c4 같은 건 그대로).
  return facts.map(capSentences);
}
// 등록 전 1차 방어선(클라이언트) — 완전한 검열은 아니지만, 흔한 욕설·혐오 표현을 공백·구두점을 뺀
// 뒤 부분 문자열로 잡아낸다("시 발"처럼 띄어써서 피하는 경우도 걸러짐). 진짜 강제력은 서버 트리거
// (public.move_notes_moderate, supabase-setup.sql)가 같은 판정을 다시 하는 데서 나온다 — 클라이언트
// 검사를 우회해 REST를 직접 호출해도 서버가 등록 자체를 거부한다. 그마저 뚫는 표현은 개발자가
// 삭제(canModerate)로 사후 대응한다.
const BANNED_WORD_LIST = [
  "시발", "씨발", "씨팔", "시팔", "개새끼", "개새기", "병신", "븅신", "좆", "좃", "자지", "보지", "걸레년",
  "미친놈", "미친년", "닥쳐", "꺼져", "죽어라", "죽여버", "강간", "섹스", "야동", "포르노",
  "fuck", "shit", "bitch", "asshole", "cunt", "nigger", "nigga", "faggot", "rape", "porn",
];
// (v0.2.9 버그 방지) 처음엔 "지울 문자 목록"을 나열했는데(공백·구두점 블랙리스트), 이모지·특수기호로
// 단어를 쪼개 피하는 경우(예: "시🌟발")를 놓친다. 반대로 "남길 문자만" 허용 목록(숫자·영문·한글)으로
// 바꿔, 그 사이에 무엇을 끼워 넣어도 결국 지워지고 원래 글자만 남게 한다 — 아래 supabase-setup.sql의
// move_notes_moderate 트리거도 같은 방식(SQL 정규식)으로 맞춰 뒀다.
function normalizeForFilter(text) {
  return (text || "").toLowerCase().replace(/[^0-9a-zㄱ-ㆎ가-힣]/g, "");
}
export function containsBannedWord(text) {
  const norm = normalizeForFilter(text);
  return BANNED_WORD_LIST.some((w) => norm.includes(normalizeForFilter(w)));
}
// (v0.2.0 기능) side("w"|"b")의 표시용 이름·레이팅 — game.white/game.black(chess.com 원본 양쪽
// 정보)가 있으면 그대로 쓰고, 없으면(예전 형태로 저장된 대국) game.color 기준 "나"/"상대"로,
// 그마저 없으면(분석 탭 임의 수순 분석 — 실제 대국이 아니라 고정된 진영 개념이 없음) "백"/"흑"
// 일반 명칭으로 대체한다.
export function reviewPlayerInfo(game, side) {
  const p = side === "w" ? game.white : game.black;
  if (p && (p.username || p.rating != null)) return { name: p.username || (side === "w" ? t("백") : t("흑")), rating: p.rating != null ? p.rating : null };
  if (game.color === side) return { name: game.username || t("나"), rating: game.rating != null ? game.rating : null };
  if (game.color) return { name: t("상대"), rating: null };
  return { name: side === "w" ? t("백") : t("흑"), rating: null };
}
// (v0.2.9 기능) 리뷰 티켓 — "게임 하나당 1회만 소비, 이후 영구 무료 열람"을 구현하려면 그 게임을
// 구분할 안정적인 키가 필요하다. 현재 리뷰로 열리는 모든 대국은 chess.com에서 온 것뿐이라(양쪽
// 닉네임+종료 시각을 항상 함께 저장해 둠), 이 셋을 합쳐 키로 쓴다 — 같은 두 사람이 같은 초 단위
// 시각에 게임을 두 번 끝내는 경우는 사실상 없어 충분히 안정적이다. 언젠가 chess.com 아닌 대국(예:
// 마스터 대국 라이브러리)을 리뷰로 열게 되면 white/black/endTime이 없을 수 있으므로, 그때는 null을
// 돌려주고(openReview가 null 키는 무조건 무료로 취급) 나중에 그 소스에 맞는 키를 추가하면 된다.
export function reviewGameKey(game) {
  if (!game) return null;
  const w = game.white && game.white.username, b = game.black && game.black.username;
  if (!w || !b || !game.endTime) return null;
  return w + "|" + b + "|" + game.endTime;
}
// (v0.3.8 사용자 요청) 리뷰 페이지를 새로고침하면 phase("summary"/"review")·curPly가 useState 초기값
// (각각 "summary"·1)으로 되돌아가, 이미 몇 수째 보고 있던 리뷰도 새로고침 한 번에 처음(요약 화면)부터
// 다시 시작해야 했다. reviewGameKey와 같은 방식(선수+종료 시각)으로 그 대국을 식별하는 키를 만들고,
// chess.com 대국이 아니면(고유 id 있는 저장된 대국·PGN 붙여넣기·FEN 리뷰) 그 대신 쓸 수 있는 다른
// 안정적 식별자(id·fenRoot·sans 전체)로 대체한다 — 이 키로 sessionStorage에 phase·curPly만 저장해
// 두면(엔진 재분석 자체는 그대로 다시 하고 결과를 캐시하지 않는다 — 분석 정확도는 절대 타협하지
// 않는다는 원칙), 새로고침 뒤에도 재분석이 끝나는 대로 보고 있던 수·화면으로 바로 돌아간다. 세션이
// 끝나면(탭 닫힘) 자동으로 사라지는 sessionStorage를 써서 영구 저장소를 어지럽히지 않는다.
export function reviewStorageKey(game) {
  if (!game) return null;
  const rk = reviewGameKey(game);
  if (rk) return "oc-review-pos:cc:" + rk;
  if (game.id) return "oc-review-pos:id:" + game.id;
  if (game.fenRoot && game.sans && game.sans.length) return "oc-review-pos:fen:" + game.fenRoot + "|" + game.sans.join(" ");
  if (game.fenRoot) return "oc-review-pos:fen:" + game.fenRoot;
  if (game.sans && game.sans.length) return "oc-review-pos:pgn:" + game.sans.join(" ");
  return null;
}
// (v0.7.3) 이 기기에 저장된 게임 리뷰 결과(oc-review-result:*)에서 내 정확도·수 등급 개수만 읽는다 — 학습 탭의 최근 대국 박스가 "리뷰한 대국"에 요약을 보여 준다.
// 엔진·네트워크를 쓰지 않는 동기 조회라 카드마다 불러도 가볍다. 리뷰한 적 없으면 null. game.color가 내 진영.
// (v0.7.4, 사용자 요청) 리뷰 결과(수십 KB)와 별개로 "정확도·수 등급 개수"만 작은 기록(oc-review-summary-v1)으로 남긴다.
// 리뷰 결과가 용량 부족 등으로 지워져도 최근 대국 박스의 탁월·유일 개수는 계속 보이고, 자동 리뷰한 대국도 바로 채워진다. 흰·검 양쪽을 다 저장해 진영만 골라 읽는다.
const SUMMARY_KEY = "oc-review-summary-v1", SUMMARY_MAX = 600;
function summaryOfResult(result) {
  if (!result || !Array.isArray(result.moves)) return null;
  const w = {}, b = {};
  for (const m of result.moves) if (m && m.kind) { const o = m.white ? w : b; o[m.kind] = (o[m.kind] || 0) + 1; }
  const num = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);
  return { wa: num(result.whiteAcc), ba: num(result.blackAcc), w, b };
}
function readSummaries() { try { return JSON.parse(window.localStorage.getItem(SUMMARY_KEY)) || {}; } catch { return {}; } }
// (v0.8.1, 사용자 요청) 요약이 새로 기록되면(자동 리뷰가 한 판 끝남 등) 최근 대국 박스가 탁월·유일 개수를 바로 다시 읽도록 알린다.
const summaryListeners = new Set();
let summaryVersion = 0;
export function useReviewSummaryVersion() {
  const [v, setV] = useState(summaryVersion);
  useEffect(() => { const f = () => setV(summaryVersion); summaryListeners.add(f); f(); return () => { summaryListeners.delete(f); }; }, []);
  return v;
}
export function recordReviewSummary(storageKey, result, silent = false) {
  try {
    if (!storageKey || typeof window === "undefined") return;
    const sm = summaryOfResult(result); if (!sm) return;
    const all = readSummaries(); all[storageKey] = sm;
    const keys = Object.keys(all);
    if (keys.length > SUMMARY_MAX) for (const k of keys.slice(0, keys.length - SUMMARY_MAX)) delete all[k]; // 오래된 것부터(삽입 순서)
    window.localStorage.setItem(SUMMARY_KEY, JSON.stringify(all));
  } catch { }
  if (silent) return;   // 렌더 중 읽기(cachedReviewSummary)가 빈 요약을 채울 때는 알리지 않는다(렌더 중 다른 컴포넌트 갱신 방지)
  summaryVersion++; summaryListeners.forEach((f) => { try { f(); } catch { } });
}
export function cachedReviewSummary(game) {
  try {
    const k = reviewStorageKey(game); if (!k || typeof window === "undefined") return null;
    const rk = k.replace("oc-review-pos:", "oc-review-result:");
    const mineWhite = game.color === "w";
    const pick = (sm) => { const acc = mineWhite ? sm.wa : sm.ba; return { acc: Number.isFinite(acc) ? acc : null, counts: mineWhite ? sm.w || {} : sm.b || {} }; };
    const raw = window.localStorage.getItem(rk);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && p.v === REVIEW_RESULT_CACHE_VERSION && p.result && Array.isArray(p.result.moves)) {
        const sm = summaryOfResult(fixForcedOnlyMoves(p.result));
        if (sm) { if (!readSummaries()[rk]) recordReviewSummary(rk, p.result, true); return pick(sm); }
      }
    }
    const saved = readSummaries()[rk];
    return saved ? pick(saved) : null;
  } catch { return null; }
}
// (v0.3.4 기능) 사용자 요청 — 리뷰 페이지 고유 URL(openchess.kr/review/(식별자))의 "PGN 분석" 쪽
// 식별자는 암호화한다. 진짜 비밀을 지키는 용도가 아니라(키 자체가 클라이언트 번들에 있어 누구나
// 복호화할 수 있음), URL을 짧고 안 읽히게 만드는 게 목적 — Web Crypto AES-GCM을 그대로 쓴다.
// 매번 새 IV(nonce)를 앞에 붙여 base64url로 인코딩하므로, 같은 PGN도 열 때마다 다른 문자열이
// 나오지만(재현성 불필요 — 딥링크 자체가 그 결과를 그대로 담고 있으므로) 복호화는 항상 성공한다.
const REVIEW_ID_KEY_MATERIAL = "openchess-review-id-v1";
let _reviewIdKeyPromise = null;
function reviewIdKey() {
  if (!_reviewIdKeyPromise) {
    _reviewIdKeyPromise = crypto.subtle.digest("SHA-256", new TextEncoder().encode(REVIEW_ID_KEY_MATERIAL))
      .then((material) => crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt", "decrypt"]));
  }
  return _reviewIdKeyPromise;
}
function bufToBase64Url(buf) {
  let bin = ""; const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function base64UrlToBuf(s) {
  let b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
async function encryptPgnId(text) {
  const key = await reviewIdKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text));
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0); combined.set(new Uint8Array(ciphertext), iv.length);
  return bufToBase64Url(combined.buffer);
}
async function decryptPgnId(id) {
  try {
    const key = await reviewIdKey();
    const bytes = new Uint8Array(base64UrlToBuf(id));
    if (bytes.length <= 12) return null;
    const iv = bytes.slice(0, 12), ciphertext = bytes.slice(12);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return new TextDecoder().decode(plain);
  } catch { return null; }
}
// (v0.3.4 기능) 사용자 요청 — 리뷰의 "대국 식별자". 소스별로 분기한다:
// · (v0.7.5 BUG-162) 수순이 있는 대국은 모두 아래 PGN 암호화 방식 — 예전엔 game.id가 있으면 그 ID를 그대로 썼는데, OpenChess 대국 ID(pvp-123·bot-45)는
//   되돌릴 방법이 없어 링크가 열리지 않았고, chess.com 숫자 ID도 서버 공유 캐시(로그인한 사람이 연 적 있는 대국)에 없으면 열리지 않았다.
//   이제 진영·선수·ID 등은 PGN 머리 태그로 함께 담는다(reviewMetaTags). 예전 숫자 ID 링크는 그대로 열린다.
// · FEN 분석(fenRoot는 있지만 그 위치에서 아직 한 수도 안 뒀음) — 그 FEN 코드 자체를 그대로 쓴다
//   (경로 세그먼트라 URL 인코딩은 하되, 디코딩하면 정확히 원래 FEN 문자열이다 — "그대로 쓰고").
// · 그 외(직접 둔 수순·PGN 붙여넣기·마스터 대국 리뷰, 또는 FEN에서 시작해 수를 더 둔 경우) — PGN으로
//   합쳐(FEN에서 시작했다면 [FEN]/[SetUp] 헤더까지 포함해 시작 위치까지 복원 가능하게) 암호화한다.
// 일부러 접두사(예: "cc-"/"fen-")를 붙이지 않는다 — 되돌릴 때(resolveReviewIdentifier) chess.com
// ID는 숫자로만 되어 있고, base64url 암호문은 '/'가 절대 나오지 않아(bufToBase64Url이 그 문자를
// 이미 걸러냄) FEN 특유의 "/"로 8칸씩 나뉘는 형태(looksLikeFen)와 구조적으로 겹치지 않는다.
export async function reviewGameIdentifier(game) {
  if (!game) return null;
  if (game.fenRoot && (!game.sans || !game.sans.length)) return encodeURIComponent(game.fenRoot);
  if (game.sans && game.sans.length) {
    try {
      const parsed = game.fenRoot ? parseFenFull(game.fenRoot) : null;
      const body = sansToPgnText(game.sans, parsed ? parsed.turn : undefined);
      const head = (parsed ? "[FEN \"" + game.fenRoot + "\"]\n[SetUp \"1\"]\n" : "") + reviewMetaTags(game);
      return await encryptPgnId(head ? head + "\n" + body : body);
    } catch { return null; }
  }
  // (v0.7.5) 수순이 없는 chess.com 대국 객체는 예전처럼 숫자 ID(서버 공유 캐시로 복원)
  if (game.id != null && /^\d+$/.test(String(game.id))) return String(game.id);
  return null;
}
// (v0.7.5 BUG-162) 리뷰 링크에 담는 대국 정보 — 화면 표시용만: 진영(보드 방향)·선수 이름·레이팅·결과·시간 규정·오프닝.
//  링크는 누구나 만들 수 있는 입력이므로 되돌릴 때(reviewMetaFromPgn) 값마다 모양을 다시 검사한다.
//  (보안 검토) 대국 ID·종료 시각은 담지도 복원하지도 않는다 — ID는 서버 공유 캐시(reviewed_games·game_analysis)의 키라 가짜 수순으로 남의 대국 캐시를
//  오염시킬 수 있고, 선수+종료 시각은 이 기기 리뷰 캐시 키(reviewGameKey)라 실제 대국의 저장된 리뷰를 덮어쓸 수 있다. 링크로 연 대국은 수순 기준 키(pgn:)만 쓴다.
const META_SAFE = (v, n = 60) => String(v == null ? "" : v).replace(/[\u0000-\u001F"\\\]\[]/g, "").slice(0, n);
function reviewMetaTags(game) {
  const tags = [];
  const w = game.white && game.white.username, b = game.black && game.black.username;
  if (w) tags.push(["White", META_SAFE(w, 40)]);
  if (b) tags.push(["Black", META_SAFE(b, 40)]);
  if (game.white && Number.isFinite(+game.white.rating) && game.white.rating) tags.push(["WhiteElo", String(Math.round(+game.white.rating))]);
  if (game.black && Number.isFinite(+game.black.rating) && game.black.rating) tags.push(["BlackElo", String(Math.round(+game.black.rating))]);
  if (game.color === "w" || game.color === "b") tags.push(["OCSide", game.color]);
  if (game.username) tags.push(["OCUser", META_SAFE(game.username, 40)]);
  if (game.result) tags.push(["OCResult", META_SAFE(game.result, 20)]);
  if (game.timeClass) tags.push(["OCTime", META_SAFE(game.timeClass, 12)]);
  if (game.opening) tags.push(["Opening", META_SAFE(game.opening, 80)]);
  return tags.map(([k, v]) => "[" + k + " \"" + v + "\"]").join("\n");
}
/** PGN 머리 태그 → 리뷰 대국 정보(모양이 맞는 값만). scripts/check-review-ui.mjs가 왕복을 검사한다. */
export function reviewMetaFromPgn(pgnText) {
  const tag = (k) => { const m = new RegExp("\\[" + k + "\\s+\"([^\"]*)\"\\]").exec(pgnText); return m ? m[1] : null; };
  const out = {};
  const w = tag("White"), b = tag("Black");
  if (w || b) { out.white = { username: META_SAFE(w || "?", 40) }; out.black = { username: META_SAFE(b || "?", 40) }; }
  const we = tag("WhiteElo"), be = tag("BlackElo");
  if (out.white && /^\d{1,4}$/.test(we || "")) out.white.rating = +we;
  if (out.black && /^\d{1,4}$/.test(be || "")) out.black.rating = +be;
  const side = tag("OCSide"); if (side === "w" || side === "b") out.color = side;
  const user = tag("OCUser"); if (user) out.username = META_SAFE(user, 40);
  const res = tag("OCResult"); if (res) out.result = META_SAFE(res, 20);
  const tc = tag("OCTime"); if (tc && /^[a-z]{1,12}$/.test(tc)) out.timeClass = tc;
  const op = tag("Opening"); if (op) out.opening = META_SAFE(op, 80);
  return out;
}
// 위 reviewGameIdentifier의 역변환 — 딥링크(openchess.kr/review/(식별자))로 들어왔을 때 그 식별자
// 하나만으로 다시 리뷰를 열 수 있는 만큼을 복원한다. chess.com 식별자는 여기서 대국 전체를 복원할
// 수 없다(chess.com 공개 API가 게임 ID 단건 조회를 지원하지 않음) — { kind: "chesscom", ccId }만
// 돌려주고, 실제 복원(로컬 캐시 → 서버 공유 캐시)은 호출부(App)가 맡는다.
export async function resolveReviewIdentifier(raw) {
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return { kind: "chesscom", ccId: raw };
  let decoded; try { decoded = decodeURIComponent(raw); } catch { decoded = raw; }
  if (looksLikeFen(decoded) && parseFenFull(decoded)) return { kind: "game", game: { sans: [], fenRoot: decoded } };
  const pgnText = await decryptPgnId(raw);
  if (!pgnText) return null;
  const fenMatch = /\[FEN\s+"([^"]+)"\]/.exec(pgnText);
  const sans = parsePgnSans(pgnText);
  if (!sans.length) return null;
  // fromLink: 링크에서 복원한 정보는 화면 표시용 — "내 대국" 판정(유산 만들기 등)에는 쓰지 않는다(링크는 누구나 만든다).
  return { kind: "game", game: { ...reviewMetaFromPgn(pgnText), sans, fenRoot: fenMatch ? fenMatch[1] : null, fromLink: true } };
}
// (v0.3.4 기능) chess.com 대국 리뷰 딥링크(/review/(숫자 ID))용 캐시 — supabase-setup.sql 21번
// 섹션 참고. puzzleShare/puzzleFetch와 같은 패턴: 리뷰를 여는 모든 유저가 최선을 다해(실패해도
// 무시) 업로드하고, 딥링크로 들어온 방문자는 여기서 조회한다.
export async function reviewedGameShare(ccId, game) {
  if (!SB_ON || !ccId) return;
  // (v0.7.0 보안 BUG-115) 공유 리뷰 캐시는 로그인한 사용자만, 서버(/api/review-put)가 기보가 합법인지 확인한 뒤에만 저장한다. 이미 올라온 기보는 덮어쓸 수 없다.
  await reviewPut("game", ccId, game);
}
// 리뷰 공유 저장 공통 호출 — 실패해도 조용히 무시(공유 캐시는 없어도 리뷰는 된다).
export async function reviewPut(kind, ccId, payload) {
  if (!SB_ON || !SB_TOKEN) return;
  try {
    await fetch(apiUrl("/api/review-put"), { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_TOKEN }, body: JSON.stringify({ kind, cc_id: Number(ccId), data: payload }) });
  } catch { /* 무시 */ }
}
export async function reviewedGameFetch(ccId) {
  if (!SB_ON || !ccId) return null;
  try { const rows = await sbSelect("reviewed_games?cc_id=eq." + ccId + "&select=data&limit=1"); return rows && rows[0] ? normalizeReviewGame(rows[0].data) : null; } catch { return null; }   // (v0.7.6, BUG-165) 서버는 수 목록을 moves에 저장한다 — 리뷰 화면이 읽는 sans로 맞춘다
}
// (v0.2.1 기능) 리뷰 페이지 전용 프로필 이미지 — 실제 아바타가 있으면 그대로, 없으면 파비콘(검은
// 나이트)과 그 색 반전판(흰 나이트, /favicon-white.png)을 진영별 기본값으로 쓴다.
export function ReviewAvatar({ src, side, size = 22 }) {
  const isFallback = !src;
  const fallbackSrc = side === "w" ? "/favicon-white.png" : "/favicon.png";
  return (
    <img src={src || fallbackSrc} alt="" style={{ width: size, height: size, borderRadius: Math.max(4, size * 0.22), objectFit: isFallback ? "contain" : "cover", padding: isFallback ? size * 0.14 : 0, boxSizing: "border-box", background: isFallback ? (side === "w" ? "#241509" : "#EFE4CC") : "#000", border: "1px solid rgba(255,255,255,.25)", flexShrink: 0 }} />
  );
}
// (v0.2.1 기능) 리뷰 보드에서 자유롭게 두다가 폰이 끝 랭크에 닿았을 때의 승격 기물 선택 오버레이 —
// 분석 탭 메인 보드의 프로모션 UI와 동일한 모양을 그대로 쓴다.
// (v0.5.1 버그 수정, 사용자 제보) 예전엔 기물 아이콘 색이 항상 흑(color="b")으로 고정돼 있어, 백이
// 승격할 때도 검은 기물 아이콘이 떴다 — 실제로 승격하는 진영 색을 promoPrompt.to의 랭크로 판단해
// (도착 칸이 랭크8=board row 0이면 백, 랭크1=row 7이면 흑 — 이 컴포넌트를 호출하는 모든 곳이 이미
// 이 규칙으로 승격을 감지해 promoPrompt를 만든다) 받아 오도록 color prop을 추가했다.
// (v0.5.1 UI, 사용자 요청) 버튼·아이콘·글자 크기를 한 단계씩 키웠다(52→68px, 아이콘 26→34).
// (v0.5.1 UI, 사용자 요청) "체스보드 정중앙에 표시" — 예전엔 이 컴포넌트를 담는 바깥 wrapper div가
// 보드 자체보다 넓은 영역(잡힌 기물 줄·엔진 평가 줄 등을 포함)까지 함께 감싸고 있어, position:
// absolute;inset:0으로는 그 wrapper 전체의 정중앙에 뜨지 실제 8x8 체스판의 정중앙에 뜨지 않았다.
// 호출부가 Board의 gridRef(그 8x8 그리드 DOM 엘리먼트 자체, position:relative)를 얻어 portalTo로
// 넘기면, 이 오버레이를 그 그리드 엘리먼트 안으로 포털(createPortal)해 그 엘리먼트의 inset:0(=보드
// 자체의 정중앙)에 정확히 뜨도록 한다. 아직 그리드 참조를 못 받았으면(예: 최초 렌더 극초반) 기존처럼
// 제자리에서 렌더해 안전하게 폴백한다.
export function ReviewPromoPrompt({ onPick, onCancel, color = "b", portalTo }) {
  const content = (
    <div style={{ position: "absolute", inset: 0, background: "rgba(20,12,6,.7)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, borderRadius: 4, zIndex: 30 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: T.ivoryHi }}>{t("승격할 기물 선택")}</div>
      <div className="flex gap-3">
        {["Q", "R", "B", "N"].map((t_) => (
          <button key={t_} onClick={() => onPick(t_)} className="press" style={{ width: 68, height: 68, borderRadius: 12, background: "linear-gradient(180deg,#FBF4E6,#E7D7BC)", border: "1px solid " + T.brass, boxShadow: "0 4px 0 #B59A6E", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2 }}>
            <PieceGlyph type={t_} color={color} size={34} />
            <span style={{ fontSize: 10, fontWeight: 800, color: T.brass }}>{t_ === "Q" ? t("퀸") : t_ === "R" ? t("룩") : t_ === "B" ? t("비숍") : t("나이트")}</span>
          </button>
        ))}
      </div>
      <button onClick={onCancel} className="press" style={{ fontSize: 12, color: T.ivory, background: "transparent", border: "1px solid #5A4630", borderRadius: 8, padding: "6px 16px", cursor: "pointer" }}>{t("취소")}</button>
    </div>
  );
  return portalTo ? createPortal(content, portalTo) : content;
}
// (v0.2.0 기능) /review 최상위 페이지 — game(끝난 한 판)을 받아 요약 화면과 수순별 코치 리뷰 화면을
// 오간다. 좁은 화면(모바일)은 세로 한 열, 넓은 화면(데스크톱)은 보드+사이드바 2단으로 배치해 각각
// chess.com 모바일 앱·데스크톱 웹의 레이아웃 구조를 따른다.
// (v0.2.4 → v0.3.8 사용자 요청) 게임 리뷰 전용 depth·moveTime 상한 — moveTime은 어디까지나 "상한"이라
// 대부분의(쉬운) 포지션은 그 전에 depth 20에서 먼저 끝나 이 상한을 건드리지 않는다. 실제로 이 상한에
// 걸리는 건 후보 수가 많은 복잡한 중반전 등 depth 20을 그 시간 안에 못 찍는 몇몇 어려운 포지션뿐이라,
// 이 상한을 올리면 정확히 그런 포지션들만 더 깊이 볼 수 있게 돼(쉬운 포지션은 영향 없음) 리뷰 정확도가
// 개선된다. 리뷰 전체 시간 예산(analyzeGame의 wallBudgetMs)이 이 값에 정비례해, 사용자 요청대로
// 1000→1500(약 1.5배)로 올렸다 — REVIEW_PER_POS_CAP_MULT/FLOOR_MULT도 이 값의 배수라 함께 비례해 늘어난다.
export const REVIEW_DEPTH = 20;
export const REVIEW_MOVETIME_MS = 1500;
// (v0.3.9 버그 수정) 리뷰 결과 재현성 — 이 상수·아래 캐시 함수들이 생기기 전엔 리뷰 페이지를 열
// 때마다(같은 대국이라도) `analyzeGame`을 처음부터 다시 돌렸다. 문제는 이 분석이 movetime(실제
// 벽시계 시간) 기준이라 재현성이 없다는 것 — 서버·기기 부하에 따라 매번 조금씩 다른 depth에서
// 멈추고, 그 결과 어떤 포지션에서는 최선수·평가치가 실행마다 달라질 수 있어(특히 후보 수끼리
// 평가가 팽팽한 포지션), 같은 대국인데도 열 때마다 정확도%가 미세하게 흔들리는 게 사용자에게
// 신뢰도 문제로 보였다("같은 게임인데 리뷰를 다시 열 때마다 정확도 차이가 난다"). 재분석 자체를
// 캐시하지 않는다는 예전 원칙(정확도 절대 타협 금지)은 "매번 다시 계산하면 더 정확해진다"는
// 전제 하에 세운 것이었는데, 실제로는 재실행이 더 정확해지는 게 아니라 그냥 무작위로 달라질
// 뿐이었다 — 그래서 원칙을 "한 번 완결된(resultDone) 분석 결과는 그대로 재사용해 항상 같은
// 값을 보여준다"로 바꾼다(정확도를 낮추는 지름길이 아니라, 이미 낸 최선의 결과를 보존하는
// 것뿐이다). 채점 로직(gradeOne)·정확도 공식(NEW_ACC_*) 자체를 고칠 때는 이미 캐시된 옛 결과가
// 새 코드로도 그대로 남아있으면 안 되므로, 그런 변경을 할 때마다 이 버전을 반드시 올려야 한다 —
// 버전이 다른 캐시는 무시하고 새로 분석한다.
export const REVIEW_RESULT_CACHE_VERSION = 1;
/* ============================================================ PLAY — 봇 대국 (v0.4.2 기능) ============================================================ */
// 사용자 요청 — 학습 탭 보드 밑 PLAY 버튼으로 지금 입력된 포지션부터 레이팅별 봇과 직접 대국할 수 있는
// 전용 페이지(/play). 레이팅별 봇은 Stockfish 자체의 UCI_LimitStrength(최저 Elo가 1300대 안팎으로
// 높아 그 아래 레이팅은 표현할 수 없다)에 기대는 대신, MultiPV 후보 수 목록을 온도(temperature) 기반
// 가중 무작위로 골라 직접 구현한다 — 레이팅이 높을수록 온도가 낮아져(변별력 커짐) 항상 최선의 수에
// 가깝게 두고, 낮을수록 약간 나쁜 후보 수(엔진이 찾은 2~5순위 수)도 자주 섞여 나온다. UCI의 score(cp)는
// 항상 "지금 둘 차례" 쪽 관점이라 후보 수끼리 값을 그대로 비교할 수 있다.
// (신규 기능) 사용자 요청 — 봇/실시간 대국 모두 타임 컨트롤을 고를 수 있게. key는 pvp_queue/
// pvp_games.time_control과 그대로 맞춘 "초기시간(초)-증가시간(초)" 형식(예: "600-0" = 10|0) — 같은
// 문자열끼리만 대기열에서 짝짓는다. initialSec이 null이면 무제한(클럭 없음).
// (v0.4.3 UI 개편) 사용자 요청 — chess.com처럼 불렛/블리츠/래피드/스탠다드 4개 카테고리로 묶어 3개씩
// 나열한 그리드로 바꾼다(각 항목의 cat이 그 그룹 헤더).
// 시간 제어 구분(cat)은 값 비교에 쓰이는 한국어 고정 문자열 — 화면에 보일 때만 이 함수로 번역한다.
export function tcCatLabel(cat) { return cat === "불렛" ? t("불릿") : cat === "블리츠" ? t("블리츠") : cat === "래피드" ? t("래피드") : cat === "스탠다드" ? t("스탠다드") : cat; }
export const TIME_CONTROLS = [
  { key: "60-0", label: t("1분"), cat: "불렛", initialSec: 60, incSec: 0 },
  { key: "120-0", label: t("2분"), cat: "불렛", initialSec: 120, incSec: 0 },
  { key: "120-1", label: t("2분+1초"), cat: "불렛", initialSec: 120, incSec: 1 },
  { key: "180-0", label: t("3분"), cat: "블리츠", initialSec: 180, incSec: 0 },
  { key: "300-0", label: t("5분"), cat: "블리츠", initialSec: 300, incSec: 0 },
  { key: "300-2", label: t("5분+2초"), cat: "블리츠", initialSec: 300, incSec: 2 },
  { key: "600-0", label: t("10분"), cat: "래피드", initialSec: 600, incSec: 0 },
  { key: "900-0", label: t("15분"), cat: "래피드", initialSec: 900, incSec: 0 },
  { key: "900-10", label: t("15분+10초"), cat: "래피드", initialSec: 900, incSec: 10 },
  { key: "1800-0", label: t("30분"), cat: "스탠다드", initialSec: 1800, incSec: 0 },
  { key: "3600-0", label: t("1시간"), cat: "스탠다드", initialSec: 3600, incSec: 0 },
  { key: "3600-30", label: t("1시간+30초"), cat: "스탠다드", initialSec: 3600, incSec: 30 },
];
export const DEFAULT_TIME_CONTROL = TIME_CONTROLS[6]; // 10분(래피드)
// (v0.4.8, v0.5.0 예정인 보드 위 오리지널 미니게임 PvP 대비 선행 정리) pvp_queue/pvp_games/pvp_invites의
// game_type 컬럼과 짝을 맞추는 상수 — PlayPage는 지금 체스 대국만 만들고 이어받으므로 항상 이 값을
// 쓴다. 나중에 미니게임 전용 플레이 화면이 생기면 그쪽은 자신의 game_type을 쓰게 될 것.
export const PVP_GAME_TYPE = "chess";
// (v0.4.3 기능, 사용자 요청) 채팅 /play 명령어(예: "/play 3", "/play 15+10")로 만들어진
// pvp_games.time_control이 위 TIME_CONTROLS 프리셋에 없는 값이어도(예: "/play 7"처럼 프리셋에 없는
// 분), PlayPage가 올바른 라벨·클럭으로 대국을 이어받을 수 있도록 "초-증가초" 키 문자열을 항상
// 타임 컨트롤 객체로 되돌리는 공용 파서. 프리셋과 정확히 일치하면 그 프리셋을(라벨·카테고리가 있어
// UI에 예쁘게 보이도록), 아니면 키 자체에서 계산한 임시 객체를 만들어 준다.
export function timeControlFromKey(key) {
  const preset = TIME_CONTROLS.find((t) => t.key === key);
  if (preset) return preset;
  const m = /^(\d+)-(\d+)$/.exec(key || "");
  if (!m) return DEFAULT_TIME_CONTROL;
  const initialSec = parseInt(m[1], 10), incSec = parseInt(m[2], 10);
  const min = Math.round(initialSec / 60);
  return { key, label: t("{0}분{1}", (min), incSec ? t("+{0}초", incSec) : ""), cat: "", initialSec, incSec };
}
export function fmtClock(ms) {
  if (ms == null) return "";
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60), s = total % 60;
  return m + ":" + String(s).padStart(2, "0");
}
// (v0.5.5) 미니게임 설정(설정 탭) — App 루트가 채워 넣고, 미니게임 화면(포털 안에서도)이 읽는다.
export const MinigamePrefsContext = createContext({ dangerOn: false });
export const COORD_OK_BG = "rgba(46,160,67,.78)", COORD_NG_BG = "rgba(200,60,50,.76)";
export const COORD_GRID_CSS = "@keyframes ccAimSq{0%{opacity:0}20%{opacity:1}100%{opacity:1}}"
  + "@keyframes ccAim{0%{opacity:0;transform:scale(.3) rotate(-70deg)}60%{opacity:1;transform:scale(1.15) rotate(0)}100%{opacity:1;transform:scale(1)}}"
  + "@keyframes ccResult{0%{opacity:0;transform:scale(.55)}60%{opacity:1;transform:scale(1.12)}100%{opacity:1;transform:scale(1)}}"
  + "@keyframes ccFade{0%{opacity:1}100%{opacity:0}}";
// (v0.5.7, 사용자 요청) 보드 아래 색 범례(CoordClickLegend)는 없앴다 — 칸 색·상대 프로필 사진만으로 충분히 구분된다.
// 두 보드(내 보드/상대 보드) 위에 붙는 작은 이름표.
// (v0.5.1 UI, 사용자 요청) 미니게임 화면이 전체화면 어두운 배경으로 바뀌면서 밝은 잉크색(T.inkSoft)
// 대신 옅은 아이보리로 바꿨다 — flexShrink:0도 함께 줘 두 보드가 flex:1로 남은 공간을 나눠 가질 때
// 이 라벨 자신의 높이가 줄어들지 않게 한다.
function MinigameBoardLabel({ text }) {
  return <div style={{ textAlign: "center", fontSize: 11, fontWeight: 800, color: "rgba(90,58,34,.70)", marginBottom: 6, flexShrink: 0 }}>{text}</div>;
}
// ============================================================ 미니게임 전적·레이팅·랭킹(v0.5.4) ============================================================
// (v0.5.4 기능, 사용자 요청: "미니게임을 더 발전시키고 싶어" → 전적·레이팅·랭킹) 실시간 대전 결과는 서버
// 트리거(_minigame_on_game_end)가 minigame_stats에 쌓고, 혼자 플레이하기 기록은 minigame_submit_best로
// 올린다. 랜덤 매칭만 레이팅 대전이고 친구 도전·재대결은 전적만 남는다(pvp_games.rated). 레이팅 랭킹은
// 레이팅 대전 MINIGAME_PLACEMENT판 이상부터 오른다 — 서버 minigame_leaderboard의 조건과 같아야 한다.
export const MINIGAME_PLACEMENT = 3;
export function minigameBestFromServer(game, score, detail) {
  if (score == null) return null;
  if (game === "knight") {
    if (detail && detail.reached) return { reached: detail.reached, ms: detail.ms || 0 };
    const reached = Math.ceil(score / 1e6);
    return { reached, ms: reached * 1e6 - score };
  }
  return Number(score);
}
export function minigameBestLabel(game, v) {
  if (v == null) return null;
  if (game === "knight") return t("{0}회 도달, {1}초", (v.reached), ((v.ms || 0) / 1000).toFixed(1));
  if (game === "coord") return t("{0}점", (v)); // (v0.5.7) 맞힌 개수 × 난이도 배율
  if (game === "rush") return "★" + v;
  if (game === "attack") return t("{0}회 메이트", (v));
  if (game === "deckmate") return t("{0}점", (v));   // (v0.8.6) 데크메이트 메이트 러시 점수
  return String(v);
}
export async function fetchMinigameStats(uid) {
  if (!SB_ON || !uid) return {};
  // (v0.7.0 BUG-123) 혼자 플레이 기록(best_*)은 본인만 볼 수 있다 — 표에서는 읽히지 않으므로 공개 컬럼만 읽고, 내 것이면 minigame_my_best RPC로 합친다.
  const rows = await sbSelect("minigame_stats?uid=eq." + uid + "&select=game,rating,peak_rating,rated_games,games,wins,losses,draws,streak,best_streak");
  const out = {};
  (rows || []).forEach((r) => { out[r.game] = r; });
  if (SB_TOKEN) {
    try {
      const mine = await sbRpc("minigame_my_best");
      (Array.isArray(mine) ? mine : []).forEach((b) => {
        if (b.uid !== uid) return;
        out[b.game] = { ...(out[b.game] || { game: b.game, rating: 1200, peak_rating: 1200, rated_games: 0, games: 0, wins: 0, losses: 0, draws: 0, streak: 0, best_streak: 0 }), best_score: b.best_score, best_detail: b.best_detail };
      });
    } catch { /* 개인 기록을 못 읽어도 나머지는 보인다 */ }
  }
  return out;
}
// (v0.6.2) 레이팅 칩 — 미니게임 허브 버튼 이름 옆에 붙던 금색 알약을 공용으로 뺐다. 일반 대국 타임 컨트롤 선택·/user 성취도 카드가 똑같이 쓴다.
// 배치(MINIGAME_PLACEMENT판)를 마친 레이팅만 보여준다 — 호출부가 placed를 판단해 넘긴다.
export const MG_RATING_GOLD = "#A97A2C";
export function MgRatingChip({ children, style }) {
  return <span style={{ fontSize: "clamp(9px, 2.2cqw, 14px)", fontWeight: 800, padding: "0.2em 0.6em", borderRadius: 999, background: "rgba(196,154,80,.18)", color: MG_RATING_GOLD, letterSpacing: 0, fontVariantNumeric: "tabular-nums", ...style }}>{children}</span>;
}
export function isPlacedStat(row) { return !!(row && row.rated_games >= MINIGAME_PLACEMENT); }
export function minigameRecordText(r) { return r ? t("{0}승 {1}패{2}", (r.wins), r.losses, r.draws ? t(" {0}무", r.draws) : "") : t("0승 0패"); }
export function MgOppBadge({ opp, size = 16, inline }) {
  if (!opp) return null;
  const base = { width: size, height: size, borderRadius: "50%", border: "1.5px solid #fff", boxShadow: "0 1px 3px rgba(0,0,0,.45)", overflow: "hidden", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" };
  const pos = inline ? {} : { position: "absolute", top: 2, right: 2, zIndex: 5 };
  if (opp.bot) return <span aria-label={t("봇")} style={{ ...base, ...pos, background: "#3A2516", color: T.brassHi }}><Cpu size={Math.round(size * 0.62)} /></span>;
  if (opp.photo) return <img src={opp.photo} alt="" draggable={false} style={{ ...base, ...pos, objectFit: "cover", background: "#EDE1C6" }} />;
  return <span aria-label={opp.name || t("상대")} style={{ ...base, ...pos, background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", fontSize: Math.round(size * 0.55), fontWeight: 900, lineHeight: 1 }}>{((opp.name || "?")[0] || "?").toUpperCase()}</span>;
}
/* ============================================================ 도감 탭 ============================================================ */
export function WinBar({ wdl, height = 8 }) {
  if (!wdl) return null;
  const tot = wdl.w + wdl.d + wdl.b; if (!tot) return null;
  const w = Math.round(100 * wdl.w / tot), d = Math.round(100 * wdl.d / tot), b = 100 - w - d;
  return (
    <div>
      <div className="oc-grow" style={{ display: "flex", height, borderRadius: 4, overflow: "hidden", border: "1px solid rgba(0,0,0,.25)" }}>
        <div style={{ width: w + "%", background: T.ivoryHi }} />
        <div style={{ width: d + "%", background: "#9C8A6A" }} />
        <div style={{ width: b + "%", background: "#241509" }} />
      </div>
      <div className="flex justify-between" style={{ fontSize: 9.5, color: T.inkSoft, marginTop: 2, fontFamily: SITE_FONT }}><span>{tx("백 {0}", w)}%</span><span>{tx("무 {0}", d)}%</span><span>{tx("흑 {0}", b)}%</span></div>
    </div>
  );
}
// (2차 개편) 클릭으로 한 단계씩 펼치던 방식을 버리고, 모든 갈래를 최소 3수까지는 무조건, 그 이후는
// 채택률이 20% 이상으로 유지되는 한 계속 자동으로 탐색해 미리 다 펼쳐진 거대한 트리를 만든다.
// Lichess 오프닝 탐색기는 위치 하나당 호출 1번으로 그 자리의 모든 후보 수와 채택률을 함께 주므로,
// 그 결과를 큐에 넣어 동시 5개까지 재귀적으로 펼쳐나간다(안전장치로 최대 노드 수를 제한).
// (기능) priorityRef: { selectedKey } — OpeningSchematic이 채워 넣는 참조(v0.5.6부터 distanceOf는 쓰지 않는다).
// 고정(선택)된 오프닝의 바리에이션(그 노드 자신 및 그 아래로 이어지는 수)을 최우선으로 펼치고,
// 나머지 갈래는 지금 보고 있는 화면(뷰포트 중심)에서 먼 노드부터 먼저 펼친다 — 화면 가까이, 눈에
// 잘 띄는 곳에서 새 블록이 튀어나오면 산만하니 그런 노드는 가장 나중으로 미루고, 어차피 안 보이는
// 먼 갈래부터 조용히 채워 넣는다.
// (기능) OpeningSchematic의 나침반 트리가 "이 부모의 자식으로 결국 나타날 수 있는 후보"를 부모
// 자신의 fetch가 끝나는 즉시(자식 각각의 fetch를 기다리지 않고) 판정할 수 있도록, 아래 큐잉 조건과
// 정확히 같은 상수를 모듈 스코프로 꺼내 공유한다 — MIN_DEPTH/ADOPT_CUTOFF 값이 서로 갈라지면 트리에
// 표시되는 자식 집합과 실제로 데이터가 채워지는 자식 집합이 어긋난다.
const DEX_MIN_DEPTH = 5, DEX_ADOPT_CUTOFF = 10;
// (버그 수정) MIN_DEPTH 안에서는 채택률과 무관하게 "그 위치의 후보 수 전부"를 보여주는데, 시실리안
// 2...c5처럼 리체스 탐색기가 후보를 20~40개씩 돌려주는 자리는 한 부모 밑에 형제가 수십 개가 되어,
// 이미 확정된 이웃 사이의 좁은 틈(자세한 이유는 OpeningSchematic의 posCacheRef 주석 참고)에 억지로
// 다 끼워 넣다 보니 블록 몇 개가 몇 px 안에 겹쳐 보이는 심각한 무질서가 생겼다(모바일에서 특히
// 눈에 띔). 한 부모의 형제 수를 이 상수로 못박아, 이론 수(book)는 전부 포함하고 나머지는 채택률
// 상위 순으로만 채운다 — 실제 렌더링되는 형제 수를 늘 감당 가능한 범위로 유지한다.
const DEX_MAX_CHILDREN = 8;
// (버그 수정) 위 상한(8)도 MIN_DEPTH 구간(채택률과 무관하게 전부 후보인 자리)에서는 여전히 매
// 깊이마다 최대치를 다 채울 수 있어, 그런 자리가 3~4단 연속되면(얕은 깊이일수록 흔함) 8^3~8^4 규모로
// 부풀어 물려받은 자리 여유를 압도해 버렸다. 채택률로 이미 추려진(깊이 5 이후) 자리는 실제로 이
// 상한까지 차는 경우가 드물어 그대로 두고, MIN_DEPTH 안(추려지지 않은) 자리만 상한을 더 낮게 잡아
// 복합 증가의 밑수 자체를 줄인다.
const DEX_MAX_CHILDREN_SHALLOW = 4;
function dexCapFor(depth) { return depth < DEX_MIN_DEPTH ? DEX_MAX_CHILDREN_SHALLOW : DEX_MAX_CHILDREN; }
// (2차 개편) 채택률이 높은 수일수록 형제 수들 사이에서 중앙에 오도록 재배치 — 실제 나무처럼 인기
// 있는 핵심 라인이 줄기(중심)를 이루고, 인기 없는 라인이 양옆으로 곁가지처럼 갈라지게 하기 위함.
function centerOrderByAdopt(kids) {
  const sorted = kids.slice().sort((a, b) => (b.adopt || 0) - (a.adopt || 0));
  const left = [], right = [];
  sorted.forEach((k, i) => { if (i === 0) return; (i % 2 === 1 ? right : left).push(k); });
  left.reverse();
  return sorted.length ? [...left, sorted[0], ...right] : [];
}
// (v0.5.6) 도감 오프닝 트리의 구조 → 좌표 계산(OpeningSchematic 주석 참고). 결과를 모듈에 캐시해, 도감 탭을 닫았다 다시 열어도(컴포넌트가
// 새로 마운트돼도) 다시 계산하지 않고, App이 앱 시작 직후 쉬는 틈에 미리 한 번 계산해 둔다(warmDexLayout) — 탭을 처음 열 때도 곧바로 뜬다.
let DEX_LAYOUT_CACHE = null, DEX_CENTER_FROZEN = null;
export function computeDexLayout(treeData, contentVer) {
  const boxW = SCHEMATIC_BOX_W, boxH = SCHEMATIC_BOX_H;
  // (v0.5.6 버그 수정 BUG-015) 트리 구조는 늦게 도착하는 treeData(앱 시작 때 한 번 채워짐 — 서버의 개발자 콘텐츠가 오기 전일 수 있다)에
  // 기대지 않고, 스냅샷 + 지금의 개발자 추가 수로 바로 만든다. treeData는 채택률·이름 같은 부가 데이터에만 쓴다.
  const mergedMovesOf = (key) => { const node = SNAP.tree[key]; return mergeDevAdds(key, node && node.moves ? node.moves : (treeData.get(key) || [])); };
  // 구조(이론 수만) — 깊이 우선으로 만들며 키를 서명에 모은다.
  const sigParts = [];
  const build = (san, path, depth, dir) => {
    const key = path.join(" ");
    const node = { san, path, key, depth, dir, children: [], label: null, ownName: null };
    sigParts.push(key);
    const rawMoves = mergedMovesOf(key);
    if (rawMoves && rawMoves.length) {
      let filtered = rawMoves.filter((m) => isBookMoveAt(key, m.san));
      // 루트(첫 수) 단계는 대표 두 수(e4/d4)만 — 각각 위쪽/아래쪽 절반 팔이 된다.
      if (path.length === 0) filtered = ROOT_ORDER.map((s) => filtered.find((m) => stripSuffix(m.san) === s)).filter(Boolean);
      else {
        // 스냅샷 순서(채택률 순)로 순위를 매겨, 가장 흔한 수가 가운데·나머지가 좌우로 번갈아 오게 한다.
        filtered = centerOrderByAdopt(filtered.map((m, i) => ({ ...m, adopt: filtered.length - i })));
        // 이론 수는 전부 남기고, 나머지는 상한(dexCapFor)까지만(지금은 이론 수만 보여 사실상 전부 남는다).
        const cap = dexCapFor(depth);
        if (filtered.length > cap) { let room = cap; filtered = filtered.filter((m) => isBookMoveAt(key, m.san) || room-- > 0); }
      }
      for (const m of filtered) {
        const childDir = path.length === 0 ? DIR_OF_ROOT[stripSuffix(m.san)] : dir;
        node.children.push(build(m.san, [...path, m.san], depth + 1, childDir));
      }
    }
    return node;
  };
  const root = build(null, [], 0, null);
  const sig = contentVer + "#" + sigParts.join("|");
  if (DEX_LAYOUT_CACHE && DEX_LAYOUT_CACHE.sig === sig) return DEX_LAYOUT_CACHE.layout;
  // 라벨 이름 — 이 수 자신의 이름(개발자 수정 → 스냅샷 → openingNameOf)이 없으면 부모 이름을 이어받고, 부모와 달라지는 곳에만 라벨.
  // 칭호 탭 13개 대표 오프닝(TITLE_OPENINGS)에 처음 들어서는 노드는 그 대표 이름(fam.label)을 라벨로 쓴다.
  const nodes = [];
  const walk = (n, parentEff, groupKey) => {
    if (n.depth >= 1) {
      const parentKey = n.path.slice(0, -1).join(" ");
      const snapMv = SNAP.tree[parentKey] && SNAP.tree[parentKey].moves ? SNAP.tree[parentKey].moves.find((x) => x.san === n.san) : null;
      const own = nameOverride(parentKey, n.san) ?? (snapMv && snapMv.name) ?? openingNameOf(n.path) ?? null;
      const eff = own || parentEff;
      let gk = groupKey;
      if (!groupKey && own) { const fam = TITLE_OPENINGS.find((f) => f.rx.test(own)); if (fam) { gk = n.key; n.label = fam.label; } }
      if (!n.label && eff && eff !== parentEff) n.label = eff;
      nodes.push(n);
      for (const c of n.children) walk(c, eff, gk);
    } else for (const c of n.children) walk(c, null, null);
  };
  walk(root, null, null);
  const arms = {};
  for (const c of root.children) arms[c.dir] = c;
  // 위 라벨 한 줄 + 블록 + 아래 전적 칩 자리를 한 덩어리로 배치한다(라벨 줄·칩이 이웃 블록과 겹치지 않게). 배치가 준 y는 덩어리 위 끝이라 라벨 줄만큼 내려 블록 위 끝으로 바꾼다.
  const res = layoutDexTree(arms, { boxW, boxH: boxH + DEX_LAYOUT.CHIP_BELOW + DEX_LAYOUT.LABEL_ROOM, safeGap: 70 / SCHEMATIC_ZOOM_LABEL_BASE, earlySafeGap: 120 / SCHEMATIC_ZOOM_LABEL_BASE, jitterMax: 100 / SCHEMATIC_ZOOM_LABEL_BASE, maxRadialStep: (70 / SCHEMATIC_ZOOM_LABEL_BASE) * 80 });
  for (const it of nodes) it.y += DEX_LAYOUT.LABEL_ROOM;
  let minX = 0, maxX = 0, minY = 0, maxY = 0;
  for (const it of nodes) { if (it.x < minX) minX = it.x; if (it.x > maxX) maxX = it.x; if (it.y < minY) minY = it.y; if (it.y > maxY) maxY = it.y; }
  const PAD = 200;
  // 트리를 얹는 원점은 처음 한 번만 정한다(개발자 편집으로 구조가 바뀌어도 카메라가 통째로 미끄러지지 않게).
  if (!DEX_CENTER_FROZEN) DEX_CENTER_FROZEN = { x: -minX + PAD, y: -minY + PAD };
  const centerX = DEX_CENTER_FROZEN.x, centerY = DEX_CENTER_FROZEN.y;
  for (const it of nodes) { it.x += centerX; it.y += centerY; }
  // 연결선 모양(회로 배선형, dexEdgeGeometry)도 구조와 함께 한 번만 계산해 둔다.
  for (const it of nodes) if (it.depth >= 2 && it.parent) { const g = dexEdgeGeometry(it.parent, it, centerX, centerY, boxW, boxH); it.edgeD = g.d; it.edgePts = g.pts; }
  const labels = placeDexLabels(nodes.filter((n) => n.label).map((n) => ({ key: n.key, name: n.label, x: n.x, y: n.y, center: n.depth === 1 })), nodes, { boxW, boxH });
  const out = {
    nodes, labels, centerX, centerY, overlaps: res.overlaps,
    width: maxX - minX + boxW + PAD * 2, height: maxY - minY + boxH + PAD * 2,
    bounds: { minX: minX + centerX, maxX: maxX + centerX, minY: minY + centerY, maxY: maxY + centerY },
  };
  DEX_LAYOUT_CACHE = { sig, layout: out };
  return out;
}
/* ============================================================ 퍼즐 탭 ============================================================ */
// 기물 이름은 문장 중간에 끼워 쓰므로(영어·스페인어는 소문자 "queen"·"dama") lcLatin으로 소문자화한다. 단독 라벨(승격 선택 등)은 t("퀸")을 직접 쓴다.
export const PIECE_KOR = { K: lcLatin(t("킹")), Q: lcLatin(t("퀸")), R: lcLatin(t("룩")), B: lcLatin(t("비숍")), N: lcLatin(t("나이트")), P: lcLatin(t("폰")) };
// (v0.1.0) 퍼즐 테마 다중 태그 — 실수/부정확한 수를 응징·전환하는 수가 그 자체로 탁월한(희생) 수이면,
// "실수 응징하기(또는 우위 점하기) 위치에서 생성한 퍼즐"과 "그 탁월한 수 위치에서 생성한 퍼즐"이
// setupSans+mistakeSan(실제 체스 포지션)이 완전히 같은데도 서로 다른 id(테마 접두어로 구분)로 갈려
// 저장·집계(풀이수·좋아요·공유·리포스트)가 쪼개지던 문제가 있었음 — 이제 puzzle.id는 테마와 무관하게
// 포지션+수 하나로만 정해지고(useFocusAnalysis 참고), 같은 포지션에 여러 테마가 동시에 해당하면
// 퍼즐 하나에 themes 배열로 전부 태그를 얹는다. 구버전 데이터(단일 theme 문자열)도 안전하게 읽도록
// themesOf가 두 형태를 모두 흡수한다.
// (v0.7.7) 퍼즐 테마 목록·이름을 한 곳에 — 필터 칩·만들기 화면·소셜 피드가 같은 목록을 쓴다(테마를 더하면 여기만 고친다).
// 순서가 곧 표시 우선순위(더 구체적인 테마가 먼저). (v0.8.3, 사용자 요청) 기물 희생하기·게임 끝내기 두 가지만 남겼다.
export const PUZZLE_THEME_KEYS = ["checkmate", "sacrifice"];
export function puzzleThemeLabel(k) { return k === "checkmate" ? t("게임 끝내기") : k === "sacrifice" ? t("기물 희생하기") : k; }
// 없앤 테마(옛 데이터의 advantage·punish)는 읽을 때 걸러 낸다 — 남는 테마가 없으면 빈 배열(그런 퍼즐은 목록에 내지 않는다, isSupportedPuzzle).
export function themesOf(p) {
  const raw = Array.isArray(p.themes) && p.themes.length ? p.themes : p.theme ? [p.theme] : [];
  return raw.filter((x) => PUZZLE_THEME_KEYS.includes(x));
}
export function isSupportedPuzzle(p) { return !!p && themesOf(p).length > 0; }
export function sortedThemesOf(p) { const set = new Set(themesOf(p)); return PUZZLE_THEME_KEYS.filter((t) => set.has(t)); }
export function primaryTheme(p) { return sortedThemesOf(p)[0] || "sacrifice"; }
// (사용자 요청) 퍼즐 테마별 카드 색감 — 예전엔 이 색과 함께 테마마다 다른 SVG "수 아이콘 기호"
// (기물 희생하기="!!", 우위 점하기="?!", 실수 응징하기="?"·"??")를 카드 배경 장식으로도 그렸는데,
// 그 장식(PuzzleThemePattern 등)을 완전히 없앴다 — 이제 이 색은 카드 상단 얇은 띠에만 쓰인다.
const PUZZLE_THEME_STYLE = {
  sacrifice: { accent: T.brilliant },
  checkmate: { accent: T.only },   // (v0.7.7) 게임 끝내기
};
// (v0.1.1) 태그 2개짜리 퍼즐(예: 실수 응징하기 + 기물 희생하기)의 색을 "반씩 섞어" 표현하기 위한
// 헬퍼. 두 색의 RGB 평균(#no 텍스트처럼 단일 색이 필요한 자리)과, 절반씩 하드 스플릿한 그라데이션
// 문자열(테두리 띠처럼 배경으로 쓰는 자리) 둘 다 필요해 함께 둔다.
function blendHex(a, b) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const mix = (shift) => Math.round((((pa >> shift) & 255) + ((pb >> shift) & 255)) / 2);
  return "#" + [16, 8, 0].map((s) => mix(s).toString(16).padStart(2, "0")).join("");
}
function themeAccentsOf(themes) { const ks = (themes || []).filter((x) => PUZZLE_THEME_STYLE[x]); return (ks.length ? ks : ["sacrifice"]).slice(0, 2).map((x) => PUZZLE_THEME_STYLE[x].accent); }
export function themeAccentColor(themes) { const c = themeAccentsOf(themes); return c.length > 1 ? blendHex(c[0], c[1]) : c[0]; }
export function themeAccentBg(themes) { const c = themeAccentsOf(themes); return c.length > 1 ? "linear-gradient(90deg, " + c[0] + " 50%, " + c[1] + " 50%)" : c[0]; }
// (UI4) 퍼즐 이름 규칙: 직전 수들 중 '가장 마지막으로 이름이 있는 수'의 오프닝 이름을 기준으로 짓는다.
function lastNamedOpening(sans) {
  let nm = null;
  for (let i = 1; i <= sans.length; i++) { const n = effectiveOpeningNameAt(sans.slice(0, i)); if (n) nm = n; }
  return nm;
}
// (버그 수정) 퍼즐 카드 위쪽 금색 라벨은 lastNamedOpening(가장 구체적인, 세부 갈래까지 포함한
// 이름)이 아니라 '가장 처음 나온' 오프닝 이름(최상위 갈래)만 보여준다 — 그래서 찾는 순서를
// 그대로 두되 처음 이름을 만나는 즉시 반환한다(덮어쓰지 않음).
export function firstNamedOpening(sans) {
  for (let i = 1; i <= sans.length; i++) { const n = effectiveOpeningNameAt(sans.slice(0, i)); if (n) return n; }
  return null;
}
// (버그 수정) 테마마다 다른 한국어 문구("~에서 탁월한 수 찾기" 등)를 붙였더니 이름이 길어져
// 퍼즐 카드(최소폭 148px)에서 잘려 보였다 — 테마와 무관하게 항상 "<오프닝 이름>, <수 이름>"
// 형식(예: "Italian Game, 4.Ng5")으로 통일해 훨씬 짧고 일관되게 만든다. 테마 구분은 이름이
// 아니라 카드 위쪽 띠 색·테마 라벨(themeLabelsOf)로 이미 충분히 되고 있다.
export function puzzleName(theme, setupSans, mistakeSan) {
  const base = lastNamedOpening(setupSans) || t("오프닝");
  return base + ", " + moveNumber(setupSans.length) + stripSuffix(mistakeSan || "");
}
// (버그 수정, 사용자 제보) 퍼즐 이름(p.name)은 생성 시점에 puzzleName()이 계산한 문자열을 그대로
// 저장해 둔 스냅샷이라, 이후 오프닝 이름을 수정해도 이미 만들어진 퍼즐들의 이름엔 반영되지 않고
// 예전 이름이 그대로 남아 있었다. setupSans/mistakeSan이 남아 있는 한(자동 생성 퍼즐은 테마와
// 무관하게 항상 둘 다 저장됨) 저장된 이름 대신 매번 현재 오프닝 이름 기준으로 즉석에서 다시 계산해
// 보여준다 — 오프닝 이름을 고치면 과거에 만든 퍼즐들의 이름도 화면에는 자동으로 갱신되어 보인다
// (마이그레이션 불필요). setupSans가 없는 예외(옛 데이터 등)만 저장된 이름으로 대체한다.
export function livePuzzleName(p) {
  if (p && p.setupSans && p.mistakeSan) return puzzleName(null, p.setupSans, p.mistakeSan);
  return p ? p.name : null;
}
// (신규 기능) 사용자 요청 — 퍼즐이 실제로 시작하는 포지션(오프닝 트리 이름과 무관하게, 그 국면 자체의
// 기물 배치)을 오프닝/미들게임/엔드게임 3단계로 분류한다. fen이 있으면(모든 퍼즐이 이제 시작 위치를
// FEN으로도 갖는다, v0.4.1 item5) 그 자리에서 fenRoot로 재생하고, 없는 옛 데이터는 setupSans부터
// 표준 시작 위치를 재생한다 — PuzzleSolver의 fenRoot/setup 계산과 같은 방식.
function puzzleStartBoard(p) {
  const fenRoot = p && p.fen ? parseFenFull(p.fen) : null;
  const sans = fenRoot ? (p.mistakeSan ? [p.mistakeSan] : []) : [...((p && p.setupSans) || []), p && p.mistakeSan].filter(Boolean);
  return boardOfRoot(fenRoot, sans);
}
// (버그 수정, 사용자 제보) 시작 위치와 무관하게 이미 반수 80(흑 40수째)까지 진행된 실전 퍼즐이
// 미들게임으로, 남은 기물이 양쪽 킹 포함 7개뿐인 FEN 퍼즐도 미들게임으로 표시되는 문제 — 이 함수가
// puzzleStartBoard와 똑같은 방식(fenRoot면 mistakeSan 하나만, 아니면 setupSans+mistakeSan 전체)으로
// 이 포지션에 도달하기까지의 반수(ply)를 구해 gamePhaseOf에 함께 넘긴다. FEN 퍼즐은 보드 편집기가
// 풀무브 번호를 실제로 채워 넣지 않는 경우가 많아(항상 "1") 대개 0으로 계산되며, 그런 경우는 그냥
// 국면 자체(기물 배치)만으로 판정된다 — 실전 퍼즐만 이 보정의 실질적인 영향을 받는다.
function puzzleStartPly(p) {
  if (p && p.fen) {
    const parts = String(p.fen).trim().split(/\s+/);
    const fullmove = parseInt(parts[5], 10);
    const basePly = Number.isFinite(fullmove) && fullmove > 0 ? (fullmove - 1) * 2 + (parts[1] === "b" ? 1 : 0) : 0;
    return basePly + (p.mistakeSan ? 1 : 0);
  }
  return [...((p && p.setupSans) || []), p && p.mistakeSan].filter(Boolean).length;
}
// (버그 수정, 사용자 제보) "완전히 같은 포지션인데 서로 다른 번호의 퍼즐이 생성된다" — 지금까지의
// 중복 판정(checkPcDuplicate)은 p.id(FEN 퍼즐은 사용자가 입력한 FEN 원문 그대로, PGN 퍼즐은
// 수순 SAN 문자열 그대로)가 글자 그대로 같아야만 중복으로 봤다. 그런데 같은 포지션이라도
// (1) FEN 원문이 하프무브 시계·풀무브 번호·공백처럼 실제 국면과 무관한 부분만 다르거나,
// (2) 서로 다른 대국이 수순 전위(transposition)로 완전히 같은 국면에 도달하면
// id 문자열 자체가 달라 통과해 버린다 — #698655/#167801, #250990/#234484가 이 경로로 새로 생성된
// 사례다. id 대신 "이 퍼즐을 실제로 풀기 시작하는 국면"(기물 배치+차례+캐슬링 권리+앙파상, 하프무브
// 시계·풀무브 번호는 뺀다 — 둘 다 국면의 동일성과 무관)을 정규화한 FEN으로 다시 판정한다.
export function canonicalPositionFen(fenRoot, sans) {
  return fenOfRoot(fenRoot, sans).trim().split(/\s+/).slice(0, 4).join(" ");
}
export function puzzlePositionKey(p) {
  try {
    const fenRoot = p && p.fen ? parseFenFull(p.fen) : null;
    const sans = fenRoot ? (p.mistakeSan ? [p.mistakeSan] : []) : [...((p && p.setupSans) || []), p && p.mistakeSan].filter(Boolean);
    return canonicalPositionFen(fenRoot, sans);
  } catch { return null; }
}
// (v0.8.4) 포지션 구간 판정(gamePhaseOf)은 lib/gamePhase.js로 옮겼다 — 수 키워드(TEMPO LOSS·RELOCATE)도 같은 판정을 쓴다.
export function puzzlePhase(p) { try { return gamePhaseOf(puzzleStartBoard(p), puzzleStartPly(p)); } catch { return null; } }
export const GAME_PHASE_LABEL = { opening: t("오프닝"), middlegame: t("미들게임"), endgame: t("엔드게임") };
// PGN/FEN 배지와 완전히 같은 크기·색으로 국면 배지를 그린다(요청: "PGN 박스와 같은 크기의 박스").
export function GamePhaseBadge({ p, compact }) {
  const phase = useMemo(() => puzzlePhase(p), [p.id]);
  if (!phase) return null;
  return compact
    ? <span title={t("{0} 포지션에서 시작", lcLatin(GAME_PHASE_LABEL[phase]))} style={{ fontSize: 9.5, fontWeight: 800, color: "#1B4C86", fontFamily: SITE_FONT, flexShrink: 0, padding: "1px 5px", borderRadius: 5, border: "1px solid " + T.only, background: "rgba(62,124,196,.22)" }}>{GAME_PHASE_LABEL[phase]}</span>
    : <span title={t("{0} 포지션에서 시작", lcLatin(GAME_PHASE_LABEL[phase]))} style={{ fontSize: 11, fontWeight: 800, color: "#1B4C86", fontFamily: SITE_FONT, padding: "3px 7px", borderRadius: 8, border: "1px solid " + T.only, background: "rgba(62,124,196,.22)" }}>{GAME_PHASE_LABEL[phase]}</span>;
}
/* ── (20차 기능1) 퍼즐 트리 유틸 ──
   구버전 퍼즐(lines/solution만 있는)도 공통 접두사를 병합해 동일한 트리 구조로 다룬다.
   리프 노드의 tag가 풀이 기록(lineSolves)의 키 — 구버전 트리는 기존 태그(best/eval2/adopt)를
   리프에 그대로 남겨 과거 풀이 기록이 계속 인정되도록 한다. */
function linesToTree(lines) {
  const root = { children: [] };
  for (const l of lines || []) {
    let cur = root;
    const sol = l.solution || [];
    sol.forEach((san, i) => {
      const k = stripSuffix(san);
      let child = cur.children.find((c) => stripSuffix(c.san) === k);
      if (!child) { child = { san, pass: true, children: [] }; cur.children.push(child); }
      cur = child;
      if (i === sol.length - 1 && !cur.tag) cur.tag = l.tag;
    });
  }
  return root;
}
// 퍼즐의 유효 트리: 개발자 재생성 결과(CONTENT.puzzleOverrides — 모든 유저에게 반영) > 저장된 tree > 구버전 lines/solution
export function puzzleTreeOf(p) {
  const ov = (CONTENT.puzzleOverrides || {})[puzzleNo(p.id)] || {};
  if (ov.tree) return ov.tree;
  if (ov.lines && ov.lines.length) return linesToTree(ov.lines);
  if (p.qtree && typeof p.qtree === "object" && (p.qtree.children || []).length) return p.qtree;   // (v0.8.7 5단계) 옛 퍼즐 다시 분류본 — 서버 _puzzle_line_count도 같은 순서로 센다
  if (p.tree) return p.tree;
  return linesToTree(p.lines && p.lines.length ? p.lines : [{ tag: "best", solution: p.solution || [] }]);
}
// 트리의 모든 라인(루트→리프, 통과 가능한 가지만): [{ tag, sans }]. tag가 없는 리프는 수순 자체를 키로 쓴다.
export function treeLinesOf(tree) {
  const out = [];
  const walk = (node, sans) => {
    const kids = (node.children || []).filter((k) => k && k.pass !== false);
    if (!kids.length) {
      // (20차 기능3) 라인은 항상 사용자 수로 끝맺어야 완결된다(짝수 길이=상대 수로 끝남은 개발자가
      // 아직 다음 수를 추가하지 않은 "미완성" 편집 상태 — 정식 라인으로 집계하지 않는다).
      if (sans.length && sans.length % 2 === 1) out.push({ tag: node.tag || sans.map(stripSuffix).join(" "), sans });
      return;
    }
    for (const k of kids) walk(k, [...sans, k.san]);
  };
  walk(tree, []);
  return out;
}
// (기능) 퍼즐 레이팅 — 100(가장 쉬움)~3000(가장 어려움) 범위로 라인 하나의 난이도를 점수화한다.
// 정적 요소(이 함수들)만으로 계산되는 "기본 레이팅"과, 실제 사용자들이 그 라인을 푸는 데 걸린 시간을
// 반영해 가감하는 "보정"(applySolveTimeAdjustment, 아래)을 분리해 뒀다 — 서버(Supabase)가 연결되지
// 않았거나 아직 풀이 기록이 쌓이지 않은 라인도 기본 레이팅만으로 항상 값을 낼 수 있게 하기 위함.
// 기본 레이팅 반영 요소:
//  · 길이 — 사용자가 직접 둬야 하는 수(짝수 인덱스, 사용자 차례)가 많을수록 어렵다.
//  · 긴장(tension) — 각 사용자 차례 시작 시점에 tensionFacts로 센, 서로 잡고 잡힐 수 있는(=계산해야
//    할) 기물 수의 평균. 얽힌 기물이 많을수록 수를 정확히 계산하기 어렵다.
//  · 유일한 수/탁월한 수 개수 — 그 라인에 포함된 kind==="only"|"brilliant" 수의 개수. 정의상
//    찾기 어려운 수이므로 많을수록 라인 전체 난이도가 올라간다.
//  · 평가치 표준편차 — 라인을 따라가며 각 노드의 백 관점 평가치(evToNumericCp)가 얼마나 요동치는지.
//    (genPuzzleTree가 만드는 트리에는 채택되지 않은 후보 수들의 평가치가 남지 않아 "최선 수와 다른
//    후보 수들의 평가치 차이"를 문자 그대로 계산할 원자료가 없다 — 대신 그 라인 자체의 평가치
//    궤적이 크게 출렁일수록 매 수 정확한 판단이 필요한 날카로운 포지션이라고 보고 대리 지표로 쓴다.)
function evToNumericCp(ev) {
  if (!ev) return 0;
  if (ev.mate != null) return ev.mate > 0 ? 100000 : -100000;
  return ev.cp || 0;
}
function stdDevOf(nums) {
  if (!nums || !nums.length) return 0;
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const variance = nums.reduce((a, b) => a + (b - mean) * (b - mean), 0) / nums.length;
  return Math.sqrt(variance);
}
// 트리에서 특정 라인(san 배열)을 그대로 따라가며 실제 노드 객체(kind/ev 등을 담은)들을 모은다.
function nodesAlongLine(tree, sans) {
  const nodes = [];
  let cur = tree;
  for (const san of sans || []) {
    const kids = (cur.children || []).filter((k) => k && k.pass !== false);
    const next = kids.find((k) => k.san === san);
    if (!next) break;
    nodes.push(next);
    cur = next;
  }
  return nodes;
}
export function puzzleLineBaseRating(setupSans, tree, line, fenRoot) {
  const sans = (line && line.sans) || [];
  if (!sans.length) return 100;
  const userMoves = Math.ceil(sans.length / 2);   // sans는 항상 사용자 수로 끝나는 홀수 길이
  let tensionTotal = 0, tensionPlies = 0;
  for (let i = 0; i < sans.length; i += 2) {   // 짝수 인덱스 = 사용자가 실제로 찾아야 하는 차례
    const board = boardOfRoot(fenRoot, [...(setupSans || []), ...sans.slice(0, i)]);
    const moverColor = plyIsWhite((setupSans || []).length + i, fenRoot ? fenRoot.turn : "w") ? "w" : "b";
    const t = tensionFacts(board, moverColor);
    tensionTotal += t.mine.length + t.theirs.length;
    tensionPlies++;
  }
  const nodes = nodesAlongLine(tree, sans);
  const evs = nodes.filter((n) => n.ev).map((n) => evToNumericCp(n.ev));
  const onlyBrilliant = nodes.filter((n) => n.kind === "only" || n.kind === "brilliant").length;
  const avgTension = tensionPlies ? tensionTotal / tensionPlies : 0;
  const swing = stdDevOf(evs);
  // (버그 수정, 사용자 제보) 3수·1갈래짜리 쉽고 직관적인 퍼즐이 1700점 가까이 나온 사례를 역산해보니
  // tensionPoints(캡 700)가 거의 항상 캡에 그대로 걸려 있었다 — tensionFacts가 "서로 잡고 잡힐 수
  // 있는 기물 수"를 세는데, 이 값은 실제 계산 난이도보다 그냥 보드에 기물이 많은 미들게임일수록
  // (퍼즐 자체의 난이도와 무관하게) 커지는 경향이 있었다. 기물 수에 좌우되는 tension의 비중은
  // 낮추고(캡·배율 모두 축소), 대신 실제로 사용자가 직접 찾아야 하는 수의 개수인 lengthPoints의
  // 비중을 조금 높였다(배율·캡 모두 확대) — 길이가 곧 난이도라는 체감에 더 가깝다.
  const lengthPoints = Math.min(750, Math.max(0, userMoves - 1) * 190);
  const tensionPoints = Math.min(500, avgTension * 90);
  const qualityPoints = Math.min(900, onlyBrilliant * 300);
  const swingPoints = Math.min(700, (swing / 40) * 100);
  // (v0.3.9 버그 수정) 사용자 신고 — 실제로 생성되는 퍼즐 중 1300점을 넘는 게 하나도 없다. 위 네
  // 요소의 캡을 합치면 이론상 2900(+기본 100=3000)까지 오를 수 있는데, 실제 퍼즐 라인들의 길이·긴장·
  // 유일한 수 개수·평가치 변동폭은 각 캡에 크게 못 미치는 값으로만 나와(짧은 오프닝 트랩 위주라 캡의
  // 극히 일부만 채움) 사실상 100~3000 전체 척도 중 아래쪽 절반도 못 쓰고 있었다. 각 요소의 "캡 대비
  // 실제 도달치" 비율은 그대로 두고(길이가 긴 만큼, 긴장이 높은 만큼 더 어렵다는 상대적 순서는
  // 유지) 네 요소의 합에만 배율을 곱해 전체 척도를 위로 늘렸다 — 실측 벤치마크로 검증한 배율은 아니고
  // (실제 서비스에 쌓인 퍼즐 풀이 데이터가 이 개발 환경엔 없다), "체감 최고 난이도가 1300 근방이었다"는
  // 보고를 "그 근방 puzzles가 대략 2200~2400 정도로 올라가면 적당하겠다"는 목표로 역산해 고른 값이다 —
  // 필요하면 이 상수 하나만 조정하면 된다.
  const DIFFICULTY_SCALE = 1.8;
  const raw = 100 + DIFFICULTY_SCALE * (lengthPoints + tensionPoints + qualityPoints + swingPoints);
  return Math.max(100, Math.min(3000, Math.round(raw)));
}
// (사용자 요청) 퍼즐 레이팅 말풍선 — "이 퍼즐의 레이팅"과 "내 레이팅"의 차이(diff = 퍼즐 레이팅 − 내
// 레이팅)로 체감 난이도를 5단계로 매기고, 값에 따라 눈에 띄는 색을 준다 — 쉬울수록 초록, 적정은
// 브라스(사이트 기본 강조색), 어려울수록 빨강으로 자연스럽게 이어지는 신호등 계열.
export function puzzleDifficultyTier(diff) {
  if (diff <= -300) return { label: t("매우 쉬움"), color: "#2E8B57" };
  if (diff <= -100) return { label: t("쉬움"), color: "#6FBF73" };
  if (diff < 100) return { label: t("적정"), color: T.brass };
  if (diff < 300) return { label: t("어려움"), color: "#E0904A" };
  return { label: t("매우 어려움"), color: "#D9534F" };
}
// (버그 수정) genPuzzleTree가 결국 실패해 트리를 못 만들었는데도(과거 로직 결함·중간에 취소된
// 생성 등) 그 실패한 결과가 그대로 저장돼, 실제로는 통과 가능한 라인이 0개인 "빈 퍼즐"이 목록에
// 남아 있었다. PuzzleCard가 실제 라인 수 대신 Math.max(1, ...)로 항상 최소 "라인 1개"라고 표시해
// 이런 빈 퍼즐도 정상 퍼즐처럼 보였고, 눌러 들어가면 PuzzleSolver의 treeIsEmpty 분기에서만
// "퍼즐 데이터를 불러올 수 없어요"로 뒤늦게 드러났다 — 목록 단계에서 미리 걸러낸다.
export function isPuzzlePlayable(p) { return treeLinesOf(puzzleTreeOf(p)).length > 0; }
// (20차 기능1) 별 산정: 한 개 이상의 라인 해결=★1, 전체 라인의 50% 이상=★2, 전체 라인 해결=★3
export function starsOf(solvedCount, totalLines) {
  if (!totalLines || solvedCount <= 0) return 0;
  if (solvedCount >= totalLines) return 3;
  if (solvedCount * 2 >= totalLines) return 2;
  return 1;
}
// 저장된 풀이 기록(구버전 태그 포함) 중 현재 트리의 라인과 실제로 일치하는 것만 집계
export function solvedLineTagsOf(p, savedArr) {
  const valid = new Set(treeLinesOf(puzzleTreeOf(p)).map((l) => l.tag));
  return new Set((savedArr || []).filter((t) => valid.has(t)));
}
// (UX6) 퍼즐 고유번호: id로부터 안정적으로 도출(같은 위치·수 → 같은 번호, 사용자 간 공통)
export function puzzleNo(id) { let h = 2166136261; const s = String(id); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 900000 + 100000; }
// (v0.1.0) 퍼즐 공유 — 인스타그램 릴스 공유처럼 친구와의 대화창에 퍼즐 미리보기 카드(puzzle_no 설정된
// chat_messages 행)로 남긴다. 공유 수는 RPC로 원자적으로 늘린다(puzzle_solve와 동일하게 행이 없으면 새로 만듦).
// (v0.7.0 보안 BUG-121) 퍼즐 올리기·테마 합치기의 유일한 입구 — 서버 API(/api/puzzle-share)가 chess.js로 시작 위치·정답 트리 수순이 합법인지 확인한 뒤에만 저장한다.
// 로그인했으면 토큰을 함께 보낸다(개발자만 기존 퍼즐 본문을 바꿀 수 있고, 올리기 한도도 더 넉넉하다). 실패하면 던진다.
export async function puzzleSharePut(no, data, isPublic = true) {
  const r = await fetch(apiUrl("/api/puzzle-share"), {
    method: "POST", headers: { "Content-Type": "application/json", ...(SB_TOKEN ? { Authorization: "Bearer " + SB_TOKEN } : {}) },
    body: JSON.stringify({ no, data, public: isPublic }),
  });
  if (!r.ok) throw new Error("puzzle-share " + r.status);
}
export async function puzzleShareSend(no, fromUid, toUid) {
  if (!SB_ON || !fromUid || !toUid) return false;
  try { await sbInsert("chat_messages", { from_uid: fromUid, to_uid: toUid, puzzle_no: no }); } catch { return false; }
  try { await sbRpc("puzzle_share_inc", { p_no: no }); } catch { }
  return true;
}
// (v0.3.4 기능) 사용자 요청 — 리뷰 공유는 퍼즐/유산과 같은 패턴으로, 대화창에 리뷰 미리보기 카드
// (review_id가 설정된 chat_messages 행)로 남긴다. reviewId는 reviewGameIdentifier가 만든 딥링크
// 식별자 그 자체(chess.com 숫자 ID / FEN 원문 / 암호화된 PGN) — 별도 카운터는 없다(퍼즐과 달리
// 리뷰는 전역 번호 체계가 없어 공유 수를 셀 대상이 없다).
export async function reviewShareSend(fromUid, toUid, reviewId) {
  if (!SB_ON || !fromUid || !toUid || !reviewId) return false;
  try { await sbInsert("chat_messages", { from_uid: fromUid, to_uid: toUid, review_id: reviewId }); return true; }
  catch { return false; }
}
// (UX6 전역 공유) 퍼즐 정의를 번호로 공유 저장/조회. 미설정·미생성 시 무해하게 비활성.
// (v0.1.1 버그 수정) 같은 포지션+수(id)라도 "실수 응징/우위 점하기" 분기와 "기물 희생하기" 분기가
// 서로 다른 세션(다른 유저, 혹은 같은 유저의 다른 방문)에서 각자 독립적으로 처음 발견될 수 있다 —
// 이 함수는 그 클라이언트가 "로컬로 알고 있는" 테마만 담은 퍼즐을 그대로 업로드하는데, 위 sbUpsert의
// merge-duplicates는 컬럼(data) 전체를 통째로 교체할 뿐 jsonb 안의 themes 배열을 병합해주지 않는다
// — 그래서 나중에 업로드되는 쪽이 먼저 있던 테마 태그를 지워버렸다(신고된 #685586 — 실수 응징
// 퍼즐인데 나중에 같은 포지션의 기물 희생하기 업로드가 덮어써 응징 태그만 사라짐). 업로드 전 서버에
// 이미 올라온 데이터를 먼저 조회해, 있으면 테마를 합집합으로 병합한 뒤 올린다.
export async function puzzleShare(p) {
  if (!SB_ON || !p || !p.id) return;
  try {
    const no = puzzleNo(p.id);
    const server = await puzzleFetch(no);
    // (버그 수정) no는 id의 해시값이라 서로 다른 id가 같은 no로 충돌할 수 있다 — 이 번호에 이미 다른
    // 포지션의 퍼즐이 있다면(server.id가 지금 저장하려는 p.id와 다르면), 그대로 upsert하면 그
    // 무관한 퍼즐의 data를 덮어써 버린다(서버에서 조용히 사라지는 데이터 손상). 이런 드문 충돌은
    // 병합하지 않고 그냥 포기한다 — 이 퍼즐은 로컬 상태(setPuzzles)에는 이미 반영돼 있으니 이 세션
    // 안에서 풀이는 계속 가능하고, 서버 공유·번호 공유만 못 하게 된다.
    if (server && server.id && server.id !== p.id) { console.warn("퍼즐 번호 충돌(no=" + no + "), 서버 공유 건너뜀:", p.id, "vs", server.id); return; }
    // (v0.5.1 버그 수정, 사용자 제보) "퍼즐 이름을 바꿔도 밖에서는 예전 이름 그대로 보인다" — 원인은
    // 여기 병합 로직이었다. 위 puzzleCreatorInfo 주석이 이미 경고한 것과 정확히 같은 종류의 함정을
    // puzzle_set_name(v0.4.9)이 그 뒤 data 안에 이름을 저장하면서 다시 만들었다: p는 호출부가 들고
    // 있던 그 시점의 스냅샷일 뿐인데(특히 daily_puzzle_cache에 한 번 저장된 "오늘의 퍼즐" 객체는
    // 그날 처음 계산된 순간의 이름을 영구히 그대로 담고 있다 — resolveDailyPuzzleCached가 캐시
    // 적중 시 매번 이 함수를 다시 부른다), server.name(방금 puzzle_set_name으로 바뀌었을 수 있는
    // 실제 최신 이름)이 있는데도 `{...p}`가 그 뒤에 덮어써 매번 옛 이름으로 되돌리고 있었다.
    // 이름은 puzzle_set_name RPC로만 바뀌고 이 함수(puzzleShare)를 거치지 않으므로, server에 이미
    // 이름이 있으면 그걸 그대로 지킨다(새로 생성되는 행이라 server가 없을 때만 p.name을 쓴다).
    // (v0.8.3) 올리는 데이터의 테마는 지원하는 두 가지(기물 희생하기·게임 끝내기)로만 — 옛 로컬 퍼즐에 남은 advantage·punish나
    //  단수 theme 필드가 섞여 있으면 서버(api/puzzle-share.js)가 "unsupported theme"으로 거부한다.
    const { theme: _legacyTheme, ...pBody } = p;   // eslint-disable-line no-unused-vars
    const merged = { ...pBody, name: (server && server.name) || p.name, themes: [...new Set([...(server ? themesOf(server) : []), ...themesOf(p)])] };
    if (!merged.themes.length) return;
    const row = { no, data: merged };
    // (신규 기능) 사용자 요청 — 퍼즐 만들기 마법사 4단계의 공개/비공개 설정. is_public은 별도
    // 보호 컬럼(아래 puzzleSetVisibility 참고)이라 REST로 직접 update할 grant가 없으므로, 이미 있는
    // 행을 병합(merge)하는 경로에서 이 값을 함께 보내면 그 update 자체가 권한 오류로 통째로
    // 실패한다 — 그래서 이 행이 새로 생성되는 경우(server가 없을 때)에만, 그리고 명시적으로
    // 비공개를 골랐을 때만 싣는다(진짜 새 insert에는 컬럼 단위 제약이 없다). 기존 퍼즐의 공개
    // 여부를 나중에 바꾸는 건 puzzleSetVisibility(생성자 권한 박스)로만 한다.
    if (!server && p.public === false) row.is_public = false;
    // (v0.7.0 보안 BUG-110) puzzles 테이블 직접 쓰기는 막혔다 — 서버 RPC가 새 퍼즐 올리기와 테마 합치기만 허용한다.
    await puzzleSharePut(no, merged, row.is_public !== false);
    // (v0.3.4 기능) 사용자 요청 — 이 퍼즐(no)에 아직 생성자가 기록되지 않았다면(creator_uid is
    // null) 지금 이 공유를 실행한 로그인 유저를 생성자로 선점한다. puzzle_claim_creator는 이미
    // 생성자가 있으면 조용히 아무 일도 하지 않으므로(멱등), 같은 퍼즐을 나중에 또 만난 다른
    // 유저가 그저 테마 태그만 병합하려고 다시 공유해도 원래 생성자가 바뀌지 않는다. 실패해도
    // (비로그인 게스트 등) 퍼즐 공유 자체는 이미 끝났으므로 조용히 무시한다.
    sbRpc("puzzle_claim_creator", { p_no: no }).catch(() => { });
  } catch { }
}
export async function puzzleFetch(no) {
  if (!SB_ON) return null;
  try {
    const rows = await sbSelect("puzzles?no=eq." + no + "&select=data,is_public&limit=1");
    const r = rows && rows[0];
    // (v0.8.3) 없앤 테마(우위 점하기·실수 응징하기)만 붙은 옛 퍼즐은 없는 퍼즐로 취급한다.
    return r && isSupportedPuzzle(r.data || {}) ? { ...r.data, public: r.is_public !== false } : null;
  } catch { return null; }
}
// (버그 수정, v0.4.2) 사용자 제보 — "퍼즐 삭제 기능이 제대로 동작하지 않는다". 예전 onDeletePuzzle은
// 로컬 상태(puzzles/archivedPuzzles/deletedPuzzles)만 지우고 서버에는 아무 요청도 보내지 않아, 이
// 크라우드소싱 퍼즐(puzzles 테이블)은 서버에 그대로 남아 있었다 — 새로고침하거나 다른 유저가 열면
// 다시 나타났다. public.puzzles는 이 파일의 다른 생성자 전용 변경들(puzzle_reassign_creator 등)과
// 같은 이유로 authenticated에 delete grant 자체가 없어(SECURITY DEFINER RPC로만 허용), 설령 직접
// DELETE를 시도했어도 항상 거부됐을 것이다. 새 RPC(puzzle_delete, supabase-setup.sql)가 서버에서
// 생성자 본인·개발자·공동개발자인지 다시 검사한 뒤 실제로 행을 지운다.
export async function puzzleDeleteRemote(no) {
  if (!SB_ON) return true; // 로컬 전용 환경(서버 미연동)에서는 로컬 삭제만으로 충분
  try { await sbRpc("puzzle_delete", { p_no: no }); return true; } catch { return false; }
}
// (16차) 퍼즐 풀이수 표기: 푼 친구가 있으면 최대 2명 이름 + "외 N명이 풀었습니다!", 없으면 전체 인원수만.
export function solveCountText(count, friendNames) {
  if (!count || count <= 0) return null;
  if (friendNames && friendNames.length) {
    const shown = friendNames.slice(0, 2);
    const rest = count - shown.length;
    const names = shown.map((n) => t("{0}님", (n))).join(", ");
    return rest > 0 ? t("{0} 외 {1}명 풀이 완료", (names), fmtFull(rest)) : t("{0} 풀이 완료", (names));
  }
  return t("{0}명 풀이 완료", (fmtFull(count)));
}
async function puzzleLineAvgSolveMs(no, tag) {
  if (!SB_ON) return null;
  try {
    const r = await sbRpc("puzzle_line_avg_solve_ms", { p_no: no, p_tag: tag });
    const row = Array.isArray(r) ? r[0] : r;
    if (!row) return null;
    return { avgMs: row.avg_ms != null ? Number(row.avg_ms) : null, sampleCount: row.sample_count != null ? Number(row.sample_count) : 0 };
  } catch { return null; }
}
/* ============================================================ 일일 퀘스트 (17차) ============================================================ */
// (18차 UX2) 한국 시간(GMT+9) 기준 오늘 날짜 문자열(YYYY-MM-DD) — KST 자정 기준으로 매일 새 퀘스트를 만든다.
// UTC 타임스탬프에 9시간을 더한 뒤 UTC 날짜를 읽으면 그 시각의 KST 날짜가 된다(시청자 로컬 타임존 무관).
export function todayStr(d) { d = d || new Date(); return new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10); }
// 문자열을 결정적 시드로 사용하는 간단한 의사난수 — 같은 날짜엔 항상 같은 퀘스트가 나오도록(새로고침해도 안 바뀜).
export function seedRand(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h |= 0; return ((h >>> 0) % 100000) / 100000; };
}
// (20차 UI4) 오프닝 플레이 퀘스트 후보 풀 — 예전엔 8개 대표 오프닝만 돌려썼는데, 훨씬 다양한 하위
// 오프닝(변형)까지 등장하도록 확장. 각 항목의 moves는 퀘스트 박스에 클리어 조건(수순)으로 작게 표기한다.
const QUEST_OPENING_POOL = [
  { name: "Italian Game", moves: "1.e4 e5 2.Nf3 Nc6 3.Bc4" },
  { name: "Ruy Lopez", moves: "1.e4 e5 2.Nf3 Nc6 3.Bb5" },
  { name: "Ruy Lopez: Berlin Defense", moves: "1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6" },
  { name: "Ruy Lopez: Morphy Defense", moves: "1.e4 e5 2.Nf3 Nc6 3.Bb5 a6" },
  { name: "Scotch Game", moves: "1.e4 e5 2.Nf3 Nc6 3.d4" },
  { name: "Petrov's Defense", moves: "1.e4 e5 2.Nf3 Nf6" },
  { name: "Vienna Game", moves: "1.e4 e5 2.Nc3" },
  { name: "King's Gambit", moves: "1.e4 e5 2.f4" },
  { name: "Sicilian Defense", moves: "1.e4 c5" },
  { name: "Sicilian Defense: Najdorf Variation", moves: "1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6" },
  { name: "Sicilian Defense: Dragon Variation", moves: "1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 g6" },
  { name: "Sicilian Defense: Sveshnikov Variation", moves: "1.e4 c5 2.Nf3 Nc6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 e5" },
  { name: "Sicilian Defense: Accelerated Dragon", moves: "1.e4 c5 2.Nf3 Nc6 3.d4 cxd4 4.Nxd4 g6" },
  { name: "French Defense", moves: "1.e4 e6" },
  { name: "French Defense: Winawer Variation", moves: "1.e4 e6 2.d4 d5 3.Nc3 Bb4" },
  { name: "French Defense: Advance Variation", moves: "1.e4 e6 2.d4 d5 3.e5" },
  { name: "Caro-Kann Defense", moves: "1.e4 c6" },
  { name: "Caro-Kann Defense: Advance Variation", moves: "1.e4 c6 2.d4 d5 3.e5" },
  { name: "Caro-Kann Defense: Classical Variation", moves: "1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5" },
  { name: "Pirc Defense", moves: "1.e4 d6" },
  { name: "Scandinavian Defense", moves: "1.e4 d5" },
  { name: "Alekhine's Defense", moves: "1.e4 Nf6" },
  { name: "Queen's Gambit", moves: "1.d4 d5 2.c4" },
  { name: "Queen's Gambit Declined", moves: "1.d4 d5 2.c4 e6" },
  { name: "Queen's Gambit Accepted", moves: "1.d4 d5 2.c4 dxc4" },
  { name: "Slav Defense", moves: "1.d4 d5 2.c4 c6" },
  { name: "King's Indian Defense", moves: "1.d4 Nf6 2.c4 g6" },
  { name: "Grünfeld Defense", moves: "1.d4 Nf6 2.c4 g6 3.Nc3 d5" },
  { name: "Nimzo-Indian Defense", moves: "1.d4 Nf6 2.c4 e6 3.Nc3 Bb4" },
  { name: "Queen's Indian Defense", moves: "1.d4 Nf6 2.c4 e6 3.Nf3 b6" },
  { name: "Bogo-Indian Defense", moves: "1.d4 Nf6 2.c4 e6 3.Nf3 Bb4+" },
  { name: "Benoni Defense", moves: "1.d4 Nf6 2.c4 c5" },
  { name: "Dutch Defense", moves: "1.d4 f5" },
  { name: "London System", moves: "1.d4 d5 2.Bf4" },
  { name: "Catalan Opening", moves: "1.d4 Nf6 2.c4 e6 3.g3" },
  { name: "English Opening", moves: "1.c4" },
  { name: "English Opening: Reversed Sicilian", moves: "1.c4 e5" },
  { name: "Réti Opening", moves: "1.Nf3 d5 2.c4" },
  { name: "Bird's Opening", moves: "1.f4" },
];
const QUEST_OPENING_MOVES = Object.fromEntries(QUEST_OPENING_POOL.map((o) => [o.name, o.moves]));
export const DEFAULT_QUEST_OPENINGS = QUEST_OPENING_POOL.map((o) => o.name);
// (버그 수정) 일일 퀘스트 오프닝 후보 풀(recentOpenings)에는 이 큐레이션된 39개 풀에 없는 더 구체적인
// 하위 오프닝 이름도 들어올 수 있다(집중분석·퍼즐 경로에서 5수 이상 진행한 오프닝은 그대로 후보가 됨)
// — 그런 이름은 QUEST_OPENING_MOVES에 없어 클리어 조건 기보(수순)가 통째로 안 보였다. 표에 없으면
// 오프닝 트리에서 그 이름의 경로를 직접 찾아(findOpeningPathByFuzzyName은 이 함수 정의보다 뒤에서
// 선언되지만 함수 선언은 호이스팅되고 실제 호출은 렌더 시점이라 문제없다) 그 수순으로 대신 표기한다.
export function questOpeningMovesText(name) {
  if (!name) return null;
  if (QUEST_OPENING_MOVES[name]) return QUEST_OPENING_MOVES[name];
  const path = findOpeningPathByFuzzyName(name);
  return path && path.length ? sansToPgnText(path) : null;
}
// (18차 보충 UX2) 오프닝 플레이 외의 chess.com 활동 퀘스트 — 오프닝 무관.
// (사용자 요청) 오프닝 퀘스트 문구에 그 오프닝을 결정하는 진영(조건 PGN 수순의 마지막 수 — 백이 마지막에
// 뒀으면 백, 흑이 마지막에 뒀으면 흑)을 함께 표시한다. 예: "1.d4 d5 2.c4 c6"(슬라브 디펜스)은 마지막 수가
// 흑의 c6이므로 "흑으로".
export function questOpeningSide(name) {
  const text = questOpeningMovesText(name);
  if (!text) return null;
  const tokens = parsePgnMoves(text);
  if (!tokens.length) return null;
  return tokens.length % 2 === 1 ? "백" : "흑";
}
export function questLabel(q) {
  if (!q) return "";
  if (q.type === "play5") return t("chess.com에서 게임 5회 플레이");
  if (q.type === "win3") return t("chess.com에서 게임 3회 승리");
  const side = questOpeningSide(q.opening);
  const opening = q.opening || t("오프닝");
  return side ? t("chess.com에서 {0:으로/로} {1} 1회 플레이하기", side === "백" ? t("백") : t("흑"), opening) : t("chess.com에서 {0} 1회 플레이하기", opening);
}
// (사용자 요청) 퀘스트 문구 속 "chess.com"에 밑줄 + 실제 chess.com 하이퍼링크를 건다 — 모바일에
// chess.com 앱이 설치돼 있으면 OS가 앱으로 열어주길 기대했다(유니버설/앱 링크). target="_blank"(새
// 창/탭)으로 열면 대부분의 모바일 브라우저가 유니버설 링크 가로채기를 건너뛰고 항상 웹사이트로
// 열어버리므로 같은 탭에서 이동시킨다(v0.3.3에서 이미 고침).
// (v0.3.4 버그 수정) 그렇게 해도 여전히 웹사이트로만 열린다는 신고 — 순수 https 링크 하나로는 그
// 사이트 자체의 "앱으로 열기" 버튼과 똑같은 동작을 재현할 수 없어, 스마트 배너들이 쓰는 표준 폴백
// 패턴을 추가했었다 — 평소처럼 https 링크로 이동을 시도하고, 짧은 시간(APP_FALLBACK_MS) 안에도 이
// 페이지를 실제로 떠나지 않으면(=OS가 앱으로 가로채지 못한 것) 앱스토어/플레이스토어로 대신 보낸다.
// (v0.3.9 버그 수정) 그 폴백을 추가하고도 여전히 안 열린다는 재신고 — 실기기(Android)로 직접
// 재현해보니 `chess.com`/`chess.com/home`/`chess.com/play/online`처럼 우리가 짐작으로 골랐던
// 경로는 전부 웹사이트로만 열리는데, chess.com 웹사이트 자신의 "Get App" 버튼(길게 눌러 링크 주소
// 확인함)은 `chess.com/register?returnUrl=...`로 연결돼 있고 이건 실제로 앱을 직접 연다 — 즉
// chess.com이 앱 링크(Android App Links/iOS 유니버설 링크)에 등록해 둔 경로가 우리가 짐작했던
// 마케팅/로비 페이지들이 아니라 이 회원가입 경로였던 것. 그래서 짐작이 아니라 chess.com이 자기
// "앱 열기" 버튼에 실제로 쓰는 이 URL을 그대로 재사용한다 — 앱이 이미 설치돼 있으면 앱을 직접 열고
// (실제 계정 유무와 무관하게 그런 것으로 보임 — chess.com도 기존 웹 사용자가 이 버튼을 누를 걸
// 알고 만들었을 것), 없는 사람만 진짜 가입 페이지로 넘어간다. 아래 스토어 폴백은 이 URL로도 못
// 여는 극소수 상황(iOS의 "항상 브라우저에서 열기" 고정 설정 등, OS 차원의 제약이라 클라이언트
// 코드로 우회 불가)을 위한 안전망으로 그대로 둔다. 페이지를 실제로 떠났다면(앱 전환·탭 전환 등으로
// visibilitychange/pagehide 발생) 타이머를 취소해 불필요한 스토어 이동을 하지 않는다.
const CHESSCOM_GET_APP_URL = "https://www.chess.com/register?returnUrl=https://www.chess.com/";
const CHESSCOM_APP_STORE = { ios: "https://apps.apple.com/app/id329218549", android: "https://play.google.com/store/apps/details?id=com.chess" };
function chesscomMobilePlatform() {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/.test(ua)) return "ios";
  if (/Android/.test(ua)) return "android";
  return null;
}
const CHESSCOM_APP_FALLBACK_MS = 1500;
// (v0.8.0, 사용자 요청·BUG-216) 하늘색 글자 링크 — 데스크톱은 chess.com 웹사이트(새 탭), 휴대폰은 위 앱 열기 경로(같은 탭 + 스토어 폴백).
//  예전엔 color: inherit라 주변 글자와 구분되지 않았고, 데스크톱도 회원가입 경로로 갔으며, 문구가 "chess.com"으로 시작할 때만 링크를 걸어
//  영어·스페인어 등("Play 5 games on chess.com")에서는 링크가 사라졌다.
const CHESSCOM_WEB_URL = "https://www.chess.com/";
export const CHESSCOM_LINK_COLOR = "#2E9BE6";
function ChesscomTextLink({ children }) {
  const mobile = isNativeApp() || !!chesscomMobilePlatform();
  const onClick = (e) => {
    e.stopPropagation();
    // (v0.6.4) 앱(웹뷰)에서는 링크 가드가 AppLauncher로 chess.com 앱 링크를 직접 연다(data-prefer-app) — 아래 웹용 스토어 폴백 타이머는 쓰지 않는다.
    if (isNativeApp()) return;
    const platform = chesscomMobilePlatform();
    if (!platform) return; // 데스크톱은 웹사이트를 새 탭으로 연다.
    const timer = setTimeout(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") window.location.href = CHESSCOM_APP_STORE[platform];
    }, CHESSCOM_APP_FALLBACK_MS);
    const cancel = () => { clearTimeout(timer); document.removeEventListener("visibilitychange", cancel); window.removeEventListener("pagehide", cancel); };
    document.addEventListener("visibilitychange", cancel);
    window.addEventListener("pagehide", cancel);
  };
  return <a href={mobile ? CHESSCOM_GET_APP_URL : CHESSCOM_WEB_URL} {...(mobile ? { "data-prefer-app": "1" } : { target: "_blank", rel: "noopener noreferrer" })} onClick={onClick} className="hit"
    style={{ "--hy": "-12px", "--hx": "-6px", color: CHESSCOM_LINK_COLOR, fontWeight: 800, textDecoration: "underline", textDecorationColor: "rgba(46,155,230,.45)", textUnderlineOffset: 2 }}>{children}</a>;
}
/** 퀘스트 문구 — 문장 안 어디에 있든 "chess.com"에 링크를 건다(언어마다 위치가 다르다). */
export function questLabelNode(q) {
  const text = questLabel(q);
  const at = text.indexOf("chess.com");
  if (at < 0) return text;
  return <>{text.slice(0, at)}<ChesscomTextLink>chess.com</ChesscomTextLink>{text.slice(at + "chess.com".length)}</>;
}
/* ============================================================ 일일 퍼즐 ============================================================ */
// (v0.5.0 기능, 사용자 요청 — 기존 v0.2.4 리체스 오프닝 테마 로테이션 방식 폐기) 예전엔 개발자가
// 2주 단위로 오프닝 태그(daily_puzzle_themes)를 수동 등록하고, 그 태그에 맞는 리체스 퍼즐 JSON을
// scripts/build-daily-puzzles.mjs로 미리 만들어 public/daily-puzzles/에 배포해 둬야 했다 — 태그
// 문자열 오타 하나로 그 날부터 오늘의 퍼즐이 통째로 안 뜨는 등 관리 부담·실수 위험이 컸다.
// 이제는 커뮤니티가 만들어 puzzles 테이블에 올린 퍼즐 중 인기 점수(puzzle_popularity_all, 좋아요·
// 리포스트·공유를 결합한 기존 "인기순" 정렬 지표를 그대로 재사용)가 가장 높은 것을, Supabase
// pg_cron이 매일 밤 KST 23:50(다음 날 자정 10분 전)에 서버에서 자동으로 하나 뽑아
// daily_puzzle_picks(supabase-setup.sql 23번 섹션)에 확정해 둔다 — 인기 점수는 계속 바뀌므로,
// 특정 시각에 한 번 스냅샷을 떠 둬야 그날 하루 모든 유저에게 항상 같은 결과가 보장된다. 이
// 클라이언트는 그 결과만 읽어 오면 되고(fetchDailyPuzzlePick), 이미 창작 시점에 genPuzzleTree로
// 만들어진 여러 응수 라인이 퍼즐 데이터(puzzles.data.lines)에 그대로 들어 있으므로 로컬 엔진을
// 다시 돌릴 필요도 없다 — 날짜를 시드로 그 라인 중 하나를 결정적으로 고른다(v0.8.5부터 그 라인 하나만 담는다,
// lib/dailyLine.js). 개발자가 daily_puzzles_dev에 그 날짜의 PGN을 직접 등록해
// 뒀으면(미래 날짜 예약·이벤트용 비상 수단으로 남겨 둠) 자동 선정 대신 그 포지션을 쓴다.
// (v0.8.0, BUG-200) 일일 퍼즐 조회 실패 — "그 날짜 퍼즐 없음"(null)과 구분한다. 예전엔 조회 오류도 null로 삼켜
//  화면이 "없음"과 "실패"를 가르지 못했고(카드가 끝없이 로딩 모양), 일시적 오류의 null이 날짜 캐시에 남아 새로고침 전까지 다시 묻지 않았다.
export class DailyPuzzleFetchError extends Error { constructor(what, cause) { super("daily puzzle fetch failed: " + what); this.name = "DailyPuzzleFetchError"; this.cause = cause; } }
async function fetchDailyPuzzlePick(dateStr) {
  if (!SB_ON) return null;
  try {
    const rows = await sbSelect("daily_puzzle_picks?date=eq." + dateStr + "&select=puzzle_no&limit=1");
    return rows && rows[0] ? rows[0].puzzle_no : null;
  } catch (e) { throw new DailyPuzzleFetchError("pick", e); }
}
async function fetchDailyPuzzleOverride(dateStr) {
  if (!SB_ON) return null;
  try {
    const rows = await sbSelect("daily_puzzles_dev?date=eq." + dateStr + "&select=date,sans,puzzle_ply,opening&limit=1");
    return rows && rows[0] ? rows[0] : null;
  } catch (e) { throw new DailyPuzzleFetchError("override", e); }
}
// (v0.8.5, 사용자 요청) 일일 퍼즐 = 퍼즐 번호 하나 + 그 퍼즐의 라인 하나(lib/dailyLine.js). 예전엔 날짜로 라인을 고른다면서도
//  원래 퍼즐의 라인 전체(lines·tree)를 그대로 담아 일반 풀이 화면으로 열었다. 이제 고른 라인 하나와 시작 국면만 담고
//  전용 화면(app/dailyPuzzle.jsx)에서만 푼다. id는 "daily:날짜", 원래 퍼즐 번호·라인 번호는 srcNo·lineNo.
// (v0.2.7) 테마·풀이 아직 없거나 엔진이 준비되지 않은 예외 상황에서는 그 날짜의 오늘의 퍼즐을 계산할
// 수 없으므로 null을 돌려준다(호출부는 null이면 그 날짜의 퍼즐이 아직 로딩 중/미배정 상태인 것으로 취급한다).
async function resolveDailyPuzzle(dateStr, engine) {
  // (성능) 개발자 오버라이드 조회(sbSelect)와 커뮤니티 선정 결과 조회는 서로 무관한 네트워크 요청이라
  // 동시에 쏴서 왕복 하나만큼 줄인다 — 오버라이드가 있으면 그걸 우선한다(비상/예약용).
  const [override, pickNo] = await Promise.all([fetchDailyPuzzleOverride(dateStr), fetchDailyPuzzlePick(dateStr)]);
  if (override) {
    // (v0.8.3) 개발자 지정 퍼즐도 희생·게임 끝내기처럼 "마지막 수 자체를 찾는" 퍼즐 — 시작 포지션은 그 수 직전(setupSans),
    //  정답 첫 수는 지정한 마지막 수. 게임 끝내기(메이트까지)로 먼저 만들어 보고, 안 되면 기물 희생하기.
    const setupSans = (override.sans || []).slice(0, override.puzzle_ply);
    const firstSan = (override.sans || [])[override.puzzle_ply];
    const opening = override.opening || t("개발자 지정 퍼즐");
    if (!firstSan || !engine || engine.status !== "ready") return null;
    let gen = null, theme = null;
    for (const th of ["checkmate", "sacrifice"]) {
      try { gen = await genPuzzleTree(engine, setupSans, { ...puzzleThemeOpts(th), firstSan }); } catch { gen = null; }
      if (gen && gen.lines && gen.lines.length) { theme = th; break; }
    }
    if (!theme) return null;
    // 카드 미리보기(AnimatedMove)는 시작 국면 직전 수를 움직여 보여준다 — 시작 국면이 setupSans 끝이므로 그 마지막 수.
    return buildDailyLine({ dateStr, lines: treeLinesOf(gen.tree), startSans: setupSans, name: puzzleName(theme, setupSans, firstSan), opening, themes: [theme],
      setupSans: setupSans.slice(0, -1), mistakeSan: setupSans.length ? setupSans[setupSans.length - 1] : null });
  }
  // (v0.5.4 버그 수정, 사용자 제보 "일일 퍼즐이 안 뜬다") 오늘 몫이 비어 있으면(pg_cron 미실행·밤 실행 실패·
  // 후보 소진 등) 기다리기만 하지 않고 서버에 오늘 몫 확정을 요청한다 — 이미 확정돼 있으면 그 값만 돌려준다.
  let no = pickNo;
  if (!no && dateStr === todayStr() && SB_ON) {
    try { no = await sbRpc("daily_puzzle_pick_ensure_today", {}); } catch { no = null; }
  }
  if (!no) return null; // 그 날짜 몫이 없음(지난 날짜이거나 공개 퍼즐이 하나도 없음) — 미배정으로 취급
  let p;
  try { const rows = await sbSelect("puzzles?no=eq." + no + "&select=data,is_public&limit=1"); p = rows && rows[0] ? rows[0].data : null; }
  catch (e) { throw new DailyPuzzleFetchError("puzzle", e); }   // (v0.8.0, BUG-200) puzzleFetch는 오류를 null로 삼키므로 여기선 직접 조회
  if (!p || !p.id || !isSupportedPuzzle(p)) return null;   // (v0.8.3) 없앤 테마만 붙은 옛 퍼즐은 쓰지 않는다
  // 라인은 일반 풀이 화면과 같은 유효 트리(개발자 재생성 > 저장된 tree > 구버전 lines)에서 고른다 — 풀었을 때 원래 퍼즐의 그 라인으로 인정된다.
  // (v0.8.5) FEN 퍼즐(setupSans 없이 fen만)도 받는다 — 예전엔 dailyLineId가 setupSans.join에서 터져 그날 카드가 끝내 "불러오지 못함"이었다(BUG-250).
  const lines = treeLinesOf(puzzleTreeOf(p));
  const pgn = Array.isArray(p.setupSans) && p.setupSans.length > 0;
  return buildDailyLine({ dateStr, lines, startSans: [...(pgn ? p.setupSans : []), ...(p.mistakeSan ? [p.mistakeSan] : [])], fen: pgn ? null : (p.fen || null),
    srcNo: no, srcId: p.id, name: p.name, opening: p.opening, themes: themesOf(p), setupSans: pgn ? p.setupSans : null, mistakeSan: pgn ? p.mistakeSan : null });
}
// (v0.3.1 성능) 캐러셀이 느렸던 원인 — resolveDailyPuzzle은 로컬 체스 엔진으로 genPuzzleTree를
// 실제로 돌리는(수백 ms~수 초) 무거운 계산인데, 날짜별 결과는 시드가 고정돼 있어 전 세계 모든
// 유저에게 항상 완전히 같은 결과가 나온다 — 그런데도 예전엔 이 계산을 매번 "각자의" 브라우저에서
// 처음부터 다시 돌렸다. 캐러셀엔 최근 7일치가 한꺼번에 나열되므로, 하루 지나 새 날짜가 하나
// 추가될 때마다 그 앱을 여는 사람마다 전부 이 무거운 계산을 새로 겪어야 했던 셈. 이제 계산이
// 끝나면 daily_puzzle_cache 테이블에 date를 키로 결과를 올려 두고, 계산 전에 먼저 그 테이블을
// 확인한다 — 이미 누군가(대개 그 날짜가 시작된 직후 가장 먼저 연 사람) 계산해 올려 뒀다면, 이후
// 모든 유저는 로컬 엔진을 아예 돌리지 않고 서버에서 완성된 결과만 받아 온다(단순 REST select라
// 엔진 계산보다 훨씬 빠르다).
async function fetchDailyPuzzleCache(dateStr) {
  if (!SB_ON) return null;
  try {
    const rows = await sbSelect("daily_puzzle_cache?date=eq." + dateStr + "&select=data&limit=1");
    const d = rows && rows[0] ? rows[0].data : null;
    return isDailyLine(d) ? d : null;   // (v0.8.5) 옛 형식(라인 전체를 담던 객체)은 쓰지 않고 다시 만든다
  } catch (e) { throw new DailyPuzzleFetchError("cache", e); }
}
async function saveDailyPuzzleCache(dateStr, pz) {
  if (!SB_ON || !pz) return;
  // (v0.7.0 보안 BUG-111) 표에 직접 쓰지 않고 RPC로 — 로그인 필요, 오늘 전후 날짜만, 이미 있는 날짜는 덮어쓰지 않는다(실패는 무해하게 무시).
  try { await sbRpc("daily_puzzle_cache_put", { p_date: dateStr, p_data: pz }); } catch { }
}
// (v0.2.7) resolveDailyPuzzle(과 위 서버 캐시 조회)은 비동기인 데다 이제 캐러셀에서 여러 날짜를
// 동시에 다뤄야 하므로, 날짜별 결과를 모듈 캐시에 담아 재사용한다(같은 날짜를 다시 열어도 서버
// 조회·엔진 계산을 다시 하지 않음). 서버에도 없고 엔진도 아직 준비되지 않아 계산을 시도조차 못 한
// 경우는 캐시하지 않고 다음 요청 때 다시 시도한다(엔진이 늦게 준비되는 것과 "그 날짜엔 정말 데이터가
// 없는 것"을 구분하기 위함).
const dailyPuzzleResolveCache = new Map(); // dateStr -> Promise<puzzle|null>
export function resolveDailyPuzzleCached(dateStr, engine) {
  if (dailyPuzzleResolveCache.has(dateStr)) return dailyPuzzleResolveCache.get(dateStr);
  const p = fetchDailyPuzzleCache(dateStr).then((cached) => {
    // (v0.5.1 버그 수정, 사용자 제보) daily_puzzle_cache.data는 그 날짜 몫이 처음 계산된 순간의
    // 이름을 스냅샷으로 영구히 담고 있다 — 생성자가 나중에 puzzle_set_name으로 이름을 바꿔도 이
    // 캐시 행 자체는 절대 다시 계산되지 않으므로(날짜별로 딱 한 번만 계산·저장), 캐시가 있는 한
    // "오늘의 퍼즐" 카드는 옛 이름을 그대로 계속 보여준다(puzzleShare 쪽의 되돌림 버그는 위에서
    // 이미 고쳤지만, 이 캐시 자체가 보여주는 값은 별개로 여전히 낡아 있다). 이름만은 puzzles
    // 테이블이 항상 최신 진실 공급원이므로, 캐시를 쓰더라도 이름만 가벼운 puzzleFetch로 다시 얹는다.
    // (v0.8.5) 이름만은 원래 퍼즐(puzzles 테이블)이 최신 진실 공급원이라 가볍게 다시 얹는다. 일일 퍼즐을 puzzles 테이블에
    //  복사해 올리던 puzzleShare는 없앴다(그 복사본이 공개 퍼즐 목록에 섞였다).
    if (cached) {
      if (cached.srcNo == null) return cached;
      return puzzleFetch(cached.srcNo).then((live) => (live && live.name && live.name !== cached.name) ? { ...cached, name: live.name } : cached).catch(() => cached);
    }
    // (v0.5.0 변경) 커뮤니티 선정 경로(daily_puzzle_picks)는 창작 시점에 이미 만들어진 라인을 그대로
    // 쓰므로 로컬 엔진이 필요 없다 — 개발자 오버라이드(daily_puzzles_dev, 드문 경로)만 여전히
    // genPuzzleTree를 돌려야 해서 엔진을 필요로 한다. 엔진이 아직 준비되지 않아 null이 나온 경우는
    // "그 날짜엔 정말 데이터가 없는 것"과 구분할 수 없으니 캐시를 확정하지 않고 다음 요청 때 다시
    // 시도한다(엔진이 준비된 뒤 다시 null이면 그때는 진짜로 그 날짜 데이터가 없는 것으로 확정된다).
    return resolveDailyPuzzle(dateStr, engine).then((pz) => {
      // (v0.2.7 기능) 일반 퍼즐이 onSavePuzzle에서 처음 만들어질 때 puzzleShare로 puzzles 테이블에
      // 업로드되는 것과 똑같이, 오늘의 퍼즐도 계산되는 즉시 같은 puzzleNo(id) 번호로 업로드해 둔다 —
      // 그래야 채팅 "/puzzle 000000" 공유, 퍼즐 탭 "번호로 풀기" 등 다른 퍼즐과 동일한 경로로 오늘의
      // 퍼즐도 찾을 수 있다(같은 날짜는 모든 유저에게 항상 같은 id로 결정적으로 계산되므로, 이미
      // 누군가 올려 둔 데이터를 덮어써도 내용은 동일하다 — puzzleShare의 upsert가 이를 그대로 처리).
      if (pz) saveDailyPuzzleCache(dateStr, pz);
      else if (!engine || engine.status !== "ready") dailyPuzzleResolveCache.delete(dateStr);
      return pz;
    });
  }).catch((e) => {
    // (v0.8.0, BUG-200) 실패한 결과는 캐시에 남기지 않는다 — 다음 요청(다시 시도 버튼·탭 재진입) 때 새로 묻는다.
    if (dailyPuzzleResolveCache.get(dateStr) === p) dailyPuzzleResolveCache.delete(dateStr);
    throw e;
  });
  dailyPuzzleResolveCache.set(dateStr, p);
  return p;
}
export function openingNameOf(moves) {
  let name = null; const lim = Math.min(moves.length, 16);
  for (let i = 1; i <= lim; i++) { const n = effectiveOpeningNameAt(moves.slice(0, i)); if (n) name = n; }
  return name;
}
// (v0.6.8) 칭호 시스템 개편 — 정의·판정은 src/lib/titles.js(순수 모듈), 여기는 배너 디자인과 조건 문구만 맡는다.
//  · 칭호 id는 "계열:단계번호"(예 "solve:3"). 계열은 오프닝 숙련·활동·대국/레이팅·희귀 네 갈래.
//  · 배너는 이미지 파일 없이 코드(SVG·CSS)로 그린다: 에보니 바탕 + 금색 기하 장식 + 이탤릭 세리프. 단계(1~5)가 오를수록 금이 밝아지고, 계열마다 아이콘이 다르다.
export { TITLE_OPENINGS, OPENING_FAMILIES, openingSide, TITLE_SERIES, TITLE_CATEGORIES, titleId, titleDef, seriesOf, validTitleId, sanitizeTitleSet, ALL_TITLE_IDS, titleLabel, achievableTitles, computeTitleMetrics, ccTitleStats, seriesProgress, featuredTitlesFor, sortTitlesByRank, titleRank, FEATURED_TITLE_COUNT } from "../lib/titles.js";
// (v0.8.1, 사용자 요청) 코치 봇 히든 칭호의 아이콘 — 그 봇의 마스코트 그림(사용자 제공 이미지라 파셋 규칙 예외). 다른 아이콘과 같은 속성(size·style)으로 쓴다.
const mascotTitleIcon = (key) => function MascotTitleIcon({ size = 16, style }) {
  const S = Math.round(size * 1.7);
  return <span style={{ display: "inline-flex", width: S, height: S, borderRadius: "50%", overflow: "hidden", flexShrink: 0, background: "radial-gradient(circle at 40% 35%, #FFF6E2, #E9D4AE)", boxShadow: "0 0 0 1.5px rgba(20,11,5,.35)", ...style }}>
    <img src={MASCOT_ART[key]} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 12%", transform: "scale(1.25)", transformOrigin: "50% 20%" }} />
  </span>;
};
const Kokoa = mascotTitleIcon("kokoa_celebrate"), Milku = mascotTitleIcon("milku_great");
const TITLE_ICONS = { Kokoa, Milku, Puzzle, Flame, BookOpen, Heart, Users, Coins, Trophy, Target, Swords, TrendingUp, Zap, Crown, Rocket, Hourglass, Sun, Moon, Sword, Handshake, MoonStar, Compass, Library, Medal, Gem, Star, Timer, Clock, ChevronsUp };
// 조건 문구 — 지표마다 한 줄. 오프닝은 퍼즐 해결과 chess.com 플레이를 함께 요구하므로 따로 처리한다.
function titleCondText(def) {
  const s = def.series, n = fmtFull(def.min);
  const pre = "";
  switch (s.metric) {
    case "opening": return t("{0}퍼즐 {1}개 해결 + chess.com {2}회 플레이 필요", "", n, fmtFull(def.ccMin));
    case "solved": return pre + t("퍼즐 {0}개 해결", n);
    case "dailyBest": return pre + t("일일 퍼즐 {0}일 연속 해결", n);
    case "unlocked": return pre + t("오프닝 도감 {0}개 해금", n);
    case "community": return pre + t("퍼즐 좋아요, 리포스트 {0}회", n);
    case "friends": return pre + t("친구 {0}명", n);
    case "coins": return pre + t("OC 코인 {0}개 보유", n);
    case "tierIndex": return t("{0} 티어 달성", TIERS[def.min] ? TIERS[def.min].label : "");
    case "puzzleRating": return pre + t("퍼즐 레이팅 {0} 달성", n);
    case "ccPlayed": return pre + t("chess.com 대국 {0}판 플레이", n);
    case "ccWins": return pre + t("chess.com 승리 {0}회", n);
    case "ccBestRating": return pre + t("chess.com 최고 레이팅 {0} 달성", n);
    case "ccWinStreak": return pre + t("chess.com {0}연승", n);
    case "ccMates": return pre + t("체크메이트로 {0}회 승리", n);
    case "ccQuickWins": return pre + t("30수 이내 승리 {0}회", n);
    case "ccLongWins": return pre + t("60수 이상 장기전 승리 {0}회", n);
    case "ccWhiteWins": return pre + t("백으로 {0}회 승리", n);
    case "ccBlackWins": return pre + t("흑으로 {0}회 승리", n);
    case "ccGiantWins": return pre + t("레이팅 100 이상 높은 상대에게 {0}회 승리", n);
    case "ccDraws": return pre + t("무승부 {0}회", n);
    case "ccNight": return pre + t("새벽(0~5시) 대국 {0}판", n);
    case "botKokoaWins": return pre + t("KOKOA 봇에게 승리");
    case "botMilkuWins": return pre + t("MILKU 봇에게 승리");
    case "ccOpenings": return pre + t("서로 다른 오프닝 {0}가지 플레이", n);
    case "ccTopOpening": return pre + t("한 오프닝으로 {0}판 플레이", n);
    case "ccBlitzWins": return pre + t("chess.com 블리츠 승리 {0}회", n);
    case "ccRapidWins": return pre + t("chess.com 래피드 승리 {0}회", n);
    case "ccPromos": return pre + t("폰 승격 대국 {0}판", n);
    case "titlesEarned": return pre + t("칭호 {0}개 획득", n);
    default: return "";
  }
}
// 계열 하나를 나타내는 작은 마름모 엠블럼(업적 왼쪽 목록용): 오프닝은 국기·이니셜, 나머지는 계열 아이콘.
export function SeriesGlyph({ series, size = 30, masked = false }) {
  const rid = useId().replace(/[^a-zA-Z0-9]/g, ""), Icon = TITLE_ICONS[series.icon] || Star, isOp = series.cat === "opening";
  return (
    <span style={{ position: "relative", flexShrink: 0, width: size, height: size, display: "inline-flex", alignItems: "center", justifyContent: "center" }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute", inset: 0 }}>
        {/* (v0.7.5, 사용자 요청) 파셋 규칙: 윤곽선 대신 네 면의 금테(왼쪽 위가 밝고 오른쪽 아래가 어둡다) */}
        <path d="M50 12 L88 50 L50 88 L12 50 Z" fill={isOp ? FACET_GOLD.l2 : "rgba(0,0,0,.35)"} />
        <path d="M6 50 L50 6 L50 12.5 L12.5 50Z" fill={FACET_GOLD.l1} /><path d="M50 6 L94 50 L87.5 50 L50 12.5Z" fill={FACET_GOLD.l3} />
        <path d="M94 50 L50 94 L50 87.5 L87.5 50Z" fill={FACET_GOLD.base} /><path d="M50 94 L6 50 L12.5 50 L50 87.5Z" fill={FACET_GOLD.l4} />
        <path d="M14 47 L47 14 L47 17 L17 47Z" fill={FACET_GOLD.hi} opacity=".8" />
        {isOp && <OpeningEmblem seriesKey={series.key} clipId={"sk" + rid} textFill="#F6E3A6" />}
      </svg>
      {!isOp && (masked ? <span style={{ position: "relative", color: "#E3C477", fontWeight: 900, fontSize: Math.round(size * 0.46), lineHeight: 1 }}>?</span> : (hasTitlePieceGlyph(series.key) ? <TitlePieceIcon seriesKey={series.key} size={Math.round(size * 0.5)} color="#E3C477" style={{ position: "relative" }} /> : <Icon size={Math.round(size * 0.42)} color="#E3C477" strokeWidth={2.2} style={{ position: "relative", display: "block" }} />))}
    </span>
  );
}
// 칭호 글자 표시: 오프닝 이름(Italian Game 등)은 영어 그대로 두고, 그 밖의 계열 이름·칭호 이름은 모두 선택한 언어로 보여 준다.
//  데이터(lib/titles.js)에는 한국어 원문을 키로 두고 여기서 t()로 옮긴다. 오프닝 계열의 5단계 이름(초급~그랜드마스터)도 같은 방식.
//  번역 표는 언어가 바뀌면 페이지를 다시 불러오므로(setLang) 처음 쓸 때 한 번만 만든다. 새 칭호 글자를 더하면 아래 표에도 t("원문")을 추가할 것(check-titles가 확인).
let _titleTextMap = null;
const titleTextMap = () => _titleTextMap || (_titleTextMap = {
  "퍼즐 솔버": t("퍼즐 솔버"),
  "데일리 스트릭": t("데일리 스트릭"),
  "오프닝 라이브러리": t("오프닝 라이브러리"),
  "커뮤니티": t("커뮤니티"),
  "소셜 서클": t("소셜 서클"),
  "보물창고": t("보물창고"),
  "티어": t("티어"),
  "퍼즐 레이팅": t("퍼즐 레이팅"),
  "플레이 로그": t("플레이 로그"),
  "승리": t("승리"),
  "피크 레이팅": t("피크 레이팅"),
  "연승": t("연승"),
  "체크메이트": t("체크메이트"),
  "전격전": t("전격전"),
  "지구력": t("지구력"),
  "백의 길": t("백의 길"),
  "흑의 길": t("흑의 길"),
  "거인 사냥꾼": t("거인 사냥꾼"),
  "피스메이커": t("피스메이커"),
  "올빼미": t("올빼미"),
  "탐험가": t("탐험가"),
  "외길 인생": t("외길 인생"),
  "나이트의 해": t("나이트의 해"),
  "완벽주의자": t("완벽주의자"),
  "퍼즐 신동": t("퍼즐 신동"),
  "컬렉터": t("컬렉터"),
  "루키": t("루키"),
  "전술가": t("전술가"),
  "문제 해결사": t("문제 해결사"),
  "퍼즐 달인": t("퍼즐 달인"),
  "퍼즐 전설": t("퍼즐 전설"),
  "워밍업": t("워밍업"),
  "주간 단골": t("주간 단골"),
  "2주 연속": t("2주 연속"),
  "먼슬리 루틴": t("먼슬리 루틴"),
  "이터널 플레임": t("이터널 플레임"),
  "책장 넘기기": t("책장 넘기기"),
  "책벌레": t("책벌레"),
  "아키비스트": t("아키비스트"),
  "학자": t("학자"),
  "대사서": t("대사서"),
  "뉴페이스": t("뉴페이스"),
  "서포터즈": t("서포터즈"),
  "치어리더": t("치어리더"),
  "후원자": t("후원자"),
  "앰배서더": t("앰배서더"),
  "버디": t("버디"),
  "트리오": t("트리오"),
  "스쿼드": t("스쿼드"),
  "모임": t("모임"),
  "인플루언서": t("인플루언서"),
  "푼돈": t("푼돈"),
  "저축가": t("저축가"),
  "뱅커": t("뱅커"),
  "타이쿤": t("타이쿤"),
  "용의 보물": t("용의 보물"),
  "브론즈 등반가": t("브론즈 등반가"),
  "실버 등반가": t("실버 등반가"),
  "골드 등반가": t("골드 등반가"),
  "다이아몬드 등반가": t("다이아몬드 등반가"),
  "그랜드마스터 승천자": t("그랜드마스터 승천자"),
  "떠오르는 별": t("떠오르는 별"),
  "날카로운 눈": t("날카로운 눈"),
  "예리한 감각": t("예리한 감각"),
  "엘리트": t("엘리트"),
  "신동": t("신동"),
  "신참": t("신참"),
  "단골": t("단골"),
  "베테랑": t("베테랑"),
  "노력파": t("노력파"),
  "마라토너": t("마라토너"),
  "퍼스트 블러드": t("퍼스트 블러드"),
  "승자": t("승자"),
  "정복자": t("정복자"),
  "군벌": t("군벌"),
  "멈출 수 없는": t("멈출 수 없는"),
  "등반가": t("등반가"),
  "도전자": t("도전자"),
  "챌린저": t("챌린저"),
  "전문가": t("전문가"),
  "마스터 클래스": t("마스터 클래스"),
  "모멘텀": t("모멘텀"),
  "불타는 중": t("불타는 중"),
  "폭주": t("폭주"),
  "저거너트": t("저거너트"),
  "무적": t("무적"),
  "피니셔": t("피니셔"),
  "클로저": t("클로저"),
  "집행자": t("집행자"),
  "암살자": t("암살자"),
  "저승사자": t("저승사자"),
  "기습": t("기습"),
  "날쌘 손": t("날쌘 손"),
  "번개": t("번개"),
  "폭풍": t("폭풍"),
  "빛의 속도": t("빛의 속도"),
  "긴 승부": t("긴 승부"),
  "인내심": t("인내심"),
  "강철 의지": t("강철 의지"),
  "마라톤": t("마라톤"),
  "불멸의 대국": t("불멸의 대국"),
  "퍼스트 무버": t("퍼스트 무버"),
  "이니셔티브": t("이니셔티브"),
  "템포": t("템포"),
  "지배": t("지배"),
  "새벽빛": t("새벽빛"),
  "맞받아치기": t("맞받아치기"),
  "수비수": t("수비수"),
  "기다리는 사냥꾼": t("기다리는 사냥꾼"),
  "밤의 군림": t("밤의 군림"),
  "이클립스": t("이클립스"),
  "언더독": t("언더독"),
  "업셋": t("업셋"),
  "자이언트 킬러": t("자이언트 킬러"),
  "용 사냥꾼": t("용 사냥꾼"),
  "다윗": t("다윗"),
  "휴전": t("휴전"),
  "외교관": t("외교관"),
  "협상가": t("협상가"),
  "스테일메이트 현자": t("스테일메이트 현자"),
  "평정심": t("평정심"),
  "자정 너머": t("자정 너머"),
  "개척자": t("개척자"),
  "한 우물": t("한 우물"),
  "멈추지 않는 습관": t("멈추지 않는 습관"),
  "무결점": t("무결점"),
  "인간을 넘어서": t("인간을 넘어서"),
  "큐레이터": t("큐레이터"),
  "감정가": t("감정가"),
  "완성주의자": t("완성주의자"),
  "명예의 전당": t("명예의 전당"),
  "블리츠 러시": t("블리츠 러시"),
  "퀵 스타트": t("퀵 스타트"),
  "스피드스터": t("스피드스터"),
  "플래시": t("플래시"),
  "타임 브레이커": t("타임 브레이커"),
  "블리츠 킹": t("블리츠 킹"),
  "래피드 클래식": t("래피드 클래식"),
  "페이스 메이커": t("페이스 메이커"),
  "메트로놈": t("메트로놈"),
  "클래식 장인": t("클래식 장인"),
  "래피드 거장": t("래피드 거장"),
  "래피드 황제": t("래피드 황제"),
  "프로모션 마스터": t("프로모션 마스터"),
  "폰 러너": t("폰 러너"),
  "라이징 폰": t("라이징 폰"),
  "퀸 메이커": t("퀸 메이커"),
  "사령관": t("사령관"),
  "폰 스톰": t("폰 스톰"),
  "무패 가도": t("무패 가도"),
  "무패": t("무패"),
  "정점": t("정점"),
  "정상": t("정상"),
  "깊은 숲의 안내인": t("깊은 숲의 안내인"),
  "2+2=5": "2+2=5",   // 숫자·기호뿐이라 모든 언어에서 그대로
  "체스의 정점": t("체스의 정점"),
  "+120": "+120",
});
// 히든 칭호 계열은 하나도 못 얻었으면 이름을 "???"로 가린다(earnedCount = 그 계열에서 얻은 칭호 수).
export function seriesDisplayLabel(series, earnedCount) { return series.cat === "rare" && !earnedCount ? "???" : seriesLabelText(series); }
// (v0.7.8, 사용자 요청) 한국어 화면은 다듬은 칭호 표기(lib/titleKoText.js)로 — 원문은 저장·번역 키로 남겨 다른 언어 번역은 그대로 쓴다
const koTitle = (s) => (lang === "ko" ? (KO_TITLE_TEXT[s] || s) : null);
export function seriesLabelText(series) { return series.cat === "opening" ? series.label : (koTitle(series.label) || titleTextMap()[series.label] || series.label); }
export function titleNameText(def) {
  if (def.series.cat !== "opening") return koTitle(def.name) || titleTextMap()[def.name] || def.name;
  if (lang === "ko") return KO_OPENING_TIERS[def.tier - 1];
  return [t("초급"), t("중급"), t("상급"), t("마스터"), t("그랜드마스터")][def.tier - 1];
}
// 업적 4분류 이름 — key: opening | activity | game | rare
const TITLE_CATEGORY_SRC = { opening: "오프닝 숙련", activity: "활동", game: "대국, 레이팅", rare: "히든 칭호" };
export const titleCategoryText = (key) => {
  const src = TITLE_CATEGORY_SRC[key] || key;
  if (lang === "ko") return KO_TITLE_CATEGORY[src] || src;
  return { opening: t("오프닝 숙련"), activity: t("활동"), game: t("대국, 레이팅"), rare: t("히든 칭호") }[key] || src;
};
// 단계별 윤곽 모양: 1단계는 네 모서리를 살짝 깎은 판, 2단계는 두 모서리, 3~5단계는 네 모서리를 크게 깎은 모양. 4·5단계는 같은 모양에 바깥 장식(모서리 쇠장식·옆 끝 마름모·왕관)을 더한다.
const TITLE_BORDER_W = [1, 1.5, 2, 2.5, 3];
const TITLE_PIECE = ["P", "N", "B", "R", "Q"];   // 단계가 오를수록 큰 기물이 중심부 바탕에 흐리게 깔린다(희귀는 킹)
function titleShape(shapeTier, c) {
  const p = (x) => `${x}px`, e = (x) => `calc(100% - ${x}px)`;
  if (shapeTier === 2) return `polygon(0 0, ${e(c)} 0, 100% ${p(c)}, 100% 100%, ${p(c)} 100%, 0 ${e(c)})`;
  return `polygon(${p(c)} 0, ${e(c)} 0, 100% ${p(c)}, 100% ${e(c)}, ${e(c)} 100%, ${p(c)} 100%, 0 ${e(c)}, 0 ${p(c)})`;
}
const TITLE_SHAPE_CUT = [0, 5, 11, 12];
const fmtCompactN = (n) => (n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + "k" : fmtFull(n));
export const TITLE_SCALE = 0.75;   // 칭호 배지 크기(v0.7.3) — 바꾸려면 여기 한 곳만
export function TitleBadge({ id, earned = true, equipped = false, progress = null, progress2 = null, onEquip, compact = false, locked = false, fresh = false, onSeen, noPeek = false, spot = false }) {
  const def = titleDef(id);
  // 해금 진척도: 안 얻은 칭호는 항상(좌하단 조건 + 우측 게이지), 얻은 칭호는 꾹 누르거나 왼쪽으로 밀면 잠깐 보인다.
  const [peek, setPeek] = useState(false);
  const [pressing, setPressing] = useState(false);   // 누르는 동안 배너와 윤곽선 장식이 함께 살짝 작아진다
  const peekT = useRef(null), lpT = useRef(null), press = useRef(null), longRef = useRef(false), rootRef = useRef(null);
  // 새로 얻은 칭호(fresh)는 처음엔 꺼진 모습이다가, 화면에 60% 이상 보이면 켜지며 업적 달성 연출이 한 번 재생된다.
  const [lit, setLit] = useState(!fresh);
  const onSeenRef = useRef(onSeen); onSeenRef.current = onSeen;
  useEffect(() => () => { clearTimeout(peekT.current); clearTimeout(lpT.current); }, []);
  useEffect(() => {
    if (!fresh) { setLit(true); return undefined; }
    setLit(false);
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") { setLit(true); if (onSeenRef.current) onSeenRef.current(id); return undefined; }
    let t1, t2;
    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting && x.intersectionRatio >= 0.6)) { io.disconnect(); t1 = setTimeout(() => setLit(true), 250); t2 = setTimeout(() => { if (onSeenRef.current) onSeenRef.current(id); }, 2800); } }, { threshold: [0.6] });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(t1); };
  }, [fresh, id]);
  if (!def) return null;
  // (v0.6.9) 히든 칭호(희귀 갈래)는 얻기 전까지 이름·아이콘도 "???"로 가린다.
  const hiddenLock = def.series.cat === "rare" && !(earned && lit);
  const labelText = hiddenLock ? "???" : seriesLabelText(def.series);
  const nameText = hiddenLock ? "???" : titleNameText(def);
  const showPeek = () => { setPeek(true); clearTimeout(peekT.current); peekT.current = setTimeout(() => setPeek(false), 3200); };
  const onDown = (e) => { setPressing(true); press.current = { x: e.clientX, y: e.clientY }; longRef.current = false; clearTimeout(lpT.current); if (earned && !noPeek) lpT.current = setTimeout(() => { longRef.current = true; showPeek(); }, 450); };
  const onMove = (e) => {
    const s = press.current; if (!s || !earned || noPeek) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.hypot(dx, dy) > 10) clearTimeout(lpT.current);
    if (dx < -28 && Math.abs(dy) < 24) { clearTimeout(lpT.current); press.current = null; longRef.current = true; showPeek(); }
  };
  const onUp = () => { setPressing(false); clearTimeout(lpT.current); press.current = null; };
  const handleClick = () => { if (longRef.current) { longRef.current = false; return; } if (earned && lit && onEquip) onEquip(id); };
  const lookEarned = earned && lit;
  // (v0.6.8 디자인) 어두운 에보니 바탕 + 금색 기하 장식 + 이탤릭 세리프. 단계가 오를수록 금이 밝아지고 윤곽선이 두껍고 복잡해지며, 5단계는 엠블럼이 금으로 꽉 차고 중심부 기물이 움직인다.
  const tierIdx = def.tier - 1, many = def.series.mins.length > 1, rare = def.rare;
  const decoTier = rare ? 5 : def.tier;   // 바깥 장식·중심부 연출 단계
  const shapeTier = Math.min(3, decoTier);
  const GOLD = [["#9A7A3A", "#6E5424"], ["#C09A4C", "#8A6C2F"], ["#DDB968", "#A8842F"], ["#F3DFAE", "#C49A50"], ["#FFF3C9", "#E8BE55"]][rare ? 4 : tierIdx];
  const g0 = GOLD[0], g1 = GOLD[1];
  const accent = seriesAccent(def.series.key), mixHex = (a, b, k) => { const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16)); return "#" + pa.map((v, i) => Math.round(v * k + pb[i] * (1 - k)).toString(16).padStart(2, "0")).join(""); };
  const bgA = mixHex(accent, "#140B05", rare ? 0.62 : 0.5), bgB = "#140B05";   // 계열 포인트 색이 왼쪽에서 은은하게 번져 어두운 바탕으로 사라진다
  const isOpening = def.series.cat === "opening";
  const H = compact ? 64 : 78, ISZ = compact ? 16 : 20;
  const bw = TITLE_BORDER_W[decoTier - 1] + (equipped ? 1 : 0), cut = TITLE_SHAPE_CUT[shapeTier] || 4;
  const uid = "tb" + id.replace(/[^a-z0-9]/gi, "_") + (compact ? "c" : "n");
  const Icon = TITLE_ICONS[def.series.icon] || Star;
  const filled = tierIdx >= 3 || rare;   // 4·5단계와 희귀는 엠블럼 안쪽을 금으로 채운다
  // 해금 진척도
  const nowV = progress == null ? 0 : progress;
  const ratio = lookEarned ? 1 : isOpening ? Math.min(1, nowV / def.min, (progress2 == null ? 0 : progress2) / def.ccMin) : Math.min(1, nowV / def.min);
  const gaugeLabel = isOpening ? Math.floor(ratio * 100) + "%" : (def.series.metric === "tierIndex" ? "" : fmtCompactN(Math.min(nowV, def.min)) + "/" + fmtCompactN(def.min));
  // (v0.6.9) 히든 칭호(희귀 갈래)는 얻기 전까지 해금 조건과 게이지를 숨기고 "히든 칭호"라고만 표시한다.
  const condShort = hiddenLock ? t("히든 칭호") : isOpening ? t("퍼즐 {0}개 + chess.com {1}회", fmtFull(def.min), fmtFull(def.ccMin)) : titleCondText(def);
  const showProg = !lookEarned || peek;
  // 오른쪽 기하 장식: 기울어진 평행사변형(빗금) 묶음 — 단계 수만큼, 그리고 은은한 동심원
  const bars = []; const nb = rare ? 5 : def.tier;
  for (let i = 0; i < nb; i++) { const x = 118 - i * 15; bars.push(<path key={"b" + i} d={`M${x} ${H} L${x + 22} 0 L${x + 28} 0 L${x + 6} ${H} Z`} fill={`url(#${uid}g)`} opacity={0.14 + i * 0.07} />); }
  const lattice = [];
  [16, 28, 40, 52].forEach((r, i) => lattice.push(<circle key={"c" + i} cx="146" cy={H / 2} r={r} fill="none" stroke={g0} strokeWidth="1" opacity={0.3 - i * 0.05} />));
  const pips = []; if (many) for (let i = 0; i < def.series.mins.length; i++) { const px = 82 + i * 11, py = 9; pips.push(<g key={"p" + i} opacity={i <= tierIdx ? 1 : 0.32}><FacetDiamond cx={px + 3} cy={py + 3} r={4.2} R={facetRamp(i <= tierIdx ? mixHex(g0, g1, 0.4) : "#6E5A3A")} gem={i <= tierIdx} /></g>); }   // (v0.7.5) 파셋 마름모 — 빈 단계는 어둡고 흐리게
  const pieceSz = Math.round(H * 0.95);
  const pieceColor = isOpening ? openingSide(def.series.key) : "w";   // 오프닝을 두는 진영의 기물 색
  const sparks = [[-14, -22], [18, -26], [34, 8], [-30, 12], [6, 26], [26, -8]];
  const badge = (
    <div ref={rootRef} data-title-id={id} style={{ position: "relative", width: "100%", boxSizing: "border-box", padding: "5px 6px", transform: pressing ? "scale(.95)" : "none", transition: "transform .12s ease", ...(spot ? { animation: "titleFindShake .6s ease-in-out 5" } : null) }}>
      {spot && <span aria-hidden="true" style={{ position: "absolute", inset: 2, borderRadius: 8, pointerEvents: "none", zIndex: 8, animation: "titleUnlockRing 1.3s ease-out 3" }} />}
      <div onClick={handleClick} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp} role="button" aria-label={labelText + " " + nameText}
        style={{ position: "relative", height: H, width: "100%", cursor: "pointer", touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none", clipPath: titleShape(shapeTier, cut), background: `linear-gradient(115deg,${g0},${g1} 55%,${g0})`, filter: lookEarned ? "none" : "grayscale(1)", opacity: lookEarned ? 1 : (locked ? 0.4 : 0.6), transition: "filter .7s ease, opacity .7s ease", animation: fresh && lit ? "titleUnlockPop .9s ease-out" : undefined }}>
        <div style={{ position: "absolute", inset: bw, clipPath: titleShape(shapeTier, Math.max(1, cut - bw * 0.8)), background: `linear-gradient(110deg,${bgA},${bgB} 72%)`, overflow: "hidden", display: "flex", alignItems: "center" }}>
          {/* 중심부 체스판 무늬(은은하게) + 진영 색 기물 실루엣. 5단계는 체스판 칸이 금색으로 번갈아 빛난다. */}
          <div aria-hidden="true" style={{ position: "absolute", inset: 0, backgroundImage: "conic-gradient(rgba(255,240,200,.05) 25%, transparent 0 50%, rgba(255,240,200,.05) 0 75%, transparent 0)", backgroundSize: "30px 30px", WebkitMaskImage: "linear-gradient(90deg, transparent 18%, #000 55%, transparent 100%)", maskImage: "linear-gradient(90deg, transparent 18%, #000 55%, transparent 100%)", pointerEvents: "none" }} />
          {decoTier === 5 && lookEarned && [0, 1].map((k) => (
            <div key={k} aria-hidden="true" style={{ position: "absolute", inset: 0, backgroundImage: k ? "conic-gradient(rgba(255,205,100,.34) 25%, transparent 0 50%, rgba(255,205,100,.34) 0 75%, transparent 0)" : "conic-gradient(transparent 25%, rgba(255,205,100,.34) 0 50%, transparent 0 75%, rgba(255,205,100,.34) 0)", backgroundSize: "30px 30px", WebkitMaskImage: "linear-gradient(90deg, transparent 18%, #000 55%, transparent 100%)", maskImage: "linear-gradient(90deg, transparent 18%, #000 55%, transparent 100%)", pointerEvents: "none", opacity: 0, animation: `titleBoardGlow 3.6s ease-in-out ${k * 1.8}s infinite` }} />
          ))}
          <div aria-hidden="true" style={{ position: "absolute", right: compact ? 82 : 98, bottom: -2, width: pieceSz, display: "flex", justifyContent: "center", opacity: pieceColor === "b" ? 0.5 : (decoTier === 5 ? 0.2 : 0.13), ...(decoTier === 5 && lookEarned ? { animation: `titleQueenGlow 3.6s ease-in-out infinite` } : null), filter: pieceColor === "b" ? "sepia(.5) brightness(.85) drop-shadow(0 0 2px rgba(255,225,140,.6))" : "sepia(1) saturate(1.8) brightness(1.15)", pointerEvents: "none" }}>
            <PieceGlyph type={decoTier === 5 ? "Q" : TITLE_PIECE[tierIdx]} color={pieceColor} size={pieceSz} pieceSkin="classic" />
          </div>
          <svg width="150" height={H} viewBox={`0 0 150 ${H}`} style={{ position: "absolute", right: 0, top: 0, pointerEvents: "none" }} aria-hidden="true">
            <defs><linearGradient id={uid + "g"} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={GOLD[0]} /><stop offset="1" stopColor={GOLD[1]} /></linearGradient></defs>
            {lattice}{bars}{pips}
          </svg>
          {/* 왼쪽 엠블럼: 금 마름모 테두리 + 오프닝 국기·이니셜 / 계열 아이콘 */}
          <div style={{ position: "relative", flexShrink: 0, width: H, height: H, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width={H} height={H} viewBox="0 0 100 100" style={{ position: "absolute", inset: 0 }} aria-hidden="true">
              <defs><linearGradient id={uid + "e"} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={GOLD[0]} /><stop offset="1" stopColor={GOLD[1]} /></linearGradient></defs>
              <path d="M50 8 L92 50 L50 92 L8 50 Z" fill={isOpening || filled ? `url(#${uid}e)` : "rgba(0,0,0,.35)"} stroke={`url(#${uid}e)`} strokeWidth="3.4" />
              {isOpening ? <OpeningEmblem seriesKey={def.series.key} clipId={uid + "k"} textFill={tierIdx < 2 ? "#E6C77A" : "#F6E3A6"} />
                : <path d="M50 20 L80 50 L50 80 L20 50 Z" fill="none" stroke={filled ? "rgba(20,11,5,.45)" : g0} strokeWidth="1.6" opacity={filled ? 1 : 0.55} />}
              {isOpening && <path d="M50 12 L88 50 L50 88 L12 50 Z" fill="none" stroke="rgba(20,11,5,.5)" strokeWidth="1.4" />}
            </svg>
            {!isOpening && <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", color: filled ? (rare ? "#5E0F1A" : "#2B1A0B") : GOLD[0] }}>{locked ? <Lock size={ISZ} /> : hiddenLock ? <span style={{ fontSize: ISZ + 2, fontWeight: 900, lineHeight: 1, fontFamily: SEQ_FONT }}>?</span> : (hasTitlePieceGlyph(def.series.key) ? <TitlePieceIcon seriesKey={def.series.key} size={Math.round(ISZ * 1.2)} color={filled ? (rare ? "#7A1A26" : "#4A2E12") : GOLD[0]} /> : <Icon size={ISZ} strokeWidth={2.3} />)}</div>}
            {isOpening && locked && <div style={{ position: "relative", color: "#fff", background: "rgba(0,0,0,.45)", borderRadius: 999, padding: 3, display: "flex" }}><Lock size={ISZ - 4} /></div>}
          </div>
          {/* 이름: 계열 이름(크게, 이탤릭) 아래에 칭호 이름(작게, 자간). 진척도 줄이 보일 때는 위쪽으로 붙는다. */}
          <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "center", gap: compact ? 2 : 3, minWidth: 0, flex: 1, height: "100%", boxSizing: "border-box", paddingRight: compact ? 50 : 76, opacity: showProg ? 0.12 : 1, transition: "opacity .22s ease" }}>
            <span title={labelText} style={{ fontFamily: SEQ_FONT, fontStyle: "italic", fontWeight: 700, fontSize: (compact ? 13.5 : 17) - Math.max(0, labelText.length - 13) * (compact ? 0.32 : 0.4), lineHeight: 1.12, letterSpacing: ".02em", color: T.ivoryHi, textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textShadow: "0 1px 2px rgba(0,0,0,.6)" }}>{labelText}</span>
            <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              <span title={nameText} style={{ fontFamily: SEQ_FONT, fontStyle: "italic", fontWeight: 700, fontSize: compact ? 10 : 12, letterSpacing: ".08em", color: tierIdx < 2 && !rare ? "#D0AC5E" : GOLD[0], textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{nameText}</span>
            </span>
          </div>
          {/* 해금 조건 + 진척도 게이지: 기존 요소의 위치는 그대로 두고, 엠블럼 오른쪽 전체에 검은 반투명 판을 덮은 뒤 그 위에 조건(왼쪽)과 게이지(오른쪽)만 띄운다.
              안 얻은 칭호는 항상, 얻은 칭호는 꾹 누르거나 왼쪽으로 밀 때 잠깐. */}
          <div style={{ position: "absolute", top: 0, bottom: 0, left: H, right: 0, zIndex: 6, display: "flex", alignItems: "center", gap: 8, padding: compact ? "0 12px 0 8px" : "0 16px 0 10px", boxSizing: "border-box", background: "rgba(0,0,0,.7)", opacity: showProg ? 1 : 0, transition: "opacity .22s ease", pointerEvents: "none" }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: compact ? 10 : 11.5, fontWeight: 800, lineHeight: 1.3, color: "#F3E2B4", textShadow: "0 1px 2px rgba(0,0,0,.8)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{condShort}</span>
            {!hiddenLock && <span style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
              {gaugeLabel && <span style={{ fontSize: compact ? 9 : 10, fontWeight: 800, color: g0, fontVariantNumeric: "tabular-nums" }}>{gaugeLabel}</span>}
              <span style={{ position: "relative", width: compact ? 58 : 80, height: 6, borderRadius: 3, background: "rgba(255,255,255,.14)", boxShadow: `inset 0 0 0 1px ${g1}99`, overflow: "hidden" }}>
                <span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: Math.max(ratio > 0 ? 6 : 0, ratio * 100) + "%", borderRadius: 3, background: `linear-gradient(90deg,${g1},${g0})`, transition: "width .5s ease" }} />
              </span>
            </span>}
          </div>
          {decoTier === 5 && lookEarned && !rare && <span className="gm-board-shine" style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />}
          {equipped && <span style={{ position: "absolute", right: 12, bottom: 4, fontSize: 9, fontWeight: 900, letterSpacing: ".06em", color: "#2B1A0B", background: `linear-gradient(180deg,${GOLD[0]},${GOLD[1]})`, borderRadius: 4, padding: "1px 6px", pointerEvents: "none", opacity: showProg ? 0 : 1 }}>{t("장착됨")}</span>}
          {/* 업적 달성 연출: 금빛 섬광 + "업적 달성" 문구(한 번) */}
          {fresh && lit && (<>
            <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "radial-gradient(60% 120% at 30% 50%, rgba(255,240,190,.9), rgba(255,215,110,.35) 55%, transparent 80%)", animation: "titleUnlockFlash 1.4s ease-out forwards", pointerEvents: "none" }} />
            <span style={{ position: "absolute", left: "50%", top: "50%", marginLeft: -52, marginTop: -11, width: 104, height: 22, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", gap: 5, background: "linear-gradient(180deg,#FFF3C9,#E3B84A)", color: "#3A2208", fontSize: 11, fontWeight: 900, letterSpacing: ".04em", boxShadow: "0 2px 10px rgba(0,0,0,.5)", animation: "titleUnlockText 2.1s ease-out forwards", pointerEvents: "none", opacity: 0 }}><Trophy size={12} strokeWidth={2.6} />{t("업적 달성")}</span>
          </>)}
        </div>
      </div>
      {decoTier >= 4 && (
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", filter: lookEarned ? "none" : "grayscale(1)", opacity: lookEarned ? 1 : 0.5 }}>
          {/* 양옆 끝 마름모 */}
          {/* (v0.7.5, 사용자 요청) 파셋 규칙: 네 면 마름모(components/facetIcons.jsx) */}
          {[0, 1].map((r) => { const z = decoTier === 5 ? 13 : 10; return <svg key={"f" + r} width={z} height={z} viewBox="0 0 20 20" style={{ position: "absolute", top: "50%", [r ? "right" : "left"]: -z * 0.18, marginTop: -z / 2, filter: "drop-shadow(0 0 1px rgba(20,11,5,.8))" }}><FacetDiamond cx={10} cy={10} r={9} R={facetRamp(mixHex(g0, g1, 0.4))} /></svg>; })}
          {decoTier === 5 && (<>
            {/* 위쪽 가운데 왕관 + 아래쪽 가운데 마름모 */}
            {(() => { const R = facetRamp(mixHex(g0, g1, 0.4)); return (
              <svg width="34" height="10" viewBox="0 0 34 10" style={{ position: "absolute", top: -2, left: "50%", marginLeft: -17, filter: "drop-shadow(0 0 1px rgba(20,11,5,.85))" }}>
                {/* 승자 왕관과 같은 짜임: 왼쪽 위에서 빛을 받는 네 면 + 밑단 + 꼭대기 구슬 */}
                <path d="M1 8 L5 2 L11 6 V8Z" fill={R.l2} /><path d="M11 8 V6 L17 0 V8Z" fill={R.l1} /><path d="M17 0 L23 6 V8 H17Z" fill={R.l3} /><path d="M23 8 V6 L29 2 L33 8Z" fill={R.l4} />
                <path d="M1 8 H33 L32.4 10 H1.6Z" fill={R.base} /><path d="M17 3.2 L18.2 5 L17 6.8 L15.8 5Z" fill={R.hi} />
                <circle cx="5" cy="2" r="1.1" fill={R.gem} /><circle cx="17" cy="0.9" r="1.2" fill={R.gem} /><circle cx="29" cy="2" r="1.1" fill={R.gem} />
              </svg>); })()}
            <svg width="9" height="9" viewBox="0 0 20 20" style={{ position: "absolute", bottom: -2, left: "50%", marginLeft: -4.5 }}><FacetDiamond cx={10} cy={10} r={9} R={facetRamp(mixHex(g0, g1, 0.4))} gem={false} /></svg>
          </>)}
        </div>
      )}
      {fresh && lit && (
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          <span style={{ position: "absolute", inset: -2, borderRadius: 8, animation: "titleUnlockRing 1.3s ease-out forwards" }} />
          {sparks.map(([dx, dy], i) => <Sparkles key={i} size={11 + (i % 3) * 3} style={{ position: "absolute", left: 18 + i * 14 + "%", top: "50%", color: "#FFE9A8", "--dx": dx + "px", "--dy": dy + "px", animation: `titleSpark ${0.9 + (i % 3) * 0.2}s ease-out ${i * 0.07}s forwards`, opacity: 0 }} />)}
        </div>
      )}
    </div>
  );
  // (v0.7.3, 사용자 요청) 칭호 크기를 현재의 75%로 — 배지를 1/TITLE_SCALE배 넓게 배치한 뒤 TITLE_SCALE로 줄여, 높이·글자·장식은 75%가 되고 가로는 칸을 계속 가득 채운다.
  // 바깥 상자의 높이를 줄어든 높이로 고정해 목록 간격도 함께 줄어든다(transform은 레이아웃 높이를 바꾸지 않으므로).
  return (
    <div style={{ width: "100%", height: (H + 10) * TITLE_SCALE }}>
      <div style={{ width: (100 / TITLE_SCALE) + "%", transform: "scale(" + TITLE_SCALE + ")", transformOrigin: "left top" }}>{badge}</div>
    </div>
  );
}
// (v0.0.6 개편) 프로필 화면(내 프로필 편집·다른 유저 프로필)에 중복돼 있던 "Lv.N (X/Y XP)" 인라인
// 표기를 하나로 모은다 — 티어(구간) 이미지 + 구간 내 XP 진행 텍스트만 보여주는 작은 필.
// (v0.1.1) "아이언 V" 같은 이름+구간 텍스트는 없애고 구간 전용 이미지로 대체, 로고는 더 크게.
// (v0.2.2 UI#6/#7) 티어 표시를 "박스 없이" 흰 십각형 로고 하나만 두고, 그 오른쪽에 XP 텍스트 대신
// 금색 게이지 바로 진척도를 보여준다. 프로필 카드·검색 리더보드가 같은 컴포넌트를 재사용한다(size로 조절).
// (v0.2.2 UI#7 후속) gauge=false면 게이지 바 없이 십각형 로고만 — 검색 리더보드처럼 요소 x좌표를
// 고정해야 하는 곳에서 쓴다.
export function TierStatPill({ totalXp, size = 40, gaugeWidth = 92, gauge = true, onClick }) {
  const info = tierFromXp(totalXp);
  const { tier, xpInDivision, xpForNextDivision, division, maxed, gmStars } = info;
  const pct = Math.max(0, Math.min(100, Math.round((xpInDivision / xpForNextDivision) * 100)));
  // (사용자 요청) 그랜드마스터 티어는 게이지 바도 배지와 같은 무지개 그라데이션으로, 옆에 획득한
  // 프레스티지 별(★N)도 같은 그라데이션 글자로 표시한다.
  const isGM = tier.key === "grandmaster";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }} title={fmtFull(xpInDivision) + "/" + fmtFull(xpForNextDivision) + " XP"}>
      {/* (사용자 요청) 프로필 카드에서 십각형 티어 이미지를 누르면 그 프로필의 티어 여정 화면이 뜬다 —
          onClick이 있을 때만 클릭 가능한 버튼으로 감싼다(다른 용도로 쓰이는 자리는 그대로 정적). */}
      {onClick
        ? <button onClick={onClick} className="press" style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "inline-flex" }}><TierLogoDisc tierKey={tier.key} division={division} size={size} discSize={size + 2} /></button>
        : <TierLogoDisc tierKey={tier.key} division={division} size={size} discSize={size + 2} />}
      {gauge && (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span style={{ display: "inline-block", width: gaugeWidth, maxWidth: "38vw", height: 8, borderRadius: 999, background: "rgba(0,0,0,.12)", border: "1px solid #DCCBA8", overflow: "hidden", flexShrink: 0 }}>
            <span style={{ display: "block", width: pct + "%", height: "100%", background: isGM ? tierGradientCss("grandmaster") : "linear-gradient(90deg,#A87715,#F3D57A 55%," + T.brass + ")", boxShadow: "inset 0 1px 0 rgba(255,255,255,.4)", transition: "width .6s ease" }} />
          </span>
          {isGM && maxed && gmStars > 0 && (
            <span style={{ fontSize: size >= 40 ? 12.5 : 10.5, fontWeight: 900, flexShrink: 0, whiteSpace: "nowrap", background: tierGradientCss("grandmaster"), WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>★{gmStars}</span>
          )}
        </span>
      )}
    </span>
  );
}
export function LineStars({ total, solved }) {
  return (
    <div className="flex items-center" style={{ gap: 2 }}>
      {Array.from({ length: total }, (_, i) => (
        <Star key={i} size={12} fill={i < solved ? T.brass : "none"} style={{ color: i < solved ? T.brass : "rgba(0,0,0,.25)" }} />
      ))}
    </div>
  );
}
// (v0.3.4 기능 → v0.3.5 형식 변경) 퍼즐 고유 딥링크(openchess.kr/puzzle/(번호)-(라인 번호)) — 링크를
// 열면 그 퍼즐의 그 라인이 실제로 다시 열린다(리뷰·퍼즐 URL 기능 참고). 외부 공유는 항상 1번
// 라인부터 보여준다(공유받는 사람은 대개 그 퍼즐을 처음 푸는 사람이라 어느 라인에서 공유했는지는
// 중요하지 않다). (사용자 요청) 예전엔 접두사 없이 "/123456-2"처럼 곧장 번호로 시작해 URL만 봐선
// 이게 무슨 링크인지 알 수 없었다 — "/puzzle/"을 붙여 리뷰 링크("/review/...")와 같은 방식으로
// 용도가 URL만 봐도 드러나게 했다(번호-라인 사이는 그대로 "-"로 연결).
function puzzleShareUrl(no, lineNo) {
  return SITE_URL + "/puzzle/" + no + "-" + (lineNo || 1);
}
// (v0.6.3, 외부 공유 UI 정리) 공유 시트 3종(퍼즐·리뷰·유산)이 따로 복사해 쓰던 틀·섹션·친구 목록과, 퍼즐·리뷰·친구 초대가
// 따로 만들던 링크 복사·공유 UI를 아래 공통 컴포넌트로 합쳤다. 복사·공유·바로가기 로직은 src/lib/share.js.
const SHARE_BTN_PRIMARY = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 14px", borderRadius: 10, border: "none", background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", fontWeight: 800, fontSize: 12.5, cursor: "pointer" };
const SHARE_BTN_GHOST = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 14px", borderRadius: 10, border: "1px solid #C9B58C", background: "#fff", color: T.ink, fontWeight: 800, fontSize: 12.5, cursor: "pointer" };
export const shareBtnStyles = { primary: SHARE_BTN_PRIMARY, ghost: SHARE_BTN_GHOST };

/* 공유 시트 틀 — 데스크톱은 가운데 카드, 좁은 화면은 전체 화면. 본문은 한 덩어리로 스크롤, Esc·배경 클릭으로 닫힘. */
export function ShareSheetFrame({ title, icon, onClose, zIndex = 90, children }) {
  const narrow = useNarrow(640);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose && onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="oc-modal-bg" onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(10,6,3,.6)", zIndex, display: "flex", alignItems: narrow ? "stretch" : "center", justifyContent: "center", padding: narrow ? 0 : "24px 16px" }}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: narrow ? "100%" : 400, height: narrow ? "100%" : undefined, maxHeight: narrow ? undefined : "calc(100dvh - 48px)", display: "flex", flexDirection: "column", background: T.paper, borderRadius: narrow ? 0 : 16, border: narrow ? "none" : "1px solid #DCCBA8", overflow: "hidden", boxShadow: narrow ? "none" : "0 20px 50px -12px rgba(0,0,0,.6)", paddingTop: narrow ? "env(safe-area-inset-top)" : 0, paddingBottom: narrow ? "env(safe-area-inset-bottom)" : 0 }}>
        <div className="flex items-center justify-between" style={{ padding: "14px 16px", borderBottom: "1px solid #E4D5B6", flexShrink: 0 }}>
          <span className="flex items-center gap-2" style={{ fontSize: 15, fontWeight: 800, color: T.ink }}>{icon || <Send size={15} />}{title}</span>
          <button onClick={onClose} aria-label={t("닫기")} className="press" style={{ width: 28, height: 28, borderRadius: 8, background: T.ebony2, color: T.ivory, border: "1px solid #000", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={15} /></button>
        </div>
        <div style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto" }}>{children}</div>
      </div>
    </div>
  );
}
/* 시트 안 구획 — 작은 제목 + 내용, 구획 사이 구분선. */
export function ShareSection({ label, children, last }) {
  return (
    <div style={{ padding: "12px 16px", borderBottom: last ? "none" : "1px solid #E4D5B6" }}>
      {label && <div style={{ fontSize: 11, fontWeight: 800, color: T.inkSoft, marginBottom: 8 }}>{label}</div>}
      {children}
    </div>
  );
}

/* 링크 공유 블록 — 링크 표시·복사, 설치된 앱으로 공유(Web Share API) 또는 서비스 바로가기. 퍼즐·리뷰·친구 초대가 함께 쓴다. */
export function ShareLinkBlock({ url, title, text }) {
  const canNativeShare = canWebShare();
  const [status, setStatus] = useState(""); // "" | "copied" | "copyFail" | "shared"
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = (s) => { setStatus(s); clearTimeout(timer.current); timer.current = setTimeout(() => setStatus(""), 2200); };
  const doCopy = async () => flash((await copyText(url)) ? "copied" : "copyFail");
  const doShare = async () => { const r = await webShare({ title, text, url }); if (r === "shared") flash("shared"); else if (r === "error") flash("copyFail"); };
  const openTarget = (e, href) => { if (e.defaultPrevented) return; e.preventDefault(); openExternal(href); };
  const targetLabel = { kakaostory: t("카카오스토리"), x: t("X(트위터)"), facebook: t("페이스북"), email: t("이메일") };
  return (
    <div>
      <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
        <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label={t("링크")} style={{ flex: 1, minWidth: 0, padding: "8px 10px", borderRadius: 9, border: "1px solid #DCCBA8", background: "#FBF5E8", color: T.inkSoft, fontSize: 11.5, fontWeight: 700, fontFamily: SITE_FONT, textOverflow: "ellipsis" }} />
        <button onClick={doCopy} className="press" aria-label={t("링크 복사")} style={{ ...SHARE_BTN_GHOST, padding: "8px 11px", flexShrink: 0, color: status === "copied" ? T.best : T.ink, borderColor: status === "copied" ? T.best : "#C9B58C" }}>
          {status === "copied" ? <Check size={14} /> : <Copy size={14} />}{status === "copied" ? t("복사됨") : t("복사")}
        </button>
      </div>
      {canNativeShare ? (
        <>
          <button onClick={doShare} className="press" style={{ ...SHARE_BTN_PRIMARY, width: "100%" }}><Share2 size={14} />{status === "shared" ? t("공유됨") : t("공유하기")}</button>
          <div style={{ fontSize: 10.5, color: T.inkSoft, textAlign: "center", marginTop: 6 }}>{t("카카오톡, 인스타그램 등 설치된 앱으로 전송")}</div>
        </>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {shareTargets(url, text).map((g) => (
            <a key={g.id} href={g.href} {...(g.mail ? {} : { target: "_blank", rel: "noopener noreferrer", onClick: (e) => openTarget(e, g.href) })} className="press" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, textDecoration: "none", minWidth: 0 }}>
              <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 12, background: g.color, color: g.fg, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 16, fontFamily: SITE_FONT }}>{g.glyph}</span>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: T.ink, textAlign: "center", lineHeight: 1.25, wordBreak: "keep-all" }}>{targetLabel[g.id]}</span>
            </a>
          ))}
        </div>
      )}
      <div role="status" aria-live="polite" style={{ minHeight: 16, marginTop: 6, fontSize: 11, fontWeight: 700, color: T.blunder, textAlign: "center" }}>{status === "copyFail" ? t("복사 실패. 링크를 직접 선택해 복사") : ""}</div>
    </div>
  );
}
/* 시트용 외부 공유 구획(링크 블록 + 제목) */
export function ExternalShareRow({ url, title, text }) {
  return <ShareSection label={t("외부 앱으로 공유")}><ShareLinkBlock url={url} title={title} text={text} /></ShareSection>;
}

/* 친구에게 보내기 — 친구 목록을 불러와 친구별로 "보내기"(여러 명 가능, 보낸 친구는 "보냄" 표시). send(toUid) → Promise<boolean>. */
export function FriendSendList({ myUid, send, onSent, blockedReason }) {
  const [friends, setFriends] = useState(null); // null=로딩중, [] = 없음
  const [profiles, setProfiles] = useState({});
  const [sent, setSent] = useState(() => new Set());
  const [busy, setBusy] = useState(null);
  const [sendErr, setSendErr] = useState("");
  useEffect(() => {
    let cc = false;
    (async () => {
      const edges = await friendEdges();
      const ids = edges.filter((e) => e.status === "accepted" && (e.from_uid === myUid || e.to_uid === myUid)).map((e) => (e.from_uid === myUid ? e.to_uid : e.from_uid));
      if (cc) return;
      setFriends(ids);
      if (ids.length) { const pm = await usersProfiles(ids); if (!cc) setProfiles(pm); }
    })();
    return () => { cc = true; };
  }, [myUid]);
  const doSend = async (toUid) => {
    if (busy || sent.has(toUid)) return;
    if (blockedReason) { setSendErr(blockedReason); return; }
    setBusy(toUid); setSendErr("");
    let ok = false;
    try { ok = await send(toUid); } catch { ok = false; }
    setBusy(null);
    if (ok) { setSent((s) => new Set(s).add(toUid)); onSent && onSent(); }
    else setSendErr(t("전달 실패. 잠시 후 다시 시도"));
  };
  return (
    <ShareSection label={t("친구에게 보내기")} last>
      {sendErr && <p role="alert" style={{ fontSize: 11.5, color: T.blunder, fontWeight: 700, margin: "0 0 8px" }}>{sendErr}</p>}
      {friends == null ? <LoadingRows lines={3} label={t("불러오는 중…")} height={30} gap={6} />
        : friends.length === 0 ? <div style={{ fontSize: 12.5, color: T.inkSoft, padding: 8 }}>{t("공유할 친구 없음. 먼저 친구 추가")}</div>
        : <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {friends.map((u) => {
              const pr = profiles[u] || {}; const pub = pr.pub || {};
              const isSent = sent.has(u);
              return (
                <div key={u} style={{ display: "flex", alignItems: "center", gap: 10, padding: 8, borderRadius: 10, border: "1px solid #E4D5B6", background: "#FBF5E8" }}>
                  {pub.photo ? <img src={pub.photo} alt="" style={{ width: 34, height: 34, borderRadius: 9, objectFit: "cover", flexShrink: 0 }} />
                    : <span style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: T.brass, color: "#241509", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>{(pub.nickname || pr.username || "?")[0].toUpperCase()}</span>}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pub.nickname || pub.displayId || pr.username}</div>
                    <div style={{ fontSize: 10.5, color: T.inkSoft, fontFamily: SITE_FONT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{(pub.displayId || pr.username)}</div>
                  </div>
                  <button onClick={() => doSend(u)} disabled={!!busy || isSent} className="press" style={{ padding: "6px 12px", borderRadius: 8, fontSize: 11.5, fontWeight: 800, cursor: (busy || isSent) ? "default" : "pointer", flexShrink: 0, background: isSent ? "transparent" : "linear-gradient(180deg," + T.brass + ",#A8842F)", color: isSent ? T.best : "#241509", border: isSent ? "1px solid " + T.best : "none", opacity: busy && !isSent && busy !== u ? 0.5 : 1 }}>{isSent ? t("보냄") : busy === u ? "…" : t("보내기")}</button>
                </div>
              );
            })}
          </div>}
    </ShareSection>
  );
}
// (v0.1.0) 퍼즐 공유 시트 — 인스타그램 릴스 공유처럼 친구 목록에서 골라 대화창으로 퍼즐을 보낸다.
// 친구별로 독립적으로 "보내기" 가능(여러 명에게 동시에 보낼 수 있음), 보낸 친구는 "보냄"으로 표시만 바뀌고 시트는 유지된다.
export function PuzzleShareSheet({ puzzle, myUid, onClose, onShared }) {
  const hasId = !!(puzzle && puzzle.id != null);
  return (
    <ShareSheetFrame title={t("퍼즐 공유")} onClose={onClose}>
      {hasId && <ExternalShareRow url={puzzleShareUrl(puzzleNo(puzzle.id))} title={t("OpenChess 퍼즐")} text={t("OpenChess 퍼즐: {0}", livePuzzleName(puzzle) || t("퍼즐 풀어보기"))} />}
      <FriendSendList myUid={myUid} send={(toUid) => puzzleShareSend(puzzleNo(puzzle.id), myUid, toUid)} onSent={onShared} blockedReason={hasId ? null : t("퍼즐 정보를 불러오지 못해 전달 불가")} />
    </ShareSheetFrame>
  );
}
// (버그 수정) 퍼즐 탭은 auto-fill 그리드라 같은 행의 카드끼리 기본적으로 가장 키 큰 카드에
// 맞춰 함께 늘어난다 — min-height로 2줄을 예약해도 그보다 훨씬 긴 이름 하나가 그 행 전체를
// 예외적으로 키워 행 높이가 들쭉날쭉해 보였다. 높이를 아예 2줄 고정값(overflow:hidden)으로
// 못박고, 그 안에 실제로 다 안 들어가면(scrollHeight > clientHeight) 글자 크기를 0.5px씩
// 줄여가며 다시 재는 식으로 맞춘다 — 이름이 아무리 길어도 카드 높이는 항상 똑같이 유지되고,
// 유난히 긴 이름만 글자가 조금 작아진다(최소 7px 밑으로는 더 줄이지 않고 그대로 둔다).
const PUZZLE_NAME_BASE_FS = 12, PUZZLE_NAME_LINE_H = 1.35, PUZZLE_NAME_MIN_FS = 7;
const PUZZLE_NAME_BOX_H = Math.round(PUZZLE_NAME_BASE_FS * PUZZLE_NAME_LINE_H * 2);
function FitPuzzleName({ text }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = PUZZLE_NAME_BASE_FS;
      el.style.fontSize = size + "px";
      while (el.scrollHeight > el.clientHeight + 0.5 && size > PUZZLE_NAME_MIN_FS) {
        size -= 0.5;
        el.style.fontSize = size + "px";
      }
    };
    fit();
    let ro = null;
    if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(fit); ro.observe(el); }
    window.addEventListener("resize", fit);
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", fit); };
  }, [text]);
  return (
    <div ref={ref} style={{ fontSize: PUZZLE_NAME_BASE_FS, fontWeight: 800, color: T.ink, marginTop: 3, whiteSpace: "normal", wordBreak: "keep-all", overflowWrap: "break-word", lineHeight: PUZZLE_NAME_LINE_H, height: PUZZLE_NAME_BOX_H, overflow: "hidden" }}>
      {text}
    </div>
  );
}
export function PuzzleCard({ p, isSolved, onClick, onDelete, solveCount, solvedTags, friendSolverNames, isLiked, likeCount, onToggleLike, isReposted, repostCount, onToggleRepost, shareCount, onShare, myPuzzleRating, compact }) {
  // (v0.8.5, 사용자 요청) compact: 플레이 탭 퍼즐 허브의 사용자 퍼즐 — 위아래 여백을 줄여 블록 높이를 낮춘다
  // (사용자 요청) 미리보기 체스보드가 카드 폭에 딱 맞는 정사각형이 되도록, 고정 190px 대신 실제
  // 렌더된 폭을 ResizeObserver로 재서 그 값을 그대로 보드 size로 쓴다(DailyPuzzleNoticeModal의
  // boardWrapRef/boardW와 같은 패턴) — 카드가 넓어지면 보드도 그만큼 커지고, 항상 정사각형이다.
  const boardWrapRef = useRef(null);
  const [boardW, setBoardW] = useState(190);
  useLayoutEffect(() => {
    const el = boardWrapRef.current;
    if (!el) return;
    const measure = () => { if (el.clientWidth) setBoardW(el.clientWidth); };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const setupLen = (p.setupSans ? p.setupSans.length : 0) + 1;
  const flip = setupLen % 2 !== 0; // userColor 흑이면 반전
  const hasPreview = p.setupSans && p.mistakeSan;
  // (버그 수정) FEN 기반 사용자 생성 퍼즐(item 5)은 setupSans가 비어 있고 mistakeSan 자체가 없어(대국
  // 없이 지금 포지션 자체가 시작점) hasPreview가 항상 거짓이 되고, 카드에 미리보기가 아예 뜨지
  // 않았다("FEN 퍼즐에는 체스보드 미리보기가 표시되지 않는 문제"). AnimatedMove는 "직전 수"를 하나
  // 반드시 필요로 하므로 애니메이션 대신, FEN을 그대로 파싱한 정적 보드를 보여준다. flip은
  // setupSans 기준 홀짝 대신 FEN에 실제로 담긴 차례(turn)로 판정한다.
  const fenPreview = useMemo(() => {
    if (hasPreview || !p.fen) return null;
    try { return parseFenFull(p.fen); } catch { return null; }
  }, [hasPreview, p.fen]);
  const fenFlip = fenPreview ? fenPreview.turn === "b" : flip;
  // (버그 수정, 사용자 제보) FEN 기반 퍼즐도 mistakeSan(상대의 직전 수)이 있으면 hasPreview가
  // 참이 되어 AnimatedMove로 애니메이션되는데, 그 컴포넌트는 fenRoot 없이는 표준 시작 위치를
  // 전제해 완전히 다른(대개 표준 초기 배치 그대로인) 보드가 잠깐 표시됐다 — PuzzleSolver의 컴퓨터
  // 응수 애니메이션과 같은 원인·같은 해법. setupSans가 실제로 비어 있는(FEN 퍼즐) 경우에만 fenRoot를
  // 계산해 넘긴다.
  const cardFenRoot = useMemo(() => {
    if (!hasPreview || (p.setupSans && p.setupSans.length) || !p.fen) return null;
    try { return parseFenFull(p.fen); } catch { return null; }
  }, [hasPreview, p.setupSans, p.fen]);
  // (20차 기능1) 트리 기준 라인 수와 별(라인 1개 이상 ★1 / 전체의 50% 이상 ★2 / 전부 ★3)
  // (버그 수정) Math.max(1, ...)로 항상 최소 "라인 1개"라고 표시했었다 — 트리가 실제로는 텅 비어
  // 하나도 풀 수 없는 손상된 퍼즐도 정상 퍼즐처럼 보이게 만든 원인이었다(starsOf는 totalLines가
  // 0이어도 안전하게 0점을 반환하므로 바닥값을 둘 이유가 없었다). 실제 라인 수를 그대로 쓴다.
  const puzzleTree = useMemo(() => puzzleTreeOf(p), [p.id]);
  const allLinesFull = useMemo(() => treeLinesOf(puzzleTree), [puzzleTree]);
  const totalLines = allLinesFull.length;
  const broken = totalLines === 0;
  // (기능) 퍼즐 레이팅 — 모든 라인의 기본 레이팅 평균. 정적 요소만 쓰므로 네트워크 없이(그리드에
  // 카드가 아무리 많아도 카드당 한 번만) 즉시 계산된다.
  const avgRating = useMemo(() => {
    if (broken) return null;
    const setupForRating = [...(p.setupSans || []), p.mistakeSan].filter(Boolean);
    const fenRootForRating = (!p.setupSans || !p.setupSans.length) && p.fen ? parseFenFull(p.fen) : null;
    return puzzleAverageRating(allLinesFull.map((l) => puzzleLineBaseRating(setupForRating, puzzleTree, l, fenRootForRating)));
  }, [allLinesFull, puzzleTree, broken, p.id]);
  const stars = isSolved ? 3 : starsOf(solvedLineTagsOf(p, solvedTags).size, totalLines);
  // (20차 UI1) 테마별 색감·기하학 패턴으로 카드 구별 — 해결 상태 배경(초록/아이보리)은 그대로 두고,
  // 위쪽 얇은 띠·번호 색·옅은 배경 패턴만 테마색으로 물들인다.
  // (v0.1.1) 태그가 2개면(예: 실수 응징하기 + 기물 희생하기) 위쪽 띠를 두 테마 색으로 절반씩 나눠
  // 칠한다 — border-color는 그라데이션을 못 받아 별도의 얇은 오버레이 막대로 그린다.
  const themes = sortedThemesOf(p);
  const themeAccent = themeAccentColor(themes);
  return (
    /* (18차 UI7) 카드 크기 축소 + 도감 탭처럼 정사각형 비율 — 한 화면에 더 많은 퍼즐이 보이도록.
       (18차 UI4) overflow hidden + aspectRatio 고정으로 카드끼리 겹치던 문제도 함께 해결. */
    /* (19차 UI2) 정사각 고정을 풀고(오프닝 이름·"n명이 풀었습니다"가 잘리지 않도록) 내용 높이에 맞춰 늘어나게 한다. */
    <div onClick={onClick} className="press text-left" style={{ borderRadius: 12, padding: compact ? 8 : 10, paddingTop: compact ? 9 : 13, paddingBottom: compact ? 8 : 16, background: isSolved ? "linear-gradient(180deg,#E7F0DC,#D2E2BC)" : "linear-gradient(180deg," + T.ivoryHi + ",#E2D2B2)", boxShadow: "0 3px 0 " + (isSolved ? "#9DB97E" : "#B59A6E"), border: "1px solid " + (isSolved ? "#A9C589" : "#CDB98E"), cursor: "pointer", position: "relative", overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <div style={{ position: "absolute", top: -1, left: -1, right: -1, height: 3, borderRadius: "12px 12px 0 0", background: themeAccentBg(themes), zIndex: 2 }} />
      {onDelete && <button onClick={(e) => { e.stopPropagation(); onDelete(p.id); }} aria-label={t("삭제")} className="press" style={{ position: "absolute", top: 5, right: 5, zIndex: 10, width: 22, height: 22, borderRadius: 7, background: "rgba(40,24,12,.78)", color: "#F4C8C8", border: "1px solid #000", fontSize: 12, fontWeight: 800, lineHeight: 1, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>✕</button>}
      <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
        {/* (사용자 요청) 카드 비율을 세로로 늘리고, 체스보드가 들어갈 여백 자체를 정사각형(aspectRatio
            1/1)으로 항상 예약해 둔다 — 미리보기가 있든 없든(레거시 퍼즐 등) 이 자리 크기는 그대로라
            제목 길이와 무관하게 카드 비율이 흔들리지 않는다. 보드는 이 정사각형 자리를 꽉 채우도록
            ResizeObserver로 잰 실제 폭(boardW)을 그대로 size로 써서, 예전 고정 190px보다 카드가
            넓을 때 훨씬 크게 그려진다. */}
        <div ref={boardWrapRef} style={{ marginBottom: compact ? 4 : 6, width: "100%", aspectRatio: "1 / 1", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 8, overflow: "hidden", background: hasPreview || fenPreview ? "transparent" : "rgba(0,0,0,.05)" }}>
          {hasPreview
            ? <AnimatedMove sans={p.setupSans} san={p.mistakeSan} size={boardW} loopMs={2400} flip={cardFenRoot ? cardFenRoot.turn === "w" : flip} fenRoot={cardFenRoot} />
            : fenPreview
              ? <Board board={fenPreview.board} flip={fenFlip} size={boardW} showEval={false} showCoords={false} interactive={false} />
              : null}
        </div>
        <div className="flex items-center justify-between" style={{ flexShrink: 0, gap: 4 }}>
          {/* (버그 수정) 이 라벨은 세부 갈래까지 다 붙은 p.opening(예: "Ruy Lopez, Berlin Defense,
              Rio de Janeiro Variation") 대신, 최상위 갈래 이름(firstNamedOpening)만 짧게 보여준다
              — 세부 갈래까지 포함한 전체 이름은 바로 아래 이름 줄에서 이미 다 보인다. 옛 퍼즐 등
              setupSans가 없어 계산이 안 되는 경우에만 저장된 p.opening으로 대체한다.
              한 줄로 고정하고 넘치면 말줄임(...)만 쓴다(행 높이가 들쭉날쭉해지는 걸 막기 위함). */}
          <div style={{ fontSize: 9.5, color: isSolved ? T.best : T.brass, fontWeight: 800, minWidth: 0, lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{(p.setupSans && firstNamedOpening(p.setupSans)) || p.opening}</div>
          <LineStars total={3} solved={stars} />
        </div>
        {/* (버그 수정) 오프닝 이름이 길면 한 줄 말줄임(...)으로 잘려 끝까지 안 보였다 — 그렇다고
            줄바꿈만 허용하면 퍼즐 탭 그리드(auto-fill)는 같은 행의 카드끼리 가장 키 큰 카드에
            맞춰 함께 늘어나 행 높이가 들쭉날쭉해진다. FitPuzzleName이 높이를 2줄로 고정해두고,
            다 안 들어가는 이름만 글자 크기를 줄여서 맞춘다(위 정의부 참고) — 카드 높이는 항상
            균일하게 유지된다. */}
        <FitPuzzleName text={livePuzzleName(p)} />
        {/* (사용자 요청) 퍼즐 유형·라인 개수를 알려주는 텍스트는 지운다 — 손상된(라인 0개) 퍼즐 경고만
            남긴다(유용한 오류 표시라 지우지 않는다). */}
        {broken && <span style={{ fontSize: 9, color: T.blunder, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, marginTop: 4 }}>{t("⚠ 손상된 퍼즐 (라인 0개)")}</span>}
        {/* (사용자 요청) 6자리 퍼즐 번호는 왼쪽, 퍼즐 레이팅은 같은 줄 오른쪽에 표시한다 — 예전엔
            번호가 오른쪽에, 레이팅은 그 아래 배지 줄 한가운데 섞여 있었다. */}
        <div className="flex items-center justify-between" style={{ marginTop: "auto", paddingTop: 4, gap: 4 }}>
          <span style={{ fontSize: 9, color: themeAccent, fontFamily: SITE_FONT, fontWeight: 700, flexShrink: 0 }}>#{puzzleNo(p.id)}</span>
          {avgRating != null && (myPuzzleRating != null ? (
            (() => {
              const diff = avgRating - myPuzzleRating;
              const tier = puzzleDifficultyTier(diff);
              const deltaColor = diff <= -20 ? "#2E8B57" : diff >= 20 ? "#D9534F" : T.inkSoft;
              return (
                <ClickInfoBadge width={210} align="left" content={
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div>{tx("이 퍼즐의 레이팅 : {0}", <b>{avgRating}</b>)}</div>
                    <div>{tx("내 레이팅 : {0}", <b>{myPuzzleRating}</b>)} (<span style={{ color: deltaColor, fontWeight: 900 }}>{myPuzzleRating - avgRating >= 0 ? "+" : ""}{myPuzzleRating - avgRating}</span>)</div>
                    <div>{tx("난이도 : {0}", <span style={{ color: tier.color, fontWeight: 900 }}>{tier.label}</span>)}</div>
                  </div>
                }>
                  {/* (사용자 요청) 퍼즐 풀이 카드(PuzzleSolver)의 레이팅 배지와 완전히 같은 디자인 —
                      "★" 글자 기호 대신 배경·테두리가 있는 알약형 배지로 표시한다. */}
                  <span title={t("퍼즐 레이팅 (100~3000, 라인 평균 난이도). 눌러서 자세히")} style={{ padding: "3px 8px", borderRadius: 8, background: "rgba(196,154,80,.15)", border: "1px solid " + T.brass, color: T.brass, fontSize: 11, fontWeight: 800, fontFamily: SITE_FONT, flexShrink: 0 }}>{avgRating}</span>
                </ClickInfoBadge>
              );
            })()
          ) : (
            <span title={t("퍼즐 레이팅 (100~3000, 라인 평균 난이도)")} style={{ padding: "3px 8px", borderRadius: 8, background: "rgba(196,154,80,.15)", border: "1px solid " + T.brass, color: T.brass, fontSize: 11, fontWeight: 800, fontFamily: SITE_FONT, flexShrink: 0 }}>{avgRating}</span>
          ))}
        </div>
        {/* (v0.2.2 UI#3) 다른 사람의 풀이 정보(예: "OO 외 3명이 풀었어요")는 좋아요·공유 버튼과 같은
            줄에 두면 폭이 좁아 말줄임으로 잘렸다 — 버튼과 분리해 별도 줄에 잘리지 않고 전부 보여준다.
            (v0.4.3 버그 수정, 사용자 제보) 이 줄이 있고 없고에 따라(풀이 정보가 있는 퍼즐만 이 줄이
            생김) 같은 행의 카드끼리 높이가 들쭉날쭉해 보였다 — 텍스트가 없어도 이 줄 자체는 항상
            렌더링해(visibility만 숨김) 자리를 예약하게 바꾼다. */}
        {/* (v0.8.5, 사용자 요청) compact(퍼즐 허브): 풀이 정보가 없으면 빈 줄을 예약하지 않는다 — 블록 높이를 줄인다 */}
        {(() => { const t = solveCountText(solveCount, friendSolverNames); if (compact && !t) return null; return (
          <div style={{ fontSize: 9.5, color: "#2E6E2E", fontWeight: 700, lineHeight: 1.35, marginTop: 4, wordBreak: "keep-all", minHeight: 13, visibility: t ? "visible" : "hidden" }}>{t || " "}</div>
        ); })()}
        {/* (v0.4.3 버그 수정, 사용자 제보) PGN/국면/FEN/레이팅 배지 개수가 카드마다 달라 이 줄이 1줄
            또는 2줄로 들쭉날쭉하게 감싸졌다(rowGap으로 줄바꿈) — minHeight로 "배지가 2줄까지 감싸도
            안전한" 높이를 항상 예약해 배지 수와 무관하게 카드 높이가 고정되게 한다. */}
        {/* (버그 수정, 사용자 제보) PGN 배지를 오프닝 이름 옆(제목 위, 별점과 한 줄)에 붙였더니 긴
            오프닝 이름의 말줄임(...) 바로 옆에 떠 위치가 어색해 보였다 — PGN은 국면·FEN과 같은
            "이 퍼즐의 시작 위치 정보" 배지이므로, 다시 그 둘과 한 무리로 묶어 이 줄에 표시한다. */}
        {/* (버그 수정, 사용자 요청) 순서를 PGN·국면·FEN에서 국면(오프닝/미들게임/엔드게임)·PGN·FEN
            순으로 바꿨다 — 그 퍼즐이 "어느 국면"인지가 가장 먼저 눈에 들어와야 할 정보라 맨 왼쪽에 둔다. */}
        <div className="flex items-center" style={{ marginTop: 4, gap: 5, rowGap: 4, flexWrap: "wrap", flexShrink: 0 }}>
            <GamePhaseBadge p={p} compact />
            {p.setupSans && p.setupSans.length > 0 && <span title={t("PGN 기보로 시작 위치 지정")} style={{ fontSize: 9.5, fontWeight: 800, color: "#1B4C86", fontFamily: SITE_FONT, flexShrink: 0, padding: "1px 5px", borderRadius: 5, border: "1px solid " + T.only, background: "rgba(62,124,196,.22)" }}>PGN</span>}
            {p.fen && <span title={t("FEN 코드로 시작 위치 지정")} style={{ fontSize: 9.5, fontWeight: 800, color: "#1B4C86", fontFamily: SITE_FONT, flexShrink: 0, padding: "1px 5px", borderRadius: 5, border: "1px solid " + T.only, background: "rgba(62,124,196,.22)" }}>FEN</span>}
        </div>
        {/* (사용자 요청) 좋아요·리포스트·공유 수는 왼쪽에 묶어 두고, 실제 공유하기 버튼만 카드 맨
            아래 줄의 오른쪽 끝(우하단)에 오도록 justify-between으로 분리한다 — 예전엔 넷 다 같은
            줄에 나란히 왼쪽 정렬돼 있어 공유 버튼이 카드 우하단이 아니라 그 옆에 붙어 있었다. */}
        {/* (v0.8.5) compact에서 좋아요·리포스트·공유 동작이 하나도 없으면(퍼즐 허브) 공유 수만 남은 줄은 그리지 않는다 */}
        {!(compact && !onToggleLike && !onToggleRepost && !onShare) && <div className="flex items-center justify-between" style={{ marginTop: 6, gap: 10, flexShrink: 0 }}>
            <div className="flex items-center" style={{ gap: 10, minWidth: 0 }}>
            {onToggleLike && <button onClick={(e) => { e.stopPropagation(); onToggleLike(p.id); }} aria-label={t("좋아요")} className="press" style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer", padding: 0 }}>
              <Heart size={16} color={isLiked ? "#D9534F" : T.inkSoft} fill={isLiked ? "#D9534F" : "none"} />
              <span style={{ fontSize: 11.5, fontWeight: 800, color: isLiked ? "#D9534F" : T.inkSoft }}>{likeCount || 0}</span>
            </button>}
            {/* (v0.1.0) 리포스트·공유 — 좋아요와 같은 자리에, 풀이수/좋아요와 무관한 별개 참여 지표로 노출 */}
            {onToggleRepost && <button onClick={(e) => { e.stopPropagation(); onToggleRepost(p.id); }} aria-label={t("리포스트")} title={t("리포스트")} className="press" style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer", padding: 0 }}>
              <Repeat2 size={17} color={isReposted ? T.brilliant : T.inkSoft} />
              <span style={{ fontSize: 11.5, fontWeight: 800, color: isReposted ? T.brilliant : T.inkSoft }}>{repostCount || 0}</span>
            </button>}
            {/* (v0.1.1) 공유 수는 눌러도 아무 동작 없는 순수 표시(집계)이고, 실제 공유 시트는 바로 옆의 별도 버튼이 연다 */}
            <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Send size={15} color={T.inkSoft} />
              <span style={{ fontSize: 11.5, fontWeight: 800, color: T.inkSoft }}>{shareCount || 0}</span>
            </span>
            </div>
            {/* (v0.1.3 UI) 공유하기 액션을 아이콘만 있던 것에서 라운딩된 사각형 배지(텍스트 포함)로 바꿔
                눈에 더 잘 띄도록 함 — 바로 옆 공유 수 표시(아이콘만)와도 시각적으로 구분됨. */}
            {onShare && <button onClick={(e) => { e.stopPropagation(); onShare(p); }} aria-label={t("공유하기")} title={t("공유하기")} className="press" style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 13px", borderRadius: 8, border: "1px solid " + T.brass, background: T.ebony2, color: T.brassHi, fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
              {tx("{0}공유", <Send size={13} color={T.brass} />)}</button>}
        </div>}
      </div>
    </div>
  );
}
// (20차 UI4 보충) 일일 퀘스트는 "London System"처럼 짧은 이름을 쓰지만 트리의 실제 오프닝 이름은
// 더 세부적일 수 있어(예: "Queen's Pawn Game: Accelerated London System"), findOpeningPathByName의
// 정확 일치 대신 부분 일치로 첫 경로를 찾는다.
// (버그 수정) 원래 의도(위 주석)는 "퀘스트 이름이 트리 이름보다 짧을 수 있다"는 것이었는데, 반대
// 방향(트리 이름이 검색어보다 짧을 때도 일치)까지 한 조건에 같이 넣어 BFS 첫 매치로 곧장 반환하다
// 보니 문제가 생겼다 — 이 트리는 얕은 상위 오프닝 이름이 항상 더 깊은 하위 바리에이션 이름의
// 접두어이므로(예: "Sicilian Defense" ⊂ "Sicilian Defense: Najdorf Variation"), 세부 바리에이션을
// 검색해도 반대 방향 조건 때문에 훨씬 얕고 일반적인 상위 오프닝이 먼저 걸려 반환됐다. 트리 이름이
// 검색어를 포함하는(=트리 쪽이 더 구체적이거나 같은) 매치를 먼저 전부 찾고, 그런 매치가 하나도
// 없을 때만(퀘스트 이름이 트리 이름보다 더 구체적인, 원래 의도한 드문 경우) 반대 방향으로 한 번 더 찾는다.
export function findOpeningPathByFuzzyName(name) {
  const search = (matches) => {
    let queue = [[]]; const seen = new Set([""]); let steps = 0;
    while (queue.length && steps < 8000) {
      const path = queue.shift(); steps++;
      const nd = snapNode(path);
      if (path.length && nd && nd.opening && matches(nd.opening.name)) return path;
      if (nd && nd.moves) for (const mv of nd.moves) { const np = [...path, mv.san]; const k = np.join(" "); if (!seen.has(k) && np.length <= 12) { seen.add(k); queue.push(np); } }
    }
    return null;
  };
  return search((n) => n.includes(name)) || search((n) => name.includes(n));
}
// (19차 기능5/UI5) OC 나이트 코인 아이콘 — public/oc-coin.png 사용, 파일이 없으면 🪙 이모지로 폴백.
// (20차 UI4) Google Fonts의 Material Symbols "Assignment" 계열 아이콘 — 외부 웹폰트 CDN에 매 로드마다
// 의존하면(느린/막힌 네트워크에서) 텍스트만 깨져 보이므로, 같은 글리프의 공식 SVG 패스 데이터를 그대로
// 가져와 이 앱의 다른 아이콘(lucide-react)들과 동일하게 번들 SVG로 렌더링한다.
// (v0.7.5, 사용자 요청) 머티리얼 패스 대신 OpenChess 파셋 아이콘(components/ocIcons.jsx materialIcon)으로 그린다 — 이름·속성은 그대로.
export function MaterialIcon({ name, size = 20, color = "currentColor", style }) {
  const Icon = materialIcon(name);
  return <Icon size={size} color={color} style={{ display: "inline-block", flexShrink: 0, ...style }} />;
}
export function CoinIcon({ size = 16 }) {
  const [err, setErr] = useState(false);
  if (err) return <span style={{ fontSize: Math.round(size * 0.95), lineHeight: 1, display: "inline-block", verticalAlign: "middle" }}>🪙</span>;
  return <img src="/oc-coin.png" alt={t("OC 나이트 코인")} onError={() => setErr(true)} style={{ width: size, height: size, objectFit: "contain", display: "inline-block", verticalAlign: "middle" }} />;
}
// (21차) chess.com 데이터를 보여주는 곳에는 "chess.com"이라는 글자 대신(또는 함께) 실제 로고를 쓴다.
// 밝은(양피지색) 카드 위에서는 검정 로고, 어두운(흑단색) 카드/버튼 위에서는 흰색 로고를 쓴다.
// (v0.6.0, 앱 출시 준비) chess.com 로고 이미지는 남의 상표라 스토어 심사에서 문제될 수 있어 글자로 바꿨다.
export function ChesscomLogo({ height = 14, dark }) {
  return <span aria-label="chess.com" style={{ display: "inline-block", verticalAlign: "middle", lineHeight: 1, fontWeight: 900, letterSpacing: "-.02em", fontSize: Math.round(height * 0.78), color: dark ? "#EBDDC4" : "#3B2A1A" }}>chess.com</span>;
}
// (19차 UI5) 상점 탭 — 보유 코인 표기 + 아이템(체스보드/기물 스킨)은 추후 추가 예정.
/* (20차 기능4) 스킨 상점 카드 — 보드/기물 공용. 미리보기(작은 체크보드 4칸 또는 기물 2개) + 가격/보유/
   장착 상태에 따라 버튼이 "구매"→"장착"→"장착됨"으로 바뀐다. */
// (v0.6.9) 보드 스킨 + 기물 스킨 세트 카드 — 한 번에 사고 한 번에 장착한다. 미리보기는 보드 위에 흰 나이트·검은 퀸.
/* ============================================================ 계정 (회원가입/로그인) ============================================================ */
export const ALNUM = /^[A-Za-z0-9]+$/;
export async function userProfile(username) { if (!SB_ON || !username) return null; try { const rows = await sbSelect("profiles?username=eq." + encodeURIComponent(username.toLowerCase()) + "&select=id,username,pub,mid&limit=1"); return rows && rows[0] ? rows[0] : null; } catch { return null; } }
export async function friendAccept(otherUid) { if (!SB_ON || !otherUid) return false; try { await sbRpc("friend_accept", { p_other_uid: otherUid }); return true; } catch { return false; } }
export async function friendRemove(otherUid) { if (!SB_ON || !otherUid) return false; try { await sbRpc("friend_remove", { p_other_uid: otherUid }); return true; } catch { return false; } }
/* (17차) 알림 — 친구 요청 수신/수락, 칭호 획득, 티어 승급 */
export async function notifyCreate(toUid, kind, payload) { if (!SB_ON || !toUid) return; try { await sbInsert("notifications", { to_uid: toUid, kind, payload: payload || {} }); } catch { } }
async function notifyMarkRead(row) { if (!SB_ON || row.id == null) return; try { await sbPatch("notifications", "id=eq." + row.id, { read: true }); } catch { } }
// (18차 UX4) 친구 요청 알림의 수락/거절 결과를 payload에 기록 — 버튼을 없애고 "수락함/거절함"으로 표기하기 위함.
// (버그 수정) 성공 여부를 돌려줘, 실패 시 호출부가 낙관적으로 붙인 "수락함/거절함" 표시를 되돌릴 수 있게 한다.
export async function notifySetResult(row, result) { if (!SB_ON || row.id == null) return true; try { await sbPatch("notifications", "id=eq." + row.id, { read: true, payload: { ...(row.payload || {}), result } }); return true; } catch { return false; } }
// (v0.5.7 버그 수정 BUG-018, P1) 예전엔 order=created_at.asc&limit=300 — "가장 오래된" 300개를 받아, 한 대화가 300개를 넘으면
// 그 뒤 메시지가 영영 안 보였다. 새 메시지가 오거나 보낼 때마다 이 함수로 다시 불러오므로, 보낸 메시지가 보내자마자 사라지고
// 안 읽은 메시지도 읽음 처리되지 않았다. 최신 CHAT_FETCH_LIMIT개를 desc로 받아 화면 순서(오래된 → 최신)로 뒤집는다.
// scripts/check-latest-rows.mjs가 "asc + limit" 조합을 막는다.
const CHAT_FETCH_LIMIT = 300;
async function chatFetch(myUid, otherUid) {
  if (!SB_ON || !myUid || !otherUid) return [];
  try {
    const q = "chat_messages?or=(and(from_uid.eq." + myUid + ",to_uid.eq." + otherUid + "),and(from_uid.eq." + otherUid + ",to_uid.eq." + myUid + "))&order=created_at.desc,id.desc&limit=" + CHAT_FETCH_LIMIT;
    return ((await sbSelect(q)) || []).slice().reverse();
  } catch { return []; }
}
// (v0.5.7, BUG-018과 함께) 예전엔 안 읽은 메시지마다 PATCH를 따로(동시에) 보냈다 — 긴 대화를 처음 열면 최대 300개 요청이 한꺼번에
// 나갈 수 있어, id=in.(...) 한 번으로 묶는다(RLS "chat update own"이 받는 사람 본인 행만 허용하는 건 그대로).
export async function chatMarkRead(rows) {
  if (!SB_ON || !rows || !rows.length) return;
  const ids = rows.map((r) => r.id).filter((id) => id != null);
  for (let i = 0; i < ids.length; i += 100) {
    try { await sbPatch("chat_messages", "id=in.(" + ids.slice(i, i + 100).join(",") + ")", { read: true }); } catch { }
  }
}
// (18차 UX7) 채팅 모아보기 — 내가 포함된 최근 메시지를 상대별로 묶기 위한 전체 조회.
export async function chatFetchAll(myUid) { if (!SB_ON || !myUid) return []; try { return (await sbSelect("chat_messages?or=(from_uid.eq." + myUid + ",to_uid.eq." + myUid + ")&order=created_at.desc&limit=200")) || []; } catch { return []; } }
// (v0.3.4 기능) 채팅 목록 대화방별 설정 — 고정/알림 끄기는 내 소유 행이라 일반 upsert로 충분하다.
// "나에게서만 삭제" 워터마크(cleared_before)만은 상대방의 워터마크까지 봐야 영구 삭제 여부를 판단할
// 수 있어(내 RLS로는 상대 행을 못 읽음) chat_clear_conversation SECURITY DEFINER RPC로 처리한다.
export async function chatConvPrefsFetch(myUid) {
  if (!SB_ON || !myUid) return {};
  try {
    const rows = await sbSelect("chat_conv_prefs?uid=eq." + myUid + "&select=other_uid,pinned,muted,cleared_before");
    const m = {};
    (rows || []).forEach((r) => { m[r.other_uid] = { pinned: !!r.pinned, muted: !!r.muted, clearedBefore: r.cleared_before || null }; });
    return m;
  } catch { return {}; }
}
export async function friendEdges() { if (!SB_ON) return []; try { const rows = await sbSelect("friend_edges?select=from_uid,to_uid,status"); return rows || []; } catch { return []; } }
export async function usersProfiles(uids) { if (!SB_ON || !uids || !uids.length) return {}; const list = Array.from(new Set(uids)); try { const rows = await sbSelect("profiles?id=in.(" + list.map(encodeURIComponent).join(",") + ")&select=id,username,pub"); const m = {}; (rows || []).forEach((r) => { m[r.id] = { username: r.username, pub: r.pub || {} }; }); return m; } catch { return {}; } }
// (17차) "자주 두는 첫 수"를 입력창처럼 체계적인 라벨+값 행으로 표시 — 기존엔 한 줄에 다 이어붙여
// 정신없어 보이던 것을 필드별로 분리한다.
// (17차) 알림 — 상대적 시간 표기(예: "3분 전")
export function relTime(iso) {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return t("방금 전");
  if (d < 3600) return t("{0}분 전", (Math.floor(d / 60)));
  if (d < 86400) return t("{0}시간 전", (Math.floor(d / 3600)));
  return t("{0}일 전", (Math.floor(d / 86400)));
}
// (신규 기능) 사용자 요청 — chess.com 최근 접속 시간·OpenChess 최근 접속/실시간 접속 여부를 친구·프로필
// 화면에 Discord 스타일 초록 원으로 보여준다. ONLINE_WINDOW_MS(하트비트 주기 25초의 여유를 둔 90초)
// 안에 마지막 접속이 있으면 "지금 온라인"으로 본다.
export const ONLINE_WINDOW_MS = 90000;
export function relTimeFromMs(ms) { return relTime(new Date(ms).toISOString()); }
// 여러 uid의 presence(last_seen)를 한 번에 읽어온다 — RLS는 "select all"이라 로그인 상태면 누구나
// 조회 가능(profiles와 동일한 공개 수준).
async function fetchPresenceMap(uids) {
  const list = [...new Set((uids || []).filter(Boolean))];
  if (!SB_ON || !list.length) return {};
  try {
    const rows = await sbSelect("presence?uid=in.(" + list.join(",") + ")&select=uid,last_seen");
    const out = {};
    for (const r of rows || []) out[r.uid] = new Date(r.last_seen).getTime();
    return out;
  } catch { return {}; }
}
// uid 목록(친구 목록·프로필 등)의 온라인 여부를 주기적으로(20초) 다시 불러오는 훅.
export function usePresenceMap(uids) {
  const [map, setMap] = useState({});
  const key = (uids || []).filter(Boolean).join(",");
  useEffect(() => {
    if (!key) { setMap({}); return; }
    let cancelled = false;
    const idSet = new Set(key.split(","));
    const load = () => fetchPresenceMap(key.split(",")).then((m) => { if (!cancelled) setMap(m); });
    load();
    const pollId = setInterval(load, 20000); // 소켓이 끊겼을 때를 대비한 느슨한 안전망
    // (신규 기능) 사용자 요청 — 친구가 /play가 아니라 그냥 아무 OpenChess 화면에 접속해 있어도
    // 실시간으로 온라인 표시가 뜨도록, 20초 폴링과 별개로 presence 테이블 변경을 즉시 구독한다.
    // useRealtimeTable은 항상 filter(단일 컬럼 eq)가 있어야 하는데 여기선 "관심 있는 uid 여러 개"라
    // 그 방식이 맞지 않아, 필터 없이(테이블 전체) 구독한 뒤 클라이언트에서 uid만 걸러낸다.
    let channel = null;
    if (sbClient) {
      channel = sbClient.channel("rt:presence:" + (++rtChanSeq))
        .on("postgres_changes", { event: "*", schema: "public", table: "presence" }, (payload) => {
          const row = payload && payload.new;
          if (!row || payload.eventType === "DELETE" || !idSet.has(row.uid)) return;
          setMap((prev) => ({ ...prev, [row.uid]: new Date(row.last_seen).getTime() }));
        })
        .subscribe();
    }
    return () => { cancelled = true; clearInterval(pollId); if (channel) sbClient.removeChannel(channel); };
  }, [key]);
  return map;
}
// Discord 스타일 초록 원 — 아바타 우하단에 겹쳐 쓰거나(overlaySize) 단독으로 쓸 수 있다.
export function OnlineDot({ lastSeenMs, size = 10, overlay }) {
  const online = lastSeenMs && (Date.now() - lastSeenMs) < ONLINE_WINDOW_MS;
  if (!online) return null;
  const style = overlay
    ? { position: "absolute", right: -1, bottom: -1, width: size, height: size, borderRadius: "50%", background: "#3BA55D", border: "2px solid " + T.paper, boxSizing: "content-box" }
    : { display: "inline-block", width: size, height: size, borderRadius: "50%", background: "#3BA55D", flexShrink: 0 };
  return <span style={style} aria-label={t("온라인")} title={t("온라인")} />;
}
// 접속 상태 텍스트 — 온라인이면 "온라인", 아니면 "n분 전 접속"(마지막 접속 시각을 모르면 빈 문자열).
export function presenceLabel(lastSeenMs) {
  if (!lastSeenMs) return "";
  if (Date.now() - lastSeenMs < ONLINE_WINDOW_MS) return t("온라인");
  return t("{0} 접속", (relTimeFromMs(lastSeenMs)));
}
// (v0.5.7 BUG-030) 도전장 신청 실패 문구 — 서버가 알려 준 이유를 사람이 읽을 말로 바꾸고, 모르는 이유면 원문을 괄호로 붙여 제보할 수 있게 한다.
export function inviteFailText(e, what) {
  const m = String((e && e.serverMessage) || "");
  if (/not friends/.test(m)) return t("{0} 신청은 친구 사이에서만 가능", (what));
  if (/auth required/.test(m)) return t("로그인이 만료됨. 다시 로그인 후 신청");
  if (/cannot invite self/.test(m)) return t("나에게는 신청 불가");
  if (e && (e.code === "PGRST202" || e.code === "PGRST203" || e.code === "42883")) return t("{0} 신청 기능이 서버에 반영되지 않음. supabase-setup.sql 재실행 필요", (what));
  return t("{0} 신청 실패. 잠시 후 다시 시도{1}", (what), e && (e.code || m) ? " (" + [e.status, e.code, m].filter(Boolean).join(", ") + ")" : "");
}
// (v0.1.0) 프로필의 "푼 퍼즐" — 내 프로필(설정 탭)/공개 프로필(유저 검색·친구) 공통으로 쓰는 목록
// UI. renderCard(p, onClick)는 호출부가 좋아요·리포스트·공유 등 그 화면에 맞는 PuzzleCard 속성을
// 채워 넘기되, 클릭 동작 자체(onClick)는 이 컴포넌트가 정해서 넘겨준다.
// (버그 수정, 사용자 요청) "더 보기"를 눌러야만 나머지가 보이던 별도 모달 카드(showAll·onExpand
// 지연 로딩)를 없애고, 미리보기 줄 자체가 전체 목록을 가로 스크롤로 끝까지 보여주도록 바꿨다 —
// 호출부(PublicSolvedPuzzles)는 이제 처음부터 solvedNos 전체를 한 번에 불러온다.
export function SolvedPuzzlesBlock({ puzzles, total, loading, renderCard, onOpenPuzzle }) {
  const openPuzzle = (p) => { onOpenPuzzle && onOpenPuzzle(p.id, p); };
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11.5, fontWeight: 800, color: T.ink, marginBottom: 6 }}>{tx("푼 퍼즐 {0}", <span style={{ color: T.inkSoft, fontWeight: 700 }}>({fmtFull(total)})</span>)}</div>
      {puzzles.length === 0 ? (
        loading ? <LoadingRows lines={2} label={t("불러오는 중…")} height={44} /> : <p style={{ fontSize: 11, color: T.inkSoft }}>{t("푼 퍼즐 없음")}</p>
      ) : (
        /* (v0.1.3 버그 수정) 카드를 좁은 프로필 카드 폭에서 균등 3열(grid 1fr)로 강제 배치하면
           PuzzleCard가 퍼즐 탭 기준 최소폭(148px)보다 훨씬 좁게 눌려 오프닝 이름 같은 텍스트가 한
           글자씩 세로로 쪼개져 보이는 왜곡이 있었다 — 퍼즐 탭과 동일하게 카드 폭을 고정하고, 칸 수를
           늘리는 대신(공간이 좁으므로) 가로 스크롤로 전부 훑어보도록 한다. */
        <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 2, WebkitOverflowScrolling: "touch" }}>
          {puzzles.map((p, i) => <FadeIn key={p.id} index={i} lift style={{ width: 230, minWidth: 230, flexShrink: 0 }}>{renderCard(p, () => openPuzzle(p))}</FadeIn>)}
          {loading && <div style={{ width: 230, minWidth: 230, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><p style={{ fontSize: 11, color: T.inkSoft }}>{t("더 불러오는 중…")}</p></div>}
        </div>
      )}
    </div>
  );
}
// ============================================================================
// 유산(Legacy) — 프로필에 전시하는 "가장 자랑스러운 한 수". 딱 세 종류만 둔다 — 최선의 유산·
// 유일한 유산·탁월한 유산(QLABEL의 best/only/brilliant 등급과 정확히 대응). 각 유산은 사용자가
// 고른 대국(PGN 직접 입력 또는 chess.com 대국)에서 그 등급을 실제로 만족하는 수 하나만 지정할 수
// 있다 — analyzeGame으로 대국 전체를 채점해 검증하므로 아무 수나 우겨 넣을 수 없다.
// 저장 형태(profile.legacies, publishProfile을 통해 pub.legacies로도 그대로 실린다):
//   { best: LegacyEntry|null, only: LegacyEntry|null, brilliant: LegacyEntry|null }
//   LegacyEntry = { sans: string[], moveIndex: number(0-based ply, analyzeGame의 ply와 동일 기준),
//                   playCount: number, beforeCount: number(지정한 수보다 몇 수 전부터 재생을
//                   시작할지 — 재생 시작점은 max(0, moveIndex - beforeCount). 구버전엔 없을 수
//                   있어 없으면 0으로 취급), kinds: string[]|null(sans와 같은 길이, 각 수의 등급 —
//                   analyzeGame 결과에서 그대로 떼어와 재생 시 수 체계 아이콘을 다시 계산하지 않고
//                   보여준다. 구버전에 저장된 항목은 없을 수 있어 null 허용),
//                   side: "w"|"b"(사용자가 플레이한 진영 — chess.com 대국은 g.color로 자동, PGN
//                   직접 입력은 사용자가 선택. 재생 화면에서 이 진영이 항상 아래에 오도록 보드를
//                   뒤집는다. 구버전엔 없을 수 있어 없으면 "w"로 취급), savedAt: number }
// ============================================================================
// (사용자 요청) short — 유산 추가/편집 카드(LegacyManageModal) 제목에 "유산 • 최선"처럼 표시할 때 쓴다.
export const LEGACY_TYPES = [
  { key: "best", kind: "best", label: t("최선의 유산"), short: t("최선") },
  { key: "only", kind: "only", label: t("유일한 유산"), short: t("유일") },
  { key: "brilliant", kind: "brilliant", label: t("탁월한 유산"), short: t("탁월") },
];
// (사용자 요청) 그랜드마스터 보너스 슬롯 키(예: "best2")에서 기반 종류 키("best")를 뽑아낸다 —
// LEGACY_TYPES는 여전히 종류 3개뿐이라, 저장/조회 키와 등급 정보(kind/label/short) 조회 키를 분리한다.
export function legacyBaseKey(slotKey) { return slotKey && slotKey.endsWith("2") ? slotKey.slice(0, -1) : slotKey; }
// (v0.7.7, 사용자 요청 "새 게시물") FEN에서 시작한 게시물은 그 포지션의 차례·수 번호로 센다.
export function legacyRootOf(entry) {
  if (!entry || typeof entry.fen !== "string" || !entry.fen) return null;
  try { return parseFenFull(entry.fen); } catch { return null; }
}
export function legacyMoveLabel(entry) {
  if (!entry || !entry.sans || entry.sans[entry.moveIndex] == null) return "";
  const root = legacyRootOf(entry);
  return moveNumber(entry.moveIndex, root ? root.turn : "w") + entry.sans[entry.moveIndex];
}
// (v0.7.7) 게시물 종류 정보 — 유산 3종은 LEGACY_TYPES, 대국 게시물(game)은 따로. 모르는 종류는 null.
export const GAME_POST_TYPE = { key: "game", kind: "game", get label() { return t("대국"); }, get short() { return t("대국"); } };
export function postTypeInfo(kind) { return kind === "game" ? GAME_POST_TYPE : LEGACY_TYPES.find((x) => x.key === kind) || null; }
// 대국 게시물 제목 — "백 이름 vs 흑 이름 · 결과"(이름이 비면 백·흑).
export function gamePostTitle(entry) {
  const m = (entry && entry.meta) || {};
  return (m.white || t("백")) + " vs " + (m.black || t("흑")) + (m.result && m.result !== "*" ? ", " + m.result : "");
}
// 유산 블록 공통 스타일 — 채워진 칸(LegacyStoneTile)과 빈 칸(LegacyEmptySlot)이 완전히 같은 크기·
// 재질(어보니+브래스)을 쓰도록 버튼 자체의 스타일을 하나로 공유한다(사용자 요청: 추가 전후로 블록
// 크기가 달라 보이던 문제).
export const LEGACY_BLOCK_BTN_STYLE = {
  // (v0.7.3) 고대 그리스 양식 — 에게해 청색 대리석 바탕 + 금 테두리(이중 액자) + 위쪽 그리스 키(메안더) 띠. 보드가 잘 보이도록 칸 자체도 더 크게(LegacyGrid의 2열).
  width: "100%", aspectRatio: "5 / 6", boxSizing: "border-box", borderRadius: 6, position: "relative", overflow: "hidden",
  background: "linear-gradient(160deg, #20324D 0%, #14213A 55%, #0C1424 100%)",
  border: "2px solid #D4AF5F",
  boxShadow: "inset 0 0 0 3px #0C1424, inset 0 0 0 4px rgba(212,175,95,.55), inset 0 -16px 24px -16px rgba(0,0,0,.8), 0 6px 14px -6px rgba(0,0,0,.7), 0 0 0 1px rgba(0,0,0,.6)",
  cursor: "pointer", padding: "8px 4px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5,
};
// 그리스 키(메안더) 무늬 — 금색 선, 가로로 반복.
const GREEK_KEY_URL = "url(\"data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'><g fill='none' stroke='#D4AF5F' stroke-width='1.1' stroke-linecap='square'><path d='M0 7H3V1H9V7H12'/><path d='M5 7V4H7V7'/></g></svg>") + "\")";
/** 월계수 가지(좌우 대칭으로 쓴다) — 수 이름 양옆 장식. (v0.7.5, 사용자 요청) 파셋 규칙: 잎은 밝은 반·어두운 반, 줄기는 가늘어지는 채운 면. */
export function LaurelBranch({ flip, size = 16, color = "#D4AF5F" }) {
  const R = facetRamp(color);
  return (
    <svg aria-hidden="true" width={size} height={size * 1.3} viewBox="0 0 16 21" style={{ transform: flip ? "scaleX(-1)" : "none", flexShrink: 0 }}>
      <path d={taperedStem(12, 20, 2.6, 12.5, 4, 2, 1.5, 0.5)} fill={R.l4} />
      {[[4.5, 4.5, -25], [8, 7.5, 10], [4, 9.5, -30], [8.5, 12.5, 15], [5, 14.5, -25], [9.5, 17, 20]].map(([x, y, a], i) => {
        // 예전 타원 잎과 같은 자리·각도. 잎 끝은 위쪽(가지 끝 방향)을 향하게 a 또는 a+180 중 위를 향하는 쪽을 고른다
        const d = Math.sin((a * Math.PI) / 180) < 0 ? a : a + 180, r = (d * Math.PI) / 180, L = 5.4;
        return <FacetLeaf key={i} x={x - Math.cos(r) * L / 2} y={y - Math.sin(r) * L / 2} rot={d} sz={L / 1.35} R={R} mirror={!!flip} />;
      })}
    </svg>
  );
}
// 금빛 광택 + 위쪽 그리스 키 띠 + 안쪽 액자선 — 채워진 칸·빈 칸이 함께 쓴다.
export function LegacyBlockDecor() {
  return (
    <>
      <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(125deg, rgba(236,203,134,.14) 0%, rgba(236,203,134,0) 38%)", pointerEvents: "none" }} />
      <span aria-hidden="true" style={{ position: "absolute", top: 7, left: 9, right: 9, height: 8, backgroundImage: GREEK_KEY_URL, backgroundRepeat: "repeat-x", backgroundSize: "12px 8px", backgroundPosition: "center", opacity: .95, pointerEvents: "none" }} />
      <span aria-hidden="true" style={{ position: "absolute", top: -22, left: "50%", transform: "translateX(-50%)", width: "150%", height: 44, background: "radial-gradient(closest-side, rgba(212,175,95,.28), transparent)", pointerEvents: "none" }} />
    </>
  );
}
// (사용자 요청) 채워진 칸이 하나뿐이어도(남의 프로필처럼 빈 칸을 아예 안 그리는 화면에서) flex:1이
// 남은 공간을 혼자 다 차지해 유난히 커 보이던 문제 — 항상 "3칸 중 1칸" 몫의 고정 너비만 쓰도록,
// 형제가 몇 개든 커지지 않는 flex-basis를 준다(행의 gap:8 기준, 3칸-2간격).
export const LEGACY_TILE_FLEX = "0 0 calc((100% - 16px) / 3)";
// 유산 블록 — 이미지 자산 없이, 사이트 전반에서 쓰는 어보니(진갈색)·브래스(금색) 팔레트만으로
// 만든 라운딩 사각 블록. 이미 저장된 유산을 보여주며, 누르면 LegacyRevealScreen이 열린다.
// (사용자 요청) 등급 라벨 텍스트 대신, 그 등급에 해당하는 수 체계 아이콘을 블록 우상단에 — 같은
// 색 원형 배경 없이, 블록 밖으로 살짝 삐져나올 만큼 크게 — 띄운다. 편집 버튼은 우하단으로.
// (v0.3.4 기능) size(px) — 프로필의 3칸 행(LEGACY_TILE_FLEX, 부모 폭에 비례)이 아니라 고정 픽셀
// 크기로도 쓸 수 있게 한다. 채팅에 공유된 유산 카드가 프로필과 정확히 같은 디자인을 재사용하기
// 위해 추가했다 — 채팅 말풍선처럼 3칸 행 맥락이 없는 곳에서는 flex-basis 대신 고정 폭이 필요하다.
// (v0.7.1 기능, 사용자 요청) 유산 수를 둔 직후의 포지션 전체 — 사용자 진영이 아래로 오게 뒤집고, 유산 수의 출발·도착 칸을
// 등급 색으로 칠한다. 칸 크기를 실제 폭에서 재야 기물(PieceGlyph, 숫자 size)이 칸에 맞는다.
export function legacyEntryPosition(entry) {
  if (!entry || !Array.isArray(entry.sans) || entry.sans[entry.moveIndex] == null) return null;
  // 들어오는 곳에서 normalizeLegacyEntry로 거르지만(BUG-130), 미리보기 하나 때문에 화면 전체가 깨지지 않도록 여기서도 막는다.
  try {
    const root = legacyRootOf(entry);   // (v0.7.7) FEN에서 시작한 게시물
    const before = boardOfRoot(root, entry.sans.slice(0, entry.moveIndex));
    const info = sanSrc(before, stripSuffix(entry.sans[entry.moveIndex]), plyIsWhite(entry.moveIndex, root ? root.turn : "w") ? "w" : "b");
    return { board: boardOfRoot(root, entry.sans.slice(0, entry.moveIndex + 1)), from: info ? info.from : null, to: info ? info.to : null };
  } catch { return null; }
}
export function LegacyMiniBoard({ entry, color }) {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pos = useMemo(() => legacyEntryPosition(entry), [entry]);
  if (!pos) return <div ref={ref} style={{ width: "100%", aspectRatio: "1 / 1" }} />;
  const flip = (entry.side || "w") === "b";
  const cell = w / 8;
  const isMoveSq = (r, c) => (pos.from && pos.from[0] === r && pos.from[1] === c) || (pos.to && pos.to[0] === r && pos.to[1] === c);
  return (
    <div ref={ref} aria-hidden="true" style={{ width: "100%", aspectRatio: "1 / 1", display: "grid", gridTemplateColumns: "repeat(8,1fr)", gridTemplateRows: "repeat(8,1fr)", borderRadius: 2, overflow: "hidden",
      boxShadow: "0 0 0 1px rgba(0,0,0,.8), 0 0 0 2px rgba(212,175,95,.5)" }}>
      {Array.from({ length: 64 }, (_, k) => {
        const vr = k >> 3, vc = k & 7;
        const r = flip ? 7 - vr : vr, c = flip ? 7 - vc : vc;
        const p = pos.board[r][c];
        const light = (vr + vc) % 2 === 0;
        const hit = isMoveSq(r, c);
        return (
          <div key={k} style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center",
            background: light ? "#C9A86E" : "#6E4B2A" }}>
            {hit && <span style={{ position: "absolute", inset: 0, background: color, opacity: pos.to && pos.to[0] === r && pos.to[1] === c ? 0.62 : 0.4 }} />}
            {p && cell > 0 && <span style={{ position: "relative", display: "inline-flex" }}><PieceGlyph type={p.t} color={p.c} size={cell * 0.9} pieceSkin="classic" /></span>}
          </div>
        );
      })}
    </div>
  );
}
const LEGACY_TILE_ICON_BTN = { position: "absolute", bottom: 5, zIndex: 2, width: 18, height: 18, borderRadius: 6, background: "rgba(14,9,5,.7)", color: T.brassHi, border: "1px solid rgba(196,154,80,.35)",
  cursor: "pointer", fontSize: 10, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 };
export function LegacyStoneTile({ typeInfo, entry, onOpen, onEdit, onShare, size, likeCount, isLiked, onToggleLike }) {
  const color = QCOLOR[typeInfo.kind] || "#D4AF5F";   // (v0.7.7) 대국 게시물(game)은 금색
  const moveLabel = typeInfo.kind === "game" ? gamePostTitle(entry) : legacyMoveLabel(entry);
  return (
    <div style={{ position: "relative", flex: size ? "0 0 auto" : LEGACY_TILE_FLEX, width: size || undefined, minWidth: 0 }}>
      {/* (v0.7.1, 사용자 요청) 수 이름 대신 유산 수를 둔 직후의 포지션 전체를 보드로 보여 준다. 수 이름은 아래 띠에 작게. */}
      <button onClick={onOpen} className="press" title={t("{0} (눌러서 재생)", (typeInfo.label))} aria-label={typeInfo.label + " " + moveLabel}
        style={{ ...LEGACY_BLOCK_BTN_STYLE, padding: "20px 8px 4px", gap: 0, justifyContent: "flex-start" }}>
        <LegacyBlockDecor />
        <div style={{ position: "relative", width: "100%", flexShrink: 0 }}><LegacyMiniBoard entry={entry} color={color} /></div>
        {/* 아래 띠: 월계수 사이에 수 이름(등급 색). 좌우 끝은 편집·공유 버튼 자리라 비워 둔다. */}
        <div style={{ position: "relative", flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 3, padding: "0 16px", boxSizing: "border-box", borderTop: "1px solid rgba(212,175,95,.35)", marginTop: 6 }}>
          <LaurelBranch size={13} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontFamily: LEGACY_FONT, fontWeight: 900, fontSize: 13, lineHeight: 1, color,
            textShadow: "0 1px 0 rgba(0,0,0,.9), 0 0 8px " + color + "77" }}>{moveLabel}</span>
          <LaurelBranch size={13} flip />
        </div>
      </button>
      {/* 버튼(overflow:hidden) 바깥의 형제로 둬야 살짝 삐져나오는 효과가 실제로 잘리지 않는다. */}
      <span aria-hidden="true" style={{ position: "absolute", top: -9, right: -9, zIndex: 2, pointerEvents: "none", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.65))" }}>{typeInfo.kind === "game" ? <Swords size={26} color="#D4AF5F" /> : badgeIcon(typeInfo.kind, 26)}</span>
      {/* (사용자 요청) 좌상단에 좋아요 — 아이콘 + 수를 표시하고, 눌러서 좋아요를 토글한다. 보드를 덜 가리도록 작은 알약으로. */}
      {onToggleLike && (
        <button onClick={(e) => { e.stopPropagation(); onToggleLike(); }} aria-label={t("유산 좋아요")} title={t("좋아요")} className="press"
          style={{ position: "absolute", top: 2, left: 2, zIndex: 2, display: "inline-flex", alignItems: "center", gap: 2, padding: "2px 5px", borderRadius: 999, background: "rgba(14,9,5,.78)", color: isLiked ? T.brassHi : T.ivory, border: "1px solid " + (isLiked ? T.brass : "rgba(0,0,0,.8)"), cursor: "pointer" }}>
          <ThumbsUp size={9} fill={isLiked ? T.brassHi : "none"} />
          <span style={{ fontSize: 9, fontWeight: 800, lineHeight: 1 }}>{likeCount || 0}</span>
        </button>
      )}
      {/* (사용자 요청) 편집(펜) 아이콘은 좌하단으로, 공유(종이비행기) 아이콘은 우하단 — 보드 아래 띠의 양 끝. */}
      {onEdit && <button onClick={(e) => { e.stopPropagation(); onEdit(); }} aria-label={t("유산 편집")} title={t("편집")} className="press" style={{ ...LEGACY_TILE_ICON_BTN, left: 4 }}>✎</button>}
      {onShare && <button onClick={(e) => { e.stopPropagation(); onShare(); }} aria-label={t("유산 공유")} title={t("공유")} className="press" style={{ ...LEGACY_TILE_ICON_BTN, right: 4 }}><Send size={10} /></button>}
    </div>
  );
}
export function GoogleG() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
// (v0.4.3 기능, 사용자 요청) Apple/Facebook 로그인 버튼 아이콘 — Google과 같은 자리에 나란히 둔다.
// 각 제공자 브랜드 가이드라인 색(Apple: 검정, Facebook: #1877F2)에 맞춘 단색 버튼.
export function AppleLogo() {
  return (
    <svg width="15" height="15" viewBox="0 0 384 512" aria-hidden="true" fill="#fff">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}
export function FacebookLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#fff" d="M22 12.06C22 6.51 17.52 2 12 2S2 6.51 2 12.06c0 5 3.66 9.13 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.91h-2.33V22c4.78-.81 8.44-4.94 8.44-9.94z" />
    </svg>
  );
}
// (v0.4.6 기능, 사용자 요청) MID 기반 친구 초대 링크 박스 — 계정 센터·친구 추가 카드 둘 다에서
// 재사용한다(전에는 계정 센터에만 있었다). mid만 있으면 이 링크를 열었을 때(로그인 상태라면)
// 자동으로 나에게 친구 요청이 간다(UserProfilePage의 autoInvite).
// (버그 수정, 사용자 요청) 예전엔 박스 높이가 한 줄로 고정돼 있어 링크 전체가 "..."로 잘려 보였다 —
// 줄바꿈을 허용해 링크 전체가 항상 다 보이도록 하고, 늘어난 세로 공간에 복사·공유 버튼을 같은
// 크기로 위아래로 쌓았다. 복사 버튼 아이콘은 MID 복사 버튼과 통일해 종이 2장(Copy)으로, 공유
// 버튼은 예전에 복사 버튼이 쓰던 Share2 아이콘을 그대로 물려받고 브라우저의 공유 시트(Web Share
// API)를 띄운다 — 지원하지 않는 브라우저(대부분의 데스크톱)에서는 조용히 복사로 대신한다.
export function InviteLinkBox({ mid }) {
  if (!mid) return null;
  const inviteLink = SITE_URL + "/user/" + mid + "?invite=friend";
  return (
    <div style={{ padding: "10px 12px 4px", marginBottom: 14, borderRadius: 10, background: "rgba(196,154,80,.12)", border: "1px solid rgba(196,154,80,.35)" }}>
      <div style={{ fontSize: 10, fontWeight: 800, color: T.brass, letterSpacing: ".06em", marginBottom: 8 }}>{t("친구 초대 링크")}</div>
      <ShareLinkBlock url={inviteLink} title={t("OpenChess 친구 초대")} text={t("OpenChess에서 함께 체스 두기")} />
    </div>
  );
}
