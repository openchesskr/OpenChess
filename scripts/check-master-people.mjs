#!/usr/bin/env node
/** (v0.9.6, BUG-385) 성과 이름 첫 글자만 같은 다른 선수가 한 사람으로 합쳐지거나, 남의 프로필이 붙지 않는지 검사한다(prebuild).
 *  ① 묶는 규칙(scripts/lib/masterNames.mjs): 다른 이름은 나누고, 줄인 표기와 로마자 표기 차이는 한 사람으로
 *  ② 실제 대국 DB: 도감 선수마다 대표 이름과 어긋나는 표기의 대국이 섞여 있지 않고, 도감 목록(dbMasters.json)이 지금 규칙으로 만든 것과 같다
 *  ③ 앱의 찾기(findProfile, slugForName, 한국어 이름): 다른 사람의 프로필이나 이름이 붙지 않고, 프로필과 주소와 이름이 서로 맞는다
 *  실행: node scripts/check-master-people.mjs */
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
registerHooks({ load(url, ctx, next) { return url.endsWith(".json") ? next(url, { ...ctx, importAttributes: { type: "json" } }) : next(url, ctx); } });
const { peopleIndex, bestName } = await import("./lib/masterNames.mjs");
const { givenToks, sameGiven, samePerson } = await import("../src/lib/masterGiven.js");
const { findProfile } = await import("../src/lib/masterProfile.js");
const { slugForName } = await import("../src/lib/masterPages.js");
const { masterName } = await import("../src/data/masterNames.js");
const rj = (p) => JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8")), fails = [], ok = (c, m) => { if (!c) fails.push(m); };

// ① [이름, 엘로, 연도, 판수]
const group = (rows) => { const ix = peopleIndex(); for (const [n, e, y, c = 1] of rows) for (let i = 0; i < c; i++) ix.add(n, e, y); ix.finish(); return (a, b) => ix.resolve(a) === ix.resolve(b); };
const split = (why, a, b, rows) => ok(!group(rows)(a, b), "다른 사람을 합침(" + why + "): " + a + " / " + b), join = (why, a, b, rows) => ok(group(rows)(a, b), "같은 사람을 나눔(" + why + "): " + a + " / " + b);
split("이름이 다름", "Larsen, Bent", "Larsen, Bjorn", [["Larsen, Bent", 2660, 1970, 50], ["Larsen, Bjorn", 0, 1993]]);
split("가운데 머리글자", "Petrosian,TL", "Petrosian, Tigran V", [["Petrosian,TL", 2671, 2010, 9], ["Petrosian, Tigran V", 2645, 1970, 9]]);
split("짧은 이름", "Wang Yue", "Wang Yu A", [["Wang Yue", 2756, 2010, 30], ["Wang Yu A", 2398, 2010, 8]]);
split("엘로가 먼 머리글자", "Narayanan,SL", "Narayanan,Sri", [["Narayanan,SL", 2695, 2020, 20], ["Narayanan,Sri", 2559, 2020, 9]]);
split("복합 성", "Cruz,Cr", "Cruz Lopez Claret, Carlos", [["Cruz,Cr", 2579, 2010, 9], ["Cruz Lopez Claret, Carlos", 2305, 1992, 6]]);
join("줄인 이름", "Larsen,Be", "Larsen, Bent", [["Larsen, Bent", 2660, 1999, 50], ["Larsen,Be", 2470, 2004, 3]]);
join("로마자", "Dreev, Aleksey", "Dreev, Alexey", [["Dreev, Alexey", 2679, 1999, 9], ["Dreev, Aleksey", 2668, 2013, 4]]);
join("한 글자 차이", "Kaidanov, Gregory S", "Kaidanov, Grigory S", [["Kaidanov, Grigory S", 2645, 1999, 9], ["Kaidanov,G", 2646, 2003, 5], ["Kaidanov,G", 2640, 2011, 4], ["Kaidanov, Gregory S", 2574, 2013]]);
join("머리글자", "Nielsen,PH", "Nielsen, Peter Heine", [["Nielsen,PH", 2700, 2010, 9], ["Nielsen, Peter Heine", 2681, 2000, 9]]);
join("복합 성", "Dominguez,L", "Dominguez Perez, Leinier", [["Dominguez,L", 2677, 2007, 9], ["Dominguez Perez, Leinier", 2757, 2011, 9]]);

// ②
const dex = rj("src/data/dbMasters.json").masters, want = new Map(dex.map((m) => [m[0], m])), ix = peopleIndex();
for (const g of rj("data/master-games.json").games) { const y = String(g.date || "").slice(0, 4); ix.add(g.white, g.whiteElo, y); ix.add(g.black, g.blackElo, y); }
const met = new Set();
for (const p of ix.finish().values()) {
  const n = bestName(p), m = want.get(n); if (!m || p.games < 10) continue;
  if (m[1] === p.games && m[2] === (p.elo || null)) met.add(n);
  const t = givenToks(n); let off = 0; for (const [x, c] of p.names) if (!sameGiven(givenToks(x), t)) off += c;
  ok(off <= Math.max(1, p.games * 0.02), n + ": 이름이 어긋나는 대국 " + off + "판이 섞임(" + [...p.names.keys()].join(" / ") + ")");
}
ok(met.size >= 850, "도감 목록이 지금 묶는 규칙과 다름(" + met.size + "명만 일치). node scripts/build-db-masters.mjs");

// ③
const prof = rj("src/data/masterProfiles.json"), slugs = rj("src/data/masterSlugs.json").bySlug;
for (const n of ["Hansen, Lars Bo", "Hansen, Eric", "Le, Tuan Minh", "Svane, Frederik", "Van Foreest, Lucas", "Petrosian, Tigran L", "Christiansen, Johan-Sebastian", "Muzychuk, Anna", "Xu, Jun"]) { const p = findProfile(prof, n); ok(!p, n + "에게 다른 사람의 프로필이 붙음: " + (p && p.name)); ok(!slugForName(n), n + "이 다른 사람의 페이지로 이어짐: " + slugForName(n)); }
for (const n of ["Bobby Fischer", "Vidit Gujrathi", "Larsen, Bent", "Saric, Ivan", "Donchenko,Alexa", "Nielsen,PH", "Petrosian, Tigran V", "Salem Saleh", "Wilhelm Steinitz"]) ok(findProfile(prof, n) && slugForName(n), n + "의 프로필이나 페이지를 찾지 못함");
for (const [slug, v] of Object.entries(slugs)) {
  const p = prof.p[v.key]; if (!p) continue;
  ok(samePerson(p.name, v.name, v.key) && findProfile(prof, v.name) === p && slugForName(p.name) === slug, "프로필, 이름, 주소가 서로 다른 사람: " + slug + " / " + v.name + " / " + p.name);
  ok(samePerson(slug.replace(/-\d+$/, "").replace(/-/g, " "), v.name, v.key), "주소가 다른 사람의 이름임: " + slug + " (" + v.name + ")");
}
ok(masterName("Larsen, Bent", "ko") === "벤트 라르센" && masterName("Petrosian, TL", "ko") !== masterName("Petrosian, Tigran V", "ko") && /안드레이/.test(masterName("Esipenko, Andrey", "ko")), "한국어 이름이 다른 사람의 것임");
if (fails.length) { console.error("✖ check-master-people 실패:\n  " + fails.slice(0, 40).join("\n  ")); process.exit(1); }
console.log("✔ check-master-people: 도감 선수 " + dex.length + "명이 이름대로 묶이고, 프로필 " + Object.keys(prof.p).length + "개가 본인에게만 이어진다");
