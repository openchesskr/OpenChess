// (v0.7.5) 마스터 대국 DB의 선수 표기 묶기 공용 도구 — 도감 선수 목록(build-db-masters)과 DB 기반 프로필 보충(build-master-profiles-db)이 같은 규칙으로 같은 사람을 찾는다.
//  "Carlsen,M" · "Carlsen, Magnus"는 성 + 이름 첫 글자 키("carlsen|m")로 합친다. 나라 코드·마침표는 지우고, 쉼표 없는 "Ding Liren"은 첫 낱말을 성으로 본다.
//  (v0.9.6 BUG-385) 첫 글자가 같아도 이름이 어긋나면 나눈다. 예전엔 Bent Larsen과 Bjorn Larsen이 한 사람이 되고, 가장 긴 표기라는 이유로 다른 사람 이름이 붙었다.
//  (v0.7.7 BUG-152) 이름 끝의 숫자("Fedoseev,Vl3" · "Sokolov,And1")는 FIDE가 동명이인을 가르는 표지라 지우지 않고 키에 남긴다("fedoseev|v#3").
//  예전엔 숫자를 지워 1997~98년의 "Fedoseev, Vladimir"(2375)와 1995년생 GM "Fedoseev,Vl3"이 한 사람이 됐다. 숫자 없는 표기가 같은 사람의
//  다른 표기일 수도 있어, 숫자 표지가 하나뿐이고 활동 연도가 겹치면(finish 단계) 다시 합친다.
import { aliasSurname } from "../../src/lib/masterAlias.js";
import { fits, givenToks, sameGiven } from "../../src/lib/masterGiven.js";
export const ascii = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, "").trim();
export const clean = (raw) => String(raw).replace(/\d+/g, "").replace(/\s+[A-Z]{3}$/, "").replace(/\.$/, "").replace(/\s+/g, " ").trim();
const split0 = (raw0) => { const raw = clean(raw0), i = raw.indexOf(","); if (i >= 0) return [raw.slice(0, i).trim(), raw.slice(i + 1).trim()]; const t = raw.split(" "); return t.length > 1 ? [t[0], t.slice(1).join(" ")] : [raw, ""]; };
/** [성, 이름]. 표기가 갈리는 마스터는 대표 성으로 바꾼다(BUG-366). */
export const split = (raw) => { const [sur, giv] = split0(raw); return [aliasSurname(sur, giv), giv]; };
/** FIDE 동명이인 표지(이름 끝 숫자, 1~9) — 없으면 "". */
export const fideTag = (raw) => { const m = /[A-Za-z.](\d)\s*(?:[A-Z]{3})?$/.exec(String(raw || "").trim()); return m ? m[1] : ""; };
export const personKey = (raw) => { const [sur, giv] = split(raw), tag = fideTag(raw); return ascii(sur.replace(/-/g, " ")) + "|" + ascii(giv).slice(0, 1) + (tag ? "#" + tag : ""); };

const nameOf = (sur, giv) => sur + (giv ? ", " + giv : "");
// 활동이 몇 년까지 끊겨도 같은 사람으로 볼지. 머리글자뿐이면 어긋난다는 증거가 없으므로 제한하지 않는다.
const reach = (m, t) => (t.join("").length <= 2 ? Infinity : m >= 2 ? 15 : 10);
// "SL"과 Sri처럼 첫 글자만으로 맞는 표기는 최고 엘로가 비슷해야 같은 사람으로 본다(S. L. Narayanan 2695, Srihari 2559).
const closeElo = (m, a, b) => m !== 3 || !a.elo || !b.elo || Math.abs(a.elo - b.elo) <= 100;
const yearGap = (a, b) => (!a.y0 || !b.y0 ? 0 : Math.max(0, a.y0 - b.y1, b.y0 - a.y1));

