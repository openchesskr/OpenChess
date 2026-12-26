// (v0.9.1, BUG-331) 앱에서 내려받은 큰 엔진을 켜는 워커의 시작 파일. 앱 안에 들어 있고, 엔진 파일은 기기 저장소에서 읽는다.
//  Capacitor는 저장소 파일에 "Content-Security-Policy: sandbox" 헤더를 붙인다. 저장소의 파일로 바로 워커를 만들면 워커의 출처가 사라져
//  나머지 조각을 읽지 못하고 아무 오류 없이 멈춘다. 그래서 워커는 이 파일로 만들고, 엔진이 찾는 파일 이름만 저장소 주소로 바꿔 준다.
//  주소: /app-engine-boot.js?dir=<저장소 폴더 주소>#<엔진이 쓰는 해시>   (만드는 곳: src/lib/engineDownload.js localEngineUrl)
(function () {
  var dir = new URL(new URLSearchParams(self.location.search).get("dir") || "", self.location.href);
  if (dir.protocol !== self.location.protocol || dir.host !== self.location.host || !/^\/_capacitor_file_\/.*\/$/.test(dir.pathname)) throw new Error("engine dir");
  var local = function (u) { return dir.href + new URL(String(u), self.location.href).pathname.split("/").pop(); };
  var fetch0 = self.fetch.bind(self), import0 = self.importScripts.bind(self);
  self.fetch = function (u, o) { return fetch0(local(u && u.url ? u.url : u), o); };
  self.importScripts = function () { import0.apply(null, Array.prototype.map.call(arguments, local)); };
  // 엔진을 읽다 실패하면 조용히 멈추지 않고 워커 오류로 알린다. 앱은 오류를 받으면 바로 다음 엔진으로 넘어간다
  self.addEventListener("unhandledrejection", function (e) { setTimeout(function () { throw new Error("engine: " + ((e.reason && e.reason.message) || e.reason)); }); });
  self.importScripts("boot-single.js");
})();
