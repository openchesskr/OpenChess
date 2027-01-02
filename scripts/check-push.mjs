#!/usr/bin/env node
/** (v0.9.0) 앱 푸시 알림 안전장치
 *  ① 서버(api/_lib/push.js): 로그인한 사람이 만든 알림만 꺼내고, 요청 본문은 쓰지 않으며, 채팅 내용을 싣지 않는다. 설정이 없거나 Google 인증이 실패하면 알림을 꺼내지 않는다(사라지지 않게).
 *     보내기 횟수를 제한하고, 지워진 기기만 목록에서 뺀다.
 *  ② 앱(src/lib/pushNotify.js): 웹과 Firebase 설정 없이 만든 앱에서는 아무것도 하지 않는다(부르면 앱이 종료된다). 로그인과 로그아웃이 겹치면 마지막 상태로 끝난다.
 *  ③ 클라이언트가 상대에게 알릴 일을 저장하면 서버를 깨운다(연달아면 한 번).
 *  ④ 종류·채널·번역·DB의 이름이 서로 맞는다.
 *  실행: node scripts/check-push.mjs */
import { generateKeyPairSync, createVerify } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
const root = fileURLToPath(new URL("..", import.meta.url)), rd = (p) => readFileSync(root + p, "utf8");
const fails = [], ok = (c, m) => { if (!c) fails.push(m); }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b));
console.warn = () => { };

// ① 서버
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const P = await import("../api/_lib/push.js"), env = { url: "https://db", anon: "anon", service: "svc" };
const row = (o) => ({ kind: "chat", to: "B", ref: 5, sender: "alice", token: "tokB", locale: "ja", ...o });
let log = [], rows = [], net = {};
const J = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
globalThis.fetch = async (url, o = {}) => {
  log.push([url, o]);
  if (url.endsWith("/auth/v1/user")) return o.headers.Authorization === "Bearer good" ? J(200, { id: "A" }) : J(401, {});
  if (url.includes("oauth2.googleapis.com")) return net.authFail ? J(400, {}) : J(200, { access_token: "goog", expires_in: 3600 });
  if (url.endsWith("/rpc/rate_limit_hit")) return J(200, !!net.limit && JSON.parse(o.body).p_key.startsWith(net.limit));
  if (url.endsWith("/rpc/push_claim")) return J(200, rows);
  if (url.includes("fcm.googleapis.com")) return JSON.parse(o.body).message.token === "gone" ? J(404, { error: { details: [{ errorCode: "UNREGISTERED" }] } }) : JSON.parse(o.body).message.token === "bad" ? J(400, { error: "INVALID_ARGUMENT" }) : J(200, {});
  return J(200, {});
};
const flush = async (token = "good", body = {}) => {
  log = []; const r = { code: 0, body: null, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; } };
  try { await P.handlePushFlush({ headers: { authorization: "Bearer " + token }, body }, r, env); } catch (e) { r.err = String(e); }
  return r;
};
const hit = (s) => log.filter(([u]) => u.includes(s));
delete process.env.FIREBASE_SERVICE_ACCOUNT; let r = await flush(); eq([r.body, log.length], [{ ok: true, configured: false }, 0], "설정이 없으면 아무 요청도 하지 않음");
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: "proj", client_email: "svc@proj", private_key: privateKey });
net = { authFail: true }; r = await flush(); eq([!!r.err, hit("push_claim").length], [true, 0], "Google 인증이 실패하면 알림을 꺼내지 않음"); net = {};
r = await flush("bad"); eq([r.code, hit("push_claim").length], [401, 0], "로그인 안 된 요청");
rows = [row(), row({ kind: "invite", to: "C", token: "gone" }), row({ kind: "friend_request", to: "D", token: "bad" })];
r = await flush("good", { p_from: "X", rows: [{ kind: "chat", to: "Z", token: "evil" }] });
eq(JSON.parse(hit("push_claim")[0][1].body), { p_from: "A" }, "요청한 본인 것만 꺼냄"); eq(r.body, { ok: true, configured: true, sent: 1 }, "보낸 개수");
eq(hit("push_devices").map(([u, o]) => [u.split("?")[1], o.method]), [["token=eq.gone", "DELETE"]], "지워진 기기만 목록에서 뺌(다른 오류로는 빼지 않음)");
const jwt = new URLSearchParams(hit("oauth2")[0][1].body).get("assertion").split(".");
ok(createVerify("RSA-SHA256").update(jwt[0] + "." + jwt[1]).verify(publicKey, Buffer.from(jwt[2], "base64url")), "Google 인증 서명");
net = { limit: "push:friend_request:A:" }; r = await flush(); eq([r.body.sent, hit("fcm").length], [1, 2], "같은 상대에게 되풀이한 친구 요청은 보내지 않음");
net = { limit: "push:A" }; r = await flush(); eq([r.code, hit("push_claim").length], [429, 0], "호출 제한"); net = {};
const KINDS = Object.keys(P.PUSH_TEXT.ko), msgs = KINDS.map((kind) => P.buildMessage(row({ kind, body: "비밀" })));
ok(!JSON.stringify(msgs).includes("비밀"), "채팅 내용이 알림에 실림");
for (const m of msgs) ok(Object.entries(m.data).every(([k, v]) => typeof v === "string" && !/^(from|to|message_type|collapse_key|google\.|gcm\.)/.test(k)), "FCM data는 문자열이고 예약어가 아니어야 함: " + JSON.stringify(m.data));

