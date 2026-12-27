# 체스판 화면 인식 모델

이미지 스캔(`src/lib/boardScan/`)은 기기 안에서 가중치 파일 둘로 칸을 읽는다.

| 파일 | 하는 일 | 출처 |
|---|---|---|
| `general.bin` | 여러 사이트와 책의 기물 | @scoriiu/fenshot 0.1.6의 `chess-tiles-v2.onnx`(MIT)를 16비트 실수로 바꾼 것 |
| `openchess.bin` | OpenChess 스킨 | 이 폴더의 도구로 직접 학습 |

`general.bin`이 자신 없을 때만 `openchess.bin`으로 다시 읽는다. `openchess.bin`은 모르는 기물과 어긋난 자리에는 낮은 확신을 내도록 학습해야 한다. 그러지 않으면 다른 사이트의 캡처까지 틀리게 읽는다.

## 스킨을 추가했을 때

1. 그림 만들기(묶음 0~2는 학습용, 3은 검증용)

   ```bash
   for p in 0 1 2 3; do node scripts/board-scan/render.mjs /tmp/oc $p 90 & done; wait
   ```

2. 학습(CPU 4개에서 약 6분). `pip install tensorflow-cpu pillow`가 필요하다. "모르는 기물 폴더"에는 배포해도 되는 라이선스의 다른 기물 그림(투명 PNG)을, 글꼴에는 체스 기호가 있는 .ttf(DejaVu Sans, Noto Sans Symbols 2)를 준다.

   ```bash
   python scripts/board-scan/train.py /tmp/oc <모르는 기물 폴더> src/lib/boardScan/openchess.bin <글꼴.ttf> <글꼴.ttf>
   ```

3. `node scripts/board-scan/fixtures.mjs`로 검사용 그림을 다시 만들고 `node scripts/check-board-scan.mjs`로 확인한다. 검사는 스킨마다 그림이 있는지도 본다.
