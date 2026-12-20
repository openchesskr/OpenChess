// (v0.8.4, BUG-241) 새로고침하면 분석 탭 보드 포지션이 사라지던 문제 재발 방지 — prebuild.
//  ① 분석 포지션 전용 키(lib/analysisPos.js) 저장·복원 왕복, 잘못된 값 거르기
//  ② App: 기기 저장(flushLocalSave)이 작은 포지션 키를 큰 JSON보다 먼저 쓰고, 복원은 큰 JSON 복원 try 밖에서 따로 한다
//  ③ 근본 원인 — 리뷰 결과 캐시가 쌓이기만 해 저장 한도를 채움: 최근 REVIEW_CACHE_MAX판만 유지, 공간이 모자라면 오래된 리뷰 결과부터 비우고 다시 저장(lib/storageRoom.js)
import { readFileSync } from "node:fs";
import path from "node:path";
import { analysisPosKey, parseAnalysisPos, serializeAnalysisPos, consumeFreshVisit, restoreOfferOf, saveRestoreOffer, loadRestoreOffer, RESTORE_WINDOW_MS } from "../src/lib/analysisPos.js";
import { setItemRoomy, pruneReviewCache, REVIEW_CACHE_MAX, REVIEW_RESULT_PREFIX } from "../src/lib/storageRoom.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };

