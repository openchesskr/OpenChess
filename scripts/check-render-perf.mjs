// (v0.8.0, BUG-206) 분석 탭 렉 재발 방지 — prebuild.
// 휴대폰 분석 탭에서 수를 두면 보드가 잠깐 사라질 만큼 밀리던 원인을 구조로 막는다.
//  ① useMergedMoves(analysis.jsx)의 후보 수 평가(live)는 queueLive로 모아서만 반영한다 — 엔진 진행 줄마다 setMoves를 부르면
//     분석 탭 전체(보드·수 블록)가 초당 10번 넘게 다시 그려진다.
//  ② 엔진 평가·라인 스트리밍(mkThr)은 공용 박자(onTick)에 올린다 — 각자 타이머를 쓰면 한 번 그릴 것을 여러 번에 나눠 그린다.
//  ③ PieceGlyph는 React.memo — 보드가 다시 그려져도 바뀌지 않은 기물 32개를 다시 그리지 않는다.
//  ④ 렌더마다 도는 layout effect에서 레이아웃 값(scrollHeight·offsetWidth 등)을 읽지 않는다: 의존성에 children(매번 새 JSX)을 둔
//     useLayoutEffect는 금지. 넘침·폭 재기는 ResizeObserver 알림 안에서(ClampText·KeywordScroll·MarqueeText).
// (v0.8.2, BUG-234·235) 수를 둘 때마다 렉·깜빡임(휴대폰) 재발 방지:
//  ⑤ 숫자 카운트업은 CountUpText(글자만 직접 바꿈) — 프레임마다 setState하는 useCountUp은 분석 탭 전체를 초당 60번 다시 그렸다.
//  ⑥ 수 블록은 MoveTileItem(React.memo + tileSig) — 엔진 박자마다 블록 수십 개를 통째로 다시 그리지 않는다.
//  ⑦ fmtFull은 만들어 둔 Intl.NumberFormat을 재사용(toLocaleString은 부를 때마다 포맷터를 새로 만든다).
//  ⑧ 새 포지션 목록은 startTransition으로 늦게 넣고(movesKey), 그 사이(stale)엔 이전 목록에서 나온 값을 쓰지 않는다.
//  ⑨ 배경(GeoBackdrop)은 배경 div 안에 — 따로 fixed로 두면 그 위 요소들이 전부 별도 합성 레이어로 올라가 휴대폰 GPU 메모리가 넘쳐 깜빡였다.
//  ⑩ 화면 밖 페이지(oc-paused)의 장식 애니메이션은 끈다. SequenceBar의 스크롤 위치 읽기는 requestAnimationFrame 안에서.
// (v0.8.4, 사용자 제보: 휴대폰 분석 탭에서 수를 둘수록 렉) 휴대폰(좁은 화면, 수 블록 창 꺼짐)에서는
//  ⑪ 수 블록을 framer-motion FadeIn(등장 트윈 + layout 측정) 대신 CSS 등장(.oc-tile-in)으로 그린다 — 블록 수십 개가 각자 레이아웃을 잰다.
//  ⑫ 터치 기기(pointer: coarse)는 엔진 라인 갱신 간격을 넓힌다(엔진과 그리기가 같은 CPU를 나눠 쓴다).
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (f) => readFileSync(path.join(ROOT, f), "utf8");
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };

