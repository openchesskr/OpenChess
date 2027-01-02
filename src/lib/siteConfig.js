// (v0.6.0, 앱 출시 준비) 사이트·API 주소를 한 곳에서 정한다.
//  · SITE_URL: 사용자에게 내보내는 공유·초대 링크의 대표 주소. 앱(웹뷰) 안에서는 window.location.origin이
//    capacitor://localhost 같은 값이라 링크가 깨지므로, 링크는 항상 이 값으로 만든다.
//  · API_BASE: /api/* 서버리스 함수의 기준 주소. 웹은 빈 문자열(같은 출처), 앱 빌드는 VITE_API_BASE로 지정.
//  (v0.9.1, 사용자 결정, BUG-328·330) 주소는 www다. openchess.kr은 www로 넘기는(308) 주소라, 앱에서 부르면 요청이 모두 막히고
//  안드로이드와 iOS가 앱 링크 확인 파일을 인정하지 않아 공유 링크가 앱으로 열리지 않는다. www를 떼지 말 것(실제 서버 확인: scripts/check-app-server.mjs).
export const SITE_URL = "https://www.openchess.kr";
//  · SERVER_URL: 앱이 직접 요청을 보내는 서버 주소(API, 엔진 내려받기). 지금은 대표 주소와 같다.
export const SERVER_URL = SITE_URL;
export const CONTACT_EMAIL = "openchesskr@gmail.com";
// (v0.9.6) 구독 화면에 표시할 사업자 정보(전자상거래법). 결제를 열기 전에 채운다: [["상호", "…"], ["대표자", "…"], ["사업자등록번호", "…"], ["통신판매업 신고번호", "…"], ["주소", "…"], ["전화번호", "…"]]
export const BUSINESS_INFO = [];
const RAW_API_BASE = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_BASE) || "";
export const API_BASE = RAW_API_BASE.replace(/\/+$/, "");
export function apiUrl(path) { return API_BASE + path; }
export function siteUrl(path) { return SITE_URL + path; }
