import { SITE_URL } from "./lib/siteConfig.js";
import { plainPath } from "./lib/shareLang.js";
import { decideSession, loadRefresh, loadSessUid, offlineAccount, settleWithin, watchSession } from "./lib/sessionSync.js";
import { onTabMessage, rememberSynced, shareIfChanged } from "./lib/tabSync.js";
import { chatPath, forgetPopoutTab, isPopoutTab, nextWinDepth, notePopoutTab, parseWindowPath, popoutPath, windowReturnPlan, WINDOW_PATH } from "./lib/windowPages.js";
import { setUgcSelf } from "./components/UgcText.jsx";
import { PATH_KEY, PATH_EVENT, readPathAt } from "./lib/puzzlePathProgress.js";
import { LEADERBOARD_EVENT } from "./lib/leaderboardNav.js";
import { StreakCount } from "./components/streakCount.jsx";
import { setMasterNav } from "./lib/masterNav.js";
import { normalizeReviewGame } from "./lib/reviewGame.js";
import { ActivityVisible, startActivitySync } from "./lib/myActivity.js";
import { AnalysisWithGrowth } from "./app/growthHome.jsx";
import { parseMasterPath, masterPath, setMasterPageHandler } from "./lib/masterPages.js";
import { setTitleNav } from "./lib/titleNav.js";
import { useRef, useState, useEffect, useCallback, useMemo, useLayoutEffect } from "react";
import { tierFromXp, rollLineXp, TIERS } from "./lib/tierSystem.js";
import { SB_TOKEN, SB_ON, sbRpc, sbSelect, sbTokenLeftMs } from "./lib/supabaseClient.js";
import { engineNeedsDownload, initDownloadedEngines } from "./lib/engineDownload.js";
import { closeExternalBrowser, decideBackAction, exitApp, installNativeLinkGuard, isNativeApp, listenBackButton, listenDeepLinks, parseAuthFragment, parseDeepLink, takePkceVerifier } from "./lib/nativeApp.js";
import { REMINDER_EVENT, listenReminderTap, syncReminders } from "./lib/dailyReminder.js";
import { cachedSupporter, cacheSupporter, quickReviewAllowed, reviewAdsOn } from "./lib/supporter.js";
import { loadBgmVolume, loadBgmPref, saveBgmPref, saveBgmVolume, loadSfxPref, loadSfxVolume, saveSfxPref, saveSfxVolume, playSfx, loadReviewSpeedPref, saveReviewSpeedPref, loadReviewVolatilityPref, saveReviewVolatilityPref, loadQuickReviewPref, saveQuickReviewPref, QUICK_REVIEW_ENGINE } from "./lib/prefs.js";
import { PUSH_PREF_EVENT, askPushOnce, clearDeliveredPush, listenPushTap, syncPush } from "./lib/pushNotify.js";
import { parseFenFull, sansToFen, stripSuffix } from "./lib/chessRules.js";
import { loadCcSeen, saveCcSeen, latestEndTime, pendingCcGames, ccGameKey, recordAround, ratingDeltaOf } from "./lib/ccGameToast.js";
import { BOARD_SKINS, PIECE_SKINS, T, MOTION_EASE } from "./lib/theme.js";
import { gachaPull, ownedPieceTypes, ownsBoard } from "./lib/gacha.js";
import { isPuzzleSequenceValid, puzzleEloUpdate } from "./lib/puzzleRating.js";
import { SkinContext } from "./components/pieces.jsx";
import { SITE_FONT } from "./components/engineLines.jsx";
import { Search, Users, MessageCircle, Star, Send, Check } from "./components/ocIcons.jsx";   // (v0.7.5) OpenChess 파셋 아이콘(예전 lucide 대체)
import { AnimatePresence, motion } from "framer-motion";
import { useTabFade, ScrollTopButton } from "./components/motionKit.jsx";
import { CONTENT, CoinIcon, DEFAULT_MOVE_FX_MODE, DEV_ACCOUNT, ENGINE_PROFILES, EngineContext, MaterialIcon, MinigamePrefsContext, PuzzleShareSheet, VisualPrefsContext, achievableTitles, featuredTitlesFor, ccTitleStats, computeTitleMetrics, sanitizeTitleSet, titleDef, validTitleId, chatConvPrefsFetch, chatFetchAll, chatMarkRead, computeDexLayout, friendAccept, friendEdges, friendRemove, getAnalysisPool, invalidateBookIndex, isConstrainedDevice, loadContent, moveFxModeFromSaved, notifyCreate, puzzleDeleteRemote, puzzleFetch, puzzleNo, puzzleShare, puzzleTreeOf, isSupportedPuzzle, resolveReviewIdentifier, reviewGameIdentifier, reviewGameKey, reviewStorageKey, reviewedGameFetch, reviewedGameShare, setSacConfirmEvaluator, snapNode, solvedLineTagsOf, starsOf, themesOf, todayStr, treeLinesOf, useChessCom, useNarrow, useRealtimeTable, userProfile, usersProfiles } from "./app/common.jsx";
import { clearLearnPlace } from "./lib/learnPlace.js";
import { rememberTabPlace, tabLastPath, tabLastScroll } from "./lib/tabMemory.js";
import { createRewardOutbox } from "./lib/rewardOutbox.js";
import { needsConsent } from "./lib/consent.js";
import { NetNotice } from "./components/netNotice.jsx";
import { ConsentModal } from "./components/consentChecks.jsx";
import { initialTabForPath, lastTabStored, rememberLastTab, isPendingDeepLink, ALL_TITLE_IDS, accountSync, AnnouncementModal, AuthModal, CC_LIVE, ChesscomGameToast, DailyPuzzleNoticeModal, DailyQuestClearedModal, GlobalMinigameRematchBanner, GlobalPvpInviteBanner, HeaderProfileMenu, NewPasswordModal, NotificationBell, TABS, TAB_PATH, TierUpOverlay, UsernameSetupModal, authFromHash, authLogout, dropLocalToken, authRestore, ccFamilyCounts, dailyQuestQuestsValid, defaultEnginePref, familyCounts, findOpeningPathByName, genDailyQuest, isSameLocalDay, loadEnginePref, localKeyFor, parseOAuthError, parseOAuthHash, parseRecoveryHash, preloadMascotArt, progressSave, publishProfile, puzzleCreatorUsernames, puzzleLikeCounts, puzzleLikeToggle, puzzlePopularityScores, puzzleRepostCounts, puzzleRepostToggle, puzzleShareCounts, puzzleSolveCounts, puzzleSolveEventAdd, puzzleSolveInc, puzzleSolverAdd, puzzleSolversBatch, questOpeningCleared, questSlotLabel, refreshAccessToken, saveContent, saveEnginePref, store, tabFromPath, useDailyPuzzle, useEngine, useOpeningTreeAuto, economyGet, puzzleRatingResult, economyLineSolved, economyClaimQuest, economyClaimChapter, economyClaimTitles, economyClaimPlayQuest, playQuestStatus, economyClaimNotification, economyGacha, economyDevSet, economyDevBonus, attendCheckIn, sessionFromCode } from "./app/shell.jsx";
import { APP_VERSION } from "./app/changelog.js";
import { PLAY_PVP_GAMES } from "./app/playSpecialGames.jsx";
import { DockHost, useDockWindows } from "./components/DockWindows.jsx";
import { BlockListDocked } from "./components/blockList.jsx";
import { TierJourneyMap } from "./app/profile.jsx";
import { LegacyActionsCtx } from "./app/legacyCtx.js";
import { addPost, removePost, toggleSaved, normalizeSaved, parseLegacyPath, legacyPath, stampMissingSavedAt } from "./lib/legacyPosts.js";
import { applyPlayEvent, normalizePlayQuest, normalizeServerPlayQuest, unclaimedKeys, onPlayEvent } from "./lib/playQuest.js";
import { AnalysisTab } from "./app/analysis.jsx";
// (v0.7.9 성능) 분석 탭(기본 첫 화면) 밖의 탭·창은 처음 열 때 받는다 — src/app/lazyScreens.jsx
import { StartScreen, PlayPage, PuzzleTab, LearnTab, CollectionTab, SettingsTab, AccountCenterModal, DeletionPendingModal, SuspendedNotice, FeedbackSheet, ReviewPage, MasterPage, LegacyPostPage, ChatsModal, ChatWindow, FriendsModal, UserProfilePage, UserSearchModal, WindowPage, ProfileEditSheet, AttendCelebration, prefetchScreens } from "./app/lazyScreens.jsx";
import { LOGIN_EVENT } from "./lib/loginPrompt.js";
import { ATTEND_EMPTY, ATTEND_CELEBRATE_KEY, attendFirstEver, attendShown, attendTick, normalizeAttend } from "./lib/attendance.js";
import { DAILY_STREAK_EMPTY, normalizeDailyStreak, isDailyLine } from "./lib/dailyLine.js";
import { analysisPosKey, parseAnalysisPos, serializeAnalysisPos, consumeFreshVisit, posHasMoves, restoreOfferOf, saveRestoreOffer, loadRestoreOffer } from "./lib/analysisPos.js";

import { t, tx, WORD_BREAK } from "./lib/i18n.js";
import { dexEntryPath } from "./lib/dexRoutes.js";
import { carryGuest } from "./lib/guestCarry.js";
import { isCrawler } from "./lib/crawler.js";
import { askPlayScreen, START_EVENT } from "./lib/firstStep.js";
import { normalizeLessonState, markLessonDone, lessonSummary } from "./lib/lessons/state.js";   // (v0.7.9) 레슨 본문 없이 진도만
import { usePageTitle } from "./lib/pageTitle.js";
// (v0.8.1) 코치 봇 승리 수 { kokoa, milku } — 저장된 값은 음이 아닌 정수만, 기기·서버 기록을 합칠 때는 큰 쪽.
const normalizeBotWins = (v) => { const o = {}; if (v && typeof v === "object") for (const k of ["kokoa", "milku"]) { const n = Math.floor(Number(v[k])); if (n > 0 && n < 1e6) o[k] = n; } return o; };
const mergeBotWins = (a, b) => { const x = normalizeBotWins(a), y = normalizeBotWins(b), o = {}; for (const k of ["kokoa", "milku"]) { const n = Math.max(x[k] || 0, y[k] || 0); if (n) o[k] = n; } return o; };
// (v0.8.3, 사용자 요청) 퍼즐 테마를 기물 희생하기·게임 끝내기만 남기며, 계정·기기에 저장돼 있던 옛 테마(우위 점하기·실수 응징하기)만의 퍼즐은 불러올 때 버린다.
// (v0.8.5) 일일 퍼즐(isDaily)은 내 퍼즐 목록에 두지 않는다 — 예전엔 열어 본 일일 퍼즐(원래 퍼즐 라인 전체의 복사본)이 목록에 쌓였다(일일 퍼즐 데이터 초기화).
const supportedPuzzleList = (arr) => (Array.isArray(arr) ? arr.filter((p) => isSupportedPuzzle(p) && !p.isDaily) : []);
const supportedPuzzleMap = (obj) => Object.fromEntries(Object.entries(obj && typeof obj === "object" ? obj : {}).filter(([, p]) => isSupportedPuzzle(p)));