// ④ 이름 맞춤
const i18n = rd("src/lib/i18n.js"), sql = rd("supabase-setup.sql"), client = rd("src/lib/pushNotify.js");
eq(Object.keys(P.PUSH_TEXT).sort(), [...i18n.matchAll(/\{ code: "(\w+)"/g)].map((m) => m[1]).sort(), "알림 문구 언어");
for (const [l, v] of Object.entries(P.PUSH_TEXT)) eq(Object.keys(v), KINDS, "알림 문구 종류 " + l);
eq([.../check \(kind in \(('chat'[^)]*)\)/.exec(sql)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]).sort(), [...KINDS].sort(), "DB의 알림 종류");
for (const m of msgs) ok(client.includes('["' + m.android.notification.channel_id + '", '), "앱이 만들지 않는 알림 채널: " + m.android.notification.channel_id);
ok(/revoke all on function public\.push_claim\(uuid\) from public, anon, authenticated/.test(sql), "push_claim이 브라우저에 열림");
const mf = rd("android/app/src/main/AndroidManifest.xml"); ok(/firebase_messaging_auto_init_enabled" android:value="false"/.test(mf), "허용하기 전에 Firebase가 폰 주소를 만듦");
ok(/env\.VITE_PUSH = existsSync\([^)]*google-services\.json"\) \? "android" : ""/.test(rd("scripts/build-app.mjs")), "Firebase 설정이 없을 때 푸시를 끄지 않음(앱이 종료된다)");
ok(/google-services\.json/.test(rd(".gitignore")) && /firebase-adminsdk/.test(rd(".gitignore")), "Firebase 파일이 .gitignore에 없음");

// ② 앱
const load = async (push, tag) => {
  const out = await build({ stdin: { contents: 'export * from "./src/lib/pushNotify.js"; export { sbInsert, sbRpc, setSbToken } from "./src/lib/supabaseClient.js";', resolveDir: root }, bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
    define: { "import.meta.env": JSON.stringify({ VITE_PUSH: push, VITE_SUPABASE_URL: "https://db", VITE_SUPABASE_ANON_KEY: "anon", VITE_API_BASE: "https://api" }) }, banner: { js: "import{createRequire}from'node:module';const require=createRequire(" + JSON.stringify(root + "x.js") + ");/*" + tag + "*/" } });
  return import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
};
const ls = new Map([["occ_lang", "ko"]]), calls = [], hs = {}; let grant = "prompt", answer = "granted";
const localStorage = { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v), get length() { return ls.size; }, key: (i) => [...ls.keys()][i] };
globalThis.window = { localStorage, location: { href: "https://localhost/", origin: "https://localhost", pathname: "/", hostname: "localhost" }, dispatchEvent: () => { }, addEventListener: () => { } };
const rec = (n, f) => async (a) => { calls.push(n); return f ? f(a) : {}; };
const plugin = { checkPermissions: async () => ({ receive: grant }), requestPermissions: rec("ask", () => { grant = answer; return { receive: grant }; }), addListener: async (n, h) => { hs[n] = h; return { remove() { } }; }, createChannel: rec("channel"), register: rec("register"), unregister: rec("unregister"), removeAllDeliveredNotifications: rec("clear") };
const cap = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: { PushNotifications: plugin } };
const web = await load("android", "web"); await web.syncPush("A"); eq([web.pushAvailable(), calls], [false, []], "웹에서는 아무 일도 하지 않음");
window.Capacitor = cap; const off = await load("", "off"); await off.syncPush("A"); await off.askPushOnce(); eq([off.pushAvailable(), calls], [false, []], "Firebase 설정 없이 만든 앱에서는 아무것도 부르지 않음");
const A = await load("android", "on"); eq(A.pushAvailable(), true, "설정이 있는 앱");
await A.syncPush("A"); eq(calls, [], "허용 전에는 등록도 권한 요청도 하지 않음");
answer = "denied"; await A.askPushOnce(); await A.askPushOnce(); eq(calls, ["ask"], "권한은 한 번만 물음"); await A.syncPush("A"); eq(calls, ["ask"], "거절하면 등록하지 않음");
grant = "granted"; calls.length = 0; await A.syncPush("A"); eq(calls, ["channel", "channel", "channel", "channel", "register"], "허용하면 채널을 만든 뒤 등록");
A.setSbToken("good"); A.savePushPref({ invite: false }); log = []; await hs.registration({ value: "T".repeat(30) });
eq(JSON.parse(hit("push_register")[0][1].body), { p_token: "T".repeat(30), p_platform: "android", p_locale: "ko", p_chat: true, p_friend: true, p_invite: false }, "등록 내용");
calls.length = 0; await Promise.all([A.syncPush(null), A.syncPush("B"), A.syncPush(null)]); eq([calls.filter((c) => c === "register").length, calls.at(-1), A.loadPushPref().live], [0, "clear", false], "로그인과 로그아웃이 겹쳐도 마지막 상태(로그아웃)로 끝남");
log = []; await hs.registration({ value: "T".repeat(30) }); eq(hit("push_register").length, 0, "로그아웃한 뒤 늦게 온 주소는 등록하지 않음");
// (BUG-314) 연결 없이 로그아웃해도 서버 목록에서 끝내 빠진다
const T1 = "T".repeat(30), T2 = "U".repeat(30), gone = () => hit("push_unregister").map(([, o]) => JSON.parse(o.body).p_token), realFetch = globalThis.fetch;
await A.syncPush("A"); await hs.registration({ value: T1 }); globalThis.fetch = async () => { throw new Error("offline"); };
await A.syncPush(null); eq([A.loadPushPref().live, A.loadPushPref().token], [false, T1], "연결 없이 로그아웃하면 지울 주소를 기억함");
globalThis.fetch = realFetch; log = []; await A.syncPush(null); eq([gone(), A.loadPushPref().token], [[T1], ""], "연결되면 서버 목록에서 뺌");
log = []; await A.syncPush(null); eq(gone(), [], "뺀 뒤에는 다시 부르지 않음");
await A.syncPush("A"); await hs.registration({ value: T1 }); log = []; await hs.registration({ value: T2 }); eq([gone(), A.loadPushPref().token], [[T1], T2], "주소가 바뀌면 옛 주소를 뺌");
log = []; { const reg = hs.registration({ value: T2 }), out = A.syncPush(null); await Promise.all([reg, out]); } eq([log.at(-1)[0].endsWith("/push_unregister"), A.loadPushPref().token], [true, ""], "등록과 로그아웃이 겹치면 삭제가 마지막");
calls.length = 0; await A.syncPush(null); eq(calls, [], "이미 지운 폰은 다시 지우지 않음");
const taps = []; A.listenPushTap((x) => taps.push(x)); const tap = (d, actionId = "tap") => hs.pushNotificationActionPerformed({ actionId, notification: { data: d } });
for (const m of msgs) tap(m.data); tap({ kind: "evil", uid: "B" }); tap({ kind: "chat" }); tap(msgs[0].data, "dismiss"); eq([taps.map((x) => x.kind), taps[0]], [KINDS, { kind: "chat", uid: "B", sender: "alice", ref: 5 }], "서버가 보낸 내용을 앱이 그대로 읽음");

// ③ 서버 깨우기
log = []; await A.sbInsert("chat_messages", {}); await A.sbInsert("chat_messages", {}); await A.sbRpc("friend_request", {}); await A.sbInsert("notifications", {}); await A.sbRpc("chat_rooms", {}); await new Promise((f) => setTimeout(f, 500));
eq(hit("/api/pvp-finish").map(([u, o]) => [u, o.body, o.keepalive]), [["https://api/api/pvp-finish", '{"action":"push_flush"}', true]], "연달아 저장하면 한 번만 깨움");
log = []; await A.sbInsert("notifications", {}); await A.sbRpc("chat_rooms", {}); await new Promise((f) => setTimeout(f, 400)); eq(hit("/api/").length, 0, "상대에게 알릴 일이 아니면 깨우지 않음");
ok(/body\.action === "push_flush"/.test(rd("api/pvp-finish.js")), "서버에 push_flush 경로가 없음");

if (fails.length) { console.error("✖ check-push 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-push: 본인이 만든 알림만 보내고, 채팅 내용은 싣지 않으며, 설정 없는 앱·웹에서는 꺼져 있고, 로그아웃하면 지워진다");
process.exit(0);
