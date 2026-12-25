// (v0.6.0, App.jsx 분할 · v0.7.3 quest.jsx → learn.jsx) 'learn'(학습 탭) 화면.
// (v0.7.6, 사용자 요청) 학습 탭 재구성 — 도감 첫 화면에 있던 레슨을 이 탭으로 옮기고, 이 탭을 차지하던 성장 분석·최근 대국은 분석 탭으로 옮겼다(growthHome.jsx).
//  대신 성장 분석의 약점 진단과 이어지는 "맞춤 학습"(실수 복습·추가 학습, practice.jsx)을 새로 둔다.
//  · 데스크톱: 왼쪽 레슨 경로 · 오른쪽 실수 복습·추가 학습(각각 안쪽 스크롤)
//  · 모바일: 옆으로 넘기는 2페이지 — 레슨 경로 / 실수 복습·추가 학습(SwipePager)
// (v0.7.8, 사용자 요청) 레슨 경로에 친구들의 진척도(프로필 사진) — 친구 공개 프로필의 lessonsDone(완료한 레슨 id 목록, App.jsx publishProfile)으로 각자 지금 할 레슨을 계산한다.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FadeIn, useNarrow } from "./common.jsx";
import { LessonPath } from "./lessons.jsx";
import { PracticePanel } from "./practice.jsx";
import { useRecentSources } from "./growthHome.jsx";
import { SwipePager } from "../components/swipePager.jsx";
import { takeLearnPlace, saveLearnPlace, holdScroll } from "../lib/learnPlace.js";
import { SB_ON, sbSelect } from "../lib/supabaseClient.js";
import { allLessons } from "../lib/lessons/curriculum.js";

/** 친구들의 레슨 진척 — [{ id, username, photo, nextId }]. 공개 프로필에서 필요한 칸만 받는다(사진·완료 목록). */
export function friendNextLesson(doneIds) {
  const done = new Set(Array.isArray(doneIds) ? doneIds : []);
  const nx = allLessons().find((l) => !done.has(l.id));
  return nx ? nx.id : null;
}
function useFriendLessons(friendUids) {
  const ids = useMemo(() => [...new Set((friendUids || []).filter((x) => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 60), [friendUids]);
  const [rows, setRows] = useState([]);
  useEffect(() => {
    if (!SB_ON || !ids.length) { setRows([]); return undefined; }
    let off = false;
    sbSelect("profiles?select=id,username,photo:pub->>photo,lessonsDone:pub->lessonsDone&id=in.(" + ids.join(",") + ")")
      .then((r) => { if (off || !Array.isArray(r)) return; setRows(r.filter((x) => x && x.id && Array.isArray(x.lessonsDone))   /* 완료 0개(막 시작한 친구)도 첫 레슨에 표시 */.map((x) => ({ id: x.id, username: x.username || "", photo: typeof x.photo === "string" ? x.photo : "", nextId: friendNextLesson(x.lessonsDone.filter((v) => typeof v === "string")) }))); })
      .catch(() => { if (!off) setRows([]); });
    return () => { off = true; };
  }, [ids.join(",")]);   // eslint-disable-line react-hooks/exhaustive-deps
  return rows;
}

export const LEARN_EXTRA_H = 72;   // (v0.8.9) 레슨 영역·추가 학습 블록을 아래로 함께 늘리는 길이(px)
export function LearnTab({ user, uid, friendUids, chesscom, ccName, lessonState, onLessonComplete, lessonCoins, onOpenReview, onGoAnalysis, unlockAll, onOpenStudyPuzzle, solvedIds }) {
  const mobile = useNarrow(720);
  const src = useRecentSources({ user, uid, chesscom, ccName });
  const friends = useFriendLessons(friendUids);
  // (v0.9.0, 사용자 요청) 추가 학습 "풀기" → 퍼즐 탭. 떠나는 자리를 남기고, 퍼즐을 닫아 돌아오면 그 자리로 한 번 되돌린다.
  const [place] = useState(takeLearnPlace);
  const dashRef = useRef(null), pager = useRef(null), pageIdx = useRef(place ? place.page || 0 : 0);
  const openStudy = (pz, lesson) => {
    const path = document.querySelector("[data-lesson-scroll]");
    saveLearnPlace({ win: window.scrollY, dash: dashRef.current ? dashRef.current.scrollTop : 0, page: pageIdx.current, path: path ? path.scrollTop : null, lesson: lesson || null });
    onOpenStudyPuzzle(pz);
  };
  useLayoutEffect(() => {
    if (!place) return undefined;
    if (place.page && pager.current) pager.current.go(place.page, false);
    const a = holdScroll(() => window.scrollY, (y) => window.scrollTo(0, y), place.win), b = dashRef.current ? holdScroll(() => dashRef.current.scrollTop, (y) => { dashRef.current.scrollTop = y; }, place.dash) : null;
    return () => { a(); if (b) b(); };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const lessonsNode = (h) => <LessonPath lessonState={lessonState} onComplete={onLessonComplete} coins={lessonCoins} height={h} friends={friends} unlockAll={unlockAll} onOpenStudyPuzzle={openStudy} solvedIds={solvedIds} place={place} />;
  const practiceNode = <PracticePanel studyExtra={mobile ? 0 : LEARN_EXTRA_H} recent={src.recent} onOpenStudyPuzzle={openStudy} solvedIds={solvedIds} onReview={onOpenReview} onGoAnalysis={onGoAnalysis} loggedIn={!!uid} uid={uid} />;
  if (mobile) {
    return <SwipePager apiRef={pager} onIndexChange={(i) => { pageIdx.current = i; }} pages={[{ key: "lessons", node: lessonsNode("calc(100dvh - 168px)") }, { key: "practice", node: practiceNode }]} />;
  }
  // (v0.7.8, 사용자 요청) 레슨 블록 영역을 세로로 더 길게 — 화면 아래 탭바 바로 위까지
  // (v0.8.9, 사용자 요청) 아래로 LEARN_EXTRA_H만큼 더 늘리고, 오른쪽 추가 학습 블록도 같은 만큼 늘린다(두 칸의 아래 끝이 함께 내려간다).
  const H = "calc(100dvh - " + (176 - LEARN_EXTRA_H) + "px)";
  return (
    <FadeIn index={0} layout={false}>
      <div className="learn-dash" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.05fr) minmax(0, 1fr)", gap: 20, height: H, minHeight: 640 + LEARN_EXTRA_H }}>
        <div style={{ minHeight: 0, minWidth: 0 }}>{lessonsNode("100%")}</div>
        <div ref={dashRef} className="learn-dash-scroll" style={{ minHeight: 0, minWidth: 0, overflowY: "auto", paddingRight: 4 }}>{practiceNode}</div>
      </div>
    </FadeIn>
  );
}
