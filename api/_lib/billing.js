// (v0.9.6) 서포터 정기결제 — 토스페이먼츠 자동결제(빌링). 함수 개수 한도 때문에 api/pvp-finish.js가 body.action "billing_*"와 GET ?billing=renew(하루 한 번 Vercel cron)로 부른다.
//  흐름: billing_start(customerKey) → 브라우저가 토스 화면에서 카드 등록 → billing_confirm(authKey로 빌링키 발급, 첫 결제) → 매달 billing=renew.
//  · 금액과 구독 상태는 서버와 DB만 정한다. 브라우저가 보낸 금액은 받지 않는다.
//  · 승인 결과를 모르면(시간 초과, 5xx) 성공으로도 실패로도 적지 않는다. DB에 pending으로 두고 주문번호로 조회해 맞춘다. 그동안 새 결제는 DB가 막는다.
//  · 시험 키(test_)면 개발자와 공동 개발자만 쓸 수 있다. 실제 키(live_)는 PAYWALL_OPEN을 켜기 전에는 거부한다 — 키만 잘못 넣어서 실제로 돈이 나가는 일을 막는다.
//  환경변수: TOSS_CLIENT_KEY, TOSS_SECRET_KEY(API 개별 연동 키), CRON_SECRET
import { timingSafeEqual } from "node:crypto";
import { authUser, clientIp, isEditor, rateLimited } from "./server.js";
import { PAYWALL_OPEN, SUPPORTER_PRICE } from "../../src/lib/supporter.js";

const TOSS = "https://api.tosspayments.com/v1";
const TIMEOUT_MS = 45000;   // 승인은 최대 60초 걸릴 수 있지만 함수 실행 한도(vercel.json maxDuration 60초) 안에서 끊는다. 끊긴 결제는 pending으로 남아 다음 조회나 매일 작업이 맞춘다

/** 키 묶음. 없거나, 시험과 실제 키가 섞였거나, 결제를 열기 전의 실제 키면 null. */
export function billingMode(env = process.env, open = PAYWALL_OPEN) {
  const client = env.TOSS_CLIENT_KEY || "", secret = env.TOSS_SECRET_KEY || "";
  const kind = (k) => (/^test_/.test(k) ? "test" : /^live_/.test(k) ? "live" : "");
  if (!kind(client) || kind(client) !== kind(secret)) return null;
  const live = kind(secret) === "live";
  return live && !open ? null : { client, secret, live };
}

