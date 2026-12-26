#!/usr/bin/env node
/** (v0.9.1) 마스터 도감의 FIDE 랭킹·국제대회 자료를 최신으로 만든다. .github/workflows/live-data.yml이 매일 돌리고 결과를 live-data 브랜치에 올린다(사이트·앱이 실행 중에 읽음).
 *  배포를 새로 만들지 않으려고 main이 아니라 따로 둔다 — 빌드 결과 하나가 수백 MB라 매일 배포하면 Vercel 저장 용량을 넘는다(README "배포 저장 용량").
 *  출력(--out 폴더, 이미 있으면 그 위에 이어서 갱신):
 *   · fide.json            FIDE 상위 100명(스탠다드·래피드·블리츠) — 공식 목록이 새로 나온 달에만 바뀐다
 *   · tournaments.json     대회 색인 { v, updated, byId: { 대회id: { h(내용 지문), editions, top, results, meta? } } }
 *   · t/<대회id>.json      회차 데이터(src/data/tournaments와 같은 형식) · search.json 선수 → 대회
 *  대회 자료 출처: Lichess 중계. 처음(--backfill YYYY-MM)은 월별 기보 묶음(database.lichess.org/broadcast), 그 뒤로는 중계 API에서 최근 대회만.
 *  새로 받은 회차의 대국 수가 이미 있는 것보다 적으면 바꾸지 않는다(일시적으로 덜 받은 자료가 좋은 자료를 덮지 않게).
 *  한쪽(FIDE·대회)이 실패해도 다른 쪽은 갱신하고, 끝에서 실패 코드로 끝난다(Actions가 저장소 주인에게 메일을 보낸다). 단, 결과 검사에 걸리면 아무것도 쓰지 않는다.
 *  실행: node scripts/update-live-data.mjs --out <폴더> [--backfill 2024-01] [--days 12] [--dumps <받아 둔 zip 폴더>] [--skip-api] [--skip-fide] */
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync, appendFileSync, mkdtempSync } from "node:fs";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { Worker } from "node:worker_threads";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { parsePgn } from "./lib/pgnParse.mjs";
import { matchBroadcast, autoSeries } from "./lib/liveRules.mjs";
import { buildLiveEdition } from "./lib/liveEdition.mjs";
import { fetchFide, fetchFideFromLichess } from "./lib/fideTop.mjs";
import { validFide, validIndex, validTournament, newerFide, monthNo } from "../src/lib/liveMerge.js";
import { winnerOf } from "../src/lib/tournamentView.js";
import { TOURNAMENTS } from "../src/data/chessTournaments.js";

