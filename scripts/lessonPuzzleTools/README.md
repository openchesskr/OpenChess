# 레슨 퍼즐 은행 만들기

학습 탭 추가 학습 퍼즐(`src/data/lessonPuzzleBank.json`)을 만드는 도구. 앱 빌드에는 쓰이지 않고, 레슨을 더하거나 퍼즐을 바꿀 때만 손으로 돌린다. 결과가 기준에 맞는지는 `scripts/check-theme-puzzles.mjs`가 빌드 때마다 검사한다.

## 기준 (v0.9.0, 사용자 요청)

레슨까지 배운 것만으로 풀 수 있는 문제만 낸다.

- 전술 이름이 붙은 문제는 그 전술을 가르친 레슨부터 낸다(`collect.mjs`의 `TAUGHT`).
- 단계마다 난이도와 수의 길이에 위쪽 한계가 있다(`CAP`, `LEN`).
- 기물 움직임 레슨은 그 기물로 공짜 기물을 잡는 한 수 문제만 낸다(`generate.mjs`, 엔진으로 정답이 하나인지 확인).
- 캐슬링과 앙파상은 그 수 하나만 찾는 문제로 자른다.
- 체스판과 좌표(`b_board`)는 풀 수 있는 퍼즐이 없어 비워 둔다.
- 레슨에 나온 포지션, 메인 퍼즐에 쓴 포지션, 다른 레슨에 쓴 포지션은 뺀다.

## 순서

1. Lichess 공개 퍼즐 DB(CC0, database.lichess.org의 lichess_db_puzzle.csv.zst)를 받아 레이팅 1500 이하, 편차 90 이하, 인기 85 이상, 플레이 300회 이상만 남긴 CSV를 만든다.
2. 환경 변수: `PUZZLE_DB`(그 CSV), `PUZZLE_WORK`(중간 결과를 둘 빈 폴더, 끝에 / 없이).
3. `node scripts/lessonPuzzleTools/collect.mjs 0 4` ~ `3 4`를 나란히 실행.
4. `node scripts/lessonPuzzleTools/generate.mjs b_rook b_bishop b_queen b_knight b_pawn b_king r_check r_stalemate r_castle r_draws z_stalemate m_queen m_ladder e_rookmate`
5. `node scripts/lessonPuzzleTools/merge.mjs`
