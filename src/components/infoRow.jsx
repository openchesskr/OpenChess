// (v0.9.0) 상세 화면 2페이지(일일 퍼즐·유산·대국 정보)의 한 줄 — 왼쪽 이름, 오른쪽 값
export function InfoRow({ label, last = false, children }) {
  return (
    <div className="flex items-center justify-between" style={{ gap: 14, minHeight: 42, padding: "6px 0", borderBottom: last ? "none" : "1px solid rgba(122,102,72,.22)", boxSizing: "border-box" }}>
      <span style={{ flexShrink: 0, fontSize: 13, fontWeight: 700, color: "#7A6648" }}>{label}</span>
      <span style={{ minWidth: 0, textAlign: "right", fontSize: 14, fontWeight: 800, color: "#2A1B0E", overflowWrap: "anywhere" }}>{children}</span>
    </div>
  );
}
