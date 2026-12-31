// (v0.9.4) 링크 미리보기에 쓰는 순수 함수. 카드 지문, 카드별 HTML 머리말, vercel.json rewrites 규칙.
import { createHash } from "node:crypto";
import { CARDS, ROUTES, SHARE_LANGS } from "../../share/cards.mjs";
import { ART } from "./shareArt.mjs";
import { SITE_URL } from "../../src/lib/siteConfig.js";
const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
export function cardHash(key, lang) {
  const a = ART[key], [name, head] = CARDS[key][lang];
  return createHash("sha1").update(JSON.stringify([name, head, a.bg, a.ink, a.tag, a.tagInk, (a.full || a.art)().replace(/oc-art-\d+/g, "")])).digest("hex").slice(0, 10);
}
export const cardImage = (key, lang) => `${SITE_URL}/og/${lang}/${key}.png?v=${cardHash(key, lang)}`;   // 그림이 바뀌면 주소도 바뀌어, 메신저가 저장해 둔 옛 그림을 쓰지 않는다
/** 빌드한 index.html의 미리보기 정보만 카드에 맞게 바꾼다. 앱을 여는 코드는 그대로라 어느 주소로 들어와도 같은 앱이 뜬다. */
export function sharePage(html, key, lang) {
  const [name, head, desc] = CARDS[key][lang], title = key === "home" ? "OpenChess: " + head.replace(/\n/g, /ja|zh/.test(lang) ? "" : " ") : name + " | OpenChess";
  let out = html; const put = (re, v) => { if (!re.test(out)) throw new Error("index.html에서 찾지 못함: " + re); out = out.replace(re, (_, a, b) => a + attr(v) + b); };
  put(/(<html lang=")[^"]*(")/, lang === "zh" ? "zh-CN" : lang);
  put(/(<title>)[^<]*(<\/title>)/, title);
  put(/(<meta name="description" content=")[^"]*(")/, desc);
  for (const [p, v] of [["title", title], ["description", desc], ["image", cardImage(key, lang)], ["image:alt", name + ": " + head.replace(/\n/g, " ")], ["locale", SHARE_LANGS[lang]]]) put(new RegExp(`(<meta property="og:${p}" content=")[^"]*(")`), v);
  for (const [p, v] of [["title", title], ["description", desc], ["image", cardImage(key, lang)]]) put(new RegExp(`(<meta name="twitter:${p}" content=")[^"]*(")`), v);
  return out.replace(/<meta property="og:url"[^>]*>\n?/, "");   // 주소는 비워 둔다. 한 가지로 적으면 메신저가 모든 링크를 그 주소의 카드로 합친다
}
/** 화면 주소의 rewrites. 링크의 ?lang=이 언어를 정하고, 없으면 한국어. */
export function shareRewrites() {
  const langs = Object.keys(SHARE_LANGS).join("|"), rules = [...ROUTES, ["/", "home"], ["/((?!api/|\\.well-known/).*)", "home"]];
  return rules.flatMap(([source, key, query]) => {
    const has = Object.entries(query || {}).map(([k, value]) => ({ type: "query", key: k, value }));
    return [{ source, has: [...has, { type: "query", key: "lang", value: `(?<l>${langs})` }], destination: `/share/:l/${key}.html` }, { source, ...(has.length ? { has } : {}), destination: `/share/ko/${key}.html` }];
  });
}
