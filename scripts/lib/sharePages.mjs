// (v0.9.4) 링크 미리보기에 쓰는 순수 함수. 카드 지문, 카드별 HTML 머리말, vercel.json rewrites 규칙.
import { createHash } from "node:crypto";
import { CARDS, ROUTES, SEARCH_HIDDEN, SEARCH_PATHS, SHARE_LANGS } from "../../share/cards.mjs";
import { ART } from "./shareArt.mjs";
import { MASTERS, MASTER_MOVED, masterHash, masterSet, masterText } from "./shareMasters.mjs";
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
  return fillPage(html, lang, title, desc, cardImage(key, lang), name + ": " + head.replace(/\n/g, " "), SEARCH_HIDDEN.includes(key) ? NOINDEX : SEARCH_PATHS[key] ? searchLinks(SEARCH_PATHS[key], lang) : "");
}
export const masterImage = (slug, lang) => `${SITE_URL}/og/master/${masterSet(lang)}/${slug}.png?v=${masterHash(slug, masterSet(lang))}`;
export function masterPage(html, slug, lang) { const [name, desc] = masterText(slug, lang); return fillPage(html, lang, name + " | OpenChess", desc, masterImage(slug, lang), name, searchLinks("/master/" + slug, lang)); }
// (v0.9.8, BUG-394) 검색 엔진용. 언어마다 주소가 다르고(한국어는 꼬리표 없음) 서로 같은 화면의 번역임을 알린다. 꼬리표 없는 주소는 언어를 알 수 없을 때의 기본이기도 하다.
const NOINDEX = '<meta name="robots" content="noindex" />', hl = (l) => (l === "zh" ? "zh-Hans" : l);
export const searchUrl = (path, lang) => SITE_URL + path + (lang === "ko" ? "" : "?lang=" + lang);
const searchLinks = (path, lang) => [`<link rel="canonical" href="${searchUrl(path, lang)}" />`, ...Object.keys(SHARE_LANGS).map((l) => `<link rel="alternate" hreflang="${hl(l)}" href="${searchUrl(path, l)}" />`), `<link rel="alternate" hreflang="x-default" href="${searchUrl(path, "ko")}" />`].join("\n");
/** 검색에 올릴 모든 주소의 sitemap.xml. 언어끼리의 관계는 각 페이지의 hreflang이 알린다. */
export const sitemap = () => '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + [...Object.values(SEARCH_PATHS), "/privacy", "/terms", ...Object.keys(MASTERS).map((s) => "/master/" + s)].flatMap((p) => Object.keys(SHARE_LANGS).map((l) => `<url><loc>${searchUrl(p, l)}</loc></url>`)).join("\n") + "\n</urlset>\n";
function fillPage(html, lang, title, desc, image, alt, head) {
  let out = html; const put = (re, v) => { if (!re.test(out)) throw new Error("index.html에서 찾지 못함: " + re); out = out.replace(re, (_, a, b) => a + attr(v) + b); };
  put(/(<html lang=")[^"]*(")/, lang === "zh" ? "zh-CN" : lang);
  put(/(<title>)[^<]*(<\/title>)/, title);
  put(/(<meta name="description" content=")[^"]*(")/, desc);
  for (const [p, v] of [["title", title], ["description", desc], ["image", image], ["image:alt", alt], ["locale", SHARE_LANGS[lang]]]) put(new RegExp(`(<meta property="og:${p}" content=")[^"]*(")`), v);
  for (const [p, v] of [["title", title], ["description", desc], ["image", image]]) put(new RegExp(`(<meta name="twitter:${p}" content=")[^"]*(")`), v);
  if (head) out = out.replace("</title>", () => "</title>\n" + head);
  return out.replace(/<meta property="og:url"[^>]*>\n?/, "");   // 주소는 비워 둔다. 한 가지로 적으면 메신저가 모든 링크를 그 주소의 카드로 합친다
}
/** 화면 주소의 rewrites. 링크의 ?lang=이 언어를 정하고, 없으면 한국어. */
export function shareRewrites() {
  const langs = Object.keys(SHARE_LANGS).join("|"), rules = [...ROUTES, ["/", "home"], ["/((?!api/|\\.well-known/).*)", "home"]];
  // 마스터 카드. 주소 규칙 하나는 4096자까지라 여러 묶음으로 나눈다. 목록에 없는 이름은 아래의 /master 카드로 간다
  const packs = [[]]; for (const s of Object.keys(MASTERS)) { if (packs.at(-1).join("|").length + s.length > 3500) packs.push([]); packs.at(-1).push(s); }
  const each = packs.flatMap((p) => { const source = `/master/:m(${p.join("|")})`; return [{ source, has: [{ type: "query", key: "lang", value: `(?<l>${langs})` }], destination: "/share/:l/master/:m.html" }, { source, destination: "/share/ko/master/:m.html" }]; });
  for (const [old, now] of Object.entries(MASTER_MOVED)) each.push({ source: `/master/${old}`, has: [{ type: "query", key: "lang", value: `(?<l>${langs})` }], destination: `/share/:l/master/${now}.html` }, { source: `/master/${old}`, destination: `/share/ko/master/${now}.html` });
  return [...each, ...rules.flatMap(([source, key, query]) => {
    const has = Object.entries(query || {}).map(([k, value]) => ({ type: "query", key: k, value }));
    return [{ source, has: [...has, { type: "query", key: "lang", value: `(?<l>${langs})` }], destination: `/share/:l/${key}.html` }, { source, ...(has.length ? { has } : {}), destination: `/share/ko/${key}.html` }];
  })];
}
