// (v0.9.0) 앱용 CSP — 웹의 정책(vercel.json)을 그대로 따르되 앱에 필요한 것만 바꾼다. 정책을 두 벌로 관리하지 않기 위해 여기서 만든다.
//  · <meta>에서 쓸 수 없는 지시어(frame-ancestors·report-uri)는 뺀다.
//  · 웹의 'self'는 openchess.kr이지만 앱의 'self'는 기기 안의 주소다. API·엔진 내려받기 주소를 connect-src에 더한다.
//  · iOS의 앱 스킴 주소가 'self'로 인정되지 않는 경우에 대비해 출처를 직접 적는다(두 주소 모두 앱 안에서만 열린다).
import { SERVER_URL } from "../../src/lib/siteConfig.js";
const APP_SELF = ["https://localhost", "capacitor://localhost"];
export function appCsp(vercel, apiBase) {
  const all = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === "Content-Security-Policy");
  if (!all) throw new Error("vercel.json에 Content-Security-Policy가 없음");
  const remote = [...new Set([new URL(apiBase).origin, SERVER_URL])];
  return all.value.split(";").map((d) => d.trim()).filter((d) => d && !/^(frame-ancestors|report-uri|report-to)\b/.test(d)).map((d) => {
    const [name, ...src] = d.split(/\s+/);
    const i = src.indexOf("'self'"); if (i >= 0) src.splice(i + 1, 0, ...APP_SELF);
    if (name === "connect-src") src.push(...remote);
    return [name, ...src].join(" ");
  }).join("; ");
}
