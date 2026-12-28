// (v0.9.4) 화면 키보드. 앱(안드로이드)과 안드로이드 Chrome은 키보드만큼 화면이 줄고(index.html interactive-widget), iOS는 화면 크기가 그대로인 채 키보드가 위에 덮인다.
//  <html data-kb>: 글자를 입력하는 중(하단 탭 숨김). --oc-kb: 키보드가 덮은 높이(iOS만 0보다 크다). 쓰는 곳은 index.css.
const TYPES = /^(text|search|email|password|url|tel|number|)$/;
const MIN = 120;   // 이보다 적게 줄면 주소창이 접히고 펴진 것
export const isTextField = (el) => !!el && (el.isContentEditable === true || el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && TYPES.test(el.type || "")));
/** full: 키보드가 없을 때의 화면 높이. 돌려주는 값 { open, cover } */
export function keyboardState({ focused, full, inner, visual, offsetTop = 0, scale = 1 }) {
  if (!focused || scale > 1.01) return { open: false, cover: 0 };
  const cover = Math.max(0, Math.round(inner - visual - offsetTop));
  return { open: full - Math.min(inner, visual) > MIN, cover: cover > MIN ? cover : 0 };
}
export function watchKeyboard() {
  const vv = window.visualViewport, root = document.documentElement;
  if (!window.matchMedia || !window.matchMedia("(pointer: coarse)").matches) return () => { };
  // iOS는 글자가 16px보다 작은 입력칸을 누르면 화면을 확대한 채 둔다. 손가락 확대는 iOS가 이 값과 상관없이 허용한다.
  if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    const m = document.querySelector("meta[name=viewport]"); if (m && !/maximum-scale/.test(m.content)) m.content += ", maximum-scale=1";
  }
  let full = window.innerHeight, width = window.innerWidth;
  const sync = () => {
    const focused = isTextField(document.activeElement), inner = window.innerHeight;
    if (window.innerWidth !== width || !focused) { width = window.innerWidth; if (!focused || inner > full) full = inner; }
    if (inner > full) full = inner;
    const s = keyboardState({ focused, full, inner, visual: vv ? vv.height : inner, offsetTop: vv ? vv.offsetTop : 0, scale: vv ? vv.scale : 1 });
    if (s.open) root.dataset.kb = "1"; else delete root.dataset.kb;
    if (s.cover) root.style.setProperty("--oc-kb", s.cover + "px"); else root.style.removeProperty("--oc-kb");
  };
  // 포커스가 막 빠진 순간의 줄어든 높이를 기준으로 삼지 않게, 키보드가 내려간 뒤의 크기 변화에서 다시 잰다
  const blur = () => setTimeout(() => { if (!isTextField(document.activeElement)) { delete root.dataset.kb; root.style.removeProperty("--oc-kb"); } }, 60);
  window.addEventListener("resize", sync); if (vv) { vv.addEventListener("resize", sync); vv.addEventListener("scroll", sync); }
  document.addEventListener("focusin", sync); document.addEventListener("focusout", blur);
  return () => { window.removeEventListener("resize", sync); if (vv) { vv.removeEventListener("resize", sync); vv.removeEventListener("scroll", sync); } document.removeEventListener("focusin", sync); document.removeEventListener("focusout", blur); };
}