/** 선수 표기 묶음. add(원래 표기, 엘로)로 쌓고 finish()로 복합 성 합치기까지 끝낸 Map(key → { sur, names, games, elo })과 resolve(원래 표기 → 최종 key)를 돌려준다. */
export function peopleIndex() {
  const people = new Map(), alias = new Map(), byName = new Map();
  const add = (raw, elo, year) => {
    if (!raw || raw === "?") return;
    const [sur, giv] = split(raw), key = personKey(raw);
    let p = people.get(key); if (!p) { p = { sur, names: new Map() }; people.set(key, p); }
    const nm = nameOf(sur, giv); let v = p.names.get(nm); if (!v) { v = { c: 0, elo: 0, y0: 0, y1: 0 }; p.names.set(nm, v); }
    const e = parseInt(elo, 10), y = parseInt(year, 10); v.c++;
    if (e > v.elo) v.elo = e; if (y > 1000) { if (!v.y0 || y < v.y0) v.y0 = y; if (y > v.y1) v.y1 = y; }
  };
  const merge = (q, p) => { if (p.t && p.t.join("").length > q.t.join("").length) q.t = p.t; for (const [n, c] of p.names) q.names.set(n, (q.names.get(n) || 0) + c); q.games += p.games; q.elo = Math.max(q.elo, p.elo); if (p.y0 && (!q.y0 || p.y0 < q.y0)) q.y0 = p.y0; if (p.y1 > q.y1) q.y1 = p.y1; };
  const absorb = (from, to) => { merge(people.get(to), people.get(from)); people.delete(from); alias.set(from, to); };
  const compatible = (a, b) => [1, 2].includes(sameGiven(a.t, b.t));
  // 활동 연도가 겹치거나 3년 안으로 이어지면 같은 사람으로 볼 수 있다. 연도를 모르면(0) 겹친다고 본다(예전 동작).
  const near = (a, b) => !a.y0 || !b.y0 || (a.y0 <= b.y1 + 3 && b.y0 <= a.y1 + 3);
  /** (BUG-385) 성과 첫 글자만 같은 묶음을 이름이 맞는 사람끼리 나눈다. 대국이 가장 많은 사람이 원래 키를 갖고, 나머지는 "larsen|b~2"처럼 번호를 붙인다. */
  const separate = () => {
    for (const [key, p] of [...people]) {
      const list = [];
      for (const [nm, v] of [...p.names].sort((a, b) => b[0].length - a[0].length || b[1].c - a[1].c)) {   // 자세한 표기부터: 줄인 표기는 이미 나온 사람에 붙는다
        const t = givenToks(FULL[nm] || nm), fit = list.map((q) => ({ q, d: yearGap(q, v), m: sameGiven(q.t, t) })).filter((x) => x.m && closeElo(x.m, x.q, v) && x.d <= reach(x.m, t));
        // 후보가 여럿인 줄인 표기("Donchenko,A")는 활동 시기가 가까운 사람, 그다음 대국이 많은 사람의 것으로 본다.
        fit.sort((a, b) => (a.d > 5) - (b.d > 5) || b.q.games - a.q.games);
        let q = fit[0] && fit[0].q; if (!q) { q = { sur: p.sur, t, names: new Map(), games: 0, elo: 0, y0: 0, y1: 0 }; list.push(q); }
        merge(q, { names: new Map([[nm, v.c]]), games: v.c, elo: v.elo, y0: v.y0, y1: v.y1 });
      }
      // 줄인 표기까지 붙어 활동 시기가 넓어지면, 떨어져 보이던 로마자 표기 차이(Gregory, Grigory)가 이어진다.
      list.sort((a, b) => b.games - a.games || b.elo - a.elo);
      for (let i = list.length - 1; i > 0; i--) { const j = list.findIndex((q, k) => { const m = k < i && sameGiven(q.t, list[i].t); return m && closeElo(m, q, list[i]) && yearGap(q, list[i]) <= reach(m, list[i].t); }); if (j >= 0) { merge(list[j], list[i]); list.splice(i, 1); } }
      list.forEach((q, i) => { const k = i ? key + "~" + (i + 1) : key; people.set(k, q); for (const nm of q.names.keys()) byName.set(key + "/" + nm, k); });
    }
  };
  const finish = () => {
    separate();
    // (v0.7.7 BUG-152) 숫자 표지 없는 표기("Fedoseev, Vladimir")는, 같은 성·이름 첫 글자의 숫자 표지가 하나뿐이고 활동 연도가 겹칠 때만 그 사람에 합친다.
    //  표지가 둘 이상이거나 연도가 동떨어지면 별개의 사람으로 남긴다.
    const tagged = new Map();
    for (const k of people.keys()) { const i = k.indexOf("#"); if (i > 0) { const b = k.slice(0, i); if (!tagged.has(b)) tagged.set(b, []); tagged.get(b).push(k); } }
    for (const k of [...people.keys()].sort((a, b) => people.get(b).games - people.get(a).games)) {
      if (k.includes("#")) continue;
      const c = (tagged.get(k.split("~")[0]) || []).filter((x) => compatible(people.get(k), people.get(x))); if (c.length === 1 && near(people.get(k), people.get(c[0]))) absorb(k, c[0]);
    }
    // 복합 성의 앞부분만 쓴 표기("Dominguez, L" ↔ "Dominguez Perez, Leinier")는 같은 사람으로 합친다(앞부분 + 이름 첫 글자가 같고 후보가 하나일 때).
    // 후보 찾기를 "첫 낱말 + 이름 첫 글자" 표로 미리 묶어 둔다(모든 쌍을 비교하던 방식은 선수 4만 명에서 수십 분 걸렸다). 결과는 예전 방식과 같다:
    // 후보 = 키가 "sur + 공백"으로 시작하고 같은 이름 첫 글자 — 그런 키의 첫 낱말은 반드시 sur의 첫 낱말이므로 그 묶음 안에서만 찾으면 된다.
    const byHead = new Map();
    for (const k of people.keys()) { const [s, i] = k.split("~")[0].split("|"); const h = s.split(" ")[0] + "|" + i; if (!byHead.has(h)) byHead.set(h, []); byHead.get(h).push(k); }
    for (const key of [...people.keys()]) {
      if (!people.has(key)) continue;
      const [sur, ini] = key.split("~")[0].split("|"); if (!sur) continue;
      const pool = byHead.get(sur.split(" ")[0] + "|" + ini) || [];
      const cands = pool.filter((k) => k !== key && people.has(k) && k.startsWith(sur + " ") && compatible(people.get(key), people.get(k)));
      if (cands.length === 1) absorb(key, cands[0]);
    }
    return people;
  };
  const resolve = (raw) => { let k = personKey(raw); k = byName.get(k + "/" + nameOf(...split(raw))) || k; while (alias.has(k)) k = alias.get(k); return k; };
  return { add, finish, resolve, people };
}
/** 대표 표기 — "성, 이름" 꼴. 기본은 예전처럼 가장 긴 표기(같으면 자주 나온 쪽).
 *  (v0.7.7 BUG-170) 그런데 가장 긴 표기가 이름 첫 글자만 같은 다른 사람이나 한두 번 나온 오기일 때가 있었다
 *  (Garry Kasparov 771판이 2판짜리 "Kasparov,Georgy"로, Anatoly Karpov가 1판짜리 "Karpov, Alexander"로, Levon Aronian이 "Aronian,Laurel"로 표시).
 *  표기마다 "그 이름과 어긋나지 않는, 이름을 적은 표기"(이름의 앞부분 Gar → Garry, Ana → Anatoly)의 판수를 더한 지지도를 매겨,
 *  가장 긴 표기가 드물게(3판 이하·1% 미만) 나왔고 지지도도 최고 지지도의 절반에 못 미칠 때만 지지도가 가장 큰 표기(같으면 긴 쪽)로 바꾼다. */
