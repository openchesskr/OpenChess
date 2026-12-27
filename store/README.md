# Google Play 등록 자료 (v0.9.3)

| 자료 | 위치 | Play Console에서 넣는 곳 |
|---|---|---|
| 이름, 짧은 소개, 자세한 소개(6개 언어) | `listing.json`의 `title`, `short`, `full` | 기본 스토어 등록정보 |
| 앱 아이콘 512×512 | `icon-512.png` | 그래픽 |
| 대표 이미지 1024×500(모든 언어 공용) | `feature-1024x500.png` | 그래픽 |
| 스크린샷(폰 7장, 7인치 4장, 10인치 4장, 언어별) | Actions → `store-assets` → Artifacts `OpenChess-store-assets` | 휴대전화, 7인치 태블릿, 10인치 태블릿 |

- 스크린샷은 용량이 커서 저장소에 넣지 않는다. 화면이 바뀌면 Actions에서 `store-assets`를 다시 실행한다.
- PC에서 만들기: `npx vite build && npx vite preview --port 4173`을 켜 두고 다른 창에서 `npm run store:assets`. Playwright가 있어야 한다.
- 글을 고치면 `node scripts/check-store-listing.mjs`로 글자 수와 금지 표현을 확인한다(빌드 전에도 자동으로 돈다).
- 스크린샷은 게스트 상태로 찍어 다른 이용자의 이름이나 자료가 나오지 않는다. 실존 선수가 나오는 마스터 도감도 일부러 뺐다.

## 등록 순서

1. Play Console → 앱 만들기. 이름은 `listing.json`의 `ko-KR` 이름, 기본 언어 한국어, **게임**, 무료.
2. 카테고리는 **보드**, 문의 이메일은 개인정보처리방침에 적힌 주소와 같게.
3. 기본 스토어 등록정보에 한국어 글과 이미지를 넣고, 번역 관리에서 영어(미국), 일본어, 중국어(간체), 스페인어(스페인), 힌디어를 더한다.
4. 데이터 보안과 콘텐츠 등급은 저장소의 `STORE_POLICY.md` 답안대로 넣는다. 앱 콘텐츠 → 앱 액세스 권한에 아래 "심사용 계정"을 넣는다.
5. 비공개 테스트 트랙을 만들고 Actions `app-build`의 `OpenChess-play-store` AAB를 올린 뒤, 테스터 이메일 목록과 참여 링크를 보낸다. **테스터 12명 이상이 참여한 날부터 14일**을 센다.

콘솔에서 직접 확인할 것(이 문서를 쓸 때 Google 공식 문서를 열 수 없어 검색 결과로만 확인했다)
- 우즈베크어를 스토어 등록 언어로 고를 수 있는지. 목록에 있으면 `listing.json`에 추가한다.
- 태블릿 스크린샷 크기 안내. 콘솔에 표시되는 조건이 우선이다.

## 심사용 계정

대부분의 기능은 로그인 없이 열리지만, 온라인 대국, 친구, 채팅, 신고와 차단, 계정 탈퇴는 로그인해야 보인다. 그래서 심사자가 언제든 쓸 수 있는 계정을 하나 만들어 둔다.

만들기
1. 앱에서 **이메일 회원가입**으로 새 계정을 만든다. 소셜 로그인 계정은 추가 인증에 막힐 수 있어 쓰지 않는다. 이메일은 확인 메일을 받을 수 있는 주소로 한다.
2. 아이디와 비밀번호로 로그아웃, 로그인이 되는지 확인한다.
3. 두 번째 계정을 만들어 친구로 맺고 메시지를 하나 보내 둔다. 심사자가 채팅, 신고, 차단을 바로 볼 수 있다.
4. 비밀번호는 다른 곳에서 쓰지 않는 것으로 정하고 바꾸지 않는다. **Play Console에만 적고 이 저장소, 채팅에는 적지 않는다.**

앱 액세스 권한에서 "전체 또는 일부 기능이 제한됨"을 고르고 아래 영어 안내를 넣는다. 안내는 영어로 적어야 한다.

```
Most of the app (lessons, puzzles, bot games, analysis) works without logging in.
Online games, friends, chat, reporting/blocking and account deletion need an account.

How to log in:
1. Open the app and close any welcome window.
2. Tap "Log in" (로그인) at the top right.
3. Enter the username and password provided above, then confirm.
No one-time code or two-step verification is required.

Where to find account features after logging in:
- Report or block: open another player's profile, or a message in a chat.
- Account deletion: Settings tab > Account center > Delete account.
- App language: Settings tab > Language.
```

심사용 계정으로 "계정 탈퇴"를 누르면 7일 뒤 삭제된다. 심사가 끝날 때마다 로그인해 계정이 살아 있는지 확인한다.
