// (v0.9.0) package.json 버전 → iOS 버전. 안드로이드 versionCode(android/app/build.gradle)와 같은 규칙: 주*10000 + 부*100 + 수.
export function iosVersion(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version); if (!m) throw new Error("버전 형식 오류: " + version);
  return { marketing: version, build: String(Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3])) };
}