// 자료에 줄인 이름만 있는 마스터의 온전한 이름(BUG-385에서 갈라낸 선수만. 확인된 것만 넣는다)
const FULL = { "Andersen, Mad": "Andersen, Mads", "Cruz, Cr": "Cruz, Cristhian", "Donchenko, Alexa": "Donchenko, Alexander", "Hess, Ro": "Hess, Robert", "Kraemer, Mart": "Kraemer, Martin", "Martinovic, Sa": "Martinovic, Sasa",
  "Petrosian, TL": "Petrosian, Tigran L", "Quesada Perez, Ya": "Quesada Perez, Yasser", "Santos Latasa, J": "Santos Latasa, Jaime", "Smirnov, Ant": "Smirnov, Anton", "Wagner, De": "Wagner, Dennis", "Zakhartsov, Vi": "Zakhartsov, Viacheslav" };
export const bestName = (p) => { const n = pickName(p); return FULL[n] || n; };
const pickName = (p) => {
  const all = [...p.names.entries()].map(([n, c]) => ({ n, c, t: givenToks(n) }));
  const byLen = (a, b) => b.n.length - a.n.length || b.c - a.c;
  const glued = (n) => /[a-z][A-Z]/.test(n.slice(n.indexOf(","))), longest = ([...all].filter((x) => !glued(x.n)).sort(byLen)[0]) || [...all].sort(byLen)[0];   // "MilosM"처럼 붙여 쓴 표기는 이름으로 쓰지 않는다
  // 머리글자뿐인 표기(이름 2글자 이하: "L"·"PH")는 여러 후보를 똑같이 지지하므로 셈에서 뺀다 — 이름을 적은 표기만 센다.
  const sup = (x) => all.reduce((s, y) => s + (y.t.join("").length >= 3 && fits(y.t, x.t) ? y.c : 0), 0);
  let best = longest, bestSup = sup(longest);
  for (const x of all) { const v = sup(x); if (v > bestSup || (v === bestSup && byLen(x, best) < 0)) { best = x; bestSup = v; } }
  // 가장 긴 표기가 그 선수 대국의 1% 미만·3판 이하로만 나온 표기(오기·다른 사람)일 때만 바꾼다 — 대표 이름은 한국어 표기표·주소의 키라 함부로 바꾸지 않는다.
  if (sup(longest) * 2 >= bestSup || longest.c > 3 || longest.c >= p.games * 0.01) return longest.n;
  // 고른 표기를 줄이지 않고 더 길게 쓴 표기가 있으면 그쪽("Alexa" → "Alexander", "Gawain" → "Gawain C B")
  const ext = all.filter((x) => x.n.length > best.n.length && fits(best.t, x.t)).sort(byLen);
  return ext.length ? ext[0].n : best.n;
};
