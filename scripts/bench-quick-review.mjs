#!/usr/bin/env node
/** (v0.9.5) 빠른 리뷰의 속도와 정확도를 실제 대국으로 잰다 — 앱의 analyzeGame을 브라우저에서 그대로 돌린다.
 *  같은 대국들을 설정마다 새 페이지에서 분석하고, 분석 시간과 수 등급 일치율, 정확도 차이를 비교한다. depth 20 분석을 정답으로(한 번 계산해 임시 폴더에 두고 다시 쓴다) 놓고, "기존"을 두 번 재서 엔진 자체의 흔들림도 함께 본다.
 *  빌드 검사가 아니라 값을 바꿀 때 손으로 돌리는 도구다. 실행: node scripts/bench-quick-review.mjs [대국 수=6] [느린 기기 배율=1] [설정 JSON=기본값] [건너뛸 대국 수=0]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { EARLY_STOP } from "../src/lib/reviewEarlyStop.js";
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright")); }
const [nGames = "6", slow = "1", variantsArg, skip = "0"] = process.argv.slice(2);
const read = (f) => readFileSync(new URL("./calibration/" + f, import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((g) => g.sans && g.sans.length >= 40 && g.sans.length <= 100);
const low = read("chesscom-games.ndjson"), high = read("chesscom-games-high.ndjson");
const pick = (a, n, off) => Array.from({ length: n }, (_, i) => a[Math.floor(((i + 0.5) * a.length) / n + off) % a.length]);
const n = Number(nGames), games = [...pick(low, Math.ceil(n * 2 / 3), Number(skip)), ...pick(high, Math.floor(n / 3), Number(skip))].map((g) => g.sans);
const variants = { "깊은 분석": "deep", "기존": null, "기존(다시)": null, ...(variantsArg ? JSON.parse(variantsArg) : { "일찍 멈춤": EARLY_STOP }) };
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn("node_modules/.bin/vite", ["--port", String(port), "--strictPort"], { cwd: new URL("..", import.meta.url).pathname, stdio: "ignore" });
const base = "http://localhost:" + port;
for (let i = 0; i < 60; i++) { try { await fetch(base); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
const browser = await chromium.launch();
try {
  const out = {}, refFile = tmpdir() + "/bench-quick-ref-" + nGames + "-" + skip + ".json";
  if (existsSync(refFile)) out["깊은 분석"] = JSON.parse(readFileSync(refFile, "utf8"));
  console.log("대국 " + games.length + "판, 수 " + games.reduce((a, g) => a + g.length, 0) + "개");
  for (const [name, early] of Object.entries(variants)) {
    if (out[name]) continue;
    const page = await browser.newPage();
    await page.route("**/bench.html", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><script type=module>window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(t)=>t;window.__vite_plugin_react_preamble_installed__=true</script><body>bench" }));
    await page.goto(base + "/bench.html");
    out[name] = await page.evaluate(async ({ games, early, slow }) => {
      const C = await import("/src/app/common.jsx"), P = await import("/src/lib/prefs.js");
      const urls = C.ENGINE_PROFILES.lite.urls;
      const extra = await C.bootAnalysisWorker(urls);
      const engine = { profile: "lite", urls, status: "ready", evaluateMulti: (f, d, m, mt, _p, onL, slot, e) => extra.evaluateMulti(f, d, m, mt, onL, slot, undefined, e) };
      await C.getAnalysisPool("lite", urls);
      const res = [];
      for (const sans of games) {
        const t0 = performance.now(), deep = early === "deep";
        // 느린 기기는 시간 상한을 배율만큼 줄여 흉내 낸다(같은 시간에 덜 보는 것과 같다)
        const r = await C.analyzeGame(sans, engine, deep ? 20 : 15, undefined, deep ? 1000 : P.QUICK_REVIEW_MOVETIME_MS / slow, undefined, null, deep ? null : { quick: true, foreground: true, early });
        res.push({ ms: performance.now() - t0, kinds: r.moves.map((m) => m.kind), best: r.moves.map((m) => m.best || "="), w: r.whiteAcc, b: r.blackAcc });
      }
      return res;
    }, { games, early, slow: Number(slow) });
    await page.close();
    if (early === "deep") writeFileSync(refFile, JSON.stringify(out[name])); else report(name, out[name], out["깊은 분석"]);
  }
} finally { await browser.close(); vite.kill(); }

function report(name, rs, ref) {
  const bad = new Set(["inaccuracy", "mistake", "miss", "blunder"]);
  let same = 0, tot = 0, badFlip = 0, best = 0; const dAcc = [];
  rs.forEach((r, i) => { r.kinds.forEach((k, j) => { tot++; same += k === ref[i].kinds[j]; badFlip += bad.has(k) !== bad.has(ref[i].kinds[j]); best += r.best[j] === ref[i].best[j]; }); dAcc.push(Math.abs(r.w - ref[i].w), Math.abs(r.b - ref[i].b)); });
  const avg = rs.reduce((a, r) => a + r.ms, 0) / rs.length;
  console.log(`${name}: 한 판 ${(avg / 1000).toFixed(2)}초 | 등급 일치 ${(100 * same / tot).toFixed(1)}% | 좋은 수와 나쁜 수 뒤바뀜 ${(100 * badFlip / tot).toFixed(1)}% | 최선수 일치 ${(100 * best / tot).toFixed(1)}% | 정확도 차이 평균 ${(dAcc.reduce((a, b) => a + b, 0) / dAcc.length).toFixed(2)}, 최대 ${Math.max(...dAcc).toFixed(1)}`);
}
