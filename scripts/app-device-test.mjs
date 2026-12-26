#!/usr/bin/env node
/** (v0.9.1) 켜져 있는 안드로이드 기기나 에뮬레이터에서 앱을 실제로 시험한다. Actions app-build의 device-test가 부른다.
 *  실행: node scripts/app-device-test.mjs <debug.apk> [이어서 덮어 설치할 release.apk]      결과 화면: device-shots/
 *   ① 처음 설치하고 켠다: 화면이 그려지고, 앱이 종료되지 않는다
 *   ② 설정에서 큰 엔진(Stockfish 18)을 내려받고, 내려받은 파일로 만든 엔진이 수를 답한다
 *   ③ 지우지 않고 덮어 설치한다: 업데이트가 거절되지 않고(BUG-315) 기록이 남아 있다
 *  PC에서 폰으로 해 볼 때는 앱의 기록이 지워지므로 --allow-uninstall을 붙여야 한다. */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { SERVER_URL } from "../src/lib/siteConfig.js";
const args = process.argv.slice(2), [debugApk, updateApk] = args.filter((a) => !a.startsWith("--"));
const APP = "kr.openchess.app", PORT = 9333, SHOTS = "device-shots";
if (!debugApk) { console.error("✖ app-device-test: APK 경로가 필요하다"); process.exit(1); }
const adb = (...a) => execFileSync("adb", a, { maxBuffer: 1 << 28, timeout: 120000 });
const sh = (...a) => adb("shell", ...a).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn, sec, gap = 1000) => { const end = Date.now() + sec * 1000; let last; while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch (e) { last = e; } await sleep(gap); } throw new Error(what + " (" + sec + "초 안에 되지 않음)" + (last ? ": " + last.message : "")); };
const within = (p, sec, what) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(what + " 응답 없음(" + sec + "초)")), sec * 1000); })]).finally(() => clearTimeout(t)); };
let stage = "설치"; const step = (s) => { stage = s; console.log("[" + new Date().toISOString().slice(11, 19) + "] " + s); };
const pid = () => { try { return sh("pidof", APP); } catch { return ""; } };
mkdirSync(SHOTS, { recursive: true });
const shot = (name) => writeFileSync(SHOTS + "/" + name + ".png", adb("exec-out", "screencap", "-p"));

if (sh("pm", "list", "packages", APP).includes(APP)) {
  if (!args.includes("--allow-uninstall")) { console.error("✖ app-device-test: 앱이 이미 깔려 있음. 지우고 시험하려면 --allow-uninstall을 붙일 것(앱의 기록이 지워짐)"); process.exit(1); }
  adb("uninstall", APP);
}

