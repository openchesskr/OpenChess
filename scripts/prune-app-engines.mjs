#!/usr/bin/env node
/** (v0.6.3, 앱 출시 준비) 앱 번들(dist)에서 앱에 넣지 않는 파일을 뺀다. Google Play 기본 업로드 한도 200MB 때문에 앱에는 Lite 엔진만 넣고
 *  큰 엔진은 설정에서 고를 때 내려받는다(src/lib/engineDownload.js). 내려받기 목록(engine/manifest.json)에 있는 폴더가 곧 큰 엔진이다 —
 *  (v0.9.0, BUG-307) 폴더 번호를 여기 따로 적어 두었더니 v0.7.5에 추가한 Stockfish 19가 빠지지 않았다. 이제 목록에서 읽는다.
 *  멀티스레드 Lite는 교차 출처 격리가 필요해 앱에서 쓰지 못하므로 함께 뺀다. 실행: npm run build:app이 부른다. */
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { aboutOgFiles } from "./lib/aboutOg.mjs";
const dist = process.argv[2] || "dist", LIMIT_MB = 150;
const manifest = JSON.parse(readFileSync(join(dist, "engine/manifest.json"), "utf8"));
const drop = [...Object.values(manifest).map((e) => join("engine", e.dir)), ".well-known", "og-image.jpg", "og"];
for (const d of readdirSync(join(dist, "engine")).filter((d) => d.startsWith("lite")))
  for (const f of readdirSync(join(dist, "engine", d))) if (/-lite\.(js|wasm)$/.test(f)) drop.push(join("engine", d, f));
const kept = aboutOgFiles().filter((f) => existsSync(join(dist, f))).map((f) => [f, readFileSync(join(dist, f))]);   // 소개 페이지가 쓰는 미리보기 그림은 남긴다
for (const p of drop) if (existsSync(join(dist, p))) { rmSync(join(dist, p), { recursive: true, force: true }); console.log("removed", p); }
for (const [f, buf] of kept) { mkdirSync(dirname(join(dist, f)), { recursive: true }); writeFileSync(join(dist, f), buf); }
const size = (dir) => readdirSync(dir).reduce((n, f) => { const p = join(dir, f); return n + (statSync(p).isDirectory() ? size(p) : statSync(p).size); }, 0);
const mb = Math.round(size(dist) / 1048576);
console.log("dist size:", mb + "MB (Google Play 기본 한도 200MB)");
if (mb > LIMIT_MB) { console.error("✖ prune-app-engines: 앱에 들어가는 파일이 " + LIMIT_MB + "MB를 넘음"); process.exit(1); }