async function rpc(env, fn, args) {
  const r = await fetch(env.url + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: env.service, Authorization: "Bearer " + env.service, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const text = await r.text(); let body = null; try { body = text ? JSON.parse(text) : null; } catch { /* 본문 없음 */ }
  if (!r.ok) throw Object.assign(new Error(fn + " " + r.status), { db: (body && body.message) || "" });
  return body;
}
/** 토스 호출. 반환 { status, body }. 응답을 못 받으면 status 0. */
async function toss(mode, method, path, body, idem) {
  try {
    const r = await fetch(TOSS + path, {
      method, signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Authorization: "Basic " + Buffer.from(mode.secret + ":").toString("base64"), "Content-Type": "application/json", ...(idem ? { "Idempotency-Key": idem } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    let b = null; try { b = await r.json(); } catch { /* 본문 없음 */ }
    return { status: r.status, body: b };
  } catch { return { status: 0, body: null }; }
}
const settleDone = (env, order, p) => rpc(env, "billing_settle", { p_order: order, p_ok: true, p_amount: p.totalAmount, p_payment_key: p.paymentKey, p_receipt: (p.receipt && p.receipt.url) || null });
const settleFail = (env, order, code) => rpc(env, "billing_settle", { p_order: order, p_ok: false, p_fail: String(code || "UNKNOWN") });

/** 결과를 모르는 결제를 주문번호로 조회해 맞춘다. 아직 모르면 "pending". */
async function reconcile(env, mode, order, { giveUp = false } = {}) {
  const { status, body } = await toss(mode, "GET", "/payments/orders/" + encodeURIComponent(order));
  if (status === 200 && body && body.orderId === order) {
    if (body.status === "DONE") return settleDone(env, order, body);
    if (["ABORTED", "EXPIRED", "CANCELED"].includes(body.status)) return settleFail(env, order, body.status);
    return "pending";
  }
  // 토스에 그런 주문이 없다: 요청이 닿지 않은 것이다. 늦게 도착할 수 있어 시간이 지난 것만(매일 작업) 실패로 적는다.
  if (giveUp && status === 404) return settleFail(env, order, "NOT_FOUND_PAYMENT");
  return "pending";
}
/** 결제 한 번. 반환 "active" | "done" | "failed" | "pending" | "none" */
export async function charge(env, mode, uid, kind) {
  const b = await rpc(env, "billing_begin", { p_uid: uid, p_live: mode.live, p_kind: kind, p_price: SUPPORTER_PRICE });
  if (b.state === "pending") return reconcile(env, mode, b.order_id);
  if (b.state !== "charge") return b.state;
  const { status, body } = await toss(mode, "POST", "/billing/" + encodeURIComponent(b.billing_key), { customerKey: b.customer_key, amount: b.amount, orderId: b.order_id, orderName: "OpenChess Supporter" }, b.order_id);
  if (status === 200 && body && body.status === "DONE" && body.orderId === b.order_id) return settleDone(env, b.order_id, body);
  // 분명한 거절(카드 정지, 한도 초과 등)만 실패로 적는다. 409(같은 요청 처리 중), 429, 5xx, 응답 없음은 결과를 조회한다.
  if (status >= 400 && status < 500 && ![408, 409, 429].includes(status)) return settleFail(env, b.order_id, body && body.code);
  return reconcile(env, mode, b.order_id);
}
const cardLabel = (r) => {
  const c = r.card || {}, last = String(r.cardNumber || c.number || "").slice(-4);   // 토스가 이미 가려서 보낸 번호의 끝자리만 남긴다
  return [r.cardCompany || c.company, last && "**** " + last].filter(Boolean).join(" ") || null;
};

async function stateOf(env, mode, uid) {
  let s = await rpc(env, "billing_state", { p_uid: uid, p_live: mode.live });
  if (s.pending) { await reconcile(env, mode, s.pending); s = await rpc(env, "billing_state", { p_uid: uid, p_live: mode.live }); }
  return { ...s, pending: !!s.pending, test: !mode.live, price: s.price || SUPPORTER_PRICE };
}

export async function handleBilling(req, res, env, mode = billingMode()) {
  res.setHeader("Cache-Control", "no-store");
  const user = await authUser(env, req);
  if (!user) { res.status(401).json({ error: "auth" }); return; }
  // 아직 열지 않았거나 시험 중이면 이용자에게는 닫혀 있다고만 답한다.
  if (!mode || (!mode.live && !(await isEditor(env, user.id)))) { res.status(200).json({ closed: true }); return; }
  const { action, authKey, customerKey, agreed } = req.body || {};
  const write = action !== "billing_state";
  if (await rateLimited(env, [["bill:" + (write ? "w" : "r") + ":" + user.id, write ? 20 : 120, 3600], ["bill:ip:" + clientIp(req), 300, 3600]])) { res.status(429).json({ error: "rate_limited" }); return; }
  const done = async (extra) => res.status(200).json({ ...(await stateOf(env, mode, user.id)), ...extra });
  try {
    if (action === "billing_state") return await done();
    if (action === "billing_start") {
      const key = await rpc(env, "billing_customer", { p_uid: user.id, p_live: mode.live });
      res.status(200).json({ clientKey: mode.client, customerKey: key }); return;
    }
    if (action === "billing_confirm") {
      if (agreed !== true || typeof authKey !== "string" || !authKey || authKey.length > 300) { res.status(400).json({ error: "invalid" }); return; }
      const mine = await rpc(env, "billing_customer", { p_uid: user.id, p_live: mode.live });
      if (customerKey !== mine) { res.status(403).json({ error: "customer" }); return; }   // 다른 계정으로 바꾼 뒤 돌아온 경우
      const r = await toss(mode, "POST", "/billing/authorizations/issue", { authKey, customerKey: mine });
      if (r.status !== 200 || !r.body || !r.body.billingKey) { await done({ result: "card_failed" }); return; }
      const old = await rpc(env, "billing_key_set", { p_uid: user.id, p_live: mode.live, p_customer: mine, p_key: r.body.billingKey, p_card: cardLabel(r.body) });
      if (old) await toss(mode, "DELETE", "/billing/" + encodeURIComponent(old));
      return await done({ result: await charge(env, mode, user.id, "start") });
    }
    if (action === "billing_cancel") { await rpc(env, "billing_cancel", { p_uid: user.id, p_live: mode.live }); return await done({ result: "canceled" }); }
    if (action === "billing_resume") {
      const s = await rpc(env, "billing_state", { p_uid: user.id, p_live: mode.live });
      if (s.status !== "canceled" || !s.until || !s.has_card) { res.status(409).json({ error: "not_resumable" }); return; }
      return await done({ result: await charge(env, mode, user.id, "start") });   // 기간이 남아 있어 결제 없이 되살아난다
    }
    if (action === "billing_refund") {
      const p = await rpc(env, "billing_refund_begin", { p_uid: user.id, p_live: mode.live });
      if (!p) { res.status(409).json({ error: "not_refundable" }); return; }
      const r = await toss(mode, "POST", "/payments/" + encodeURIComponent(p.payment_key) + "/cancel", { cancelReason: "구매자 요청(7일 이내)" });
      if ((r.status === 200 && r.body && r.body.status === "CANCELED") || (r.body && r.body.code === "ALREADY_CANCELED_PAYMENT")) { await rpc(env, "billing_refunded", { p_order: p.order_id }); return await done({ result: "refunded" }); }
      return await done({ result: "refund_failed" });   // 해지는 됐고 환불만 안 됐다. 다시 누르면 다시 요청한다(전액 취소라 두 번 환불되지 않는다)
    }
    res.status(400).json({ error: "invalid" });
  } catch (e) {
    if (/account restricted/.test(e.db || "")) { res.status(403).json({ error: "restricted" }); return; }
    console.warn("billing failed:", action, String(e), e.db || "");
    res.status(502).json({ error: "unavailable" });
  }
}

/** 하루 한 번(시간이 모자라 남은 것은 다음 날 이어서): 결과를 모르는 결제 확인 → 정기결제 → 쓰지 않는 카드 삭제. Vercel이 CRON_SECRET을 Authorization으로 보낸다. */
export async function handleBillingCron(req, res, env, mode = billingMode(), secret = process.env.CRON_SECRET, budgetMs = 12000) {
  res.setHeader("Cache-Control", "no-store");
  const got = Buffer.from(String((req.headers && req.headers.authorization) || "")), want = Buffer.from("Bearer " + (secret || ""));
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) { res.status(401).json({ error: "auth" }); return; }
  if (!mode) { res.status(200).json({ closed: true }); return; }
  const t0 = Date.now(), count = { done: 0, failed: 0, pending: 0, error: 0, cleared: 0 };
  const each = async (list, fn) => { const q = [...list]; await Promise.all(Array.from({ length: 5 }, async () => { while (q.length && Date.now() - t0 < budgetMs) { const x = q.shift(); try { const r = await fn(x); if (r in count) count[r]++; } catch (e) { count.error++; console.warn("billing cron:", String(e), e.db || ""); } } })); };
  const args = { p_live: mode.live };
  await each((await rpc(env, "billing_work", args)).pending, (o) => reconcile(env, mode, o, { giveUp: true }));
  const w = await rpc(env, "billing_work", args);   // 방금 맞춘 결제를 반영한 목록
  await each(w.due, (uid) => charge(env, mode, uid, "renew"));
  await each(w.stale, async (s) => { const r = await toss(mode, "DELETE", "/billing/" + encodeURIComponent(s.billing_key)); if (r.status === 200 || r.status === 404) { await rpc(env, "billing_key_clear", { p_uid: s.uid, p_live: mode.live, p_key: s.billing_key }); return "cleared"; } });
  res.status(200).json(count);
}
