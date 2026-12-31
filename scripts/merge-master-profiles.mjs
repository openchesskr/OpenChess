#!/usr/bin/env node
/** (v0.9.4, 사용자 요청 BUG-366) 로마자 표기 차이로 둘로 갈라진 마스터 프로필을 하나로 합친다. 어떤 표기가 같은 사람인지는 src/lib/masterAlias.js가 정한다.
 *  · 대표 프로필(선수별 기보 묶음)은 그대로 두고, 그 프로필에 기록이 없는 해의 대국만 저장소의 대국 자료에서 모아 더한다(같은 대국을 두 번 세지 않는다).
 *  · 다른 선수 프로필의 "자주 만난 상대"와 "대표 대국"에 남은 옛 표기도 대표 표기로 바꾸고, 같은 상대가 두 줄이면 합친다.
 *  · 주소표(masterSlugs.json)에서 옛 주소는 moved로 옮긴다. 옛 링크는 합쳐진 페이지로 열린다.
 *  이미 합쳤으면 아무것도 바꾸지 않는다. 실행: node scripts/merge-master-profiles.mjs */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { decodeMoves } from "../src/lib/moveCodec.js";
import { MASTER_ALIAS, aliasKey, aliasSurname } from "../src/lib/masterAlias.js";
import { computeProfile, ecoNameTable, mergeProfiles } from "./lib/masterProfileStats.mjs";
import { ascii, personKey } from "./lib/masterNames.mjs";
const url = (f) => new URL("../" + f, import.meta.url), rj = (f) => JSON.parse(readFileSync(url(f), "utf8"));
const prof = rj("src/data/masterProfiles.json"), slugs = rj("src/data/masterSlugs.json"), P = prof.p; slugs.moved ||= {};
const nosp = (k) => k.replace(/ /g, ""), pairs = Object.keys(P).filter((k) => MASTER_ALIAS[nosp(k)]).map((k) => [k, aliasKey(nosp(k))]);
for (const [, to] of pairs) if (!P[to]) throw new Error("대표 프로필이 없음: " + to);
if (pairs.length) {
  const tree = rj("src/data/openings.json").tree, ecoName = ecoNameTable(tree), want = new Map(pairs.map(([, to]) => [to, []]));
  const ecoOf = (mv) => { let eco = "", key = ""; for (const s of mv.slice(0, 30)) { const m = tree[key] && (tree[key].moves || []).find((x) => x.san === s); if (!m) break; if (m.eco) eco = m.eco; key = key ? key + " " + s : s; } return eco; };
  const put = (w, b, we, be, res, y, ev, eco, getMoves) => { const kw = personKey(w), kb = personKey(b); if (!want.has(kw) && !want.has(kb)) return; let moves; try { moves = getMoves(); } catch { return; }
    for (const [k, isW] of [[kw, true], [kb, false]]) if (want.has(k)) want.get(k).push({ isW, res, y, myElo: +(isW ? we : be) || 0, oppElo: +(isW ? be : we) || 0, opp: isW ? b : w, moves, eco: eco || ecoOf(moves), ev }); };
  for (const g of rj("data/master-games.json").games) if (g.white && g.black) put(g.white, g.black, g.whiteElo, g.blackElo, { "1-0": "W", "0-1": "B", "1/2-1/2": "D" }[g.result] || "?", +String(g.date || "").slice(0, 4) || 0, g.event || "", g.eco, () => (g.moves || "").split(" ").filter(Boolean));
  for (const f of readdirSync(url("src/data/tournaments")).filter((x) => x.endsWith(".json"))) for (const ed of rj("src/data/tournaments/" + f).eds) for (const g of ed.g) {
    const W = ed.pl[g[2]], B = ed.pl[g[3]]; if (!W || !B || g[4] == null || g[4] < 0 || typeof g[5] !== "string") continue;
    put(W[0], B[0], W[1], B[1], g[4] === 2 ? "W" : g[4] === 0 ? "B" : "D", ed.y || 0, ed.ev || "", "", () => decodeMoves(g[5])); }
  for (const [from, to] of pairs) {
    const a = P[to], years = new Set(a.elo.map((x) => x[0])), seen = new Set(), first = Math.max(a.elo[0][0], 1971);
    // 1971년(엘로가 시작된 해) 뒤로 엘로 기록이 없는 해 = 대표 프로필에 대국이 없는 해
    const recs = want.get(to).filter((r) => { const k = [r.y, r.res, r.isW, r.moves.slice(0, 24).join(" ")].join("|"); if (!(r.y >= first) || years.has(r.y) || seen.has(k)) return false; seen.add(k); return true; });
    // 상대 이름은 이름을 온전히 적은 표기로(같은 성, 이름 첫 글자 가운데 가장 긴 것)
    const long = new Map(); for (const r of want.get(to)) { const k = personKey(r.opp), n = r.opp.replace(/,(?=\S)/, ", "); if (!long.has(k) || n.length > long.get(k).length) long.set(k, n); } for (const r of recs) r.opp = long.get(personKey(r.opp));
    const b = recs.length ? computeProfile(a.name, recs, ecoName, 1, true) : null;
    if (b) P[to] = mergeProfiles(a, b);
    console.log(from + " → " + to + ": " + a.n + "판 + 빠진 해 " + (b ? b.n + "판(" + [...new Set(recs.map((r) => r.y))].sort().join(" ") + ")" : "없음") + " = " + P[to].n + "판, 최고 " + P[to].peak.join("/"));
    delete P[from];
    const slugOf = (key) => Object.keys(slugs.bySlug).find((s) => slugs.bySlug[s].key === key), old = slugOf(from), now = slugOf(to);
    if (old && now) { delete slugs.bySlug[old]; slugs.moved[old] = now; }
  }
}
// 다른 프로필에 남은 옛 표기
const fix = (n) => { const i = n.indexOf(","); if (i < 0) return n; const s = n.slice(0, i), g = n.slice(i + 1), t = aliasSurname(s, g); return t === s ? n : t + "," + g; };
let renamed = 0;
for (const p of Object.values(P)) {
  if (![...p.opp.map((o) => o[0]), ...p.best.map((b) => b[2])].some((n) => fix(n) !== n)) continue; renamed++;
  const m = new Map(); for (const [n, ...c] of p.opp) { const f = fix(n), k = ascii(f.split(",")[0]) + "|" + ascii(f.split(",")[1] || "").slice(0, 1), x = m.get(k); m.set(k, x ? [x[0], ...x.slice(1).map((v, i) => v + c[i])] : [f, ...c]); }
  p.opp = [...m.values()].sort((a, b) => b[1] - a[1]); for (const b of p.best) b[2] = fix(b[2]);
}
writeFileSync(url("src/data/masterProfiles.json"), JSON.stringify(prof));
writeFileSync(url("src/data/masterSlugs.json"), JSON.stringify(slugs) + "\n");
console.log("프로필 " + Object.keys(P).length + "명, 상대 이름을 고친 프로필 " + renamed + "명");
