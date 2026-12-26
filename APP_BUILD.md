# 앱 빌드 안내 (v0.9.1)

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

**가장 쉬운 방법(안드로이드)**: GitHub 저장소 → Actions → `app-build` → 가장 최근 실행 → 아래 Artifacts에서 받아 압축을 풀고, APK를 폰으로 옮겨 설치한다.

| Artifact | 용도 |
|---|---|
| `OpenChess-phone` | **폰에 설치할 앱.** 고정 키로 서명돼 있어 다음 빌드를 그 위에 바로 설치(업데이트)할 수 있다. 서명 키를 등록한 뒤부터 만들어진다 |
| `OpenChess-play-store` | Play Console에 올릴 AAB. 폰에는 설치할 수 없다 |
| `OpenChess-android-debug` | 개발자 도구를 붙일 수 있는 시험용 |
| `OpenChess-device-shots` | 에뮬레이터에서 실제로 켠 화면 |

"앱이 설치되지 않음"이 뜨면 폰에 깔린 OpenChess를 지우고 다시 설치한다. 폰은 서명이 다르거나 버전 번호가 더 낮은 앱으로 바꿔 주지 않는다. 지워야 하는 때는 세 가지다: 서명 키를 등록하기 전(v0.9.0)의 앱이 깔려 있을 때, 직접 받은 APK에서 Play로 받은 앱으로(또는 반대로) 바꿀 때, Actions에서 받은 앱을 PC에서 빌드한 앱으로 바꿀 때.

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

**iOS**: Mac이 있어야 폰에 설치할 수 있다. Mac이 없으면 Actions → `app-build` → Run workflow에서 "iOS 시뮬레이터 화면도 만들기"를 켜고, `OpenChess-ios-screenshot`으로 시뮬레이터 화면을 확인한다.

## 서명 키 등록 (처음 한 번)

앱의 주인을 증명하는 키다. Android Studio 없이 만들 수 있다. PC의 저장소 폴더에서

```bash
npm install
```

```bash
npm run android:key
```

1. `android` 폴더에 생긴 `openchess-upload.keystore`와 `keystore.properties`를 다른 곳(USB, 개인 클라우드)에도 복사해 둔다.
2. `android/signing-secrets.txt`를 열어, GitHub 저장소 Settings → Secrets and variables → Actions → **Secrets** 탭(Variables 탭이 아님)에 `ANDROID_KEYSTORE_PASSWORD`와 `ANDROID_KEYSTORE_BASE64`를 만든다. 넣은 뒤 이 파일은 지운다.
3. Actions → `app-build` → Run workflow로 다시 빌드한다. 실행 요약에 "고정 키 지문"이 나오면 끝이다.

세 파일은 채팅이나 GitHub 코드에 올리지 않는다(`.gitignore`에 등록돼 있음). 지문은 공개해도 된다.
Play App Signing을 쓰면 이 키는 "업로드 키"다. 잃어버려도 Play Console에서 바꿔 달라고 요청할 수 있지만, 직접 설치한 앱은 지우고 다시 깔아야 한다.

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

1. **Play 업로드**: Play Console에서 앱을 만들고 Play App Signing을 켠 채로 `OpenChess-play-store`의 AAB를 올린다.
2. **앱 링크**: `public/.well-known/assetlinks.json`에 Play Console의 앱 서명 키 지문을 **추가**하고(업로드 키 지문은 v0.9.1에 넣었다. 둘 다 있어야 한다), `apple-app-site-association`에 Apple 팀 ID를 넣는다.
3. **iOS**: Xcode에서 팀을 고르고 Signing & Capabilities에 Associated Domains(`applinks:www.openchess.kr`)를 추가한다. 무료 계정은 이 기능을 쓸 수 없어 지금은 넣지 않았다.
4. `npm run check:release`가 통과하는지 확인한다.

앱 버전은 `package.json`에서 자동으로 정해진다. 안드로이드 버전 번호는 뒤에 Actions 실행 번호가 붙어(0.9.1의 12번째 실행 → 9010012) 같은 버전을 스토어에 여러 번 올릴 수 있다.

빌드가 끝나면 `scripts/check-app-package.mjs`가 권한, 버전, 서명, 크기를 확인하고, `scripts/app-device-test.mjs`가 에뮬레이터에서 설치, 큰 엔진 내려받기, 덮어 설치를 시험한다. 플러그인을 추가해 새 권한이 생기면 검사가 멈춘다.
