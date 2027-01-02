// (v0.9.8, BUG-394) 검색 엔진이 화면을 읽을 때는 그 주소가 약속한 언어와 제목을 지킨다.
//  검색 로봇의 브라우저 언어는 대부분 영어라, 그대로 두면 한국어 주소(/)가 영어 화면으로 색인된다.
//  사람에게는 적용하지 않는다(링크의 언어와 상관없이 각자 쓰던 언어로 열린다, lib/shareLang.js).
const BOT = /googlebot|google-inspectiontool|bingbot|yeti\/|naverbot|daum\/|duckduckbot|baiduspider|yandex(bot|render)|applebot/i;
export const isCrawler = (ua = typeof navigator === "undefined" ? "" : navigator.userAgent) => BOT.test(ua || "");
/** 서버가 준 페이지의 언어(<html lang>, 주소의 ?lang=이 정한다) */
export const pageLang = (doc = document) => String(doc.documentElement.lang || "").toLowerCase().split("-")[0];