/* 디버그 앱의 웹뷰에 개발자 도구로 붙어 화면 안에서 코드를 실행한다 */
async function connect() {
  const p = await until("앱 실행", () => pid(), 30);
  adb("forward", "tcp:" + PORT, "localabstract:webview_devtools_remote_" + p);
  const page = await until("웹뷰 연결", async () => (await (await fetch("http://127.0.0.1:" + PORT + "/json", { signal: AbortSignal.timeout(5000) })).json()).find((x) => x.type === "page" && x.url.startsWith("https://localhost")), 90);
  const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]*/, "//127.0.0.1:" + PORT)), wait = new Map(); let n = 0;
  await within(new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("웹뷰 소켓 오류")); }), 15, "웹뷰 소켓");
  ws.onmessage = (m) => { const d = JSON.parse(m.data), w = wait.get(d.id); if (w) { wait.delete(d.id); w(d); } };
  const js = async (expression) => {
    const d = await new Promise((res, rej) => { const id = ++n, t = setTimeout(() => { wait.delete(id); rej(new Error("응답 없음")); }, 120000); wait.set(id, (v) => { clearTimeout(t); res(v); }); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
    if (d.error || d.result.exceptionDetails) throw new Error(JSON.stringify(d.error || d.result.exceptionDetails.exception?.description || d.result.exceptionDetails).slice(0, 400));
    return d.result.result.value;
  };
  return { js, close: () => ws.close() };
}
const open = () => adb("shell", "am", "start", "-n", APP + "/.MainActivity");
const drawn = (w) => until("첫 화면 그리기", () => w.js("document.readyState==='complete'&&document.querySelectorAll('#root button').length>3"), 90);

// 어디에서 멈춰도 원인을 남기고 끝나게 전체 시간을 제한한다
setTimeout(() => { console.error("✖ app-device-test: 13분을 넘김. 멈춘 곳: " + stage); process.exit(1); }, 13 * 60000).unref();
try {
  // ①
  step("처음 설치하고 켜기"); adb("install", debugApk); adb("logcat", "-c"); open();
  let w = await connect(); await drawn(w); await sleep(4000); shot("1-first-run");
  console.log("✔ 설치하고 켜짐: " + sh("getprop", "ro.build.version.release") + " / 웹뷰 " + await w.js("navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0]"));

  // 기본 엔진(Lite)이 켜지는 시간. 앱을 막 켠 때가 가장 느리다. 앱이 기다리는 시간(engineBootTimeoutMs, 30초)을 넘으면 분석이 꺼진다(BUG-329)
  step("Lite 엔진"); const lite = await w.js(`(async()=>{const t0=performance.now();const k=new Worker('/engine/lite/stockfish-18-lite-single.js');return await new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('Lite 엔진 응답 없음(60초)')),60000);k.onerror=e=>{clearTimeout(t);rej(new Error('Lite 엔진 오류 '+e.message))};k.onmessage=e=>{if(String(e.data).includes('uciok')){clearTimeout(t);k.terminate();res(Math.round(performance.now()-t0))}};k.postMessage('uci')})})()`);
  if (lite > 30000) throw new Error("Lite 엔진이 켜지는 데 " + lite + "ms"); console.log("✔ Lite 엔진 켜짐 " + lite + "ms");
  // 서버 호출이 막히지 않는지(BUG-328): 앱 화면 안에서 실제로 부른다. 허용되지 않으면 fetch가 실패한다
  step("서버 호출"); console.log("✔ 앱에서 서버 응답 " + await w.js("fetch('" + SERVER_URL + "/api/auth-login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.status)"));

  // ②
  step("설정에서 큰 엔진 내려받기"); await w.js("localStorage.setItem('occ_lang','ko');localStorage.removeItem('occ_lang_auto');localStorage.setItem('oc_device_test','kept');setTimeout(()=>location.replace('/setting'),50);1");
  w.close(); await sleep(3000); w = await connect(); await drawn(w);
  const BTN = "[...document.querySelectorAll('button')].find(b=>/^108MB 내려받기/.test(b.textContent.trim()))";
  await until("엔진 내려받기 버튼", () => w.js("!!" + BTN), 60);
  await w.js(BTN + ".scrollIntoView({block:'center'});" + BTN + ".click();1"); await sleep(1500); shot("2-engine-download");
  const t0 = Date.now(); let downloadFailed = false;
  await until("큰 엔진 내려받기", async () => { if (await w.js("/내려받기 실패/.test(document.body.innerText)")) { downloadFailed = true; return true; } return w.js("!!(JSON.parse(localStorage.getItem('occ_engine_dl_v1')||'{}').full18)"); }, 300, 3000);
  if (downloadFailed) throw new Error("화면에 내려받기 실패가 표시됨");
  console.log("✔ Stockfish 18 내려받기 " + Math.round((Date.now() - t0) / 1000) + "초"); shot("3-engine-ready");
  // 앱이 쓰는 방식 그대로 켠다. 앱의 대기 시간(bootTimeoutMs 240초)까지 기다리고, 늦으면 어디서 늦는지 보이게 시각을 남긴다
  step("내려받은 엔진으로 계산");
  await w.js(`(async()=>{const E=window.__eng={t0:performance.now(),log:[],best:null,err:null};const at=()=>Math.round((performance.now()-E.t0)/1000)+'초 ';const{uri}=await Capacitor.Plugins.Filesystem.getUri({path:'engine/18/boot-single.js',directory:'DATA'});
    // 워커 안의 처리되지 않은 거절은 onerror로 나오지 않아 "조용히 멈춘 것"처럼 보인다. 앞에 붙인 파일로 그 오류와 읽기, 컴파일 단계를 밖으로 알린다
    const diag="const T=performance.now(),P=(s)=>postMessage('## '+Math.round(performance.now()-T)+'ms '+s);self.addEventListener('unhandledrejection',e=>P('거절 '+(e.reason&&e.reason.message||e.reason)));const f0=self.fetch.bind(self);self.fetch=async(u,o)=>{try{const r=await f0(u,o);P('읽기 '+r.status+' '+r.headers.get('content-type')+' '+String(u).split('/').pop());return r}catch(e){P('읽기 실패 '+e.message+' '+u);throw e}};for(const k of ['compile','instantiate','instantiateStreaming','compileStreaming']){const g=WebAssembly[k];WebAssembly[k]=function(...a){P(k+' 시작');const p=g.apply(WebAssembly,a);p.then(()=>P(k+' 끝'),e=>P(k+' 실패 '+e.message));return p}}for(const k of ['log','warn','error']){const g=console[k];console[k]=(...a)=>{P(k+' '+a.join(' ').slice(0,200));g.apply(console,a)}}importScripts('boot-single.js');P('스크립트 읽음');";
    await Capacitor.Plugins.Filesystem.writeFile({path:'engine/18/device-test.js',directory:'DATA',data:diag,encoding:'utf8'});
    const url=Capacitor.convertFileSrc(uri).replace('boot-single.js','device-test.js');
    const r=await fetch(url.replace('device-test.js','stockfish-18-single-part-0.wasm'));const n=(await r.arrayBuffer()).byteLength;E.log.push(at()+'조각 읽기 '+r.status+' '+n);
    const k=new Worker(url);k.onerror=e=>{E.err=String(e.message)};k.onmessage=e=>{const s=String(e.data);if(E.log.length<30)E.log.push(at()+s.slice(0,240));if(s==='uciok'){E.log.push(at()+'uciok');k.postMessage('position startpos');k.postMessage('go depth 6')}if(s.startsWith('bestmove')){E.best=s;E.log.push(at()+s);k.terminate()}};k.postMessage('uci');return 1})()`);
  let eng; try { await until("큰 엔진의 답", async () => { eng = await w.js("window.__eng"); return eng.best || eng.err; }, 240, 3000); } finally { console.log("  " + (eng ? eng.log.join("\n  ") : "기록 없음") + "\n  " + sh("cat", "/proc/meminfo").split("\n").slice(0, 3).join(" ")); }
  if (eng.err) throw new Error("엔진 오류: " + eng.err);
  const best = eng.best;
  if (!/^bestmove [a-h][1-8][a-h][1-8]/.test(best)) throw new Error("엔진이 수를 답하지 않음: " + best);
  console.log("✔ 내려받은 엔진이 답함: " + best);
  // 앱이 스스로 닫히지 않았는지
  if (!pid()) throw new Error("앱이 종료됨");
  await w.js("1"); w.close();

  // ③ 같은 키로 서명한 앱을 덮어 설치. release는 웹뷰에 붙을 수 없어(디버그 불가) 화면과 프로세스로 확인하고, 다시 debug를 덮어 기록이 남았는지 본다
  for (const [f, name] of [[updateApk, "스토어용"], [debugApk, "시험용"]]) {
    if (!f) continue;
    step("덮어 설치: " + name);
    adb("install", "-r", f); open(); await until(name + " 앱 실행", () => pid(), 30); await sleep(12000);
    if (!pid()) throw new Error(name + " 앱이 켠 뒤 종료됨");
    shot("4-update-" + (f === debugApk ? "debug" : "release")); console.log("✔ 덮어 설치하고 켜짐: " + name);
  }
  step("기록 확인"); w = await connect(); await drawn(w);
  if (await w.js("localStorage.getItem('oc_device_test')") !== "kept") throw new Error("업데이트 뒤 앱의 기록이 사라짐");
  console.log("✔ 업데이트 뒤에도 기록이 남음"); w.close();
  const log = adb("logcat", "-d", "Capacitor/Console:V", "*:S").toString().split("\n");
  console.log(log.filter((l) => /\[engine\]/.test(l)).slice(0, 10).map((l) => "  " + l.slice(0, 260)).join("\n"));
  const blocked = log.filter((l) => /blocked by CORS|Content Security Policy/.test(l)); if (blocked.length) throw new Error("막힌 요청 " + blocked.length + "건: " + blocked[0].slice(0, 400));
  if (/FATAL EXCEPTION/.test(adb("logcat", "-d", "-s", "AndroidRuntime:E").toString())) throw new Error("앱 오류 기록이 있음");
  console.log("✔ app-device-test 통과");
} catch (e) {
  try { shot("error"); writeFileSync(SHOTS + "/logcat.txt", adb("logcat", "-d", "-t", "3000")); } catch { }
  // 결과 파일을 받지 않아도 원인을 볼 수 있게 앱의 콘솔과 오류를 작업 로그에 남긴다
  try { console.error(adb("logcat", "-d", "-t", "4000", "Capacitor/Console:V", "AndroidRuntime:E", "chromium:W", "*:S").toString().split("\n").slice(-40).map((l) => l.slice(0, 400)).join("\n")); } catch { }
  console.error("✖ app-device-test 실패(" + stage + "): " + e.message + (e.stderr ? "\n" + e.stderr : "")); process.exit(1);
}
process.exit(0);
