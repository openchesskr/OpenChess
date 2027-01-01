// (v0.9.4, BUG-366) 기보 자료마다 로마자 표기가 달라 두 사람으로 갈라지는 마스터. 표기 → 대표 성. 앱(프로필, 주소, 출전 대회 찾기)과 자료 스크립트(선수 묶기)가 함께 쓴다.
//  키는 "성(소문자, 공백 제거)|이름 첫 글자". 성이 같은 다른 사람(예: Jussupow, Ekaterina)은 이름 첫 글자가 달라 섞이지 않는다.
//  새로 넣은 뒤: node scripts/merge-master-profiles.mjs → build-db-masters → build-master-styles → build-share-masters → share:cards(README "마스터 자료 합치기")
export const MASTER_ALIAS = {
  "jussupow|a": "Yusupov", "jusupov|a": "Yusupov",
  "kortschnoj|v": "Korchnoi", "kortchnoi|v": "Korchnoi", "korchnoy|v": "Korchnoi",
  "bruzonbatista|l": "Bruzon",
};
const low = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
// 애칭이나 성과 이름의 순서 때문에 첫 글자가 다른 마스터
const KEY_ALIAS = { "fischer|b": "fischer|r", "gujrathi|v": "vidit|s", "vidit|g": "vidit|s", "salem|s": "salem|a", "saleh|s": "salem|a", "tabatabaei|a": "tabatabaei|m", "lagno|k": "lahno|k" };
/** "성|이름 첫 글자" 키 → 대표 키 */
export const aliasKey = (key) => { if (KEY_ALIAS[key]) return KEY_ALIAS[key]; const a = MASTER_ALIAS[key]; return a ? low(a) + "|" + key.split("|")[1] : key; };
/** 성, 이름 → 대표 성 */
export const aliasSurname = (sur, given) => MASTER_ALIAS[low(sur) + "|" + low(given).slice(0, 1)] || sur;