const pos = { sans: ["e4", "e5", "Nf3"], future: ["Nc6", "Bb5!?"], fenRoot: { fen: "8/8/8/8/8/8/8/K6k w - - 0 1" }, extra: { "e4 e5": ["d4"] }, focus: { sans: ["e4"], san: "e5" }, t: 1700000000000 };
const back = parseAnalysisPos(serializeAnalysisPos(pos));
ok(back && JSON.stringify(back) === JSON.stringify(pos), "분석 포지션 저장→복원 왕복이 같지 않음");
ok(parseAnalysisPos("{bad") === null && parseAnalysisPos(null) === null && parseAnalysisPos(JSON.stringify({ v: 1, sans: "e4" })) === null, "깨진 값·수순이 배열 아닌 값을 거르지 않음");
const partial = parseAnalysisPos(JSON.stringify({ v: 1, sans: ["d4"], future: 3, fenRoot: [], extra: null, focus: "x" }));
ok(partial && partial.sans[0] === "d4" && partial.future.length === 0 && partial.fenRoot === null && partial.focus === null, "값 하나가 이상할 때 나머지(수순)를 살리지 않음");
// ④ (v0.8.5) 새로 접속 / 새로고침 구분과 6시간 불러오기 제안
{ const mem = () => { const d = new Map(); return { getItem: (k) => (d.has(k) ? d.get(k) : null), setItem: (k, v) => d.set(k, String(v)), removeItem: (k) => d.delete(k) }; };
  const ss = mem();
  ok(consumeFreshVisit(ss) === true && consumeFreshVisit(ss) === false, "새로 접속(첫 번째)과 새로고침(두 번째)을 구분하지 못함");
  const now = 1800000000000, p = parseAnalysisPos(serializeAnalysisPos({ sans: ["e4", "e5"], t: now - 3600e3 }));
  ok(!!restoreOfferOf(p, now), "6시간 안에 바뀐 포지션을 불러오기로 제안하지 않음");
  ok(restoreOfferOf({ ...p, t: now - RESTORE_WINDOW_MS - 1 }, now) === null, "6시간이 지난 포지션을 제안함");
  ok(restoreOfferOf(parseAnalysisPos(serializeAnalysisPos({ sans: [], t: now })), now) === null, "둔 수가 없는 포지션을 제안함");
  saveRestoreOffer(restoreOfferOf(p, now), ss);
  ok(JSON.stringify((loadRestoreOffer(now, ss) || {}).sans) === JSON.stringify(["e4", "e5"]), "새로고침하면 불러오기 제안이 사라짐");
  ok(loadRestoreOffer(now + RESTORE_WINDOW_MS, ss) === null, "기한이 지난 제안을 새로고침 뒤에도 보여 줌");
  const appSrc = readFileSync(path.join(ROOT, "src/App.jsx"), "utf8");
  ok(/const fresh = consumeFreshVisit\(\);/.test(appSrc) && /if \(fresh && posHasMoves\(pos\)\) \{/.test(appSrc), "App: 새로 접속이면 분석 포지션을 복원하지 않는 처리가 없음");
  ok(/t: posChangedAtRef\.current/.test(appSrc), "App: 분석 포지션 저장에 마지막 변경 시각(t)이 없음");
  // 새로고침으로 복원된 포지션은 '변경'이 아니다 — loaded 전에는 기준점을 비우고, 처음 켜질 때의 포지션을 기준점으로 삼아야 한다(아니면 새로고침마다 t가 지금으로 덮여 6시간 창이 늘어남).
  ok(/if \(!loaded\) \{ posSigRef\.current = null; return; \}\s*if \(posSigRef\.current === null\) \{ posSigRef\.current = sig; return; \}/.test(appSrc), "App: 새로고침 복원을 포지션 변경으로 세어 t가 덮임"); }
ok(analysisPosKey(null) !== analysisPosKey("u1") && analysisPosKey("u1").endsWith("u1"), "분석 포지션 키가 계정별로 나뉘지 않음");

const app = readFileSync(path.join(ROOT, "src/App.jsx"), "utf8");
const fl = app.slice(app.indexOf("const flushLocalSave = useCallback("), app.indexOf("}, []);", app.indexOf("const flushLocalSave = useCallback(")));
const iPos = fl.indexOf("store.set(st.posKey"), iBig = fl.indexOf("store.set(st.key");
ok(iPos > 0 && iBig > iPos, "flushLocalSave가 분석 포지션 키를 큰 JSON보다 먼저 저장하지 않음(큰 JSON이 한도 초과로 실패하면 포지션도 잃음)");
ok(/st\.posKey = analysisPosKey\(uid\); st\.posBuild = \(\) => serializeAnalysisPos\(/.test(app), "기기 저장 effect가 분석 포지션 키를 준비하지 않음");
const blobStart = app.indexOf("const raw = await store.get(localKeyFor(activeUid));");
const blobEnd = app.indexOf("} catch { } }", blobStart);
const blob = app.slice(blobStart, blobEnd);
ok(blobStart > 0 && blobEnd > blobStart, "로컬 복원 블록을 찾지 못함");
ok(!/setAnalysis(Sans|Future|FenRoot|Extra|Focus)\(/.test(blob), "분석 포지션 복원이 큰 JSON 복원 try 안에 있음(앞의 값이 예외를 내면 건너뜀)");
const after = app.slice(blobEnd, blobEnd + 1500);
ok(/parseAnalysisPos\(await store\.get\(analysisPosKey\(activeUid\)\)\)/.test(after) && /setAnalysisSans\(pos\.sans\)/.test(after), "큰 JSON 복원 뒤에 분석 포지션 전용 복원이 없음");

// ③ 저장 한도가 있는 가짜 localStorage
const quotaStore = (limit) => { const m = new Map(); const used = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), removeItem: (k) => m.delete(k),
    setItem: (k, v) => { const prev = m.has(k) ? k.length + m.get(k).length : 0; if (used() - prev + k.length + v.length > limit) { const e = new Error("QuotaExceededError"); e.name = "QuotaExceededError"; throw e; } m.set(k, String(v)); }, _m: m }; };
{
  const ls = quotaStore(200000); const blob = "z".repeat(5000);
  for (let i = 0; i < 35; i++) ls.setItem(REVIEW_RESULT_PREFIX + i, JSON.stringify({ t: 1000 + i, v: 1, result: blob }));
  ls.setItem(REVIEW_RESULT_PREFIX + "old", JSON.stringify({ v: 1, result: blob }));   // 시각 없는 예전 값 = 가장 오래됨
  const big = "s".repeat(30000);
  let threw = false; try { ls.setItem("chess_state_v5:guest", big); } catch { threw = true; }
  ok(threw, "테스트 준비: 가짜 저장소가 한도에서 실패해야 함");
  ok(setItemRoomy(ls, "chess_state_v5:guest", big) && ls.getItem("chess_state_v5:guest") === big, "공간이 모자랄 때 리뷰 결과를 비우고 앱 상태를 저장하지 못함");
  ok(!ls._m.has(REVIEW_RESULT_PREFIX + "old") && ls._m.has(REVIEW_RESULT_PREFIX + "34"), "공간 확보는 오래된 리뷰 결과부터 지워야 함");
  const ls2 = quotaStore(1e9);
  for (let i = 0; i < REVIEW_CACHE_MAX + 15; i++) ls2.setItem(REVIEW_RESULT_PREFIX + i, JSON.stringify({ t: 5000 - i, v: 1, result: "r" }));
  ok(pruneReviewCache(ls2) === 15 && ls2.length === REVIEW_CACHE_MAX && ls2._m.has(REVIEW_RESULT_PREFIX + "0") && !ls2._m.has(REVIEW_RESULT_PREFIX + (REVIEW_CACHE_MAX + 14)), "리뷰 결과 캐시를 최근 판만 남기지 않음");
  ok(setItemRoomy(quotaStore(10), "k", "x".repeat(100)) === false, "끝내 공간이 없으면 false(throw 없음)");
}
{
  const rc = readFileSync(path.join(ROOT, "src/app/reviewCache.js"), "utf8");
  ok(/setItemRoomy\(ls, storageKey, JSON\.stringify\(\{ t: Date\.now\(\), v: REVIEW_RESULT_CACHE_VERSION/.test(rc) && /pruneReviewCache\(ls, REVIEW_CACHE_MAX, storageKey\)/.test(rc), "리뷰 결과 저장이 저장 시각(t, 맨 앞)·개수 제한·공간 확보를 쓰지 않음");
  ok(!/localStorage\.setItem\(storageKey/.test(rc), "리뷰 결과를 localStorage.setItem으로 바로 저장함(한도 초과 시 공간 확보 없음)");
  const sh = readFileSync(path.join(ROOT, "src/app/shell.jsx"), "utf8");
  const st = sh.slice(sh.indexOf("export const store = {"), sh.indexOf("};", sh.indexOf("export const store = {")));
  ok(/setItemRoomy\(window\.localStorage, k, v\)/.test(st) && !/localStorage\.setItem\(/.test(st), "앱 상태 저장(store.set)이 공간 부족 시 리뷰 캐시를 비우고 다시 저장하지 않음");
}

// (v0.8.6, 사용자 요청) 집중 분석 밖 검색(대국 보기) 버튼은 첫 수까지 둔 보드로 연다 — 나머지는 future. 채팅 공유 포지션은 끝 포지션.
{
  ok(/const onOpenGame = useCallback\(\(moves\) => openSansOnBoard\(moves, 1\)/.test(app), "App onOpenGame(검색 버튼)이 첫 수가 아닌 위치로 대국을 엶");
  ok(/setAnalysisSansStd\(moves\.slice\(0, upto\)\); setAnalysisFuture\(moves\.slice\(upto\)\)/.test(app), "openSansOnBoard가 나머지 수를 future로 남기지 않음");
  ok(!/onOpenBoardSans(: |=\{)onOpenGame\b/.test(app), "채팅 공유 포지션(onOpenBoardSans)이 대국 열기(첫 수)로 연결됨 — 공유한 포지션이 아니라 첫 수가 보임");
  const an = readFileSync(path.join(ROOT, "src/app/analysis.jsx"), "utf8");
  ok((an.match(/: focus \? Math\.min\(focus\.ply \+ 1, gameSans\.length\) : 1;/g) || []).length === 2, "분석 탭 대국 보기(내 대국·마스터 대국)가 집중 분석 밖에서 첫 수가 아닌 위치로 엶");
}

if (fails.length) { console.error("✘ check-analysis-pos:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-analysis-pos: 분석 포지션 전용 키 왕복·검증, 먼저 저장, 따로 복원, 리뷰 캐시 개수 제한·공간 부족 시 확보, 검색 버튼은 첫 수부터");
