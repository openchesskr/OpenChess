#!/usr/bin/env node
/** (v0.9.1) 매일 갱신되는 마스터 도감 자료의 규칙 검사(prebuild) — update-live-data의 분류·회차 계산과, 앱에서 합치는 함수(liveMerge.js)를 지킨다.
 *  --dir <폴더>를 주면 실제로 만든 자료(fide.json·tournaments.json·t/*.json)도 함께 검사한다(Actions가 올리기 전에 돌린다). */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { Chess } from "chess.js";
import { autoSeries, matchBroadcast } from "./lib/liveRules.mjs";
import { buildLiveEdition } from "./lib/liveEdition.mjs";
import { fromLichess, parseLichess } from "./lib/fideTop.mjs";
import { decodeMoves, encodeMoves } from "../src/lib/moveCodec.js";
import { winnerOf, bracket } from "../src/lib/tournamentView.js";
import { mergeIndex, mergeSearch, mergeTournament, mergeTours, newerFide, validFide, validIndex, validTournament } from "../src/lib/liveMerge.js";
import { TOURNAMENTS } from "../src/data/chessTournaments.js";
const rj = (p) => JSON.parse(readFileSync(p, "utf8")), here = (p) => new URL("../" + p, import.meta.url);
const fails = [], eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b)); }, ok = (c, m) => { if (!c) fails.push(m); };

// ① 중계 이름 분류(실제 중계 이름)
const id = (n, d = "2026.03.01") => { const m = matchBroadcast(n, d); return m ? m.id + "/" + m.k + (m.stage ? "#" + m.stage : "") : null; };
for (const [n, want, d] of [
  ["Tata Steel Chess 2026 | Masters", "tata/2026"], ["Tata Steel Chess 2026 | Challengers", null], ["Tata Steel India Rapid & Blitz 2026 | Rapid Men", null],
  ["FIDE Candidates 2026: Open", "candidates/2026"], ["FIDE Candidates 2024 | Women", "womenCandidates/2024"], ["Candidates Blitz 2024", null],
  ["FIDE World Chess Championship 2026", "pm_worldchamp/2026"], ["FIDE Women’s World Chess Championship 2025", "womenWcc/2025"], ["FIDE World Senior Chess Championships 2026 |  Women 65+", null],
  ["FIDE World Cup 2025 | Quarterfinals", "worldCup/2025"], ["Esports World Cup 2026 | Last Chance Qualifier C", null], ["Esports World Cup 2026 | Group Stage | A", "esports/2026#Group Stage"],
  ["46th FIDE Chess Olympiad Samarkand 2026 | Open | Matches 13-37", "olympiad/2026"], ["3rd FIDE Chess Olympiad for People with Disabilities 2026", null],
  ["FIDE World Rapid & Blitz Championships 2025 | Blitz Open Knockout", "rapidBlitz/2025-blitz#Knockout"], ["FIDE World Rapid & Blitz Championships 2025 | Rapid Women", null],
  ["FIDE World Rapid & Blitz Championships 2026 | Rapid | Open | Boards 1-30", "rapidBlitz/2026-rapid"], ["FIDE World Rapid & Blitz Championships 2026 Blitz | Stage 2 | Open", "rapidBlitz/2026-blitz#Knockout"], ["FIDE World Rapid & Blitz Championships 2026 Blitz | Stage 2 | Women", null],
  ["GCT: Sinquefield Cup 2025 | Playoff", "sinquefield/2025#Playoff"], ["GCT: Super Chess Classic Romania 2026", "superbet/2026"], ["GCT: Super Rapid & Blitz Croatia 2026 | Blitz", "gct/2026-croatia#Blitz"], ["Bucharest Grand Prix 2026", null],
  ["Norway Chess Open 2026 JUNE", null], ["2024 London Chess Classic | Masters", null], ["London Chess Classic 2026: Masters", "pm_london/2026"], ["Caplin Hastings Masters", "hastings/2023", "2024.01.02"],
]) eq(id(n, d), want, "중계 분류 " + n);
for (const r of new Set(["womenCandidates", "qatar", "gct", "prague", "rapidBlitzTeam", "gcl", "uzchess", "esports", "totalChess"])) ok(TOURNAMENTS.some((t) => t.id === r), "규칙의 대회가 도감 목록에 없음: " + r);
eq(autoSeries({ name: "4th Grand Masters Invitational 2027 | Masters", tier: 5, dates: [0] })?.id, "lv_grandmastersinvitational", "새 대회 자동 추가");
for (const n of ["TCEC S30 | Swiss 10", "Uzbek Stars vs World Team 2026", "German Bundesliga 2026/27", "World U20 Championship 2027"]) eq(autoSeries({ name: n, tier: 5, dates: [0] }), null, "자동 추가 제외 " + n);
eq(autoSeries({ name: "Some City Open 2027", tier: 4, dates: [0] }), null, "최상위 등급만 자동 추가");

