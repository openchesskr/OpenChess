#!/usr/bin/env node
/** (v0.7.4 재발 방지) 플레이 퀘스트: 일반 대국·미니게임 이벤트가 맞게 쌓이고, 초기화 없이 쌓이며(v0.7.6), 서버 보상표와 같으며, 잘못된 값은 거르는지 + play.jsx·App의 연결.
 *  실행: node scripts/check-play-quest.mjs (prebuild로 자동 실행) */
import fs from "node:fs";
import { applyPlayEvent, emptyPlayQuest, normalizePlayQuest, normalizeServerPlayQuest, unclaimedKeys, PLAY_QUESTS, PLAY_QUESTS_ALL, PLAY_QUEST_CHAPTERS, chapterUnlocked, currentChapter, PLAY_QUEST_COINS, questDone, clearedCount, GAME_MIN_PLIES, LONG_GAME_PLIES, emitPlayEvent, onPlayEvent } from "../src/lib/playQuest.js";
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); };
let s = emptyPlayQuest();
ok(clearedCount(s) === 0, "처음엔 하나도 클리어되지 않음");
s = applyPlayEvent(s, { type: "game", won: true, plies: GAME_MIN_PLIES - 1 });
ok(s.game === 0, "너무 짧은 대국(기권 등)은 인정하지 않음");
s = applyPlayEvent(s, { type: "game", won: true, plies: LONG_GAME_PLIES });
ok(s.game === 1 && s.win === 1 && s.long === 1, "충분히 긴 승리 대국: 끝까지·승리·40수 이상이 함께 오름");
s = applyPlayEvent(s, { type: "game", won: false, plies: 40 });
ok(s.game === 2 && s.win === 1 && s.long === 1, "패배 대국은 승리·40수 이상을 올리지 않음");
s = applyPlayEvent(s, { type: "minigame", game: "coord" }); s = applyPlayEvent(s, { type: "minigame", game: "coord" });
ok(s.mg === 2 && s.kinds.length === 1, "같은 미니게임을 두 번 해도 종류는 1");
s = applyPlayEvent(s, { type: "minigame", game: "knight" });
ok(s.kinds.length === 2 && PLAY_QUESTS.every((q) => questDone(q, s)) && clearedCount(s) === PLAY_QUESTS.length, "조건을 모두 채우면 전부 클리어");
ok(applyPlayEvent(s, { type: "minigame", game: "BAD KEY" }).kinds.length === 2, "이상한 미니게임 이름은 종류에 넣지 않음");
ok(applyPlayEvent(s, null).game === s.game && applyPlayEvent(s, { type: "?" }).mg === s.mg, "알 수 없는 이벤트는 무시");
// (v0.7.6, 사용자 요청) 초기화 없음 — 옛 버전의 날짜(date)가 붙은 저장값도 숫자를 그대로 이어 간다.
ok(normalizePlayQuest({ ...s, date: "2020-01-01" }).game === s.game, "날짜가 지나도 진행값이 초기화되면 안 됨");
ok(normalizePlayQuest({ game: "x", kinds: "no", mg: -3 }).mg === 0, "잘못된 저장값은 0/빈 값으로");
// 서버 진행값: kinds는 숫자, claimed에 모르는 키는 버림, 클리어했지만 안 받은 퀘스트만 수령 대상
{ const sv = normalizeServerPlayQuest({ game: 3, win: 0, long: 1, mg: 2, kinds: 1, claimed: ["game", "hack"] });
  ok(sv && sv.server && sv.claimed.join() === "game", "서버 진행값 검증(모르는 키 제거)");
  ok(unclaimedKeys(sv).join() === "long,mg", "수령 대상: 클리어했고 아직 안 받은 퀘스트만(" + unclaimedKeys(sv).join() + ")");
  // (v0.7.8, 사용자 요청) 장 — 1장을 다 깨기 전에는 2장 보상을 요청하지 않는다(진행 값이 2장 목표를 넘어도)
  const big = normalizeServerPlayQuest({ game: 30, win: 30, long: 30, mg: 30, mgwin: 0, kinds: 1, claimed: [] });
  ok(!chapterUnlocked(big, 2) && currentChapter(big) === 1 && !unclaimedKeys(big).some((k) => k.startsWith("c")), "1장 미완료면 2장이 잠기고 2장 보상을 요청하지 않음");
  const ch2 = normalizeServerPlayQuest({ game: 30, win: 30, long: 30, mg: 30, mgwin: 0, kinds: 4, claimed: [] });
  ok(chapterUnlocked(ch2, 2) && chapterUnlocked(ch2, 3) && currentChapter(ch2) === 3 && unclaimedKeys(ch2).includes("cthreegame") && !unclaimedKeys(ch2).includes("cthreemgwin"), "1·2장을 다 깨면 3장이 열리고 그 장의 클리어 퀘스트만 수령");
  ok(PLAY_QUEST_CHAPTERS.length >= 2 && PLAY_QUEST_CHAPTERS.every((ch) => ch.length === 5), "장마다 퀘스트 5개");
  ok(applyPlayEvent(emptyPlayQuest(), { type: "minigame", game: "coord", won: true }).mgwin === 1 && applyPlayEvent(emptyPlayQuest(), { type: "minigame", game: "coord" }).mgwin === 0, "미니게임 대전 승리만 mgwin을 올림");
  ok(unclaimedKeys(s).length === 0, "이 기기 값(로그인 전)으로는 보상을 요청하지 않음");
  ok(normalizeServerPlayQuest({ error: "x" }) === null, "모양이 틀린 서버 응답은 null"); }
