/** (v0.9.4, BUG-356) 계정 저장(lib/accountSync.js) 검사 — prebuild. 실행: npm run check:account-sync
 *  ① 합치기 규칙: 한쪽만 바꾼 값은 바뀐 쪽, 목록은 더한 것과 지운 것을 모두 반영, 수순이 든 항목은 섞지 않음, 연속 기록은 더 최근 것
 *  ② 저장: 끊긴 동안의 변경은 남아 있다가 다시 연결되거나 앱을 다시 켜면 저장, 만료된 토큰은 갱신 후 저장, 보내는 사이의 변경도 저장
 *  ②-1 (v0.9.7, BUG-361) 연결 없이 켠 계정: 기기 기록에서 이어 가고, 그동안의 변경만 연결된 뒤 합친다
 *  ③ 다른 기기가 저장한 기록을 덮지 않음(두 기기 무작위 시험) · ④ 연결: App과 shell이 이 모듈만 거쳐 저장 */
import { readFileSync } from "node:fs";
import { createAccountSync, applyDiff, diffAccount, FRESH_MS, PULL_MS, OUTBOX_KEY } from "../src/lib/accountSync.js";
import { stable } from "../src/lib/tabSync.js";
const fails = [], ok = (c, m) => { if (!c) fails.push(m); }, eq = (a, b, m) => ok(stable(a) === stable(b), m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b));
const m3 = (b, mine, srv) => applyDiff(srv, JSON.parse(JSON.stringify(diffAccount(b, mine))));   // 저장소를 거친 것처럼

// ①
eq(m3({ solved: ["a", "b"], x: 1, y: 1 }, { solved: ["a", "c"], x: 2, y: 1 }, { solved: ["a", "b", "d"], x: 1, y: 5 }), { solved: ["a", "d", "c"], x: 2, y: 5 }, "목록에서 지운 것, 더한 것, 상대가 더한 것");
eq(m3({ r: ["b", "a"] }, { r: ["c", "b", "a"] }, { r: ["d", "b", "a"] }).r[0], "c", "앞에 넣는 목록의 순서");
eq(m3({ legacies: { k: { id: 1, sans: ["e4", "e5"] } } }, { legacies: { k: { id: 1, sans: ["e4", "c5"] }, n: { id: 2 } } }, { legacies: { k: { id: 1, sans: ["d4", "d5"] } } }), { legacies: { k: { id: 1, sans: ["e4", "c5"] }, n: { id: 2 } } }, "게시물의 수순은 섞지 않음");
eq(m3({ savedLegacies: [{ id: 1, sans: ["e4"] }] }, { savedLegacies: [] }, { savedLegacies: [{ id: 1, sans: ["e4"] }, { id: 2 }] }), { savedLegacies: [{ id: 2 }] }, "지운 저장 게시물");
eq(m3({ attendStreak: { count: 3, best: 3, lastDate: "2026-12-26" } }, { attendStreak: { count: 4, best: 4, lastDate: "2026-12-27" } }, { attendStreak: { count: 5, best: 5, lastDate: "2026-12-28" } }).attendStreak.count, 5, "연속 출석은 더 최근 기록");
eq(m3({ lineSolves: { p: ["1"] } }, { lineSolves: { p: ["1", "2"] } }, { lineSolves: { p: ["1", "3"], q: ["1"] } }), { lineSolves: { p: ["1", "3", "2"], q: ["1"] } }, "라인 풀이 기록");
{ const q = (n, claimed, date = "2026-12-28", quests = [{ type: "win3" }]) => ({ dailyQuest: { date, quests, puzzleCount: n, claimed } });
  eq(m3(q(1, {}), q(2, { 0: true }), q(3, { puzzle: true })).dailyQuest, { date: "2026-12-28", quests: [{ type: "win3" }], puzzleCount: 3, claimed: { 0: true, puzzle: true } }, "일일 퀘스트 같은 날");
  eq(m3(q(1, {}, "2026-12-26"), q(2, {}, "2026-12-27"), q(0, {}, "2026-12-28")).dailyQuest.date, "2026-12-28", "일일 퀘스트 다른 날"); }

