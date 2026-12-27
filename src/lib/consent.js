// (v0.9.2) 가입할 때 받는 필수 동의(만 14세 이상, 이용약관, 개인정보 수집·이용)와 그 기록.
//  · TERMS_VERSION: 약관과 개인정보처리방침의 시행일이자 동의 버전. LegalPage의 내용을 의미 있게 바꾸면 이 값도 바꾼다.
//    바꾸면 이미 가입한 사람도 다음 접속 때 ConsentModal로 다시 동의한다.
//  · 기록은 user_consents 표에 남는다. 이메일 가입은 가입 정보(terms_version)를 서버 트리거가 옮겨 적고, 소셜 가입과 재동의는 record_consent로 적는다.
import { sbRpc } from "./supabaseClient.js";

export const TERMS_VERSION = "2026-12-27";
export const CONSENT_KEYS = ["age", "terms", "privacy"];
export const allAgreed = (v) => CONSENT_KEYS.every((k) => !!(v && v[k]));
/** 서버에 남은 동의 버전으로 다시 동의가 필요한지 판단한다. ISO 날짜라 글자 비교가 곧 날짜 비교다. */
export const consentOutdated = (stored) => !(typeof stored === "string" && stored >= TERMS_VERSION);
export const recordConsent = () => sbRpc("record_consent", { p_version: TERMS_VERSION });
/** 동의 창을 띄울지. 조회에 실패하면(연결 끊김, DB에 아직 함수가 없음) 막지 않고 다음 접속 때 다시 확인한다. */
export async function needsConsent() {
  try { return consentOutdated(await sbRpc("my_consent", {})); } catch { return false; }
}
