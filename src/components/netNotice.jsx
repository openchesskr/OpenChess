// (v0.9.4) 연결이 끊기고 돌아왔을 때의 안내. 처음 몇 초는 설명과 함께, 그 뒤로는 화면을 가리지 않게 작은 표시만 남긴다. 누를 것은 없다.
import { useEffect, useRef, useState } from "react";
import { t } from "../lib/i18n.js";
import { Wifi, WifiOff } from "./ocIcons.jsx";
const FULL_MS = 6000, BACK_MS = 2500;
export function NetNotice({ loggedIn, aboveNav }) {
  const [on, setOn] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  const [full, setFull] = useState(true), was = useRef(on), [need, setNeed] = useState(0);
  useEffect(() => {
    const f = () => setOn(navigator.onLine !== false);
    const g = (e) => { setOn(e.detail && navigator.onLine !== false); if (!e.detail) setNeed((n) => n + 1); };   // 화면 파일을 못 받음(chunkLoad.js): 안내를 다시 펼친다
    window.addEventListener("online", f); window.addEventListener("offline", f); window.addEventListener("oc:net", g); f();
    return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); window.removeEventListener("oc:net", g); };
  }, []);
  const [shown, setShown] = useState(!on);
  useEffect(() => {
    if (on && was.current) return;   // 처음부터 연결돼 있음
    was.current = on; setShown(true); setFull(true);
    const id = setTimeout(() => (on ? setShown(false) : setFull(false)), on ? BACK_MS : FULL_MS);
    return () => clearTimeout(id);
  }, [on, need]);
  return (
    <div role="status" style={{ position: "fixed", left: 12, right: 12, bottom: "calc(env(safe-area-inset-bottom, 0px) + " + (aboveNav ? 78 : 14) + "px)", zIndex: 10085, display: "flex", justifyContent: full ? "center" : "flex-start", pointerEvents: "none" }}>
      {shown && <div style={{ display: "flex", alignItems: "center", gap: 9, maxWidth: 420, padding: full ? "10px 16px" : 8, borderRadius: full ? 14 : 999, background: "rgba(27,16,9,.95)", color: "#EBDDC4", border: "1px solid rgba(196,154,80,.45)", boxShadow: "0 8px 24px -8px rgba(0,0,0,.6)" }}>
        <span style={{ display: "flex", flexShrink: 0, color: on ? "#9CC26A" : "#ECCB86" }}>{on ? <Wifi size={18} /> : <WifiOff size={18} aria-label={t("인터넷 연결 끊김")} />}</span>
        {full && <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 13, fontWeight: 800 }}>{on ? t("다시 연결됨") : t("인터넷 연결 끊김")}</span>
          {!on && <span style={{ display: "block", fontSize: 12, lineHeight: 1.45, opacity: .82, marginTop: 1 }}>{loggedIn ? t("지금까지의 기록은 이 기기에 남고, 다시 연결되면 저장") : t("온라인 기능은 다시 연결된 뒤 이용 가능")}</span>}
        </span>}
      </div>}
    </div>
  );
}
