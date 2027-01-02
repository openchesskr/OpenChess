// (v0.9.0, 사용자 요청) 앱 푸시 보내기 — 채팅, 친구 요청·수락, 대국 신청·수락. Vercel 함수 개수 한도 때문에 api/pvp-finish.js의 push_flush 경로로 부른다.
//  · 무엇을 누구에게 보낼지는 DB 트리거가 적어 둔 push_outbox에서만 나온다(supabase-setup.sql N+3.2). 요청 본문의 값은 쓰지 않는다.
//  · Firebase 서비스 계정(FIREBASE_SERVICE_ACCOUNT, JSON 전체)은 서버 환경변수에만 둔다. 없으면 아무것도 꺼내지 않고 configured:false를 돌려준다.
//  · 채팅 본문은 보내지 않는다. 알림에는 보낸 사람 아이디와 종류만 들어간다.
import { createSign } from "node:crypto";
import { authUser, rateLimited } from "./server.js";

// {0} = 보낸 사람 아이디
export const PUSH_TEXT = {
  ko: { chat: "새 메시지", invite: "대국 신청 도착. 눌러서 응답", invite_accepted: "대국 신청 수락. 대국 시작됨", friend_request: "친구 요청 도착", friend_accepted: "친구 요청 수락", feedback_reply: "보낸 의견에 답장 도착" },
  en: { chat: "New message", invite: "Challenged you to a game. Tap to respond", invite_accepted: "Accepted your challenge. The game has started", friend_request: "Sent you a friend request", friend_accepted: "Accepted your friend request", feedback_reply: "Replied to your feedback" },
  ja: { chat: "新しいメッセージ", invite: "対局の申し込みが届きました。タップして返答", invite_accepted: "対局の申し込みが承諾されました。対局開始", friend_request: "フレンド申請が届きました", friend_accepted: "フレンド申請が承認されました", feedback_reply: "お送りいただいたご意見に返信が届きました" },
  zh: { chat: "新消息", invite: "向你发起对局邀请，点按回应", invite_accepted: "接受了你的对局邀请，对局已开始", friend_request: "向你发送了好友请求", friend_accepted: "接受了你的好友请求", feedback_reply: "回复了你的反馈" },
  es: { chat: "Mensaje nuevo", invite: "Te retó a una partida. Toca para responder", invite_accepted: "Aceptó tu reto. La partida ha comenzado", friend_request: "Te envió una solicitud de amistad", friend_accepted: "Aceptó tu solicitud de amistad", feedback_reply: "Respondió a tu comentario" },
  hi: { chat: "नया संदेश", invite: "बाज़ी की चुनौती भेजी। जवाब देने के लिए टैप करें", invite_accepted: "आपकी चुनौती स्वीकार की। बाज़ी शुरू हो गई", friend_request: "मित्र अनुरोध भेजा", friend_accepted: "आपका मित्र अनुरोध स्वीकार किया", feedback_reply: "आपकी राय का जवाब दिया" },
  uz: { chat: "Yangi xabar", invite: "Sizni partiyaga chorladi. Javob berish uchun bosing", invite_accepted: "Chaqiruvingizni qabul qildi. Partiya boshlandi", friend_request: "Do‘stlik so‘rovi yubordi", friend_accepted: "Do‘stlik so‘rovingizni qabul qildi", feedback_reply: "Fikringizga javob berdi" },
};
// 채널 이름은 src/lib/pushNotify.js가 폰에 만든다. ttl(초): 폰이 꺼져 있다가 뒤늦게 켜졌을 때 이미 의미 없는 알림이 울리지 않게 한다.
const KIND = {
  chat: { channel: "chat", ttl: 86400, perPair: [20, 60] },
  invite: { channel: "games", ttl: 600, perPair: [6, 60] },
  invite_accepted: { channel: "games", ttl: 120, perPair: [6, 60] },
  friend_request: { channel: "friends", ttl: 86400, perPair: [2, 86400] },   // 요청과 취소를 되풀이해 알림을 쏟아 내지 못하게
  friend_accepted: { channel: "friends", ttl: 86400, perPair: [2, 86400] },
  feedback_reply: { channel: "support", ttl: 604800, perPair: [10, 86400] },
};

