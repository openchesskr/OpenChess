// (v0.6.0, App.jsx 분할 · v0.7.3 learn.jsx → analysis.jsx) 'analysis'(분석 탭) 화면과 그 화면만 쓰는 조각
// 동작 변경 없이 App.jsx에서 그대로 옮겼다(REFACTOR_NOTES.md Phase 3 참고).
import { SideSquare } from "../components/sideSquare.jsx";
import { lichessFetchWithRetry, lichessForeground, LICHESS_API, masterGamesFor, masterGameMoves } from "../lib/lichessApi.js";
import { autoMoveKeywords, blockKeywords } from "../lib/moveKeywords.js";
import { apiUrl } from "../lib/siteConfig.js";
import { CommunityBlock } from "../components/communityBlock.jsx";
import { BRASS_SCROLLBAR, BrassScrollStyle, MoreBelowHint, BrassScrollArea } from "../components/brassScroll.jsx";
import { MasterNameLink } from "../components/masterLink.jsx";   // (v0.7.6) 마스터 이름 → /master 페이지
import { LOOP, engineLineGapMs } from "../lib/perfMode.js";
import CustomScroll from "../components/CustomScroll.jsx";
import { isRepetitionDraw, sansToUci, stripSuffix, looksLikeFen, parseFenFull, startBoard, sanSrc, legalDests, applySan, boardToFen, sqName, STANDARD_START_FEN, EDITOR_EMPTY_FEN, castleRightsStr, epTargetFromMoveInfo, moveNumber, pvUciToSans, sansToFen, MAX_SEARCH_DEPTH, boardFromSans, uciToSan, decorateSan, canMove, drawKindLabel, replayFromFen, plyIsWhite, decorateLine, epTarget, countLegalMoves, gameEndState, fenOfRoot, colorOfRoot, boardOfRoot, fenLegalDests, liveLegalDests, buildSan } from "../lib/chessRules.js";
import { fullPlayerName } from "../lib/masterFullName.js";
import { masterInfoLine } from "../lib/masterSearchInfo.js";
import { rankMasterMatches } from "../lib/masterNameSearch.js";
import { StatsViewToggle } from "../components/statsViewToggle.jsx";
import { profileGameRowToGame, fetchProfileGameRows } from "./gameHistory.jsx";
import { masterFlag } from "../data/masterNames.js";
import { SearchResultRow, searchDropStyle } from "../components/searchResultRow.jsx";
import { tournamentOfEvent } from "../lib/eventLink.js";
import { SB_ON, sbSelect, sbInsert, sbRpc, sbPatch, sbDelete } from "../lib/supabaseClient.js";
import { useSettledKey } from "../lib/useSettledKey.js";
import { parsePgnMoves, sansToPgnText, parsePgnSans, autoResultFromPgn, splitPgnGames, parsePgnGameForImport } from "../lib/pgn.js";
import { mateWhiteWins, SITE_FONT, dedupeEngineLines, SEQ_FONT, EngineLines } from "../components/engineLines.jsx";
import React, { useState, useMemo, useRef, useEffect, useCallback, useLayoutEffect, startTransition } from "react";
import { T, BOARD_GLOSS } from "../lib/theme.js";
import { BOARD_SCAN_ON } from "../lib/aiFeatures.js";
import { STRIP_TOUCH, useDragScroll } from "../lib/dragScroll.js";
import { ListChecks, Check, Copy, ClipboardPaste, RefreshCw, Eraser, Trash2, Save, ChevronsLeft, RotateCcw, RotateCw, ChevronsRight, Play, X, ChevronLeft, ChevronRight, ThumbsUp, ThumbsDown, BookOpen, MessageSquare, ChevronUp, ChevronDown, ArrowLeft, Book, Pencil, Crown, Sparkles, Search, ArrowUpDown, Cpu, Plus, MoreVertical } from "../components/ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { PieceGlyph } from "../components/pieces.jsx";
import { motion } from "framer-motion";
import { QCOLOR } from "../lib/moveKinds.js";
import { fmtEvalCp, matePliesOf, ownPriorMoveWasSacrifice, gradeMoveKind, isSacrifice, stickyBrilliant } from "../lib/moveQuality.js";
import { KeywordScroll, MarqueeText, KW } from "../components/keywordScroll.jsx";
import { PendingDots, QLABEL } from "../components/badges.jsx";
import { computeRatingChanges } from "../lib/chesscom.js";
import { BestMoveJumpButton, ListPager, NavBtn } from "../components/uiPrimitives.jsx";
import { playMoveSfx } from "../lib/prefs.js";
import { kwSettled, AnimatedMove, BoardWithMaterial, CONTENT, ChesscomLogo, CircleBadge, FadeIn, ImageSourceMenu, Mascot, MaterialIcon, ReviewPromoPrompt, SNAP, SequenceBar, WinBar, _lichessCache, addsFor, analyzePoolSize, assignTiers, bootAnalysisWorker, callEvaluateMulti, containsBannedWord, devAddEntry, fetchLichess, lichessCachedFresh, findOpeningPathByFuzzyName, fmtFull, forceKindFor, getAnalysisPool, gradeMoveKindConfirmed, isBookMoveAt, isUnbooked, lichessFetchJson, moverEval, nameOverride, poolWorker, relTime, sacCheckSync, sacConfirmListeners, sacVerdict, scanImageFile, singleRecaptureCheck, snapNode, useBoardSize, useNarrow, useSacConfirmTick, usersProfiles } from "./common.jsx";

import { t, tx, WORD_BREAK } from "../lib/i18n.js";
import { useActivity } from "../lib/myActivity.js";
import { LoadingRows } from "../components/motionKit.jsx";
import UgcText from "../components/UgcText.jsx";
import { useTabMemory } from "../lib/tabMemory.js";
import { PieceIcon } from "../components/pieceIcons.jsx";   // (v0.8.0) 계산 중 안내 상자의 파셋 기물
import { readClipboardText } from "../lib/share.js";
async function lichessFetchText(url) {
  const hit = _lichessCache.get(url);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return hit.data;
  const data = await (await lichessFetchWithRetry(url)).text();
  _lichessCache.set(url, { t: Date.now(), data });
  return data;
}
// (기능) 집중분석의 "마스터 대국" 목록 — 이 수가 두어진 실제 마스터 게임(대국자·레이팅·결과).
// (버그 보충) 예전엔 12개만 가져와 전부를 한 화면에 나열했다 — Lichess 마스터 DB 익스플로러가
// 실제로 내려주는 최대치(15개)까지 가져와, 화면에서는 페이지를 넘기며(+ 정렬) 볼 수 있게 한다.
async function fetchMasterTopGames(sans, count = 15) {
  const uci = sansToUci(sans).join(",");
  // (v0.6.6) moves=12 — 같은 요청으로 이 포지션의 마스터 DB 전체 승·무·패와 많이 둔 다음 수 통계도 받는다(집중 분석 마스터 통계 요약).
  const url = LICHESS_API + "?master=1&play=" + uci + "&moves=12&topGames=" + count;
  const j = await lichessFetchJson(url);
  const games = (j.topGames || []).map((g) => ({ id: g.id, winner: g.winner || null, white: g.white, black: g.black, year: g.year, date: /^\d{4}-\d\d$/.test(g.month || "") ? g.month.replace("-", ".") : null }));   // Lichess는 월(month)까지 준다
  const stats = { white: j.white || 0, draws: j.draws || 0, black: j.black || 0, moves: (j.moves || []).map((m) => ({ san: m.san, white: m.white || 0, draws: m.draws || 0, black: m.black || 0, avg: m.averageRating || null })) };
  return { games, stats };
}
// (v0.2.3 기능) 개발자가 수동으로 추가한 마스터 대국(master_games_dev) — Lichess 마스터 DB에 없는
// 유명 대국을 보충한다. sans(그 대국의 전체 SAN 배열)가 지금 보고 있는 수순을 접두사로 포함하는
// 대국만 골라 Lichess topGames와 같은 모양({id,winner,white,black,year})으로 변환해 돌려준다 —
// id에 "dev_" 접두사를 붙여 onOpenMasterGame/onOpenMasterGameReview가 Lichess PGN 엔드포인트 대신
// 이 테이블에서 곧장 기보를 가져오도록 구분한다.
async function fetchDevMasterGames(sans) {
  if (!SB_ON) return [];
  const rows = await sbSelect("master_games_dev?select=id,white_name,white_rating,black_name,black_rating,year,result,sans&order=year.desc&limit=500");
  const key = sans.map(stripSuffix);
  return (rows || [])
    .filter((r) => Array.isArray(r.sans) && r.sans.length >= key.length && key.every((s, i) => stripSuffix(r.sans[i]) === s))
    .map((r) => ({
      id: "dev_" + r.id,
      winner: r.result === "1-0" ? "white" : r.result === "0-1" ? "black" : null,
      white: { name: r.white_name, rating: r.white_rating },
      black: { name: r.black_name, rating: r.black_rating },
      year: r.year,
    }));
}
// (기능) 외부 대국 데이터베이스(선수/이벤트/오프닝 묶음)에서 뽑아낸 정적 마스터 대국 —
// scripts/build-master-games.mjs로 data/master-games.json 생성. Lichess 마스터 DB 표본이
// 적은 포지션을 보충하려고 만들었지만, 지금은 "출처 구분 없이 항상 합쳐서 보여주기"로 정해서
// 매번 Lichess·개발자 추가분과 함께 합친다. 최초 1회만 fetch해서 메모리에 캐싱 — 파일이 몇 MB급이라
// 초기 번들에는 안 넣고 마스터 대국을 처음 조회할 때만 지연 로드한다.
// Lichess 마스터 DB + 개발자 추가분 + 외부 정적 데이터를 한 목록으로 합친다 —
// 화면(FocusPanel)에서 출처를 구분하지 않는다.
async function fetchAllMasterGames(sans, count = 15) {
  // (v0.8.0) 정적 DB는 필요한 조각만 받는다(lib/lichessApi.js masterGamesFor) — 2수 이하 수순은 대표 대국(sample)과 정확한 통계.
  const [lichessRes, local] = await Promise.all([
    fetchMasterTopGames(sans, count).catch(() => ({ games: [], stats: null })),
    masterGamesFor(sans),
  ]);
  // (v0.6.6, 사용자 요청) Lichess 대표 대국·개발자 추가분은 대회 정보가 없어 마스터 통계 목록에서 뺀다 — 목록은 정적 DB만(통계 숫자만 Lichess 집계).
  // 통계: Lichess 마스터 DB 전체 집계가 있으면 그것(표본 최대), 없으면 정적 DB 집계(오프라인·Lichess 장애 때도 동작).
  const ls = lichessRes.stats, lichessOk = ls && ls.white + ls.draws + ls.black > 0;
  return { games: local.games, stats: lichessOk ? ls : local.stats, total: local.total, sample: local.sample };
}
async function addDevMasterGame({ whiteName, whiteRating, blackName, blackRating, year, pgn, sans, result }) {
  await sbInsert("master_games_dev", {
    white_name: whiteName, white_rating: whiteRating || null,
    black_name: blackName, black_rating: blackRating || null,
    year: year || null, pgn, sans, result,
  });
}
// PostgREST는 JSON 배열 하나를 POST 본문으로 보내면 여러 행을 한 번에 insert해 준다(sbInsert 그대로
// 재사용 가능) — 다만 대국이 아주 많을 때 요청 하나가 지나치게 커지지 않도록 묶음 단위로 나눠 보낸다.
async function addDevMasterGamesBulk(rows, chunkSize = 200) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize).map((r) => ({
      white_name: r.whiteName, white_rating: r.whiteRating || null,
      black_name: r.blackName, black_rating: r.blackRating || null,
      year: r.year || null, pgn: r.pgn, sans: r.sans, result: r.result,
    }));
    await sbInsert("master_games_dev", chunk);
  }
}
async function fetchMasterGamePgn(id) {
  const text = await lichessFetchText(LICHESS_API + "?pgn=" + id);
  return parsePgnMoves(text);
}
// (v0.2.3 기능) id가 "dev_"로 시작하면 개발자가 추가한 마스터 대국(master_games_dev)에서, 아니면
// 기존처럼 Lichess에서 기보를 가져온다 — onOpenMasterGame/onOpenMasterGameReview가 출처를 몰라도
// 되도록 이 함수 하나로 분기를 감춘다.
async function fetchAnyMasterGamePgn(id) {
  if (typeof id === "string" && id.startsWith("dev_")) {
    if (!SB_ON) throw new Error("no-db");
    const rows = await sbSelect("master_games_dev?id=eq." + id.slice(4) + "&select=sans&limit=1");
    if (!rows || !rows[0]) throw new Error("not-found");
    return rows[0].sans;
  }
  if (typeof id === "string" && id.startsWith("extm_")) {
    const mv = await masterGameMoves(+id.slice(5));   // (v0.8.0) 그 대국이 든 조각만 받는다
    if (!mv) throw new Error("not-found");
    return mv;
  }
  return fetchMasterGamePgn(id);
}
/* ============================================================ 내부 해설 데이터 (한글) ============================================================ */
const EXPLAIN = {
  "": t("백의 첫 수. e4, d4가 압도적. b4(폴란드), f4(버드)처럼 평가가 떨어지는 수는 부정확으로 분류"),
  "e4": t("킹 폰 오프닝. 중앙 점유, 비숍, 퀸 길을 열어 빠른 전개와 공격"),
  "d4": t("퀸 폰 오프닝. e4보다 폐쇄적, 전략적, 안정적인 중앙 장악"),
  "e4 e5 Nf3 Nc6 Bc4": t("이탈리안 게임. 비숍을 c4로 보내 f7 약점 공략. 흑 …Bc5(지우코 피아노) 또는 …Nf6(투 나이츠)"),
  "e4 e5 Nf3 Nc6 Bb5": t("루이 로페즈(스패니시). 흑 c6 나이트를 압박해 e5 폰 수비를 흔듦. 가장 깊이 연구된 오프닝 중 하나"),
  "e4 c5": t("시칠리안 디펜스. 비대칭 구조로 반격. 최상위에서 가장 인기 있는 e4 대응"),
  "d4 Nf6 c4 e6": t("님조/퀸즈 인디언 계열 입구. 흑이 유연하게 중앙 통제"),
};
function explainFor(sans) {
  const k = sans.join(" ");
  if (CONTENT.explains[k]) return CONTENT.explains[k];
  if (EXPLAIN[k]) return EXPLAIN[k];
  const n = snapNode(sans);
  if (n && n.opening) return t("{0} 정석 이론대로 전개되는 라인", (n.opening.name));
  return null;
}
/* ============================================================ 퍼즐: 실수 응징 시퀀스 ============================================================ */
/* key = "<경로 SAN 공백연결>|<실수 SAN>" ; line = 실수 이후 수순(첫 수가 응징하는 쪽) */
const PUNISH = {
  "e4 e5 Nf3|f6": {
    opening: "Damiano Defense", mistake: "f6",
    why: t("2...f6는 f7-킹 대각선을 약화시키고 나이트 출구를 막는 대표적인 악수. 백은 e5 폰을 희생해 바로 응징 가능"),
    line: ["Nxe5", "fxe5", "Qh5+"],
    steps: [t("3.Nxe5! 나이트를 내주고 폰을 잡으며 f7-h5 대각선 공략"), t("3...fxe5 받으면(거의 강제) e8-h5 대각선이 완전히 열림"), t("4.Qh5+ 더블 어택. 4...Ke7 5.Qxe5+로 룩까지 따내며 백 대승")],
  },
  "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5|Nxd5": {
    opening: "Fried Liver Attack", mistake: "Nxd5",
    why: t("5...Nxd5?는 폰을 되찾지만 f7이 무방비. 백은 나이트를 희생하는 프라이드 리버로 응징"),
    line: ["Nxf7", "Kxf7", "Qf3+"],
    steps: [t("6.Nxf7! 나이트를 희생해 킹을 끌어냄"), t("6...Kxf7 받으면 킹이 노출"), t("7.Qf3+ 킹과 d5 나이트를 동시에 공격. 백이 주도권")],
  },
};
function punishFor(sans, san) { return PUNISH[sans.join(" ") + "|" + san] || null; }
// (18차 기능4) 주요 분기점 전면 개편 — 기존 분기점(BRANCH 기본값·구 branches 데이터)은 모두 폐기하고,
// 새로 지정하는 것만 branches18 네임스페이스에 저장한다. 분기점이 없으면 대신 "수 추천" 블록이 표시된다.
function branchFor(key) { const v = (CONTENT.branches18 || {})[key]; return v || null; }
function recommendReasonFor(key) { const v = (CONTENT.recommends || {})[key]; return v || null; }
function isMainline(key, san) { return !!CONTENT.mainline[key + "|" + san]; }
function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
// (사용자 요청) 오프닝 명칭이 바뀌면, 그 이름을 접두사로 쓰던 자손 수들의 오프닝 명칭도 그 접두사만
// 자연스럽게 함께 바뀐다 — 예: "Queen's Gambit"을 "QG"로 바꾸면 "Queen's Gambit Declined"도
// "QG Declined"로. path 아래(자기 자신 제외) 실제 이론 트리(SNAP.tree)를 훑어, 그 자신의 이름
// (개발자 오버라이드 우선, 없으면 원본 ECO 이름)이 oldName으로 시작하는 노드만 오버라이드를 새로
// 써 넣는다 — 이름이 전혀 없거나 단순히 그 이름을 물려받기만 하는(자기 이름이 없는) 노드는 건드리지
// 않는다(부모 조회 시 자동으로 새 이름을 따라간다).
function cascadeRenameOpeningDescendants(path, oldName, newName) {
  if (!oldName || !newName || oldName === newName) return;
  const prefix = path.join(" ");
  const boundaryRe = new RegExp("^" + escapeRegExp(oldName) + "(?=[:,]|\\s|$)");
  for (const key in SNAP.tree) {
    if (key === prefix || !key.startsWith(prefix + " ")) continue;
    const nd = SNAP.tree[key];
    if (!nd || !nd.opening || !nd.opening.name) continue;
    const parts = key.split(" ");
    const lastSan = parts[parts.length - 1];
    const parentKey = parts.slice(0, -1).join(" ");
    const cur = nameOverride(parentKey, lastSan) ?? nd.opening.name;
    if (!boundaryRe.test(cur)) continue;
    CONTENT.names[parentKey + "|" + stripSuffix(lastSan)] = newName + cur.slice(oldName.length);
  }
}
// (버그 수정) 대국 목록의 수 체계 아이콘 표시(탁월/유일/실수/블런더 개수)는 목록에 뜨는 모든 대국을
// 자체 엔진으로 전체 분석해야 해서 계산 시간이 너무 오래 걸려 제거했다 — "게임 리뷰"(/review)의
// 명시적 분석 버튼을 눌렀을 때만 엔진 분석을 돌린다.
function whiteEval(m) { if (m.live) return m.live.mate != null ? (mateWhiteWins(m.live.mate, m.live.win) ? 1000 : -1000) : m.live.cp; if (m.evalCp != null) return m.evalCp; if (m.mate != null) return m.mate > 0 ? 1000 : -1000; return null; }
// (20차) 평가치 바 표기용 — 숫자로 뭉개지 않고 {cp}|{mate,win}을 그대로 넘겨 메이트를 M수로 표기할 수 있게 한다.
function whiteEvalObj(m) {
  if (m.live) return m.live.mate != null ? { mate: m.live.mate, win: m.live.win || (m.live.mate > 0 ? "w" : "b"), plies: m.live.plies } : { cp: m.live.cp };
  if (m.evalCp != null) return { cp: m.evalCp };
  if (m.mate != null) return { mate: m.mate, win: m.mate > 0 ? "w" : "b" };
  return null;
}
// (UI2) 현재 기보 복사. (v0.6.4) 예전엔 FEN/PGN 붙여넣기 버튼과 모달도 여기 있었는데, 보드 편집 화면(BoardEditorModal)의 "불러오기"로 통합하고 버튼은 없앴다.
function NotationTools({ sans, startColor }) {
  const [copied, setCopied] = useState(false);
  const iconBtn = { width: 26, height: 26, borderRadius: 7, background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.18)", color: T.brassHi, display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 };
  const copy = async () => {
    const out = sansToPgnText(sans, startColor) || t("(시작 위치)");
    try { await navigator.clipboard.writeText(out); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { }
  };
  return <button onClick={copy} title={t("현재 기보 복사")} aria-label={t("현재 기보 복사")} className="press" style={iconBtn}>{copied ? <Check size={13} /> : <Copy size={13} />}</button>;
}
// (v0.3.5 기능) 사용자 요청 — 분석 탭 보드 편집기. 팔레트에서 기물을 골라 보드 칸에 콕콕 찍어 원하는
// 포지션을 처음부터 구성하고, 차례·캐슬링 권리를 직접 지정한 뒤 완료하면 NotationTools의 FEN
// 붙여넣기와 똑같은 계약(onLoadFen(parseFenFull 결과))으로 그 포지션의 FEN 모드로 들어간다.
const EDITOR_PALETTE_PIECES = ["K", "Q", "R", "B", "N", "P"];
// (v0.5.1 기능, 사용자 요청 → 항상 켜짐으로 변경) 보드 편집기 — 그 캐슬링에 필요한 킹·룩이 표준
// 시작 칸(백 K:e1·h1, Q:e1·a1 / 흑 k:e8·h8, q:e8·a8 — board[r][c]는 r=0이 랭크8, c=0이 파일a이므로
// 각각 [7,4]/[7,7]/[7,0]과 [0,4]/[0,7]/[0,0])에 정확히 있지 않은 순간 그 권리를 자동으로 꺼 준다.
// 반대(다시 제자리로 돌아오면 권리가 되살아나는 것)는 절대 하지 않는다 — 캐슬링 권리는 "그 기물이
// 게임 시작 이후 한 번도 움직이지 않았다"는 과거 이력에 관한 정보라, 편집기 조작으로 우연히 다시
// 표준 칸과 같은 배치가 됐다고 그 이력까지 되살아나는 건 아니기 때문이다(실제 체스 규칙과 같은
// 태도 — updateCastleRights가 실제 대국에서 하는 일과 동일한 원칙, 다만 이쪽은 "한 수" 단위가
// 아니라 "지금 이 순간의 배치"만 보고 판단한다는 점이 다르다). 처음엔 기본 꺼짐인 opt-in
// 체크박스로 뒀다가, 사용자 요청으로 옵션 자체를 없애고 항상 적용되도록 바꿨다.
function clearInvalidCastleRights(board, rights) {
  const has = (r, c, color, type) => { const p = board[r][c]; return !!p && p.c === color && p.t === type; };
  const wK = has(7, 4, "w", "K"), bK = has(0, 4, "b", "K");
  return {
    K: !!rights.K && wK && has(7, 7, "w", "R"),
    Q: !!rights.Q && wK && has(7, 0, "w", "R"),
    k: !!rights.k && bK && has(0, 7, "b", "R"),
    q: !!rights.q && bK && has(0, 0, "b", "R"),
  };
}
// (버그 수정) 예전엔 앙파상을 아예 다루지 않아, FEN을 직접 입력·붙여넣기·이미지 스캔해도 그 안의
// 앙파상 타깃 필드가 항상 "-"로 버려졌다 — 그렇게 만든 포지션으로 곧장 PLAY를 열면(seed.fenRoot로
// 그대로 전달됨) 원래는 가능해야 할 앙파상 캡처가 그 즉시 불가능해졌다. ep를 받아 그대로 필드에
// 반영한다 — 기물 배치를 직접 편집(팔레트/드래그)하면 호출부가 ep를 null로 넘겨 무효화한다.
function editorFenOf(board, turn, rights, ep) {
  const castle = (rights.K ? "K" : "") + (rights.Q ? "Q" : "") + (rights.k ? "k" : "") + (rights.q ? "q" : "");
  return boardToFen(board, 0, castle || "-", ep ? sqName(ep[0], ep[1]) : "-", turn);
}
// 보드 칸을 클릭으로 채우는 8x8 그리드 — 실제 대국 보드(Board)와 달리 기물 이동 규칙이 전혀 없고
// 좌표 라벨만 곁들인 순수 렌더링 그리드다.
// (v0.3.5 기능) 사용자 요청 — 클릭만이 아니라 실제 대국 보드처럼 드래그로도 기물을 옮길 수 있게
//한다. Board 컴포넌트가 이미 쓰고 있는 Pointer Events 기반 드래그(마우스·터치·펜을 하나의 API로
// 통일 — 네이티브 HTML5 드래그는 터치에서 아예 동작하지 않는다)를 그대로 본뜬다. 다만 이 그리드는
// 실제 대국 규칙이 없어 legalDests 같은 판정이 필요 없으므로, 드롭 위치 계산(gridRef 기준 좌표→칸)
// 로직만 가져오고 나머지(잡기/두기 판정)는 BoardEditorModal이 훨씬 단순하게 직접 처리한다.
function EditorBoardGrid({ board, flipped, size, selected, onSquareClick, gridRef, onPieceDown, dragOn, draggingFrom }) {
  const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const files = flipped ? ["h", "g", "f", "e", "d", "c", "b", "a"] : ["a", "b", "c", "d", "e", "f", "g", "h"];
  const cellPx = size / 8;
  const cells = [];
  for (let rr = 0; rr < 8; rr++) for (let cc = 0; cc < 8; cc++) {
    const r = flipped ? 7 - rr : rr, c = flipped ? 7 - cc : cc;
    const light = (r + c) % 2 === 0;
    const p = board[r][c];
    const isSel = !!(selected && selected[0] === r && selected[1] === c);
    const isDragSource = !!(draggingFrom && draggingFrom[0] === r && draggingFrom[1] === c);
    cells.push(
      <div key={r + "_" + c} onClick={() => onSquareClick(r, c)} className="press"
        style={{ position: "relative", background: light ? T.boardLight : T.boardDark, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: isSel ? "inset 0 0 0 3px " + T.only : "none", touchAction: "none" }}>
        {p && <PieceGlyph type={p.t} color={p.c} size={Math.round(cellPx * 0.82)} style={{ opacity: isDragSource ? 0.25 : 1, cursor: "grab" }} />}
        {/* (기능) 기물 위에만 얹는 투명 오버레이 — pointerdown이 눌린 칸만 드래그 시작점으로 잡고,
            빈 칸은 여전히 위 onClick(도장 찍기/기존 기물 두기)만으로 동작한다. */}
        {p && <div onPointerDown={(e) => onPieceDown(e, r, c)} onPointerMove={dragOn.onMove} onPointerUp={dragOn.onUp} onPointerCancel={dragOn.onCancel} style={{ position: "absolute", inset: 0 }} />}
      </div>
    );
  }
  return (
    <div style={{ display: "inline-flex", flexDirection: "column", flexShrink: 0 }}>
      <div className="flex">
        <div style={{ display: "flex", flexDirection: "column", width: 15, flexShrink: 0 }}>
          {ranks.map((n) => <div key={n} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800, color: "rgba(244,238,226,.55)" }}>{n}</div>)}
        </div>
        <div ref={gridRef} style={{ width: size, height: size, display: "grid", gridTemplateColumns: "repeat(8,1fr)", gridTemplateRows: "repeat(8,1fr)", borderRadius: 6, overflow: "hidden", border: "1px solid #000", flexShrink: 0, ...BOARD_GLOSS }}>{cells}</div>
      </div>
      <div className="flex" style={{ marginLeft: 15 }}>
        {files.map((f) => <div key={f} style={{ width: size / 8, textAlign: "center", fontSize: 10, fontWeight: 800, color: "rgba(244,238,226,.55)" }}>{f}</div>)}
      </div>
    </div>
  );
}
function BoardEditorModal({ initialFen, onClose, onApply, onLoadPgn }) {
  const narrow = useNarrow(760);
  // (v0.5.1 버그 수정, 사용자 요청) 캐슬링 권리 자동 해제는 이제 옵션이 아니라 항상 켜져 있다 — 초기
  // 배치를 불러오는 시점부터 이미 무효한 권리(킹·룩이 표준 시작 칸을 벗어났는데 권리는 남아 있는 FEN)가
  // 있을 수 있으므로, startSnap 계산 시점에도 한 번 정리해 둔다.
  const startSnap = useMemo(() => {
    const p = (initialFen && parseFenFull(initialFen)) || parseFenFull(STANDARD_START_FEN);
    return { board: p.board, turn: p.turn, rights: clearInvalidCastleRights(p.board, p.rights), ep: p.ep || null };
  }, [initialFen]);
  // (기능) 되감기/빨리감기(◀◀▶▶)·되돌리기/다시하기(↶↷) — 스냅샷 배열 하나 + 인덱스로 관리해
  // board/turn/rights 세 state를 따로 두고 동기화하다 어긋나는 사고를 원천 차단한다.
  const [hist, setHist] = useState({ list: [startSnap], idx: 0 });
  const snap = hist.list[hist.idx];
  const { board, turn, rights, ep } = snap;
  // (v0.5.1 기능, 사용자 요청 → 항상 켜짐으로 변경) "캐슬링 권리 자동 해제" — 처음엔 opt-in 체크박스로
  // 뒀다가, 사용자 요청으로 옵션 자체를 없애고 항상 적용되도록 바꿨다. pushSnap을 거치는 모든 보드
  // 변경(팔레트 배치·드래그·FEN 붙여넣기·이미지 스캔 등)이 무조건 이 검사를 받는다.
  const pushSnap = (patch) => setHist((h) => {
    const next = { ...h.list[h.idx], ...patch };
    const list = [...h.list.slice(0, h.idx + 1), { ...next, rights: clearInvalidCastleRights(next.board, next.rights) }];
    return { list, idx: list.length - 1 };
  });
  const canUndo = hist.idx > 0, canRedo = hist.idx < hist.list.length - 1;
  const undo = () => canUndo && setHist((h) => ({ ...h, idx: h.idx - 1 }));
  const redo = () => canRedo && setHist((h) => ({ ...h, idx: h.idx + 1 }));
  const rewind = () => setHist((h) => ({ ...h, idx: 0 }));
  const fastForward = () => setHist((h) => ({ ...h, idx: h.list.length - 1 }));
  const [flipped, setFlipped] = useState(false);
  const [tool, setTool] = useState(null); // null | "delete" | { piece, color }
  const [pickedSq, setPickedSq] = useState(null); // 팔레트 없이 보드 위 기물을 직접 집어 옮기는 중인 칸
  // (버그 수정) 기물 배치를 직접 편집하면 그 전에 남아있던 ep(앙파상 타깃)는 더 이상 유효하지
  // 않다 — 편집으로 만들어진 배치가 "방금 그 폰이 두 칸을 전진해서" 나온 게 아닐 수 있으므로,
  // board를 바꾸는 모든 편집 동작은 ep를 명시적으로 null로 되돌린다.
  const placeAt = (r, c, piece) => { const b = board.map((row) => row.slice()); b[r][c] = piece; pushSnap({ board: b, ep: null }); };
  const onSqClick = (r, c) => {
    if (tool) { placeAt(r, c, tool === "delete" ? null : { c: tool.color, t: tool.piece }); return; }
    if (pickedSq) {
      if (pickedSq[0] === r && pickedSq[1] === c) { setPickedSq(null); return; }
      const b = board.map((row) => row.slice());
      b[r][c] = b[pickedSq[0]][pickedSq[1]]; b[pickedSq[0]][pickedSq[1]] = null;
      pushSnap({ board: b, ep: null }); setPickedSq(null);
      return;
    }
    if (board[r][c]) setPickedSq([r, c]);
  };
  // (사용자 요청) 이 화면에서도 자연스러운 드래그 무브 — Board 컴포넌트의 Pointer Events 패턴을
  // 그대로 옮겨왔다: 보드 위 기물뿐 아니라 팔레트의 기물도 드래그 출발점이 될 수 있어 source로 구분한다.
  // 팔레트로 옮긴 고스트는 그리드 내부 절대좌표가 아니라 position:fixed로 화면 전체에 그린다 — 팔레트가
  // 그리드 바깥에 있어 좌표계가 다르고, 드래그 도중 보드 경계를 자유로이 넘나들어야 하기 때문이다.
  const gridRef = useRef(null);
  const dragStartRef = useRef(null); // { source:"board"|"palette", from:[r,c]|null, piece:{c,t}, x, y }
  const suppressClickRef = useRef(false);
  // (v0.3.9 버그 수정) Board 컴포넌트와 동일한 이유 — ptrDrag에 손가락 좌표까지 담아 pointermove마다
  // setState하면 이 모달 전체가 매번 다시 렌더링돼 고스트가 무겁게 뒤처져 보인다. ptrDrag는 이제
  // {source,from,piece}만(드래그 임계값을 처음 넘는 순간 한 번만) 담고, 좌표는 ghostPosRef/ghostElRef로
  // React 렌더링 없이 직접 갱신한다.
  const [ptrDrag, setPtrDrag] = useState(null); // 드래그 임계값을 넘겼을 때만 채워짐(고스트 존재 여부·딤 처리용)
  const ghostPosRef = useRef({ x: 0, y: 0 });
  const ghostElRef = useRef(null);
  // (v0.3.9 재조정, 정정 → 재재조정 → 재정정 → 재요청) Board 컴포넌트와 동일하게 — 드래그 "시작"
  // 문턱은 최대한 낮게, "종료 지점" 판정만 관대하게. 자세한 이유는 그쪽 같은 이름 상수 주석 참고.
  const DRAG_THRESHOLD = 1;
  const onSqClickGuarded = (r, c) => { if (suppressClickRef.current) { suppressClickRef.current = false; return; } onSqClick(r, c); };
  const paletteClick = (fn) => () => { if (suppressClickRef.current) { suppressClickRef.current = false; return; } fn(); };
  // (v0.3.9 기능 → 재재조정 → 재요청) Board 컴포넌트의 DROP_TOLERANCE와 동일한 이유로, 이 보드
  // 편집기도 놓는 지점이 보드 경계를 살짝 벗어나면 가장 가까운 칸으로 스냅해 준다(이전엔 관용치가
  // 아예 없어 경계를 한 픽셀만 벗어나도 취소됐다).
  const DROP_TOLERANCE = 1.2 / 8;
  const squareFromClient = (clientX, clientY) => {
    const el = gridRef.current; if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const relX = (clientX - rect.left) / rect.width, relY = (clientY - rect.top) / rect.height;
    if (relX < -DROP_TOLERANCE || relX >= 1 + DROP_TOLERANCE || relY < -DROP_TOLERANCE || relY >= 1 + DROP_TOLERANCE) return null;
    const clampedX = Math.min(1 - 1e-6, Math.max(0, relX)), clampedY = Math.min(1 - 1e-6, Math.max(0, relY));
    const vc = Math.min(7, Math.max(0, Math.floor(clampedX * 8))), vr = Math.min(7, Math.max(0, Math.floor(clampedY * 8)));
    return flipped ? [7 - vr, 7 - vc] : [vr, vc];
  };
  const startDragFromBoard = (e, r, c) => {
    if (tool) return; // 도구가 활성화된 동안은 클릭 스탬프만 — 드래그는 도구가 없을 때만 시작
    const piece = board[r][c]; if (!piece) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
    dragStartRef.current = { source: "board", from: [r, c], piece, x: e.clientX, y: e.clientY, hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
  };
  const startDragFromPalette = (e, color, piece) => {
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
    dragStartRef.current = { source: "palette", from: null, piece: { c: color, t: piece }, x: e.clientX, y: e.clientY, hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
  };
  // position:fixed 고스트라 뷰포트 좌표를 그대로 쓴다(팔레트가 그리드 바깥에 있어 그리드 상대좌표로는
  // 못 그리므로 — 위 주석 참고).
  const moveGhostTo = (clientX, clientY) => {
    ghostPosRef.current = { x: clientX, y: clientY };
    const el = ghostElRef.current;
    if (el) { el.style.left = clientX + "px"; el.style.top = (clientY - 22) + "px"; }
  };
  const onDragPointerMove = (e) => {
    const d = dragStartRef.current; if (!d) return;
    e.preventDefault();
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!ptrDrag && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    d.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (d.hist.length > 4) d.hist.shift();
    moveGhostTo(e.clientX, e.clientY);
    if (!ptrDrag) setPtrDrag(d); // 딱 한 번만 — 이후엔 ref/DOM만 갱신
  };
  // (v0.3.9 기능) Board 컴포넌트와 동일한 재설계 — 자세한 이유는 그쪽 같은 함수 주석 참고. 진행
  // 방향의 후보 칸(0·1·2칸 앞)을 두고, 손을 뗀 실제 지점이 그 후보 중심에서 얼마나 가까운지로
  // 채점한다. 속도가 빠를수록 허용 거리가 늘어난다.
  const DROP_TOLERANCE_BASE_CELLS = 0.75;
  const DROP_TOLERANCE_SPEED_SCALE = 30;
  const DROP_TOLERANCE_SPEED_CAP_CELLS = 1.5;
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
    const speed = Math.hypot(vx, vy) / Math.min(cellW, cellH);
    const speedBonusCells = Math.min(DROP_TOLERANCE_SPEED_CAP_CELLS, speed * DROP_TOLERANCE_SPEED_SCALE);
    const dirLen = Math.hypot(vx, vy) || 1;
    const ux = vx / dirLen, uy = vy / dirLen;
    for (let step = 2; step >= 0; step--) {
      // (v0.3.9 버그 수정) 모든 후보 칸에 "기본 허용치 + 속도 보너스"를 똑같이 주면, 속도가 거의
      // 0인 정밀한 드래그도 경계 근처에서 옆 칸(step 1)으로 잘못 스냅될 수 있다(기본 허용치 0.75칸
      // 만으로도 옆 칸 중심에 닿는 경우가 흔함) — 실제로 Node.js 수치 시뮬레이션으로 재현·확인함.
      // 그래서 원래 놓인 칸(step 0)만 고정 기본 허용치를 쓰고, 방향으로 더 나아간 후보(step 1·2)는
      // 순수하게 속도에서 나온 보너스만으로 판정한다 — 느린 드래그는 절대 옆 칸으로 새지 않는다.
      const tolCells = step === 0 ? DROP_TOLERANCE_BASE_CELLS : speedBonusCells;
      const tolerancePx = tolCells * Math.min(cellW, cellH);
      const colF = relX / cellW + ux * step, rowF = relY / cellH + uy * step;
      const vc = Math.min(7, Math.max(0, Math.floor(colF))), vr = Math.min(7, Math.max(0, Math.floor(rowF)));
      const centerX = (vc + 0.5) * cellW, centerY = (vr + 0.5) * cellH;
      const dist = Math.hypot(relX - centerX, relY - centerY);
      if (dist <= tolerancePx) return flipped ? [7 - vr, 7 - vc] : [vr, vc];
    }
    return null;
  };
  // (v0.3.9 버그 수정) Board 컴포넌트와 동일 — 아주 빠른 드래그는 중간에 pointermove가 한 번도 안
  // 일어날 수 있어(브라우저 이벤트 코얼레싱) ptrDrag만으로는 항상 "드래그 아님"으로 남았다. 자세한
  // 이유는 그쪽 같은 함수 주석 참고.
  const endDrag = (e, drop) => {
    const d = dragStartRef.current;
    const wasDragging = !!ptrDrag || (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) >= DRAG_THRESHOLD);
    dragStartRef.current = null;
    setPtrDrag(null);
    if (!d) return;
    if (drop && wasDragging) {
      suppressClickRef.current = true;
      const target = resolveDropSquare(d, e.clientX, e.clientY) || squareFromClient(e.clientX, e.clientY);
      if (d.source === "board") {
        if (target && (target[0] !== d.from[0] || target[1] !== d.from[1])) {
          const b = board.map((row) => row.slice());
          b[target[0]][target[1]] = d.piece; b[d.from[0]][d.from[1]] = null;
          pushSnap({ board: b, ep: null });
        } else if (!target) { // 보드 밖으로 드롭 = 기물 삭제
          const b = board.map((row) => row.slice());
          b[d.from[0]][d.from[1]] = null;
          pushSnap({ board: b, ep: null });
        }
        setPickedSq(null);
      } else if (d.source === "palette" && target) {
        placeAt(target[0], target[1], d.piece);
      }
    }
  };
  const onDragPointerUp = (e) => endDrag(e, true);
  const onDragPointerCancel = (e) => endDrag(e, false);
  const doReset = () => { const p = parseFenFull(STANDARD_START_FEN); pushSnap({ board: p.board, turn: p.turn, rights: p.rights, ep: null }); setTool(null); setPickedSq(null); };
  const doClear = () => { const p = parseFenFull(EDITOR_EMPTY_FEN); pushSnap({ board: p.board, turn: p.turn, rights: { K: false, Q: false, k: false, q: false }, ep: null }); setTool(null); setPickedSq(null); };
  const setTurnV = (t) => pushSnap({ turn: t });
  const toggleRight = (k) => pushSnap({ rights: { ...rights, [k]: !rights[k] } });
  const fenText = useMemo(() => editorFenOf(board, turn, rights, ep), [board, turn, rights, ep]);
  const [fenInput, setFenInput] = useState(fenText);
  const [fenErr, setFenErr] = useState("");
  useEffect(() => { setFenInput(fenText); }, [fenText]);
  const applyFenInput = () => {
    const p = parseFenFull(fenInput.trim());
    if (!p) { setFenErr(t("올바른 FEN 형식이 아님")); return; }
    pushSnap({ board: p.board, turn: p.turn, rights: p.rights, ep: p.ep || null }); setFenErr("");
  };
  const [copied, setCopied] = useState(false);
  const copyFen = async () => { try { await navigator.clipboard.writeText(fenText); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { } };
  // (v0.3.5 기능 → v0.3.9 백엔드 재전환 → v0.4.2 텍스트 인식 확장) 사용자 요청 — 이미지 스캔(사진 →
  // FEN). 서버(api/scan-board.js, Gemini API)가 이제 체스판 배치 사진뿐 아니라 PGN/FEN 텍스트가 담긴
  // 사진도 인식한다. 보드 배치 사진이면 여전히 캐슬링 권리·차례는 사용자가 이미 이 화면에서 설정해
  // 둔 값을 그대로 두고, 텍스트(PGN 기보 또는 FEN 코드)면 FEN은 그대로 적용하고 PGN이면 그 수순을
  // 끝까지 재생해 최종 포지션을 보드에 적용한다(보드 편집기는 배치만 다루므로 수순 자체는 저장하지
  // 않는다).
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanNote, setScanNote] = useState("");
  const onScanFile = async (file) => {
    setScanning(true); setScanProgress(0); setFenErr(""); setScanNote("");
    try {
      const data = await scanImageFile(file, setScanProgress);
      if (data.type === "board" && data.fen_board) {
        const p = parseFenFull(data.fen_board + " " + turn + " " + castleRightsStr(rights) + " - 0 1");
        if (!p) { setFenErr(t("인식된 배치를 적용할 수 없음")); return; }
        pushSnap({ board: p.board, ep: null });
        return;
      }
      // (v0.7.5, 사용자 요청) 기보 용지(chess.com 기보 용지 등) — 서버가 체스 규칙으로 바로잡은 PGN을 불러오기 칸에 채우고,
      //  몇 수를 읽었는지·고쳤는지·어디서 멈췄는지 알려 준다. 사용자가 확인한 뒤 "불러오기"로 분석 탭에 올린다.
      if (data.type === "text" && data.recognized_text && data.sheet) {
        const sh = data.sheet;
        setImportText(data.recognized_text.trim()); setImportErr("");
        setScanNote(t("기보 용지에서 {0}수 인식", Math.ceil(sh.moves / 2)) + (sh.fixed ? ", " + t("판독이 애매한 {0}개 칸을 규칙에 맞게 보정", sh.fixed) : "")
          + (sh.stoppedAt != null ? ", " + t("{0}수째 칸을 읽지 못해 그 앞까지만 채움", Math.floor(sh.stoppedAt / 2) + 1) : "") + ". " + t("확인 후 불러오기를 누르세요."));
        return;
      }
      if (data.type === "text" && data.recognized_text) {
        const raw = data.recognized_text.trim();
        if (looksLikeFen(raw)) {
          const p = parseFenFull(raw);
          if (!p) { setFenErr(t("인식된 FEN 형식이 올바르지 않음")); return; }
          pushSnap({ board: p.board, turn: p.turn, rights: p.rights, ep: p.ep || null });
          return;
        }
        const moves = parsePgnMoves(raw);
        let board = startBoard(), moveEp = null, ok = moves.length > 0;
        for (let i = 0; i < moves.length && ok; i++) {
          const color = i % 2 === 0 ? "w" : "b";
          const info = sanSrc(board, moves[i], color);
          if (!info) { ok = false; break; }
          moveEp = epTargetFromMoveInfo(info);
          board = applySan(board, moves[i], color);
        }
        if (!ok) { setFenErr(t("인식된 기보를 적용할 수 없음")); return; }
        pushSnap({ board, ep: moveEp });
        return;
      }
      setFenErr(t("이미지에서 체스판이나 기보를 인식하지 못함"));
    } catch (e) { setFenErr((e && e.message) || t("이미지 스캔 실패")); }
    finally { setScanning(false); setScanProgress(0); }
  };
  const handleDone = () => { const p = parseFenFull(fenText); if (p) onApply(p); };
  const boardSize = narrow ? Math.min(320, (typeof window !== "undefined" ? window.innerWidth : 360) - 64) : 400;
  // (v0.8.8, 사용자 요청) 기물 상자를 크게 — 데스크톱은 보드 폭, 모바일은 화면 폭에 맞춘다(안쪽 여백 8×2, 칸 사이 4×6, 테두리 2).
  const paletteSq = Math.min(54, Math.floor(((narrow ? window.innerWidth - 28 : boardSize + 15) - 42) / 7));

  // (v0.6.4 재디자인) 보드 편집 화면 — 보드를 가운데 무대로 두고, 아래로 "도구 줄 → 기물 → 대국 설정 → 불러오기 → FEN" 카드를 순서대로 쌓는다.
  // 같은 조각을 모바일(전체 화면 한 칼럼)·데스크톱(보드 왼쪽 / 카드 오른쪽)이 나눠 쓴다. 기물 배치·드래그 로직은 그대로다.
  const edCard = { background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.1)", borderRadius: 12, padding: "11px 12px" };
  const edTitle = { fontSize: 11, fontWeight: 800, letterSpacing: ".05em", color: "rgba(244,238,226,.5)", marginBottom: 8 };
  const edPill = (on) => ({ padding: "7px 12px", borderRadius: 999, fontSize: 12, fontWeight: 800, cursor: "pointer", fontFamily: SITE_FONT, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid " + (on ? T.brass : "rgba(255,255,255,.18)"), background: on ? "rgba(196,154,80,.24)" : "rgba(255,255,255,.05)", color: on ? T.brassHi : "rgba(244,238,226,.75)" });
  const edBtn = (disabled) => ({ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, minHeight: 32, padding: "0 9px", borderRadius: 9, background: "rgba(255,255,255,.07)", border: "1px solid rgba(255,255,255,.16)", color: T.ivoryHi, fontWeight: 700, fontSize: 12, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.4 : 1, fontFamily: SITE_FONT, whiteSpace: "nowrap", flexShrink: 0 });
  // (v0.8.8, 사용자 요청) 도구 줄 — 버튼 7개를 글자 없이 같은 크기의 정사각형 아이콘으로 보드 폭에 맞춰 한 줄에 둔다(이름은 title·aria-label로).
  const toolSq = Math.min(44, Math.floor((boardSize - 6 * 6) / 7));
  const toolBtn = (label, Icon, onClick, { disabled = false, on, style } = {}) => (
    <button key={label} onClick={onClick} disabled={disabled} title={label} aria-label={label} aria-pressed={on} className="press"
      style={{ ...edBtn(disabled), width: toolSq, height: toolSq, padding: 0, ...(on ? { background: "rgba(196,154,80,.24)", borderColor: T.brass, color: T.brassHi } : {}), ...style }}><Icon size={Math.round(toolSq * 0.46)} /></button>
  );
  const toolRow = (
    <div className="flex items-center" style={{ gap: 6, justifyContent: "center" }}>
      {toolBtn(t("초기화"), RefreshCw, doReset)}
      {toolBtn(t("지우기"), Trash2, doClear, { style: { color: "#F4A0A0", borderColor: "rgba(200,69,59,.5)" } })}
      {toolBtn(t("보드 뒤집기"), ArrowUpDown, () => setFlipped((f) => !f), { on: flipped })}
      {toolBtn(t("처음으로"), ChevronsLeft, rewind, { disabled: !canUndo })}
      {toolBtn(t("되돌리기"), RotateCcw, undo, { disabled: !canUndo })}
      {toolBtn(t("다시하기"), RotateCw, redo, { disabled: !canRedo })}
      {toolBtn(t("마지막으로"), ChevronsRight, fastForward, { disabled: !canRedo })}
    </div>
  );
  const turnCastleGrid = (
    <div style={edCard}>
      <div style={edTitle}>{t("착수 차례")}</div>
      <div className="flex" style={{ gap: 8, marginBottom: 12 }}>
        {[["w", t("백")], ["b", t("흑")]].map(([col, label]) => (
          <button key={col} onClick={() => setTurnV(col)} aria-pressed={turn === col} className="press" style={{ ...edPill(turn === col), flex: 1, justifyContent: "center", borderRadius: 10, padding: "8px 10px" }}><PieceGlyph type="P" color={col} size={20} />{label}</button>
        ))}
      </div>
      <div style={edTitle}>{t("캐슬링 (표준)")}</div>
      <div className="flex" style={{ gap: 6, flexWrap: "wrap" }}>
        {[["K", "w", "0-0"], ["Q", "w", "0-0-0"], ["k", "b", "0-0"], ["q", "b", "0-0-0"]].map(([key, col, label]) => (
          <button key={key} onClick={() => toggleRight(key)} aria-pressed={!!rights[key]} className="press" style={edPill(!!rights[key])}><PieceGlyph type="K" color={col} size={17} />{label}</button>
        ))}
      </div>
    </div>
  );
  const boardEl = <EditorBoardGrid board={board} flipped={flipped} size={boardSize} selected={pickedSq} onSquareClick={onSqClickGuarded} gridRef={gridRef} onPieceDown={startDragFromBoard} dragOn={{ onMove: onDragPointerMove, onUp: onDragPointerUp, onCancel: onDragPointerCancel }} draggingFrom={ptrDrag && ptrDrag.source === "board" ? ptrDrag.from : null} />;
  const paletteBtnStyle = (armed) => ({ width: paletteSq, height: paletteSq, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", border: armed ? "2px solid " + T.brassHi : "2px solid transparent", background: armed ? "rgba(255,255,255,.3)" : "transparent", touchAction: "none" });
  const isArmed = (color, piece) => !!(tool && tool !== "delete" && tool.color === color && tool.piece === piece);
  const paletteEl = (
    <div style={{ background: "linear-gradient(180deg,#D9A93A,#B8862A)", borderRadius: 12, padding: 8, border: "1px solid #8A6A2F", display: "flex", gap: 4, flexShrink: 0 }}>
      {/* 지우개는 두 줄 높이로 — 예전엔 아래 칸이 비어 있었다. 보드 전체를 비우는 휴지통과 헷갈리지 않게 아이콘도 지우개로 */}
      <button onClick={() => setTool((cur) => (cur === "delete" ? null : "delete"))} title={t("지우개(칸 비우기)")} aria-label={t("지우개(칸 비우기)")} aria-pressed={tool === "delete"} className="press" style={{ ...paletteBtnStyle(tool === "delete"), height: paletteSq * 2 + 4, background: tool === "delete" ? "rgba(255,255,255,.3)" : "rgba(0,0,0,.15)" }}><Eraser size={Math.round(paletteSq * 0.52)} color="#3A1E0E" /></button>
      <div>
      <div className="flex" style={{ gap: 4, marginBottom: 4 }}>
        {EDITOR_PALETTE_PIECES.map((p) => (
          <button key={"w" + p}
            onClick={paletteClick(() => setTool((cur) => (cur && cur !== "delete" && cur.piece === p && cur.color === "w") ? null : { piece: p, color: "w" }))}
            onPointerDown={(e) => startDragFromPalette(e, "w", p)} onPointerMove={onDragPointerMove} onPointerUp={onDragPointerUp} onPointerCancel={onDragPointerCancel}
            className="press" style={paletteBtnStyle(isArmed("w", p))}><PieceGlyph type={p} color="w" size={Math.round(paletteSq * 0.8)} /></button>
        ))}
      </div>
      <div className="flex" style={{ gap: 4 }}>
        {EDITOR_PALETTE_PIECES.map((p) => (
          <button key={"b" + p}
            onClick={paletteClick(() => setTool((cur) => (cur && cur !== "delete" && cur.piece === p && cur.color === "b") ? null : { piece: p, color: "b" }))}
            onPointerDown={(e) => startDragFromPalette(e, "b", p)} onPointerMove={onDragPointerMove} onPointerUp={onDragPointerUp} onPointerCancel={onDragPointerCancel}
            className="press" style={paletteBtnStyle(isArmed("b", p))}><PieceGlyph type={p} color="b" size={Math.round(paletteSq * 0.8)} /></button>
        ))}
      </div>
      </div>
    </div>
  );
  const ghostEl = ptrDrag && (
    <div ref={ghostElRef} style={{ position: "fixed", left: ghostPosRef.current.x, top: ghostPosRef.current.y - 22, transform: "translate(-50%,-50%)", zIndex: 999, pointerEvents: "none", filter: "drop-shadow(0 8px 14px rgba(0,0,0,.55))" }}>
      <PieceGlyph type={ptrDrag.piece.t} color={ptrDrag.piece.c} size={Math.round(boardSize / 8 * 0.9)} />
    </div>
  );
  // ---- 불러오기: 예전 분석 탭의 "FEN/PGN 붙여넣기" 버튼을 이 화면으로 통합했다. FEN이면 이 편집 보드에 올려 계속 고치고, PGN이면 그 수순을 분석 탭 기보로 바로 불러온다. ----
  const [importText, setImportText] = useState("");
  const [importErr, setImportErr] = useState("");
  const loadImport = (raw0) => {
    const raw = String(raw0 == null ? importText : raw0).trim();
    if (!raw) { setImportErr(t("붙여넣을 내용을 입력하세요")); return; }
    if (looksLikeFen(raw)) {
      const p = parseFenFull(raw);
      if (!p) { setImportErr(t("올바른 FEN 형식이 아님")); return; }
      pushSnap({ board: p.board, turn: p.turn, rights: p.rights, ep: p.ep || null }); setImportErr(""); setImportText("");
      return;
    }
    const moves = parsePgnMoves(raw);
    if (!moves.length) { setImportErr(t("인식할 수 있는 기보 없음")); return; }
    let b2 = startBoard(), ok = true;
    for (let i = 0; i < moves.length; i++) {
      const color = i % 2 === 0 ? "w" : "b";
      if (!sanSrc(b2, moves[i], color)) { ok = false; break; }
      b2 = applySan(b2, moves[i], color);
    }
    if (!ok) { setImportErr(t("기보에 불법 수 포함")); return; }
    if (onLoadPgn) onLoadPgn(moves);
  };
  const pasteClipboard = async () => {
    try { const raw = await readClipboardText(); setImportText(raw); loadImport(raw); }
    catch { setImportErr(t("클립보드를 읽을 수 없음")); }
  };
  const importCard = (
    <div style={edCard}>
      <div style={edTitle}>{t("불러오기")}</div>
      <textarea value={importText} onChange={(e) => { setImportText(e.target.value); setImportErr(""); }} rows={3} placeholder={t("예: 1. e4 e5 2. Nf3 Nc6\n또는 FEN: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")}
        style={{ width: "100%", boxSizing: "border-box", fontSize: 12, padding: 9, borderRadius: 9, border: "1px solid #000", background: "rgba(0,0,0,.35)", color: T.ivoryHi, fontFamily: SITE_FONT, resize: "vertical" }} />
      {importErr && <div style={{ fontSize: 11, color: T.blunder, marginTop: 5 }}>{importErr}</div>}
      {scanNote && !importErr && <div role="status" style={{ fontSize: 11, color: T.brassHi, marginTop: 5, lineHeight: 1.5 }}>{scanNote}</div>}
      <div className="flex" style={{ gap: 6, marginTop: 8, flexWrap: "wrap" }}>
        <button onClick={pasteClipboard} className="press" style={{ ...edBtn(false), flex: "1 1 120px" }}><ClipboardPaste size={13} />{t("클립보드에서 붙여넣기")}</button>
        <button onClick={() => loadImport()} className="press" style={{ ...edBtn(false), flex: "1 1 80px", background: T.ebony2, color: T.brassHi, borderColor: "#000" }}>{t("불러오기")}</button>
      </div>
      {BOARD_SCAN_ON && <div style={{ marginTop: 8 }}>
        <ImageSourceMenu onFile={onScanFile} disabled={scanning} busy={scanning} label={t("이미지 스캔")} busyLabel={t("인식하는 중... {0}%", scanProgress)}
          buttonStyle={{ ...edBtn(scanning), width: "100%" }} />
      </div>}
      <p style={{ fontSize: 11.5, color: "rgba(244,238,226,.5)", margin: "8px 0 0", lineHeight: 1.5 }}>{t("PGN은 검증 후 그 수순 그대로 분석 탭에서 이어 둘 수 있음. FEN은 그 포지션(차례, 캐슬링 권리, 앙파상 포함)부터 이어 두는 FEN 모드로 전환됨.")}</p>
    </div>
  );
  const fenCard = (
    <div style={edCard}>
      <div style={edTitle}>FEN</div>
      <div className="flex items-center" style={{ gap: 6 }}>
        <input value={fenInput} onChange={(e) => { setFenInput(e.target.value); setFenErr(""); }} onKeyDown={(e) => e.key === "Enter" && applyFenInput()} onBlur={applyFenInput} aria-label="FEN"
          style={{ flex: 1, minWidth: 0, padding: "8px 10px", borderRadius: 8, border: "1px solid #000", background: "rgba(0,0,0,.35)", color: T.ivoryHi, fontFamily: SITE_FONT, fontSize: 11 }} />
        <button onClick={copyFen} title={t("FEN 복사")} aria-label={t("FEN 복사")} className="press" style={{ ...edBtn(false), width: 34, padding: 0, flexShrink: 0 }}>{copied ? <Check size={14} /> : <Copy size={14} />}</button>
      </div>
      {fenErr && <div style={{ fontSize: 11.5, color: T.blunder, marginTop: 5 }}>{fenErr}</div>}
    </div>
  );
  const footerButtons = (
    <div className="flex gap-2">
      <button onClick={onClose} className="press" style={{ flex: 1, padding: "11px 0", borderRadius: 10, border: "1px solid rgba(255,255,255,.2)", background: "transparent", color: T.ivoryHi, fontWeight: 800, fontSize: 13, cursor: "pointer" }}>{t("취소")}</button>
      <button onClick={handleDone} className="press" style={{ flex: 1.4, padding: "11px 0", borderRadius: 10, border: "none", background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>{t("완료")}</button>
    </div>
  );
  const header = (
    <div className="flex items-center justify-between">
      <div className="flex items-center" style={{ gap: 8, fontSize: 15, fontWeight: 800, color: T.ivoryHi }}><Pencil size={15} style={{ color: T.brassHi }} />{t("보드 편집")}</div>
      <button onClick={onClose} aria-label={t("닫기")} className="press" style={{ width: 30, height: 30, borderRadius: 9, background: "rgba(255,255,255,.08)", color: T.ivoryHi, border: "1px solid rgba(255,255,255,.15)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={15} /></button>
    </div>
  );
  const bg = "linear-gradient(180deg,#2E1B10,#160C06)";
  if (narrow) {
    return (
      <div style={{ position: "fixed", inset: 0, background: "rgba(10,6,3,.7)", zIndex: 95, display: "flex" }}>
        {ghostEl}
        <div style={{ width: "100%", display: "flex", flexDirection: "column", background: bg }}>
          <div style={{ padding: "calc(env(safe-area-inset-top) + 12px) 16px 12px", borderBottom: "1px solid rgba(255,255,255,.1)" }}>{header}</div>
          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="flex justify-center">{boardEl}</div>
            {toolRow}
            <div className="flex justify-center">{paletteEl}</div>
            {turnCastleGrid}
            {importCard}
            {fenCard}
          </div>
          <div style={{ padding: "12px 16px calc(env(safe-area-inset-bottom) + 12px)", borderTop: "1px solid rgba(255,255,255,.1)" }}>{footerButtons}</div>
        </div>
      </div>
    );
  }
  // 데스크톱 — 보드를 왼쪽 무대에, 나머지 카드는 오른쪽 칼럼(넘치면 그 칼럼만 스크롤)에 둔다.
  return (
    <div className="oc-modal-bg" onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(10,6,3,.7)", zIndex: 95, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      {ghostEl}
      <div onClick={(e) => e.stopPropagation()} style={{ width: "min(940px, 100%)", maxHeight: "min(720px, 100%)", display: "flex", gap: 24, background: bg, borderRadius: 18, border: "1px solid #000", boxShadow: "0 30px 70px -16px rgba(0,0,0,.7)", padding: 22 }}>
        <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", gap: 12, alignItems: "center", minHeight: 0, overflowY: "auto" }}>{boardEl}{toolRow}{paletteEl}</div>
        <div style={{ flex: 1, minWidth: 300, display: "flex", flexDirection: "column", gap: 12, minHeight: 0 }}>
          {header}
          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12, paddingRight: 2 }}>
            {turnCastleGrid}
            {importCard}
            {fenCard}
          </div>
          {footerButtons}
        </div>
      </div>
    </div>
  );
}
// (v0.4.5 기능, 사용자 요청) 수 블록의 리체스 대국 수(a/b)가 0부터 실제 값까지 빠르게 카운팅되며 올라가는
// 연출 — b(포지션 전체 대국 수)가 먼저 끝나고 a(그 수의 대국 수)가 끝까지 이어서 세도록 duration을 다르게 둔다.
// (v0.8.2 렉·깜빡임 수정, 사용자 제보) 예전 useCountUp은 프레임마다 setState를 불렀다 — 수 블록마다 숫자 3개, 현재 수 블록은
//  분석 탭(AnalysisTab) 자체의 상태라, 수를 둘 때마다 0.9초 동안 분석 탭 전체(보드·수 블록 목록·엔진 줄)가 매 프레임 다시 그려졌다.
//  또 첫 그리기에서 최종값을 한 번 보여 준 뒤 0으로 돌아가 다시 올라가 숫자가 깜빡였다.
//  이제 숫자 글자(textContent)만 직접 바꾼다(React 다시 그리기 없음). 처음부터 0에서 시작한다.
//  자르기(내림) 규칙은 그대로: 채택률 12.347%가 12.35%로 부풀려 보이지 않게 소수 자리 아래는 버린다.
export function CountUpText({ value, durationMs, decimals = 0, format }) {
  const ref = useRef(null);
  const fmtRef = useRef(format);
  fmtRef.current = format;
  const text = (v) => (fmtRef.current ? fmtRef.current(v) : v.toFixed(decimals));
  useEffect(() => {
    const el = ref.current;
    if (!el || value == null) return undefined;
    const p = Math.pow(10, decimals);
    const start = performance.now();
    let raf = 0;
    const tick = (now) => {
      const k = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = text(Math.floor(value * eased * p) / p);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs, decimals]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref}>{value == null ? "" : text(0)}</span>;
}
// (v0.5.6 기능, 사용자 요청) 분석 탭 수 블록의 일일 퀘스트 표시 — 블록이 나타날 때 아이콘이 톡 튀어나오고, 오른쪽으로 두루마리
// (원통)가 굴러가며 펴지듯 "퀘스트" 알약이 펼쳐진다(탁월/유일/최선 이펙트의 알약처럼). 움직임은 전부 합성기 값(opacity·transform
// 문자열·clipPath)만 쓴다(SquareFx 주석 참고).
// (v0.5.7, 사용자 요청 "흔들림이 부자연스럽다") 몇 초마다 태그 전체를 까딱까딱 회전시키던 흔들림을 없앴다 — 이제 태그는 제자리에
// 가만히 있고, 주기마다 아이콘 뒤에서 금빛 고리가 한 번 퍼져 나가며 사라지고(ping), 이어서 알약 위로 빛줄기가 한 번 스쳐 지나간다
// (금속 광택). 태그가 움직이지 않아 글자가 흔들려 읽기 어렵거나 블록 가장자리에서 삐져나오는 일이 없다.
const QUEST_TAG_H = 22, QUEST_TAG_W = 64;
const QUEST_TAG_POP = 0.12, QUEST_TAG_ROLL = 0.5;      // 아이콘 등장 뒤 펼치기 시작(초), 펼치는 시간(초)
const QUEST_IDLE_START = QUEST_TAG_POP + QUEST_TAG_ROLL + 0.9;   // 펼쳐진 뒤 첫 손짓까지(초)
const QUEST_IDLE_PERIOD = 3.8;                                    // 손짓 주기(초) — 고리·빛줄기가 같은 주기로 반복된다
const QUEST_PING_DUR = 0.95, QUEST_SHINE_DUR = 0.7, QUEST_SHINE_LAG = 0.18;
function QuestTag({ onClick }) {
  const H = QUEST_TAG_H, W = QUEST_TAG_W, R = QUEST_TAG_POP, D = QUEST_TAG_ROLL;
  const clipClosed = "inset(0px " + (W - H) + "px 0px 0px round 999px)", clipOpen = "inset(0px 0px 0px 0px round 999px)";
  const Tag = onClick ? motion.button : motion.span;
  return (
    <Tag onClick={onClick ? (e) => { e.stopPropagation(); onClick(); } : undefined} title={onClick ? t("일일 퀘스트 오프닝. 눌러서 퀘스트 보기") : t("일일 퀘스트 오프닝")}
      whileHover={onClick ? { scale: 1.05 } : undefined} whileTap={onClick ? { scale: 0.95 } : undefined}
      style={{ position: "absolute", top: -8, left: -8, width: W, height: H, padding: 0, border: "none", background: "transparent", zIndex: 5, cursor: onClick ? "pointer" : "default", transformOrigin: H / 2 + "px 50%", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.38))" }}>
      {/* 손짓 1 — 아이콘 뒤에서 퍼져 나가며 옅어지는 금빛 고리(알약·아이콘 아래에 깔려 왼쪽·위·아래로만 보인다) */}
      <motion.span initial={{ opacity: 0, transform: "scale(1)" }} animate={{ opacity: [0.9, 0], transform: ["scale(1)", "scale(1.9)"] }}
        transition={{ duration: QUEST_PING_DUR, delay: QUEST_IDLE_START, ease: "easeOut", repeat: LOOP(), repeatDelay: QUEST_IDLE_PERIOD - QUEST_PING_DUR }}
        style={{ position: "absolute", left: 0, top: 0, width: H, height: H, borderRadius: "50%", border: "2px solid " + T.brassHi, boxSizing: "border-box", willChange: "transform, opacity" }} />
      {/* 펼쳐지는 알약 — 왼쪽(아이콘 뒤)에 말려 있다가 clipPath로 오른쪽까지 드러난다 */}
      <motion.span initial={{ clipPath: clipClosed }} animate={{ clipPath: clipOpen }} transition={{ duration: D, delay: R, ease: [0.3, 0.7, 0.3, 1] }}
        style={{ position: "absolute", inset: 0, borderRadius: 999, background: "linear-gradient(180deg," + T.brassHi + "," + T.brass + ")", border: "2px solid " + T.paper, boxSizing: "border-box", overflow: "hidden", willChange: "clip-path" }}>
        <motion.span initial={{ opacity: 0, transform: "translateX(-8px)" }} animate={{ opacity: 1, transform: "translateX(0px)" }} transition={{ duration: D * 0.8, delay: R + D * 0.3, ease: "easeOut" }}
          style={{ position: "absolute", left: H - 2, right: 0, top: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#241509", fontSize: 10.5, fontWeight: 900, fontFamily: SITE_FONT, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{t("퀘스트")}</motion.span>
        {/* 두루마리 심 — 펼쳐지는 가장자리를 따라 굴러가는 원통 음영, 다 펴지면 사라진다 */}
        <motion.span initial={{ opacity: 1, transform: "translateX(" + (H - 12) + "px)" }} animate={{ opacity: [1, 1, 0], transform: ["translateX(" + (H - 12) + "px)", "translateX(" + (W - 14) + "px)", "translateX(" + (W - 14) + "px)"] }}
          transition={{ duration: D + 0.15, delay: R, times: [0, D / (D + 0.15), 1], ease: [[0.3, 0.7, 0.3, 1], "linear"] }}
          style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 10, borderRadius: 999, background: "linear-gradient(90deg,#6E5424 0%," + T.brassHi + " 45%,#FFF6DE 55%,#8A6C2F 100%)", willChange: "transform, opacity" }} />
        {/* 손짓 2 — 고리가 퍼진 직후 알약 위를 왼쪽에서 오른쪽으로 스치는 비스듬한 빛줄기(알약 overflow로 잘린다) */}
        <motion.span initial={{ transform: "translateX(-20px) skewX(-22deg)" }} animate={{ transform: ["translateX(-20px) skewX(-22deg)", "translateX(" + (W + 6) + "px) skewX(-22deg)"] }}
          transition={{ duration: QUEST_SHINE_DUR, delay: QUEST_IDLE_START + QUEST_SHINE_LAG, ease: [0.45, 0, 0.35, 1], repeat: LOOP(), repeatDelay: QUEST_IDLE_PERIOD - QUEST_SHINE_DUR }}
          style={{ position: "absolute", left: 0, top: -2, bottom: -2, width: 14, background: "linear-gradient(90deg, rgba(255,248,225,0) 0%, rgba(255,248,225,.9) 50%, rgba(255,248,225,0) 100%)", pointerEvents: "none", willChange: "transform" }} />
      </motion.span>
      {/* 아이콘 원 */}
      <motion.span initial={{ opacity: 0, transform: "scale(0.3)" }} animate={{ opacity: 1, transform: "scale(1)" }} transition={{ duration: 0.32, ease: [0.2, 0.9, 0.3, 1.35] }}
        style={{ position: "absolute", left: 0, top: 0, width: H, height: H, borderRadius: "50%", background: "linear-gradient(180deg,#A8842F,#6E5220)", border: "2px solid " + T.paper, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", willChange: "transform, opacity" }}>
        {/* (v0.8.0, 사용자 요청) 아이콘을 밝은 색으로 — 짙은 금색 원 위에 밝은 크림색 퀘스트 목록 아이콘(파셋 세트) */}
        <ListChecks size={12} color="#FFF4D6" />
      </motion.span>
    </Tag>
  );
}
const WDL_PLACEHOLDER = { w: 1, d: 1, b: 1 };
const wdlOk = (wdl) => !!(wdl && (wdl.w + wdl.d + wdl.b) > 0);   // WinBar가 실제로 그리는 경우(합계 0이면 WinBar는 아무것도 그리지 않는다)
// (v0.8.0, 사용자 요청) 후보 수 계산 중 안내 — 예전엔 수 블록 위 한 줄("MILKU 수 계산 중")과 빈 목록 상자("제안된 수 없음…")가 따로였다.
//  하나로 합쳐, 방금 수를 둔 진영의 코치(백 MILKU · 흑 KOKOA)가 작은 체스보드 위에서 후보 칸을 짚어 보며 계산하는 장면을 보여 준다.
//  · 보드 4×4: 두 진영 기물(파셋 아이콘)이 있고, 금빛 표시가 후보 칸을 차례로 짚으며, 코치 진영의 나이트가 그 칸으로 L자로 뛰어 본다.
//  · 문구: "MILKU가 수를 계산하는 중입니다" + 차례로 깜빡이는 점 세 개, 아래로 계산 진행 띠.
//  · compact: 이미 수 블록이 있는 채로 다시 계산할 때(낮은 높이), 아니면 목록 자리를 채우는 큰 상자. 애니메이션은 transform·opacity만, 가벼운 모드에서는 멈춘다.
const THINK_CSS = `
@keyframes ocThinkHop{0%,18%{transform:translate(0,0)}30%{transform:translate(var(--hx1),var(--hy1)) scale(1.08)}38%,52%{transform:translate(var(--hx1),var(--hy1))}64%{transform:translate(var(--hx2),var(--hy2)) scale(1.08)}72%,86%{transform:translate(var(--hx2),var(--hy2))}100%{transform:translate(0,0)}}
@keyframes ocThinkMark{0%,100%{opacity:0;transform:scale(.6)}12%,30%{opacity:1;transform:scale(1)}40%{opacity:0;transform:scale(1.25)}}
@keyframes ocThinkDot{0%,100%{opacity:.25;transform:translateY(0)}35%{opacity:1;transform:translateY(-2px)}}
@keyframes ocThinkBob{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-3px) rotate(2deg)}}
@keyframes ocThinkBar{0%{transform:translateX(-100%)}100%{transform:translateX(260%)}}
.oc-think-hop{animation:ocThinkHop 3.6s cubic-bezier(.4,0,.2,1) infinite}
.oc-think-mark{animation:ocThinkMark 3.6s ease-in-out infinite}
.oc-think-dot{display:inline-block;animation:ocThinkDot 1.2s ease-in-out infinite}
.oc-think-bob{animation:ocThinkBob 2.4s ease-in-out infinite}
.oc-think-bar{animation:ocThinkBar 1.6s cubic-bezier(.45,0,.35,1) infinite}
@keyframes ocThinkRun{from{transform:translateX(-33.3333%)}to{transform:translateX(0)}}
@keyframes ocThinkStride{0%,100%{transform:translateY(0) rotate(3deg) scale(1.06,.93)}45%{transform:translateY(-7px) rotate(9deg) scale(.97,1.04)}80%{transform:translateY(-1px) rotate(5deg)}}
.oc-think-run{animation:ocThinkRun 5.6s linear infinite}
.oc-think-stride{display:block;flex-shrink:0;transform-origin:50% 100%;animation:ocThinkStride .56s cubic-bezier(.4,0,.5,1) infinite}
html[data-perf="lite"] .oc-think-run,html[data-perf="lite"] .oc-think-stride,html[data-perf="lite"] .oc-think-hop,html[data-perf="lite"] .oc-think-mark,html[data-perf="lite"] .oc-think-bob,html[data-perf="lite"] .oc-think-bar,html[data-perf="lite"] .oc-think-dot{animation-iteration-count:2}
`;
// (v0.8.8, 사용자 요청) 문구 아래 줄 — 백과 흑 기물이 줄지어 오른쪽으로 뛰어간다. 같은 묶음 3개를 이어 붙여 한 묶음만큼 옮기면 이음매 없이 돈다.
const RUN_PIECES = ["w", "b"].flatMap((c) => ["P", "N", "B", "R", "Q", "K"].map((p) => [p, c]));
function PieceRun() {
  const fade = "linear-gradient(90deg,transparent,#000 26px,#000 calc(100% - 26px),transparent)";
  return (
    <div aria-hidden="true" style={{ marginTop: 4, height: 32, overflow: "hidden", contain: "strict", WebkitMaskImage: fade, maskImage: fade }}>
      <div className="oc-think-run" style={{ display: "flex", alignItems: "flex-end", width: "max-content", height: 30, willChange: "transform" }}>
        {[0, 1, 2].flatMap((k) => RUN_PIECES.map(([p, c], i) => (
          <span key={k + "_" + i} className="oc-think-stride" style={{ width: 22, marginRight: 8, animationDelay: -((i * 0.14) % 0.56) + "s", filter: c === "w" ? "drop-shadow(0 0 1px rgba(60,40,20,.9))" : undefined }}><PieceIcon type={p} color={c} size={22} /></span>
        )))}
      </div>
    </div>
  );
}
function CoachThinkingBox({ coach = "milku", compact = false }) {
  const side = coach === "kokoa" ? "b" : "w", other = side === "w" ? "b" : "w";
  const name = coach === "kokoa" ? "KOKOA" : "MILKU";
  const cell = compact ? 13 : 22, n = 4, B = cell * n;
  const sq = (r, c) => ({ left: c * cell, top: r * cell });
  // 나이트(코치 진영)는 (3,1)에서 시작해 후보 칸 (1,2) → (2,3)을 차례로 짚어 본다(L자 두 번). 금빛 표시가 먼저 그 칸을 짚는다.
  const start = [3, 1], h1 = [1, 2], h2 = [2, 3];
  const px = (a, b) => (b[1] - a[1]) * cell + "px", py = (a, b) => (b[0] - a[0]) * cell + "px";
  const pieces = side === "w"
    ? [["P", "w", 2, 0], ["P", "b", 1, 1], ["B", "b", 0, 3], ["K", "b", 0, 0]]
    : [["P", "b", 1, 0], ["P", "w", 2, 1], ["B", "w", 3, 3], ["K", "w", 3, 0]];
  const ps = Math.round(cell * 0.84);
  return (
    <div role="status" aria-live="polite" style={{ position: "relative", overflow: "hidden", display: "flex", alignItems: "center", gap: compact ? 12 : 18, marginBottom: compact ? 10 : 0,
      padding: compact ? "8px 12px" : "18px 18px", borderRadius: 14, background: T.paper, border: "1px solid #D6C29A", boxShadow: "0 3px 0 #C9B58C, 0 8px 16px -10px rgba(0,0,0,.5)" }}>
      <style>{THINK_CSS}</style>
      {/* 코치(보드를 가리지 않게 왼쪽) */}
      <span aria-hidden="true" className="oc-think-bob" style={{ flexShrink: 0, display: "block", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.3))" }}>
        <Mascot name={coach} emotion="think" size={compact ? 34 : 58} />
      </span>
      {/* 작은 체스보드 + 기물 + 후보 칸 표시 */}
      <div aria-hidden="true" style={{ position: "relative", flexShrink: 0, width: B + 4, height: B + 4 }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: B, height: B, borderRadius: 5, overflow: "hidden", border: "2px solid #6E4E2C", boxSizing: "content-box" }}>
          {Array.from({ length: n * n }, (_, i) => { const r = Math.floor(i / n), c = i % n; return <span key={i} style={{ position: "absolute", ...sq(r, c), width: cell, height: cell, background: (r + c) % 2 ? "#B58863" : "#F0D9B5" }} />; })}
          {[h1, h2].map((h, i) => (
            <span key={"m" + i} className="oc-think-mark" style={{ position: "absolute", ...sq(h[0], h[1]), width: cell, height: cell, boxSizing: "border-box", border: Math.max(2, cell * 0.12) + "px solid #E8B93C", borderRadius: 3, background: "rgba(232,185,60,.28)", animationDelay: (i * 1.2) + "s" }} />
          ))}
          {pieces.map(([tp, cl, r, c], i) => <span key={"p" + i} style={{ position: "absolute", ...sq(r, c), width: cell, height: cell, display: "flex", alignItems: "center", justifyContent: "center", filter: cl === "w" ? "drop-shadow(0 0 1px rgba(60,40,20,.9))" : undefined }}><PieceIcon type={tp} color={cl} size={ps} /></span>)}
          <span className="oc-think-hop" style={{ position: "absolute", ...sq(start[0], start[1]), width: cell, height: cell, display: "flex", alignItems: "center", justifyContent: "center", filter: side === "w" ? "drop-shadow(0 0 1px rgba(60,40,20,.9))" : undefined, "--hx1": px(start, h1), "--hy1": py(start, h1), "--hx2": px(start, h2), "--hy2": py(start, h2), willChange: "transform" }}>
            <PieceIcon type="N" color={side} size={ps} />
          </span>
        </div>
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: compact ? 12.5 : 14.5, fontWeight: 800, color: T.ink, lineHeight: 1.35, wordBreak: WORD_BREAK, fontFamily: SITE_FONT }}>
          {tx("{0}가 수를 계산하는 중입니다", name)}
          <span aria-hidden="true" style={{ marginLeft: 2, letterSpacing: 1, color: side === "w" ? "#A8842F" : "#5A3E22" }}>{[0, 1, 2].map((i) => <span key={i} className="oc-think-dot" style={{ animationDelay: i * 0.18 + "s" }}>•</span>)}</span>
        </div>
        {!compact && <PieceRun />}
        <div aria-hidden="true" style={{ position: "relative", marginTop: compact ? 6 : 10, height: compact ? 4 : 5, borderRadius: 3, background: "rgba(90,58,34,.12)", overflow: "hidden" }}>
          <span className="oc-think-bar" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "38%", borderRadius: 3, background: side === "w" ? "linear-gradient(90deg,rgba(232,185,60,0),#E8B93C,rgba(232,185,60,0))" : "linear-gradient(90deg,rgba(90,62,34,0),#6E4E2C,rgba(90,62,34,0))", willChange: "transform" }} />
        </div>
      </div>
    </div>
  );
}
function MoveTile({ m, ply, startColor, onClick, onFocus, hideFocus, posGames, statsLoading, questBadge, onQuestBadgeClick }) {
  const kind = m.kind || "good";
  const color = QCOLOR[kind];
  const kws = blockKeywords(m);   // (v0.7.6) 포지션을 분석해 붙인 자동 키워드 하나(lib/moveKeywords.js)
  const evTxt = m.live ? fmtEvalCp(m.live.cp, m.live.mate, m.live.plies) : (m.evalCp != null || m.mate != null ? fmtEvalCp(m.evalCp, m.mate) : null);
  // (v0.8.0, 사용자 요청: 통계를 빨리) 숫자가 올라가는 연출 0.9초 → 0.35초 — 값이 와도 최종 숫자가 늦게 보이던 것을 줄인다
  return (
    <div style={{ minWidth: 0, borderRadius: 12, marginBottom: 9, background: "linear-gradient(180deg," + T.ivoryHi + " 0%," + T.ivory + " 60%,#DFD0B2 100%)", borderLeft: "5px solid " + color, boxShadow: "0 4px 0 #B59A6E, 0 9px 16px -9px rgba(0,0,0,.55)", padding: "10px 12px", overflow: "visible", position: "relative" }}>
      {/* (20차 UI4) 오늘의 일일 퀘스트(오프닝 플레이) 수순에 해당하는 블록임을 알려주는 배지.
          (사용자 요청) 누르면 즉시 학습 탭으로 이동해 해당 퀘스트를 하이라이트한다. */}
      {questBadge && <QuestTag onClick={onQuestBadgeClick} />}
      <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
        <span onClick={(e) => e.stopPropagation()}><CircleBadge kind={kind} descOnClick /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
            <div style={{ minWidth: 0, flex: 1, cursor: "pointer" }} onClick={onClick}>
              {/* (v0.6.6, 사용자 요청) 현재 수 블록과 높이·위치를 통일 — 키워드(최상단, 고정 높이) / 수 + 평가치 / 오프닝 이름(한 줄 고정, 길면 자동으로 흘러감) */}
              {/* (v0.7.8, 사용자 요청) 모든 수 블록 높이 통일 — 키워드·오프닝 이름·승률 바가 없는 수도 그 줄 높이만큼 자리를 비워 둔다(예전엔 줄을 빼 블록이 낮아졌다) */}
              <div style={{ marginBottom: 6, height: 19 }}>{kws.length > 0 && <KeywordScroll kws={kws} />}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, whiteSpace: "nowrap" }}>
                <span style={{ fontSize: 16, fontWeight: 800, color: T.ink }}>{moveNumber(ply, startColor)}{m.disp || m.san}</span>
                <span style={{ fontFamily: SITE_FONT, fontSize: 13, fontWeight: 700, color }}>{evTxt || (m.book ? t("이론") : "…")}</span>
              </div>
              <MarqueeText height={19} style={{ marginTop: 2, fontSize: 12.5, color: m.name ? T.ink : T.inkSoft, fontWeight: 600 }}>{m.name || (m.isMain ? "Main Line" : "\u00A0")}</MarqueeText>
            </div>
            {/* (v0.8.3, 사용자 요청) 수 블록의 퍼즐 생성 버튼은 없앴다 — 퍼즐은 집중 분석·퍼즐 탭 마법사에서 만든다. */}
            {!hideFocus && (
              <button onClick={(e) => { e.stopPropagation(); onFocus && onFocus(); }} className="press" style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 3, padding: "5px 9px", borderRadius: 8, background: T.ebony2, color: T.brassHi, fontSize: 11.5, fontWeight: 700, border: "1px solid #000", cursor: "pointer", whiteSpace: "nowrap" }}>{tx("{0} 분석", <Play size={11} />)}</button>
            )}
          </div>
          {/* (v0.8.5, 사용자 요청) Lichess 통계가 0판인 수는 채택률 막대·"0 / n"·"0.00%"를 보이지 않는다(블록 높이는 그대로 두려고 visibility만 숨김). */}
          <div onClick={onClick} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 7, cursor: "pointer", visibility: m.games === 0 ? "hidden" : undefined }} aria-hidden={m.games === 0 ? "true" : undefined}>
            {/* (사용자 요청) "a/b" 회수 표기가 자릿수가 많아지면 잘려 보이던 문제, 그리고 채택률(%)
                오른쪽 여백이 부족하던 문제를 함께 고치기 위해 게이지 바 폭을 다시 한번 줄였다
                (55% → 34% → 20%) — 확보한 여백은 옆 텍스트 쪽(회수 전체 표시 + % 오른쪽 여백)으로 돌아간다. */}
            <div style={{ flex: "0 1 20%", minWidth: 0, height: 5, borderRadius: 3, background: "rgba(0,0,0,.12)", overflow: "hidden" }}>
              <div style={{ width: Math.min(100, m.adopt || 0) + "%", height: "100%", background: color, opacity: .85 }} />
            </div>
            {/* (사용자 요청) 채택률(%) 텍스트는 항상 블록 기준 오른쪽 정렬 — 게임 수 텍스트가 길어져도
                justify-content: space-between으로 %는 항상 오른쪽 끝에 고정된다. 통계가 아직 도착
                전(statsLoading)이면 "-" 대신 3-dot bounce 인디케이터로 로딩 중임을 보여준다. */}
            <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flex: 1, minWidth: 0, fontSize: 11, color: T.inkSoft, fontFamily: SITE_FONT }}>
              <span style={{ whiteSpace: "nowrap" }}>{m.games != null ? <><CountUpText value={m.games} durationMs={350} format={fmtFull} />{" / "}{posGames != null ? <CountUpText value={posGames} durationMs={300} format={fmtFull} /> : "-"}</> : statsLoading ? <PendingDots size={10} /> : "-"}</span>
              <span style={{ color: T.ink, fontWeight: 700, flexShrink: 0, textAlign: "right" }}>{m.adopt != null ? <><CountUpText value={m.adopt} durationMs={350} decimals={2} />%</> : statsLoading ? <PendingDots size={10} /> : "-"}</span>
            </span>
          </div>
          {/* (UI) 도감 탭과 동일한 형식(백/무/흑 바 + %)으로 이 수의 승률 표기 */}
          {/* 승률 통계가 없는 수는 같은 모양의 승률 바를 보이지 않게 그려 높이만 맞춘다(글꼴·줄 높이가 바뀌어도 늘 같은 높이) */}
          <div onClick={onClick} style={{ marginTop: 7, cursor: "pointer" }}>{wdlOk(m.wdl) ? <WinBar wdl={m.wdl} height={6} /> : <div aria-hidden="true" style={{ visibility: "hidden" }}><WinBar wdl={WDL_PLACEHOLDER} height={6} /></div>}</div>
        </div>
      </div>
    </div>
  );
}
// (v0.8.2 렉 수정, 사용자 제보) 다음 수 블록 목록의 한 칸. 엔진 평가가 짧은 간격으로 들어와 분석 탭이 다시 그려질 때마다
//  블록 수십 개(키워드·오프닝 이름·승률 바·애니메이션 틀)가 전부 다시 그려져 휴대폰에서 수를 둔 직후가 끊겼다.
//  assignTiers가 m을 매번 새 객체로 만들어 주므로, 화면에 보이는 값(tileSig)이 같으면 이 칸은 건너뛴다.
//  누르기 동작은 고정 객체 acts로 받아(수 이름으로 최신 값을 찾아 실행) 다시 그릴 때마다 새 함수가 생기지 않게 한다.
//  MoveTile에 새로 보여 줄 값을 더하면 tileSig에도 넣을 것(scripts/check-render-perf.mjs가 확인).
export function tileSig(m) {
  const lv = m.live, w = m.wdl;
  return [m.san, m.disp, m.kind, lv ? lv.cp + ":" + lv.mate + ":" + lv.plies : "", m.evalCp, m.mate, m.book ? 1 : 0, m.name, m.isMain ? 1 : 0, m.games, m.adopt, w ? w.w + ":" + w.d + ":" + w.b : "", blockKeywords(m).join(",")].join("|");
}
const TILE_PROPS = ["index", "ply", "startColor", "posGames", "statsLoading", "hideFocus", "questBadge", "questClick", "reorder", "acts", "narrow"];
// (v0.8.4 렉 수정, 사용자 제보: 휴대폰에서 수를 둘수록 끊김) 휴대폰(narrow, 한 칼럼)에서는 framer-motion 틀(FadeIn: 등장 tween + 순위 이동 layout 측정)을
//  쓰지 않고 CSS 등장 애니메이션(oc-tile-in, 합성기에서 처리)만 쓴다. 수를 둘 때마다 블록이 전부 새로 붙어 블록마다 JS 애니메이션·레이아웃 측정이 돌았고,
//  중반으로 갈수록 후보 수가 늘어 더 무거워졌다. 데스크톱은 순위 이동 애니메이션을 그대로 둔다. scripts/check-render-perf.mjs가 확인.
const MoveTileItem = React.memo(function MoveTileItem({ m, index, ply, startColor, posGames, statsLoading, hideFocus, questBadge, questClick, reorder, acts, narrow }) {
  const tile = (
    <MoveTile m={m} ply={ply} startColor={startColor} posGames={posGames} statsLoading={statsLoading} onClick={() => acts.click(m.san)} onFocus={hideFocus ? undefined : () => acts.focus(m.san)} hideFocus={hideFocus}
      questBadge={questBadge} onQuestBadgeClick={questClick ? () => acts.quest(m.san) : undefined} />
  );
  if (narrow) return <div className="oc-tile-in" style={{ animationDelay: Math.min(index, 8) * 30 + "ms" }}>{tile}</div>;
  return <FadeIn layout={reorder} layoutDependency={index}>{tile}</FadeIn>;
}, (a, b) => TILE_PROPS.every((k) => a[k] === b[k]) && (a.m === b.m || tileSig(a.m) === tileSig(b.m)));
/* 수 품질·상황 → 마스코트 이모트 */
const Q_MASCOT = { brilliant: ["kokoa", "celebrate"], best: ["milku", "great"], excellent: ["milku", "wink"], good: ["milku", "great"], book: ["milku", "wink"], only: ["milku", "surprise"], pending: ["milku", "think"], inaccuracy: ["kokoa", "think"], miss: ["kokoa", "surprise"], mistake: ["kokoa", "surprise"], blunder: ["kokoa", "angry"] };
function mascotForKind(kind) { return Q_MASCOT[kind] || ["milku", "great"]; }
/* ============================================================ 병합 훅 (Lichess 우선 + 사용자 착수 블록 + 백관점 평가) ============================================================ */
// (v0.6.6 → v0.8.0) 엔진 평가·라인 갱신을 묶던 throttled()는 useMergedMoves의 공용 박자(onTick)로 바꿨다 — 여러 갱신이 같은 타이머에서 한 번에 그려진다.
function useMergedMoves(sans, engine, liveOn, extraSans, contentVer, mode, sortBy) {
  const node = snapNode(sans);
  const key = sans.join(" ");
  const ply = sans.length;
  const color = ply % 2 === 0 ? "w" : "b";
  const [moves, setMoves] = useState([]);
  // (v0.8.2 렉·깜빡임 수정, 사용자 제보) moves가 어느 포지션의 목록인지. 수를 두면 보드·수순은 바로(급한 갱신) 바뀌고,
  //  새 포지션의 수 블록 목록은 한 박자 늦게(startTransition, 끊어서 그리기) 들어온다. 그 사이(stale)에는 이전 목록을 그대로 두고
  //  (다시 그리지 않음) 목록에서 나온 값(화살표·평가 대체값·등급 고정·통계 보충)은 쓰지 않는다.
  //  예전엔 수를 둔 클릭 하나가 [새 수순으로 분석 탭 전체 그리기 → effect가 목록을 비우고 다시 그리기 → 새 블록 수십 개 만들기]를
  //  한 작업 안에서 다 끝낸 뒤에야 화면을 그려, 휴대폰에서 보드가 0.3초 넘게 늦게 바뀌었다.
  const [movesKey, setMovesKey] = useState(key);
  const stale = movesKey !== key;
  const [posGames, setPosGames] = useState(node ? node.posGames : null);
  // (v0.8.0) 이 포지션의 전체 통계 목록이 빠짐없는지(fetchLichess complete) — 그렇다면 목록에 없는 수는 0판으로 바로 채운다(수마다 따로 묻지 않음)
  const posCompleteRef = useRef({ key: null, complete: false });
  const [statsLoading, setStatsLoading] = useState(false); // (사용자 요청) 리체스 회수/채택률 fetch가 아직 안 끝났음을 알려주는 플래그
  const [posEval, setPosEval] = useState(null);
  const [engineLines, setEngineLines] = useState([]); // (v0.1.3 기능) 엔진 상위 3줄(MultiPV) 전체 수순
  // (버그 수정) 수를 둘 때마다 engineLines를 곧장 []로 비웠다가 재계산이 끝나면 다시 채웠는데, 그
  // 사이(재요청 왕복 시간만큼) belowEval 자리가 통째로 사라져 그 아래 보드·기보가 위로 들썩였다
  // (레이아웃 높이가 0↔실제 높이로 튐). 이제 engineLines는 새 결과가 도착할 때만 교체하고, 계산
  // 중인지는 이 별도 플래그(linesPending)로만 표시한다 — 이전 포지션의 라인을 옅게 유지한 채
  // "계산 중" 표시를 얹어, 사라졌다 나타나는 대신 제자리에서 갱신되는 것처럼 보이게 한다.
  const [linesPending, setLinesPending] = useState(false);
  const [curDepth, setCurDepth] = useState(null); // (17차) 평가치 바 위에 표기할 실시간 엔진 depth
  // (19차 UX1) 표기용 depth는 한 포지션 안에서 단조 증가(+1)만 하도록 한다. 원래는 위치 평가(→16)에
  // 이어 후보 수마다 별도 go depth(→15)를 돌려 setCurDepth가 1~15를 여러 번 반복해 표기가 튀었다.
  // 포지션(key)이 바뀔 때만 0으로 리셋하고, 이후엔 max로만 갱신한다.
  const depthKeyRef = useRef(null);
  const bumpDepth = useCallback((d) => { if (d == null) return; setCurDepth((prev) => (prev == null || d > prev) ? d : prev); }, []);
  // (성능) 아래 실시간 평가 effect는 dep에 moves.length가 있어, 이 effect 자신이 후보 수를 채워
  // moves가 늘어날 때마다 처음부터 다시 실행된다. 예전엔 재실행될 때마다 이 포지션 평가(be)와
  // MultiPV-10 보충(pvs)을 매번 엔진에 다시 물어봤는데, 둘 다 sans(포지션)에만 의존하지 이미 채워진
  // moves 개수와는 무관해 재실행 사이에 결과가 달라지지 않는다 — 포지션이 그대로인 한 캐시해 재질의를 건너뛴다.
  const posCacheRef = useRef({ key: null, multiPromise: null, live: new Map() });
  // (v0.8.0 렉 수정) 후보 수 평가(live) 갱신 모아 반영 — 예전엔 엔진 작업자들이 보내는 진행 줄마다(onMoveProgress, 간격 제한 없음)
  //  setMoves를 불러 분석 탭 전체(보드·수 블록·레이아웃 애니메이션 측정)가 초당 10번 넘게 다시 그려졌다(휴대폰에서 보드가 잠깐 사라질 만큼 밀림).
  //  이제 수별 최신 값만 모아 engineLineGapMs()(보통 150ms·가벼운 모드 280ms)마다 한 번만 반영한다. 포지션(key)이 바뀌면 모아 둔 값은 버린다.
  // (v0.8.0 렉 수정) 공용 박자 — 후보 수 평가·평가 막대·엔진 라인·탐색 깊이 갱신을 같은 타이머 한 번에 몰아 실행한다.
  //  예전엔 셋이 각자 150ms 타이머로 따로 반영돼, 한 번 그릴 것을 세 번에 나눠 그렸다(React는 같은 작업 안의 상태 변경만 한 번에 그린다).
  const tickRef = useRef({ jobs: new Map(), timer: 0, last: 0 });
  const onTick = useCallback((id, fn) => {
    const T = tickRef.current;
    T.jobs.set(id, fn);
    if (T.timer) return;
    const wait = Math.max(0, engineLineGapMs() - (performance.now() - T.last));
    T.timer = setTimeout(() => { T.timer = 0; T.last = performance.now(); const jobs = [...T.jobs.values()]; T.jobs.clear(); jobs.forEach((f) => f()); }, wait);
  }, []);
  useEffect(() => () => clearTimeout(tickRef.current.timer), []);
  // (v0.8.0, 사용자 요청: 수 블록 평가치를 빨리) 엔진 풀을 첫 수를 두기 전에 미리 띄워 둔다 — 예전엔 첫 후보 수 평가 때 부팅을 시작해 그만큼 늦게 떴다.
  useEffect(() => { if (liveOn && engine.status === "ready") getLivePool().catch(() => { }); }, [liveOn, engine.status, engine.profile]);   // eslint-disable-line react-hooks/exhaustive-deps
  const liveBatchRef = useRef({ key: null, map: new Map() });
  const queueLive = useCallback((posKey, bySan, now) => {
    const b = liveBatchRef.current;
    if (b.key !== posKey) { b.key = posKey; b.map = new Map(); }
    for (const k of Object.keys(bySan)) b.map.set(k, bySan[k]);
    const flush = () => {
      if (!b.map.size) return;
      const m = b.map; b.map = new Map();
      if (posCacheRef.current.key !== b.key) return;
      setMoves((prev) => { let hit = false; const next = prev.map((x) => { const k = stripSuffix(x.san); if (!m.has(k)) return x; hit = true; return { ...x, live: m.get(k) }; }); return hit ? next : prev; });
    };
    if (now) { tickRef.current.jobs.delete("live"); flush(); }
    else onTick("live", flush);
  }, [onTick]);
  // (성능) 화면에 보이는 후보 수(캡 없이 최대 수십 개)의 실시간 평가가 메인 엔진 큐 하나로 한 번에
  // 하나씩 순서대로 처리되고 있었다 — 후보 수가 많은 포지션일수록 총 대기 시간이 후보 수 개수에
  // 정비례해 늘어(수당 최대 700ms) 체감 지연의 핵심 원인이었다. depth·movetime(정확도)은 그대로
  // 두고, 게임 리뷰(analyzeGame)와 같은 방식으로 독립된 워커 풀을 여러 개 띄워 후보 수들을 나눠
  // 동시에 계산한다 — 총 계산량은 그대로지만 벽시계 시간만 풀 크기만큼 줄어든다.
  // (버그 수정) analyzeGame은 배치 하나가 끝나면 풀을 바로 버리지만, 이 실시간 평가는 사용자가
  // 수를 둘 때마다 반복해서 도는 effect라 매번 새로 부팅하면(워커 로딩 자체가 초 단위) 오히려
  // 더 느려진다 — 엔진 프로필(설정에서 바꾸는 lite/full)이 그대로인 한 한 번 띄운 풀을 계속
  // 재사용하고, 프로필이 바뀔 때만 기존 풀을 정리하고 새로 띄운다.
  // epoch: 이 풀이 몇 번째로 새로 띄운 세대인지 — 프로필이 바뀌거나 이전 세대가 완전히 부팅
  // 실패했을 때만 올라간다. cache.live(아래)에 넣는 진행 중 Promise마다 만들어진 시점의 epoch를
  // 같이 저장해 두고, 그 사이 세대가 넘어갔다면(=워커가 이미 terminate돼 다시는 응답이 안 옴)
  // 캐시를 버리고 새 세대 워커로 재요청한다.
  const livePoolRef = useRef({ profile: null, workers: [], booting: null, epoch: 0, failed: false });
  // (v0.8.3, BUG-237) 정리할 때 livePoolRef.current를 그 순간에 읽는다 — getLivePool이 부팅할 때마다 새 객체로 바꿔 끼우므로, 마운트 시점 객체를 붙잡아 두면
  //  언마운트 때 빈 배열만 정리하고 실제 워커(최대 8개)는 남아, 탭을 오갈 때마다 워커가 쌓였다(메모리 부족으로 엔진·탭이 죽을 수 있음). unmounted 표시도 지금 객체에 남겨야
  //  부팅 도중 언마운트된 풀이 스스로 정리된다.
  useEffect(() => () => {
    const st = livePoolRef.current;
    st.unmounted = true; st.workers.forEach((w) => w.terminate());
    livePoolRef.current = { ...st, workers: [], unmounted: true };
  }, []);
  const getLivePool = useCallback(async () => {
    const st = livePoolRef.current;
    if (st.profile === engine.profile) {
      if (st.workers.length || st.booting) return st.booting ? await st.booting : st.workers;
      // (버그 수정) 풀 부팅이 이 프로필로 완전히 실패했던 적이 있으면(workers=[], booting=null,
      // failed=true) — 매번 재시도하면(부팅 자체가 URL당 최대 4초) 수를 둘 때마다 반복해서
      // 몇 초씩 멈춘다. 같은 프로필인 한 재시도하지 않고 곧장 빈 배열(→ 메인 엔진 폴백)을 돌려준다.
      if (st.failed) return [];
    }
    st.workers.forEach((w) => w.terminate());
    const epoch = st.epoch + 1;
    const size = analyzePoolSize(engine.profile);
    const booting = Promise.all(Array.from({ length: size }, () => bootAnalysisWorker(engine.urls))).then((ws) => ws.filter(Boolean));
    livePoolRef.current = { ...st, profile: engine.profile, workers: [], booting, epoch, failed: false };
    const workers = await booting;
    // (버그 수정) 이 await 도중 컴포넌트가 언마운트됐다면, 방금 부팅된 워커를 livePoolRef에
    // 반영하지 않고 바로 정리한다 — 반영해도 아무도 안 쓰지만 정리 없이 방치하면 워커 스레드가
    // 누수된다(언마운트 cleanup은 이미 이전 시점의 workers 배열만 정리하고 끝났으므로).
    if (livePoolRef.current.unmounted) { workers.forEach((w) => w.terminate()); return []; }
    // 그 사이 프로필이 또 바뀌어 더 최신 epoch가 이미 진행 중이면, 지금 막 부팅된 이 워커들은
    // 이미 낡은 세대다 — 반영하지 않고 정리한다.
    if (livePoolRef.current.epoch !== epoch) { workers.forEach((w) => w.terminate()); return livePoolRef.current.workers; }
    livePoolRef.current = { profile: engine.profile, workers, booting: null, epoch, failed: workers.length === 0, unmounted: false };
    return workers;
  }, [engine.profile, engine.urls]);
  const [engineNote, setEngineNote] = useState("");
  const [masterEmpty, setMasterEmpty] = useState(false); // 마스터 기보가 실제로 없는 경우(엔진 추천 허용)
  const extraKey = (extraSans || []).join(",");
  const isMaster = mode === "master";
  // (v0.6.6, 사용자 요청) 엔진이 되살아났을 때(상태가 ready로 돌아옴)·라인 계산이 한참 멈춰 있을 때 이 포지션의 엔진 계산 캐시를 비우고 다시 시작한다.
  //  안전장치 1) 엔진 워치독(shell.jsx useEngine)이 워커를 다시 띄우면 status가 바뀌므로, 비어 있는 채로 캐시된 옛 결과를 버리고 처음부터 다시 계산한다.
  //  안전장치 2) 5초마다 점검 — 계산 중 표시(linesPending)가 15초 넘게 같은 depth에서 안 움직이면 캐시를 비우고(kick) 계산을 다시 건다.
  const [kick, setKick] = useState(0);
  useEffect(() => { posCacheRef.current = { key: null, multiPromise: null, live: new Map() }; }, [engine.status]);   // eslint-disable-line react-hooks/exhaustive-deps
  const watchRef = useRef({ pending: false, depth: null, since: Date.now(), ready: false });
  watchRef.current.pending = linesPending; watchRef.current.ready = !!liveOn && engine.status === "ready";
  useEffect(() => {
    const w = watchRef.current;
    if (w.depth !== curDepth || !linesPending) { w.depth = curDepth; w.since = Date.now(); }
  }, [curDepth, linesPending, key]);
  useEffect(() => {
    const iv = setInterval(() => {
      const w = watchRef.current;
      if (w.ready && w.pending && Date.now() - w.since > 15000) { w.since = Date.now(); posCacheRef.current = { key: null, multiPromise: null, live: new Map() }; setKick((k) => k + 1); }
    }, 5000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const base = node ? node.moves.map((m) => ({ ...m })) : [];
    const withExtra = (list) => {
      const seen = new Set(list.map((m) => stripSuffix(m.san)));
      addsFor(key).forEach((a) => { if (!seen.has(stripSuffix(a.san))) { list.push(devAddEntry(key, a)); seen.add(stripSuffix(a.san)); } });
      (extraSans || []).forEach((s) => { if (!seen.has(stripSuffix(s))) { list.push({ san: s, book: false, adopt: null, games: null, user: true }); seen.add(stripSuffix(s)); } });
      return list;
    };
    // (사용자 요청) 리체스 통계(회수/채택률) fetch가 실제로 도착하기 전까지는 각 수 블록·현재 수
    // 블록이 이 플래그를 보고 "-" 대신 3-dot bounce 인디케이터를 보여준다.
    // (v0.8.2) 새 포지션 목록으로 바꾸는 일은 급하지 않은 갱신으로 — 보드가 먼저 그려진다(위 movesKey 참고).
    startTransition(() => {
      setMovesKey(key);
      setMoves(withExtra(base.map((m) => ({ ...m })))); setPosGames(node ? node.posGames : null); setPosEval(null); setEngineNote(""); setMasterEmpty(false);
      setStatsLoading(liveOn);
    });
    if (!liveOn) return;
    // (사용자 요청, 성능) 일반·마스터 통계를 둘 다 기다렸다가 한꺼번에 반영하던 것을, 먼저 도착한 쪽부터
    // 곧바로 화면에 반영한다 — 일반 통계(기본 화면)는 마스터 응답을 기다리지 않고, 마스터 응답은 뒤늦게
    // 와도 마스터 채택률·상위 표시만 덧붙인다. 마스터 모드는 마스터 응답이 오는 즉시(실패면 일반 통계로 대체).
    let normal = null, master = null, nDone = false, mDone = false, applied = false;
    const applyMain = () => {
      // (기능1) 마스터/일반 통계 반영. 마스터 fetch 실패와 "기보 없음"을 구분.
      let active = null, emptyMaster = false;
      if (isMaster) {
        if (master && master.moves.length) { active = master; }
        else if (master && !master.moves.length) { setPosGames(master.posTotal); setEngineNote(t("이 포지션의 마스터 기보 없음. 엔진 추천 수 표시")); emptyMaster = true; }
        else { active = normal; setEngineNote(normal && normal.moves.length ? t("마스터 기보 로드 실패. 일반 통계 표시") : t("기보를 불러오지 못함")); }
      } else {
        active = normal || master;
      }
      setMasterEmpty(emptyMaster);
      if (!active || !active.moves.length) { if (emptyMaster) setMoves(withExtra([])); return; }
      setPosGames(active.posTotal);
      posCompleteRef.current = { key, complete: !active.master && !!active.complete };   // 보충 조회는 전체 DB를 쓰므로 전체 DB 목록일 때만
      const snapBy = Object.fromEntries(base.map((m) => [stripSuffix(m.san), m]));
      // (기능3) 새로 추가한 이론 수(addsFor)와 스냅샷에 원래 있던 이론 수를 구분하지 않는다 —
      // 둘 다 여기서 같은 "책 등록부"로 합쳐서 봄. 그렇지 않으면 dev가 추가한 수가 Lichess의
      // 일반 후보 수로도 함께 돌아올 때 book 여부가 스냅샷 쪽(false)으로 덮여버려 헤더에서
      // 비이론 수로 잘못 표기되는 문제가 있었음.
      const devAddsBy = Object.fromEntries(addsFor(key).map((a) => [stripSuffix(a.san), a]));
      const masterAdoptBy = master ? Object.fromEntries(master.moves.map((m) => [stripSuffix(m.san), m.adopt])) : {};
      const masterTopSans = master ? master.moves.slice(0, 3).map((m) => stripSuffix(m.san)) : [];
      // (v0.7.8 BUG-180) 수 키워드는 기준(전체/마스터)과 상관없이 늘 같은 값으로 — 키워드 규칙(MAIN-LINE·SIDESTEPPING)은 전체 DB 채택률(allAdopt)을 쓴다.
      //  마스터 기준에서는 adopt가 마스터 채택률로 바뀌어, 같은 수의 키워드가 기준을 바꿀 때마다 달라졌다.
      const normalAdoptBy = normal ? Object.fromEntries(normal.moves.map((m) => [stripSuffix(m.san), m.adopt])) : {};
      const mk = (l) => {
        const k = stripSuffix(l.san);
        const s = snapBy[k] || {};
        const dev = devAddsBy[k];
        const unb = isUnbooked(key, l.san);
        const book = !unb && (!!s.book || !!(dev && dev.theory));
        return { san: l.san, adopt: l.adopt, allAdopt: normal ? (normalAdoptBy[k] ?? null) : (isMaster ? null : l.adopt), games: l.games, wdl: l.wdl, book, name: s.name ?? (dev && dev.name), kw: s.kw, evalCp: s.evalCp, isMain: s.isMain, masterAdopt: masterAdoptBy[k] ?? null, masterTop: masterTopSans.includes(k) };
      };
      const all = active.moves.map(mk);
      // (버그 수정) Lichess가 이 위치의 후보 수 목록에 큐레이션된 이론 수를 포함하지 않으면(희귀한
      // 변형 등) 그 수가 통째로 빠져, 보드 위 추천 화살표가 아예 안 그려지거나(채택률 데이터가 없는
      // 수만 남아) 두께·투명도가 전부 최솟값으로 뭉개져 보이는 문제가 있었다 — 스냅샷의 이론 수는
      // Lichess 응답에 없어도 항상 포함되도록 보강한다.
      const coveredSans = new Set(all.map((m) => stripSuffix(m.san)));
      for (const s of base) {
        if (!s.book) continue;
        const k = stripSuffix(s.san);
        if (coveredSans.has(k)) continue;
        const dev = devAddsBy[k];
        all.push({ san: s.san, adopt: null, allAdopt: normalAdoptBy[k] ?? null, games: null, wdl: null, book: true, name: s.name ?? (dev && dev.name), kw: s.kw, evalCp: s.evalCp, isMain: s.isMain, masterAdopt: masterAdoptBy[k] ?? null, masterTop: masterTopSans.includes(k) });
        coveredSans.add(k);
      }
      const books = all.filter((m) => m.book);
      const nonbook = all.filter((m) => !m.book);
      // Lichess가 응답한 비이론 수는 전부 유지(임의 캡 금지) — 수 체계와 무관하게 표시되는 모든 수가 통계를 가져야 함
      const out = [...books, ...nonbook];
      // 엔진이 먼저 끝나 이미 live 평가·보충 수가 들어와 있어도 지워지지 않게 합친다.
      setMoves((prev) => {
        const pb = Object.fromEntries(prev.map((m) => [stripSuffix(m.san), m]));
        const merged = withExtra(out).map((m) => { const o = pb[stripSuffix(m.san)]; return o && o.live ? { ...m, live: o.live } : m; });
        const have = new Set(merged.map((m) => stripSuffix(m.san)));
        prev.forEach((m) => { if (m.engine && !have.has(stripSuffix(m.san))) merged.push(m); });
        return merged;
      });
    };
    const patchMaster = () => {
      const adoptBy = Object.fromEntries(master.moves.map((m) => [stripSuffix(m.san), m.adopt]));
      const top = master.moves.slice(0, 3).map((m) => stripSuffix(m.san));
      setMoves((prev) => prev.map((m) => { const k = stripSuffix(m.san); return { ...m, masterAdopt: adoptBy[k] ?? m.masterAdopt ?? null, masterTop: top.includes(k) }; }));
    };
    // (v0.7.8 BUG-180) 마스터 기준에서 전체 통계가 늦게 오면 키워드용 전체 채택률만 덧붙인다
    const patchNormal = () => {
      const adoptBy = Object.fromEntries(normal.moves.map((m) => [stripSuffix(m.san), m.adopt]));
      setMoves((prev) => prev.map((m) => ({ ...m, allAdopt: adoptBy[stripSuffix(m.san)] ?? null })));
    };
    const onArrive = () => {
      if (cancelled) return;
      if (!applied) {
        const ready = isMaster ? (mDone && (master || nDone)) : (normal ? true : (nDone && mDone));
        if (!ready) return;
        applied = true;
        try { applyMain(); } catch (_) { /* 차단 시 스냅샷 유지 */ }
        setStatsLoading(false);
      } else if (!isMaster && master && mDone) {
        patchMaster();
      } else if (isMaster && normal && nDone) {
        patchNormal();
      }
    };
    // (v0.6.1 버그 수정) 포지션 통계 조회가 레이트리밋·일시 오류로 한 번 실패하면 posGames·채택률이 비어 "회수 / —"와
    // 빈 막대만 남았다(보충 조회는 나중에 성공해 회수만 채워짐). 실패하면 잠시 뒤 두 번 더 시도한다.
    const fetchWithRetry = async (isM) => {
      for (let attempt = 0; ; attempt++) {
        try { return await fetchLichess(sans, isM); }
        catch (e) {
          if (attempt >= 2 || cancelled) throw e;
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
          if (cancelled) throw e;
        }
      }
    };
    const startFetch = () => {
      if (cancelled) return;
      lichessForeground(fetchWithRetry(false)).then((v) => { normal = v; }, () => { }).finally(() => { nDone = true; onArrive(); });
      lichessForeground(fetchWithRetry(true)).then((v) => { master = v; }, () => { }).finally(() => { mDone = true; onArrive(); });
    };
    // (v0.8.3, 사용자 요청: 빠르게 넘겨도 렉 없이) 캐시에 없는 포지션은 잠깐(LICHESS_NAV_DELAY_MS) 머물렀을 때만 조회한다 — 수를 빠르게 넘기면
    //  지나가는 포지션마다 요청 두 개씩 쏘아 메인 스레드를 쓰고 Lichess 레이트리밋(429 → 수 초 대기)에 걸려, 정작 멈춘 포지션의 통계가 늦게 왔다.
    if (lichessCachedFresh(sans, false) && lichessCachedFresh(sans, true)) startFetch();
    else setTimeout(startFetch, LICHESS_NAV_DELAY_MS);
    return () => { cancelled = true; };
  }, [key, liveOn, extraKey, contentVer, isMaster]);

  // liveOn을 끄면(설정 토글) 더 이상 갱신되지 않을 이전 포지션의 엔진 라인이 계속 옅게 남아 있을
  // 이유가 없다 — 이때만 확실히 비운다(수를 둘 때마다는 비우지 않음, 위 참고).
  useEffect(() => { if (!liveOn) { setEngineLines([]); setLinesPending(false); } }, [liveOn]);

  useEffect(() => {
    let cancelled = false;
    if (!liveOn || engine.status !== "ready") return;
    // (v0.8.6 렉 수정) 아래 두 표시용 state는 새 수 블록 목록과 같은 박자(startTransition)로 — 수를 둔 직후 칠하기 전에 분석 탭 전체를 한 번 더 그리던 커밋을 없앤다.
    const resetDepth = depthKeyRef.current !== key;
    if (resetDepth) depthKeyRef.current = key;
    startTransition(() => {
      if (resetDepth) setCurDepth(null); // (19차 UX1) 포지션 바뀔 때만 리셋
      setLinesPending(true); // 이 포지션의 새 엔진 라인을 계산하는 동안, 이전 라인은 옅게 유지한 채 "계산 중"만 표시한다
    });
    const baseWhite = ply % 2 === 0 ? 1 : -1;
    const childWhite = (ply + 1) % 2 === 0 ? 1 : -1;
    (async () => {
      // (기능1) 최종 depth까지 기다리지 않고, 얕은 depth부터 실시간으로 평가치를 갱신해 보여준다.
      // (20차) 메이트를 ±1000cp 숫자로 뭉개지 않고 {mate,win} 객체로 보존 — 평가치 바가 M수로 표기한다.
      // mate>0=둘 차례가 메이트를 부름, mate===0=둘 차례가 이미 메이트당한 상태.
      const mkPosEval = (ev) => ev.mate != null
        ? { mate: ev.mate * baseWhite, win: (ev.mate > 0) === (baseWhite === 1) ? "w" : "b", plies: matePliesOf(ev.mate) }
        : { cp: ev.cp * baseWhite };
      // (버그 수정) 이 콜백이 예전엔 이 effect 실행(generation) 하나에만 묶인 `cancelled` 플래그로
      // 막았는데, 바로 아래 cache.multiPromise/extraKey 가드가 "같은 포지션이면 진행 중인 요청을
      // 이어받아 재사용"하도록 설계돼 있어(중복 요청 방지) 실제 엔진 작업은 여러 번의 effect 재실행
      // (moves.length가 점진적으로 채워지며 자주 재실행됨)을 가로질러 계속 살아있다 — 그런데 그
      // 작업을 처음 만든 특정 실행이 재실행으로 정리(cleanup)되며 그 실행의 cancelled만 true가 되면,
      // 이 콜백은 그 뒤로 영원히 아무 일도 안 하는 채로 조용히 죽어버렸다(엔진은 계속 depth를 파고
      // 있는데도 평가치 바·"n수 후까지 탐색 중" depth 표시만 그 시점에서 멈춘 것처럼 보임 — 특히
      // 5초짜리 심화 탐색 도중 moves.length가 바뀌기 쉬워 눈에 띄게 됐다). streamLines와 동일하게
      // "지금도 같은 포지션인가"(posCacheRef.current.key !== key)만으로 판단해, 어느 실행이 이
      // 콜백을 만들었든 포지션이 그대로인 한 계속 살아있게 한다.
      const onEvalProgress = (partial) => {
        if (posCacheRef.current.key !== key || !partial) return;
        setPosEval(mkPosEval(partial));
        bumpDepth(partial.depth);
      };
      // (성능) 예전엔 movetime 없이 depth만 줘서, 복잡한 포지션에서는 depth에 도달할 때까지 무제한으로
      // 오래 걸릴 수 있었다(수를 둘 때마다 이 effect가 다시 돌아 체감 지연으로 이어짐). analyzeGame·
      // puzzleCandidatesAt처럼 movetime 상한을 둬 depth·시간 중 먼저 도달하는 쪽에서 멈추게 한다 —
      // 대부분의 평범한 포지션은 이 시간 안에 목표 depth에 이미 도달하므로 체감 변화가 없고, 유독
      // 오래 걸리던 복잡한 포지션만 실제로 빨라진다.
      // (버그 수정) moves.length가 빠르게 연달아 바뀌면(예: 초반 이론 수가 순차 도착) 이 effect도
      // 연달아 재실행되는데, 앞선 실행의 엔진 요청이 아직 끝나기 전(=캐시에 값이 채워지기 전)에
      // 다음 실행이 시작되면 "값이 없으니 또 요청"하게 되어 캐시가 무력화된다. 값이 아니라 진행 중인
      // Promise 자체를 즉시(await 전에) 캐시해 둬야, 뒤이은 재실행들이 새 요청 대신 같은 Promise를
      // 기다리게 되어 중복 요청이 완전히 사라진다.
      // (성능) 예전엔 이 포지션 하나를 depth16 단일PV(평가치 바) → depth15 멀티PV-3(엔진 상위 3줄) →
      // depth13 멀티PV-10(후보 수 보충, 아래) 순서로 메인 엔진에 세 번 연달아 물어봤다 — 셋 다 "같은
      // 포지션의 상위 수순"이라는 같은 정보를 서로 다른 depth·개수로 중복 탐색하고 있었을 뿐이다.
      // Stockfish의 MultiPV는 한 번의 탐색으로 원하는 개수만큼의 최상위 수를 동시에 얻으므로, 한 번의
      // MultiPV-10 탐색(depth 16)으로 통합한다: 1순위 줄=평가치 바(단일PV처럼 depth가 깊어지며 진행
      // 갱신, 위 handleLine 참고), 1~3순위=엔진 상위 3줄, 1~10순위=후보 수 보충. 중복 탐색을 없애
      // 벽시계 시간을 (기존 세 요청 순차 합산 대비) 크게 줄인다. 부가효과로, 겹치는 수의 평가치가 서로
      // 다른 탐색에서 미세하게 갈려 블록과 엔진 라인 표시가 어긋나던 문제도 근본적으로 사라진다(하나의
      // 결과만 쓰므로).
      // (v0.2.2 성능) 엔진 라인이 확정되기까지의 상한(movetime)을 3000ms에서 700ms로 낮춘다 — 엔진
      // 라인은 depth가 깊어질 때마다 이미 실시간으로 흘러 나오므로(streamLines), 사용자가 체감하는
      // "라인이 계산되는 시간"은 이 상한이 결정한다. 평범한 학습·오프닝 포지션은 이 시간 안에 목표
      // depth에 도달해 표시가 그대로이고, 유독 오래 걸리던 복잡한 포지션만 0.5~0.7초 안에서 (그 시점의
      // 충분히 깊은 라인으로) 확정돼 대기감이 사라진다. 개별 후보 수 평가는 아래에서 여전히 독립된
      // depth 15 검색으로 채워지므로 수 블록 정확도에는 영향이 없다.
      if (posCacheRef.current.key !== key) posCacheRef.current = { key, multiPromise: null, live: new Map() };
      const cache = posCacheRef.current;
      // (v0.2.1) 엔진 상위 3줄을 최종 결과 한 번이 아니라 depth마다 실시간으로 갱신한다 — 평가치가 살아
      // 움직이고 수순이 점점 길어진다. 이 effect는 후보 수가 채워질 때마다 재실행되므로(cancelled가 금방
      // true가 됨) cancelled 대신 "지금 포지션 key가 그대로인가"로 가드해 탐색 내내 스트리밍을 유지한다.
      // (버그 수정, 사용자 제보) "모바일에서 분석 탭 엔진 라인이 안 뜬다"(평가치 바는 정상) — 원인은
      // pvUciToSans(SAN 변환)가 특정 PV에서 예외를 던지면 이 map() 전체가 중단돼, 그 뒤에 이어지는
      // setEngineLines(lines)·setLinesPending(false)까지 통째로 실행되지 못했던 것. posEval(평가치
      // 바)은 SAN 변환이 필요 없는 별도 경로(onEvalProgress)라 영향이 없어, "평가치는 뜨는데 엔진
      // 3줄만 안 뜬다"는 증상과 정확히 일치한다. 모바일은 CPU가 느려 얕은 depth에서 멈추는 일이
      // 잦고, 얕은 depth일수록 PV 끝부분에 이런 변환 실패를 유발하는 거친 수순이 섞이기 쉬워
      // 모바일에서 특히 잘 재현됐을 것으로 보인다. 한 줄의 변환 실패가 나머지 줄·이후 로직 전체를
      // 막지 않도록, 줄 단위로 감싸 실패한 줄만 걸러낸다.
      const toLines3 = (raw) => dedupeEngineLines((raw || []).filter((pv) => pv && pv.pv && pv.pv.length).map((pv) => {
        try {
          return {
            ev: pv.mate != null ? { mate: pv.mate * baseWhite, win: (pv.mate > 0) === (baseWhite === 1) ? "w" : "b", plies: matePliesOf(pv.mate) } : { cp: pv.cp * baseWhite },
            sans: pvUciToSans(sans, pv.pv, pv.depth || 0),   // (v0.6.6, 사용자 요청) 수순 길이 = 지금 도달한 depth(예전엔 15수 고정)
            pos: key,   // (v0.8.1) 이 줄이 계산된 포지션 — 수를 둔 직후 아직 남아 있는 이전 포지션 줄을 구분한다(BUG-221)
          };
        } catch { return null; }
      }).filter((l) => l && l.sans && l.sans.length)).slice(0, 3);
      // (사용자 요청) 엔진 depth가 한 단계 깊어질 때마다 수 블록의 평가치(live)도 그 depth의 결과로 곧바로
      // 갱신해, 블록 정렬이 단계가 끝날 때(0.7초·5초·20초)까지 기다리지 않고 depth마다 따라 움직이게 한다.
      // 각 줄의 depth 합이 이전 반영보다 커졌을 때만 반영한다(심화 단계가 다시 얕은 depth부터 시작해도 이미
      // 반영한 더 깊은 값을 얕은 값으로 되돌리지 않음). MultiPV 상위 줄의 첫 수만 대상이다.
      const liveBoard = boardFromSans(sans), liveColor = ply % 2 === 0 ? "w" : "b";
      const applyDepthEvals = (raw) => {
        if (!raw || !raw.length) return;
        const sig = raw.reduce((a, pv) => a + (pv && pv.depth ? pv.depth : 0), 0);
        if (!(sig > (cache.sortSig || 0))) return;
        cache.sortSig = sig;
        const evBy = {};
        raw.forEach((pv) => {
          if (!pv || !pv.uci || (pv.mate == null && pv.cp == null)) return;
          try {
            const san = uciToSan(liveBoard, pv.uci, liveColor);
            // (v0.8.0) 탐색 도중의 값 — prov(임시) 표시: 등급·정렬은 바로 반영하되 수 키워드(LOW-LEVEL 등)는 확정 값만 쓴다
            if (san) evBy[stripSuffix(san)] = pv.mate != null ? { mate: pv.mate * baseWhite, win: (pv.mate > 0) === (baseWhite === 1) ? "w" : "b", plies: matePliesOf(pv.mate), prov: true } : { cp: pv.cp * baseWhite, prov: true };
          } catch { }
        });
        if (Object.keys(evBy).length) queueLive(key, evBy);
      };
      const streamLines = (raw) => { if (livePoolRef.current.unmounted || posCacheRef.current.key !== key) return; const l = toLines3(raw); if (l.length) setEngineLines(l); applyDepthEvals(raw); };
      if (!cache.thr) cache.thr = [];
      // (v0.8.0 렉 수정) 120ms 고정 throttle 대신 공용 박자(onTick)에 최신 값만 올린다 — 같은 박자의 다른 갱신과 한 번에 그려진다.
      const mkThr = (fn) => { const id = {}; const f = (a) => onTick(id, () => fn(a)); f.cancel = () => tickRef.current.jobs.delete(id); cache.thr.push(f); return f; };
      const cancelThr = () => cache.thr.forEach((f) => f.cancel());
      const thrP = mkThr(onEvalProgress), thrS = mkThr(streamLines);
      // (v0.2.4) depth 16→20, MultiPV 10→7 — movetime(700ms) 체감 속도는 그대로 유지한다.
      // (기능) 사용자 요청으로 MultiPV를 7→5로 더 낮춘다 — 순위가 늘어날수록 노드당 비용이 커져
      // 목표 depth에 도달하기 더 어려워지므로, 후보 수 보충(아래)에 필요한 최소치만 남긴다.
      // (v0.2.4 성능) slot="learn-lines" — 빠르게 다음/이전 수로 넘기면 이전 포지션의 계산이 아직 큐에
      // 남아 있어도 즉시 중단되고 지금 포지션의 요청이 바로 시작된다(더 이상 순서대로 밀리지 않음).
      // (v0.2.9 기능) 사용자 요청 — depth에 더 이상 인위적인 상한(예전엔 20)을 두지 않는다. "go depth"에
      // 넘기는 값은 UCI 프로토콜상 어차피 필요하지만, 스톡피시가 몇 초 안에 실제로 도달할 수 있는
      // depth보다 훨씬 큰 값(MAX_SEARCH_DEPTH)을 넘겨 사실상 "무제한"으로 취급한다 — 각 단계를 실제로
      // 멈추는 건 depth가 아니라 movetime(아래 세 단계의 시간 상한)이므로, 주어진 시간 안에서 depth가
      // 끝까지(더 이상 못 깊어질 때까지) 계속 늘어난다.
      // (v0.8.0, 사용자 요청: 수 블록 평가치를 훨씬 빨리) 후보 수 평가 — 예전엔 ① 메인 탐색(0.7초)이 끝난 뒤에야 시작했고 ② 수마다 depth 15·최대 0.7초를
      //  차례로 기다려 아래쪽 블록은 몇 초 뒤에야 숫자가 떴다. 이제 ① 이미 아는 후보 수(Lichess·스냅샷 목록)는 메인 탐색과 동시에 엔진 풀에서 바로 시작하고
      //  ② 모든 수를 먼저 빠르게(depth 10·최대 120ms, 임시 값 prov) 한 번 훑어 숫자를 띄운 뒤 ③ 기존 정밀 평가(depth 15·최대 700ms)로 확정한다.
      const mkLive = (ev2) => ev2.mate != null
        ? { mate: ev2.mate * childWhite, win: (ev2.mate > 0) === (childWhite === 1) ? "w" : "b", plies: matePliesOf(ev2.mate) }
        : { cp: ev2.cp * childWhite };
      if (!cache.final) { cache.final = new Set(); cache.quick = new Map(); }
      const needsEval = (m) => !m.live || !!m.live.prov;   // (v0.8.0) 탐색 도중의 임시 값만 받은 수도 확정 평가를 받아야 한다(BUG-207 후속)
      const evalMoveList = async (list, workers, epoch) => {
        if (!list.length || !workers.length) return;
        const runPass = (quick) => {
          let next = 0;
          const run = async (w) => {
            for (;;) {
              if (cancelled) return;
              const i = next++; if (i >= list.length) return;
              const san = list[i], k = stripSuffix(san);
              if (cache.final.has(k)) continue;
              const fen = sansToFen([...sans, san]);
              if (quick) {
                // 이미 다른 실행(목록이 바뀌어 다시 돈 effect)이 물어본 수면 그 결과를 기다려 그대로 쓴다 — 건너뛰면 그 실행이 취소될 때 값이 버려져 숫자가 안 떴다
                let q = cache.quick.get(k);
                if (!q || q.epoch !== epoch) { q = { epoch, promise: w.evaluate(fen, 10, null, 120) }; cache.quick.set(k, q); }
                const ev = await q.promise.catch(() => null);
                if (!cancelled && ev && !cache.final.has(k)) queueLive(key, { [k]: { ...mkLive(ev), prov: true } });
                continue;
              }
              // 정밀 평가 — 낮은 depth 결과부터 바로 반영(임시 값), 최종 depth에서 확정
              const onMoveProgress = (partial) => { if (cancelled || !partial || cache.final.has(k)) return; queueLive(key, { [k]: { ...mkLive(partial), prov: true } }); };
              // (버그 수정) 진행 중인 Promise를 수별로(워커 세대 epoch와 함께) 캐시해 재실행 사이 같은 수를 두 번 묻지 않는다. (v0.6.6) null이면 지우고 최대 3번까지 다시 묻는다.
              let ev = null;
              for (let attempt = 0; attempt < 3 && !ev && !cancelled; attempt++) {
                const cached = cache.live.get(san);
                if (!cached || cached.epoch !== epoch) cache.live.set(san, { epoch, promise: w.evaluate(fen, 15, onMoveProgress, 700) });
                ev = await cache.live.get(san).promise;
                if (!ev) cache.live.delete(san);
              }
              if (cancelled || !ev || cache.final.has(k)) continue;   // 그 사이 엔진 상위 줄 값으로 확정됐으면 그 값을 유지(블록·엔진 라인 표시 일치)
              cache.final.add(k);
              queueLive(key, { [k]: mkLive(ev) });
            }
          };
          return Promise.all(workers.map(run));
        };
        await runPass(true);
        await runPass(false);
      };
      // ① 메인 탐색과 동시에 — 이미 아는 후보 수를 엔진 풀에서 바로(풀이 없으면 메인 엔진을 붙잡지 않도록 아래 순서를 따른다)
      (async () => {
        const pooled0 = await getLivePool();
        if (cancelled || !pooled0.length || stale) return;   // (v0.8.2) 목록이 아직 이전 포지션 것이면 평가하지 않는다(새 목록이 오면 다시 실행)
        await evalMoveList(moves.filter(needsEval).map((m) => m.san), pooled0, livePoolRef.current.epoch);
      })().catch(() => { });
      if (!cache.multiPromise) cache.multiPromise = engine.evaluateMulti(sansToFen(sans), MAX_SEARCH_DEPTH, 5, 700, thrP, thrS, "learn-lines");
      const pvsAll = await cache.multiPromise;
      if (cancelled) return;
      if (!pvsAll || !pvsAll.length) { setLinesPending(false); return; } // 엔진이 이 포지션을 평가하지 못했다 — "계산 중" 표시가 영영 안 꺼지지 않도록 여기서도 해제
      cancelThr();   // 확정 결과가 먼저 들어간 뒤 대기 중이던 옛 스트리밍 값이 덮어쓰지 않게
      const p0 = pvsAll[0];
      setPosEval(p0 && (p0.mate != null || p0.cp != null) ? mkPosEval(p0) : null);
      // (v0.2.1 버그) 스트리밍뿐 아니라 최종 확정 결과도 dedupe해, 같은 첫 수가 겹치는 라인이 남지 않게 한다.
      const lines = toLines3(pvsAll);
      // (버그 수정) 위 linesPending 주석 참고 — 이 포지션의 결과가 나온 시점(빈 배열이어도, 예: 외통
      // 직전 포지션)에만 실제로 engineLines를 교체하고 "계산 중" 표시를 끈다.
      setEngineLines(lines);
      // (기능) 사용자 요청 — 엔진 라인·평가치·수 체계 아이콘을 전부 기존 movetime(700ms) 안에 먼저
      // 확정해 화면이 바로 반응하게 한 다음, 이 자리에서 추가로 5초("extra movetime")를 더 들여
      // 같은 포지션을 더 깊이 파본다. 스톡피시는 "go" 명령 사이에도 치환
      // 테이블(Hash)이 그대로 남아 있으므로, 이 두 번째 탐색은 사실상 처음부터 다시 하는 게 아니라
      // 얕은 depth는 대부분 캐시 적중으로 순식간에 훑고 지나가 방금 700ms 안에 못 갔던 더 깊은
      // depth부터 실질적으로 이어간다. 같은 slot("learn-lines")을 그대로 써서, 사용자가 다른
      // 수·포지션으로 넘어가 이 effect가 다시 실행되면(key가 바뀌어 새 요청이 같은 slot으로 들어옴)
      // 아직 안 끝난 5초 심화 탐색은 evaluateMulti의 supersede로 자동 중단된다. moves.length 변화로
      // 이 effect가 같은 포지션에서 여러 번 재실행돼도(비이론 수 보충 등) posCacheRef에 시작 여부를
      // 남겨 심화 탐색이 한 포지션당 한 번만 시작되게 한다.
      // (v0.8.0) 심화 탐색은 함수로 — 엔진 풀이 없는 기기(휴대폰 + 대형 신경망)에서는 메인 엔진 하나가 후보 수 평가까지 맡으므로,
      //  5초 심화 탐색이 대기열 앞을 막아 수 블록 평가치가 5초 넘게 늦게 뜨던 문제가 있었다 — 그때는 후보 수 평가를 먼저 끝낸 뒤 시작한다.
      const startDeep = () => {
      if (cache.extraKey !== key) {
        cache.extraKey = key;
        engine.evaluateMulti(sansToFen(sans), MAX_SEARCH_DEPTH, 5, 5000, thrP, thrS, "learn-lines").then((deepPvs) => {
          if (posCacheRef.current.key !== key || !deepPvs || !deepPvs.length) return;
          cancelThr();
          setPosEval(mkPosEval(deepPvs[0]));
          const deepLines = toLines3(deepPvs);
          setEngineLines(deepLines);
          if (deepLines.length) {
            const deepEvBySan = {};
            deepLines.forEach((l) => { if (l.sans && l.sans.length) deepEvBySan[stripSuffix(l.sans[0])] = l.ev; });
            queueLive(key, deepEvBySan, true);
          }
          // (v0.2.9 기능) 사용자 요청 — 세 번째 단계("third movetime")를 추가한다. 5초 심화 탐색이 끝난
          // 뒤에도 사용자가 이 포지션에 그대로 머물러 있다면, 같은 slot으로 한 번 더(이번엔 20초) 이어서
          // 판다 — 위와 마찬가지로 Hash 적중으로 처음부터 다시 하는 게 아니라 5초 지점에서 이어간다.
          // extraKey와 별개인 thirdKey로 한 포지션당 정확히 한 번만 시작되게 가드한다.
          if (cache.thirdKey !== key) {
            cache.thirdKey = key;
            engine.evaluateMulti(sansToFen(sans), MAX_SEARCH_DEPTH, 5, 20000, thrP, thrS, "learn-lines").then((deeperPvs) => {
              if (posCacheRef.current.key !== key || !deeperPvs || !deeperPvs.length) return;
              cancelThr();
              setPosEval(mkPosEval(deeperPvs[0]));
              const deeperLines = toLines3(deeperPvs);
              setEngineLines(deeperLines);
              if (deeperLines.length) {
                const deeperEvBySan = {};
                deeperLines.forEach((l) => { if (l.sans && l.sans.length) deeperEvBySan[stripSuffix(l.sans[0])] = l.ev; });
                queueLive(key, deeperEvBySan, true);
              }
            }).catch(() => {});
          }
        }).catch(() => {});
      }
      };
      const pooled = await getLivePool();
      if (cancelled) return;
      if (pooled.length) startDeep();
      setLinesPending(false);
      // 비이론 수 9개 보장: 엔진 평가 상위 수로 보충.
      if (stale) return;   // (v0.8.2) 목록이 아직 이전 포지션 것 — 새 목록이 들어오면 이 effect가 다시 돌며(캐시된 탐색 결과로) 보충한다
      let cur = moves;
      // (버그 수정) 수 블록(MoveTile) 목록의 개별 평가치는 이 아래에서 별도의 빠른 풀(depth 15,
      // movetime 700ms 상한)로 채워지는데, 그 수가 방금 구한 엔진 상위 3줄(MultiPV-3, movetime
      // 3000ms — 훨씬 더 정확) 중 하나의 첫 수와 같다면 서로 다른 검색에서 나온 값이 미세하게
      // 갈려 같은 수인데 블록과 엔진 라인의 평가치가 서로 다르게 보였다. 겹치는 수는 항상 이
      // 줄의 값을 그대로 가져다 쓰도록 live를 맞춰 두면(아래 개별 검색 루프는 live가 이미 채워진
      // 수를 건너뛰므로) 두 표시가 항상 정확히 일치한다 — 집중 분석 화면도 같은 live 필드를
      // 그대로 물려받으므로 결과적으로 분석 탭 전체가 하나의 엔진 결과로 통일된다.
      if (lines.length) {
        const lineEvBySan = {};
        lines.forEach((l) => { if (l.sans && l.sans.length) lineEvBySan[stripSuffix(l.sans[0])] = l.ev; });
        cur = cur.map((m) => { const hit = lineEvBySan[stripSuffix(m.san)]; return hit ? { ...m, live: hit } : m; });
        Object.keys(lineEvBySan).forEach((k) => cache.final.add(k));   // (v0.8.0) 엔진 상위 줄과 겹치는 수는 이 값으로 확정 — 먼저 시작한 개별 평가가 늦게 와도 덮지 않는다
        queueLive(key, lineEvBySan, true);
      }
      const curNonbook = () => cur.filter((m) => !m.book).length;
      if ((!isMaster || masterEmpty) && curNonbook() < 9) {
        const brd = boardFromSans(sans);
        const snapBy = node ? Object.fromEntries(node.moves.map((m) => [m.san, m])) : {};
        // (16차) 이 보충 경로도 개발자가 추가한 이론 수(forceKind/treeAdds)를 스냅샷과 동일하게 반영해야
        // 한다 — 그렇지 않으면 스냅샷/Lichess에 없는 dev 전용 이론 수가 엔진 보충으로 뒤늦게 채워질 때
        // book 플래그가 빠진 채(비이론으로) 들어가는 경우가 생긴다.
        const devAddsBy2 = Object.fromEntries(addsFor(key).map((a) => [stripSuffix(a.san), a]));
        const pvs = pvsAll; // (성능) 위에서 이미 받은 MultiPV-10 결과를 그대로 재사용 — 별도 요청 없음
        if (!cancelled && pvs && pvs.length) {
          const have = new Set(cur.map((m) => m.san));
          const add = [];
          for (const pv of pvs) {
            const san = uciToSan(brd, pv.uci, ply % 2 === 0 ? "w" : "b");
            if (san && !have.has(san)) {
              const k = stripSuffix(san);
              const s = snapBy[san] || {};
              const dev = devAddsBy2[k];
              const forced = forceKindFor(key, san);
              const unb = isUnbooked(key, san);
              const book = !unb && (forced === "book" || (!!s.book && forced == null) || !!(dev && dev.theory));
              add.push({ san, book, name: s.name ?? (dev && dev.name), evalCp: s.evalCp, adopt: null, games: null, engine: true });
              have.add(san);
            }
            if (curNonbook() + add.filter((a) => !a.book).length >= 9) break;
          }
          if (add.length && !cancelled) {
            cur = [...cur, ...add];
            setMoves((prev) => { const have2 = new Set(prev.map((m) => m.san)); const fresh = add.filter((a) => !have2.has(a.san)); return fresh.length ? [...prev, ...fresh] : prev; });
          }
        }
      }
      // (성능) moves.length가 늘어 이 effect가 재실행되어도 이미 확정 평가를 받은 수는 다시 계산하지 않는다(cache.final). 독립된 워커 여러 개가
      //  같은 목록에서 하나씩 꺼내 동시에 처리한다(work-stealing). 풀이 없으면 메인 엔진 하나로 하고, 끝난 뒤 심화 탐색을 시작한다.
      const list = cur.filter(needsEval).map((m) => m.san);
      await evalMoveList(list, pooled.length ? pooled : [engine], livePoolRef.current.epoch);
      if (!pooled.length && !cancelled) startDeep();
    })();
    return () => { cancelled = true; };
  }, [key, liveOn, engine.status, moves.length, isMaster, masterEmpty, kick, stale]);

  const statMountedRef = useRef(true);
  useEffect(() => () => { statMountedRef.current = false; }, []);
  const statDoneRef = useRef(new Set());
  const statKeyRef = useRef(key);
  statKeyRef.current = key;
  useEffect(() => { statDoneRef.current = new Set(); }, [key]);
  // (17차) tiled 정렬(ev())과 동일하게, 라이브 분석 중에는 아직 그 depth의 live 값이 없는 수를
  // 오래된 스냅샷(evalCp)과 섞어 비교하지 않는다 — 이 불일치가 "평가치 바와 1위 수 평가치가
  // 서로 다르게 보이는" 문제의 원인이었다(스냅샷과 live는 서로 다른 depth의 값이라 직접 비교 불가).
  const fallbackEval = useMemo(() => {
    if (stale) return null;   // (v0.8.2) 이전 포지션 목록으로 지금 포지션 평가를 만들지 않는다(진영이 바뀌어 부호가 뒤집힌 값이 잠깐 보였다)
    const liveActive = liveOn && engine && engine.status === "ready";
    const cands = moves.filter((m) => !(liveActive && !m.live)).map((m) => ({ m, v: whiteEval(m) })).filter((x) => x.v != null);
    if (!cands.length) return null;
    // (20차) 숫자 비교로 최선 수를 고르되, 평가치 바에는 메이트 정보가 살아있는 객체를 넘긴다(M수 표기).
    const pick = cands.reduce((a, b) => (ply % 2 === 0 ? (b.v > a.v ? b : a) : (b.v < a.v ? b : a)));
    return whiteEvalObj(pick.m);
  }, [moves, ply, liveOn, engine && engine.status, stale]);

  const board = useMemo(() => boardFromSans(sans), [key]);
  const sacTick = useSacConfirmTick();   // 희생 엔진 확인이 끝나면 등급을 다시 매긴다(v0.5.9 BUG-038)
  // (v0.7.8 BUG-180) 이 포지션에서 평가된 모든 수(기준 전체/마스터 목록의 합집합) — 수 키워드가 기준과 무관하게 같은 비교 묶음을 쓰게
  const kwPoolRef = useRef({ key: null, by: new Map() });
  const tiledRef = useRef([]);
  const tiled = useMemo(() => {
    // (v0.8.2) 목록이 아직 이전 포지션 것이면 등급·키워드를 다시 매기지 않고 직전 결과를 그대로 쓴다 — 새 수순으로 옛 수들을 채점하면
    //  시간만 들고(휴대폰에서 수를 둘 때마다 수십 ms), 키워드 비교 묶음(kwPool)에 이전 포지션의 같은 이름 수가 섞였다.
    if (stale) return tiledRef.current;
    const seen = new Set();
    const uniq = moves.filter((m) => { const k = stripSuffix(m.san); if (seen.has(k)) return false; seen.add(k); return true; });
    if (kwPoolRef.current.key !== key) kwPoolRef.current = { key, by: new Map() };
    // (v0.8.0, 사용자 요청: 최선·좋은 수에 LOW-LEVEL) 키워드 비교 묶음에는 확정 평가만 — 엔진이 낮은 depth에서 보내는 임시 값(live.prov)은 크게 흔들려
    //  최선 수도 "최선보다 1.5 이상 나쁨"으로 판정됐다. 라이브 분석 중에는 정적 스냅샷 평가(다른 엔진·depth)도 섞지 않는다. 임시 값으로 덮인 수는 묶음의 마지막 확정 값을 쓴다.
    const liveKw = liveOn && engine && engine.status === "ready";
    uniq.forEach((m) => { if (kwSettled(m, liveKw) && moverEval(m, ply) != null) kwPoolRef.current.by.set(stripSuffix(m.san), m); });
    let t = assignTiers(uniq, ply, board, key, sans, [...kwPoolRef.current.by.values()], { liveOnly: liveKw }).map((m) => {
      const mainMain = isMainline(key, m.san) ? { isMain: true } : {};
      const nm = nameOverride(key, m.san);
      return { ...m, ...mainMain, ...(nm !== null ? { name: nm } : {}), disp: decorateSan(board, m.san, color) };
    });
    // (UI6/UX1) 비이론 수 정렬 기준: 평가치(둘 차례 관점 최선이 맨 위) 또는 채택률(가장 많이 둔 순).
    // 라이브 엔진 평가 중에는 아직 자기 차례(live)가 오지 않은 수를 오래된 스냅샷 evalCp로 순위에
    // 끼워넣지 않는다 — 서로 다른(스냅샷 대 실시간, depth도 다른) 값을 섞어 비교하면 "정렬이 이상하다"고
    // 보이는 원인이었다. live가 아직 없는 수는 평가가 도착하기 전까지 맨 아래로 밀어둔다.
    const liveActive = liveOn && engine && engine.status === "ready";
    const ev = (m) => {
      if (liveActive && !m.live) return -Infinity;
      const v = moverEval(m, ply); return v == null ? -Infinity : v;
    };
    const adopt = (m) => (m.adopt != null ? m.adopt : (m.games != null ? m.games : -Infinity));
    const rank = sortBy === "adopt" ? adopt : ev;
    // (버그 수정) 예전엔 이론 수(book)를 정렬 대상에서 아예 빼고 고정 순서로 뒀다 — 그래서 라이브
    // 분석 depth가 깊어지며 각 수의 평가치(m.live)가 계속 바뀌어도(화면엔 숫자만 갱신됨) 이론 수
    // 블록의 순서는 절대 움직이지 않아 "정렬되지 않고 멈춘 것처럼" 보였다. 이론 수도 똑같이 rank로
    // 정렬해, depth가 바뀔 때마다 이론 수 블록도 함께 순위를 다시 매기고(FadeIn layout이 그 이동을
    // 애니메이션으로 보여준다) — 이론 수 묶음이 비이론 수보다 항상 먼저 온다는 것만 유지한다.
    const books = t.filter((m) => m.book).sort((a, b) => rank(b) - rank(a));
    const nonbooks = t.filter((m) => !m.book).sort((a, b) => rank(b) - rank(a));
    tiledRef.current = [...books, ...nonbooks];
    return tiledRef.current;
  }, [moves, ply, board, key, contentVer, sortBy, liveOn, engine && engine.status, sacTick, stale]);
  // (표본, 사용자 요청 성능) 비이론 수 중 통계가 없는 수(엔진 보충, 보드에서 직접 둔 수 등)는 그 수를 둔 뒤
  // 위치의 Lichess 총 게임수로 채운다. 예전엔 목록 전체를 한 수씩 순서대로 가져와 수가 많을수록 맨 아래
  // 블록은 한참 뒤에야 채워졌다 — 이제 화면에 보이는 순서(위쪽 블록부터)대로 STAT_CONCURRENCY개씩 동시에
  // 가져오고, 한 수의 응답이 오는 즉시 그 블록만 바로 갱신한다(다른 수를 기다리지 않음). 같은 주소의 중복
  // 요청은 lichessFetchJson이 합치고, 화면에 필요한 수가 모두 끝난 뒤에야 다음 수 후보의 미리 가져오기를 한다.
  const STAT_CONCURRENCY = 6;
  const statInflightRef = useRef(0);
  const statPumpRef = useRef(() => { });
  const statPrefetchedRef = useRef("");
  const statOrder = tiled.filter((m) => m.games == null).map((m) => m.san).join("|");
  statPumpRef.current = () => {
    if (!liveOn || !statMountedRef.current || stale) return;
    const myKey = statKeyRef.current;
    // (v0.8.0 버그 수정) 포지션이 막 바뀐 직후엔 수 목록(moves)이 아직 이전 포지션의 것이라, 새 수순 뒤에 붙이면 둘 수 없는 수순을 물어봤다(호출 한도만 소모).
    //  지금 포지션에서 실제로 둘 수 있는 수만 조회한다.
    const legalHere = (san) => {   // sanSrc는 칸까지 갈 수 있는지만 보므로(자기 기물 칸도 통과) 실제 합법 도착 칸(legalDests)까지 확인한다
      try {
        const info = sanSrc(board, san, color); if (!info) return false; if (info.castle) return true;
        return legalDests(board, info.from[0], info.from[1], color, null).some(([r, c]) => r === info.to[0] && c === info.to[1]) || (info.piece === "P" && info.isCap && !board[info.to[0]][info.to[1]]);   // 앙파상은 그대로 둔다
      } catch { return false; }
    };
    const need = tiled.filter((m) => m.games == null && !statDoneRef.current.has(myKey + "|" + m.san) && legalHere(m.san));
    // (v0.8.0, 사용자 요청: 수 블록 통계를 빨리) 이 포지션의 전체 통계 목록이 빠짐없으면(posCompleteRef) 목록에 없는 수는 아무도 두지 않은 수 — 0판으로 바로 채운다.
    //  예전엔 엔진이 보탠 수마다 다음 포지션 통계를 따로 물어(포지션당 최대 9건) 서버 호출 한도(IP당 분당 90회)에 걸려 대기·재시도가 생겼다.
    if (need.length && posCompleteRef.current.key === myKey && posCompleteRef.current.complete) {
      const zero = new Set(need.map((m) => m.san));
      need.forEach((m) => statDoneRef.current.add(myKey + "|" + m.san));
      setMoves((prev) => prev.map((x) => zero.has(x.san) && x.games == null ? { ...x, games: 0, adopt: 0 } : x));
      return;
    }
    while (statInflightRef.current < STAT_CONCURRENCY && need.length) {
      const m = need.shift();
      statDoneRef.current.add(myKey + "|" + m.san);
      statInflightRef.current++;
      lichessForeground(fetchLichess([...sans, m.san], false)).then((child) => {
        const g = child && child.posTotal != null ? child.posTotal : null;
        if (g != null && statMountedRef.current && statKeyRef.current === myKey) {
          setMoves((prev) => prev.map((x) => x.san === m.san && x.games == null ? { ...x, games: g, adopt: posGames ? (100 * g / posGames) : x.adopt } : x));
        }
      }).catch(() => { }).finally(() => { statInflightRef.current--; statPumpRef.current(); });
    }
    // 화면에 필요한 통계가 모두 끝났으면, 다음에 눌릴 가능성이 높은 상위 4수의 다음 포지션을 미리 캐시에 채운다.
    if (!need.length && statInflightRef.current === 0 && statPrefetchedRef.current !== myKey && posGames != null) {
      statPrefetchedRef.current = myKey;
      // (v0.8.0) 많이 둔 4수 + 엔진이 높게 본 2수(보드에서 직접 두기 쉬운 수)의 다음 포지션 통계를 미리 받는다(호출 한도를 아끼려 지금 기준 하나만)
      const byGames = [...tiled].sort((a, b) => (b.games || 0) - (a.games || 0)).slice(0, 4);
      const byEval = tiled.filter((m) => m.live && !m.live.prov).sort((a, b) => moverEval(b, ply) - moverEval(a, ply)).slice(0, 2);
      [...new Set([...byGames, ...byEval].map((m) => m.san))].filter(legalHere).forEach((san) => { fetchLichess([...sans, san], isMaster).catch(() => { }); });
    }
  };
  useEffect(() => { statPumpRef.current(); }, [statOrder, key, liveOn, posGames, statsLoading, stale]);
  // (v0.6.1 버그 수정) 포지션 전체 표본(posGames)이 보충 조회보다 늦게 도착하면 이미 회수가 채워진 수의 채택률이
  // 영영 null로 남았다 — posGames가 정해지면 채택률이 비어 있는 수를 다시 계산한다. 끝내 전체 표본을 못 얻으면
  // (조회 실패) 수별 회수의 합을 대신 써서 "-"가 남지 않게 한다.
  useEffect(() => {
    if (!liveOn || statsLoading || stale) return;
    setMoves((prev) => {
      let total = posGames;
      if (total == null) {
        const sum = prev.reduce((a, m) => a + (m.games || 0), 0);
        if (!sum || prev.some((m) => m.games == null)) return prev;
        total = sum;
      }
      if (!prev.some((m) => m.games != null && m.adopt == null)) return prev;
      return prev.map((m) => (m.games != null && m.adopt == null ? { ...m, adopt: 100 * m.games / total } : m));
    });
    if (posGames == null) {
      const sum = moves.reduce((a, m) => a + (m.games || 0), 0);
      if (sum && !moves.some((m) => m.games == null)) setPosGames(sum);
    }
  }, [posGames, statsLoading, liveOn, moves, stale]);

  // (UX1) 보드 위 평가치 바는 항상 "현재 후보 수 중 최선의 수" 평가에서 유도한다(같은 계산에서
  // 파생되므로 평가치순 1위 수의 평가치와 구조적으로 항상 일치). 엔진의 포지션 직접 평가(posEval)는
  // 후보 수 평가가 하나도 없을 때(막 포지션에 진입한 순간)의 임시 표시값으로만 사용한다.
  // (v0.1.3 버그 수정) 평가치 바와 엔진 라인 1번째(최선의 수) 표기가 서로 다른 엔진 요청(후보 수
  // 목록의 개별 라이브 평가 vs MultiPV-3 전용 요청)에서 나와 미세하게 어긋나 보일 수 있었다 —
  // engineLines가 준비돼 있으면(대개 posEval과 거의 같은 시점에 함께 채워짐) 그 1번째 줄의 평가치를
  // 그대로 평가치 바에 써서 항상 같은 값이 되도록 한다. 아직 준비 전(포지션 진입 직후)에만 기존
  // fallback(후보 수 중 최선)·posEval(포지션 직접 평가) 순으로 대체한다.
  // (버그 수정) engineLines를 더 이상 포지션이 바뀔 때 곧장 비우지 않으므로(위 linesPending 참고),
  // linesPending 중에는 engineLines가 "이전" 포지션의 값일 수 있다 — 그 값을 이 포지션의 평가치 바에
  // 잘못 쓰지 않도록, 아직 이 포지션 결과가 아니면 지금 포지션 기준으로 실시간 갱신되는
  // posEval/fallbackEval을 대신 쓴다.
  const barEval = (!linesPending && engineLines.length) ? engineLines[0].ev : (fallbackEval != null ? fallbackEval : posEval);
  return { moves: tiled, movesStale: stale, posGames, statsLoading, engineNote, posEval: barEval, engineLines, linesPending, curDepth, node };
}
// (사용자 요청) 방금 옮긴 기물이 상대의 무엇을 공격하는지 보여주던 금색(idea) 화살표를 없애고, 그
// 기물이 상대에게 공격받는다는 빨간색(danger) 화살표만 남긴다 — 리뷰 기능과 같은 의미(위험 경고)만
// 남기고, 서로 다른 두 색 화살표가 뒤섞여 복잡해 보이던 것을 정리했다.
function brilliantArrows(sans, san) {
  const color = sans.length % 2 === 0 ? "w" : "b"; const enemy = color === "w" ? "b" : "w";
  const before = boardFromSans(sans); const info = sanSrc(before, san, color);
  if (!info || info.castle) return [];
  const after = boardFromSans([...sans, san]); const [tr, tc] = info.to; const out = [];
  if (after[tr][tc] && after[tr][tc].t === "P") return [];   // (v0.9.1, 사용자 지정) 폰은 희생한 기물이 아니므로 화살표를 그리지 않는다(common.jsx hangingPieceArrows와 같은 규칙)
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = after[r][c]; if (p && p.c === enemy && canMove(after, p.t, enemy, r, c, tr, tc, true)) out.push({ from: [r, c], to: [tr, tc], kind: "danger" }); }
  return out.slice(0, 6);
}
// (UI/UX) 집중분석을 별개의 전체 창으로 띄우지 않고, 기존에 쓰던 집중분석 UI를 그대로
// 체스보드 하단(왼쪽 칼럼)에 배치한다 — 오른쪽 칼럼은 집중분석 중에도 항상 수 블록 목록을 보여준다.
// 상태/부수효과(퍼즐 자동저장 등)는 하나의 훅(useFocusAnalysis)에 모아 중복 실행을 막는다.
function useFocusAnalysis(focus, { chesscom, engine, canEdit, canAdd, bumpContent, puzzles, contentVer }) {
  const active = !!focus;
  const sans = active ? focus.sans : [];
  const san = active ? focus.san : "";
  const ply = active ? focus.ply : 0;
  const sansKey = sans.join(" ");
  // (16차) focus.m은 집중분석에 "들어간 시점"에 찍힌 스냅샷이라, 그 상태에서 개발자가 이론 등록/키워드/이름을
  // 바꿔도 반영되지 않았다. book·name·kw만은 매 렌더마다(contentVer 변경 시) CONTENT에서 다시 계산해 덮어써
  // 지금 보고 있는 집중분석 화면에도 즉시 라이브로 반영되도록 한다.
  const m = useMemo(() => {
    if (!active) return {};
    const base = focus.m || {};
    const k = stripSuffix(san);
    const unb = isUnbooked(sansKey, san);
    const dev = addsFor(sansKey).find((a) => stripSuffix(a.san) === k);
    const forced = forceKindFor(sansKey, san);
    const book = !unb && (forced === "book" || (!!base.book && forced == null) || !!(dev && dev.theory));
    const name = nameOverride(sansKey, san) ?? (dev && dev.name) ?? base.name;
    return { ...base, book, name };
  }, [active, sansKey, san, focus && focus.m, contentVer]);
  const node = active ? snapNode(sans) : null;
  const title = active ? (m.name || (node && node.opening ? node.opening.name : null)) : null;
  const [liveKind, setLiveKind] = useState(null);
  useEffect(() => {
    let cancel = false; setLiveKind(null);
    if (!active) return;
    if (m.book || (m.kind && m.kind !== "good" && m.kind !== "pending")) return;   // 이론 수 또는 이미 품질 있음
    if (!engine || engine.status !== "ready") return;
    const col = sans.length % 2 === 0 ? "w" : "b";
    // (v0.2.4) '최선의 수'는 엔진 1순위 수와 일치할 때만 부여(가짜 최선 수 방지) — best는 안정된
    // 기준값이라 한 번만 구하고, after만 depth가 깊어질 때마다(onProgress) 다시 등급을 매겨 아이콘을
    // 계속 갱신한다(최대 5초 동안 여러 번 바뀔 수 있음 — depth 20·moveTime 5초 상한, 대부분의
    // 포지션은 그 전에 depth 20에서 먼저 끝나 체감 속도는 기존과 비슷하게 유지된다).
    const sacEvalRef = { current: null };
    const gradeFrom = (bestCp, secondCp, bestSan, after) => {
      const afterOpp = after.mate != null ? (after.mate > 0 ? 1e5 : -1e5) : after.cp;
      const matched = !!bestSan && stripSuffix(bestSan) === stripSuffix(san);
      const ourCp = -afterOpp; const loss = matched ? 0 : bestCp - ourCp;
      // 규칙은 gradeMoveKind 하나로(v0.5.9 BUG-037) — 승부가 기울었는지는 두기 전(bestCp) 기준.
      return gradeMoveKindConfirmed({
        loss, matched, bestCp, playedCp: ourCp, secondCp,
        priorSac: ownPriorMoveWasSacrifice(sans, col),
        singleRecapture: singleRecaptureCheck(sans, san, col), san,
      }, { fenRoot: null, prevSans: sans, san, color: col, evaluate: sacEvalRef.current }).then((k) => stickyBrilliant(null, sans, san, k));   // 탁월 후보는 엔진 확인(v0.5.9 BUG-038) · 탁월 고정(v0.7.8 BUG-177)
    };
    (async () => {
      // (버그 수정) best/after는 서로 다른 독립된 포지션이라 순서를 지킬 이유가 없는데도, 단일
      // 공용 엔진의 FIFO 큐에서 순차 처리돼(최대 5초+5초) "탁월한 수"가 한참 뒤에야 확정되면서
      // 그동안 "좋은 수"로 잘못 표시되고 그 확정을 기다리는 퍼즐 생성도 함께 지연됐다. 세션 내내
      // 재사용되는 공용 풀(getAnalysisPool)에서 워커 두 개를 받아 완전히 병렬로 평가한다(풀 부팅
      // 실패 시 기존처럼 단일 engine으로 폴백).
      const pool = await getAnalysisPool(engine.profile, engine.urls).catch(() => null);
      if (cancel) return;
      const wBest = (pool && pool[0]) || engine, wAfter = (pool && pool[1]) || engine;
      const bestPromise = callEvaluateMulti(wBest, sansToFen(sans), 20, 2, 5000, "focus-best");   // 2순위까지 — 유일한 수 판정(v0.5.9 BUG-037)
      const afterPromise = wAfter.evaluate(sansToFen([...sans, san]), 20, undefined, 5000, "focus-after");
      const [pvs, after] = await Promise.all([bestPromise, afterPromise]);
      const best = pvs && pvs[0];
      if (cancel || !best || !after) return;
      const cpOf = (x) => (x.mate != null ? (x.mate > 0 ? 1e5 : -1e5) : x.cp);
      const bestSan = best.uci ? uciToSan(boardFromSans(sans), best.uci, col) : null;
      sacEvalRef.current = (fen) => wAfter.evaluate(fen, 20, undefined, 5000, "focus-sac");
      const k = await gradeFrom(cpOf(best), pvs[1] ? cpOf(pvs[1]) : null, bestSan, after);
      if (!cancel) setLiveKind(k);
    })();
    return () => { cancel = true; };
  }, [active, sansKey, san, active && m.kind, active && m.book, engine && engine.status, engine && engine.profile]);
  const kind = active ? (liveKind || (m.kind && m.kind !== "good" ? m.kind : null) || (m.book ? "book" : "pending")) : null;
  const evTxt = active ? (m.live ? fmtEvalCp(m.live.cp, m.live.mate, m.live.plies) : (m.evalCp != null || m.mate != null ? fmtEvalCp(m.evalCp, m.mate) : null)) : null;
  // (v0.2.2 기능) 언더프로모션(=/=Q 아닌 승진)으로 "탁월한 수"가 매겨진 경우는 실제 기물 희생이 아니라
  // 규칙상 완화된 표기일 뿐이라, "내 기물이 공격받는다" 경고 화살표를 보여주지 않는다.
  const isUnderpromo = /=/.test(san) && !/=Q/.test(san);
  const extraArrows = active && kind === "brilliant" && !isUnderpromo ? brilliantArrows(sans, san) : [];
  const mkKey = active ? sansKey + "|" + san : "";
  // (v0.7.1) 해설 페이지 영상 블록의 검색 수순 — 이 수까지
  const focusVideoSans = useMemo(() => (active ? [...sans, san] : []), [active, sansKey, san]);
  const [devEdit, setDevEdit] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [addedTheory, setAddedTheory] = useState(false);
  // 집중분석 대상 수가 바뀌면(=예전엔 FocusMode가 다시 마운트되던 상황) 이전 수의 편집 UI 상태를 초기화한다.
  useEffect(() => { if (!active) return; setDevEdit(false); setNameDraft(""); setAddedTheory(false); }, [active, sansKey, san]);
  const isPunishable = active && ["mistake", "blunder"].includes(kind);
  const curated = isPunishable ? punishFor(sans, san) : null;
  const stats = active && chesscom && chesscom.status === "ready" ? chesscom.analyze([...sans, san], { excludeBullet: true }) : null;
  // (UI1) 개발자: 수 이름 변경 + 이론 수 지정·삭제 (v0.7.6: 키워드 수동 지정은 없앴다 — 자동 키워드 lib/moveKeywords.js)
  const editKey = sansKey;
  const openDevEdit = () => {
    let parentName = "";
    if (sans.length) { const pj = sans.slice(0, -1).join(" "); const last = sans[sans.length - 1]; const ov = nameOverride(pj, last); if (ov) parentName = ov; else { const nd = snapNode(sans.slice(0, -1)); const mm = nd && nd.moves.find((x) => stripSuffix(x.san) === stripSuffix(last)); parentName = (mm && mm.name) || ""; } }
    setNameDraft(nameOverride(editKey, san) ?? (m.name || parentName)); setDevEdit(true);
  };
  const saveMeta = async () => {
    const k = editKey + "|" + stripSuffix(san);
    const newName = nameDraft.trim();
    // (사용자 요청) 이름이 바뀌면 그 이름을 접두사로 쓰던 자손 수들의 오프닝 명칭도 함께 갱신한다.
    const oldName = nameOverride(editKey, san) ?? m.name ?? null;
    CONTENT.names[k] = newName;
    if (newName) cascadeRenameOpeningDescendants([...sans, san], oldName, newName);
    await bumpContent(); setDevEdit(false);
  };
  const toggleUnbook = async () => { const k = editKey + "|" + stripSuffix(san); if (CONTENT.unbook[k]) delete CONTENT.unbook[k]; else CONTENT.unbook[k] = true; await bumpContent(); };
  // (v0.4.4 개편, 사용자 요청) "집중 분석에서 퍼즐을 만들 때도 바로 퍼즐 카드로 들어가지 말고 퍼즐
  // 마법사 화면으로 이동해야 한다" — 예전엔 여기서 곧장 엔진으로 트리를 만들어 조용히 저장하고
  // (auto:true), 다 되면 "퍼즐 풀기" 버튼이 바로 PuzzleSolver를 열었다. 이제 이 훅은 더 이상 엔진을
  // 돌리거나 저장하지 않는다 — 대신 퍼즐 탭의 "퍼즐 만들기" 마법사가 그대로 받을 수 있는 PGN·목표
  // 수·테마만 계산해 둔다(wizardSeed). 실제 생성·중복 확인·저장은 전부 마법사(그 안에서 이미
  // "이미 존재하면 ~님이 이미 이 퍼즐을 만들었어요! + 퍼즐 풀기"로 처리하도록 고쳐 둔 바로 그 화면)가
  // 맡는다 — 두 경로(집중 분석에서 진입/퍼즐 탭에서 직접 만들기)가 완전히 같은 코드를 탄다.
  const wizardSeed = useMemo(() => {
    if (!active) return null;
    // (v0.8.3) 퍼즐 테마는 기물 희생하기·게임 끝내기 두 가지만 남았다. 집중 분석에서는 탁월한 수만
    // 기물 희생하기 퍼즐로 넘긴다 — 마법사의 2단계 후보 목록(analyzeGame의 moves[i] — ply===i,
    // san===fullSans[i])이 이 수(san) 자신을 인덱스 sans.length에서 후보로 찾아낼 수 있도록 san까지
    // 포함한 PGN을 넘긴다(직전 수는 마법사가 자동 응수로 떼어 낸다 — submitPuzzleCreate 참고).
    if (kind === "brilliant" && sans.length >= 1) {
      return { pgn: sansToPgnText([...sans, san], "w"), targetPly: sans.length, theme: "sacrifice" };
    }
    return null;
  }, [active, sansKey, san, kind]);
  const baseId = active ? sansKey + "|" + san : "";
  const expectedPuzzleId = active ? (kind === "brilliant" ? baseId : null) : null;
  // (참고용) 로컬에 이미 이 퍼즐이 있는지만 가볍게 확인 — 네트워크 호출 없이 버튼 문구를 미리
  // 조금 더 정확히 보여주는 용도일 뿐, 진짜 중복 판정(서버 포함)은 마법사가 다시 한다.
  const existingPuzzle = (expectedPuzzleId && puzzles) ? puzzles.find((p) => p.id === expectedPuzzleId) : null;
  // (UI1) 집중 분석 중인 수를 이론 수로 등록 — 스냅샷의 기존 이론 수와 구분 없이 동일하게 취급됨(기능3)
  const posKey = sansKey;
  const addAsTheory = async () => {
    if (!CONTENT.treeAdds[posKey]) CONTENT.treeAdds[posKey] = [];
    const existing = CONTENT.treeAdds[posKey].find((x) => x.san === san);
    if (existing) existing.theory = true; else CONTENT.treeAdds[posKey].push({ san, theory: true });
    await bumpContent();
    setAddedTheory(true);
  };
  const isTheory = active && (m.book || addedTheory);
  // 이 수가 실제로 두어진 마스터 대국(대국자/레이팅/결과) — 목록에서 클릭하면 그 대국의 마지막 포지션을 연다.
  const [masterGames, setMasterGames] = useState([]);
  const [masterStats, setMasterStats] = useState(null);   // (v0.6.6) Lichess 마스터 DB 전체 승·무·패 + 많이 둔 다음 수
  const [masterSample, setMasterSample] = useState(null);   // (v0.8.0) 대국이 많아 대표 대국만 보일 때 { shown, total }
  const [loadingMasterGames, setLoadingMasterGames] = useState(false);
  // (버그 수정) fetch가 실패해도(네트워크 오류 등) masterGames가 그냥 빈 배열([])로 남아, "결과가
  // 없다"는 메시지와 "요청이 실패했다"는 상황을 화면에서 구분할 수 없었다 — 별도 에러 상태를 둬서
  // 다르게 안내하고, 재시도 버튼으로 다시 불러올 수 있게 한다.
  const [masterGamesError, setMasterGamesError] = useState(false);
  const [masterRetry, setMasterRetry] = useState(0);
  useEffect(() => {
    setMasterGames([]); setMasterStats(null); setMasterSample(null); setLoadingMasterGames(false); setMasterGamesError(false);
    if (!active) return;
    let cancelled = false;
    setLoadingMasterGames(true);
    fetchAllMasterGames([...sans, san]).then((res) => { if (!cancelled) { setMasterGames(res.games); setMasterStats(res.stats); setMasterSample(res.sample ? { shown: res.games.length, total: res.total } : null); setLoadingMasterGames(false); } }).catch(() => { if (!cancelled) { setLoadingMasterGames(false); setMasterGamesError(true); } });
    return () => { cancelled = true; };
  }, [active, sansKey, san, masterRetry]);
  return {
    active, sans, san, m, ply, title, kind, evTxt, extraArrows, mkKey, focusVideoSans,
    editKey, devEdit, setDevEdit, nameDraft, setNameDraft,
    openDevEdit, saveMeta, toggleUnbook, isPunishable, curated, stats,
    expectedPuzzleId, existingPuzzle, wizardSeed, addAsTheory, isTheory, canEdit, canAdd, bumpContent, engine, chesscom,
    masterGames, masterStats, masterSample, loadingMasterGames, masterGamesError, onRetryMasterGames: () => setMasterRetry((n) => n + 1),
  };
}
// (20차 UI2) 최선 수(연두색+별) 바로가기 버튼 — 누르면 그 대국을 즉시 분석 모드로 연다.
// (v0.3.5 기능) title을 선택적으로 받는다 — 호출부마다 문맥에 맞는 문구를 쓸 수 있도록(기본값은
// 기존 문구 그대로 유지해 기존 호출부는 전부 무수정으로 동일하게 동작한다).
// (v0.2.3 기능) 개발자 전용 — 마스터 대국(Lichess 마스터 DB)에 없는 유명 대국을 직접 등록한다.
// PGN을 붙여넣으면 parsePgnSans로 즉시 검증(합법성까지는 확인하지 않고 SAN 형식만)하고, 결과는
// PGN의 결과 토큰 또는 마지막 수의 체크메이트 기호(#)로 자동 채우되 항상 수동으로 덮어쓸 수 있다.
function AddMasterGameModal({ onClose, onSaved }) {
  const [mode, setMode] = useState("single"); // "single" | "bulk" — (v0.2.3 기능) 외부에서 받은 여러 대국 묶음을 한 번에 가져오는 대량 가져오기 탭
  const [whiteName, setWhiteName] = useState("");
  const [whiteRating, setWhiteRating] = useState("");
  const [blackName, setBlackName] = useState("");
  const [blackRating, setBlackRating] = useState("");
  const [year, setYear] = useState("");
  const [pgn, setPgn] = useState("");
  const [result, setResult] = useState("");
  const [resultTouched, setResultTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const parsed = useMemo(() => { try { return parsePgnSans(pgn); } catch { return []; } }, [pgn]);
  useEffect(() => {
    if (resultTouched) return;
    const auto = autoResultFromPgn(pgn, parsed);
    if (auto) setResult(auto);
  }, [pgn, parsed, resultTouched]);
  const canSave = whiteName.trim() && blackName.trim() && parsed.length >= 1 && result && !saving;
  const save = async () => {
    if (!canSave) return;
    setSaving(true); setErr("");
    try {
      await addDevMasterGame({
        whiteName: whiteName.trim(), whiteRating: whiteRating ? parseInt(whiteRating, 10) : null,
        blackName: blackName.trim(), blackRating: blackRating ? parseInt(blackRating, 10) : null,
        year: year ? parseInt(year, 10) : null, pgn: pgn.trim(), sans: parsed, result,
      });
      onSaved && onSaved();
      onClose();
    } catch (e) { setErr(t("저장 실패. 다시 시도")); } finally { setSaving(false); }
  };
  // (v0.2.3 기능) 대량 가져오기 — 여러 대국이 이어 붙은 PGN 텍스트(외부 대국 데이터베이스의 선수/
  // 오프닝별 zip을 풀면 나오는 .pgn 파일 등)를 파일로 올리거나 그대로 붙여넣으면, 대국 단위로 쪼개 각각의 White/
  // Black/Elo/Date/Result 헤더를 자동으로 채우고 한 번에 저장한다.
  const [bulkText, setBulkText] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkDone, setBulkDone] = useState(null); // { saved, skipped } | null
  const [bulkErr, setBulkErr] = useState("");
  const bulkGames = useMemo(() => splitPgnGames(bulkText).map(parsePgnGameForImport), [bulkText]);
  const bulkOk = bulkGames.filter((g) => g.ok);
  const bulkSkipped = bulkGames.length - bulkOk.length;
  const onPickFile = async (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try { setBulkText(await f.text()); } catch { setBulkErr(t("파일 읽기 실패")); }
    e.target.value = "";
  };
  const saveBulk = async () => {
    if (!bulkOk.length || bulkSaving) return;
    setBulkSaving(true); setBulkErr(""); setBulkDone(null);
    try {
      await addDevMasterGamesBulk(bulkOk);
      setBulkDone({ saved: bulkOk.length, skipped: bulkSkipped });
      onSaved && onSaved();
    } catch (e) { setBulkErr(t("저장 실패. 다시 시도")); } finally { setBulkSaving(false); }
  };
  const inputStyle = { width: "100%", padding: "7px 9px", borderRadius: 8, border: "1px solid #DCCBA8", background: T.paper, color: T.ink, fontSize: 12.5, boxSizing: "border-box" };
  const labelStyle = { fontSize: 11.5, fontWeight: 800, color: T.brass, marginBottom: 3, display: "block" };
  return (
    <div className="oc-modal-bg" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(6,3,1,.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 420, maxHeight: "85vh", overflowY: "auto", background: "linear-gradient(180deg,#F6EEDD,#E6D6B6)", borderRadius: 14, border: "1px solid " + T.brass, padding: 16 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
          <span style={{ fontSize: 13.5, fontWeight: 900, color: T.ink }}>{t("마스터 대국 추가")}</span>
          <button onClick={onClose} className="press" style={{ width: 28, height: 28, borderRadius: 8, border: "1px solid " + T.brass, background: "transparent", color: T.brass, cursor: "pointer" }}><X size={15} /></button>
        </div>
        <div className="inline-flex" style={{ borderRadius: 8, background: "rgba(0,0,0,.06)", padding: 2, gap: 2, marginBottom: 12 }}>
          {[["single", t("직접 입력")], ["bulk", t("대량 가져오기")]].map(([k, label]) => (
            <button key={k} onClick={() => setMode(k)} className="press" style={{ fontSize: 11, fontWeight: 800, padding: "5px 10px", borderRadius: 6, border: "none", cursor: "pointer", background: mode === k ? T.brass : "transparent", color: mode === k ? "#241509" : T.inkSoft }}>{label}</button>
          ))}
        </div>
        {mode === "single" ? (<>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 80px", gap: 8, marginBottom: 8 }}>
          <div><label style={labelStyle}>{t("백(GM 이름)")}</label><input value={whiteName} onChange={(e) => setWhiteName(e.target.value)} style={inputStyle} placeholder={t("예: Garry Kasparov")} /></div>
          <div><label style={labelStyle}>{t("레이팅")}</label><input value={whiteRating} onChange={(e) => setWhiteRating(e.target.value.replace(/\D/g, ""))} style={inputStyle} placeholder="2800" /></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 80px", gap: 8, marginBottom: 8 }}>
          <div><label style={labelStyle}>{t("흑(GM 이름)")}</label><input value={blackName} onChange={(e) => setBlackName(e.target.value)} style={inputStyle} placeholder={t("예: Anatoly Karpov")} /></div>
          <div><label style={labelStyle}>{t("레이팅")}</label><input value={blackRating} onChange={(e) => setBlackRating(e.target.value.replace(/\D/g, ""))} style={inputStyle} placeholder="2700" /></div>
        </div>
        <div style={{ marginBottom: 8 }}><label style={labelStyle}>{t("대국 연도")}</label><input value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} style={inputStyle} placeholder="1985" /></div>
        <div style={{ marginBottom: 8 }}>
          <label style={labelStyle}>{t("PGN 기보")}</label>
          <textarea value={pgn} onChange={(e) => setPgn(e.target.value)} rows={5} style={{ ...inputStyle, fontFamily: SITE_FONT, resize: "vertical" }} placeholder="1.e4 e5 2.Nf3 Nc6 3.Bb5 ..." />
          <div style={{ fontSize: 11.5, color: T.inkSoft, marginTop: 3 }}>{parsed.length > 0 ? t("{0}수 인식됨", (parsed.length)) : t("인식된 수 없음")}</div>
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}>{tx("대국 결과{0}", !resultTouched && result && <span style={{ color: T.inkSoft, fontWeight: 600 }}>{" "}{t("(자동 입력됨)")}</span>)}</label>
          <div className="flex" style={{ gap: 6 }}>
            {[["1-0", t("백 승")], ["0-1", t("흑 승")], ["1/2-1/2", t("무승부")]].map(([k, label]) => (
              <button key={k} onClick={() => { setResult(k); setResultTouched(true); }} className="press" style={{ flex: 1, fontSize: 11.5, fontWeight: 800, padding: "7px 4px", borderRadius: 8, border: "1px solid " + T.brass, cursor: "pointer", background: result === k ? T.brass : "transparent", color: result === k ? "#241509" : T.brass }}>{label}</button>
            ))}
          </div>
        </div>
        {err && <p style={{ fontSize: 11.5, color: T.blunder, marginBottom: 8 }}>{err}</p>}
        <button onClick={save} disabled={!canSave} className="press" style={{ width: "100%", padding: "9px 0", borderRadius: 9, border: "none", background: canSave ? "linear-gradient(180deg," + T.brass + ",#A8842F)" : "#C9BDA0", color: "#241509", fontWeight: 900, fontSize: 12.5, cursor: canSave ? "pointer" : "default" }}>{saving ? t("저장 중…") : t("저장")}</button>
        </>) : (<>
        <div style={{ fontSize: 11.5, color: T.inkSoft, marginBottom: 8, lineHeight: 1.5 }}>{t("여러 대국이 담긴 .pgn 파일을 올리거나 붙여넣기. 헤더(White/Black/Elo/Date/Result)는 자동 입력")}</div>
        <div style={{ marginBottom: 8 }}>
          <label style={labelStyle}>{t(".pgn 파일 선택")}</label>
          <input type="file" accept=".pgn,.txt,text/plain" onChange={onPickFile} style={{ fontSize: 11.5, color: T.ink }} />
        </div>
        <div style={{ marginBottom: 8 }}>
          <label style={labelStyle}>{t("PGN 텍스트 붙여넣기")}</label>
          <textarea value={bulkText} onChange={(e) => { setBulkText(e.target.value); setBulkDone(null); }} rows={6} style={{ ...inputStyle, fontFamily: SITE_FONT, resize: "vertical" }} placeholder={'[Event "..."]\n[White "Kasparov, Garry"]\n[Black "Karpov, Anatoly"]\n...\n\n1.e4 e5 2.Nf3 ...'} />
        </div>
        {bulkGames.length > 0 && (
          <div style={{ fontSize: 11.5, color: T.inkSoft, marginBottom: 10 }}>
            {tx("{0}개 대국 인식, {1}", bulkGames.length, <b style={{ color: T.best }}>{tx("{0}개 가져오기 가능", bulkOk.length)}</b>)}
            {bulkSkipped > 0 && <span style={{ color: T.blunder }}>, {tx("{0}개는 대국자, 수순, 결과 확인 불가로 제외", bulkSkipped)}</span>}
          </div>
        )}
        {bulkErr && <p style={{ fontSize: 11.5, color: T.blunder, marginBottom: 8 }}>{bulkErr}</p>}
        {bulkDone && <p style={{ fontSize: 11.5, color: T.best, marginBottom: 8, fontWeight: 800 }}>{tx("{0}개 대국 저장 완료{1}", bulkDone.saved, bulkDone.skipped > 0 ? t(" ({0}개 건너뜀)", bulkDone.skipped) : "")}.</p>}
        <button onClick={saveBulk} disabled={!bulkOk.length || bulkSaving} className="press" style={{ width: "100%", padding: "9px 0", borderRadius: 9, border: "none", background: bulkOk.length && !bulkSaving ? "linear-gradient(180deg," + T.brass + ",#A8842F)" : "#C9BDA0", color: "#241509", fontWeight: 900, fontSize: 12.5, cursor: bulkOk.length && !bulkSaving ? "pointer" : "default" }}>{bulkSaving ? t("가져오는 중…") : bulkOk.length ? t("{0}개 일괄 저장", (bulkOk.length)) : t("가져올 대국 없음")}</button>
        </>)}
      </div>
    </div>
  );
}
// (v0.6.6, 사용자 요청) 집중 분석 하단 4페이지(유저 통계·마스터 통계·해설·탐색) — 좌우 스크롤(스냅)로 넘기거나 위의 버튼으로 이동한다.
//  · 버튼은 화면 위쪽에 붙는(sticky) 줄이다. 누르면 그 페이지로 좌우 스크롤 애니메이션이 재생되고, 동시에 집중 분석 화면을 부드럽게 스크롤해 버튼 줄이 맨 위에 오고 그 페이지 정보가 바로 아래 화면을 채운다.
//    이미 그 위치(맨 위에 붙은 상태)면 세로 이동은 없고 좌우 스크롤 애니메이션만 재생된다.
//  · 페이지 높이가 제각각이라 지금 보이는 페이지의 높이로만 감싸는 칸 높이를 맞춘다(ResizeObserver) — 짧은 페이지 아래에 빈 공간이 남지 않게.
// (v0.6.8, 사용자 요청) 데스크톱 넓은 화면(1000px 이상 + 마우스)에서는 집중 분석을 2단으로 나눈다: 왼쪽 = 보드·헤더, 오른쪽 = 버튼 4개와 그 아래 내용.
const FOCUS_WIDE_MIN = 1000;
const isFocusWide = () => typeof window !== "undefined" && window.innerWidth >= FOCUS_WIDE_MIN && !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
function useFocusWide() {
  const [wide, setWide] = useState(isFocusWide);
  useEffect(() => { const on = () => setWide(isFocusWide()); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  return wide;
}
function FocusPages({ labels, pages, wide }) {
  const [idx, setIdx] = useState(0);
  const [heights, setHeights] = useState([]);
  const sectionRef = useRef(null), trackRef = useRef(null), pageRefs = useRef([]), rafRef = useRef(null);
  const [anchorTop, setAnchorTop] = useState(12);   // 탐색 페이지 첫 수 블록의 위쪽 높이 — 다른 페이지의 첫 블록도 같은 높이에서 시작한다
  const n = pages.length;
  // 페이지가 짧아도 버튼 줄이 항상 화면 맨 위까지 올라올 수 있게 칸 높이를 화면 높이만큼은 확보한다.
  const minPageH = wide ? 0 : (typeof window !== "undefined" ? window.innerHeight : 800) - 64;
  useLayoutEffect(() => {
    const measure = () => {
      setHeights(pageRefs.current.map((el) => (el ? el.offsetHeight : 0)));
      const p0 = pageRefs.current[0], an = p0 && p0.querySelector("[data-fp-anchor]");
      if (p0 && an) { const top = Math.round(an.getBoundingClientRect().top - p0.getBoundingClientRect().top); setAnchorTop((prev) => (prev === top ? prev : top)); }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    pageRefs.current.forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [pages, n]);
  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);
  const scrollParentOf = (el) => { for (let q = el && el.parentElement; q; q = q.parentElement) { const o = getComputedStyle(q).overflowY; if (o === "auto" || o === "scroll") return q; } return null; };
  // (v0.7.4 버그 수정) 버튼으로 다른 페이지(예: 마스터 통계 → 해설)로 넘길 때 중간에 멈추던 문제 — 부드러운 이동 도중 ① 스냅(mandatory)이 다시 가까운 지점으로 끌어당기고
  // ② onScroll이 지나가는 페이지로 idx를 계속 바꿔 칸 높이(transition)가 흔들리며 재스냅을 불렀다. 프로그램으로 이동하는 동안은 스냅을 끄고 idx 갱신을 막은 뒤,
  // 끝나면(또는 안전 시간 뒤) 스냅을 되돌리고 정확한 위치로 한 번 맞춘다.
  const progRef = useRef(0);
  const goTo = (i) => {
    setIdx(i);
    const tr = trackRef.current; if (!tr) return;
    const token = ++progRef.current;
    tr.style.scrollSnapType = "none";
    tr.scrollTo({ left: i * tr.clientWidth, behavior: "smooth" });
    const finish = () => {
      if (progRef.current !== token) return;
      progRef.current = 0;
      const t2 = trackRef.current; if (!t2) return;
      t2.scrollTo({ left: i * t2.clientWidth, behavior: "auto" });
      t2.style.scrollSnapType = "x mandatory";
    };
    if ("onscrollend" in window) tr.addEventListener("scrollend", finish, { once: true });
    setTimeout(finish, 900);
    const sec = sectionRef.current, sc = wide ? null : scrollParentOf(sec);   // 2단에서는 버튼 줄이 이미 위에 있어 세로 이동 없음
    if (sc && sec) { const top = sc.scrollTop + (sec.getBoundingClientRect().top - sc.getBoundingClientRect().top); if (Math.abs(top - sc.scrollTop) > 1) sc.scrollTo({ top, behavior: "smooth" }); }
  };
  // 손가락·휠로 좌우 스크롤이 멈추면 가장 가까운 페이지를 현재 페이지로 맞춘다.
  const onScroll = () => {
    if (progRef.current) return;   // 버튼으로 이동하는 중에는 지나가는 페이지로 idx를 바꾸지 않는다
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => { const tr = trackRef.current; if (tr && tr.clientWidth) setIdx(Math.max(0, Math.min(n - 1, Math.round(tr.scrollLeft / tr.clientWidth)))); });
  };
  return (
    <div ref={sectionRef} style={wide ? { height: "100%", display: "flex", flexDirection: "column", minHeight: 0 } : { marginTop: 12 }}>
      {/* (v0.6.8) 2단에서는 이 열 안쪽만 스크롤되므로 버튼 줄은 고정 배경 없이 위에 둔다(배경 사각형이 화면 배경과 어긋나 보이던 문제). */}
      <div style={wide ? { flexShrink: 0, display: "flex", gap: 6, padding: "0 0 10px" } : { position: "sticky", top: 0, zIndex: 5, display: "flex", gap: 6, padding: "8px 0", background: "linear-gradient(180deg,#1C1108 70%,rgba(28,17,8,0))" }}>
        {labels.map((lab, i) => (
          <button key={i} onClick={() => goTo(i)} aria-pressed={idx === i} className="press" style={{ flex: 1, minWidth: 0, padding: "9px 4px", borderRadius: 10, border: "1px solid " + (idx === i ? T.brass : "#5A4630"), background: idx === i ? "linear-gradient(180deg," + T.brass + ",#A8842F)" : "rgba(0,0,0,.3)", color: idx === i ? "#241509" : T.ivory, fontSize: 12, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", transition: "background .2s ease, color .2s ease" }}>{lab}</button>
        ))}
      </div>
      <CustomScroll enabled={wide} style={wide ? { flex: 1, minHeight: 0 } : undefined} contentStyle={wide ? { paddingBottom: 24, paddingRight: 12 } : undefined}>
      <div ref={trackRef} onScroll={onScroll} style={{ display: "flex", alignItems: "flex-start", overflowX: "auto", overflowY: "hidden", scrollSnapType: "x mandatory", scrollbarWidth: "none", WebkitOverflowScrolling: "touch", overscrollBehaviorX: "contain", height: heights[idx] != null && heights[idx] > 0 ? Math.max(heights[idx], minPageH) : "auto", transition: "height .25s ease" }}>
        {pages.map((p, i) => <div key={i} data-fp-page="" ref={(el) => { pageRefs.current[i] = el; }} style={{ flex: "0 0 100%", minWidth: 0, scrollSnapAlign: "start", boxSizing: "border-box", paddingTop: i === 0 ? 12 : anchorTop }}>{p}</div>)}
      </div>
      </CustomScroll>
    </div>
  );
}
// 체스보드 하단(왼쪽 칼럼)에 기존에 쓰던 집중분석 UI를 그대로 배치한다. 미니보드 하단부(chess.com
// 통계+마스터 대국, 다음 수 블록)는 FocusBoxPager로 2페이지에 나눠 담는다 — 다음 수 블록은
// nextMovesPanel prop으로 LearnTab에서 미리 만들어 전달받는다(AnalysisTab 쪽 상태·로직을 그대로 재사용).
// (v0.2.9 기능) 사용자 요청 — "수 설명" 작성 권한을 개발자 전용에서 로그인한 모든 사용자로 열되,
// 글자 수를 카드 하나에 다 들어갈 만큼 제한하고, 여러 개면 스크롤·자동 넘김이 되는 캐러셀로 보여주고,
// 개발자 권한은 편집·삭제로 남겨 둔다. 예전의 단일 dev 전용 "해설 편집"(CONTENT.explains, app_content
// 테이블 — is_content_editor로 서버가 잠가둔 공유 콘텐츠 블롭)을 그대로 열 수는 없었다 — 단일 값이라
// "여러 개"를 표현할 수 없고, 무엇보다 그 테이블 자체가 RLS로 콘텐츠 에디터만 쓸 수 있게 고정돼 있어
// UI만 바꿔서는 일반 유저의 등록이 서버에서 그대로 거부된다. 대신 새 테이블 move_notes(수마다 여러 행,
// 1인 1수당 1개, RLS: 누구나 읽기·로그인 유저 본인 것만 쓰기·개발자만 수정·삭제)를 새로 만들어 이
// 기능 전용으로 완전히 분리했다 — supabase-setup.sql 15번 섹션 참고.
const MOVE_NOTE_MAX_LEN = 150;
// (v0.4.0 기능) 사용자 요청 — 수 설명 본문에서 실제로 그 위치에서 둘 수 있는 SAN을 언급하면 자동으로
// 집중분석으로 바로 이동하는 링크가 되게 한다. 문장에서 SAN처럼 생긴 토큰만 우선 정규식으로 후보로
// 뽑고("모양"만 걸러내는 용도), 진짜로 그 위치에서 합법인지는 반드시 sanSrc(기존 수 적용 로직,
// applySan/boardFromSans가 이미 쓰는 것과 같은 함수)로 재검증한다 — 그냥 SAN처럼 보이기만 하는
// 우연의 일치 단어를 링크로 만들지 않기 위해서다.
// (버그 수정, 사용자 요청) 앞에 수 번호(예: "12.", "12...")가 없으면 그냥 문장 속 우연히 SAN처럼
// 생긴 낱말(예: "e5"가 좌표가 아니라 그냥 지명·약어인 경우)까지 링크로 잡히는 오탐이 있었다 — 뒤에서
// 볼(lookbehind) 수 번호 접두사가 바로 앞에 있을 때만 후보로 인정한다(대괄호 구문도 동일하게
// renderMoveNoteBody에서 별도로 요구한다).
const SAN_TOKEN_RE = /(?<=\d+\.(?:\.\.)?\s*)(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8])(?:=[QRBN])?[+#]?\b/g;
// moveKey는 "그 수 이전까지의 수순(공백 join) + '|' + 그 수 자체"로 만들어진다(mkKey 정의부 참고).
// 이 함수는 반대로 moveKey에서 "이 설명이 달린 바로 그 위치"까지의 전체 수순(sans 배열, 그 수까지
// 포함)을 복원한다 — 이후 이 위치를 기준으로 다음 수 합법성을 검사하고, 링크 클릭 시 enterFocusAt에
// 넘겨줄 sans로 쓴다.
function ownSansFromMoveKey(moveKey) {
  if (!moveKey) return [];
  const bar = moveKey.lastIndexOf("|");
  if (bar === -1) return [];
  const priorPart = moveKey.slice(0, bar);
  const san = moveKey.slice(bar + 1);
  const prior = priorPart ? priorPart.split(" ") : [];
  return san ? [...prior, san] : prior;
}
// baseSans 위치에서 seq(SAN 배열)를 순서대로 재생해본다 — 하나라도 그 시점 보드에서 합법이 아니면
// 즉시 null(실패)을 돌려주고, 전부 성공하면 재생이 끝난 보드를 돌려준다(호출부는 성공 여부만 보면
// 충분해 보드 자체는 안 쓰지만, 판정 로직을 sanSrc/applySan에 그대로 위임하기 위해 실제로 둬 본다).
function tryReplaySanSequence(baseSans, seq) {
  if (!seq || !seq.length) return null;
  let board = boardFromSans(baseSans);
  let color = baseSans.length % 2 === 0 ? "w" : "b";
  for (const san of seq) {
    const info = sanSrc(board, san, color);
    if (!info) return null;
    board = applySan(board, san, color);
    color = color === "w" ? "b" : "w";
  }
  return board;
}
// 수 설명 본문을 렌더링용 노드 배열로 바꾼다 — [[e5 Nf3 Nc6 Bb5]] 같은 이중 대괄호 구간은 그 안의
// SAN 수순 전체를 baseSans 위치부터 재생해보고, 전부 합법이면 링크(대괄호는 표시에서 제거)로,
// 하나라도 불합법이면 그냥 대괄호만 벗긴 일반 텍스트로 보여준다. 대괄호 밖 일반 문장에서는 SAN처럼
// 생긴 낱말 하나하나가 "바로 다음 수"로 합법일 때만(길이 1 재생) 같은 방식으로 링크가 된다 — 대괄호
// 구문은 이 length-1 케이스를 여러 수로 확장한 것뿐이라 같은 tryReplaySanSequence를 재사용한다.
function renderMoveNoteBody(body, baseSans, onJump) {
  const text = body || "";
  if (!onJump || !baseSans) return text;
  const linkStyle = { color: T.brass, fontWeight: 800, textDecoration: "underline", textDecorationStyle: "dotted", cursor: "pointer" };
  const renderPlain = (str, keyPrefix) => {
    const out = [];
    let last = 0, i = 0, mm;
    SAN_TOKEN_RE.lastIndex = 0;
    while ((mm = SAN_TOKEN_RE.exec(str))) {
      const token = mm[0];
      if (tryReplaySanSequence(baseSans, [token])) {
        if (mm.index > last) out.push(str.slice(last, mm.index));
        out.push(<a key={keyPrefix + "-t" + (i++)} onClick={() => onJump(baseSans, token)} style={linkStyle}>{token}</a>);
        last = SAN_TOKEN_RE.lastIndex;
      }
    }
    if (last < str.length) out.push(str.slice(last));
    return out;
  };
  const parts = [];
  const bracketRe = /\[\[([^[\]]+)\]\]/g;
  // (사용자 요청) 대괄호 구문도 첫 수 앞에 수 번호(예: "12." · "12...")가 있어야만 인식한다 — 없으면
  // 그냥 대괄호만 벗긴 일반 텍스트로 보여준다(기존 동작과 동일한 폴백).
  const bracketNumRe = /^(\d+\.(?:\.\.)?)\s*(.*)$/;
  let last = 0, bm, k = 0;
  while ((bm = bracketRe.exec(text))) {
    if (bm.index > last) parts.push(...renderPlain(text.slice(last, bm.index), "p" + k));
    const seqStr = bm[1].trim();
    const numMatch = bracketNumRe.exec(seqStr);
    const seq = numMatch ? numMatch[2].split(/\s+/).filter(Boolean) : [];
    const board = numMatch ? tryReplaySanSequence(baseSans, seq) : null;
    if (board) {
      const prefixedSans = [...baseSans, ...seq.slice(0, -1)];
      const lastSan = seq[seq.length - 1];
      parts.push(<a key={"b" + k} onClick={() => onJump(prefixedSans, lastSan)} style={linkStyle}>{seqStr}</a>);
    } else {
      parts.push(seqStr);
    }
    last = bracketRe.lastIndex; k++;
  }
  if (last < text.length) parts.push(...renderPlain(text.slice(last), "p" + k));
  return parts;
}
// (사용자 요청) 150자 제한을 셀 때, [[...]] 대괄호 안(인식용 수순)은 실제 설명 내용이 아니라 링크
// 대상을 지정하는 구문일 뿐이므로 글자 수에 포함하지 않는다.
function moveNoteEffectiveLen(text) {
  return (text || "").replace(/\[\[[^[\]]*\]\]/g, "").length;
}
// (사용자 요청) 수 설명에 유튜브 댓글처럼 좋아요/싫어요를 달 수 있게 — move_note_vote RPC 하나가
// 토글(같은 값을 다시 누르면 취소, 다른 값이면 전환)까지 서버에서 처리하고, 그 결과(내 새 투표 상태·
// 갱신된 좋아요/싫어요 수)를 그 자리에서 돌려준다.
async function moveNoteVote(noteId, value) {
  try { const rows = await sbRpc("move_note_vote", { p_note_id: noteId, p_value: value }); return (Array.isArray(rows) ? rows[0] : rows) || null; }
  catch { return null; }
}
// 정렬 옵션 — MoveExplainBlock의 noteSort 값과 PostgREST order 절 매핑을 한곳에 묶어 둔다.
const MOVE_NOTE_SORTS = {
  popular: { label: t("인기순"), order: "score.desc,created_at.asc" },
  date: { label: t("날짜순"), order: "created_at.asc" },
  recent: { label: t("최신순"), order: "created_at.desc" },
};
// (v0.7.9, 사용자 요청) 댓글 블록을 유튜브 댓글창과 같은 레이아웃·UI로 — 아바타 | @아이디 · 시간 / 본문 / 좋아요(숫자)·싫어요(숫자 없음) 행, 오른쪽 ⋮ 메뉴(수정·삭제).
// 작성란은 내 아바타 + 밑줄 입력칸이고, 누르면 취소·댓글 버튼이 펼쳐진다. 머리에는 "댓글 N개"와 정렬 메뉴. 데이터(move_notes·move_note_vote)는 그대로다.
const NOTE_AVATAR_BG = ["#8A6322", "#3F6B4E", "#2E6FB0", "#7A4E8C", "#A8452F", "#4F5B66"];
function NoteAvatar({ photo, name, size = 36 }) {
  const [bad, setBad] = useState(false);
  const nm = (name || "?").replace(/^@/, "");
  let h = 0; for (const ch of nm) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0, overflow: "hidden", display: "inline-flex", alignItems: "center", justifyContent: "center", background: NOTE_AVATAR_BG[h % NOTE_AVATAR_BG.length], color: "#fff", fontWeight: 700, fontSize: Math.round(size * 0.42) }}>
      {photo && !bad ? <img src={photo} alt="" onError={() => setBad(true)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : nm.charAt(0).toUpperCase()}
    </span>
  );
}
// 바깥을 누르면 닫히는 작은 메뉴(정렬·⋮). items: [{ key, label, onPick, danger }]
function NoteMenu({ open, onClose, items, align = "right", top = 34 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("pointerdown", off, true); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off, true); document.removeEventListener("keydown", esc); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={ref} role="menu" style={{ position: "absolute", top, [align]: 0, zIndex: 30, minWidth: 128, padding: "6px 0", borderRadius: 12, background: "#FFFDF6", border: "1px solid #DCCBA8", boxShadow: "0 8px 24px rgba(36,21,9,.18)" }}>
      {items.map((it) => (
        <button key={it.key} role="menuitem" onClick={() => { onClose(); it.onPick(); }} className="press" style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "8px 14px", border: "none", background: it.active ? "rgba(184,138,58,.14)" : "transparent", color: it.danger ? T.blunder : T.ink, fontSize: 12.5, fontWeight: it.active ? 800 : 600, cursor: "pointer", textAlign: "left", whiteSpace: "nowrap" }}>
          {it.icon}{it.label}
        </button>
      ))}
    </div>
  );
}
const ytIconBtn = (active) => ({ width: 32, height: 32, borderRadius: "50%", border: "none", background: "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: active ? T.ink : T.inkSoft, padding: 0, flexShrink: 0 });
const ytPill = (primary, enabled) => ({ padding: "7px 14px", borderRadius: 999, border: "none", fontSize: 12.5, fontWeight: 700, cursor: enabled ? "pointer" : "default",
  background: primary ? (enabled ? T.ebony2 || "#241509" : "rgba(36,21,9,.08)") : "transparent", color: primary ? (enabled ? T.brassHi : T.inkSoft) : T.ink });
// 유튜브식 밑줄 입력칸 — 내용에 맞춰 높이가 늘어난다.
function NoteInput({ value, onChange, placeholder, autoFocus, onFocus }) {
  const ref = useRef(null);
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = "0px"; el.style.height = Math.min(160, el.scrollHeight) + "px"; } }, [value]);
  return (
    <textarea ref={ref} value={value} onChange={onChange} onFocus={onFocus} autoFocus={autoFocus} rows={1} placeholder={placeholder} className="oc-yt-input"
      style={{ width: "100%", boxSizing: "border-box", resize: "none", overflow: "hidden", border: "none", borderBottom: "1px solid #C9B58C", background: "transparent", color: T.ink, fontSize: 13, lineHeight: 1.5, padding: "4px 0 5px", outline: "none", fontFamily: "inherit" }} />
  );
}
const YT_CSS = ".oc-yt-input:focus{border-bottom:2px solid #241509 !important;padding-bottom:4px !important}.oc-yt-ib:hover{background:rgba(36,21,9,.08) !important}.oc-yt-ghost:hover{background:rgba(36,21,9,.08) !important}";
function MoveNoteCard({ n, photo, canModerate, uid, onSaved, onDeleted, ownSans, onJump, onVote }) {
  // (사용자 요청) 자기 글은 본인이, 개발자/공동개발자는 모든 글을 고치고 지울 수 있다(RLS도 같은 규칙, supabase-setup.sql 15번 섹션).
  const canEditThis = canModerate || (!!uid && n.uid === uid);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(n.body);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const save = async () => {
    const t_ = draft.trim();
    if (!t_ || moveNoteEffectiveLen(t_) > MOVE_NOTE_MAX_LEN || containsBannedWord(t_)) return;
    setBusy(true);
    try { await sbPatch("move_notes", "id=eq." + n.id, { body: t_ }); onSaved(n.id, t_); setEditing(false); } catch { } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await sbDelete("move_notes", "id=eq." + n.id); onDeleted(n.id); } catch { setBusy(false); }
  };
  const name = n.author_username || t("익명");
  return (
    <div style={{ display: "flex", gap: 12, padding: "10px 0", alignItems: "flex-start" }}>
      <NoteAvatar photo={photo} name={name} />
      <div style={{ minWidth: 0, flex: 1 }}>
        {editing ? (
          <div>
            <NoteInput value={draft} autoFocus onChange={(e) => { const v = e.target.value; if (moveNoteEffectiveLen(v) <= MOVE_NOTE_MAX_LEN) setDraft(v); }} />
            <div className="flex items-center justify-between" style={{ marginTop: 6, gap: 8 }}>
              <span style={{ fontSize: 11, color: T.inkSoft }}>{moveNoteEffectiveLen(draft)}/{MOVE_NOTE_MAX_LEN}</span>
              <div className="flex" style={{ gap: 6 }}>
                <button disabled={busy} onClick={() => { setEditing(false); setDraft(n.body); }} className="press oc-yt-ghost" style={ytPill(false, true)}>{t("취소")}</button>
                <button disabled={busy || !draft.trim()} onClick={save} className="press" style={ytPill(true, !busy && !!draft.trim())}>{t("저장")}</button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6, minWidth: 0 }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: T.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{name}</span>
              <span style={{ fontSize: 11.5, color: T.inkSoft, flexShrink: 0 }}>{relTime(n.created_at)}</span>
            </div>
            <UgcText text={n.body} kind="note" authorUid={n.uid} mine={!!uid && n.uid === uid} render={(shown) => <p style={{ fontSize: 13.5, color: T.ink, fontWeight: 500, lineHeight: 1.55, margin: "2px 0 0", wordBreak: "break-word" }}>{renderMoveNoteBody(shown, ownSans, onJump)}</p>} />
            {/* 좋아요(숫자)·싫어요(유튜브처럼 숫자 없음). 같은 걸 다시 누르면 취소, 반대를 누르면 바뀐다. 로그인 전에는 숫자만. */}
            <div className="flex items-center" style={{ marginTop: 2, marginLeft: -8 }}>
              <button onClick={() => uid && onVote(n.id, 1)} disabled={!uid} aria-label={t("좋아요")} aria-pressed={n.my_vote === 1} title={t("좋아요")} className="press oc-yt-ib" style={ytIconBtn(n.my_vote === 1)}>
                <ThumbsUp size={16} fill={n.my_vote === 1 ? T.ink : "none"} />
              </button>
              <span style={{ fontSize: 11.5, color: T.inkSoft, minWidth: 14, marginRight: 4 }}>{n.likes > 0 ? n.likes : ""}</span>
              <button onClick={() => uid && onVote(n.id, -1)} disabled={!uid} aria-label={t("싫어요")} aria-pressed={n.my_vote === -1} title={t("싫어요")} className="press oc-yt-ib" style={ytIconBtn(n.my_vote === -1)}>
                <ThumbsDown size={16} fill={n.my_vote === -1 ? T.ink : "none"} />
              </button>
            </div>
          </>
        )}
      </div>
      {canEditThis && !editing && (
        <div style={{ position: "relative", flexShrink: 0 }}>
          <button onClick={() => setMenu((v) => !v)} aria-label={t("작업 더보기")} aria-haspopup="menu" aria-expanded={menu} className="press oc-yt-ib" style={ytIconBtn(false)}><MoreVertical size={16} /></button>
          <NoteMenu open={menu} onClose={() => setMenu(false)} items={[
            { key: "edit", label: t("수정"), icon: <Pencil size={14} />, onPick: () => { setDraft(n.body); setEditing(true); } },
            { key: "del", label: t("삭제"), icon: <Trash2 size={14} />, danger: true, onPick: () => { if (!busy) remove(); } },
          ]} />
        </div>
      )}
    </div>
  );
}
// (v0.3.0 기능) 사용자 요청 — 수 설명 캐러셀을 보드 옆의 별도 카드로 따로 두지 않고, 기존 "해설"
// 박스 자리에 그대로 병합한다. 설명이 하나도 없을 때만 기존 개발자 정적 해설(explain)을 그 자리에
// 보여주는 폴백으로 남긴다. 가로 스와이프 대신 세로로 자동 스크롤되도록 축을 바꿨고(5초 간격),
// 카드 좌상단에 "@아이디"를 보여준다. 손으로 위아래 스크롤하면 기존과 동일하게 6초간 자동 넘김을 쉰다.
// (v0.8.1, 사용자 요청) scrollH를 주면 위 커뮤니티 블록과 같은 높이로 고정하고 안쪽만 황동 스크롤바로 스크롤한다.
function MoveExplainBlock({ moveKey, canModerate, uid, username, noteCap, onJump, scrollH = null }) {
  const [notes, setNotes] = useState(null); // null=로딩 중
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // (사용자 요청) 수 설명 정렬 — 인기순(좋아요-싫어요 점수)/날짜순(오래된 순)/최신순. 기존 기본
  // 동작(오래된 순)을 그대로 유지하기 위해 기본값은 "date"로 둔다.
  const [noteSort, setNoteSort] = useState("date");
  // (v0.4.0 기능) 이 설명이 달린 바로 그 위치까지의 전체 수순 — 본문에 언급된 SAN을 그 위치 기준으로
  // 합법성 검사하고, 링크 클릭 시 그 위치에서부터 집중분석으로 이동하기 위해 필요하다.
  const ownSans = useMemo(() => ownSansFromMoveKey(moveKey), [moveKey]);
  const load = useCallback(async () => {
    if (!moveKey) { setNotes([]); return; }
    // (사용자 요청) 좋아요/싫어요 집계·내 투표 상태가 함께 딸려오는 뷰(move_notes_with_votes)를
    // move_notes 대신 읽는다 — 글 등록/수정/삭제는 여전히 move_notes 테이블에 직접 한다.
    try { setNotes(await sbSelect("move_notes_with_votes?select=*&move_key=eq." + encodeURIComponent(moveKey) + "&order=" + MOVE_NOTE_SORTS[noteSort].order)); }
    catch { setNotes([]); }
  }, [moveKey, noteSort]);
  // (사용자 요청) moveKey가 바뀌면(다른 수로 이동) 완전히 새로 시작하고, noteSort만 바뀌면(같은 수,
  // 정렬만 전환) 작성 중이던 글(draft)까지 지울 필요는 없이 목록만 다시 정렬해 불러온다 — 두 경우를
  // 하나의 effect에서 prevMoveKeyRef로 구분한다(따로 두면 load의 deps가 noteSort까지 포함해 매번
  // 새 함수가 되므로, moveKey 전용 effect가 load를 deps에 넣을 때 정렬 변경에도 불필요하게 같이
  // 돌며 draft/err를 지워버린다).
  const prevMoveKeyRef = useRef(moveKey);
  useEffect(() => {
    const moveKeyChanged = prevMoveKeyRef.current !== moveKey;
    prevMoveKeyRef.current = moveKey;
    if (moveKeyChanged) { setNotes(null); setDraft(""); setErr(""); }
    load();
  }, [moveKey, load]);
  // (v0.6.6, 사용자 요청) 해설 카드는 자동으로 넘어가거나 스크롤로 움직이지 않는다 — 예전엔 5초마다 다음 설명으로 자동 이동하고 위·아래 버튼·스냅 스크롤이 있어,
  // 한 화면에 다 보이는 설명도 잠깐씩 움직였다. 이제 설명은 그냥 세로로 쌓아 보여준다.
  // (v0.3.4 기능) 사용자 요청 — 개발자 계정은 한 수에 남길 수 있는 설명 개수가 무제한이고, 그랜드
  // 마스터 티어에 도달한 일반 계정은 2개까지(그 외는 기존과 같이 1개) 남길 수 있다. 실제 한도는
  // 서버(move_notes_cap, supabase-setup.sql 15번 섹션)가 최종 결정하므로, 여기서는 noteCap을
  // 못 받은 경우에도 안전하게 기존 동작(1개)으로 되돌아간다.
  const cap = noteCap != null ? noteCap : 1;
  const myNotes = uid && notes ? notes.filter((n) => n.uid === uid) : [];
  const canAddMore = !!uid && myNotes.length < cap;
  const submit = async () => {
    const t_ = draft.trim();
    if (!t_) return;
    if (moveNoteEffectiveLen(t_) > MOVE_NOTE_MAX_LEN) { setErr(t("글자 수가 너무 길어요({0}자까지).", MOVE_NOTE_MAX_LEN)); return; }
    if (containsBannedWord(t_)) { setErr(t("부적절한 표현 포함")); return; }
    setBusy(true); setErr("");
    try {
      await sbInsert("move_notes", { move_key: moveKey, uid, author_username: username || "", body: t_ });
      setDraft(""); setComposing(false); await load();   // (v0.7.9) 등록하면 유튜브처럼 작성란을 접는다
    } catch { setErr(t("등록 실패. 잠시 후 다시 시도")); }
    setBusy(false);
  };
  const hasNotes = notes && notes.length > 0;
  // (사용자 요청) 좋아요/싫어요 투표 — 서버(move_note_vote)가 토글까지 처리하고 갱신된 집계·내 투표
  // 상태를 돌려주므로 그대로 반영한다. 정렬이 "인기순"이어도 투표 직후 바로 재정렬하지는 않는다 —
  // 지금 보고 있는 카드가 갑자기 다른 자리로 튀거나 캐러셀 인덱스가 어긋나는 걸 피하기 위해서고,
  // 다음에 이 수를 다시 열면(load가 다시 불림) 새 순서로 자연스럽게 반영된다.
  const onVote = async (noteId, value) => {
    const res = await moveNoteVote(noteId, value);
    if (!res) return;
    setNotes((prev) => prev ? prev.map((x) => (x.id === noteId ? { ...x, my_vote: res.my_vote, likes: res.likes, dislikes: res.dislikes } : x)) : prev);
  };
  // (v0.7.9) 작성자 프로필 사진 — 댓글 작성자·나(작성란)의 공개 프로필(pub.photo)
  const [photos, setPhotos] = useState({});
  const [sortOpen, setSortOpen] = useState(false);
  const [composing, setComposing] = useState(false);
  const [shown, setShown] = useState(10);
  useEffect(() => { setShown(10); setComposing(false); }, [moveKey]);
  const photoUids = useMemo(() => [...new Set([...(notes || []).map((n) => n.uid), uid].filter((x) => x && !(x in photos)))], [notes, uid]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!photoUids.length) return undefined;
    let off = false;
    usersProfiles(photoUids).then((m) => { if (off) return; setPhotos((prev) => { const next = { ...prev }; for (const id of photoUids) next[id] = (m[id] && m[id].pub && typeof m[id].pub.photo === "string") ? m[id].pub.photo : null; return next; }); });
    return () => { off = true; };
  }, [photoUids.join(",")]);   // eslint-disable-line react-hooks/exhaustive-deps
  const count = notes ? notes.length : 0;
  const cancelCompose = () => { setDraft(""); setErr(""); setComposing(false); };
  const noteCard = { background: T.paper, border: "1px solid #DCCBA8", borderRadius: 12, boxSizing: "border-box" };
  // 감싸는 요소의 종류는 scrollH로만 정해져 렌더마다 같다(컴포넌트를 렌더 안에서 새로 만들면 입력칸이 매번 다시 마운트돼 포커스를 잃는다).
  const wrapNote = (children) => (scrollH
    ? <BrassScrollArea outerStyle={noteCard} style={{ height: scrollH, padding: "12px 14px", boxSizing: "border-box", borderRadius: 12 }}>{children}</BrassScrollArea>
    : <div style={{ ...noteCard, padding: "12px 14px" }}>{children}</div>);
  return wrapNote(
    <>
      <style>{YT_CSS}</style>
      {/* 머리: 댓글 N개 + 정렬 기준(인기순·날짜순·최신순) */}
      <div className="flex items-center" style={{ gap: 18, marginBottom: 12 }}>
        <span style={{ fontSize: 15, fontWeight: 800, color: T.ink }}>{notes === null ? t("댓글") : t("댓글 {0}개", count)}</span>
        <div style={{ position: "relative" }}>
          <button onClick={() => setSortOpen((v) => !v)} aria-haspopup="menu" aria-expanded={sortOpen} className="press oc-yt-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 8px", marginLeft: -8, borderRadius: 999, border: "none", background: "transparent", color: T.ink, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
            <ArrowUpDown size={15} />{t("정렬 기준")}
          </button>
          <NoteMenu open={sortOpen} onClose={() => setSortOpen(false)} align="left" items={Object.entries(MOVE_NOTE_SORTS).map(([key, so]) => ({ key, label: so.label, active: noteSort === key, onPick: () => setNoteSort(key) }))} />
        </div>
      </div>
      {/* 작성란: 내 아바타 + 밑줄 입력칸. 누르면 취소·댓글 버튼이 펼쳐진다 */}
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 6 }}>
        <NoteAvatar photo={uid ? photos[uid] : null} name={uid ? (username || "?") : "?"} />
        <div style={{ minWidth: 0, flex: 1 }}>
          {!uid ? (
            <div style={{ fontSize: 13, color: T.inkSoft, padding: "4px 0 5px", borderBottom: "1px solid #C9B58C" }}>{t("로그인 후 댓글 작성 가능")}</div>
          ) : !canAddMore ? (
            <div style={{ fontSize: 12.5, color: T.inkSoft, padding: "4px 0 5px", borderBottom: "1px solid #C9B58C", lineHeight: 1.5 }}>{cap > 1 ? t("이 수에 댓글 {0}개 작성함(최대 {1}개). 댓글의 ⋮ 메뉴에서 수정, 삭제 가능", myNotes.length, cap) : t("이미 작성함. 댓글의 ⋮ 메뉴에서 수정, 삭제 가능")}</div>
          ) : (
            <>
              <NoteInput value={draft} placeholder={t("댓글 추가…")} onFocus={() => setComposing(true)} onChange={(e) => { const v = e.target.value; if (moveNoteEffectiveLen(v) <= MOVE_NOTE_MAX_LEN) setDraft(v); setErr(""); }} />
              {(composing || draft) && (
                <>
                  <div className="flex items-center justify-between" style={{ marginTop: 6, gap: 8 }}>
                    <span style={{ fontSize: 11, color: moveNoteEffectiveLen(draft) >= MOVE_NOTE_MAX_LEN ? T.blunder : T.inkSoft }}>{moveNoteEffectiveLen(draft)}/{MOVE_NOTE_MAX_LEN}</span>
                    <div className="flex" style={{ gap: 6 }}>
                      <button onClick={cancelCompose} className="press oc-yt-ghost" style={ytPill(false, true)}>{t("취소")}</button>
                      <button disabled={busy || !draft.trim()} onClick={async () => { await submit(); }} className="press" style={ytPill(true, !busy && !!draft.trim())}>{t("댓글")}</button>
                    </div>
                  </div>
                  {/* (v0.4.0 기능) 수 번호와 함께 적은 수·[[…]] 수순은 링크가 된다 */}
                  <p style={{ fontSize: 10, color: T.inkSoft, marginTop: 6, lineHeight: 1.45 }}>{tx("Tip: \"12.Nf3\"처럼 수 번호와 함께 적으면 해당 수로 이동하는 링크가 됨. 이어지는 수순으로 링크하려면 {0}처럼 대괄호 두 개 안에 수 번호와 수순을 공백으로 구분해 적기. 대괄호 안은 150자 제한에서 제외", <code style={{ fontSize: 9.5 }}>[[12.e5 Nf3 Nc6 Bb5]]</code>)}</p>
                </>
              )}
              {err && <p style={{ fontSize: 11.5, color: T.blunder, marginTop: 4 }}>{err}</p>}
            </>
          )}
        </div>
      </div>
      {notes === null ? (
        <LoadingRows lines={3} label={t("불러오는 중…")} />
      ) : hasNotes ? (
        <div key={noteSort}>
          {notes.slice(0, shown).map((n) => (
            <MoveNoteCard key={n.id} n={n} photo={photos[n.uid]} canModerate={canModerate} uid={uid} ownSans={ownSans} onJump={onJump} onVote={onVote}
              onSaved={(id, body) => setNotes((prev) => prev.map((x) => (x.id === id ? { ...x, body } : x)))}
              onDeleted={(id) => setNotes((prev) => prev.filter((x) => x.id !== id))} />
          ))}
          {notes.length > shown && (
            <button onClick={() => setShown((v) => v + 10)} className="press oc-yt-ghost" style={{ ...ytPill(false, true), display: "inline-flex", alignItems: "center", gap: 6, color: "#2E6FB0", marginLeft: 40 }}><ChevronDown size={14} />{t("댓글 {0}개 더보기", Math.min(10, notes.length - shown))}</button>
          )}
        </div>
      ) : (
        <p style={{ fontSize: 12.5, color: T.inkSoft, lineHeight: 1.6, margin: "8px 0 2px 48px" }}>{t("아직 댓글 없음. 첫 댓글 남기기")}</p>
      )}
    </>
  );
}
// (버그 수정) 마스터 대국이 Lichess 마스터 DB·개발자 추가분·구매한 외부 대국 데이터베이스 세 소스를 출처 구분 없이
// 합친 것이다 보니, 같은 선수라도 소스마다 표기가 달라("Carlsen, M.", "Carlsen, Magnus",
// "Carlsen,M") 검색창 추천 목록에 사실상 같은 이름이 중복으로 여러 줄 뜨는 문제가 있었다.
// "성, 이름 이니셜"까지만 뽑아 정규화한 키로 묶어(성과 이름 첫 글자가 같으면 동일인으로 간주),
// 실제 필터링(부분 문자열 매칭)은 그대로 두고 추천 목록만 대표 이름 하나로 압축한다.
function normalizePlayerKey(name) {
  const s = (name || "").toLowerCase().replace(/\./g, "").trim();
  const comma = s.indexOf(",");
  if (comma === -1) return s;
  const last = s.slice(0, comma).trim();
  const first = s.slice(comma + 1).trim();
  return last + "|" + (first ? first[0] : "");
}
// (v0.5.5 버그 수정) 예전엔 FocusPanel 본문 맨 앞에서 `if (!fa.active) return null`로 조기 반환한 뒤 수십 개의 훅을
// 불러, 같은 인스턴스에서 active가 바뀌면 훅 개수가 달라져 React 오류가 날 수 있는 구조였다 — 조기 반환은
// 얇은 껍데기에 두고 훅을 쓰는 본문은 FocusPanelBody로 분리한다.
// (v0.6.6) 집중 분석 마스터 대국 필터·요약용 — 결과 코드(w 백승·d 무·b 흑승)와 두 선수 중 높은 레이팅.
const masterResultOf = (g) => (g.winner === "white" ? "w" : g.winner === "black" ? "b" : "d");
// 정렬 키 — 날짜(YYYY.MM.DD 또는 YYYY.MM)가 있으면 연·월·일, 없으면 연도만(월·일 0).
const masterDateKey = (g) => { const m = /^(\d{4})\.(\d\d)(?:\.(\d\d))?$/.exec(g.date || ""); return m ? (+m[1]) * 10000 + (+m[2]) * 100 + (+(m[3] || 0)) : (g.year || 0) * 10000; };
const masterMinRating = (g) => Math.min((g.white && g.white.rating) || 0, (g.black && g.black.rating) || 0);
const masterMaxRating = (g) => Math.max((g.white && g.white.rating) || 0, (g.black && g.black.rating) || 0);
// (v0.6.6, 사용자 요청) 흑·백 표시는 승률 막대(ResultBar)와 같은 색의 둥근 정사각형, 승자 표시는 왕관 아이콘(v0.7.1에 보석 세공 스타일로 다시 그림).
//  (v0.8.4) SideSquare는 components/sideSquare.jsx로 옮김(플레이 탭 일반 대국 블록과 공용).
// (v0.7.1 디자인, 사용자 요청 "아이콘을 더 독창적으로") 면을 나눠 빛을 받는 보석 세공 왕관 — 왼쪽에서 오른쪽으로 갈수록 어두워지는 네 면과 가운데 보석 한 알, 밑단 띠. 윤곽선 없이 면의 명암만으로 그린다.
function CrownIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={t("승리")} style={{ flexShrink: 0, alignSelf: "center" }}>
      <path d="M3.4 7.6 8.5 12 7.2 18.2H4.5Z" fill="#EBC663" />
      <path d="M8.5 12 12 4.6V18.2H7.2Z" fill="#F8E2A0" />
      <path d="M12 4.6 15.5 12 16.8 18.2H12Z" fill="#D8A941" />
      <path d="M15.5 12 20.6 7.6 19.5 18.2H16.8Z" fill="#B58632" />
      <path d="M4.6 19.1H19.4L18.7 21.6H5.3Z" fill="#8A6322" />
      <path d="M12 12.1 13.5 14.3 12 16.5 10.5 14.3Z" fill="#FFF7DC" />
      <circle cx="3.4" cy="7.2" r="1.25" fill="#FFF1B8" /><circle cx="12" cy="4.2" r="1.35" fill="#FFF1B8" /><circle cx="20.6" cy="7.2" r="1.25" fill="#FFF1B8" />
    </svg>
  );
}
// 선수 한 줄 — 글자 크기는 고정, 이름이 길어 한 줄에 안 들어가면 이름만 "…"로 줄인다(레이팅·왕관은 항상 보임).
function MasterPlayerLine({ side, name, rating, winner, plain, delta, noRating }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 6, minWidth: 0, whiteSpace: "nowrap", fontSize: 12.5 }}>
      <SideSquare side={side} />
      <b style={{ color: T.ink, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{plain ? (name || "?") : <MasterNameLink name={name}>{fullPlayerName(name)}</MasterNameLink>}</b>
      {/* (v0.7.9) noRating: 전체 통계는 레이팅을 보이지 않는다(사용자 요청) */}
      {!noRating && <span style={{ flexShrink: 0, color: T.inkSoft, fontFamily: SITE_FONT }}>{rating ?? "-"}{delta != null && <span style={{ fontWeight: 800, color: delta > 0 ? T.best : delta < 0 ? T.blunder : T.inkSoft }}>({delta >= 0 ? "+" + delta : delta})</span>}</span>}
      {winner && <CrownIcon />}
    </div>
  );
}
// (v0.6.6, 사용자 요청) 마스터 대국의 기보 — 한 줄(nowrap)로 두고 일일 퍼즐 팝업(puzzle.jsx PuzzlePgnBox)처럼 좌우로 끌어 스크롤한다. 집중 분석 중인 수부터 보이게 열고,
// 수를 누르면 그 수까지 진행된 보드로 연다(드래그로 이동했으면 클릭 무시).
function MasterPgnBox({ sans, focusPly, onPick }) {
  const strip = useDragScroll(), markRef = useRef(null);   // (v0.8.8) 공용 스크롤(lib/dragScroll.js)
  const deco = useMemo(() => decorateLine(sans || []), [(sans || []).join(" ")]);
  useEffect(() => { const box = strip.el, mk = markRef.current; if (box && mk) box.scrollLeft = Math.max(0, mk.offsetLeft - 6); }, [sans, focusPly]);
  return (
    <div className="no-pan" data-no-pager="1" style={{ borderRadius: 8, border: "1px solid #DCCBA8", background: "rgba(0,0,0,.03)", padding: "6px 10px", cursor: "grab" }}>
      <div ref={strip.ref} style={{ position: "relative", overflowX: "auto", whiteSpace: "nowrap", fontSize: 12.5, fontFamily: SEQ_FONT, fontWeight: 600, WebkitOverflowScrolling: "touch", userSelect: "none", WebkitUserSelect: "none", touchAction: STRIP_TOUCH }}>
        {deco.map((san, i) => (
          <span key={i} ref={i === focusPly ? markRef : undefined}>
            {(i === 0 || plyIsWhite(i)) && <span style={{ color: T.inkSoft }}>{moveNumber(i)} </span>}
            <span onClick={() => onPick(i + 1)} style={{ cursor: "pointer", color: i < focusPly ? T.inkSoft : T.ink, fontWeight: i === focusPly ? 900 : 600 }}>{san}</span>{" "}
          </span>
        ))}
      </div>
    </div>
  );
}
// 백·무·흑 비율 막대 — 백(밝은색)·무(회색)·흑(어두운색). labeled면 막대 안에 백분율을 적는다.
// mine: 내 통계처럼 한쪽 진영(내가 둔 쪽) 기준일 때 — w=승리(초록)·d=무승부·b=패배(빨강). 아니면 백·무·흑 비율.
function ResultBar({ w, d, b, h = 10, labeled, mine }) {
  const n = w + d + b || 1, pw = (100 * w) / n, pd = (100 * d) / n, pb = (100 * b) / n;
  const seg = (pct, bg, fg) => <span style={{ width: pct + "%", background: bg, color: fg, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, fontFamily: SITE_FONT, overflow: "hidden", whiteSpace: "nowrap" }}>{labeled && pct >= 12 ? Math.round(pct) + "%" : ""}</span>;
  const [l1, l3] = mine ? [t("승리"), t("패배")] : [t("백"), t("흑")];
  return <div role="img" aria-label={l1 + " " + Math.round(pw) + "%, " + t("무승부") + " " + Math.round(pd) + "%, " + l3 + " " + Math.round(pb) + "%"} style={{ display: "flex", height: h, borderRadius: 5, overflow: "hidden", border: "1px solid #CDB98E" }}>{mine ? <>{seg(pw, T.best, "#fff")}{seg(pd, "#B9AE98", "#3A2A18")}{seg(pb, T.blunder, "#fff")}</> : <>{seg(pw, "#FBF5E8", "#3A2A18")}{seg(pd, "#B9AE98", "#3A2A18")}{seg(pb, "#3A2A18", "#F4EEE2")}</>}</div>;
}

// (v0.6.6) 통계 요약(승률·채택률·승점 획득 확률) 공용 계산 — 마스터 통계와 내 통계가 같이 쓴다. list의 각 대국은 winner("white"|"black"|null)와 year를 가진다.
//  승점 획득 확률 = (이 수를 둔 쪽의 승 + 무/2) / 판수 — 둔 수가 백의 수(ply 짝수)면 백 기준, 흑의 수면 흑 기준. 표본이 3판 미만이면 그 구간은 pct: null(막대만 비우고 칸·연도 표기는 유지).
//  bucket: { keyOf(g) → 구간 키(숫자), step, label(k) }. 구간은 처음~마지막 유효 구간 사이를 빠짐없이 채우고 최대 8칸.
const DECADE_BUCKET = { keyOf: (g) => Math.floor(g.year / 10) * 10, step: 10, label: (k) => k + "s" };
function summarizeForStats(list, ply, bucket) {
  let w = 0, d = 0, b = 0;
  for (const g of list) { const r = masterResultOf(g); if (r === "w") w++; else if (r === "b") b++; else d++; }
  const map = new Map();
  for (const g of list) { if (!g.year) continue; const k = bucket.keyOf(g); const x = map.get(k) || { n: 0, s: 0 }; x.n++; const r = masterResultOf(g); x.s += r === "d" ? 0.5 : r === (ply % 2 === 0 ? "w" : "b") ? 1 : 0; map.set(k, x); }
  const ok = [...map.entries()].filter(([, x]) => x.n >= 3).map(([k]) => k).sort((a, c) => a - c);
  const trend = [];
  if (ok.length) for (let k = ok[0]; k <= ok[ok.length - 1]; k += bucket.step) { const x = map.get(k); trend.push(x && x.n >= 3 ? { k, label: bucket.label(k), n: x.n, pct: Math.round((100 * x.s) / x.n) } : { k, label: bucket.label(k), n: x ? x.n : 0, pct: null }); }
  trend.splice(0, Math.max(0, trend.length - 8));
  return { w, d, b, n: w + d + b, trend };
}
/* (v0.7.8, 사용자 요청) 집중 분석 유저 통계의 "전체 통계" — Lichess 오프닝 탐색기(lichess DB)의 이 수순 최고 레이팅 대국·최근 대국을 서버(api/lichess.js?games=1)가
   받을 때마다 OpenChess DB에 쌓고(빅데이터), 전체 승·무·패와 다음 수 통계, 지금까지 쌓인 대국 목록을 보여 준다.
   (v0.7.9, 사용자 요청) 설명 문구·"쌓인 대국 n판" 삭제, 목록은 "최근 대국"만(v0.8.8에 "추천 대국" 삭제), 레이팅은 숨기고 나머지는 마스터·내 통계 대국 행과 같게.
   대국을 눌러도 lichess.org로 나가지 않는다 — 기보는 서버가 PGN으로 받아 저장해 둔 것(api/lichess.js?gpgn=1)을 펼치고, 보기·리뷰 버튼으로 OpenChess 안에서 연다. */
const EXPLORER_PAGE = 5;   // 한 쪽에 5판
const explorerCache = new Map();   // 수순 → 응답(같은 화면 안에서 오갈 때 다시 부르지 않음)
function useExplorerGames(active, path) {
  const key = path.join(",");
  const [st, setSt] = useState({ loading: false, data: null, error: false });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const hit = explorerCache.get(key);
    if (hit) { setSt({ loading: false, data: hit, error: false }); return undefined; }
    let off = false;
    setSt({ loading: true, data: null, error: false });
    fetch(apiUrl("/api/lichess?games=1&moves=" + encodeURIComponent(key))).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (d && Array.isArray(d.games)) { if (explorerCache.size > 200) explorerCache.clear(); explorerCache.set(key, d); } if (!off) setSt({ loading: false, data: d, error: false }); })
      .catch(() => { if (!off) setSt({ loading: false, data: null, error: true }); });
    return () => { off = true; };
  }, [active, key, retry]);
  return { ...st, retry: () => { explorerCache.delete(key); setRetry((n) => n + 1); } };
}
// (v0.7.9) 전체 통계 대국의 기보 — 서버가 저장한 PGN(처음엔 Lichess에서 받아 검증·저장). 같은 대국은 이 탭 안에서 다시 묻지 않는다.
const explorerPgnCache = new Map();   // id → Promise<string[]>(SAN 수순)
// (v0.8.1, BUG-224) 서버 경로가 실패하면(Vercel 공유 IP가 lichess.org 기보 내려받기 호출 제한에 걸리거나, 탐색기 응답의 대국이 DB에 쌓이지 못해 404)
//  "기보를 불러오지 못함"만 뜨고 대국을 볼 수 없었다 — 브라우저에서 lichess.org 기보 API(CORS 허용, CSP connect-src에 있음)로 직접 한 번 더 받는다.
//  그 대국이 정말 이 수순으로 시작하는지(prefix) 확인해, 엉뚱한 기보를 열지 않는다.
const EXPLORER_ID_RE = /^[A-Za-z0-9]{8}$/;
function fetchExplorerSansDirect(id, prefix) {
  if (!EXPLORER_ID_RE.test(String(id || ""))) return Promise.reject(new Error("id"));
  return fetch("https://lichess.org/game/export/" + encodeURIComponent(id) + "?moves=true&tags=false&clocks=false&evals=false&opening=false&literate=false", { headers: { Accept: "application/x-chess-pgn" } })
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
    .then((txt) => {
      const sans = parsePgnSans(txt || "");
      if (!sans.length || sans.length > 600) throw new Error("empty");
      if (prefix && prefix.some((x, i) => stripSuffix(x) !== stripSuffix(sans[i] || ""))) throw new Error("mismatch");
      try { boardFromSans(sans); } catch { throw new Error("illegal"); }
      return sans;
    });
}
function fetchExplorerSans(id, prefix) {
  if (explorerPgnCache.has(id)) return explorerPgnCache.get(id);
  const p = fetch(apiUrl("/api/lichess?gpgn=1&id=" + encodeURIComponent(id)))
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d) => { const sans = d && typeof d.pgn === "string" ? parsePgnSans(d.pgn) : []; if (!sans.length) throw new Error(t("빈 기보")); return sans; })
    .catch(() => fetchExplorerSansDirect(id, prefix));
  explorerPgnCache.set(id, p);
  p.catch(() => explorerPgnCache.delete(id));   // 실패는 기억하지 않는다(다시 시도 가능)
  return p;
}
// 대국 행 — 마스터 통계 행과 같은 구조(두 선수 줄·왕관·결과, 날짜·시간 규정 줄, 보기·리뷰 버튼, 누르면 기보 펼침). 레이팅만 숨긴다.
function ExplorerGameRow({ g, ply, path, expanded, onToggle, busy, dim, onOpen, onReview, err }) {
  const [sans, setSans] = useState(null);   // null | "loading" | "error" | string[]
  useEffect(() => {
    if (!expanded || Array.isArray(sans) || sans === "loading") return;
    let off = false; setSans("loading");
    fetchExplorerSans(g.id, path).then((x) => { if (!off) setSans(x); }, () => { if (!off) setSans("error"); });
    return () => { off = true; };
  }, [expanded]);   // eslint-disable-line react-hooks/exhaustive-deps
  const meta = g.month ? g.month.replace("-", ".") : "";   // (v0.8.0, 사용자 요청) 유저 통계에는 타임 컨트롤(속도)을 표시하지 않는다
  return (
    <>
      <div onClick={onToggle} role="button" aria-expanded={expanded} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 2px", borderTop: "1px solid #E4D5B6", cursor: "pointer", opacity: dim ? 0.5 : 1 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
              <MasterPlayerLine plain noRating side="w" name={g.white.name} winner={g.winner === "white"} />
              <MasterPlayerLine plain noRating side="b" name={g.black.name} winner={g.winner === "black"} />
            </div>
            <span style={{ flexShrink: 0, whiteSpace: "nowrap", marginRight: 12, fontWeight: 800, fontSize: 12.5, fontFamily: SITE_FONT, color: g.winner === "white" ? T.best : g.winner === "black" ? T.blunder : T.inkSoft }}>{g.winner === "white" ? "1–0" : g.winner === "black" ? "0–1" : "0.5–0.5"}</span>
          </div>
          <div style={{ fontSize: 11.5, color: T.inkSoft, marginTop: 2 }}>{meta}{busy === "open" ? t(", 기보를 불러오는 중…") : busy === "review" ? t(", 리뷰를 여는 중…") : ""}</div>
        </div>
        <div className="flex items-center gap-2" style={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
          <button onClick={() => onOpen()} disabled={!!busy || dim} aria-label={t("대국 보기")} title={t("대국 보기")} className="press" style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 8, background: T.ebony2, color: T.brassHi, border: "1px solid #000", cursor: busy || dim ? "default" : "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Search size={13} /></button>
          <BestMoveJumpButton onClick={() => onReview()} disabled={!!busy || dim} />
        </div>
      </div>
      {/* (v0.8.0, 사용자 요청: 유저 통계 버튼이 작동하지 않는 것처럼 보임) 실패 안내를 카드 맨 아래가 아니라 누른 줄 바로 아래에 */}
      {err && <p role="alert" style={{ fontSize: 11.5, color: T.blunder, margin: "0 0 6px" }}>{err === "review" ? t("리뷰 열기 실패. 잠시 후 다시 시도") : t("기보 로드 실패. 잠시 후 다시 시도")}</p>}
      {expanded && (
        <div style={{ margin: "0 0 6px" }}>
          {sans === "loading" || sans == null ? <span style={{ fontSize: 11, color: T.inkSoft }}>{t("기보 불러오는 중…")}</span>
            : sans === "error" ? <span style={{ fontSize: 11, color: T.blunder }}>{t("기보를 불러오지 못함")}</span>
            : <MasterPgnBox sans={sans} focusPly={ply + 1} onPick={(n) => onOpen(n)} />}
        </div>
      )}
    </>
  );
}
function ExplorerGameSection({ title, games, ply, path, busyId, busyKind, expandedId, setExpandedId, onOpen, onReview, errFor }) {
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [games]);
  if (!games.length) return null;
  const pageCount = Math.max(1, Math.ceil(games.length / EXPLORER_PAGE));
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 12.5, fontWeight: 800, color: T.ink, marginBottom: 6 }}>{title}</div>
      {games.slice(page * EXPLORER_PAGE, (page + 1) * EXPLORER_PAGE).map((g) => (
        <ExplorerGameRow key={g.id} g={g} ply={ply} path={path} expanded={expandedId === g.id} onToggle={() => setExpandedId((v) => (v === g.id ? null : g.id))}
          busy={busyId === g.id ? busyKind : null} dim={!!busyId && busyId !== g.id} onOpen={(atPly) => onOpen(g, atPly)} onReview={() => onReview(g)} err={errFor ? errFor(g.id) : null} />
      ))}
      <ListPager page={page} setPage={setPage} pageCount={pageCount} />
    </div>
  );
}
function ExplorerStatsCard({ path, ply, onPickMove, onOpenGame, onOpenReview }) {
  const { loading, data, error, retry } = useExplorerGames(true, path);
  const [expandedId, setExpandedId] = useState(null);
  const [busy, setBusy] = useState({ id: null, kind: null });
  const [openErr, setOpenErr] = useState(null);   // null | { id, kind: "open" | "review" }
  useEffect(() => { setExpandedId(null); setOpenErr(null); }, [path.join(",")]);   // eslint-disable-line react-hooks/exhaustive-deps
  const games = useMemo(() => (data && data.games ? data.games : []).map((g) => {
    const m = /^(\d{4})-(\d\d)$/.exec(g.month || "");
    return { ...g, year: m ? +m[1] : null, _month: m ? (+m[1]) * 12 + (+m[2] - 1) : null };
  }), [data]);
  const summary = useMemo(() => {
    const base = summarizeForStats(games.filter((g) => g._month != null), ply, MONTH_BUCKET);
    const tt = data && data.totals, n = tt ? tt.white + tt.draws + tt.black : 0;
    return n > 0 ? { ...base, w: tt.white, d: tt.draws, b: tt.black, n } : base;
  }, [games, data, ply]);
  // (v0.8.8, 사용자 요청) 추천 대국(최고 레이팅)은 보이지 않는다(승률 추이 집계에는 그대로 쓴다). 최근 대국 = Lichess "최근 대국"(최근 달 순)
  const recentGames = useMemo(() => games.filter((g) => g.source !== "top").sort((a, b) => (b._month ?? -1) - (a._month ?? -1)), [games]);
  const run = async (g, kind, fn) => {
    if (busy.id) return;
    setBusy({ id: g.id, kind }); setOpenErr(null);
    try { await fn(await fetchExplorerSans(g.id, path)); } catch { setOpenErr({ id: g.id, kind }); } finally { setBusy({ id: null, kind: null }); }
  };
  const open = (g, atPly) => run(g, "open", (sans) => onOpenGame && onOpenGame(sans, atPly));
  const review = (g) => run(g, "review", (sans) => onOpenReview && onOpenReview({ moves: sans, white: { username: g.white.name, rating: null }, black: { username: g.black.name, rating: null } }));
  const sectionProps = { ply, path, busyId: busy.id, busyKind: busy.kind, expandedId, setExpandedId, onOpen: open, onReview: review, errFor: (id) => (openErr && openErr.id === id ? openErr.kind : null) };
  return (
    <div style={{ marginTop: 12, background: T.paper, border: "1px solid #DCCBA8", borderRadius: 12, padding: 13 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: T.ink }}>{t("전체 통계")}</div>
      {error ? (
        <p style={{ marginTop: 10, fontSize: 12, color: T.inkSoft }}>{t("전체 통계 로드 실패")}{" "}<button onClick={retry} className="press" style={{ fontSize: 11.5, fontWeight: 800, padding: "2px 8px", borderRadius: 6, border: "1px solid " + T.brass, background: "transparent", color: T.brass, cursor: "pointer", marginLeft: 4 }}>{t("다시 시도")}</button></p>
      ) : (
        <>
          <StatsSummaryCard loading={loading} summary={summary} title={t("전체 승률")} moves={data ? data.moves : []} onPickMove={onPickMove} ply={ply} />
          {!loading && data && (games.length === 0 ? <p style={{ marginTop: 10, fontSize: 12, color: T.inkSoft }}>{t("이 수순의 대국 없음")}</p> : (
            <>
              <ExplorerGameSection title={t("최근 대국")} games={recentGames} {...sectionProps} />
            </>
          ))}
        </>
      )}
    </div>
  );
}
// 통계 요약 카드 — 승률 바, 채택률(수 + 실제 판수(비중) + 승률 바), 승점 획득 확률 막대. 불러오는 동안은 같은 모양의 뼈대가 위에서부터 하나씩 그려진다.
function StatsSummaryCard({ loading, summary, title, moves, onPickMove, ply, mine, forceShow }) {
  if (loading) {
    const sk = (i, st) => <div key={i} className="mt-appear" style={{ animationDelay: i * 110 + "ms", borderRadius: 5, background: "rgba(0,0,0,.08)", ...st }} />;
    return (
      <div style={{ marginTop: 10, padding: "9px 10px", borderRadius: 10, background: "rgba(0,0,0,.04)", border: "1px solid #E4D5B6" }}>
        {sk(0, { height: 10, width: "42%", marginBottom: 6 })}
        {sk(1, { height: 14 })}
        {sk(2, { height: 10, width: "24%", marginTop: 12, marginBottom: 6 })}
        {[3, 4, 5, 6, 7].map((i) => sk(i, { height: 15, marginBottom: 6 }))}
        {sk(8, { height: 10, width: "36%", marginTop: 10, marginBottom: 6 })}
        {sk(9, { height: 70 })}
      </div>
    );
  }
  if (!forceShow && (!summary || summary.n <= 0)) return null;   // forceShow(내 통계): 표본이 없어도 모든 통계 요소를 그린다
  const ap = (i, st) => ({ className: "mt-appear", style: { animationDelay: i * 90 + "ms", ...st } });
  const trend = summary.trend, valid = trend.filter((x) => x.pct != null), pcts = valid.map((x) => x.pct);
  // 승점 획득 확률 막대는 값 범위(±3%p, 50% 포함)로 세로 축을 늘려 1%p 차이도 눈에 보이게 한다.
  const lo = Math.max(0, Math.floor(Math.min(50, ...pcts) - 3)), hi = Math.min(100, Math.ceil(Math.max(50, ...pcts) + 3)), span = Math.max(1, hi - lo), AREA = 84;
  return (
    <div style={{ marginTop: 10, padding: "9px 10px", borderRadius: 10, background: "rgba(0,0,0,.04)", border: "1px solid #E4D5B6" }}>
      <div {...ap(0, { marginBottom: 5, fontSize: 11.5, fontWeight: 800, color: T.inkSoft })}>{title}</div>
      <div {...ap(1)}><ResultBar w={summary.w} d={summary.d} b={summary.b} h={14} labeled mine={mine} /></div>
      {((moves && moves.length > 0) || forceShow) && (
        <div style={{ marginTop: 9 }}>
          <div {...ap(2, { fontSize: 11.5, fontWeight: 800, color: T.inkSoft, marginBottom: 3 })}>{t("채택률")}</div>
          {(!moves || moves.length === 0) && <div style={{ fontSize: 11, color: T.inkSoft, padding: "3px 0" }}>-</div>}
          {moves.slice(0, 5).map((mv, ri) => {
            const tot = mv.white + mv.draws + mv.black, share = Math.round((100 * tot) / (summary.n || 1));
            return (
              <button key={mv.san} onClick={() => onPickMove && onPickMove(mv.san)} {...ap(3 + ri, { display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", background: "none", border: "none", cursor: "pointer", padding: "3px 0" })}>
                <span style={{ width: 52, flexShrink: 0, fontFamily: SEQ_FONT, fontSize: 12, fontWeight: 800, color: T.ink }}>{moveNumber(ply + 1)}{mv.san}</span>
                <span title={t("비중")} style={{ flexShrink: 0, minWidth: 74, fontSize: 11, fontWeight: 700, color: T.ink, fontFamily: SITE_FONT, whiteSpace: "nowrap" }}>{fmtFull(tot)}<span style={{ color: T.inkSoft, fontWeight: 600 }}>({share}%)</span></span>
                <span style={{ flex: 1, minWidth: 0 }}><ResultBar w={mv.white} d={mv.draws} b={mv.black} h={15} labeled mine={mine} /></span>
              </button>
            );
          })}
        </div>
      )}
      {(valid.length >= 2 || forceShow) && (
        <div style={{ marginTop: 9 }}>
          <div {...ap(8, { display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 800, color: T.inkSoft, marginBottom: 3 })}><SideSquare side={ply % 2 === 0 ? "w" : "b"} /><span>{t("승점 획득 확률")}</span></div>
          <div {...ap(9, { position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "flex-start", gap: 4, height: AREA + 26 })}>
            <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: 12 + ((50 - lo) / span) * AREA, borderTop: "1px dashed rgba(90,70,40,.45)" }} />
            {trend.map((x) => (
              <div key={x.k} title={t("{0}판", x.n)} style={{ flex: "0 0 calc((100% - 28px) / 8)", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
                {x.pct != null && <>
                  <span style={{ fontSize: 9, fontWeight: 800, color: T.ink, fontFamily: SITE_FONT }}>{x.pct}%</span>
                  <span style={{ width: "100%", height: 3 + ((x.pct - lo) / span) * (AREA - 3), borderRadius: 3, background: x.pct >= 50 ? "linear-gradient(180deg,#F2D77F,#B98A34)" : "linear-gradient(180deg,#8A7A66,#5A4A38)" }} />
                </>}
                <span style={{ fontSize: 8.5, color: T.inkSoft, fontFamily: SITE_FONT, height: 12, whiteSpace: "nowrap", letterSpacing: "-.02em" }}>{x.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
// 필터 칩 줄들 — rows: [[라벨, [[값, 표시], …], 현재값, 설정함수], …]. 마스터 통계·내 통계 공용.
function StatsFilterRows({ rows }) {
  return (
    <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 5 }}>
      {rows.map(([label, opts, cur, set]) => (
        <div key={label} className="flex items-center gap-2">
          <span style={{ width: 44, flexShrink: 0, fontSize: 11, fontWeight: 800, color: T.inkSoft }}>{label}</span>
          <div className="inline-flex" style={{ borderRadius: 8, background: "rgba(0,0,0,.06)", padding: 2, gap: 2, flexWrap: "wrap" }}>
            {opts.map(([k, lab]) => <button key={k} onClick={() => set(k)} className="press" style={{ fontSize: 11.5, fontWeight: 800, padding: "3px 7px", borderRadius: 6, border: "none", cursor: "pointer", background: cur === k ? T.brass : "transparent", color: cur === k ? "#241509" : T.inkSoft }}>{lab}</button>)}
          </div>
        </div>
      ))}
    </div>
  );
}
// chess.com·OpenChess 대국(내 통계)을 마스터 대국과 같은 모양(winner·year·date)으로 바꾼다 — 요약 계산과 목록이 같은 코드를 쓴다.
const MY_RESULT_WINNER = (g) => (g.result === "win" ? (g.color === "w" ? "white" : "black") : g.result === "loss" ? (g.color === "w" ? "black" : "white") : null);
export const adaptMyGame = (g) => { const d = g.endTime ? new Date(g.endTime * 1000) : null; return { ...g, _orig: g, winner: MY_RESULT_WINNER(g), year: d ? d.getFullYear() : 0, _month: d ? d.getFullYear() * 12 + d.getMonth() : 0 }; };
const MONTH_BUCKET = { keyOf: (g) => g._month, step: 1, label: (k) => Math.floor(k / 12) + "." + String((k % 12) + 1).padStart(2, "0") };   // 2026.07
// (v0.9.0) 도감 전적 칩의 대국 목록(app/dexRecord.jsx)도 이 줄을 그대로 쓴다.
// 내 대국 한 줄 — 마스터 통계 대국 줄과 같은 모양(백·흑 줄 + 오른쪽 결과, 아래 줄 날짜, 오른쪽 보기·리뷰 버튼). 결과 글자 색만 내 승패 기준이다.
export function UserGameRow({ g, ratingChange, onOpenMyGame, onOpenMyGameAnalyze }) {
  const won = g.result === "win", lost = g.result === "loss";
  const dateTxt = g.endTime ? (() => { const d = new Date(g.endTime * 1000); return d.getFullYear() + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + String(d.getDate()).padStart(2, "0"); })() : "";
  const orig = g._orig || g;
  // (v0.8.0, 사용자 요청) 유저 통계 대국 줄에는 타임 컨트롤(15+10 (래피드) 등)을 표시하지 않는다 — 날짜와 결과만
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 2px", borderTop: "1px solid #E4D5B6" }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <MasterPlayerLine plain side="w" name={g.white && g.white.username} rating={g.white && g.white.rating} winner={g.winner === "white"} delta={g.color === "w" ? ratingChange : null} />
            <MasterPlayerLine plain side="b" name={g.black && g.black.username} rating={g.black && g.black.rating} winner={g.winner === "black"} delta={g.color === "b" ? ratingChange : null} />
          </div>
          <span style={{ flexShrink: 0, whiteSpace: "nowrap", marginRight: 12, fontWeight: 800, fontSize: 12.5, fontFamily: SITE_FONT, color: won ? T.best : lost ? T.blunder : T.inkSoft }}>{g.winner === "white" ? "1–0" : g.winner === "black" ? "0–1" : "0.5–0.5"}</span>
        </div>
        <div style={{ fontSize: 11.5, color: T.inkSoft, marginTop: 2 }}>{dateTxt}{!won && !lost ? ", " + drawKindLabel(g.moves) : ""}</div>
      </div>
      <div className="flex items-center gap-2" style={{ flexShrink: 0 }}>
        <button onClick={() => onOpenMyGame && onOpenMyGame(g.moves)} aria-label={t("대국 보기")} title={t("대국 보기")} className="press" style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 8, background: T.ebony2, color: T.brassHi, border: "1px solid #000", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Search size={13} /></button>
        <BestMoveJumpButton onClick={() => onOpenMyGameAnalyze && onOpenMyGameAnalyze(orig)} />
      </div>
    </div>
  );
}
function FocusPanel(props) {
  if (!props.fa.active) return null;
  return <FocusPanelBody {...props} />;
}
function FocusPanelBody({ boardSize, onOpenTournament, fa, onBack, onOpenPuzzleWizard, onJump, onOpenMasterGame, onOpenMasterGameReview, onOpenMyGame, onOpenMyGameAnalyze, nextMovesPanel, uid, username, noteCap }) {
  const {
    sans, san, m, ply, title, kind, evTxt, extraArrows, mkKey, focusVideoSans,
    editKey, devEdit, setDevEdit,
    nameDraft, setNameDraft, openDevEdit, saveMeta, toggleUnbook, isPunishable, curated,
    stats, canEdit, canAdd, engine, chesscom, isTheory, addAsTheory, wizardSeed, existingPuzzle,
    masterGames, masterStats, masterSample, loadingMasterGames, masterGamesError, onRetryMasterGames,
  } = fa;
  const punish = curated;
  // (v0.6.6, 사용자 요청) 집중 분석 안에서 지나온 경로 기록 — 가장 멀리 본 수순을 기보로 남기고, 수를 눌러 그 시점으로 이동한다. 새 수를 열면 그 수순으로 이어지고(되돌아간 뒤 다른 수를 열면 그 갈래로 바뀐다), 이전 수순 안의 수로 가면 기록은 그대로다.
  const curLine = [...sans, san], curKey = curLine.join(" ");
  const [line, setLine] = useState(curLine);
  useEffect(() => {
    setLine((prev) => {
      if (curLine.length <= prev.length && curLine.every((x, i) => prev[i] === x)) return prev;
      return curLine;
    });
  }, [curKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  const curIdx = curLine.length - 1;
  const lineSafe = line.length > curIdx && curLine.every((x, i) => line[i] === x) ? line : curLine;
  // 수 이름 — 이 수에 이름이 없으면 오프닝 이름이 있는 가장 가까운 앞 수의 이름
  const dispName = useMemo(() => { if (title) return title; for (let k = curLine.length; k >= 1; k--) { const nd = snapNode(curLine.slice(0, k)); if (nd && nd.opening && nd.opening.name) return nd.opening.name; } return null; }, [curKey, title]);   // eslint-disable-line react-hooks/exhaustive-deps
  const focusKws = blockKeywords(m);
  const wide = useFocusWide();
  const focusBoardPx = Math.max(200, Math.min(boardSize || 360, (typeof window !== "undefined" ? window.innerWidth : 400) - 32, 588));
  const [openingGameId, setOpeningGameId] = useState(null);
  const [gameOpenError, setGameOpenError] = useState(false);
  const [addGameOpen, setAddGameOpen] = useState(false);   // (v0.2.3 기능) 개발자 마스터 대국 추가 모달
  // (19차 기능2) 이 수([...sans, san])가 실제로 두어진 내 chess.com 대국 — 최근순으로 나열.
  // (버그 보충) 예전엔 최근 8판까지만 잘라 보여줬다 — 이제 전부 가져오고 화면에서 페이지를 넘겨 본다.
  // (v0.2.6 기능) 프로필 카드의 chess.com 통계와 동일하게, 이 수가 두어진 내 대국 목록도 시간
  // 규정·진영으로 나눠 볼 수 있게 한다.
  // (v0.6.6, 사용자 요청) 내 통계 — chess.com / OpenChess 대국을 플랫폼 토글로 나눠 보고, 마스터 통계와 같은 요약·필터·대국 목록을 쓴다.
  const [myView, setMyView] = useState(() => (chesscom && chesscom.status !== "idle" ? "cc" : "oc"));
  const [ocGames, setOcGames] = useState(null);   // OpenChess 대국(실시간·봇) — 처음 토글할 때 한 번 불러온다
  useEffect(() => {
    if (myView !== "oc" || ocGames !== null) return undefined;
    if (!SB_ON || !uid) { setOcGames([]); return undefined; }
    let off = false;
    fetchProfileGameRows(uid)
      .then((r) => { if (!off) setOcGames((Array.isArray(r) ? r : []).filter((x) => Array.isArray(x.sans) && x.sans.length > 0).map((x) => profileGameRowToGame(x, username))); })
      .catch(() => { if (!off) setOcGames([]); });
    return () => { off = true; };
  }, [myView, uid]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [myTimeFilter, setMyTimeFilter] = useState("all");
  const [myResult, setMyResult] = useState("all");   // all | win | draw | loss
  const [myRating, setMyRating] = useState(0);       // 두 선수 중 높은 쪽 레이팅 하한(0 = 전체)
  const [myPeriod, setMyPeriod] = useState(0);       // 최근 N일 이내(0 = 전체)
  const myLoading = myView === "cc" ? !!chesscom && chesscom.status === "loading" : ocGames === null;
  const myPool = useMemo(() => (myView === "cc" ? (chesscom && chesscom.status === "ready" ? chesscom.games : []) : (ocGames || [])), [myView, chesscom && chesscom.games, chesscom && chesscom.status, ocGames]);
  const myPath = [...sans, san];
  // 이 수까지 진행된 내 대국(필터 전) — 필터는 이 위에서 걸린다. 마스터 통계 대국과 같은 모양으로 바꿔 둔다.
  const myColor = ply % 2 === 0 ? "w" : "b";   // 이 수를 두는 쪽 — 내 통계는 내가 이 수를 둔 대국만(상대가 둔 대국은 제외)
  const myBase = useMemo(() => myPool.filter((g) => g.color === myColor && g.moves.length >= myPath.length && myPath.every((s2, i) => g.moves[i] === s2)).map(adaptMyGame).sort((a, c) => (c.endTime || 0) - (a.endTime || 0)), [myPool, sans.join(","), san, myColor]);   // eslint-disable-line react-hooks/exhaustive-deps
  const myGames = useMemo(() => {
    const now = Math.floor(Date.now() / 1000);
    return myBase.filter((g) => (myTimeFilter === "all" || g.timeClass === myTimeFilter) && (myResult === "all" || g.result === myResult)
      && (!myRating || Math.max((g.white && g.white.rating) || 0, (g.black && g.black.rating) || 0) >= myRating) && (!myPeriod || (g.endTime || 0) >= now - myPeriod * 86400));
  }, [myBase, myTimeFilter, myResult, myRating, myPeriod]);
  const mySummary = useMemo(() => {
    // 내 통계는 한쪽 진영(내가 둔 쪽) 기준이라 승·무·패를 그대로 센다(w=승리, d=무승부, b=패배).
    const base = summarizeForStats(myGames, ply, MONTH_BUCKET);
    let w = 0, d = 0, b = 0;
    for (const g of myGames) { if (g.result === "win") w++; else if (g.result === "loss") b++; else d++; }
    // 표본이 없어도 차트 틀은 보이게 — 달 라벨만 있는 빈 칸 8개(이번 달까지)
    let trend = base.trend;
    if (!trend.length) { const nowD = new Date(), nowK = nowD.getFullYear() * 12 + nowD.getMonth(); trend = Array.from({ length: 8 }, (_, i) => { const k = nowK - 7 + i; return { k, label: MONTH_BUCKET.label(k), n: 0, pct: null }; }); }
    return { ...base, trend, w, d, b, n: w + d + b };
  }, [myGames, ply]);
  // 채택률 — 이 수 다음에 내가(또는 상대가) 둔 수별 판수와 백·무·흑 결과(필터 적용 후).
  const myMoves = useMemo(() => {
    const by = new Map();
    for (const g of myGames) { const nx = g.moves[myPath.length]; if (!nx) continue; const x = by.get(nx) || { san: nx, white: 0, draws: 0, black: 0 }; if (g.result === "win") x.white++; else if (g.result === "loss") x.black++; else x.draws++; by.set(nx, x); }
    return [...by.values()].sort((a, c) => (c.white + c.draws + c.black) - (a.white + a.draws + a.black));
  }, [myGames]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 유저 통계·마스터 통계의 첫 대국 줄이 같은 y좌표에서 시작하도록, 더 위에 있는 쪽 기준으로 아래쪽 페이지에 여백을 넣는다(매 렌더 뒤 한 번 재서 바뀐 만큼만 반영).
  const spUser = useRef(null), spMaster = useRef(null), padsRef = useRef([0, 0]);
  const [pads, setPads] = useState([0, 0]);
  // (v0.8.0 렉 수정, check-render-perf) 예전엔 매 렌더 뒤 위치를 바로 읽어(강제 레이아웃) 엔진 갱신마다 레이아웃을 한 번 더 계산했다.
  //  이제 두 페이지·여백 칸의 크기가 바뀔 때만(ResizeObserver 알림 = 레이아웃이 끝난 뒤) 다시 잰다. 관찰 대상이 바뀌면 다시 건다.
  const padObsRef = useRef({ els: [null, null], ro: null });
  useEffect(() => () => { const o = padObsRef.current; if (o.ro) o.ro.disconnect(); }, []);
  useEffect(() => {
    const els = [spUser.current, spMaster.current], o = padObsRef.current;
    if (els[0] === o.els[0] && els[1] === o.els[1]) return;
    if (o.ro) { o.ro.disconnect(); o.ro = null; }
    o.els = els;
    if (!els[0] || !els[1] || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const nat = els.map((el) => { const pg = el.closest("[data-fp-page]"); return pg ? el.getBoundingClientRect().top - pg.getBoundingClientRect().top : 0; });   // 여백 칸의 위쪽 = 여백을 넣기 전 대국 목록의 시작 높이
    const target = Math.max(nat[0], nat[1]), next = [Math.round(target - nat[0]), Math.round(target - nat[1])];
    if (next[0] !== padsRef.current[0] || next[1] !== padsRef.current[1]) { padsRef.current = next; setPads(next); }
    };
    o.ro = new ResizeObserver(measure);
    // 여백 칸 위에 있는 내용(같은 페이지 안의 앞 형제들, 조상 쪽 앞 형제들)의 크기가 바뀌면 여백 칸의 높이(위치)가 바뀌므로 그것들을 관찰한다
    //  (페이지 자체는 가로 flex에서 가장 긴 페이지 높이로 늘어나 있어 내용이 바뀌어도 크기가 안 바뀔 수 있다).
    els.forEach((el) => {
      o.ro.observe(el);   // 처음 한 번 재기(관찰을 시작하면 알림이 한 번 온다)
      const pg = el.closest("[data-fp-page]"); let x = el, n = 0;
      while (x && x !== pg && n < 60) { for (let sib = x.previousElementSibling; sib && n < 60; sib = sib.previousElementSibling, n++) o.ro.observe(sib); x = x.parentElement; }
    });
  });
  const MY_GAMES_PAGE_SIZE = 10;
  const [myGamesPage, setMyGamesPage] = useState(0);
  useEffect(() => { setMyGamesPage(0); }, [sans.join(","), san, myView, myTimeFilter, myResult, myRating, myPeriod]);
  const myGamesPageCount = Math.max(1, Math.ceil(myGames.length / MY_GAMES_PAGE_SIZE));
  const myGamesPageItems = myGames.slice(myGamesPage * MY_GAMES_PAGE_SIZE, myGamesPage * MY_GAMES_PAGE_SIZE + MY_GAMES_PAGE_SIZE);
  // (버그 보충) 레이팅 증감치 — 같은 타임클래스(rapid/blitz/bullet 등)끼리 시간순으로 정렬해, 바로
  // 직전 대국 대비 이번 대국에서의 내 레이팅 변화량을 미리 계산해 둔다(레이팅 풀이 다르면 의미가
  // 없으므로 클래스별로 나눠서 비교). chess.com API가 대국별 레이팅을 주므로 별도 요청 없이 계산 가능.
  const ratingChanges = useMemo(() => (chesscom && chesscom.status === "ready" ? computeRatingChanges(chesscom.games) : new Map()), [chesscom && chesscom.games, chesscom && chesscom.status]);
  const fmtGameDate = (t) => { if (!t) return ""; const d = new Date(t * 1000); return d.getFullYear() + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + String(d.getDate()).padStart(2, "0"); };
  // (버그 보충) 마스터 대국 정렬(최신순/레이팅순) + 페이지네이션. 처음 20개를 보여주고, 페이지를
  // 넘기면 나머지 매칭 대국을 계속 보여준다 — masterGames는 이미 fetchAllMasterGames가 전부
  // 불러와 둔 배열이라(build-master-games.mjs가 더 이상 노드당 상한을 두지 않음) 페이지를 넘길 때
  // 추가 네트워크 요청 없이 그대로 슬라이스만 바뀐다.
  const MASTER_PAGE_SIZE = 10;   // (v0.6.6, 사용자 요청) 10판씩 페이지로 나눠 보여준다
  const [masterSort, setMasterSort] = useState("default"); // default(원래 채택률순) | recent(최신순) | rating(레이팅순)
  const [masterPage, setMasterPage] = useState(0);
  // (기능) 마스터 이름 검색 — 백/흑 어느 쪽이든 이름에 검색어가 포함된 대국만 남긴다.
  // 입력창에 포커스가 있는 동안엔 실시간으로 일치하는 선수 이름을 추천해 보여준다.
  const [masterSearch, setMasterSearch] = useState("");
  const [masterSearchFocused, setMasterSearchFocused] = useState(false);
  // (v0.6.6, 사용자 요청) 필터 강화 — 결과·레이팅·연도 칩. 이 수 직후 진행 미리보기(펼침)와 통계 요약도 이 목록을 따른다.
  const [mResult, setMResult] = useState("all");   // all | w | d | b
  const [mRating, setMRating] = useState(0);       // 두 선수 중 높은 쪽 레이팅 하한(0 = 전체)
  const [mEra, setMEra] = useState(0);             // 이 연도 이후(0 = 전체)
  const [expandedMasterId, setExpandedMasterId] = useState(null);
  const [contMap, setContMap] = useState({});      // 대국 id → 수순(SAN 배열) | "loading" | "error"
  useEffect(() => { setExpandedMasterId(null); }, [sans.join(","), san]);
  useEffect(() => { setMasterPage(0); }, [sans.join(","), san, masterSort, masterSearch, mResult, mRating, mEra]);
  const toggleMasterGame = async (id) => {
    if (expandedMasterId === id) { setExpandedMasterId(null); return; }
    setExpandedMasterId(id);
    if (Array.isArray(contMap[id])) return;
    setContMap((m) => ({ ...m, [id]: "loading" }));
    try { const gs = await fetchAnyMasterGamePgn(id); setContMap((m) => ({ ...m, [id]: gs && gs.length ? gs : "error" })); } catch { setContMap((m) => ({ ...m, [id]: "error" })); }
  };
  const sortedMasterGames = useMemo(() => {
    // (v0.6.6, 사용자 요청) 최신순 — 같은 해 안에서도 날짜(월·일)까지 보고(대회 일정), 날짜가 같으면 레이팅이 높은 대국이 먼저.
    if (masterSort === "recent") return [...masterGames].sort((a, b) => masterDateKey(b) - masterDateKey(a) || masterMaxRating(b) - masterMaxRating(a) || masterMinRating(b) - masterMinRating(a));
    // 레이팅순 — 두 선수 중 높은 쪽 레이팅이 높은 순, 같으면 상대(낮은 쪽) 레이팅이 높은 순 — 가장 수준 높은 대국이 맨 위.
    if (masterSort === "rating") return [...masterGames].sort((a, b) => masterMaxRating(b) - masterMaxRating(a) || masterMinRating(b) - masterMinRating(a) || masterDateKey(b) - masterDateKey(a));
    return masterGames;
  }, [masterGames, masterSort]);
  // 검색창 추천어(자동완성)용 — 지금까지 불러온 마스터 대국에 등장하는 선수 이름을 모으되,
  // normalizePlayerKey로 같은 사람의 표기 차이(정식 이름/이니셜 등)를 하나로 묶고 그중 가장
  // 정보가 많은(긴) 표기 하나만 대표로 남긴다.
  const masterPlayerNames = useMemo(() => {
    const byKey = new Map();
    const consider = (name) => {
      if (!name) return;
      const key = normalizePlayerKey(name);
      const cur = byKey.get(key);
      if (!cur || name.length > cur.length) byKey.set(key, name);
    };
    for (const g of masterGames) {
      if (g.white) consider(g.white.name);
      if (g.black) consider(g.black.name);
    }
    // 추천 목록은 선수마다 { raw: 대표 원본 표기("Carlsen,M"), full: 풀네임("Magnus Carlsen") } 하나 — 국적 깃발·정보 줄은 원본 표기로 찾고, 같은 풀네임은 한 번만 나온다.
    const byFull = new Map();
    for (const raw of byKey.values()) { const full = fullPlayerName(raw); const cur = byFull.get(full); if (!cur || raw.length > cur.raw.length) byFull.set(full, { raw, full }); }
    return [...byFull.values()].sort((x, y) => x.full.localeCompare(y.full));
  }, [masterGames]);
  const masterSearchQuery = masterSearch.trim().toLowerCase();
  // 추천 목록에서 대표 이름 하나를 골라 클릭하면(예: "Carlsen, Magnus") 검색어와 표기가 다른
  // 같은 선수의 대국("Carlsen,M")은 부분 문자열로는 안 걸린다 — normalizePlayerKey가 같으면
  // (성 + 이름 이니셜 일치) 동일인으로 보고 함께 포함시킨다.
  const masterSearchKey = masterSearchQuery ? normalizePlayerKey(masterSearch) : "";
  const filteredMasterGames = useMemo(() => {
    let out = sortedMasterGames;
    if (masterSearchQuery) out = out.filter((g) => {
      const wName = (g.white && g.white.name) || "";
      const bName = (g.black && g.black.name) || "";
      if (wName.toLowerCase().includes(masterSearchQuery) || bName.toLowerCase().includes(masterSearchQuery) || (g.event || "").toLowerCase().includes(masterSearchQuery)) return true;
      if (fullPlayerName(wName).toLowerCase().includes(masterSearchQuery) || fullPlayerName(bName).toLowerCase().includes(masterSearchQuery)) return true;
      return masterSearchKey && (normalizePlayerKey(wName) === masterSearchKey || normalizePlayerKey(bName) === masterSearchKey);
    });
    if (mResult !== "all") out = out.filter((g) => masterResultOf(g) === mResult);
    if (mRating) out = out.filter((g) => masterMaxRating(g) >= mRating);
    // 연도: 1 = 2000년 이전(~2000), 2000/2010/2020 = 해당 연대(2000s 등)
    if (mEra === 1) out = out.filter((g) => g.year && g.year < 2000);
    else if (mEra) out = out.filter((g) => (g.year || 0) >= mEra && (g.year || 0) < mEra + 10);
    return out;
  }, [sortedMasterGames, masterSearchQuery, masterSearchKey, mResult, mRating, mEra]);
  const masterFiltersOn = !!masterSearchQuery || mResult !== "all" || !!mRating || !!mEra;
  // 통계 요약 — 필터가 없고 Lichess 마스터 DB 전체 집계가 있으면 그 값(표본이 가장 큼), 아니면 지금 표시 중인 대국 기준.
  const masterSummary = useMemo(() => {
    const lt = masterStats ? masterStats.white + masterStats.draws + masterStats.black : 0;
    const base = summarizeForStats(filteredMasterGames, ply, DECADE_BUCKET);
    if (!masterFiltersOn && lt > 0) return { ...base, w: masterStats.white, d: masterStats.draws, b: masterStats.black, n: lt, full: true };
    return { ...base, full: false };
  }, [masterStats, masterFiltersOn, filteredMasterGames, ply]);
  // 채택률 — 필터가 없으면 Lichess 마스터 DB 전체 집계, 필터가 있으면 걸러진 대국의 다음 수로 직접 센다(표본이 있으면 필터를 걸어도 항상 보인다).
  const masterMoves = useMemo(() => {
    if (!masterFiltersOn && masterStats && masterStats.moves) return masterStats.moves;
    const by = new Map();
    for (const g of filteredMasterGames) { if (!g.nextSan) continue; const x = by.get(g.nextSan) || { san: g.nextSan, white: 0, draws: 0, black: 0 }; const r = masterResultOf(g); if (r === "w") x.white++; else if (r === "b") x.black++; else x.draws++; by.set(g.nextSan, x); }
    return [...by.values()].sort((a, c) => (c.white + c.draws + c.black) - (a.white + a.draws + a.black));
  }, [masterFiltersOn, masterStats, filteredMasterGames]);
  const masterSuggestions = useMemo(() => {
    if (!masterSearchQuery) return [];
    // 학습 탭 마스터 스타일 비교 검색과 같은 규칙(src/lib/masterNameSearch.js) — 개수 제한 없음.
    return rankMasterMatches(masterPlayerNames, masterSearch, (x) => x.full, (x) => x.raw);
  }, [masterPlayerNames, masterSearchQuery, masterSearch]);
  // (v0.6.6, 사용자 요청) 판수 제한·페이지 넘김 없이 필터에 맞는 대국을 전부 한 목록으로 보여준다.
  const masterPageCount = Math.max(1, Math.ceil(filteredMasterGames.length / MASTER_PAGE_SIZE));
  const masterPageItems = filteredMasterGames.slice(masterPage * MASTER_PAGE_SIZE, masterPage * MASTER_PAGE_SIZE + MASTER_PAGE_SIZE);
  const handleOpenGame = async (id, atPly) => {
    if (!onOpenMasterGame || openingGameId) return;
    setOpeningGameId(id); setGameOpenError(false);
    try { await onOpenMasterGame(id, atPly); } catch (e) { console.error("마스터 대국 열기 실패:", e); setGameOpenError(true); } finally { setOpeningGameId(null); }
  };
  // (v0.2.1 기능) chess.com 통계의 "보기"+초록 리뷰 버튼 쌍과 동일하게, 마스터 대국도 목록에서
  // 바로 /review로 진입할 수 있게 한다 — "보기"(handleOpenGame)와 별개 상태로 바쁨/에러를 추적한다.
  const [reviewingGameId, setReviewingGameId] = useState(null);
  const [reviewOpenError, setReviewOpenError] = useState(false);
  const handleReviewGame = async (g) => {
    if (!onOpenMasterGameReview || reviewingGameId) return;
    setReviewingGameId(g.id); setReviewOpenError(false);
    try { await onOpenMasterGameReview(g); } catch (e) { console.error("마스터 대국 리뷰 열기 실패:", e); setReviewOpenError(true); } finally { setReviewingGameId(null); }
  };
  return (
    <div style={wide ? { display: "grid", gridTemplateColumns: "minmax(0," + Math.max(focusBoardPx, 420) + "px) minmax(0,1fr)", gap: 28, alignItems: "stretch", height: "calc(100vh - 78px)" } : undefined}>
      <CustomScroll enabled={wide} style={wide ? { minHeight: 0 } : undefined} contentStyle={wide ? { paddingRight: 12 } : undefined}>
      <div className="flex items-center justify-between" style={{ marginBottom: 10, gap: 8 }}>
        <button onClick={onBack} className="press" title={t("집중 분석 종료")} style={{ width: 36, height: 36, borderRadius: 10, background: T.ebony2, color: T.ivoryHi, border: "1px solid #000", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}><ArrowLeft size={18} /></button>
        {/* (v0.6.6, 사용자 요청) 분석 탭 메인의 기보를 가져와 집중 분석 안에서 지나온 경로를 기록하고, 수를 눌러 그 시점으로 자유롭게 이동한다. */}
        <div style={{ flex: 1, minWidth: 0, display: "flex" }}><SequenceBar sans={lineSafe.slice(0, curIdx + 1)} future={lineSafe.slice(curIdx + 1)} onJump={(k) => onJump && onJump(lineSafe.slice(0, k - 1), lineSafe[k - 1], { replace: true })} font={SITE_FONT} /></div>
        <div className="flex items-center gap-2" style={{ flexShrink: 0 }}>
          {(canEdit || canAdd) && !isTheory && <button onClick={addAsTheory} className="press" title={t("이론 수로 추가")} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 13px", borderRadius: 10, background: T.ebony2, color: T.brassHi, fontWeight: 800, fontSize: 12.5, border: "1px solid #000", cursor: "pointer" }}>{tx("{0} 이론 수로 추가", <Book size={14} />)}</button>}
          {/* (18차 UX8) 이 수가 이론 수라면 개발자 모드에서 삭제(비이론화) 가능 — 추가 버튼과 동일 레이아웃 */}
          {canEdit && isTheory && <button onClick={toggleUnbook} className="press" title={t("이론 수에서 삭제")} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 13px", borderRadius: 10, background: T.ebony2, color: "#F4A8A8", fontWeight: 800, fontSize: 12.5, border: "1px solid #000", cursor: "pointer" }}>{tx("{0} 이론 수에서 삭제", <Trash2 size={14} />)}</button>}
        </div>
      </div>
      {/* (v0.6.6, 사용자 요청) 헤더: 아이콘 · 수(크게) + 그 아래 수 이름(이름이 없으면 오프닝 이름이 있는 가장 가까운 앞 수의 이름) · 평가치·등급 · 퍼즐 만들기 버튼(우측) */}
      <div className="flex items-center gap-3" style={{ marginBottom: 12 }}>
        <CircleBadge kind={kind} big descOnClick />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: SEQ_FONT, fontSize: 30, fontWeight: 800, color: T.ivoryHi, lineHeight: 1.05, textShadow: "0 1px 2px rgba(0,0,0,.5)" }}>{moveNumber(ply)}{m.san}</div>
          <div style={{ marginTop: 3, fontSize: 15, color: T.brassHi, fontWeight: 800, lineHeight: 1.25 }}>{dispName || "\u00A0"}</div>
          <div className="flex items-center gap-2 flex-wrap" style={{ marginTop: 3 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: T.ivory }}>{evTxt || (kind === "book" ? t("이론") : "-")}</div>
            <div style={{ fontSize: 12, fontWeight: 800, color: T.ivory }}>{QLABEL[kind]}</div>
          </div>
          {/* (v0.6.6, 사용자 요청) 수 키워드는 평가치 바로 아래, 평가치·수 이름과 같은 왼쪽 선에 둔다(누르면 설명 말풍선) */}
          <div style={{ marginTop: 6, minHeight: 22 }}><KeywordScroll kws={focusKws} /></div>
        </div>
        {wizardSeed && onOpenPuzzleWizard && (
          <button onClick={() => onOpenPuzzleWizard(wizardSeed)} className="press" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 15px", borderRadius: 10, background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", fontWeight: 800, fontSize: 13, border: "none", cursor: "pointer", boxShadow: "0 3px 0 #7A5E22", flexShrink: 0 }}>
            <Pencil size={14} /> {existingPuzzle && existingPuzzle.tree ? t("퍼즐 풀기") : t("퍼즐 만들기")}
          </button>
        )}
      </div>
      {/* (v0.6.6, 사용자 요청) 보드는 분석 탭 메인 보드와 같은 크기 */}
      <div style={{ display: "flex", justifyContent: "center" }}><AnimatedMove sans={sans} san={san} size={focusBoardPx} extraArrows={extraArrows} /></div>
      </CustomScroll>
      <FocusPages wide={wide} labels={[t("탐색"), t("유저 통계"), t("마스터 통계"), t("커뮤니티")]} pages={[
        <div>{nextMovesPanel}</div>,
        <>
      {/* (v0.6.6, 사용자 요청) 내 통계 — 우상단 토글로 chess.com / OpenChess 대국을 나눠 보고, 마스터 통계와 같은 요약(승률·채택률·승점 획득 확률)·필터·대국 목록 디자인을 쓴다. */}
      <div style={{ background: T.paper, border: "1px solid " + T.brass, borderRadius: 12, padding: 13 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 8, gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 800, color: T.ink }}>{t("내 통계")}</span>
          <StatsViewToggle value={myView} onChange={setMyView} />
        </div>
        {myView === "cc" && (!chesscom || chesscom.status === "idle") ? <p style={{ fontSize: 12, color: T.inkSoft }}>{t("설정에서 chess.com 계정을 연동하면 이 수의 내 대국과 통계 표시")}</p>
          : myView === "cc" && chesscom.status === "error" ? <p style={{ fontSize: 12, color: T.blunder }}>{t("기보 로드 실패. 계정 확인 필요")}</p>
            : (
              <div>
                <StatsSummaryCard loading={myLoading} summary={mySummary} title={t("내 승률")} moves={myMoves} onPickMove={(mvSan) => onJump && onJump([...sans, san], mvSan)} ply={ply} mine forceShow />
                {!myLoading && <StatsFilterRows rows={[
                  [t("시간"), [["all", t("전체")], ["rapid", t("래피드")], ["blitz", t("블리츠")], ["bullet", t("불릿")]], myTimeFilter, setMyTimeFilter],
                  [t("결과"), [["all", t("전체")], ["win", t("승리")], ["draw", t("무승부")], ["loss", t("패배")]], myResult, setMyResult],
                  [t("레이팅"), [[0, t("전체")], [1000, "1000+"], [1500, "1500+"], [2000, "2000+"], [2500, "2500+"]], myRating, setMyRating],
                  [t("기간"), [[0, t("전체")], [365, t("1년 이내")], [30, t("1달 이내")], [7, t("1주 이내")], [1, t("1일 이내")]], myPeriod, setMyPeriod],
                ]} />}
                <div style={{ height: 8 }} />
                <div ref={spUser} data-fp-spacer="user" style={{ height: pads[0] }} />   {/* 마스터 통계의 첫 대국과 y좌표를 맞추는 여백 */}
                {myLoading ? null
                  : myBase.length === 0 ? <p style={{ fontSize: 12, color: T.inkSoft }}>{t("최근 대국 없음")}</p>
                  : myGames.length === 0 ? <p style={{ fontSize: 12, color: T.inkSoft }}>{t("조건에 맞는 결과 없음")}</p>
                  : <>
                    {myGamesPageItems.map((g) => <UserGameRow key={g.id || g.endTime + g.moves.length} g={g} ratingChange={myView === "cc" ? ratingChanges.get(g._orig) : g._delta} onOpenMyGame={onOpenMyGame} onOpenMyGameAnalyze={onOpenMyGameAnalyze} />)}
                    <ListPager page={myGamesPage} setPage={setMyGamesPage} pageCount={myGamesPageCount} />
                  </>}
              </div>
            )}
      </div>
      {/* (v0.7.8, 사용자 요청) 내 통계 아래 전체 통계 — Lichess 최고 레이팅·최근 대국을 OpenChess에 쌓아 보여 준다 */}
      <ExplorerStatsCard path={[...sans, san]} ply={ply} onPickMove={(mvSan) => onJump && onJump([...sans, san], mvSan)} onOpenGame={onOpenMyGame} onOpenReview={onOpenMyGameAnalyze} />
        </>,
        <>
      {/* 마스터 통계 — 클릭하면 집중분석을 종료하고 그 대국의 마지막 포지션 + 기보를 연다 (chess.com 통계 아래에 표시) */}
      <div style={{ background: T.paper, border: "1px solid #DCCBA8", borderRadius: 12, padding: 13 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
          <div className="flex items-center gap-2"><span style={{ fontSize: 12.5, fontWeight: 800, color: T.ink }}>{t("마스터 통계")}</span>
            {/* (v0.2.3 기능) 개발자 전용 — Lichess 마스터 DB에 없는 유명 대국을 직접 등록 */}
            {canAdd && <button onClick={() => setAddGameOpen(true)} className="press" title={t("마스터 대국 추가")} aria-label={t("마스터 대국 추가")} style={{ width: 20, height: 20, borderRadius: 6, border: "1px solid " + T.brass, background: "transparent", color: T.brass, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 900, lineHeight: 1, padding: 0 }}>+</button>}
          </div>
          {/* (버그 보충) 정렬 — 기본(채택률 순, API 원래 순서) / 최신순(연도) / 레이팅순(더 높은 쪽 레이팅) */}
          {masterGames.length > 1 && (
            <div className="inline-flex" style={{ borderRadius: 8, background: "rgba(0,0,0,.06)", padding: 2, gap: 2 }}>
              {[["default", t("기본")], ["recent", t("최신순")], ["rating", t("레이팅순")]].map(([k, label]) => (
                <button key={k} onClick={() => setMasterSort(k)} className="press" style={{ fontSize: 11.5, fontWeight: 800, padding: "3px 7px", borderRadius: 6, border: "none", cursor: "pointer", background: masterSort === k ? T.brass : "transparent", color: masterSort === k ? "#241509" : T.inkSoft }}>{label}</button>
              ))}
            </div>
          )}
        </div>
        {/* (v0.6.6, 사용자 요청) 통계 요약 — 백·무·흑 비율, 채택률(선택된 수), 승점 획득 확률. 불러오는 동안은 같은 모양의 뼈대가 위에서부터 하나씩 그려지고, 데이터가 오면 실제 요소가 위에서부터 하나씩 그려진다. */}
        <StatsSummaryCard loading={loadingMasterGames} summary={masterSummary} title={t("마스터 승률")} moves={masterMoves} onPickMove={(mvSan) => onJump && onJump([...sans, san], mvSan)} ply={ply} />
        {/* (v0.6.6, 사용자 요청) 필터 — 결과·레이팅·연도 */}
        {masterGames.length > 1 && <StatsFilterRows rows={[
          [t("결과"), [["all", t("전체")], ["w", t("백 승")], ["d", t("무승부")], ["b", t("흑 승")]], mResult, setMResult],
          [t("레이팅"), [[0, t("전체")], [2500, "2500+"], [2600, "2600+"], [2700, "2700+"], [2800, "2800+"]], mRating, setMRating],
          [t("연도"), [[0, t("전체")], [1, "~2000"], [2000, "2000s"], [2010, "2010s"], [2020, "2020s"]], mEra, setMEra],
        ]} />}
        {/* (기능) 마스터 이름 검색 — 백/흑 어느 쪽 이름에든 검색어가 포함된 대국만 남긴다.
            포커스 중이고 입력이 있으면 일치하는 선수 이름을 실시간으로 추천해 보여준다. */}
        {/* (v0.8.0) 1.e4처럼 대국이 아주 많은 수순은 휴대폰에서도 바로 뜨도록 연대별 고레이팅 대표 대국만 받는다(통계 숫자는 전체 기준) */}
        {masterSample && (
          <div style={{ marginTop: 10, fontSize: 11, fontWeight: 700, color: T.inkSoft, fontFamily: SITE_FONT }}>{t("대국이 많아 연대별 대표 대국 {0}판만 표시. 전체 {1}판", masterSample.shown.toLocaleString(), masterSample.total.toLocaleString())}</div>
        )}
        {masterGames.length > 1 && (
          <div style={{ position: "relative", marginTop: 10, marginBottom: 10 }}>
            <input value={masterSearch} onChange={(e) => setMasterSearch(e.target.value)}
              onFocus={() => setMasterSearchFocused(true)} onBlur={() => setMasterSearchFocused(false)}
              placeholder={t("선수, 대회 이름으로 검색…")} style={{ width: "100%", boxSizing: "border-box", padding: "7px 10px", borderRadius: 8, border: "1px solid #C9B58C", background: "#fff", color: T.ink, fontSize: 12 }} />
            {masterSearchFocused && masterSuggestions.length > 0 && (
              <div style={searchDropStyle}>
                {masterSuggestions.map((x) => <SearchResultRow key={x.full} tag="master" tagLabel={t("마스터")} flag={masterFlag(x.raw)} title={x.full} sub={masterInfoLine(x.raw)} onClick={() => setMasterSearch(x.full)} />)}
              </div>
            )}
          </div>
        )}
        <div ref={spMaster} data-fp-spacer="master" style={{ height: pads[1] }} />   {/* 유저 통계의 첫 대국과 y좌표를 맞추는 여백 */}
        {loadingMasterGames ? null
          : masterGamesError ? (
            <p style={{ fontSize: 12, color: T.inkSoft }}>{t("마스터 대국 로드 실패")}{" "}<button onClick={onRetryMasterGames} className="press" style={{ fontSize: 11.5, fontWeight: 800, padding: "2px 8px", borderRadius: 6, border: "1px solid " + T.brass, background: "transparent", color: T.brass, cursor: "pointer", marginLeft: 4 }}>{t("다시 시도")}</button></p>
          )
          : masterGames.length === 0 ? <p style={{ fontSize: 12, color: T.inkSoft }}>{t("일치하는 마스터 대국 없음")}</p>
          : filteredMasterGames.length === 0 ? <p style={{ fontSize: 12, color: T.inkSoft }}>"{tx("{0}\" 검색 결과 없음", masterSearch.trim())}</p>
            : (<>
            {masterPageItems.map((g) => (
              <React.Fragment key={g.id}>
              <div onClick={() => toggleMasterGame(g.id)} role="button" aria-expanded={expandedMasterId === g.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 2px", borderTop: "1px solid #E4D5B6", cursor: "pointer", opacity: ((openingGameId && openingGameId !== g.id) || (reviewingGameId && reviewingGameId !== g.id)) ? 0.5 : 1 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  {/* 결과(1–0)는 예전처럼 오른쪽 끝에 두되, 세로로는 백 줄과 흑 줄 사이 가운데 */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                      <MasterPlayerLine side="w" name={g.white && g.white.name} rating={g.white && g.white.rating} winner={g.winner === "white"} />
                      <MasterPlayerLine side="b" name={g.black && g.black.name} rating={g.black && g.black.rating} winner={g.winner === "black"} />
                    </div>
                    <span style={{ flexShrink: 0, whiteSpace: "nowrap", marginRight: 12, fontWeight: 800, fontSize: 12.5, fontFamily: SITE_FONT, color: g.winner === "white" ? T.best : g.winner === "black" ? T.blunder : T.inkSoft }}>{g.winner === "white" ? "1–0" : g.winner === "black" ? "0–1" : "0.5–0.5"}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: T.inkSoft, marginTop: 2 }}>{g.date || g.year}{g.event ? ", " : ""}{g.event ? (() => { const tg = tournamentOfEvent(g.event, g.year); return tg && onOpenTournament
                      ? <a role="link" tabIndex={0} title={t("도감 마스터 트리에서 이 대회 보기")} onClick={(e) => { e.stopPropagation(); onOpenTournament(tg); }} onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onOpenTournament(tg); } }} style={{ color: "#2E9BD6", textDecoration: "underline", cursor: "pointer" }}>{g.event}</a>
                      : g.event; })() : null}{openingGameId === g.id ? t(", 기보를 불러오는 중…") : reviewingGameId === g.id ? t(", 리뷰를 여는 중…") : ""}</div>
                </div>
                <div className="flex items-center gap-2" style={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                  {/* (18차 UX8) "보기" 버튼 — 전체 기보를 불러오되, 집중분석에서 보던 수부터 보드에 표기 */}
                  <button onClick={() => handleOpenGame(g.id)} disabled={!!openingGameId || !!reviewingGameId} aria-label={t("대국 보기")} title={t("대국 보기")} className="press" style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 8, background: T.ebony2, color: T.brassHi, border: "1px solid #000", cursor: (openingGameId || reviewingGameId) ? "default" : "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Search size={13} /></button>
                  {/* (v0.2.1 기능) chess.com 통계와 동일한 초록 리뷰 버튼 — 이 마스터 대국을 곧바로 /review로 연다. */}
                  {onOpenMasterGameReview && <BestMoveJumpButton onClick={() => handleReviewGame(g)} disabled={!!openingGameId || !!reviewingGameId} />}
                </div>
              </div>
              {expandedMasterId === g.id && (() => {
                const gs = contMap[g.id];
                return (
                  <div style={{ margin: "0 0 6px" }}>
                    {gs === "loading" || gs == null ? <span style={{ fontSize: 11, color: T.inkSoft }}>{t("기보 불러오는 중…")}</span>
                      : gs === "error" ? <span style={{ fontSize: 11, color: T.blunder }}>{t("기보를 불러오지 못함")}</span>
                      : <MasterPgnBox sans={gs} focusPly={ply + 1} onPick={(n) => handleOpenGame(g.id, n)} />}
                  </div>
                );
              })()}
              </React.Fragment>
            ))}
            <ListPager page={masterPage} setPage={setMasterPage} pageCount={masterPageCount} jump={masterPageCount > 1000 ? 100 : masterPageCount > 100 ? 10 : 5} />
            </>)}
        {gameOpenError && <p style={{ fontSize: 11.5, color: T.blunder, marginTop: 6 }}>{t("기보 로드 실패. 잠시 후 다시 시도")}</p>}
        {reviewOpenError && <p style={{ fontSize: 11.5, color: T.blunder, marginTop: 6 }}>{t("리뷰 열기 실패. 잠시 후 다시 시도")}</p>}
      </div>
        </>,
        <>
        <div>
          {/* (v0.7.1, 사용자 요청) 해설 페이지 = 유저 댓글(MoveExplainBlock) + (v0.7.8) 커뮤니티 블록 — 그 수의 오프닝 이름(없으면 PGN 수순)으로 찾은 웹 검색 결과 + YouTube 영상 */}
          {/* (v0.7.9, 사용자 요청) 커뮤니티 블록을 댓글 블록 위로 */}
          {/* (v0.8.1, 사용자 요청) 웹 검색(커뮤니티) 블록은 줄이고 댓글 블록은 늘려 두 블록을 같은 높이(communityBoxH)로, 둘 다 안쪽 스크롤 */}
          <CommunityBlock sans={focusVideoSans} name={dispName || null} dev={!!canEdit} scrollH={communityBoxH(wide)} />
          <MoveExplainBlock moveKey={mkKey} canModerate={canEdit} uid={uid} username={username} noteCap={noteCap} onJump={onJump} scrollH={communityBoxH(wide)} />
        </div>
      {(canEdit || canAdd) && (
        <div style={{ background: "linear-gradient(180deg,#3A2516,#241509)", border: "1px solid " + T.brass, borderRadius: 12, padding: 12, marginTop: 12 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: devEdit ? 8 : 0 }}>
            <div className="flex items-center gap-2" style={{ color: T.brassHi, fontWeight: 800, fontSize: 12.5 }}>{tx("{0} 개발자 편집", <Crown size={14} />)}</div>
            {!devEdit && <div className="flex gap-2">
              <button onClick={openDevEdit} className="press" style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 7, border: "1px solid " + T.brass, background: "transparent", color: T.brassHi, cursor: "pointer" }}>{t("이름 변경")}</button>
              {canEdit && (m.book || isUnbooked(editKey, san)) && <button onClick={toggleUnbook} className="press" style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 7, border: "1px solid " + (isUnbooked(editKey, san) ? T.excellent : T.blunder), background: "transparent", color: isUnbooked(editKey, san) ? T.excellent : T.blunder, cursor: "pointer" }}>{isUnbooked(editKey, san) ? t("이론 수로 복구") : t("이론 수에서 삭제")}</button>}
            </div>}
          </div>
          {devEdit && (
            <div>
              <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder={t("수 이름 (예: 이탈리안 게임)")} style={{ width: "100%", fontSize: 12, padding: 8, borderRadius: 8, border: "1px solid #C9B58C", background: "#fff", color: T.ink, marginBottom: 8, boxSizing: "border-box" }} />
              <div className="flex gap-2">
                <button onClick={saveMeta} className="press" style={{ fontSize: 11, fontWeight: 700, padding: "5px 12px", borderRadius: 7, border: "none", background: T.brass, color: "#241509", cursor: "pointer" }}>{t("저장")}</button>
                <button onClick={() => setDevEdit(false)} className="press" style={{ fontSize: 11, padding: "5px 12px", borderRadius: 7, border: "1px solid #C9B58C", background: "transparent", color: T.ivory, cursor: "pointer" }}>{t("취소")}</button>
              </div>
            </div>
          )}
        </div>
      )}
      {/* 응징 시퀀스(퍼즐) */}
      {punish && (
        <div style={{ background: "linear-gradient(180deg,#3A2516,#241509)", border: "1px solid " + T.brass, borderRadius: 12, padding: 13, marginTop: 12 }}>
          <div className="flex items-center gap-2" style={{ color: T.brassHi, fontWeight: 800, fontSize: 13, marginBottom: 6 }}>{tx("{0} 응징 시퀀스, 퍼즐로 저장됨", <Sparkles size={15} />)}</div>
          <p style={{ color: T.ivory, fontSize: 12.5, lineHeight: 1.55, marginBottom: 8 }}>{punish.why}</p>
          <ol style={{ margin: 0, paddingLeft: 18, color: T.ivory, fontSize: 12.5, lineHeight: 1.7 }}>{punish.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </div>
      )}
        </>,
      ]} />
      {addGameOpen && <AddMasterGameModal onClose={() => setAddGameOpen(false)} onSaved={onRetryMasterGames} />}
    </div>
  );
}
/* ============================================================ 분석 탭 ============================================================ */
function mascotFor(sans, san) {
  const n = snapNode([...sans, san]); const om = n && n.opening ? n.opening.name : null;
  if (om) return t("{0} 라인 진입. 보드에서 직접 두며 확인", (om));
  return t("{0} 보드에서 자유롭게 탐구", (moveNumber(sans.length) + san));
}
// (18차 기능4) 수 추천 블록의 "추천 이유"를 개발자 모드에서 직접 편집(비우면 자동 문구로 복귀).
function RecommendReasonEditor({ sentKey, bumpContent }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  useEffect(() => { setEditing(false); }, [sentKey]);
  const save = async () => {
    if (!CONTENT.recommends) CONTENT.recommends = {};
    const t = draft.trim();
    if (t) CONTENT.recommends[sentKey] = t; else delete CONTENT.recommends[sentKey];
    await bumpContent(); setEditing(false); setDraft("");
  };
  if (!editing) return <button onClick={() => { setDraft(recommendReasonFor(sentKey) || ""); setEditing(true); }} className="press" style={{ marginTop: 8, fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 7, border: "1px solid " + T.brass, background: "transparent", color: "#8A6A18", cursor: "pointer" }}>{t("✎ 추천 이유 편집")}</button>;
  return (
    <div style={{ marginTop: 8 }}>
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} placeholder={t("추천 이유 (비우면 자동)")} style={{ width: "100%", fontSize: 12, padding: 8, borderRadius: 8, border: "1px solid #C9B58C", background: "#fff", color: T.ink, boxSizing: "border-box" }} />
      <div className="flex gap-2" style={{ marginTop: 5 }}>
        <button onClick={save} className="press" style={{ fontSize: 11, fontWeight: 700, padding: "4px 11px", borderRadius: 7, border: "none", background: T.brass, color: "#241509", cursor: "pointer" }}>{t("저장")}</button>
        <button onClick={() => setEditing(false)} className="press" style={{ fontSize: 11, padding: "4px 11px", borderRadius: 7, border: "1px solid #C9B58C", background: "transparent", color: T.inkSoft, cursor: "pointer" }}>{t("취소")}</button>
      </div>
    </div>
  );
}
// (v0.6.6, 사용자 요청) 말풍선 본문은 고정 높이(3줄)로 두고, 넘치면 잘리는 경계에 "…"와 오른쪽 회색 "자세히 보기"를 띄운다. 눌러야만 아래로 늘어나고,
// resetKey(포지션)가 바뀌면 다시 고정 크기로 접힌다(새로고침하면 당연히 접힌 상태).
function ClampText({ children, resetKey, lines = 3, lineH = 20, padRight = 40 }) {
  const [open, setOpen] = useState(false), [over, setOver] = useState(false);
  const ref = useRef(null);
  useEffect(() => { setOpen(false); }, [resetKey]);
  // (v0.8.0 렉 수정) 넘침 검사는 ResizeObserver 알림 안에서만 한다 — 안쪽 글 상자(inner)의 실제 높이가 바뀔 때만 알림이 오고,
  //  알림은 브라우저가 레이아웃을 마친 뒤라 강제 레이아웃이 없다. 예전엔 children(매번 새 JSX)을 의존성으로 둔 layout effect에서
  //  scrollHeight를 읽어, 분석 탭이 엔진 갱신으로 다시 그려질 때마다 레이아웃을 강제로 다시 계산했다(휴대폰 렉의 한 원인).
  const innerRef = useRef(null);
  useEffect(() => {
    const inner = innerRef.current;
    if (!inner) return undefined;
    const limit = lines * lineH + 1;
    if (typeof ResizeObserver === "undefined") { setOver(inner.offsetHeight > limit); return undefined; }
    const ro = new ResizeObserver((entries) => { const e = entries[entries.length - 1]; setOver(e.contentRect.height > limit); });
    ro.observe(inner);
    return () => ro.disconnect();
  }, [lines, lineH]);
  return (
    <div style={{ position: "relative", paddingRight: padRight }}>
      <p ref={ref} style={{ fontSize: 12.5, color: T.ink, fontWeight: 600, lineHeight: lineH + "px", margin: 0, ...(open ? null : { height: lines * lineH, overflow: "hidden" }) }}><span ref={innerRef} style={{ display: "block" }}>{children}</span></p>
      {!open && over && (
        <button onClick={() => setOpen(true)} className="press" style={{ position: "absolute", right: padRight, bottom: 0, height: lineH, paddingLeft: 22, border: "none", cursor: "pointer", fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", whiteSpace: "nowrap", color: T.ink, background: "linear-gradient(to right, rgba(247,240,222,0), " + T.paper + " 22px)" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#9A8F7C" }}>{t("자세히 보기")}</span>
        </button>
      )}
    </div>
  );
}
function BranchBanner({ sentKey, canEdit, canAdd, bumpContent }) {
  const reason = branchFor(sentKey);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  useEffect(() => { setEditing(false); }, [sentKey]);
  const save = async () => { if (!CONTENT.branches18) CONTENT.branches18 = {}; CONTENT.branches18[sentKey] = draft.trim() || t("주요 분기점"); await bumpContent(); setEditing(false); setDraft(""); };
  const remove = async () => { if (CONTENT.branches18) delete CONTENT.branches18[sentKey]; await bumpContent(); };
  if (!reason && !editing) {
    if (canEdit || canAdd) return <button onClick={() => { setDraft(""); setEditing(true); }} className="press" style={{ marginBottom: 12, fontSize: 11.5, fontWeight: 700, padding: "6px 12px", borderRadius: 9, border: "1px dashed " + T.brass, background: "transparent", color: T.brassHi, cursor: "pointer" }}>{t("+ 주요 분기점으로 지정")}</button>;
    return null;
  }
  if (editing) return (
    <div style={{ background: "linear-gradient(180deg,#3A2516,#241509)", borderRadius: 12, padding: 12, border: "1px solid " + T.brass, marginBottom: 12 }}>
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} placeholder={t("분기점 설명")} style={{ width: "100%", fontSize: 12, padding: 8, borderRadius: 8, border: "1px solid #C9B58C", background: "#fff", color: T.ink, boxSizing: "border-box" }} />
      <div className="flex gap-2" style={{ marginTop: 6 }}><button onClick={save} className="press" style={{ fontSize: 11, fontWeight: 700, padding: "5px 12px", borderRadius: 7, border: "none", background: T.brass, color: "#241509", cursor: "pointer" }}>{t("저장")}</button><button onClick={() => setEditing(false)} className="press" style={{ fontSize: 11, padding: "5px 12px", borderRadius: 7, border: "1px solid #C9B58C", background: "transparent", color: T.ivory, cursor: "pointer" }}>{t("취소")}</button></div>
    </div>
  );
  return (
    <div style={{ background: "linear-gradient(180deg,#3A2516,#241509)", borderRadius: 12, padding: "11px 14px", border: "1px solid " + T.brass, marginBottom: 12 }}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2" style={{ color: T.brassHi, fontSize: 13, fontWeight: 800 }}>{tx("{0} 주요 분기점", <Sparkles size={15} />)}</div>
        {canEdit && <div className="flex gap-2"><button onClick={() => { setDraft(reason); setEditing(true); }} className="press" style={{ fontSize: 11.5, padding: "2px 7px", borderRadius: 6, border: "1px solid " + T.brass, background: "transparent", color: T.brassHi, cursor: "pointer" }}>{t("편집")}</button><button onClick={remove} className="press" style={{ fontSize: 11.5, padding: "2px 7px", borderRadius: 6, border: "1px solid " + T.blunder, background: "transparent", color: T.blunder, cursor: "pointer" }}>{t("해제")}</button></div>}
      </div>
      <p style={{ color: T.ivory, fontSize: 12.5, marginTop: 5, lineHeight: 1.55 }}>{reason}</p>
    </div>
  );
}
// (v0.2.3 성능) 이 depth(13)에서 사실상 항상 여유 있게 끝나는 movetime 안전망(analyzeGame의 movetime과
// 같은 종류일 뿐 정확도 손실이 아니다). 분석 탭(evalMoveKind)·리뷰 페이지(자유 탐색 판정) 양쪽이 같은
// 값을 공유해야 같은 위치·같은 수에 항상 같은 등급이 나온다 — 모듈 스코프 상수로 둔다.
const MOVETIME_MS = 260;
const LICHESS_NAV_DELAY_MS = 160;   // (v0.8.3) 수를 넘긴 뒤 이만큼 머물러야 캐시에 없는 Lichess 통계를 조회한다
// (v0.7.6, 사용자 요청) 데스크톱(두 칼럼, 1024px 이상)에서는 다음 수 블록을 위에서 6개만 보이는 높이로 자르고, 나머지는 그 영역 안에서만 도는 세로 스크롤로 본다.
// 높이는 7번째 블록의 위치(= 블록 6개 + 사이 간격)를 재서 정한다 — 블록 높이가 바뀌어도(평가치·키워드 로딩) ResizeObserver가 다시 잰다. 6개 이하면 자르지 않는다.
// 포지션이 바뀌면(resetKey) 맨 위로 되돌린다. 안쪽 스크롤이 끝나도 페이지가 대신 스크롤되지 않게 overscroll-behavior: contain. scripts/check-analysis-tiles.mjs가 검사한다.
export const MOVE_TILE_WINDOW = 6;
// (v0.8.1, 사용자 요청) 집중 분석 "커뮤니티" 페이지 — 웹 검색 블록과 댓글 블록의 같은 높이(각각 안쪽 스크롤)
//  데스크톱 2단(wide)은 오른쪽 열 안에 두 블록이 함께 보이도록 화면 높이를 반씩, 휴대폰은 한 블록이 화면 절반 남짓.
const communityBoxH = (wide) => (wide ? "max(260px, calc((100vh - 250px) / 2))" : "min(440px, 58vh)");
function MoveTileWindow({ enabled, resetKey, children }) {
  const ref = useRef(null);
  const [maxH, setMaxH] = useState(null);
  const [atEnd, setAtEnd] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) { setMaxH(null); return undefined; }
    const measure = () => {
      const kids = el.children;
      if (kids.length <= MOVE_TILE_WINDOW) { setMaxH(null); setAtEnd(true); return; }
      const h = kids[MOVE_TILE_WINDOW].offsetTop - kids[0].offsetTop;
      setMaxH(h > 0 ? h : null);
      setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) { ro.observe(el); for (const k of el.children) ro.observe(k); }
    const mo = typeof MutationObserver !== "undefined" ? new MutationObserver(() => { measure(); if (ro) for (const k of el.children) ro.observe(k); }) : null;
    if (mo) mo.observe(el, { childList: true });
    return () => { if (ro) ro.disconnect(); if (mo) mo.disconnect(); };
  }, [enabled]);
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, [resetKey]);
  if (!enabled) return <>{children}</>;
  return (
    <div style={{ position: "relative" }}>
      <BrassScrollStyle />
      <div ref={ref} className="oc-tile-window oc-brass-scroll" onScroll={(e) => { const el = e.currentTarget; setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 2); }}
        // (v0.8.0, 사용자 요청) 스크롤 상자 안에서 첫 수 블록의 퀘스트 배지(블록 왼쪽 위로 8px 튀어나옴)가 잘려 보이지 않던 문제 — 위·왼쪽에 여백을 두고 그만큼 바깥으로 당긴다
        style={{ position: "relative", maxHeight: maxH != null ? maxH + 10 : undefined, overflowY: maxH != null ? "auto" : "visible", overscrollBehavior: "contain", ...BRASS_SCROLLBAR, marginRight: maxH != null ? -10 : 0, paddingRight: maxH != null ? 10 : 0,
          ...(maxH != null ? { marginTop: -10, paddingTop: 10, marginLeft: -10, paddingLeft: 10 } : null) }}>
        {children}
      </div>
      <MoreBelowHint show={maxH != null && !atEnd} />
    </div>
  );
}

/* (v0.8.5) 저장된 기보 불러오기 카드 — 첫 몇 수와 수 개수, 마지막으로 본 시각. */
function RestoreOfferCard({ offer, onLoad, onDismiss }) {
  const all = [...(offer.sans || []), ...(offer.future || [])];
  const startColor = offer.fenRoot ? offer.fenRoot.turn : undefined;
  const head = all.slice(0, 6).map((san, i) => (i === 0 || (startColor === "b" ? i % 2 === 1 : i % 2 === 0) ? moveNumber(i, startColor) : "") + san).join(" ");
  const preview = (offer.fenRoot ? t("FEN 포지션") + (all.length ? ", " : "") : "") + head + (all.length > 6 ? " …" : "");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12, padding: "10px 10px 10px 12px", borderRadius: 12, background: "rgba(196,154,80,.12)", border: "1px solid rgba(196,154,80,.45)" }}>
      <button type="button" onClick={onLoad} className="press" style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10, padding: 0, border: "none", background: "transparent", cursor: "pointer", textAlign: "left", fontFamily: SITE_FONT }}>
        <span style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", background: T.ebony2, color: T.brassHi }}><BookOpen size={17} /></span>
        <span style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 900, color: T.brassHi }}>{t("저장된 기보 불러오기")}</span>
          <span style={{ fontSize: 11.5, color: T.ivory, opacity: 0.8, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{preview}{all.length ? ", " + t("{0}수", all.length) : ""}{offer.t ? ", " + relTime(new Date(offer.t).toISOString()) : ""}</span>
        </span>
      </button>
      <button type="button" onClick={onDismiss} className="press" aria-label={t("닫기")} title={t("닫기")} style={{ width: 30, height: 30, flexShrink: 0, borderRadius: 8, border: "1px solid rgba(255,255,255,.14)", background: "rgba(255,255,255,.06)", color: T.ivory, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={14} /></button>
    </div>
  );
}
export function AnalysisTab({ fenRoot = null, setFenRoot, onOpenTournament, engine, liveOn, onFocusActive, unlockOpening, chesscom, contentVer, canEdit, canAdd, bumpContent, sans, setSans, future, setFuture, extra, setExtra, focus, setFocus, puzzles, onOpenPuzzle, onOpenPuzzleWizard, onOpenReview, onOpenPlay, dailyQuest, uid, user, noteCap, onQuestBadgeClick, fenSeed, onConsumeFenSeed, restoreOffer = null, onLoadRestoreOffer, onDismissRestoreOffer }) {
  useActivity(focus || fenRoot || (sans && sans.length) ? "analysis" : null);   // 처음 화면이기도 해서, 수를 두거나 포지션을 열었을 때만
  const tileWindowOn = !useNarrow(1023);   // (v0.7.6) 데스크톱 두 칼럼 배치에서만 다음 수 블록 6개 창(MoveTileWindow)
  const tileLatestRef = useRef(null);
  const tileActs = useMemo(() => ({ click: (x) => tileLatestRef.current.click(x), focus: (x) => tileLatestRef.current.focus(x), quest: (x) => tileLatestRef.current.quest(x), puzzle: (x) => tileLatestRef.current.puzzle(x) }), []);
  // (20차 UI4) 오늘의 일일 퀘스트(오프닝 플레이)에 해당하는 오프닝 이름 집합 — 수 블록 배지 판정용.
  // (20차 UI4) 부분 일치로 비교 — 퀘스트는 "London System" 같은 간단한 이름을 쓰지만 실제 트리의 오프닝
  // 이름은 "Queen's Pawn Game: Accelerated London System"처럼 더 세부적일 수 있어, 정확히 같지 않아도
  // 한쪽이 다른 쪽을 포함하면 같은 오프닝으로 간주한다.
  const questOpeningNames = useMemo(() => (dailyQuest && dailyQuest.quests || []).filter((q) => q.type === "opening").map((q) => q.opening).filter(Boolean), [dailyQuest]);
  // (버그) 배지가 해당 오프닝을 "완성하는" 마지막 수 블록에만 표시돼, 그 오프닝으로 가는 상위 수순
  // (예: Italian Game이 목표면 1.e4, 1...e5, 2.Nf3, 2...Nc6)에는 표시되지 않았다. 오프닝의 전체 수순
  // 경로를 미리 구해두고, 지금 두려는 수가 그 경로의 접두사(prefix)이기만 하면(= 그 방향으로 가는
  // 수라면) 배지를 표시한다.
  const questPaths = useMemo(() => questOpeningNames.map((name) => ({ name, path: findOpeningPathByFuzzyName(name) })).filter((x) => x.path), [questOpeningNames]);
  const matchesQuestPath = (path) => questPaths.some((qp) => qp.path.length >= path.length && path.every((s, i) => qp.path[i] === s));
  // (UI) 사용자 요청 — 퀘스트 배지를 눌렀을 때 학습 탭에서 정확히 어느 퀘스트를 가리키는지 알 수
  // 있도록, 매칭된 퀘스트의 오프닝 이름까지 함께 돌려준다.
  const matchedQuestOpeningName = (path) => { const hit = questPaths.find((qp) => qp.path.length >= path.length && path.every((s, i) => qp.path[i] === s)); return hit ? hit.name : null; };
  // (v0.7.5, 사용자 요청) 보드 방향·수 목록 보기·정렬은 탭을 오가도 유지(lib/tabMemory.js)
  const [flip, setFlip] = useTabMemory("analysis.flip", false);
  // (디자인) 분석 탭 메인 보드를 조금 더 키운다.
  // (사용자 요청) 보드 컨테이너의 CSS 상한(360px, 데스크톱 2단 레이아웃에서만 유지)을 모바일에서는
  // 풀어 카드 폭 그대로 커지게 했으므로, 이 훅 내부 상한도 그만큼 넉넉히 올려 실제 측정된 폭을
  // 다시 400px로 잘라버리지 않도록 한다 — 데스크톱은 여전히 CSS lg:max-w-360가 먼저 재는
  // 폭 자체를 360 근처로 묶어 두므로 이 값이 커져도 영향이 없다.
  // (사용자 요청) 분석 탭 보드를 조금 더 키운다 — 틀 여유값을 42→24로 줄이고(실제 틀 22px) 데스크톱 상한도 360→400px로.
  const [boardSize, boardRef] = useBoardSize(720, 24);
  const [sel, setSel] = useState(null);
  const [drag, setDrag] = useState(null);
  const [promoPrompt, setPromoPrompt] = useState(null);   // (기능5) 프로모션 선택 대기 {from,to}
  // (v0.5.1 UI, 사용자 요청) 승격 선택 오버레이를 실제 8x8 그리드 안으로 포털하기 위한 참조.
  const [promoGridEl, setPromoGridEl] = useState(null);
  const [lastMascot, setLastMascot] = useState("");   // (v0.6.6) 내장 기본 문구 없음
  const [lastQ, setLastQ] = useState(null);
  // (v0.2.2 버그 수정) 다음 수 블록(assignTiers)에 표시된 수 체계 아이콘과, 그 수를 실제로 뒀을 때
  // 보드 도착칸·현재 수 블록에 뜨는 아이콘이 서로 달랐다 — 후자는 아래 재평가 effect가 evalMoveKind
  // (형제 수 대신 새 depth 검색으로 판정하고, decided 완화·언더프로모션→탁월·'유일한 수' 미생성 등
  // assignTiers와 다른 규칙을 쓰는 별개 알고리즘)로 매번 다시 계산해 덮어써서 어긋났다. 블록에 실제로
  // 떠 있던 각 수의 확정 등급을 "이 위치 key + 수"로 pin해 두고, 그 수로 도달했을 때(클릭·드래그·엔진
  // 라인·앞으로/되돌리기) 블록과 정확히 같은 아이콘을 쓰게 한다.
  const pinnedKindRef = useRef({});
  // (v0.2.6 버그 수정) 다음 수 블록(MoveTile)에 뜬 수 키워드(TOP LEVEL/SIDESTEPPING 등)를 그 수를
  // 실제로 두면 현재 수 블록이 다시 계산해 다른 결과를 보여주는 문제 — MoveTile은 useMergedMoves가
  // 만든 "지금 포지션의 다음 수" 객체(마스터/Lichess 채택률이 이미 채워져 있음)로 키워드를 계산하는
  // 데, 현재 수 블록은 그 수를 둔 뒤 한 칸 전 포지션을 snapNode(정적 북 데이터, 채택률 필드
  // 없음)로 다시 조회해 같은 함수를 불러 전혀 다른 입력으로 다른 결과를 냈다. 위 pinnedKindRef와
  // 똑같은 패턴으로, 블록에 실제로 떴던 키워드 배열(순서까지)을 "이 위치 key + 수"로 pin해 두고
  // 현재 수 블록은 그 값을 그대로 재사용한다.
  const pinnedKwRef = useRef({});
  // (사용자 요청) FEN 모드 — 분석 탭 메인 보드에 FEN을 붙여넣으면 표준 시작 위치 대신 그 포지션(차례·
  // 캐슬링 권리·앙파상까지)에서부터 이어서 둘 수 있다. fenRoot가 있는 동안 sans는 "표준 시작 위치부터의
  // 수순"이 아니라 "이 FEN부터 둔 수순"을 의미하도록 재해석된다 — 표준 시작을 가정하는 공용
  // replaySans/boardFromSans(모듈 전역 캐시)는 건드리지 않고, 이 컴포넌트 안에서만 로컬로 재생한다.
  // (v0.7.5, BUG-158) fenRoot는 App이 수순과 함께 들고 있다(탭을 오가거나 새로고침해도 수순과 짝이 맞게).
  const [fenCopied, setFenCopied] = useState(null); // "fen" | "pgn" | null — 복사 버튼 체크 표시용
  const key = sans.join(" ");
  const stdBoard = useMemo(() => boardFromSans(sans), [key]);
  const fenReplay = useMemo(() => (fenRoot ? replayFromFen(fenRoot, sans) : null), [key, fenRoot]);
  const board = fenRoot ? fenReplay.board : stdBoard;
  const color = fenRoot ? (plyIsWhite(sans.length, fenRoot.turn) ? "w" : "b") : (sans.length % 2 === 0 ? "w" : "b");
  const ply = sans.length;
  // (v0.5.7, 사용자 요청) 수 번호 표기의 시작 색 — FEN이 흑 차례면 "b"라 첫 수가 1...부터(백·흑 구분). 이 화면의 모든 moveNumber·기보·엔진 라인에 넘긴다.
  const startColor = fenRoot ? fenRoot.turn : undefined;
  const stdEp = useMemo(() => epTarget(sans), [key]);
  const ep = fenRoot ? fenReplay.ep : stdEp;
  // (UI) 사용자 요청 — 둘 수 있는 수가 1~2개뿐인 국면(사실상 강제된 수순)에서는 엔진 라인의 남은
  // 줄과 평가치 박스를 표시하지 않는다.
  const legalMoveCount = useMemo(() => countLegalMoves(board, color, ep), [board, color, ep]);
  const forcedPosition = legalMoveCount > 0 && legalMoveCount <= 2;
  const onLoadFen = (root) => { setFocus(null); setFocusStack([]); setFenRoot(root); setSans([]); setFuture([]); setSel(null); setLastQ(null); };
  const exitFenMode = () => { setFenRoot(null); setSans([]); setFuture([]); setSel(null); setLastQ(null); };
  // (v0.4.9 기능, 사용자 요청) FEN 기반 퍼즐 풀이 카드에서 FEN 코드를 눌러 학습 탭으로 넘어오면, 그
  // FEN 포지션을 곧바로 NotationTools의 FEN 붙여넣기·보드 편집기 완료와 똑같은 계약(onLoadFen)으로
  // 불러온다 — App.jsx가 top-level learnFenSeed를 이 prop으로 흘려보내고, 한 번 소비한 뒤에는
  // onConsumeFenSeed로 비워 재마운트·재렌더에서 같은 시드가 중복 적용되지 않게 한다.
  useEffect(() => {
    if (fenSeed) { onLoadFen(fenSeed); onConsumeFenSeed && onConsumeFenSeed(); }
  }, [fenSeed]);
  // (v0.3.5 기능) 사용자 요청 — 보드 편집기(BoardEditorModal) 열림 상태. 완료를 누르면 onLoadFen과
  // 같은 계약으로 그 포지션의 FEN 모드로 들어간다(NotationTools의 FEN 붙여넣기와 동일한 경로).
  const [editorOpen, setEditorOpen] = useState(false);
  // (v0.4.8 기능) FEN 모드 리뷰 — v0.3.5에서 "표준 시작 위치만 전제하는 채점 로직" 때문에 막아
  // 두었던 것을 되돌린다. ReviewPage는 이미 v0.3.4~v0.3.5에 걸쳐 game.fenRoot를 받아 legalDests
  // (fenLegalDests)·gameEndState·평가·코치 카드까지 전부 그 위치 기준으로 정확히 계산하도록 완성돼
  // 있었다(9691행 이하 참고) — 다만 이 진입점(리뷰 버튼)만 여전히 막힌 채 남아 있어 실제로는 완성된
  // 기능을 쓸 수 없었다.
  // (v0.2.3 기능 → v0.3.5) 스테일메이트·3회 동형 반복 판정 — 체크메이트는 legalDests가 이미 자연히
  // 더 이상의 수를 막으므로 별도 처리가 필요 없지만, 3회 동형 반복은 규칙상 여전히 "합법적으로 둘 수
  // 있는" 수가 남아 있어 게이팅이 없으면 계속 둘 수 있었다. drawState.end가 stalemate/threefold면 더
  // 이상 수를 둘 수 없게 하고 보드 하단에 무승부를 표시한다. gameEndState가 fenRoot를 받도록 고쳐져
  // (예전엔 "범위 밖"으로 미룬 항목) FEN 모드에서도 이제 정확히 판정한다 — sans는 이미 "이 FEN부터
  // 둔 수순"이라 gameEndState(sans, fenRoot)에 그대로 넘기면 된다.
  const drawState = useMemo(() => gameEndState(sans, fenRoot), [key, fenRoot]);
  const gameDrawn = drawState.end === "stalemate" || drawState.end === "threefold";
  const [mode, setMode] = useTabMemory("analysis.mode", "normal");
  const [sortBy, setSortBy] = useTabMemory("analysis.sortBy", "eval");   // 비이론 수 정렬 기준: "eval"(평가치순) | "adopt"(채택률순)
  // (버그) 분석 모달이 열려 있는 동안엔 분석 탭의 실시간 평가를 멈춰 엔진을 분석에 양보한다(분석 멈춤/지연 방지).
  // (사용자 요청) FEN 모드에서는 sans가 표준 시작 위치 기준이 아니므로, 이 훅이 내부적으로 만드는 FEN·
  // 후보 수 조회가 전부 엉뚱한 포지션을 가리킨다 — liveOn을 꺼서 실시간 엔진 평가(와 그 계산 비용)만
  // 막는다(book 조회 자체는 애초에 이 위치가 스냅샷에 없어 자연히 빈 배열을 돌려준다).
  // (사용자 요청, 버그 수정) useMergedMoves는 sans 배열의 내용만으로 정적 스냅샷(snapNode)을 조회한다
  // — FEN 모드에서도 sans는 "이 FEN부터 둔 수순"일 뿐 그 배열 자체는(특히 아직 한 수도 안 뒀을 때는
  // 완전히 같은 []) 표준 시작 위치의 책 데이터와 구분되지 않아, 전혀 무관한 위치의 이론 추천·엔진
  // 평가·엔진 라인이 그대로 노출됐다(실제로 붙여넣은 엔드게임 FEN에 "1.e4 King's Pawn Game" 추천이
  // 뜨는 것으로 확인). liveOn만 꺼서는 이 정적 스냅샷 자체를 막지 못하므로, FEN 모드에서는 결과를
  // 아예 중립값으로 덮어써 이 위치와 무관한 데이터가 화면에 노출되지 않게 한다.
  const mergedMoves = useMergedMoves(sans, engine, liveOn && !fenRoot, extra[key], contentVer, mode, sortBy);
  // (v0.3.5 기능) 사용자 요청 — FEN 모드에서도 평가치 바와 엔진 상위 줄은 작동해야 한다(위 이론 수·
  // 마스터 통계 등 "책" 데이터만 이 위치와 무관해 계속 중립값이다). useMergedMoves 내부는 이론 수
  // 보충 로직과 실시간 평가가 한 effect 안에 뒤엉켜 있어(sansToFen·boardFromSans·MultiPV 후보 수
  // 보충이 전부 표준 시작 위치를 전제) 그 훅 자체를 fenRoot 인식하게 고치는 건 위험이 크다 — 대신
  // ReviewPage의 엔진 라인 effect(fenOfRoot·colorOfRoot·pvUciToSans(...,fenRoot) 패턴, 이미 FEN 인식)를
  // 그대로 옮겨온, 훨씬 단순한 별도 effect로 posEval·engineLines·curDepth만 채운다.
  // (v0.5.1 기능, 사용자 요청 → 버그 수정) FEN 모드에서도 "다음 수" 블록을 보여준다 — 다만 이 위치는
  // 이론 DB에 없으므로(book/adopt/games 같은 크라우드소싱 데이터 자체가 존재하지 않는다) 실제 후보
  // 수는 이미 같은 요청으로 받아 둔 엔진 MultiPV 결과(위 engineLines가 쓰는 것과 같은 raw 배열,
  // multipv 5)에서 그대로 뽑는다.
  // (버그 수정, 사용자 제보) 처음엔 "순위 1위는 최선의 수(best), 나머지는 전부 좋은 수(good)"로만
  // 단순하게 표시했는데, 이러면 실제 손실(loss)이나 희생 여부를 전혀 안 보므로 등급이 자주 틀렸다 —
  // 1위가 아니어도 손실이 미미하면 최선급인데 "좋은 수"로만 뜨고, 반대로 진짜 희생 기반의 "탁월한
  // 수"는 애초에 이 로직에 그 범주 자체가 없어 절대 뜰 수 없었다. classifyMoveKindDetailed(다른 세
  // 호출부가 쓰는 표준 채점 로직)와 같은 규칙(tierOf(loss) → 희생 보정 → 결정난 승부 완화 → 언더
  // 프로모션 보정)을 그대로 적용하되, 그 함수처럼 각 후보 수마다 별도로 engine.evaluate를 두 번씩
  // 더 부르지 않는다 — 이미 받아 둔 이 MultiPV 배치 자체가 "이 위치에서 그 수를 뒀을 때"의 평가를
  // 전부 담고 있으므로(raw[i].cp는 UCI 관례상 전부 "지금 둘 차례" 관점으로 서로 비교 가능한 같은
  // 척도다), loss = raw[0]의 cp(mate면 ±1e5) − raw[i]의 cp로 바로 계산할 수 있다.
  const [fenMoves, setFenMoves] = useState([]);
  const [fenEval, setFenEval] = useState({ posEval: null, engineLines: [], linesPending: false, curDepth: null });
  useEffect(() => {
    if (!fenRoot || !liveOn || engine.status !== "ready") { setFenEval({ posEval: null, engineLines: [], linesPending: false, curDepth: null }); setFenMoves([]); return; }
    let cancelled = false;
    const fen = fenOfRoot(fenRoot, sans);
    const baseWhite = colorOfRoot(fenRoot, sans.length) === "w" ? 1 : -1;
    setFenEval({ posEval: null, engineLines: [], linesPending: true, curDepth: null });
    const mkEv = (ev) => ev.mate != null
      ? { mate: ev.mate * baseWhite, win: (ev.mate > 0) === (baseWhite === 1) ? "w" : "b", plies: matePliesOf(ev.mate) }
      : { cp: ev.cp * baseWhite };
    const toLines = (raw) => dedupeEngineLines((raw || []).filter((pv) => pv && pv.pv && pv.pv.length).map((pv) => ({ ev: mkEv(pv), sans: pvUciToSans(sans, pv.pv, pv.depth || 0, fenRoot) }))).slice(0, 3);   // (v0.6.6) 길이 = 도달한 depth
    // 엔진 라인과 같은 raw MultiPV 결과에서 각 줄의 첫 수만 뽑아 "다음 수" 블록 형태(MoveTile이
    // 기대하는 필드)로 바꾼다 — book/adopt/games는 이 위치엔 존재하지 않는 데이터라 그대로 없앤다.
    const board = boardOfRoot(fenRoot, sans);
    const col = colorOfRoot(fenRoot, sans.length);
    const cpOf = (pv) => pv.mate != null ? (pv.mate > 0 ? 1e5 : -1e5) : pv.cp;
    const toMoveTiles = (raw) => {
      const seen = new Set(); const out = [];
      const bestCp = raw && raw[0] ? cpOf(raw[0]) : null;
      (raw || []).forEach((pv, i) => {
        if (!pv || !pv.pv || !pv.pv.length) return;
        const san = pvUciToSans(sans, pv.pv, 1, fenRoot)[0];
        if (!san || seen.has(san)) return;
        seen.add(san);
        const e = mkEv(pv);
        let kind = "good";
        if (bestCp != null) {
          const thisCp = cpOf(pv);
          const matched = i === 0;
          const loss = matched ? 0 : bestCp - thisCp;
          // (v0.5.9 BUG-037) 규칙은 gradeMoveKind 하나로 — 1순위 줄은 2순위 줄과의 차이로 유일한 수도 가린다(예전엔 FEN 모드에 유일한 수 규칙 자체가 없었다).
          const second = raw.find((q, j) => j > 0 && q && q.pv && q.pv.length);
          kind = gradeMoveKind({
            loss, matched, bestCp, playedCp: thisCp, secondCp: matched && second ? cpOf(second) : undefined,   // 2순위 줄이 아직 없으면(스트리밍 중) 모름
            isSac: sacCheckSync(fenRoot, sans, san, col, board), priorSac: ownPriorMoveWasSacrifice(sans, col, fenRoot),   // 엔진 확인된 희생만(v0.5.9 BUG-038)
            singleRecapture: singleRecaptureCheck(sans, san, col, fenRoot), san,
            repDraw: isRepetitionDraw(sans, san, fenRoot),   // (v0.8.1) 이 수로 3회 동형 반복 무승부
          });
          kind = stickyBrilliant(fenRoot, sans, san, kind);   // (v0.7.8 BUG-177) depth가 바뀌어도 탁월 유지
        }
        out.push({ san, kind, evalCp: e.cp != null ? e.cp : null, mate: e.mate != null ? e.mate : null, adopt: null, games: null, book: false });
      });
      return out;
    };
    // (버그 수정) 분석 풀(getAnalysisPool)이 돌려주는 워커 래퍼의 evaluateMulti는 공용 엔진(engine)과
    // 인자 개수가 다르다 — onProgress 없이 (fen,d,multipv,mt,onLines,slot) 6개뿐이다(callEvaluateMulti
    // 주석 참고). 순위 1위 줄(top)의 평가·depth를 posEval·curDepth로도 함께 쓴다.
    // (v0.5.9 BUG-038) 희생 엔진 확인이 끝나면 마지막 후보 줄로 등급을 다시 매긴다(sacCheckSync는 확인 전엔 탁월로 치지 않는다).
    let lastRaw = null;
    const onSacConfirmed = () => { if (!cancelled && lastRaw) { const mt = toMoveTiles(lastRaw); if (mt.length) setFenMoves(mt); } };
    sacConfirmListeners.add(onSacConfirmed);
    const onLines = (raw) => {
      if (cancelled || !raw || !raw.length) return;
      lastRaw = raw;
      const l = toLines(raw);
      const top = raw[0];
      setFenEval((prev) => ({
        ...prev,
        engineLines: l.length ? l : prev.engineLines,
        posEval: (top && (top.cp != null || top.mate != null)) ? mkEv(top) : prev.posEval,
        curDepth: (top && top.depth != null && (prev.curDepth == null || top.depth > prev.curDepth)) ? top.depth : prev.curDepth,
      }));
      const mt = toMoveTiles(raw);
      if (mt.length) setFenMoves(mt);
    };
    (async () => {
      try {
        // (버그 수정) 분석 탭의 기본 후보 수 패널(useMergedMoves)이 표준 시작 위치용 "learn-lines" 작업을
        // 공용 엔진(engine, 워커 하나짜리 단일 FIFO 큐) 위에서 이미 돌리고 있을 수 있다 — 같은 engine
        // 객체에 바로 요청하면 그 작업(최대 20초짜리 심화 탐색 단계 포함) 뒤에 줄을 서게 되어 FEN 모드
        // 평가가 한참 늦게 뜬다. 게임 리뷰 엔진 라인과 동일하게 독립된 풀에서 전용 워커를 받아 쓴다.
        // (v0.6.2 BUG-054) 풀 부팅을 끝까지 기다리지 않는다 — 신경망이 큰 프로필(모바일)은 워커 여러 개를 차례로 부팅하느라 수십 초가 걸려,
        // 그동안 FEN 모드의 평가치(0.00)·엔진 라인·후보 수가 통째로 비어 보였다. 2.5초 안에 풀이 안 뜨면 이미 떠 있는 공용 엔진으로 바로 시작한다.
        const pool = await Promise.race([getAnalysisPool(engine.profile, engine.urls), new Promise((r) => setTimeout(() => r(null), 2500))]);
        if (cancelled) return;
        const w = poolWorker(pool, 0, engine);
        const pvsAll = await w.evaluateMulti(fen, MAX_SEARCH_DEPTH, 5, 700, onLines, "learn-fen-lines");
        if (cancelled) return;
        onLines(pvsAll);
        setFenEval((prev) => ({ ...prev, linesPending: false }));
        const deep = await w.evaluateMulti(fen, MAX_SEARCH_DEPTH, 5, 5000, onLines, "learn-fen-lines");
        if (cancelled) return;
        onLines(deep);
      } catch { if (!cancelled) setFenEval((prev) => ({ ...prev, linesPending: false })); }
    })();
    return () => { cancelled = true; sacConfirmListeners.delete(onSacConfirmed); };
  }, [fenRoot, key, liveOn, engine.status, engine.profile]);
  const { moves, movesStale, posGames, statsLoading, engineNote, posEval, engineLines, linesPending, curDepth } = fenRoot
    ? { moves: fenMoves, movesStale: false, posGames: null, statsLoading: false, engineNote: null, ...fenEval }
    : mergedMoves;
  // (v0.8.1, 사용자 제보 "수를 둘 때마다 보드가 깜빡인다") 수를 두면 새 포지션의 평가가 도착하기 전까지 posEval이 null이 돼
  //  보드 위 평가치 막대가 0.00(가운데)으로 튀었다가 0.5초쯤 뒤 원래 값 근처로 돌아왔다 — 매 수마다 막대가 번쩍였다.
  //  엔진이 켜져 있으면 새 값이 올 때까지 직전 값을 그대로 들고 있다가 새 값으로 부드럽게 옮겨 간다.
  // (v0.8.1, BUG-221) 수를 둔 직후엔 새 줄이 올 때까지 이전 포지션의 엔진 줄이 그대로 남는다(비우면 3줄이 통째로 깜빡임) — 그런데 수 번호를
  //  지금 수순 기준으로 붙여 "1...e4 2.e5"처럼 틀리게 보였고, 누르면 이전 포지션의 수를 지금 포지션에 두려 했다. 이전 줄은 그 줄의 포지션
  //  기준 번호로 옅게 보여 주고 누르기는 막는다.
  const linesPos = engineLines.length && engineLines[0].pos != null ? engineLines[0].pos : key;
  const linesStale = linesPos !== key;
  const linesSans = linesStale ? (linesPos ? linesPos.split(" ") : []) : sans;
  const heldEvalRef = useRef(null);
  const evalHoldOn = !!liveOn && engine.status === "ready";
  if (posEval && (posEval.cp != null || posEval.mate != null)) heldEvalRef.current = posEval;
  else if (!evalHoldOn) heldEvalRef.current = null;
  const boardEval = posEval && (posEval.cp != null || posEval.mate != null) ? posEval : heldEvalRef.current;
  // (v0.2.2) 후보 블록에 지금 떠 있는 각 수의 확정 등급(pending 제외)을 pin — 아래 마지막 수 재평가
  // effect가 이 값을 그대로 재사용해 블록과 보드·현재 수 블록의 수 체계 아이콘을 일치시킨다. 등급은
  // 엔진 depth가 깊어지며 갱신되므로, 매 변경마다 최신값으로 덮어써 두면 그 수를 두는 시점의 표시가
  // 그대로 pin된다.
  useEffect(() => {
    if (movesStale) return;   // (v0.8.2) 이전 포지션 목록의 등급을 새 포지션 이름으로 고정하지 않는다
    moves.forEach((m) => {
      if (m.kind && m.kind !== "pending") pinnedKindRef.current[key + "|" + stripSuffix(m.san)] = m.kind;
      // MoveTile과 완전히 동일한 식으로 계산해(순서·종류까지) pin — 아래 curKws가 그대로 재사용한다.
      pinnedKwRef.current[key + "|" + stripSuffix(m.san)] = blockKeywords(m);
    });
  }, [key, moves, movesStale]);
  // (20차 UX4) 스크롤이 많이 내려간 상태(예: 깊은 수 블록 클릭)에서 집중 분석에 들어가면, 페이지
  // 스크롤 위치가 그대로 유지되어 미니 보드가 화면 아래로 밀려 하단 탭에 가려 보이는 문제가 있었다 —
  // 진입 시 맨 위로 스크롤해 보드가 항상 하단 탭 위쪽 여유 공간 안에서 시작하도록 한다.
  useEffect(() => {
    onFocusActive && onFocusActive(!!focus);
    if (!focus) return;
    window.scrollTo({ top: 0, behavior: "auto" });
    if (boardRef.current) boardRef.current.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [focus]);
  // (기능2) 퍼즐 자동 생성은 사용자가 "분석" 버튼을 눌러 FocusMode에 실제로 진입했을 때만 일어난다.
  // 예전엔 이 트리 탐색 화면을 그냥 넘겨보기만 해도(분석 버튼을 누르지 않아도) moves 배열이
  // 갱신될 때마다 여기서도 똑같이 퍼즐을 만들었는데, 이때의 kind는 엔진이 아직 얕은 깊이로만
  // 평가한 상태라 이론 수가 실수로 오분류되거나, 포지션 전환 중간의 불안정한 상태를 그대로
  // 저장해 버리는 등 오생성 버그의 근원이었다. FocusMode(아래 onSavePuzzle 호출부)만으로 충분하다.

  // (v0.2.2 기능/버그 수정) 제안 화살표를 이론 수로만 한정하지 않고 지금 보이는 모든 후보 수로 넓히되,
  // 화면이 복잡해지지 않도록 지금 선택된 정렬 기준(평가치순/채택률순)으로 상위 3수만 화살표로 보여준다.
  // 예전엔 두께·투명도가 "평가치순"을 선택해도 항상 채택률(adopt) 기준으로만 계산돼, 정렬 기준을
  // 바꿔도 화살표 시각화가 전혀 달라지지 않는 버그도 함께 고친다 — Board는 weight(0~1, 이미 정규화된
  // 값)를 그대로 두께·투명도에 쓰므로, sortBy에 맞춰 서로 다른 순위·값을 계산해 넘긴다.
  // (v0.5.7, 사용자 요청 "FEN 모드에서도 제안 화살표") FEN 모드의 후보 수(fenMoves)는 전용 엔진 줄에서 만든 것이라 live·채택률이 없다 —
  // 예전엔 "live 없는 수는 제외"·"채택률 없는 수는 제외" 규칙에 전부 걸러져 화살표가 하나도 안 나왔다. FEN 모드에선 그 두 규칙을 빼고
  // 평가치로만 순위를 매긴다. 또 moverEval의 ply 짝수=백 가정은 흑 차례 FEN에서 부호가 뒤집히므로, 실제 둘 차례(color)로 넘긴다.
  const arrows = useMemo(() => {
    if (movesStale) return [];   // (v0.8.2) 이전 포지션 후보로 새 보드에 화살표를 그리지 않는다
    const liveActive = liveOn && engine && engine.status === "ready";
    const moverPly = color === "w" ? 0 : 1;
    const byAdopt = sortBy === "adopt" && !fenRoot;
    const rankKey = byAdopt
      ? (m) => (m.adopt != null ? m.adopt : (m.games != null ? m.games : -Infinity))
      : (m) => { if (liveActive && !fenRoot && !m.live) return -Infinity; const v = moverEval(m, moverPly); return v == null ? -Infinity : v; };
    const ranked = moves.filter((m) => rankKey(m) > -Infinity).sort((a, b) => rankKey(b) - rankKey(a)).slice(0, 3);
    if (!ranked.length) return [];
    if (byAdopt) {
      return ranked.map((m) => { const info = sanSrc(board, m.san, color); return info && info.from ? { from: info.from, to: info.to, weight: Math.min(1, Math.max(0, (m.adopt || 0) / 60)) } : null; }).filter(Boolean);
    }
    // sortBy === "eval" — 상위 3수 중 최선(가장 높은 moverEval) 대비 손실이 클수록 화살표를 얇고
    // 옅게 만든다(200cp 이상 차이 나면 최소값으로 고정).
    const evs = ranked.map((m) => moverEval(m, moverPly));
    const best = Math.max(...evs.filter((v) => v != null));
    return ranked.map((m, i) => {
      const info = sanSrc(board, m.san, color); if (!info || !info.from) return null;
      const v = evs[i];
      const weight = v != null ? Math.max(0, 1 - (best - v) / 200) : 0.3;
      return { from: info.from, to: info.to, weight };
    }).filter(Boolean);
  }, [moves, board, color, sortBy, fenRoot, liveOn, engine && engine.status, movesStale]);
  // (사용자 요청) FEN 모드에서는 legalDests의 캐슬링 판정(기물 배치만 봄)을 그대로 쓰지 않고,
  // FEN에서 유래한 캐슬링 권리로 한 번 더 걸러낸다(fenLegalDests).
  const legalTargets = useMemo(() => {
    if (!sel) return [];
    return fenRoot ? fenLegalDests(sel[0], sel[1], color, board, fenReplay.rights, ep) : liveLegalDests(sans, sel[0], sel[1], color, board, ep);
  }, [sel, board, color, ep, fenRoot, fenReplay]);

  // 수를 두면 항상 도착 칸에 수 체계 아이콘을 띄운다(블록에 없거나 아직 미평가면 우선 '분석 중', 엔진으로 갱신)
  // (UX2) onKind가 주어지면 "이 수 이후" 평가가 depth를 높여가며 갱신될 때마다 그 시점 기준의 등급을
  // 다시 계산해 즉시 보고한다 — 보드 위 수 아이콘도 다른 곳과 동일하게 점진적으로 정확해진다.
  // (v0.2.0 성능) 예전엔 "두기 전"(best) 포지션을 먼저 평가한 뒤에야 "둔 뒤"(after) 포지션을
  // 평가했다 — 둘은 서로 다른 독립된 포지션이라(after는 best의 결과를 알 필요가 없다) 순서를 지킬
  // 이유가 없었는데도 메인 엔진의 단일 큐로 순차 처리돼 총 대기 시간이 두 배로 들었다. 세션 내내
  // 재사용되는 공용 풀(getAnalysisPool)에서 워커 두 개를 받아 완전히 병렬로 평가한다 — depth(13)는
  // 그대로 두고, MOVETIME_MS(모듈 상수)만 더해 벽시계 시간을 절반 가까이 줄인다.
  const evalMoveKind = useCallback(async (prevSans, san, onKind, fenRootParam) => {
    if (!liveOn || engine.status !== "ready") return null;
    const pool = await getAnalysisPool(engine.profile, engine.urls);
    const wBest = pool[0] || engine, wAfter = pool[1] || engine;
    const col = plyIsWhite(prevSans.length, fenRootParam ? fenRootParam.turn : "w") ? "w" : "b";
    let bestCp = null, matched = null, secondCp;
    // 규칙은 gradeMoveKind 하나로(v0.5.9 BUG-037) — 승부가 기울었는지는 두기 전(bestCp) 기준이라 팽팽하던 위치를 스스로
    // 무너뜨린 블런더가 실수로 격하되지 않는다. (v0.5.9 BUG-038) 진행 중 갱신(partial)은 이미 끝난 엔진 확인 결과만 쓰고(아직 없으면
    // 탁월 아님), 최종 채점만 엔진 확인을 기다린다.
    const kindArgs = (after) => {
      const afterOpp = after.mate != null ? (after.mate > 0 ? 1e5 : -1e5) : after.cp; // 상대 관점
      const ourCp = -afterOpp;
      return {
        loss: matched ? 0 : bestCp - ourCp, matched, bestCp, playedCp: ourCp, secondCp,
        priorSac: ownPriorMoveWasSacrifice(prevSans, col, fenRootParam),
        singleRecapture: singleRecaptureCheck(prevSans, san, col, fenRootParam), san,
        repDraw: isRepetitionDraw(prevSans, san, fenRootParam),   // (v0.8.1) 이 수로 3회 동형 반복 무승부
      };
    };
    const computeKind = (after) => stickyBrilliant(fenRootParam, prevSans, san, gradeMoveKind({ ...kindArgs(after), isSac: () => isSacrifice(boardOfRoot(fenRootParam, prevSans), san, col) && sacVerdict(fenRootParam, prevSans, san) === true }));
    // (20차) '최선의 수'는 엔진 1순위 수와 일치할 때만 — depth 노이즈로 차선 수에 별이 붙던 문제 수정.
    // (v0.5.9 BUG-037) 유일한 수를 가리려면 2순위 평가가 필요해 MultiPV 2로 평가한다 — 예전엔 1순위만 봐서 분석 탭에서 직접 둔 수에는
    // 유일한 수가 절대 뜨지 않았다.
    const cpOf = (x) => (x.mate != null ? (x.mate > 0 ? 1e5 : -1e5) : x.cp);
    const bestPromise = callEvaluateMulti(wBest, fenOfRoot(fenRootParam, prevSans), 13, 2, MOVETIME_MS).then((pvs) => {
      const best = pvs && pvs[0];
      if (!best) return null;
      bestCp = cpOf(best);     // 둘 차례(=우리) 관점 최선
      secondCp = pvs[1] ? cpOf(pvs[1]) : null;
      const bestSan = best.uci ? uciToSan(boardOfRoot(fenRootParam, prevSans), best.uci, col) : null;
      matched = !!bestSan && stripSuffix(bestSan) === stripSuffix(san);
      return best;
    });
    // (성능) 진행 중 갱신(onKind)은 best가 아직 안 끝났으면 bestCp를 몰라 등급을 못 매기므로,
    // best가 끝날 때까지만 기다렸다가 적용한다 — 병렬로 시작해도 최종 확정 시점은 그대로다.
    const afterPromise = wAfter.evaluate(fenOfRoot(fenRootParam, [...prevSans, san]), 13, onKind ? async (partial) => { await bestPromise; if (bestCp != null) onKind(computeKind(partial)); } : undefined, MOVETIME_MS);
    const [best, after] = await Promise.all([bestPromise, afterPromise]);
    if (!best || !after) return null;
    return gradeMoveKindConfirmed(kindArgs(after), { fenRoot: fenRootParam, prevSans, san, color: col, evaluate: (fen) => wAfter.evaluate(fen, 13, undefined, MOVETIME_MS) }).then((k) => stickyBrilliant(fenRootParam, prevSans, san, k));
  }, [liveOn, engine.status, engine.profile, engine.urls]);

  const stampQ = useCallback((prevSans, brd, col, san, mm) => {
    const src = sanSrc(brd, san, col); const to = src && src.to ? src.to : null;
    if (!to) { setLastQ(null); return; }
    const known = !!mm && mm.kind && mm.kind !== "pending";
    // (v0.2.2) 블록에서 고른 수의 등급을 즉시 pin — 위 기록 effect가 아직 안 돈 타이밍(방금 확정된
    // 수를 곧바로 클릭)에도 아래 마지막 수 재평가 effect가 이 값을 그대로 써서 블록과 어긋나지 않는다.
    if (known) pinnedKindRef.current[prevSans.join(" ") + "|" + stripSuffix(san)] = mm.kind;
    setLastQ({ to, kind: known ? mm.kind : "pending" });
    // (v0.8.6 렉 수정) 블록에 없던 수의 엔진 채점(evalMoveKind)은 아래 "마지막 수 재평가" effect 한 곳에서만 한다 —
    //  예전엔 여기서도 같은 채점을 따로 시작해, 그 수를 둘 때마다 같은 포지션 두 개를 분석 풀 워커 둘씩 써서 두 번 평가했다.
  }, []);

  // (수 아이콘 지속 + UI5 정확도) 현재 포지션에 도달한 '마지막 수'의 품질을 항상 재계산.
  // 되돌리기/앞으로 등 어떤 방식으로 도달하든 보드 도착칸 아이콘과 헤더 수 체계가 정확히 표시되도록 엔진으로 티어를 다시 평가한다.
  // (v0.8.6 렉 수정) 수를 두면 go()가 이미 같은 값을 넣어 두므로, 같으면 바꾸지 않는다(분석 탭 전체를 한 번 더 그리던 커밋 제거).
  const putLastQ = (v) => setLastQ((q) => (q && v && q.kind === v.kind && q.to && v.to && q.to[0] === v.to[0] && q.to[1] === v.to[1] ? q : v));
  useEffect(() => {
    if (!sans.length) { setLastQ(null); return; }
    const prev = sans.slice(0, -1);
    const lastSan = sans[sans.length - 1];
    const brd = boardOfRoot(fenRoot, prev);
    const col = plyIsWhite(prev.length, fenRoot ? fenRoot.turn : "w") ? "w" : "b";
    const src = sanSrc(brd, lastSan, col);
    const to = src && src.to ? src.to : null;
    if (!to) { setLastQ(null); return; }
    // (버그 수정) 정적 스냅샷(snapNode)만 보고 이론 여부를 판정해서, 개발자 모드에서 새로 추가한
    // 이론 수(treeAdds/forceKind)는 후보 목록(useMergedMoves)에서는 이론으로 잘 보이다가도, 그 수를
    // 실제로 보드에서 두는 순간(여기)엔 다시 비이론으로 판정돼 평가치 아이콘("우수한 수" 등)으로
    // 바뀌어 보였다 — analyzeGame 등 다른 곳과 동일한 isBookMoveAt(스냅샷+개발자 추가+강제지정 전부
    // 확인)으로 통일한다. (FEN 모드는 표준 시작 위치를 전제하는 이론 DB 자체가 대응되지 않으므로
    // 이 확인을 건너뛰고 바로 아래 엔진 등급 판정으로 넘어간다.)
    if (!fenRoot && isBookMoveAt(prev.join(" "), lastSan)) { putLastQ({ to, kind: "book" }); return; } // 이론 수는 항상 책 아이콘(평가치 아이콘으로 덮어쓰지 않음)
    // (v0.2.2 버그 수정 → v0.5.1 FEN 모드까지 확장) 이 마지막 수가 후보 블록에 떠 있던(=사용자가 등급을
    // 이미 본) 수라면, 블록이 표시한 그 등급을 그대로 써서 보드·현재 수 블록의 아이콘을 다음 수 블록과
    // 정확히 일치시킨다 — evalMoveKind로 다시 계산하지 않아 두 곳이 어긋나지 않는다. 블록에 없던 수
    // (사용자가 직접 둔 비이론 수 등)만 아래 재평가 경로로 넘어간다. (버그 수정, 사용자 제보) FEN
    // 모드는 처음엔 "후보 블록 자체가 없다"는 이유로 이 pin 자체를 건너뛰었는데, fenMoves(다음 수
    // 블록)가 생긴 뒤에도 이 예외가 그대로 남아 있어 FEN 모드의 현재 수 블록이 항상 별도의 얕은
    // 재탐색으로 다시 계산돼 다음 수 블록과 어긋났다 — goFen이 이제 fenMoves에서 찾은 등급을 pin해
    // 두므로(위 goFen 참고) 여기서도 fenRoot 여부와 무관하게 pin을 그대로 신뢰한다.
    const pinned = pinnedKindRef.current[prev.join(" ") + "|" + stripSuffix(lastSan)];
    if (pinned && pinned !== "pending") { putLastQ({ to, kind: pinned }); return; }
    putLastQ({ to, kind: "pending" });
    let cancelled = false;
    if (liveOn && engine.status === "ready") {
      const applyKind = (k) => {
        if (cancelled || !k) return;
        const under = /=/.test(lastSan) && !/=Q/.test(lastSan); if (under && !["inaccuracy", "mistake", "blunder"].includes(k)) k = "brilliant";
        setLastQ((q) => (q && q.to && q.to[0] === to[0] && q.to[1] === to[1]) ? { ...q, kind: k } : q);
      };
      evalMoveKind(prev, lastSan, applyKind, fenRoot).then(applyKind);
    }
    return () => { cancelled = true; };
  }, [key, liveOn, engine.status, fenRoot]);

  const go = useCallback((san, isExtra) => {
    if (gameDrawn) return;   // (v0.2.3 버그 수정) 스테일메이트·3회 동형 반복으로 이미 끝난 국면에서는 더 이상 수를 둘 수 없다
    playMoveSfx(san);   // (v0.1.4 기능) 수 블록 클릭·드래그·엔진 라인 클릭·프로모션 전부 이 함수 하나로 모이므로 여기 한 곳에서만 재생하면 된다.
    if (isExtra) setExtra((prev) => { const cur = prev[key] || []; if (cur.includes(san)) return prev; return { ...prev, [key]: [...cur, san] }; });
    const mm = moves.find((x) => stripSuffix(x.san) === stripSuffix(san));
    stampQ(sans, board, color, san, mm);
    const next = [...sans, san]; setSans(next);
    // (UI4) 되돌아간 뒤 원래 있던 다음 수와 같은 수를 다시 선택하면(=단순 재진입) 그 이후 기보를 보존하고,
    // 실제로 다른 수를 선택했을 때(=분기)만 이후 기보를 새 라인으로 교체한다.
    setFuture((f) => (f.length && stripSuffix(f[0]) === stripSuffix(san)) ? f.slice(1) : []);
    setSel(null); setDrag(null);
    setLastMascot(mascotFor(sans, san));
  }, [sans, key, moves, board, color, stampQ, future, gameDrawn]);
  // (사용자 요청) FEN 모드 전용 — 이론 후보(moves)·수 체계 평가(stampQ/evalMoveKind)·퀘스트 추적 없이
  // 그냥 그 수를 둔다. 이 값들은 전부 "표준 시작 위치에서의 이 sans"를 전제하므로, FEN 모드의 sans에
  // 그대로 적용하면 완전히 엉뚱한 포지션을 기준으로 평가해 버린다.
  // (v0.5.1 버그 수정, 사용자 제보) FEN 모드에서 "다음 수" 블록(fenMoves)에 뜬 등급과, 그 수를 실제로
  // 둔 뒤 보드·현재 수 블록에 뜨는 등급이 서로 달랐다("누가 봐도 최선 수인데 좋은 수로 뜬다" 등) —
  // goFen이 stampQ를 아예 부르지 않아, 이 마지막 수 재평가 effect(아래)가 매번 독립적으로
  // evalMoveKind(짧은 movetime의 별도 얕은 탐색)를 새로 돌려 fenMoves가 이미 계산해 둔(훨씬 깊은
  // MultiPV 탐색 결과 기반) 등급과 어긋났다. 표준 모드의 go()가 이미 하는 것과 똑같이, fenMoves에서
  // 이 수를 찾아 그 등급을 그대로 pin해 두 곳이 항상 일치하게 한다.
  const goFen = useCallback((san) => {
    if (gameDrawn) return;   // (v0.3.5 버그 수정) gameEndState가 fenRoot를 지원하게 되면서 FEN 모드도 이제 정확히 판정되므로, 표준 모드(go)와 똑같이 게이팅한다.
    playMoveSfx(san);
    const fm = fenMoves.find((x) => stripSuffix(x.san) === stripSuffix(san));
    stampQ(sans, board, color, san, fm);
    setSans([...sans, san]);
    setFuture((future.length && stripSuffix(future[0]) === stripSuffix(san)) ? future.slice(1) : []);
    setSel(null); setDrag(null);
  }, [sans, future, gameDrawn, fenMoves, board, color, stampQ]);

  const tryMove = useCallback((from, to) => {
    if (from[0] === to[0] && from[1] === to[1]) return false;
    const dests = fenRoot ? fenLegalDests(from[0], from[1], color, board, fenReplay.rights, ep) : liveLegalDests(sans, from[0], from[1], color, board, ep);
    if (!dests.some(([r, c]) => r === to[0] && c === to[1])) return false;
    const pc = board[from[0]][from[1]];
    if (pc && pc.t === "P" && ((color === "w" && to[0] === 0) || (color === "b" && to[0] === 7))) { setPromoPrompt({ from, to }); return true; }   // (기능5) 프로모션 선택
    const san = buildSan(board, from[0], from[1], to[0], to[1], color, ep);
    if (!san) return false;
    if (fenRoot) { goFen(san); return true; }
    const mm = moves.find((x) => stripSuffix(x.san) === stripSuffix(san));
    if (mm) go(mm.san, false); else go(san, true);   // 블록에 있으면 표준 SAN으로, 없으면 사용자 수 블록 생성
    return true;
  }, [board, color, go, goFen, moves, ep, fenRoot, fenReplay]);
  // (v0.1.3 기능) 엔진 라인을 클릭하면 그 라인의 첫 수(지금 위치에서 바로 다음 수)를 둔다 —
  // tryMove와 같은 규칙으로, 후보 수 블록에 이미 있으면 그 표준 SAN으로, 없으면 사용자 수로 둔다.
  // (FEN 모드에는 애초에 후보 수 패널이 없어 이 경로로 호출될 일이 없다.)
  const playEngineMove = useCallback((san) => {
    if (focus) return;
    const mm = moves.find((x) => stripSuffix(x.san) === stripSuffix(san));
    if (mm) go(mm.san, false); else go(san, true);
  }, [focus, moves, go]);
  const completePromo = useCallback((piece) => {
    if (!promoPrompt) return;
    const { from, to } = promoPrompt; setPromoPrompt(null); setSel(null); setDrag(null);
    const san = buildSan(board, from[0], from[1], to[0], to[1], color, ep, piece);
    if (!san) return;
    if (fenRoot) { goFen(san); return; }
    const mm = moves.find((x) => stripSuffix(x.san) === stripSuffix(san));
    if (mm) go(mm.san, false); else go(san, true);
  }, [promoPrompt, board, color, ep, moves, go, goFen, fenRoot]);

  const onSquareClick = useCallback((sq) => {
    const p = board[sq[0]][sq[1]];
    if (sel) { if (tryMove(sel, sq)) return; if (p && p.c === color) { setSel(sq); return; } setSel(null); return; }
    if (p && p.c === color) setSel(sq);
  }, [sel, board, color, tryMove]);
  const onPieceDrag = useCallback((sq) => { const p = board[sq[0]][sq[1]]; if (p && p.c === color) { setDrag(sq); setSel(sq); } }, [board, color]);
  const onDrop = useCallback((sq) => { if (drag) { tryMove(drag, sq); setDrag(null); setSel(null); } }, [drag, tryMove]);

  // (UI4) 기보의 특정 수(ply)로 바로 이동 — 지나쳐 되돌린 수들은 지우지 않고 future 앞쪽에 보존한다.
  // <(뒤로) 버튼도 결국 "한 수만큼 되돌리기"이므로 이 함수로 통일한다.
  // (v0.8.3, 사용자 요청: 수를 빠르게 넘겨도 렉 없이) 이전/다음/기보 점프는 화면 갱신을 startTransition으로 —
  //  예전엔 클릭 한 번마다 앱 전체(분석 탭·수 블록·엔진 라인·통계)를 그 자리에서 다 그린 뒤에야 다음 클릭을 받아, 연타하면 클릭이 밀렸다.
  //  이제 클릭은 바로 받고 그리기는 끊어서 하며, 더 새 클릭이 오면 낡은 그리기는 버리고 마지막 포지션만 그린다.
  //  아직 화면에 반영 안 된 이동이 줄 서 있을 수 있으므로, 다음 클릭은 그 '대기 중인 수순'(navQueueRef)을 기준으로 계산한다(연타한 횟수만큼 정확히 이동).
  const navQueueRef = useRef([]);
  useEffect(() => {
    const q = navQueueRef.current; const k = q.findIndex((e) => e.sans === sans);
    navQueueRef.current = k >= 0 ? q.slice(k + 1) : [];   // 다른 경로(보드에서 수 두기 등)로 수순이 바뀌었으면 대기열을 비운다
  }, [sans]);
  const navBase = () => { const q = navQueueRef.current; return q.length ? q[q.length - 1] : { sans, future }; };
  const navCommit = (nSans, nFuture) => {
    navQueueRef.current = [...navQueueRef.current, { sans: nSans, future: nFuture }];
    startTransition(() => { setSans(nSans); setFuture(nFuture); setSel(null); setLastQ(null); });
  };
  const jumpTo = (ply) => {
    const { sans: bSans, future: bFuture } = navBase();
    if (ply < 0 || ply === bSans.length) return;
    // (18차 UX3) 앞으로 점프 — 기보에 계속 표시되는 future(되돌린 수들)를 클릭하면 그 수까지 다시 둔다.
    if (ply > bSans.length) {
      const take = ply - bSans.length;
      if (take > bFuture.length) return;
      navCommit([...bSans, ...bFuture.slice(0, take)], bFuture.slice(take));
      return;
    }
    const dropped = bSans.slice(ply);
    startTransition(() => setExtra((prev) => {
      let changed = false; const n = { ...prev };
      for (let i = bSans.length - 1; i >= ply; i--) {
        const mv = bSans[i]; const pkey = bSans.slice(0, i).join(" ");
        if (n[pkey] && n[pkey].includes(mv)) { const arr = n[pkey].filter((x) => x !== mv); if (arr.length) n[pkey] = arr; else delete n[pkey]; changed = true; }
      }
      return changed ? n : prev;
    }));
    navCommit(bSans.slice(0, ply), [...dropped, ...bFuture]);
  };
  const back = () => jumpTo(navBase().sans.length - 1);
  // 앞으로 한 수 — 도착칸 수 아이콘(lastQ)은 아래 '마지막 수 재평가' effect가 새 포지션에서 다시 매긴다.
  const fwd = () => {
    const { sans: bSans, future: bFuture } = navBase();
    if (!bFuture.length) return;
    navCommit([...bSans, bFuture[0]], bFuture.slice(1));
  };
  const reset = () => { setSans([]); setFuture([]); setSel(null); setLastQ(null); };
  // (v0.1.3 기능) 컴퓨터 환경에서 A/D키나 </>키로 보드 하단의 이전/다음 버튼과 동일하게 수를 되돌리고
  // 넘길 수 있게 한다. 입력창에 타이핑 중이거나(PGN 붙여넣기·퍼즐 번호 입력 등) 단축키 조합(Ctrl/Alt/
  // Meta) 중에는 가로채지 않고, 집중분석 중에는 버튼 자체가 비활성화되므로 키보드도 함께 끈다.
  useEffect(() => {
    const onKey = (e) => {
      if (focus || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target && e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable)) return;
      if (e.key === "a" || e.key === "A" || e.key === "<") { e.preventDefault(); back(); }
      else if (e.key === "d" || e.key === "D" || e.key === ">") { e.preventDefault(); fwd(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus, back, fwd]);

  // (사용자 요청) 집중 분석 화면 안에서 다른 수의 집중 분석으로 이동(onJump=enterFocusAt)했다가
  // "<-"(뒤로가기)를 누르면, 홈(보드)으로 곧장 나가 버리는 대신 방금 있던 집중 분석으로 한 단계씩
  // 되돌아가야 한다 — 지나온 집중 분석들을 스택으로 쌓아 둔다.
  const [focusStack, setFocusStack] = useState([]);
  const enterFocus = (m) => {
    const childKey = [...sans, m.san].join(" ");
    const name = m.name || (snapNode([...sans, m.san]) || {}).opening?.name || m.san;
    const isNew = m.book ? unlockOpening(childKey, name) : false;   // (UX2) 비이론 수는 도감 해금/알림 없음
    setFocusStack([]); // 보드에서 새로 들어가는 진입이라, 되돌아갈 이전 집중 분석이 없다.
    setSans([...sans, m.san]); setFuture([]); setSel(null); setLastQ(null);   // (v0.6.6) 집중 분석 중 보드 수순 = 보고 있는 수까지 — 탐색 페이지의 다음 수가 이 수의 다음 수로 나온다
    setFocus({ sans: [...sans], san: m.san, m, ply, isNew, name });
  };
  // (버그 수정) 집중분석 중 다른 수의 집중분석으로 이동(onJump)했다가 나가면, 보드가 원래 진입했던
  // 위치로 돌아가 버려 방금 살펴본 수순이 사라졌었다 — 나갈 때 보드를 마지막으로 보던 집중분석
  // 위치(수순)로 맞춘다.
  const exitFocus = () => {
    // (사용자 요청) 스택에 이전 집중 분석이 남아 있으면 홈으로 나가지 않고 그 자리로 한 단계 되돌아간다.
    if (focusStack.length) {
      const prev = focusStack[focusStack.length - 1];
      setFocusStack((s) => s.slice(0, -1));
      setSans([...prev.sans, prev.san]); setFuture([]); setSel(null); setLastQ(null);
      setFocus(prev);
      return;
    }
    if (focus) { setSans([...focus.sans, focus.san]); setFuture([]); setSel(null); setLastQ(null); }
    setFocus(null);
  };
  const enterFocusAt = (tSans, tSan, opts) => {
    const node2 = snapNode([...tSans, tSan]);
    const name = (node2 && node2.opening) ? node2.opening.name : tSan;
    unlockOpening([...tSans, tSan].join(" "), name);
    const pnode = snapNode(tSans); const mm = pnode && pnode.moves.find((x) => stripSuffix(x.san) === stripSuffix(tSan));
    // 이미 집중 분석 중이었다면(다른 집중 분석에서 링크를 눌러 옮겨온 것) 그 집중 분석을 스택에
    // 쌓아 뒤로가기로 되돌아올 수 있게 한다. 집중 분석 밖(보드·PGN 등)에서의 진입이면 새 세션이다.
    // (v0.6.6) 집중 분석 기보에서 수를 눌러 옮길 때(opts.replace)는 되돌아갈 스택을 쌓지 않는다 — 한 경로 안의 이동이다.
    if (!(opts && opts.replace)) setFocusStack((s) => (focus ? [...s, focus] : []));
    setSans([...tSans, tSan]); setFuture([]); setSel(null); setLastQ(null);
    setFocus({ sans: [...tSans], san: tSan, m: mm || { san: tSan }, ply: tSans.length, isNew: false, name });
  };
  // (기능) 집중분석의 마스터 대국을 클릭 — 집중분석을 종료하고 그 대국의 마지막 포지션으로 보드를 옮긴 뒤,
  // 보드 상단 SequenceBar에 그 대국의 전체 기보가 표시되도록 sans를 그 대국의 전체 수순으로 교체한다.
  // (v0.8.0, 사용자 요청: 유저 통계 "대국 보기"가 작동하지 않는 것처럼 보임) 집중 분석을 닫고 대국을 연 뒤, 분석 탭을 아래로 내려 둔 상태라도
  //  보드가 보이게 스크롤한다 — 예전엔 보드가 화면 밖에 있으면 아무 일도 일어나지 않은 것처럼 보였다.
  const revealBoard = () => { requestAnimationFrame(() => requestAnimationFrame(() => { try { const el = document.querySelector("[data-analysis-board]"); if (el) { const r = el.getBoundingClientRect(); if (r.top < 60 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: "smooth", block: "start" }); } } catch { } })); };
  const onOpenMasterGame = async (gameId, atPly) => {
    const gameSans = await fetchAnyMasterGamePgn(gameId);   // 실패하면 그대로 throw — 호출부(FocusPanel)에서 오류 메시지를 표시한다
    if (!gameSans || !gameSans.length) throw new Error(t("빈 기보"));
    // (18차 UX8) 전체 기보를 불러오되, 보드는 집중분석에서 보던 수까지만 진행된 상태로 열고
    // 이후 수들은 future로 보존 — 기보에는 전체 수순이 흐리게 표시되고 클릭/▶로 이어볼 수 있다.
    // (v0.6.6) atPly(그 대국에서 n번째 수까지)가 오면 거기까지 진행된 상태로 연다 — 이 수 직후 진행 미리보기에서 고른 수.
    const upto = atPly != null ? Math.max(1, Math.min(atPly, gameSans.length)) : focus ? Math.min(focus.ply + 1, gameSans.length) : 1;   // (v0.8.6, 사용자 요청) 집중 분석 밖 검색 버튼은 첫 수부터
    setFocus(null); setFocusStack([]); setSans(gameSans.slice(0, upto)); setFuture(gameSans.slice(upto)); setSel(null); setLastQ(null);
    revealBoard();
  };
  // (v0.2.1 기능) 마스터 대국의 초록 리뷰 버튼 — "보기"(onOpenMasterGame)와 달리 분석 보드는 그대로
  // 두고, 그 대국의 전체 기보를 곧장 /review로 넘긴다. Lichess 마스터 DB의 white/black은 {name,rating}
  // 형태라 reviewPlayerInfo가 기대하는 {username,rating}로 옮겨 담아야 실제 대국자 이름·레이팅이 뜬다.
  const onOpenMasterGameReview = async (g) => {
    const gameSans = await fetchAnyMasterGamePgn(g.id);   // 실패하면 그대로 throw — 호출부(FocusPanel)에서 오류 메시지를 표시한다
    if (!gameSans || !gameSans.length) throw new Error(t("빈 기보"));
    onOpenReview && onOpenReview({
      sans: gameSans,
      white: { username: (g.white && g.white.name) ? fullPlayerName(g.white.name) : null, rating: (g.white && g.white.rating != null) ? g.white.rating : null },
      black: { username: (g.black && g.black.name) ? fullPlayerName(g.black.name) : null, rating: (g.black && g.black.rating != null) ? g.black.rating : null },
    });
  };
  // (19차 기능2) 내 chess.com 대국을 클릭 — 기보를 이미 갖고 있으므로(fetch 불필요) 그대로 보드에 로드.
  // (v0.7.9) atPly: 그 대국에서 n번째 수까지 진행된 보드로 연다(전체 통계 기보에서 수를 눌렀을 때, 마스터 onOpenMasterGame과 같음).
  const onOpenMyGame = (gameSans, atPly) => {
    if (!gameSans || !gameSans.length) return;
    const upto = atPly != null ? Math.max(1, Math.min(atPly, gameSans.length)) : focus ? Math.min(focus.ply + 1, gameSans.length) : 1;   // (v0.8.6, 사용자 요청) 집중 분석 밖 검색 버튼은 첫 수부터
    setFocus(null); setFocusStack([]); setSans(gameSans.slice(0, upto)); setFuture(gameSans.slice(upto)); setSel(null); setLastQ(null);
    revealBoard();
  };
  // (v0.2.0 기능) "게임 리뷰" — 예전엔 대국을 분석 보드에 불러오며 즉석 분석 모드(AnalysisModal)를
  // 자동으로 열었는데, 이제 결과·상대·타임클래스 같은 대국 메타데이터까지 갖춘 전용 /review
  // 페이지로 완전히 넘긴다(분석 보드 상태는 건드리지 않는다).
  const onOpenMyGameAnalyze = (g) => { onOpenReview && onOpenReview({ sans: g.moves, color: g.color, result: g.result, rating: g.rating, timeClass: g.timeClass, opening: g.opening, endTime: g.endTime, white: g.white, black: g.black, id: g.id }); };
  // (UI2) PGN 붙여넣기로 검증된 수순을 그대로 이어서 두도록 불러온다(FEN 모드였다면 표준 시작
  // 위치로 돌아가는 것이므로 함께 해제한다).
  const onLoadPgn = (movesList) => { setFocus(null); setFocusStack([]); setFenRoot(null); setSans(movesList); setFuture([]); setSel(null); setLastQ(null); };

  // (버그 수정) FEN 모드에서는 sans가 표준 시작 위치 기준 스냅샷과 무관하므로 조회하지 않는다 — 특히
  // sans=[]는 실제 표준 시작 위치와 구분되지 않아, 조회하면 이 위치와 무관한 이론 정보가 섞여 든다.
  const node = fenRoot ? null : snapNode(sans);
  const openingName = node && node.opening ? node.opening.name : null;
  const stageTitle = fenRoot ? t("{0} {1} 차례", (moveNumber(ply, startColor)), color === "w" ? t("백") : t("흑")) : ply === 0 ? t("1수, 백의 첫 수") : (openingName || t("{0} 차례", (moveNumber(ply))));

  // (UI5) 헤더 블록에 현재 수(직전에 두어진 수) 정보 표기
  const lastSan = sans.length ? sans[sans.length - 1] : null;
  const parentKey = sans.length ? sans.slice(0, -1).join(" ") : "";
  const parentNode = (!fenRoot && sans.length) ? snapNode(sans.slice(0, -1)) : null;
  const curMove = (parentNode && lastSan) ? parentNode.moves.find((mm) => stripSuffix(mm.san) === stripSuffix(lastSan)) : null;
  const curName = (nameOverride(parentKey, lastSan) ?? (curMove ? curMove.name : null));
  const curKind = (lastQ && lastQ.kind && lastQ.kind !== "pending") ? lastQ.kind : (curMove ? (curMove.book ? "book" : "good") : null);
  // (v0.2.6 버그 수정) snapNode의 curMove는 마스터/Lichess 채택률 필드가 없는 정적 데이터라, 다음 수
  // 블록(MoveTile)이 이미 그 필드들로 계산해 보여준 키워드와 다시 계산하면 자주 어긋났다 — 블록에
  // 실제로 떴던 키워드(pinnedKwRef)가 있으면 그걸 그대로 쓰고, 없을 때만(블록을 거치지 않고 바로
  // 도달한 경우 등) 기존 방식으로 계산한다.
  const pinnedKw = lastSan ? pinnedKwRef.current[parentKey + "|" + stripSuffix(lastSan)] : null;
  // (v0.7.6) 블록을 거치지 않고 도달했으면(기보 이동 등) 직전 포지션에서 같은 자동 규칙으로 계산한다(평가·채택률을 모르면 그 조건만 건너뜀).
  const curKws = pinnedKw || (lastSan && !fenRoot ? autoMoveKeywords({ san: lastSan, color: sans.length % 2 === 1 ? "w" : "b", board: (() => { try { return boardFromSans(sans.slice(0, -1)); } catch { return null; } })(), book: !!(curMove && curMove.book), ply: sans.length - 1, adopt: curMove ? (curMove.allAdopt !== undefined ? curMove.allAdopt : curMove.adopt) : null }) : []);
  // (18차 UI9) 현재 수 블록에도 일반 수 블록과 동일한 통계(채택률 바·회수·승률 바)를 표기 —
  // 부모 포지션의 Lichess 통계에서 현재 수의 wdl/adopt/games를 가져온다.
  const [curStat, setCurStat] = useState(null);
  const curGames = curStat && curStat.games != null ? curStat.games : (curMove && curMove.games != null ? curMove.games : null);   // (v0.6.6) 기준 토글(전체/마스터)을 따르는 실제 조회값 우선
  // (사용자 요청) 이 fetch가 아직 끝나지 않은 동안 통계 블록 자체를 숨기는 대신 3-dot bounce
  // 인디케이터로 로딩 중임을 보여준다 — MoveTile의 statsLoading과 같은 목적.
  const [curStatLoading, setCurStatLoading] = useState(false);
  useEffect(() => {
    let cc = false; setCurStat(null);
    // (v0.5.1 버그 수정) FEN 모드의 sans는 "이 FEN부터 둔 수순"이라 표준 시작 위치 기준의 Lichess
    // 조회(fetchLichess)와 무관하다 — liveOn만으로는 이 조회 자체를 막지 못해(liveOn은 실시간 엔진
    // 평가용 플래그일 뿐), FEN 모드 현재 수 블록에 전혀 무관한 위치의 채택률·승률 통계가 섞여
    // 들었다. fenRoot가 있으면 아예 조회하지 않는다.
    if (!lastSan || !liveOn || fenRoot) { setCurStatLoading(false); return; }
    setCurStatLoading(true);
    // (v0.6.6 버그 수정) 위 기준 토글(전체/마스터)을 따른다 — 예전엔 항상 일반 통계만 조회해, 마스터로 바꿔도 현재 수 블록의 회수·채택률·승률이 그대로였다.
    fetchLichess(sans.slice(0, -1), mode === "master").then((r) => {
      if (cc || !r) return;
      const mm = r.moves.find((x) => stripSuffix(x.san) === stripSuffix(lastSan));
      if (mm) setCurStat({ wdl: mm.wdl, adopt: mm.adopt, games: mm.games, posTotal: r.posTotal });
    }).catch(() => { }).finally(() => { if (!cc) setCurStatLoading(false); });
    return () => { cc = true; };
  }, [key, liveOn, fenRoot, mode]);
  // (사용자 요청) v0.4.5/0.4.6에서 일반 수 블록(MoveTile)에만 적용됐던 리체스 통계 개선(0에서
  // 실제 값까지 세어 올라가는 애니메이션, 채택률 소수 둘째 자리 표기, 더 진한 강조색)을 이 "현재
  // 수 블록"에도 완전히 동일하게 적용한다.

  const focusWide = useFocusWide();
  const fa = useFocusAnalysis(focus, { chesscom, engine, canEdit, canAdd, bumpContent, puzzles, contentVer });

  // (v0.2.6 버그 수정) 예전엔 이 "다음 수" 블록 목록(전체/마스터·채택률순/평가치순 선택 포함)이 항상
  // 오른쪽 칼럼에 그려져 있었지만, 집중분석(focus)이 켜지면 전체화면 오버레이(position:fixed,inset:0)가
  // 화면 전체를 덮어 이 칼럼은 실제로는 절대 보이지 않았다(특히 모바일에서 두드러짐 — 미니보드
  // 아래로 스크롤할 화면 자체가 없다). 이 JSX를 미리 변수로 뽑아 두고, focus가 꺼져 있을 때는 기존
  // 위치(오른쪽 칼럼)에 그대로 두되, focus가 켜지면 FocusPanel 안(미니보드 하단 페이지 2)으로
  // 넘겨 실제로 보이게 한다.
  // (v0.8.2 렉 수정) 수 블록 누르기 동작 — MoveTileItem이 건너뛰어도 늘 최신 상태로 실행되게 ref로 최신 함수를 들고, 넘기는 객체(tileActs)는 고정한다.
  const tileMoveOf = (san) => moves.find((x) => x.san === san) || { san };
  tileLatestRef.current = {
    click: (san) => (focus ? enterFocusAt(sans, san, { replace: true }) : fenRoot ? goFen(san) : go(san, false)),
    focus: (san) => (focus ? enterFocusAt(sans, san, { replace: true }) : enterFocus(tileMoveOf(san))),
    quest: (san) => onQuestBadgeClick && onQuestBadgeClick(matchedQuestOpeningName([...sans, san])),
  };
  // (v0.8.2 렉 수정) 새 포지션 목록이 들어오기 전(movesStale)에는 직전에 그린 수 블록 목록 요소를 그대로 다시 쓴다 — React가 같은 요소를
  //  보고 그 아래를 통째로 건너뛰어, 수를 둔 직후 급한 갱신(보드)에 블록 수십 개 다시 그리기가 끼지 않는다. 그동안 블록 누르기는 막는다
  //  (이전 포지션의 수를 지금 포지션에 두지 않게). 흐리게 하지는 않는다 — 한 박자 사이 투명도가 바뀌면 그것대로 깜빡임으로 보인다.
  const lastTileListRef = useRef(null);
  const lastRecCardRef = useRef(null);
  // (v0.8.3, 사용자 요청) 수를 빠르게 넘기는 동안은 수 블록 순위 이동 애니메이션(layout 측정)을 끄고, 한 포지션에 머물면(SETTLE_MS) 다시 켠다 — lib/useSettledKey.js
  const tilesSettled = useSettledKey(sans.join(" ") + "|" + (fenRoot ? "fen" : ""));
  const tileList = movesStale && lastTileListRef.current ? lastTileListRef.current : (moves.length === 0 ? null : (() => {
    const bk = moves.filter((m) => m.book);
    const nb = moves.filter((m) => !m.book);
    // (v0.6.6, 사용자 요청) 더보기·접기 없이 표시할 수 있는 수 블록을 항상 전부 보여준다.
    const shown = [...bk, ...nb];
    return (
      <>
        {/* (v0.2.4 기능) 평가치가 스트리밍되며 순위가 바뀌면(tiled의 rank 정렬) key가 그대로라
            React는 DOM을 그 자리에서 순간이동시킬 뿐이었다 — FadeIn(motion.div layout)으로
            감싸 순위가 바뀔 때 블록이 새 위치로 부드럽게 애니메이션되게 한다. */}
        {/* (v0.5.1 기능) FEN 모드의 수 블록은 goFen(이론/퀘스트 추적 없이 그냥 그 수를 둠)으로
            두고, 일일 퀘스트 배지와 "분석"(집중 분석 진입) 버튼은 전부 표준 시작 위치 데이터를
            전제하므로 숨긴다(hideFocus — 사용자 요청, MoveTile 참고). */}
        {/* 집중 분석 하단 페이지들이 첫 수 블록과 위쪽 높이를 맞추는 기준점(FocusPages가 읽는다) */}
        <span data-fp-anchor="" style={{ display: "block", height: 0 }} />
        <MoveTileWindow enabled={tileWindowOn} resetKey={sans.join(" ") + "|" + (fenRoot ? "fen" : "")}>
        {shown.map((m, i) => <MoveTileItem key={m.san} m={m} index={i} ply={ply} startColor={startColor} posGames={posGames} statsLoading={statsLoading} hideFocus={!!fenRoot} questBadge={!fenRoot && matchesQuestPath([...sans, m.san])} questClick={!fenRoot && !!onQuestBadgeClick} reorder={tilesSettled} narrow={!tileWindowOn} acts={tileActs} />)}
        </MoveTileWindow>
      </>
    );
  })());
  if (!movesStale) lastTileListRef.current = tileList;
  const nextMovesContent = (
    <>
      <div className="flex items-center justify-between flex-wrap" style={{ gap: 10, marginBottom: 10 }}>
        <div className="inline-flex" style={{ borderRadius: 9, background: "rgba(0,0,0,.06)", padding: 3, gap: 3 }} title={t("통계 범위: 전체 유저 대국 / 마스터 대국만")}>
          <button onClick={() => setMode("normal")} className="press" style={{ padding: "6px 12px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 11.5, fontWeight: 800, background: mode === "normal" ? T.ebony2 : "transparent", color: mode === "normal" ? T.brassHi : T.inkSoft }}>{t("전체")}</button>
          <button onClick={() => setMode("master")} className="press" style={{ padding: "6px 12px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 11.5, fontWeight: 800, background: mode === "master" ? T.ebony2 : "transparent", color: mode === "master" ? T.brassHi : T.inkSoft }}>{t("마스터")}</button>
        </div>
        <div className="inline-flex" style={{ borderRadius: 9, background: "rgba(0,0,0,.06)", padding: 3, gap: 3 }} title={t("비이론 수 정렬 기준")}>
          <button onClick={() => setSortBy("eval")} className="press" style={{ padding: "6px 12px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 11.5, fontWeight: 800, background: sortBy === "eval" ? T.ebony2 : "transparent", color: sortBy === "eval" ? T.brassHi : T.inkSoft }}>{t("평가치순")}</button>
          <button onClick={() => setSortBy("adopt")} className="press" style={{ padding: "6px 12px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 11.5, fontWeight: 800, background: sortBy === "adopt" ? T.ebony2 : "transparent", color: sortBy === "adopt" ? T.brassHi : T.inkSoft }}>{t("채택률순")}</button>
        </div>
      </div>
      {/* (v0.2.0 기능) 엔진이 이 포지션의 후보 수(수 블록)를 계산하는 동안 마스코트 안내를
          보여준다 — linesPending은 이미 "새 엔진 결과를 기다리는 중"을 정확히 추적하고
          있던 플래그라 그대로 재사용한다. */}
      {/* (v0.8.0, 사용자 요청) 계산 중 안내 — 방금 둔 수의 진영 코치(백 MILKU · 흑 KOKOA). 첫 위치에서는 MILKU. 수 블록이 아직 없으면 목록 자리를 채우는 큰 상자,
          이미 있으면 그 위의 낮은 상자. 수를 더 둘 수 없는 포지션(메이트·스테일메이트)에는 띄우지 않는다. */}
      {/* (v0.8.1, 사용자 요청) 수 블록이 하나라도 보이면 띄우지 않는다 — 블록 위에 끼어들면 목록 전체를 아래로 밀어내기 때문. */}
      {moves.length === 0 && legalMoveCount > 0 && (
        <CoachThinkingBox coach={sans.length === 0 && !fenRoot ? "milku" : color === "w" ? "kokoa" : "milku"} />
      )}
      <div style={{ pointerEvents: movesStale ? "none" : undefined }}>{tileList}</div>
    </>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* (버그 수정) 이 div는 grid 아이템인데 min-width 기본값이 auto라, 내부 기보 바 등이
          overflow-x:auto+min-width:0으로 자체 스크롤 처리를 해도 grid 트랙 자체가 콘텐츠의
          최소 폭(min-content)만큼 억지로 넓어져 모바일에서 보드가 화면 밖으로 밀려나는 원인이었다. */}
      <div style={{ minWidth: 0 }}>
        <div style={{ position: "relative", background: "linear-gradient(160deg,#2E1B10,#1B0F07)", borderRadius: 14, padding: 14, border: "1px solid #000", boxShadow: "inset 0 1px 0 rgba(255,255,255,.05)", minWidth: 0 }}>
          {/* (사용자 요청) FEN 모드에서는 상단 기보(SequenceBar)가 "이 포지션부터 둔 수순"만 보여줄 뿐
              어느 FEN에서 시작했는지는 화면 어디에도 남지 않았다 — 시작 포지션의 FEN 코드와, 그
              위치부터 이어지는 PGN 기보를 각각 복사할 수 있는 줄을 기보 바로 위에 둔다.
              (v0.5.1 UI, 사용자 요청) 예전엔 이 위에 "FEN 모드 — ..." 안내 배지 + 종료 버튼을 별도
              박스로 뒀는데, FEN 코드 줄과 중복된 정보였다 — 안내 박스를 없애고 종료 버튼만 이 줄로
              옮겼다. (v0.5.1 UI, 사용자 요청) FEN·PGN 두 줄을 별도 "column" 컨테이너로 감싸고, 종료
              버튼은 그 컨테이너의 형제(sibling)로 밖에 둬 — 바깥 flex 컨테이너의 align-items:center
              덕분에 종료 버튼이 저절로 두 줄을 합친 높이의 정중앙에 오게 한다(각 줄 안에 끼워 넣으면
              그 줄 하나의 높이에만 맞춰지므로 정중앙이 아니게 된다). 두 줄 모두 이제 "라벨(28px 고정
              폭) + 코드(flex) + 복사 버튼"으로 구조가 완전히 같아, 복사 버튼의 x좌표도 코드 길이와
              무관하게 두 줄에서 항상 같은 자리에 온다. */}
          {fenRoot && (
            <div style={{ marginBottom: 10, padding: "8px 11px", borderRadius: 9, background: "rgba(0,0,0,.18)", border: "1px solid rgba(255,255,255,.08)", display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ flex: "1 1 auto", minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                {[
                  { label: "FEN", key: "fen", value: fenRoot.raw },
                  { label: "PGN", key: "pgn", value: sansToPgnText(sans, fenRoot.turn) || t("(시작 위치)") },
                ].map((row) => (
                  <div key={row.key} className="flex items-center gap-2">
                    <span style={{ fontSize: 11, fontWeight: 800, color: T.brassHi, flexShrink: 0, width: 28 }}>{row.label}</span>
                    <code style={{ flex: "1 1 auto", minWidth: 0, overflowX: "auto", whiteSpace: "nowrap", fontSize: 11, color: T.ivoryHi, fontFamily: SEQ_FONT, WebkitOverflowScrolling: "touch" }}>{row.value}</code>
                    <button onClick={async () => { try { await navigator.clipboard.writeText(row.value); setFenCopied(row.key); setTimeout(() => setFenCopied((c) => (c === row.key ? null : c)), 1500); } catch { } }}
                      title={t("{0} 복사", (row.label))} className="press" style={{ flexShrink: 0, width: 22, height: 22, borderRadius: 6, background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.18)", color: T.brassHi, display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      {fenCopied === row.key ? <Check size={11} /> : <Copy size={11} />}
                    </button>
                  </div>
                ))}
              </div>
              <button onClick={exitFenMode} title={t("FEN 모드 종료")} className="press" style={{ flexShrink: 0, padding: "4px 10px", borderRadius: 7, border: "1px solid " + T.brass, background: "transparent", color: T.brassHi, fontWeight: 800, fontSize: 11, cursor: "pointer" }}>{t("종료")}</button>
            </div>
          )}
          <div className="mb-3 flex items-center justify-between gap-2">
            <SequenceBar sans={sans} future={future} onJump={focus ? undefined : jumpTo} drawn={gameDrawn} startColor={fenRoot ? fenRoot.turn : undefined} font={SITE_FONT} />
            <div className="flex items-center gap-2" style={{ flexShrink: 0 }}>
              {/* (v0.3.5 기능) 사용자 요청 — 예전에 "분석" 버튼이 있던 자리에 보드 편집기(펜 아이콘)를
                  두고, 분석 버튼은 다른 화면에서 쓰는 연두색+별 모양 리뷰 버튼(BestMoveJumpButton)으로
                  바꿔 이 줄의 맨 오른쪽으로 옮겼다.
                  (UI) 사용자 요청 — 펜/리뷰 버튼을 복사·붙여넣기 버튼과 같은 26px 크기로 맞추고, 펜
                  버튼 디자인도 복사/붙여넣기 버튼(iconBtn)과 동일하게 통일. 네 버튼 모두 같은 부모의
                  gap-2(8px)로 감싸 간격도 통일한다. */}
              <NotationTools sans={sans} startColor={fenRoot ? fenRoot.turn : undefined} />
              <button onClick={() => setEditorOpen(true)} title={t("보드 편집")} aria-label={t("보드 편집")} className="press" style={{ height: 26, padding: "0 9px", borderRadius: 7, background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.18)", color: T.brassHi, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, flexShrink: 0, fontSize: 11.5, fontWeight: 800, fontFamily: SITE_FONT }}><Pencil size={13} />{t("편집")}</button>
              {/* (18차 UI5) 와이파이 아이콘 + "라이브" 상태 텍스트 삭제 */}
              {/* (v0.2.0 기능) 기보 위 리뷰 버튼 — 예전엔 이 자리에서 즉석 분석 모드(AnalysisModal)를
                  띄웠지만, 이제 현재 기보(진행분+이후분)를 그대로 전용 /review 페이지로 넘긴다.
                  (v0.4.8 기능) FEN 모드에서도 그대로 리뷰를 연다 — ReviewPage가 이미 fenRoot를 온전히
                  지원하므로, 붙여넣은 포지션의 원본 FEN 문자열(fenRoot.raw)만 함께 넘기면 된다. */}
              <BestMoveJumpButton title={t("기보 분석(리뷰)")} size={26}
                onClick={() => onOpenReview && onOpenReview({ sans: [...sans, ...future], fenRoot: fenRoot ? fenRoot.raw : null })}
                disabled={(!fenRoot && [...sans, ...future].length < 1) || engine.status !== "ready"} />
            </div>
          </div>
          {/* (사용자 요청) 퍼즐 만들기 기능은 이 보드 편집기(분석 탭 수정 버튼)가 아니라 퍼즐 탭에서만
              가능하도록 옮겼다 — 여기서는 순수하게 포지션을 편집/적용하는 용도로만 쓴다. */}
          {editorOpen && (
            <BoardEditorModal
              initialFen={fenOfRoot(fenRoot, sans)}
              onClose={() => setEditorOpen(false)}
              onApply={(root) => { onLoadFen(root); setEditorOpen(false); }}
              onLoadPgn={(moves) => { onLoadPgn(moves); setEditorOpen(false); }}
            />
          )}
          {/* (사용자 요청) "잘리지 않을 정도로 최대한 크게" — 예전엔 이 폭을 모바일에서도 항상
              360px로 묶어 둬, 화면이 그보다 넓은 기기에서는 보드 좌우로 불필요한 여백만 남았다.
              lg(2단 레이아웃으로 바뀌는 지점) 미만에서는 카드 폭(100%)에 카드 자신의 좌우 패딩(14px
              씩)만큼 음수 마진으로 "흘러넘쳐" 카드 테두리까지 꽉 채우고, lg 이상(보드+다음 수 목록이
              좌우로 나란히 놓이는 데스크톱)에서만 흘러넘침 없이 기존처럼 360px로 묶어 옆 칼럼과
              균형을 맞춘다(className이 그 폭에서 margin/width를 다시 0/100%로 되돌린다). */}
          <div ref={boardRef} data-analysis-board="" className="lg:max-w-360 board-bleed" style={{ width: "calc(100% + 28px)", margin: "0 -14px", position: "relative", scrollMarginBottom: 84, scrollMarginTop: 72 }}>
            <BoardWithMaterial board={board} endFx={drawState.end ? { kind: drawState.end, loser: drawState.color } : null} flip={flip} textColor={T.brassHi} size={boardSize} arrows={arrows} legalTargets={legalTargets} selected={sel} onSquareClick={!focus ? onSquareClick : undefined} onPieceDrag={!focus ? onPieceDrag : undefined} onDrop={!focus ? onDrop : undefined} onMove={!focus ? tryMove : undefined} evalCp={boardEval} evalDepth={liveOn ? curDepth : null} interactive={!focus} lastQ={lastQ} hideMaterial showEval={!forcedPosition} reserveEvalGap gridRef={setPromoGridEl}
              belowEval={<div style={{ opacity: linesStale ? 0.45 : 1, transition: "opacity .2s" }}><EngineLines lines={engineLines} pending={linesPending} sans={linesStale ? linesSans : sans} startColor={startColor} width={Math.floor(boardSize / 8) * 8} onPlayFirst={!focus && !linesStale ? playEngineMove : undefined} forced={forcedPosition} maxLines={forcedPosition ? legalMoveCount : 3} /></div>} />
            {promoPrompt && (
              <ReviewPromoPrompt onPick={completePromo} onCancel={() => { setPromoPrompt(null); setSel(null); setDrag(null); }} color={promoPrompt.to[0] === 0 ? "w" : "b"} portalTo={promoGridEl} />
            )}
          </div>
          {/* (사용자 요청) 보드가 커진 만큼 그 아래 버튼들(뒤집기·초기화·PLAY·뒤로·앞으로)도 함께
              키워 균형을 맞춘다 — NavBtn 기본 40px 대신 46px, 아이콘도 한 단계씩 키운다. */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <NavBtn size={46} onClick={() => setFlip((v) => !v)} active={flip} label={t("보드 뒤집기")}><ArrowUpDown size={19} /></NavBtn>
              <NavBtn size={46} onClick={reset} disabled={!sans.length || !!focus} label={t("초기화")}><RotateCcw size={18} /></NavBtn>
            </div>
            {/* (사용자 요청) 봇과 직접 대국을 시작하는 PLAY 버튼 — 별도 줄 대신 나머지 네 버튼(뒤집기·
                초기화·뒤로·앞으로)과 같은 줄, 가운데에 작게 둔다. 전용 페이지(/play)를 새 히스토리
                항목으로 연다. */}
            {/* (버그 수정, 사용자 요청) 예전엔 지금 보드에 입력돼 있는 임의의 수순·포지션(sans/fenRoot)을
                그대로 넘겨, 보드 편집기로 만든 포지션(앙파상 등 특수 규칙 정보가 깨지기 쉬운)이나
                PGN 붙여넣기로 불러온 중간 국면에서도 곧장 봇 대국을 시작할 수 있었다 — 실제로 그런
                경로에서 앙파상이 불가능해지는 버그가 있었다. 근본적으로 "모든 /play 대국은 공통된
                표준 시작 위치로만" 진입하도록, 지금 보드가 표준 시작 위치 그대로가 아니면(fenRoot가
                있거나 sans에 이미 둔 수가 있으면) 이 버튼 자체를 비활성화하고 항상 빈 sans만 넘긴다. */}
            {/* (v0.6.6, 사용자 요청) PLAY 버튼 제거 */}
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <NavBtn size={46} onClick={back} disabled={!sans.length || !!focus} label={t("이전 수")}><ChevronLeft size={19} /></NavBtn>
              <NavBtn size={46} onClick={fwd} disabled={!future.length || !!focus} label={t("다음 수")}><ChevronRight size={19} /></NavBtn>
            </div>
          </div>
          {/* (v0.8.5, 사용자 요청) 새로 접속하면 빈 보드로 시작하고, 6시간 안에 보던 기보가 있었다면 여기서 불러온다(App.jsx analysisOffer, lib/analysisPos.js). */}
          {restoreOffer && !focus && <RestoreOfferCard offer={restoreOffer} onLoad={onLoadRestoreOffer} onDismiss={onDismissRestoreOffer} />}
        </div>
        {/* (18차 UX8) 집중분석은 전체 화면을 차지하는 별도 창(오버레이)으로 표시한다. */}
        {focus && (
          <CustomScroll hintBottom={6} style={{ position: "fixed", inset: 0, zIndex: 70, background: "radial-gradient(130% 120% at 50% -10%, #34230F 0%, #150C06 65%)" }}>
            <div style={{ maxWidth: focusWide ? 1180 : 620, margin: "0 auto", padding: "18px 16px 60px" }}>
              <FocusPanel boardSize={boardSize} onOpenTournament={onOpenTournament} fa={fa} onBack={exitFocus} onOpenPuzzleWizard={onOpenPuzzleWizard} onJump={enterFocusAt} onOpenMasterGame={onOpenMasterGame} onOpenMasterGameReview={onOpenMasterGameReview} onOpenMyGame={onOpenMyGame} onOpenMyGameAnalyze={onOpenMyGameAnalyze} nextMovesPanel={nextMovesContent} uid={uid} username={user} noteCap={noteCap} />
            </div>
          </CustomScroll>
        )}
        <div style={{ marginTop: 16 }}>
          {focus ? null : (
            <>
              {/* (18차 기능4) 주요 분기점이 설정된 위치는 기존 블록 그대로, 미설정 위치는 같은 디자인의
                  "수 추천" 블록(로고·텍스트만 교체)으로 이 위치의 추천 수와 그 이유를 보여준다.
                  (18차 UI9) 마스코트는 현재 수 블록에서 이 블록의 우상단으로 이동.
                  (v0.5.1 버그 수정) branchFor/recommendReasonFor가 순수하게 sans.join(" ")만으로
                  키를 만드는데, FEN 모드도 아직 한 수도 안 뒀을 때는 sans가 똑같이 []라 표준 시작
                  위치와 키가 겹친다 — 그 결과 전혀 무관한 FEN 포지션에서 "1.e4·1.d4가 압도적" 같은
                  표준 오프닝 추천 문구가 그대로 노출됐다(실제 재현 확인). 이 카드 자체가 표준 시작
                  위치의 큐레이션 데이터를 전제하므로 FEN 모드에서는 통째로 숨긴다. */}
              {/* (v0.8.2) 새 포지션 목록이 들어오기 전엔 직전 추천 카드를 그대로 둔다(이전 포지션 수를 지금 추천으로 보이지 않게, 다시 그리지도 않게) */}
              {!fenRoot && (movesStale && lastRecCardRef.current ? lastRecCardRef.current : (lastRecCardRef.current = (() => {
                const branch = branchFor(key);
                const rec = !branch ? (moves.find((m) => m.book && m.isMain) || moves.find((m) => m.book) || moves[0] || null) : null;
                const recSan = rec ? (rec.disp || rec.san) : null;
                const autoReason = rec ? ((rec.name ? t("‘{0}’ 이어지는 ", rec.name) : t("이 위치의 ")) + (rec.book ? t("대표 이론 수") : t("유력한 수")) + (rec.adopt != null ? t(". 전체 대국의 {0}%가 선택", rec.adopt.toFixed(1)) : "")) : null;
                const reason = recommendReasonFor(key) || autoReason;
                return (
                  <div style={{ position: "relative", background: T.paper, borderRadius: 12, padding: "12px 14px", border: "1px solid #DCCBA8", marginBottom: 16, boxShadow: "0 3px 0 #D7C19A" }}>
                    <div style={{ position: "absolute", top: 0, right: 6 }}><Mascot name={color === "w" ? "milku" : "kokoa"} emotion={(lastQ && lastQ.kind ? mascotForKind(lastQ.kind) : ["milku", "wink"])[1]} size={42} /></div>
                    {branch ? (
                      <>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "linear-gradient(180deg,#3A2516,#241509)", color: T.brassHi, fontSize: 11, fontWeight: 800, letterSpacing: ".02em", padding: "3px 9px", borderRadius: 8, marginBottom: 8 }}>{tx("{0} 주요 분기점", <Cpu size={12} />)}</span>
                        {/* (v0.7.5, 사용자 요청) 주요 분기점 글도 다른 언어로 쓰였으면 내 언어로 자동 번역(설정 > 언어에서 끔) */}
                        <UgcText text={branch} kind="content" render={(shown) => <ClampText resetKey={key}>{shown}</ClampText>} />
                      </>
                    ) : (
                      <>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "linear-gradient(180deg,#3A2516,#241509)", color: T.brassHi, fontSize: 11, fontWeight: 800, letterSpacing: ".02em", padding: "3px 9px", borderRadius: 8, marginBottom: 8 }}>{tx("{0} 수 추천", <ThumbsUp size={12} />)}</span>
                        {rec ? (
                          // (v0.7.5) 편집자가 직접 쓴 추천 이유(수 설명)는 자동 번역 대상 — 자동 문구(autoReason)는 이미 t()로 번역된다
                          recommendReasonFor(key) ? <UgcText text={reason} kind="content" render={(shown) => (
                            <ClampText resetKey={key}>
                              <b style={{ fontSize: 13.5 }}>{moveNumber(ply, startColor)}{recSan}</b>
                              {shown ? ", " + shown : null}
                            </ClampText>)} />
                          : <ClampText resetKey={key}>
                            <b style={{ fontSize: 13.5 }}>{moveNumber(ply, startColor)}{recSan}</b>
                            {reason ? ", " + reason : null}
                          </ClampText>
                        ) : (
                          <ClampText resetKey={key}>{lastMascot}</ClampText>
                        )}
                        {canEdit && <RecommendReasonEditor sentKey={key} bumpContent={bumpContent} />}
                      </>
                    )}
                    <span style={{ position: "absolute", bottom: -7, right: 30, width: 13, height: 13, background: T.paper, borderRight: "1px solid #DCCBA8", borderBottom: "1px solid #DCCBA8", transform: "rotate(45deg)" }} />
                  </div>
                );
              })()))}
              {!fenRoot && (canEdit || canAdd) && <BranchBanner sentKey={key} canEdit={canEdit} canAdd={canAdd} bumpContent={bumpContent} />}
              {/* 헤더(현재 수) 블록 — 마스코트 우상단 + 분석 버튼.
                  (17차) ply(=sans.length)는 "다음에 둘 차례"의 홀짝이므로, 직전에 두어진 수(이 블록이 보여주는 수)를
                  둔 쪽은 그 반대다 — ply 짝수(다음이 백 차례)면 직전 수는 흑이 두었으므로 KOKOA, 그 반대는 MILKU. */}
              {/* (19차 선행) 아무 수도 두어지지 않은 시작 위치(ply 0)에서는 현재 수 블록을 아예 표시하지 않는다. */}
              {sans.length > 0 && (
              <div style={{ position: "relative", minWidth: 0, borderRadius: 12, background: "linear-gradient(180deg," + T.ivoryHi + " 0%," + T.ivory + " 60%,#DFD0B2 100%)", borderLeft: "5px solid " + ((curKind && QCOLOR[curKind]) || T.brass), boxShadow: "0 4px 0 #B59A6E, 0 9px 16px -9px rgba(0,0,0,.55)", padding: "10px 12px" }}>
                {/* (v0.6.6, 사용자 요청) 다음 수 블록(MoveTile)과 같은 바탕·좌측 색 테두리·여백. (18차 UI9) 마스코트는 위의 주요 분기점/수 추천 블록으로 이동. (19차 선행) 총 대국수 표기 제거.
                    (버그) 제목 헤더(✨ 오프닝 이름)는 UI에서 삭제 — 상세 블록이 첫 요소가 되어 상단 구분선/여백 제거. */}
                {lastSan && (
                  <div>
                    {/* (v0.6.6, 사용자 요청) 다음 수 블록(MoveTile)과 같은 배치 — 키워드(최상단, 고정 높이) / 수 + 평가치 + 분석 버튼(우측 고정) / 오프닝 이름(한 줄 고정, 길면 자동으로 흘러감) */}
                    <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
                      {curKind && QCOLOR[curKind] && <span onClick={(e) => e.stopPropagation()}><CircleBadge kind={curKind} descOnClick /></span>}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            {curKws.length > 0 && <div style={{ marginBottom: 6, minHeight: 19 }}><KeywordScroll kws={curKws} /></div>}
                            <div style={{ display: "flex", alignItems: "baseline", gap: 8, whiteSpace: "nowrap" }}>
                              <span style={{ fontSize: 16, fontWeight: 800, color: T.ink }}>{moveNumber(ply - 1, startColor)}{lastSan}</span>
                              {posEval && (posEval.cp != null || posEval.mate != null) && <span style={{ fontFamily: SITE_FONT, fontSize: 13, fontWeight: 700, color: (curKind && QCOLOR[curKind]) || T.inkSoft }}>{fmtEvalCp(posEval.cp, posEval.mate, posEval.plies)}</span>}
                            </div>
                            {curName && <MarqueeText height={19} style={{ marginTop: 2, fontSize: 12.5, color: T.ink, fontWeight: 600 }}>{curName}</MarqueeText>}
                          </div>
                          {!fenRoot && <button onClick={() => enterFocusAt(sans.slice(0, -1), lastSan)} className="press" style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 3, padding: "5px 9px", borderRadius: 8, background: T.ebony2, color: T.brassHi, fontSize: 11.5, fontWeight: 700, border: "1px solid #000", cursor: "pointer", whiteSpace: "nowrap" }}>{tx("{0} 분석", <Play size={11} />)}</button>}
                        </div>
                          {curKind && <div style={{ marginTop: 7, fontSize: 12, fontWeight: 800, color: QCOLOR[curKind] || T.inkSoft }}>{QLABEL[curKind]}</div>}
                          {/* (18차 UI9) 일반 수 블록과 동일한 레이아웃의 수 통계(채택률 바 + 회수/%) + 승률 바.
                              (사용자 요청) MoveTile과 완전히 동일하게 — 게이지 바 폭을 다시 한번 줄여(20%)
                              "a/b" 회수 표기와 채택률(%) 오른쪽 여백을 모두 확보하고, 회수는 0부터 세어
                              올라가는 애니메이션, 채택률은 소수 둘째 자리까지 진한 강조색으로 표기한다.
                              fetch가 아직 안 끝났으면(curStatLoading) 블록을 숨기는 대신 3-dot bounce
                              인디케이터를 보여준다. */}
                          {/* (v0.8.5, 사용자 요청) 이 수의 Lichess 통계가 0판이면 회수·채택률 줄을 아예 보이지 않는다. */}
                          {(curStat || curStatLoading) && !(curStat && curStat.games === 0) && (
                            <>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 7 }}>
                                <div style={{ flex: "0 1 20%", minWidth: 0, height: 5, borderRadius: 3, background: "rgba(0,0,0,.12)", overflow: "hidden" }}>
                                  <div style={{ width: Math.min(100, (curStat && curStat.adopt) || 0) + "%", height: "100%", background: QCOLOR[curKind] || T.brass, opacity: .85 }} />
                                </div>
                                {/* (사용자 요청) 채택률(%) 텍스트는 항상 블록 기준 오른쪽 정렬. */}
                                <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flex: 1, minWidth: 0, fontSize: 11, color: T.inkSoft, fontFamily: SITE_FONT }}>
                                  <span style={{ whiteSpace: "nowrap" }}>{curStat && curStat.games != null ? <><CountUpText value={curStat.games} durationMs={900} format={fmtFull} />{curStat.posTotal != null ? <>{" / "}<CountUpText value={curStat.posTotal} durationMs={500} format={fmtFull} /></> : null}</> : curStatLoading ? <PendingDots size={10} /> : "-"}</span>
                                  <span style={{ color: T.ink, fontWeight: 700, flexShrink: 0, textAlign: "right" }}>{curStat && curStat.adopt != null ? <><CountUpText value={curStat.adopt} durationMs={900} decimals={2} />%</> : curStatLoading ? <PendingDots size={10} /> : "-"}</span>
                                </span>
                              </div>
                              {curStat && curStat.wdl && <div style={{ marginTop: 7 }}><WinBar wdl={curStat.wdl} height={6} /></div>}
                            </>
                          )}
                      </div>
                    </div>
                  </div>
                )}
                {/* (v0.6.6, 사용자 요청) 내장 수 설명(explainFor)은 표시하지 않는다 — 해설은 유저가 직접 쓴 것만 */}
              </div>
              )}
            </>
          )}
        </div>
      </div>
      {/* (사용자 요청, 방어적 보강) 왼쪽 보드 칼럼(위 minWidth:0 주석 참고)과 똑같이, 이 오른쪽
          그리드 아이템도 minWidth:0을 명시한다 — 다음 수 블록 안의 긴 오프닝 이름·회수 텍스트 등이
          늘어나도 이 grid 트랙 자체가 콘텐츠의 최소 폭만큼 억지로 넓어지지 않게 막아, 그로 인해
          같은 열(모바일 단일 컬럼)에 있는 보드 칸 폭이 수를 둘 때마다 미세하게 흔들리는 걸 예방한다. */}
      <div style={{ minWidth: 0 }}>
        {/* (v0.2.6 버그 수정) 집중분석(focus) 중엔 이 오른쪽 칼럼이 전체화면 오버레이에 완전히 가려
            보이지 않았다 — nextMovesContent를 FocusPanel 안(미니보드 하단 페이지 2)으로 넘겨 거기서
            보여주므로, 여기서는 focus가 꺼져 있을 때만 렌더링해 중복 렌더를 피한다. */}
        <div>{!focus && nextMovesContent}</div>
      </div>
    </div>
  );
}