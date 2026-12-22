#!/usr/bin/env node
/** (v0.7.6, 사용자 요청) 소셜 탭(예전 퍼즐 탭) — 인스타그램 피드형 레이아웃 + 유산 게시물.
 *  · mixFeed: 퍼즐 2개마다 유산 1개, 한쪽이 바닥나면 나머지 이어 붙이기, 종류 토글(전체·퍼즐·유산), 순서 유지·중복 키 없음
 *  · 탭 이름 "소셜", 주소 /social(예전 /puzzle도 열림, 퍼즐 고유 주소 /puzzle/번호-라인은 그대로), 서버 유산 피드 RPC 공개 권한
 *  · 퍼즐 탭이 격자(PuzzleCard grid) 대신 SocialFeed 한 줄 피드를 쓰는지
 *  실행: node scripts/check-social-feed.mjs (prebuild로 자동 실행) */
import fs from "node:fs";
import { mixFeed, FEED_KINDS, PUZZLES_PER_LEGACY } from "../src/lib/socialMix.js";
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); };
const P = Array.from({ length: 5 }, (_, i) => ({ id: "pz" + i })), L = Array.from({ length: 4 }, (_, i) => ({ owner: "u" + (i % 2), id: "p" + i }));
const all = mixFeed(P, L);
ok(all.map((x) => x.type[0]).join("") === "pplpplpll", "섞는 순서: 퍼즐 " + PUZZLES_PER_LEGACY + "개마다 유산 1개, 남은 쪽 이어 붙이기 (" + all.map((x) => x.type[0]).join("") + ")");
ok(all.length === 9 && new Set(all.map((x) => x.key)).size === 9, "모든 게시물이 한 번씩, 키 중복 없음");
ok(mixFeed(P, L, "puzzle").every((x) => x.type === "puzzle") && mixFeed(P, L, "legacy").length === 4, "종류 토글(퍼즐만·유산만)");
ok(mixFeed([], L).length === 4 && mixFeed(P, []).length === 5 && mixFeed(null, null).length === 0, "한쪽이 비어도 동작");
ok(mixFeed(P, L, "legacy")[0].post.id === "p0" && mixFeed(P, L)[0].p.id === "pz0", "각 목록의 순서(퍼즐 정렬·유산 최신순)를 지킴");
ok(FEED_KINDS.join() === "all,puzzle,legacy,game", "종류 토글: 전체·퍼즐·유산·대국");
{ // (v0.7.7) 대국 게시물은 유산 묶음에서 오지만 "유산"에서는 빠지고 "대국"에서만 보인다
  const G = [{ owner: "u", id: "g0", kind: "game", entry: { kind: "game" } }, { owner: "u", id: "l0", kind: "best", entry: { kind: "best" } }];
  ok(mixFeed([], G, "game").map((x) => x.post.id).join() === "g0" && mixFeed([], G, "legacy").map((x) => x.post.id).join() === "l0" && mixFeed([], G).length === 2, "대국 필터: 대국만 / 유산 필터: 대국 제외 / 전체: 모두");
}
// 경로
const rd = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const shell = rd("src/app/shell.jsx"), app = rd("src/App.jsx"), puz = rd("src/app/puzzle.jsx"), sql = rd("supabase-setup.sql");
ok(/\{ key: "puzzle", label: t\("소셜"\)/.test(shell), "탭 이름이 '소셜'이 아님");
ok(/puzzle: "\/social"/.test(shell) && /"\/social": "puzzle", "\/puzzle": "puzzle"/.test(shell), "주소 /social(예전 /puzzle도 소셜 탭)");
ok(/if \(\/\^\\\/puzzle\\\/\\d\{6\}-\\d\+\$\/\.test\(pathname/.test(shell), "퍼즐 풀이 고유 주소(/puzzle/번호-라인)는 그대로 소셜 탭으로 열려야 함");
ok(/<SocialFeed puzzles=\{feed\}/.test(puz) && !/gridTemplateColumns: "repeat\(auto-fill,minmax\(210px,1fr\)\)"/.test(puz), "퍼즐 탭이 격자 대신 인스타그램형 한 줄 피드(SocialFeed)를 써야 함");
ok(/openPost: \(link\) => openLegacyPost\(link\)/.test(app), "App이 유산 게시물 열기(openLegacyPost)를 LegacyActionsCtx.openPost로 내려 주지 않음");
ok(/create or replace function public\.social_legacy_feed\(/.test(sql) && /'social_legacy_feed'/.test(sql), "서버 유산 피드(social_legacy_feed)가 없거나 공개 권한 목록에 없음");
ok(/deletion_scheduled_at is null/.test((sql.match(/function public\.social_legacy_feed[\s\S]*?\$\$;/) || [""])[0]), "유산 피드가 탈퇴 유예 계정을 빼지 않음");
// (v0.7.6, 사용자 요청) 게시물 카드: 프로필 원에 색 고리 없음, 이름은 아이디, 숫자는 아이콘 바로 옆(따로 줄 없음), 유산도 리포스트
{ const sf = rd("src/app/socialFeed.jsx");
  ok(!/ring=|ring\b\s*\}/.test((sf.match(/function Avatar[\s\S]*?\n\}\n/) || [""])[0]) && !/<Avatar [^>]*ring=/.test(sf), "프로필 원에 색 고리(ring)가 다시 생김");
  ok(!/ownerInfo\.nickname/.test(sf), "유산 게시물 이름은 닉네임이 아니라 아이디(username)");
  ok(!/t\("좋아요 \{0\}개"/.test(sf) && /<Num n=\{likeCount\}/.test(sf) && /<Num n=\{repostCount\}/.test(sf) && /<Num n=\{shareCount\}/.test(sf), "좋아요·리포스트·공유 숫자는 아이콘 바로 옆(Num)에만");
  ok(/legacy_repost_toggle/.test(sf) && /A\.toggleRepost\(post\)/.test(sf), "유산 게시물 리포스트 버튼이 없음");
  ok(/export function ProfileSocial/.test(sf) && /sbRpc\("social_profile"/.test(sf), "/user 소셜 섹션(ProfileSocial)이 서버 social_profile을 쓰지 않음");
  const fn = (sql.match(/function public\.social_profile[\s\S]*?\$\$;/) || [""])[0];
  ok(/order by t desc/.test(fn) && /reposted_at as t/.test(fn) && /'social_profile'/.test(sql), "social_profile: 게시물 최신순·리포스트한 시각순, 공개 권한");
  ok(/z\.is_public or p_uid = auth\.uid\(\)/.test(fn), "social_profile: 비공개 퍼즐은 주인 본인에게만"); }
// (v0.7.7, 사용자 요청) 퍼즐·유산 게시물 형식 통일 — 같은 머리(PostHead: 프로필 사진·아이디·"종류 · 세부")와 같은 캡션, 같은 정사각 보드
{ const { readFileSync: rf } = await import("node:fs"); const sf = rf(new URL("../src/app/socialFeed.jsx", import.meta.url), "utf8");
  ok((sf.match(/head=\{<PostHead /g) || []).length === 2, "퍼즐·유산 게시물이 같은 머리(PostHead)를 쓰지 않음");
  ok(/const photo = usePhotoOf\(creator\)/.test(sf) && /<PostHead username=\{creator\} photo=\{photo\}/.test(sf), "퍼즐 게시물에 작성자 프로필 사진이 없음");
  ok(/const name = ownerInfo\.username \|\| DEFAULT_CREATOR/.test(sf) && !/ownerInfo\.nickname/.test(sf), "유산 게시물이 아이디 대신 닉네임을 씀");
  ok((sf.match(/<Caption name=/g) || []).length === 2, "퍼즐·유산 캡션 형식이 다름");
  // (v0.8.6, 사용자 요청) 유산 남색 바탕·금색 액자도 없애고 모든 게시물이 같은 금색 배경 — 아래 GoldPostBackdrop 검사가 맡는다
  ok(!/<LegacyFrame \/>/.test(sf), "유산 게시물에 예전 금색 액자가 되살아남(v0.8.6 금색 통일 배경)"); }
// (v0.7.8, 사용자 요청) 소셜 탭 개편 — 연속 출석 "n일", 검색창(번호로 풀기 통합)·필터를 머리줄로, 데스크톱 절반 분할, 게시물 날짜·키워드 박스, 퍼즐 테마별 배경, 티어 육각형
{ const fsR = rd;
  const pz = fsR("src/app/puzzle.jsx"), feed = fsR("src/app/socialFeed.jsx"), pc = fsR("src/app/postComposer.jsx"), bd = fsR("src/components/postBackdrops.jsx");
  ok(/\{t\("\{0\}일", n\)\}/.test(fsR("src/components/streakCount.jsx")), "연속 출석 숫자 뒤에 \"일\"이 없음");
  // (v0.8.6, 사용자 요청) 머리줄을 없애고 일일 퍼즐 캐러셀이 맨 위. 새 게시물은 검색창 오른쪽(예전 필터 자리)의 원형 "+" 버튼, 필터는 한 줄 아래(게시물 종류 줄 오른쪽)
  const sbar = pz.slice(pz.indexOf("const searchBarNode = ("), pz.indexOf("const filterNode = "));
  ok(!/const headerNode = /.test(pz) && /<NewPostButton onClick=/.test(sbar) && !/<PuzzleFilterMenu /.test(sbar) && /const filterNode = <PuzzleFilterMenu /.test(pz) && /tabsRight=\{filterNode\} belowTabs=\{searchNode\}/.test(pz) && /\{tabsRight\}/.test(feed), "새 게시물(원형 +)이 검색창 오른쪽에, 필터가 그 아래 줄에 있지 않음");
  ok(/borderRadius: "50%"/.test(pc.slice(pc.indexOf("export function NewPostButton("), pc.indexOf("export function NewPostButton(") + 1200)) && !/\{t\("새 게시물"\)\}\s*<\/button>/.test(pc), "새 게시물 버튼이 원형 + 버튼이 아님");
  ok(!/StreakAttendAnim/.test(pz), "연속 출석 애니메이션이 되살아남(v0.8.1 사용자 요청으로 삭제)");
  // (v0.8.0, 사용자 요청) 검색창·필터는 일일 퍼즐 캐러셀 아래(데스크톱·모바일 모두)
  ok(/\{storiesNode\}\s*\{searchRowNode\}/.test(pz) && /node: <div style=\{\{ minWidth: 0 \}\}>\{storiesNode\}\{searchRowNode\}\{feedNode\}/.test(pz) && /const searchRowNode = [^\n]*\{searchBarNode\}/.test(pz), "일일 퍼즐 캐러셀이 맨 위, 그 바로 아래 검색창이 아님");
  ok(pz.indexOf("const filterNode = ") > 0 && pz.indexOf("const filterNode = ") < pz.indexOf("const feedNode = ("), "filterNode가 feedNode보다 늦게 만들어짐(정의 전 참조)");
  ok(/aria-label=\{t\("오프닝\/생성자 검색 또는 퍼즐 번호\/일일 퍼즐 날짜 입력"\)\}/.test(pz)   /* (v0.8.0, BUG-204) 화면 안내(placeholder)는 짧게, 전체 설명은 aria-label */ && !/onChange=\{\(e\) => setNumInput\(e\.target\.value/.test(pz), "번호로 풀기 입력창이 검색창에 통합되지 않음");
  ok(/const numInput = useMemo\(\(\) => \{ const q = searchQuery\.trim\(\)/.test(pz) && /if \(e\.key === "Enter" && numInput\) solveByInput\(\)/.test(pz), "검색어가 번호·날짜면 번호로 풀기로 동작해야 함");
  // (v0.8.8, 사용자 요청) 좌우 여백은 다른 탭과 같게(바깥 main 폭 안), 게시물은 데스크톱에서 한 줄에 2개
  ok(/className="social-tab" style=\{\{ display: "grid", gridTemplateColumns: "minmax\(0, 1fr\) 41%"/.test(pz) && !/className="social-tab"[^\n]*100vw/.test(pz) && /cols=\{socialWide \? 2 : 1\}/.test(pz) && /"repeat\(" \+ cols \+ ", minmax\(0, 1fr\)\)"/.test(feed), "데스크톱 소셜 탭: 본문 폭 안 배치 또는 게시물 2열이 아님");
  ok(/const DAILY_ACTIVE_SCALE = 1\.\d+/.test(pz) && /side \* DAILY_SHIFT/.test(pz), "일일 퍼즐 캐러셀: 고른 날짜 카드 확대(여백 유지)가 없음");
  ok(/date=\{createdAt === undefined \? "" : dateOrToday\(createdAt\)\} keywords=\{keywords\}/.test(feed) && /date=\{dateOrToday\(post\.savedAt\)\}/.test(feed) && /flex: 1, minWidth: 0 \}\}>\{\(keywords \|\| \[\]\)[^\n]*<KwBox key=[^\n]*\n\s*<span data-post-date/.test(feed), "게시물 키워드 박스 좌하단·날짜(없으면 오늘, v0.7.9) 우하단(v0.8.6)이 아님");
  ok(!/>#\{labels\[k\] \|\| k\}</.test(feed), "퍼즐 테마를 # 대신 박스로 표기해야 함");
  ok(/const POST_BOARD_FRAC = 0\.95;/.test(feed), "게시물 보드 크기(v0.7.9: 0.6 → 0.8, v0.8.0: 0.9, v0.8.1: 0.95)가 아님");
  // (v0.8.8, 사용자 요청) 모든 게시물의 배경 장식 삭제 — 미디어 칸은 단색 바탕 하나, 종류별 배경·액자·금색 장식이 되살아나지 않게
  { const pm = feed.slice(feed.indexOf("function PostMedia("), feed.indexOf("function PostMedia(") + 700);
    ok(!/Backdrop|LegacyFrame|POST_BG\./.test(feed) && !/gradient|<svg|animation/.test(pm) && /const POST_MEDIA_BG = "#[0-9A-F]{6}"/.test(feed) && (feed.match(/media=\{<PostMedia>/g) || []).length === 2, "게시물 배경에 장식이 남아 있음(단색 바탕이어야 함)"); }
  ok(/creator = creator \|\| DEFAULT_CREATOR;/.test(feed) && /ownerInfo\.username \|\| DEFAULT_CREATOR/.test(feed) && /export const DEFAULT_CREATOR = "openchesskr";/.test(feed), "생성자 정보가 없는 게시물은 openchesskr로 보여야 함(v0.7.9)");
  ok(/<TierOctFrame tierKey=\{tier\.key\}/.test(pz) && /const octClip = /.test(pz) && /<TierBackdrop tierKey=\{tierKey\} on narrow=\{false\} compact \/>/.test(pz), "퍼즐 티어 박스가 팔각형 + 티어 여정 디자인(TierOctFrame·TierBackdrop)이 아님"); }
// (v0.7.8, 사용자 요청 2차) 게시물 ⋮ 메뉴(남: 신고·관심 없음 / 나: 삭제), 재생·풀기 버튼 제거, 오른쪽 영역(모바일 2페이지)·리더보드·친구 퍼즐 현황
{ const feed = rd("src/app/socialFeed.jsx"), pz = rd("src/app/puzzle.jsx"), side = rd("src/app/puzzleSide.jsx"), sql = rd("supabase-setup.sql");
  ok(/function PostMenu\(/.test(feed) && (feed.match(/menu=\{<PostMenu /g) || []).length === 2, "퍼즐·유산 게시물 모두 우상단 세로 점 메뉴(PostMenu)가 있어야 함");
  ok(/t\("신고하기"\)/.test(feed) && /t\("관심 없음"\)/.test(feed) && /t\("삭제"\)/.test(feed) && /<ReportSheet /.test(feed) && /userReport\(uid, null, reason/.test(feed), "메뉴: 남의 게시물은 신고·관심 없음, 내 게시물은 삭제");
  ok(!/t\("풀기"\)\}/.test(feed) && !/t\("재생"\)\}/.test(feed) && !/ctaBtn/.test(feed), "게시물에 재생·풀기 버튼이 남아 있음");
  ok(/filter\(\(it\) => !isHiddenPost\(it\.key\)/.test(feed) && /hidePost\(postKey\)/.test(feed), "관심 없음으로 숨긴 게시물을 피드에서 빼지 않음");
  ok(/<SwipePager pages=\{\[\s*\{ key: "feed"[\s\S]*\{ key: "side", node: <div style=\{\{ minWidth: 0 \}\}>\{sideNode\}/.test(pz), "모바일 오른쪽 영역이 옆으로 넘기는 2페이지가 아님");
  ok(/const sideNode = \(\s*<>\s*\{tierNode\}\s*<PuzzleSidePanels /.test(pz), "오른쪽 영역에 티어 박스 아래 리더보드·친구 현황이 없음");
  ok(/sbRpc\("leaderboard_top"/.test(side) && /sbRpc\("puzzle_rating_leaderboard"/.test(side) && !/function FriendsPuzzle\(/.test(side), "퍼즐 XP·레이팅 리더보드가 없거나 친구 퍼즐 현황(v0.8.1 삭제)이 되살아남");
  // (v0.8.1, 사용자 요청) 랭킹 블록 — 금색 "랭킹", 플레이 탭과 같은 종목 아이콘(RankIcon), 사진·닉네임·@아이디 줄, 1~3위 검색 창 메달, XP는 티어 아이콘, "나" 표시 없음, 끝없이 더 받기
  ok(/color: "#A8842F"[^}]*\}\}>\{t\("랭킹"\)\}/.test(side) && /<RankIcon kind=\{page\.key\}/.test(side) && /"\/rank-" \+ rank \+ "\.png"/.test(side) && /@\{handle\}/.test(side) && /<TierLogoDisc tierKey=\{info\.tier\.key\}/.test(side), "랭킹 블록 디자인(금색 제목·종목 아이콘·메달·사진/닉네임/@아이디·XP 티어 아이콘)이 없음");
  ok(!/t\("나"\)/.test(side) && !/\+ extra/.test(side) && /label=\{t\("\{0\}판", fmt\(r\.games\)\)\}/.test(side), "랭킹에 \"나\" 표시가 남았거나 판수가 [object Object]로 보일 수 있음(tx 결과를 문자열에 이어 붙임)");
  ok(/new IntersectionObserver\(/.test(side) && /setLimit\(\(n\) => Math\.min\(RANK_MAX, n \+ RANK_STEP\)\)/.test(side) && /least\(greatest\(p_limit, 1\), 1000\)/.test(sql), "랭킹이 아래로 끝없이 더 받지 않음(보초·서버 상한 1000)");
  // (v0.8.0, 사용자 요청) 리더보드는 블록 하나에 종목별 좌우 넘김(일반 대국·미니게임 4종·퍼즐 XP·퍼즐 레이팅·칭호) + 전체/친구 토글, 이름은 "퍼즐 XP"처럼
  ok(/function Leaderboards\(/.test(side) && ["chess", "coord", "knight", "attack", "rush", "xp", "rating", "titles"].every((k) => side.includes('{ key: "' + k + '"'))
    && /sbRpc\("minigame_leaderboard", \{[^}]*p_scope: scope/.test(side) && /\["friends", t\("친구"\)\]/.test(side) && !/리더보드"\)/.test(side.replace('t("리더보드")', "")), "리더보드가 한 블록 좌우 넘김 + 전체/친구 토글(종목명만 표기)이 아님");
  // (v0.8.8, 사용자 요청) 미니게임 4종은 "미니게임" 하나, 퍼즐 XP·레이팅은 "퍼즐" 하나 — 종류는 아랫줄. 모든 종목이 묶음에 꼭 한 번 들어 있어야 한다(빠지면 고를 수 없다)
  { const pages = [...side.slice(side.indexOf("const LB_PAGES"), side.indexOf("const LB_GROUPS")).matchAll(/\{ key: "(\w+)"/g)].map((m) => m[1]);
    const inG = [...side.slice(side.indexOf("const LB_GROUPS"), side.indexOf("const pageOf")).matchAll(/pages: \[([^\]]*)\]/g)].flatMap((m) => m[1].match(/\w+/g));
    ok(pages.length >= 9 && [...pages].sort().join() === [...inG].sort().join(), "랭킹 종목과 묶음(LB_GROUPS)이 맞지 않음");
    ok(/pages: \["coord", "knight", "attack", "rush"\]/.test(side) && /pages: \["xp", "rating"\]/.test(side) && (side.match(/<SubPills /g) || []).length === 2, "랭킹의 미니게임·퍼즐 묶음 또는 아랫줄 알약이 없음"); }
  ok(/create or replace function public\.puzzle_rating_leaderboard\(/.test(sql) && /'puzzle_rating_leaderboard'/.test(sql), "퍼즐 레이팅 리더보드 RPC(또는 권한 목록)가 없음"); }
// (v0.8.6, 사용자 요청) 채팅 공유 카드(퍼즐·유산·리뷰·코드 미리보기·투표·퀴즈·룰렛·같이 보기·대국 신청)는 한 디자인(components/chatShareCard.jsx)
{ const so = rd("src/app/social.jsx"), cp = rd("src/components/chatPlus.jsx"), cc = rd("src/components/chatCards.jsx"), sc = rd("src/components/chatShareCard.jsx");
  ok(/export const CHAT_CARD = /.test(sc) && /<GoldPostBackdrop \/>/.test(sc), "채팅 공유 카드 공통 틀(CHAT_CARD·금색 매트)이 없음");
  ok(/<ChatPuzzleShare pz=\{pz\}/.test(so) && /<ChatLegacyShare lp=\{lp\}/.test(so) && !/<PuzzleCard p=\{pz\}/.test(so) && /\.\.\.CHAT_CARD, width: 248/.test(so) && /<ChatGoldPanel style=/.test(so), "채팅 퍼즐·유산·리뷰·대국 신청 카드가 통일 디자인이 아님");
  ok((cp.match(/\.\.\.CHAT_CARD/g) || []).length >= 4 && /const CARD = \{ \.\.\.CHAT_CARD/.test(cc) && /<ChatGoldPanel /.test(cc) && !/background: "#fff", border: "1px solid #E4D5B6", boxShadow: "0 3px 10px/.test(cp + cc), "채팅 코드 미리보기·투표·같이 보기·퀴즈·룰렛 카드가 통일 디자인이 아님"); }
// (v0.8.8, BUG-284) 옆 영역이 스크롤을 따라오려면(sticky) body가 스크롤 상자가 되면 안 된다. BUG-285: 일일 퍼즐 카드 폭은 테두리·여백을 포함한 값
ok(/@supports \(overflow-x: clip\) \{ body \{ overflow-x: clip; \} \}/.test(rd("src/index.css")) && /<aside style=\{\{ position: "sticky"/.test(rd("src/app/puzzle.jsx")), "body가 overflow-x: hidden 스크롤 상자라 소셜·도감 옆 영역(sticky)이 스크롤을 따라오지 않음");
ok(/width: DAILY_CARD_W, boxSizing: "border-box"/.test(rd("src/app/puzzle.jsx")), "일일 퍼즐 카드 폭이 DAILY_CARD_W와 달라 카드 사이 여백이 어긋남");
if (fails.length) { console.error("✗ check-social-feed 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✓ check-social-feed: 소셜 탭(/social) 피드 섞기·종류 토글·유산 피드 RPC 유지");
