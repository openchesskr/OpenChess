/** (v0.8.8) 탭끼리 로그인·계정 데이터 맞추기 검사 — prebuild. 실행: npm run check:session-sync
 *  ① lib/sessionSync.js 동작: 서버 오류로는 로그인을 지우지 않음(BUG-275), 무효 토큰만 지움, 동시 갱신·응답 전 로그아웃(BUG-278), 다른 계정 토큰은 쓰지 않음
 *  ② lib/tabSync.js 동작: 같은 값은 저장하지 않음(키 순서 무관), 받은 값은 되돌려 보내지 않음
 *  ③ 연결: 계정에 저장하는 진행 필드는 모두 applyAccountProgress(로그인·탭 동기화)가 채우고, 로그아웃이 지운다(BUG-276). 계정 조회 실패를 빈 진행으로 넘기지 않는다.
 *  ④ 9자리 유저 코드(MID)는 IBM Plex Sans KR(SITE_FONT)로 표시, 개발자 기록은 /developer-log에만
 */
import { readFileSync, readdirSync } from "node:fs";
const rd = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };

const store = new Map(), posted = [];
const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.window = { localStorage };
globalThis.BroadcastChannel = class { postMessage(m) { posted.push(m); } addEventListener() { } removeEventListener() { } };
let chain = Promise.resolve();
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks: { request: (_n, fn) => { const p = chain.then(fn); chain = p.catch(() => { }); return p; } } } });
const S = await import("../src/lib/sessionSync.js"), B = await import("../src/lib/tabSync.js");
const good = (tok, uid = "u1") => ({ ok: true, status: 200, data: { access_token: "a-" + tok, refresh_token: tok, user: { id: uid } } });
const throws = async (f) => { try { await f(); return false; } catch { return true; } };

// ①
for (const st of [500, 502, 503, 429, 408]) {
  S.saveSession("r1", "u1");
  ok(await throws(() => S.refreshStoredSession(async () => ({ ok: false, status: st, data: {} }))), "서버 응답 " + st + ": 예외를 던지지 않음");
  ok(S.loadRefresh() === "r1", "서버 응답 " + st + "에 저장된 로그인을 지움(BUG-275)");
}
S.saveSession("r1", "u1");
ok(await throws(() => S.refreshStoredSession(async () => { throw new Error("offline"); })) && S.loadRefresh() === "r1", "네트워크 끊김에 저장된 로그인을 지움");
ok(await S.refreshStoredSession(async () => ({ ok: false, status: 400, data: { msg: "Invalid Refresh Token" } })) === null && !S.loadRefresh() && !S.loadSessUid(), "무효 토큰을 지우지 않음");
S.saveSession("r1", "u1");
await S.refreshStoredSession(async () => ({ ok: false, status: 400, data: {} }), { clearOnReject: false }); ok(S.loadRefresh() === "r1", "백그라운드 갱신이 로그인을 지움");
ok(await throws(() => S.refreshStoredSession(async () => ({ ok: false, status: 401, data: { message: "Invalid API key" } }))) && S.loadRefresh() === "r1", "API 키 설정 오류에 로그인을 지움");
S.saveSession("r1", "u1");
ok(await S.refreshStoredSession(async () => { S.saveSession(null); return good("r2"); }) === null && !S.loadRefresh(), "응답을 기다리는 사이 로그아웃했는데 세션이 되살아남(BUG-278)");
S.saveSession("r1", "u1");
{ // 두 탭이 동시에: 한 토큰은 한 번만 쓰인다
  const used = []; let n = 1; const post = async (tk) => { used.push(tk); await new Promise((r) => setTimeout(r, 5)); return good("r" + ++n); };
  const r = await Promise.all([S.refreshStoredSession(post), S.refreshStoredSession(post)]);
  ok(r.every(Boolean) && used.join() === "r1,r2" && S.loadRefresh() === "r3", "두 탭이 같은 refresh token을 동시에 씀(BUG-278): " + used);
}
S.saveSession("rB", "u2"); { let called = false; await S.refreshStoredSession(async () => { called = true; return good("x"); }, { expectUid: "u1" }); ok(!called && S.loadRefresh() === "rB", "다른 계정의 토큰으로 갱신함"); }
for (const [a, want] of [[{ token: null, myUid: "a" }, "logout"], [{ token: null, myUid: null }, "none"], [{ token: "t", storedUid: "a", myUid: null }, "adopt"], [{ token: "t", storedUid: "b", myUid: "a" }, "adopt"], [{ token: "t", storedUid: "a", myUid: "a" }, "none"], [{ token: "t", storedUid: null, myUid: "a" }, "none"],
  [{ token: "t", storedUid: "a", myUid: "a", offline: true }, "adopt"], [{ token: null, myUid: "a", offline: true }, "logout"]])
  ok(S.decideSession(a) === want, "decideSession " + JSON.stringify(a) + " ≠ " + want);

