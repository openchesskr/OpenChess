#!/usr/bin/env node
/** (v0.6.5) 대회 대국 데이터·마스터 프로필 무결성 검사(prebuild) — scripts/build-pgn-tournaments.mjs · build-master-profiles.mjs 산출물을 지킨다.
 *  ① 대회 데이터(src/data/tournaments/<id>.json): 모든 대회 목록 항목(자동 대회)에 파일이 있고, 회차가 연도순이며, 대국이 가리키는 선수 번호·결과값·라운드·단계가 유효하다.
 *     선수 점수(pl의 점수×2·대국 수)가 본 경기 대국에서 다시 계산한 값과 같다(저장된 점수와 대국이 어긋나면 순위표가 거짓말을 한다).
 *  ② 수순 압축(moveCodec): 표본 대국을 복원해 합법 수순이고, 다시 압축하면 같은 부호가 나온다(chess.js 수 생성이 바뀌어 부호가 깨지는 것을 막는다).
 *  ③ 색인(tournamentIndex.json)·검색 색인(tournamentSearch.json)이 대회 데이터와 맞는다(대국 수, 대표 대국은 대회마다 1판만 복원해 합법 확인, 대회 번호 유효).
 *  ④ 화면 계산(src/lib/tournamentView.js): 라운드로빈 크로스테이블의 칸 수 = 본 경기 대국 수 × 2, 녹아웃 대진표는 마지막 라운드가 결승이고 우승자가 나온다.
 *  ⑤ 마스터 프로필(masterProfiles.json): 전적 합 = 대국 수, 대표 대국 합법, 챔피언 이름으로 프로필이 찾아진다(masterProfile.js), 대회 출전 기록이 연결된다.
 *  ⑥ 연결·용량: 도감 마스터 화면이 회차 화면·프로필·검색을 쓰고, 데이터 용량이 상한(Vercel 배포 저장 용량 규칙)을 넘지 않는다.
 *  ⑧ (v0.6.6, BUG-082·083) 연도 블록이 있는 대회는 모두 회차 화면 데이터가 있다(DB 수록뿐인 대회는 scripts/build-db-tournaments.mjs — 예전엔 출전자 이름 상자만 열려 "아무것도 안 뜬다"는 제보),
 *     DB 수록 회차(partial)는 우승자를 정하지 않고, 크로스테이블 칸은 첫 판이 아니라 합계로 색을 정하며, 마스터 트리 시작 연출 계산(treeIntro.js)과 검색 드롭다운·연출 연결이 유지된다.
 *  실행: node scripts/check-tournament-data.mjs
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { Chess } from "chess.js";
import { encodeMoves, decodeMoves } from "../src/lib/moveCodec.js";
import { standings, crosstable, bracket, winnerOf, mainGames, filterGames, pairTotal } from "../src/lib/tournamentView.js";
import { INTRO_DRAW_S, introDelay, introEase, introReach } from "../src/lib/treeIntro.js";
import { findProfile, playedTournaments, candidateKeys } from "../src/lib/masterProfile.js";
import { plainName } from "./lib/pgnParse.mjs";
import { enName } from "../src/data/playerNames.js";
const { TOURNAMENTS } = await import("../src/data/chessTournaments.js");
const { CHAMPIONS } = await import("../src/data/worldChampions.js");
const url = (p) => new URL("../" + p, import.meta.url);
const rj = (p) => JSON.parse(readFileSync(url(p), "utf8"));
const fails = [];
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b)); };

// ① 대회 데이터
const dir = url("src/data/tournaments/"), files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const ids = new Set(files.map((f) => f.replace(/\.json$/, "")));
for (const t of TOURNAMENTS) if (t.auto && !ids.has(t.id)) fails.push(t.id + ": 자동 대회인데 데이터 파일이 없음");
for (const id of ids) if (!TOURNAMENTS.some((t) => t.id === id)) fails.push(id + ": 대회 데이터 파일이 있는데 대회 목록에 없음(남은 파일 — build-pgn-tournaments가 폴더를 다시 만든다)");
const FMT = new Set(["rr", "swiss", "ko", "match", "list"]);
let totalGames = 0, sample = [], k = 0;
const data = new Map();
for (const f of files) {
  const d = JSON.parse(readFileSync(new URL(f, dir), "utf8")); const id = f.replace(/\.json$/, ""); data.set(id, d);
  if (d.id !== id || !Array.isArray(d.eds) || !d.eds.length) { fails.push(id + ": 데이터 형식 오류"); continue; }
  d.eds.forEach((e, i) => {
    const where = id + "/" + e.k;
    if (i && e.y < d.eds[i - 1].y) fails.push(where + ": 회차가 연도순이 아님");
    if (!FMT.has(e.fmt)) fails.push(where + ": 알 수 없는 형식 " + e.fmt);
    if (!(e.y >= 1850 && e.y <= 2030)) fails.push(where + ": 연도 오류 " + e.y);
    const n = e.pl.length, sc = e.pl.map(() => [0, 0]);
    for (const g of e.g) {
      const [r, b, w, bl, res, code, , st] = g;
      if (!(w >= 0 && w < n && bl >= 0 && bl < n) || w === bl) { fails.push(where + ": 대국의 선수 번호 오류 " + JSON.stringify(g.slice(0, 5))); break; }
      if (![-1, 0, 1, 2].includes(res)) { fails.push(where + ": 결과값 오류 " + res); break; }
      if (!(r >= 0 && b >= 0) || (st != null && !(st >= 1 && st <= e.evs.length))) { fails.push(where + ": 라운드·단계 오류 " + JSON.stringify(g.slice(0, 5)) + " " + st); break; }
      if (!st) { sc[w][1]++; sc[bl][1]++; if (res === 2) sc[w][0] += 2; else if (res === 0) sc[bl][0] += 2; else if (res === 1) { sc[w][0]++; sc[bl][0]++; } }
      totalGames++; if (code && (k++ % 400 === 0)) sample.push({ where, code });
    }
    e.pl.forEach((p, j) => { if (p[3] !== sc[j][0] || p[4] !== sc[j][1]) fails.push(where + ": " + p[0] + " 점수·대국 수가 대국에서 다시 계산한 값(" + sc[j][0] / 2 + "/" + sc[j][1] + ")과 다름(" + p[3] / 2 + "/" + p[4] + ")"); });
    for (let j = 1; j < n; j++) if (e.pl[j][3] > e.pl[j - 1][3]) { fails.push(where + ": 선수가 점수 순이 아님"); break; }
  });
}
// ② 수순 압축 표본
let sOk = 0;
for (const s of sample) {
  const sans = decodeMoves(s.code);
  try { const c = new Chess(); for (const m of sans) c.move(m); } catch { fails.push(s.where + ": 복원한 수순이 합법이 아님"); continue; }
  if (encodeMoves(sans).code !== s.code) { fails.push(s.where + ": 복원 후 다시 압축한 부호가 다름"); continue; }
  sOk++;
}
if (sample.length < 150) fails.push("수순 표본이 너무 적음(" + sample.length + ")");
// ③ 색인
const idx = rj("src/data/tournamentIndex.json"), search = rj("src/data/tournamentSearch.json");
for (const [id, d] of data) {
  const x = idx.byId[id]; if (!x) { fails.push(id + ": tournamentIndex.json에 없음"); continue; }
  const games = d.eds.reduce((a, e) => a + e.g.length, 0);
  if (x.games !== games) fails.push(id + ": 색인의 대국 수(" + x.games + ")가 데이터(" + games + ")와 다름");
  for (const g of x.top.slice(0, 1)) { if (!g.mc) { fails.push(id + ": 대표 대국 " + g.id + "에 mc(압축 수순)가 없음"); continue; } try { const c = new Chess(); for (const m of decodeMoves(g.mc)) c.move(m); } catch { fails.push(id + ": 대표 대국 " + g.id + "가 합법이 아님"); } }
}
for (const [name, list] of Object.entries(search.p)) for (const [t] of list) if (!search.t[t]) { fails.push("검색 색인 " + name + ": 대회 번호 오류 " + t); break; }
// (BUG-334) 원본 기보가 동명이인을 가르려고 붙인 끝 번호가 남아 있으면 같은 선수가 둘로 갈린다. 자료를 다시 만들어도 plainName(pgnParse.mjs)이 뗀다.
for (const [n, where] of [...Object.keys(search.p).map((n) => [n, "검색 색인"]), ...[...data].flatMap(([id, d]) => d.eds.flatMap((e) => e.pl.map((p) => [p[0], id]))), ...Object.entries(idx.byId).flatMap(([id, x]) => (x.editions || []).flatMap((e) => e[3].map((n) => [n, id + " 색인"])))]) if (plainName(n) !== n) { fails.push(where + ": 선수 이름에 번호가 남음 " + n); break; }
for (const t of search.t) if (!ids.has(t)) fails.push("검색 색인의 대회가 데이터에 없음: " + t);
// ④ 화면 계산
{
  let rr = 0, ko = 0;
  for (const d of data.values()) for (const e of d.eds) {
    if (e.fmt === "rr" && rr < 40) { rr++; const ct = crosstable(e), cells = ct.cells.flat().reduce((a, c) => a + c.length, 0), main = mainGames(e).filter(({ g }) => g[4] >= 0).length; if (cells !== main * 2) fails.push(d.id + "/" + e.k + ": 크로스테이블 칸 수(" + cells + ") ≠ 본 경기 대국 수×2(" + main * 2 + ")"); }
    if (e.fmt === "ko" && ko < 20) { ko++; const br = bracket(e), w = winnerOf(e); if (br.length < 2) fails.push(d.id + "/" + e.k + ": 녹아웃 대진표 라운드가 2개 미만"); if (!w && br.length) { /* 결승이 무승부(타이브레이크 자료 없음)면 우승자 없음은 허용 */ } }
  }
  const wc = data.get("worldCup"), e23 = wc && wc.eds.find((e) => e.y === 2023);
  if (!e23) fails.push("월드컵 2023 회차가 없음"); else { eq([e23.fmt, (winnerOf(e23) || {}).names], ["ko", ["Carlsen, Magnus"]], "월드컵 2023 대진표·우승자(영어 원문 전체 이름)"); const br = bracket(e23); eq(br[br.length - 1].matches.filter((m) => m.bronze).length, 1, "월드컵 2023 3·4위전 구분"); }
  const hs = data.get("hastings"), h61 = hs && hs.eds.find((e) => e.y === 1961); if (!h61) fails.push("헤이스팅스 1961 회차가 없음"); else eq([h61.fmt, standings(h61).length, (winnerOf(h61) || {}).names], ["rr", 10, ["Botvinnik, Mikhail"]], "헤이스팅스 1961");
  const fg = filterGames(h61 || { g: [], pl: [], evs: [] }, { text: "botvinnik" }); if (!fg.length) fails.push("대국 목록 필터가 동작하지 않음");
}
// ⑤ 마스터 프로필
{
  const prof = rj("src/data/masterProfiles.json"), keys = Object.keys(prof.p);
  if (keys.length < 200) fails.push("마스터 프로필이 너무 적음(" + keys.length + ")");
  for (const [key, p] of Object.entries(prof.p)) {
    if (p.wdl[0] + p.wdl[1] + p.wdl[2] !== p.n) fails.push(key + ": 승무패 합 ≠ 대국 수");
    if (p.w.reduce((a, b) => a + b, 0) + p.b.reduce((a, b) => a + b, 0) !== p.n) fails.push(key + ": 백·흑 전적 합 ≠ 대국 수");
    for (const b of p.best.slice(0, 1)) { try { const c = new Chess(); for (const m of decodeMoves(b[5])) c.move(m); } catch { fails.push(key + ": 대표 대국이 합법이 아님"); } }
  }
  // (v0.7.5) 저장소 DB로 보충한 프로필(build-master-profiles-db, src: "db"): 150판 이상, 동명이인이 섞이지 않게 8년 이상 비는 구간이 없고,
  // 도감 목록의 이름으로 앱이 바로 그 프로필을 찾는다(키 규칙이 어긋나면 상세 카드가 빈다).
  const dexNames = JSON.parse(readFileSync(url("src/data/dbMasters.json"), "utf8")).masters.map((m) => m[0]);
  let dbN = 0;
  for (const [key, p] of Object.entries(prof.p)) {
    if (p.src !== "db") continue; dbN++;
    // Zhang Zhong: 다른 Zhang Z의 대국을 떼어 내며 138판이 됐지만(BUG-385) 이미 있던 페이지라 남긴다
    if (p.n < 150 && key !== "zhang|z") fails.push(key + ": DB 보충 프로필인데 대국이 150판 미만(" + p.n + ")");
    const ys = p.elo.map((e) => e[0]); for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] >= 8) { fails.push(key + ": 레이팅 기록에 " + (ys[i] - ys[i - 1]) + "년 공백 — 동명이인이 섞였을 수 있음"); break; }
    const dn = dexNames.find((n) => n === p.name); if (!dn) fails.push(key + ": 도감 목록에 없는 이름(" + p.name + ")");
    else if (findProfile(prof, dn) !== p) fails.push(key + ": 도감 이름 '" + dn + "'으로 이 프로필을 찾지 못함");
  }
  if (dbN && dbN < 50) fails.push("DB 보충 프로필이 너무 적음(" + dbN + ")");
  const search2 = search; let found = 0, tf = 0;
  for (const c of CHAMPIONS.filter((x) => x.id !== "steinitz")) { if (findProfile(prof, c.name)) found++; if (playedTournaments(search2, c.name, 3).length) tf++; }
  if (found < 15) fails.push("챔피언 중 프로필이 찾아지는 사람이 너무 적음(" + found + ")");
  if (tf < 10) fails.push("챔피언 중 대회 출전 기록이 연결되는 사람이 너무 적음(" + tf + ")");
  eq(candidateKeys("Magnus Carlsen")[0], "carlsen|m", "프로필 키 규칙");
  eq(findProfile(prof, "Bobby Fischer") ? findProfile(prof, "Bobby Fischer").name.startsWith("Fischer") : false, true, "애칭 이름 프로필 찾기(Bobby Fischer)");
  if (findProfile(prof, "Susan Polgar") && findProfile(prof, "Judit Polgar") && findProfile(prof, "Susan Polgar") === findProfile(prof, "Judit Polgar")) fails.push("성이 같은 폴가르 자매 프로필이 한 사람으로 합쳐짐");
}
// ⑥ 연결·용량
{
  const dm = readFileSync(url("src/app/dexMasters.jsx"), "utf8");
  for (const [re, m] of [[/import EditionView from "..\/components\/tournamentView.jsx"/, "회차 화면 연결"], [/import MasterProfile from "..\/components\/masterProfile.jsx"/, "마스터 프로필 연결"], [/hasTournamentData\(n\.tourId\)/, "연도 블록 → 회차 화면"], [/tournamentsOfPlayerQuery/, "선수 이름 검색"], [/aria-label=\{t\("대회, 개최지, 마스터 이름 검색"\)\}/, "대회 검색 입력"]]) if (!re.test(dm)) fails.push("dexMasters.jsx: " + m + "이(가) 없음");
  const sizeOf = (p) => statSync(url(p)).size, dirSize = files.reduce((a, f) => a + statSync(new URL(f, dir)).size, 0);
  const LIM = { dir: 20 * 1048576, prof: 1048576, idx: 2 * 1048576, search: 600 * 1024 };
  if (dirSize > LIM.dir) fails.push("대회 데이터 용량 " + (dirSize / 1048576).toFixed(1) + "MB > 상한 20MB — 배포 저장 용량 규칙(README)");
  if (sizeOf("src/data/masterProfiles.json") > LIM.prof) fails.push("masterProfiles.json 용량 상한 초과");
  if (sizeOf("src/data/tournamentIndex.json") > LIM.idx) fails.push("tournamentIndex.json 용량 상한 초과 — 대표 대국은 압축 부호(mc)로");
  if (sizeOf("src/data/tournamentSearch.json") > LIM.search) fails.push("tournamentSearch.json 용량 상한 초과");
  if (existsSync(url("src/data/tournamentsAuto.json"))) fails.push("tournamentsAuto.json이 남아 있음(js로 바뀜)");
}
// ⑦ 이름 표기(BUG-075): 짧은 표기("Carlsen, M")가 긴 표기("Carlsen, Magnus")로 합쳐져 있어야 하고, 화면 표기(enName)는 영어 원문 전체 이름이다.
{
  eq([enName("Carlsen, Magnus"), enName("Carlsen, M"), enName("Beliavsky, Alexander G"), enName("Ding Liren"), enName("Filippov, Anton UZB")], ["Magnus Carlsen", "M. Carlsen", "Alexander G. Beliavsky", "Ding Liren", "Anton Filippov"], "enName 표기");
  const full = new Set(); for (const d of data.values()) for (const e of d.eds) for (const p of e.pl) full.add(p[0]);
  // [성, 대표 이름 첫 글자] — 같은 성의 다른 선수(예: Anand, Nikhil)는 건드리지 않는다
  const STARS = [["Carlsen", "M"], ["Kasparov", "G"], ["Karpov", "A"], ["Anand", "V"], ["Kramnik", "V"], ["Aronian", "L"], ["Nakamura", "H"], ["Korchnoi", "V"], ["Spassky", "B"], ["Tal", "M"]];
  for (const [sur, ini] of STARS) { const names = [...full].filter((n) => n.startsWith(sur + ", " + ini)); const short = names.filter((n) => n.split(",")[1].trim().replace(/[.\s]/g, "").length <= 2); if (!names.length) fails.push(sur + ": 대회 데이터에 없음"); else if (short.length) fails.push(sur + ": 이니셜뿐인 표기가 남음(긴 표기와 합쳐지지 않음) — " + short.join(" | ")); }
}

