// (v0.8.8, 사용자 요청) 학습 탭 "추가 학습" 퍼즐의 실시간 등록 — api/puzzle-share.js(mode: "study")가 부르는 처리기(서버리스 함수 개수 제한 때문에 별도 함수가 아니다).
//  · 받는 값은 레슨 id(최대 3개)와 Lichess 퍼즐 id뿐이다. 퍼즐 본문은 서버가 자기 자료(퍼즐 은행 JSON · theme_puzzles 저장소)에서 만들어
//    openchesskr 명의로 넣는다 — 브라우저가 보낸 본문을 openchesskr 이름으로 저장하는 길은 없다.
//  · 이미 등록된 퍼즐은 읽기만 하고, 없는 것만 service_role 전용 RPC(study_puzzles_put)로 넣는다(몇 번 불러도 결과가 같다).
//  · 번호가 다른 퍼즐과 부딪히면 id에 salt를 붙여 다시 정한다. 화면은 응답의 { ref, id, no }를 쓴다.
import { readFileSync } from "node:fs";
import { lessonById } from "../../src/lib/lessons/curriculum.js";
import { lessonTheme } from "../../src/lib/lessonPuzzles.js";
import { studyItems, studyPuzzleData, STUDY_SALT_MAX } from "../../src/lib/studyPuzzle.js";

const BANK = JSON.parse(readFileSync(new URL("../../src/data/lessonPuzzleBank.json", import.meta.url), "utf8"));   // vercel.json includeFiles로 함수에 함께 올린다
export const STUDY_MAX_LESSONS = 3, STUDY_MAX_LICHESS = 10;

/** 요청 본문 → [{ lesson, li: [Lichess 퍼즐 id] }] | null */
export function parseStudyRequest(items) {
  if (!Array.isArray(items) || !items.length || items.length > STUDY_MAX_LESSONS) return null;
  const out = [];
  for (const x of items) {
    if (!x || typeof x.lesson !== "string" || !Object.prototype.hasOwnProperty.call(BANK, x.lesson)) return null;
    const li = x.li == null ? [] : x.li;
    if (!Array.isArray(li) || li.length > STUDY_MAX_LICHESS || li.some((i) => typeof i !== "string" || !/^[A-Za-z0-9]{4,10}$/.test(i))) return null;
    out.push({ lesson: x.lesson, li: [...new Set(li)] });
  }
  return out;
}

export async function studyRegister(env, body, res, puzzleNoOf) {
  const reqs = parseStudyRequest(body.items);
  if (!reqs) { res.status(400).json({ error: "invalid" }); return; }
  const H = { apikey: env.service, Authorization: "Bearer " + env.service, "Content-Type": "application/json" };
  const get = async (path) => { const r = await fetch(env.url + "/rest/v1/" + path, { headers: H }); if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status); return r.json(); };
  try {
    const all = new Map();   // ref(salt 없는 id) → { lesson, item, name }
    for (const q of reqs) {
      const l = lessonById(q.lesson), angles = (lessonTheme(l) || { angles: [] }).angles;
      let rows = [];
      if (q.li.length && angles.length) {   // 이 레슨 테마로 서버가 받아 둔 퍼즐만
        const got = await get("theme_puzzles?select=puzzle_id,fen,sol,rating,themes&puzzle_id=in.(" + q.li.join(",") + ")&theme=in.(" + angles.join(",") + ")");
        const by = new Map((Array.isArray(got) ? got : []).map((r) => [r.puzzle_id, r])); rows = q.li.map((i) => by.get(i)).filter(Boolean);
      }
      for (const item of studyItems(BANK, q.lesson, rows, [l])) {
        const d = studyPuzzleData(item, { lessonId: q.lesson, name: l.title() });
        if (d && !all.has(d.id)) all.set(d.id, { lesson: q.lesson, item, name: l.title(), data: d });
      }
    }
    const done = [];
    let todo = [...all.entries()];
    for (let salt = 0; salt <= STUDY_SALT_MAX && todo.length; salt++) {
      const list = todo.map(([ref, x]) => { const data = salt ? studyPuzzleData(x.item, { lessonId: x.lesson, name: x.name }, salt) : x.data; return { ref, x, data, no: puzzleNoOf(data.id) }; });
      const have = new Map((await get("puzzles?select=no,id:data->>id&no=in.(" + [...new Set(list.map((p) => p.no))].join(",") + ")")).map((r) => [Number(r.no), r.id]));
      const fresh = list.filter((p) => !have.get(p.no));
      if (fresh.length) {
        const r = await fetch(env.url + "/rest/v1/rpc/study_puzzles_put", { method: "POST", headers: H, body: JSON.stringify({ p_items: fresh.map((p) => ({ no: p.no, data: p.data })) }) });
        if (!r.ok) throw new Error("study_puzzles_put " + r.status);
        for (const o of (await r.json()) || []) have.set(Number(o.no), o.id);
      }
      todo = [];
      for (const p of list) { if (have.get(p.no) === p.data.id) done.push({ ref: p.ref, id: p.data.id, no: p.no }); else if (have.get(p.no)) todo.push([p.ref, p.x]); }
    }
    res.status(200).json({ puzzles: done });
  } catch { res.status(502).json({ error: "unavailable" }); }
}
