#!/usr/bin/env node
/** (v0.7.3 재발 방지) 유산 흐름: 만들기는 /review에서만, 마법사·고유 진입 연출은 없다.
 *  ① LegacyManageModal(마법사)이 코드에 다시 생기지 않는다. ② LegacyRevealScreen은 암석판 확대(charge)·기보 타이핑(typing) 없이 곧바로 board로 시작한다.
 *  ③ ReviewPage가 onSaveLegacy로 "유산으로 남기기"를 제공하고(내 수·최선/유일/탁월만), App이 그 핸들러를 연결한다.
 *  실행: node scripts/check-legacy-flow.mjs (prebuild로 자동 실행) */
import fs from "node:fs";
const rd = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const fails = [];
const all = ["src/app/social.jsx", "src/app/profile.jsx", "src/App.jsx", "src/app/review.jsx", "src/app/common.jsx"].map(rd).join("\n");
if (/<LegacyManageModal|function LegacyManageModal/.test(all)) fails.push("유산 마법사(LegacyManageModal)가 다시 생김 — 유산은 /review에서만 만든다");
const prof = rd("src/app/profile.jsx"), player = rd("src/components/legacyPlayer.jsx");
if (!/export function LegacyRevealScreen/.test(player) || !/LegacyRevealScreen[^\n]*legacyPlayer\.jsx/.test(prof)) fails.push("LegacyRevealScreen이 새 재생기(components/legacyPlayer.jsx)에서 다시 내보내지지 않음");
if (/"charge"|"typing"|typingStage|LegacyShatterToken|LegacyProjectorBlock|LegacyLightBoard|legacyMotionPlan|LegacyMotionLayer/.test(prof + player)) fails.push("예전 진입 연출·영사기·기물별 잡기 연출 코드가 다시 들어옴(v0.7.4에서 재생기를 새로 짬)");
if (fs.existsSync(new URL("../src/lib/legacyMotion.js", import.meta.url)) || fs.existsSync(new URL("../src/components/legacyMotion.jsx", import.meta.url))) fails.push("옛 legacyMotion 파일이 다시 생김");
// (v0.8.8, 사용자 요청) 유산 화면은 사이트 디자인(상아색 카드 + 파셋 금색)으로 — /about풍 HUD 부품이나 옛 선 액자·남색 카드로 돌아가지 않는다. 재생 창·링크 페이지·새 게시물 미리보기가 같은 부품을 쓴다.
{ const kit = rd("src/components/legacyKit.jsx"), page = rd("src/app/legacyFeed.jsx"), comp = rd("src/app/postComposer.jsx"), nc = (s) => s.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "");
  const legacyAll = nc(kit + player + page);
  if (/AboutKit|KIT_CSS|useScramble|MONO\b|#20324D|#14213A|BOOTING|KEY MOVE/.test(legacyAll + nc(comp)) || fs.existsSync(new URL("../src/components/legacyFrame.jsx", import.meta.url))) fails.push("유산 화면에 옛 HUD·선 액자·남색 카드가 다시 들어옴 — components/legacyKit.jsx 부품을 쓸 것");
  if (!/<LegacyCard /.test(player) || !/<LegacyCard /.test(page) || !/<LegacyStage>/.test(player) || !/<LegacyStage>/.test(comp)) fails.push("재생 창·공유 링크 페이지·새 게시물 미리보기가 같은 카드(LegacyCard)·보드 칸(LegacyStage)을 쓰지 않음");
  // (v0.8.9, 사용자 요청) 단순한 디자인 유지 — 금색 액자·보석·월계수·명판·자취·조각·어두운 빛무리 배경이 되살아나지 않는다
  if (/LegacyFrame\b|CornerWedges|MoveTrail|LandingBurst|LegacyLaurel|LegacyPlaque|FacetDiamond|radial-gradient/.test(legacyAll)) fails.push("유산·대국 재생 화면에 화려한 장식(액자·보석·월계수·자취·조각·빛무리)이 다시 들어옴");
  // (v0.8.9, 사용자 요청) 해설 — 백 유산은 MILKU, 흑 유산은 KOKOA
  const com = rd("src/components/legacyCommentary.jsx");
  if (!/side === "b" \? "kokoa" : "milku"/.test(com) || !/mecFacts\(/.test(com) || !/<LegacyCommentary /.test(player)) fails.push("유산 해설 말풍선(주인 진영별 마스코트)이 재생기에 연결되지 않음");
  if (/LegacyStoneTile|LegacyBlockDecor|LegacyGuideModal/.test(all)) fails.push("쓰지 않는 옛 유산 타일·안내 창이 다시 생김"); }
const rv = rd("src/app/review.jsx");
if (!/onSaveLegacy/.test(rv) || !/legacyAction/.test(rv)) fails.push("ReviewPage: '유산으로 남기기'(onSaveLegacy/legacyAction)가 없음");
if (!/\["best", "only", "brilliant"\]\.includes\(m\.kind\)/.test(rv)) fails.push("ReviewPage: 유산은 최선·유일·탁월 수에서만 만들 수 있어야 함");
if (!/\(m\.ply % 2 === 0\) !== \(game\.color === "w"\)/.test(rv)) fails.push("ReviewPage: 내가 둔 수에서만 유산을 만들 수 있어야 함");
if (!/fenRoot \|\|/.test((rv.match(/const legacyAction = useMemo[\s\S]*?\n  \}, \[/) || [""])[0])) fails.push("ReviewPage: FEN 시작 대국은 유산 대상에서 빠져야 함");
if (!/onSaveLegacy=\{saveLegacyFromReview\}/.test(rd("src/App.jsx"))) fails.push("App: ReviewPage에 onSaveLegacy를 연결하지 않음");
if (fails.length) { console.error("✗ legacy-flow check 실패:\n" + fails.map((x) => "  " + x).join("\n")); process.exit(1); }
console.log("✓ legacy-flow check: 유산은 /review에서 생성 · 마법사·고유 진입 연출 없음");
