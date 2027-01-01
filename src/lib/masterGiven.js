// (v0.9.6, BUG-385) 이름(given name)을 비교해 같은 사람인지 가린다. 성과 이름 첫 글자만 맞으면 같은 사람으로 보던 규칙이 Lars Bo Hansen에게 Carsten Hansen의
//  프로필을, Le Tuan Minh에게 Le Quang Liem의 프로필을 붙였다. 앱(프로필과 주소 찾기)과 자료 스크립트(scripts/lib/masterNames.mjs)가 함께 쓴다.
const ascii = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, "").trim();
export const givenToks = (n) => { const i = n.indexOf(","); return i < 0 ? [] : ascii(n.slice(i + 1).replace(/[-.'’]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\b[A-Z]{2,3}\b/g, (x) => [...x].join(" "))).split(" ").filter(Boolean); };
export const fits = (y, x) => {   // 표기 y가 표기 x와 어긋나지 않는가(같은 사람의 줄인 표기일 수 있는가)
  if (!y.length) return true; if (!x.length) return false;
  if (x[0].startsWith(y[0]) && y.length === 1) return true;
  const yj = y.join(""), xi = x.map((w) => w[0]).join("");
  if (xi.startsWith(yj)) return true;                                   // 머리글자: "PH" ↔ Peter Heine
  return y.every((w, k) => x[k] && x[k].startsWith(w));                 // 낱말별 앞부분: "Lars B" ↔ Lars Bo
};
// 로마자 표기 차이를 지운 꼴: Alexey, Aleksei → aleksi / Evgenij, Evgeny → evgeni / Shakhriyar, Shahriar → shahriar
const roman = (w) => w.replace(/x/g, "ks").replace(/kh/g, "h").replace(/ph/g, "f").replace(/c(?!h)/g, "k").replace(/w/g, "v").replace(/[yj]/g, "i").replace(/ei$/, "i").replace(/(.)\1+/g, "$1");
// 한 글자 차이(바뀜, 빠짐, 자리 바꿈)까지
const oneOff = (a, b) => {
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
  return x.length <= 1 && y.length <= 1 || x.length === 2 && y === x[1] + x[0];
};
/** 이름 낱말이 같은 사람의 것일 수 있는가. 3: 머리글자만 맞음(다른 증거가 더 있으면 좋다), 2: 한쪽이 다른 쪽을 줄인 표기, 1: 로마자 표기만 다름, 0: 다른 이름 */
export const sameGiven = (a, b) => {
  if (fits(a, b) || fits(b, a)) return 2;
  // 머리글자가 더 붙은 표기: "AV"와 Alexandr. 겹치는 낱말이 모두 맞으면 된다("TL"과 Tigran V는 L과 V가 어긋나 다른 사람).
  if (a.slice(0, b.length).every((w, i) => (w.length === 1 || b[i].length === 1) && w[0] === b[i][0] || w === b[i])) return 3;
  const x = a.map(roman), y = b.map(roman); if (x.join(" ") === y.join(" ")) return 2; if (fits(x, y) || fits(y, x)) return 1;
  const p = x[0], q = y[0]; return p.length >= 6 && q.length >= 6 && oneOff(p, q) && (fits(x.slice(1), y.slice(1)) || fits(y.slice(1), x.slice(1))) ? 1 : 0;
};
// 널리 쓰는 애칭
const NICK = { bobby: "robert", wilhelm: "william" };
// 표기만으로는 가릴 수 없는 동명이인: 세계 챔피언 Tigran V. Petrosian과 1984년생 Tigran L. Petrosian
const OTHER = { "petrosian|t": /^t\w* l/ };
/** 순서가 제각각인 이름에서 키("성|첫 글자")의 성을 뺀 나머지 낱말. "Xu Yuhua"와 "xu|y" → ["yuhua"] */
const givenFor = (name, key) => {
  let t; if (String(name).includes(",")) t = givenToks(String(name));
  else {
    const sur = key.split("|")[0].replace(/ /g, ""), w = givenToks("x, " + name);
    const cut = (from, n) => w.slice(from, from + n).join("") === sur && [...w.slice(0, from), ...w.slice(from + n)];
    t = null; for (let n = 1; n <= w.length && !t; n++) t = cut(w.length - n, n) || cut(0, n);
    t = t || w;
  }
  return t.map((x) => NICK[x] || x);
};
/** 같은 키로 찾은 두 이름이 정말 같은 사람일 수 있는가. 이름이 비었거나 머리글자 하나뿐이면 키가 맞은 것으로 충분하고, 긴 낱말 하나가 같아도(A.R. Saleh, Salem Saleh) 맞다고 본다. */
export const samePerson = (a, b, key) => {
  const x = givenFor(a, key), y = givenFor(b, key), o = OTHER[key];
  if (o && o.test(x.join(" ")) !== o.test(y.join(" "))) return false;
  return x.join("").length <= 1 || y.join("").length <= 1 || sameGiven(x, y) > 0 || x.some((w) => w.length >= 4 && y.includes(w));
};
