# 앱 빌드 안내 (v0.9.0)

웹 코드를 Capacitor 8로 감싼 안드로이드·iOS 앱이다. 앱 식별자는 `kr.openchess.app`.
Capacitor 9는 Node 24와 Xcode 27이 필요해 8 계열로 맞췄다. `@capacitor/*` 패키지는 주 버전을 항상 같게 올린다.

| 위치 | 내용 |
|---|---|
| `capacitor.config.json` | 앱 이름·식별자·웹뷰 설정 |
| `android/`, `ios/` | 네이티브 프로젝트(아이콘, 시작 화면, 권한 설명, 딥링크) |
| `scripts/build-app.mjs` | 앱용 웹 빌드 → 큰 엔진 제외 → 보안 정책 삽입 → 두 프로젝트에 복사 |
| `src/lib/nativeApp.js`, `haptics.js`, `dailyReminder.js`, `pushNotify.js` | 앱에서만 쓰는 기능(로그인, 딥링크, 뒤로가기, 진동, 일일 퍼즐 알림, 채팅·친구·대국 알림) |
| `api/_lib/cors.js` | 앱에서 오는 요청 허용 |

## 폰에 설치해 보기

**가장 쉬운 방법(안드로이드)**: GitHub 저장소 → Actions → `app-build` → 가장 최근 실행 → 아래 Artifacts의 `OpenChess-android-debug`를 받아 압축을 풀고, APK를 폰으로 옮겨 설치한다.
로그인까지 되는 앱을 받으려면 저장소 Settings → Secrets and variables → Actions → **Variables** 탭에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 먼저 넣고 다시 실행한다(두 값은 웹에도 공개되는 값이다. `service_role` 키는 절대 넣지 않는다).

**PC에서 직접(Windows 가능, 안드로이드)**: Android Studio를 설치하고 `.env.local`에 위 두 값이 있는 상태에서

```bash
npm install
```

```bash
npm run build:app
```

```bash
npx cap open android
```

Android Studio에서 폰을 연결하고 실행 버튼을 누른다. 웹 코드를 고치면 `npm run build:app`을 다시 실행한다.

**iOS**: Mac이 있어야 폰에 설치할 수 있다. Mac이 없으면 Actions의 `OpenChess-ios-screenshot`으로 시뮬레이터 화면을 확인한다.

## 로그인이 되려면

Supabase → Authentication → URL Configuration → Redirect URLs에 `kr.openchess.app://**`를 추가한다. 앱 로그인은 PKCE 방식이라 복귀 주소에 토큰이 실리지 않는다.
이번 버전의 `api/`가 openchess.kr에 배포돼 있어야 아이디 로그인, 대국 결과 확정, 번역, 보드 인식이 앱에서 동작한다.

## 채팅, 친구, 대국 알림 켜기 (안드로이드, 무료)

일일 퍼즐 알림은 폰이 스스로 울리지만, 다른 사람이 보내는 알림은 Google의 Firebase를 거쳐야 한다. 아래를 하기 전에는 이 알림만 꺼진 앱이 만들어진다.

1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트를 만든다. Google 애널리틱스는 끈다.
2. 프로젝트에 Android 앱을 추가한다. 패키지 이름은 `kr.openchess.app`. 받은 `google-services.json`의 내용 전체를 GitHub 저장소 Settings → Secrets and variables → Actions → **Variables**에 `GOOGLE_SERVICES_JSON`으로 넣는다. PC에서 직접 빌드할 때는 파일을 `android/app/`에 둔다.
3. 프로젝트 설정 → 서비스 계정 → 새 비공개 키 생성. 받은 JSON 내용 전체를 Vercel 환경변수 `FIREBASE_SERVICE_ACCOUNT`에 넣는다. **이 파일은 비밀키다.** GitHub, 채팅 등 다른 곳에 올리지 않는다.
4. `supabase-setup.sql`(v0.9.0)이 운영 DB에 반영되고 이번 버전의 `api/`가 배포돼 있어야 알림이 나간다.

iOS는 Apple 개발자 계정이 있어야 켤 수 있다.

## 개발자 계정이 생기면

1. **안드로이드 서명 키**: Android Studio의 Generate Signed Bundle로 키를 만들고, `android/keystore.properties`에 `storeFile`·`storePassword`·`keyAlias`·`keyPassword`를 적는다. 키 파일과 이 파일은 저장소에 올리지 않는다(`.gitignore`에 등록돼 있음). 키를 잃어버리지 않게 따로 보관한다.
2. **앱 링크**: `public/.well-known/assetlinks.json`에 Play Console의 앱 서명 지문을, `apple-app-site-association`에 Apple 팀 ID를 넣는다.
3. **iOS**: Xcode에서 팀을 고르고 Signing & Capabilities에 Associated Domains(`applinks:openchess.kr`)를 추가한다. 무료 계정은 이 기능을 쓸 수 없어 지금은 넣지 않았다.
4. `npm run check:release`가 통과하는지 확인한다.

앱 버전은 `package.json`에서 자동으로 정해진다(0.9.0 → 빌드 번호 900).
