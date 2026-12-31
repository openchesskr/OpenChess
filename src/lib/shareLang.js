// (v0.9.4, 사용자 요청) 링크에 보낸 사람의 언어(?lang=en)를 담는다. 메신저가 미리보기를 읽을 때 어느 언어로 보여 줄지 알 방법이 주소뿐이다.
//  받은 사람의 화면 언어는 바꾸지 않는다(각자 쓰던 언어로 열린다). 한국어는 기본이라 붙이지 않는다. 주소별 카드는 share/cards.mjs, 연결은 vercel.json.
import { lang, DEFAULT_LANG } from "./i18n.js";
/** 주소의 lang을 code로 맞춘다(기본 언어면 뺀다). 다른 쿼리와 조각(#)은 그대로 둔다. */
export function setLinkLang(url, code) {
  const s = String(url), h = s.indexOf("#"), hash = h < 0 ? "" : s.slice(h), rest = h < 0 ? s : s.slice(0, h), q = rest.indexOf("?"), base = q < 0 ? rest : rest.slice(0, q);
  const keep = (q < 0 ? "" : rest.slice(q + 1)).split("&").filter((x) => x && !/^lang(=|$)/.test(x));
  if (code !== DEFAULT_LANG) keep.push("lang=" + code);
  return base + (keep.length ? "?" + keep.join("&") : "") + hash;
}
export const shareLink = (url) => setLinkLang(url, lang);
/** 지금 주소(경로 + 쿼리)에서 lang만 뺀 값. 앱이 만든 주소와 비교할 때 쓴다. */
export const plainPath = () => setLinkLang(window.location.pathname + window.location.search, DEFAULT_LANG);
/** 주소창에도 언어를 남긴다(웹만). 주소창을 복사해 보내도 보낸 사람의 언어로 미리보기가 뜬다. 앱이 주소를 바꾸는 모든 곳을 한 번에 다룬다. */
export function keepLangInAddress(win = window, code = lang) {
  const H = win.history;
  for (const k of ["pushState", "replaceState"]) { const orig = H[k].bind(H); H[k] = (state, title, url) => (url == null ? orig(state, title) : orig(state, title, setLinkLang(url, code))); }
  try { const l = win.location, now = l.pathname + l.search + l.hash; if (setLinkLang(now, code) !== now) H.replaceState(H.state, "", now); } catch { /* 주소를 못 바꿔도 앱은 열린다 */ }
}