// 서버 보상표(economy_params().playQuests)와 클라이언트 목표치·금액, 서버 집계 기준(20수·80수)이 같아야 한다.
{ const sql = fs.readFileSync(new URL("../supabase-setup.sql", import.meta.url), "utf8");
  const m = /"playQuests": (\{[^\n]*\}\}),/.exec(sql);
  const P = m ? JSON.parse(m[1]) : null;
  ok(P && PLAY_QUESTS_ALL.every((q) => P[q.key] && P[q.key].target === q.target && P[q.key].coins === q.coins && P[q.key].metric === q.metric && P[q.key].chapter === q.chapter) && Object.keys(P).length === PLAY_QUESTS_ALL.length, "서버 playQuests(장·진행 필드·목표·코인)와 클라이언트 PLAY_QUEST_CHAPTERS가 다름");
  ok(PLAY_QUESTS.every((q) => q.coins === PLAY_QUEST_COINS), "1장 코인이 PLAY_QUEST_COINS와 다름");
  ok(PLAY_QUESTS_ALL.every((q) => /^[a-z]{1,16}$/.test(q.key)) && new Set(PLAY_QUESTS_ALL.map((q) => q.key)).size === PLAY_QUESTS_ALL.length, "퀘스트 키는 서버 형식(영문 소문자 1~16자)이고 겹치지 않아야 함");
  ok(/v_have := \(v_counts ->> coalesce\(v_q ->> 'metric', p_key\)\)::bigint;/.test(sql) && /'chapter locked'/.test(sql), "서버 보상 수령이 진행 필드(metric)·장 잠금을 확인하지 않음");
  const cnt = /function public\._play_quest_counts[\s\S]*?\$\$;/.exec(sql);
  ok(cnt && [...new Set(PLAY_QUESTS_ALL.map((q) => q.metric))].every((mt) => cnt[0].includes("'" + mt + "'")), "서버 _play_quest_counts에 장 퀘스트의 진행 필드가 없음");
  const counts = /function public\._play_quest_counts[\s\S]*?\$\$;/.exec(sql);
  ok(counts && new RegExp("plies >= " + GAME_MIN_PLIES + "\\b").test(counts[0]) && new RegExp("plies >= " + LONG_GAME_PLIES + "\\b").test(counts[0]), "서버 _play_quest_counts의 대국 인정 기준(20수·80수)이 클라이언트와 다름");
  ok(/'economy_claim_play_quest', 'play_quest_status'/.test(sql), "플레이 퀘스트 RPC가 로그인 사용자 권한 목록(v_auth)에 없음"); }
