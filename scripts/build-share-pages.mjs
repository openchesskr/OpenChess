/** (v0.9.4) 빌드 뒤 마지막 단계(Vercel의 buildCommand). 언어와 카드마다 미리보기 정보를 넣은 dist/share/<언어>/<카드>.html을 만든다. 마스터는 dist/share/<언어>/master/<선수>.html.
 *  어떤 주소로 어떤 파일을 줄지는 vercel.json rewrites가 정한다(share/cards.mjs의 ROUTES에서 만들고 check-share-cards가 맞는지 본다).
 *  dist/index.html은 지운다. Vercel은 있는 파일을 rewrites보다 먼저 주므로, 남겨 두면 첫 화면(/)만 언어를 가리지 못한다.
 *  앱 빌드(build:app)와 로컬 미리보기는 index.html이 필요하므로 이 단계를 거치지 않는다. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { CARDS, SHARE_LANGS } from "../share/cards.mjs";
import { masterPage, sharePage, sitemap } from "./lib/sharePages.mjs";
import { MASTERS } from "./lib/shareMasters.mjs";
const dist = process.argv[2] || "dist", html = readFileSync(dist + "/index.html", "utf8"); let n = 0;
for (const l of Object.keys(SHARE_LANGS)) { mkdirSync(`${dist}/share/${l}`, { recursive: true }); for (const k of Object.keys(CARDS)) { writeFileSync(`${dist}/share/${l}/${k}.html`, sharePage(html, k, l)); n++; } }
for (const l of Object.keys(SHARE_LANGS)) { mkdirSync(`${dist}/share/${l}/master`, { recursive: true }); for (const s of Object.keys(MASTERS)) { writeFileSync(`${dist}/share/${l}/master/${s}.html`, masterPage(html, s, l)); n++; } }
writeFileSync(dist + "/sitemap.xml", sitemap());   // (v0.9.8, BUG-394)
rmSync(dist + "/index.html");
console.log("✔ build-share-pages: 링크 미리보기 페이지 " + n + "개");
