#!/usr/bin/env node
/** (v0.9.2) 오픈소스 라이선스 화면(/licenses)의 목록과 전문을 다시 만든다. 패키지를 추가하거나 버전을 올린 뒤 실행: npm run build:licenses */
import { mkdirSync, writeFileSync } from "node:fs";
import { buildLicenses, OUTPUTS } from "./lib/licenses.mjs";
const b = buildLicenses();
if (b.errors.length) { console.error("✖ build-licenses:\n  " + b.errors.join("\n  ")); process.exit(1); }
mkdirSync("public/legal", { recursive: true });
for (const [f, s] of Object.entries(OUTPUTS(b))) { writeFileSync(f, s); console.log("✔ " + f + " (" + s.length + "자)"); }
