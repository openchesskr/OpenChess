#!/usr/bin/env node
/** (v0.7.5, 사용자 요청) 파셋 아이콘 규칙 검사 — 직접 그리는 아이콘·장식은 마스터 대국 승자 왕관(app/analysis.jsx CrownIcon) 수준의 면 분할 명암으로 그린다.
 *  규칙 전문: CLAUDE.md "아이콘·디자인 요소 규칙", 부품: src/components/facetIcons.jsx
 *  · 등록된 아이콘 구역(아래 ZONES)에는 윤곽선(stroke) 그리기가 없어야 한다 — 모양은 채운 면으로만
 *  · 각 구역은 면 분할 부품(facetIcons.jsx)을 쓰거나, 스스로 3톤 이상의 면을 가진다
 *  · CLAUDE.md에 규칙이 남아 있다
 *  새로 그리는 아이콘은 facetIcons.jsx에 부품으로 넣거나, 그린 함수를 ZONES에 등록할 것.
 *  npm run build 전에 prebuild로 자동 실행된다. 실행: node scripts/check-facet-icons.mjs
 */
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fails = [];
// [파일, 구역 시작 표지, 구역 끝 표지(없으면 파일 끝)]
const ZONES = [
  ["src/components/facetIcons.jsx", null, null],
  ["src/components/ocIcons.jsx", null, null],
  ["src/components/pieceIcons.jsx", null, null],
  ["src/components/modeHero.jsx", null, null],
  ["src/components/modeIcons.jsx", null, null],   // (v0.8.1) 플레이 모드 아이콘(미니게임 4종 다시 디자인)
  ["src/components/botTierButton.jsx", null, null],
  ["src/lib/posterArt.js", null, null],   // (v0.9.8) 시작 화면과 링크 카드의 포스터 그림
  ["src/app/startTour.jsx", null, null],   // (v0.9.8) 튜토리얼 판의 기물
  ["src/components/attendCelebration.jsx", null, null],   // (v0.8.4) 하루 첫 접속 출석 애니메이션: 큰 파셋 불꽃·불티·요일 칸
  ["src/components/dexCardKit.jsx", "export function CardEmblem(", "\n}\n"],   // (v0.7.9) 마스터 상세 카드 엠블럼
  ["src/app/lessons.jsx", "function GlyphChip(", "\n}\n"],
  ["src/app/lessons.jsx", "const CALC_DIGITS = [", "export function GradeBadge("],   // (v0.8.1) 8단계 숫자 아이콘(7분할 숫자 면)   // (v0.7.9) 레슨 아이콘 배지 바탕   // (v0.7.5) 사이트 전체 UI 아이콘 세트(예전 lucide 대체)
  ["src/components/titleEmblems.jsx", "const FacetSquare", "// 그림자(검정 단색"],
  ["src/app/analysis.jsx", "function CrownIcon(", "\n}\n"],
  ["src/app/play.jsx", "function MgCrosshair(", "\n}\n"],
  ["src/app/play.jsx", "function MatchmakingScreen(", "\n}\n"],   // (v0.8.1) 매칭 화면 — 나·VS·상대 자리 기물, 파동(채운 원)
  ["src/components/deckmateAnim.jsx", "export function DeckCardFace(", "\n}\n"],
  ["src/components/deckmateAnim.jsx", "export function DeckCardBack(", "\n}\n"],
  ["src/components/deckmateAnim.jsx", "export function DeckSpecialFace(", "\n}\n"],   // (v0.8.9) 데크메이트 승진·캐슬링 카드
  ["src/components/deckmateCards.jsx", null, null],   // (v0.9.0) 데크메이트 구분·조커·오프닝·공격 카드, 금지·잠금 표시, 시간 역행 시계
  ["src/components/deckmateAnim.jsx", "function DeckCorner(", "\n}\n"],   // (v0.9.0) 일반 카드 좌상단 아이콘
  ["src/components/deckmateAnim.jsx", "export function DeckCardSlot(", "\n}\n"],
  ["src/app/dexMasters.jsx", "function Laurel(", "\n}\n"],
  ["src/app/common.jsx", "export function SeriesGlyph(", "</svg>"],   // 뒤따르는 lucide 아이콘은 예외
  ["src/app/common.jsx", "{/* 양옆 끝 마름모", "</div>\n      )}"],
  ["src/app/lessons.jsx", "{/* 노리는 칸:", "</svg>"],
  ["src/app/growthHome.jsx", "function GoldDivider(", "</svg>"],   // (v0.7.7) 분석 탭 보드 분석·성장 분석 사이 금색 구분선의 보석
  ["src/app/growthMotion.jsx", "function StateNode(", "\n}\n"],
  ["src/app/puzzlePath.jsx", "function LevelPlayer(", "\n}\n"],   // (v0.8.8) 문제 진행 보석. 장 표지·단계 아이콘은 레슨과 같은 LessonIcon(위 GlyphChip, pieceIcons)
  ["src/app/dailyQuest.jsx", "function QuestRewardTrack(", "\n}\n"],   // (v0.8.8) 일일 퀘스트 보상 길의 보석 마디
  ["src/app/dailyPuzzle.jsx", "function DailyGems(", "const fmtDate"],
  ["src/components/introArrows.jsx", null, null],   // (v0.8.5) 도감 시작 연출: 칩 둘레 방향 화살표(FacetArrow 부품)   // (v0.8.5) 일일 퍼즐 전용 화면: 찾을 수 진행 보석·완료 왕관
  ["src/components/AboutKit.jsx", "function DriftShape(", "\n}\n"],   // (v0.7.8) /about 배경에 떠오르는 파셋 기물·보석·방패
  ["src/AboutPage.jsx", "function Diamond(", "\n}\n"],
  ["scripts/build-move-badges.mjs", null, null],   // (v0.9.5) 수 등급 십각형 배지와 기호(public/move-badges, public/move-fx)
  ["src/lib/storeArt.js", null, null],   // (v0.9.3) 앱 아이콘 나이트와 대표 이미지 타일
];
let n = 0;
for (const [file, from, to] of ZONES) {
  const src = read(file);
  let body = src;
  if (from) { const i = src.indexOf(from); if (i < 0) { fails.push(file + ": 아이콘 구역 '" + from + "'을 찾지 못함(이름을 바꿨다면 이 스크립트도 고칠 것)"); continue; } const j = to ? src.indexOf(to, i + from.length) : -1; body = src.slice(i, j < 0 ? undefined : j + to.length); }
  n++;
  // 이음매 메움(맞닿은 면 사이 실틈을 바탕색으로 덮는 것)은 윤곽선이 아니므로 뺀다: stroke={base} strokeWidth={SEAM}
  const code = body.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "").replace(/stroke=\{base\} strokeWidth=\{SEAM\}/g, "").replace(/fill="\$\{f\}" stroke="\$\{f\}" stroke-width="\.8"/g, "");
  if (/\bstroke(Width)?=|\bstroke:/.test(code)) fails.push(file + " (" + (from || "전체") + "): 윤곽선(stroke)으로 그린 부분이 있음 — 채운 면(fill)으로 바꿀 것");
  const usesKit = /Facet[A-Z]\w*|facetRamp|leafHalves|taperedStem|FACET_GOLD|GOLD(_FACET)?\.\w+|\bgem\(|\bplate\(/.test(code) || /import \{[^}]*\bpiece\b[^}]*\} from "(?:\.\/|\.\.\/lib\/)storeArt\.js"/.test(code);   // storeArt의 piece: 왼쪽 밝은 면, 오른쪽 어두운 면으로 나눈 포스터 기물
  const tones = new Set((code.match(/fill=\{?"(#[0-9A-Fa-f]{6})"|'(#[0-9A-Fa-f]{6})'/g) || []).map((x) => x.slice(-8, -1)));
  if (!usesKit && tones.size < 3 && file !== "src/components/facetIcons.jsx") fails.push(file + " (" + from + "): 면 분할 부품도, 3톤 이상의 면도 없음");
}
// UI 아이콘은 OpenChess 세트(components/ocIcons.jsx)만 쓴다 — lucide 같은 범용 선 아이콘은 브랜드 로고(YouTube·Instagram) 말고는 들이지 않는다
{
  const { readdirSync, statSync } = await import("node:fs");
  const walk = (d) => readdirSync(d).flatMap((f) => { const p = d + "/" + f; return statSync(p).isDirectory() ? walk(p) : /\.(jsx?|tsx?)$/.test(f) ? [p] : []; });
  const root = new URL("../src", import.meta.url).pathname;
  for (const f of walk(root)) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*"lucide-react"/g)) {
      const bad = m[1].split(",").map((x) => x.trim().split(/\s+as\s+/)[0]).filter((x) => x && !["Youtube", "Instagram"].includes(x));
      if (bad.length) fails.push(f.slice(root.length - 3) + ": lucide 아이콘 " + bad.join(", ") + " — components/ocIcons.jsx에 파셋 아이콘으로 그려 넣고 거기서 가져올 것");
    }
    if (/from\s*"lucide-react\/|import\s*\*\s*as\s*\w+\s*from\s*"lucide-react"/.test(src)) fails.push(f.slice(root.length - 3) + ": lucide 아이콘을 통째로/경로로 가져옴");
  }
}
// (v0.7.6, 사용자 요청) 연두색 리뷰 버튼은 예외 — chess.com 리뷰 버튼을 벤치마킹한 예전 모양(둥근 단색 별)을 유지한다. 파셋 Star로 다시 바꾸지 말 것.
{ const ui = read("src/components/uiPrimitives.jsx"), bj = (ui.match(/export function BestMoveJumpButton[\s\S]*?\n\}\n/) || [""])[0];
  if (!/<ReviewStar /.test(bj) || /<Star /.test(bj) || !/strokeLinejoin="round"/.test(ui)) fails.push("BestMoveJumpButton: 연두색 리뷰 버튼은 예전 모양(ReviewStar: 둥근 단색 별)이어야 함 — 아이콘 규칙 예외(사용자 요청)"); }
if (!/## 아이콘·디자인 요소 규칙/.test(read("CLAUDE.md"))) fails.push("CLAUDE.md에 '아이콘·디자인 요소 규칙' 절이 없음");
if (fails.length) { console.error("✗ check-facet-icons 실패 (" + fails.length + "건)\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-facet-icons: 아이콘 구역 " + n + "곳이 윤곽선 없이 면 분할 명암으로 그려져 있고, UI 아이콘은 모두 OpenChess 세트(lucide는 브랜드 로고만)");
