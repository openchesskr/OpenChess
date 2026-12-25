// (v0.9.0) 진동. 앱은 Capacitor Haptics 플러그인(iOS 웹뷰에는 navigator.vibrate가 없다), 웹은 지금까지처럼 navigator.vibrate.
//  · 앱: 설정 탭 사운드 카드의 진동 스위치를 따른다. 보드에서 기물을 옮길 때도 짧게 울린다.
//  · 웹: 동작이 바뀌지 않는다(효과음 설정을 따르고, 미니게임에서만 울린다).
import { isNativeApp, nativePlugin } from "./nativeApp.js";

const KEY = "occ_haptic_on";
export function loadHapticPref() { try { return window.localStorage.getItem(KEY) !== "0"; } catch { return true; } }
export function saveHapticPref(v) { try { window.localStorage.setItem(KEY, v ? "1" : "0"); } catch { } }

/* navigator.vibrate 형식(숫자 또는 [울림, 쉼, 울림, …] ms)을 플러그인 호출 목록으로 바꾼다. 순수 함수(테스트 대상).
   플러그인은 길이 대신 세기 3단계를 받으므로 울림 길이로 세기를 정한다. */
export function patternToImpacts(pattern) {
  const p = (Array.isArray(pattern) ? pattern : [pattern]).map((n) => Math.max(0, Number(n) || 0));
  const out = []; let at = 0;
  p.forEach((ms, i) => { if (i % 2 === 0 && ms > 0) out.push({ at, style: ms < 35 ? "LIGHT" : ms < 80 ? "MEDIUM" : "HEAVY" }); at += ms; });
  return out;
}

let lastAt = 0;
function impact(style) {
  const h = nativePlugin("Haptics");
  try { if (h && typeof h.impact === "function") { const r = h.impact({ style }); if (r && r.catch) r.catch(() => { }); } } catch { }
}
/* 미니게임 등에서 부르는 진동. webOn: 웹에서 울려도 되는지(효과음 설정). */
export function vibrate(pattern, webOn) {
  if (!isNativeApp()) { if (webOn) try { if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(pattern); } catch { } return; }
  if (!loadHapticPref()) return;
  lastAt = Date.now();
  patternToImpacts(pattern).forEach(({ at, style }) => { if (at) setTimeout(() => impact(style), at); else impact(style); });
}

/* 보드의 수 — 앱에서만, 방금 화면을 건드렸을 때만 울린다. 자동 재생이나 상대의 수에는 울리지 않는다. */
const TOUCH_WINDOW_MS = 600;
let touchedAt = 0;
if (typeof document !== "undefined" && document.addEventListener) {
  const mark = () => { touchedAt = Date.now(); };
  document.addEventListener("pointerdown", mark, { capture: true, passive: true });
  document.addEventListener("pointerup", mark, { capture: true, passive: true });
}
export function moveHaptic(captured, now = Date.now()) {
  if (!isNativeApp() || !loadHapticPref()) return false;
  if (now - touchedAt > TOUCH_WINDOW_MS || now - lastAt < 60) return false;   // 같은 순간에 vibrate가 함께 불리면 한 번만
  lastAt = now; impact(captured ? "MEDIUM" : "LIGHT");
  return true;
}
