// (v0.9.0, 사용자 요청) 메인 퍼즐 경로의 짜임 — 테마(장) 24개 × 단계 8개 × 문제 12개. 만드는 쪽(scripts/build-puzzle-path.mjs)·검사·화면이 같은 값을 쓴다.
export const PATH_LEVELS = 8, PATH_PER = 12;
export const PATH_CHAPTERS = ["m1", "hangingPiece", "fork", "pin", "skewer", "m2", "backRankMate", "discoveredAttack", "capturingDefender", "deflection", "attraction", "doubleCheck",
  "sac", "trappedPiece", "m3", "intermezzo", "smotheredMate", "advancedPawn", "xRayAttack", "clearance", "quietMove", "pawnEndgame", "rookEndgame", "m4"];
