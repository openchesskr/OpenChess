// (v0.9.8, BUG-393) 로그인이 필요한 버튼에서 로그인 창을 연다. 창은 App이 띄우므로, 깊이 있는 화면까지 함수를 내려보내지 않고 이벤트로 부탁한다.
export const LOGIN_EVENT = "oc:ask-login";
export const askLogin = () => { window.dispatchEvent(new Event(LOGIN_EVENT)); };