// ② 회차 계산
const G = (White, Black, Result, Round, x = {}, sans = ["e4", "e5"]) => { const e = encodeMoves(sans); return { tags: { White, Black, Result, Round, WhiteElo: "2700", BlackElo: "2700", UTCDate: "2026.01.0" + (x.d || 1), ...x.tags }, code: e.code, n: e.n, stage: x.stage || "", ko: x.ko || 0 }; };
const meta = { id: "tata", k: "2026", y: 2026, label: "T", nw: 0 };
{
  const rr = [G("A, X", "B, X", "1-0", "1.1"), G("C, X", "D, X", "1/2-1/2", "1.2"), G("A, X", "C, X", "1/2-1/2", "2.1", { d: 2 }), G("B, X", "D, X", "1/2-1/2", "2.2", { d: 2 }), G("D, X", "A, X", "1/2-1/2", "3.1", { d: 3 }), G("C, X", "B, X", "1-0", "3.2", { d: 3 })];
  const e = buildLiveEdition(rr, meta, [], false).ed; eq([e.fmt, e.complete, winnerOf(e).names, winnerOf(e).tie], ["rr", 1, ["A, X", "C, X"], true], "라운드로빈 공동 우승");
  const tb = buildLiveEdition([...rr, G("C, X", "A, X", "1-0", "4.1", { d: 4 })], meta, [], false).ed; eq([tb.complete, winnerOf(tb), tb.evs, tb.pl[0][3]], [1, { names: ["C, X"], score: 2, tie: false }, ["Tiebreak"], 4], "결정전은 순위 점수에 섞이지 않고 우승자만 정한다");
  eq(winnerOf(buildLiveEdition(rr, meta, [], true).ed), null, "진행 중인 대회는 우승자 없음");
  eq(winnerOf(buildLiveEdition(rr, { ...meta, nw: 1 }, [], false).ed), null, "점수로 우승자를 정할 수 없는 대회");
  eq(buildLiveEdition([G("A, X", "B, X", "*", "1.1")], meta, [], true), null, "끝난 대국이 없으면 만들지 않는다");
  eq(buildLiveEdition([rr[0], rr[0], rr[1]], meta, [], false).ed.g.length, 2, "같은 대국은 한 번만");
  const nm = buildLiveEdition([G("Erigaisi Arjun", "B, X", "1-0", "1.1", { tags: { WhiteFideId: "7" } }), G("C, X", "Arjun Erigaisi", "1-0", "2.1", { tags: { BlackFideId: "7" } })], meta, ["Erigaisi, Arjun"], false).ed; ok(nm.pl.filter((p) => p[0] === "Erigaisi, Arjun").length === 1 && nm.pl.length === 3, "같은 FIDE 번호의 이름 표기 통일");
}
{
  const ko = [G("A, X", "B, X", "1-0", "1.1", { ko: 91 }), G("B, X", "A, X", "1/2-1/2", "1.1", { ko: 91, d: 2 }), G("C, X", "D, X", "1/2-1/2", "1.2", { ko: 91 }), G("D, X", "C, X", "0-1", "1.2", { ko: 91, d: 2 }), G("A, X", "C, X", "1/2-1/2", "1", { ko: 92, d: 3 }), G("C, X", "A, X", "0-1", "2", { ko: 92, d: 4 }), G("B, X", "D, X", "1-0", "1", { ko: 92, d: 3 }), G("D, X", "B, X", "1-0", "2", { ko: 92, d: 4 })];
  const e = buildLiveEdition(ko, meta, [], false).ed, br = bracket(e); eq([e.fmt, br.length, winnerOf(e).names, br[1].matches.filter((m) => m.bronze).length], ["ko", 2, ["A, X"], 1], "녹아웃 대진표");
}
// ②-1 FIDE 사이트가 막혔을 때 쓰는 Lichess 목록
{
  const F = rj(here("src/data/fideRankings.json")), day = new Date("2099-01-05T00:00:00Z"), L = Object.fromEntries(Object.entries(F.lists).map(([k, l]) => [k, l.map((r) => [r[1], r[2], r[3], r[4]])]));
  ok(fromLichess(L, F, day) === F, "레이팅이 같으면 가진 순위표를 그대로 쓴다");
  L.rapid[5][3] += 1; L.rapid[5][2] = "FID"; const n = fromLichess(L, F, day); eq([n.month, !!validFide(n), n.lists.rapid.find((r) => r[1] === L.rapid[5][0])[3]], ["January 2099", true, F.lists.rapid[5][3]], "레이팅이 바뀌면 이달의 순위표");
  eq(parseLichess('<tr class="paginated"><td><a href="/fide/1503014/Carlsen_Magnus" class="player-intro__name"><span class="utitle" title="Grandmaster">GM</span>&nbsp;Carlsen, Magnus</a><img class="flag" title="NOR" /></td><td>2804</td><td>2792</td><td>2867</td><td>36</td></tr>', 1), [[1503014, "Carlsen, Magnus", "NOR", 2792]], "Lichess FIDE 목록 읽기");
}
// ③ 앱에서 합치기
{
  const F = rj(here("src/data/fideRankings.json")), later = { ...F, month: "January 2099" };
  ok(validFide(F), "앱에 든 순위표가 형식 검사에 걸림"); eq(validFide({ ...F, lists: { ...F.lists, rapid: F.lists.rapid.slice(1) } }), null, "100명이 아닌 순위표 거절"); ok(newerFide(F, later) === later && newerFide(later, F) === later, "더 최근 달의 순위표만 쓴다");
  const ed = (y, n, x = {}) => ({ k: String(y), y, ev: "E", evs: [], site: "", d0: "", d1: "", fmt: "list", cov: 0, pl: [["A, X", 0, "", 0, n], ["B, X", 0, "", 2 * n, n]], g: Array.from({ length: n }, () => [0, 0, 0, 1, 0, "", ""]), ...x });
  const m = mergeTournament({ id: "z", eds: [ed(2022, 5), ed(2023, 9), ed(2024, 9, { partial: 1 })] }, { id: "z", eds: [ed(2023, 3), ed(2024, 4), ed(2025, 2)] });
  eq(m.eds.map((e) => [e.y, e.g.length]), [[2022, 5], [2023, 9], [2024, 4], [2025, 2]], "해마다 더 온전한 자료를 고른다");
  const L = { v: 1, updated: "2026-01-01", byId: { z: { h: "a", editions: [[2023, 3, 2, []], [2025, 2, 2, ["A, X"]]], top: [], results: [{ y: 2025, winners: ["A, X"], score: 1, sure: true }] }, lv_new: { h: "b", editions: [[2026, 5, 8, []]], top: [], results: [], meta: { name: "New Cup", from: 2026, place: "Seoul" } } } };
  ok(validIndex(L), "색인 형식"); eq(validIndex({ ...L, byId: { "../x": L.byId.z } }), null, "잘못된 대회 id 거절");
  const mi = mergeIndex({ byId: { z: { pgn: 1, games: 9, editions: [[2023, 9, 4, []]], complete: [], partial: [], top: [], players: [] } } }, L).byId; eq([mi.z.y1, mi.z.games, mi.z.complete.length, mi.lv_new.games], [2025, 11, 1, 5], "색인 합치기");
  const mt = mergeTours([{ id: "z", name: "Z", from: 2000, to: 2023, freq: "oneoff" }], L); eq([mt[0].to, mt.length, mt[1].name], [undefined, 2, "New Cup"], "대회 목록 합치기");
  eq(mergeSearch({ t: ["z"], p: { "A, X": [[0, 2, 2020, 2023]] } }, { t: ["lv_new", "z"], p: { "A, X": [[1, 2025], [0, 2026]] } }), { t: ["z", "lv_new"], p: { "A, X": [[0, 3, 2020, 2025], [1, 1, 2026, 2026]] } }, "검색 색인 합치기");
  eq(validTournament({ id: "z", eds: [{ ...ed(2025, 1), g: [[0, 0, 0, 5, 0, "", ""]] }] }, "z"), null, "없는 선수를 가리키는 대국 거절");
}
// ④ 연결: CSP·배포 제외
{
  const v = readFileSync(here("vercel.json"), "utf8"), ld = readFileSync(here("src/lib/liveData.js"), "utf8");
  for (const h of ld.match(/https:\/\/[a-z.]+(?=\/)/g) || []) ok(new RegExp("connect-src[^;]* " + h.replace(/\./g, "\\.")).test(v), "CSP connect-src에 없음: " + h);
  eq(JSON.parse(v).git?.deploymentEnabled?.["live-data"], false, "live-data 브랜치가 배포되면 저장 용량을 쓴다");
}
// ⑤ 실제 자료
const at = process.argv.indexOf("--dir"); let extra = "";
if (at > 0) {
  const dir = process.argv[at + 1], x = rj(join(dir, "tournaments.json")); ok(validIndex(x), "tournaments.json 형식"); ok(validFide(rj(join(dir, "fide.json"))), "fide.json 형식");
  const known = new Set(TOURNAMENTS.map((t) => t.id)); let n = 0, chk = 0;
  for (const [k, t] of Object.entries(x.byId)) {
    if (!existsSync(join(dir, "t", k + ".json"))) { fails.push(k + ": 회차 파일 없음"); continue; }
    const d = rj(join(dir, "t", k + ".json")); if (!validTournament(d, k)) { fails.push(k + ": 회차 형식"); continue; } ok(known.has(k) || t.meta, k + ": 도감 목록에도 없고 이름도 없음");
    for (const e of d.eds) { eq(e.pl.reduce((a, p) => a + p[4], 0), 2 * e.g.filter((g) => !g[7]).length, k + "/" + e.k + " 대국 수 합"); n += e.g.length; e.g.forEach((g, i) => { if (i % 150 || !g[5]) return; chk++; try { const c = new Chess(); for (const s of decodeMoves(g[5])) c.move(s); } catch { fails.push(k + "/" + e.k + ": 합법이 아닌 수순"); } }); }
  }
  ok(Object.keys(x.byId).length >= 20, "대회가 너무 적음"); extra = " · 실제 자료: 대회 " + Object.keys(x.byId).length + "개, 대국 " + n + "판, 수순 표본 " + chk + "판";
}
if (fails.length) { console.error("✖ check-live-data 실패 (" + fails.length + "건):\n  " + fails.slice(0, 30).join("\n  ")); process.exit(1); }
console.log("✔ check-live-data: 중계 분류, 회차 계산, 앱에서 합치기, CSP 규칙이 맞음" + extra);