const RESTORE_WAIT_MS = 7000;   // (v0.9.7) 로그인 복원을 이만큼 기다린 뒤 기기 기록으로 먼저 연다(BUG-361)
const LOCAL_SAVE_MS = 300;   // (v0.8.3) 기기 저장을 마지막 변경 뒤 이만큼 모아서 한 번에
// 공개 프로필(profiles.pub) → 화면의 프로필 상태
const profileFromPub = (pub) => ({ chesscom: pub.chesscom || "", chesscomChangedAt: pub.chesscomChangedAt || null, nickname: pub.nickname || "", bio: pub.bio || "", displayId: pub.displayId || "", photo: pub.photo || "", firstMoves: pub.firstMoves || null, legacies: pub.legacies || null, legacyHistory: pub.legacyHistory || null, featuredTitles: Array.isArray(pub.featuredPick) ? pub.featuredPick : null /* featuredPick: 사용자가 고른 대표 칭호(featuredTitles는 빈자리를 채운 표시용) */ });
export default function App() {
  const narrowHeader = useNarrow(480);
  const tinyHeader = useNarrow(345);   // 320px대 폰, 로고·간격을 더 줄이지 않으면 계정 칩이 화면 오른쪽 밖으로 밀려난다
  const smallPhone = useNarrow(375);   // (v0.9.4, BUG-355) 로그인 전에는 버튼 글자가 긴 언어(스페인어, 우즈베크어)에서 오른쪽 여백이 사라진다
  // (16차) 주소창의 서브패스(/analysis, /book, /puzzle, /learn, /setting)로 직접 들어온 경우 그 탭을 우선한다.
  const urlTabRef = useRef(typeof window !== "undefined" ? tabFromPath(window.location.pathname) : null);
  // (v0.7.5, 사용자 요청 — 새로고침 UX) 첫 렌더부터 맞는 탭(shell.jsx initialTabForPath): 탭 주소 → 그 탭, 퍼즐 딥링크 → 퍼즐, 그 밖 → 마지막으로 보던 탭.
  // (v0.8.8, 사용자 요청) 작은 창의 외부 창 버튼으로 여는 전용 페이지(/search·/chat·/friend·/user — lib/windowPages.js, 화면은 app/windowPages.jsx). null이면 보통 탭 화면.
  const [winPage, setWinPage] = useState(() => (typeof window !== "undefined" ? parseWindowPath(window.location.pathname, window.location.search) : null));
  const winPageRef = useRef(winPage); winPageRef.current = winPage;
  const [tab, setTabRaw] = useState(() => (typeof window !== "undefined" ? initialTabForPath(window.location.pathname) : "analysis"));
  // 탭으로 옮기면 전용 페이지를 닫는다. keepPath: 부른 쪽이 주소를 직접 바꾼다(그 밖에는 /chat 같은 주소가 남지 않게 탭 주소로 바꾼다).
  const setTab = useCallback((k, keepPath) => {
    if (winPageRef.current) {
      setWinPage(null);
      if (!keepPath) { try { if (parseWindowPath(window.location.pathname) && TAB_PATH[k]) window.history.pushState({ screens: [] }, "", TAB_PATH[k]); } catch { } }
    }
    setTabRaw(k);
  }, []);
  // (v0.7.9 성능) 첫 화면이 뜬 뒤 쉬는 시간에 나머지 탭·창 파일을 미리 받아 둔다(지금 탭 먼저) — 탭을 눌러도 기다림이 없게.
  useEffect(() => prefetchScreens({ store: "play", puzzle: "puzzle", learn: "learn", dex: "dex", set: "settings" }[tab]), []);   // eslint-disable-line react-hooks/exhaustive-deps
  const lastTabKnownRef = useRef(typeof window !== "undefined" && (!!lastTabStored() || !!winPage));   // 동기 저장된 마지막 탭이 있으면 늦게 오는 저장 상태(d.tab)로 다시 바꾸지 않는다
  useEffect(() => { rememberLastTab(tab); }, [tab]);
  // 서버 응답을 기다려야 화면이 정해지는 딥링크(/puzzle/번호-라인·/review…·초대 링크)는 그동안 엉뚱한 탭 대신 불러오는 중 화면을 덮는다
  const [deepLinkPending, setDeepLinkPending] = useState(() => typeof window !== "undefined" && isPendingDeepLink(window.location.pathname, window.location.search));
  // (버그 수정) 도감 오프닝 트리를 배경에서 계속 더 깊이 채워나가는 useOpeningTreeAuto가 도감 탭
  // 컴포넌트(CollectionTab) 안에서 호출되고 있었다 — {tab === "dex" && <CollectionTab .../>}처럼
  // 탭을 조건부로 마운트하는 구조라, 다른 탭으로 갔다가 돌아오기만 해도(퍼즐 확인 등 흔한 사용
  // 패턴) 이 컴포넌트가 통째로 언마운트·재마운트되어 지금까지 쌓인 깊이가 전부 사라지고 처음부터
  // 다시 시작됐다 — 그래서 짧게 훑어보면 항상 얕은 수(약 6수)에서 멈춘 것처럼 보였다. 항상
  // 마운트돼 있는 App으로 끌어올려, 어느 탭에 있든(도감을 벗어나도) 계속 더 깊이 채워지도록 한다.
  const dexGenPriorityRef = useRef({ selectedKey: null, distanceOf: null });
  const [unlocked, setUnlocked] = useState(new Set());
  const [newUnlocks, setNewUnlocks] = useState(0);
  const [newTitles, setNewTitles] = useState(0); // (버그) 새로 획득한 칭호 수 — 도감 탭 빨간 배지
  const [puzzles, setPuzzles] = useState([]);
  // (버그 수정) 퍼즐 생성(genPuzzleTree)이 집중 분석 화면의 effect에 묶여 있으면, 그 화면이 언마운트되는
  // 탭 전환만으로 아직 안 끝난 생성이 통째로 버려졌다(엔진 자체는 App에 항상 떠 있어 계속 도는데도).
  // 생성 요청·진행률을 이 항상-마운트된 App으로 끌어올려, 어느 탭에 있든 생성이 끝까지 이어지고
  // 완료되면 저장되도록 한다. puzzleGenProgress: 퍼즐 id -> {p(진행률 0~1), path(지금까지 탐색된
  // 수순 — 생성 과정 미리보기용)}, 완료되면 항목 제거.
  const [puzzleGenProgress, setPuzzleGenProgress] = useState({});
  const puzzleGenInFlightRef = useRef(new Set());
  const likeInFlightRef = useRef(new Set());
  const repostInFlightRef = useRef(new Set());
  // (기능) 접속 시 업데이트 공지 — "다시 보지 않기"를 체크하고 닫으면 그 버전 번호를 저장해 두고,
  // 다음에 저장된 값이 현재 APP_VERSION과 다르면(=새 버전이 나오면) 다시 보여준다.
  const [dismissedAnnounceVersion, setDismissedAnnounceVersion] = useState(null);
  const [announceOpen, setAnnounceOpen] = useState(false);
  // (v0.2.0 기능2) 오늘의 퍼즐 알림 — 일일 최초 접속 시 1회, 그 이후로도 일일 퀘스트를 다
  // 클리어하지 않았다면 3시간마다 다시 뜬다. dailyPuzzleLastShownAt(마지막으로 뜬 시각)과
  // dailyPuzzleHideDate("오늘 하루 다시 보지 않기"를 누른 날짜)만 저장해 두면, 그 둘로 매번
  // "지금 띄워야 하는가"를 다시 계산할 수 있어 별도의 "오늘 봤음" 불리언 플래그가 필요 없다.
  const [dailyPuzzleLastShownAt, setDailyPuzzleLastShownAt] = useState(0);
  // (신규 기능, 사용자 요청) 일일 퍼즐 연속 해결(스트릭) — count는 지금 이어지고 있는 연속 일수,
  // best는 역대 최고 기록(배지 판정용, count가 끊겨도 그대로 남는다), lastDate는 마지막으로
  // 반영된 날짜(YYYY-MM-DD, KST) — 오늘 이미 반영했는지 판단하고 중복 집계를 막는 데 쓴다.
  const [dailyPuzzleStreak, setDailyPuzzleStreak] = useState(() => ({ ...DAILY_STREAK_EMPTY }));
  // (v0.8.4, 사용자 요청) 연속 출석: 하루(KST) 처음 접속할 때 1일씩(lib/attendance.js). 헤더 불꽃 숫자와 하루 첫 접속 전체 화면 애니메이션의 값.
  //  일일 퍼즐 연속 해결(dailyPuzzleStreak)은 칭호(데일리 스트릭) 기준으로 그대로 따로 센다.
  const [attendStreak, setAttendStreak] = useState(ATTEND_EMPTY);
  const [dailyPuzzleHideDate, setDailyPuzzleHideDate] = useState(null);
  const [puzzleNoticeOpen, setPuzzleNoticeOpen] = useState(false);
  // (v0.2.9 기능) 일일 퀘스트 전체 클리어 축하 팝업 — 아래 dailyQuest.clearAnnounced effect가 연다.
  const [questClearOpen, setQuestClearOpen] = useState(false);
  const [analysisFocus, setAnalysisFocus] = useState(null);   // (UX4) 탭 이동에도 집중 분석 유지
  // (사용자 요청) 도감 탭 오프닝 트리의 수 카드에서 "오프닝 이름"을 눌러 집중 분석으로 이동했을 때,
  // 집중 분석을 닫으면 도감 탭으로(그것도 떠나기 전 모식도 팬/줌/열린 카드가 그대로 남은 상태로)
  // 돌아가도록 하기 위한 "돌아갈 탭" 표시 — onOpenOpening이 도감 탭에서 불렸을 때만 "dex"로 채워지고,
  // 그 값이 있는 동안은 CollectionTab을 언마운트하지 않고 화면에서만 숨겨(display:none) 내부 상태
  // (팬·줌·펼친 카드·트리 레이아웃 캐시)를 그대로 보존한다. 사용자가 직접 다른 탭을 눌러 이동하면
  // (switchTab) 이 예약은 취소된다 — 도감으로 "자동으로" 돌아가는 건 이 흐름 하나뿐이어야 하므로.
  const [focusReturnTab, setFocusReturnTab] = useState(null);
  // (사용자 요청) 퍼즐 풀이 카드/일일 퍼즐 팝업의 기보를 눌러 집중 분석으로 들어가면 그 화면은
  // 닫힌다(onClose) — 집중 분석을 나갈 때 "같은 화면으로" 돌아가려면 무엇을 다시 열어야 하는지
  // 닫히기 직전에 기억해 둬야 한다. ref로 두는 이유는 이 값 자체가 화면에 그려지지 않고, 리렌더를
  // 일으킬 필요도 없기 때문(집중 분석을 나가는 단 한 번의 effect에서만 읽고 곧장 비운다).
  const savedPuzzleRef = useRef(null);
  const reopenDailyNoticeRef = useRef(false);
  const [puzzleActive, setPuzzleActive] = useState(null);   // (UX4) 탭 이동에도 퍼즐 창 유지
  // (v0.3.4 기능) 딥링크(/(퍼즐 번호)-(라인 번호))로 지정된 라인 — { no, lineNo } | null.
  const [puzzleTargetLine, setPuzzleTargetLine] = useState(null);
  // (v0.1.0) 채팅으로 공유받은 퍼즐을 "풀러 가기"로 열었을 때의 공유 출처 — { msgId, no, fromUid(공유자) }.
  // 지금 열려 있는 puzzleActive가 이 no와 일치하는 동안 라인을 풀면 공유자에게 XP 10%를 돌려준다.
  const [shareReferral, setShareReferral] = useState(null);
  const shareReferralRef = useRef(null);
  useEffect(() => { shareReferralRef.current = shareReferral; }, [shareReferral]);
  const [shareSheetPuzzle, setShareSheetPuzzle] = useState(null); // (v0.1.0) 공유 시트에 띄울 퍼즐(종이비행기 아이콘)
  const [treeFocus, setTreeFocus] = useState([]);   // (UX4) 새로고침해도 이론 트리 에디터의 탐색 위치 유지
  const [deletedPuzzles, setDeletedPuzzles] = useState(new Set()); // (UX5) 삭제한 퍼즐(자동 재생성 방지)
  // (20차 UX6) 추천 퍼즐은 "미해결" 목록과 별도 알고리즘으로 동작한다 — 퍼즐 탭에서 삭제해도 이미
  // 알고 있던 퍼즐 데이터는 여기 보존해 두어, 추천 목록에서는 계속 후보로 남는다(id -> 퍼즐 객체).
  const [archivedPuzzles, setArchivedPuzzles] = useState({});
  const [solveCounts, setSolveCounts] = useState({});              // (UX6) 번호별 전역 풀이수
  const [likeCounts, setLikeCounts] = useState({});                 // (기능) 번호별 전역 좋아요수
  const [repostCounts, setRepostCounts] = useState({});             // (v0.1.0) 번호별 전역 리포스트수
  const [shareCounts, setShareCounts] = useState({});               // (v0.1.0) 번호별 전역 공유수
  const [popularityScores, setPopularityScores] = useState({});     // (사용자 요청) 번호별 인기 점수 — 퍼즐 탭 "인기순" 정렬용
  const [creatorUsernames, setCreatorUsernames] = useState({});      // (사용자 요청) 퍼즐 탭 필터용 — 번호별 생성자 아이디
  const [friendUids, setFriendUids] = useState([]);                // (16차) 수락된 친구 uid 목록
  const [puzzleSolvers, setPuzzleSolvers] = useState({});          // (16차) { [puzzleNo]: uid[] } — 그 퍼즐을 푼 사람들
  const [solverNames, setSolverNames] = useState({});              // (16차) uid -> username (친구 중 해결자만)
  const [earnedTitles, setEarnedTitles] = useState(new Set());     // (기능4) 획득 칭호(영구)
  const [currentTitle, setCurrentTitle] = useState(null);         // 장착 칭호
  const [seenTitles, setSeenTitles] = useState(new Set());           // (v0.6.8) 도감 업적 화면에서 이미 확인한(달성 연출을 본) 칭호
  // (20차 기능4) 보드 스킨·기물 스킨은 독립적으로 구매·장착한다 — ownedSkins는 "board:ocean" 같은
  // "종류:id" 키 집합(영구), boardSkin/pieceSkin은 지금 장착 중인 스킨 id(기본 "classic").
  const [ownedSkins, setOwnedSkins] = useState(new Set());
  const [boardSkin, setBoardSkin] = useState("classic");
  const [pieceSkin, setPieceSkin] = useState("classic");
  const [profile, setProfile] = useState({ nickname: "", chesscom: "" });
  const [legacyLink, setLegacyLink] = useState(() => (typeof window !== "undefined" ? parseLegacyPath(window.location.pathname) : null));   // (v0.7.4) 공유 링크 /legacy/<MID>-<아이디>로 연 게시물 페이지
  const [playQuest, setPlayQuest] = useState(() => normalizePlayQuest(null));   // (v0.7.4) 플레이 퀘스트 진행(이 기기, v0.7.6부터 초기화 없음) — 비공개, 진행 정보에 저장
  const [playQuestSrv, setPlayQuestSrv] = useState(null);   // (v0.7.6) 로그인 상태의 진행·보상 수령 — 서버가 센 값(play_quest_status)
  const [playQuestTick, setPlayQuestTick] = useState(0);
  // (v0.8.1, 사용자 요청) 코치 봇(KOKOA·MILKU)에게 이긴 횟수 — 히든 칭호 "깊은 숲의 안내인"·"체스의 정점"(lib/titles.js)의 지표. 진행 정보에 저장.
  const [botWins, setBotWins] = useState({});
  useEffect(() => onPlayEvent((ev) => {
    if (ev && ev.type === "game" && ev.won && (ev.bot === "kokoa" || ev.bot === "milku")) setBotWins((b) => ({ ...b, [ev.bot]: (b[ev.bot] || 0) + 1 }));
    setPlayQuest((s) => applyPlayEvent(s, ev));
    setTimeout(() => setPlayQuestTick((n) => n + 1), 1500);   // 서버가 대국 결과를 저장할 틈을 두고 다시 센다
  }), []);
  const [savedLegacies, setSavedLegacies] = useState([]);   // (v0.7.4) 남의 유산 게시물 저장함 — 비공개, 진행 정보(progress)에 저장
  const [loaded, setLoaded] = useState(false);
  const [startOpen, setStartOpen] = useState(false), landedHomeRef = useRef(typeof window !== "undefined" && window.location.pathname === "/" && !window.location.hash);
  const [liveOn, setLiveOn] = useState(true);
  const [focusActive, setFocusActive] = useState(false);
  const [toast, setToast] = useState(null);
  const [solved, setSolved] = useState(new Set());
  const [likedPuzzles, setLikedPuzzles] = useState(new Set());   // (기능) 내가 좋아요 누른 퍼즐 id — solved처럼 로컬+계정에 저장
  const [repostedPuzzles, setRepostedPuzzles] = useState(new Set());   // (v0.1.0) 내가 리포스트한 퍼즐 id — likedPuzzles와 동일한 방식으로 로컬+계정에 저장
  const [lineSolves, setLineSolves] = useState({});   // (기능1) { [puzzleId]: string[] } — 라인(tag)별 해결 기록. 전체 라인이 다 모이면 solved로 승격.
  const [totalXp, setTotalXp] = useState(0);   // (15차 기능4) 누적 경험치 — 티어/진행률은 tierFromXp로 매번 도출
  // (v0.4.1 기능, item 3) 공개 퍼즐 레이팅 — puzzleLineBaseRating과 같은 100~3000 척도로 시작값은
  // 그 척도의 가장 낮은 티어(초심자) 근처인 800으로 둔다.
  const [puzzleRating, setPuzzleRating] = useState(800);
  // (신규 기능, 사용자 요청) 적응형 퍼즐 난이도용 — 최근 풀이 컨디션의 지수이동평균(0~1, 0.5 중립).
  // puzzleExposureScore의 adaptiveTargetRating이 이 값으로 추천 목표 레이팅을 즉시 밀어준다(느리게만
  // 움직이는 puzzleRating Elo 자체와 별개).
  const [puzzleMomentum, setPuzzleMomentum] = useState(0.5);
  // (about 페이지 그랜드마스터 카드 연동) 그랜드마스터 티어에 도달하면 전용 보드·기물 스킨을
  // 코인 없이 자동 해금 — 티어에서 다시 내려갈 일이 없으므로 한 번 추가되면 계속 소유한 상태로 남는다.
  useEffect(() => {
    if (tierFromXp(totalXp).tier.key !== "grandmaster") return;
    setOwnedSkins((prev) => {
      const keys = ["board:grandmaster", "piece:grandmaster"];
      if (keys.every((k) => prev.has(k))) return prev;
      const next = new Set(prev);
      keys.forEach((k) => next.add(k));
      return next;
    });
  }, [totalXp]);
  const [ocCoins, setOcCoins] = useState(0);   // (19차 기능5) OC 나이트 코인 — 일일 퀘스트 전체 완료 시 100개 지급(영구 저장)
  // (v0.7.0 보안 BUG-113) XP·코인·보유 스킨은 서버 원장이 주인이다 — 화면의 값은 항상 서버가 돌려준 값으로만 바뀐다(아래 economy* 호출의 응답을 여기에 반영).
  // 로그인하지 않은 방문자는 보상·재화가 없다(0 그대로).
  const applyEconomy = useCallback((e) => {
    if (!e) return;
    if (e.xp != null) setTotalXp(Number(e.xp));
    if (e.coins != null) setOcCoins(Number(e.coins));
    if (Array.isArray(e.owned)) setOwnedSkins(new Set(e.owned));
    if (e.puzzleRating != null && Number.isFinite(Number(e.puzzleRating))) setPuzzleRating(Number(e.puzzleRating));   // (v0.8.7 6단계) 퍼즐 레이팅도 서버 값
  }, []);
  const applyEconomyRef = useRef(applyEconomy);
  applyEconomyRef.current = applyEconomy;
  const questInflightRef = useRef(new Set());
  // (v0.2.9 기능 → v0.3.5 리뷰 티켓 제거) 게임 리뷰는 이제 아무 제한 없이 열 수 있다 — reviewUnlocked는
  // 더는 소비되는 재화의 잠금 해제 기록이 아니라, "리뷰한 대국만" 필터(AccountChessStats)를 위해 리뷰를
  // 연 적 있는 대국을 계속 기록해 두는 순수 이력용 집합이다(reviewGameKey(game) 문자열의 Set).
  const [reviewUnlocked, setReviewUnlocked] = useState(new Set());
  // (버그) 개발자 계정 코인 지급을 "코인 기록이 아예 없을 때"로만 한정했더니, 이미 로그인해 progress가
  // 저장돼 있던 기존 개발자·공동 개발자 계정에는 소급 적용되지 않았다. 대신 "1회 지급 여부" 플래그를
  // 따로 저장해, 이미 progress가 있는 계정이라도 아직 못 받았으면 로그인 시 10000개까지 채워준다.
  const [devBonusGranted, setDevBonusGranted] = useState(false);
  const [dailyQuest, setDailyQuest] = useState(null);  // (17차) 오늘의 퀘스트 — { date, featured, puzzleTarget, puzzleCount, ccDone, claimed, bonusClaimed, seen, resetUsed, banned }
  // (사용자 요청) 분석 탭 수 블록의 퀘스트 배지를 누르면 즉시 학습 탭으로 이동하고, 해당하는 일일
  // 퀘스트 오프닝 항목을 명시적으로 표시하는 애니메이션을 재생한다 — nonce는 같은 오프닝을 연달아
  // 눌러도 매번 새로 애니메이션이 재생되도록(리마운트 트리거) 클릭마다 값을 바꾼다.
  const [questHighlight, setQuestHighlight] = useState(null); // { opening, nonce } | null
  // (v0.7.8 BUG-181) 배지가 setTab("store")만 직접 불러, 하단 탭과 달리 주소(/play)·urlTabRef가 바뀌지 않았다 — 플레이 탭에 한 번 다녀와 playGame이 이미 있으면
  //  /play로 옮겨 주던 openPlay도 건너뛰어, 화면만 바뀌고 주소는 /analysis에 남은 채 탭 상태가 어긋났다(배지만 사라지고 플레이 탭으로 가지 않은 것처럼 보임).
  //  하단 탭과 똑같은 switchTab으로 옮긴다(switchTab은 아래에서 정의되므로 렌더마다 최신 함수를 ref로 넘겨받는다).
  const switchTabRef = useRef(null);
  const onQuestBadgeClick = useCallback((openingName) => {
    // (v0.8.1 BUG-228) 플레이 탭의 마지막 주소(/play/deckmate·/play/standard 등)가 아니라 항상 퀘스트가 있는 /play로 — 예전엔 하위 화면을 한 번 열어 두면
    //  배지가 그 화면으로 돌아가 퀘스트가 보이지 않았다. 대국·미니게임 화면이 열려 있으면 PlayPage가 questHighlight를 받아 퀘스트를 보여 준다.
    if (switchTabRef.current) switchTabRef.current("store", "/play"); else setTab("store");   // (v0.7.4) 일일 퀘스트는 플레이 탭으로 옮겼다.
    if (openingName) setQuestHighlight({ opening: openingName, nonce: Date.now() });
  }, []);
  // (v0.8.8, 사용자 요청) 다른 탭으로 옮기면 하이라이트를 지운다 — 돌아왔을 때 도는 테두리가 다시 나오지 않게(새로고침은 메모리 값이라 저절로 사라진다).
  useEffect(() => { if (tab !== "store") setQuestHighlight(null); }, [tab]);
  // (20차 UI4) 하단 "퀘스트" 탭 아이콘 상태 — 전부 클리어하면 assignment_turned_in, 클리어했지만
  // 아직 확인(seen) 안 한 항목이 있으면 assignment_late, 그 외엔 기본 assignment.
  const questIconName = useMemo(() => {
    if (!dailyQuest || !dailyQuest.claimed) return "assignment";
    const keys = ["puzzle", "cc_0", "cc_1", "cc_2"];
    const allDone = keys.every((k) => dailyQuest.claimed[k]);
    if (allDone) return "assignment_turned_in";
    const hasUnseen = keys.some((k) => dailyQuest.claimed[k] && !((dailyQuest.seen || {})[k]));
    return hasUnseen ? "assignment_late" : "assignment";
  }, [dailyQuest]);
  const [lessonState, setLessonState] = useState(() => normalizeLessonState(null)); // (v0.7.5) 새 레슨 완료 기록 { done: { 레슨 id: 완료 시각 } } — 예전 mainQuest(페이지 답·챕터 보상)를 대신한다
  const [recentOpenings, setRecentOpenings] = useState([]);  // (17차) 최근 푼 퍼즐/집중분석한 오프닝 — 일일 퀘스트 후보 풀
  const [user, setUser] = useState(null); // username (표시/검색)
  const tightHeader = smallPhone && !user;
  const [uid, setUid] = useState(null);    // auth uid (데이터 접근)
  // (v0.9.7, BUG-361) 서버에 닿지 않아 이 기기에 남은 기록으로 켠 계정이면 true. 화면과 저장은 그 계정(uid)으로 하고,
  //  서버에서 받아 와야 하는 것은 netUid로 부른다: 연결돼 로그인이 되살아나면 netUid가 채워지며 그때 처음부터 불러온다.
  const [offlineAcct, setOfflineAcct] = useState(false);
  const offlineAcctRef = useRef(false), lateRestoreRef = useRef(null);
  const markOffline = (v) => { offlineAcctRef.current = v; setOfflineAcct(v); if (!v) accountSync.online(); };
  const netUid = offlineAcct ? null : uid;
  const [deletionAt, setDeletionAt] = useState(null); // (v0.7.2) 탈퇴 유예 중이면 삭제 예정 시각(ISO)
  const [suspension, setSuspension] = useState(null); // (v0.9.5) 이용 정지 중이면 { until }
  const [authOpen, setAuthOpen] = useState(false);
  const [recovery, setRecovery] = useState(null);
  const [consentNeeded, setConsentNeeded] = useState(false);
  const [needUser, setNeedUser] = useState(null);   // 최초 구글 로그인 → 아이디 설정 대기
  const [authNotice, setAuthNotice] = useState("");   // 구글 콜백 오류 안내
  // (신규 기능) 사용자 요청 — Discord 스타일 초록 점으로 실시간 접속 여부를 보여주기 위해, 로그인해
  // 있는 동안 주기적으로 내 마지막 접속 시각(presence.last_seen)을 서버에 갱신한다. 화면이 백그라운드로
  // 가려져 있을 때는 갱신을 멈춰(visibilitychange) "떠나 있는데 온라인으로 보이는" 오차를 줄인다.
  useEffect(() => {
    if (!netUid || !SB_ON) return;
    let cancelled = false;
    const beat = () => { if (!cancelled && document.visibilityState !== "hidden") sbRpc("touch_presence", {}).catch(() => {}); };
    beat();
    const id = setInterval(beat, 25000);
    document.addEventListener("visibilitychange", beat);
    return () => { cancelled = true; clearInterval(id); document.removeEventListener("visibilitychange", beat); };
  }, [netUid]);
  // (v0.9.1, 사용자 요청) 지금 하는 일(퍼즐, 대국, 레슨 …)을 친구에게 알린다 — 채팅방 위쪽 상태
  useEffect(() => (netUid && SB_ON ? startActivitySync((k) => sbRpc("set_presence_activity", { p_kind: k })) : undefined), [netUid]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [chatsOpen, setChatsOpen] = useState(false); // (18차 UX7) 채팅 모아보기
  const [chatStart, setChatStart] = useState({ name: null, n: 0 }), [friendsStart, setFriendsStart] = useState({ tab: null, n: 0 });   // (v0.9.0) 알림을 눌러 열 때 처음 보일 대화·탭
  const dock = useDockWindows();   // (v0.6.5) 데스크톱 도킹 창 — 채팅·검색·친구를 여러 개 동시에(좁은 화면은 enabled=false라 기존 모달)
  // (v0.8.0, BUG-192) 도킹 창 영역(DockHost)은 로그인했을 때만 그려진다 — 창을 도킹으로 열지는 이 값 하나로만 판단한다.
  //  예전엔 dock.enabled만 보고 도킹 창에 넣어, 로그아웃 상태 데스크톱에서 검색·프로필 창이 목록에만 추가되고 화면엔 아무것도 뜨지 않았다.
  const dockOn = !!user && !winPage && dock.enabled;   // 전용 페이지에서는 작은 창 대신 페이지끼리 오간다
  const dockKey = dock.wins.map((w) => w.id).join(",");
  useEffect(() => { if (!user && dock.wins.length) dock.wins.forEach((w) => dock.close(w.id)); }, [user]);   // eslint-disable-line react-hooks/exhaustive-deps

  // (v0.4.4 기능, 사용자 요청) 다른 유저 프로필 — 검색·채팅·/play 친구 목록 등 어디서 열든 이제
  // openchess.kr/user/<MID> 고유 URL을 갖는 실제 페이지(UserProfilePage)로 연결된다. openUserProfile은
  // mid를 이미 알 때(예: 초대 링크 딥링크), openUserProfileByUsername은 username만 있을 때(기존
  // 대부분의 진입점) 쓴다 — 먼저 그 유저의 mid를 조회한 뒤 같은 경로를 탄다.
  // (v0.7.5 새로고침 UX) /user/<MID> 주소면 첫 렌더부터 그 프로필 페이지를 연다(초대 링크는 로그인 여부를 봐야 해서 아래 딥링크 처리에 맡긴다).
  const [viewedProfileMid, setViewedProfileMid] = useState(() => { if (typeof window === "undefined" || /[?&]invite=friend\b/.test(window.location.search)) return null; const m = /^\/user\/([A-Za-z]{5}[0-9]{4})$/.exec(window.location.pathname); return m ? m[1].toUpperCase() : null; });
  const [viewedProfileAutoInvite, setViewedProfileAutoInvite] = useState(false);
  const openUserProfile = useCallback((mid, opts) => {
    if (!mid) return;
    const upperMid = mid.toUpperCase();
    // (v0.6.5) 데스크톱에서는 프로필도 도킹 창으로 — 열어 둔 채팅·검색·친구 창과 나란히 본다(URL·히스토리는 건드리지 않음). 딥링크(/user/MID)로 처음 들어오면 전체 페이지.
    if (dockOn && !(opts && opts.page)) { dock.open({ id: "profile:" + upperMid, type: "profile", mid: upperMid, autoInvite: !!(opts && opts.invite) }); return; }
    setSearchOpen(false); setFriendsOpen(false);
    setViewedProfileMid(upperMid);
    setViewedProfileAutoInvite(!!(opts && opts.invite));
    try {
      const path = "/user/" + upperMid;
      if (window.location.pathname !== path) window.history.pushState({ userProfile: true, winDepth: nextWinDepth(window.history.state, window.location.pathname) }, "", path);
    } catch { }
  }, [dockOn, dock.open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const openUserProfileByUsername = useCallback(async (username, opts) => {
    if (!username) return;
    const r = await userProfile(username);
    if (r && r.mid) openUserProfile(r.mid, opts);
  }, [openUserProfile]);
  // (v0.7.4, 사용자 요청) 프로필 카드를 띄우던 곳(헤더 메뉴·설정 탭)은 모두 내 계정의 /user 페이지로 이어진다(데스크톱에서도 도킹 창이 아니라 전체 페이지). 편집은 그 페이지의 설정(⋮) 버튼에서.
  // (v0.8.8) 내 MID — 전용 페이지 /user와, 내 프로필 작은 창을 /user로 여는 데 쓴다(필요할 때만 조회).
  const [myMid, setMyMid] = useState(null);
  const needMyMid = !!netUid && ((winPage && winPage.kind === "user") || dock.wins.some((w) => w.type === "profile"));
  useEffect(() => { setMyMid(null); }, [netUid]);
  useEffect(() => {
    if (!needMyMid || myMid) return undefined;
    let off = false;
    sbSelect("profiles?id=eq." + netUid + "&select=mid&limit=1").then((r) => { if (!off && r && r[0] && r[0].mid) setMyMid(r[0].mid); }).catch(() => { });
    return () => { off = true; };
  }, [needMyMid, myMid, netUid]);
  const shownProfileMid = viewedProfileMid || (winPage && winPage.kind === "user" && uid ? myMid : null);
  usePageTitle(viewedProfileMid ? t("프로필") : winPage ? { search: t("검색"), chat: t("채팅"), friend: t("친구"), user: t("프로필") }[winPage.kind] : (TABS.find((x) => x.key === tab) || {}).label);   // (v0.8.0) 탭 제목 "분석 · OpenChess"
  const openWinPage = useCallback((kind, peer) => {
    const path = kind === "chat" ? chatPath(peer) : WINDOW_PATH[kind];
    try { if (plainPath() !== path) window.history.pushState({ winPage: true, winDepth: nextWinDepth(window.history.state, window.location.pathname) }, "", path); } catch { }
    setViewedProfileMid(null); setViewedProfileAutoInvite(false);
    setWinPage({ kind, peer: peer || null });
  }, []);
  // (v0.9.5, 사용자 요청) 전용 페이지 상단 바의 돌아가기 — 열기 전에 있던 창으로(lib/windowPages.js windowReturnPlan).
  useEffect(() => { notePopoutTab(); }, []);
  useEffect(() => { if (!winPage && !viewedProfileMid) forgetPopoutTab(); }, [winPage, viewedProfileMid]);
  const leaveWinPage = useCallback(() => {
    const home = () => { setViewedProfileMid(null); setViewedProfileAutoInvite(false); setWinPage(null); try { window.history.replaceState(null, "", "/"); } catch { } };
    const plan = windowReturnPlan(window.history.state, isPopoutTab());
    if (plan === "home") { home(); return; }
    if (plan === "close") { window.close(); setTimeout(home, 300); return; }   // 브라우저가 닫기를 막으면 이 탭에서 홈으로
    window.history.go(-plan.back);
  }, []);
  const openMyProfilePage = useCallback(async () => {
    if (!user) return;
    const r = await userProfile(user);
    if (r && r.mid) openUserProfile(r.mid, { page: true });
  }, [user, openUserProfile]);
  const closeUserProfile = useCallback(() => {
    setViewedProfileMid(null); setViewedProfileAutoInvite(false);
    // 앱 안에서 연 페이지면 뒤로, 주소로 바로 들어온 페이지(새 탭·공유 링크)면 돌아갈 곳이 없으므로 홈 탭으로 보낸다(v0.8.8, BUG-279: 예전엔 아무 일도 없이 주소만 남았다).
    try {
      if (!/^\/user(\/|$)/.test(window.location.pathname)) return;
      const st = window.history.state || {};
      if (st.userProfile || st.winPage) window.history.back();
      else { setWinPage(null); window.history.replaceState(null, "", "/"); }
    } catch { }
  }, []);
  // (v0.7.6, 사용자 요청) 마스터 페이지 /master/<slug> — 마스터 이름 링크(components/masterLink.jsx)가 openMasterPage(slug)로 연다. 주소로 바로 들어와도 열린다.
  const [masterSlug, setMasterSlug] = useState(() => (typeof window !== "undefined" ? parseMasterPath(window.location.pathname) : null));
  const masterPushedRef = useRef(false);
  useEffect(() => {
    setMasterPageHandler((slug) => {
      setSearchOpen(false); setFriendsOpen(false); setChatsOpen(false);
      try { if (window.location.pathname !== masterPath(slug)) { window.history.pushState({ master: true }, "", masterPath(slug)); masterPushedRef.current = true; } } catch { }
      setMasterSlug(slug);
    });
    return () => setMasterPageHandler(null);
  }, []);
  const closeMasterPage = useCallback(() => {
    setMasterSlug(null);
    try { if (parseMasterPath(window.location.pathname)) { if (masterPushedRef.current) window.history.back(); else window.history.replaceState(null, "", "/analysis"); } } catch { }
    masterPushedRef.current = false;
  }, []);
  // 페이지 안에서 다른 화면(분석 보드·리뷰·도감 대회)으로 넘어갈 때는 뒤로 가기 대신 주소만 바꾼다(뒤로 가기는 비동기라 다음 화면의 주소 기록을 되돌릴 수 있다).
  const dismissMasterPage = useCallback(() => {
    setMasterSlug(null); masterPushedRef.current = false;
    try { if (parseMasterPath(window.location.pathname)) window.history.replaceState(null, "", "/analysis"); } catch { }
  }, []);
  // (v0.7.6) 소셜 피드에서 연 유산 게시물은 닫으면 그 피드 주소(/social)로 돌아간다(링크로 직접 연 경우는 예전처럼 "/").
  const legacyReturnRef = useRef(null);
  const closeLegacyLink = useCallback(() => {
    setLegacyLink(null);
    const back = legacyReturnRef.current; legacyReturnRef.current = null;
    try { if (parseLegacyPath(window.location.pathname)) window.history.replaceState(null, "", back || "/"); } catch { }
  }, []);
  const openLegacyPost = useCallback(({ mid, id }) => {
    const path = legacyPath(mid, id);
    legacyReturnRef.current = window.location.pathname;
    try { window.history.pushState({ ...(window.history.state || {}), legacy: true }, "", path); } catch { }
    setLegacyLink(parseLegacyPath(path));
  }, []);
  const [tierMapOpen, setTierMapOpen] = useState(false); // (v0.0.6 개편) 티어 배지를 누르면 여는 여정 지도
  const [pendingFriendCount, setPendingFriendCount] = useState(0);
  // (UI8) 메인 화면 친구 버튼에 보류 중인 요청 수를 배지로 표시 — 요청 탭을 열지 않아도 보이도록
  const checkPending = useCallback(async () => {
    if (!netUid) { setPendingFriendCount(0); return; }
    const e = await friendEdges();
    setPendingFriendCount(e.filter((x) => x.status !== "accepted" && x.to_uid === netUid).length);
  }, [netUid]);
  // (v0.9.0) 알림으로 연 창을 닫으면 다음에는 보통 첫 화면으로 열린다.
  useEffect(() => { if (!chatsOpen) setChatStart((s) => (s.name ? { ...s, name: null } : s)); }, [chatsOpen]);
  useEffect(() => { if (!friendsOpen) setFriendsStart((s) => (s.tab ? { ...s, tab: null } : s)); }, [friendsOpen]);
  useEffect(() => { checkPending(); }, [checkPending, friendsOpen, dockKey]);
  // (v0.0.5 성능) 30초 폴링 대신 나에게 온 친구 요청(friend_edges.to_uid=나) 변경을 Realtime으로 즉시
  // 반영하고, 소켓이 끊겼을 때를 대비해 2분 간격의 느슨한 안전망만 남긴다.
  useRealtimeTable("friend_edges", netUid ? "to_uid=eq." + netUid : null, checkPending, !!netUid, 120000);
  // (18차 보충 UX7) 채팅 버튼에 표시할 "안읽은 채팅" 총 수 — 상대별로 안읽은 메시지가 있는 대화 상대 수(빨간 배지).
  const [unreadChatTotal, setUnreadChatTotal] = useState(0);
  // (v0.1.0) 같은 realtime 이벤트에 여러 컴포넌트가 동시에 반응해 같은 보상 메시지를 두 번 처리하지
  // 않도록, 처리를 시작한 메시지 id를 세션 동안 기억해 둔다(서버의 read=true 마킹과는 별개의 로컬 가드).
  const shareRewardSeenRef = useRef(new Set());
  const checkUnreadChat = useCallback(async () => {
    if (!netUid) { setUnreadChatTotal(0); return; }
    const [rows, convPrefs] = await Promise.all([chatFetchAll(netUid), chatConvPrefsFetch(netUid)]);
    const senders = new Set();
    // (v0.3.4 기능) 알림을 꺼 둔 대화, 내가 지운 시점 이전 메시지는 채팅 버튼 배지에 반영하지 않는다.
    for (const m of rows) {
      if (m.to_uid !== netUid || m.read) continue;
      const pref = convPrefs[m.from_uid];
      if (pref && pref.muted) continue;
      if (pref && pref.clearedBefore && new Date(m.created_at) <= new Date(pref.clearedBefore)) continue;
      senders.add(m.from_uid);
    }
    setUnreadChatTotal(senders.size);
    // (v0.1.0) 내가 공유한 퍼즐을 친구가 풀어 생긴 XP 보상 메시지 — 아직 처리 안 한 것만 골라 내 XP에
    // 더하고 실시간 애니메이션으로 보여준 뒤 읽음 처리한다(XP는 본인 클라이언트만 자기 것을 갱신할 수 있음).
    const rewards = rows.filter((m) => m.to_uid === netUid && m.share_reward && !m.read && !shareRewardSeenRef.current.has(m.id + ":" + m.share_reward.amount));
    if (rewards.length) {
      rewards.forEach((m) => shareRewardSeenRef.current.add(m.id + ":" + m.share_reward.amount));   // (v0.9.1) 라인을 더 풀면 같은 메시지의 금액이 오른다
      const total = rewards.reduce((s, m) => s + (m.share_reward.pending ?? m.share_reward.amount ?? 0), 0);
      if (total > 0) {
        // (v0.7.0 BUG-113) XP는 친구가 퍼즐을 풀 때 서버가 이미 내 원장에 지급했다 — 여기서는 알림만 보이고 서버 값을 다시 읽어 온다.
        economyGet().then((e) => e && applyEconomyRef.current(e)).catch(() => { });
        setToast({ type: "share_reward", amount: total });
        setTimeout(() => setToast((t) => (t && t.type === "share_reward" ? null : t)), 1800);
      }
      chatMarkRead(rewards);
    }
  }, [netUid]);
  useEffect(() => { checkUnreadChat(); }, [checkUnreadChat, chatsOpen, dockKey]);
  // (v0.0.5 성능) 15초 폴링 대신 나에게 온 채팅(chat_messages.to_uid=나) 변경을 Realtime으로 즉시 반영,
  // 안전망으로 2분 간격 재조회만 남긴다.
  useRealtimeTable("chat_messages", netUid ? "to_uid=eq." + netUid : null, checkUnreadChat, !!netUid, 120000);
  // (17차) 알림 창에서 친구 요청을 바로 수락/거절
  const onAcceptNotif = useCallback(async (n) => {
    const fromUid = n.payload && n.payload.fromUid; if (!fromUid) return;
    await friendAccept(fromUid);
    notifyCreate(fromUid, "friend_accepted", { byUsername: user });
    setPendingFriendCount((c) => Math.max(0, c - 1));
  }, [user]);
  const onRejectNotif = useCallback(async (n) => {
    const fromUid = n.payload && n.payload.fromUid; if (!fromUid) return;
    await friendRemove(fromUid);
    setPendingFriendCount((c) => Math.max(0, c - 1));
  }, []);
  // (v0.5.0 기능, 사용자 요청) daily_puzzle_selected 알림의 "받기" 버튼 — 실제 지급은 이 앱의 다른
  // 보상(일일 퀘스트·티어 승급 등)과 동일하게 클라이언트 progress(ocCoins)에 바로 반영한다(서버는
  // 알림 자체만 SECURITY DEFINER로 만들어 줄 뿐, 코인 액수 자체는 검증하지 않는 기존 구조 그대로).
  const onClaimNotif = useCallback((n) => {
    // (v0.7.0 BUG-113) 금액은 서버가 알림을 만들 때 정한 값(reward_amount)이다 — 서버가 지급하고 이중 수령을 막는다.
    economyClaimNotification(n.id).then((e) => { if (e) applyEconomyRef.current(e); }).catch(() => { });
  }, []);
  const [authMode, setAuthMode] = useState("login");
  const [confirmLogout, setConfirmLogout] = useState(false);
  // (v0.1.4 기능) 앤티크한 체스 분위기의 잔잔한 배경음악(드뷔시 "달빛", 퍼블릭 도메인) — <audio> 엘리먼트
  // 하나를 앱 최상단에 상시 마운트해 탭을 옮겨 다녀도 재생이 끊기지 않게 하고, bgmOn은 그 엘리먼트의
  // 실제 play/pause 이벤트를 그대로 반영한다(자동재생 정책상 첫 클릭 전까지는 무음일 수 있음).
  // (v0.1.4 UI) 켜기/끄기·음량 조절 UI는 헤더에 두지 않고 설정 탭의 "사운드" 카드에서만 노출한다.
  const [bgmOn, setBgmOn] = useState(false);
  const [bgmVolume, setBgmVolume] = useState(loadBgmVolume);
  const bgmRef = useRef(null);
  useEffect(() => {
    const el = bgmRef.current;
    if (!el) return;
    el.volume = bgmVolume;
    const onPlay = () => setBgmOn(true);
    const onPause = () => setBgmOn(false);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    if (loadBgmPref()) el.play().catch(() => { }); // 이전 방문에서 허용됐다면 자동재생, 아니면 조용히 실패
    // (v0.8.5, 사용자 요청) 휴대폰에서 브라우저를 닫거나 홈으로 나가도, PC에서 다른 탭을 보는 동안에도 배경음악이 계속 재생되던 문제.
    //  기기와 무관하게 화면이 숨겨지면(visibilitychange) 멈추고(설정 값은 그대로), 다시 돌아오면 우리가 멈춘 경우에만 이어서 재생한다. 페이지를 떠날 때(pagehide)도 멈춘다.
    let pausedByHide = false;
    const hide = () => { if (!el.paused) { pausedByHide = true; el.pause(); } };
    const onVisibility = () => {
      if (document.hidden) hide();
      else if (pausedByHide) { pausedByHide = false; if (loadBgmPref()) el.play().catch(() => { }); }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", hide);
    return () => {
      el.removeEventListener("play", onPlay); el.removeEventListener("pause", onPause);
      document.removeEventListener("visibilitychange", onVisibility); window.removeEventListener("pagehide", hide);
    };
  }, []);
  const toggleBgm = () => {
    const el = bgmRef.current;
    if (!el) return;
    if (el.paused) { el.play().then(() => saveBgmPref(true)).catch(() => { }); }
    else { el.pause(); saveBgmPref(false); }
  };
  const onBgmVolumeChange = (v) => {
    setBgmVolume(v);
    saveBgmVolume(v);
    if (bgmRef.current) bgmRef.current.volume = v;
  };
  // (v0.1.4 기능) 효과음 on/off·음량 — 설정 탭 UI 표시용 상태일 뿐, 실제 재생(playSfx)은 위치와
  // 무관하게 그때그때 localStorage 값을 직접 읽으므로 이 상태를 어디에도 prop으로 내려줄 필요는 없다.
  const [sfxOn, setSfxOn] = useState(loadSfxPref);
  const [sfxVolume, setSfxVolume] = useState(loadSfxVolume);
  const toggleSfx = () => setSfxOn((v) => { const nv = !v; saveSfxPref(nv); return nv; });
  const onSfxVolumeChange = (v) => { setSfxVolume(v); saveSfxVolume(v); };
  // (v0.1.4 기능) "블록 클릭" 효과음 — 개별 버튼·카드마다 onClick을 일일이 손대는 대신, 사이트 전체가
  // 이미 일관되게 쓰고 있는 .press 클래스(index.css)를 캡처 단계에서 감지해 한 곳에서만 재생한다.
  // 캡처 단계를 쓰는 이유는 일부 하위 요소가 버블링 중 stopPropagation을 호출해도(예: MoveTile의
  // CircleBadge) 그보다 먼저 실행돼 놓치지 않기 위함.
  useEffect(() => {
    const onDocClick = (e) => {
      const t = e.target.closest && e.target.closest(".press");
      if (t && !t.disabled) playSfx("click");
    };
    document.addEventListener("click", onDocClick, true);
    return () => document.removeEventListener("click", onDocClick, true);
  }, []);
  const [contentVer, setContentVer] = useState(0);
  // (v0.8.0) 도감 트리 채택률 조회는 도감 탭을 한 번이라도 연 뒤부터 — 분석 탭 통계와 서버 호출 한도를 다투지 않게(useOpeningTreeAuto statsOn)
  const [dexVisited, setDexVisited] = useState(false);
  useEffect(() => { if (tab === "dex" && !dexVisited) setDexVisited(true); }, [tab, dexVisited]);
  const { data: dexTreeData, version: dexTreeVersion } = useOpeningTreeAuto(dexGenPriorityRef, contentVer, dexVisited);
  // (v0.5.6 성능) 도감 오프닝 트리의 좌표를 앱이 쉬는 틈에 미리 계산해 모듈 캐시에 넣어 둔다 — 도감 탭을 처음 열 때도 계산 없이 곧바로 그린다.
  // 구조가 그대로면 computeDexLayout이 캐시를 그대로 돌려주므로, 채택률 조회로 버전이 자주 올라가도 비용은 구조 확인(수 ms)뿐이다.
  useEffect(() => {
    const idle = typeof window !== "undefined" && window.requestIdleCallback ? window.requestIdleCallback : (f) => setTimeout(f, 1);
    const cancelIdle = typeof window !== "undefined" && window.cancelIdleCallback ? window.cancelIdleCallback : clearTimeout;
    let h = null;
    const t = setTimeout(() => { h = idle(() => { try { computeDexLayout(dexTreeData, contentVer); } catch { /* 미리 계산은 실패해도 탭을 열 때 다시 계산된다 */ } }); }, 1200);
    return () => { clearTimeout(t); if (h != null) cancelIdle(h); };
  }, [dexTreeData, dexTreeVersion, contentVer]);
  const [navNonce, setNavNonce] = useState(0);
  const [devOn, setDevOn] = useState(false);
  const [codevOn, setCodevOn] = useState(false);   // (기능3) 공동 개발자 모드
  const [analysisSans, setAnalysisSans] = useState([]);
  // (v0.7.5, BUG-158) FEN 모드의 시작 포지션 — 예전엔 분석 탭 안의 상태라 다른 탭에 다녀오거나 새로고침하면 사라지고 수순(analysisSans)만 남아
  //  "FEN부터 둔 수"를 표준 시작 위치에서 다시 두는 잘못된 보드가 됐다. 수순과 함께 App에 두고 같이 저장·복원한다.
  const [analysisFenRoot, setAnalysisFenRoot] = useState(null);
  // 분석 탭 밖에서 표준 시작 위치 기준 수순을 올릴 때(오프닝 열기·기보 열기 등)는 FEN 시작 포지션을 비운다
  const setAnalysisSansStd = (v) => { setAnalysisFenRoot(null); setAnalysisSans(v); };
  const [analysisFuture, setAnalysisFuture] = useState([]);
  // (v0.8.5) 새로 접속했을 때 비운 분석 포지션의 불러오기 제안(보드 아래), 포지션이 마지막으로 바뀐 시각(저장값 t)
  const [analysisOffer, setAnalysisOffer] = useState(null);
  const posChangedAtRef = useRef(0), posSigRef = useRef(null);
  const [analysisExtra, setAnalysisExtra] = useState({});
  // (v0.4.9 기능, 사용자 요청) FEN 기반 퍼즐의 "기보" 자리에 표시되는 FEN 코드를 눌러 학습 탭으로
  // 이동할 때, 그 FEN 포지션을 곧바로 불러오도록 LearnTab에 한 번 흘려보내는 시드 — LearnTab이
  // 마운트된 뒤 이 값을 소비(onLoadFen)하자마자 다시 null로 비운다(onOpenAnalysisFen 참고).
  const [analysisFenSeed, setAnalysisFenSeed] = useState(null);
  const onOpenAnalysisFen = useCallback((fen) => {
    const root = fen ? parseFenFull(fen) : null;
    if (!root) return;
    setSearchOpen(false); setFriendsOpen(false); setChatsOpen(false); // (v0.5.7) 채팅 속 FEN 미리보기의 "분석하기"로도 불린다

    // (버그 수정, 사용자 제보) 퍼즐 풀이 화면(전용 URL "/puzzle/(번호)-(라인)")에서 FEN 코드를
    // 누르면, 이 함수 직후 PuzzleSolver가 onClose(PuzzleTab의 closeActive)도 함께 부른다 —
    // closeActive는 "지금 주소가 그 퍼즐 URL 패턴이면" 무조건 history.back()을 호출하는데, 주소를
    // 그대로 두면 그 back()이 방금 바꾼 setTab("analysis")을 popstate 핸들러가 다시 "puzzle"로
    // 되돌려버려 처음 눌렀을 땐 그대로 퍼즐 탭에 남아 있는 것처럼 보였다(onOpenLearnFocus의 같은
    // 문제를 고쳤던 것과 동일한 원인 — 그때와 같은 방식으로, 먼저 "/analysis"로 바꿔치기해 둔다).
    try {
      if (/^\/puzzle\/\d{6}-\d+$/.test(window.location.pathname)) {
        window.history.replaceState({ screens: (window.history.state && window.history.state.screens) || [] }, "", TAB_PATH.analysis);
      }
    } catch { }
    setTab("analysis"); setAnalysisFocus(null); setAnalysisSansStd([]); setAnalysisFuture([]); setFocusReturnTab(null);
    setAnalysisFenSeed(root);
  }, []);
  const [enginePref, setEnginePrefState] = useState(loadEnginePref);
  // (v0.6.3) 앱에서 아직 내려받지 않은 큰 엔진은 고르지 못한다(설정 탭이 내려받기 버튼을 보여 준다).
  const setEnginePref = useCallback((v) => { if (engineNeedsDownload(v)) return; setEnginePrefState(v); saveEnginePref(v); }, []);
  // (v0.6.3) 앱: 이미 내려받은 큰 엔진을 연결하고, 저장해 둔 엔진 선택을 되살린다(웹은 즉시 끝나 아무 일도 안 함).
  useEffect(() => { let off = false; initDownloadedEngines(ENGINE_PROFILES).then(() => { if (!off) setEnginePrefState(loadEnginePref()); }).catch(() => { }); return () => { off = true; }; }, []);
  // (v0.7.1, 사용자 요청) 빠른 리뷰 — 켜져 있는 동안은 엔진을 Stockfish 19 Lite(v0.7.5부터)로 고정한다(설정 탭 엔진 목록도 잠긴다). 사용자가 고른 엔진(enginePref)은
  // 그대로 저장돼 있어 끄면 원래 엔진으로 돌아간다. 리뷰 depth 15 고정·진입 연출 생략은 ReviewPage가 quick prop으로 처리한다.
  // (v0.9.5) 서포터 구독 — 결제를 연 뒤에는 서포터만 빠른 리뷰를 쓴다. 켜 둔 설정은 지우지 않아 구독하면 바로 돌아온다(lib/supporter.js).
  const [supporter, setSupporter] = useState(false);
  const [quickReviewPref, setQuickReviewState] = useState(loadQuickReviewPref);
  const quickReview = quickReviewPref && quickReviewAllowed(supporter);
  const setQuickReview = useCallback((v) => { setQuickReviewState(v); saveQuickReviewPref(v); }, []);
  const activeEnginePref = quickReview ? QUICK_REVIEW_ENGINE : enginePref;
  const engine = useEngine(activeEnginePref);
  // (v0.5.9 BUG-038) 분석 탭 후보 블록·FEN 모드·도감처럼 엔진을 직접 들고 있지 않은 동기 채점이 요청하는 희생 엔진 확인은 공용 분석
  // 풀의 마지막 워커로 돌린다(메인 엔진은 실시간 분석 큐가 길 수 있어 피한다). 풀을 못 띄우면 메인 엔진으로.
  useEffect(() => {
    if (engine.status !== "ready") { setSacConfirmEvaluator(null); return; }
    setSacConfirmEvaluator(async (fen) => {
      const pool = await getAnalysisPool(engine.profile, engine.urls).catch(() => []);
      const w = pool && pool.length ? pool[pool.length - 1] : engine;
      return w.evaluate(fen, 14, undefined, 1500);
    });
  }, [engine.status, engine.profile]);
  // (v0.3.9 기능) 사용자 요청 — 설정 탭 "리뷰 설정" 카드의 리뷰 속도(더 빠르게/더 정확하게)·국면
  // 변동성 보정 on/off. 둘 다 이 기기에만 저장되고(엔진 선택과 같은 패턴), ReviewPage에 그대로
  // prop으로 전달한다.
  const [reviewSpeed, setReviewSpeedState] = useState(loadReviewSpeedPref);
  const setReviewSpeed = useCallback((v) => { setReviewSpeedState(v); saveReviewSpeedPref(v); }, []);
  const [reviewSharpOn, setReviewSharpOnState] = useState(loadReviewVolatilityPref);
  const setReviewSharpOn = useCallback((v) => { setReviewSharpOnState(v); saveReviewVolatilityPref(v); }, []);
  // (사용자 요청) 설정 탭 "퍼즐 설정" 카드 — 라인 클리어·퍼즐 클리어 애니메이션, 코치 말풍선 표시를
  // 각각 켜고 끌 수 있다. 위 리뷰 속도·포지션 변동성 보정과 달리 "계정에 영구 저장"을 요청받아,
  // 이 기기에만 남는 localStorage 전용 저장 대신 다른 계정 설정(보드/기물 스킨 등)과 같은 경로 —
  // 아래 큰 로컬 캐시 blob(store.set)과 로그인 시 Supabase user_progress(progressSave)에 함께
  // 실어(다른 기기에서 로그인해도 그대로 따라온다), 마운트 시 두 곳에서 복원한다(아래 loaded 이펙트
  // 참고). 기본값은 모두 켜짐(true) — 저장된 값이 명시적으로 false일 때만 꺼진 상태로 복원한다.
  const [lineClearOn, setLineClearOn] = useState(true);
  const [puzzleClearOn, setPuzzleClearOn] = useState(true);
  // (사용자 요청) 코치 말풍선은 기본값을 꺼짐으로 바꾸고, 화면 안의 토글 버튼은 없앴다 — 오직 이
  // 설정(설정 탭)으로만 켤 수 있다. 저장된 값이 명시적으로 true일 때만 켜진 상태로 복원한다.
  const [coachBubbleOn, setCoachBubbleOn] = useState(false);
  // (v0.5.5, 사용자 요청) 설정 탭 "미니게임 설정" — 나이트 레이스·백랭크 러시아워에서 상대 기물이 통제하는 칸을 보드에 표시할지.
  // 기본값은 꺼짐, 코치 말풍선과 같은 경로(로컬 캐시 + user_progress)로 계정에 저장된다.
  const [mgDangerOn, setMgDangerOn] = useState(false);
  const mgPrefs = useMemo(() => ({ dangerOn: mgDangerOn }), [mgDangerOn]);
  // (v0.6.3) 수 등급 이펙트 표시 범위: "all" | "key"(탁월·유일만) | "off". 예전 불리언 moveFxOn 저장값은 moveFxModeFromSaved가 이어받는다.
  const [moveFxMode, setMoveFxMode] = useState(DEFAULT_MOVE_FX_MODE);
  const visualPrefs = useMemo(() => ({ moveFx: moveFxMode !== "off", moveFxMode }), [moveFxMode]);
  const chesscom = useChessCom(profile.chesscom, CC_LIVE);
  // (v0.5.6 기능, 사용자 요청) chess.com 대국 요약 알림 대기열 — 마지막으로 알림을 띄운 대국의 종료 시각을
  // 계정별로 기억해 두고(loadCcSeen), 그 뒤에 끝난 대국을 오래된 것부터 한 장씩 띄운다. 처음 연동한 계정은
  // 지금까지의 대국을 "이미 본 것"으로 두고 그다음 대국부터 알린다(과거 기록이 한꺼번에 쏟아지지 않게).
  const ccUser = profile.chesscom ? profile.chesscom.toLowerCase().trim() : null;
  const [ccQueue, setCcQueue] = useState([]);
  const ccQueuedRef = useRef(new Set());
  useEffect(() => { setCcQueue([]); ccQueuedRef.current = new Set(); }, [ccUser]);
  useEffect(() => {
    if (!ccUser || chesscom.status !== "ready" || chesscom.stillFetching) return;
    const seen = loadCcSeen(ccUser);
    if (seen === undefined) return; // 저장소를 못 쓰면 알림 없음
    if (seen === null) { saveCcSeen(ccUser, latestEndTime(chesscom.games)); return; }
    const add = pendingCcGames(chesscom.games, seen).filter((g) => !ccQueuedRef.current.has(ccGameKey(g)));
    if (!add.length) return;
    add.forEach((g) => ccQueuedRef.current.add(ccGameKey(g)));
    setCcQueue((q) => [...q, ...add]);
  }, [ccUser, chesscom.status, chesscom.stillFetching, chesscom.games]);
  const ccCur = ccQueue[0] || null;
  const ccCurInfo = useMemo(() => (ccCur ? { rec: recordAround(chesscom.games, ccCur), ratingDelta: ratingDeltaOf(chesscom.games, ccCur) } : null), [ccCur, chesscom.games]);
  // 화면에 뜬 순간 "본 것"으로 기록 — 여러 장을 보다가 새로고침해도 이미 본 대국은 다시 뜨지 않는다.
  useEffect(() => { if (ccUser && ccCur && ccCur.endTime) saveCcSeen(ccUser, ccCur.endTime); }, [ccUser, ccCur]);
  // (v0.8.8, 사용자 요청) 쓸어 넘기기·자동 닫힘은 한 장만 닫고 다음 대국으로 넘어간다.
  const dismissCcToast = useCallback(() => setCcQueue((q) => q.slice(1)), []);
  // (v0.8.8, 사용자 요청) × 버튼은 남은 대국까지 모두 본 것으로 두고 대기열을 비운다(새로고침해도 다시 뜨지 않게 가장 늦게 끝난 대국까지 기록).
  const ccQueueRef = useRef(ccQueue);
  ccQueueRef.current = ccQueue;
  const stopCcToasts = useCallback(() => {
    const last = ccQueueRef.current.reduce((m, g) => Math.max(m, g.endTime || 0), 0);
    if (ccUser && last) saveCcSeen(ccUser, last);
    setCcQueue([]);
  }, [ccUser]);
  // (v0.2.4 성능 → v0.3.5) 게임 리뷰용 분석 엔진 풀을 사용자가 실제로 리뷰를 열기 전에 유휴 시간에
  // 미리 부팅해 둔다 — depth·movetime은 그대로고(analyzeGame 등은 여전히 이 풀을 getAnalysisPool로
  // 재사용), 리뷰를 열었을 때 "부팅부터 기다리는" 체감 지연만 없앤다. 예전엔 게임 리뷰가 항상
  // Stockfish 16("full") 고정이라 그 프로필만 미리 부팅했는데, 이제 리뷰도 사용자가 고른 분석
  // 엔진(enginePref)을 그대로 쓰므로 그 프로필을 미리 부팅한다(학습/퍼즐 탭을 먼저 거치지 않고 공유된
  // 리뷰 링크로 곧장 들어오는 경우에도 대비). requestIdleCallback이 없는 환경(사파리 등)은 넉넉한
  // setTimeout으로 대체한다. 초기 페이지 렌더링·분석 엔진 부팅과 경합하지 않도록 우선순위를 가장 낮춰 둔다.
  useEffect(() => {
    // (v0.7.7) 휴대폰·메모리가 적은 기기는 미리 띄우지 않는다 — 쓰지도 않을 워커가 어느 탭에서든 메모리를 차지해 브라우저가 탭을 강제 종료하는 원인이 됐다. 필요할 때(리뷰·성장 분석) 띄운다.
    if (isConstrainedDevice()) return undefined;
    const boot = () => { const p = ENGINE_PROFILES[activeEnginePref] || ENGINE_PROFILES[defaultEnginePref()]; getAnalysisPool(p.id, p.urls); };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(boot, { timeout: quickReview ? 1500 : 8000 }) // (v0.7.2) 빠른 리뷰는 풀을 더 일찍 데워 둔다;
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(boot, quickReview ? 800 : 3000);
    return () => clearTimeout(id);
  }, [activeEnginePref]);

  useEffect(() => { loadContent().then(() => setContentVer((v) => v + 1)); }, []);
  // (v0.5.7 성능) 마스코트 이미지는 더 이상 번들에 없으므로, 첫 화면이 뜬 뒤 유휴 시간에 미리 받아 둔다(모달에서 빈칸으로 깜박이지 않게).
  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") { const id = window.requestIdleCallback(preloadMascotArt, { timeout: 4000 }); return () => window.cancelIdleCallback(id); }
    const id = setTimeout(preloadMascotArt, 2000);
    return () => clearTimeout(id);
  }, []);
  // (버그 수정, 사용자 제보) CONTENT는 이미 호출부에서 동기적으로 다 고쳐 놓은 뒤 이 함수를 부르는데,
  // 예전엔 서버 저장(saveContent, app_content 테이블에 전체 CONTENT blob을 업서트하는 네트워크
  // 왕복)이 다 끝나야만 contentVer를 올려 화면을 다시 그렸다 — 예를 들어 도감 트리에 이론 수를
  // 새로 추가해도, 그 반영(재배치)이 네트워크 왕복이 끝날 때까지 늦어져 "즉각 반영"처럼 느껴지지
  // 않았다. contentVer부터 먼저 올려 로컬 화면은 그 즉시 새 CONTENT 기준으로 다시 그리고, 서버
  // 저장은 그 뒤로 미뤄(실패해도 다음 saveContent 호출 때 최신 CONTENT를 다시 통째로 올리므로 무해)
  // 화면 반응 속도와 무관하게 배경에서 진행한다.
  const bumpContent = useCallback(async () => { invalidateBookIndex(); setContentVer((v) => v + 1); saveContent(); }, []);   // 개발자 편집 → 이론 포지션 색인도 다시(v0.5.9 BUG-039)
  const isDev = user === DEV_ACCOUNT;
  const isCodev = !!user && Array.isArray(CONTENT.codev) && CONTENT.codev.includes(user);
  const canEdit = (isDev && devOn) || (isCodev && codevOn);   // (기능3) 분기점 해설·수 설명·수 키워드 수정 권한
  const canAdd = canEdit;
  // (v0.3.4 기능) 사용자 요청 — 한 수에 남길 수 있는 "수 설명"(move_notes) 개수 한도. 개발자·
  // 공동개발자는(각자 모드가 켜져 있는 동안 — 다른 모든 canEdit류 권한과 같은 결이라 그대로
  // canEdit을 재사용) 무제한, 그랜드마스터 티어에 도달한 일반 계정은 2개까지, 그 외는 기존과
  // 같이 1개다. 실제 강제는 서버(move_notes_cap, supabase-setup.sql)가 최종 결정한다 — 여기는
  // UI를 미리 맞게 보여주는 용도.
  const moveNoteCap = useMemo(() => canEdit ? Infinity : (tierFromXp(totalXp).tier.key === "grandmaster" ? 2 : 1), [canEdit, totalXp]);
  const canManageCodev = isDev && devOn;
  const devUnlockAll = (isDev && devOn) || (isCodev && codevOn);                       // 공동 개발자 지정/해제는 개발자만
  const openAuth = (mode) => { setAuthMode(mode); setAuthOpen(true); };
  useEffect(() => { const on = () => openAuth("login"); window.addEventListener(LOGIN_EVENT, on); return () => window.removeEventListener(LOGIN_EVENT, on); }, []);   // (v0.9.8, BUG-393) lib/loginPrompt.js
  const loadPuzzleCounts = async () => {
    try { const counts = await puzzleSolveCounts(); if (counts && Object.keys(counts).length) setSolveCounts(counts); } catch { }
    try { const lcounts = await puzzleLikeCounts(); if (lcounts && Object.keys(lcounts).length) setLikeCounts(lcounts); } catch { }
    try { const rcounts = await puzzleRepostCounts(); if (rcounts && Object.keys(rcounts).length) setRepostCounts(rcounts); } catch { }
    try { const scounts = await puzzleShareCounts(); if (scounts && Object.keys(scounts).length) setShareCounts(scounts); } catch { }
    try { const pscores = await puzzlePopularityScores(); if (pscores && Object.keys(pscores).length) setPopularityScores(pscores); } catch { }
    try { const creators = await puzzleCreatorUsernames(); if (creators && Object.keys(creators).length) setCreatorUsernames(creators); } catch { }
  };
  const countsDueRef = useRef(false);
  useEffect(() => { if (offlineAcct) countsDueRef.current = true; else if (countsDueRef.current) { countsDueRef.current = false; loadPuzzleCounts(); } }, [offlineAcct]);   // 연결 없이 켠 동안 못 받은 것
  useEffect(() => { (async () => {
    const _rec = parseRecoveryHash(); if (_rec) setRecovery(_rec);
    const _oauth = _rec ? null : parseOAuthHash();
    if (!_rec && !_oauth) { const _oerr = parseOAuthError(); if (_oerr) { setAuthNotice(t("로그인 실패. 이미 다른 방식으로 가입된 이메일일 수 있음")); try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch { } } }
    // (UX7) 세션 복구를 먼저 시도해 uid를 확정한 뒤, 그 uid(없으면 guest) 전용 로컬 캐시만 읽는다 —
    // 순서를 바꾸지 않으면 이전에 이 기기에서 로그인했던 "다른" 계정의 로컬 캐시를 먼저 읽어버린다.
    let acc = null;
    // (v0.9.7, BUG-361) 서버에 닿지 않으면 이 기기에 남은 마지막 계정으로 시작한다. 연결은 붙었는데 답이 없는 경우도 있어 RESTORE_WAIT_MS까지만 기다린다.
    let off = null, offVals = null;
    if (!_rec && !_oauth) {
      const cached = offlineAccount({ token: loadRefresh(), uid: loadSessUid(), raw: loadSessUid() ? await store.get(localKeyFor(loadSessUid())) : null });
      const p = authRestore(), r = cached ? await settleWithin(p, RESTORE_WAIT_MS) : await p.then((value) => ({ value }), (error) => ({ error }));
      if (r.value) acc = r.value;
      else if (cached && (r.late || r.error) && loadRefresh() && loadSessUid() === cached.uid) { off = cached; offVals = accountSync.offline(off.uid, { progress: off.data, profile: {} }); if (r.late) lateRestoreRef.current = p; }   // 그 밖의 일시적 실패는 아래 checkSession이 다시 시도한다(BUG-275)
    }
    if (acc && !acc.username) { setNeedUser(acc); acc = null; }   // 첫 소셜 로그인 뒤 아이디를 정하지 않고 새로고침한 경우
    const activeUid = acc ? acc.uid : off ? off.uid : null;
    const raw = await store.get(localKeyFor(activeUid));
    if (raw) { try { const d = JSON.parse(raw); setUnlocked(new Set(d.unlocked || [])); setProfile(d.profile || { nickname: "", chesscom: "" }); setSavedLegacies(normalizeSaved(d.savedLegacies)); setPlayQuest(normalizePlayQuest(d.playQuest)); setPuzzles(supportedPuzzleList(d.puzzles)); setSolved(new Set(d.solved || [])); setLikedPuzzles(new Set(d.likedPuzzles || [])); setRepostedPuzzles(new Set(d.repostedPuzzles || [])); setLineSolves(d.lineSolves || {}); setPuzzleRating(d.puzzleRating || 800); if (d.puzzleMomentum != null) setPuzzleMomentum(d.puzzleMomentum); setReviewUnlocked(new Set(d.reviewUnlocked || [])); setDeletedPuzzles(new Set(d.deleted || [])); if (d.archivedPuzzles) setArchivedPuzzles(supportedPuzzleMap(d.archivedPuzzles)); setEarnedTitles(sanitizeTitleSet(d.titles)); setSeenTitles(d.seenTitles ? sanitizeTitleSet(d.seenTitles) : sanitizeTitleSet(d.titles)); if (d.currentTitle) setCurrentTitle(validTitleId(d.currentTitle) ? d.currentTitle : null); if (d.boardSkin) setBoardSkin(d.boardSkin); if (d.pieceSkin) setPieceSkin(d.pieceSkin); if (d.dailyQuest) setDailyQuest(d.dailyQuest); if (d.lessons) setLessonState(normalizeLessonState(d.lessons)); setBotWins(normalizeBotWins(d.botWins)); if (Array.isArray(d.recentOpenings)) setRecentOpenings(d.recentOpenings); if (d.dismissedAnnounceVersion) setDismissedAnnounceVersion(d.dismissedAnnounceVersion); if (d.dailyPuzzleLastShownAt) setDailyPuzzleLastShownAt(d.dailyPuzzleLastShownAt); if (d.dailyPuzzleHideDate) setDailyPuzzleHideDate(d.dailyPuzzleHideDate); setDailyPuzzleStreak(normalizeDailyStreak(d.dailyPuzzleStreak)); if (d.attendStreak) setAttendStreak(normalizeAttend(d.attendStreak)); if (d.lineClearOn === false) setLineClearOn(false); if (d.puzzleClearOn === false) setPuzzleClearOn(false); if (d.coachBubbleOn === true) setCoachBubbleOn(true); if (d.mgDangerOn === true) setMgDangerOn(true); { const _fx = moveFxModeFromSaved(d); if (_fx) setMoveFxMode(_fx); }
      // (UX1) 새로고침해도 현재 탭·집중 분석·퍼즐 진행 상황이 유지되도록 복원
      // (v0.2.3 버그 수정) 복원 대상이 "어제 이전"의 오늘의 퍼즐(id: "daily_YYYY-MM-DD", 그 문자열
      // 자체가 날짜를 담고 있음)이면 복원하지 않는다 — 예전엔 이 값이 그대로 복원돼, 어제 오늘의
      // 퍼즐을 열어본 채로 자정을 넘기면 퍼즐 탭을 눌러도(=puzzleActive가 non-null이라 홈 화면 대신
      // 그 풀이 화면이 곧장 뜸) 전날 퍼즐이 계속 보이는 버그가 있었다(알림 팝업은 todayPuzzle을 매번
      // 새로 계산해 보여주므로 이 버그와 무관하게 항상 정상이었다).
      // (v0.2.4 버그 수정) 리체스 기반 오늘의 퍼즐은 id가 더 이상 "daily_" 접두사가 아니라
      // "XXXXXX-N" 형태라 접두사로는 "어제 이전의 오늘의 퍼즐"인지 구분할 수 없다 — 퍼즐 객체
      // 자체의 isDaily/date 필드로 판정하되(resolveDailyPuzzle이 채움),
      // 이 필드가 없는 배포 전 저장값(구버전 "daily_" id)은 접두사 검사로 그대로 폴백한다.
      // (v0.8.5) 옛 형식 일일 퍼즐(라인 전체를 담던 객체)도 되살리지 않는다(lib/dailyLine.js).
      const isStaleDaily = (pz) => !pz ? false : pz.isDaily ? (!isDailyLine(pz) || pz.date !== todayStr()) : (/^daily_/.test(pz.id) ? pz.id !== "daily_" + todayStr() : false);
      const restoredPuzzleActive = d.puzzleActive && !isStaleDaily(d.puzzleActive) ? d.puzzleActive : null;
      if (d.tab && !urlTabRef.current && !lastTabKnownRef.current) setTab(d.tab); if (restoredPuzzleActive) setPuzzleActive(restoredPuzzleActive); if (Array.isArray(d.treeFocus)) setTreeFocus(d.treeFocus);
    } catch { } }
    // (v0.8.4, BUG-241) 분석 포지션은 전용 작은 키에서 따로 복원한다(lib/analysisPos.js) — 큰 JSON 저장이 한도 초과로 실패했거나
    //  위 복원 중 다른 값이 예외를 내도 보드 포지션은 살아남는다. 전용 키가 없으면(옛 저장값) 큰 JSON의 분석 값을 따로 읽는다.
    {
      let pos = null;
      try { pos = parseAnalysisPos(await store.get(analysisPosKey(activeUid))); } catch { }
      if (!pos && raw) { try { const d = JSON.parse(raw); pos = parseAnalysisPos(serializeAnalysisPos({ sans: d.analysisSans, future: d.analysisFuture, fenRoot: d.analysisFenRoot, extra: d.analysisExtra, focus: d.analysisFocus })); } catch { } }
      // (v0.8.5, 사용자 요청) 새로 접속(이 탭에서 처음)이면 저장된 포지션을 보드에 올리지 않고 빈 보드로 시작한다 — 마지막 변경이 6시간 안이면 보드 아래에 불러오기 제안.
      //  새로고침이면 예전처럼 그대로 이어 보고, 이 탭에서 띄워 둔 제안도 다시 보인다(lib/analysisPos.js).
      const fresh = consumeFreshVisit();
      if (pos) posChangedAtRef.current = pos.t || 0;
      if (fresh && posHasMoves(pos)) {
        const offer = restoreOfferOf(pos);
        setAnalysisOffer(offer); saveRestoreOffer(offer);
      } else {
        if (pos) { setAnalysisSans(pos.sans); setAnalysisFuture(pos.future); setAnalysisFenRoot(pos.fenRoot); setAnalysisExtra(pos.extra); setAnalysisFocus(pos.focus); }
        if (!fresh) setAnalysisOffer(loadRestoreOffer());
      }
    }
    // (버그 수정 시도 → 되돌림) 개발자 모드에서 XP를 바꾼 직후 곧바로 새로고침하면, 아직 서버에
    // 반영되지 못한(더 오래된) pr.xp가 방금 바꾼 로컬 값을 되돌려버려 "개발자 모드에서 조작한 XP가
    // 반영되지 않는다"는 증상으로 보인 적이 있다. 이를 고치려 "로컬·서버 중 더 큰 값을 신뢰"하거나
    // "서버에 아직 못 올린 변경이 있었는지"를 로컬에 남긴 플래그로 판단하는 방식을 각각 시도했지만,
    // 둘 다 결국 클라이언트가 통제하는 localStorage 값(숫자든 플래그든)에 근거해 서버의 권위를
    // 예외적으로 무시하는 구조라, 브라우저 개발자 도구로 그 값을 직접 써넣으면 서버가 자기 XP를 영영
    // 못 이기게 만들 수 있다는 지적을 보안 검토에서 두 차례 받았다. 이 필드는 원래도 클라이언트가
    // user_progress를 통째로 upsert하는 구조(RLS가 auth.uid()=id만 확인, 서버가 XP 값 자체를 검증하지
    // 않음)라 근본적인 위조 방지는 서버 쪽에 없지만, 그렇다고 로컬 스토리지 편집만으로 더 쉽게 위조할
    // 수 있는 경로를 새로 여는 것은 옳지 않다 — 서버 값을 예외 없이 항상 신뢰하는 원래 동작으로
    // 되돌린다. 새로고침 타이밍이 나쁘면 방금 dev 패널로 바꾼 값이 한 번 되돌아 보일 수 있지만(진짜
    // 서버 저장 자체는 그대로 진행 중이므로 곧 다시 저장되어 정상화된다), 클라이언트가 서버 값을
    // 임의로 이기게 하는 것보다 이 쪽이 안전하다.
    if (acc) { setUser(acc.username); setUid(acc.uid); const pr = acc.progress || {}; setSavedLegacies(normalizeSaved(pr.savedLegacies)); setPlayQuest(normalizePlayQuest(pr.playQuest)); if (pr.unlocked) setUnlocked(new Set(pr.unlocked)); if (pr.puzzles) setPuzzles(supportedPuzzleList(pr.puzzles)); if (pr.solved) setSolved(new Set(pr.solved)); if (pr.likedPuzzles) setLikedPuzzles(new Set(pr.likedPuzzles)); if (pr.repostedPuzzles) setRepostedPuzzles(new Set(pr.repostedPuzzles)); if (pr.lineSolves) setLineSolves(pr.lineSolves); if (pr.puzzleRating != null) setPuzzleRating(pr.puzzleRating); if (pr.puzzleMomentum != null) setPuzzleMomentum(pr.puzzleMomentum); if (pr.reviewUnlocked) setReviewUnlocked(new Set(pr.reviewUnlocked)); if (pr.deleted) setDeletedPuzzles(new Set(pr.deleted)); if (pr.archivedPuzzles) setArchivedPuzzles(supportedPuzzleMap(pr.archivedPuzzles)); if (pr.titles) setEarnedTitles(sanitizeTitleSet(pr.titles)); setSeenTitles(pr.seenTitles ? sanitizeTitleSet(pr.seenTitles) : sanitizeTitleSet(pr.titles)); if (pr.currentTitle) setCurrentTitle(validTitleId(pr.currentTitle) ? pr.currentTitle : null); if (pr.boardSkin) setBoardSkin(pr.boardSkin); if (pr.pieceSkin) setPieceSkin(pr.pieceSkin); if (pr.dailyQuest) setDailyQuest(pr.dailyQuest); if (pr.lessons) setLessonState(normalizeLessonState(pr.lessons)); if (pr.botWins) setBotWins((b) => mergeBotWins(b, pr.botWins)); if (Array.isArray(pr.recentOpenings)) setRecentOpenings(pr.recentOpenings); if (pr.dismissedAnnounceVersion) setDismissedAnnounceVersion(pr.dismissedAnnounceVersion); if (pr.dailyPuzzleLastShownAt) setDailyPuzzleLastShownAt(pr.dailyPuzzleLastShownAt); if (pr.dailyPuzzleHideDate) setDailyPuzzleHideDate(pr.dailyPuzzleHideDate); setDailyPuzzleStreak(normalizeDailyStreak(pr.dailyPuzzleStreak)); if (pr.attendStreak) setAttendStreak(normalizeAttend(pr.attendStreak)); if (pr.lineClearOn === false) setLineClearOn(false); if (pr.puzzleClearOn === false) setPuzzleClearOn(false); if (pr.coachBubbleOn === true) setCoachBubbleOn(true); if (pr.mgDangerOn === true) setMgDangerOn(true); { const _fx = moveFxModeFromSaved(pr); if (_fx) setMoveFxMode(_fx); } const pub = acc.pub || {}; if (pub.chesscom || pub.nickname || pub.displayId || pub.photo || pub.bio || pub.firstMoves || pub.legacies || pub.legacyHistory) setProfile((p) => ({ ...p, chesscom: pub.chesscom || p.chesscom, nickname: pub.nickname || p.nickname, displayId: pub.displayId || p.displayId, photo: pub.photo || p.photo, bio: pub.bio || p.bio || "", featuredTitles: Array.isArray(pub.featuredPick) ? pub.featuredPick : p.featuredTitles, firstMoves: pub.firstMoves || p.firstMoves, chesscomChangedAt: pub.chesscomChangedAt || p.chesscomChangedAt, legacies: pub.legacies || p.legacies, legacyHistory: pub.legacyHistory || p.legacyHistory })); }
    if (off) {
      const d = off.data, v = offVals, p = v.profile, own = {};
      for (const k of ["nickname", "bio", "photo", "chesscom", "chesscomChangedAt", "displayId", "firstMoves", "legacies"]) if (k in p) own[k] = p[k];
      setUser(off.username); setUid(off.uid); markOffline(true); applyAccountProgress(v.progress); setProfile((x) => ({ ...x, ...own, ...(Array.isArray(p.featuredPick) ? { featuredTitles: p.featuredPick } : null) }));
      if (d.eco) applyEconomyRef.current(d.eco);   // 화면 표시용. 경험치와 코인의 주인은 서버다
    }
    if (acc) { try { applyEconomyRef.current(await economyGet()); } catch { } }   // (v0.7.0 BUG-113) XP·코인·스킨은 서버 원장에서 읽는다
    if (_oauth) { try { const oa = await authFromHash(_oauth); try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch { } if (oa) { if (oa.username) onAuth(oa); else setNeedUser(oa); } } catch { } }
    if (!off) await loadPuzzleCounts();
    setLoaded(true);
  })(); }, []);
  // (기능) 저장된 값을 다 복원한 뒤(loaded) 이 버전을 아직 "다시 보지 않기"로 끄지 않았다면(또는
  // 그 이후 버전이 올라와 저장된 값이 최신 버전과 달라졌다면) 공지를 띄운다.
  // (버그 수정) 예전엔 [loaded]에만 의존해 최초 한 번만 판단했는데, 로그인(onAuth)이 그 이후에
  // 서버에 저장된 dismissedAnnounceVersion 값으로 상태를 바꿔도 이 effect가 다시 안 돌아 반영이
  // 안 됐다 — 게스트로 이미 이 버전을 닫아 둔 상태에서 아직 안 닫은 계정으로 로그인해도 공지가
  // 안 뜨고, 반대로 공지가 열린 채로 이미 닫아 둔 계정에 로그인해도 열린 채 남아 있었다.
  // dismissedAnnounceVersion도 의존성에 넣어 로그인·로그아웃으로 그 값이 바뀔 때마다 다시
  // 판단하고, 열기뿐 아니라 닫기도 이 판단에 맡긴다(사용자가 X로 그냥 닫은 경우는 이 값이 안
  // 바뀌므로 이 effect가 다시 안 돌아 그 닫힘을 덮어쓰지 않는다).
  // (v0.9.8, BUG-392) 본 공지가 하나도 없으면(null) 처음 온 사람이거나 막 가입한 계정이다. 써 본 적 없는 버전의 변경 내역 대신 바로 화면을 보여 주고,
  //  다음 버전부터 공지한다. 일일 퍼즐 창도 첫 화면을 가리지 않게 이때 한 번 미룬다(3시간 뒤나 다음 날부터 평소대로).
  useEffect(() => {
    if (!loaded) return;
    if (dismissedAnnounceVersion == null && landedHomeRef.current && !uid && !needUser && !isCrawler()) setStartOpen(true);
    if (dismissedAnnounceVersion == null) { setDailyPuzzleLastShownAt((v) => v || Date.now()); setDismissedAnnounceVersion(APP_VERSION); setAnnounceOpen(false); return; }
    setAnnounceOpen(dismissedAnnounceVersion !== APP_VERSION);
  }, [loaded, dismissedAnnounceVersion]);
  // (v0.2.0 기능2) 오늘의 퍼즐 알림 표시 여부 판단 — "오늘 하루 다시 보지 않기"를 누르지 않았고,
  // (a) 오늘 아직 한 번도 안 떴거나 (b) 오늘 일일 퀘스트를 다 클리어하지 않은 채로 마지막으로 뜬
  // 지 3시간이 지났으면 다시 띄운다. setInterval로 주기적으로 재검사해야 앱을 계속 켜 둔 채로도
  // 3시간 경과 시점을 놓치지 않는다(탭 전환·리렌더만으로는 시간 경과를 감지할 수 없으므로).
  const dailyQuestCleared = !!(dailyQuest && dailyQuest.date === todayStr() && dailyQuest.claimed && dailyQuest.claimed.puzzle && dailyQuest.claimed.dailypuzzle && Array.isArray(dailyQuest.quests) && dailyQuest.quests.every((_, i) => dailyQuest.claimed["cc_" + i]));
  // (버그 수정) 업데이트 공지 모달과 이 알림이 동시에 뜨면 나중에 마운트된 이 모달의 전체화면
  // 배경(backdrop)이 z-index가 같아 위에 깔려, 공지 모달의 닫기 버튼을 완전히 가려 못 누르게
  // 만들었다. announceOpen state로 막으려 했으나, 그 값은 별도 useEffect가 setAnnounceOpen을
  // 호출해야 갱신되는 탓에 같은 커밋 안에서 이 effect가 먼저(또는 갱신 전 값으로) 실행되면 여전히
  // 동시에 열릴 수 있었다 — announceOpen 자체 대신, 그 값을 결정하는 원본 조건
  // (dismissedAnnounceVersion !== APP_VERSION)을 이 effect에서도 똑같이 직접 계산해 지연 없이
  // 막는다.
  const announceWillShow = dismissedAnnounceVersion !== APP_VERSION;
  useEffect(() => {
    if (!loaded || announceWillShow) return;
    const check = () => {
      const t = todayStr();
      if (dailyPuzzleHideDate === t) return;
      const shownToday = dailyPuzzleLastShownAt && todayStr(new Date(dailyPuzzleLastShownAt)) === t;
      const due3h = Date.now() - (dailyPuzzleLastShownAt || 0) >= 3 * 3600e3;
      if (!shownToday || (!dailyQuestCleared && due3h)) setPuzzleNoticeOpen(true);
    };
    check();
    const iv = setInterval(check, 5 * 60e3);
    return () => clearInterval(iv);
  }, [loaded, announceWillShow, dailyPuzzleHideDate, dailyPuzzleLastShownAt, dailyQuestCleared]);
  const closePuzzleNotice = useCallback((hideToday) => {
    setPuzzleNoticeOpen(false);
    setDailyPuzzleLastShownAt(Date.now());
    if (hideToday) setDailyPuzzleHideDate(todayStr());
  }, []);
  // (17차→v0.1.0) 프로필 정보 확장 — 다른 유저 프로필에서 티어/XP·해결한 퍼즐 수도 볼 수 있도록 공개
  // 프로필에 포함. (v0.1.0) 여기에 실제 "푼 퍼즐" 목록(전역 공유 puzzles 테이블의 no만 — 퍼즐 데이터
  // 자체는 이미 공개돼 있으므로 no만 실어도 보는 쪽에서 PuzzleCard를 그대로 그릴 수 있음)과 메인
  // 퀘스트 진척도 요약(전체 챕터/문항 수는 CONTENT 기준이라 개인정보 아님, claimed/doneItems만 개인)도
  // 함께 공개해, 설정 탭 "내 프로필"에서만 보이던 이 두 정보를 유저 검색·친구 프로필에서도 볼 수 있게 한다.
  // (v0.7.9, 사용자 요청) 저장 시각이 없는 옛 유산에 한 번 지금 시각을 찍어 둔다(게시물 날짜가 매일 "오늘"로 바뀌지 않게 고정) — lib/legacyPosts.js stampMissingSavedAt
  useEffect(() => { if (!loaded) return; setProfile((p) => { const m = stampMissingSavedAt(p.legacies); return m === p.legacies ? p : { ...p, legacies: m }; }); }, [loaded, profile.legacies]);
  // (v0.8.5) 메인 퍼즐 경로의 지금 단계 — 친구 화면의 경로에 내 프로필 알약을 띄우는 데 쓴다. 기기 저장소가 바뀌면(다른 탭 포함) 다시 올린다.
  const [pathAtTick, setPathAtTick] = useState(0);
  useEffect(() => { const on = () => setPathAtTick((n) => n + 1); const onSt = (e) => { if (!e || e.key === PATH_KEY) on(); }; window.addEventListener(PATH_EVENT, on); window.addEventListener("storage", onSt); return () => { window.removeEventListener(PATH_EVENT, on); window.removeEventListener("storage", onSt); }; }, []);
  useEffect(() => { if (loaded && uid && user) publishProfile(uid, user, { nickname: profile.nickname || "", photo: profile.photo || "", bio: profile.bio || "", chesscom: profile.chesscom || "", chesscomChangedAt: profile.chesscomChangedAt || null, title: currentTitle || "", firstMoves: profile.firstMoves || null, xp: totalXp || 0, puzzleRating: puzzleRating || 800, solvedCount: solved.size, displayId: profile.displayId || "", solvedNos: [...solved].map((id) => puzzleNo(id)), mainQuestSummary: lessonSummary(lessonState), lessonsDone: Object.keys((lessonState && lessonState.done) || {}).slice(0, 400), legacies: profile.legacies || null, legacyHistory: null, featuredTitles: featuredTitlesFor(profile.featuredTitles, earnedTitles), featuredPick: Array.isArray(profile.featuredTitles) ? profile.featuredTitles.slice(0, 2) : null, achv: { earned: earnedTitles.size, total: ALL_TITLE_IDS.length }, puzzlePathAt: readPathAt() }); }, [pathAtTick, loaded, uid, user, profile.nickname, profile.photo, profile.bio, profile.chesscom, profile.chesscomChangedAt, currentTitle, profile.firstMoves, totalXp, puzzleRating, solved, profile.displayId, lessonState, profile.legacies, profile.legacyHistory, profile.featuredTitles, earnedTitles]);   // (v0.7.5) 대표 칭호 2개·업적 수
  // (v0.8.3, 사용자 요청: 분석 탭에서 수를 빠르게 넘겨도 렉 없이) 기기 저장 — 예전엔 수를 하나 넘길 때마다(analysisSans) 앱 상태 전체를 JSON으로 만들어
  //  localStorage에 동기 저장했다(휴대폰에서 한 번에 수~수십 ms, 메인 스레드를 막음). 마지막 변경 뒤 LOCAL_SAVE_MS 동안 조용하면 한 번만 저장하고,
  //  페이지가 숨겨지거나 닫힐 때·저장 키(로그인 계정)가 바뀔 때는 기다리지 않고 바로 저장한다(scripts/check-render-perf.mjs가 확인).
  // (v0.8.5) 분석 포지션(수순·앞으로 갈 수순·FEN 시작점)이 실제로 바뀐 시각 — 복원 전(loaded 전)에 들어온 값은 바뀐 것으로 세지 않는다.
  useEffect(() => {
    const sig = JSON.stringify([analysisSans, analysisFuture, analysisFenRoot ? analysisFenRoot.raw || analysisFenRoot : null]);
    // 복원 전 값은 세지 않고, loaded가 처음 켜진 순간의 포지션(새로고침 복원분)을 기준점으로 삼는다 — 새로고침마다 시각이 지금으로 덮이지 않게.
    if (!loaded) { posSigRef.current = null; return; }
    if (posSigRef.current === null) { posSigRef.current = sig; return; }
    if (sig === posSigRef.current) return;
    posSigRef.current = sig;
    posChangedAtRef.current = Date.now();
  }, [analysisSans, analysisFuture, analysisFenRoot, loaded]);
  const loadAnalysisOffer = useCallback(() => {
    const pos = analysisOffer;   // FEN 시작점(fenRoot)도 수순과 함께 올린다(없으면 null) — setAnalysisSansStd 대신 같은 줄에서 함께 설정
    if (pos) { setAnalysisSans(pos.sans); setAnalysisFuture(pos.future || []); setAnalysisFenRoot(pos.fenRoot); setAnalysisExtra(pos.extra || {}); setAnalysisFocus(null); }
    setAnalysisOffer(null); saveRestoreOffer(null);
  }, [analysisOffer]);
  const dismissAnalysisOffer = useCallback(() => { setAnalysisOffer(null); saveRestoreOffer(null); }, []);
  const localSaveRef = useRef({ key: null, build: null, posKey: null, posBuild: null, timer: 0 });
  const flushLocalSave = useCallback(() => {
    const st = localSaveRef.current; clearTimeout(st.timer); st.timer = 0;
    // (v0.8.4, BUG-241) 작은 분석 포지션 키를 먼저 — 큰 JSON이 저장 한도에 걸려 실패해도 포지션은 저장된다
    if (st.posBuild) { const pb = st.posBuild; st.posBuild = null; try { store.set(st.posKey, pb()); } catch { } }
    if (st.build) { const b = st.build; st.build = null; try { store.set(st.key, b()); } catch { } }
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const st = localSaveRef.current, key = localKeyFor(uid);
    if (st.build && st.key !== key) flushLocalSave();
    st.posKey = analysisPosKey(uid); st.posBuild = () => serializeAnalysisPos({ sans: analysisSans, future: analysisFuture, fenRoot: analysisFenRoot, extra: analysisExtra, focus: analysisFocus, t: posChangedAtRef.current });
    if (winPageRef.current) st.posBuild = null;   // (v0.8.8) 전용 페이지 탭은 보드를 쓰지 않으므로, 다른 탭의 최신 포지션을 옛 값으로 덮지 않는다
    st.key = key; st.build = () => JSON.stringify({ ...(uid ? { acct: user, eco: { xp: totalXp, coins: ocCoins, owned: [...ownedSkins] } } : null), savedLegacies, playQuest, unlocked: [...unlocked], profile, puzzles, solved: [...solved], likedPuzzles: [...likedPuzzles], repostedPuzzles: [...repostedPuzzles], lineSolves, puzzleRating, puzzleMomentum, reviewUnlocked: [...reviewUnlocked], deleted: [...deletedPuzzles], archivedPuzzles, titles: [...earnedTitles], seenTitles: [...seenTitles], currentTitle, boardSkin, pieceSkin, dailyQuest, lessons: lessonState, botWins, recentOpenings, liveOn, analysisSans, analysisFenRoot, analysisExtra, tab, analysisFuture, analysisFocus, puzzleActive, treeFocus, dismissedAnnounceVersion, dailyPuzzleLastShownAt, dailyPuzzleHideDate, dailyPuzzleStreak, attendStreak, lineClearOn, puzzleClearOn, coachBubbleOn, mgDangerOn, moveFxMode });
    clearTimeout(st.timer); st.timer = setTimeout(flushLocalSave, LOCAL_SAVE_MS);
  }, [savedLegacies, playQuest, unlocked, profile, puzzles, solved, likedPuzzles, repostedPuzzles, lineSolves, puzzleRating, puzzleMomentum, reviewUnlocked, deletedPuzzles, archivedPuzzles, earnedTitles, seenTitles, currentTitle, boardSkin, pieceSkin, dailyQuest, lessonState, botWins, recentOpenings, liveOn, loaded, analysisSans, analysisFenRoot, analysisExtra, uid, tab, analysisFuture, analysisFocus, puzzleActive, treeFocus, dismissedAnnounceVersion, dailyPuzzleLastShownAt, dailyPuzzleHideDate, dailyPuzzleStreak, attendStreak, lineClearOn, puzzleClearOn, coachBubbleOn, mgDangerOn, moveFxMode, user, totalXp, ocCoins, ownedSkins]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flushLocalSave(); };
    window.addEventListener("pagehide", flushLocalSave); document.addEventListener("visibilitychange", onHide);
    return () => { window.removeEventListener("pagehide", flushLocalSave); document.removeEventListener("visibilitychange", onHide); flushLocalSave(); };
  }, [flushLocalSave]);
  useEffect(() => { if (loaded && uid) progressSave(uid, { savedLegacies, playQuest, unlocked: [...unlocked], puzzles, solved: [...solved], likedPuzzles: [...likedPuzzles], repostedPuzzles: [...repostedPuzzles], lineSolves, puzzleRating, puzzleMomentum, reviewUnlocked: [...reviewUnlocked], deleted: [...deletedPuzzles], archivedPuzzles, titles: [...earnedTitles], seenTitles: [...seenTitles], currentTitle, boardSkin, pieceSkin, dailyQuest, lessons: lessonState, botWins, recentOpenings, dismissedAnnounceVersion, dailyPuzzleLastShownAt, dailyPuzzleHideDate, dailyPuzzleStreak, attendStreak, lineClearOn, puzzleClearOn, coachBubbleOn, mgDangerOn, moveFxMode }); }, [savedLegacies, playQuest, unlocked, puzzles, solved, likedPuzzles, repostedPuzzles, lineSolves, puzzleRating, puzzleMomentum, reviewUnlocked, deletedPuzzles, archivedPuzzles, earnedTitles, seenTitles, currentTitle, boardSkin, pieceSkin, dailyQuest, lessonState, botWins, recentOpenings, uid, loaded, dismissedAnnounceVersion, dailyPuzzleLastShownAt, dailyPuzzleHideDate, dailyPuzzleStreak, attendStreak, lineClearOn, puzzleClearOn, coachBubbleOn, mgDangerOn, moveFxMode]);
  // (버그 수정) 개발자·공동 개발자 계정에 나이트 OC 코인 10000개를 1회 지급 — 기존에 이미 가입해
  // progress가 저장돼 있던 계정도 소급 적용된다. devBonusGranted 플래그로 1회만 지급하므로,
  // 이후 코인을 다 쓰더라도 로그인할 때마다 다시 채워주지는 않는다.
  useEffect(() => {
    if (!loaded || !netUid || (!isDev && !isCodev)) return;
    // (v0.7.0 BUG-113) 서버가 개발자/공동개발자 여부를 확인해 1회만 지급한다(이미 받았으면 그대로).
    economyDevBonus().then((e) => { if (e) applyEconomyRef.current(e); }).catch(() => { });
  }, [loaded, netUid, isDev, isCodev]);
  // (16차) 퍼즐 카드에 "친구 N명이 풀었습니다" 표기를 위해, 로그인 시 내 친구 목록과 각 퍼즐의 해결자 uid를 한 번에 조회.
  useEffect(() => {
    if (!loaded) return;
    // (버그 수정) 로그아웃(uid===null)하거나 퍼즐이 없어져 그냥 리턴만 하면, 직전 계정에서 채워
    // 둔 friendUids/puzzleSolvers/solverNames가 그대로 남아 게스트 화면에도 그 계정 친구들의
    // "N명이 풀었습니다" 배지가 계속 보였다 — 이 조건에서는 명시적으로 비운다.
    if (!netUid || !puzzles.length) { setFriendUids([]); setPuzzleSolvers({}); setSolverNames({}); return; }
    let cancelled = false;
    (async () => {
      const edges = await friendEdges();
      const fuids = edges.filter((e) => e.status === "accepted" && (e.from_uid === uid || e.to_uid === uid)).map((e) => (e.from_uid === uid ? e.to_uid : e.from_uid));
      if (cancelled) return;
      setFriendUids(fuids);
      const nos = [...new Set(puzzles.map((p) => puzzleNo(p.id)))];
      const solvers = await puzzleSolversBatch(nos);
      if (cancelled) return;
      setPuzzleSolvers(solvers);
      const friendSolverUids = new Set();
      Object.values(solvers).forEach((list) => list.forEach((u) => { if (fuids.includes(u)) friendSolverUids.add(u); }));
      if (friendSolverUids.size) { const pm = await usersProfiles([...friendSolverUids]); if (!cancelled) setSolverNames((prev) => ({ ...prev, ...Object.fromEntries(Object.entries(pm).map(([k, v]) => [k, v.username])) })); }
    })();
    return () => { cancelled = true; };
  }, [loaded, netUid, puzzles.length]);
  // (기능4) 해결 횟수로부터 새 칭호 획득 → 영구 저장 + 획득 알림(장착 버튼)
  const titleCounts = useMemo(() => familyCounts(puzzles, solved), [puzzles, solved]);
  // (19차 기능6) chess.com 전체 기간 게임에서 오프닝별 플레이 횟수 — 칭호 조건의 두 번째 축.
  const ccTitleCounts = useMemo(() => ccFamilyCounts(chesscom.games), [chesscom.games]);
  // (v0.6.8) 칭호 지표 — chess.com 집계는 대국 목록이 바뀔 때만 다시 센다. 정의·판정은 src/lib/titles.js.
  const ccTitleAgg = useMemo(() => ccTitleStats(chesscom.games), [chesscom.games]);
  const titleMetrics = useMemo(() => computeTitleMetrics({
    botWins,
    solved: solved.size, puzzleRating, tierIndex: tierFromXp(totalXp).tierIndex, dailyBest: Math.max(dailyPuzzleStreak.best || 0, dailyPuzzleStreak.count || 0),
    unlocked: unlocked.size, community: likedPuzzles.size + repostedPuzzles.size, friends: friendUids.length, coins: ocCoins,
    cc: ccTitleAgg, openingSolved: titleCounts, openingCc: ccTitleCounts,
  }), [botWins, solved, puzzleRating, totalXp, dailyPuzzleStreak, unlocked, likedPuzzles, repostedPuzzles, friendUids, ocCoins, ccTitleAgg, titleCounts, ccTitleCounts]);
  // (v0.8.5, 사용자 요청) 업적 달성 보상 — 새로 달성한 칭호마다 서버(economy_claim_titles)가 1회 코인을 지급한다(금액은 서버가 정함, lib/titles.js TITLE_COINS는 표시용).
  //  (BUG-255) 서버는 하루 보상 한도(TITLE_DAILY_CAP)와 이전 단계 수령을 확인한다. 그래서 받을 칭호를 기기에 "청구 대기"로 남겨 두고(계정별),
  //  서버가 done으로 돌려준 것만 지운다 — 한도에 걸린 칭호는 다음 접속(다음 날)에 다시 청구된다. 같은 계열의 아래 단계도 함께 보낸다(예전에 달성한 단계가 아직 미수령이면 먼저 받아야 다음 단계를 받는다).
  //  받은 코인은 합쳐 토스트 하나로 보여 준다. 로그인하지 않으면 보상이 없다.
  useEffect(() => { setUgcSelf(uid); }, [uid]);   // (v0.8.5, 사용자 요청) 내가 쓴 글(소개·수 설명)은 자동 번역하지 않도록 지금 계정을 알려 준다
  const titleClaimBusy = useRef(false), titleClaimAgain = useRef(false), earnedTitlesRef = useRef(earnedTitles), titleUidRef = useRef(uid);
  earnedTitlesRef.current = earnedTitles; titleUidRef.current = uid;   // 달성 effect가 예전 렌더의 함수를 불러도 지금 계정으로 청구하게 ref로 읽는다
  const claimTitleCoins = useCallback(async (ids) => {
    const uid = titleUidRef.current;
    if (!uid) return;
    const key = "oc_title_claims:" + uid;
    let pending = [];
    try { pending = JSON.parse(localStorage.getItem(key) || "[]"); } catch { }
    if (!Array.isArray(pending)) pending = [];
    const add = new Set(pending.filter(validTitleId));
    for (const id of ids || []) {
      const d = titleDef(id); if (!d) continue;
      for (let k = 1; k <= d.tier; k++) { const lower = d.series.key + ":" + k; if (k === d.tier || earnedTitlesRef.current.has(lower)) add.add(lower); }
    }
    const list = [...add].slice(0, 300);
    try { localStorage.setItem(key, JSON.stringify(list)); } catch { }
    if (!list.length) return;
    if (titleClaimBusy.current) { titleClaimAgain.current = true; return; }   // 청구 중에 새로 달성하면 끝난 뒤 한 번 더
    titleClaimBusy.current = true;
    try {
      const e = await economyClaimTitles(list);
      if (e && !e.error) {
        applyEconomyRef.current(e);
        const done = new Set(Array.isArray(e.done) ? e.done : []);
        try { const cur = JSON.parse(localStorage.getItem(key) || "[]"); localStorage.setItem(key, JSON.stringify((Array.isArray(cur) ? cur : []).filter((id) => !done.has(id)))); } catch { }
        const sum = Number(e.gainCoins) || 0;
        if (sum > 0) {
          setToast({ type: "coins", amount: sum });
          setTimeout(() => setToast((t) => (t && t.type === "coins" ? null : t)), 1800);
        }
      }
    } catch { } finally {
      titleClaimBusy.current = false;
      if (titleClaimAgain.current) { titleClaimAgain.current = false; setTimeout(() => claimTitleCoinsRef.current([]), 0); }
    }
  }, []);
  const claimTitleCoinsRef = useRef(claimTitleCoins); claimTitleCoinsRef.current = claimTitleCoins;
  // 접속할 때 남아 있는 청구 대기(전날 한도에 걸린 칭호)를 다시 청구한다.
  useEffect(() => { if (loaded && netUid) claimTitleCoins([]); }, [loaded, netUid]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loaded) return;
    const newly = [...achievableTitles(titleMetrics)].filter((id) => !earnedTitles.has(id));
    if (!newly.length) return;
    setEarnedTitles((prev) => { const n = new Set(prev); newly.forEach((id) => n.add(id)); return n; });
    setNewTitles((n) => n + newly.length); // (버그) 새 칭호 획득 → 도감 탭 빨간 배지
    // 한꺼번에 여럿 얻으면 가장 높은 단계(같으면 희귀 계열) 하나만 알림으로 남긴다(획득 팝업은 v0.6.8에서 없앴다 — 도감 업적 화면에서 처음 볼 때 달성 연출이 나온다).
    const rank = (id) => { const d = titleDef(id); return d ? d.tier * 2 + (d.rare ? 1 : 0) : 0; };
    const top = newly.slice().sort((a, b) => rank(b) - rank(a))[0];
    if (uid) notifyCreate(uid, "title_earned", { titleId: top }); // (17차) 알림 기록에도 남긴다(팝업은 닫으면 사라지므로)
    if (uid) claimTitleCoins(newly);   // (v0.8.5, 사용자 요청) 업적마다 코인 보상
  }, [titleMetrics, loaded]);
  const equipTitle = useCallback((id) => { setCurrentTitle(id); }, []);
  const markTitleSeen = useCallback((id) => { setSeenTitles((prev) => (prev.has(id) ? prev : new Set(prev).add(id))); }, []);
  // (v0.6.9) 스킨은 세트 단위 — 뽑기로 얻고 도감에서 세트로 장착한다(개별 구매·장착 없음).
  // (v0.6.9) 스킨 뽑기 — 코인 계산·확률·중복 환급은 lib/gacha.js(순수 함수, check-gacha가 검사)가 하고, 여기서는 그 결과를 코인·보유 목록에 반영한다.
  // (v0.7.0 BUG-113) 난수·가격·환급·보유 반영은 서버(gacha_pull)가 한다 — 서버가 돌려준 결과를 그대로 보여 주고 원장을 반영한다(비동기).
  const pullGacha = useCallback(async (count) => {
    try {
      const r = await economyGacha(count);
      if (!r || !r.ok) return { ok: false, reason: "server" };
      applyEconomyRef.current(r);
      return { ok: true, cost: r.cost, refund: r.refund, results: r.results, boardUnlocked: r.boardUnlocked, coins: r.coins, owned: new Set(r.owned) };
    } catch (e) { return { ok: false, reason: /insufficient/.test(String(e && e.serverMessage)) ? "coins" : "server" }; }
  }, []);
  // 세트 장착 — 기물은 가진 것만 그 세트 모양이 되고(나머지는 기본), 보드는 기물 6종을 모두 모아 해금한 세트일 때만 따라온다.
  const equipSkinSet = useCallback((setId) => { setPieceSkin(setId); setBoardSkin(ownsBoard(ownedSkins, setId) ? setId : "classic"); }, [ownedSkins]);
  // 없어진 스킨(예: 삭제된 푸른 바다)이 저장돼 있으면 기본으로 취급한다.
  const boardSkinOk = BOARD_SKINS[boardSkin] && ownsBoard(ownedSkins, boardSkin) ? boardSkin : "classic", pieceSkinOk = PIECE_SKINS[pieceSkin] ? pieceSkin : "classic";
  const pieceTypesOk = useMemo(() => ownedPieceTypes(ownedSkins, pieceSkinOk).join(""), [ownedSkins, pieceSkinOk]);   // 장착한 세트에서 가진 기물 종류(없는 종류는 기본 모양)
  const skinValue = useMemo(() => ({ boardSkin: boardSkinOk, pieceSkin: pieceSkinOk, pieceTypes: pieceTypesOk }), [boardSkinOk, pieceSkinOk, pieceTypesOk]);

  // (버그 수정) 초기 세션 복구(위 useEffect)와 달리 로그인 시 호출되는 이 콜백은 pr.ownedSkins·
  // pr.boardSkin·pr.pieceSkin을 복원하지 않았다 — 스킨을 구매(서버엔 정상 저장됨)한 뒤 로그아웃했다가
  // 다시 로그인하면 보유 스킨·장착 상태가 기본값으로 되돌아가 마치 구매 내역이 저장 안 된 것처럼 보였다.
  // (버그 수정) "값이 있을 때만 덮어쓰기"(if (pr.X) setX(...))로 해뒀던 것 — 이 계정에 아직 그 필드가
  // 없으면(신규 계정, 혹은 게스트로 퍼즐을 풀어보다 막 로그인한 경우 등) 조건을 그냥 건너뛰어, 직전
  // 계정(또는 로그인 전 게스트 상태)의 메모리 값이 그대로 남아 마치 새로 로그인한 계정의 데이터인
  // 것처럼 보였다("계정을 바꿔도 퍼즐 데이터가 남아있다" 버그의 원인). dismissedAnnounceVersion·
  // 스킨 필드에는 이미 적용돼 있던 "없으면 기본값" 패턴을 나머지 모든 계정 데이터 필드에도 동일하게
  // 적용해, 로그인할 때마다 항상 이 계정의 실제 값(없으면 로그아웃과 동일한 기본값)으로 확정한다.
  // (v0.6.3, 앱) 딥링크 — 시스템 브라우저 로그인 복귀(kr.openchess.app://auth/callback?code=…)와 앱 링크(https://openchess.kr/…)로 앱이 열릴 때.
  // 웹에서는 listenDeepLinks가 아무 일도 하지 않는다. 로그인 복귀는 기존 OAuth 해시 경로(authFromHash)와 같은 처리를 거친다.
  const deepLinkRef = useRef(null);
  useEffect(() => listenDeepLinks((url) => { if (deepLinkRef.current) deepLinkRef.current(url); }), []);
  // (v0.6.4) 앱에서 외부 링크(남의 사이트·mailto)가 웹뷰를 덮어쓰지 않고 시스템 브라우저·메일 앱으로 열리게 한다. 웹에서는 아무 일도 안 한다.
  useEffect(() => installNativeLinkGuard(), []);
  // (v0.6.4) 안드로이드 뒤로가기 버튼. 화면 스택(pushScreen·popstate)이 웹뷰 히스토리 위에 쌓여 있으므로 되감을 수 있으면 history.back()이 곧 "한 단계 닫기"다.
  // 더 되감을 곳이 없으면: 홈(분석) 탭이 아닐 때는 홈으로, 홈에서는 "한 번 더 누르면 종료" 안내 후 2초 안에 다시 누르면 종료한다.
  const backRef = useRef({ tab: "analysis", armedAt: 0 });
  backRef.current.tab = tab;
  useEffect(() => listenBackButton(({ canGoBack }) => {
    const r = backRef.current;
    const a = decideBackAction({ canGoBack, tab: r.tab, homeTab: "analysis", now: Date.now(), armedAt: r.armedAt });
    if (a === "back") { window.history.back(); return; }
    // 홈으로: 더 되감을 히스토리가 없으니 새 항목을 쌓지 않고(쌓으면 다음 뒤로가기가 방금 떠난 탭으로 되돌아가 맴돈다) 현재 항목의 주소만 홈 탭 경로로 바꾼다.
    if (a === "home") { r.armedAt = 0; if (r.goHome) r.goHome(); return; }
    if (a === "exit") { exitApp(); return; }
    r.armedAt = Date.now();
    setToast({ type: "exitHint" });
    setTimeout(() => setToast((x) => (x && x.type === "exitHint" ? null : x)), 2000);
  }), []);
  // 계정의 진행 정보로 화면 상태를 통째로 바꾼다 — 로그인(onAuth)과 다른 탭에서 온 진행(tabSync)이 함께 쓴다.
  const applyAccountProgress = useCallback((pr) => {
    setUnlocked(new Set(pr.unlocked || [])); setPuzzles(supportedPuzzleList(pr.puzzles)); setSolved(new Set(pr.solved || [])); setLikedPuzzles(new Set(pr.likedPuzzles || [])); setRepostedPuzzles(new Set(pr.repostedPuzzles || [])); setLineSolves(pr.lineSolves || {}); setPuzzleRating(pr.puzzleRating != null ? pr.puzzleRating : 800); setPuzzleMomentum(pr.puzzleMomentum != null ? pr.puzzleMomentum : 0.5); setReviewUnlocked(new Set(pr.reviewUnlocked || [])); setDeletedPuzzles(new Set(pr.deleted || [])); setArchivedPuzzles(supportedPuzzleMap(pr.archivedPuzzles)); setEarnedTitles(sanitizeTitleSet(pr.titles)); setSeenTitles(pr.seenTitles ? sanitizeTitleSet(pr.seenTitles) : sanitizeTitleSet(pr.titles)); setCurrentTitle(validTitleId(pr.currentTitle) ? pr.currentTitle : null); setBoardSkin(pr.boardSkin || "classic"); setPieceSkin(pr.pieceSkin || "classic"); setDailyQuest(pr.dailyQuest || null); setLessonState(normalizeLessonState(pr.lessons)); setBotWins(normalizeBotWins(pr.botWins)); setRecentOpenings(Array.isArray(pr.recentOpenings) ? pr.recentOpenings : []);
    // (버그 수정) 다른 필드들과 달리 이 값은 "값이 있으면만 덮어쓰기"로 두면 안 된다 — 계정이
    // 한 번도 공지를 닫은 적이 없으면 pr.dismissedAnnounceVersion이 undefined인데, 그때 이
    // if를 건너뛰면 로그인 직전(게스트 상태)의 로컬 값이 그대로 남아 "이 계정도 이미 닫았다"고
    // 잘못 판단해 공지 모달이 안 뜬다 — 계정의 실제 값(없으면 null)으로 항상 동기화한다.
    setDismissedAnnounceVersion(pr.dismissedAnnounceVersion || null);
    setDailyPuzzleLastShownAt(pr.dailyPuzzleLastShownAt || 0); setDailyPuzzleHideDate(pr.dailyPuzzleHideDate || null); setDailyPuzzleStreak(normalizeDailyStreak(pr.dailyPuzzleStreak)); setAttendStreak(normalizeAttend(pr.attendStreak));
    // (v0.8.8, BUG-276) 저장한 게시물·플레이 퀘스트·표시 설정이 여기서 빠져 있어, 로그인 창으로 로그인하면 게스트(또는 직전 계정) 값이 이 계정에 저장돼 원래 값을 지웠다.
    //  진행 저장(progressSave)에 싣는 필드는 모두 여기서 채워야 한다 — scripts/check-session-sync.mjs가 대조한다.
    setSavedLegacies(normalizeSaved(pr.savedLegacies)); setPlayQuest(normalizePlayQuest(pr.playQuest));
    setLineClearOn(pr.lineClearOn !== false); setPuzzleClearOn(pr.puzzleClearOn !== false); setCoachBubbleOn(pr.coachBubbleOn === true); setMgDangerOn(pr.mgDangerOn === true); setMoveFxMode(moveFxModeFromSaved(pr) || DEFAULT_MOVE_FX_MODE);
  }, []);
  // (v0.9.8, 사용자 요청) 처음 온 사람이 첫 화면 주소(/)로 들어왔을 때만 한 번 보이는 시작 화면. 공유 링크나 탭 주소로 온 사람은 보려던 화면을 그대로 본다.
  useEffect(() => { const on = () => setStartOpen("again"); window.addEventListener(START_EVENT, on); return () => window.removeEventListener(START_EVENT, on); }, []);
  const guestRef = useRef(null); guestRef.current = uid ? null : { solved, lineSolves, lessons: lessonState };   // 가입 전 기록(로그인하면 비운다)
  const [carryNotice, setCarryNotice] = useState(null);
  useEffect(() => { if (!carryNotice) return undefined; const id = setTimeout(() => setCarryNotice(null), 6000); return () => clearTimeout(id); }, [carryNotice]);
  const onAuth = useCallback((acc) => { if (!acc) return; markOffline(false); setUser(acc.username); setUid(acc.uid);
    // (v0.9.8, 사용자 결정) 막 가입한 계정이면 가입 전에 이 기기에서 푼 퍼즐과 끝낸 레슨을 옮긴다. 쓰던 계정에는 섞지 않고, 경험치와 코인은 옮기지 않는다(lib/guestCarry.js)
    const carried = carryGuest(guestRef.current, acc.progress), pr = carried ? carried.progress : acc.progress || {};
    if (carried && (carried.puzzles || carried.lessons)) setCarryNotice({ puzzles: carried.puzzles, lessons: carried.lessons });
    economyGet().then((e) => e && applyEconomyRef.current(e)).catch(() => { });   // (v0.7.0 BUG-113) 서버 원장 값으로 시작(로그인 전 게스트가 쌓은 값은 이어받지 않는다)
    prevTierIndexRef.current = null; applyAccountProgress(pr);
    // (버그 수정) 이전엔 각 필드를 "없으면 직전 상태(p) 값 유지"로 병합했다 — 새 계정에 닉네임/사진이
    // 아직 없으면 직전 계정(또는 게스트) 것이 화면에 그대로 남아 보이는, 훨씬 눈에 띄는 형태의 같은
    // 버그였다. 병합 대신 이 계정의 실제 값(없으면 빈 값)으로 완전히 교체한다.
    setProfile(profileFromPub(acc.pub || {})); setAuthOpen(false); }, []);
  // (UX7) 로그아웃 시 메모리에 남아있던 이전 계정 데이터를 완전히 비운다 — 그대로 두면 로그아웃 화면에서도
  // 잠깐 보이거나, 다음 로그인이 서버에서 못 채운 필드에 이전 계정 값이 남는 사고로 이어질 수 있음.
  const resetAccountState = useCallback(() => {
    setAccountCenterOpen(false); setProfileWinOpen(false); setFriendsOpen(false); setChatsOpen(false);
    setSavedLegacies([]); setPlayQuest(normalizePlayQuest(null)); setMgDangerOn(false); setMoveFxMode(DEFAULT_MOVE_FX_MODE); setPuzzleRating(800); setPuzzleMomentum(0.5);   // (v0.8.8, BUG-276) 로그아웃한 계정의 값이 게스트·다음 계정으로 넘어가지 않게
    markOffline(false); setUser(null); setUid(null); setDeletionAt(null); setConsentNeeded(false); setDevOn(false); setConfirmLogout(false);
    setUnlocked(new Set()); setPuzzles([]); setSolved(new Set()); setLikedPuzzles(new Set()); setRepostedPuzzles(new Set()); setLineSolves({}); prevTierIndexRef.current = null; setTotalXp(0); setOcCoins(0); setReviewUnlocked(new Set()); setDeletedPuzzles(new Set()); setArchivedPuzzles({});
    setEarnedTitles(new Set()); setSeenTitles(new Set()); setCurrentTitle(null); setOwnedSkins(new Set()); setBoardSkin("classic"); setPieceSkin("classic"); setProfile({ nickname: "", chesscom: "", displayId: "", photo: "", firstMoves: null, legacies: null }); setDevBonusGranted(false); setLineClearOn(true); setPuzzleClearOn(true); setCoachBubbleOn(false);
    setAnalysisSansStd([]); setAnalysisExtra({}); setTreeFocus([]); setDailyQuest(null); setLessonState(normalizeLessonState(null)); setBotWins({}); setRecentOpenings([]);
    // (버그 수정) 이 두 값은 여기서 안 비워지고 있었다 — dismissedAnnounceVersion을 그대로 두면
    // 로그아웃 후 게스트 로컬 저장소에 방금 로그아웃한 계정의 "다시 보지 않기" 값이 그대로 저장돼
    // 게스트가 실제로는 안 닫은 공지를 이미 닫은 것처럼 취급했고, friendUids/puzzleSolvers/
    // solverNames를 그대로 두면(그걸 채우는 effect가 uid===null일 때 그냥 아무것도 안 하고
    // 리턴만 해 초기화가 안 됨) 게스트 화면의 퍼즐 카드에 방금 로그아웃한 계정 친구들의 "N명이
    // 풀었습니다" 배지가 그대로 남아 보였다.
    setDismissedAnnounceVersion(null); setFriendUids([]); setPuzzleSolvers({}); setSolverNames({}); setShareReferral(null);
    setDailyPuzzleLastShownAt(0); setDailyPuzzleHideDate(null);
    // (v0.8.4 BUG-239) 연속 기록도 비운다: 그대로 두면 로그아웃한 계정의 일수가 헤더에 남고 게스트 로컬 저장에도 써졌다.
    setDailyPuzzleStreak({ ...DAILY_STREAK_EMPTY }); setAttendStreak(ATTEND_EMPTY);
  }, []);
  const logout = useCallback(() => { authLogout(); resetAccountState(); }, [resetAccountState]);
  // (v0.8.8, 사용자 요청) 같은 브라우저의 다른 탭과 로그인 상태를 맞춘다(lib/sessionSync.js): 다른 탭에서 로그아웃하면 이 탭도 로그아웃, 로그인하면 이 탭도 같은 계정으로.
  //  접속할 때 서버 오류로 로그인을 되살리지 못한 탭도 여기서 다시 시도한다.
  const sessionRef = useRef({});
  sessionRef.current = { ready: loaded && !needUser && !recovery, uid };
  const sessionBusyRef = useRef(false);
  const checkSession = useCallback(async () => {
    if (sessionBusyRef.current || !sessionRef.current.ready) return;
    sessionBusyRef.current = true;
    try {
      for (let i = 0, myUid = sessionRef.current.uid; i < 4; i++) {
        const act = decideSession({ token: loadRefresh(), storedUid: loadSessUid(), myUid, offline: offlineAcctRef.current });
        if (act === "none") break;
        if (act === "logout") { dropLocalToken(); resetAccountState(); myUid = null; continue; }
        const late = lateRestoreRef.current; lateRestoreRef.current = null;   // 접속할 때 보낸 요청이 아직 답을 기다리는 중이면 그것을 이어받는다
        const acc = await (late || authRestore());
        if (!acc || !sessionRef.current.ready) { if (!acc) continue; break; }
        if (loadSessUid() && loadSessUid() !== acc.uid) continue;   // 읽는 사이 계정이 또 바뀜
        if (!loadRefresh()) continue;                                // 읽는 사이 로그아웃함
        if (!acc.username) { setNeedUser(acc); break; }
        if (myUid && myUid !== acc.uid) resetAccountState();
        onAuth(acc);
        break;
      }
    } catch { /* 서버·네트워크 문제 — 다음 확인에서 다시 */ } finally { sessionBusyRef.current = false; }
  }, [onAuth, resetAccountState]);
  useEffect(() => watchSession(checkSession), [checkSession]);
  useEffect(() => { if (loaded) checkSession(); }, [loaded, checkSession]);
  // (v0.8.8, BUG-277) 같은 계정의 다른 탭이 저장한 진행·프로필을 받아 이 탭에도 반영한다(lib/tabSync.js) — 오래 열어 둔 탭이 옛 값으로 덮어쓰지 않게.
  const tabMsgRef = useRef({});   // 이 탭이 아직 불러오는 중일 때 온 값은 다 불러온 뒤 반영
  const applyTabMsg = useCallback((d) => {
    rememberSynced(d.kind, d.uid, d.value);
    if (d.kind === "progress") { prevTierIndexRef.current = null; applyAccountProgress(d.value); } else setProfile(d.value);   // 승급 연출은 실제로 오른 탭에서만
  }, [applyAccountProgress]);
  useEffect(() => onTabMessage((d) => {
    if (!sessionRef.current.ready || !sessionRef.current.uid) { tabMsgRef.current[d.kind] = d; return; }
    if (d.uid === sessionRef.current.uid) applyTabMsg(d);
  }), [applyTabMsg]);
  useEffect(() => {
    if (!loaded || !uid) return;
    const q = tabMsgRef.current; tabMsgRef.current = {};
    for (const d of Object.values(q)) if (d.uid === uid) applyTabMsg(d);
  }, [loaded, uid, applyTabMsg]);
  const profileOwnerRef = useRef(null);
  useEffect(() => {
    if (!loaded || !uid) { profileOwnerRef.current = null; return; }
    if (profileOwnerRef.current !== uid) { profileOwnerRef.current = uid; rememberSynced("profile", uid, profile); return; }   // 막 불러온 값은 기준점으로만
    shareIfChanged("profile", uid, profile);
  }, [profile, loaded, uid]);
  // (v0.7.2) 로그인하면 탈퇴 유예 중인 계정인지 서버에 묻고, 그렇다면 앱을 막고 탈퇴 취소·로그아웃만 고르게 한다.
  useEffect(() => {
    setSuspension(null); setSupporter(cachedSupporter(uid));
    if (!netUid) { setDeletionAt(null); setConsentNeeded(false); return; }
    let cancelled = false;
    needsConsent().then((need) => { if (!cancelled) setConsentNeeded(need); });   // (v0.9.2) 약관 동의 기록이 없거나 예전 것이면 동의 창
    (async () => {
      try { const at = await sbRpc("my_account_deletion", {}); if (!cancelled) setDeletionAt(typeof at === "string" && at ? at : null); } catch { /* 조회 실패 시 막지 않음 */ }
    })();
    sbRpc("my_supporter", {}).then((until) => { if (cancelled) return; setSupporter(!!until); cacheSupporter(uid, until || null); }, () => { /* 저장해 둔 기한을 그대로 쓴다 */ });
    sbRpc("my_suspension", {}).then((s) => { if (!cancelled) setSuspension(s || null); }, () => { /* 안내만 못 띄운다. 제한은 서버가 건다 */ });
    return () => { cancelled = true; };
  }, [uid, netUid]);
  deepLinkRef.current = async (url) => {
    const link = parseDeepLink(url);
    if (!link) return;
    if (link.kind === "route") { if (link.path && link.path !== window.location.pathname + window.location.search) window.location.assign(link.path); return; }
    closeExternalBrowser();
    const r = parseAuthFragment(link.hash) || parseAuthFragment(link.query);
    if (!r) return;
    if (r.kind === "error") { setAuthNotice(t("로그인 실패. 이미 다른 방식으로 가입된 이메일일 수 있음")); return; }
    if (r.kind === "recovery") { setRecovery(r.session); return; }
    // (v0.9.0) 앱 로그인은 일회용 코드로만 받는다. 토큰이 실린 주소나 내가 시작하지 않은 로그인(확인 값 없음)은 무시한다 —
    // 받아 주면 남이 만든 링크를 눌렀을 때 그 사람 계정으로 로그인될 수 있다.
    if (r.kind !== "code") return;
    const verifier = takePkceVerifier(); if (!verifier) return;
    const session = await sessionFromCode(r.code, verifier);
    if (!session) { setAuthNotice(t("로그인 실패. 잠시 후 다시 시도")); return; }
    try { const oa = await authFromHash(session); if (oa) { if (oa.username) onAuth(oa); else setNeedUser(oa); window.dispatchEvent(new Event("oc:identities")); } } catch { }
  };
  // (v0.4.3 변경, 사용자 요청) "같은 기기(로컬 환경)에서는 로그인이 자동으로 풀리지 않게 해달라" —
  // 30분 유휴 자동 로그아웃(UX7)을 없앤다. 대신, 액세스 토큰(보통 발급 후 1시간 뒤 만료)이 오래
  // 열어 둔 탭에서 조용히 만료돼 API 호출이 하나둘 실패하기 시작하는(겉으로는 "이유 없이 뭔가 안
  // 되는" 것처럼 보이는, 사실상의 숨은 로그아웃) 일이 없도록, 만료 전에 refresh_token으로 미리
  // 갱신하는 타이머로 대체한다 — 유휴 여부와 무관하게 탭이 열려 있는 한 계속 로그인 상태를 유지한다.
  useEffect(() => {
    if (!user) return;
    const REFRESH_INTERVAL_MS = 50 * 60 * 1000; // 50분마다(액세스 토큰 만료 전에 여유를 두고 갱신)
    const id = setInterval(() => { refreshAccessToken(uid).catch(() => { }); }, REFRESH_INTERVAL_MS);
    // (v0.9.4, BUG-356) 폰은 화면이 꺼진 동안 위 타이머가 멈춘다. 돌아왔을 때 만료됐거나 곧 만료되면 먼저 갱신하고, 밀린 저장을 보내고 다른 기기의 변경을 받는다.
    const back = async () => {
      if (document.visibilityState === "hidden") { accountSync.left(); return; }
      const left = sbTokenLeftMs();
      if (left != null && left < 5 * 60 * 1000) await refreshAccessToken(uid).catch(() => { });
      accountSync.resume();
    };
    document.addEventListener("visibilitychange", back); window.addEventListener("online", back);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", back); window.removeEventListener("online", back); };
  }, [user, uid]);
  // 서버의 다른 기기 변경과 합쳐진 값을 화면에 반영한다
  useEffect(() => accountSync.onMerged((d) => {
    if (!sessionRef.current.ready || d.uid !== sessionRef.current.uid) return;
    if (d.kind === "progress") { prevTierIndexRef.current = null; applyAccountProgress(d.value); } else setProfile(profileFromPub(d.value));
  }), [applyAccountProgress]);
  const unlockOpening = useCallback((keyStr) => { let isNew = false; setUnlocked((p) => { if (p.has(keyStr)) return p; isNew = true; const n = new Set(p); const parts = keyStr.split(" ").filter(Boolean); for (let i = 1; i <= parts.length; i++) n.add(parts.slice(0, i).join(" ")); return n; }); if (isNew) setNewUnlocks((n) => n + 1); return isNew; }, []);
  // (v0.5.6, 사용자 요청) 도감 잠금 해제 토스트(onLearned)는 없앴다 — 같은 자리에 chess.com 대국 요약 알림(ChesscomGameToast)이 뜬다.
  const onSavePuzzle = useCallback((pzIn) => {
    if (deletedPuzzles.has(pzIn.id) && !solved.has(pzIn.id)) return;
    if (!isSupportedPuzzle(pzIn)) return;   // (v0.8.3) 없앤 테마(우위 점하기·실수 응징하기)만 붙은 퍼즐은 받지 않는다
    // (v0.4.1 기능, item 5) 모든 퍼즐이 시작 포지션을 FEN으로도 갖도록 — 대국 기반(setupSans 있음)
    // 퍼즐은 PGN(setupSans)에서 자동으로 FEN을 계산해 채워 넣는다(PGN→FEN 자동). FEN 기반으로
    // 직접 생성된 퍼즐(setupSans 없음)은 생성 시점에 이미 pz.fen이 채워져 있으므로 그대로 둔다.
    const pz = (pzIn.fen || !pzIn.setupSans || !pzIn.setupSans.length) ? pzIn : { ...pzIn, fen: sansToFen(pzIn.setupSans) };
    if (!isPuzzleSequenceValid(pz)) { console.warn("퍼즐 저장 거부 (불법 수순):", pz.id); return; }
    setPuzzles((prev) => {
      const i = prev.findIndex((x) => x.id === pz.id);
      if (i >= 0) {
        // (20차 기능1) 구버전(선형 라인) 퍼즐이 분기 트리 형식으로 재생성되면 교체(업그레이드)
        // (v0.1.0) 이미 있는 퍼즐에 테마 태그만 새로 얹은 경우(예: 실수 응징 퍼즐과 같은 포지션이던
        // 기물 희생하기 퍼즐이 뒤늦게 병합됨)도 같은 방식으로 교체해 반영한다.
        const themesChanged = themesOf(pz).join(",") !== themesOf(prev[i]).join(",");
        if ((pz.tree && !prev[i].tree) || themesChanged) { puzzleShare(pz); const next = prev.slice(); next[i] = pz; return next; }
        return prev;
      }
      puzzleShare(pz);
      // (버그 수정, 사용자 제보) creatorUsernames(번호별 생성자 아이디, 퍼즐 탭 "내가 만든 퍼즐" 필터가
      // 쓰는 맵)는 앱이 처음 뜰 때 딱 한 번만 서버에서 불러와 두고 이 세션 안에서는 다시 불러오지
      // 않는다 — 그래서 방금 막 만든 퍼즐은 puzzle_claim_creator가 서버에 생성자를 기록해도, 이
      // 세션의 로컬 맵에는 반영이 안 돼 "내가 만든 퍼즐" 필터가 못 찾았다. puzzleShare가 이 세션에서
      // 처음 이 퍼즐을 서버로 올리는 것이므로(=대개 이 사용자가 곧 그 생성자), 서버 응답을 기다리지
      // 않고 낙관적으로 바로 반영한다.
      if (user) setCreatorUsernames((m) => (m[puzzleNo(pz.id)] ? m : { ...m, [puzzleNo(pz.id)]: user }));
      return [...prev, pz];
    });
  }, [deletedPuzzles, solved, user]);
  // (버그 수정) 퍼즐 생성 요청의 단일 창구 — id별로 딱 한 번만 시작하고(다른 컴포넌트가 같은 퍼즐을
  // 다시 요청해도 무시), 요청한 컴포넌트가 이후 언마운트되어도(탭 전환) 이 App은 항상 떠 있으므로
  // run()이 끝까지 실행되어 결과가 저장된다. run은 (onProgress) => Promise<퍼즐객체|null>.
  // (v0.1.4 기능) 진행률(p)뿐 아니라 지금까지 탐색된 수순(path)도 함께 저장해, 집중 분석 화면이
  // 퍼즐이 만들어지는 과정을 미니 보드로 실시간 시각화할 수 있게 한다.
  const requestPuzzleGen = useCallback((id, run) => {
    if (puzzleGenInFlightRef.current.has(id)) return;
    puzzleGenInFlightRef.current.add(id);
    setPuzzleGenProgress((prev) => ({ ...prev, [id]: { p: 0, path: null } }));
    const finish = () => {
      puzzleGenInFlightRef.current.delete(id);
      setPuzzleGenProgress((prev) => { if (!(id in prev)) return prev; const n = { ...prev }; delete n[id]; return n; });
    };
    // (v0.3.1 성능) 이 id(포지션+수)로 만들어지는 퍼즐 트리는 완전히 결정적이라, 이미 다른 유저가(또는
    // 내가 예전 세션에) 같은 위치의 퍼즐을 먼저 만들어 서버(puzzles 테이블, onSavePuzzle→puzzleShare가
    // 이미 모든 생성 퍼즐을 그리로 올려 두고 있었다)에 공유해 뒀다면, 로컬 엔진으로 처음부터 다시
    // genPuzzleTree를 돌릴 필요가 없다 — run()을 부르기 전에 먼저 서버에 이미 있는지 확인하고, 있으면
    // 그 결과를 그대로 쓴다(일일 퍼즐 캐러셀에 적용한 것과 같은 크라우드소싱 캐시 재사용).
    puzzleFetch(puzzleNo(id)).catch(() => null).then((cached) => {
      if (cached && cached.tree) { onSavePuzzle(cached); finish(); return; }
      run((p, path) => setPuzzleGenProgress((prev) => (id in prev ? { ...prev, [id]: { p, path: path || prev[id].path } } : prev)))
        .then((pz) => { if (pz) onSavePuzzle(pz); })
        .catch((e) => console.warn("퍼즐 생성 실패:", id, e))
        .finally(finish);
    });
  }, [onSavePuzzle]);
  // (버그 수정) 서버(puzzles 테이블)에서 실제로 지워지는 걸 먼저 확인한 뒤에야 로컬 상태를 지운다 —
  // 실패(권한 없음·네트워크 오류 등)하면 로컬에도 아무 변화가 없어야 "삭제됐다가 새로고침하면
  // 되살아나는" 것처럼 보이지 않는다. 호출부(PuzzleSolver)가 성공 여부를 보고 안내할 수 있도록
  // boolean을 그대로 돌려준다.
  const onDeletePuzzle = useCallback(async (id) => {
    const ok = await puzzleDeleteRemote(puzzleNo(id));
    if (!ok) return false;
    setPuzzles((prev) => {
      const removed = prev.find((x) => x.id === id);
      if (removed) setArchivedPuzzles((a) => (a[id] ? a : { ...a, [id]: removed }));
      return prev.filter((x) => x.id !== id);
    });
    setDeletedPuzzles((p) => { const n = new Set(p); n.add(id); return n; });
    return true;
  }, []);
  // (v0.5.1 버그 수정, 사용자 제보) "퍼즐 이름을 바꿔도 '내가 만든 퍼즐' 목록에는 예전 이름 그대로
  // 보인다" — 그 목록(PuzzleTab이 받는 puzzles prop)은 이 앱 상태(puzzles, 계정 진행도로도 그대로
  // 저장됨)를 그대로 보여줄 뿐인데, PuzzleSolver의 이름 변경(saveEditName)은 puzzle_set_name RPC로
  // 서버만 갱신하고 이 로컬 상태는 전혀 건드리지 않았다 — PuzzleSolver 안에서만 쓰는 nameOverride
  // state로 그 화면 자신은 바로 갱신됐지만, 그 값이 바깥의 puzzles 배열까지 전파되지 않아 목록
  // 화면(같은 세션이든, 다음 로그인이든 — puzzles가 계정 진행도에 그대로 저장되므로)은 이름이 바뀐
  // 사실 자체를 몰랐다. 이름이 바뀐 그 퍼즐 하나만 배열 안에서 찾아 patch한다(puzzleShare를 다시
  // 거치지 않는다 — 이미 서버에는 puzzle_set_name으로 반영됐고, puzzleShare를 다시 부르면 그 자체가
  // 방금 고친 "옛 스냅샷이 새 이름을 덮어쓰는" 버그의 또 다른 경로가 될 수 있다).
  // (버그 수정, 사용자 제보) "FEN 퍼즐 이름 변경이 창을 닫으면 원래대로 돌아온다" — 위 patch가
  // puzzles 배열만 갱신하고, 지금 열려 있는 퍼즐 화면이 실제로 들고 있는 puzzleActive(별도 top-level
  // state, PuzzleSolver의 puzzle prop 그 자체)는 전혀 건드리지 않았다. PuzzleSolver 자신의
  // nameOverride가 화면에 떠 있는 동안만 새 이름을 가려 보여주다가, 카드를 닫아 그 state가
  // 사라지면 다시 puzzleActive.name(패치되지 않은 옛 이름)으로 되돌아갔다 — puzzles 배열이든
  // archivedPuzzles든 puzzleActive든, 이 id를 들고 있는 모든 로컬 사본을 함께 patch한다.
  const onPuzzleRenamed = useCallback((id, name) => {
    setPuzzles((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)));
    setArchivedPuzzles((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], name } } : prev));
    setPuzzleActive((prev) => (prev && prev.id === id ? { ...prev, name } : prev));
  }, []);
  const onSolved = useCallback((id) => {
    const already = solved.has(id);
    if (!already) setSolved((p) => { const n = new Set(p); n.add(id); return n; });
    if (user && !already) {
      const no = puzzleNo(id);
      puzzleSolveInc(no).then((c) => { if (c != null) setSolveCounts((m) => ({ ...m, [no]: c })); });
      if (uid) puzzleSolverAdd(no, uid).then(() => setPuzzleSolvers((m) => (m[no] && m[no].includes(uid) ? m : { ...m, [no]: [...(m[no] || []), uid] })));
    }
    if (!already) {
      // (17차) 일일 퀘스트 — 오늘 새로 푼 퍼즐 수 누적(목표까지만), 그 오프닝을 "최근 오프닝" 풀에 추가.
      const t = todayStr();
      setDailyQuest((dq) => (dq && dq.date === t && dq.puzzleCount < dq.puzzleTarget) ? { ...dq, puzzleCount: dq.puzzleCount + 1 } : dq);
      const pz = puzzles.find((p) => p.id === id);
      if (pz && pz.opening) setRecentOpenings((prev) => [pz.opening, ...prev.filter((x) => x !== pz.opening)].slice(0, 10));
    }
  }, [user, solved, uid, puzzles]);
  // (기능) 퍼즐 좋아요 — solves(풀이수)와 달리 취소도 가능해야 하므로, 누를 때마다 로컬 상태를
  // 먼저 뒤집어(하트가 바로 채워지거나 비워지도록) 서버 응답을 기다리지 않고 반응하게 하고,
  // 서버가 돌려준 실제 상태(liked/likes)로 뒤늦게 맞춘다 — 실패하면(오프라인 등) 원래대로 되돌린다.
  // (버그 수정) 요청이 오가는 동안 같은 퍼즐을 다시 누르면(연타·더블탭) wasLiked가 아직 리렌더에
  // 반영되지 않은 stale 값이라 두 번째 클릭도 같은 방향으로 낙관적 업데이트를 하고 서버에도 토글이
  // 두 번 나가, 계정 하나로 좋아요 수를 여러 번 늘리거나 반대로 즉시 취소된 것처럼 보이는 경쟁 상태가
  // 있었다 — 같은 퍼즐에 요청이 진행 중인 동안은 추가 클릭을 무시해 애초에 겹친 요청이 나가지 않게 한다.
  const onToggleLike = useCallback((id) => {
    if (!user || !uid) { openAuth("login"); return; }
    if (likeInFlightRef.current.has(id)) return;
    likeInFlightRef.current.add(id);
    const no = puzzleNo(id);
    const wasLiked = likedPuzzles.has(id);
    setLikedPuzzles((p) => { const n = new Set(p); if (wasLiked) n.delete(id); else n.add(id); return n; });
    setLikeCounts((m) => ({ ...m, [no]: Math.max(0, (m[no] || 0) + (wasLiked ? -1 : 1)) }));
    puzzleLikeToggle(no, uid).then((r) => {
      if (!r) {
        setLikedPuzzles((p) => { const n = new Set(p); if (wasLiked) n.add(id); else n.delete(id); return n; });
        setLikeCounts((m) => ({ ...m, [no]: Math.max(0, (m[no] || 0) + (wasLiked ? 1 : -1)) }));
        return;
      }
      setLikeCounts((m) => ({ ...m, [no]: r.likes }));
      setLikedPuzzles((p) => { if (p.has(id) === r.liked) return p; const n = new Set(p); if (r.liked) n.add(id); else n.delete(id); return n; });
    }).finally(() => { likeInFlightRef.current.delete(id); });
  }, [user, uid, likedPuzzles]);
  // (v0.1.0) 퍼즐 리포스트 — onToggleLike와 완전히 동일한 낙관적 업데이트/경쟁 상태 방지 패턴을 그대로 따른다.
  const onToggleRepost = useCallback((id) => {
    if (!user || !uid) { openAuth("login"); return; }
    if (repostInFlightRef.current.has(id)) return;
    repostInFlightRef.current.add(id);
    const no = puzzleNo(id);
    const wasReposted = repostedPuzzles.has(id);
    setRepostedPuzzles((p) => { const n = new Set(p); if (wasReposted) n.delete(id); else n.add(id); return n; });
    setRepostCounts((m) => ({ ...m, [no]: Math.max(0, (m[no] || 0) + (wasReposted ? -1 : 1)) }));
    puzzleRepostToggle(no, uid).then((r) => {
      if (!r) {
        setRepostedPuzzles((p) => { const n = new Set(p); if (wasReposted) n.add(id); else n.delete(id); return n; });
        setRepostCounts((m) => ({ ...m, [no]: Math.max(0, (m[no] || 0) + (wasReposted ? 1 : -1)) }));
        return;
      }
      setRepostCounts((m) => ({ ...m, [no]: r.reposts }));
      setRepostedPuzzles((p) => { if (p.has(id) === r.reposted) return p; const n = new Set(p); if (r.reposted) n.add(id); else n.delete(id); return n; });
    }).finally(() => { repostInFlightRef.current.delete(id); });
  }, [user, uid, repostedPuzzles]);
  // (v0.1.0) 공유 시트(종이비행기 아이콘) — 로그인하지 않았으면 로그인 창을 띄운다.
  const bumpShareCount = useCallback((id) => setShareCounts((m) => ({ ...m, [puzzleNo(id)]: (m[puzzleNo(id)] || 0) + 1 })), []);
  const onShare = useCallback((p) => { if (!user || !uid) { openAuth("login"); return; } setShareSheetPuzzle(p); }, [user, uid]);
  // (16차) 추천 랭킹용 — 어떤 라인이든 완료할 때마다(중복 풀이 포함) 기록. XP/해결 트래킹과는 무관.
  const onPuzzleSolveEvent = useCallback((id) => { puzzleSolveEventAdd(puzzleNo(id), uid); }, [uid]);
  // (v0.9.7, BUG-390) 라인 XP, 퍼즐 레이팅, 레슨 코인은 대기 줄(lib/rewardOutbox.js)을 거쳐 서버에 알린다. 연결이 끊긴 채 푼 것도 다시 연결되면 반영된다.
  const netUidRef = useRef(null); netUidRef.current = netUid;
  const rewardDoneRef = useRef(null);
  const [rewardTick, setRewardTick] = useState(0);   // 밀린 것을 다 보낸 뒤, 그 기록이 있어야 받는 일일 퀘스트 보상을 다시 청구한다
  const [rewards] = useState(() => createRewardOutbox({
    send: (kind, a) => (kind === "line" ? economyLineSolved(...a) : kind === "rate" ? puzzleRatingResult(...a) : economyClaimChapter(...a)),
    canSend: (u) => !!u && u === netUidRef.current && !!SB_TOKEN && navigator.onLine !== false,
    done: (...x) => rewardDoneRef.current(...x), idle: () => setRewardTick((n) => n + 1),
    storage: () => window.localStorage, now: () => Date.now(), later: (f, ms) => { const id = setTimeout(f, ms); return () => clearTimeout(id); },
  }));
  rewardDoneRef.current = (kind, _a, r, late, forUid) => {
    if (forUid !== netUidRef.current) return;   // 답을 기다리는 사이 계정이 바뀜
    if (kind === "rate") { if (r.rating != null && Number.isFinite(Number(r.rating))) setPuzzleRating(Number(r.rating)); return; }
    applyEconomyRef.current(r);
    const show = (type, amount, ms) => { if (late || !(amount > 0)) return; setToast({ type, amount }); setTimeout(() => setToast((t) => (t && t.type === type ? null : t)), ms); };
    if (kind === "line") show("xp", r.gain > 0 ? r.gain + (r.shareBonus || 0) : 0, 1400);   // 공유받은 퍼즐이면 푼 사람도 10%를 더 받는다
    else if (!r.duplicate) show("coins", r.gainCoins, 1800);
  };
  useEffect(() => {
    if (!loaded || !netUid) return undefined;
    const go = () => rewards.resume(netUid);
    go(); window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [loaded, netUid, rewards]);
  // (기능1) 라인(최선/차선/채택률) 하나를 풀 때마다 기록 — 전체 라인이 다 모이면(별 3개) onSolved로 승격해
  // 기존 "해결완료" 트래킹(칭호·전역 풀이수 등)이 그대로 이어지도록 한다.
  // (15차 기능4) 새로 해결한 라인마다 경험치를 지급 — 해당 퍼즐에서 "기존에 이미 보유했던 별 수"를 기준으로 계산한다.
  // 획득량은 화면 중앙 토스트로 크게 표시한다(티어 승급 토스트와 같은 자리를 공유 — 승급이 뒤이어 발생하면 그쪽으로 자연스럽게 대체됨).
  const onLineSolved = useCallback((id, tag, totalLines) => {
    // 별(해결한 라인 목록) 표시는 화면용 로컬 상태 — XP는 서버가 정한다.
    setLineSolves((prev) => {
      const own = Object.prototype.hasOwnProperty.call(prev, id) ? prev[id] : null, curArr = Array.isArray(own) ? own : [];   // (BUG-319) "constructor" 같은 id에도 멈추지 않게
      if (curArr.includes(tag)) return prev;
      return { ...prev, [id]: [...curArr, tag] };
    });
    if (!uid) return;   // 로그인하지 않으면 보상이 없다
    // (v0.7.0 BUG-113) 라인을 풀었다고 서버에 신고하면 서버가 정답 트리의 실제 라인 수·중복·속도를 확인해 XP({13~17 난수 × (기존 별 수+1.2)})를 지급한다.
    // 채팅으로 공유받은 퍼즐을 "풀러 가기"로 열어 푸는 중이면 그 메시지 id를 함께 보내, 서버가 얻은 XP의 10%를 공유해 준 친구에게 직접 지급한다.
    const ref = shareReferralRef.current;
    const shareMsg = ref && ref.no === puzzleNo(id) && ref.fromUid !== uid ? ref.msgId : null;
    rewards.add("line", uid, [puzzleNo(id), tag], [puzzleNo(id), tag, shareMsg]);   // 답은 위 rewardDoneRef가 받는다
  }, [uid]);
  // (v0.4.1 기능, item 3) 퍼즐 레이팅 갱신.
  // (v0.8.7 퍼즐 개편 6단계) 로그인 사용자의 레이팅은 서버가 정한다(puzzle_rating_result) — 퍼즐마다 첫 결과 한 번만 반영하고(Lichess 방식),
  // 내가 만든 퍼즐은 반영하지 않으며, 화면 값은 서버가 돌려준 값으로만 바뀐다(예전엔 브라우저가 Elo를 계산해 공개 프로필에 올렸다).
  // 게스트는 지금처럼 브라우저에서만 계산한다(공개되지 않는다). 모멘텀(최근 컨디션)은 화면용이라 모든 시도를 그대로 반영한다.
  const onPuzzleRatingEvent = useCallback((result, oppRating, no) => {
    if (!oppRating) return;
    if (uid) {
      if (no != null) rewards.add("rate", uid, [no], [no, result === "win", Math.round(oppRating)]);
    } else {
      setPuzzleRating((r) => puzzleEloUpdate(r, oppRating, result === "win"));
    }
    // (신규 기능) 지수이동평균(α=0.15) — 최근 결과일수록 더 크게 반영되고, 오래된 결과는 서서히
    // 잊혀진다. puzzleRating(K=24 Elo)보다 훨씬 빠르게 반응해 "요즘 컨디션"을 곧바로 드러낸다.
    setPuzzleMomentum((m) => m * 0.85 + (result === "win" ? 1 : 0) * 0.15);
  }, [uid]);
  const tierInfo = useMemo(() => tierFromXp(totalXp), [totalXp]);
  const prevTierIndexRef = useRef(null);
  // (v0.1.1) 작은 토스트 대신 전체 화면 승급 연출(TierUpOverlay)을 띄운다 — 직전 티어의 마지막
  // 구간(1, 가장 높은 구간)에서 새 티어로 넘어온 것으로 보고 시작 이미지를 정한다.
  const [tierUpAnim, setTierUpAnim] = useState(null); // { fromKey, fromDiv, toKey, toDiv, reward } | null
  useEffect(() => {
    if (!loaded) return; // 최초 데이터 복원 시점의 티어 변화는 "승급"으로 취급하지 않는다
    if (prevTierIndexRef.current != null && tierInfo.tierIndex > prevTierIndexRef.current) {
      // (v0.2.3 기능) 티어 승급 보상 — 새로 도달한 티어가 높을수록(tierIndex가 클수록) 더 많은 나이트
      // OC 코인을 지급한다(브론즈 50 ~ 그랜드마스터 300, 50 단위).
      // (v0.2.9 버그 수정) 예전엔 이 보상을 별도 "coins" 토스트(zIndex 65)로 띄웠는데, 같은 순간 뜨는
      // TierUpOverlay(zIndex 200)에 화면 전체가 가려져 사실상 보이지 않았다 — 토스트 대신 승급 연출
      // 카드 안에 직접 보여주도록 tierUpAnim에 실어 보낸다.
      const tierUpReward = tierInfo.tierIndex * 50;
      setTierUpAnim({
        fromKey: TIERS[prevTierIndexRef.current].key, fromDiv: 1,
        toKey: tierInfo.tier.key, toDiv: tierInfo.division,
        reward: tierUpReward,
      });
      if (uid) notifyCreate(uid, "tier_up", { tierLabel: tierInfo.tier.label });
      // (v0.7.0 BUG-113) 승급 코인은 XP를 올린 서버 호출 안에서 이미 지급됐다(응답으로 코인이 반영됨) — 여기서는 연출만 한다.
    }
    prevTierIndexRef.current = tierInfo.tierIndex;
  }, [tierInfo.tierIndex, loaded]);
  // (17차) 일일 퀘스트 — 날짜가 바뀌면(또는 최초 로드 시 퀘스트가 없으면) 오늘의 퀘스트를 새로 생성한다.
  useEffect(() => {
    if (!loaded) return;
    const t = todayStr();
    // (18차 보충 UX2) 날짜가 바뀌었거나, 구버전(quests 필드 없는 featured 구조)이면 새 구조로 재생성한다.
    // (v0.1.2 버그 수정) quests 배열은 있지만 그 안의 opening 항목 값이 비어 있는 등 손상된 경우도
    // 함께 걸러 재생성한다(dailyQuestQuestsValid 참고).
    if (!dailyQuest || dailyQuest.date !== t || !dailyQuest.quests || !dailyQuestQuestsValid(dailyQuest.quests)) setDailyQuest(genDailyQuest(recentOpenings, t));
  }, [loaded, dailyQuest, recentOpenings]);
  // (v0.1.2) 일일 퀘스트 개별 클리어 보상을 XP에서 OC 나이트 코인으로 바꿈 — 완료 표시는 한 곳에서
  // 처리(퍼즐/체스닷컴 퀘스트 공용), 이미 지급됐으면 다시 주지 않는다.
  // (v0.2.9 기능) 사용자 요청 — 일일 퀘스트 5개 중 하나를 클리어할 때도(전체 클리어 팝업과는 별개로)
  // 어떤 퀘스트를 깼는지 알아볼 수 있는 팝업을 띄워 달라는 것. 예전엔 어떤 퀘스트인지 알 수 없는
  // 공용 "coins" 토스트(화면 중앙 별 팝업)만 떴다 — questSlotLabel로 그 슬롯의 라벨을 함께 실어
  // 전용 "questClear" 토스트(상단 배너, 라벨+보상 표시)를 띄운다. 다섯 번 다 뜰 수 있으므로 전체 클리어
  // 팝업(DailyQuestClearedModal)과 달리 확인 없이 2.6초 후 자동으로 사라진다.
  const dailyQuestRef = useRef(null);
  dailyQuestRef.current = dailyQuest;
  const claimQuestCoins = useCallback((questKey, amount) => {
    // (v0.7.0 BUG-113) 보상은 서버(economy_claim_quest)가 하루 슬롯당 1회, 가능한 조건(오늘 푼 라인 등)을 확인하고 지급한다. 받는 데 성공했을 때만 화면에서 '받음'으로 표시한다.
    const dq = dailyQuestRef.current;
    if (!uid || !dq || dq.claimed[questKey] || questInflightRef.current.has(questKey)) return;
    questInflightRef.current.add(questKey);
    const date = dq.date;
    economyClaimQuest(questKey).then((e) => {
      if (!e) return;
      applyEconomyRef.current(e);
      setDailyQuest((cur) => {
        if (!cur || cur.date !== date || cur.claimed[questKey]) return cur;
        return { ...cur, claimed: { ...cur.claimed, [questKey]: true } };
      });
      if (!e.duplicate) {
        const label = questSlotLabel(questKey, dailyQuestRef.current || dq);
        setToast({ type: "questClear", amount: e.gainCoins != null ? e.gainCoins : amount, label });
        setTimeout(() => setToast((t) => (t && t.type === "questClear" ? null : t)), 2600);
      }
    }).catch(() => { }).finally(() => { questInflightRef.current.delete(questKey); });
  }, [uid]);
  // (v0.7.5) 레슨 완료 — 완료 기록은 바로 남기고(로그인 없이도 이 기기에 저장), 로그인했으면 서버(economy_claim_chapter)에 레슨당 1회 코인 보상을 요청한다.
  //  서버가 모르는 레슨이거나 제한에 걸리면 코인만 없고 완료 기록은 그대로다. 이미 보상받은 레슨은 서버가 duplicate로 알려 준다(토스트 없음).
  const onLessonComplete = useCallback((lessonId) => {
    setLessonState((st) => markLessonDone(st, lessonId));
    if (!uid || lessonId.includes("__")) return;   // (v0.8.1) 오프닝 서브 레슨("부모__갈래")은 코인 보상이 없다
    rewards.add("lesson", uid, [lessonId], [lessonId]);
  }, [uid]);
  // (v0.7.6, 사용자 요청) 플레이 퀘스트 보상 — 로그인했으면 서버가 센 진행값을 받아, 클리어했지만 아직 안 받은 퀘스트를 퀘스트당 1회 수령한다.
  //  서버(economy_claim_play_quest)가 진행값을 다시 확인하므로 여기서 금액·조건을 정하지 않는다. 이미 받은 보상은 duplicate(토스트 없음).
  const playQuestClaimInflight = useRef(new Set());
  useEffect(() => {
    if (!netUid) { setPlayQuestSrv(null); return undefined; }
    let cancelled = false;
    playQuestStatus().then(async (r) => {
      const st = normalizeServerPlayQuest(r);
      if (cancelled || !st) return;
      setPlayQuestSrv(st);
      for (const key of unclaimedKeys(st)) {
        if (playQuestClaimInflight.current.has(key)) continue;
        playQuestClaimInflight.current.add(key);
        try {
          const e = await economyClaimPlayQuest(key);
          if (!e || e.error) continue;
          applyEconomyRef.current(e);
          if (!cancelled) setPlayQuestSrv((p) => (p ? { ...p, claimed: [...new Set([...p.claimed, key])] } : p));
          if (!e.duplicate) {
            setToast({ type: "coins", amount: e.gainCoins });
            setTimeout(() => setToast((t) => (t && t.type === "coins" ? null : t)), 1800);
          }
        } catch { /* 다음에 다시 시도 */ } finally { playQuestClaimInflight.current.delete(key); }
      }
    }).catch(() => { });
    return () => { cancelled = true; };
  }, [netUid, playQuestTick]);
  // 퍼즐 퀘스트 목표 달성 시 지급
  useEffect(() => {
    if (!dailyQuest || dailyQuest.puzzleCount < dailyQuest.puzzleTarget) return;
    claimQuestCoins("puzzle", 10);
  }, [dailyQuest && dailyQuest.puzzleCount, dailyQuest && dailyQuest.puzzleTarget, claimQuestCoins, rewardTick]);
  // (기능2→18차 보충 UX2) chess.com 활동 퀘스트 판정 — 오늘(KST) 대국에서 오프닝 플레이/총 플레이 수/승리 수를 계산해 슬롯별 완료 처리.
  useEffect(() => {
    if (!dailyQuest || !dailyQuest.quests || !chesscom || chesscom.status !== "ready") return;
    const t = todayStr();
    const todays = chesscom.games.filter((g) => isSameLocalDay(g.endTime, t));
    const playCount = todays.length;
    const winCount = todays.filter((g) => g.result === "win").length;
    setDailyQuest((dq) => {
      if (!dq || dq.date !== t || !dq.quests) return dq;
      let changed = false; const done = { ...(dq.done || {}) };
      dq.quests.forEach((q, i) => {
        if (done[i]) return;
        let ok = false;
        if (q.type === "opening") ok = questOpeningCleared(q, todays);
        else if (q.type === "play5") ok = playCount >= 5;
        else if (q.type === "win3") ok = winCount >= 3;
        if (ok) { done[i] = true; changed = true; }
      });
      return changed ? { ...dq, done } : dq;
    });
  }, [dailyQuest && dailyQuest.date, chesscom && chesscom.status, chesscom && chesscom.games]);
  // 활동 퀘스트 XP 지급(각 +10)
  useEffect(() => {
    if (!dailyQuest || !dailyQuest.done) return;
    (dailyQuest.quests || []).forEach((q, i) => { if (dailyQuest.done[i]) claimQuestCoins("cc_" + i, 10); });
  }, [dailyQuest && JSON.stringify(dailyQuest.done), claimQuestCoins, rewardTick]);
  // 4개 퀘스트 모두 완료 시 보너스 +20(한 번만)
  // (v0.2.9 변경) 작은 코인 토스트(1.8초, 다른 보상 토스트와 구분이 안 돼 놓치기 쉬웠다) 대신, 아래
  // DailyQuestClearedModal이 전체 클리어를 명시적으로 알려주므로 이 자리의 토스트는 없앤다.
  useEffect(() => {
    if (!dailyQuest || dailyQuest.bonusClaimed) return;
    const allDone = dailyQuest.claimed.puzzle && dailyQuest.claimed.dailypuzzle && [0, 1, 2].every((i) => dailyQuest.claimed["cc_" + i]);
    if (!allDone) return;
    // (v0.7.0 BUG-113) 전체 완료 보너스(XP 20 + 코인 100)도 서버가 슬롯 5개를 모두 받았는지 확인하고 하루 1회 지급한다.
    if (!uid || questInflightRef.current.has("bonus")) return;
    questInflightRef.current.add("bonus");
    const date = dailyQuest.date;
    economyClaimQuest("bonus").then((e) => {
      if (!e) return;
      applyEconomyRef.current(e);
      setDailyQuest((dq) => (dq && dq.date === date && !dq.bonusClaimed ? { ...dq, bonusClaimed: true } : dq));
    }).catch(() => { }).finally(() => { questInflightRef.current.delete("bonus"); });
  }, [uid, dailyQuest && JSON.stringify(dailyQuest.claimed), dailyQuest && dailyQuest.bonusClaimed]);
  // (v0.2.9 기능) 전체 클리어를 실제로 "봤는지"는 bonusClaimed(보상 지급 여부)와 별개로 추적한다 —
  // 이번 접속에서 방금 클리어했든, 접속하지 않는 사이(예: chess.com 연동 활동만으로) 이미 클리어돼
  // 있었든 상관없이 아직 이 팝업을 못 봤으면(clearAnnounced가 아직 false) 지금 접속에서 반드시 한
  // 번은 명시적으로 띄운다.
  useEffect(() => {
    if (!loaded || !dailyQuest || !dailyQuest.bonusClaimed || dailyQuest.clearAnnounced) return;
    setQuestClearOpen(true);
    setDailyQuest((dq) => (dq && dq.bonusClaimed && !dq.clearAnnounced ? { ...dq, clearAnnounced: true } : dq));
  }, [loaded, dailyQuest && dailyQuest.bonusClaimed, dailyQuest && dailyQuest.clearAnnounced]);
  useEffect(() => {
    // (20차 기능1) 트리 기준 전체 라인을 모두 해결하면(별 3개) '해결완료'로 승격. 현재 트리에 실제로
    // 존재하는 라인 태그만 집계해, 라인이 재생성돼 태그가 바뀐 과거 기록으로 잘못 승격되지 않도록 한다.
    // (버그 수정, 사용자 제보) "FEN 퍼즐 라인을 다 풀어도 카드가 초록색이 안 된다" — PuzzleSolver
    // 자신의 완료 판정(totalLines)은 Math.max(1, allLines.length)라 라인이 실제로 0개로 집계되는
    // 트리(예: treeLinesOf가 요구하는 홀수 길이 조건에 걸리는 특이한 트리 형태)에서도 "1개 중 1개
    // 완료"로 축하 화면을 띄웠는데, 여기 total은 그 보정 없이 0 그대로라 total > 0 가드에 막혀
    // onSolved가 영원히 호출되지 않았다 — 두 판정이 완전히 같은 기준을 쓰도록 여기도 같은 보정을 쓴다.
    puzzles.forEach((p) => {
      const total = Math.max(1, treeLinesOf(puzzleTreeOf(p)).length);
      if (solvedLineTagsOf(p, lineSolves[p.id]).size >= total && !solved.has(p.id)) onSolved(p.id);
    });
  }, [lineSolves, puzzles, solved, onSolved, contentVer]);
  // (v0.4.0 기능) 사용자 요청 — 뒤로가기 전반 정비. 자체 URL 경로가 없는 오버레이(검색·친구·채팅·
  // 프로필창·티어맵·집중 분석 등)는 현재 경로를 바꾸지 않고 history.state.screens 배열에 자기 이름을
  // 얹는 방식으로 "화면 하나 = 히스토리 항목 하나"를 흉내낸다. 여는 곳에서 pushScreen(같은 이름이
  // 이미 있으면 아무 것도 안 함 — 같은 오버레이가 중첩 push되는 것을 막음), 닫는 곳에서 popScreen을
  // 불러 UI로 직접 닫든 뒤로가기로 닫든 히스토리와 상태가 항상 맞물리게 한다(popScreen은 지금 히스토리
  // 항목이 실제로 그 이름을 갖고 있을 때만 history.back()을 호출하므로, 이미 뒤로가기로 빠진 뒤에
  // 다시 호출돼도 한 번 더 뒤로 가버리는 일이 없다).
  const pushScreen = useCallback((name) => {
    try {
      if (typeof window === "undefined") return;
      const cur = (window.history.state && window.history.state.screens) || [];
      if (cur.includes(name)) return;
      window.history.pushState({ ...(window.history.state || {}), screens: [...cur, name] }, "", window.location.pathname);
    } catch { }
  }, []);
  const popScreen = useCallback((name) => {
    try {
      if (typeof window === "undefined") return;
      const cur = (window.history.state && window.history.state.screens) || [];
      if (cur.includes(name)) window.history.back();
    } catch { }
  }, []);
  // (v0.7.3) 탭이 바뀔 때 본문이 부드럽게 나타난다(opacity만 — 안쪽 fixed 요소에 영향 없음).
  const mainRef = useRef(null);
  useTabFade(mainRef, tab);
  // (v0.7.5, 사용자 요청) 탭을 오갈 때 이전 탭의 상태·경로를 그대로 유지한다(lib/tabMemory.js).
  //  · 떠나는 탭의 마지막 주소(예: 도감 /master)와 스크롤 위치를 기억하고, 돌아올 때 그 주소로 들어가 스크롤을 되돌린다.
  //  · 화면을 처음 상태로 되돌리는 재마운트(navNonce)는 "지금 보고 있는 탭을 다시 누를 때"만 한다(예전엔 탭을 옮길 때마다 해서 상태가 사라졌다).
  // (v0.8.9, 사용자 요청) 학습 탭 "성장 분석 보기" → 분석 탭 2페이지(성장 분석). 예전엔 setTab만 불러 1페이지(보드)로 열리고 주소도 /learn에 남았다.
  //  집중 분석 중에는 2페이지가 없으므로 먼저 닫는다. 실제 이동은 AnalysisWithGrowth가 화면이 그려진 뒤에 한다.
  const [growthJump, setGrowthJump] = useState(0);
  const openGrowthPage = () => { setAnalysisFocus(null); switchTab("analysis"); setGrowthJump(Date.now()); };
  const switchTab = (k, pathOverride) => {
    if (k === "dex") { setNewUnlocks(0); setNewTitles(0); }
    const same = k === tab;
    if (!winPageRef.current) try { rememberTabPlace(tab, window.location.pathname, window.scrollY); } catch { }
    if (same) setNavNonce((n) => n + 1);
    studyReturnRef.current = false; clearLearnPlace();   // 탭 막대로 직접 옮기면 학습 탭 복귀 예약은 취소
    setTab(k, true);
    urlTabRef.current = k;
    if (!pathOverride && !same) { const lp = tabLastPath(k); if (lp && tabFromPath(lp) === k) pathOverride = lp; }
    if (!pathOverride && k === "dex") pathOverride = dexEntryPath();   // (v0.7.7) 첫 화면 대신 마지막에 보던 구역(처음엔 오프닝)
    if (!same) { const y = tabLastScroll(k); requestAnimationFrame(() => requestAnimationFrame(() => { try { window.scrollTo(0, y || 0); } catch { } })); }
    try { const p = pathOverride || TAB_PATH[k]; if (p && window.location.pathname !== p) window.history.pushState({ screens: (window.history.state && window.history.state.screens) || [] }, "", p); } catch { }
    // 사용자가 직접 다른 탭을 골랐으니, 집중 분석을 닫을 때 도감으로 자동으로 되돌아가는 예약은 취소한다.
    setFocusReturnTab(null);
  };
  switchTabRef.current = switchTab;
  // (v0.8.1, 사용자 요청) 플레이 탭 모드의 "랭킹" → 소셜 탭 리더보드(lib/leaderboardNav.js). 리더보드가 요청을 받아 그 모드로 넘긴다.
  useEffect(() => {
    const on = () => { if (switchTabRef.current) switchTabRef.current("puzzle", "/social"); };
    window.addEventListener(LEADERBOARD_EVENT, on);
    return () => window.removeEventListener(LEADERBOARD_EVENT, on);
  }, []);
  // (v0.5.0 개편, 사용자 요청) 분석 탭 PLAY 버튼 — 예전엔 openPlay를 곧장 호출해 "분석 탭 위에 겹쳐
  // 뜨는 별도 화면"처럼 동작했다(뒤로가기·닫기를 누르면 분석 탭으로 돌아옴). 이제 플레이 탭과 완전히
  // 같은 경로(switchTab("store"))로 실제 탭 전환을 일으켜, 다른 탭에서 플레이 탭을 누르는 것과
  // 똑같이 "그냥 /play 페이지로 이동"하는 느낌을 준다 — 전환 뒤에는 아래 useLayoutEffect(tab==="store"
  // 감지)가 openPlay를 이어서 호출해 대국 설정 화면을 띄운다.
  const goToPlayTab = () => switchTab("store");
  // (v0.6.6, 사용자 요청) 집중 분석 마스터 통계의 대회 이름을 누르면 도감 마스터 트리로 가서 시작 연출 뒤 그 대회(연도 블록)까지 회로선을 따라 찾아간다.
  const onOpenTournament = (target) => { setMasterNav(target); switchTab("dex"); };
  // (v0.7.5) 통합 검색에서 고른 마스터·대회 — 도감 마스터 트리로 가서 그 노드로 찾아간다(masterNav focusId).
  const onOpenMasterNode = (focusId) => { setMasterNav({ focusId }); switchTab("dex", "/book"); };
  // (v0.6.9, 사용자 요청) 프로필의 장착 칭호를 누르면 도감 업적 화면으로 가서 그 칭호가 보이는 위치까지 이동하고 흔들어 보여 준다.
  const onOpenTitle = (id) => {
    setSearchOpen(false); setFriendsOpen(false); setProfileWinOpen(false);
    setViewedProfileMid(null); setViewedProfileAutoInvite(false);
    setTitleNav(id); switchTab("dex", "/book");
  };
  backRef.current.goHome = () => {
    setNavNonce((n) => n + 1); setTab("analysis"); urlTabRef.current = "analysis"; setFocusReturnTab(null);
    try { window.history.replaceState({ screens: [] }, "", TAB_PATH.analysis); } catch { }
  };
  // (사용자 요청) 집중 분석이 도감 탭·퍼즐 탭(일일 퍼즐 팝업 포함)에서 시작됐다면(focusReturnTab에
  // 그 탭 이름이 담김), 학습이 닫히는(learnFocus가 null로 바뀌는) 순간 그 탭으로 되돌아간다 —
  // switchTab을 쓰면 navNonce가 올라 CollectionTab/PuzzleTab이 강제로 새로 마운트돼(아래 render의
  // "숨겨 두기"가 무의미해짐) 애써 보존한 팬/줌/카드나 풀이 중이던 퍼즐 상태가 사라지므로, navNonce는
  // 건드리지 않고 tab만 직접 되돌린다.
  const prevAnalysisFocusRef = useRef(analysisFocus);
  // (v0.4.0 기능) 사용자 요청 — 집중 분석도 뒤로가기 한 번으로 닫히게 한다. 여는 쪽(위 onOpenOpening/
  // onOpenAnalysisFocus, 그리고 AnalysisTab 안 "분석" 버튼이 부르는 setFocus 전부 포함 — 이 effect가 최상위
  // analysisFocus 값의 null↔값 전환만 지켜보므로 진입 경로를 하나하나 따로 손댈 필요가 없다)는
  // pushScreen("focus")로 히스토리 항목을 하나 쌓고, 닫히면(뒤로가기든 UI든) popScreen으로 짝을 맞춘다.
  // 특정 탭에서 열었던 경우(focusReturnTab에 그 탭 이름이 담김 — "dex"·"puzzle"뿐 아니라 일일 퍼즐
  // 팝업처럼 "떠 있던 탭 이름을 그대로 기억"하는 경우도 포함)는 그 탭으로 직접 되돌리는 별도 pushState
  // 경로를 쓰고, 그 외(focusReturnTab이 null)에는 popScreen(브라우저 히스토리로 그냥 되돌아가기)을 쓴다.
  useEffect(() => {
    if (!prevAnalysisFocusRef.current && analysisFocus) pushScreen("focus");
    if (prevAnalysisFocusRef.current && !analysisFocus) {
      if (focusReturnTab) {
        setTab(focusReturnTab);
        urlTabRef.current = focusReturnTab;
        try { const p = TAB_PATH[focusReturnTab]; if (p && window.location.pathname !== p) window.history.pushState({ screens: (window.history.state && window.history.state.screens) || [] }, "", p); } catch { }
        // (사용자 요청) 퍼즐 풀이 카드/일일 퍼즐 팝업에서 들어왔다면, onOpenLearnFocus가 닫기 전에
        // savedPuzzleRef/reopenDailyNoticeRef에 남겨 둔 것을 여기서 되살린다 — 탭만 되돌리는 것만으로는
        // 그 화면(닫혔던 퍼즐 풀이 창·팝업)이 다시 뜨지 않으므로 명시적으로 다시 연다.
        if (savedPuzzleRef.current) { setPuzzleActive(savedPuzzleRef.current); savedPuzzleRef.current = null; }
        if (reopenDailyNoticeRef.current) { setPuzzleNoticeOpen(true); reopenDailyNoticeRef.current = false; }
        setFocusReturnTab(null);
      } else {
        popScreen("focus");
      }
    }
    prevAnalysisFocusRef.current = analysisFocus;
  }, [analysisFocus, focusReturnTab, pushScreen, popScreen]);
  // (v0.3.4 기능) 사용자 요청 — /review(/(식별자))와 /(퍼즐 번호)-(라인 번호)는 이제 그 URL만으로
  // 실제로 복원 가능하다(아래 딥링크 resolver effect, openReview/onOpenPuzzle이 모두 정의된 뒤에
  // 둔다 — 그 함수들을 그대로 재사용한다). 예전엔 여기서 무조건 /analysis로 되돌렸다.
  // (16차) 브라우저 뒤로/앞으로 가기로 주소가 바뀌면 그에 맞는 탭으로 전환한다.
  useEffect(() => {
    // (v0.2.0 기능) /review에서 브라우저 뒤로가기를 누르면(헤더의 뒤로 버튼이 아니라 실제 브라우저
    // 뒤로가기) reviewGame을 함께 정리해, 이전 화면으로 돌아갔는데 리뷰 오버레이만 계속 남아있는
    // 일이 없게 한다. (v0.3.4) 퍼즐 고유 URL(/(번호)-(라인))에서도 같은 이유로 puzzleActive를 정리한다.
    // (v0.4.0) screens 배열에 없어진 오버레이(검색/친구/채팅/프로필창/티어맵/집중 분석)도 함께 닫는다.
    const onPop = () => {
      const p = window.location.pathname;
      if (!p.startsWith("/review")) setReviewGame(null);
      if (!p.startsWith("/play")) {
        // (사용자 요청) /play에서 실시간 상대와 결과 없이 대국 중이면, 뒤로가기로 이 화면을 벗어나려
        // 할 때 곧장 나가는 대신 "정말 기권할지" 확인 알림을 한 번 띄운다 — pvpPlayActiveRef는
        // PlayPage가 onPvpActiveChange로 최신 값을 계속 올려 보내 둔 것. 이미 그 확인을 거쳐
        // "나가기"를 눌렀을 때만(pendingPlayExitRef가 "confirmed") 그대로 통과시킨다.
        if (pvpPlayActiveRef.current && pendingPlayExitRef.current !== "confirmed") {
          try { window.history.pushState({ ...(window.history.state || {}), play: true }, "", "/play"); } catch { }
          pendingPlayExitRef.current = "nav";
          setPlayExitConfirmOpen(true);
          return;
        }
        pendingPlayExitRef.current = null;
        setPlayGame(null);
      }
      if (!/^\/puzzle\/\d{6}-\d+$/.test(p)) setPuzzleActive(null);
      // (v0.4.4 기능) /user/<MID> 프로필 페이지도 다른 고유 URL(리뷰·퍼즐)과 같은 방식으로 뒤로/앞으로
      // 가기에 반응한다 — 그 경로를 벗어나면 닫고, 다시 그 경로로 돌아오면(앞으로 가기) 되살린다.
      setLegacyLink(parseLegacyPath(p));
      setMasterSlug(parseMasterPath(p));   // (v0.7.6) 마스터 페이지도 뒤로/앞으로 가기에 반응
      const userMatch = /^\/user\/([A-Za-z]{5}[0-9]{4})$/.exec(p);
      setViewedProfileMid(userMatch ? userMatch[1].toUpperCase() : null);
      if (!userMatch) setViewedProfileAutoInvite(false);
      const wp = parseWindowPath(p, window.location.search);   // (v0.8.8) 전용 페이지도 뒤로/앞으로 가기에 반응(리뷰·남의 프로필은 그 위에 덮이므로 그대로 둔다)
      if (wp) setWinPage(wp); else if (!userMatch && !p.startsWith("/review")) setWinPage(null);
      const k = tabFromPath(p);
      if (k) { urlTabRef.current = k; setTab(k); }
      const screens = (window.history.state && window.history.state.screens) || [];
      setSearchOpen(screens.includes("search"));
      setFriendsOpen(screens.includes("friends"));
      setChatsOpen(screens.includes("chats"));
      setProfileWinOpen(screens.includes("profile"));
      setTierMapOpen(screens.includes("tiermap"));
      setAccountCenterOpen(screens.includes("account-center"));
      if (!screens.includes("feedback")) setFeedback(null);
      setAnalysisFocus((f) => (f && !screens.includes("focus")) ? null : f);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const onOpenOpening = useCallback((name) => {
    const path = findOpeningPathByName(name);
    // (사용자 요청) 도감 탭에서 부른 경우에만, 집중 분석을 닫을 때 도감 탭으로(모식도 위치를 그대로
    // 보존한 채) 자동으로 돌아가도록 예약해 둔다 — 다른 곳(일일 퀘스트, 프로필 등)에서 불렀을 때는
    // 기존과 동일하게 분석 탭에 그대로 남는다.
    setFocusReturnTab(tab === "dex" ? "dex" : null);
    setTab("analysis");
    if (!path || !path.length) return;
    const tSans = path.slice(0, -1); const tSan = path[path.length - 1];
    const pnode = snapNode(tSans); const mm = pnode && pnode.moves.find((x) => stripSuffix(x.san) === stripSuffix(tSan));
    const node2 = snapNode(path); const nm = (node2 && node2.opening) ? node2.opening.name : name;
    setAnalysisSansStd(tSans);
    setAnalysisFocus({ sans: tSans, san: tSan, m: mm || { san: tSan }, ply: tSans.length, isNew: false, name: nm });
    // (17차) 집중 분석에 들어간 오프닝도 "최근 오프닝" 풀에 추가 — 일일 퀘스트 후보로 사용됨.
    if (nm) setRecentOpenings((prev) => [nm, ...prev.filter((x) => x !== nm)].slice(0, 10));
  }, [tab]);
  // (v0.4.0 기능) 퍼즐 카드/오늘의 퍼즐 팝업의 기보에서 수를 클릭하면 — onOpenGame(그냥 그 위치로만
  // 이동)과 달리 onOpenOpening과 같은 방식으로 그 수 위치에서 곧장 집중 분석 모드로 들어간다. 이미
  // 정확한 수순(sans)을 갖고 있으므로 findOpeningPathByName 같은 이름 검색은 필요 없고, onOpenOpening의
  // 나머지 로직(마지막 수를 분리해 analysisFocus 구성, 오프닝 이름/수 정보 조회)만 그대로 재사용한다.
  // (사용자 요청) 집중 분석을 나갈 때 "들어왔던 경로로" 돌아가도록, 호출부가 넘겨주는 source에 따라
  // 지금 열려 있던 화면을 나가기 전에 기억해 둔다 — 퍼즐 풀이 카드(source="puzzle")는 지금의
  // puzzleActive를 savedPuzzleRef에, 일일 퍼즐 팝업(source="dailypuzzle")은 reopenDailyNoticeRef를
  // 세워 둔다. 둘 다 focusReturnTab에는 되돌아갈 탭 이름만 남기고(퍼즐은 항상 "puzzle", 팝업은 그
  // 팝업이 지금 떠 있던 탭 그대로 — 팝업은 tab과 무관하게 어느 화면 위에도 뜰 수 있음), 실제 복원은
  // 아래 analysisFocus 종료 effect가 focusReturnTab을 보고 한 번에 처리한다. 그 외(도감 오프닝 트리
  // 등은 onOpenOpening이 따로 처리)는 기존처럼 null로 둬 popScreen(브라우저 뒤로가기)에 맡긴다.
  const onOpenAnalysisFocus = useCallback((sans, source) => {
    if (!sans || !sans.length) return;
    setSearchOpen(false); setFriendsOpen(false);
    if (source === "puzzle") { savedPuzzleRef.current = puzzleActive; setFocusReturnTab("puzzle"); }
    else if (source === "dailypuzzle") { reopenDailyNoticeRef.current = true; setFocusReturnTab(tab); }
    else setFocusReturnTab(null);
    // (버그 수정) 퍼즐 풀이 화면(전용 URL "/puzzle/(번호)-(라인)")에서 기보의 수를 클릭하면, 이 함수
    // 직후 pickToLearn이 onClose(PuzzleTab의 closeActive)도 함께 부른다 — closeActive는 "지금 주소가
    // 그 퍼즐 URL 패턴이면" 무조건 history.back()을 호출하는데, 주소를 그대로 두면 아래 focus 전환
    // effect가 막 쌓은 pushScreen("focus") 히스토리 항목이 그 back()에 곧바로 되감겨 사라져 버린다
    // (집중 분석에 들어간 것처럼 보였다가 곧바로 원래 화면 밖으로 튕겨 나감). 그 충돌을 막기 위해,
    // 지금 주소가 퍼즐 URL이면 먼저 "/analysis"로 바꿔치기(replaceState)해 둔다 — 이러면 뒤이은
    // onClose()가 더는 퍼즐 URL로 인식하지 않아 back()을 부르지 않고, 새로 쌓이는 pushScreen("focus")
    // 항목만 깨끗이 남는다.
    try {
      if (/^\/puzzle\/\d{6}-\d+$/.test(window.location.pathname)) {
        window.history.replaceState({ screens: (window.history.state && window.history.state.screens) || [] }, "", TAB_PATH.analysis);
      }
    } catch { }
    setTab("analysis");
    const tSans = sans.slice(0, -1); const tSan = sans[sans.length - 1];
    const pnode = snapNode(tSans); const mm = pnode && pnode.moves.find((x) => stripSuffix(x.san) === stripSuffix(tSan));
    const node2 = snapNode(sans); const nm = (node2 && node2.opening) ? node2.opening.name : null;
    setAnalysisSansStd(tSans);
    setAnalysisFocus({ sans: tSans, san: tSan, m: mm || { san: tSan }, ply: tSans.length, isNew: false, name: nm });
    if (nm) setRecentOpenings((prev) => [nm, ...prev.filter((x) => x !== nm)].slice(0, 10));
  }, [tab, puzzleActive]);
  // (프로필) chess.com 최근 대국의 "보기" — 그 대국 기보를 분석 보드로 불러온다(끝 포지션에서 뒤로 넘겨보기 가능).
  // (v0.8.6, 사용자 요청) 검색(대국 보기) 버튼으로 대국을 불러오면 마지막 수가 아니라 첫 수까지 둔 보드로 연다 — 나머지 수는
  //  future(기보에 흐리게, ▶로 이어 보기)로 둔다. 채팅에서 공유한 포지션(스니펫·룰렛·함께 보기)은 대국이 아니라 그 포지션을
  //  보여 주는 것이 목적이라 onOpenBoardSans(끝 포지션)로 따로 연다. 집중 분석에서 여는 대국은 analysis.jsx가 보던 수부터 연다.
  const openSansOnBoard = useCallback((moves, upto) => {
    if (!moves || !moves.length) return;
    // (사용자 요청) 채팅 리뷰 카드의 검색 버튼 등 채팅 모아보기 모달(ChatsModal) 안에서 이 함수가
    // 불렸을 때도, 검색·친구 모달과 마찬가지로 닫고 학습 탭으로 이동한다.
    setSearchOpen(false); setFriendsOpen(false); setChatsOpen(false); // 타 유저 프로필 모달·채팅에서 열었을 때 모달을 닫고 보드로 이동
    setTab("analysis"); setAnalysisFocus(null); setAnalysisSansStd(moves.slice(0, upto)); setAnalysisFuture(moves.slice(upto));
    // 이 경로도 분석 탭에 남는 게 목적이므로, 혹시 남아 있을 도감 자동 복귀 예약은 취소한다
    // (그대로 두면 방금 부른 analysisFocus(null)이 도감으로 되돌아가는 신호로 잘못 해석될 수 있다).
    setFocusReturnTab(null);
    // (BUG-291) 주소도 분석 탭으로 — 예전엔 /book에 그대로 남아, 분석 탭에서 새로고침하면 도감이 열렸다. 떠나는 탭의 주소·스크롤도 탭 이동과 같게 기억한다.
    urlTabRef.current = "analysis";
    try {
      const p = window.location.pathname, from = tabFromPath(p);
      if (from && from !== "analysis" && !winPageRef.current) { rememberTabPlace(from, p, window.scrollY); window.history.pushState({ screens: [] }, "", TAB_PATH.analysis); window.scrollTo(0, 0); }
    } catch { }
  }, []);
  const onOpenGame = useCallback((moves) => openSansOnBoard(moves, 1), [openSansOnBoard]);
  const onOpenGameAt = useCallback((moves, upto) => openSansOnBoard(moves, upto), [openSansOnBoard]);   // (v0.9.0) 도감 전적 카드 — 집중 분석 대국 목록처럼 그 오프닝 위치부터 연다
  const onOpenBoardSans = useCallback((moves) => openSansOnBoard(moves, moves ? moves.length : 0), [openSansOnBoard]);
  // (v0.2.0 기능) "게임 리뷰" — 전용 /review 페이지를 별도 히스토리 항목(pushState)으로 띄운다.
  // 예전엔 분석 탭으로 이동시킨 뒤 그 안에서 AnalysisModal을 자동으로 열었지만, 결과·상대·
  // 타임클래스 같은 대국 메타데이터를 갖춘 완전한 리뷰 화면으로 대체한다 — 분석 보드 상태는
  // 건드리지 않는다(onOpenGame과 달리 setTab("analysis")을 호출하지 않음).
  const [reviewGame, setReviewGame] = useState(null);
  // (v0.7.3) 유산은 /review에서 만든다 — 같은 칸에 이미 있던 유산은 이력(legacyHistory)으로 밀어 두고 새 것으로 바꾼다.
  const saveLegacyFromReview = (kind, entry) => {
    // (v0.7.4) 게시물 추가 — 같은 수는 중복으로, 200개 이상이면 막는다. 결과({ ok, reason })를 리뷰 화면에 돌려준다.
    const r = addPost(profile.legacies, { ...entry, kind });
    if (r.ok) setProfile((p) => ({ ...p, legacies: r.map }));
    return r;
  };
  const legacyActions = {
    saved: savedLegacies,
    toggleSave: (item) => setSavedLegacies((l) => toggleSaved(l, item)),
    removeMine: (id) => setProfile((p) => ({ ...p, legacies: removePost(p.legacies, id) })),
    openPost: (link) => openLegacyPost(link),   // (v0.7.6) 소셜 피드·/user 소셜 섹션에서 유산 게시물 페이지 열기
  };
  // (v0.3.9 기능) 사용자 요청 — 내 프로필 카드가 더는 설정 탭에 상시 표시되지 않고, 헤더 드롭다운의
  // 화살표 버튼으로 여는 별도 "프로필 창"(ProfileWindow)이 됐다.
  const [profileWinOpen, setProfileWinOpen] = useState(false);
  // (v0.4.3 기능) 계정 센터(AccountCenterModal) — 다른 오버레이(프로필창·친구·채팅 등)와 같은
  // screens 패턴으로 뒤로가기와 맞물린다.
  const [accountCenterOpen, setAccountCenterOpen] = useState(false);
  // (v0.9.7, 사용자 요청) 의견 보내기 창. null이면 닫힘, { view: "send" | "list", id }이면 그 화면으로 연다. 설정 탭에 들어오기 전 탭을 "관련 화면"의 처음 값으로 쓴다.
  const [feedback, setFeedback] = useState(null);
  const openFeedback = (start) => { setFeedback(start); pushScreen("feedback"); };
  const closeFeedback = () => { setFeedback(null); popScreen("feedback"); };
  const feedbackTabRef = useRef(null);
  useEffect(() => { if (tab !== "set") feedbackTabRef.current = tab; }, [tab]);
  // (v0.4.6 기능, 사용자 요청) 로그아웃 상태로 친구 초대 링크를 열었을 때 설정 탭의 계정 박스를
  // 흔들어 로그인이 필요하다는 신호를 준다 — 매번 다른 값이어야 같은 tick이 연달아 와도(예: 같은
  // 링크를 두 번 클릭) useEffect가 다시 반응하므로 증가하는 카운터로 둔다.
  const [loginShakeTick, setLoginShakeTick] = useState(0);
  // (v0.2.9 기능 → v0.3.5 리뷰 티켓 제거) 게임 리뷰는 이제 제한 없이 몇 번이든 열 수 있다. 다만
  // "리뷰한 대국만" 필터(AccountChessStats)가 여전히 reviewUnlocked를 쓰므로, 리뷰를 열 때마다
  // reviewGameKey로 그 대국을 계속 기록은 해 둔다(순수 이력, 더는 아무것도 막거나 소비하지 않는다).
  const openReview = useCallback((rawGame) => {
    const game = normalizeReviewGame(rawGame);   // (v0.7.6, BUG-165) 수 목록이 moves에만 있는 대국(서버 공유 캐시·chess.com)도 연다
    // (v0.3.4 기능) FEN 모드 분석은 아직 한 수도 안 뒀어도(그 위치 자체를 분석) 열 수 있게 허용한다
    // — fenRoot가 있으면 sans가 비어 있어도 통과시킨다.
    if (!game || (!game.fenRoot && (!game.sans || !game.sans.length))) return;
    const key = reviewGameKey(game);
    if (key && !reviewUnlocked.has(key)) {
      setReviewUnlocked((prev) => { const n = new Set(prev); n.add(key); return n; });
    }
    // (v0.2.1) 리뷰를 연 경로(검색 모달·설정 탭 내 프로필·집중분석의 마스터 대국 등)를 그대로 유지한다 —
    // 예전엔 검색·친구 모달을 닫아 리뷰를 닫으면 그 원래 화면이 아니라 밑의 탭으로 튕겨 나갔다. 이제 그
    // 모달·오버레이(z-index 90/70)를 그대로 마운트해 두고 리뷰(z-index 300)로 덮기만 하므로, 리뷰를
    // 닫으면(뒤로가기) 곧장 그 경로로 되돌아간다.
    setReviewGame(game);
    // (v0.3.4 기능) 사용자 요청 — 리뷰 페이지 고유 URL. 식별자 계산(특히 PGN 분석 쪽 암호화)이
    // 비동기라 화면은 즉시 열되, 우선 예전과 같은 자리표시자("/review")를 히스토리에 쌓아
    // 뒤로가기/닫기가 곧바로 동작하게 하고, 식별자가 준비되면 그 자리를 실제 주소로 바꿔치기한다
    // (replaceState — 이 열기 동작 하나가 히스토리 항목 두 개를 만들지 않도록).
    try { if (window.location.pathname !== "/review") window.history.pushState({ review: true }, "", "/review"); } catch { }
    if (game.id && /^\d+$/.test(String(game.id))) reviewedGameShare(game.id, game).catch(() => { });   // chess.com 대국만(OpenChess 대국 ID pvp-·bot-는 이 공유 캐시 대상이 아님)
    reviewGameIdentifier(game).then((id) => {
      if (!id) return;
      try { window.history.replaceState({ review: true }, "", "/review/" + id); } catch { }
    });
  }, [reviewUnlocked]);
  const closeReview = useCallback(() => {
    // (버그 수정, 사용자 제보) 분석 탭·채팅창처럼 대국 메타데이터 없이 sans/fenRoot만으로 여는
    // 리뷰는 같은 수순을 다시 열기 쉬운데, 진입 애니메이션(introRevealDone/boardIntroDone)의
    // "이미 본 적 있음" sessionStorage 캐시는 순전히 그 수순/FEN만으로 키가 정해져 있어, 리뷰를
    // 닫았다가 다시 열어도(진짜 새로고침이 아닌데도) 그대로 "본 적 있음"으로 취급돼 애니메이션이
    // 재생되지 않았다 — chess.com 대국(reviewGameKey로 실제 대국 단위 고유 키를 쓰는 경로)에서는
    // 같은 대국을 매번 다시 열 일이 드물어 눈에 덜 띄었을 뿐, 구조는 동일한 문제였다. 리뷰를 실제로
    // 닫는 이 순간 그 키를 지워, "같은 리뷰를 보던 중 새로고침"(이 핸들러를 거치지 않으므로
    // sessionStorage가 그대로 남아 정상적으로 이어본다)과 "닫고 다시 열기"(항상 처음부터 다시
    // 재생)를 구조적으로 구분한다.
    setReviewGame((prev) => {
      if (prev) { const k = reviewStorageKey(prev); if (k) { try { window.sessionStorage.removeItem(k); } catch { } } }
      return null;
    });
    try { if (window.location.pathname.startsWith("/review")) window.history.back(); } catch { }
  }, []);
  const onOpenGameAnalyze = useCallback((game) => openReview(game), [openReview]);
  // (사용자 요청) PLAY — 봉과 직접 대국하는 전용 페이지(/play). 학습 탭 보드 밑 PLAY 버튼이 지금
  // 보드에 입력된 포지션(sans·fenRoot)을 시드로 넘겨 이 페이지를 연다. /play로 직접 들어오면(주소창에
  // 직접 입력·새로고침) seed 없이 표준 시작 위치로 연다(아래 딥링크 resolver에서 처리).
  const [playGame, setPlayGame] = useState(null); // { sans, fenRoot } | null
  // (v0.8.3, BUG-237) PlayPage는 플레이 탭을 떠나도 진행 중인 대국을 지키려고 playGame을 그대로 둔 채 display:none으로 숨긴다 — 그래서 "playGame이 있다"는
  //  "플레이 화면이 보인다"가 아니다. 예전엔 분석 탭 실시간 엔진을 !playGame으로 막아, 플레이 탭에 한 번 다녀오면 분석 탭 엔진이 새로고침 전까지 꺼졌다.
  //  플레이 화면이 실제로 보이는지는 반드시 이 값으로 판단한다(scripts/check-engine-health.mjs가 확인).
  const playVisible = !!playGame && tab === "store";
  // (v0.5.0 기능, 사용자 요청) 다른 탭에 있는 동안 전역 알람 박스에서 미니게임(좌표 인지 게임·
  // 나이트 경주) 친구 도전장을 수락하면, 이미 매칭된 대국을 PlayPage의 "스페셜" 화면으로 넘겨준다.
  const [specialResume, setSpecialResume] = useState(null); // { gameType, game } | null
  // (v0.5.0 리디자인, 사용자 요청) PlayPage가 더 이상 화면을 통째로 덮는 오버레이가 아니라 다른
  // 탭과 똑같이 <main> 안에서 "플레이" 탭(store)일 때만 그려지는 콘텐츠가 됐으므로, 친구 도전장
  // 수락처럼 어느 탭에 있든 곧장 openPlay를 부르는 진입 경로들도 이제 반드시 함께 탭을 "store"로
  // 옮겨야 그 자리에서 실제로 보인다(예전엔 오버레이라 탭 값과 무관하게 항상 맨 위에 떴다).
  const openPlay = useCallback((seed) => {
    setSearchOpen(false); setFriendsOpen(false);
    setPlayGame(seed || { sans: [], fenRoot: null });
    setTab("store"); urlTabRef.current = "store";
    try { if (!window.location.pathname.startsWith("/play")) window.history.pushState({ play: true }, "", "/play"); } catch { }
  }, []);
  // (v0.5.7, BUG-024) 수락·입장한 실시간 대전을 게임 종류에 맞는 화면으로 연다 — 체스는 PlayPage가 이어받고(resumePvpGame),
  // 미니게임은 플레이 탭의 스페셜 화면이 이어받는다(specialResume). 예전엔 채팅 카드가 항상 체스 쪽으로만 열어, 미니게임 도전장을
  // 채팅에서 수락하면 체스 대국 화면에 미니게임 대전이 물려 엉뚱하게 동작했다. 대전을 여는 모든 경로는 이 함수 하나를 쓴다.
  const enterPvpGame = useCallback((g) => {
    if (!g) return;
    setChatsOpen(false);
    if (PLAY_PVP_GAMES.some((x) => x.gameType === g.game_type)) { setSpecialResume({ gameType: g.game_type, game: g }); openPlay({ sans: [], fenRoot: null }); }
    else openPlay({ sans: [], fenRoot: null, resumePvpGame: g });
  }, [openPlay]);
  const closePlay = useCallback(() => {
    setPlayGame(null);
    try { if (window.location.pathname.startsWith("/play")) window.history.back(); } catch { }
  }, []);
  // (v0.5.0 개편, 사용자 요청) 상점 탭 → 플레이 탭 — 이 탭으로 처음 전환될 때 분석 탭의 PLAY 버튼과 완전히 같은 진입 경로(openPlay)로 대국 설정 화면을 연다.
  // (v0.6.9) 예전에는 그 화면 밑에 스킨 상점을 이어 붙였지만, 스킨 구매·장착·뽑기는 도감 탭 스킨 페이지로 일원화하고 플레이 탭의 스킨 UI는 모두 지웠다.
  // playGame이 이미 있으면(진행 중인 대국을 두고 다른 탭에 갔다가 돌아온 경우, 또는 도전장 수락처럼 openPlay가 직접 이 탭으로 이미 옮겨 둔 경우) 건너뛴다.
  useLayoutEffect(() => { if (tab === "store" && !playGame && !winPage) openPlay({ sans: [], fenRoot: null }); }, [tab, playGame, openPlay, winPage]);
  // (사용자 요청) /play에서 봇이 아닌 실시간 상대와 결과 없이 대국이 진행 중인지 — PlayPage가 렌더마다
  // 최신값을 알려준다(popstate 핸들러가 컴포넌트 밖에서도 읽어야 해서 상태 대신 ref로 둔다).
  const pvpPlayActiveRef = useRef(false);
  const onPvpActiveChange = useCallback((v) => { pvpPlayActiveRef.current = v; }, []);
  // "nav"면 브라우저 뒤로가기가 이미 주소를 옮긴 걸 pushState로 되돌려 둔 상태(확인 후 history.back()으로
  // 마저 나간다), "button"이면 헤더의 닫기 버튼을 눌러 들어온 요청(확인 후 closePlay()를 그대로 부른다).
  const pendingPlayExitRef = useRef(null);
  const [playExitConfirmOpen, setPlayExitConfirmOpen] = useState(false);
  const requestClosePlay = useCallback(() => {
    if (pvpPlayActiveRef.current) { pendingPlayExitRef.current = "button"; setPlayExitConfirmOpen(true); return; }
    closePlay();
  }, [closePlay]);
  const confirmPlayExit = useCallback(() => {
    setPlayExitConfirmOpen(false);
    if (pendingPlayExitRef.current === "nav") { pendingPlayExitRef.current = "confirmed"; try { window.history.back(); } catch { } }
    else { pendingPlayExitRef.current = null; closePlay(); }
  }, [closePlay]);
  const cancelPlayExit = useCallback(() => {
    setPlayExitConfirmOpen(false);
    pendingPlayExitRef.current = null;
  }, []);
  const onOpenPuzzle = useCallback(async (pzId, fallback) => {
    // (v0.1.0) 유저 검색·친구 프로필(공개 프로필의 "푼 퍼즐" 카드)에서도 이 함수로 진입하므로,
    // onOpenGame과 같은 방식으로 열려 있던 모달을 닫고 퍼즐 탭으로 이동시킨다.
    // (버그 수정, 사용자 제보) "푼 퍼즐" 카드를 눌러도 아무 반응이 없어 보이던 문제 — 아래서
    // setTab("puzzle")·setPuzzleActive로 퍼즐 탭 화면 자체는 실제로 바뀌지만, 그 카드를 보여주고
    // 있던 프로필 오버레이(전체 화면 UserProfilePage·ProfileWindow)가 그 위에 그대로 덮인 채 남아
    // 있어 화면상으로는 아무것도 안 바뀐 것처럼 보였다 — searchOpen·friendsOpen처럼 이 함수가
    // 여닫는 모달 목록에 이 둘도 추가한다.
    setSearchOpen(false); setFriendsOpen(false); setProfileWinOpen(false);
    setViewedProfileMid(null); setViewedProfileAutoInvite(false);
    setTab("puzzle");
    let pz = await puzzleFetch(puzzleNo(pzId));   // (기능2) 서버(전역)에서 조회 — 생성자 무관
    if (!pz) pz = fallback || null;               // 서버에 아직 없으면 방금 만든 것
    if (pz) setPuzzleActive(pz);
  }, []);
  // (v0.9.0, 사용자 요청) 학습 탭 추가 학습의 "풀기" — 퍼즐 탭에서 풀고, 닫는 순간(✕·뒤로가기 모두) 학습 탭의 같은 자리로 돌아간다.
  //  주소는 학습 탭 위에 퍼즐 주소가 하나 쌓여 있으므로 PuzzleTab의 closeActive(history.back)가 그대로 /learn으로 되돌린다. 그 전에 탭을 먼저 바꿔 퍼즐 목록이 번쩍이지 않게 한다.
  const studyReturnRef = useRef(false);
  const onOpenStudyPuzzle = useCallback((pz) => { studyReturnRef.current = true; setTab("puzzle"); setPuzzleActive(pz); }, [setTab]);
  useLayoutEffect(() => {
    if (puzzleActive || !studyReturnRef.current || analysisFocus || savedPuzzleRef.current) return;   // 집중 분석을 다녀오는 동안(savedPuzzleRef)은 퍼즐이 잠시 비어 있을 뿐이다
    studyReturnRef.current = false;
    if (tab === "puzzle") { setTab("learn"); urlTabRef.current = "learn"; }
  }, [puzzleActive, tab, analysisFocus, setTab]);
  // (v0.4.4 기능, 사용자 요청) 집중 분석에서 "퍼즐 만들기"를 누르면 바로 퍼즐 카드로 들어가는 대신
  // 퍼즐 탭의 퍼즐 마법사 화면으로 이동시키고, 그 자리에서 곧장 원하는 수까지 자동으로 채워준다
  // (PuzzleTab이 puzzleWizardSeed를 소비하고 나면 null로 되돌려 재진입 시 중복 실행을 막는다).
  const [puzzleWizardSeed, setPuzzleWizardSeed] = useState(null);
  const onOpenPuzzleWizard = useCallback((seed) => {
    setSearchOpen(false); setFriendsOpen(false);
    setTab("puzzle");
    setPuzzleWizardSeed(seed);
  }, []);
  // (v0.2.0 기능2) 오늘의 퍼즐 — 순수 함수라 매 렌더 다시 계산해도 무방(자정 지나 날짜가
  // 바뀌면 자연히 다음 퍼즐로 넘어간다). 알림 팝업의 "풀러 가기"에서도 그대로 재사용한다.
  const todayPuzzle = useDailyPuzzle(engine);
  const openDailyPuzzle = useCallback(() => {
    setSearchOpen(false); setFriendsOpen(false);
    setTab("puzzle");
    if (todayPuzzle) setPuzzleActive(todayPuzzle);
  }, [todayPuzzle]);
  // (v0.2.2 UI#4) '오늘의 퍼즐 풀기' 고정 퀘스트 — 오늘의 퍼즐(todayPuzzle)을 풀면(solved에 그 id가
  // 들어오면) 완료 처리하고 코인을 1회 지급한다. 퍼즐 카운트 퀘스트와 같은 방식(claimQuestCoins가
  // 중복 지급을 막음).
  useEffect(() => {
    if (!dailyQuest || dailyQuest.date !== todayStr() || !todayPuzzle) return;
    if (solved.has(todayPuzzle.id)) claimQuestCoins("dailypuzzle", 10);
  }, [dailyQuest && dailyQuest.date, todayPuzzle && todayPuzzle.id, solved, claimQuestCoins, rewardTick]);
  // (신규 기능, 사용자 요청) 일일 퍼즐 스트릭 — 오늘의 퍼즐을 풀면 그 즉시(위 코인 지급과 같은
  // 조건) 연속 일수를 갱신한다. lastDate가 이미 오늘이면(재방문·재렌더) 중복 집계하지 않고, 어제였으면
  // 이어서 +1, 그 외(하루 이상 건너뜀·최초 기록)면 1로 리셋한다. best는 count가 끊겨도 그대로 남아
  // 배지(STREAK_BADGES) 판정 기준이 된다.
  useEffect(() => {
    if (!dailyQuest || dailyQuest.date !== todayStr() || !todayPuzzle) return;
    if (!solved.has(todayPuzzle.id)) return;
    const t = todayStr();
    setDailyPuzzleStreak((s) => {
      if (s.lastDate === t) return s;
      const yesterday = todayStr(new Date(Date.now() - 24 * 3600e3));
      const count = s.lastDate === yesterday ? s.count + 1 : 1;
      return { count, best: Math.max(s.best || 0, count), lastDate: t, v: DAILY_STREAK_EMPTY.v };
    });
  }, [dailyQuest && dailyQuest.date, todayPuzzle && todayPuzzle.id, solved]);
  // (v0.8.4, 사용자 요청) 연속 출석: 저장된 진행을 다 불러온 뒤(loaded, 로그인 계정은 서버 값까지) 오늘(KST) 몫을 1회 더한다.
  //  출석 기록이 아직 없는 계정은 예전 헤더 숫자(일일 퍼즐 연속)를 이어받는다. 이 기기에서 오늘 처음이면 전체 화면 애니메이션을 띄운다.
  //  자정을 넘겨 켜 둔 채이거나 다시 화면으로 돌아오면(attendDay 갱신) 그날 몫을 다시 판단한다.
  const [attendDay, setAttendDay] = useState(() => todayStr());
  const [attendCelebrate, setAttendCelebrate] = useState(null);
  const [attendIgnite, setAttendIgnite] = useState(0);
  useEffect(() => {
    const sync = () => { if (document.visibilityState !== "hidden") setAttendDay(todayStr()); };
    const iv = setInterval(sync, 60e3);
    document.addEventListener("visibilitychange", sync);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", sync); };
  }, []);
  // (v0.9.0, 앱) 일일 퍼즐 알림 — 앱을 켜거나 돌아올 때, 퍼즐을 풀었을 때, 설정을 바꿨을 때 다시 예약한다(이미 푼 날은 울리지 않게).
  useEffect(() => {
    if (!loaded || !isNativeApp()) return;
    const sync = () => { if (document.visibilityState !== "hidden") syncReminders({ streak: dailyPuzzleStreak, dayOf: todayStr }); };
    sync();
    window.addEventListener(REMINDER_EVENT, sync); document.addEventListener("visibilitychange", sync);
    return () => { window.removeEventListener(REMINDER_EVENT, sync); document.removeEventListener("visibilitychange", sync); };
  }, [loaded, dailyPuzzleStreak]);
  // 알림을 누르면 오늘의 퍼즐을 연다. 앱이 꺼져 있었거나 날짜가 바뀐 직후면 퍼즐이 준비될 때까지 기다린다. 사람과 대국 중이면 화면을 옮기지 않는다.
  const [reminderTapped, setReminderTapped] = useState(false);
  useEffect(() => listenReminderTap(() => { if (!pvpPlayActiveRef.current) setReminderTapped(true); }), []);
  useEffect(() => {
    if (!reminderTapped || !loaded || !todayPuzzle) return;
    setReminderTapped(false);
    setReviewGame(null); setViewedProfileMid(null); setViewedProfileAutoInvite(false); setAnalysisFocus(null);
    if (switchTabRef.current) switchTabRef.current("puzzle", "/social");
    openDailyPuzzle(); closePuzzleNotice(false);
  }, [reminderTapped, loaded, todayPuzzle, openDailyPuzzle, closePuzzleNotice]);
  // (v0.9.0, 앱) 채팅·친구·대국 알림 — 로그인한 계정으로 이 폰을 등록하고 로그아웃하면 지운다. 앱으로 돌아오면(폰 설정에서 권한을 켜고 왔을 수 있다) 다시 맞춘다.
  useEffect(() => {
    if (!loaded || !isNativeApp()) return;
    const sync = () => { if (document.visibilityState !== "hidden") { clearDeliveredPush(); if (netUid || !loadRefresh()) syncPush(netUid); } };   // 저장된 로그인이 남아 있으면(연결이 없어 아직 못 되살림) 지우지 않는다
    sync();
    window.addEventListener(PUSH_PREF_EVENT, sync); window.addEventListener("online", sync); document.addEventListener("visibilitychange", sync);
    return () => { window.removeEventListener(PUSH_PREF_EVENT, sync); window.removeEventListener("online", sync); document.removeEventListener("visibilitychange", sync); };
  }, [loaded, netUid]);
  useEffect(() => { if (netUid && (friendsOpen || chatsOpen)) askPushOnce(); }, [netUid, friendsOpen, chatsOpen]);
  // 알림을 누르면 그 대화·친구 요청·대국으로 간다. 앱이 꺼져 있었으면 로그인이 되살아날 때까지 기다린다. 대국 중이거나 다른 계정에 온 알림이면 옮기지 않는다.
  const [pushTapped, setPushTapped] = useState(null);
  useEffect(() => listenPushTap((x) => { if (!pvpPlayActiveRef.current) setPushTapped(x); }), []);
  useEffect(() => {
    if (!pushTapped || !loaded || !netUid) return;
    const { kind, uid: to, sender, ref } = pushTapped;
    setPushTapped(null);
    if (to !== uid) return;
    if (kind === "feedback_reply") openFeedback({ view: "list", id: ref });
    else if (kind === "chat" || kind === "invite") {
      if (!dockOn) { setFriendsOpen(false); setChatStart((s) => ({ name: sender, n: s.n + 1 })); setChatsOpen(true); pushScreen("chats"); return; }
      userProfile(sender).then((r) => { if (r) dock.open({ id: "chat:" + r.id, type: "chat", uid: r.id, username: r.username, photo: (r.pub && r.pub.photo) || null }); }).catch(() => { });
    } else if (kind === "invite_accepted") {
      if (ref) sbSelect("pvp_games?id=eq." + ref + "&status=eq.active&select=*").then((rows) => { if (rows && rows[0]) enterPvpGame(rows[0]); }).catch(() => { });
    } else if (dockOn) dock.open({ id: "friends", type: "friends" });
    else { setChatsOpen(false); setFriendsStart((s) => ({ tab: kind === "friend_request" ? "requests" : "friends", n: s.n + 1 })); setFriendsOpen(true); pushScreen("friends"); }
  }, [pushTapped, loaded, netUid]);   // eslint-disable-line react-hooks/exhaustive-deps
  //  (v0.8.4) 로그인했으면 서버(attend_check_in)가 출석한 날을 기록하고 연속 일수를 세며, 7일째마다 OC 나이트 코인을 지급한다(금액·날짜를 클라이언트가 정하지 않음).
  //  서버를 못 쓰면(오프라인·SQL 반영 전) 이 기기 기록으로 센다(보상 없음). 게스트는 늘 이 기기 기록.
  const attendInflightRef = useRef("");
  const celebrateOnce = (day, v) => {
    let seen = null;
    try { seen = window.localStorage.getItem(ATTEND_CELEBRATE_KEY); } catch { }
    if (seen === day) return;
    // (v0.8.8) 전용 페이지(/chat 등)에서는 출석만 세고 연출은 미뤄 뒀다가, 그날 보통 화면을 처음 열 때 띄운다.
    if (winPageRef.current) { try { window.localStorage.setItem(ATTEND_CELEBRATE_KEY + "_wait", JSON.stringify({ day, v })); } catch { } return; }
    try { window.localStorage.setItem(ATTEND_CELEBRATE_KEY, day); window.localStorage.removeItem(ATTEND_CELEBRATE_KEY + "_wait"); } catch { }
    setAttendCelebrate({ ...v, today: day });
  };
  useEffect(() => {
    if (!loaded || winPage) return;
    try { const w = JSON.parse(window.localStorage.getItem(ATTEND_CELEBRATE_KEY + "_wait") || "null"); if (w && w.day === attendDay && w.v) celebrateOnce(w.day, w.v); } catch { }
  }, [loaded, winPage, attendDay]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loaded || attendStreak.lastDate === attendDay) return;
    const local = () => {
      const r = attendTick(attendStreak, attendDay, dailyPuzzleStreak);
      setAttendStreak(r.next);
      if (r.ticked && !attendFirstEver(attendStreak, r.next)) celebrateOnce(attendDay, { from: r.from, to: r.next.count, gainCoins: 0 });
    };
    if (offlineAcct) return;   // 연결 없이 켠 계정: 이 기기에서 먼저 세면 서버의 출석과 보상이 빠진다. 연결된 뒤 서버가 센다
    if (!netUid) { local(); return; }
    const key = uid + ":" + attendDay;
    if (attendInflightRef.current === key) return;
    attendInflightRef.current = key;
    attendCheckIn().then((e) => {
      if (!e || typeof e.streak !== "number" || !e.day) { local(); return; }
      applyEconomyRef.current(e);
      const to = Math.max(1, e.streak | 0);
      const next = normalizeAttend({ count: to, best: Math.max(e.best | 0, to), lastDate: e.day });
      setAttendStreak(next);
      if (e.first && !attendFirstEver(attendStreak, next)) celebrateOnce(e.day, { from: to - 1, to, gainCoins: Number(e.gainCoins) || 0 });
    }).catch(() => local());
  }, [loaded, attendDay, attendStreak, dailyPuzzleStreak, netUid]);   // eslint-disable-line react-hooks/exhaustive-deps
  // (v0.8.5, 사용자 요청) 헤더 연속 출석을 누르면 퍼즐 탭 대신 연속 출석 애니메이션을 다시 띄운다(어제 값 → 오늘 값 연출 그대로, 보상 표시 없음).
  const openAttendCelebrate = () => {
    const to = attendShown(attendStreak, attendDay);
    if (to < 1) return;
    setAttendCelebrate({ from: to - 1, to, gainCoins: 0, today: attendDay });
  };
  const joining = !!needUser || consentNeeded;   // (v0.9.2, BUG-346) 아이디 설정과 동의가 끝날 때까지 출석·공지·일일 퍼즐 창을 미룬다
  const closeAttendCelebrate = useCallback(() => { setAttendCelebrate(null); setAttendIgnite((n) => n + 1); }, []);
  // (v0.1.0) 채팅의 퍼즐 공유 카드 "풀러 가기" — 그 번호의 퍼즐을 서버에서 불러와 곧장 퍼즐 풀이
  // 화면으로 이동하고, 이 퍼즐을 푸는 동안 얻는 XP의 10%를 공유해 준 친구와 내가 함께 더 받도록 출처를 기록한다.
  const onOpenSharedPuzzle = useCallback(async (m) => {
    if (!m || m.puzzle_no == null) return;
    const pz = await puzzleFetch(m.puzzle_no);
    if (!pz) return;
    setSearchOpen(false); setFriendsOpen(false); setChatsOpen(false);
    setTab("puzzle");
    setPuzzleActive(pz);
    setShareReferral({ msgId: m.id, no: m.puzzle_no, fromUid: m.from_uid });
  }, []);
  // (v0.3.4 기능) 사용자 요청 — 채팅의 리뷰 공유 카드 "리뷰 보기" — review_id(reviewGameIdentifier가
  // 만든 딥링크 식별자)를 resolveReviewIdentifier로 복원해 곧장 리뷰 화면을 연다. chess.com 대국은
  // 서버 캐시(reviewed_games)까지 한 번 더 거쳐야 하므로 실패할 수 있다(보낸 사람이 아직 그 대국을
  // 캐시에 올린 적 없는 경우) — 실패하면 조용히 무시한다(ChatPanel이 이미 카드에 "불러올 수 없어요"로
  // 표시해 뒀다).
  const onOpenSharedReview = useCallback(async (m) => {
    if (!m || m.review_id == null) return;
    const resolved = await resolveReviewIdentifier(m.review_id);
    if (!resolved) return;
    if (resolved.kind === "chesscom") {
      const cached = await reviewedGameFetch(resolved.ccId);
      if (cached) openReview(cached);
    } else {
      openReview(resolved.game);
    }
  }, [openReview]);
  // (사용자 요청) 채팅 리뷰 공유 카드의 금색 검색 버튼 — 리뷰 페이지 대신 학습 탭으로 이동해 그
  // 기보를 보드에 그대로 입력한다(onOpenGame과 동일한 경로). 위 onOpenSharedReview와 같은 방식으로
  // review_id를 복원하되, chess.com 대국 객체는 필드명이 .moves, PGN/FEN 객체는 .sans라 그 차이를
  // 여기서 흡수한다.
  const onOpenSharedReviewOnBoard = useCallback(async (m) => {
    if (!m || m.review_id == null) return;
    const resolved = await resolveReviewIdentifier(m.review_id);
    if (!resolved) return;
    const game = resolved.kind === "chesscom" ? await reviewedGameFetch(resolved.ccId) : resolved.game;
    if (!game) return;
    const moves = game.moves || game.sans;
    if (moves && moves.length) onOpenGame(moves);
  }, [onOpenGame]);
  useEffect(() => { if (!puzzleActive || puzzleActive.isDaily) return; setPuzzles((prev) => prev.some((x) => x.id === puzzleActive.id) ? prev : ((deletedPuzzles.has(puzzleActive.id) && !solved.has(puzzleActive.id)) ? prev : [...prev, puzzleActive])); }, [puzzleActive]);   // (UX3) 열어본 퍼즐은 로컬 탭에 추가
  // (v0.1.0) 다른 퍼즐을 열거나(일반 탐색) 퍼즐 창을 닫으면 공유 출처를 지운다 — 공유로 들어온 그
  // 퍼즐을 실제로 풀고 있는 세션에서만 보상이 나가도록 좁힌다.
  useEffect(() => { setShareReferral((r) => (r && puzzleActive && r.no === puzzleNo(puzzleActive.id)) ? r : null); }, [puzzleActive]);
  // (v0.3.4 기능) 사용자 요청 — 퍼즐 풀이 창 고유 URL(openchess.kr/(퍼즐 번호)-(라인 번호)). 처음 열
  // 때(아직 퍼즐 URL이 아닐 때)는 pushState로 새 히스토리 항목을 쌓아 뒤로가기로 닫을 수 있게 하고,
  // 이미 같은 퍼즐을 보고 있는 동안 라인만 바뀌면(PuzzleSolver의 onLineChange) replaceState로
  // 항목을 늘리지 않고 그 자리만 갱신한다.
  const onPuzzleLineChange = useCallback((lineNo) => {
    if (!puzzleActive) return;
    const path = "/puzzle/" + puzzleNo(puzzleActive.id) + "-" + lineNo;
    try {
      if (/^\/puzzle\/\d{6}-\d+$/.test(window.location.pathname)) window.history.replaceState({ puzzle: true }, "", path);
      else window.history.pushState({ puzzle: true }, "", path);
    } catch { }
  }, [puzzleActive]);
  // (v0.3.4 기능) 딥링크(/(퍼즐 번호)-(라인 번호))로 열 라인 — puzzleActive와 번호가 일치할 때만
  // PuzzleTab에 내려준다(다른 퍼즐을 열면 자연히 무시된다, 별도 소비 처리 불필요).
  const puzzleTargetLineNo = (puzzleActive && puzzleTargetLine && puzzleTargetLine.no === puzzleNo(puzzleActive.id)) ? puzzleTargetLine.lineNo : null;
  // (v0.3.4 기능) 사용자 요청 — 앱이 처음 뜰 때(또는 새로고침) 주소가 /review(/(식별자)) 또는
  // /(퍼즐 번호)-(라인 번호) 형태면 그 리뷰·퍼즐을 실제로 되살린다. openReview/onOpenPuzzle이 모두
  // 정의된 뒤라야 호출할 수 있어 이 컴포넌트 마지막 부분에 둔다. 실패하면(식별자가 깨졌거나, 아직
  // 아무도 공유한 적 없는 chess.com 대국이거나) 조용히 /analysis로 되돌린다(예전과 같은 안전한 기본값).
  // (v0.3.5 버그 수정) loaded를 기다리지 않고 마운트 즉시 실행했더니, 이 effect의 deps가 []이라
  // 클로저로 캡처한 openReview가 항상 "최초 렌더 시점"의 것(reviewUnlocked=빈 Set — 아직 로컬/계정
  // 복원 전 기본값)으로 고정됐다. 복원이 끝난 뒤(loaded)에만 실행되도록 바꿔, 그 시점 렌더의 최신
  // openReview를 쓰게 한다.
  useEffect(() => {
    if (typeof window === "undefined" || !loaded) return;
    const path = window.location.pathname;
    (async () => { try {
      // (v0.4.4 기능, 사용자 요청) /user/<MID>(+ ?invite=friend) 딥링크 — 처음 이 주소로 들어와도
      // (예: 친구 초대 링크를 처음 클릭) 그 프로필 페이지가 곧장 열린다.
      const userMatch = /^\/user\/([A-Za-z]{5}[0-9]{4})$/.exec(path);
      if (userMatch) {
        const mid = userMatch[1].toUpperCase();
        let invite = false;
        try { invite = new URLSearchParams(window.location.search).get("invite") === "friend"; } catch { }
        // (버그 수정, 사용자 요청) 로그아웃 상태로 초대 링크를 열면 프로필 페이지의 자동 친구 요청
        // (autoInvite)이 애초에 로그인 없이는 아무 일도 못 해 조용히 아무 반응 없는 페이지만 보여줬다
        // — 로그인부터 하라는 신호를 명확히 주기 위해, 로그아웃 상태에서는 프로필 페이지 대신 설정
        // 탭으로 보내고 그 안의 계정 박스(로그인 유도 카드)를 흔들어 눈에 띄게 한다.
        if (invite && !user) {
          setTab("set");
          setLoginShakeTick((t) => t + 1);
          try { window.history.replaceState(null, "", "/"); } catch { }
          return;
        }
        setViewedProfileMid(mid);
        setViewedProfileAutoInvite(invite);
        return;
      }
      const puzzleMatch = /^\/puzzle\/(\d{6})-(\d+)$/.exec(path);
      if (puzzleMatch) {
        const no = parseInt(puzzleMatch[1], 10), lineNo = parseInt(puzzleMatch[2], 10);
        const data = await puzzleFetch(no);
        if (!data) { try { window.history.replaceState(null, "", "/analysis"); } catch { } return; }
        setPuzzleTargetLine({ no, lineNo });
        setTab("puzzle");
        setPuzzleActive(data);
        return;
      }
      if (path === "/review" || path.startsWith("/review/")) {
        const idRaw = path === "/review" ? null : path.slice("/review/".length);
        const resolved = idRaw ? await resolveReviewIdentifier(idRaw) : null;
        if (!resolved) { try { window.history.replaceState(null, "", "/analysis"); } catch { } return; }
        if (resolved.kind === "chesscom") {
          const cached = await reviewedGameFetch(resolved.ccId);
          if (!cached) { try { window.history.replaceState(null, "", "/analysis"); } catch { } return; }
          openReview(cached);
        } else {
          openReview(resolved.game);
        }
        return;
      }
      if (path === "/play" || /^\/play\/[a-z]+\/?$/.test(path)) { setPlayGame({ sans: [], fenRoot: null }); setTab("store"); urlTabRef.current = "store"; return; }   // (v0.8.0) /play/<모드>는 PlayPage가 그 화면을 연다
    } finally { setDeepLinkPending(false); } })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loaded가 false→true로 바뀌는 최초 진입 주소만 본다(그 뒤의 pushState/replaceState는 이 앱 자신이 하는 것이라 다시 해석할 필요가 없고, openReview/onOpenPuzzle 등은 매번 최신 클로저를 쓰면 충분해 deps에 넣지 않는다).
  }, [loaded]);

  return (
    <EngineContext.Provider value={engine}>
    <LegacyActionsCtx.Provider value={legacyActions}>
    <SkinContext.Provider value={skinValue}>
    <MinigamePrefsContext.Provider value={mgPrefs}><VisualPrefsContext.Provider value={visualPrefs}>
    <div className="oc-app-in" style={{ minHeight: "100vh", background: "transparent", fontFamily: SITE_FONT }}>
      {/* (v0.7.5 새로고침 UX) 딥링크가 풀릴 때까지 엉뚱한 탭이 비치지 않게 덮는 불러오는 중 화면 */}
      {deepLinkPending && <div role="status" aria-live="polite" style={{ position: "fixed", inset: 0, zIndex: 250, background: "radial-gradient(120% 90% at 50% 0%, #2E1B10, #120904)", display: "flex", alignItems: "center", justifyContent: "center", color: T.brassHi, fontSize: 13, fontWeight: 800, fontFamily: SITE_FONT, letterSpacing: ".04em" }}>{t("불러오는 중…")}</div>}
      {/* (17차) 버튼 각진 클리핑(geo-cut)과 카드 모서리 금색 삼각형(geo-card) 장식은 제거하고,
          버튼은 원래의 둥근 모서리로 복구. */}
      <style>{"button{transition:transform .08s ease, box-shadow .08s ease} button:not(:disabled):active{transform:scale(.94)} @keyframes lockpop{0%{transform:scale(.6);opacity:0}50%{transform:scale(1.1)}100%{transform:scale(1);opacity:1}} @keyframes xpStarPop{0%{transform:scale(.3) rotate(-20deg);opacity:0}35%{transform:scale(1.25) rotate(10deg);opacity:1}55%{transform:scale(1) rotate(0deg);opacity:1}100%{transform:translateY(-34px) scale(.85);opacity:0}} @keyframes questclear{0%{transform:scale(1)}30%{transform:scale(1.035);box-shadow:0 0 0 3px rgba(120,200,120,.55)}70%{transform:scale(1);box-shadow:0 0 0 6px rgba(120,200,120,0)}100%{transform:scale(1);box-shadow:none}} @keyframes dotbounce{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-4px)}} @keyframes dotbounceSm{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-2.5px)}} @keyframes dotbounceBadge{0%,60%,100%{transform:translateY(25%)}30%{transform:translateY(-85%)}} @keyframes lineShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-3px)}40%{transform:translateX(3px)}60%{transform:translateX(-2.5px)}80%{transform:translateX(2px)}} @keyframes hintPieceWobble{0%,100%{transform:rotate(0deg)}20%{transform:rotate(-9deg)}45%{transform:rotate(7deg)}70%{transform:rotate(-5deg)}90%{transform:rotate(3deg)}} @keyframes hintSquarePulse{0%,100%{opacity:.45;transform:scale(1)}50%{opacity:1;transform:scale(1.04)}} @keyframes hintSquarePop{0%{opacity:0;transform:scale(.5)}40%{opacity:1;transform:scale(1.1)}100%{opacity:0;transform:scale(1)}} @keyframes condPop{0%{opacity:0;transform:scale(.85)}15%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0}} .dex-current-line{animation:dexCurrentFlow .5s linear infinite} @keyframes dexCurrentFlow{to{stroke-dashoffset:-24}} .gm-board-shine{position:absolute;inset:0;border-radius:4px;overflow:hidden;pointer-events:none;z-index:4} .gm-board-shine::before{content:\"\";position:absolute;top:-40%;left:0;width:42%;height:180%;background:linear-gradient(105deg,transparent 0%,rgba(255,255,255,.05) 32%,rgba(255,255,255,.42) 50%,rgba(255,255,255,.05) 68%,transparent 100%);filter:blur(2px);transform:translateX(-140%) rotate(8deg);animation:gmBoardShine 5s ease-in-out infinite} @keyframes gmBoardShine{0%{transform:translateX(-140%) rotate(8deg)}55%{transform:translateX(240%) rotate(8deg)}100%{transform:translateX(240%) rotate(8deg)}} .dex-surge-line{animation:dexCurrentFlow .5s linear infinite, dexSurgeGlow 1.3s ease-out} @keyframes dexSurgeGlow{0%{filter:drop-shadow(0 0 7px rgba(212,162,58,.95))}55%{filter:drop-shadow(0 0 5px rgba(212,162,58,.75))}100%{filter:drop-shadow(0 0 0 rgba(212,162,58,0))}} .dex-surge-node{animation:dexNodeSurge 1.2s ease-out} @keyframes dexNodeSurge{0%{box-shadow:0 0 0 0 rgba(212,162,58,0)}22%{box-shadow:0 0 15px 2px rgba(212,162,58,.9);border-color:#D4A23A}100%{box-shadow:0 0 0 0 rgba(212,162,58,0)}} .dex-chip-surge{animation:dexChipSurge 1.2s ease-out} @keyframes dexChipSurge{0%{transform:scale(1)}16%{transform:scale(1.13)}100%{transform:scale(1)}} .dex-intro-node{animation:dexIntroNode .55s cubic-bezier(.2,.8,.3,1.15) both} @keyframes dexIntroNode{0%{opacity:0;transform:scale(.35)}100%{opacity:1;transform:scale(1)}} .dex-intro-line{stroke-dasharray:1;animation:dexIntroDraw .6s ease-out both} @keyframes dexIntroDraw{0%{stroke-dashoffset:1}100%{stroke-dashoffset:0}} .dex-intro-fade{animation:dexIntroFade .6s ease-out both} @keyframes dexIntroFade{0%{opacity:0}100%{opacity:1}} @keyframes kwMarquee{from{transform:translateX(0)}to{transform:translateX(calc(-1 * var(--kw-period)))}} .mt-appear{animation:mtAppear .45s ease-out both} @keyframes mtAppear{0%{opacity:0;transform:translateY(7px)}100%{opacity:1;transform:translateY(0)}} @keyframes questRaySpin{to{transform:translate(-50%,-50%) rotate(360deg)}} @keyframes questGlowPulse{0%,100%{box-shadow:inset 0 1px 2px rgba(255,255,255,.5), inset 0 -3px 6px rgba(0,0,0,.25), 0 4px 16px -2px rgba(0,0,0,.5), 0 0 0 0 rgba(243,223,174,.5)}50%{box-shadow:inset 0 1px 2px rgba(255,255,255,.5), inset 0 -3px 6px rgba(0,0,0,.25), 0 4px 16px -2px rgba(0,0,0,.5), 0 0 0 9px rgba(243,223,174,0)}} @keyframes questConfettiFall{0%{transform:translateY(-8px) rotate(0deg);opacity:0}12%{opacity:1}100%{transform:translateY(96px) rotate(300deg);opacity:0}} @keyframes questBadgePop{0%{transform:scale(0) rotate(-8deg)}60%{transform:scale(1.15) rotate(3deg)}100%{transform:scale(1) rotate(0deg)}} @keyframes questRowHighlight{0%{box-shadow:0 0 0 0 rgba(196,154,80,0);transform:scale(1)}15%{box-shadow:0 0 0 7px rgba(196,154,80,.55);transform:scale(1.015)}55%{box-shadow:0 0 0 3px rgba(196,154,80,.25);transform:scale(1)}100%{box-shadow:0 0 0 0 rgba(196,154,80,0);transform:scale(1)}} @keyframes puzzleClearFade{0%{opacity:0}8%{opacity:1}88%{opacity:1}100%{opacity:0}} @keyframes puzzleStarPop{0%{transform:scale(0) rotate(-30deg);opacity:0}55%{transform:scale(1.3) rotate(8deg);opacity:1}100%{transform:scale(1) rotate(0deg);opacity:1}} @keyframes checkDraw{to{stroke-dashoffset:0}} @keyframes miniAccDotPop{0%{transform:translate(-50%,-50%) scale(0);opacity:0}60%{transform:translate(-50%,-50%) scale(1.15);opacity:1}100%{transform:translate(-50%,-50%) scale(1);opacity:1}} @keyframes puzzleLetterPop{0%{transform:translateY(34px) rotate(var(--tr,0deg)) scale(.3);opacity:0}55%{transform:translateY(-7px) rotate(calc(var(--tr,0deg) * -0.3)) scale(1.2);opacity:1}80%{transform:translateY(2px) rotate(0deg) scale(.96)}100%{transform:translateY(0) rotate(0deg) scale(1);opacity:1}} @keyframes tierGlowPulse{0%,100%{opacity:.5;transform:scale(.94)}50%{opacity:1;transform:scale(1.06)}} @keyframes tierFirework{0%{transform:translate(0,0) scale(.3);opacity:0}22%{opacity:1;transform:translate(calc(var(--dx) * .35),calc(var(--dy) * .35)) scale(1)}100%{transform:translate(var(--dx),var(--dy)) scale(.5);opacity:0}} @keyframes pieceBounce{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-13px)}} @keyframes legacyHeroPop{0%{transform:scale(.4);opacity:0}55%{transform:scale(1.35);opacity:1}75%{transform:scale(.92)}100%{transform:scale(1);opacity:1}} @keyframes legacyWaveShake{0%{transform:translateY(0) rotate(0deg)}25%{transform:translateY(-3px) rotate(-4deg)}50%{transform:translateY(2px) rotate(3deg)}75%{transform:translateY(-1px) rotate(-1deg)}100%{transform:translateY(0) rotate(0deg)}} @keyframes legacyPieceShake{0%{transform:translate(0,0) rotate(0deg) scale(1)}20%{transform:translate(-4px,3px) rotate(-8deg) scale(1.1)}40%{transform:translate(4px,-3px) rotate(7deg) scale(1.06)}60%{transform:translate(-3px,2px) rotate(-5deg) scale(1.03)}80%{transform:translate(2px,-1px) rotate(2deg) scale(1.01)}100%{transform:translate(0,0) rotate(0deg) scale(1)}} @keyframes legacyBoardFlicker{0%,100%{filter:brightness(1)}25%{filter:brightness(.92)}50%{filter:brightness(1.06)}75%{filter:brightness(.96)}} .hide-scrollbar{scrollbar-width:none;-ms-overflow-style:none} .hide-scrollbar::-webkit-scrollbar{display:none} .puzzle-search-preview{border-radius:12px;cursor:pointer;transition:box-shadow .15s ease} .puzzle-search-preview:hover{box-shadow:0 0 0 2px #C49A50} @keyframes lessonSiren{0%,100%{opacity:.35}50%{opacity:.85}} @keyframes lessonCaretBlink{0%,55%{opacity:1}56%,100%{opacity:0}} @keyframes pvpRadarPulse{0%{transform:scale(.6);opacity:.55}100%{transform:scale(1.9);opacity:0}} @keyframes titleUnlockPop{0%{transform:scale(.94)}35%{transform:scale(1.045)}65%{transform:scale(.99)}100%{transform:scale(1)}} @keyframes titleUnlockRing{0%{box-shadow:0 0 0 0 rgba(255,225,140,.9),0 0 18px 2px rgba(255,225,140,.7)}100%{box-shadow:0 0 0 20px rgba(255,225,140,0),0 0 0 0 rgba(255,225,140,0)}} @keyframes titleUnlockFlash{0%{opacity:0}18%{opacity:1}100%{opacity:0}} @keyframes titleUnlockText{0%{opacity:0;transform:translateY(8px) scale(.85)}18%{opacity:1;transform:none}78%{opacity:1}100%{opacity:0;transform:translateY(-4px)}} @keyframes titleSpark{0%{transform:translate(0,0) scale(.2);opacity:0}30%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(1);opacity:0}} @keyframes titleBoardGlow{0%,100%{opacity:0}50%{opacity:1}} @keyframes titleFindShake{0%,100%{transform:translateX(0) rotate(0)}15%{transform:translateX(-4px) rotate(-1.2deg)}30%{transform:translateX(4px) rotate(1.2deg)}45%{transform:translateX(-3px) rotate(-.8deg)}60%{transform:translateX(3px) rotate(.8deg)}75%{transform:translateX(-1px) rotate(0)}} @keyframes titleQueenGlow{0%,100%{opacity:.2}50%{opacity:.42}}"}</style>
      {/* (v0.9.0, 사용자 결정, BUG-321) 사이트 바탕은 index.html의 단색(#1B1009) 하나다 — 그 뒤에 가려져 있던 그라데이션·기하학 무늬 고정 층은 없앴다. 화면 뒤에 배경 층을 다시 깔지 않는다. */}
      {/* (v0.1.4 기능) 배경음악 — 탭을 옮겨도 끊기지 않도록 앱 최상단에 한 번만 마운트한다. */}
      <audio ref={bgmRef} src="/bgm/clair-de-lune.mp3" loop preload="none" />
      {/* (UI1) 모바일(좁은 화면)에서 로고/닉네임/로그아웃 등이 너무 붙어 보이던 문제 —
          좁은 화면에서는 마스코트/글자 크기와 여백을 줄이고, 그래도 안 맞으면 다음 줄로 감싸(rowGap) 겹치지 않게 한다 */}
      {/* (17차) 헤더가 maxWidth 제약 없이 뷰포트 전체 폭을 썼던 탓에, 아래 본문(maxWidth:1080)과 달리
          넓은 데스크탑 화면에서는 우측 버튼들이 본문 오른쪽 경계를 훌쩍 넘어 화면 맨 끝에 몰려 보였다.
          본문과 동일한 maxWidth 컨테이너로 헤더 내용을 감싸 정렬을 맞춘다. */}
      {/* (사용자 요청, 롤백) 헤더 배경색을 밝게 올렸던 시도는 되돌리고, 하단 본문과의 경계 구분은
          금색(T.brass) 경계선만으로 남긴다 — 배경 자체는 원래 톤(#3A2516→#2A1810) 그대로. */}
      <header style={{ display: winPage ? "none" : undefined, borderBottom: "1px solid " + T.brass, background: "linear-gradient(180deg,#3A2516,#2A1810)" }}>
      {/* (버그 수정) 계정 정보 줄과 아이콘 줄을 따로 두고 줄바꿈에 맡겼더니 헤더가 항상 2줄로 보였다 —
          티어 배지·검색/친구/채팅 묶음·알림·계정(또는 로그인) 메뉴까지 네 덩어리를 한 줄에 두고,
          space-between으로 중앙 공백을 그룹 사이 여백으로 흡수한다. 모바일에서는 아이디 텍스트를
          숨기고 아바타로, 요소 크기를 한 단계씩 줄여 폭이 좁아도 항상 한 줄을 유지한다. */}
      <div className="flex items-center justify-between" style={{ maxWidth: 1080, margin: "0 auto", padding: tinyHeader ? "8px 8px" : narrowHeader ? "8px 12px" : "10px 20px", flexWrap: "nowrap", columnGap: tinyHeader ? 3 : narrowHeader ? 6 : 14 }}>
        {/* (버그 수정) 로고 PNG 원본에 상하 약 25%씩 투명 여백이 박혀 있어, height를 크게 잡아도
            실제 보이는 그림은 절반 정도뿐이었다(헤더가 불필요하게 커 보이는 주된 원인). 이미지 자체를
            그 여백 없이 다시 잘라냈으므로, 이제 height 값이 곧 실제 로고 크기와 거의 같다 — 헤더를
            불필요하게 키우지 않도록 훨씬 작은 값으로 지정한다. */}
        {/* (v0.1.2 기능) 로고 아래에 현재 버전을 작은 금색 텍스트로 표기 — CHANGELOG[0]에서 파생되는
            APP_VERSION을 그대로 써서, 새 버전을 낼 때 이 표기도 따로 손댈 필요가 없게 한다.
            (v0.1.2) "OpenChess" 글자 쪽(로고 오른쪽 끝)에 맞춰 오른쪽 정렬, 크기도 한 단계 더 줄임.
            (버그 수정) 로고와 버전 텍스트 사이가 붕 떠 보여 음수 marginTop으로 로고 바로 아래에
            바짝 붙였다. 눌러서 소개 페이지(/about)로 바로 이동할 수 있는 링크로 바꿨다. */}
        <div className="flex flex-col items-end" style={{ flexShrink: 0, gap: 0 }}>
          <a href={isNativeApp() ? "/" : SITE_URL} style={{ display: "block" }}>
            <img src="/OpenChessLogo.webp" alt="OpenChess" style={{ display: "block", height: tinyHeader ? 24 : narrowHeader ? 30 : 46, width: "auto", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.5))", cursor: "pointer" }} />
          </a>
          <a href="/about" className="hit" style={{ "--hy": "-6px", "--hx": "-12px", fontSize: 9.5, fontWeight: 700, color: T.brassHi, opacity: .85, letterSpacing: ".02em", textAlign: "right", textDecoration: "none", marginTop: -3, cursor: "pointer" }}>v{APP_VERSION}</a>
        </div>
        <div className="flex items-center" style={{ gap: tinyHeader ? 3 : narrowHeader ? 6 : 12, minWidth: 0 }}>
          {/* (18차 UI8) 티어 UI — 티어명과 XP 게이지가 항상 하나의 배지로 붙어 있다(compact에서도 게이지 유지).
              (v0.0.6 개편) 누르면 여정 지도(TierJourneyMap)가 열린다. */}
          {/* (v0.8.1, 사용자 요청) 티어 여정 아이콘 대신 연속 출석 일수(예전 소셜 탭 머리줄) — 누르면 소셜 탭(일일 퍼즐). 티어 여정 지도는 소셜 탭 티어 박스·프로필에서 연다. */}
          {/* (v0.8.4, 사용자 요청) 휴대폰에서 조금 왼쪽으로(오른쪽 여백 8 → 14). 숫자는 연속 출석(attendStreak), 출석 애니메이션을 닫으면 불꽃이 한 번 타오른다(ignite). */}
          <span style={{ marginRight: tightHeader ? 6 : tinyHeader ? 10 : narrowHeader ? 14 : 16, display: "inline-flex" }}><StreakCount count={attendShown(attendStreak, attendDay)} compact={narrowHeader} ignite={attendIgnite} onClick={openAttendCelebrate} /></span>
          {/* 검색·친구·채팅을 하나의 세그먼트로 묶는다 — 비로그인 상태에선 검색만 남아 평범한 버튼처럼 보인다.
              (버그 수정) 컨테이너에 overflow:hidden을 걸어 양 끝을 둥글게 깎으면 친구·채팅 배지(음수
              오프셋으로 버튼 밖에 튀어나오는 원)까지 함께 잘려 안 보인다 — 대신 양 끝 버튼에만 바깥쪽
              모서리 radius를 직접 주고 컨테이너는 overflow:visible로 둬 배지가 잘리지 않게 한다. */}
          {/* (버그 수정, 사용자 재제보) outline은 border-radius를 따라 둥글게 그려지는지가 브라우저마다
              달라(구버전 WebKit 계열은 outline이 각진 사각형으로 그려져 둥근 모서리 밖으로 삐져나오거나,
              반대로 옆 버튼 배경에 가려 잘려 보인다) 실기기에서 다시 "테두리가 잘린다"는 제보가 있었다.
              outline 대신 진짜 border를 쓰되 box-sizing:border-box로 바깥 치수(height)는 그대로 두고
              안쪽 내용만 border 두께(1px)만큼 줄어들게 한다 — 자식 버튼들은 고정 height 대신
              alignItems:"stretch"로 그 줄어든 안쪽 높이에 저절로 맞춰지므로, border를 절대 덮어 가리지
              않는다(이제 자식에 height를 따로 지정하지 않는다). 어느 브라우저에서도 border는 항상
              같은 방식으로 그려지므로 이 문제가 구조적으로 재발하지 않는다. */}
          <div className="flex" style={{ height: narrowHeader ? 27 : 34, borderRadius: 9, border: "1px solid " + T.brass, boxSizing: "border-box", alignItems: "stretch", overflow: "visible", flexShrink: 0 }}>
            <button onClick={() => { if (dockOn) dock.open({ id: "search", type: "search" }); else { setSearchOpen(true); pushScreen("search"); } }} aria-label={t("검색")} className="press hit" style={{ "--hy": "-9px", "--hx": user ? "0px" : "-4px", width: narrowHeader ? 27 : 34, background: T.ebony3, color: T.brassHi, border: "none", borderRadius: user ? "8px 0 0 8px" : 8, borderRight: user ? "1px solid rgba(196,154,80,.4)" : "none", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Search size={narrowHeader ? 13 : 16} /></button>
            {user && <button onClick={() => { if (dockOn) dock.open({ id: "friends", type: "friends" }); else { setFriendsOpen(true); pushScreen("friends"); } }} aria-label={t("친구")} className="press hit" style={{ "--hy": "-9px", "--hx": "0px", position: "relative", width: narrowHeader ? 27 : 34, background: T.ebony3, color: T.brassHi, border: "none", borderRight: "1px solid rgba(196,154,80,.4)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <Users size={narrowHeader ? 13 : 16} />
              {pendingFriendCount > 0 && <span style={{ position: "absolute", top: -6, right: -6, minWidth: 16, height: 16, padding: "0 3px", borderRadius: 999, background: T.blunder, color: "#fff", fontSize: 9.5, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid #000", lineHeight: 1, zIndex: 5 }}>{pendingFriendCount > 9 ? "9+" : pendingFriendCount}</span>}
            </button>}
            {/* (18차 UX7) 채팅 모아보기 버튼 — 세그먼트의 마지막 자리 */}
            {user && <button onClick={() => { if (dockOn) dock.open({ id: "chats", type: "chats" }); else { setChatsOpen(true); pushScreen("chats"); } }} aria-label={t("채팅")} className="press hit" style={{ "--hy": "-9px", "--hx": "0px", position: "relative", width: narrowHeader ? 27 : 34, background: T.ebony3, color: T.brassHi, border: "none", borderRadius: "0 8px 8px 0", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <MessageCircle size={narrowHeader ? 13 : 16} />
              {unreadChatTotal > 0 && <span style={{ position: "absolute", top: -6, right: -6, minWidth: 16, height: 16, padding: "0 3px", borderRadius: 999, background: T.blunder, color: "#fff", fontSize: 9.5, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid #000", lineHeight: 1, zIndex: 5 }}>{unreadChatTotal > 9 ? "9+" : unreadChatTotal}</span>}
            </button>}
          </div>
          {/* (버그 수정) 알림은 시급성이 다른 정보라 세그먼트에 묶지 않고 오른쪽에 따로 분리해 둔다. */}
          {user && <NotificationBell key={netUid || "off"} myUid={netUid} onAccept={onAcceptNotif} onReject={onRejectNotif} onClaim={onClaimNotif} onOpenFeedback={(id) => openFeedback({ view: "list", id })} compact={narrowHeader} />}
          {user ? (
            <HeaderProfileMenu user={user} profile={profile} currentTitle={currentTitle} totalXp={totalXp} puzzleRating={puzzleRating} solvedCount={solved.size} onOpenOpening={onOpenOpening} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} compact={narrowHeader} onLogoutClick={() => setConfirmLogout(true)} onGoToProfile={openMyProfilePage} onOpenAccountCenter={() => { setAccountCenterOpen(true); pushScreen("account-center"); }}
              mainQuestSummary={lessonSummary(lessonState)} solvedNos={[...solved].map((id) => puzzleNo(id))} onOpenPuzzle={onOpenPuzzle} mySolved={solved} myLineSolves={lineSolves} myUid={uid}
              likedPuzzles={likedPuzzles} likeCounts={likeCounts} onToggleLike={onToggleLike} repostedPuzzles={repostedPuzzles} repostCounts={repostCounts} onToggleRepost={onToggleRepost} shareCounts={shareCounts} onShare={onShare} />
          ) : (
            <div className="flex items-center" style={{ gap: narrowHeader ? 5 : 10 }}>
              <button onClick={() => openAuth("login")} className="press hit" style={{ "--hy": "-9px", "--hx": "-2px", padding: tightHeader ? "5px 6px" : narrowHeader ? "5px 8px" : "6px 12px", borderRadius: 8, background: "transparent", color: T.ivory, border: "1px solid " + T.brass, fontSize: narrowHeader ? 11.5 : 12.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>{t("로그인")}</button>
              <button onClick={() => openAuth("signup")} className="press hit" style={{ "--hy": "-9px", "--hx": "-2px", padding: tightHeader ? "5px 6px" : narrowHeader ? "5px 8px" : "6px 12px", borderRadius: 8, background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", border: "none", fontSize: narrowHeader ? 11.5 : 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>{t("회원가입")}</button>
            </div>
          )}
        </div>
      </div>
      </header>
      <AnimatePresence>
        {authOpen && <AuthModal key={authMode} initialMode={authMode} onClose={() => setAuthOpen(false)} onAuth={onAuth} />}
      </AnimatePresence>
      {recovery && <NewPasswordModal recovery={recovery} onDone={(acc) => { setRecovery(null); if (acc) onAuth(acc); }} onClose={() => setRecovery(null)} />}
      {/* (v0.8.4) 하루 첫 접속 연속 출석 애니메이션: 다른 창(공지·오늘의 퍼즐)보다 위에 먼저 보이고, 닫으면 그 창들이 드러난다. */}
      <AnimatePresence>{attendCelebrate && !joining && <AttendCelebration key="attend" {...attendCelebrate} onClose={closeAttendCelebrate} />}</AnimatePresence>
      {announceOpen && !winPage && !joining && <AnnouncementModal onClose={() => { setAnnounceOpen(false); setDismissedAnnounceVersion(APP_VERSION); }} />}
      {/* (사용자 요청) 기보의 수를 눌러 집중 분석으로 들어가면 이 팝업은 닫히지만(onOpenLearnFocus가
          호출 전에 기억해 둠), 집중 분석을 나가면 App.jsx가 puzzleNoticeOpen을 다시 true로 되돌려
          같은 팝업이 그대로 다시 뜬다. */}
      {puzzleNoticeOpen && !winPage && !joining && todayPuzzle && <DailyPuzzleNoticeModal puzzle={todayPuzzle} solveCount={Math.max((solveCounts && solveCounts[puzzleNo(todayPuzzle.id)]) || 0, solved.has(todayPuzzle.id) ? 1 : 0)} onOpen={() => { openDailyPuzzle(); closePuzzleNotice(false); }} onClose={(hideToday) => closePuzzleNotice(hideToday)} onOpenAnalysis={(sans) => onOpenAnalysisFocus(sans, "dailypuzzle")} />}
      <AnimatePresence>{questClearOpen && <DailyQuestClearedModal key="questClearModal" dailyQuest={dailyQuest} chesscom={chesscom} onOpenGameAnalyze={onOpenGameAnalyze} onClose={() => setQuestClearOpen(false)} />}</AnimatePresence>
      {startOpen && (!uid || startOpen === "again") && !needUser && !winPage && <StartScreen onLogin={uid ? null : () => openAuth("login")} onPick={(k) => {
        setStartOpen(false);
        if (k === "learn") switchTab("learn");
        else if (k === "bot" || k === "puzzle") { askPlayScreen(k); switchTab("store", k === "bot" ? "/play/standard" : "/play"); }
      }} />}
      {carryNotice && <div role="status" onClick={() => setCarryNotice(null)} style={{ position: "fixed", left: "50%", bottom: 90, transform: "translateX(-50%)", zIndex: 95, maxWidth: 340, width: "calc(100% - 32px)", background: "#241509", color: "#F2E8D5", border: "1px solid #C49A50", borderRadius: 12, padding: "12px 14px", fontSize: 13, lineHeight: 1.5, cursor: "pointer", wordBreak: WORD_BREAK }}>{t("가입 전 기록을 계정에 저장함. 퍼즐 {0}개, 레슨 {1}개", carryNotice.puzzles, carryNotice.lessons)}</div>}
      {authNotice && <div onClick={() => setAuthNotice("")} style={{ position: "fixed", left: "50%", bottom: 90, transform: "translateX(-50%)", zIndex: 95, maxWidth: 340, width: "calc(100% - 32px)", background: "#241509", color: "#F2E8D5", border: "1px solid #C49A50", borderRadius: 12, padding: "12px 14px", fontSize: 13, lineHeight: 1.5, boxShadow: "0 12px 30px -8px rgba(0,0,0,.6)", cursor: "pointer" }}>{authNotice} <span style={{ opacity: .7, fontSize: 11 }}>{t("(탭하여 닫기)")}</span></div>}
      {needUser && <UsernameSetupModal account={needUser} onDone={(acc) => { setNeedUser(null); if (acc) onAuth(acc); }} onCancel={async () => { try { await authLogout(); } catch { } setNeedUser(null); setUser(null); setUid(null); }} />}
      {/* (v0.6.5) 데스크톱 도킹 창 — 채팅은 대화마다 창이 따로 열리고, 검색·친구·채팅 목록은 하나씩. 배경 화면은 그대로 쓸 수 있다. */}
      {dockOn && (() => {
        const common = { me: user, myUid: uid, onOpenBoardFen: onOpenAnalysisFen, onOpenBoardSans, onOpenSharedPuzzle, onOpenSharedReview, onOpenSharedReviewOnBoard, onAcceptPvpInvite: enterPvpGame, onOpenUserProfile: openUserProfileByUsername, engine,
          mySolved: solved, myLineSolves: lineSolves, solveCounts, likedPuzzles, likeCounts, onToggleLike, repostedPuzzles, repostCounts, onToggleRepost, shareCounts, onShare };
        const openChat = (c) => dock.open({ id: "chat:" + c.uid, type: "chat", uid: c.uid, username: c.username, photo: c.photo || null });
        const body = (w) => w.type === "search" ? <UserSearchModal docked me={user} myUid={uid} onClose={() => dock.close(w.id)} onOpenUserProfile={openUserProfileByUsername} puzzles={puzzles} earnedTitles={earnedTitles} onOpenOpening={onOpenOpening} onOpenMaster={onOpenMasterNode} onOpenPuzzle={onOpenPuzzle} onOpenTitle={onOpenTitle} />
          : w.type === "friends" ? <FriendsModal docked onOpenChat={openChat} {...common} onClose={() => dock.close(w.id)} onOpenOpening={onOpenOpening} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} onOpenPuzzle={onOpenPuzzle} />
          : w.type === "chats" ? <ChatsModal docked onOpenChat={openChat} {...common} onClose={() => dock.close(w.id)} />
          : w.type === "profile" ? <UserProfilePage onEditProfile={() => { setProfileWinOpen(true); pushScreen("profile"); }} docked mid={w.mid} autoInvite={!!w.autoInvite} onClose={() => dock.close(w.id)} me={user} myUid={uid} onOpenOpening={onOpenOpening} onOpenTitle={onOpenTitle} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} onOpenPuzzle={onOpenPuzzle} mySolved={solved} myLineSolves={lineSolves} likedPuzzles={likedPuzzles} likeCounts={likeCounts} onToggleLike={onToggleLike} repostedPuzzles={repostedPuzzles} repostCounts={repostCounts} onToggleRepost={onToggleRepost} shareCounts={shareCounts} onShare={onShare} />
          : w.type === "chat" ? <ChatWindow {...common} other={{ uid: w.uid, username: w.username, photo: w.photo }} onClose={() => dock.close(w.id)} />
          : w.type === "blocklist" ? <BlockListDocked myUid={uid} /> : null;   // (v0.7.8) 설정 탭 차단 목록 "더보기"
        return <DockHost dock={dock} popoutOf={(w) => popoutPath(w, myMid)} renderBody={body} titleOf={(w) => (w.type === "search" ? t("검색") : w.type === "friends" ? t("친구") : w.type === "chats" ? t("채팅") : w.type === "profile" ? t("프로필") : w.type === "blocklist" ? t("차단 목록") : (w.username || t("채팅")))} />;
      })()}
      {/* (v0.8.8, 사용자 요청) 외부 창(새 탭) 전용 페이지 /search·/chat·/friend·/user — 데스크톱 비율로 새로 짠 레이아웃 */}
      {winPage && !(winPage.kind === "user" && shownProfileMid) && <WindowPage page={winPage} ready={loaded} onNav={openWinPage} onBack={leaveWinPage} onLogin={() => openAuth("login")} me={user} myUid={uid} unread={unreadChatTotal} requests={pendingFriendCount} profile={profile}
        onOpenBoardFen={onOpenAnalysisFen} onOpenBoardSans={onOpenBoardSans} onOpenSharedPuzzle={onOpenSharedPuzzle} onOpenSharedReview={onOpenSharedReview} onOpenSharedReviewOnBoard={onOpenSharedReviewOnBoard} onAcceptPvpInvite={enterPvpGame} onOpenUserProfile={openUserProfileByUsername} engine={engine}
        puzzles={puzzles} earnedTitles={earnedTitles} onOpenOpening={onOpenOpening} onOpenMaster={onOpenMasterNode} onOpenPuzzle={onOpenPuzzle} onOpenTitle={onOpenTitle} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze}
        mySolved={solved} myLineSolves={lineSolves} solveCounts={solveCounts} likedPuzzles={likedPuzzles} likeCounts={likeCounts} onToggleLike={onToggleLike} repostedPuzzles={repostedPuzzles} repostCounts={repostCounts} onToggleRepost={onToggleRepost} shareCounts={shareCounts} onShare={onShare} />}
      {searchOpen && <UserSearchModal me={user} myUid={uid} onClose={() => { setSearchOpen(false); popScreen("search"); }} onOpenUserProfile={openUserProfileByUsername} puzzles={puzzles} earnedTitles={earnedTitles} onOpenOpening={onOpenOpening} onOpenMaster={onOpenMasterNode} onOpenPuzzle={onOpenPuzzle} onOpenTitle={onOpenTitle} onPicked={() => setSearchOpen(false)} />}
      {friendsOpen && <FriendsModal key={"friends" + friendsStart.n} startTab={friendsStart.tab} me={user} myUid={uid} onOpenBoardFen={onOpenAnalysisFen} onOpenBoardSans={onOpenBoardSans} onClose={() => { setFriendsOpen(false); popScreen("friends"); }} onOpenOpening={onOpenOpening} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} onOpenSharedPuzzle={onOpenSharedPuzzle} onOpenSharedReview={onOpenSharedReview} onOpenSharedReviewOnBoard={onOpenSharedReviewOnBoard} onAcceptPvpInvite={enterPvpGame} onOpenPuzzle={onOpenPuzzle} onOpenUserProfile={openUserProfileByUsername} mySolved={solved} myLineSolves={lineSolves} engine={engine}
        solveCounts={solveCounts} likedPuzzles={likedPuzzles} likeCounts={likeCounts} onToggleLike={onToggleLike} repostedPuzzles={repostedPuzzles} repostCounts={repostCounts} onToggleRepost={onToggleRepost} shareCounts={shareCounts} onShare={onShare} />}
      <AnimatePresence>{chatsOpen && <ChatsModal key={"chatsModal" + chatStart.n} startWith={chatStart.name} me={user} myUid={uid} onOpenBoardFen={onOpenAnalysisFen} onOpenBoardSans={onOpenBoardSans} onClose={() => { setChatsOpen(false); popScreen("chats"); }} onOpenSharedPuzzle={onOpenSharedPuzzle} onOpenSharedReview={onOpenSharedReview} onOpenSharedReviewOnBoard={onOpenSharedReviewOnBoard} onAcceptPvpInvite={enterPvpGame} onOpenUserProfile={openUserProfileByUsername} engine={engine}
        mySolved={solved} myLineSolves={lineSolves} solveCounts={solveCounts} likedPuzzles={likedPuzzles} likeCounts={likeCounts} onToggleLike={onToggleLike} repostedPuzzles={repostedPuzzles} repostCounts={repostCounts} onToggleRepost={onToggleRepost} shareCounts={shareCounts} onShare={onShare} />}</AnimatePresence>
      {shareSheetPuzzle && <PuzzleShareSheet puzzle={shareSheetPuzzle} myUid={uid} onClose={() => setShareSheetPuzzle(null)} onShared={() => bumpShareCount(shareSheetPuzzle.id)} />}
      {tierMapOpen && <TierJourneyMap totalXp={totalXp} onClose={() => { setTierMapOpen(false); popScreen("tiermap"); }} />}
      {reviewGame && <ReviewPage game={reviewGame} onClose={closeReview} myUid={uid} engine={engine} reviewSpeed={reviewSpeed} quick={quickReview} ads={reviewAdsOn(supporter)} sharpOn={reviewSharpOn} legacies={profile.legacies} legacyGM={tierFromXp(totalXp).tier.key === "grandmaster"} onSaveLegacy={saveLegacyFromReview} />}
      {user && <GlobalPvpInviteBanner myUid={uid} onAccepted={enterPvpGame} />}
      {user && <GlobalMinigameRematchBanner myUid={uid} onAccepted={enterPvpGame} />}
      {/* (사용자 요청) /play에서 실시간 상대와 대국 중 나가려 하면(뒤로가기·닫기 버튼) 곧장 나가는
          대신 정말 기권 처리해도 되는지 한 번 확인한다. */}
      <AnimatePresence>
        {playExitConfirmOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: "fixed", inset: 0, zIndex: 400, background: "rgba(10,6,3,.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
            <motion.div initial={{ opacity: 0, y: 12, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: .97 }} transition={{ duration: 0.2, ease: MOTION_EASE }}
              style={{ width: "100%", maxWidth: 320, background: "linear-gradient(180deg,#3A2516,#241509)", border: "1px solid " + T.brass, borderRadius: 14, padding: 20, textAlign: "center", boxShadow: "0 20px 50px -12px rgba(0,0,0,.7)" }}>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: T.ivoryHi, marginBottom: 6 }}>{t("대국에서 나갈까요?")}</div>
              <div style={{ fontSize: 12.5, color: "rgba(244,238,226,.7)", marginBottom: 18, lineHeight: 1.5 }}>{t("지금 나가면 기권 처리")}</div>
              <div className="flex gap-2">
                <button onClick={cancelPlayExit} className="press" style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "1px solid rgba(255,255,255,.18)", background: "transparent", color: T.ivoryHi, fontWeight: 800, fontSize: 13, cursor: "pointer" }}>{t("계속 두기")}</button>
                <button onClick={confirmPlayExit} className="press" style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "none", background: "linear-gradient(180deg,#E05C5C,#B23A3A)", color: "#fff", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>{t("나가기(기권)")}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {masterSlug && <MasterPage key={masterSlug} slug={masterSlug} onClose={closeMasterPage}
        onOpenGame={(sans) => { dismissMasterPage(); onOpenGame(sans); }} onOpenGameAnalyze={(g) => { dismissMasterPage(); onOpenGameAnalyze(g); }} onOpenTour={(id) => { dismissMasterPage(); onOpenTournament({ tourId: id }); }} />}
      {legacyLink && <LegacyPostPage key={legacyLink.mid + legacyLink.id} mid={legacyLink.mid} id={legacyLink.id} viewerUid={uid} onClose={closeLegacyLink} onOpenProfile={(mid) => { closeLegacyLink(); openUserProfile(mid); }} />}
      {shownProfileMid && <UserProfilePage onNav={openWinPage} onBack={leaveWinPage} unread={unreadChatTotal} requests={pendingFriendCount} myPhoto={profile.photo} onEditProfile={() => { setProfileWinOpen(true); pushScreen("profile"); }} mid={shownProfileMid} autoInvite={viewedProfileAutoInvite} onClose={closeUserProfile} me={user} myUid={uid} onOpenOpening={onOpenOpening} onOpenTitle={onOpenTitle} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} onOpenPuzzle={onOpenPuzzle} mySolved={solved} myLineSolves={lineSolves} likedPuzzles={likedPuzzles} likeCounts={likeCounts} onToggleLike={onToggleLike} repostedPuzzles={repostedPuzzles} repostCounts={repostCounts} onToggleRepost={onToggleRepost} shareCounts={shareCounts} onShare={onShare} />}
      {profileWinOpen && user && (
        <ProfileEditSheet onClose={() => { setProfileWinOpen(false); popScreen("profile"); }} profile={profile} setProfile={setProfile} totalXp={totalXp} earnedTitles={earnedTitles} chesscom={chesscom} isDev={isDev} isCodev={isCodev} devOn={devOn} codevOn={codevOn} />
      )}
      {tierUpAnim && <TierUpOverlay fromTierKey={tierUpAnim.fromKey} fromDivision={tierUpAnim.fromDiv} toTierKey={tierUpAnim.toKey} toDivision={tierUpAnim.toDiv} reward={tierUpAnim.reward} onDone={() => setTierUpAnim(null)} />}
      {consentNeeded && uid && !deletionAt && <ConsentModal onAgreed={() => setConsentNeeded(false)} onLogout={logout} />}
      {suspension && uid && !deletionAt && !consentNeeded && <SuspendedNotice until={suspension.until} onClose={() => setSuspension(null)} />}
      {deletionAt && uid && <DeletionPendingModal scheduledAt={deletionAt} onCancelled={() => setDeletionAt(null)} onLogout={logout} />}
      <AnimatePresence>
        {feedback && <FeedbackSheet key="feedback" myUid={uid} user={user} start={feedback} fromTab={feedbackTabRef.current} onLogin={() => { closeFeedback(); openAuth("login"); }} onClose={closeFeedback} />}
        {accountCenterOpen && user && (
          <AccountCenterModal
            myUid={uid}
            username={user}
            chesscomUsername={profile.chesscom}
            onClose={() => { setAccountCenterOpen(false); popScreen("account-center"); }}
            onLogoutClick={() => { setAccountCenterOpen(false); popScreen("account-center"); setConfirmLogout(true); }}
            onAccountDeleted={() => { setAccountCenterOpen(false); popScreen("account-center"); logout(); }}
          />
        )}
      </AnimatePresence>
      {confirmLogout && (
        <div onClick={() => setConfirmLogout(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 85, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ maxWidth: 300, width: "100%", background: "linear-gradient(180deg,#F2E8D5,#E2D2B2)", borderRadius: 14, padding: 20, border: "1px solid #CDB98E", boxShadow: "0 20px 50px -10px rgba(0,0,0,.7)" }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: T.ink, marginBottom: 6 }}>{t("로그아웃")}</div>
            <p style={{ fontSize: 13, color: T.inkSoft, marginBottom: 16 }}>{tx("{0} 계정에서 로그아웃할까요?", user)}</p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setConfirmLogout(false)} className="press" style={{ padding: "8px 14px", borderRadius: 9, border: "1px solid #C9B58C", background: "transparent", color: T.ink, fontWeight: 700, cursor: "pointer" }}>{t("취소")}</button>
              <button onClick={logout} className="press" style={{ padding: "8px 14px", borderRadius: 9, border: "none", background: T.blunder, color: "#fff", fontWeight: 800, cursor: "pointer" }}>{t("로그아웃")}</button>
            </div>
          </div>
        </div>
      )}

      {/* (16차) XP 획득은 도형(배경 블록) 없이, 별을 하나 얻는 듯한 느낌의 반짝이는 애니메이션 + 작은 금색 텍스트로 표시한다. */}
      {toast && toast.type === "xp" && (
        <div style={{ position: "fixed", inset: 0, zIndex: 65, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
          <div style={{ animation: "xpStarPop .9s ease forwards", display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <Star size={40} fill={T.brass} style={{ color: T.brass, filter: "drop-shadow(0 0 12px rgba(196,154,80,.85))" }} />
            <div style={{ fontSize: 15, fontWeight: 800, color: T.brass, letterSpacing: "-.01em" }}>+{toast.amount} XP</div>
          </div>
        </div>
      )}
      <NetNotice loggedIn={!!uid} aboveNav={!winPage} />
      {/* (v0.6.4) 안드로이드 뒤로가기: 홈에서 한 번 눌렀을 때 뜨는 종료 안내 */}
      {toast && toast.type === "exitHint" && (
        <div role="status" style={{ position: "fixed", left: 0, right: 0, bottom: "calc(env(safe-area-inset-bottom) + 84px)", zIndex: 65, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
          <div style={{ padding: "9px 16px", borderRadius: 999, background: "rgba(27,16,9,.92)", color: "#EBDDC4", fontSize: 12.5, fontWeight: 700, border: "1px solid rgba(196,154,80,.45)", boxShadow: "0 8px 24px -8px rgba(0,0,0,.6)" }}>{t("한 번 더 누르면 종료")}</div>
        </div>
      )}
      {/* (19차 기능5) 일일 퀘스트 전체 완료 → OC 나이트 코인 지급 토스트 */}
      {toast && toast.type === "coins" && (
        <div style={{ position: "fixed", inset: 0, zIndex: 65, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
          <div style={{ animation: "xpStarPop 1.1s ease forwards", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            <CoinIcon size={58} />
            <div style={{ fontSize: 16, fontWeight: 800, color: T.brass, letterSpacing: "-.01em" }}>+{tx("{0} OC 나이트 코인", toast.amount)}</div>
          </div>
        </div>
      )}
      {/* (v0.5.6) chess.com 대국 요약 알림 — 화면 맨 위(헤더를 덮는 자리, 본문 정보를 가리지 않게). 리뷰·PLAY 화면, 접속 직후 뜨는 창(업데이트
          소식·오늘의 퍼즐·퀘스트 완료)이 위에 있거나 다른 토스트가 떠 있는 동안에는 띄우지 않고 기다린다(대기열은 그대로, 닫히면 이어서). */}
      <div style={{ position: "fixed", top: "calc(8px + env(safe-area-inset-top, 0px))", left: "50%", transform: "translateX(-50%)", zIndex: 80, width: "calc(100% - 32px)", maxWidth: 360, pointerEvents: "none" }}>
        <AnimatePresence mode="wait">
          {ccCur && ccCurInfo && !winPage && !reviewGame && !playVisible && !attendCelebrate && !announceOpen && !puzzleNoticeOpen && !questClearOpen && !(toast && toast.type !== "xp" && toast.type !== "coins") && (
            <ChesscomGameToast key={ccGameKey(ccCur)} game={ccCur} rec={ccCurInfo.rec} ratingDelta={ccCurInfo.ratingDelta} more={ccQueue.length - 1}
              onClose={dismissCcToast} onCloseAll={stopCcToasts}
              onOpen={() => { dismissCcToast(); switchTab("analysis"); }}
              onSearch={() => { dismissCcToast(); onOpenGame(ccCur.moves); }}
              onReview={() => { const g = ccCur; dismissCcToast(); onOpenGameAnalyze({ sans: g.moves, color: g.color, result: g.result, rating: g.rating, timeClass: g.timeClass, opening: g.opening, endTime: g.endTime, username: profile.chesscom, white: g.white, black: g.black, id: g.id }); }} />
          )}
        </AnimatePresence>
      </div>
      {toast && toast.type !== "xp" && toast.type !== "coins" && (
        <div style={{ position: "fixed", top: 70, left: "50%", transform: "translateX(-50%)", zIndex: 60, animation: "lockpop .4s ease", width: "calc(100% - 32px)", maxWidth: 360 }}>
          {toast.type === "share_reward" ? (
            /* (v0.1.0) 내가 공유한 퍼즐을 친구가 풀어 XP를 나눠 받았을 때 — 실시간으로 도착하는 순간 뜨는 알림. */
            <div className="flex items-center gap-2" style={{ background: "linear-gradient(180deg,#3A2516,#241509)", color: T.ivoryHi, padding: "12px 18px", borderRadius: 12, border: "1px solid " + T.brass, boxShadow: "0 10px 30px -8px rgba(0,0,0,.7)" }}>
              <span style={{ width: 44, height: 44, borderRadius: "50%", background: "rgba(196,154,80,.18)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Send size={20} style={{ color: T.brassHi }} /></span>
              <div><div style={{ fontWeight: 800, fontSize: 13, color: T.brassHi }}>{t("공유 보상")}</div><div style={{ fontSize: 12 }}>{tx("친구가 공유한 퍼즐을 풀어 {0} 획득", <b>+{toast.amount} XP</b>)}</div></div>
            </div>
          ) : toast.type === "questClear" ? (
            /* (v0.2.9 기능) 일일 퀘스트 5개 중 하나를 클리어할 때 — 전체 클리어 팝업(DailyQuestClearedModal)과
                같은 시각 언어(체크 배지·금속 광택 스윕)를 축소해 쓰되, 확인 없이 자동으로 사라지는 가벼운
                배너로 둔다(하루에 최대 5번 뜰 수 있어 매번 클릭을 요구하면 번거롭다). */
            /* (v0.8.0, 사용자 요청) 일일 퀘스트 블록(dailyQuest.jsx DailyQuestCard)과 같은 디자인 — 크림 단색 면·얇은 황동 테두리·아래 3px 받침,
                "DAILY QUEST" 머리 글자, 세이지 초록 완료 칸(체크), 같은 코인 칩. 그라데이션 없이 단색 면으로만. */
            <div style={{ position: "relative", overflow: "hidden", borderRadius: 14, border: "1px solid #D6C29A", background: "#F1E6D0", boxShadow: "0 3px 0 #B59A6E, 0 14px 30px -12px rgba(0,0,0,.55)", fontFamily: SITE_FONT }}>
              <div className="flex items-center justify-between" style={{ gap: 8, padding: "6px 12px", background: "rgba(255,255,255,.35)", borderBottom: "1px solid #D6C29A" }}>
                <span style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: ".24em", color: "#A8842F" }}>DAILY QUEST</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: "#3F7A3A" }}>{t("퀘스트 완료")}</span>
              </div>
              <div className="flex items-center" style={{ gap: 11, margin: 8, padding: "9px 10px", borderRadius: 11, background: "#E4EFD8", border: "1px solid #A9C589" }}>
                <span style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "#3F7A3A24", border: "1px solid #3F7A3A66", animationName: "questBadgePop", animationDuration: ".5s", animationTimingFunction: "cubic-bezier(.34,1.56,.64,1)", animationFillMode: "both" }}>
                  <Check size={18} strokeWidth={2.4} color="#3F7A3A" />
                </span>
                <div style={{ minWidth: 0, flex: 1, fontSize: 13, fontWeight: 700, color: "#3F7A3A", lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{toast.label}</div>
                <span className="flex items-center gap-1" style={{ flexShrink: 0, fontSize: 12, fontWeight: 700, color: "#5E8A52", background: "rgba(90,58,34,.10)", border: "1px solid #D6C29A", borderRadius: 999, padding: "3px 9px 3px 10px" }}>+{toast.amount} <CoinIcon size={14} /></span>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* (버그 수정) 하단 고정 내비게이션(66px + safe-area) 위 여백이 아슬아슬해, 실기기(특히 주소창이
          동적으로 접히는 안드로이드 브라우저)에서 목록 맨 마지막 카드가 하단 탭에 살짝 가려 보이는
          경우가 있었다 — 여유를 더 둔다. */}
      <main ref={mainRef} style={{ maxWidth: 1080, margin: "0 auto", padding: "22px 18px 150px" }}>
        {/* (버그 수정) 엔진 라인 타이핑이 도중에 멈추는 문제의 진짜 원인 — ReviewPage(reviewGame)는
            어느 탭에서 열렸든 그 탭을 언마운트하지 않고 위에 오버레이로만 덮는다(openReview가 setTab을
            부르지 않음, 뒤로가기 시 원래 탭으로 돌아가기 위함). 그런데 AnalysisTab·PuzzleTab은 여전히
            마운트된 채로 liveOn이 켜져 있으면 배경에서 실시간 엔진 평가를 계속 돌리고, 이건 리뷰
            페이지와 정확히 같은 공용 워커 풀(getAnalysisPool, profile당 하나만 캐시됨)을 나눠 쓴다 —
            "분석 탭과 별도 독립 풀을 쓴다"는 주석은 useEngine(단일 공유 워커)과는 독립이라는 뜻이었을
            뿐, 같은 profile의 분석 풀 자체는 앱 전체에서 하나뿐이라 전혀 독립적이지 않았다. 리뷰가
            열려 있는 동안 이 두 탭에는 liveOn을 강제로 꺼서(!reviewGame) 분석 풀 전체를 리뷰 페이지에
            양보한다 — "분석 모달이 열려 있는 동안 분석 탭 실시간 평가를 멈춘다"던 예전 주석이 가리키던
            의도가 ReviewPage로 교체되며 실제로는 빠져 있었다. (버그 수정) PLAY 페이지도 같은 이유로
            !playGame을 추가했다 — PlayPage가 전체 화면으로 덮어도 밑에 있는 학습 탭 LearnTab은
            언마운트되지 않고 계속 liveOn 실시간 평가를 돌려, useEngine의 단일 공유 워커 큐를 끝없이
            채워 넣는 바람에 PlayPage의 봉 수 요청(engine.evaluateMulti)이 차례를 영영 못 받고 무한정
            "생각하는 중..."에 멈춰 있던 문제(사용자 제보)의 원인이었다. */}
        {/* (v0.7.6, 사용자 요청) 학습 탭의 성장 분석·최근 대국을 분석 탭으로 — 데스크톱은 아래쪽, 모바일은 옆으로 넘기는 2·3페이지(growthHome.jsx). 집중 분석 중에는 숨긴다. */}
        {!winPage && tab === "analysis" && <AnalysisWithGrowth growthJump={growthJump} focusActive={focusActive} analysisNode={<AnalysisTab onOpenProfile={(name) => openUserProfileByUsername(name, { page: true }) /* 집중 분석 화면이 도킹 창을 덮으므로 PC에서도 전체 페이지로 */} engine={engine} liveOn={liveOn && !reviewGame && !playVisible} onFocusActive={setFocusActive} unlockOpening={unlockOpening} chesscom={chesscom} contentVer={contentVer} canEdit={canEdit} canAdd={canAdd} bumpContent={bumpContent} sans={analysisSans} setSans={setAnalysisSans} fenRoot={analysisFenRoot} setFenRoot={setAnalysisFenRoot} future={analysisFuture} setFuture={setAnalysisFuture} extra={analysisExtra} setExtra={setAnalysisExtra} focus={analysisFocus} setFocus={setAnalysisFocus} puzzles={puzzles} onOpenPuzzle={onOpenPuzzle} onOpenPuzzleWizard={onOpenPuzzleWizard} onOpenFocusBranch={setTab} onOpenReview={openReview} onOpenPlay={goToPlayTab} onOpenTournament={onOpenTournament} dailyQuest={dailyQuest} uid={uid} user={user} noteCap={moveNoteCap} onQuestBadgeClick={onQuestBadgeClick} fenSeed={analysisFenSeed} onConsumeFenSeed={() => setAnalysisFenSeed(null)} restoreOffer={analysisOffer} onLoadRestoreOffer={loadAnalysisOffer} onDismissRestoreOffer={dismissAnalysisOffer} />}
          user={user} uid={uid} openAuth={openAuth} chesscom={chesscom} ccName={profile.chesscom} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} growthUid={uid} growthGames={chesscom.games} me={user ? { username: user, nickname: profile.nickname, displayId: profile.displayId, bio: profile.bio, photo: profile.photo, xp: totalXp, puzzleRating, title: currentTitle, legacies: profile.legacies } : null} onOpenTitle={onOpenTitle} engine={engine} reviewSpeed={reviewSpeed} quickReview={quickReview} />}
        {/* (사용자 요청) 도감 탭에서 오프닝 이름을 눌러 집중 분석으로 이동한 경우(focusReturnTab === "dex"),
            집중 분석이 열려 있는 동안에도 이 탭을 언마운트하지 않고 화면에서만 숨긴다 — 그래야 집중
            분석을 닫고 돌아왔을 때 모식도의 팬·줌·펼친 카드가 떠나기 전 그대로 남아 있다(언마운트했다
            재마운트하면 이 상태가 전부 초기화되고, 트리 로딩 연출도 처음부터 다시 재생된다). */}
        {!winPage && (tab === "dex" || focusReturnTab === "dex") && (
          <ActivityVisible.Provider value={tab === "dex"}><div style={tab === "dex" ? undefined : { display: "none" }}>
            <CollectionTab onOpenGame={onOpenGame} onOpenGameAt={onOpenGameAt} onOpenGameAnalyze={onOpenGameAnalyze} key={"dex-" + navNonce} unlockAll={devUnlockAll} liveOn={liveOn} contentVer={contentVer} chesscom={chesscom} earnedTitles={devUnlockAll ? new Set(ALL_TITLE_IDS) : earnedTitles} seenTitles={devUnlockAll ? new Set(ALL_TITLE_IDS) : seenTitles} onSeeTitle={markTitleSeen} titleMetrics={titleMetrics} currentTitle={currentTitle} onEquipTitle={equipTitle} coins={ocCoins} ownedSkins={ownedSkins} boardSkin={boardSkinOk} pieceSkin={pieceSkinOk} onPullGacha={pullGacha} onEquipSkinSet={equipSkinSet} canAdd={canAdd} bumpContent={bumpContent} onOpenOpening={onOpenOpening} onOpenAnalysis={onOpenGame} treeData={dexTreeData} treeVersion={dexTreeVersion} genPriorityRef={dexGenPriorityRef} />
          </div></ActivityVisible.Provider>
        )}
        {/* (사용자 요청) 퍼즐 풀이 카드의 기보를 눌러 집중 분석으로 이동하면 이 화면은 닫히지만
            (onOpenAnalysis → PuzzleSolver의 pickToLearn이 onClose도 함께 부름), App.jsx의
            onOpenLearnFocus가 닫히기 전 puzzleActive를 기억해 뒀다가 집중 분석을 나가면 그 퍼즐을
            같은 라인 그대로 다시 열어준다. */}
        {!winPage && tab === "puzzle" && <PuzzleTab onDailySolved={onSolved} onFriendShared={bumpShareCount} puzzles={puzzles} archivedPuzzles={archivedPuzzles} solved={solved} lineSolves={lineSolves} onLineSolved={onLineSolved} onPuzzleSolveEvent={onPuzzleSolveEvent} onPuzzleRatingEvent={onPuzzleRatingEvent} onSavePuzzle={onSavePuzzle} onDeletePuzzle={onDeletePuzzle} onPuzzleRenamed={onPuzzleRenamed} solveCounts={solveCounts} puzzleSolvers={puzzleSolvers} friendUids={friendUids} solverNames={solverNames} likedPuzzles={likedPuzzles} likeCounts={likeCounts} onToggleLike={onToggleLike} repostedPuzzles={repostedPuzzles} repostCounts={repostCounts} onToggleRepost={onToggleRepost} shareCounts={shareCounts} onShare={onShare} popularityScores={popularityScores} myUid={uid} myUsername={user} puzzleRating={puzzleRating} chesscom={chesscom} chesscomUsername={profile.chesscom} active={puzzleActive} setActive={setPuzzleActive} engine={engine} liveOn={liveOn && !reviewGame && !playVisible} canEdit={canEdit} bumpContent={bumpContent} totalXp={totalXp} onOpenTierMap={() => setTierMapOpen(true)} targetLineNo={puzzleTargetLineNo} onLineChange={onPuzzleLineChange} onOpenAnalysis={(sans) => onOpenAnalysisFocus(sans, "puzzle")} creatorUsernames={creatorUsernames} lineClearOn={lineClearOn} puzzleClearOn={puzzleClearOn} coachBubbleOn={coachBubbleOn} contentVer={contentVer} createSeed={puzzleWizardSeed} onConsumeCreateSeed={() => setPuzzleWizardSeed(null)} onOpenProfile={openUserProfileByUsername} onOpenAnalysisFen={onOpenAnalysisFen} dailyPuzzleStreak={dailyPuzzleStreak} puzzleMomentum={puzzleMomentum} onPublishPost={saveLegacyFromReview} />}
        {!winPage && tab === "learn" && <LearnTab unlockAll={devUnlockAll} onOpenStudyPuzzle={onOpenStudyPuzzle} solvedIds={solved} user={user} uid={uid} friendUids={friendUids} chesscom={chesscom} ccName={profile.chesscom} lessonState={lessonState} onLessonComplete={onLessonComplete} lessonCoins={!!uid} onOpenReview={onOpenGameAnalyze} onGoAnalysis={openGrowthPage} />}
        {/* (v0.5.0 리디자인, 사용자 요청) 플레이 탭도 다른 탭처럼 상단 헤더·하단 탭바가 보이도록,
            화면을 통째로 덮는 오버레이 대신 <main> 안에서 그려지는 평범한 탭 콘텐츠로 바꿨다. 도감
            탭과 같은 이유(위 CollectionTab 주석 참고)로 언마운트는 하지 않고 display:none으로만
            숨긴다 — 그래야 실시간 대국·봇 대국 도중 다른 탭을 잠깐 둘러보고 돌아와도(친구 도전장
            수락처럼 다른 탭에서 openPlay를 직접 부르는 경로 포함) 대국이 끊기거나 기권 처리되지
            않는다(위 openPlay/useLayoutEffect가 이 탭으로 자동 전환해 곧장 보여준다). */}
        {playGame && (
          <ActivityVisible.Provider value={tab === "store"}><div style={tab === "store" ? undefined : { display: "none" }}>
            <PlayPage seed={playGame} playQuest={playQuestSrv || playQuest} loggedIn={!!uid} onClose={requestClosePlay} engine={engine} onOpenReview={openReview} profile={profile} username={user} myUid={uid} onOpenProfile={openUserProfileByUsername} onPvpActiveChange={onPvpActiveChange} specialResume={specialResume} onConsumeSpecialResume={() => setSpecialResume(null)} onResumeSpecial={(g) => setSpecialResume({ gameType: g.game_type, game: g })} myPuzzleRating={puzzleRating} canEditContent={isDev || isCodev} questActive={tab === "store"} dailyQuest={dailyQuest} setDailyQuest={setDailyQuest} recentOpenings={recentOpenings} onOpenOpening={onOpenOpening} hasChesscom={!!profile.chesscom} questHighlight={questHighlight} puzzles={puzzles} puzzleSolved={solved} onOpenPuzzle={onOpenPuzzle} puzzleCtx={{ engine, liveOn, coachBubbleOn, lineClearOn, deleted: deletedPuzzles, lineSolves, likedPuzzles, repostedPuzzles, creatorUsernames, popularityScores, puzzleMomentum, contentVer, myUsername: user, puzzleRating }} />
          </div></ActivityVisible.Provider>
        )}
        {!winPage && tab === "set" && <SettingsTab onOpenFeedback={() => openFeedback({ view: "send" })} onOpenMyProfile={openMyProfilePage} onOpenBlockWindow={() => { if (!dockOn) return false; dock.open({ id: "blocklist", type: "blocklist" }); return true; }} key={"set-" + navNonce} profile={profile} setProfile={setProfile} engine={engine} engineStatus={engine.status} liveOn={liveOn} setLiveOn={setLiveOn} enginePref={enginePref} setEnginePref={setEnginePref} reviewSpeed={reviewSpeed} setReviewSpeed={setReviewSpeed} quickReview={quickReview} quickLocked={!quickReviewAllowed(supporter)} supporter={supporter} setQuickReview={setQuickReview} sharpOn={reviewSharpOn} setSharpOn={setReviewSharpOn} chesscomStatus={chesscom.status} chesscom={chesscom} user={user} myUid={uid} isDev={isDev} isCodev={isCodev} devOn={devOn} setDevOn={setDevOn} codevOn={codevOn} setCodevOn={setCodevOn} canManageCodev={canManageCodev} canEdit={canEdit} bumpContent={bumpContent} contentVer={contentVer} openAuth={openAuth} earnedTitles={earnedTitles} currentTitle={currentTitle} onEquipTitle={equipTitle} onOpenOpening={onOpenOpening} onOpenGame={onOpenGame} onOpenGameAnalyze={onOpenGameAnalyze} totalXp={totalXp} setTotalXp={(v) => economyDevSet(v, null).then((e) => e && applyEconomy(e)).catch(() => { })} puzzleRating={puzzleRating} ocCoins={ocCoins} setOcCoins={(v) => economyDevSet(null, v).then((e) => e && applyEconomy(e)).catch(() => { })} solvedCount={solved.size} lessonState={lessonState} puzzles={puzzles} solved={solved} likedPuzzles={likedPuzzles} likeCounts={likeCounts} onToggleLike={onToggleLike} repostedPuzzles={repostedPuzzles} repostCounts={repostCounts} onToggleRepost={onToggleRepost} shareCounts={shareCounts} onShare={onShare} onOpenPuzzle={onOpenPuzzle} bgmOn={bgmOn} bgmVolume={bgmVolume} onToggleBgm={toggleBgm} onBgmVolumeChange={onBgmVolumeChange} sfxOn={sfxOn} sfxVolume={sfxVolume} onToggleSfx={toggleSfx} onSfxVolumeChange={onSfxVolumeChange} reviewUnlocked={reviewUnlocked} lineClearOn={lineClearOn} setLineClearOn={setLineClearOn} puzzleClearOn={puzzleClearOn} setPuzzleClearOn={setPuzzleClearOn} coachBubbleOn={coachBubbleOn} setCoachBubbleOn={setCoachBubbleOn} mgDangerOn={mgDangerOn} setMgDangerOn={setMgDangerOn} moveFxMode={moveFxMode} setMoveFxMode={setMoveFxMode} onOpenAccountCenter={() => { setAccountCenterOpen(true); pushScreen("account-center"); }} loginShakeTick={loginShakeTick} onOpenUserProfile={openUserProfileByUsername} />}
      </main>

      {/* (버그 수정) 안드로이드 Chrome은 스크롤 중 주소창이 접히고 펼쳐지며 뷰포트 높이가 실시간으로
          바뀌는데, 이때 하단 고정 내비게이션이 별도의 GPU 합성 레이어로 승격돼 있지 않으면 방금
          스크롤된 페이지 내용이 잠깐 다시 그려지며 내비게이션 위로 겹쳐 보이는 경우가 있었다.
          transform으로 강제로 자체 레이어를 만들고 z-index를 명시해 항상 맨 위에 고정되게 한다. */}
      <nav className="oc-nav" style={{ display: winPage ? "none" : undefined, position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 40, background: "linear-gradient(180deg,#2E1B10,#160C06)", borderTop: "1px solid #000", height: 66, paddingBottom: "env(safe-area-inset-bottom)", transform: "translateZ(0)", willChange: "transform" }}>
        {(
          /* (버그·모바일) 6개 탭을 균등 분배 — 고정폭+큰 gap이면 좁은 화면에서 버튼이 찌그러져 라벨이 세로로 깨졌다. */
          <div className="flex" style={{ margin: "0 auto", height: "100%", maxWidth: 560, padding: "0 4px" }}>
            {TABS.map(({ key, label, Icon }) => { const on = tab === key; const badge = key === "dex" ? newUnlocks + newTitles : 0; const questDot = key === "store" && questIconName === "assignment_late"; return (
              <button key={key} onClick={() => switchTab(key)} className="flex flex-col items-center justify-center gap-1" style={{ flex: 1, minWidth: 0, maxWidth: 96, color: on ? T.brassHi : "#8A7458", position: "relative", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                {/* (v0.8.3 렉 수정) layoutDependency={tab} — 없으면 App이 다시 그려질 때마다(분석 탭에서 수를 하나 넘길 때마다) 문서 전체 위치·스크롤을 다시 쟀다 */}
                {on && <motion.span layoutId="oc-tab-ind" layoutDependency={tab} transition={{ type: "spring", stiffness: 420, damping: 32 }} style={{ position: "absolute", top: 0, height: 3, width: 30, borderRadius: 3, background: T.brass, boxShadow: "0 0 10px 1px rgba(236,203,134,.55)" }} />}
                <span key={on ? "on" : "off"} className={on ? "oc-tab-pop" : undefined} style={{ position: "relative" }}>{key === "learn" ? <MaterialIcon name="school" size={20} /> : key === "puzzle" ? <MaterialIcon name="groups" size={20} /> : key === "analysis" ? <MaterialIcon name="analytics" size={20} /> : <Icon size={20} />}{badge > 0 && <span style={{ position: "absolute", top: -5, right: -8, minWidth: 16, height: 16, padding: "0 4px", borderRadius: 8, background: "#D33", color: "#fff", fontSize: 10, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{badge}</span>}{questDot && <span aria-hidden="true" style={{ position: "absolute", top: -3, right: -6, width: 9, height: 9, borderRadius: "50%", background: T.brassHi, border: "1.5px solid #160C06" }} />}</span>
                <span style={{ fontSize: 11, fontWeight: on ? 700 : 500, whiteSpace: "nowrap" }}>{label}</span>
              </button>); })}
          </div>
        )}
      </nav>
      <ScrollTopButton label={t("맨 위로")} />
    </div>
    </VisualPrefsContext.Provider></MinigamePrefsContext.Provider>
    </SkinContext.Provider>
    </LegacyActionsCtx.Provider>
    </EngineContext.Provider>
  );
}