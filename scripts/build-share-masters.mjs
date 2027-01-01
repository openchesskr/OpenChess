/** (v0.9.4, 사용자 요청) 마스터마다 다른 미리보기 카드의 자료 → share/masters.json. 실행: node scripts/build-share-masters.mjs, 그다음 npm run share:cards -- masters-each
 *  slug → { ko, name, peak: [레이팅, 연도] | null, years, title, fen(말 배치), last: [출발, 도착], side(이긴 쪽 = 이 선수), opp, year }
 *  대국 고르는 순서: ① share/masterGames.mjs에서 사람이 고른 것 ② 프로필의 대표 대국(강한 상대를 이긴 판) ③ 마스터 대국 DB의 승리. ②와 ③은 메이트로 끝난 판, 기물이 많이 남은 판을 먼저 고른다. */
import { registerHooks } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { PICKED, TITLES } from "../share/masterGames.mjs";
import { aliasName } from "./lib/pgnParse.mjs";
import { samePerson } from "../src/lib/masterGiven.js";
import { decodeMoves } from "../src/lib/moveCodec.js";
registerHooks({ load(u, c, n) { return u.endsWith(".json") ? n(u, { ...c, importAttributes: { type: "json" } }) : n(u, c); } });
const { masterName } = await import("../src/data/masterNames.js"), { CHAMPIONS } = await import("../src/data/worldChampions.js");
const rd = (f) => JSON.parse(readFileSync(new URL("../" + f, import.meta.url), "utf8"));
const slugs = rd("src/data/masterSlugs.json").bySlug, P = rd("src/data/masterProfiles.json").p, DB = rd("data/master-games.json").games;
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, ""), keyOf = (raw) => { const x = aliasName(String(raw || "").split(":")[0]), [s, g = ""] = x.includes(",") ? x.split(",") : [x.split(" ")[0], x.split(" ").slice(1).join(" ")]; return norm(s) + "|" + norm(g).slice(0, 1); };
const surname = (raw) => { const s = String(raw || "").split(":")[0].trim(), cn = s.match(/^(Ding|Hou|Wang|Wei|Xie|Xu|Ye|Yu|Bu|Ni|Zhu|Le|Li), ?([A-Za-z]{2}.*)$/); if (cn) return cn[1] + " " + cn[2].trim(); return (s.includes(",") ? s.split(",")[0] : s.split(" ").length > 1 && !/^(Ding|Hou|Wang|Wei|Xie|Xu|Ye|Yu|Bu|Ni|Zhu|Le|Li)\b/.test(s) ? s.split(" ").slice(-1)[0] : s).replace(/\d+$/, "").trim(); };
const finish = (moves, color) => { const c = new Chess(); let m; for (const x of moves) m = c.move(x); const pieces = c.board().flat().filter(Boolean).length; return { fen: c.fen().split(" ")[0], last: [m.from, m.to], side: color, pieces, mate: c.isCheckmate(), bylast: m.color === color }; };
const need = new Set(Object.values(slugs).map((v) => keyOf(P[v.key].name))), wins = new Map();
// 성과 첫 글자가 같아도 이름이 어긋나면 다른 사람의 대국이다(BUG-385)
const winsOf = (raw) => { const k = keyOf(raw); return (wins.get(k) || []).filter((x) => samePerson(x.me, raw, k)); };
for (const g of DB) for (const [me, op, res, color] of [["white", "black", "1-0", "w"], ["black", "white", "0-1", "b"]]) if (g.result === res && g[me] && g[op]) { const k = keyOf(g[me]); if (need.has(k)) { if (!wins.has(k)) wins.set(k, []); wins.get(k).push({ g, me: g[me], opp: g[op], color }); } }
const score = (f, i) => (f.mate ? 40 : 0) + (f.bylast ? 12 : 0) + Math.min(f.pieces, 24) - i * .4 - (f.pieces < 12 ? 30 : 0);
const best = (list) => list.map((x, i) => { try { const f = finish(x.moves, x.color); return { ...x, ...f, s: score(f, i) }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.s - a.s)[0];
// 상대의 한국어 성. 한국어 표기가 없는 이름은 로마자를 그대로 쓴다
const KO_SHORT = { "폴가르 유디트": "폴가르", "베르케시 페렌츠": "베르케시", "러포르트 리차르드": "러포르트", "딩 리런": "딩리런", "웨이 이": "웨이이", "비디트 구지라티": "비디트", "아라빈드 치탐바람": "아라빈드", "구케시 디": "구케시" };
const koOpp = (raw) => { const k = masterName(String(raw).split(":")[0], "ko"); if (KO_SHORT[k]) return KO_SHORT[k]; return /[가-힣]/.test(k) ? k.replace(/^\S+ (?=\S)/, "") : null; };
const out = {}, from = { picked: 0, best: 0, db: 0 };
for (const [slug, v] of Object.entries(slugs)) {
  const p = P[v.key], raw = p.name.split(":")[0], pick = PICKED[slug]; let g;
  if (pick && pick.san) { g = best([{ moves: pick.san.split(" "), color: pick.color, opp: pick.opp, year: pick.year }]); if (!g || (!g.mate && !pick.resigned)) throw new Error(slug + ": 적어 둔 기보가 메이트로 끝나지 않음"); from.picked++; }
  else if (pick) { const [o, d, n] = pick.db, hit = winsOf(raw).find((x) => norm(x.opp).startsWith(norm(o)) && x.g.date.startsWith(d) && x.g.moves.trim().split(/\s+/).length === n); if (!hit) throw new Error(slug + ": 고른 대국이 DB에 없음"); g = best([{ moves: hit.g.moves.trim().split(/\s+/), color: hit.color, opp: hit.opp, year: +hit.g.date.slice(0, 4) }]); from.picked++; }
  else if (p.best.length) { g = best(p.best.map(([year, , opp, , color, code]) => ({ moves: decodeMoves(code), color, opp, year }))); from.best++; }
  else { g = best(winsOf(raw).filter((x) => { const n = (x.g.moves || "").trim().split(/\s+/).length; return n >= 15 && n < 160 && /^\d{4}/.test(x.g.date || "") && !/^(NN|N\.?N|Amateur|\?)/i.test(x.opp); }).slice(0, 400).map((x) => ({ moves: x.g.moves.trim().split(/\s+/), color: x.color, opp: x.opp, year: +x.g.date.slice(0, 4) }))); from.db++; }
  if (!g) { console.log("대국 없음", slug, v.key, winsOf(raw).length); continue; }
  const t = TITLES[slug]; let title = null;
  if (t) { const mine = CHAMPIONS.filter((c) => typeof t === "number" ? c.no === t : norm(c.name) === norm(v.name)); if (typeof t === "number" && !mine.length) throw new Error(slug + ": 챔피언 표에 없음"); title = [t, ...(t === "women" ? [] : [Math.min(...mine.map((c) => c.from)), mine.some((c) => c.to == null) ? null : Math.max(...mine.map((c) => c.to))])]; }
  out[slug] = { name: v.name, ko: masterName(raw, "ko"), peak: p.peak[0] > 0 ? p.peak : null, years: [p.y0, p.y1], title, fen: g.fen, last: g.last, side: g.side, opp: pick && pick.san ? pick.opp : surname(g.opp), oppKo: koOpp(g.opp), year: g.year };
}
writeFileSync(new URL("../share/masters.json", import.meta.url), "{\n" + Object.entries(out).map(([k, v]) => JSON.stringify(k) + ":" + JSON.stringify(v)).join(",\n") + "\n}\n");
console.log("마스터 " + Object.keys(out).length + "명", from);
