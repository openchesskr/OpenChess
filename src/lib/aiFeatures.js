// (v0.9.2, BUG-344) 외부 생성형 AI(Gemini)를 쓰는 기능의 스위치. 화면(src)과 서버 함수(api)가 같은 값을 읽는다.
//  Gemini API 약관은 18세 미만이 쓸 가능성이 있는 앱에서 API를 쓰지 못하게 하는데 OpenChess는 만 14세부터 가입할 수 있어 둘 다 끈다.
//  꺼져 있으면 자동 번역 설정이 보이지 않고, 서버는 사진과 글을 읽지 않은 채 410으로 답한다.
//  다시 켜려면 미성년 이용자에게 허용되는 서비스로 바꾼 뒤 개인정보처리방침(LegalPage)과 STORE_POLICY.md를 먼저 고친다
//  (scripts/check-legal.mjs가 켜짐 여부와 방침을 대조한다).
export const BOARD_SCAN_ON = false;      // 서버(Gemini)로 보내는 이미지 스캔(실물 사진, 기보 용지). 화면의 "이미지 스캔" 버튼은 이것과 무관하게 기기 안에서만 읽는다(lib/boardScan)
export const UGC_TRANSLATE_ON = false;   // 다른 언어로 쓴 글 자동 번역
