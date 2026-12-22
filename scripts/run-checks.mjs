/** (v0.8.8) 빌드 전 검사(prebuild) 실행기 — 검사들을 CPU 수만큼 동시에 돌린다(예전엔 하나씩 차례로 돌려 약 7분).
 *  · 목록은 scripts/prebuild-checks.json. first: 다른 검사가 읽는 파일을 만드는 단계라 먼저 혼자 끝낸다. checks: 서로 기대지 않으므로 동시에. 오래 걸리는 것을 앞에 둘수록 빨리 끝난다.
 *  · 하나라도 실패하면 나머지까지 다 돌린 뒤 실패한 검사의 출력을 모아 보여 주고 1로 끝난다(빌드 중단).
 *  · 목록에 없는 scripts/check-*.mjs·test-*.mjs가 있으면 실패 — 새 검사를 만들고 등록을 잊는 일을 막는다. 일부러 뺀 것은 manual에 적는다.
 *  실행: node scripts/run-checks.mjs [이름 일부…]   (이름을 주면 그 검사만)
 */
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
const ROOT = new URL("../", import.meta.url).pathname;
const { first, checks, manual } = JSON.parse(readFileSync(join(ROOT, "scripts/prebuild-checks.json"), "utf8"));
const listed = [...first, ...checks], known = new Set([...listed, ...Object.keys(manual)]);
const missing = readdirSync(join(ROOT, "scripts")).filter((f) => /^(check|test)-.*\.mjs$/.test(f)).map((f) => f.slice(0, -4)).filter((f) => !known.has(f));
if (missing.length) { console.error("✗ prebuild-checks.json에 등록되지 않은 검사: " + missing.join(", ")); process.exit(1); }
if (new Set(listed).size !== listed.length) { console.error("✗ prebuild-checks.json에 같은 검사가 두 번 있음"); process.exit(1); }

const run = (name) => new Promise((resolve) => {
  const t0 = Date.now(), out = [];
  const p = spawn(process.execPath, [join(ROOT, "scripts", name + ".mjs")], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (d) => out.push(d)); p.stderr.on("data", (d) => out.push(d));
  p.on("error", (e) => resolve({ name, ok: false, ms: Date.now() - t0, text: String(e) }));
  p.on("close", (code, sig) => resolve({ name, ok: code === 0, ms: Date.now() - t0, text: Buffer.concat(out).toString() + (sig ? "\n(중단됨: " + sig + ")" : "") }));
});
const want = process.argv.slice(2), pick = (l) => (want.length ? l.filter((n) => want.some((w) => n.includes(w))) : l);
const results = [], t0 = Date.now();
const show = (r) => { results.push(r); if (r.ok) process.stdout.write(r.text); else console.error("✗ " + r.name + " 실패"); };
for (const n of pick(first)) show(await run(n));
if (results.every((r) => r.ok)) {
  const queue = pick(checks), workers = Math.max(1, availableParallelism());
  await Promise.all(Array.from({ length: workers }, async () => { while (queue.length) show(await run(queue.shift())); }));
}
const bad = results.filter((r) => !r.ok), slow = [...results].sort((a, b) => b.ms - a.ms).slice(0, 5).map((r) => r.name + " " + (r.ms / 1000).toFixed(0) + "초").join(", ");
if (bad.length) {
  for (const r of bad) console.error("\n──── " + r.name + " ────\n" + r.text.trim());
  console.error("\n✗ 검사 " + results.length + "개 중 " + bad.length + "개 실패: " + bad.map((r) => r.name).join(", ")); process.exit(1);
}
console.log("✓ 검사 " + results.length + "개 통과, " + ((Date.now() - t0) / 1000).toFixed(0) + "초 (오래 걸린 순: " + slow + ")");
