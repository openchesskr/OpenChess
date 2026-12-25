// (v0.9.0) 앱(Capacitor 웹뷰)에서 오는 요청 허용. 앱 화면의 출처는 openchess.kr이 아니라 기기 안의 주소라, 이 헤더가 없으면
// 앱에서 부르는 /api/* 가 모두 브라우저 단계에서 막힌다(로그인, 대국 결과 확정, 번역, 보드 인식 등).
//  · 허용하는 출처는 아래 두 개뿐이다. "*"나 요청 출처를 그대로 돌려주는 방식은 쓰지 않는다.
//  · 쿠키를 쓰지 않으므로(토큰은 Authorization 헤더) Allow-Credentials는 보내지 않는다.
//  · Vary: Origin은 허용 여부와 관계없이 항상 붙인다. 없으면 CDN이 웹에서 온 응답(허용 헤더 없음)을 앱에도 돌려준다.
// api/ 바로 아래의 함수는 모두 withCors로 감싼다(scripts/check-app-shell.mjs가 검사).
export const APP_ORIGINS = ["https://localhost", "capacitor://localhost"];   // 안드로이드, iOS

export function applyCors(req, res) {
  const origin = (req.headers && req.headers.origin) || "";
  res.setHeader("Vary", "Origin");
  if (!APP_ORIGINS.includes(origin)) return false;
  res.setHeader("Access-Control-Allow-Origin", origin);
  return true;
}

export function withCors(handler) {
  return async function corsHandler(req, res) {
    // 검사 스크립트의 가짜 res에는 setHeader가 없을 수 있다. 실제 서버리스 환경에는 항상 있다.
    const allowed = typeof res.setHeader === "function" ? applyCors(req, res) : false;
    if (req.method === "OPTIONS") {
      if (allowed) {
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
        res.setHeader("Access-Control-Max-Age", "86400");
      }
      res.status(allowed ? 204 : 403).end();
      return;
    }
    return handler(req, res);
  };
}
