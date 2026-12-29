#!/usr/bin/env node
/** (v0.7.3 재발 방지) 학습 탭 구성(src/app/learn.jsx)이 사용자 요청대로 유지되는지 소스에서 검사한다.
 *  ① (v0.7.4) 일일 퀘스트는 학습 탭이 아니라 플레이 탭에 있다(데스크톱 좌우 분할, 모바일 세로 스크롤). 학습 탭에는 퀘스트 카드·props가 없다.
 *  ② 모바일은 성장 분석·최근 대국 2페이지(LearnPager): 가로 스크롤 스냅 + (v0.7.4) 탭 줄 토글 없음 + 현재 위치 점/번호 + "옆으로 밀어서 이동" 안내 + 다음 페이지가 보이는 폭(calc(100% - …)).
 *  ③ (v0.7.3) 왼쪽(데스크톱)/첫 페이지(모바일)는 프로필이 아니라 성장 분석(GrowthPanel)이고, 최근 대국은 큰 박스(RecentGameBoxes)로 따로 보여 준다. 일일 퀘스트 카드(DailyQuestCard)에는 그라데이션을 쓰지 않는다.
 *  실행: node scripts/check-learn-tab.mjs (npm run build 전에 prebuild로 자동 실행)
 */
import fs from "node:fs";
const rd = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const learn = rd("src/app/learn.jsx"), app = rd("src/App.jsx"), gh0 = rd("src/app/growthHome.jsx");
const fails = [];
const tab = (learn.match(/export function LearnTab[\s\S]*$/) || [""])[0];
if (/DailyQuestCard|questNode|dailyQuest/.test(learn)) fails.push("learn.jsx: 일일 퀘스트는 플레이 탭으로 옮겼으므로 학습 탭에 남기지 않음");
// (v0.7.5) 예전 레슨(LessonMap·LearnFold·mainQuest)이 남으면 안 된다.
if (/LessonMap|LessonScreen|LessonEditor|LearnFold|mainQuest/.test(learn)) fails.push("learn.jsx: 예전 레슨 코드가 남으면 안 됨");
// (v0.7.6, 사용자 요청) 학습 탭 = 레슨 경로(LessonPath) + 맞춤 학습(PracticePanel: 실수 복습·추가 학습). 성장 분석·최근 대국은 분석 탭(growthHome.jsx)으로 옮겼다.
if (!/<LessonPath /.test(tab) || !/<PracticePanel /.test(tab)) fails.push("LearnTab: 레슨 경로(LessonPath)와 맞춤 학습(PracticePanel)이 함께 있어야 함");
if (/<GrowthPanel /.test(learn)) fails.push("learn.jsx: 성장 분석은 분석 탭으로 옮겼음 — 학습 탭에 다시 넣지 말 것");
if (/<LessonPath /.test(rd("src/app/dex.jsx"))) fails.push("dex.jsx: 레슨은 학습 탭으로 옮겼음 — 도감 첫 화면에 다시 넣지 말 것");
if (!/key: "lessons"/.test(tab) || !/key: "practice"/.test(tab) || !/useNarrow\(720\)/.test(tab)) fails.push("LearnTab: 모바일(720px 이하)은 레슨·맞춤 학습 2페이지(SwipePager)여야 함");
if (!/<PracticePanel [^>]*recent=\{src\.recent\}/.test(tab)) fails.push("LearnTab: 맞춤 학습이 성장 분석과 같은 최근 5판(src.recent)을 쓰지 않음");
{ // (v0.7.4) 모바일 가로 스와이프 2페이지는 공용 SwipePager 하나(학습 탭 · 플레이 탭이 같은 디자인). 탭 줄·점·n/N 표시는 없다.
  const pager = rd("src/components/swipePager.jsx"), play = rd("src/app/play.jsx");
  if (!/export function SwipePager/.test(pager)) fails.push("SwipePager 없음");
  if (!/scrollSnapType: "x mandatory"/.test(pager)) fails.push("SwipePager: 가로 스크롤 스냅(scrollSnapType x mandatory)이 없음");
  if (/role="tab"\b/.test(pager) || /idx \+ 1\}\/\{pages\.length\}/.test(pager)) fails.push("SwipePager: 탭 줄/점/n·N 표시가 다시 생김 — 사용자 요청으로 뺐음");
  if (!/calc\(100% - \d+px\)/.test(pager)) fails.push("SwipePager: 다음 페이지가 보이는 폭(calc(100% - Npx))이 아님 — 넘길 수 있다는 단서가 사라짐");
  if (!/옆으로 밀어서 이동/.test(pager)) fails.push("SwipePager: '옆으로 밀어서 이동' 안내가 없음");
  if (!/key="pager-hint"[\s\S]{0,260}bottom: "100%"/.test(pager)) fails.push("SwipePager: 안내가 페이지 위 빈 띠가 아니라 내용 위에 겹침(BUG-362)");
  for (const f of ["src/components/twoPane.jsx", "src/app/puzzlePath.jsx"]) if (!/<SwipePager [^\n]*label=\{false\}/.test(rd(f))) fails.push(f + ": 위 띠가 없는 화면이라 넘김 안내가 머리줄에 잘림(BUG-362)");
  if (/function LearnPager/.test(learn) || !/<SwipePager /.test(learn)) fails.push("learn.jsx: 학습 탭이 공용 SwipePager를 쓰지 않음");
  if (!/<SwipePager /.test(play) || !/key: "play"/.test(play) || !/key: "quest"/.test(play)) fails.push("play.jsx: 모바일 플레이 탭이 게임·퀘스트 2페이지(SwipePager)가 아님");
}
// (v0.7.6) 분석 탭 성장 분석 영역(AnalysisWithGrowth): 모바일은 분석·성장 분석·최근 대국 3페이지, 집중 분석 중에는 1페이지만.
const home = (gh0.match(/export function AnalysisWithGrowth[\s\S]*?\n}\n/) || [""])[0];
for (const k of ["analysis", "growth", "games"]) if (!new RegExp('key: "' + k + '"').test(home)) fails.push("AnalysisWithGrowth: 모바일 페이지 '" + k + "'가 없음");
if (!/useNarrow\(720\)/.test(home)) fails.push("AnalysisWithGrowth: 모바일 기준(720px)이 바뀜");
if (!/if \(!focusActive\) pages\.push/.test(home)) fails.push("AnalysisWithGrowth: 집중 분석 중에는 성장 분석 페이지를 숨겨야 함");
// (v0.7.8, 사용자 요청) 자동 리뷰는 화면에 보이지 않아도 백그라운드에서 — 접속 직후 GROWTH_BG_DELAY_MS 동안만 미뤄 엔진 부팅·분석 탭 첫 평가와 겹치지 않게 한다.
//  보였는지(visible)는 보여 주기 연출(다 끝난 뒤 처음 보일 때 약 5초)에 쓴다.
if (!/active: bgOn \|\| visible/.test(home) || !/onIndexChange=\{setPageIdx\}/.test(home) || !/useSeenOnce\(deskRef\)/.test(home) || !/visible=\{visible\}/.test(home)) fails.push("AnalysisWithGrowth: 자동 리뷰는 백그라운드(bgOn, 접속 뒤 지연) 또는 화면에 보일 때(visible) 돌고, 보였는지를 GrowthPanel에 넘겨야 함");
if (!/export const GROWTH_BG_DELAY_MS = \d{4,5};/.test(gh0)) fails.push("AnalysisWithGrowth: 백그라운드 자동 리뷰 시작 지연(GROWTH_BG_DELAY_MS)이 없음 — 접속 직후 엔진 부팅과 겹침");
if (!/<AnalysisWithGrowth growthJump=\{growthJump\} focusActive=\{focusActive\} analysisNode=\{<AnalysisTab /.test(app)) fails.push("App: 분석 탭이 성장 분석 영역(AnalysisWithGrowth)으로 감싸져 있지 않음");
if (/<UserProfilePage embedded/.test(app)) fails.push("App: 학습 탭에 /user 프로필 페이지가 다시 들어옴(프로필 정보는 성장 분석으로 대체됨)");
{ const dqs = rd("src/app/dailyQuest.jsx"), dq = (dqs.match(/export function DailyQuestCard[\s\S]*?\n}\n/) || [""])[0]; if (!dq) fails.push("DailyQuestCard(dailyQuest.jsx)를 찾지 못함"); else if (/gradient\(/.test(dq)) fails.push("DailyQuestCard: 그라데이션(linear/radial-gradient)을 쓰면 안 됨(단색 면 + 얇은 테두리)"); }
if (!/RecentGameBoxes/.test(gh0)) fails.push("growthHome.jsx: 최근 대국 큰 박스(RecentGameBoxes)를 쓰지 않음");
{ // (v0.7.4) 성장 분석: 맨 위 /user 프로필 상단 정보(칭호·사진·이름·소개·MID·티어/퍼즐 레이팅) → 리뷰 5판 게이트(게이지 바) 또는 마스터 스타일. 나머지 분석 요소는 삭제했다.
  const gr = rd("src/app/growth.jsx");
  const gp = (gr.match(/function GrowthPanelView\(\{[\s\S]*$/) || [""])[0];   // (v0.8.6) memo로 감싼 본체(GrowthPanel = memo(GrowthPanelView))
  if (!gp) fails.push("GrowthPanel을 찾지 못함");
  else {
    // (v0.8.4, 사용자 요청) 프로필 머리(ProfileHead)는 분석 중(AnalysisScanner)에는 안 보이고, 분석이 끝나면 결과 카드(GROWTH_CARD) 맨 위에 함께 묶인다.
    const resI = gp.indexOf("<div style={{ ...GROWTH_CARD");
    if (!(resI > 0 && /^\s*\{me && <ProfileHead /.test(gp.slice(gp.indexOf("\n", resI) + 1)))) fails.push("GrowthPanel: 프로필 머리(ProfileHead)가 결과 카드 맨 위에 없음(프로필과 성장 분석을 한 블록으로)");
    if (/<ProfileBlock|function ProfileBlock/.test(gr)) fails.push("growth.jsx: 분석 중에도 떠 있던 따로 된 프로필 카드(ProfileBlock)가 되살아남");
    if ((gp.match(/<ProfileHead /g) || []).length !== 1) fails.push("GrowthPanel: 프로필 머리는 결과 카드 한 곳에만(분석 중 화면에는 없음)");
    // (v0.7.5, 사용자 요청) 자동 분석 게이지는 /about 수준의 진행 애니메이션(app/growthMotion.jsx AnalysisScanner)으로 바뀌었다
    if (!/<AnalysisScanner /.test(gp) || !/<MasterStyle /.test(gp)) fails.push("GrowthPanel: 자동 분석 진행 화면(AnalysisScanner)과 마스터 스타일(MasterStyle)이 필요함");
    if (/function AutoReviewGate|<AutoReviewGate /.test(gr)) fails.push("growth.jsx: 예전 게이지(AutoReviewGate)는 삭제됨(v0.7.5 사용자 요청) — AnalysisScanner를 쓸 것");
  }
  const gh = (gr.match(/function ProfileHead[\s\S]*?\n}\n/) || [""])[0];
  if (/EquippedTitleFit/.test(gh)) fails.push("ProfileHead: 성장 분석에는 칭호를 표시하지 않음(v0.7.4 사용자 요청)");
  for (const [re, what] of [[/me\.photo/, "프로필 사진"], [/me\.nickname/, "이름"], [/me\.bio/, "소개"], [/#\{mid\}/, "MID"]]) if (!re.test(gh)) fails.push("ProfileHead: " + what + " 표시가 없음(/user 상단 정보)");
  if (/TierRatingRow|puzzleRating|TierStatPill/.test(gr)) fails.push("growth.jsx: 성장 분석에는 퍼즐 티어·레이팅을 표시하지 않음");
  if (!/me=\{p\.me\}/.test(home)) fails.push("AnalysisWithGrowth: GrowthPanel에 내 프로필(me)을 넘기지 않음");
  // (v0.8.6) 자동 리뷰는 AnalysisWithGrowth의 useGrowthAutoReview가 엔진을 받아 돌리고, GrowthPanel에는 엔진 상태(engineStatus)만 넘긴다(memo가 렌더마다 새 엔진 객체에 깨지지 않게).
  if (!/recent=\{src\.recent\}/.test(home) || !/useGrowthAutoReview\(\{[^)]*engine: p\.engine/.test(home) || !/engineStatus=\{p\.engine \? p\.engine\.status : "off"\}/.test(home)) fails.push("AnalysisWithGrowth: 최근 대국(recent)·엔진(useGrowthAutoReview engine, GrowthPanel engineStatus)을 넘기지 않음 — 자동 리뷰를 못 함");
  for (const dead of ["WeaknessMap", "ReviewCards", "OpeningMistakes", "GrowthSummary", "GROWTH_SECTIONS"]) if (new RegExp("function " + dead + "\\b").test(gr)) fails.push("growth.jsx: 삭제한 성장 분석 요소(" + dead + ")가 다시 들어옴");
}
{ // (v0.7.4) 데스크톱 /learn: 화면 높이 2열 대시보드(왼쪽 프로필·일일 퀘스트 정확히 반반, 오른쪽은 최근 대국만), 일일 퀘스트 compact, 최근 대국 박스 확장, 알림 → 학습 탭.
  const wide = (home.match(/className="analysis-growth"[\s\S]*$/) || [""])[0];
  if (!wide || !/gridTemplateColumns: "minmax\(0, 1fr\) minmax\(0, 1fr\)"/.test(wide) || !/\{growthNode\}[\s\S]*\{gamesNode\}/.test(wide)) fails.push("AnalysisWithGrowth: 데스크톱은 분석 아래 2열(왼쪽 성장 분석·오른쪽 최근 대국)이어야 함");
  // 플레이 탭: 일일 퀘스트(데스크톱 좌우 분할 · 모바일 세로 스크롤), 대국 중에는 숨김, 학습 탭 아이콘/알림 연결
  const play = rd("src/app/play.jsx");
  if (!/<DailyQuestCard /.test(play) || !/showQuest/.test(play)) fails.push("PlayPage: 일일 퀘스트 카드(DailyQuestCard)가 없음");
  if (!/step === "setup"/.test((play.match(/const showQuest[^\n]*/) || [""])[0])) fails.push("PlayPage: 대국 중(step=playing)에는 퀘스트를 숨겨야 함");
  // (v0.8.4, 사용자 요청) 두 열 같은 폭(492)·뷰포트 가운데 대칭(스크롤바 폭 절반 보정)
  if (!/maxWidth: 2 \* hubMaxW \+ PLAY_GRID_GAP, margin: "0 auto", display: "grid", gridTemplateColumns: "minmax\(0, 1fr\) minmax\(0, 1fr\)"[^}]*left: scrollbarShift/.test(play) || !/PLAY_HUB_MAX_W_DESKTOP = 492/.test(play)) fails.push("PlayPage: 데스크톱은 같은 폭의 두 열(플레이 허브 | 퀘스트)이 뷰포트 가운데 대칭이어야 함");
  if (!/onQuestBadgeClick = useCallback\(\(openingName\) => \{(?:\s*\/\/[^\n]*)*\s*if \(switchTabRef\.current\) switchTabRef\.current\("store", "\/play"\)/.test(app)) fails.push("App: 분석 탭 퀘스트 배지는 하단 탭과 같은 switchTab으로 플레이 탭 퀘스트 주소(/play)에 가야 함(BUG-181·BUG-228 — 마지막 하위 주소로 가면 퀘스트가 안 보임)");
  { const pl = rd("src/app/play.jsx");
    if (!/if \(step === "playing" && !result\) \{ setQuestPeek\(questHighlight\.nonce\); return; \}/.test(pl) || !/if \(step === "playing" && result\) rematch\(\);/.test(pl) || !/if \(setupOpenRef\.current\) setSetupOpen\(false\);/.test(pl))
      fails.push("플레이 탭: 퀘스트 배지로 들어왔을 때 대국·일반 대국 창이 열려 있으면 퀘스트를 보여 주지 않음(BUG-228)");
    if (!/\{questPeek && dailyQuest && \(/.test(pl) || !/highlight=\{questHighlight\} fill \/>/.test(pl)) fails.push("플레이 탭: 진행 중인 대국 위에 퀘스트 창(questPeek)이 없음(BUG-228)"); }
  if (!/questActive=\{tab === "store"\}/.test(app)) fails.push("App: 퀘스트는 플레이 탭이 보일 때만 마운트(questActive)해야 함 — 숨겨진 탭에서 완료 공개 연출이 먼저 끝나면 안 됨");
  const gh = rd("src/app/gameHistory.jsx"), box = (gh.match(/function GameBox[\s\S]*?\nexport function RecentGameBoxes/) || [""])[0];
  if (!box) fails.push("GameBox를 찾지 못함");
  else {
    if (!/CC_TOAST_LABEL_FONT/.test(box) || !/recordAround\(/.test(box) || !/ccWrColor/.test(box)) fails.push("GameBox: 오프닝 줄이 chess.com 알림과 같은 디자인(CC_TOAST_LABEL_FONT·전적 칩)이 아님");
    if (!/GAME_BOX_KINDS\.map/.test(box) || !/badgeIcon\(k, 17\)/.test(box)) fails.push("GameBox: 좌하단 탁월·유일·실수·블런더 개수가 없음");
    if (!/<Search size=/.test(box) || !/<BestMoveJumpButton/.test(box)) fails.push("GameBox: 대국 보기·리뷰하기는 검색 아이콘 버튼 + 연두색 리뷰 아이콘 버튼이어야 함");
    if (/>\{t\("대국 보기"\)\}<\/button>|>\{summary \? t\("리뷰 보기"\) : t\("리뷰하기"\)\}<\/button>/.test(box)) fails.push("GameBox: 글자 버튼으로 되돌아감");
  }
  const shell = rd("src/app/shell.jsx");
  if (!/export function ChesscomGameToast\(\{[^)]*onOpen/.test(shell)) fails.push("ChesscomGameToast: 알림을 누르면 학습 탭으로 가는 onOpen이 없음");
  if (!/onOpen=\{\(\) => \{ dismissCcToast\(\); switchTab\("analysis"\); \}\}/.test(app)) fails.push("App: chess.com 알림 onOpen이 최근 대국이 있는 분석 탭(switchTab(\"analysis\"))으로 연결되지 않음(v0.7.6)");
}
{ // (v0.8.8, 사용자 요청) 개발자 모드 전체 해금, 단계·장 목록은 1이 맨 아래, 실수 복습 = 실수 기록과 같은 부품, 추가 학습 = 모든 퍼즐에 보드(v0.9.0)
  const les = rd("src/app/lessons.jsx"), path = rd("src/app/puzzlePath.jsx"), pr = rd("src/app/practice.jsx"), th = rd("src/app/themePuzzles.jsx");
  if (!/<LearnTab unlockAll=\{devUnlockAll\}/.test(app) || !/unlockAll=\{unlockAll\}/.test(tab) || (les.match(/lessonStatus\(lessonState/g) || []).length !== 1 || !/lessonStatus\(lessonState, id, unlockAll\)/.test(les)) fails.push("개발자 모드의 레슨 전체 해금(unlockAll)이 레슨 경로까지 이어지지 않음");
  if (!/\[\.\.\.STAGES\]\.reverse\(\)\.map\(\(s\) =>/.test(les) || !/chapters\.map\(\(chId, ci\) => \[chId, ci\]\)\.reverse\(\)/.test(path) || !/ref=\{listToHere\}/.test(les) || !/ref=\{listToHere\}/.test(path)) fails.push("레슨 단계 목록·메인 퍼즐 장 목록: 1이 맨 아래가 아니거나, 열 때 지금 단계로 스크롤하지 않음");
  if (!/<MistakeHead /.test(pr) || !/<MistakeWhy /.test(pr) || !/mistakeBox\(/.test(pr) || !/\.\.\.GROWTH_CARD/.test(pr) || !/\{over && <MistakeWhy/.test(pr) || !/\{over && best\.length/.test(pr)) fails.push("실수 복습: 성장 분석 실수 기록 부품을 쓰지 않거나, 풀기 전에 답(대안 수·이유)을 보여 줌");
  if (!/<StudyCard key=\{row\.id\}/.test(th) || !/\{near && <Preview row=\{row\} size=\{board\} live=\{live\}/.test(th) || /PuzzleReel|PuzzleSolver/.test(th) || !/mode: "study", items: \[\{ lesson \}\]/.test(th)) fails.push("추가 학습: 모든 퍼즐에 보드·풀기 버튼이 있는 목록(StudyList) 또는 실시간 등록(mode: study)이 없음");
}
// (v0.8.9, 사용자 요청) 레슨 영역과 추가 학습 블록은 같은 길이만큼 함께 늘어나고, "성장 분석 보기"는 분석 탭 2페이지로 간다(BUG-304)
{
  const ln = rd("src/app/learn.jsx"), gh = rd("src/app/growthHome.jsx"), ap = rd("src/App.jsx"), th = rd("src/app/themePuzzles.jsx");
  if (!/\(176 - LEARN_EXTRA_H\)/.test(ln) || !/studyExtra=\{mobile \? 0 : LEARN_EXTRA_H\}/.test(ln) || !/h \+ 116 \+ extra/.test(th)) fails.push("학습 탭: 레슨 영역과 추가 학습 블록이 같은 길이(LEARN_EXTRA_H)만큼 늘어나지 않음");
  if (!/onGoAnalysis=\{openGrowthPage\}/.test(ap) || !/switchTab\("analysis"\); setGrowthJump/.test(ap) || !/pagerApi\.current\.go\(1, false\)/.test(gh)) fails.push("성장 분석 보기: 분석 탭 2페이지로 이동하지 않음");
}
// (v0.9.0, 사용자 요청) 추가 학습 "풀기" → 퍼즐 탭, 닫으면 학습 탭의 같은 자리. 자리는 탭 막대로 옮기면 버린다.
{
  const ap = rd("src/App.jsx"), ln = rd("src/app/learn.jsx"), th = rd("src/app/themePuzzles.jsx"), les = rd("src/app/lessons.jsx");
  if (!/studyReturnRef\.current = true; setTab\("puzzle"\); setPuzzleActive\(pz\);/.test(ap) || !/if \(tab === "puzzle"\) \{ setTab\("learn"\)/.test(ap) || !/analysisFocus \|\| savedPuzzleRef\.current\) return;/.test(ap) || !/clearLearnPlace\(\);/.test(ap)) fails.push("추가 학습: 풀기가 퍼즐 탭으로 가지 않거나, 닫아도 학습 탭으로 돌아오지 않음");
  if (!/useState\(takeLearnPlace\)/.test(ln) || !/saveLearnPlace\(\{ win:/.test(ln) || !/startDone=\{backAt === open\.id\}/.test(les) || !/"learn\.studyPos"/.test(th)) fails.push("추가 학습: 돌아왔을 때 떠나던 자리(스크롤·페이지·완료 화면·목록 위치)를 되살리지 않음");
}
if (fails.length) { console.error("✗ learn-tab check 실패:\n" + fails.map((x) => "  " + x).join("\n")); process.exit(1); }
console.log("✓ learn-tab check: 학습 탭(레슨·맞춤 학습)·분석 탭 성장 분석(아래 2열/옆 페이지)·플레이 탭 일일 퀘스트 구성 유지");
