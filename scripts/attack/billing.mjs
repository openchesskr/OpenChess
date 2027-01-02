#!/usr/bin/env node
/** (v0.9.6) 서포터 정기결제를 처음부터 끝까지 돌려 본다: 실제 서버 처리기(api/_lib/billing.js) + 일회용 PostgreSQL(supabase-setup.sql) + 가짜 토스 서버.
 *  실행: npm run test:billing-db (PostgreSQL이 설치된 곳에서만). 운영 DB와 토스에는 접속하지 않는다. */
import { Sandbox } from "./sandbox.mjs";
import { billingMode, charge, handleBilling, handleBillingCron } from "../../api/_lib/billing.js";
const box = new Sandbox(), fails = []; let n = 0;
const ok = (name, cond, extra = "") => { n++; if (!cond) fails.push(name + (extra !== "" ? " → " + JSON.stringify(extra).slice(0, 300) : "")); };
const id = (k) => `0000000${k}-0000-4000-8000-000000000000`, DEV = id(1), A = id(2), B = id(3), C = id(4), D = id(5), F = id(6);
const q = (v) => (v == null ? "null" : typeof v === "string" ? "'" + v.replace(/'/g, "''") + "'" : String(v));
const sql = (s) => { const r = box.admin(s); if (!r.ok) throw new Error(r.err + "\n" + s); return r.out; };

// 가짜 토스: 카드 키 이름으로 결과를 정한다
const T = { calls: [], orders: new Map(), next: "ok", lookup: true };
const pay = (o, amount, status = "DONE") => ({ orderId: o, status, totalAmount: amount, paymentKey: "pk_" + o, receipt: { url: "https://dashboard.tosspayments.com/receipt/" + o } });
const J = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
globalThis.fetch = async (url, opt = {}) => {
  const body = opt.body ? JSON.parse(opt.body) : {}, auth = (opt.headers || {}).Authorization || "";
  const m = /\/rest\/v1\/rpc\/(\w+)$/.exec(url);
  if (m) {
    if (m[1] === "rate_limit_hit") return J(200, false);
    const r = box.as("service_role", null, `select to_json(public.${m[1]}(${Object.entries(body).map(([k, v]) => k + " => " + q(v)).join(", ")}));`);
    return r.ok ? J(200, r.out.trim() ? JSON.parse(r.out) : null) : J(400, { message: r.err });
  }
  if (url.endsWith("/auth/v1/user")) return auth === "Bearer x" ? J(401, {}) : J(200, { id: auth.slice(7) });
  const p = url.replace("https://api.tosspayments.com/v1", ""); T.calls.push([opt.method, p, body, (opt.headers || {})["Idempotency-Key"]]);
  if (p === "/billing/authorizations/issue") return body.authKey === "bad" ? J(400, { code: "INVALID_AUTH_KEY" }) : J(200, { billingKey: "bk_" + body.authKey, customerKey: body.customerKey, cardCompany: "현대", cardNumber: "433012******1234" });
  if (opt.method === "DELETE") return J(200, {});
  if (p.startsWith("/payments/orders/")) { if (!T.lookup) return J(500, {}); const o = T.orders.get(p.split("/").pop()); return o ? J(200, o) : J(404, { code: "NOT_FOUND_PAYMENT" }); }
  if (p.endsWith("/cancel")) { if (T.next === "cancelfail") return J(500, {}); const o = [...T.orders.values()].find((x) => p.includes(x.paymentKey)); o.status = "CANCELED"; return J(200, o); }
  if (p.startsWith("/billing/")) {
    if (T.next === "reject") return J(403, { code: "REJECT_CARD_PAYMENT" });
    if (T.next === "lost") throw new Error("timeout");                       // 요청이 닿지 않음
    T.orders.set(body.orderId, pay(body.orderId, T.next === "wrongamount" ? 100 : body.amount));
    if (T.next === "timeout") throw new Error("timeout");                    // 결제는 됐는데 응답을 못 받음
    return J(200, T.orders.get(body.orderId));
  }
  throw new Error("모르는 주소 " + url);
};
const env = { url: "http://db", anon: "a", service: "s" };
const live = billingMode({ TOSS_CLIENT_KEY: "live_ck_1", TOSS_SECRET_KEY: "live_sk_1" }, true), test = billingMode({ TOSS_CLIENT_KEY: "test_ck_1", TOSS_SECRET_KEY: "test_sk_1" }, false);
const mkRes = () => ({ code: 0, body: null, setHeader() { }, status(c) { this.code = c; return this; }, json(b) { this.body = b; } });
const call = async (uid, action, extra, mode = live) => { const res = mkRes(); await handleBilling({ headers: { authorization: "Bearer " + uid }, body: { action, ...extra } }, res, env, mode); return { code: res.code, ...res.body }; };
const cron = async (secret = "s3cret", mode = live, header = "Bearer s3cret") => { const res = mkRes(); await handleBillingCron({ headers: { authorization: header } }, res, env, mode, secret); return { code: res.code, ...res.body }; };
const charges = () => T.calls.filter(([m, p]) => m === "POST" && /^\/billing\/bk_/.test(p)).length;
const until = (u) => Number(sql(`select coalesce(round(extract(epoch from (until - now())) / 86400), 0) from public.supporters where uid = '${u}'`) || 0);
const join = async (u, key = "k" + u[7], mode = live) => { const s = await call(u, "billing_start", {}, mode); return call(u, "billing_confirm", { authKey: key, customerKey: s.customerKey, agreed: true }, mode); };
const passMonth = (u) => sql(`update public.supporter_subs set next_charge_at = now() - interval '1 minute', updated_at = now() - interval '30 days' where uid = '${u}'; update public.supporters set until = now() + interval '20 hours' where uid = '${u}'; update public.supporter_payments set settled_at = settled_at - interval '30 days' where uid = '${u}'`);
try {
  box.boot();
  sql(`insert into auth.users(id, email) values ${[DEV, A, B, C, D, F].map((u, i) => `('${u}','u${i}@t.t')`).join(",")};
    insert into public.profiles(id, username, pub) values ('${DEV}','openchesskr','{}'),('${A}','alice','{}'),('${B}','bob','{}'),('${C}','carol','{}'),('${D}','dave','{}'),('${F}','frank','{}') on conflict (id) do update set username = excluded.username;`);

  // 열림과 닫힘
  ok("열기 전에는 실제 키를 거부", billingMode({ TOSS_CLIENT_KEY: "live_ck_1", TOSS_SECRET_KEY: "live_sk_1" }, false) === null);
  ok("시험 키와 실제 키가 섞이면 거부", billingMode({ TOSS_CLIENT_KEY: "test_ck_1", TOSS_SECRET_KEY: "live_sk_1" }, true) === null && billingMode({}, true) === null);
  ok("시험 모드는 이용자에게 닫힘", (await call(A, "billing_start", {}, test)).closed === true && (await call(A, "billing_state", {}, null)).closed === true);
  ok("로그인 필요", (await call("x", "billing_state")).code === 401);
  const dev = await join(DEV, "kd", test); ok("시험 모드에서 개발자는 구독 가능", dev.result === "done" && dev.test === true, dev);
  // 브라우저가 표와 함수를 직접 못 쓴다
  for (const s of ["select * from public.supporter_subs", "select * from public.supporter_payments", `select public.billing_settle('x', true, 1, 'p')`, `select public.billing_begin('${A}', true, 'start', 1)`, `select public.billing_state('${A}', true)`, "select public.billing_work(true)"]) { const r = box.as("authenticated", A, s + ";"); ok("브라우저 접근 거부: " + s.slice(0, 50), !r.ok && /permission denied/.test(r.err), r); }

  // 구독
  const a = await join(A);
  ok("첫 결제", a.result === "done" && a.status === "active" && until(A) >= 28 && a.card === "현대 **** 1234", a);
  ok("응답에 빌링키와 결제 키가 없음", !/bk_|pk_/.test(JSON.stringify(a)), a);
  const first = T.calls.find(([, p]) => p === "/billing/bk_k2"); ok("금액은 서버가 정함, 멱등키는 주문번호", first[2].amount === 3900 && first[3] === first[2].orderId, first);
  let c0 = charges(); const change = await join(A, "new"); ok("구독 중 카드 변경은 결제하지 않고 옛 카드를 지움", change.result === "active" && charges() === c0 && T.calls.some(([m, p]) => m === "DELETE" && p === "/billing/bk_k2"), change);
  const keyB = (await call(B, "billing_start")).customerKey;
  ok("남의 customerKey로는 등록 못 함", (await call(A, "billing_confirm", { authKey: "z", customerKey: keyB, agreed: true })).code === 403);
  ok("동의 없이는 결제 안 됨", (await call(B, "billing_confirm", { authKey: "z", customerKey: keyB })).code === 400);
  ok("카드 등록 실패", (await join(B, "bad")).result === "card_failed");
  T.next = "reject"; const rej = await join(B); ok("첫 결제 거절이면 구독 안 됨", rej.result === "failed" && rej.status === "none" && !rej.until, rej);

  // 응답을 못 받은 결제
  T.next = "timeout"; T.lookup = false; const un = await join(B); ok("결과를 모르면 pending으로 둠", un.result === "pending" && un.pending === true && !un.until, un);
  T.next = "ok"; c0 = charges(); const again = await join(B, "k9"); ok("결과를 모르는 동안 다시 눌러도 또 결제하지 않음", again.result === "pending" && charges() === c0, again);
  T.lookup = true; const found = await call(B, "billing_state"); ok("조회로 결제가 확인되면 구독됨", found.status === "active" && until(B) >= 28, found);
  const ord = sql(`select order_id from public.supporter_payments where uid = '${B}' and status = 'done'`);
  ok("같은 결과를 두 번 적어도 기간은 그대로", box.as("service_role", null, `select public.billing_settle('${ord}', true, 3900, 'pk')`).out === "done" && until(B) <= 31);
  T.next = "wrongamount"; const wa = await join(C); ok("금액이 다르면 구독을 주지 않음", wa.code === 502 && until(C) === 0, wa);
  sql(`delete from public.supporter_payments where uid = '${C}'`); T.next = "ok";

  // 동시 요청
  await call(C, "billing_start"); const ck = (await call(C, "billing_start")).customerKey;
  sql(`update public.supporter_subs set billing_key = 'bk_c', status = 'none' where uid = '${C}'`); c0 = charges();
  const par = await Promise.all([1, 2, 3].map(() => charge(env, live, C, "start"))); ok("동시에 세 번 눌러도 결제는 한 번", charges() === c0 + 1 && ck, par);

  // 정기결제
  ok("cron 인증", (await cron("s3cret", live, "Bearer no")).code === 401 && (await cron("", live, "Bearer ")).code === 401 && (await cron(undefined, live, "Bearer undefined")).code === 401);
  c0 = charges(); let r = await cron(); ok("기한 전에는 결제하지 않음", r.done === 0 && charges() === c0, r);
  passMonth(A); r = await cron(); ok("기한이 되면 한 번 결제하고 기간이 이어짐", r.done === 1 && until(A) >= 28 && until(A) <= 32, [r, until(A)]);
  r = await cron(); ok("같은 날 다시 돌아도 결제하지 않음", r.done === 0, r);
  passMonth(A); await call(A, "billing_cancel"); c0 = charges(); await cron(); ok("해지하면 다음 달 결제 없음, 기간은 유지", charges() === c0 && !!(await call(A, "billing_state")).until);
  const res = await call(A, "billing_resume"); ok("해지 취소는 결제 없이", res.status === "active" && charges() === c0, res);
  passMonth(A); T.next = "reject"; const seq = [];
  for (let i = 0; i < 4; i++) { await cron(); seq.push(sql(`select status from public.supporter_subs where uid = '${A}'`)); sql(`update public.supporter_subs set next_charge_at = now() - interval '1 minute' where uid = '${A}' and next_charge_at is not null`); }
  ok("거절되면 세 번까지 시도하고 해지", seq.join() === "past_due,past_due,canceled,canceled", seq); T.next = "ok";
  passMonth(C); T.next = "lost"; r = await cron(); ok("요청이 닿지 않은 정기결제는 pending", r.pending === 1, r);
  sql(`update public.supporter_payments set created_at = now() - interval '1 day' where status = 'pending'`); T.next = "ok"; r = await cron();
  ok("다음 날 실패로 적고 하루 뒤 다시 결제", r.failed === 1 && r.done === 0 && sql(`select status from public.supporter_subs where uid = '${C}'`) === "past_due", r);
  sql(`update public.supporter_subs set next_charge_at = now() where uid = '${C}'`); r = await cron(); ok("다시 결제 성공", r.done === 1 && sql(`select status || fails from public.supporter_subs where uid = '${C}'`) === "active0", r);

  // 첫 결제 결과를 기다리는 동안의 해지와 탈퇴(BUG-386): 늦게 확인된 결제가 구독을 되살리면 안 된다
  const sub = (u) => sql(`select status || ':' || (next_charge_at is null) from public.supporter_subs where uid = '${u}'`);
  for (const [u, name, stop] of [[D, "해지", () => call(D, "billing_cancel")], [F, "탈퇴 요청", async () => box.as("authenticated", F, "select public.request_account_deletion();")]]) {
    T.next = "timeout"; T.lookup = false; await join(u); await stop(); T.next = "ok"; T.lookup = true;
    sql(`update public.supporter_payments set created_at = now() - interval '1 hour' where status = 'pending'`); await cron();
    ok("첫 결제 확인 중 " + name + "하면 기간만 주고 정기결제는 없음", sub(u) === "canceled:true" && until(u) >= 28, [sub(u), until(u)]);
    passMonth(u); sql(`update public.supporter_subs set next_charge_at = null where uid = '${u}' and status = 'canceled'`); c0 = charges(); await cron(); ok(name + " 뒤 다음 달 결제 없음", charges() === c0);
  }
  sql(`update public.supporters set until = now() - interval '1 day' where uid = '${D}'`); const back = await join(D, "k8"); ok("해지하고 기간이 끝난 뒤 다시 구독하면 정상 구독", back.result === "done" && sub(D) === "active:false", back);

  // 환불
  ok("두 번 이상 결제했으면 직접 환불 불가", (await call(A, "billing_refund")).code === 409);
  T.next = "cancelfail"; let rf = await call(B, "billing_refund"); ok("환불 실패면 혜택 유지, 해지만 됨", rf.result === "refund_failed" && rf.status === "canceled" && rf.until && rf.refundable, rf);
  T.next = "ok"; rf = await call(B, "billing_refund"); ok("7일 안 첫 결제 환불", rf.result === "refunded" && !rf.until && rf.payments[0].status === "refunded", rf);
  await join(B); ok("환불받은 계정이 다시 구독하면 또 환불받을 수 없음", (await call(B, "billing_refund")).code === 409);

  // 정지와 탈퇴
  sql(`insert into public.moderation_actions(target_uid, action) values ('${C}', 'suspend')`); passMonth(C); c0 = charges(); await cron(); ok("이용 정지 중에는 결제하지 않음", charges() === c0); ok("정지 중 구독 거부", (await call(C, "billing_start")).code === 403);
  passMonth(B); box.as("authenticated", B, "select public.request_account_deletion();"); c0 = charges(); await cron(); ok("탈퇴를 요청하면 정기결제도 멈춤", charges() === c0 && sql(`select status from public.supporter_subs where uid = '${B}'`) === "canceled");
  sql(`update public.supporter_subs set updated_at = now() - interval '2 days' where uid = '${B}'`); r = await cron(); ok("탈퇴 예정 계정의 카드를 토스에서도 지움", r.cleared >= 1 && sql(`select billing_key is null from public.supporter_subs where uid = '${B}'`) === "t", r);
  const before = Number(sql("select count(*) from public.supporter_payments")); sql(`select public._erase_account('${B}')`);
  ok("탈퇴하면 결제 기록은 남고 계정 연결은 지워짐", Number(sql("select count(*) from public.supporter_payments")) === before && sql(`select count(*) from public.supporter_payments where uid = '${B}'`) === "0");
  sql("update public.supporter_payments set created_at = now() - interval '5 years 1 day' where uid is null"); sql("select public.purge_old_payments()"); ok("5년이 지나면 삭제", sql("select count(*) from public.supporter_payments where uid is null") === "0");
} catch (e) { fails.push(e.stack); } finally { box.stop(); }
if (fails.length) { console.error("✖ billing 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log(`✔ billing: 구독, 정기결제, 환불, 탈퇴 ${n}건을 실제 DB와 서버 처리기로 확인`);
