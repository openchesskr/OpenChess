// (v0.9.0, 사용자 요청) 데크메이트의 엔진 상위 수 — 대국 내내 Stockfish(앱의 메인 엔진, common.jsx EngineContext)가 뒤에서 포지션을 계산하고, 카드가 새로 나올 때 그 결과를 쓴다.
//  · focus(목록): 지금 필요한 포지션들을 앞에서부터. 아직 안 본 포지션을 먼저 짧게 보고, 다 봤으면 처음부터 다시 더 길게 본다(PASSES_MS). 목록이 바뀌면 보던 것을 멈추고 넘어간다.
//  · peek: 지금까지 나온 상위 수(uci 배열) — 없으면 null이고, 그때는 규칙 파일(lib/deckmate.js)의 얕은 평가가 대신한다(엔진이 아직 안 켜졌거나 꺼진 기기).
//  · ready: 첫 결과가 나올 때까지 최대 ms만큼 기다린다(실시간 대전에서 수를 보내기 직전).
//  "차례가 아닌 쪽의 상위 수"는 차례만 바꾼 포지션으로 본다. 상대가 체크를 당한 상태면 그런 포지션이 불법이라 엔진이 멈출 수 있어, 상대의 최선 응수를 둔 뒤의 포지션으로 본다.
import { Chess } from "chess.js";
import { DM_TOP_N, dmFenFor, dmPickLines } from "./deckmate.js";

export const DM_ENGINE_SLOT = "deckmate";
const PASSES_MS = [300, 1500, 6000], MAX_DEPTH = 24, RETRY_MS = 1500, CACHE_MAX = 60;
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const keyOf = (fen, color) => dmFenFor(fen, color).split(" ").slice(0, 4).join(" ");

/** 엔진에 넣을 수 있는 포지션인가 — 차례가 아닌 쪽 킹이 공격받고 있으면 불법 */
export function dmEngineLegal(fen) {
  try { const c = new Chess(fen), other = c.turn() === "w" ? "b" : "w", k = c.findPiece({ type: "k", color: other })[0]; return !!k && !c.isAttacked(k, c.turn()); } catch { return false; }
}

/** getEngine: () => useEngine 인스턴스(evaluateMulti(fen, depth, multipv, movetime, onProgress, onLines, slot)) | null */
export function createDmEngine(getEngine) {
  const cache = new Map();   // key → { top: [uci], pass }
  let want = [], token = 0, running = null, stopped = false, retry = null, waiters = [];
  const save = (key, lines, pass) => {
    const top = dmPickLines(lines); if (!top.length) return false;
    const old = cache.get(key); cache.delete(key); cache.set(key, { top, pass: Math.max(pass, old ? old.pass : 0) });
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    waiters = waiters.filter((w) => (w.key === key ? (w.done(top), false) : true));
    return true;
  };
  const search = (fen, n, ms, onLines) => getEngine().evaluateMulti(fen, MAX_DEPTH, n, ms, undefined, onLines, DM_ENGINE_SLOT);
  const next = () => {
    const passOf = (w) => { const c = cache.get(w.key); return c ? c.pass : 0; };
    return want.find((w) => !passOf(w)) || want.filter((w) => passOf(w) < PASSES_MS.length).sort((a, b) => passOf(a) - passOf(b))[0] || null;
  };
  const again = () => { clearTimeout(retry); retry = setTimeout(run, RETRY_MS); };
  async function run() {
    if (stopped || running) return;
    const job = next(); if (!job) return;
    const eng = getEngine();
    if (!eng || !eng.evaluateMulti || (eng.status && eng.status !== "ready")) { again(); return; }
    const me = ++token, old = cache.get(job.key), pass = (old ? old.pass : 0) + 1, live = () => token === me && !stopped;
    running = job;
    let lines = [];
    try {
      let fen = dmFenFor(job.fen, job.color);
      if (!dmEngineLegal(fen)) {
        const reply = job.fen !== fen && (await search(job.fen, 1, 120))[0];
        if (!live()) return;
        const c = new Chess(job.fen); fen = null;
        if (reply) { c.move({ from: reply.uci.slice(0, 2), to: reply.uci.slice(2, 4), promotion: reply.uci[4] }); fen = c.fen(); }
      }
      const n = fen ? Math.min(DM_TOP_N, new Chess(fen).moves().length) : 0;
      if (!n) { if (live()) { cache.set(job.key, { top: null, pass: PASSES_MS.length }); running = null; run(); } return; }   // 둘 수가 없는 포지션 — 다시 보지 않는다
      // 깊어질 때마다 받아 둔다 — 길게 보는 중에 카드가 나와도 가장 깊은 결과를 쓴다. 첫 결과는 끝난 뒤에(너무 얕은 수를 쓰지 않게)
      lines = await search(fen, n, PASSES_MS[pass - 1], pass > 1 ? (ls) => { if (live() && ls.length >= n) save(job.key, ls, pass - 1); } : undefined);
    } catch { lines = []; }
    if (!live()) return;
    running = null;
    if (save(job.key, lines || [], pass)) run(); else again();   // 빈 결과: 엔진이 다시 켜지는 중
  }
  const kick = () => {
    if (running && !want.length) { const was = stopped; api.stop(); stopped = was; return; }
    const first = next();
    if (running && (!first || (running.key !== first.key && !cache.has(first.key)) || !want.some((w) => w.key === running.key))) { token++; running = null; }   // 더 급한 포지션이 생김 — 같은 slot의 새 요청이 보던 탐색을 멈춘다
    if (!running) { clearTimeout(retry); run(); }
  };
  const item = ({ fen, color }) => ({ fen, color, key: keyOf(fen, color) });
  const peek = (fen, color) => { const c = cache.get(keyOf(fen, color)); return (c && c.top) || null; };
  const api = {
    peek,
    focus(list) { const wait = waiters.map((w) => w.item); want = [...wait, ...list.map(item).filter((x) => !wait.some((w) => w.key === x.key))]; kick(); },   // 기다리는 포지션(ready)은 목록이 바뀌어도 맨 앞에 둔다
    /** 목록 맨 앞에 끼워 넣는다(다음 focus까지) */
    push(fen, color) { const it = item({ fen, color }); want = [it, ...want.filter((w) => w.key !== it.key)]; kick(); },
    ready(fen, color, ms) {
      const got = peek(fen, color); if (got) return Promise.resolve(got);
      return new Promise((resolve) => {
        const w = { key: keyOf(fen, color), item: item({ fen, color }), done: (top) => { clearTimeout(id); resolve(top); } }, id = setTimeout(() => { waiters = waiters.filter((x) => x !== w); resolve(null); }, ms);
        waiters.push(w); api.push(fen, color);
      });
    },
    stop() {
      const eng = running && getEngine();
      stopped = true; token++; running = null; want = []; clearTimeout(retry);
      if (eng) Promise.resolve(eng.evaluateMulti(START, 1, 1, 1, undefined, undefined, DM_ENGINE_SLOT)).catch(() => {});   // 같은 slot의 짧은 요청으로 보던 탐색을 바로 멈춘다(대국 뒤 리뷰가 기다리지 않게)
    },
    resume() { stopped = false; },
  };
  return api;
}