const run = promisify(execFile), argv = process.argv.slice(2), has = (n) => argv.includes("--" + n), opt = (n) => { const i = argv.indexOf("--" + n); return i >= 0 ? argv[i + 1] : null; };
const OUT = opt("out"); if (!OUT) { console.error("사용법: node scripts/update-live-data.mjs --out <폴더>"); process.exit(2); }
const ROOT = new URL("../", import.meta.url).pathname, rj = (p, d = null) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : d);
const problems = [], notes = []; const log = (s) => { notes.push(s); console.log(s); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {   // curl — 프록시 환경 변수를 그대로 따른다. 요청 제한(429)이면 1분 쉬고 다시 한다
  for (let i = 0; ; i++) {
    try { return (await run("curl", ["-sSfL", "-m", "120", "--connect-timeout", "15", "-A", "data-updater/1.0", url], { maxBuffer: 400e6 })).stdout; }
    catch (e) { const busy = / 429/.test(String(e.stderr)); if (i >= 2) throw new Error(url + ": " + String(e.stderr || e.message).trim().slice(0, 200)); await wait(busy ? 61000 : 5000); }
  }
}
mkdirSync(join(OUT, "t"), { recursive: true });

// ── 1) FIDE 공식 순위 ──
const bundled = rj(join(ROOT, "src/data/fideRankings.json")), oldFide = rj(join(OUT, "fide.json"));
let fide = oldFide && validFide(oldFide) ? newerFide(bundled, oldFide) : bundled;
if (!has("skip-fide") && monthNo(fide.month) >= monthNo(new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", timeZone: "UTC" }))) log("FIDE: 이달 목록을 이미 가지고 있음(" + fide.month + ")");
else if (!has("skip-fide")) {
  try {
    let f; try { f = await fetchFide(get); } catch (e) { log("FIDE 사이트에서 받지 못해 Lichess의 FIDE 목록을 씀: " + e.message); f = await fetchFideFromLichess(get, fide, wait); }
    if (!validFide(f)) throw new Error("순위표 형식이 맞지 않음");
    if (monthNo(f.month) < monthNo(fide.month)) throw new Error("받은 목록(" + f.month + ")이 가진 목록(" + fide.month + ")보다 오래됨");
    const same = f.month === fide.month && JSON.stringify(f.lists) === JSON.stringify(fide.lists);
    log("FIDE: " + f.month + (same ? " (변화 없음)" : " 로 갱신 (이전 " + fide.month + ")")); if (!same) fide = f;
  } catch (e) { problems.push("FIDE 랭킹: " + e.message); }
}

// ── 2) 대회 중계 모으기: 회차 키("대회id/회차") → { meta, on, games } ──
const buckets = new Map();
const bucket = (m) => { const k = m.id + "/" + m.k; if (!buckets.has(k)) buckets.set(k, { meta: m, on: false, games: [], api: false }); return buckets.get(k); };
const add = (b, m, g) => { b.games.push({ tags: g.tags, moves: g.tags.Variant && g.tags.Variant !== "Standard" ? [] : g.moves, stage: m.stage, ko: m.ko }); };   // 체스960은 시작 배치가 달라 수순 없이 결과만 싣는다
let lastMonth = "";
async function scanDump(month) {
  const dir = opt("dumps"), kept = dir && join(dir, "z_" + month + ".zip"), kept2 = dir && join(dir, month + ".zip"), local = kept && existsSync(kept) ? kept : kept2 && existsSync(kept2) ? kept2 : null;
  const tmp = local ? null : mkdtempSync(join(tmpdir(), "oc-bc-")), zip = local || join(tmp, "b.zip");
  try {
    if (!local) await run("curl", ["-sSfL", "-m", "600", "--retry", "3", "-o", zip, "https://database.lichess.org/broadcast/lichess_db_broadcast_" + month + ".pgn.zip"]);
    const p = spawn("unzip", ["-p", zip]); let buf = [], n = 0;
    const flush = () => { if (!buf.length) return; const nm = buf.find((l) => l.startsWith("[BroadcastName ")), m = nm && matchBroadcast(nm.slice(16, -2), (/^\[(?:UTC)?Date "([\d.]{10})/m.exec(buf.join("\n")) || [])[1] || ""); if (m) { const g = parsePgn(buf.join("\n"))[0]; if (g) { add(bucket(m), m, g); n++; } } buf = []; };
    for await (const l of createInterface({ input: p.stdout, crlfDelay: Infinity })) { if (l.startsWith("[Event ")) flush(); buf.push(l); }
    flush(); log("묶음 " + month + ": 대국 " + n + "판");
  } finally { if (tmp) rmSync(tmp, { recursive: true, force: true }); }
}
// 매달 새 묶음이 나오면 최근 두 달 치를 한 번 더 훑어, 매일 갱신에서 놓친 대회를 채운다(중계 API 목록은 최근 한 달 정도만 거슬러 올라간다)
const prev = rj(join(OUT, "tournaments.json")); let dump = prev?.dump || "", from = opt("backfill");
try {
  const list = [...new Set((await get("https://database.lichess.org/broadcast/list.txt")).match(/\d{4}-\d\d(?=\.pgn)/g))].sort(), newest = list[list.length - 1] || "";
  if (!from && prev && newest > dump && !has("skip-api")) from = list[list.length - 2];
  if (from) {
  const months = list.filter((m) => m >= from);
  if (!months.length) throw new Error("월별 묶음 목록이 비어 있음");
  lastMonth = months[months.length - 1].replace("-", ".");
  const q = [...months]; await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await scanDump(q.shift()); }));
  dump = newest;
  }
} catch (e) { if (opt("backfill")) throw e; problems.push("월별 묶음: " + e.message); }
// 마지막 묶음에 걸친 대회는 아직 안 끝났을 수 있다 — 중계 API로 확인하기 전에는 우승자를 정하지 않는다
for (const b of buckets.values()) if (lastMonth && b.games.some((g) => { const d = String(g.tags.UTCDate || g.tags.Date).slice(0, 7); return /^\d{4}\.\d\d$/.test(d) && d >= lastMonth; })) b.on = true;
if (!has("skip-api")) {
  try {
    const seen = new Map(), put = (x) => { if (x && x.tour && x.tour.id) seen.set(x.tour.id, x.tour); };
    const days = +(opt("days") || (opt("backfill") ? 60 : 12)), since = Date.now() - days * 864e5, endOf = (x) => { const d = x.dates || []; return d[d.length - 1] || 0; };
    for (let p = 1; p <= 5; p++) { const j = JSON.parse(await get("https://lichess.org/api/broadcast/top?page=" + p)); [...(j.active || []), ...(j.past?.currentPageResults || [])].forEach(put); const past = j.past?.currentPageResults || []; if (!j.past?.nextPage || (past.length && past.every((x) => endOf(x.tour) < since))) break; await wait(1000); }
    for (const l of (await get("https://lichess.org/api/broadcast?nb=100")).split("\n")) if (l.trim()) put(JSON.parse(l));
    // 끝났는지 모르는 회차는 목록에서 밀려났어도 이름으로 찾아 마무리한다
    const open = new Set([...buckets].filter(([, b]) => b.on).map(([k]) => k)), labels = new Set([...buckets.values()].filter((b) => b.on).map((b) => b.meta.label));
    for (const f of readdirSync(join(OUT, "t"))) for (const e of rj(join(OUT, "t", f)).eds) if (e.on) { open.add(f.slice(0, -5) + "/" + e.k); labels.add(e.ev); }
    // 목록에 이미 보이는 대회는 찾지 않는다(요청 수를 줄인다)
    const keyOf = (x) => { const m = x.dates && matchBroadcast(x.name, new Date(x.dates[0]).toISOString()); return m ? m.id + "/" + m.k : ""; }, shown = new Set([...seen.values()].map(keyOf));
    for (const f of readdirSync(join(OUT, "t"))) for (const e of rj(join(OUT, "t", f)).eds) if (e.on && shown.has(f.slice(0, -5) + "/" + e.k)) labels.delete(e.ev);
    for (const [k, b] of buckets) if (b.on && shown.has(k)) labels.delete(b.meta.label);
    for (const q of labels) try { (JSON.parse(await get("https://lichess.org/api/broadcast/search?q=" + encodeURIComponent(q.replace(/, (Rapid|Blitz)$/, "").slice(0, 100)))).currentPageResults || []).forEach(put); await wait(1000); } catch (e) { problems.push("대회 찾기: " + e.message); }
    const isOpen = (x) => open.has(keyOf(x));
    // 이미 끝난 것으로 받아 둔 회차는 다시 받지 않는다
    const stored = new Map(readdirSync(join(OUT, "t")).flatMap((f) => rj(join(OUT, "t", f)).eds.filter((e) => !e.on).map((e) => [f.slice(0, -5) + "/" + e.k, e.d1])));
    const have = (k, end) => stored.has(k) && new Date(end).toISOString().slice(0, 10).replace(/-/g, ".") <= stored.get(k);
    const recent = [...seen.values()].filter((x) => x.dates && x.dates[0] <= Date.now() && (endOf(x) >= since || isOpen(x)));
    const known = new Set([...TOURNAMENTS.map((t) => t.id)]); let calls = 0; const missed = []; const done = new Set();
    const lastEnd = new Map(); for (const x of recent) { const k = keyOf(x); lastEnd.set(k, Math.max(lastEnd.get(k) || 0, endOf(x))); }   // 결정전처럼 나중에 열린 중계까지 본 끝 날짜
    let limited = 0;
    for (const x of recent) {
      const m = matchBroadcast(x.name, new Date(x.dates[0]).toISOString()) || autoSeries(x); if (!m && x.tier >= 5) missed.push(x.name); if (!m || done.has(m.id + "/" + m.k)) continue;
      if (!known.has(m.id) && !m.series) throw new Error("규칙의 대회가 도감 목록에 없음: " + m.id);
      done.add(m.id + "/" + m.k); if (have(m.id + "/" + m.k, lastEnd.get(keyOf(x)) || endOf(x))) continue;
      try {
      // 같은 대회의 다른 중계(라운드·단계별)까지 모두 모아 회차 하나를 처음부터 다시 만든다
      await wait(2000);
      const info = JSON.parse(await get("https://lichess.org/api/broadcast/" + x.id)), sib = [x, ...(info.group?.tours || []).filter((s) => s.id !== x.id)], parts = new Map();
      for (const s of sib) { const nm = (info.group?.name || "") + " | " + s.name, sm = s.id === x.id ? m : m.series ? null : matchBroadcast(nm, new Date(x.dates[0]).toISOString()); if (sm && sm.id === m.id && sm.k === m.k) parts.set(s.id, sm); }
      const fresh = { meta: m, on: false, games: [], api: true };
      for (const [id, sm] of parts) {
        // 고른 중계는 라운드가 다 끝났는지, 묶인 다른 중계는 목록에 적힌 진행 여부로 본다(중계마다 다시 묻지 않는다)
        if (id === x.id ? (info.rounds || []).some((r) => !r.finished) && endOf(info.tour) >= Date.now() - 2 * 864e5 : (sib.find((s) => s.id === id).active)) fresh.on = true;
        for (const g of parsePgn(await get("https://lichess.org/api/broadcast/" + id + ".pgn?clocks=false&comments=false"))) add(fresh, sm, g);
        calls++; await wait(2000);
      }
      const old = buckets.get(m.id + "/" + m.k); if (!old || fresh.games.length >= old.games.length) buckets.set(m.id + "/" + m.k, fresh);
      } catch (e) { problems.push(m.id + "/" + m.k + ": " + e.message); if (/ 429/.test(e.message) && ++limited >= 2) { problems.push("요청 제한이 풀리지 않아 나머지 대회는 다음 실행으로 미룸"); break; } }
    }
    if (missed.length) log("도감에 넣지 않은 최상위 중계(규칙은 scripts/lib/liveRules.mjs): " + missed.join(" / "));
    log("중계 API: 대회 " + seen.size + "개 중 최근 " + recent.length + "개, 도감에 넣을 회차 " + done.size + "개(중계 " + calls + "개)");
  } catch (e) { problems.push("대회 중계: " + e.message); }
}

// ── 3) 수순 압축(작업자) → 회차 만들기 ──
const all = [...buckets.values()].flatMap((b) => b.games), N = Math.max(1, Math.min(cpus().length, 8)), chunk = Math.ceil(all.length / N) || 1;
await Promise.all(Array.from({ length: N }, (_, i) => all.slice(i * chunk, (i + 1) * chunk)).filter((l) => l.length).map((l) => new Promise((res, rej) => {
  const w = new Worker(new URL("./lib/liveWorker.mjs", import.meta.url), { workerData: l.map((g) => g.moves) });
  w.on("message", (r) => { r.forEach(([code, n], j) => { l[j].code = code; l[j].n = n; delete l[j].moves; }); res(); }); w.on("error", rej);
})));
const names = Object.keys(rj(join(ROOT, "src/data/tournamentSearch.json")).p);
const data = new Map(readdirSync(join(OUT, "t")).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), rj(join(OUT, "t", f))]));
const oldIdx = rj(join(OUT, "tournaments.json")), tops = new Map(), metas = new Map(), changed = new Set();
for (const [id, t] of Object.entries(oldIdx?.byId || {})) { tops.set(id, t.top); if (t.meta) metas.set(id, t.meta); }
for (const [key, b] of buckets) {
  const id = b.meta.id, r = buildLiveEdition(b.games, b.meta, names, b.on); if (!r) continue;
  // 묶음이 시작되기 전에 열린 대회는 앞 라운드가 없다 — 반쪽 순위를 보이지 않게 싣지 않는다
  if (!b.api && ["rr", "swiss"].includes(r.ed.fmt) && Math.min(...r.ed.g.map((g) => g[0])) > 1) { log("건너뜀(앞 라운드가 없음): " + key); continue; }
  if (b.meta.series) {   // 규칙에 없는 대회는 실제로 최상위 선수들이 나온 것만(10번째 선수가 2650 이상, 10명 미만이면 전원)
    const elo = r.ed.pl.map((p) => p[1]).sort((x, y) => y - x); if (r.ed.pl.length < 6 || elo[Math.min(9, elo.length - 1)] < 2650) continue;
    if (!metas.has(id)) metas.set(id, { name: b.meta.series, from: r.ed.y, place: r.ed.site.split(",")[0].trim() });
  }
  const cur = data.get(id) || { id, eds: [] }, at = cur.eds.findIndex((e) => e.k === r.ed.k);
  if (at >= 0) { if (cur.eds[at].g.length > r.ed.g.length) { log("건너뜀(대국 수가 줄어듦): " + key + " " + cur.eds[at].g.length + " → " + r.ed.g.length); continue; } if (JSON.stringify(cur.eds[at]) === JSON.stringify(r.ed)) continue; cur.eds[at] = r.ed; }
  else cur.eds.push(r.ed);
  cur.eds.sort((a, c) => a.y - c.y || (a.d0 < c.d0 ? -1 : 1)); data.set(id, cur); changed.add(id);
  const rate = (g) => Math.max(g.we || 0, g.be || 0);
  tops.set(id, [...(tops.get(id) || []).filter((g) => !g.id.startsWith("lv_" + id + "_" + r.ed.k + "_")), ...r.top].sort((p, q) => rate(q) - rate(p)).slice(0, 8));
  log((at >= 0 ? "갱신 " : "추가 ") + key + ": " + r.ed.pl.length + "명 " + r.ed.g.length + "판 " + r.ed.fmt + (b.on ? " (진행 중)" : "") + ", 우승 " + (winnerOf(r.ed)?.names.join("/") || "미정"));
}

// ── 4) 색인·검색 색인 ──
const byId = {}, st = [...data.keys()].sort(), sp = {}, fromBundle = new Set(TOURNAMENTS.map((t) => t.id));
for (const id of st) {
  const d = data.get(id), ys = [...new Set(d.eds.map((e) => e.y))];
  const editions = ys.map((y) => { const es = d.eds.filter((e) => e.y === y), s = new Map(); es.forEach((e) => e.pl.forEach((p) => s.set(p[0], Math.max(s.get(p[0]) || 0, p[3])))); const nm = [...s.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]); return [y, es.reduce((a, e) => a + e.g.length, 0), nm.length, nm.slice(0, 16)]; });
  const results = d.eds.map((e) => ({ e, w: winnerOf(e) })).filter((x) => x.w && x.w.names.length <= 4).map(({ e, w }) => ({ y: e.y, n: e.pl.length, games: e.g.length, cov: e.cov, winners: w.names, score: w.score, k: e.k, sure: true }));
  byId[id] = { h: createHash("sha1").update(JSON.stringify(d)).digest("hex").slice(0, 10), editions, top: tops.get(id) || [], results };
  if (!fromBundle.has(id)) byId[id].meta = metas.get(id);
  d.eds.forEach((e) => { const k = st.indexOf(id); e.pl.forEach((p) => { if (!p[2] && p[1] < 2300) return; (sp[p[0]] = sp[p[0]] || []); if (!sp[p[0]].some((x) => x[0] === k && x[1] === e.y)) sp[p[0]].push([k, e.y]); }); });
}
const sameIdx = oldIdx && JSON.stringify(oldIdx.byId) === JSON.stringify(byId);
// 하루이틀 못 받는 것은 다음 실행이 채우므로, 사흘 넘게 이어질 때만 실패로 알린다
const today = new Date().toISOString().slice(0, 10), failSince = problems.length ? oldIdx?.failSince || today : undefined;
const index = { v: 1, dump, failSince, source: "https://lichess.org/broadcast", updated: sameIdx ? oldIdx.updated : new Date().toISOString().slice(0, 10), byId };

