// (v0.8.8, 사용자 요청) 회로 모식도 공용 틀 — 업적·스킨 도감이 오프닝·마스터 도감과 같은 모습·같은 조작으로 보이게 하는 한 벌.
//  같은 것: 격자 바탕·박스 높이(useFitPanelHeight), 가운데 회로 칩(누르면 회로에 전류), 시작 연출과 칩 둘레 방향 화살표(lib/treeIntro.js), 끌기·휠·핀치·배율 단계(25%p),
//   전체 화면, 검색 줄과 되돌리기 버튼, 블록을 누르면 칩에서 이어지는 금색 점선, 찾아가기 연출, 돌아오면 보던 위치·배율 그대로(탭 메모리), 카드는 박스 안에서만(lib/schematicCard.js).
//  배치는 lib/dexSmallLayouts.js가 만들고(칩 중심 = 원점), 블록 모양은 renderNode가 그린다.
import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useImperativeHandle } from "react";
import { T } from "../lib/theme.js";
import { t } from "../lib/i18n.js";
import { SITE_FONT } from "./engineLines.jsx";
import { Cpu, RotateCcw } from "./ocIcons.jsx";
import { SCHEMATIC_DRAG_MULT, SCHEMATIC_ELECTRIC, SCHEMATIC_SELECT_GOLD, SCHEMATIC_SELECT_GLOW, DEX_ELECTRIC_FLOW_SPEED, SCHEMATIC_ZOOM_LABEL_BASE, SCHEMATIC_ZOOM_STEP, snapSchematicZoom, clampSchematicPan, anchoredZoomPan, schematicZoomLabel } from "../lib/schematicGeometry.js";
import { SCHEM_CARD, wheelOnCard, cardArea, packView, unpackView, trimPolyStart, polyLen, polyPrefix, CHIP_CLEAR } from "../lib/schematicCard.js";
import { useFitPanelHeight } from "../lib/dexPanel.js";
import { readTabMemoryThisLoad, writeTabMemory } from "../lib/tabMemory.js";
import { createLayerHint } from "../lib/layerHint.js";
import { INTRO_FROM, INTRO_HOLD_MS, INTRO_ZOOM_MS, INTRO_CLOSE, INTRO_GO_MS, introDelay, introEase, introReach } from "../lib/treeIntro.js";
import { IntroDirArrows } from "./introArrows.jsx";
import { useSchematicFullscreen, SchematicFsButton } from "./schematicFullscreen.jsx";
import { SearchResultRow, searchDropStyle } from "./searchResultRow.jsx";
import { playSfx } from "../lib/prefs.js";

export const SCHEM_BG = "repeating-linear-gradient(45deg, rgba(196,154,80,.09) 0, rgba(196,154,80,.09) 1px, transparent 1px, transparent 26px), repeating-linear-gradient(-45deg, rgba(196,154,80,.09) 0, rgba(196,154,80,.09) 1px, transparent 1px, transparent 26px), #FBF5E8";
const O = { x: 0, y: 0 };
const ptsAttr = (pts) => pts.map((q) => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" ");

