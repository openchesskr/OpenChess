
import { t } from "../lib/i18n.js";// (v0.6.0, App.jsx 분할) 공지 모달·소개 페이지가 쓰는 업데이트 내역
// 동작 변경 없이 App.jsx에서 그대로 옮겼다(REFACTOR_NOTES.md Phase 3 참고).

// (기능) 접속 시 보여줄 업데이트 공지 — README 버전 기록을 기반으로 하되, 개발 용어 없이 사용자
// 입장에서 무엇이 좋아졌는지만 쉬운 말로 다시 정리한다. 새 버전을 배포할 때 할 일은 이 배열
// 맨 앞에 { version, date, items } 항목 하나를 추가하는 것, 그게 전부다. 그러면 이전에
// "다시 보지 않기"를 체크했던 사용자에게도 새 공지가 다시 뜬다.
// (버그 수정) v0.0.5·v0.0.6이 실제로 배포됐는데도 이 배열엔 계속 v0.0.4가 최신으로 남아 있어,
// 공지 모달이 최근 버전 소식을 전혀 보여주지 못하던 문제가 있었다. 원인은 이 배열과 별개로
// APP_VERSION 상수를 손으로 따로 맞춰줘야 했던 것 — 둘 중 하나만 깜빡해도 재발하는 구조였다.
// 그래서 APP_VERSION을 별도 상수로 두지 않고 CHANGELOG[0].version에서 그대로 파생시킨다:
// 이제 버전 번호를 두 곳에 맞출 필요 없이 아래 배열만 관리하면 된다.
// (v0.8.5, BUG-258) 첫 화면 번들 예산 — 공지 모달이 처음 보여 주는 건 최신 버전 하나뿐이라, 여기엔 최신 항목만 두고
// 지난 버전들은 changelogHistory.js(지연 로딩)로 옮겼다. 새 버전을 낼 때: 지금 CHANGELOG_LATEST 항목을 changelogHistory.js의
// CHANGELOG_OLDER 맨 앞으로 옮기고, 새 항목을 여기 CHANGELOG_LATEST에 쓴다(전체 목록 CHANGELOG는 changelogHistory.js에서 합쳐 만든다).
export const CHANGELOG_LATEST = {
    version: "0.9.3", date: "2026.12.27", dev: ["openchesskr", "G13sus4"], items: [
      t("앱 아이콘을 새로 디자인했습니다. 크림색 바탕에 면으로 나눈 나이트를 담았습니다."),
      t("Android와 iOS 앱, 휴대폰 홈 화면에 추가한 웹사이트가 모두 같은 아이콘을 씁니다."),
      t("Google Play 공개를 준비하고 있습니다. 한국어, 영어, 일본어, 중국어, 스페인어, 힌디어로 소개 글과 화면 사진을 만들었습니다."),
    ],
  };
export const APP_VERSION = CHANGELOG_LATEST.version;