// ── 5) 검사를 통과한 것만 쓴다 ──
const bad = []; if (!validFide(fide)) bad.push("fide.json"); if (!validIndex(index)) bad.push("tournaments.json");
for (const [id, d] of data) if (!validTournament(d, id)) bad.push("t/" + id + ".json");
const bytes = [...data.values()].reduce((a, d) => a + JSON.stringify(d).length, 0); if (bytes > 40e6) bad.push("용량 " + (bytes / 1e6).toFixed(1) + "MB > 40MB");
if (bad.length) { console.error("✖ 검사 실패, 아무것도 쓰지 않음: " + bad.join(", ")); process.exit(1); }
writeFileSync(join(OUT, "fide.json"), JSON.stringify(fide) + "\n");
writeFileSync(join(OUT, "tournaments.json"), JSON.stringify(index) + "\n");
writeFileSync(join(OUT, "search.json"), JSON.stringify({ t: st, p: sp }) + "\n");
for (const id of changed) writeFileSync(join(OUT, "t", id + ".json"), JSON.stringify(data.get(id)) + "\n");
writeFileSync(join(OUT, "vercel.json"), JSON.stringify({ git: { deploymentEnabled: false } }) + "\n");   // 이 브랜치는 배포하지 않는다
writeFileSync(join(OUT, "README.md"), "# live-data\n\n마스터 도감의 FIDE 랭킹과 국제대회 자료. main의 `.github/workflows/live-data.yml`이 매일 만든다. 직접 고치지 않는다.\n\n출처: FIDE(ratings.fide.com), Lichess 중계(lichess.org/broadcast)\n");
log("결과: 대회 " + data.size + "개, 회차 " + [...data.values()].reduce((a, d) => a + d.eds.length, 0) + "개, " + (bytes / 1e6).toFixed(1) + "MB, 바뀐 대회 " + changed.size + "개, FIDE " + fide.month);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, notes.concat(problems.map((p) => "**실패** " + p)).map((x) => "- " + x).join("\n") + "\n");
if (problems.length) { problems.forEach((p) => console.error("::warning::" + p)); if (Date.now() - new Date(failSince) > 3 * 864e5) process.exit(3); }   // 3 = 일부 실패가 사흘 넘게 이어짐(받은 만큼은 저장함)
