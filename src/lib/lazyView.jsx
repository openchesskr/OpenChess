// (v0.9.0, BUG-313) 화면 파일을 늦게 받는 lazy·LazyBoundary — React의 lazy·Suspense 대신 쓴다. 쓰는 법은 같다.
//  React 18은 Suspense가 "다 받았으니 다시 그리기"를 가장 낮은 우선순위로 미루고, 다른 갱신이 이어지면 끝없이 뒤로 밀린다.
//  엔진이 평가치를 초당 여러 번 보내는 화면에서는 파일을 다 받고도 창이 끝내 열리지 않았다. 여기서는 보통 상태 갱신으로 그려 밀리지 않는다.
//  이미 받아 둔 파일(미리 받기)은 기다림 없이 바로 그린다.
import { createContext, useContext, useEffect, useState } from "react";
import { t } from "./i18n.js";
import { loadChunk } from "./chunkLoad.js";

const Fallback = createContext(null);
export function LazyBoundary({ fallback = null, children }) { return <Fallback.Provider value={fallback}>{children}</Fallback.Provider>; }

/** load: () => Promise<{ default: 컴포넌트 }> */
export function lazy(load) {
  let View = null, pending = null, waiting = false;
  const watchers = new Set();   // (v0.9.4, BUG-359) 끊겨서 기다리는 중임을 열려 있는 자리에 알린다
  const get = () => (pending ||= loadChunk(load, (v) => { waiting = v; watchers.forEach((f) => f(v)); }).then((m) => { View = m.default; }, (e) => { pending = null; throw e; }));
  return function LazyView(props) {
    const fallback = useContext(Fallback);
    const [, setReady] = useState(!!View);
    const [error, setError] = useState(null);
    const [offline, setOffline] = useState(waiting);
    useEffect(() => {
      if (View) { setReady(true); return undefined; }   // 그리는 사이에 다 받은 경우
      let off = false; watchers.add(setOffline);
      get().then(() => { if (!off) setReady(true); }, (e) => { if (!off) setError(e || new Error("load failed")); });
      return () => { off = true; watchers.delete(setOffline); };
    }, []);
    if (error) throw error;   // 가까운 ErrorBoundary가 받는다(React.lazy와 같다)
    if (View) return <View {...props} />;
    return offline && fallback ? <div style={{ minHeight: "50vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, padding: 24, textAlign: "center", color: "#EBDDC4" }}><b style={{ fontSize: 16 }}>{t("인터넷 연결 끊김")}</b><span style={{ fontSize: 13, opacity: .8 }}>{t("다시 연결되면 이어서 열림")}</span></div> : fallback;
  };
}
