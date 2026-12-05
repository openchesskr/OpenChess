#!/usr/bin/env node
// (v0.8.2, BUG-232 · BUG-054 재발 방지) 분석 풀이 없을 때 쓰는 대체 엔진 어댑터(src/lib/enginePool.js poolFallbackWorker)가
// 풀 워커 인자 순서로 받은 값을 useEngine(src/app/shell.jsx) 인자 순서에 맞게 넘기는지 검사한다 — prebuild.
//  두 쪽의 매개변수 이름을 소스에서 직접 읽어 와서, 어댑터에 이름표 값을 넣고 엔진이 같은 이름 자리에서 그 값을 받는지 본다.
//  (예전 BUG-054: 순서가 어긋나 onLines 자리에 slot 문자열이 들어가 TypeError → 엔진 라인·평가치가 영영 비었다.)
import { readFileSync } from "node:fs";
import path from "node:path";
import { poolFallbackWorker } from "../src/lib/enginePool.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (f) => readFileSync(path.join(ROOT, f), "utf8");
const fails = [];
const ALIAS = { d: "depth", mt: "movetime" };   // 두 쪽이 같은 값을 다른 이름으로 부르는 경우
const params = (src, re, label) => {
  const m = src.match(re);
  if (!m) { fails.push(label + " 매개변수 목록을 찾지 못함"); return null; }
  return m[1].split(",").map((p) => p.trim().split("=")[0].trim()).filter(Boolean).map((n) => ALIAS[n] || n);
};
const shell = read("src/app/shell.jsx");
const common = read("src/app/common.jsx");
const SIG = {
  evaluate: {
    engine: params(shell, /const evaluate = useCallback\(\(([^)]*)\) =>/, "useEngine evaluate"),
    pool: params(common, /\n\s*evaluate\(([^)]*)\) \{\n\s*return new Promise/, "풀 워커 evaluate"),
  },
  evaluateMulti: {
    engine: params(shell, /const evaluateMulti = useCallback\(\(([^)]*)\) =>/, "useEngine evaluateMulti"),
    pool: params(common, /\n\s*evaluateMulti\(([^)]*)\) \{\n\s*return new Promise/, "풀 워커 evaluateMulti"),
  },
};

const calls = {};
const fake = { evaluate: (...a) => { calls.evaluate = a; }, evaluateMulti: (...a) => { calls.evaluateMulti = a; } };
const w = poolFallbackWorker(fake);
for (const [fn, { engine, pool }] of Object.entries(SIG)) {
  if (!engine || !pool) continue;
  // 어댑터가 받는 인자 수 = 풀 워커 매개변수 중 어댑터가 정의한 만큼(hardBuffer 같은 풀 전용 값은 엔진에 없다)
  const tagged = pool.map((name) => "<" + name + ">");
  w[fn](...tagged);
  const got = calls[fn] || [];
  for (const name of pool) {
    const ei = engine.indexOf(name);
    if (ei < 0) continue;   // 풀 전용 값(hardBuffer 등)
    if (got[ei] !== "<" + name + ">") fails.push(`poolFallbackWorker.${fn}: 엔진의 ${ei + 1}번째(${name}) 자리에 ${JSON.stringify(got[ei])}가 들어감 — 풀 워커 순서(${pool.join(", ")}) → 엔진 순서(${engine.join(", ")})로 옮길 것`);
  }
  // 엔진에만 있는 자리(예: onProgress)는 비워 둬야 한다 — 풀 워커 값이 잘못 들어가면 안 됨
  engine.forEach((name, i) => { if (!pool.includes(name) && got[i] !== undefined) fails.push(`poolFallbackWorker.${fn}: 엔진 전용 자리 ${name}에 ${JSON.stringify(got[i])}가 들어감`); });
}
if (!/scripts\/check-engine-pool-fallback\.mjs/.test(read("src/lib/enginePool.js"))) fails.push("enginePool.js 주석에서 이 검사 스크립트 안내가 빠짐");

if (fails.length) { console.error("✘ check-engine-pool-fallback:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-engine-pool-fallback: 대체 엔진 어댑터 인자 순서(evaluate·evaluateMulti)가 풀 워커 → 엔진 순서와 맞음");
