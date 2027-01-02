#!/usr/bin/env node
/** (v0.9.6) 결제 서버(api/_lib/billing.js)의 바뀌면 안 되는 규칙을 DB 없이 검사한다. 전체 흐름은 npm run test:billing-db가 실제 DB로 확인한다.
 *  ① 열기 전에 실제 키 거부, 시험 모드는 개발자만 ② 결과를 모르는 결제를 실패로 적지 않음 ③ 금액은 서버만 정함 ④ cron 인증 ⑤ 비밀 키와 빌링키를 브라우저에 보내지 않음 */
import { readFileSync } from "node:fs";
import { billingMode, charge, handleBilling, handleBillingCron } from "../api/_lib/billing.js";
import { SUPPORTER_PRICE } from "../src/lib/supporter.js";
const fails = [], ok = (m, c) => { if (!c) fails.push(m); };
const keys = (a, b = a) => ({ TOSS_CLIENT_KEY: a + "_ck_x", TOSS_SECRET_KEY: b + "_sk_x" }), live = billingMode(keys("live"), true), test = billingMode(keys("test"), false);
ok("결제를 열기 전에는 실제 키를 거부해야 함", billingMode(keys("live"), false) === null && live.live && test && !test.live);
ok("시험 키와 실제 키가 섞이거나 없으면 닫혀 있어야 함", !billingMode(keys("test", "live"), true) && !billingMode(keys("live", "test"), true) && !billingMode({}, true));

const env = { url: "http://db", anon: "a", service: "s" }, J = (status, b) => ({ ok: status < 300, status, json: async () => b, text: async () => JSON.stringify(b) });
let tossReply, rpcs, sent;
globalThis.fetch = async (url, opt = {}) => {
  const fn = /\/rpc\/(\w+)$/.exec(url), body = opt.body ? JSON.parse(opt.body) : null;
  if (fn) { rpcs.push([fn[1], body]); return J(200, { billing_begin: { state: "charge", order_id: "o1", customer_key: "c", billing_key: "bk", amount: SUPPORTER_PRICE }, billing_settle: body.p_ok ? "done" : "failed" }[fn[1]] ?? false); }
  if (url.endsWith("/auth/v1/user")) return J(200, { id: "u" });
  if (url.startsWith("https://api.tosspayments.com")) { sent.push([opt.method, url, body]); return opt.method === "GET" ? J(404, { code: "NOT_FOUND_PAYMENT" }) : tossReply(); }
  return J(200, []);   // isEditor 조회: 편집자가 아님
};
const run = async (reply) => { tossReply = reply; rpcs = []; sent = []; const r = await charge(env, live, "u", "start"); return [r, rpcs.some(([f]) => f === "billing_settle")]; };
for (const [name, reply] of [["시간 초과", () => { throw new Error("timeout"); }], ["500", () => J(500, {})], ["409", () => J(409, {})], ["429", () => J(429, {})]]) { const [r, settled] = await run(reply); ok(name + ": 결과를 모르는 결제를 성공이나 실패로 적음", r === "pending" && !settled); }
ok("분명한 거절은 실패로 적어야 함", (await run(() => J(403, { code: "REJECT_CARD_PAYMENT" })))[0] === "failed");
ok("결제 금액은 SUPPORTER_PRICE여야 함", sent[0][2].amount === SUPPORTER_PRICE && rpcs[0][1].p_price === SUPPORTER_PRICE);
const mkRes = () => ({ setHeader() { }, status(c) { this.code = c; return this; }, json(b) { this.body = b; } });
rpcs = []; sent = []; const res = mkRes(); await handleBilling({ headers: { authorization: "Bearer t" }, body: { action: "billing_start" } }, res, env, test);
ok("시험 모드는 이용자에게 닫혀 있어야 함", res.body && res.body.closed === true && !sent.length);
for (const [h, secret] of [["Bearer no", "right"], ["Bearer ", ""], ["Bearer undefined", undefined], ["", "right"]]) { const r = mkRes(); await handleBillingCron({ headers: { authorization: h } }, r, env, live, secret); ok("인증 없는 정기결제 호출이 통과함: " + h, r.code === 401); }

const src = readFileSync(new URL("../api/_lib/billing.js", import.meta.url), "utf8"), page = readFileSync(new URL("../src/SupporterPage.jsx", import.meta.url), "utf8");
ok("요청 본문의 금액을 읽음", !/req\.body[^;]*\bamount\b/.test(src) && !/amount:\s*(?:req|body)\b/.test(src));
ok("브라우저 코드에 결제 키가 들어 있음", !/(?:test|live)_[gs]?c?s?k_/.test(page) && !/SECRET/.test(page));
if (fails.length) { console.error("✖ check-billing 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-billing: 키 모드, 모르는 결과 처리, 금액, 정기결제 인증");