// 이벤트 통로
{ let got = null; const off = onPlayEvent((e) => { got = e; }); onPlayEvent(() => { throw new Error("x"); }); emitPlayEvent({ type: "game" }); off(); ok(got && got.type === "game", "이벤트 구독·한 구독자 오류가 다른 구독자를 막지 않음"); }
// 연결
const rd = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const play = rd("src/app/play.jsx"), app = rd("src/App.jsx");
ok(/emitPlayEvent\(\{ type: "game"/.test(play), "play.jsx: 일반 대국 종료 시 emitPlayEvent");
ok(/emitPlayEvent\(\{ type: "minigame"/.test(play), "play.jsx: 미니게임 종료 시 emitPlayEvent");
ok(/onPlayEvent\(/.test(app) && /applyPlayEvent\(/.test(app) && /playQuest/.test(app.match(/progressSave\([^)]*\)/)?.[0] || "") , "App: 이벤트를 받아 쌓고 진행 정보에 저장");
ok(/playQuestStatus\(\)/.test(app) && /economyClaimPlayQuest\(key\)/.test(app) && /unclaimedKeys\(st\)/.test(app), "App: 서버 진행값을 받아 클리어한 퀘스트 보상을 요청하지 않음");
// (v0.7.8, 사용자 요청) 플레이 탭 — 일반 대국과 미니게임 사이 데크메이트(출시 예정), 데스크톱 2×2 정렬, 장 단위 플레이 퀘스트 화면, 일일 퀘스트 보상 코인
{ const dq = rd("src/app/dailyQuest.jsx");
  // (v0.8.4, 사용자 요청) 순서는 일반 대국 → 퍼즐 → 데크메이트 → 미니게임
  const i1 = play.indexOf("<PlayNormalButton "), i1b = play.indexOf("<PlayPuzzleButton "), i2 = play.indexOf("<DeckmateButton "), i3 = play.indexOf("<PlaySpecialGames ");
  ok(i1 > 0 && i1b > i1 && i2 > i1b && i3 > i2, "플레이 탭 블록 순서가 일반 대국 → 퍼즐 → 데크메이트 → 미니게임이 아님");
  // (v0.8.1, 사용자 요청) 휴대폰 넘김 페이지 — 일일 퀘스트와, 플레이 퀘스트는 미니게임 블록과 아래 끝 맞춤(pagedH).
  //  (v0.8.3, 사용자 요청) 데크메이트는 처음 크기 그대로, 남는 높이는 그 아래 퍼즐 버튼이 채운다(pagedH.puzzle).
  //  (v0.8.4, 사용자 요청) 세 블록(일반 대국·퍼즐·데크메이트)은 같은 크기 — 데스크톱은 칸을 셋이 똑같이 나누고(fill), 휴대폰은 같은 높이(pagedH.block),
  //  일일 퀘스트 = 세 블록 합(아래 끝 정확히 맞춤), 칸 최소 높이는 예전 배치의 합(playStackMinH).
  ok(["PlayNormalButton", "PlayPuzzleButton", "DeckmateButton"].every((n) => new RegExp("<" + n + " [^\\n]*fill=\\{gridMode\\} height=\\{blockH\\} \\/>").test(play))
    && /dq: 3 \* block \+ 2 \* PLAY_BLOCK_GAP/.test(play) && /Math\.max\(D, playStackMinH\(w\)\)/.test(play) && /height: pagedH\.dq \|\| undefined/.test(play) && /height: pagedH\.pq \|\| undefined/.test(play), "플레이 탭: 세 블록 같은 크기·일일 퀘스트·플레이 퀘스트 높이 맞춤(pagedH)이 없음");
  // (v0.8.1, 사용자 요청) 영어는 금색 표지 = 게임 한 줄 설명, 흰 이름 = 영문 모드 이름(표지와 이름이 같은 말을 되풀이하지 않게)
  { const mh = rd("src/components/modeHero.jsx");
    ok(/if \(lang === "en" && MODE_TITLES_EN\[mode\]\) return \{ kicker: MODE_TAGLINES_EN\[mode\], title: MODE_TITLES_EN\[mode\] \};/.test(mh) && /\{head\.kicker\}/.test(mh) && /\{head\.title\}/.test(mh), "모드 소개 박스: 영어 머리글 규칙(modeHeading)이 없음");
    ok((play.match(/modeHeading\(/g) || []).length >= 5, "플레이 탭 카드·매칭 화면이 영어 머리글 규칙(modeHeading)을 쓰지 않음"); }
  ok(!/장의 퀘스트를 모두 클리어하면/.test(dq), "플레이 퀘스트 설명 문구가 다시 들어감(v0.8.1 사용자 요청으로 삭제)");
  // (v0.8.6, BUG-261) 블록 제목이 휴대폰 오른쪽 칸에 들어가는 크기이고, 낱말 중간에서 줄을 바꾸지 않는다("데크메이/트" 재발 방지)
  ok(/data-play-title="" style=\{\{ fontSize: "clamp\(18px, 6cqw, 52px\)"[^}]*wordBreak: "keep-all"/.test(play), "플레이 블록 제목 크기·낱말 단위 줄바꿈(BUG-261)이 없음");
  // (v0.8.6, 사용자 요청) 데크메이트 출시: 출시 예정 막이 사라지고 버튼이 게임 허브를 연다.
  ok(!/t\("출시 예정"\)/.test(play.slice(play.indexOf("function DeckmateButton"), play.indexOf("function DeckmateButton") + 4000)) && /<button[^>]*data-deckmate/.test(play), "데크메이트 버튼이 출시 예정 상태로 남아 있거나 눌러서 열 수 없음");
  ok(/gridTemplateAreas: '"hub dq" "mg pq"'/.test(play) && /alignItems: "stretch"/.test(play), "데스크톱 2×2 격자(일반 대국+데크메이트↔일일 퀘스트, 미니게임↔플레이 퀘스트)가 없음");
  ok(/position: "absolute", inset: 0 \}\}><PlayQuestCard [^>]*fill \/>/.test(play) && /<DailyQuestCard [^>]*fill \/>/.test(play), "플레이 퀘스트는 미니게임 블록 높이에, 일일 퀘스트는 1줄 높이에 맞춰야 함(fill)");
  ok(!/보상 받음/.test(dq) && /t\("완료"\)/.test(dq), "퀘스트 클리어 문구는 \"완료\"");
  ok(/t\("\{0\}장", view\)/.test(dq) && /t\("이전 장"\)/.test(dq) && /t\("다음 장"\)/.test(dq) && /<Lock /.test(dq) && !/\{done\}\/\{PLAY_QUESTS\.length\}/.test(dq), "플레이 퀘스트 우상단은 n/5 대신 n장 + 이전·다음 장 버튼, 잠긴 장은 자물쇠");
  ok(!/<Gem /.test(dq) && /coin = z\(46\)/.test(dq) && /<CoinIcon size=\{coin\} \/>/.test(dq), "일일 퀘스트 완료 보상 아이콘 자리에 큰 OC 나이트 코인"); }
// (v0.7.8 BUG-181) 분석 탭 수 블록의 퀘스트 배지 → 플레이 탭: 하단 탭과 같은 switchTab으로(주소 /play·urlTabRef까지). setTab만 부르면 플레이 탭에 한 번 다녀온 뒤엔 주소가 안 바뀌어 탭 상태가 어긋난다.
{ const qb = (app.match(/const onQuestBadgeClick = useCallback\([\s\S]*?\}, \[\]\);/) || [""])[0];
  ok(/switchTabRef\.current\("store", "\/play"\)/.test(qb) && /switchTabRef\.current = switchTab;/.test(app), "퀘스트 배지가 switchTab(주소·탭 동기화)으로 플레이 탭에 가지 않음"); }
if (fails.length) { console.error("✗ play-quest check 실패:\n" + fails.map((x) => "  " + x).join("\n")); process.exit(1); }
console.log("✓ play-quest check: 이벤트 집계·초기화 없음·서버 진행값·보상표 일치·연결 통과");
