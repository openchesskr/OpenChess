#!/usr/bin/env node
/** (v0.7.4 개편) 성장 분석 안전장치.
 *  ① 최근 대국 5판 자동 리뷰: 어떤 대국을 고르는가(최근순·짧은 대국/변형/우편/중복 제외), 분석 기록 모양, 엔진 자동 리뷰·게이지 연결.
 *  ② 분석: 구간·원인·수 유형·곡선·성장 가능성·실수 기록(승률 전후·대안 수) 계산과 분류 캐시, 서버 공유 분석 검증.
 *  ③ 하이라이트, ④ 마스터 스타일(막대 그래프·후퇴 수·캐슬링 방향), ⑤ 연결과 삭제한 코드가 되살아나지 않는지. */
import { readFileSync } from "node:fs";
const fails = [];
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b)); };
const ok = (c, m) => { if (!c) fails.push(m); };
const R = await import("../src/lib/recentGames.js"), A = await import("../src/lib/growthAnalysis.js"), H = await import("../src/lib/highlights.js"), S = await import("../src/lib/masterStyle.js");
const { CRITERIA_GROUPS } = S;

// ── ① 최근 대국 5판 선택 ──
{
  const mkG = (i, extra) => ({ id: "cc" + i, moves: "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7".split(" "), color: i % 2 ? "b" : "w", result: "win", endTime: 1000 + i, timeClass: "rapid", rules: "chess", white: { username: "me" }, black: { username: "foe" }, opening: "Ruy Lopez", ...extra });
  const src = [];
  for (let i = 0; i < 8; i++) src.push({ game: mkG(i), owner: "me" });
  src.push({ game: mkG(20, { moves: ["e4", "e5"] }), owner: "me" });                    // 너무 짧은 대국(최신이지만 제외)
  src.push({ game: mkG(21, { rules: "chess960" }), owner: "me" });                      // 변형 체스 제외
  src.push({ game: mkG(22, { timeClass: "daily" }), owner: "me" });                     // 우편 대국 제외
  src.push({ game: mkG(23, { color: null }), owner: "me" });                            // 진영을 모르면 제외
  src.push({ game: mkG(7), owner: "me" });                                              // 같은 대국 중복
  const picked = R.pickRecentGames(src);
  eq(picked.map((g) => g.endTime), [1007, 1006, 1005, 1004, 1003], "최근 5판, 최근순(짧은·변형·우편·진영 없음·중복은 제외)");
  eq(picked[0].sans.length, 10, "리뷰 화면에 넘길 수 있게 sans(SAN 배열)가 들어 있음");
  eq([picked[0].username, picked[0].color, picked[0].white.username], ["me", "b", "me"], "owner(내 아이디)·진영·선수");
  eq(R.pickRecentGames(src.slice(0, 3)).length, 3, "대국이 5판 미만이면 있는 만큼만(성장 분석은 시작하지 않음)");
  eq(R.pickRecentGames([], 5), [], "비어 있으면 빈 목록");
  eq(R.pickRecentGames(null), [], "null이어도 throw 없이 빈 목록");
  const mixed = R.pickRecentGames([{ game: mkG(1), owner: "me" }, { game: mkG(5, { id: "pvp-9" }), owner: "tester" }, { game: mkG(3), owner: "me" }]);
  eq(mixed.map((g) => g.id), ["pvp-9", "cc3", "cc1"], "OpenChess·chess.com 대국을 합쳐 최근순");
  const rec = R.recordOf(picked[0], "oc-review-result:x", { moves: [] });
  eq([rec.key, rec.color, rec.owner, rec.white, rec.black, rec.opening], ["oc-review-result:x", "b", "me", "me", "foe", "Ruy Lopez"], "분석 기록 모양");
  eq(R.GROWTH_RECENT_GAMES, 5, "성장 분석은 최근 5판");
}
const fakeStore = (entries) => { const m = new Map(entries); return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
// ── ①-b 분석: 구간·원인·수 유형·곡선·성장 가능성 ──
{
  const SANS = "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 c4 c6".split(" ");
  // evalWin(흰색 기준 승률 %): 평소 55, Ba4(ply 6)에서 55→20으로 추락, h3(ply 16)에서 52→40
  const EW = SANS.map((_, ply) => (ply <= 6 ? 55 : ply <= 7 ? 20 : ply <= 16 ? 52 : 40)).concat([40]);
  const mkRec = (acc, i) => ({ key: "k" + i, endTime: 1000 + i, owner: "me", color: "w", white: "me", black: "foe", id: null, opening: "Ruy Lopez",
    result: { whiteAcc: acc, blackAcc: 70, evalWin: EW, moves: SANS.map((san, ply) => { const white = ply % 2 === 0; let kind = "good", loss = 1; if (white && ply === 6) { kind = "blunder"; loss = 40; } if (white && ply === 16) { kind = "mistake"; loss = 15; }
      const alts = ply === 6 ? [{ san: "Bxc6", win: 55 }, { san: "O-O", win: 52 }, { san: "d3", win: 40 }] : ply === 16 ? [{ san: "d4", win: 52 }] : undefined;
      return { san, white, kind, lossWinPct: loss, sharp: 0, best: ply === 6 ? "Bxc6" : ply === 16 ? "d4" : null, beforeCp: 10, ...(alts ? { alts } : null) }; }) } });
  const { games, growth: gr } = A.growthFromRecords([60, 64, 66, 70, 74, 80].map(mkRec));
  ok(gr && gr.n === 6 && games.length === 6, "여섯 판이 모두 분석됨");
  eq(gr.curve.map((c) => c.acc), [60, 64, 66, 70, 74, 80], "성장 곡선은 시간순 판별 정확도");
  eq([gr.trend.k, gr.trend.recent, gr.trend.prev, gr.trend.delta], [3, 74.7, 63.3, 11.3], "최근 3판 vs 이전 3판 변화");
  ok(games[0].mine.every((x) => x.phase), "내 수마다 구간이 붙음");
  eq(games[0].mine.length, 11, "백 11수만 내 수로 뽑음(흑 수는 제외)");
  eq(gr.phases.map((p) => [p.key, p.games > 0]), [["opening", true], ["middle", true], ["end", false]], "오프닝·중반 구간 정확도 계산, 엔드게임은 표본 없음");
  ok(gr.weakPhase && gr.phases.every((p) => p.acc == null || gr.weakPhase.acc <= p.acc), "가장 약한 구간은 평균 정확도가 가장 낮은 구간");
  eq(gr.causes.map((c) => c.key).sort(), ["missedWin", "positional"], "원인 분류: Ba4(Bxc6을 놓침)=기물 획득 놓침, h3=포지션 판단");
  ok(gr.causes[0].lossSum >= gr.causes[1].lossSum && Math.abs(gr.causes.reduce((s, c) => s + c.share, 0) - 1) < 1e-9, "원인은 손실 큰 순이고 비중의 합이 1");
  ok(gr.focus && gr.focus.cause === "missedWin" && gr.focus.games === 6 && gr.focus.gain > 0, "고칠 한 가지 = 손실 비중이 가장 큰 반복 원인, 상승폭 > 0");
  ok(gr.focus.avgDrop === 35 && gr.focus.movesTotal > 0 && gr.focus.pctOfMoves > 0 && gr.focus.topPhase === "opening" && gr.focus.worst && gr.focus.worst.san === "Ba4", "고칠 한 가지의 설명 수치: 평균 승률 하락(55→20 = 35%p)·내 수 중 비율·가장 많이 나온 구간·가장 큰 실수");
  for (const c of A.CAUSES) ok(A.causeWhat(c) && A.causeWhy(c) && A.splitSteps(A.causeFix(c)).length >= 2, "원인 " + c + ": 무엇이 문제인가·왜 생기나·고치는 방법(두 단계 이상)이 모두 있어야 함");
  eq(A.splitSteps("먼저 한다. 그다음 한다."), ["먼저 한다.", "그다음 한다."], "단계 분리(한국어·영어 .)");
  eq(A.splitSteps("甲を見る。乙を見る。"), ["甲を見る。", "乙を見る。"], "단계 분리(일본어·중국어 。)");
  eq(A.splitSteps("क देखें। ख देखें।"), ["क देखें।", "ख देखें।"], "단계 분리(힌디어 ।)");
  ok(gr.focus.examples.length === 2 && gr.focus.examples[0].loss >= gr.focus.examples[1].loss, "예시는 손실 큰 순 2개");
  eq(gr.moveTypes.find((r) => r.key === "b").bad, 6, "수 유형별: 비숍으로 둔 나쁜 수 6개(Ba4)");
  eq(gr.moveTypes.find((r) => r.key === "castle").n, 6, "수 유형별: 캐슬링 6번");
  ok(gr.worst.length <= 7 && gr.worst.every((w, i) => i === 0 || gr.worst[i - 1].loss >= w.loss), "가장 아쉬운 수는 손실 큰 순");
  eq(gr.pending, 0, "분류가 끝나면 pending 0");
  // 실수 기록(오프닝 실수 블록)용 데이터: 승률 전/후(둔 사람 관점), MEC 입력, 대안 수, 구간
  ok(gr.badMoves.length === 12 && gr.badMoves.every((x) => x.bad && x.game), "실수 기록: 실수·블런더·놓친 수만 모음(판당 2개 × 6판)");
  const ba = gr.badMoves.find((x) => x.san === "Ba4"), hh = gr.badMoves.find((x) => x.san === "h3");
  eq([ba.phase, ba.winBefore, ba.winAfter, ba.beforeCp], ["opening", 55, 20, 10], "블런더 Ba4: 구간 오프닝, 승률 55%→20%(로지스틱 변환된 evalWin), beforeCp 보존");
  eq(hh.phase, "middle", "h3는 중반 구간");
  eq(ba.alts.map((a) => a.san), ["Bxc6", "O-O", "d3"], "alts가 그대로 실림");
  eq(A.betterMoves(ba).map((b) => [b.san, b.win, b.best]), [["Bxc6", 55, true], ["O-O", 52, false]], "대신 둘 수 있는 수: 최선수 먼저, 최선과 10%p 이내 후보만(d3 40%는 제외)");
  eq(A.betterMoves(hh).map((b) => b.san), ["d4"], "대안 후보가 최선수뿐이면 최선수만");
  eq(A.betterMoves({ san: "Qh5", best: "Nf3", winBefore: 60, alts: [] }).map((b) => [b.san, b.win]), [["Nf3", 60]], "옛 결과(alts 없음)는 최선수만, 승률은 두기 전 승률");
  eq(A.betterMoves({ san: "Qh5", best: null, winBefore: 60, alts: [{ san: "Qh5", win: 60 }] }), [], "둔 수 자신은 대안에서 뺀다");
  eq(A.cleanAlts([{ san: "Nf3", win: 55 }, { san: "<script>", win: 50 }, { san: "e4", win: 120 }]).map((a) => a.san), ["Nf3"], "alts 검증: 형식 틀린 값(스크립트·범위 밖 승률)은 버림");
  eq(A.cleanAlts([{ san: "d4", win: "9" }, null, { san: "c4", win: 50 }]).map((a) => a.san), ["c4"], "alts 검증: 문자열 승률·null은 버림");
  eq(A.cleanAlts(new Array(4).fill({ san: "e4", win: 50 })), [], "alts는 최대 3개");
  eq(A.cleanAlts("x"), [], "배열이 아니면 빈 목록");
  // 분류 전(pending)에는 원인에서 빠지고 개수만 알린다 — 화면이 빠른 계산을 먼저 그리기 위한 계약
  const cache0 = new Map(); const g0 = [60, 64].map(mkRec).map((r) => A.analyzeGame(r, cache0));
  const before = A.buildGrowth(g0);
  ok(before.pending === 4 && before.causes.length === 0 && before.moveTypes.length > 0, "분류 전: 원인 없음·pending 개수·수 유형은 이미 계산됨");
  const step = A.classifyPending(g0, cache0, 0);   // 시간 예산 0 — 캐시 적중이 없으면 하나도 못 한다
  eq(step.left, 4, "시간 예산이 0이면 아무것도 분류하지 않고 남은 개수를 알림");
  A.classifyPending(g0, cache0, Infinity);
  eq(A.buildGrowth(g0).pending, 0, "끝까지 돌리면 모두 분류됨");
  eq(cache0.size, 2, "같은 포지션·수는 캐시 하나로(두 판에 똑같이 나온 2개 수)");
  // 캐시 영속: 저장 후 불러오면 같은 분류가 즉시 붙어 pending이 없다
  const ls = fakeStore([]); A.saveCauseCache(cache0, ls);
  const cache1 = A.loadCauseCache(ls);
  const g1 = [60, 64].map(mkRec).map((r) => A.analyzeGame(r, cache1));
  ok(g1.every((g) => g.mine.every((x) => !x.pending)), "저장된 분류 캐시를 불러오면 다시 계산하지 않는다");
  // 방어: 깨진 입력·내 진영 없음
  eq(A.analyzeGame({ color: null, result: { moves: [] } }), null, "진영이 없으면 분석하지 않음");
  eq(A.buildGrowth([]), null, "판이 없으면 null");
  ok(A.analyzeGame({ color: "w", result: { moves: [{ san: "zz9", white: true, kind: "best" }] } }).mine.length === 0, "해석 불가한 수에서 멈추고 throw하지 않음");
  eq(A.loadCauseCache(fakeStore([["oc_growth_cause_v1", "{깨짐"]])).size, 0, "깨진 캐시는 빈 캐시");
  // 같은 원인을 없앤 정확도는 원래보다 높거나 같다(계산식이 단조)
  ok(gr.focus.gain >= 0, "성장 가능성 추정은 음수가 아님");
}
// ── ② 하이라이트 ──
const mk = (san, white, kind, extra = {}) => ({ san, white, kind, lossWinPct: 20, best: null, ...extra });
const long = { moves: Array.from({ length: 30 }, (_, i) => mk(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7", "Re1", "b5", "Bb3", "d6", "c3", "O-O", "h3", "Nb8", "d4", "Nbd7", "c4", "c6", "cxb5", "axb5", "Nc3", "Bb7", "Bg5", "b4", "Nb1", "h6"][i], i % 2 === 0, "good", { lossWinPct: 0 })), evalWin: new Array(31).fill(50) };
long.moves[6].kind = "blunder"; long.moves[6].lossWinPct = 40; long.moves[8].kind = "blunder"; long.moves[8].lossWinPct = 35;   // 가까운 둘(ply 6·8)은 하나만
long.moves[14].kind = "brilliant"; long.moves[22].kind = "mistake"; long.moves[22].lossWinPct = 25;
const hl = H.pickHighlights(long, 3);
ok(hl.length === 3, "하이라이트 3개(가까운 것은 하나만)"); eq(hl.map((h) => h.ply), [...hl.map((h) => h.ply)].sort((a, b) => a - b), "시간순");
ok(hl.every((h, i) => i === 0 || h.ply - hl[i - 1].ply >= H.HIGHLIGHT_MIN_GAP), "서로 4수 이상 떨어짐");
ok(hl.every((h) => h.score >= H.HIGHLIGHT_MIN_SCORE && /\//.test(h.fen) && h.from && h.to), "점수 하한 · 포지션·이동 칸 채움");
ok(hl.some((h) => h.ply === 14 && h.kind === "brilliant"), "탁월한 수 포함");
eq(H.pickHighlights({ moves: long.moves.map((m) => ({ ...m, kind: "good", lossWinPct: 0 })), evalWin: new Array(31).fill(50) }).length, 0, "깨끗한 판은 하이라이트 없음");
eq(H.pickHighlights({ moves: [] }).length, 0, "빈 결과");

// ── ③ 마스터 스타일 ──
const G = (moves, color, result = "win") => ({ moves, color, result });
const f = S.styleFeatures([G(["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6"], "w"), G(["d4", "d5", "c4", "e6", "Nc3", "Nf6"], "b"), G(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "O-O-O", "Nf6"], "w", "draw")]);
eq([f.vec[0], f.vec[1], f.vec[3], f.vec[5], f.vec[12], f.vec[7]], [1, 0, null, 1, 1 / 3, 1], "특징: 백 e4 비율·백 d4·흑 e5(분모 없으면 null)·흑 …d5·무승부·퀸사이드 캐슬링");
const data = JSON.parse(readFileSync(new URL("../src/data/masterStyles.json", import.meta.url), "utf8"));
eq(data.keys, S.STYLE_KEYS, "마스터 데이터의 특징 순서가 앱과 같음");
ok(data.masters.length >= 150 && data.masters.every((m) => m[3].length === 14), "마스터 데이터: 150명 이상, 특징 14개(후퇴 수 비율 포함)");
eq(S.matchMasters(f, data).ok, false, "표본(15판) 미만이면 매칭하지 않는다");
// 가짜 마스터("Twin")의 벡터를 그대로 내 특징으로 만들면 그 마스터가 1등이어야 한다
const twin = data.masters[7], fake = { vec: twin[3].slice(), den: new Array(14).fill(1e6), n: 40 };
const mm = S.matchMasters(fake, data, 3);
ok(mm.ok && mm.list[0].name === twin[0], "같은 성향이면 그 마스터가 가장 가깝다: " + (mm.list[0] && mm.list[0].name) + " vs " + twin[0]);
ok(mm.list[0].sim > mm.list[2].sim, "닮은 정도가 순서대로 줄어든다");
ok(S.sharedTraits(mm.z, twin, data).every((tr) => S.STYLE_KEYS.includes(tr.key)), "닮은 점은 정의된 특징");

// 기준별 비교(판정은 기준마다 사람이 보기에 큰 차이인가로 계산 — 표준편차 기준이 아님): 사용자 제보 사례를 그대로 고정한다
{
  const lv = (key, a, b) => S.criterionDiff(key, a, b).level;
  eq([lv("checkRate", 0.09, 0.07), lv("capRate", 0.26, 0.22), lv("queenTrade", 0.10, 0.09), lv("castleQ", 0.30, 0.26)], ["same", "same", "same", "same"], "9% 대 7%, 26% 대 22% 같은 작은 차이는 거의 같음");
  eq([lv("w_e4", 0.96, 0.52), lv("w_d4", 0.03, 0.48), lv("b_e5", 0.77, 1.0), lv("drawRate", 0.05, 0.26)], ["veryFar", "veryFar", "far", "far"], "큰 비율 차이(44%p·45%p)는 많이 다름, 23·21%p는 다름");
  eq([lv("w_flank", 0.01, 0), lv("b_c5", 0.12, 0), lv("b_nf6", 0.91, 0.92), lv("b_d5", 0.06, 0)], ["same", "close", "same", "same"], "0%에 가까운 값끼리·1%p 차이는 거의 같음, 12%p는 비슷함");
  eq([lv("length", 25 / 60, 40 / 60), lv("length", 40 / 60, 42 / 60), lv("checkRate", 0.05, 0.10), lv("checkRate", 0.005, 0.015)], ["far", "same", "far", "same"], "대국 25수 대 40수는 다름, 40수 대 42수는 거의 같음, 체크 5% 대 10%(2배)는 다름, 둘 다 2% 미만은 거의 같음");
  eq(S.criterionDiff("w_e4", null, 0.5), { diff: null, level: "na" }, "한쪽 값이 없으면 비교 불가");
  eq([S.formatDiff("w_e4", 0.44), S.formatDiff("checkRate", 1.286), S.formatDiff("length", 1.6), S.formatDiff("w_e4", null)], ["±44%p", "1.3배", "1.6배", "-"], "차이 표기");
  ok(S.STYLE_KEYS.every((k) => S.CRITERION_KIND[k]), "모든 기준에 판정 방식(share·intensity·length)이 있다");
  const rowsSame = S.compareCriteria(twin[3], twin[3]);
  ok(rowsSame.length === 14 && rowsSame.every((r) => r.level === "same" || r.level === "na"), "같은 벡터는 모든 기준이 거의 같음");
  ok(S.STYLE_KEYS.every((k) => S.criterionLabel(k) && S.criterionLabel(k) !== k), "모든 기준에 이름이 있다");
  eq([S.formatCriterion("w_e4", 0.456), S.formatCriterion("length", 0.7), S.formatCriterion("drawRate", null)], ["46%", "약 42수", "-"], "값 표기(비율·평균 수·없음)");
}
// 후퇴 수 비율(14번째)은 표시·비교 전용 — 닮은꼴 순위에 영향을 주지 않는다(마스터끼리 표준편차 0.007이라 거리를 지배함)
{
  const twin2 = data.masters[7], base = { vec: twin2[3].slice(), den: new Array(14).fill(1e6), n: 40 };
  const extreme = { vec: twin2[3].map((v, i) => (i === 13 ? 0.9 : v)), den: new Array(14).fill(1e6), n: 40 };
  const r0 = S.matchMasters(base, data, 5), r1 = S.matchMasters(extreme, data, 5);
  eq(r1.list.map((x) => x.name), r0.list.map((x) => x.name), "후퇴 수 비율이 극단이어도 닮은꼴 순위는 그대로");
  ok(Math.abs(r1.list[0].dist - r0.list[0].dist) < 1e-9, "후퇴 수 비율은 거리 계산에 들어가지 않는다");
  const cmp = S.compareCriteria(r1.u, twin2[3]).find((r) => r.key === "retreatRate");
  ok(cmp && cmp.level !== "same", "하지만 기준별 비교에는 나온다(극단값이면 같음이 아님)");
}
// ── ③-b 후퇴 수 비율 ──
{
  const wg = { color: "w", moves: "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7".split(" ") };         // 백 5수 중 Bb5→a4 한 번이 후퇴(폰·캐슬링 제외)
  const bg = { color: "b", moves: "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nb8".split(" ") };                // 흑 4수 중 Nc6→b8 한 번이 후퇴(…e5·…Nf6은 전진)
  eq(S.retreatStats([wg], 10), { rate: 0.2, den: 5 }, "백 후퇴 수 비율: 5수 중 Ba4 1번");
  eq(S.retreatStats([bg], 10), { rate: 0.25, den: 4 }, "흑 후퇴 수 비율: 4수 중 Nb8 1번(흑은 숫자가 커지는 쪽이 후퇴)");
  eq(S.retreatStats([wg, wg, wg], 2).den, 10, "maxGames만큼의 대국만 센다(앞쪽부터)");
  eq(S.retreatStats([], 10), { rate: null, den: 0 }, "대국이 없으면 비율 없음");
  eq(S.retreatStats([{ color: "w", moves: ["e4", "zz9", "Nf3", "Nc6", "Bb5", "a6"] }], 10).den, 1, "해석 불가한 수에서 그 판을 멈춘다(throw 안 함)");
  eq(S.retreatStats([{ color: "w", moves: ["e4", "e5"] }], 10).den, 0, "6플라이 미만 대국은 건너뜀");
  const f0 = S.styleFeatures([wg]), f1 = S.styleFeatures([wg], { retreatGames: 5 });
  eq([f0.vec.length, f0.den.length, f0.vec[13]], [14, 14, null], "특징 14개, 후퇴 수 비율은 기본 계산하지 않음");
  eq([f1.vec[13], f1.den[13]], [0.2, 5], "retreatGames를 주면 후퇴 수 비율이 vec[13]에 들어감");
  eq(S.STYLE_KEYS[13], "retreatRate", "14번째 기준은 retreatRate");
}
// ── ③-d 승률이 떨어진 이유(lib/mistakeWhy.js) — 코치(MEC)와 별개로 "이 수 때문에 무엇을 잃었나"를 포지션에서 직접 계산 ──
{
  const W = await import("../src/lib/mistakeWhy.js");
  const sp = (x) => x.split(" ").filter(Boolean);
  const why = (before, san, best, wb = 50, wa = 20) => W.explainMistake({ sansBefore: sp(before), san, best, winBefore: wb, winAfter: wa });
  const ids = (r) => r.reasons.map((x) => x.id);
  let r = why("f3 e5", "g4", "e4");
  eq(ids(r), ["allowMate"], "1.f3 e5 2.g4 — 상대가 Qh4#로 한 수 만에 체크메이트");
  ok(r.reasons[0].text.includes("Qh4#") && r.reasons[0].text.includes("체크메이트"), "체크메이트 허용 문장에 실제 수순(Qh4#)이 들어감");
  r = why("e4 e5 Nf3 Nc6", "Nxe5", "Bb5", 52, 38);
  eq(ids(r), ["movedIntoCapture"], "Nxe5? — 움직인 나이트가 Nxe5로 잡힘");
  ok(r.reasons[0].text.includes("기물 가치 2점"), "잡고 잃는 순손실(나이트 3 − 폰 1 = 2점)로 계산");
  r = why("e4 d5 exd5 Qxd5 Nc3", "a6", "Qa5", 50, 5);
  eq(ids(r), ["ignoredThreat"], "퀸이 공격받는데 a6 — 이미 걸려 있던 위협을 막지 못함");
  ok(r.reasons[0].text.includes("퀸") && r.reasons[0].text.includes("d5") && r.reasons[0].text.includes("9점"), "위협 대상(d5의 퀸)과 손실(9점)이 나옴");
  ok(r.motive && r.motive.includes("Qa5") && r.motive.includes("지킬"), "최선 수 Qa5는 공격받는 퀸을 지키는 수라고 설명");
  r = why("e4 e5 Bc4 Nc6 Qh5 Nf6", "Qxe5+", "Qxf7#", 80, 20);
  eq(ids(r), ["movedIntoCapture", "missedMate"], "Qxe5+?? — 퀸이 잡히고, 최선 Qxf7#(체크메이트)를 놓침");
  eq(r.motive, null, "놓친 이득으로 이미 설명했으면 최선 수 동기는 생략");
  r = why("e4 e5 Nf3 Nc6", "Ke2", "Bb5", 52, 44);
  ok(ids(r).includes("castleLost"), "Ke2 — 캐슬링 권리 상실");
  r = why("e4 e5 Nf3 Nc6 Bb5 a6 Bxc6", "bxc6", "dxc6", 50, 45);
  ok(ids(r).includes("pawnWeakness") && !ids(r).includes("ignoredThreat"), "bxc6 — 겹폰. 비숍을 잡아 이득인 수는 e5 폰 위협을 손실로 말하지 않음");
  r = why("d4 d5 Nf3 Nf6 Ng5 e6", "Nh3", "e3", 52, 40);
  ok(ids(r).includes("tempoLoss"), "같은 나이트를 연달아 움직임 — 템포 낭비");
  r = why("", "a3", "e4", 52, 40);
  eq(ids(r), ["positional"], "구체적 손실이 없으면 포지션 판단으로 정리");
  ok(r.reasons[0].text.includes("52%") && r.reasons[0].text.includes("40%") && r.reasons[0].text.includes("e4"), "포지션 판단 문장에 승률 전후와 최선 수가 들어감");
  eq(W.explainMistake({ sansBefore: ["zz9"], san: "e4", best: null }), null, "해석 불가한 수순은 null(throw 안 함)");
  eq(W.explainMistake({ sansBefore: [], san: "Qh9", best: null }), null, "불법 수는 null");
  ok(r.reasons.length <= W.MAX_REASONS, "이유는 최대 MAX_REASONS개");
  // 무작위 포지션에서 예외 없이 항상 문장이 나온다
  { const { Chess } = await import("chess.js"); let seedW = 9; const rw = () => (seedW = (seedW * 16807) % 2147483647) / 2147483647; let n = 0, empty = 0;
    for (let i = 0; i < 25; i++) { const c = new Chess(), mv = []; for (let k = 0, m = 6 + Math.floor(rw() * 50); k < m && !c.isGameOver(); k++) { const l = c.moves(); const s0 = l[Math.floor(rw() * l.length)]; c.move(s0); mv.push(s0); }
      if (c.isGameOver()) continue; const l = c.moves(); const out = W.explainMistake({ sansBefore: mv, san: l[Math.floor(rw() * l.length)], best: l[Math.floor(rw() * l.length)], winBefore: 60, winAfter: 30 }); n++; if (!out || !out.reasons.length) empty++; }
    ok(n > 10 && empty === 0, "무작위 포지션 " + n + "개에서 이유가 비어 있거나 예외가 남(빈 " + empty + "개)"); }
}
// ── ③-c 서버 공유 분석 검증(api/review-put.js): 대안 수(alts)가 형식을 지킨다 ──
{
  const RP = await import("../api/review-put.js");
  const base = (m) => ({ v: 1, d: 20, result: { moves: [{ ply: 0, san: "e4", white: true, kind: "good", ...m }] } });
  ok(RP.sanitizeAnalysis(base({ alts: [{ san: "Nf3", win: 55.5 }] })), "정상 alts는 통과");
  ok(RP.sanitizeAnalysis(base({})), "alts 없는 옛 분석도 통과");
  ok(!RP.sanitizeAnalysis(base({ alts: [{ san: "x".repeat(40), win: 50 }] })), "긴 문자열 alts는 거부");
  ok(!RP.sanitizeAnalysis(base({ alts: [{ san: "Nf3", win: 500 }] })), "범위 밖 승률 alts는 거부");
  ok(!RP.sanitizeAnalysis(base({ alts: [{ san: "Nf3", win: 50 }, { san: "e4", win: 50 }, { san: "d4", win: 50 }, { san: "c4", win: 50 }] })), "4개 이상 alts는 거부");
  ok(!RP.sanitizeAnalysis(base({ alts: "Nf3" })), "배열이 아닌 alts는 거부");
  ok(RP.validAlts([{ san: "O-O-O", win: 0 }, { san: "exd5", win: 100 }, { san: "e8=Q+", win: 50 }]), "캐슬링·잡기·승격 SAN은 통과");
}
// ── ④ 연결 ──
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const review = rd("src/app/review.jsx"), growth = rd("src/app/growth.jsx"), app = rd("src/App.jsx"), quest = rd("src/app/learn.jsx"), common = rd("src/app/common.jsx");
ok(/pickHighlights\(/.test(review) && /drawHighlightCard/.test(review), "리뷰 공유 시트가 하이라이트 카드를 쓰지 않음");
// (v0.7.6, 사용자 요청) 성장 분석은 학습 탭에서 분석 탭(growthHome.jsx AnalysisWithGrowth)으로 옮겼다.
const ghome = rd("src/app/growthHome.jsx");
ok(/<GrowthPanel /.test(ghome) && /p\.growthUid/.test(ghome) && /p\.growthGames/.test(ghome), "분석 탭(AnalysisWithGrowth)이 성장 분석(GrowthPanel)을 펼쳐 보이지 않음");
// renderProfile={(mid) => <UserProfilePage .../>}처럼 prop 안에 ">"가 있어 태그 끝을 정규식으로 못 찾으므로, <LearnTab 뒤 일정 구간 안에서 두 prop을 찾는다.
{ const i = app.indexOf("<AnalysisWithGrowth "); const seg = i >= 0 ? app.slice(i, i + 6000) : ""; ok(/growthUid=\{uid\}/.test(seg) && /growthGames=\{chesscom\.games\}/.test(seg), "App이 분석 탭 성장 분석에 uid·chess.com 대국을 넘기지 않음"); }
// 자동 리뷰: 직접 리뷰하지 않아도 최근 대국 5판을 엔진이 백그라운드에서 분석한다. 5판 미만이거나 분석 전에는 게이지 바(AutoReviewGate)만 보인다.
ok(/pickRecentGames\(/.test(ghome) && /recent=\{src\.recent\}/.test(ghome), "분석 탭이 최근 대국(pickRecentGames)을 성장 분석에 넘기지 않음");
{ const auto = rd("src/app/autoReview.js");
  ok(/ensureReview\(/.test(growth) && /useAutoReview\(/.test(growth) && /cachedReviewOf\(/.test(growth), "성장 분석이 최근 대국을 자동으로 리뷰하지 않음");
  ok(/cachedReviewOf\(game\)/.test(auto) && /reviewedAnalysisFetch\(/.test(auto) && /analyzeGame\(/.test(auto) && /inflight/.test(auto), "자동 리뷰: 캐시 → 서버 공유 캐시 → 엔진 분석 순서, 같은 대국 중복 분석 방지(inflight)");
  ok(/engine\.status !== "ready"/.test(auto), "자동 리뷰: 엔진이 준비되지 않았으면 분석하지 않음");
  const ti = app.indexOf("<AnalysisWithGrowth ");
  ok(/engine=\{engine\} reviewSpeed=\{reviewSpeed\} quickReview=\{quickReview\}/.test(app.slice(ti, ti + 6000)), "App이 분석 탭 성장 분석에 엔진·리뷰 속도 설정을 넘기지 않음");
  ok(/paused: !active/.test(growth) && /if \(!ready \|\| paused\) return;/.test(growth), "성장 분석: active=false(접속 직후 대기 중)에는 엔진 자동 리뷰를 미뤄야 함(엔진 부팅·분석 탭 첫 평가와 대기열 경쟁)"); }
{ const gh2 = rd("src/app/gameHistory.jsx");
  ok(/noBoard=\{narrow\}/.test(gh2) && /\{!noBoard && \(/.test(gh2), "최근 대국 박스: 모바일에서는 체스보드 미리보기를 없애야 함");
  ok(/noBoard=\{narrow\}/.test(growth) && /\{!noBoard && !focused && <MiniBoard /.test(growth), "실수 기록: 모바일에서는 체스보드 미리보기를 없애야 함(가운데 블록은 큰 보드가 대신 들어감)");
  // (v0.8.4, 사용자 요청: 성장 분석의 부가 설명 줄이기) "왜 생기나"·수치 목록은 뺐다 — 무엇이 문제인가 + 이렇게 고쳐 보기만
  ok(/causeWhat\(f\.cause\)/.test(growth) && /splitSteps\(causeFix\(f\.cause\)\)/.test(growth), "지금 고칠 한 가지: 무엇이 문제인가·이렇게 고쳐 보기를 설명해야 함");
  ok(/const card = \{ padding: "14px 16px", borderTop/.test(growth) && !/borderRadius: 16, padding: 16/.test(growth.slice(growth.indexOf("const card ="), growth.indexOf("const card =") + 200)), "성장 분석 구획은 프로필 크림 블록 안의 얇은 선 구획이어야 함(구획마다 카드를 두지 않음)"); }
ok(!/GROWTH_MIN_REVIEWS|collectMyReviews|countMyReviewedGames|touchReviewMeta/.test(growth + review + rd("src/app/common.jsx")), "내가 직접 리뷰한 판 수로 여는 옛 방식(수집·메타)이 되살아남");
{ const common = rd("src/app/common.jsx"), api = rd("api/review-put.js");
  ok(/alts\b/.test(common) && /REVIEW_ALTS_KINDS\.includes\(kind\)/.test(common) && /cands: \[p0, p1, p2\]/.test(common), "리뷰 분석이 나쁜 등급의 수에 대안 수(alts)를 저장하지 않음");
  ok(/validAlts\(m\.alts\)/.test(api), "서버가 공유 분석의 alts를 검증하지 않음(남의 분석이 내 화면에 그려짐)");
  const log = (growth.match(/export function MistakeHead[\s\S]*?\nconst PAGE/) || [""])[0];   // (v0.8.8) 머리(MistakeHead)·이유 상자(MistakeWhy)는 학습 탭 실수 복습과 함께 쓰는 부품
  ok(/<MiniBoard /.test(log) && /<WinDrop /.test(log) && /phaseLabel\(m\.phase\)/.test(log) && /g\.opening/.test(log) && /betterMoves\(m\)/.test(log) && /useWhy\(m\)/.test(log), "실수 블록: 미니 보드·구간·오프닝·승률 변동·승률이 떨어진 이유·대안 수가 모두 있어야 함");
  ok(/late = m\.phase !== "opening"/.test(log) && /causePill = late && m\.cause/.test(log), "실수 블록: 유형 칩은 미들게임·엔드게임 실수에만 표시");
  ok(/explainMistake\(/.test(growth) && /explainQueue/.test(growth) && !/mecFacts/.test(growth), "실수 기록은 코치(mecFacts)를 재사용하지 않고 승률 하락 원인 설명기(explainMistake)를 한 번에 하나씩 대기열로 계산해야 함"); }
for (const sec of ["Overview", "GrowthCurve", "FocusCard", "PhaseCard", "CauseCard", "TypeCard", "MistakeLog"]) ok(new RegExp("<" + sec + " ").test(growth), "성장 분석 본문에 " + sec + " 구획이 없음");
ok(/classifyPending\(/.test(growth) && /saveCauseCache\(/.test(growth), "원인 분류는 시간 예산으로 나눠 돌리고 캐시를 저장해야 함(전술 탐색이 느려 한꺼번에 돌리면 화면이 멈춤)");
// (v0.7.5, 사용자 요청) 게이지 바 → 자동 분석 진행 애니메이션(app/growthMotion.jsx AnalysisScanner): 판마다 한 줄(칸 수 = 필요한 판 수), 전체 진행 막대, 분석 중인 판의 수 단위 진행.
ok(/<AnalysisScanner /.test(growth) && /<MasterStyle /.test(growth) && /showResults/.test(growth), "최근 5판 분석이 끝나기 전에는 AnalysisScanner(자동 분석 진행 화면)만 보이고, 끝나면 분석 본문과 마스터 스타일을 보여야 함");
{ const gm = rd("src/app/growthMotion.jsx"), sc = (gm.match(/export function AnalysisScanner[\s\S]*?\n}\n/) || [""])[0];
  ok(/role="progressbar"/.test(sc) && /Array\.from\(\{ length: need \}/.test(sc) && /자동으로/.test(sc), "AnalysisScanner: 전체 진행 막대·판별 줄(칸 수 = 필요한 판 수)·자동 분석 안내가 있어야 함");
  ok(/subscribeReviewProgress/.test(gm) && /onMove/.test(rd("src/app/autoReview.js")), "자동 분석 진행 화면이 분석 중인 판의 수 단위 진행(autoReview.js 진행 스트림)을 받지 않음"); }
// 마스터 스타일
ok(/matchMasters\(/.test(growth) && /compareCriteria\(/.test(growth), "성장 분석이 마스터 스타일 로직(기준별 비교 포함)을 쓰지 않음");
ok(/aria-label=\{t\("마스터 이름으로 검색"\)\}/.test(growth) && /const suggestions = useMemo/.test(growth), "마스터 비교 헤더의 마스터 자리가 이름 검색창이 아님");
ok(/const peakText = /.test(growth) && !/"Elo " \+/.test(growth), "마스터 레이팅 표기가 모든 언어 공통 \"Peak 2xxx\"가 아님");
ok(CRITERIA_GROUPS.flatMap((g) => g.keys).length === S.STYLE_KEYS.length && S.STYLE_KEYS.every((k) => CRITERIA_GROUPS.some((g) => g.keys.includes(k))), "기준 표(CRITERIA_GROUPS)가 스타일 특징 13개를 하나도 빠짐없이 한 번씩 담지 않음");
// (v0.7.4) 마스터 스타일 압축 레이아웃: 묶음 이름은 성장 분석 구간과 같은 "오프닝·미들게임·엔드게임 성향", 세 묶음을 한 격자에 한 줄씩(접이식 아님), 판정은 색 점.
eq(["open", "mid", "game"].map(S.criterionGroupLabel), ["오프닝 성향", "미들게임 성향", "엔드게임 성향"], "기준 묶음 이름");
ok(/const phaseRows = /.test(growth) && (growth.match(/className="growth-style-bars"/g) || []).length === 1 && !/growth-crit-table/.test(growth), "마스터 스타일: 막대 그래프(growth-style-bars 하나)로 보여야 함(표로 되돌아감)");
{ const ms = (growth.match(/function MasterStyle[\s\S]*?\n}\n/) || [""])[0];
  ok(/stack\(t\("백 첫 수"\)/.test(ms) && /\["1\.e4", "w_e4"\], \["1\.d4", "w_d4"\]/.test(ms), "마스터 스타일: 백 첫 수(1.e4·1.d4·기타) 누적 막대가 없음");
  ok(/흑 응수: 1\.e4에 대해/.test(ms) && /흑 응수: 1\.d4에 대해/.test(ms) && /"b_e5"/.test(ms) && /"b_c5"/.test(ms) && /"b_d5"/.test(ms) && /"b_nf6"/.test(ms), "마스터 스타일: 흑 응수 레퍼토리(1.e4에 …e5·…c5, 1.d4에 …d5·…Nf6) 누적 막대가 없음");
  ok(/\["mine", t\("나"\), true\], \["theirs", lastName, false\]/.test(ms), "마스터 스타일: 누적 막대마다 내 막대 바로 아래에 마스터 막대가 있어야 함");
  ok(/캐슬링 방향\(캐슬링한 대국 중\)/.test(ms) && /t\("킹사이드"\)/.test(ms) && /t\("퀸사이드"\)/.test(ms) && /other: false/.test(ms) && !/pair\("castleQ"\)/.test(ms), "마스터 스타일: 캐슬링 방향은 킹사이드·퀸사이드 합이 1인 누적 막대 하나(기타 없음)여야 함");
  ok(/retreatStats\(/.test(ms) && /setTimeout\(\(\) => setRetreat/.test(ms), "마스터 스타일: 후퇴 수 비율은 첫 화면을 그린 뒤 이어서 계산해야 함(chess.js 재생이 느림)");
  ok(!/openG|toggleG|aria-expanded/.test(ms), "마스터 스타일: 접이식으로 되돌아감"); }
eq(S.CRITERIA_GROUPS.find((g) => g.id === "mid").keys.includes("retreatRate"), true, "미들게임 성향에 기물 후퇴 수 비율이 있음");
ok(/levelLabel\(byKey\[k\]\.level\)/.test(growth) && /LEVEL_COLOR\[lv\]/.test(growth), "마스터 스타일: 판정은 색 점(툴팁 판정 문구)과 범례로 보여야 함");
// 삭제한 성장 분석 코드(약점 지도·복습 카드·오프닝 실수·실수 기록)가 되살아나지 않게 — 새 설계가 확정되기 전에는 넣지 않는다.
{ const all = [review, growth, app, quest, common, rd("src/app/gameHistory.jsx")].join("\n");
  ok(!/lib\/weakness\.js|growthStore|openingMistakes|recordReviewMistakes|WeaknessMap|ReviewCards|OpeningMistakes|occ-growth/.test(all.replace(/occ_growth_v1/g, "")), "삭제한 성장 분석 코드(약점 지도·복습 카드·오프닝 실수·실수 기록) 참조가 다시 생김"); }
// (v0.7.6, 사용자 요청) 퍼포먼스 레이팅은 성장 분석 맨 위 섹션(성장 요약)에서 최근 5판 기준으로만 보여 준다 — /user 프로필로 되돌아가거나 기준이 어긋나지 않게.
{ ok(/export const RECENT_PERF_N = GROWTH_RECENT_GAMES;/.test(rd("src/lib/recentPerformance.js")), "퍼포먼스 레이팅 합산 판 수가 성장 분석 판 수(GROWTH_RECENT_GAMES, 5판)와 다름");
  ok(/<PerfHero\b/.test(growth) && /<Overview g=\{g\}[^>]*perf=\{perf\}/.test(growth), "성장 요약 섹션에 퍼포먼스 레이팅(PerfHero)이 없음");
  // (v0.8.4, 사용자 요청) 리뷰 깊이와 무관하게 자동 리뷰가 끝난 판 전부로 계산(분석한 판이 늘면 갱신), 설명 문구 없음
  ok(/recentPerformance\(items, Math\.max\(items\.length, RECENT_PERF_MIN_GAMES\)\)/.test(growth) && !/REVIEW_DEPTH/.test(growth) && /\[\.\.\.\(pool \|\| \[\]\), \.\.\.recent\]/.test(growth), "퍼포먼스 레이팅이 자동 리뷰가 끝난 판 전부(지난 판 포함, 깊이 무관)로 계산되지 않음");
  { const ph = (growth.match(/function PerfHero\([\s\S]*?\n}\n/) || [""])[0];
    ok(ph && !/t\("(\{0\}판 이상 분석 시 표시|상대 레이팅과 무관하게|보정 전 임시 수치)/.test(ph), "퍼포먼스 레이팅 설명 문구가 다시 생김"); }
  ok(!/RecentPerformanceRow|recentPerf\.jsx|recentPerformance\(/.test(rd("src/app/profile.jsx") + rd("src/app/gameHistory.jsx")), "/user 프로필에 퍼포먼스 레이팅이 다시 들어감"); }
// (v0.7.7 BUG-161) 성장 곡선의 축 숫자는 SVG 밖 HTML(고정 px) — SVG <text>는 viewBox 확대 비율을 따라 넓은 화면에서 커진다
{ const m = growth.match(/function GrowthCurve\([\s\S]*?\n}\n/); const body = m ? m[0] : "";
  ok(body && !/<text\b/.test(body), "GrowthCurve SVG 안에 <text>가 있음(BUG-161) — 축 숫자는 SVG 밖 HTML로 그릴 것");
  // (v0.8.4, 사용자 요청) 평균 점선·안내 문구 없음, 최근 구간 위 "최근 n판", 역삼각형 마커
  ok(body && !/점을 눌러/.test(body) && /t\("최근 \{0\}판"/.test(body) && /borderTop: "8px solid/.test(body), "성장 곡선: 안내 문구 제거·\"최근 n판\" 라벨·역삼각형 마커 중 빠진 것이 있음"); }
// (v0.8.4 BUG-243) 성장 곡선·최근 변화는 오래된 판 → 최근 판 순서여야 함(대국 목록은 최신순으로 들어온다)
ok(/\[\.\.\.records\]\.sort\(\(a, b\) => \(a\.endTime \|\| 0\) - \(b\.endTime \|\| 0\)\)\.map\(\(r\) => analyzeGame/.test(growth), "useGrowthData가 기록을 오래된 순으로 정렬하지 않음(BUG-243: 그래프가 뒤집히고 최근 변화가 가장 오래된 판으로 계산됨)");
// (v0.8.4, 사용자 요청) 성장 분석에 마름모 아이콘 금지(체스 기물 아이콘으로), 주요 실수는 확대 보드
{ const all = growth + rd("src/app/growthMotion.jsx") + rd("src/app/growthHome.jsx");
  ok(!/FacetDiamond/.test(all), "성장 분석(2페이지)에 마름모 아이콘(FacetDiamond)이 다시 쓰임");
  // (v0.8.5, 사용자 요청) "주요 실수" 블록은 표시하지 않는다
  ok(!/t\("주요 실수"\)/.test(growth) && !/<MoveCard /.test(growth) && !/분석 중/.test(rd("src/app/growthMotion.jsx").match(/function ReportStrip\([\s\S]*?\n}\n/)?.[0] || ""), "지금 고칠 한 가지에 주요 실수 블록이 다시 생김(v0.8.5), 또는 리포트 줄의 \"분석 중\" 제거가 빠짐"); }
// (v0.8.4, 사용자 요청) 대국 기록: 탁월·유일 수 개수를 누르면 수 아이콘 설명 말풍선, 레이팅 변동 0도 +0
{ const gh = rd("src/app/gameHistory.jsx");
  ok(/<CircleBadge kind="brilliant"[^>]*>/.test(gh) && /<CircleBadge kind="only"[^>]*>/.test(gh), "대국 기록의 탁월·유일 수 개수가 설명 말풍선(CircleBadge)을 열지 않음");
  ok(/export const fmtRatingDelta = \(d\) => \(d >= 0 \? "\+" \+ d : String\(d\)\);/.test(gh), "레이팅 변동 0이 +0으로 표시되지 않음"); }
// (v0.7.8, 사용자 요청) 스크롤하지 않아도 백그라운드 자동 수집·분석, 다 끝난 상태로 처음 보이면 약 5초 보여 주기 연출 뒤 결과
{ const gh = rd("src/app/growthHome.jsx"), gm = rd("src/app/growthMotion.jsx");
  ok(/const auto = useGrowthAutoReview\(\{[^}]*active: bgOn \|\| visible \}\)/.test(gh) && /setTimeout\(\(\) => setBgOn\(true\), GROWTH_BG_DELAY_MS\)/.test(gh), "분석 탭이 화면에 보이지 않아도 백그라운드 자동 리뷰를 시작해야 함(bgOn)");
  ok(/<GrowthPanel [^>]*auto=\{auto\}/.test(gh) && !/<GrowthPanel [^>]*active=\{/.test(gh), "자동 리뷰는 분석 탭 전체(AnalysisWithGrowth)가 들고 GrowthPanel에 넘겨야 함(집중 분석 중에도 멈추지 않게)");
  ok(/export const SHOWCASE_MS = 5000;/.test(gm) && /export function useShowcaseReplay\(/.test(gm), "보여 주기 연출 길이(SHOWCASE_MS = 5000)·재생 훅이 없음");
  ok(/showcase !== "done" \? \(\s*<AnalysisScanner phase="analyze" showcase /.test(growth) && /setShowcase\(sawLiveRef\.current \|\| growthShownBefore\(gateSig\) \? "done" : "run"\)/.test(growth), "분석이 끝난 뒤 처음 보일 때 보여 주기 연출을 먼저 재생하지 않음(진행을 직접 본 경우, v0.8.5: 이 기기에서 같은 5판 결과를 이미 본 경우는 건너뜀)");
  ok(/const live = showcase \? \(liveOverride \|\| null\) : liveReal;/.test(gm), "AnalysisScanner가 보여 주기 연출의 재생 진행을 쓰지 않음"); }
// (v0.8.1) BUG-223 — 평가 실패가 많은 리뷰 결과는 저장하지 않는다(성장 통계 오염 방지), 세션 결과 보관, 화면이 숨겨진 동안 새 판 시작 안 함·다시 보이면 실패 판 재시도
{ const mv = (n, failed) => Array.from({ length: n }, (_, i) => (i < failed ? { kind: "good", acc: null, lossWinPct: null } : { kind: "best", acc: 100, lossWinPct: 0 }));
  ok(R.tooManyFailedMoves({ moves: mv(40, 10) }) === true, "평가 실패 25%인 결과를 저장 가능으로 판정(BUG-223)");
  ok(R.tooManyFailedMoves({ moves: mv(40, 4) }) === false, "평가 실패 10%인 정상 결과를 버림");
  ok(R.tooManyFailedMoves({ moves: [] }) === true && R.tooManyFailedMoves(null) === true, "빈 결과를 저장 가능으로 판정");
  ok(R.tooManyFailedMoves({ moves: [{ kind: "book", acc: 100, lossWinPct: 0 }, { kind: "book", acc: null, lossWinPct: null }] }) === false, "평가 없는 이론 수를 실패로 셈");
  const ar = rd("src/app/autoReview.js");
  ok(/if \(!r \|\| tooManyFailedMoves\(r\)\) return null;\s*sessionResults\.set\(key, r\);\s*saveCachedReviewResult\(/.test(ar), "자동 리뷰가 평가 실패 검사 전에 결과를 저장함(BUG-223)");
  ok(/sacTimeoutMs: AUTO_REVIEW_SAC_TIMEOUT_MS/.test(ar) && /engine\.sacTimeoutMs/.test(rd("src/app/common.jsx")), "자동 리뷰 희생 확인에 시간 상한이 없음(BUG-222 — 바쁜 메인 엔진 뒤에서 채점이 멈춤)");
  ok(/document\.hidden\) return;/.test(growth) && /visibilitychange/.test(growth), "화면이 숨겨진 동안에도 새 판 분석을 시작함(BUG-223)");
  // (v0.8.1, 사용자 요청) 5판 뒤에도 더 지난 대국을 이어서 분석
  ok(R.GROWTH_MAX_GAMES > R.GROWTH_RECENT_GAMES, "추가 분석 상한(GROWTH_MAX_GAMES)이 5판 이하");
  ok(/pool: src\.pool/.test(rd("src/app/growthHome.jsx")) && /gateN: need/.test(growth) && /auto\.gateDone >= 1/.test(growth), "성장 분석이 5판 뒤에 이어서 분석하지 않음(pool·gateN)");
  ok(/useReviewSummaryVersion\(\)/.test(rd("src/app/gameHistory.jsx")), "최근 대국 박스가 자동 리뷰 완료 후 탁월·유일 개수를 다시 읽지 않음"); }
// (v0.8.5, 사용자 요청) 성장 분석: 새로고침해도 즉시(대국 목록 기기 저장 + 같은 5판이면 연출 생략), 실수 블록 색·레이아웃, 가운데 블록 체스보드, 대국 보기 → 위로
{ const gh = rd("src/app/growthHome.jsx"), sp = rd("src/components/swipePager.jsx");
  ok(/useState\(\(\) => \(SB_ON && uid \? loadRecentRows\(uid\) : null\)\)/.test(gh) && /saveRecentRows\(uid, list\)/.test(gh), "성장 분석: 새로고침 때 OpenChess 대국 목록을 기기 저장값으로 바로 시작하지 않음(서버 응답을 기다려 다시 계산)");
  ok(/markGrowthShown\(gateSig\)/.test(growth), "성장 분석: 결과를 보여 준 5판을 기록하지 않아 새로고침마다 연출이 다시 나옴");
  const mb = (growth.match(/export function MistakeHead\([\s\S]*?\nfunction MistakeBlock\([\s\S]*?\n}\n/) || [""])[0];
  ok(/<MistakeHead m=\{m\}/.test(mb) && /<MistakeWhy m=\{m\} \/>/.test(mb), "실수 블록: 공용 부품(MistakeHead·MistakeWhy)을 쓰지 않음");
  ok(mb && !/PHASE_TINT/.test(growth) && !/QLABEL\[m\.kind\]/.test(mb) && /style=\{phasePill\}/.test(mb), "실수 블록: 진행도 알약은 사이트 색(phasePill), 수 등급 글자 없음");
  ok(/<div style=\{brassBox\}>[\s\S]{0,400}\{causePill\}/.test(mb), "실수 블록: 실수 유형 알약이 승률이 떨어진 이유 박스 안에 있어야 함");
  ok(/\{focused && <MistakeReplayBoard /.test(mb) && /useViewportCenterPick\(/.test(growth) && /focused=\{focusKey === keyOf\(m\)\}/.test(growth), "실수 기록: 화면 가운데 블록 하나에만 체스보드를 넣어야 함");
  // 보드 위에도 수 등급 아이콘(실수, 블런더 / 최선, 좋은 수) — 수가 도착한 뒤 도착 칸에(Board lastQ)
  ok(/lastQ=\{showQ \? \{ kind: qKind, to: hl\.to \} : null\}/.test(growth) && /kind=\{m\.kind\} altKind=\{altPick \? \(altPick\.best \? "best" : "good"\) : null\}/.test(growth), "실수 기록 보드: 도착 칸에 수 등급 아이콘이 없음");
  ok(/explainAltMove\(/.test(mb) && /onClick=\{\(\) => pickAlt\(b\.san\)\}/.test(mb), "실수 블록: 대신 둘 수 있는 수를 누르면 보드에서 두고 이유를 보여 줘야 함");
  ok(/pagerApi\.current\.go\(0/.test(gh) && /window\.scrollTo\(\{ top: 0/.test(gh) && /onOpenGame=\{p\.onOpenGame \? openGameTop : undefined\}/.test(gh) && /apiRef/.test(sp), "2·3페이지 대국 보기: 휴대폰은 1페이지로, PC는 맨 위로 옮기지 않음"); }
{ const { explainAltMove } = await import("../src/lib/mistakeWhy.js");
  const a = explainAltMove({ sansBefore: ["e4", "e5", "Bc4", "Nc6", "Qh5"], san: "Nf6", alt: "g6", winAlt: 50, winAfter: 5 }) || [];
  ok(a.length >= 1 && /체크메이트를 막아/.test(a[0]) && !a.some((x) => /기물 가치/.test(x)), "대신 둘 수 있는 수 설명: 한 수 체크메이트를 막는 수를 설명하지 못함 (" + a.join(" / ") + ")");
  const b = explainAltMove({ sansBefore: ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6"], san: "Qf3", alt: "Qxf7#" }) || [];
  ok(b.length === 1 && /바로 체크메이트/.test(b[0]), "대신 둘 수 있는 수 설명: 체크메이트 수");
  // 최선이 아닌 대안도 이유가 나온다 — 폰이 비켜 길을 연 수(openLine)를 "열린 파일을 차지"로 잘못 말하지 않는다
  const c = explainAltMove({ sansBefore: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nd4"], san: "Nxe5", alt: "c3", winAlt: 55, winAfter: 22, best: false }) || [];
  ok(c.length >= 1 && !c.some((x) => /열린 파일/.test(x)) && c.some((x) => /비켜서 퀸의 길/.test(x)), "대신 둘 수 있는 수 설명: 최선이 아닌 수 c3 (" + c.join(" / ") + ")");
  const d = explainAltMove({ sansBefore: ["e4", "e5"], san: "Qh5", alt: "a3", winAlt: null, winAfter: 48, best: false }) || [];
  ok(d.length >= 1 && !d.some((x) => /가장 높게/.test(x)), "대신 둘 수 있는 수 설명: 최선이 아닌 수에 '가장 높게 평가'라고 하면 안 됨 (" + d.join(" / ") + ")");
  ok(/const fallback = \[altPick\.best/.test(growth), "실수 블록: 설명을 못 만들어도 대안 이유 상자를 채워야 함"); }
// (v0.8.5, 사용자 요청) 색 일관성 — 마스터 스타일 그래프에 파란색 없음(사이트 갈색), 성장 분석 진행 애니메이션은 분석 중 금색·완료 최선 수 초록
{ const gm = rd("src/app/growthMotion.jsx"), gr = rd("src/app/growth.jsx");
  ok(!/3E7CC4/i.test(gr) && /STACK_COLORS = \[T\.brass, T\.boardDark,/.test(gr), "마스터 스타일 그래프: 파란색 대신 사이트 갈색이어야 함");
  ok(/const tint = st === "done" \? T\.best : st === "active" \? T\.brass/.test(gm) && /state === "done" \? facetRamp\(T\.best\) : state === "active" \? GOLD/.test(gm) && !/16B5A6/i.test(gm), "성장 분석 애니메이션: 분석 중 금색, 완료 초록이어야 함"); }
if (fails.length) { console.error("✖ check-growth 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-growth: 최근 5판 자동 리뷰(대국 선택·엔진 분석 연결·게이지), 승률 하락 원인 설명기, 하이라이트 선정, 마스터 스타일 매칭과 화면 연결이 유지된다");