/** 카드가 놓일 수 있는 영역(박스 좌표)을 박스 크기·페이지 스크롤에 맞춰 돌려준다. */
export function useCardArea(boxRef, open) {
  const [area, setArea] = useState(null);
  useLayoutEffect(() => {
    if (!open) { setArea(null); return undefined; }
    const compute = () => { const el = boxRef.current; if (!el) return; const r = el.getBoundingClientRect(), a = cardArea(r, window.innerWidth, window.innerHeight, { fs: el.classList.contains("schematic-fs") }); setArea((p) => (p && ["left", "right", "top", "bottom"].every((k) => Math.abs(p[k] - a[k]) < 1) ? p : a)); };
    compute();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(compute) : null; if (ro && boxRef.current) ro.observe(boxRef.current);
    window.addEventListener("scroll", compute, { passive: true }); window.addEventListener("resize", compute);
    return () => { if (ro) ro.disconnect(); window.removeEventListener("scroll", compute); window.removeEventListener("resize", compute); };
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  return area;
}
/** 모식도 오른쪽에 뜨는 상세 카드의 틀 — 박스 밖으로 나가지 않고, 내용이 길면 안에서 스크롤한다. dock: 좁은 박스에서는 아래쪽에 가로로 붙는다(모식도 위쪽이 보이게). */
export function SchemSideCard({ boxRef, width, label, dock = false, children }) {
  const area = useCardArea(boxRef, true);
  if (!area) return null;
  const aw = area.right - area.left, sheet = dock && aw < 520, top = Math.max(44, area.top), room = area.bottom - top;
  const place = sheet ? { left: area.left, right: 8, bottom: "calc(100% - " + area.bottom + "px)", maxHeight: Math.max(200, room * 0.62) } : { top, right: 8, width: Math.min(width, aw), maxHeight: room };
  return (
    <div className="no-pan" {...SCHEM_CARD} onPointerDown={(e) => e.stopPropagation()} role="dialog" aria-label={label}
      style={{ position: "absolute", zIndex: 65, boxSizing: "border-box", overflowY: "auto", overflowX: "hidden", overscrollBehavior: "contain", touchAction: "pan-y", borderRadius: 14, background: T.paper, border: "1px solid #DCCBA8", boxShadow: "0 16px 36px -10px rgba(0,0,0,.55)", padding: 14, cursor: "default", ...place }}>
      {children}
    </div>
  );
}

function Chip({ size, electric, intro, onClick }) {
  const pin = { position: "absolute", background: T.brass, borderRadius: 1, opacity: 0.75 };
  return (
    <div className={"no-pan" + (electric ? " dex-chip-surge" : intro ? " dex-intro-node" : "")} role="button" aria-label={t("회로에 전류 흘리기")} onPointerDown={(e) => e.stopPropagation()} onClick={onClick} title={t("회로에 전류 흘리기")}
      style={{ position: "absolute", left: -size / 2, top: -size / 2, width: size, height: size, cursor: "pointer", zIndex: 2 }}>
      <div style={{ position: "absolute", inset: 0, borderRadius: 14, background: "linear-gradient(155deg,#3A2516,#1E130B)", border: "1.5px solid " + T.brass, boxShadow: "0 0 0 3px rgba(196,154,80,.16), 0 6px 16px -6px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.08)" }} />
      {[0, 1, 2].map((i) => (
        <React.Fragment key={i}>
          <div style={{ ...pin, left: 11 + i * 15, top: -4, width: 6, height: 4 }} /><div style={{ ...pin, left: 11 + i * 15, bottom: -4, width: 6, height: 4 }} />
          <div style={{ ...pin, top: 11 + i * 15, left: -4, width: 4, height: 6 }} /><div style={{ ...pin, top: 11 + i * 15, right: -4, width: 4, height: 6 }} />
        </React.Fragment>
      ))}
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: T.brassHi }}><Cpu size={26} strokeWidth={1.6} /></div>
    </div>
  );
}
/* 갈래 머리판 — 마스터 도감의 FIDE 랭킹 머리판과 같은 어두운 바탕 금테 */
function Plaque({ p, text, cls, style }) {
  return (
    <div className={cls} style={{ ...style, position: "absolute", left: p.x, top: p.y, width: p.w, height: p.h, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3, pointerEvents: "none", borderRadius: 14, border: "1.5px solid #6E4E18", background: "linear-gradient(135deg,#F7E3A1 0%,#E2B652 28%,#B98A34 52%,#E9C970 74%,#9C7228 100%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.7), 0 4px 10px rgba(60,40,10,.38)" }}>
      <span aria-hidden="true" style={{ position: "absolute", inset: 4, borderRadius: 10, background: "linear-gradient(180deg,#3A2414,#1D1108)", boxShadow: "inset 0 0 0 1px rgba(236,203,134,.55)" }} />
      <span style={{ position: "relative", fontFamily: SITE_FONT, fontWeight: 800, fontSize: text.length > 14 ? 13.5 : 16.5, letterSpacing: 0.3, color: "#FFF3D3", textShadow: "0 1px 0 #000", whiteSpace: "nowrap", maxWidth: p.w - 22, overflow: "hidden", textOverflow: "ellipsis" }}>{text}</span>
    </div>
  );
}

