/** (v0.9.2, BUG-349) 스크립트가 쓰는 임시 파일 서버. 내 컴퓨터(127.0.0.1)에서만 열리고, 정한 폴더 밖의 파일은 주소를 어떻게 적어도 주지 않는다.
 *  스크립트에서 http 서버를 직접 만들지 말고 이것을 쓴다(check-local-server가 검사). */
import http from "node:http"; import { readFileSync, realpathSync, statSync } from "node:fs"; import { join, sep } from "node:path";

/** 폴더 안의 실제 파일 경로. 없거나 폴더 밖이면(../, 심볼릭 링크 포함) null */
export function safeFile(root, urlPath) {
  try {
    const base = realpathSync(root), f = realpathSync(join(base, decodeURIComponent(urlPath.split("?")[0])));
    return f.startsWith(base + sep) && statSync(f).isFile() ? f : null;
  } catch { return null; }   // 없는 파일, 잘못된 % 표기
}
/** handler(파일 경로 또는 null, req, res)가 true를 돌려주면 직접 응답한 것이다. 아니면 파일을 주고, 파일이 없으면 404. port 0은 빈 포트 */
export function serveFolder(root, port, handler) {
  return new Promise((ok, no) => {
    const srv = http.createServer((q, r) => {
      const f = safeFile(root, q.url);
      if (handler?.(f, q, r)) return;
      if (!f) { r.statusCode = 404; r.end(); return; }
      r.end(readFileSync(f));
    });
    srv.once("error", no); srv.listen(port, "127.0.0.1", () => ok(srv));
  });
}
