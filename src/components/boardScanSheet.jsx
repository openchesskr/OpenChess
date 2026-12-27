// (v0.9.2, BUG-344) 화면 캡처 인식의 확인 화면. 사진은 기기 안에서만 읽는다(lib/boardScan).
//  결과는 원본과 같은 방향으로 보여 주어 바로 비교하고, 칸을 눌러 고친 뒤 적용한다. 보드를 못 찾거나 자리가 틀렸으면 네모를 직접 맞춘다.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { t } from "../lib/i18n.js";
import { T } from "../lib/theme.js";
import { SITE_FONT } from "./engineLines.jsx";
import { PieceGlyph } from "./pieces.jsx";
import { ScanLine, X } from "./ocIcons.jsx";
import { SURE, flipSquares, looksFlipped, squaresProblem, squaresToFen } from "../lib/boardScan/recognize.js";
import { openScanImage, scanBoard } from "../lib/boardScan/client.js";

const PIECES = "KQRBNPkqrbnp", FILES = "abcdefgh";
const pieceOf = (ch) => (ch === "1" ? null : { type: ch.toUpperCase(), color: ch === ch.toUpperCase() ? "w" : "b" });
const Glyph = ({ ch, size }) => { const p = pieceOf(ch); return p ? <PieceGlyph type={p.type} color={p.color} size={size * 0.74} pieceSkin="classic" /> : null; };
const pill = (on) => ({ flex: 1, minHeight: 36, borderRadius: 9, border: "1px solid " + (on ? "#000" : "#C9B58C"), background: on ? T.ebony2 : "transparent", color: on ? T.brassHi : T.ink, fontWeight: 800, fontSize: 12.5, fontFamily: SITE_FONT, cursor: "pointer" });
const mainBtn = (on) => ({ flex: 1.4, minHeight: 42, borderRadius: 10, border: "none", background: "linear-gradient(180deg," + T.brass + ",#A8842F)", color: "#241509", fontWeight: 800, fontSize: 13.5, fontFamily: SITE_FONT, cursor: on ? "pointer" : "default", opacity: on ? 1 : 0.5 });
const Choice = ({ label, value, set, options }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }} role="group" aria-label={label}>
    <span style={{ width: 62, flexShrink: 0, fontSize: 12, fontWeight: 800, color: T.inkSoft }}>{label}</span>
    {options.map(([v, lb]) => <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => set(v)} className="press" style={pill(value === v)}>{lb}</button>)}
  </div>
);

/** 원본에서 보드 자리만 잘라 보여 준다. */
function Crop({ img, box, size }) {
  const k = size / (box.x1 - box.x0);
  return <div style={{ position: "relative", width: size, height: size, overflow: "hidden", borderRadius: 6, flexShrink: 0, background: "#000" }}>
    <img src={img.url} alt={t("원본")} draggable={false} style={{ position: "absolute", left: -box.x0 * k, top: -box.y0 * k, width: img.width * k, height: img.height * k, maxWidth: "none" }} />
  </div>;
}

