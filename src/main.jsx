import React, { Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { initPerfMode } from "./lib/perfMode.js";
import { afterFullCatalog } from "./lib/i18n.js";   // (v0.7.9) 소개·FAQ·약관 페이지는 첫 화면 몫이 아닌 번역을 쓴다
import { keepLangInAddress } from "./lib/shareLang.js";
import { isNativeApp } from "./lib/nativeApp.js";
import { watchKeyboard } from "./lib/keyboard.js";
import App from "./App.jsx";
import { reloadIfStale } from "./lib/chunkLoad.js";
import { AppErrorBoundary } from "./components/appErrorBoundary.jsx";

// (v0.1.2 기능) /about은 App(엔진 워커·Supabase 클라이언트 등 무거운 초기화를 포함)을 아예 거치지
// 않는 별도의 가벼운 소개 페이지로 분리한다 — vercel.json의 SPA rewrite 덕분에 /about으로 직접
// 접속해도 이 번들이 그대로 로드되고, 여기서 경로만 보고 어느 쪽을 렌더링할지 정한다.
// (v0.4.3 기능, 사용자 요청) /faq도 같은 이유로 같은 방식으로 분리 — 설정 탭에서 이 경로로 이동한다.
// (v0.5.7 성능) 예전엔 세 페이지를 모두 정적으로 import해, 메인 화면에 들어와도 소개 페이지(버전 기록 전체 포함, 약 33만 자)와
// FAQ를 함께 받았다. 두 페이지는 해당 경로에서만 받도록 동적 import로 나눈다. App은 거의 모든 방문이 들어오는 곳이라 정적으로
// 둔다 — 동적으로 바꾸면 진입 스크립트를 받은 뒤에야 App을 요청하게 돼 왕복이 한 번 늘어난다.
const AboutPage = lazy(afterFullCatalog(() => import("./AboutPage.jsx")));
const FaqPage = lazy(afterFullCatalog(() => import("./FaqPage.jsx")));
// (v0.6.0, 앱 출시 준비) 스토어 심사용 개인정보처리방침·이용약관 — 로그인 없이 열리는 정적 페이지.
const LegalPage = lazy(afterFullCatalog(() => import("./LegalPage.jsx")));

// (v0.8.8, 사용자 요청) 설정 탭 개발진 블록에서 떼어 낸 개발자 기록 전용 페이지.
const DeveloperLogPage = lazy(afterFullCatalog(() => import("./DeveloperLogPage.jsx")));

// (v0.9.6) 서포터 구독(/supporter) — 결제사 스크립트가 본 화면에 섞이지 않게 따로 연다. 이 주소만 보안 헤더가 달라(vercel.json) 항상 새로 불러와야 한다.
const SupporterPage = lazy(afterFullCatalog(() => import("./SupporterPage.jsx")));

const path = window.location.pathname.replace(/\/$/, "") || "/";
// 배포 직후 예전 파일을 찾지 못해 동적 import가 실패하면 Vite가 이 이벤트를 보낸다. 파일이 정말 사라졌을 때만 한 번 새로고침한다(끊긴 것이면 그대로 둔다, BUG-359).
window.addEventListener("vite:preloadError", (e) => { reloadIfStale(e && e.payload); });
window.addEventListener("unhandledrejection", (e) => { reloadIfStale(e && e.reason); });
watchKeyboard();
if (!isNativeApp()) keepLangInAddress();
initPerfMode(); // (v0.7.2) 저사양 기기 성능 모드(렉 방지) — 기기 성능만 본다
createRoot(document.getElementById("root")).render(
  <AppErrorBoundary>
    {path === "/supporter" ? <Suspense fallback={null}><SupporterPage /></Suspense> : path === "/about" ? <Suspense fallback={null}><AboutPage /></Suspense> : path === "/faq" ? <Suspense fallback={null}><FaqPage /></Suspense> : path === "/developer-log" ? <Suspense fallback={null}><DeveloperLogPage /></Suspense> : path === "/privacy" || path === "/terms" || path === "/account-deletion" || path === "/licenses" ? <Suspense fallback={null}><LegalPage kind={path.slice(1)} /></Suspense> : <App />}
  </AppErrorBoundary>
);
