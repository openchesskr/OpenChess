// (v0.9.7, 사용자 요청) 의견 보내기 — 버그, 제안, 기타 의견을 앱 안에서 보내고 답장을 받는다. 화면은 components/feedbackSheet.jsx, 서버는 supabase-setup.sql의 user_feedback.
//  함께 보내는 정보(화면, 앱 버전, 기기)는 보내기 전에 화면에 그대로 보여 준다. 검사: scripts/check-feedback.mjs, npm run test:feedback-db
import { SB_ON, sbRpc, sbSelect } from "./supabaseClient.js";
import { CONTACT_EMAIL } from "./siteConfig.js";
import { t } from "./i18n.js";

export const FEEDBACK_KINDS = [{ key: "bug", label: t("버그") }, { key: "idea", label: t("제안") }, { key: "other", label: t("기타") }];
export const feedbackKindLabel = (key) => (FEEDBACK_KINDS.find((k) => k.key === key) || { label: key }).label;
export const FEEDBACK_MAX = 2000;
export const FEEDBACK_DAILY = 10;   // supabase-setup.sql feedback_send와 같은 값

/** 기기 정보 한 줄. 운영체제, 브라우저, 화면 크기, 언어만 담는다(기기 이름이나 식별값은 넣지 않는다). 순수 함수(테스트 대상). */
export function deviceSummary({ ua = "", native = false, width = 0, height = 0, lang = "", touch = 0 } = {}) {
  const pick = (re) => { const m = re.exec(ua); return m ? m[1].replace(/_/g, ".") : ""; };
  const withVer = (name, v) => (v ? name + " " + v : name);
  // 아이패드의 Safari는 자기를 Mac이라고 소개한다. 손가락 입력이 되는 Mac은 없으므로 그것으로 가른다.
  const os = /Android/.test(ua) ? withVer("Android", pick(/Android ([\d.]+)/)) : /iPhone|iPad|iPod/.test(ua) ? withVer("iOS", pick(/OS ([\d_]+) like/)) : /Mac OS X/.test(ua) ? (touch > 1 ? "iPadOS" : "macOS")
    : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "";
  const br = /SamsungBrowser/.test(ua) ? withVer("Samsung Internet", pick(/SamsungBrowser\/(\d+)/)) : /Whale/.test(ua) ? withVer("Whale", pick(/Whale\/(\d+)/)) : /KAKAOTALK/i.test(ua) ? "KakaoTalk" : /NAVER/.test(ua) ? "NAVER"
    : /Edg/.test(ua) ? withVer("Edge", pick(/Edg\w*\/(\d+)/)) : /OPR/.test(ua) ? withVer("Opera", pick(/OPR\/(\d+)/)) : /Firefox|FxiOS/.test(ua) ? withVer("Firefox", pick(/(?:Firefox|FxiOS)\/(\d+)/))
      : /Chrome|CriOS/.test(ua) ? withVer(native ? "WebView" : "Chrome", pick(/(?:Chrome|CriOS)\/(\d+)/)) : /Safari/.test(ua) ? withVer("Safari", pick(/Version\/(\d+)/)) : "";
  return [native ? "App" : "Web", os, br, width && height ? Math.round(width) + "x" + Math.round(height) : "", lang].filter(Boolean).join(", ").slice(0, 200);
}

const errorKind = (e) => { const m = String((e && (e.code || "")) + " " + ((e && e.message) || "")); return /PGRST202|42883|42P01|PGRST205/.test(m) ? "setup" : /too many/.test(m) ? "limit" : "failed"; };
/** { ok } | { ok: false, error: "limit" | "setup" | "failed" } */
export async function feedbackSend({ kind, body, screen, version, device }) {
  if (!SB_ON) return { ok: false, error: "failed" };
  try { await sbRpc("feedback_send", { p_kind: kind, p_body: body, p_screen: screen || null, p_version: version || null, p_device: device || null }); return { ok: true }; }
  catch (e) { return { ok: false, error: errorKind(e) }; }
}
const rowsOf = async (run) => {
  if (!SB_ON) return { ok: false, error: "failed", rows: [] };
  try { const rows = await run(); return { ok: true, rows: Array.isArray(rows) ? rows : [] }; } catch (e) { return { ok: false, error: errorKind(e), rows: [] }; }
};
export const feedbackMine = (uid) => rowsOf(() => sbSelect("user_feedback?uid=eq." + uid + "&select=id,kind,body,status,reply,replied_at,created_at&order=created_at.desc&limit=50"));
export const feedbackForDev = (limit = 200) => rowsOf(() => sbRpc("feedback_for_dev", { p_limit: limit }));
export async function feedbackReply(id, reply) { try { await sbRpc("feedback_reply", { p_id: id, p_reply: reply }); return true; } catch { return false; } }
export async function feedbackSetStatus(id, status) { try { await sbRpc("feedback_set_status", { p_id: id, p_status: status }); return true; } catch { return false; } }

/** 이메일 문의 주소. 로그인하지 않은 사람과 앱 안에서 보내지 못한 사람이 쓴다. 표준 mailto라 기본 메일 앱이 제목과 본문을 채운 채 열린다(웹 Gmail 작성 주소는 모바일에서 빈 화면이 떴다). */
export function inquiryMailUrl(user, draft = "") {
  const body = [draft || t("문의 내용을 아래에 적기"), "", "─────────────", t("아이디: {0}", user || ""), t("문의 유형: (버그 제보 / 기능 제안 / 기타)"), "─────────────"].join("\n");
  return "mailto:" + CONTACT_EMAIL + "?subject=" + encodeURIComponent(t("[OpenChess 문의]")) + "&body=" + encodeURIComponent(body);
}