/** 사진 위에서 네모를 끌어 옮기고(안쪽) 크기를 바꾼다(오른쪽 아래 손잡이). 좌표는 회색조 그림 기준. */
function BoxPicker({ img, box, setBox, maxW }) {
  const k = Math.min(maxW / img.width, (window.innerHeight * 0.5) / img.height), drag = useRef(null), side = box.x1 - box.x0, limit = Math.min(img.width, img.height);
  const place = (x, y, s) => { const z = Math.max(40, Math.min(limit, s)), px = Math.max(0, Math.min(img.width - z, x)), py = Math.max(0, Math.min(img.height - z, y)); setBox({ x0: px, y0: py, x1: px + z, y1: py + z }); };
  const down = (mode) => (e) => { e.stopPropagation(); e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { mode, x: e.clientX, y: e.clientY, box }; };
  const move = (e) => {
    const d = drag.current; if (!d) return;
    const dx = (e.clientX - d.x) / k, dy = (e.clientY - d.y) / k, b = d.box;
    if (d.mode === "move") place(b.x0 + dx, b.y0 + dy, side);
    else { const s = Math.min(b.x1 - b.x0 + (dx + dy) / 2, img.width - b.x0, img.height - b.y0); place(b.x0, b.y0, s); }
  };
  const up = () => { drag.current = null; };
  const onKey = (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
    e.preventDefault(); if (e.shiftKey) place(box.x0, box.y0, side + (d[0] || d[1]) * 2); else place(box.x0 + d[0] * 2, box.y0 + d[1] * 2, side);
  };
  return <div style={{ position: "relative", width: img.width * k, height: img.height * k, margin: "0 auto", overflow: "hidden", borderRadius: 8, touchAction: "none", userSelect: "none" }}>
    <img src={img.url} alt={t("원본")} draggable={false} style={{ width: "100%", height: "100%", display: "block" }} />
    <div role="application" tabIndex={0} aria-label={t("체스판 자리")} onPointerDown={down("move")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={onKey}
      style={{ position: "absolute", left: box.x0 * k, top: box.y0 * k, width: side * k, height: side * k, boxShadow: "0 0 0 2px " + T.brassHi + ", 0 0 0 4000px rgba(0,0,0,.55)", cursor: "move", touchAction: "none",
        backgroundImage: "linear-gradient(to right, rgba(239,211,144,.75) 1px, transparent 1px), linear-gradient(to bottom, rgba(239,211,144,.75) 1px, transparent 1px)", backgroundSize: "12.5% 12.5%" }}>
      <span onPointerDown={down("size")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ position: "absolute", right: 0, bottom: 0, width: 44, height: 44, cursor: "nwse-resize", touchAction: "none" }}>
        <span style={{ position: "absolute", right: 0, bottom: 0, width: 20, height: 20, background: T.brassHi, clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }} />
      </span>
    </div>
  </div>;
}