export function buildMessage(row) {
  const k = KIND[row.kind], text = (PUSH_TEXT[row.locale] || PUSH_TEXT.en)[row.kind];
  return {
    token: row.token,
    notification: { title: row.sender, body: text },
    // 누르면 어디를 열지 앱이 정한다. uid는 그사이 다른 계정으로 바뀐 폰에서 열지 않기 위한 값(FCM 예약어 from·to는 쓸 수 없다).
    data: { kind: row.kind, sender: row.sender, uid: row.to, ref: row.ref == null ? "" : String(row.ref) },
    // tag가 같으면 새 알림이 앞의 것을 바꾼다: 같은 사람의 메시지가 여러 줄 쌓이지 않는다.
    android: { priority: "HIGH", ttl: k.ttl + "s", notification: { channel_id: k.channel, tag: row.kind + ":" + row.sender } },
  };
}

export function serviceAccount() {
  try { const a = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || ""); return a.project_id && a.client_email && a.private_key ? a : null; } catch { return null; }
}
let cached = null;   // { key, token, exp }
async function accessToken(acc) {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.key === acc.client_email && cached.exp - 120 > now) return cached.token;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"), aud = "https://oauth2.googleapis.com/token";
  const head = b64({ alg: "RS256", typ: "JWT" }) + "." + b64({ iss: acc.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud, iat: now, exp: now + 3600 });
  const jwt = head + "." + createSign("RSA-SHA256").update(head).sign(acc.private_key).toString("base64url");
  const r = await fetch(aud, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }).toString() });
  if (!r.ok) throw new Error("fcm auth " + r.status);
  const j = await r.json();
  cached = { key: acc.client_email, token: j.access_token, exp: now + (j.expires_in || 3600) };
  return cached.token;
}

export async function handlePushFlush(req, res, env) {
  const acc = serviceAccount();
  if (!acc) { res.status(200).json({ ok: true, configured: false }); return; }
  const me = await authUser(env, req);
  if (!me) { res.status(401).json({ error: "로그인이 필요해요." }); return; }
  if (await rateLimited(env, [["push:" + me.id, 120, 60]])) { res.status(429).json({ error: "rate_limited" }); return; }
  const svc = { apikey: env.service, Authorization: "Bearer " + env.service, "Content-Type": "application/json" };
  const token = await accessToken(acc);   // 꺼내기 전에 받는다: Google 인증이 실패하면 알림이 남아 있어 다음 요청이 보낼 수 있다
  const c = await fetch(env.url + "/rest/v1/rpc/push_claim", { method: "POST", headers: svc, body: JSON.stringify({ p_from: me.id }) });
  if (!c.ok) throw new Error("push_claim " + c.status);
  const rows = (await c.json()).filter((r) => KIND[r.kind]);
  const limited = new Map();
  for (const r of rows) {
    const key = r.kind + ":" + r.to;
    if (!limited.has(key)) { const [n, sec] = KIND[r.kind].perPair; limited.set(key, await rateLimited(env, [["push:" + r.kind + ":" + me.id + ":" + r.to, n, sec]])); }
  }
  const sent = await Promise.all(rows.filter((r) => !limited.get(r.kind + ":" + r.to)).map(async (row) => {
    try {
      const r = await fetch("https://fcm.googleapis.com/v1/projects/" + acc.project_id + "/messages:send", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ message: buildMessage(row) }) });
      if (r.ok) return true;
      const body = await r.text();
      // 앱을 지웠거나 로그아웃한 기기: 다시 보내지 않게 지운다. 다른 오류(설정·일시 장애)로는 지우지 않는다.
      if (r.status === 404 && body.includes("UNREGISTERED")) await fetch(env.url + "/rest/v1/push_devices?token=eq." + encodeURIComponent(row.token), { method: "DELETE", headers: svc });
      else console.warn("fcm send failed:", r.status, body.slice(0, 300));
    } catch (e) { console.warn("fcm send failed:", String(e)); }
    return false;
  }));
  res.status(200).json({ ok: true, configured: true, sent: sent.filter(Boolean).length });
}
