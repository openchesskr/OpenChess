#!/usr/bin/env node
/** (v0.8.1, 사용자 요청 · 개발 규칙) 웹사이트 화면 글자에 가운뎃점(U+00B7)과 줄표(U+2014)를 쓰지 않는다.
 *  - 검사 대상: src/ 아래 .js/.jsx의 문자열·JSX 글자(주석은 제외), 번역 파일(src/lib/i18n/*.js·dev-only.json), 레슨 대화 원본(scripts/lessonTalk/*.json)
 *  - 대신 쓸 것: 나열은 쉼표(일본어·중국어는 、), 설명을 잇는 줄표는 쌍점(:)이나 쉼표, 범위·대결은 하이픈(-), 빈 값 표시는 하이픈(-), 글머리는 "- "
 *  - 코드에서 그 글자를 꼭 다뤄야 하면(입력 정규화 등) 이스케이프(·, —)로 쓴다. 규칙은 README "개발 규칙"에 있다.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("..", import.meta.url).pathname;
const BAD = /[·—]/;
const fails = [];
function walk(dir, out = []) {
  for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); }
  return out;
}
// 주석을 뺀 영역(코드·문자열)만 돌려준다
function visible(src) {
  let out = "", i = 0; const n = src.length;
  while (i < n) {
    if (src.startsWith("//", i) && !(i > 0 && (src[i - 1] === ":" || src[i - 1] === "\\"))) { const j = src.indexOf("\n", i); i = j < 0 ? n : j; continue; }
    if (src.startsWith("/*", i)) { const j = src.indexOf("*/", i + 2); i = j < 0 ? n : j + 2; continue; }
    const c = src[i];
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < n && src[j] !== c && !(c !== "`" && src[j] === "\n")) j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    out += c; i++;
  }
  return out;
}
const lineOf = (s, i) => s.slice(0, i).split("\n").length;
for (const p of walk(ROOT + "src")) {
  const rel = p.slice(ROOT.length);
  let text;
  if (/\.(js|jsx)$/.test(p)) text = visible(readFileSync(p, "utf8"));
  else if (rel === "src/lib/i18n/dev-only.json") text = readFileSync(p, "utf8");
  else continue;
  const m = BAD.exec(text);
  if (m) { const i = m.index; fails.push(rel + " (대략 " + lineOf(text, i) + "줄): …" + text.slice(Math.max(0, i - 30), i + 20).replace(/\n/g, " ") + "…"); }
}
// 검색 결과·링크 미리보기에 보이는 index.html 메타 설명
{ const s = readFileSync(ROOT + "index.html", "utf8"), m = BAD.exec(s); if (m) fails.push("index.html: …" + s.slice(Math.max(0, m.index - 30), m.index + 20) + "…"); }
for (const f of readdirSync(ROOT + "scripts/lessonTalk").filter((x) => x.endsWith(".json"))) {
  const s = readFileSync(ROOT + "scripts/lessonTalk/" + f, "utf8"), m = BAD.exec(s);
  if (m) fails.push("scripts/lessonTalk/" + f + ": …" + s.slice(Math.max(0, m.index - 30), m.index + 20) + "…");
}
if (fails.length) {
  console.error("✗ check-no-middot: 화면 글자에 가운뎃점(U+00B7)이나 줄표(U+2014)가 있음. 쉼표, 쌍점, 하이픈으로 바꿀 것(README 개발 규칙)\n  " + fails.join("\n  "));
  process.exit(1);
}
console.log("✔ check-no-middot: 화면 글자(문자열, JSX, 번역, 레슨 대화)에 가운뎃점과 줄표가 없다");
