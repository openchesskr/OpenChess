#!/usr/bin/env node
/** (v0.9.4) 링크 미리보기 카드 검사: prebuild. 실행: npm run check:share-cards
 *  ① 카드마다 7개 언어의 글이 있고 그림과 짝이 맞는다(글이나 그림 코드를 고치고 share:cards를 잊는 일 방지)
 *     마스터는 선수마다 카드가 있고(그림은 ko와 intl 두 벌), 제목과 소개말은 7개 언어다. 새 마스터가 들어오면 여기서 걸린다
 *  ② vercel.json의 rewrites가 share/cards.mjs의 ROUTES에서 만든 것과 같고, 앱의 모든 화면 주소가 알맞은 카드로 간다
 *  ③ index.html의 미리보기 자리에 카드 정보가 들어간다
 *  ④ 링크에 언어를 붙이는 함수가 다른 쿼리를 지키고, 공유 주소는 모두 그 함수를 거친다
 *  ⑤ (v0.9.8, BUG-394) 검색: robots.txt, sitemap.xml, 대표 주소(canonical)와 언어 짝(hreflang), 개인 화면은 noindex
 *  --write: vercel.json의 rewrites를 ROUTES에 맞춰 다시 쓴다. */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { CARDS, ROUTES, SEARCH_HIDDEN, SEARCH_PATHS, SHARE_LANGS } from "../share/cards.mjs";
import { ART } from "./lib/shareArt.mjs";
import { MASTERS, MASTER_SETS, masterHash, masterSet, masterText } from "./lib/shareMasters.mjs";
import { cardHash, masterPage, sharePage, shareRewrites, sitemap } from "./lib/sharePages.mjs";
const url = (p) => new URL("../" + p, import.meta.url), rd = (p) => readFileSync(url(p), "utf8"), fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const langs = Object.keys(SHARE_LANGS), keys = Object.keys(CARDS), html = rd("index.html"), lock = JSON.parse(rd("share/cards.lock.json"));
ok(JSON.stringify(keys) === JSON.stringify(Object.keys(ART)) || keys.every((k) => ART[k]) && Object.keys(ART).every((k) => CARDS[k]), "카드의 글과 그림 목록이 다름");
const { LANGS } = await import("../src/lib/i18n.js"); ok(LANGS.every((l) => SHARE_LANGS[l.code]) && LANGS.length === langs.length, "앱의 언어와 카드의 언어가 다름");
for (const k of keys) for (const l of langs) {
  const c = CARDS[k][l], at = l + "/" + k; if (!c || c.length !== 3 || c.some((x) => !x)) { fails.push(at + ": 글이 빠짐"); continue; }
  ok(!/[\u00B7\u2014]/.test(c.join("")), at + ": 가운뎃점이나 줄표"); ok(c[1].split("\n").length === 2, at + ": 그림 문구는 두 줄"); ok(c[2].length <= 160, at + ": 소개말이 160자를 넘음");
  if (l !== "ko") ok(!/[가-힣]/.test(c.join("")), at + ": 한국어가 남음");
  const f = url(`public/og/${l}/${k}.png`); if (!existsSync(f)) { fails.push(at + ": 그림 없음. npm run share:cards -- " + l + " " + k); continue; }
  const b = readFileSync(f); ok(b.readUInt32BE(16) === 1200 && b.readUInt32BE(20) === 630, at + ": 크기가 1200×630이 아님"); ok(b.length < 300000, at + ": 300KB를 넘음(메신저가 그림을 버릴 수 있음)");
  ok(lock[at] === cardHash(k, l), at + ": 글이나 그림 코드가 바뀌었는데 그림이 그대로임. npm run share:cards");
  const h = sharePage(html, k, l); ok(h.includes(`/og/${l}/${k}.png?v=`) && !h.includes("og-image.jpg") && h.includes(`content="${SHARE_LANGS[l]}"`) && !h.includes("og:url") && h.includes('src="/src/main.jsx"'), at + ": index.html에 카드 정보가 들어가지 않음");
}
{ const slugs = Object.keys(JSON.parse(rd("src/data/masterSlugs.json")).bySlug), names = JSON.parse(rd("src/data/masterSlugs.json")).bySlug; const miss = slugs.filter((s) => !MASTERS[s] || MASTERS[s].name !== names[s].name), extra = Object.keys(MASTERS).filter((s) => !names[s]);
  ok(!miss.length && !extra.length, "마스터 카드 자료가 마스터 목록과 다름(" + [...miss, ...extra].slice(0, 5).join(", ") + "). node scripts/build-share-masters.mjs, npm run share:cards -- masters-each");
  for (const s of Object.keys(MASTERS)) {
    for (const set of MASTER_SETS) { const at = "master/" + set + "/" + s, f = url(`public/og/${at}.png`); if (!existsSync(f)) { fails.push(at + ": 그림 없음. npm run share:cards -- masters-each " + s); continue; } const b = readFileSync(f); ok(b.readUInt32BE(16) === 1200 && b.readUInt32BE(20) === 630 && b.length < 60000, at + ": 크기가 1200×630이 아니거나 60KB를 넘음"); ok(lock[at] === masterHash(s, set), at + ": 자료나 그림 코드가 바뀌었는데 그림이 그대로임. npm run share:cards -- masters-each"); }
    for (const l of langs) { const [n, d] = masterText(s, l), at = l + "/master/" + s; ok(n && d && d.length <= 160 && !/undefined|null|NaN|[\u00B7\u2014]/.test(n + d), at + ": 제목이나 소개말이 이상함: " + n + " / " + d); ok(l === "ko" ? /[가-힣]/.test(n) : !/[가-힣]/.test(n + d), at + ": 이름의 언어가 다름: " + n);
      const h = masterPage(html, s, l); ok(h.includes(`/og/master/${masterSet(l)}/${s}.png?v=`) && !h.includes("og-image.jpg") && !h.includes("og:url"), at + ": index.html에 카드 정보가 들어가지 않음"); }
  } }
