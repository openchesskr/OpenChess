#!/usr/bin/env node
/** (v0.9.7) 의견 보내기 안전장치 — prebuild. 실행: npm run check:feedback. DB 동작은 npm run test:feedback-db가 실제로 돌려 확인한다.
 *  ① 함께 보내는 정보: 기기 이름이나 식별값이 섞이지 않고, 보내는 값과 화면에 적은 안내가 같다
 *  ② 화면과 서버의 한도(글자 수, 하루 건수, 유형, 보관 기간)가 같다
 *  ③ 목록 전체와 답장은 개발자 계정만, 표에 직접 쓰기는 막혀 있다
 *  ④ 미완료 소셜 가입 정리(BUG-342)가 이메일 가입과 기록이 있는 계정을 건드리지 않는다 */
import { readFileSync } from "node:fs";
import { build } from "esbuild";
const root = new URL("../", import.meta.url), rd = (f) => readFileSync(new URL(f, root), "utf8"), fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const out = await build({ entryPoints: [new URL("src/lib/feedback.js", root).pathname], bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent", define: { "import.meta.env": "{}" }, banner: { js: "import{createRequire}from'node:module';const require=createRequire(" + JSON.stringify(import.meta.url) + ");" } });
const F = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const sheet = rd("src/components/feedbackSheet.jsx"), lib = rd("src/lib/feedback.js"), sql = rd("supabase-setup.sql"), app = rd("src/App.jsx"), shell = rd("src/app/shell.jsx");
const fn = (name) => { const i = sql.indexOf("function public." + name + "("); return i < 0 ? "" : sql.slice(i, sql.indexOf("$$;", i)); };

// ①
const S = (ua, o = {}) => F.deviceSummary({ ua, width: 393, height: 852, lang: "ko", ...o });
const CASES = [
  ["Mozilla/5.0 (Linux; Android 14; SM-S911N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36", { native: true }, "App, Android 14, WebView 131, 393x852, ko"],
  ["Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36", {}, "Web, Android 10, Samsung Internet 27, 393x852, ko"],
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", {}, "Web, iOS 18.1, Safari 18, 393x852, ko"],
  ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", { touch: 5 }, "Web, iPadOS, Safari 18, 393x852, ko"],
  ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0", {}, "Web, Windows, Edge 131, 393x852, ko"],
  ["", { width: 0, height: 0, lang: "" }, "Web"],
];
for (const [ua, o, want] of CASES) ok(S(ua, o) === want, "기기 정보: " + S(ua, o) + " ≠ " + want);
ok(S("x".repeat(9000) + " Android " + "1.".repeat(900)).length <= 200, "기기 정보가 서버 한도(200자)보다 김");
const sent = [...fn("feedback_send").matchAll(/\bp_(\w+) text/g)].map((m) => m[1]).sort().join();
ok(sent === "body,device,kind,screen,version", "서버가 받는 값이 늘었으면 화면의 \"함께 전송되는 정보\" 안내와 이 검사를 함께 고칠 것: " + sent);
ok(/함께 전송되는 정보: 아이디, 관련 화면, 앱 버전 \{0\}, 기기 정보\(\{1\}\)", APP_VERSION, device\)/.test(sheet) && /version: APP_VERSION, device \}/.test(sheet), "보내는 기기 정보를 화면에 그대로 보여 주지 않음");

// ②
ok(F.FEEDBACK_KINDS.map((k) => k.key).join() === "bug,idea,other" && /kind in \('bug', 'idea', 'other'\)/.test(sql), "의견 유형이 서버와 다름");
ok(sql.includes("check (char_length(body) between 1 and " + F.FEEDBACK_MAX + ")") && sql.includes("check (char_length(reply) between 1 and " + F.FEEDBACK_MAX + ")"), "글자 수 한도가 서버와 다름");
ok(fn("feedback_send").includes(") >= " + F.FEEDBACK_DAILY + " then raise exception 'too many feedback'"), "하루 건수 한도가 서버와 다름");
ok(/interval '1 year'/.test(fn("purge_old_feedback")) && /interval '2 years'/.test(fn("purge_old_feedback")) && /처리 완료 후 1년\(처리 전이면 접수 후 2년\)이 지나거나 탈퇴하면 삭제/.test(sheet) && /'user_feedback_purge_daily'/.test(sql), "화면에 적은 보관 기간대로 지우지 않음");
ok(/uid uuid not null references auth\.users\(id\) on delete cascade,\n  kind text not null check \(kind in \('bug'/.test(sql), "탈퇴하면 의견이 지워진다는 안내와 다름");

// ③
ok(sql.includes("revoke all on public.user_feedback from public, anon, authenticated;") && sql.includes("grant select on public.user_feedback to authenticated;") && sql.includes('on public.user_feedback for select using (auth.uid() = uid)'), "남의 의견을 읽거나 표에 직접 쓸 수 있음");
for (const f of ["feedback_for_dev", "feedback_reply", "feedback_set_status"]) ok(/_is_dev_account\(/.test(fn(f)), f + "가 개발자 계정을 확인하지 않음");
ok(/feedback\.js/.test(sheet) && !/sbInsert|sbPatch|sbUpsert/.test(lib), "의견을 서버 함수를 거치지 않고 저장함");
ok(/canManageCodev && \(\s*<DevGroup icon=\{Lightbulb\}/.test(rd("src/app/settings.jsx")), "개발자가 아닌 사람에게 의견 목록이 보임");
ok(/kind === "feedback_reply"\) openFeedback\(\{ view: "list", id: ref \}\)/.test(app) && /onOpenFeedback=\{\(id\) => openFeedback\(\{ view: "list", id \}\)\}/.test(app) && /n\.kind === "feedback_reply"/.test(shell), "답장 알림을 눌러도 답장이 열리지 않음");
ok(/screens\.includes\("feedback"\)\) setFeedback\(null\)/.test(app), "뒤로 가기로 의견 창이 닫히지 않음");

// ④
const un = fn("_unfinished_signups");
ok(/interval '30 days'/.test(un) && /i\.provider <> 'email'/.test(un) && /not exists \(select 1 from public\.profiles/.test(un) && /not exists \(select 1 from public\.user_progress/.test(un), "미완료 가입 정리의 대상 조건이 빠짐(BUG-342)");
ok(/for update;\s*if exists \(select 1 from public\.profiles where id = r\.uid\) then continue/.test(fn("purge_unfinished_signups")), "지우기 직전에 아이디를 정했는지 다시 확인하지 않음(BUG-342)");

if (fails.length) { console.error("✖ check-feedback 실패:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("✔ check-feedback: 보내는 정보 안내, 한도, 권한, 답장 알림, 미완료 가입 정리 조건");
