// (v0.9.0, BUG-313) 화면 파일을 늦게 받는 lazy·LazyBoundary — React의 lazy·Suspense 대신 쓴다. 쓰는 법은 같다.
//  React 18은 Suspense가 "다 받았으니 다시 그리기"를 가장 낮은 우선순위로 미루고, 다른 갱신이 이어지면 끝없이 뒤로 밀린다.
//  엔진이 평가치를 초당 여러 번 보내는 화면에서는 파일을 다 받고도 창이 끝내 열리지 않았다. 여기서는 보통 상태 갱신으로 그려 밀리지 않는다.
//  이미 받아 둔 파일(미리 받기)은 기다림 없이 바로 그린다.
import { createContext, useContext, useEffect, useState } from "react";

const Fallback = createContext(null);
export function LazyBoundary({ fallback = null, children }) { return <Fallback.Provider value={fallback}>{children}</Fallback.Provider>; }

/** load: () => Promise<{ default: 컴포넌트 }> */
export function lazy(load) {
  let View = null, pending = null;
  const get = () => (pending ||= load().then((m) => { View = m.default; }, (e) => { pending = null; throw e; }));
  return function LazyView(props) {
    const fallback = useContext(Fallback);
    const [, setReady] = useState(!!View);
    const [error, setError] = useState(null);
    useEffect(() => {
      if (View) { setReady(true); return undefined; }   // 그리는 사이에 다 받은 경우
      let off = false;
      get().then(() => { if (!off) setReady(true); }, (e) => { if (!off) setError(e || new Error("load failed")); });
      return () => { off = true; };
    }, []);
    if (error) throw error;   // 가까운 ErrorBoundary가 받는다(React.lazy와 같다)
    return View ? <View {...props} /> : fallback;
  };
}