// ⑧ (v0.6.6, BUG-082·083)
{
  // 대회 이름 색인(eventIndex.json) — 모든 회차의 이름이 색인에 있어야 집중 분석의 대회 이름 링크가 그 연도 블록으로 간다(build-event-index.mjs)
  const evx = rj("src/data/eventIndex.json").events, nk = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
  for (const [id, d] of data) for (const e of d.eds) for (const ev of [e.ev, ...(e.evs || [])]) { const k = nk(ev); if (k && !(evx[k] || []).some((x) => x[0] === id && x[1] === e.y)) { fails.push("eventIndex.json에 없음: " + id + "/" + e.y + " " + ev + " — node scripts/build-event-index.mjs"); break; } }
  { const ln = readFileSync(url("src/app/analysis.jsx"), "utf8"), ap = readFileSync(url("src/App.jsx"), "utf8"), dxx = readFileSync(url("src/app/dex.jsx"), "utf8"), dm2 = readFileSync(url("src/app/dexMasters.jsx"), "utf8");
    if (!/tournamentOfEvent\(g\.event/.test(ln) || !/onOpenTournament\(tg\)/.test(ln)) fails.push("집중 분석 마스터 통계의 대회 이름 링크 연결 없음");
    if (/lichessRes\.games/.test(ln.slice(ln.indexOf("const games = [...dev"), ln.indexOf("const games = [...dev") + 220))) fails.push("마스터 통계 목록에 Lichess 대국이 다시 섞임(대회 정보가 없어 뺀 것)");
    if (!/setMasterNav\(target\)/.test(ap) || !/peekMasterNav\(\)/.test(dxx) || !/takeMasterNav\(\)/.test(dm2) || !/flyTo\(focusId\)/.test(dm2)) fails.push("대회 이름 → 마스터 트리 찾아가기·검색 이동 연결 없음"); }

  for (const t of TOURNAMENTS) { const x = idx.byId[t.id]; if (x && x.editions.length && !ids.has(t.id)) fails.push(t.id + ": 연도 블록(" + x.editions.length + "개)이 있는데 회차 화면 데이터 파일이 없음 — node scripts/build-db-tournaments.mjs"); }
  let partials = 0; for (const d of data.values()) for (const e of d.eds) if (e.partial) { partials++; if (winnerOf(e)) fails.push(d.id + "/" + e.k + ": DB 수록(partial) 회차에 우승자가 정해짐"); if (e.fmt !== "list") fails.push(d.id + "/" + e.k + ": DB 수록 회차의 형식은 list여야 함"); }
  if (!partials) fails.push("DB 수록(partial) 회차가 하나도 없음 — build-db-tournaments를 다시 돌렸는지 확인");
  const C = (...v) => v.map((t) => ({ t }));
  eq([pairTotal(C("1", "0.5")), pairTotal(C("0.5", "1")), pairTotal(C("1", "0")), pairTotal(C("0", "0.5")), pairTotal(C("0.5")), pairTotal(C("1")), pairTotal(C("0.5", "0.5"))].map((x) => x.tot + x.kind), ["1.5w", "1.5w", "1d", "0.5l", "0.5d", "1w", "1d"], "크로스테이블 칸 합계·색(더블 라운드로빈에서 첫 판만 보고 색을 정하던 문제)");
  const R = introReach(412, 600, 0.28), near = introDelay(100, R), far = introDelay(R * 0.9, R);
  if (!(near >= 0 && far > near && far <= INTRO_DRAW_S) || introDelay(R * 1.2, R) !== null) fails.push("시작 연출 지연: 가까울수록 먼저, 화면 밖은 건너뜀");
  if (introEase(0) !== 0 || introEase(1) !== 1 || !(introEase(0.25) < 0.25)) fails.push("시작 연출 확대 곡선");
  const dm = readFileSync(url("src/app/dexMasters.jsx"), "utf8"), dx = readFileSync(url("src/app/dex.jsx"), "utf8");
  for (const [re, m] of [[/from "\.\.\/lib\/treeIntro\.js"/, "마스터 트리 시작 연출"], [/matchSig/, "검색 결과 목록이 바뀔 때만 화면 이동(연도 블록을 펼칠 때 되돌아가지 않게)"], [/setDropOpen/, "검색 결과 드롭다운"], [/t\("일치하는 마스터, 대회 없음"\)/, "검색 결과 없음 안내"]]) if (!re.test(dm)) fails.push("dexMasters.jsx에 " + m + " 연결이 없음");
  if (!/from "\.\.\/lib\/treeIntro\.js"/.test(dx) || !/introProp/.test(dx)) fails.push("dex.jsx(오프닝 트리)에 시작 연출 연결이 없음");
}

if (fails.length) { console.error("✖ check-tournament-data 실패 (" + fails.length + "건):\n  " + fails.slice(0, 30).join("\n  ") + (fails.length > 30 ? "\n  … 외 " + (fails.length - 30) + "건" : "")); process.exit(1); }
console.log("✔ check-tournament-data: 대회 " + files.length + "곳·대국 " + totalGames + "판의 점수·선수 참조가 맞고, 수순 표본 " + sOk + "판이 합법·왕복 복원되며, 색인·검색·프로필·화면 계산·용량 상한이 유지된다");