const an = read("src/app/analysis.jsx");
const hookStart = an.indexOf("function useMergedMoves(");
const hookEnd = an.indexOf("\nfunction ", hookStart + 10);
const hook = an.slice(hookStart, hookEnd > 0 ? hookEnd : undefined);
ok(hookStart > 0, "useMergedMoves를 찾지 못함");
ok(/const queueLive = useCallback\(/.test(hook) && /const onTick = useCallback\(/.test(hook), "useMergedMoves에 queueLive·onTick(모아서 반영) 없음");
ok(!/setMoves\(\(prev\) => prev\.map\(\(\w+\) => [^\n]*\blive: /.test(hook), "useMergedMoves에서 후보 수 평가(live)를 setMoves로 바로 반영함 — queueLive(key, {수: 값})로 모아서 반영할 것");
ok(/const mkThr = \(fn\) => \{[^\n]*onTick\(/.test(hook), "엔진 평가·라인 스트리밍(mkThr)이 공용 박자(onTick)를 쓰지 않음");
ok(!/\bthrottled\(/.test(an.replace(/\/\/[^\n]*/g, "")), "analysis.jsx에 각자 타이머를 쓰는 throttled()가 다시 생김 — onTick을 쓸 것");

// ⑤~⑧
ok(!/\buseCountUp\(/.test(an), "analysis.jsx에 useCountUp(프레임마다 setState)이 다시 생김 — CountUpText를 쓸 것");
ok(/export function CountUpText\(/.test(an) && /el\.textContent = /.test(an), "CountUpText(글자를 직접 바꾸는 카운트업)가 없음");
ok(/const MoveTileItem = React\.memo\(/.test(an) && /export function tileSig\(/.test(an) && /<MoveTileItem /.test(an), "수 블록이 MoveTileItem(React.memo + tileSig)으로 그려지지 않음");
ok(!/shown\.map\(\(m, i\) => <FadeIn[^\n]*<MoveTile /.test(an), "수 블록을 memo 없이 바로 그림 — MoveTileItem을 쓸 것");
const cm = read("src/app/common.jsx");
ok(/const FMT_FULL = [^\n]*new Intl\.NumberFormat\(/.test(cm) && /export function fmtFull\([^\n]*FMT_FULL\.format\(/.test(cm), "fmtFull이 만들어 둔 Intl.NumberFormat을 재사용하지 않음");
ok(/const \[movesKey, setMovesKey\] = useState\(key\);/.test(hook) && /const stale = movesKey !== key;/.test(hook), "useMergedMoves에 movesKey/stale(어느 포지션의 목록인지) 없음");
ok(/startTransition\(\(\) => \{\s*setMovesKey\(key\);/.test(hook), "새 포지션 목록 넣기가 startTransition 밖에 있음(수를 둔 클릭 하나에 목록 다시 그리기까지 다 끼어 보드가 늦게 바뀜)");
ok(/if \(stale\) return tiledRef\.current;/.test(hook), "tiled가 이전 포지션 목록을 새 수순으로 다시 채점함(stale 가드 없음)");
ok(/const fallbackEval = useMemo\(\(\) => \{\s*if \(stale\) return null;/.test(hook), "fallbackEval이 이전 포지션 목록으로 평가를 만듦(stale 가드 없음)");
ok(/if \(stale\) return;[^\n]*\n\s*let cur = moves;/.test(hook), "엔진 effect가 이전 포지션 목록을 새 포지션 수로 보충함(stale 가드 없음)");
ok(/movesStale: stale/.test(hook) && /if \(movesStale\) return;[^\n]*\n\s*moves\.forEach/.test(an) && /if \(movesStale\) return \[\];/.test(an), "AnalysisTab의 등급 고정·화살표에 movesStale 가드 없음");
// ⑨⑩
const app = read("src/App.jsx");
ok(/zIndex: -2[^\n]*><GeoBackdrop \/><\/div>/.test(app), "GeoBackdrop이 배경 div 밖에 따로 있음(합성 레이어 폭증)");
const sh = read("src/app/shell.jsx");
ok(!/position: "fixed"[^\n]*zIndex: -1/.test(sh.slice(sh.indexOf("GeoBackdrop"), sh.indexOf("GeoBackdrop") + 3000)), "GeoBackdrop svg가 다시 fixed + 음수 z-index");
ok(/\.oc-paused :is\(\[class\^="gx-"\][^\n]*animation: none !important/.test(read("src/index.css")), "index.css에 화면 밖 페이지 장식 애니메이션 끄기(.oc-paused) 규칙 없음");
const sbI = cm.indexOf("const curSpanRef = useRef(null);");
ok(sbI > 0 && /useEffect\(\(\) => \{\s*const raf = requestAnimationFrame\(/.test(cm.slice(sbI, sbI + 1200)), "SequenceBar 자동 스크롤이 effect 안에서 바로 위치를 읽음(강제 레이아웃) — requestAnimationFrame 안에서 읽을 것");

// (v0.8.3, 사용자 요청: 분석 탭에서 수를 빠르게 넘겨도 렉 없이) 이전/다음/기보 점프는 startTransition으로 그리고(연타 시 낡은 그리기는 버림),
//  다음 클릭은 아직 화면에 안 나온 대기 수순(navQueueRef) 기준으로 계산해야 연타 횟수가 정확히 반영된다.
{
  const jI = an.indexOf("const navCommit = ("); const navBody = an.slice(jI, an.indexOf("const reset = () =>", jI));
  ok(jI > 0 && /startTransition\(\(\) => \{ setSans\(nSans\)/.test(navBody), "분석 탭 수 넘김(navCommit)이 startTransition 없이 바로 그림 — 연타하면 클릭이 밀림");
  ok(/const jumpTo = \(ply\) => \{\s*const \{ sans: bSans, future: bFuture \} = navBase\(\);/.test(navBody) && /const back = \(\) => jumpTo\(navBase\(\)\.sans\.length - 1\)/.test(navBody) && /const fwd = \(\) => \{\s*const \{ sans: bSans, future: bFuture \} = navBase\(\);/.test(navBody), "이전/다음/점프가 대기 수순(navBase) 대신 화면의 sans 기준 — 연타 횟수가 사라짐");
  ok(!/\bsetSans\(\[\.\.\.sans|setSans\(sans\.slice/.test(navBody), "수 넘김 함수 안에서 화면의 sans로 직접 setSans");
}
ok(/layoutId="oc-tab-ind" layoutDependency=\{tab\}/.test(app), "하단 탭 표시(oc-tab-ind)에 layoutDependency 없음 — 수 하나 넘길 때마다 framer-motion이 레이아웃을 다시 잼");
ok(/const LOCAL_SAVE_MS = \d+;/.test(app) && /setTimeout\(flushLocalSave, LOCAL_SAVE_MS\)/.test(app), "기기 저장이 수 하나마다 바로 JSON 직렬화(모아서 저장 안 함)");

// ⑪⑫
{
  const ti = an.indexOf("const MoveTileItem = React.memo("); const tBody = an.slice(ti, an.indexOf("\n}, (a, b) =>", ti));
  ok(/if \(narrow\) return <div className="oc-tile-in"/.test(tBody), "좁은 화면 수 블록이 CSS 등장(.oc-tile-in) 대신 FadeIn(framer layout)으로 그려짐");
  ok(/<MoveTileItem [^\n]*narrow=\{!tileWindowOn\}/.test(an) && /TILE_PROPS = \[[^\]]*"narrow"/.test(an), "MoveTileItem에 narrow(=!tileWindowOn)가 전달·비교되지 않음");
  const css = read("src/index.css");
  ok(/@keyframes ocTileIn\b/.test(css) && /\.oc-tile-in \{ animation: ocTileIn/.test(css), "index.css에 .oc-tile-in 등장 애니메이션 없음");
  const pm = read("src/lib/perfMode.js");
  ok(/matchMedia\("\(pointer: coarse\)"\)/.test(pm) && /export const engineLineGapMs = \(\) => \(coarse \?/.test(pm), "perfMode.engineLineGapMs가 터치 기기에서 간격을 넓히지 않음");
}

const pc = read("src/components/pieces.jsx");
ok(/export const PieceGlyph = React\.memo\(/.test(pc), "PieceGlyph가 React.memo가 아님(보드가 다시 그려질 때 기물 32개를 매번 다시 그림)");

function* walk(d) { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) yield* walk(p); else if (/\.jsx?$/.test(e.name)) yield p; } }
for (const f of walk(path.join(ROOT, "src"))) {
  const src = readFileSync(f, "utf8"); const rel = path.relative(ROOT, f).split(path.sep).join("/");
  const re = /useLayoutEffect\(\(\) => \{/g; let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 1;
    for (; i < src.length && depth > 0; i++) { if (src[i] === "{") depth++; else if (src[i] === "}") depth--; }
    const after = src.slice(i, i + 80);
    const deps = (after.match(/^\s*,\s*\[([^\]]*)\]/) || [])[1];
    const body = src.slice(m.index, i);
    const line = src.slice(0, m.index).split("\n").length;
    if (deps != null && /\bchildren\b/.test(deps)) fails.push(`${rel}:${line} useLayoutEffect 의존성에 children — 매 렌더마다 실행된다(레이아웃 읽기는 ResizeObserver로)`);
    if (deps == null && /\b(scrollHeight|scrollWidth|offsetWidth|offsetHeight|getBoundingClientRect)\b/.test(body)) fails.push(`${rel}:${line} 의존성 없는 useLayoutEffect에서 레이아웃 값을 읽음 — 렌더마다 강제 레이아웃`);
  }
}
for (const [f, name] of [["src/app/analysis.jsx", "function ClampText("], ["src/components/keywordScroll.jsx", "export function KeywordScroll("], ["src/components/keywordScroll.jsx", "export function MarqueeText("]]) {
  const s = read(f); const i = s.indexOf(name); const body = s.slice(i, s.indexOf("\n}\n", i));
  ok(i > 0 && /new ResizeObserver\(/.test(body) && !/useLayoutEffect\(/.test(body), `${name.replace(/^export /, "")}: 넘침·폭 재기는 ResizeObserver 알림 안에서만(useLayoutEffect에서 바로 읽지 말 것)`);
}

// ⑬ (v0.8.6, BUG-260) 수를 둔 직후(칠하기 전) 추가 작업 막기
{
  const el = read("src/components/engineLines.jsx"); const ei = el.indexOf("function EngineLineRow"); const eb = el.slice(ei, el.indexOf("\n}\n", ei));
  ok(ei > 0 && /new ResizeObserver\(\(\) => \{\s*if \(reset\)/.test(eb), "EngineLineRow: 포지션이 바뀔 때 scrollLeft 초기화·폭 재기를 effect에서 바로 하지 말고 ResizeObserver 알림 안에서");
  const si = an.indexOf("const stampQ = useCallback("); const sb = an.slice(si, an.indexOf("}, [", si));
  ok(si > 0 && !/evalMoveKind\(/.test(sb), "stampQ가 evalMoveKind를 부름 — 마지막 수 재평가 effect와 엔진 채점이 두 번 돈다");
  const cm = read("src/app/common.jsx");
  ok(/const \[fxKey, setFxKey\] = useState\(lastQKey\);/.test(cm), "Board 수 이펙트를 렌더 중 상태 조정(fxKey) 대신 layout effect로 다시 설정함(칠하기 전 커밋 추가)");
  const gr = read("src/app/growth.jsx");
  ok(/export const GrowthPanel = memo\(GrowthPanelView, growthPanelPropsEqual\);/.test(gr), "GrowthPanel이 memo가 아님 — 분석 탭에서 수를 둘 때마다 성장 분석 패널 전체를 다시 그림");
  const mk = read("src/lib/moveKeywords.js");
  ok(/const _factCache = new WeakMap\(\);/.test(mk) && /boardFacts\(board, san, color, ply\)/.test(mk), "autoMoveKeywords의 보드 계산(boardFacts) 캐시 없음 — 같은 포지션의 수 키워드를 매번 다시 계산");
}

if (fails.length) { console.error("✘ check-render-perf:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-render-perf: 후보 수 평가 모아서 반영·공용 박자, PieceGlyph memo, 렌더마다 강제 레이아웃 없음, 카운트업·수 블록 memo·좁은 화면 CSS 등장·터치 기기 엔진 간격·목록 전환 가드·배경 레이어, 수 둔 직후 엔진 줄 강제 레이아웃·중복 채점 없음, 성장 패널 memo");
