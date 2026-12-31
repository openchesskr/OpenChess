// (v0.9.4, 사용자 요청) 마스터마다 다른 미리보기 카드. 자료는 share/masters.json(build-share-masters.mjs), 그림 틀과 언어별 소개말이 여기 있다.
//  그림은 두 벌이다: ko(한국어 이름)와 intl(로마자 이름, 숫자와 모양만 있어 나머지 6개 언어가 함께 쓴다). 7개 언어를 다 그리면 용량이 3배가 넘는다. 제목과 소개말은 언어마다 다르다.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { C, piece } from "../../src/lib/storeArt.js";
export const MASTERS = JSON.parse(readFileSync(new URL("../../share/masters.json", import.meta.url), "utf8"));
/** 합쳐진 선수의 옛 주소 → 지금 주소(BUG-366) */
export const MASTER_MOVED = JSON.parse(readFileSync(new URL("../../src/data/masterSlugs.json", import.meta.url), "utf8")).moved;
export const MASTER_SETS = ["ko", "intl"], masterSet = (lang) => (lang === "ko" ? "ko" : "intl");
const { cr, br, dk, dk2, go, go2 } = C;
// [왼쪽 바탕, 밝은 칸, 어두운 칸, 마지막 수 칸(밝은, 어두운)]. 흰 말(크림)과 검은 말(짙은 갈색)이 모두 또렷하게 보이는 중간 밝기만 쓴다
const PAL = [["#4A2E1A", "#CDA878", "#9A6B42"], ["#1F3B30", "#A9BF9F", "#5F8A70"], ["#22324D", "#A8B8CC", "#64809F"], ["#54222A", "#D3A79C", "#A35F58"], ["#1D4148", "#9FC0BF", "#558B8E"], ["#3B2A4A", "#BBA9C8", "#836C99"]];
const CHAMP = [dk, "#E2BD72", "#B07F35"], WOMEN = ["#4B1830", "#E0AFAE", "#B0646F"];
const NAME = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const look = (slug, m) => (m.title ? (m.title[0] === "women" ? WOMEN : CHAMP) : PAL[createHash("sha1").update(slug).digest()[0] % PAL.length]);
function boardArt(m, [, a, b]) {
  const S = 78.75, flip = m.side === "b", at = (x, y) => (flip ? [7 - x, 7 - y] : [x, y]); let s = `<rect width="630" height="630" fill="${a}"/>`;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) s += `<rect x="${x * S}" y="${y * S}" width="${S}" height="${S}" fill="${b}"/>`;
  const gold = m.title && m.title[0] !== "women";
  for (const [i, q] of m.last.entries()) { const [x, y] = at(q.charCodeAt(0) - 97, 8 - +q[1]); s += `<rect x="${x * S}" y="${y * S}" width="${S}" height="${S}" fill="${gold ? (i ? "#C2623C" : "#DC9467") : i ? go : "#E8C67C"}"/>`; }
  m.fen.split("/").forEach((r, y) => { let x = 0; for (const c of r) { if (+c) { x += +c; continue; } const [X, Y] = at(x, y), w = c !== c.toLowerCase(), l = c.toLowerCase(); s += piece(NAME[l], X * S, Y * S + S * .02, S / 100, w ? cr : dk, w ? "#E2D0AE" : dk2); x++; } });
  return s;
}
/** 이름을 두 줄로: 긴 줄이 가장 짧아지게 나눈다. 성 앞에 붙는 말(De, Van)은 성과 떼지 않는다. */
export function twoLines(name) {
  const w = name.split(" "); if (w.length < 2 || (/[가-힣]/.test(name) && name.length < 7)) return [name];   // 짧은 한국어 이름은 한 줄에 크게
  let best = null; for (let i = 1; i < w.length; i++) { if (/^(De|Van|드|판|반|데|더)$/.test(w[i - 1])) continue; const p = [w.slice(0, i).join(" "), w.slice(i).join(" ")], n = Math.max(p[0].length, p[1].length); if (!best || n < best[1]) best = [p, n]; }
  return best ? best[0] : [name];
}
const span = (a, b) => (a === b ? String(a) : a + "–" + (b == null ? "" : b));
const crown = `<svg width="38" height="30" viewBox="0 0 38 30" style="flex:none"><path d="M3 24L0 6L10 13L19 0V24z" fill="${dk2}"/><path d="M19 0L28 13L38 6L35 24H19z" fill="${dk}"/><path d="M3 26H35V30H3z" fill="${br}"/><path d="M19 13L23 18L19 23L15 18z" fill="${cr}"/></svg>`;
const up = `<svg width="22" height="26" viewBox="0 0 22 26" style="flex:none"><path d="M11 0L0 13H6V26H11z" fill="${go}"/><path d="M11 0L22 13H16V26H11z" fill="${go2}"/></svg>`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** 카드 한 장의 내용. set: "ko" | "intl" */
export function masterCard(slug, set) {
  const m = MASTERS[slug], ko = set === "ko", pal = look(slug, m), t = m.title, tag = t && (ko ? { women: "여자 세계 챔피언", fide: "FIDE 세계 챔피언" }[t[0]] || t[0] + "대 세계 챔피언" : t[0] === "women" ? "" : span(t[1], t[2]));
  return { bg: pal[0], ink: cr, lines: twoLines(ko ? m.ko : m.name), art: boardArt(m, pal), tagBg: t && t[0] === "women" ? "#E9BFC0" : go,
    tag: t ? `${crown}${tag ? `<span>${esc(tag)}</span>` : ""}` : "",
    foot: (m.peak ? `<span style="display:flex;align-items:center;gap:9px;font-weight:800;font-size:40px;color:${cr}">${up}${m.peak[0]}</span>` : "") + `<span style="font-weight:700;font-size:27px;color:${cr};opacity:.72">vs ${esc((ko && m.oppKo) || m.opp)}, ${m.year}</span>` };
}
export const masterHash = (slug, set) => createHash("sha1").update(JSON.stringify(masterCard(slug, set)).replace(/oc-art-\d+/g, "")).digest("hex").slice(0, 10);