// ②③ 가짜 서버와 기기
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
function world(progress) {
  const w = { row: clone(progress), t: 0, reads: 0, writes: 0 };
  w.device = (disk = new Map()) => {
    const d = { disk, down: false, expired: false, timers: new Set(), ui: null };
    const net = async () => { await null; if (d.down) throw new Error("offline"); if (d.expired) throw Object.assign(new Error("401"), { status: 401 }); if (d.reject) throw Object.assign(new Error("400"), { status: 400 }); };
    const mk = () => { d.sync = createAccountSync({
      read: async () => { await net(); w.reads++; return clone(w.row); }, write: async (_k, _u, v) => { await net(); if (d.during) { const f = d.during; d.during = null; f(); } w.row = clone(v); w.writes++; },
      canSend: () => true, refresh: async () => { d.expired = false; return true; }, now: () => w.t,
      storage: () => ({ getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v), removeItem: (k) => disk.delete(k) }),
      later: (f) => { d.timers.add(f); return () => d.timers.delete(f); } }); d.sync.onMerged((x) => { d.ui = clone(x.value); }); };
    d.boot = () => { mk(); d.timers.clear(); d.ui = clone(d.sync.loaded("progress", "u", clone(w.row))); };
    // 연결 없이 켬: 화면은 기기에 남은 기록(stale이면 마지막 변경이 빠진 채 저장된 것)으로 시작하고, 그 값을 그대로 한 번 저장한다(App의 첫 저장)
    d.bootOffline = (cached = d.ui) => { mk(); d.timers.clear(); d.ui = d.sync.offline("u", { progress: clone(cached) }).progress; d.sync.save("progress", "u", clone(d.ui)); };
    d.adopt = async () => { d.ui = clone(d.sync.loaded("progress", "u", clone(w.row))); await d.sync.online(); return d.sync.save("progress", "u", clone(d.ui)); };
    d.set = (patch) => { d.ui = { ...d.ui, ...patch }; return d.sync.save("progress", "u", clone(d.ui)); };
    d.tick = async () => { const l = [...d.timers]; d.timers.clear(); for (const f of l) f(); await new Promise((r) => setImmediate(r)); };
    d.boot(); return d;
  };
  return w;
}
{ const w = world({ solved: ["a"] }), d = w.device(); await d.set({ solved: ["a", "b"] }); eq([w.row.solved, w.reads, w.writes, d.disk.size], [["a", "b"], 0, 1, 0], "평소 저장은 요청 한 번, 남기는 것 없음"); }
{ const w = world({ solved: ["a"] }), d = w.device(); d.down = true; await d.set({ solved: ["a", "b"] }); ok(d.disk.has(OUTBOX_KEY + "progress:u"), "끊긴 동안의 변경을 기기에 남기지 않음");
  d.down = false; await d.sync.resume(); eq([w.row.solved, d.disk.size], [["a", "b"], 0], "다시 연결되면 저장"); }
{ const w = world({ solved: ["a"] }), d = w.device(); d.down = true; await d.set({ solved: ["a", "b"] }); w.row.solved = ["a", "z"]; d.down = false; d.boot(); eq(d.ui.solved, ["a", "z", "b"], "다시 켜면 합친 값으로 시작(BUG-356)"); await d.tick(); eq([w.row.solved, d.disk.size], [["a", "z", "b"], 0], "다시 켠 뒤 저장"); }
{ const w = world({ n: 1 }), d = w.device(); d.expired = true; await d.set({ n: 2 }); eq(w.row.n, 2, "토큰이 만료돼도 갱신 후 저장"); }
{ const w = world({ n: 1 }), d = w.device(); d.reject = true; await d.set({ n: 2 }); eq([d.disk.size, d.timers.size], [0, 0], "서버가 거절한 값은 되풀이해 보내지 않음"); }
{ const w = world({ n: 1, m: 1 }), d = w.device(); d.during = () => d.set({ m: 9 }); await d.set({ n: 2 }); eq(w.row, { n: 2, m: 9 }, "보내는 사이 바뀐 값도 저장"); }
{ const w = world({ solved: [] }), a = w.device(), b = w.device(); await a.set({ solved: ["phone"] }); a.sync.left(); w.t += PULL_MS + 1; await b.sync.resume(); b.sync.left(); w.t += FRESH_MS + 1; await b.set({ solved: [...b.ui.solved, "pc"] }); await a.sync.resume(); eq([w.row.solved, a.ui.solved], [["phone", "pc"], ["phone", "pc"]], "다른 기기의 기록을 덮지 않고, 돌아오면 받아 옴"); }
// ②-1
{ const w = world({ solved: ["a"], name: "old", m: 1 }), d = w.device(); w.row = { solved: ["a", "pc"], name: "new", m: 1 }; d.bootOffline(); eq([d.ui.solved, d.disk.size, w.writes], [["a"], 0, 0], "연결 없이 켠 것만으로는 바뀐 것이 없음");
  await d.set({ solved: ["a", "train"] }); await d.sync.resume(); eq(w.writes, 0, "서버 값을 확인하기 전에는 보내지 않음"); await d.adopt(); await d.tick();
  eq([w.row, d.ui, d.disk.size], [{ solved: ["a", "pc", "train"], name: "new", m: 1 }, { solved: ["a", "pc", "train"], name: "new", m: 1 }, 0], "연결 없이 푼 것만 더하고 다른 기기의 변경은 지킴(BUG-361)"); }
{ const w = world({ solved: ["a"] }), d = w.device(); d.down = true; await d.set({ solved: ["a", "b"] }); d.bootOffline({ solved: ["a"] }); eq(d.ui.solved, ["a", "b"], "꺼지기 직전의 변경을 얹어 시작"); await d.set({ solved: ["a", "b", "c"] }); d.bootOffline(); d.down = false; await d.adopt(); await d.tick(); eq(w.row.solved, ["a", "b", "c"], "연결 없이 두 번 켜도 남음"); }
{ const w = world({ solved: ["a", "pc"] }), d = w.device(); d.bootOffline({ solved: ["a"] }); d.sync.loaded("progress", "u", clone(w.row)); await d.set({ x: 1 }); ok(!w.writes && !d.disk.size, "서버 값이 온 뒤 화면이 바뀌기 전의 저장이 서버 값을 되돌림"); }
// 무작위: 두 기기가 번갈아 앞에 나오고, 끊기고, 꺼졌다 켜져도 푼 퍼즐은 하나도 사라지지 않는다
let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
for (let round = 0; round < 300; round++) {
  const w = world({ solved: [] }), ds = [w.device(), w.device()], want = new Set(); let id = 0, cur = 0; ds[1].sync.left();
  for (let i = 0; i < 25; i++) {
    const d = ds[cur];
    switch (rnd(6)) {
      case 0: d.sync.left(); cur = 1 - cur; w.t += rnd(3) * PULL_MS; await ds[cur].sync.resume(); break;
      case 1: d.down = !d.down; if (!d.down) { if (d.off) { d.off = false; await d.adopt(); } else await d.sync.resume(); } break;
      case 2: if (!d.down) d.boot(); else { d.bootOffline(); d.off = true; } break;
      default: { const x = "p" + id++; want.add(x); await d.set({ solved: [...d.ui.solved, x] }); }
    }
  }
  for (const d of [...ds, ...ds]) { d.down = false; if (d.off) { d.off = false; await d.adopt(); } d.sync.left(); w.t += FRESH_MS + 1; await d.sync.resume(); await d.tick(); }
  const lost = [...want].filter((x) => !w.row.solved.includes(x) || !ds[0].ui.solved.includes(x)); if (lost.length || new Set(w.row.solved).size !== w.row.solved.length) { fails.push("무작위 시험 " + round + ": 사라지거나 겹친 기록 " + lost.join()); break; }
}

