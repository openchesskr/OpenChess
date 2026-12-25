#!/usr/bin/env node
/** (BUG-318) tx()는 글자가 아니라 화면 조각(React 요소)을 돌려준다. 문자열에 더하거나 title 같은 HTML 속성에 넣으면
 *  화면에 "[object Object]"가 나오므로, 그런 자리에서는 t()를 쓰게 한다. */
import { readFileSync, readdirSync, statSync } from "node:fs";
const ROOT = new URL("..", import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((f) => { const p = d + "/" + f; return statSync(p).isDirectory() ? walk(p) : /\.jsx?$/.test(p) ? [p] : []; });
export function badTx(s) {
  const out = [];
  for (const m of s.matchAll(/\btx\(/g)) {
    let i = m.index + 3, depth = 1, q = null;
    for (; i < s.length && depth; i++) {
      const c = s[i];
      if (q) { if (c === "\\") i++; else if (c === q) q = null; }
      else if (c === '"' || c === "'" || c === "`") q = c;
      else if (c === "(") depth++; else if (c === ")") depth--;
    }
    const before = s.slice(0, m.index), attr = /\b(title|aria-[a-z]+|placeholder|alt)=\{\s*$/.exec(before.slice(-40));
    let why = null;
    if (/^\s*\+(?!\+)/.test(s.slice(i, i + 12)) || /[^+]\+\s*$/.test(before.slice(-12))) why = "문자열에 더함";
    else if (attr) { const tag = /<([A-Za-z][\w.]*)[^<]*$/.exec(before); if (attr[1] !== "title" || (tag && /^[a-z]/.test(tag[1]) && !tag[1].includes("."))) why = attr[1] + " 속성에 넣음"; }
    if (why) out.push({ line: before.split("\n").length, why });
  }
  return out;
}
// 검사기 자신 확인: 고치기 전 두 모양을 잡고, 올바른 모양은 지나친다
if (badTx('x ? tx("깊이 {0}", d || "–") + ", "').length !== 1 || badTx('<div title={tx("{0}판", n)}>').length !== 1 || badTx('<Head title={tx("{0} 스킨", n)} /><b>{tx("{0}판", n)}</b>').length) { console.error("✖ check-tx-usage: 검사기가 잘못됨"); process.exit(1); }
const fails = walk(ROOT + "src").filter((f) => !f.includes("/i18n")).flatMap((f) => badTx(readFileSync(f, "utf8")).map((b) => f.slice(ROOT.length) + ":" + b.line + " tx()를 " + b.why + " → t()를 쓸 것"));
if (fails.length) { console.error("✖ check-tx-usage 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-tx-usage: tx() 결과를 문자열이나 HTML 속성에 넣는 곳 없음(BUG-318)");
