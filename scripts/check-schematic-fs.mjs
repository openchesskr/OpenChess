#!/usr/bin/env node
/** (v0.6.4) 모식도 전체 화면 보기 — 모식도를 쓰는 트리(도감 오프닝·마스터·업적·스킨 도감과 퍼즐 모식도)가 모두 전체 화면 버튼과 닫기 버튼을 갖는지 검사한다.
 *  새 모식도를 만들면 같은 훅(useSchematicFullscreen)·토글·닫기 버튼·박스 클래스를 붙여야 한다(안 붙이면 이 검사가 실패). */
import { readFileSync } from "node:fs";
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fails = [];
const SITES = [["src/app/dex.jsx", "OpeningSchematic", /className=\{fsv\.boxClass\}/], ["src/app/dexMasters.jsx", "MastersSchematic", /className=\{fsv\.boxClass\}/], ["src/app/puzzle.jsx", "PuzzleSchematic", /fsv\.fs \? " schematic-fs"/], ["src/components/schematicFrame.jsx", "SchematicFrame(업적·스킨)", /className=\{fsv\.boxClass\}/]];
for (const [file, name, boxRe] of SITES) {
  const s = rd(file);
  if (!/useSchematicFullscreen\(\)/.test(s)) fails.push(name + ": useSchematicFullscreen 훅이 없음");
  if (!/<SchematicFsButton fs=\{fsv\.fs\} onToggle=\{fsv\.toggle\}[^>]*\/>/.test(s)) fails.push(name + ": 왼쪽 위 전체 화면/닫기 버튼이 없음");
  if (!boxRe.test(s)) fails.push(name + ": 모식도 박스에 전체 화면 클래스가 붙지 않음");
}
// 모식도(팬·확대 컨트롤이 있는 트리)가 새로 생기면 알린다 — 확대 버튼 호출 수와 전체 화면 토글 수가 같아야 한다.
let zoomSites = 0, toggles = 0;
for (const [file] of SITES) { const s = rd(file); zoomSites += (s.match(/title=\{t\("확대"\)\}/g) || []).length; toggles += (s.match(/<SchematicFsButton /g) || []).length; }
if (zoomSites !== toggles) fails.push("확대 컨트롤이 있는 모식도 " + zoomSites + "곳 중 전체 화면 토글이 있는 곳은 " + toggles + "곳 — 새 모식도에는 SchematicFsButton을 붙일 것");
const css = rd("src/index.css");
if (!/\.schematic-fs-unx\s*\{[^}]*transform:\s*none !important/.test(css)) fails.push("index.css의 .schematic-fs-unx 규칙이 없음");
if (!/\.schematic-fs\s*\{[^}]*position:\s*fixed !important[^}]*inset:\s*0 !important[^}]*z-index:\s*960/.test(css)) fails.push("index.css의 .schematic-fs 규칙이 없거나 전체 화면(fixed·inset 0·z-index 960)이 아님");
if (!/\.schematic-fs-unx\s*\{[^}]*isolation:\s*auto !important/.test(css)) fails.push("index.css의 .schematic-fs-unx가 isolation을 풀지 않음(BUG-292: 하단 탭 줄이 전체 화면 위에 겹침)");
const lib = rd("src/components/schematicFullscreen.jsx");
for (const [re, m] of [[/schematic-fs-unx/, "변형 조상 처리(슬라이드 안에 갇힘 방지)"], [/cs\.isolation === "isolate"/, "isolation 조상 처리(BUG-292)"], [/Escape/, "Esc로 닫기"], [/popstate/, "뒤로가기로 닫기"], [/document\.body\.style\.overflow/, "배경 스크롤 잠금"]]) if (!re.test(lib)) fails.push("schematicFullscreen: " + m + " 없음");
if (fails.length) { console.error("✖ check-schematic-fs 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-schematic-fs: 오프닝·마스터·업적·스킨 도감과 퍼즐 모식도 모두 전체 화면 버튼과 닫기(✕·Esc·뒤로가기)가 있다");