// ④
const rd = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8"), app = rd("src/App.jsx"), shell = rd("src/app/shell.jsx");
ok(/accountSync\.save\("progress", uid, progress\)/.test(shell) && /accountSync\.save\("profile", uid, pub/.test(shell), "progressSave, publishProfile이 accountSync를 거치지 않음");
ok(/accountSync\.loaded\("profile"/.test(shell) && /accountSync\.loaded\("progress"/.test(shell), "loadAccount가 저장하지 못한 변경을 합치지 않음");
ok(!/sbUpsert\(["'](user_progress|profiles)["']/.test(app + shell), "계정 데이터를 accountSync 없이 저장하는 곳이 있음");
ok(/accountSync\.onMerged\(/.test(app) && /accountSync\.resume\(\)/.test(app) && /accountSync\.left\(\)/.test(app) && /accountSync\.offline\(/.test(app) && /if \(!v\) accountSync\.online\(\)/.test(app) && /addEventListener\("online", back\)/.test(app), "App이 화면 복귀, 다시 연결됨, 합쳐진 값을 처리하지 않음");
if (fails.length) { console.error("✘ check-account-sync:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-account-sync: 끊긴 동안의 변경 보관과 재전송, 만료 토큰, 기기 간 합치기(무작위 300회 기록 손실 없음), 화면 연결");