for (const set of readdirSync(url("public/og/master"))) for (const f of readdirSync(url("public/og/master/" + set))) ok(MASTER_SETS.includes(set) && MASTERS[f.replace(/\.png$/, "")], "쓰지 않는 그림: public/og/master/" + set + "/" + f);
for (const l of readdirSync(url("public/og")).filter((x) => x !== "master")) for (const f of readdirSync(url("public/og/" + l))) ok(langs.includes(l) && CARDS[f.replace(/\.png$/, "")], "쓰지 않는 그림: public/og/" + l + "/" + f);
// ② 주소
const vj = JSON.parse(rd("vercel.json")), want = shareRewrites();
if (process.argv.includes("--write")) {
  const s = rd("vercel.json"), i = s.indexOf('  "rewrites": ['), j = s.indexOf("\n  ],", i);
  writeFileSync(url("vercel.json"), s.slice(0, i) + '  "rewrites": [\n' + want.map((r) => "    " + JSON.stringify(r)).join(",\n") + s.slice(j)); vj.rewrites = want;
}
ok(JSON.stringify(vj.rewrites) === JSON.stringify(want), "vercel.json의 rewrites가 ROUTES와 다름. node scripts/check-share-cards.mjs --write");
ok(/npm run build && node scripts\/build-share-pages\.mjs/.test(vj.buildCommand || ""), "vercel.json buildCommand가 미리보기 페이지를 만들지 않음");
const toRe = (s) => new RegExp("^" + (s.startsWith("/((?!") ? s : s.replace(/:\w+\(/g, "(").replace(/\/:\w+\*/g, "(?:/.*)?").replace(/:\w+/g, "[^/]+")) + "$");
const cardOf = (path, q = {}) => { const r = want.find((x) => toRe(x.source).test(path) && (x.has || []).every((c) => new RegExp("^(?:" + c.value + ")$").test(q[c.key] ?? "\0"))); return r && r.destination.replace(":l", q.lang).replace(":m", path.split("/").pop()); };
const { PLAY_SUBS } = { PLAY_SUBS: [...rd("src/app/play.jsx").match(/PLAY_SUB_OF = (\{[^}]*\})/)[1].matchAll(/: "([a-z]+)"/g)].map((m) => m[1]) };
const mainPaths = [...rd("src/main.jsx").matchAll(/path === "(\/[a-z-]+)"/g)].map((m) => m[1]);
const tabs = [...rd("src/app/shell.jsx").match(/const PATH_TAB = .*/)[0].matchAll(/"(\/[a-z]+)":/g)].map((m) => m[1]);
const { DEX_PATHS } = await import("../src/lib/dexRoutes.js"), { WINDOW_PATH } = await import("../src/lib/windowPages.js");
for (const p of [...PLAY_SUBS.map((x) => "/play/" + x), ...mainPaths, ...tabs, ...DEX_PATHS, ...Object.values(WINDOW_PATH)]) { const c = cardOf(p); ok(c && c !== "/share/ko/home.html" && !(p.startsWith("/play/") && c === "/share/ko/play.html"), "전용 카드가 없는 주소: " + p); }
for (const [p, q, w] of [["/", {}, "ko/home"], ["/", { lang: "ja" }, "ja/home"], ["/", { lang: "xx" }, "ko/home"], ["/none", { lang: "en" }, "en/home"], ["/play", { lang: "en" }, "en/play"], ["/play/deckmate", { lang: "uz" }, "uz/deckmate"], ["/puzzle/123456-1", { lang: "hi" }, "hi/puzzle"],
  ["/user/ABCDE1234", { invite: "friend", lang: "es" }, "es/invite"], ["/user/ABCDE1234", { invite: "friend" }, "ko/invite"], ["/user/ABCDE1234", {}, "ko/user"], ["/review/abc", { lang: "zh" }, "zh/review"], ["/legacy/ABCDE1234-p1", {}, "ko/legacy"], ["/master/magnus-carlsen", { lang: "en" }, "en/master/magnus-carlsen"], ["/master/zhu-chen", {}, "ko/master/zhu-chen"], ["/master/artur-jussupow", { lang: "en" }, "en/master/artur-yusupov"], ["/master/viktor-kortschnoj", {}, "ko/master/viktor-korchnoi"], ["/master/nobody", { lang: "en" }, "en/masters"], ["/master/magnus-carlsen-2", {}, "ko/masters"]]) ok(cardOf(p, q) === "/share/" + w + ".html", p + " " + JSON.stringify(q) + " → " + cardOf(p, q) + " (기대 " + w + ")");
