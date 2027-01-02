// (v0.9.5, 사용자 결정 2026-12-31) 서포터 구독 — 빠른 리뷰는 유료 기능, 일반 리뷰의 분석 대기 화면에는 광고(서포터는 MILKU와 KOKOA 삽화).
//  결제를 여는 날 PAYWALL_OPEN을 true로 바꾼다. 그전에는 모두 빠른 리뷰를 쓰고 삽화를 본다(살 방법이 없는데 막지 않는다).
//  구독 여부는 서버(my_supporter)만 정한다. 분석은 기기에서 돌아가므로 코드를 고쳐 쓰는 것까지는 막지 못한다.
import { isNativeApp } from "./nativeApp.js";
export const PAYWALL_OPEN = false;
export const SUPPORTER_PRICE = 3900;   // 한 달, 원(부가세 포함). 서버(api/_lib/billing.js)도 이 값으로 결제한다. 이미 구독한 사람은 구독할 때의 금액이 유지된다.
export const quickReviewAllowed = (supporter, open = PAYWALL_OPEN) => !open || !!supporter;
export const reviewAdsOn = (supporter, open = PAYWALL_OPEN) => open && !supporter;
// (v0.9.6) 구독 화면(/supporter)으로 가는 버튼을 보일지. 열기 전에는 개발자만(시험 결제). 앱에는 두지 않는다(앱 안의 디지털 상품은 스토어 결제만 쓸 수 있다).
export const supporterEntry = (editor, open = PAYWALL_OPEN, native = isNativeApp()) => !native && (open || !!editor);
// 마지막으로 확인한 구독 기한을 기기에 둔다 — 앱을 켠 직후나 연결이 끊겼을 때 구독자에게 광고가 보이거나 빠른 리뷰가 꺼지지 않게.
const KEY = "occ_supporter";
export function cachedSupporter(uid, now = Date.now()) {
  try { const v = JSON.parse(window.localStorage.getItem(KEY) || "null"); return !!(uid && v && v.uid === uid && Date.parse(v.until) > now); } catch { return false; }
}
export function cacheSupporter(uid, until) {
  try { if (uid && until) window.localStorage.setItem(KEY, JSON.stringify({ uid, until })); else window.localStorage.removeItem(KEY); } catch { /* 저장 공간이 없으면 다음에 서버에 다시 묻는다 */ }
}