// (v0.9.7, BUG-361) 연결 없이 켜기: 로그인이 남아 있는 계정의 기록만 연다
{ const raw = JSON.stringify({ acct: "alice", solved: ["a"] });
  ok(S.offlineAccount({ token: "t", uid: "u1", raw }).username === "alice", "연결 없이 켰을 때 마지막 계정을 열지 않음");
  for (const a of [{ token: null, uid: "u1", raw }, { token: "t", uid: null, raw }, { token: "t", uid: "u1", raw: null }, { token: "t", uid: "u1", raw: "{}" }, { token: "t", uid: "u1", raw: "깨짐" }]) ok(S.offlineAccount(a) === null, "열면 안 되는 기록을 엶: " + JSON.stringify(a));
  const slow = new Promise((r) => setTimeout(r, 30, "늦음")), w = await S.settleWithin(slow, 5); ok(w.late && await slow === "늦음", "답이 없는 복원을 기다리다 멈춤");
  ok((await S.settleWithin(Promise.resolve(3), 50)).value === 3 && (await S.settleWithin(Promise.reject(new Error("x")), 50)).error.message === "x", "settleWithin 결과"); }

// ②
B.rememberSynced("progress", "u1", { a: 1, b: { y: 2, x: [1, { q: 1, p: 2 }] } });
ok(!B.shareIfChanged("progress", "u1", { b: { x: [1, { p: 2, q: 1 }], y: 2 }, a: 1, c: undefined }), "키 순서만 다른 값을 다시 저장함");
ok(B.shareIfChanged("progress", "u1", { a: 2 }) && posted.length === 1 && posted[0].uid === "u1", "바뀐 값을 다른 탭에 보내지 않음");
ok(!B.shareIfChanged("progress", "u1", { a: 2 }) && B.shareIfChanged("progress", "u2", { a: 2 }), "계정이 다른 값을 같다고 봄");

// ③
const app = rd("src/App.jsx"), shell = rd("src/app/shell.jsx");
const block = (head, from = app) => { const i = from.indexOf(head); return i < 0 ? "" : from.slice(i, from.indexOf("\n  }, [", i)); };
const apply = block("const applyAccountProgress = useCallback("), reset = block("const resetAccountState = useCallback("), onAuth = block("const onAuth = useCallback(");
const at = app.indexOf("progressSave(uid, {"); let d = 0, e = at; for (let k = app.indexOf("{", at); k < app.length; k++) { if (app[k] === "{") d++; else if (app[k] === "}" && --d === 0) { e = k; break; } }
const obj = app.slice(app.indexOf("{", at) + 1, e); const fields = []; { let depth = 0, cur = ""; for (const c of obj + ",") { if ("([{".includes(c)) depth++; if (")]}".includes(c)) depth--; if (c === "," && !depth) { const m = cur.trim().match(/^(\w+)/); if (m) fields.push(m[1]); cur = ""; } else cur += c; } }
ok(fields.length >= 20, "progressSave 필드를 읽지 못함(" + fields.length + "개)");
for (const f of fields) ok(new RegExp("\\bpr\\." + f + "\\b").test(apply) || (f === "moveFxMode" && /moveFxModeFromSaved\(pr\)/.test(apply)), "applyAccountProgress가 저장 필드 " + f + "를 채우지 않음 — 로그인하면 이 계정의 값이 지워질 수 있음(BUG-276)");
const setters = new Set([...apply.matchAll(/\b(set[A-Z]\w*)\(/g)].map((m) => m[1]));
for (const s of setters) ok(new RegExp("\\b" + s + "\\(").test(reset), "로그아웃(resetAccountState)이 " + s + "를 되돌리지 않음 — 이전 계정 값이 남음(BUG-276)");
ok(/applyAccountProgress\(pr\)/.test(onAuth), "onAuth가 applyAccountProgress를 쓰지 않음");
ok(/watchSession\(checkSession\)/.test(app) && /act === "logout"\) \{ dropLocalToken\(\); resetAccountState\(\)/.test(app), "다른 탭 로그아웃을 따르지 않음");
ok(/onTabMessage\(/.test(app) && /shareIfChanged\("progress", uid, progress\)/.test(shell), "탭끼리 진행을 맞추지 않음(BUG-277)");
const la = shell.slice(shell.indexOf("async function loadAccount("), shell.indexOf("\n}", shell.indexOf("async function loadAccount(")));
ok(/throw e/.test(la) && !/catch \{ \}/.test(la), "loadAccount가 조회 실패를 빈 진행으로 넘김(BUG-276)");
ok(!/occ_sess["']/.test(app + shell), "세션 저장소는 lib/sessionSync.js를 거칠 것");

// ④
for (const f of ["src/app", "src/components"].flatMap((dir) => readdirSync(new URL("../" + dir, import.meta.url)).filter((x) => x.endsWith(".jsx")).map((x) => dir + "/" + x)))
  rd(f).split("\n").forEach((l, i) => { if (/#\{(\w+\.)?(mid|myMid)\}|\{mid == null/.test(l) && !/fontFamily: SITE_FONT/.test(l)) fails.push(f + ":" + (i + 1) + " 유저 코드(MID)에 SITE_FONT 없음"); });
ok(/href="\/developer-log"/.test(rd("src/app/settings.jsx")) && !/CHANGELOG/.test(rd("src/app/settings.jsx")) && /path === "\/developer-log"/.test(rd("src/main.jsx")), "개발자 기록 페이지(/developer-log) 연결 없음");

if (fails.length) { console.error("✘ check-session-sync:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-session-sync: 세션 갱신·탭 로그인 동기화, 진행 저장 필드 " + fields.length + "개 복원·초기화, 탭 간 진행 공유, MID 글꼴, 개발자 기록 페이지");