ok(want.every((r) => r.source.length <= 4096), "주소 규칙이 4096자를 넘음(Vercel 한도)"); for (const s of Object.keys(MASTERS)) ok(cardOf("/master/" + s, { lang: "ja" }) === "/share/ja/master/" + s + ".html", "선수 카드로 가지 않음: " + s);
ok(cardOf("/api/x") === undefined && cardOf("/.well-known/assetlinks.json") === undefined, "api나 앱 링크 파일이 카드로 감");
for (const [, k] of ROUTES) ok(CARDS[k], "없는 카드로 가는 주소: " + k);
// ④ 링크의 언어
const { setLinkLang, keepLangInAddress } = await import("../src/lib/shareLang.js");
for (const [u, l, w] of [["/a", "en", "/a?lang=en"], ["/a?invite=friend", "ja", "/a?invite=friend&lang=ja"], ["/a?lang=en&with=b%20c#x=1&lang=q", "ko", "/a?with=b%20c#x=1&lang=q"], ["/a?lang=en", "es", "/a?lang=es"], ["https://www.openchess.kr/review/x", "en", "https://www.openchess.kr/review/x?lang=en"], ["/a?language=1", "ko", "/a?language=1"]]) ok(setLinkLang(u, l) === w, "setLinkLang " + u + " " + l + " → " + setLinkLang(u, l));
{ const log = [], win = { location: { pathname: "/play", search: "?lang=ja", hash: "" }, history: { state: { a: 1 }, pushState: (...a) => log.push(a), replaceState: (...a) => log.push(a) } }; keepLangInAddress(win, "en"); win.history.pushState({ b: 1 }, "", "/learn"); win.history.pushState(null, "");
  ok(JSON.stringify(log) === JSON.stringify([[{ a: 1 }, "", "/play?lang=en"], [{ b: 1 }, "", "/learn?lang=en"], [null, ""]]), "주소창의 언어: " + JSON.stringify(log)); }