/** onApply(fen, { squares, turn }) */
export function BoardScanSheet({ file, defaultTurn = "w", onApply, onClose }) {
  const [img, setImg] = useState(null), [phase, setPhase] = useState("busy"), [note, setNote] = useState("");   // phase: busy | box | result | fail
  const [box, setBox] = useState(null), [squares, setSquares] = useState(""), [unsure, setUnsure] = useState(() => new Set());
  const [blackBottom, setBlackBottom] = useState(false), [turn, setTurn] = useState(defaultTurn), [picked, setPicked] = useState(null);
  const alive = useRef(true), dialog = useRef(null);
  const width = Math.min(420, window.innerWidth - 24), inner = width - 32, cell = Math.floor(Math.min(inner, 360) / 8);

  const read = async (im, corners) => {
    setPhase("busy"); setNote(""); setPicked(null);
    try {
      const r = await scanBoard(im.gray, corners);
      if (!alive.current) return;
      const side = Math.min(im.width, im.height);
      if (!r || !/[^1]/.test(r.squares)) { setBox(corners || { x0: (im.width - side) / 2, y0: (im.height - side) / 2, x1: (im.width + side) / 2, y1: (im.height + side) / 2 }); setNote(t("체스판을 찾지 못함. 네모를 체스판에 맞춘 뒤 인식")); setPhase("box"); return; }
      setBox(r.corners); setSquares(r.squares); setBlackBottom(looksFlipped(r.squares));
      setUnsure(new Set(r.confidence.flatMap((c, i) => (c < SURE ? [i] : [])))); setPhase("result");
      if (!r.reliable) setNote(t("원본과 다른 칸이 있을 수 있음"));
    } catch { if (alive.current) { setNote(t("인식 실패. 다시 시도")); setPhase(im ? "box" : "fail"); setBox((b) => b || { x0: 0, y0: 0, x1: Math.min(im.width, im.height), y1: Math.min(im.width, im.height) }); } }
  };
  useEffect(() => {
    alive.current = true; let opened = null;
    openScanImage(file).then((im) => { opened = im; if (!alive.current) { im.release(); return; } setImg(im); read(im); }).catch(() => { if (alive.current) { setNote(t("이미지를 읽지 못함")); setPhase("fail"); } });
    return () => { alive.current = false; if (opened) opened.release(); };
  }, [file]);
  useEffect(() => {
    const prev = document.activeElement; if (dialog.current) dialog.current.focus();
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("keydown", onKey, true); if (prev && prev.focus) prev.focus(); };
  }, []);

  const upright = blackBottom ? flipSquares(squares) : squares, problem = phase === "result" ? squaresProblem(upright) : null;
  const put = (ch) => { setSquares((s) => s.slice(0, picked) + ch + s.slice(picked + 1)); setUnsure((u) => { const n = new Set(u); n.delete(picked); return n; }); };
  const nameOf = (i) => { const r = i >> 3, c = i % 8; return blackBottom ? FILES[7 - c] + (r + 1) : FILES[c] + (8 - r); };
  const apply = () => { onApply(squaresToFen(upright, turn), { squares: upright, turn }); onClose(); };

  const body = phase === "busy" ? (
    <div role="status" style={{ minHeight: 220, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, fontSize: 13, fontWeight: 700, color: T.inkSoft }}>
      <motion.span animate={{ opacity: [0.35, 1, 0.35] }} transition={{ duration: 1.4, repeat: Infinity }} style={{ display: "inline-flex" }}><ScanLine size={34} color={T.brass} /></motion.span>{t("체스판을 읽는 중...")}
    </div>
  ) : phase === "box" ? <BoxPicker img={img} box={box} setBox={setBox} maxW={inner} />
    : phase === "result" ? <>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
        <Crop img={img} box={box} size={112} />
        <div style={{ minWidth: 0, fontSize: 12.5, lineHeight: 1.55, color: T.ink, fontWeight: 600 }}>
          {unsure.size > 0 ? t("표시된 {0}칸은 확실하지 않음", unsure.size) : t("원본과 같은지 확인 후 적용")}
          <div style={{ color: T.inkSoft, fontWeight: 500 }}>{t("칸을 누르면 기물 변경")}</div>
          <button type="button" onClick={() => { setNote(""); setPhase("box"); }} className="press" style={{ marginTop: 6, padding: "6px 10px", borderRadius: 8, border: "1px solid #C9B58C", background: "transparent", color: T.ink, fontSize: 12, fontWeight: 800, fontFamily: SITE_FONT, cursor: "pointer" }}>{t("자리 다시 맞추기")}</button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(8," + cell + "px)", width: cell * 8, margin: "0 auto", borderRadius: 6, overflow: "hidden" }}>
        {[...squares].map((ch, i) => {
          const r = i >> 3, c = i % 8, light = (r + c) % 2 === 0, on = picked === i, low = unsure.has(i), nm = nameOf(i), cc = light ? T.boardDark : T.boardLight;
          return <button key={i} type="button" aria-label={nm + " " + (ch === "1" ? t("빈칸") : ch)} aria-pressed={on} onClick={() => setPicked(on ? null : i)}
            style={{ position: "relative", width: cell, height: cell, padding: 0, border: "none", background: light ? T.boardLight : T.boardDark, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: on ? "inset 0 0 0 3px " + T.only : low ? "inset 0 0 0 3px " + T.inaccuracy : "none" }}>
            <Glyph ch={ch} size={cell} />
            {c === 0 && <span aria-hidden style={{ position: "absolute", top: 1, left: 2, fontSize: 9, fontWeight: 800, color: cc }}>{nm[1]}</span>}
            {r === 7 && <span aria-hidden style={{ position: "absolute", bottom: 0, right: 2, fontSize: 9, fontWeight: 800, color: cc }}>{nm[0]}</span>}
          </button>;
        })}
      </div>
      {picked != null && <div role="group" aria-label={t("칸을 누르면 기물 변경")} style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4, marginTop: 8 }}>
        {[...PIECES.slice(0, 6), "1", ...PIECES.slice(6)].map((ch) => <button key={ch} type="button" onClick={() => put(ch)} aria-label={ch === "1" ? t("빈칸") : ch} aria-pressed={squares[picked] === ch} className="press"
          style={{ height: 42, gridRow: ch === "1" ? "1 / span 2" : undefined, gridColumn: ch === "1" ? 7 : undefined, alignSelf: ch === "1" ? "center" : undefined, borderRadius: 8, border: "2px solid " + (squares[picked] === ch ? T.brass : "transparent"), background: "#C9AE83", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: T.ink, fontSize: 11, fontWeight: 800, fontFamily: SITE_FONT, padding: 0 }}>
          {ch === "1" ? t("빈칸") : <Glyph ch={ch} size={44} />}</button>)}
      </div>}
      <Choice label={t("아래쪽")} value={blackBottom} set={setBlackBottom} options={[[false, t("백")], [true, t("흑")]]} />
      <Choice label={t("둘 차례")} value={turn} set={setTurn} options={[["w", t("백")], ["b", t("흑")]]} />
    </> : null;

  const problemText = problem === "king" ? t("킹이 양쪽에 하나씩 있어야 함") : problem === "pawn" ? t("폰은 1랭크와 8랭크에 있을 수 없음") : "";
  return createPortal(
    <div onClick={onClose} onPointerDown={(e) => e.stopPropagation()} style={{ position: "fixed", inset: 0, zIndex: 10070, background: "rgba(10,6,3,.62)", display: "flex", alignItems: "center", justifyContent: "center", padding: "calc(12px + env(safe-area-inset-top, 0px)) 12px calc(12px + env(safe-area-inset-bottom, 0px))" }}>
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("체스판 인식")} onClick={(e) => e.stopPropagation()}
        style={{ width, maxHeight: "100%", overflowY: "auto", boxSizing: "border-box", background: T.paper, border: "1px solid #DCCBA8", borderRadius: 16, padding: 16, outline: "none", fontFamily: SITE_FONT, boxShadow: "0 20px 50px -10px rgba(0,0,0,.6)" }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
          <span style={{ fontSize: 15.5, fontWeight: 800, color: T.ink }}>{t("체스판 인식")}</span>
          <button type="button" onClick={onClose} aria-label={t("닫기")} className="press" style={{ width: 32, height: 32, borderRadius: 9, border: "1px solid #000", background: T.ebony2, color: T.ivory, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={15} /></button>
        </div>
        {note && <div role="status" style={{ fontSize: 12.5, fontWeight: 700, color: T.blunder, marginBottom: 8, lineHeight: 1.5 }}>{note}</div>}
        {body}
        {problemText && <div role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: T.blunder, marginTop: 8 }}>{problemText}</div>}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button type="button" onClick={onClose} className="press" style={{ ...pill(false), minHeight: 42 }}>{t("취소")}</button>
          {phase === "box" && <button type="button" onClick={() => read(img, box)} className="press" style={mainBtn(true)}>{t("이 자리 인식")}</button>}
          {phase === "result" && <button type="button" onClick={apply} disabled={!!problem} className="press" style={mainBtn(!problem)}>{t("적용")}</button>}
        </div>
        <p style={{ fontSize: 11.5, color: T.inkSoft, lineHeight: 1.55, margin: "10px 0 0" }}>{t("사진은 기기 안에서만 처리되고 전송되지 않음. 화면 캡처와 책 속 그림만 가능하고 실물 체스판과 기보 용지는 인식 불가")}</p>
      </div>
    </div>, document.body);
}
