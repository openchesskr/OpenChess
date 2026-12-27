/** (v0.9.2, BUG-349) 스크립트의 임시 서버가 폴더 밖의 파일을 주지 않고 내 컴퓨터에서만 열리는지 확인한다. */
import http from "node:http"; import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { fileURLToPath } from "node:url";
import { serveFolder } from "./lib/staticServer.mjs";
const fails = [], here = fileURLToPath(new URL(".", import.meta.url)), tmp = mkdtempSync(join(tmpdir(), "oc-srv-"));
try {
  mkdirSync(join(tmp, "pub/sub"), { recursive: true }); mkdirSync(join(tmp, "pub-secret"));
  writeFileSync(join(tmp, "pub/a b.txt"), "ok"); writeFileSync(join(tmp, "secret.txt"), "no"); writeFileSync(join(tmp, "pub-secret/s.txt"), "no"); symlinkSync(join(tmp, "secret.txt"), join(tmp, "pub/link.txt"));
  const srv = await serveFolder(join(tmp, "pub"), 0), { port, address } = srv.address();
  if (address !== "127.0.0.1") fails.push("서버가 " + address + "에서 열림(127.0.0.1이어야 함)");
  const get = (path) => new Promise((ok, no) => http.get({ host: "127.0.0.1", port, path, agent: false }, (r) => { let d = ""; r.on("data", (c) => (d += c)).on("end", () => ok(r.statusCode + d)); }).on("error", no));
  for (const [path, want] of [["/a%20b.txt", "200ok"], ["/a%20b.txt?v=1", "200ok"], ["/none.txt", "404"], ["/sub", "404"], ["/%zz", "404"], ["/%00", "404"], ["/../secret.txt", "404"], ["/%2e%2e%2fsecret.txt", "404"], ["/sub/..%2f..%2fsecret.txt", "404"], ["/..%2fpub-secret%2fs.txt", "404"], ["/link.txt", "404"]]) {
    const got = await get(path); if (got !== want) fails.push(path + " → " + got + " (기대 " + want + ")");
  }
  srv.close();
} finally { rmSync(tmp, { recursive: true, force: true }); }
// 다른 스크립트가 서버를 직접 만들지 않는다. check-web-search는 파일을 주지 않는 시험용 서버라 예외(127.0.0.1에서만 연다).
for (const f of readdirSync(here, { recursive: true }).map((x) => x.replace(/\\/g, "/"))) {
  if (!/\.[cm]?js$/.test(f) || ["lib/staticServer.mjs", "check-local-server.mjs", "check-web-search.mjs"].includes(f)) continue;
  if (/\bcreateServer\s*\(/.test(readFileSync(join(here, f), "utf8"))) fails.push("scripts/" + f + ": createServer 대신 scripts/lib/staticServer.mjs의 serveFolder를 쓸 것");
}
if (fails.length) { console.error("✗ check-local-server 실패\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-local-server: 임시 파일 서버가 폴더 밖 파일을 주지 않고 127.0.0.1에서만 열린다");
