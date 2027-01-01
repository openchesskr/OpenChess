#!/usr/bin/env node
/** (v0.6.5) 데스크톱 도킹 창(채팅·검색·친구 동시 사용) 검사.
 *  ① fitDock — 화면 폭이 모자라면 오래된 펼친 창부터 접고, 방금 연 창은 보호하며, 띄운(float) 창은 건드리지 않는다.
 *  ② 연결 — App 헤더 버튼이 데스크톱에서는 dock.open으로 창을 열고(좁은 화면은 기존 모달), 모달 3종이 docked 모드(백드롭 없음)와 onOpenChat를 지원한다.
 *  ③ (v0.8.8) 확대 버튼 없이 외부 창 버튼(PopOut 링크, 새 탭·noopener)만 있고, 창 종류마다 전용 페이지 주소(/search·/chat·/friend·/user)로 이어진다.
 *  실행: node scripts/check-dock-windows.mjs  (prebuild)
 */
import { build } from "esbuild";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("../", import.meta.url).pathname;
const dir = mkdtempSync(join(ROOT, "node_modules/.dock-check-")), out = join(dir, "dock.mjs");
await build({ entryPoints: [join(ROOT, "src/components/DockWindows.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", logLevel: "error", external: ["react", "react-dom", "lucide-react"], define: { "import.meta.env": "{}" } });
const { fitDock } = await import(out); rmSync(dir, { recursive: true, force: true });
const fails = [];
const mk = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: "w" + i, type: "chat", min: false, float: null, ...extra }));
const widthOf = (l) => { const d = l.filter((w) => !w.float); return d.reduce((a, w) => a + (w.min ? 210 : 340), 0) + 10 * Math.max(0, d.length - 1); };
{ const r = fitDock(mk(3), 1400, "w2"); if (r.some((w) => w.min)) fails.push("1400px에 창 3개는 모두 펼쳐져야 함"); }
{ const r = fitDock(mk(5), 1000, "w4"); if (widthOf(r) > 1000 - 32) fails.push("폭 초과: " + widthOf(r)); if (r.find((w) => w.id === "w4").min) fails.push("방금 연 창이 접힘"); if (!r[0].min) fails.push("가장 오래된 창부터 접혀야 함"); }
{ const l = mk(4); l[1].float = { x: 10, y: 10 }; const r = fitDock(l, 900, "w3"); const f = r.find((w) => w.id === "w1"); if (!f || f.min) fails.push("띄운(float) 창은 접거나 지우면 안 됨"); }
{ const r = fitDock(mk(12), 900, "w11"); if (!r.some((w) => w.id === "w11")) fails.push("방금 연 창이 사라짐"); if (widthOf(r) > 900 - 32) fails.push("과다 창을 줄이지 못함"); }
const app = readFileSync(join(ROOT, "src/App.jsx"), "utf8"), soc = readFileSync(join(ROOT, "src/app/social.jsx"), "utf8");
for (const k of ["search", "friends", "chats"]) if (!new RegExp('dockOn\\) dock\\.open\\(\\{ id: "' + k + '"').test(app)) fails.push("헤더 버튼(" + k + ")이 데스크톱에서 도킹 창을 열지 않음");
if (!/<DockHost dock=\{dock\}/.test(app)) fails.push("App에 DockHost 없음");
// (v0.8.0, BUG-192) DockHost는 로그인했을 때만 그려지므로, 창을 도킹으로 열지는 dockOn(= 로그인 && dock.enabled) 하나로만 판단한다
if (!/const dockOn = !!user && !winPage && dock\.enabled;/.test(app)) fails.push("App에 dockOn(= !!user && !winPage && dock.enabled) 정의 없음");
if ((app.match(/dock\.enabled/g) || []).length !== 2) fails.push("App.jsx에서 dock.enabled를 직접 쓰지 말고 dockOn을 쓸 것(로그아웃 상태 데스크톱에서 창이 안 열림, BUG-192)");
if (!/\{dockOn && \(\(\) => \{/.test(app)) fails.push("DockHost 영역은 dockOn일 때 그려야 함");
for (const [name, re] of [["SearchModal(통합 검색, 예전 UserSearchModal)", /export function SearchModal\(\{[^)]*docked/], ["ChatsModal", /export function ChatsModal\(\{ docked, onOpenChat/], ["FriendsModal", /export function FriendsModal\(\{ docked, onOpenChat/], ["ChatWindow", /export function ChatWindow\(/]]) if (!re.test(soc)) fails.push(name + " docked 지원 누락");
if (!/dockOn[^\n]*\) \{ dock\.open\(\{ id: "profile:"/.test(app) || !/<UserProfilePage[\s\S]{0,200}\bdocked\b/.test(app)) fails.push("데스크톱에서 다른 유저 프로필이 도킹 창으로 열리지 않음");
if (!/export function UserProfilePage\(\{[^}]*\bdocked\b/.test(soc)) fails.push("UserProfilePage docked 지원 누락");
if ((soc.match(/style=\{docked \? dockedOuter/g) || []).length < 3) fails.push("모달 3종의 docked 바깥 틀(백드롭 제거) 누락");
const { parseWindowPath, popoutPath, chatPath } = await import("../src/lib/windowPages.js");
const dw = readFileSync(join(ROOT, "src/components/DockWindows.jsx"), "utf8");
if (/toggleFull|Maximize2|Minimize2/.test(dw)) fails.push("작은 창에 확대 버튼이 남아 있음");
if (!/href=\{popoutHref\} target="_blank" rel="noopener"/.test(dw) || !/<PopOut /.test(dw)) fails.push("작은 창에 외부 창(새 탭) 링크 없음");
if (!/popoutOf=\{\(w\) => popoutPath\(w, myMid\)\}/.test(app)) fails.push("DockHost에 popoutOf 연결 없음");
for (const [w, want] of [[{ type: "search" }, "/search"], [{ type: "chats" }, "/chat"], [{ type: "friends" }, "/friend"], [{ type: "chat", username: "Kim7" }, "/chat?with=Kim7"], [{ type: "profile", mid: "ABCDE1234" }, "/user"], [{ type: "profile", mid: "ZZZZZ0000" }, "/user/ZZZZZ0000"], [{ type: "blocklist" }, null]])
  if (popoutPath(w, "ABCDE1234") !== want) fails.push("popoutPath(" + JSON.stringify(w) + ") = " + popoutPath(w, "ABCDE1234") + " (기대: " + want + ")");
for (const [p, q, want] of [["/search", "", "search"], ["/chat/", "", "chat"], ["/friend", "", "friend"], ["/user", "", "user"], ["/user/ABCDE1234", "", null], ["/", "", null]])
  if (((parseWindowPath(p, q) || {}).kind || null) !== want) fails.push("parseWindowPath(" + p + ") 종류가 틀림");
if (parseWindowPath("/chat", "?with=Kim7").peer !== "Kim7" || parseWindowPath("/chat", "?with=%3Cb%3E").peer !== null || chatPath("a b") !== "/chat") fails.push("/chat?with= 상대 읽기가 틀림");
for (const name of ["ChatsModal", "FriendsModal", "SearchModal"]) { const at = soc.indexOf("export function " + name + "("); if (!/\n  if \(page\) (return|\{)/.test(soc.slice(at, soc.indexOf("\nexport ", at + 10)))) fails.push(name + ": 전용 페이지(page) 배치 없음"); }
// ④ (v0.9.5, 사용자 요청) 전용 페이지 상단 바 맨 오른쪽의 돌아가기 — 처음 있던 창으로 한 번에 돌아간다
{
  const { nextWinDepth, windowReturnPlan } = await import("../src/lib/windowPages.js"), eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push("돌아가기: " + m + " = " + JSON.stringify(a)); };
  const d1 = nextWinDepth(null, "/setting"), d2 = nextWinDepth({ winDepth: d1 }, "/user/ABCDE1234"), d3 = nextWinDepth({ winDepth: d2 }, "/chat");
  eq([d1, d2, d3, nextWinDepth({ winDepth: 3 }, "/analysis")], [1, 2, 3, 1], "winDepth");
  eq(windowReturnPlan({ winPage: true, winDepth: 3 }, false), { back: 3 }, "세 번 옮긴 뒤");
  eq(windowReturnPlan({ userProfile: true, winDepth: 2 }, true), { back: 1 }, "목록에서 연 남의 프로필");
  eq(windowReturnPlan({ winPage: true, winDepth: 2 }, true), "close", "외부 창으로 열린 탭"); eq(windowReturnPlan(null, false), "home", "주소로 바로 들어옴");
  const hd = readFileSync(join(ROOT, "src/components/deskHeader.jsx"), "utf8");
  if (!(hd.lastIndexOf('aria-label={t("돌아가기")}') > hd.lastIndexOf("onLogin && <button"))) fails.push("상단 바 맨 오른쪽에 돌아가기 버튼 없음");
  if ((app.match(/onBack=\{leaveWinPage\}/g) || []).length !== 2 || !/<DeskHeader [^\n]*onBack=\{onBack\}/.test(soc)) fails.push("전용 페이지에 돌아가기 연결 없음");
  if ((app.match(/winDepth: nextWinDepth\(/g) || []).length !== 2) fails.push("전용 페이지를 여는 pushState에 winDepth 없음");
}
if (fails.length) { console.error("✗ 도킹 창 검사 실패:\n" + fails.map((x) => "  - " + x).join("\n")); process.exit(1); }
console.log("✓ 도킹 창: 폭 맞춤(오래된 창부터 접기)·float 보호·헤더 연결·프로필 창·모달 docked 지원");