/**
 * memKey: 보던 위치를 남길 이름("dex.titles" 등) · layout: lib/dexSmallLayouts.js 결과 · plaqueText: { N,E,S,W } · renderNode(n, picked)
 * selId/onSelect: 고른 블록 · card: 고른 블록의 상세 카드(노드, boxRef를 받는 함수) · search: { placeholder, empty, find(q) → [{ id, title, sub, tag, tagLabel }] } · tools: 전체 화면 버튼 옆(좁은 화면은 그 아래 줄) 도구
 * apiRef: { flyTo(id, done) }
 */
export function SchematicFrame({ memKey, layout, plaqueText, vertical, renderNode, selId, onSelect, onReset, card, search, tools, apiRef, empty }) {
  const fsv = useSchematicFullscreen();
  const boxRef = useRef(null), canvasRef = useRef(null);
  const panelH = useFitPanelHeight(boxRef, vertical);
  const baseZ = SCHEMATIC_ZOOM_LABEL_BASE, viewKey = memKey + ".view";
  const savedRef = useRef(undefined);
  // (v0.8.9, 사용자 요청) 업적·스킨 도감도 사이트를 열고 처음 들어올 때는 늘 시작 연출. 예전엔 지난번에 보던 위치가 새로고침 뒤에도 남아 있으면 연출 없이 열려, 한 번 본 뒤로는 연출이 나오지 않았다.
  //  탭·구역을 오가는 동안에는 전처럼 보던 위치 그대로.
  if (savedRef.current === undefined) savedRef.current = unpackView(readTabMemoryThisLoad(viewKey, null), O);
  useLayoutEffect(() => { if (!savedRef.current && selId) onSelect(null); }, []);   // eslint-disable-line react-hooks/exhaustive-deps — 연출은 가운데 칩에서 시작하므로 지난번에 고른 블록은 놓는다
  const [introOn, setIntroOn] = useState(!savedRef.current);
  const [arrowsOn, setArrowsOn] = useState(false), [flying, setFlying] = useState(false);
  const [zoomShown, setZoomShown] = useState(savedRef.current ? savedRef.current.z : baseZ * INTRO_FROM);
  const viewRef = useRef(savedRef.current || { x: 0, y: 0, z: baseZ * INTRO_FROM });
  const sizeRef = useRef(savedRef.current ? { w: savedRef.current.w, h: savedRef.current.h } : null), movedByUserRef = useRef(!!savedRef.current);
  const introRef = useRef(introOn); introRef.current = introOn;
  const layoutRef = useRef(layout); layoutRef.current = layout;
  const hintRef = useRef(null); if (!hintRef.current) hintRef.current = createLayerHint();   // BUG-198: 조작 중에만 will-change
  useEffect(() => () => hintRef.current.dispose(), []);
  const saveTimer = useRef(null);
  const save = () => { if (introRef.current) return; const v = packView(viewRef.current, viewRef.current.z, sizeRef.current, O); if (v) writeTabMemory(viewKey, v); };
  useEffect(() => () => { clearTimeout(saveTimer.current); save(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { save(); }, [introOn]);   // eslint-disable-line react-hooks/exhaustive-deps
  const rect = () => (boxRef.current ? boxRef.current.getBoundingClientRect() : { width: 640, height: 640, left: 0, top: 0 });
  // 드래그·휠 중에는 캔버스 변환만 직접 바꾼다(React 렌더 없음).
  const apply = useCallback((p, z) => {
    const r = rect(), L = layoutRef.current, items = [...L.nodes, { x: -30, y: -30 }];
    const v = { ...clampSchematicPan(p, z, r.width, r.height, items, 120, 60), z }; viewRef.current = v;
    const el = canvasRef.current; if (el) { el.style.transform = "translate(" + v.x + "px," + v.y + "px) scale(" + z + ")"; hintRef.current.touch(el, z); }
    setZoomShown(z);
    clearTimeout(saveTimer.current); saveTimer.current = setTimeout(save, 150);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const centerOn = useCallback((x, y, z) => { const r = rect(); apply({ x: r.width / 2 - x * z, y: r.height / 2 - y * z }, z); }, [apply]);

  // ── 움직임(시작 연출·방향 화살표·찾아가기) ──
  const rafRef = useRef(null), timerRef = useRef(null), flightRef = useRef(null);
  const stop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current); rafRef.current = null;
    clearTimeout(timerRef.current); timerRef.current = null;
    if (flightRef.current) flightRef.current.style.display = "none";
    setFlying(false); setIntroOn(false); setArrowsOn(false);
  }, []);
  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); clearTimeout(timerRef.current); }, []);
  const animate = (ms, frame, done) => { const t0 = performance.now(); const step = (now) => { const k = Math.min(1, Math.max(0, now - t0) / ms); frame(introEase(k)); if (k < 1) rafRef.current = requestAnimationFrame(step); else { rafRef.current = null; if (done) done(); } }; rafRef.current = requestAnimationFrame(step); };
  const startIntro = () => { clearTimeout(timerRef.current); timerRef.current = setTimeout(() => { timerRef.current = null; setArrowsOn(true); const z0 = viewRef.current.z; animate(INTRO_ZOOM_MS, (e) => centerOn(0, 0, z0 + (baseZ * INTRO_CLOSE - z0) * e), () => setIntroOn(false)); }, INTRO_HOLD_MS); };
  useEffect(() => { if (!savedRef.current) startIntro(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const replay = () => { stop(); movedByUserRef.current = false; centerOn(0, 0, baseZ * INTRO_FROM); requestAnimationFrame(() => { setIntroOn(true); startIntro(); }); };
  const goDir = (dir) => {
    stop(); movedByUserRef.current = true;
    const d = layoutRef.current.dirs.find((x) => x.dir === dir); if (!d) return;
    const v = { ...viewRef.current }, r = rect(), x0 = (r.width / 2 - v.x) / v.z, y0 = (r.height / 2 - v.y) / v.z;
    animate(INTRO_GO_MS, (e) => centerOn(x0 + (d.x - x0) * e, y0 + (d.y - y0) * e, v.z + (baseZ - v.z) * e));
  };
  const flyTo = useCallback((id, done) => {
    const n = layoutRef.current.nodes.find((x) => x.id === id); stop(); if (!n) return;
    movedByUserRef.current = true; setFlying(true);
    const total = polyLen(n.pts), line = flightRef.current; centerOn(0, 0, baseZ);
    if (line) { line.style.display = "block"; line.setAttribute("points", ""); }
    animate(Math.min(1700, Math.max(750, total / 1.1)), (e) => { const pre = polyPrefix(n.pts, total * e), q = pre[pre.length - 1]; centerOn(q[0], q[1], baseZ); if (line) line.setAttribute("points", ptsAttr(trimPolyStart(pre, 30 + CHIP_CLEAR))); },
      () => { setFlying(false); if (line) line.style.display = "none"; if (done) done(); });
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(apiRef, () => ({ flyTo }), [flyTo]);
  useLayoutEffect(() => { if (!movedByUserRef.current) centerOn(0, 0, viewRef.current.z); else apply(viewRef.current, viewRef.current.z); }, [panelH, layout]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {   // 박스 크기가 바뀌면(전체 화면 등) 보던 중심을 유지한다
    const el = boxRef.current; if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight, last = sizeRef.current; if (!w || !h) return; if (last && (w !== last.w || h !== last.h) && !rafRef.current) { const v = viewRef.current; apply({ x: v.x + (w - last.w) / 2, y: v.y + (h - last.h) / 2 }, v.z); } sizeRef.current = { w, h }; });
    ro.observe(el); return () => ro.disconnect();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // ── 조작 ──
  const zoomBy = useCallback((dz, ax, ay) => { stop(); movedByUserRef.current = true; const v = viewRef.current, r = rect(), nz = snapSchematicZoom(v.z + dz); if (nz === v.z) return; apply(anchoredZoomPan(v, v.z, nz, ax != null ? ax : r.width / 2, ay != null ? ay : r.height / 2), nz); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = boxRef.current; if (!el) return undefined;
    const onWheel = (e) => {
      if (wheelOnCard(e, el)) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { const r = el.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? SCHEMATIC_ZOOM_STEP : -SCHEMATIC_ZOOM_STEP, e.clientX - r.left, e.clientY - r.top); return; }
      stop(); movedByUserRef.current = true; const v = viewRef.current; apply({ x: v.x - e.deltaX, y: v.y - e.deltaY }, v.z);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const ptrs = useRef(new Map()), dragRef = useRef(null), pinchRef = useRef(null), movedRef = useRef(false);
  const local = (e) => { const r = rect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pair = () => { const [a, b] = [...ptrs.current.values()]; return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  const onDown = (e) => {
    if (e.target.closest && e.target.closest(".no-pan")) return;
    stop(); ptrs.current.set(e.pointerId, local(e));
    const v = viewRef.current;
    if (ptrs.current.size === 2) { for (const id of ptrs.current.keys()) { try { e.currentTarget.setPointerCapture(id); } catch { } } const p = pair(); pinchRef.current = { dist: p.dist, zoom: v.z, cx: (p.mid.x - v.x) / v.z, cy: (p.mid.y - v.y) / v.z }; dragRef.current = null; movedRef.current = true; movedByUserRef.current = true; return; }
    if (ptrs.current.size > 2) return;
    dragRef.current = { px: e.clientX, py: e.clientY, vx: v.x, vy: v.y }; movedRef.current = false;
  };
  const onMove = (e) => {
    if (ptrs.current.has(e.pointerId)) ptrs.current.set(e.pointerId, local(e));
    if (pinchRef.current && ptrs.current.size >= 2) { const p = pair(), q = pinchRef.current, nz = snapSchematicZoom(q.zoom * p.dist / q.dist); apply({ x: p.mid.x - q.cx * nz, y: p.mid.y - q.cy * nz }, nz); return; }
    const d = dragRef.current; if (!d) return;
    const dx = e.clientX - d.px, dy = e.clientY - d.py;
    if (!movedRef.current) { if (Math.hypot(dx, dy) < 4) return; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { } }
    movedRef.current = true; movedByUserRef.current = true; apply({ x: d.vx + dx * SCHEMATIC_DRAG_MULT, y: d.vy + dy * SCHEMATIC_DRAG_MULT }, viewRef.current.z);
  };
  const onUp = (e) => {
    ptrs.current.delete(e.pointerId);
    if (pinchRef.current) { if (ptrs.current.size < 2) pinchRef.current = null; if (ptrs.current.size === 1) { const [p] = [...ptrs.current.values()], r = rect(); dragRef.current = { px: p.x + r.left, py: p.y + r.top, vx: viewRef.current.x, vy: viewRef.current.y }; movedRef.current = true; } return; }
    dragRef.current = null;
  };

  // ── 회로에 전류 흘리기 ──
  const [electric, setElectric] = useState(false), elTimer = useRef(null);
  const zap = () => { playSfx("electric", 700); setElectric(false); requestAnimationFrame(() => { setElectric(true); clearTimeout(elTimer.current); elTimer.current = setTimeout(() => setElectric(false), 1500); }); };
  useEffect(() => () => clearTimeout(elTimer.current), []);
  // ── 고른 블록까지 이어지는 점선 ──
  const trailRef = useRef(null), trailRaf = useRef(null), trailSeen = useRef(savedRef.current ? selId : null);
  useEffect(() => {
    const line = trailRef.current, n = selId ? layout.nodes.find((x) => x.id === selId) : null; if (!line) return undefined;
    if (!n) { line.style.display = "none"; trailSeen.current = null; return undefined; }
    const draw = (len) => line.setAttribute("points", ptsAttr(trimPolyStart(polyPrefix(n.pts, len), layout.chip.size / 2 + CHIP_CLEAR))), total = polyLen(n.pts);
    line.style.display = "block";
    if (trailSeen.current === selId) { draw(total); return undefined; }
    trailSeen.current = selId; draw(0);
    const t0 = performance.now(), dur = Math.min(900, Math.max(350, total / 1.6));
    const step = (now) => { const k = Math.min(1, Math.max(0, now - t0) / dur); draw(total * introEase(k)); trailRaf.current = k < 1 ? requestAnimationFrame(step) : null; };
    trailRaf.current = requestAnimationFrame(step);
    return () => { if (trailRaf.current) { cancelAnimationFrame(trailRaf.current); trailRaf.current = null; draw(total); } };
  }, [selId, layout]);

  // 카드가 고른 블록을 가리면 블록이 보이는 쪽으로 화면을 조금 민다(좁은 화면은 위로, 넓은 화면은 왼쪽으로).
  const nudged = useRef(savedRef.current ? selId : null);
  useEffect(() => {
    if (nudged.current === selId) return undefined;
    nudged.current = selId; if (!selId) return undefined;
    const id = setTimeout(() => {
      const el = boxRef.current, c = el && el.querySelector("[data-schem-card]"), n = layoutRef.current.nodes.find((x) => x.id === selId); if (!c || !n || rafRef.current) return;
      const b = el.getBoundingClientRect(), r = c.getBoundingClientRect(), v = { ...viewRef.current }, m = 14;
      const x1 = b.left + v.x + n.x * v.z, y1 = b.top + v.y + n.y * v.z, x2 = x1 + n.w * v.z, y2 = y1 + n.h * v.z;
      if (x2 + m <= r.left || x1 - m >= r.right || y2 + m <= r.top || y1 - m >= r.bottom) return;
      const sheet = r.width > b.width * 0.7, dx = sheet ? 0 : r.left - m - x2, dy = sheet ? r.top - m - y2 : 0;
      movedByUserRef.current = true;
      animate(320, (e) => apply({ x: v.x + dx * e, y: v.y + dy * e }, v.z));
    }, 60);
    return () => clearTimeout(id);
  }, [selId]);   // eslint-disable-line react-hooks/exhaustive-deps

  // ── 검색 ──
  const [q, setQ] = useState(""), [dropOpen, setDropOpen] = useState(false), [idx, setIdx] = useState(0);
  const found = q.trim() ? search.find(q.trim().toLowerCase()) : null;
  const go = (m) => { setDropOpen(false); flyTo(m.id, () => onSelect(m.id)); };

  const r0 = rect(), reach = introOn ? introReach(r0.width, r0.height, baseZ * INTRO_FROM) : 0;
  const introAt = (x, y) => (introOn ? introDelay(Math.hypot(x, y), reach) : null);
  const surgeAt = (x, y) => (Math.abs(x) + Math.abs(y)) / DEX_ELECTRIC_FLOW_SPEED;
  const mid = (pts) => { const a = pts[0], b = pts[pts.length - 1]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const fade = { opacity: introOn || flying ? 0 : 1, pointerEvents: introOn || flying ? "none" : "auto", transition: "opacity .5s ease" };
  const zbtn = { width: 22, height: 22, borderRadius: 6, border: "none", background: "transparent", color: T.inkSoft, fontWeight: 900, cursor: "pointer", fontSize: 14 };
  return (
    <div>
      <div className="no-pan" style={{ position: "relative", zIndex: 80, marginBottom: 8, display: "flex", gap: 4 }}>
        <input value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); setDropOpen(true); }} onFocus={() => setDropOpen(true)} onBlur={() => setTimeout(() => setDropOpen(false), 150)} placeholder={search.placeholder} aria-label={search.placeholder}
          onKeyDown={(e) => { if (e.key === "Escape") setDropOpen(false); else if (found && found.length) { if (e.key === "Enter") go(found[Math.min(idx, found.length - 1)]); else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setDropOpen(true); setIdx((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length); } } }}
          style={{ flex: 1, minWidth: 0, boxSizing: "border-box", padding: "6px 9px", borderRadius: 9, border: "1px solid #5A4630", background: "rgba(0,0,0,.25)", color: T.ivoryHi, fontSize: 12 }} />
        <button onClick={() => { setQ(""); setDropOpen(false); onSelect(null); if (onReset) onReset(); replay(); }} title={t("화면 가운데로 되돌리기")} aria-label={t("화면 가운데로 되돌리기")} className="press" style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 9, border: "1px solid #5A4630", background: "rgba(0,0,0,.25)", color: T.brassHi, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><RotateCcw size={14} /></button>
        {found && dropOpen && (
          <div style={searchDropStyle}>
            {!found.length ? <div style={{ padding: "8px 10px", fontSize: 11, color: T.inkSoft }}>{search.empty}</div>
              : found.map((m, i) => <SearchResultRow key={m.id} tag={m.tag} tagLabel={m.tagLabel} title={m.title} sub={m.sub} active={i === idx} onClick={() => go(m)} />)}
          </div>
        )}
      </div>
      <div ref={boxRef} className={fsv.boxClass} data-schem-box="" onScroll={(e) => { e.currentTarget.scrollLeft = 0; e.currentTarget.scrollTop = 0; }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onClickCapture={(e) => { if (movedRef.current) { e.stopPropagation(); e.preventDefault(); movedRef.current = false; } }} onClick={(e) => { if (e.target === e.currentTarget || e.target === canvasRef.current) onSelect(null); }}
        style={{ position: "relative", overflow: "hidden", overscrollBehavior: "contain", height: panelH, borderRadius: 12, border: "1px solid #DCCBA8", background: SCHEM_BG, touchAction: "none", userSelect: "none", WebkitUserSelect: "none", cursor: "grab" }}>
        <div className="no-pan flex" style={{ position: "absolute", top: 6, right: 6, zIndex: 60, gap: 3, background: "rgba(255,255,255,.9)", borderRadius: 8, border: "1px solid #DCCBA8", padding: 2, ...fade }}>
          <button onClick={() => zoomBy(-SCHEMATIC_ZOOM_STEP)} title={t("축소")} style={zbtn}>－</button>
          <button onClick={() => zoomBy(baseZ - viewRef.current.z)} title={t("초기화")} style={{ ...zbtn, width: "auto", padding: "0 6px", fontWeight: 800, fontSize: 9.5, fontFamily: SITE_FONT }}>{schematicZoomLabel(zoomShown)}</button>
          <button onClick={() => zoomBy(SCHEMATIC_ZOOM_STEP)} title={t("확대")} style={zbtn}>＋</button>
        </div>
        <SchematicFsButton fs={fsv.fs} onToggle={fsv.toggle} hidden={introOn || flying} />
        {tools && <div className="no-pan" style={{ position: "absolute", ...(vertical && !fsv.fs ? { left: 6, top: 40 } : { left: fsv.fs ? 46 : 40, top: fsv.fs ? "calc(env(safe-area-inset-top) + 10px)" : 6 }), zIndex: 60, display: "flex", flexWrap: "wrap", gap: 6, ...fade }}>{tools}</div>}
        {empty && <div style={{ position: "absolute", left: 0, right: 0, top: "50%", marginTop: 64, textAlign: "center", fontSize: 12.5, fontWeight: 700, color: T.inkSoft, pointerEvents: "none" }}>{empty}</div>}
        <div ref={canvasRef} data-schem-canvas="" style={{ position: "absolute", left: 0, top: 0, width: 1, height: 1, transform: "translate(" + viewRef.current.x + "px," + viewRef.current.y + "px) scale(" + viewRef.current.z + ")", transformOrigin: "0 0" }}>
          <svg width={1} height={1} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
            {layout.wires.map((w) => {
              const pts = w.trunk ? trimPolyStart(w.pts, layout.chip.size / 2 + CHIP_CLEAR) : w.pts, [mx, my] = mid(w.pts), d = introAt(mx, my), key = w.key + (electric ? "~" : "");
              const common = { points: ptsAttr(pts), fill: "none", strokeLinecap: "round", strokeLinejoin: "round" };
              if (electric) return <polyline key={key} {...common} stroke={SCHEMATIC_ELECTRIC} strokeWidth={3} strokeDasharray="7 5" className="dex-surge-line" style={{ animationDelay: surgeAt(mx, my) + "s" }} />;
              return <polyline key={key} {...common} stroke={T.brass} strokeWidth={2} opacity={w.trunk ? 0.6 : 0.85} {...(d == null ? null : { pathLength: 1, className: "dex-intro-line", style: { animationDelay: d + "s" } })} />;
            })}
            <polyline ref={trailRef} points="" fill="none" stroke={SCHEMATIC_SELECT_GOLD} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="7 5" className="dex-current-line" style={{ display: "none", filter: "drop-shadow(0 0 4px " + SCHEMATIC_SELECT_GLOW + ")" }} />
            <polyline ref={flightRef} points="" fill="none" stroke={SCHEMATIC_SELECT_GOLD} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="9 6" className="dex-current-line" style={{ display: "none", filter: "drop-shadow(0 0 5px " + SCHEMATIC_SELECT_GLOW + ")" }} />
          </svg>
          {layout.plaques.map((p) => { const d = introAt(p.x + p.w / 2, p.y + p.h / 2); return <Plaque key={p.key} p={p} text={plaqueText[p.key]} cls={d == null ? undefined : "dex-intro-fade"} style={d == null ? null : { animationDelay: d + "s" }} />; })}
          <IntroDirArrows cx={0} cy={0} gap={layout.chip.size / 2 + 40} show={arrowsOn} onGo={goDir} dirs={layout.dirs.map((d) => ({ dir: d.dir, label: t("{0} 쪽으로 이동", plaqueText[d.dir]) }))} />
          <Chip size={layout.chip.size} electric={electric} intro={introOn} onClick={zap} />
          {layout.nodes.map((n) => {
            const cx = n.x + n.w / 2, cy = n.y + n.h / 2, d = introAt(cx, cy);
            return <div key={n.id} data-node={n.id} className={electric ? "dex-surge-node" : d == null ? undefined : "dex-intro-node"} style={{ position: "absolute", left: n.x, top: n.y, width: n.w, height: n.h, borderRadius: 14, zIndex: 2, ...(electric ? { animationDelay: surgeAt(cx, cy) + "s" } : d == null ? null : { animationDelay: d + "s" }) }}>{renderNode(n, selId === n.id)}</div>;
          })}
        </div>
        {!introOn && !flying && card ? card(boxRef) : null}
      </div>
    </div>
  );
}