// 소개말: [대수를 넣은 세계 챔피언, FIDE 세계 챔피언, 여자 세계 챔피언, 최고 레이팅, 마무리]
const ord = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const TEXT = {
  ko: [(n, y) => `${n}대 세계 챔피언(${y}).`, (y) => `FIDE 세계 챔피언(${y}).`, "여자 세계 챔피언.", (r, y) => `최고 레이팅 ${r}(${y}년).`, "전적과 즐겨 두는 오프닝, 자주 만난 상대, 기보를 한곳에서 보세요."],
  en: [(n, y) => `${ord(n)} World Champion (${y}).`, (y) => `FIDE World Champion (${y}).`, "Women's World Champion.", (r, y) => `Peak rating ${r} (${y}).`, "See the record, favorite openings, frequent opponents and games in one place."],
  es: [(n, y) => `${n}.º campeón del mundo (${y}).`, (y) => `Campeón del mundo de la FIDE (${y}).`, "Campeona del mundo femenina.", (r, y) => `Elo máximo: ${r} (${y}).`, "Resultados, aperturas favoritas, rivales frecuentes y partidas en un solo lugar."],
  ja: [(n, y) => `第${n}代世界チャンピオン(${y})。`, (y) => `FIDE世界チャンピオン(${y})。`, "女子世界チャンピオン。", (r, y) => `最高レーティング${r}(${y}年)。`, "戦績、得意なオープニング、よく当たる相手、棋譜をまとめて見られます。"],
  zh: [(n, y) => `第${n}位世界冠军（${y}）。`, (y) => `国际棋联世界冠军（${y}）。`, "女子世界冠军。", (r, y) => `最高等级分${r}（${y}年）。`, "战绩、常用开局、常遇对手和棋谱，一页看全。"],
  hi: [(n, y) => `${n}वें विश्व चैंपियन (${y})।`, (y) => `FIDE विश्व चैंपियन (${y})।`, "महिला विश्व चैंपियन।", (r, y) => `सर्वोच्च रेटिंग ${r} (${y})।`, "रिकॉर्ड, पसंदीदा ओपनिंग, अक्सर मिले प्रतिद्वंद्वी और गेम एक ही जगह देखें।"],
  uz: [(n, y) => `${n}-jahon chempioni (${y}).`, (y) => `FIDE jahon chempioni (${y}).`, "Ayollar oʻrtasida jahon chempioni.", (r, y) => `Eng yuqori reyting: ${r} (${y}).`, "Natijalar, sevimli debyutlar, koʻp uchragan raqiblar va partiyalar bir joyda."],
};
const HI = { 1: "पहले", 2: "दूसरे", 3: "तीसरे", 4: "चौथे", 6: "छठे" };
export function masterText(slug, lang) {
  const m = MASTERS[slug], [no, fide, women, peak, end] = TEXT[lang], t = m.title, parts = [];
  if (t) { let s = t[0] === "women" ? women : t[0] === "fide" ? fide(span(t[1], t[2])) : no(t[0], span(t[1], t[2])); if (lang === "hi" && HI[t[0]]) s = s.replace(t[0] + "वें", HI[t[0]]); parts.push(s); }
  if (m.peak) parts.push(peak(...m.peak));
  return [lang === "ko" ? m.ko : m.name, [...parts, end].join(/ja|zh/.test(lang) ? "" : " ")];
}
