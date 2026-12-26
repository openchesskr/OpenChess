/* (v0.9.1, BUG-332) 그러데이션 글자(backgroundClip: "text")의 바탕은 backgroundImage로 준다.
 *  background로 주면 값이 바뀔 때(티어 승급, 로그인 뒤 티어 갱신) React가 background만 다시 쓰고, 브라우저는 그때 오려내기 설정을
 *  처음 값으로 되돌린다. 그러면 글자는 투명한 채 그러데이션 사각형만 보인다. */
import { readdirSync, readFileSync } from "node:fs";
const root = new URL("../src/", import.meta.url), fails = []; let n = 0;
for (const f of readdirSync(root, { recursive: true })) {
  if (!/\.jsx?$/.test(f)) continue;
  const text = readFileSync(new URL(String(f).replace(/\\/g, "/"), root), "utf8");
  for (const m of text.matchAll(/\bWebkitBackgroundClip: ?"text"|\bbackgroundClip: ?"text"/g)) {
    // 같은 style 객체 안에서만 본다(앞뒤로 가장 가까운 중괄호)
    let d = 0, a = m.index, b = m.index;
    for (; a > 0; a--) { if (text[a] === "}") d++; else if (text[a] === "{" && d-- === 0) break; }
    for (d = 0; b < text.length; b++) { if (text[b] === "{") d++; else if (text[b] === "}" && d-- === 0) break; }
    const style = text.slice(a, b); n++;
    if (/\bbackground:/.test(style) || !/\bbackgroundImage:/.test(style)) fails.push("src/" + f + ":" + text.slice(0, m.index).split("\n").length);
  }
}
if (!n) fails.push("그러데이션 글자를 하나도 찾지 못함(검사 식 확인)");
if (fails.length) { console.error("✖ check-gradient-text: 그러데이션 글자의 바탕은 background가 아니라 backgroundImage로 쓴다(BUG-332)\n  " + [...new Set(fails)].join("\n  ")); process.exit(1); }
console.log("✔ check-gradient-text: 그러데이션 글자 " + n + "곳 모두 backgroundImage 사용");