for (const f of ["src/app/common.jsx", "src/app/review.jsx", "src/app/legacyFeed.jsx", "src/app/masterPage.jsx"]) ok(!/writeText\(siteUrl\(/.test(rd(f)) && !/SITE_URL \+ (?!.*shareLink)/.test(rd(f).split("\n").filter((x) => /SITE_URL \+/.test(x) && !/shareLink\(/.test(x)).join("\n")), f + ": 언어를 담지 않은 공유 주소(shareLink를 거칠 것)");
{ const { aboutOgFiles, aboutUsesOg } = await import("./lib/aboutOg.mjs"), fs = aboutOgFiles(); ok(aboutUsesOg() ? fs.length > 0 : fs.length === 0, "소개 페이지의 카드 목록을 읽지 못함(scripts/lib/aboutOg.mjs)"); for (const f of fs) ok(existsSync(url("public/" + f)), "소개 페이지가 쓰는 그림 없음: " + f); }
// ⑤ 검색
{ const robots = rd("public/robots.txt"), map = sitemap(), urls = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]), site = "https://www.openchess.kr";
  ok(/^User-agent: \*$/m.test(robots) && !/^Disallow: *\//m.test(robots) && robots.includes("Sitemap: " + site + "/sitemap.xml"), "robots.txt가 검색을 막거나 sitemap 주소가 없음");
  ok(new Set(urls).size === urls.length && urls.length < 50000 && urls.every((u) => u.startsWith(site + "/") && !/&(?!amp;)/.test(u)), "sitemap.xml의 주소가 겹치거나 잘못됨");
  const qOf = (u) => Object.fromEntries(new URL(u).searchParams), links = (h) => ({ canon: (h.match(/rel="canonical" href="([^"]+)"/g) || []).map((x) => x.match(/href="([^"]+)"/)[1]), alt: [...h.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)] });
  const page = (h, file, at) => { const { canon, alt } = links(h); ok(canon.length === 1 && urls.includes(canon[0]), at + ": 대표 주소가 없거나 sitemap에 없음"); ok(alt.length === langs.length + 1 && alt.every((a) => urls.includes(a[2])), at + ": hreflang이 빠짐");
    if (canon[0]) ok(cardOf(new URL(canon[0]).pathname, qOf(canon[0])) === file, at + ": 대표 주소를 열면 다른 카드가 나옴"); };
  for (const k of keys) for (const l of langs) { const h = sharePage(html, k, l), at = l + "/" + k, hidden = SEARCH_HIDDEN.includes(k);
    ok(hidden === /name="robots" content="noindex"/.test(h) && !(hidden && SEARCH_PATHS[k]), at + ": noindex가 맞지 않음");
    if (SEARCH_PATHS[k]) page(h, `/share/${l}/${k}.html`, at); else ok(!links(h).canon.length, at + ": 주소가 여럿인 화면에 대표 주소가 있음"); }
  for (const s of Object.keys(MASTERS).slice(0, 20)) page(masterPage(html, s, "ja"), `/share/ja/master/${s}.html`, "ja/master/" + s);
  ok(/sitemap\.xml/.test(rd("scripts/build-share-pages.mjs")), "배포 때 sitemap.xml을 만들지 않음");
  const { isCrawler } = await import("../src/lib/crawler.js");
  ok(["Mozilla/5.0 (Linux; Android 6.0.1) AppleWebKit/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)", "Mozilla/5.0 (compatible; bingbot/2.0)"].every(isCrawler)
    && !["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1", "Mozilla/5.0 (Linux; Android 15) Chrome/130.0 Mobile Safari/537.36 DaumApps/1.0 KAKAOTALK"].some(isCrawler), "검색 로봇 판별이 틀림"); }
if (fails.length) { console.error("✖ check-share-cards 실패:\n - " + fails.slice(0, 20).join("\n - ")); process.exit(1); }
console.log("✔ check-share-cards: 카드 " + keys.length + "종 × " + langs.length + "개 언어, 마스터 " + Object.keys(MASTERS).length + "명의 글, 그림, 주소 연결이 맞는다");
