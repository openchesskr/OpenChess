// (v0.6.0, 다국어) 체스 용어집 — 번역 파일의 용어가 일관되고 정확한지 scripts/check-i18n.mjs가 이 표로 검사한다(앱 번들에는 들어가지 않는다).
//  · ko: 한국어 원문에서 이 용어를 찾는 정규식. 원문이 이 용어를 담고 있으면, 각 언어 번역도 아래 표기 중 하나(accept)를 담아야 한다.
//  · 언어별 첫 번째 값이 표준 표기(primary). 새 문구를 번역할 때는 반드시 이 표기를 쓴다. 용어를 바꾸려면 이 파일을 고친다.
//  · accept에 영어 표기를 함께 둔 곳은 그 언어권에서도 영어 용어를 그대로 쓰는 것이 관례인 경우(블리츠·래피드 등)다.
//  · 번역은 AI가 초안을 쓴 것이다. 원어민 검수 전에는 note의 "검수 필요" 표시를 지우지 않는다.
export const GLOSSARY = [
  // ── 기물 ──
  { id: "king", ko: "(?<!랭)킹(?!덤|스)", en: ["King"], hi: ["राजा", "किंग"], ja: ["キング"], zh: ["王"], es: ["Rey"], uz: ["shoh"] },
  { id: "queen", ko: "퀸(?!스)", en: ["Queen"], hi: ["रानी", "वज़ीर", "वजीर", "क्वीन"], ja: ["クイーン"], zh: ["后"], es: ["Dama", "Reina"], uz: ["farzin"] },
  { id: "rook", ko: "룩(?!스)", en: ["Rook"], hi: ["हाथी", "रूक"], ja: ["ルーク"], zh: ["车"], es: ["Torre"], uz: ["rux"] },
  { id: "bishop", ko: "비숍", en: ["Bishop"], hi: ["ऊँट", "ऊंट", "बिशप"], ja: ["ビショップ"], zh: ["象"], es: ["Alfil"], uz: ["fil"] },
  { id: "knight", ko: "나이트(?!메어)", en: ["Knight"], hi: ["घोड़ा", "घोड़े", "नाइट"], ja: ["ナイト"], zh: ["马"], es: ["Caballo"], uz: ["ot"] },
  { id: "pawn", ko: "(?<![가-힣])폰(?!트|지아니)", en: ["Pawn"], hi: ["प्यादा", "प्यादे", "प्यादों", "पॉन"], ja: ["ポーン"], zh: ["兵"], es: ["Peón", "Peon", "Peones"], uz: ["piyoda"] },
  { id: "piece", ko: "기물", en: ["Piece", "material"], hi: ["मोहरा", "मोहरे", "मोहरों"], ja: ["駒"], zh: ["棋子", "子"], es: ["Pieza", "material"], uz: ["dona", "material"] },
  // ── 수 등급 ──
  { id: "brilliant", ko: "탁월한 수|탁월한 유산|^탁월$", en: ["Brilliant"], hi: ["शानदार"], ja: ["ブリリアント"], zh: ["精彩"], es: ["Brillante"], uz: ["ajoyib"] },
  { id: "only", ko: "유일한 수", en: ["Only move"], hi: ["एकमात्र चाल"], ja: ["唯一の手", "唯一手"], zh: ["唯一着法", "唯一走法", "唯一的着法"], es: ["Única jugada", "Jugada única", "única"], uz: ["yagona"] },
  { id: "best", ko: "최선의 수", en: ["Best"], hi: ["सर्वश्रेष्ठ चाल", "सर्वोत्तम चाल"], ja: ["最善手"], zh: ["最佳"], es: ["Mejor"], uz: ["eng yaxshi"] },
  { id: "excellent", ko: "우수한 수", en: ["Excellent"], hi: ["उत्कृष्ट"], ja: ["好手"], zh: ["优秀"], es: ["Excelente"], uz: ["aʼlo"] },
  { id: "good", ko: "^좋은 수$", en: ["Good"], hi: ["अच्छी चाल"], ja: ["良手"], zh: ["好着法", "好棋", "良好"], es: ["Buena"], uz: ["yaxshi"] },
  { id: "book", ko: "이론적인 수|이론 수", en: ["Book"], hi: ["थ्योरी", "बुक"], ja: ["定跡"], zh: ["开局库", "定式", "理论"], es: ["Teoría", "Libro", "teórica"], uz: ["nazariy", "nazariya"] },
  { id: "inaccuracy", ko: "부정확", en: ["Inaccura"], hi: ["अशुद्धि", "अशुद्ध"], ja: ["疑問手", "不正確"], zh: ["不精确", "不准确"], es: ["Imprecis"], uz: ["noaniq"] },
  { id: "mistake", ko: "^실수$", en: ["Mistake"], hi: ["गलती"], ja: ["悪手"], zh: ["失误", "错着", "错误"], es: ["Error"], uz: ["xato"] },
  { id: "miss", ko: "놓친 수", en: ["Miss"], hi: ["चूक"], ja: ["見逃し"], zh: ["漏着", "错失"], es: ["Oportunidad perdida", "perdida", "Fallo"], uz: ["boy berilgan"] },
  { id: "blunder", ko: "블런더", en: ["Blunder"], hi: ["भारी भूल", "ब्लंडर"], ja: ["大悪手", "ブランダー"], zh: ["大漏着", "严重失误", "漏着"], es: ["Error grave", "Errores graves", "Blunder", "Pifia"], uz: ["qoʻpol xato"] },
  // ── 규칙·결과 ──
  { id: "checkmate", ko: "체크메이트", en: ["Checkmate"], hi: ["शहमात"], ja: ["チェックメイト"], zh: ["将杀"], es: ["Jaque mate"], uz: ["mot"] },
  { id: "check", ko: "체크(?!메이트|박스|리스트|인|아웃)", en: ["Check"], hi: ["शह"], ja: ["チェック"], zh: ["将军"], es: ["Jaque"], uz: ["shoh", "kisht"] },
  { id: "stalemate", ko: "스테일메이트", en: ["Stalemate"], hi: ["स्टेलमेट", "गतिरोध"], ja: ["ステイルメイト", "ステールメイト"], zh: ["逼和"], es: ["Ahogado", "Rey ahogado"], uz: ["pat"] },
  { id: "draw", ko: "무승부", en: ["Draw"], hi: ["ड्रॉ"], ja: ["引き分け", "ドロー"], zh: ["和棋"], es: ["Tablas"], uz: ["durang"] },
  { id: "resign", ko: "기권", en: ["Resign"], hi: ["हार मान", "रिज़ाइन", "इस्तीफ"], ja: ["投了"], zh: ["认输"], es: ["Abandon", "Rendi", "Rendición"], uz: ["taslim"] },
  { id: "castling", ko: "캐슬링", en: ["Castling", "Castle"], hi: ["कैसलिंग", "किलेबंदी", "कैसल"], ja: ["キャスリング"], zh: ["王车易位"], es: ["Enroque"], uz: ["rokirovka"] },
  { id: "enpassant", ko: "앙파상", en: ["En passant"], hi: ["एन पासां", "एन पासैंट", "एन पासेंट"], ja: ["アンパッサン"], zh: ["吃过路兵"], es: ["Captura al paso", "al paso"], uz: ["en passant"] },
  { id: "promotion", ko: "프로모션", en: ["Promotion", "Promote", "Promoting", "Promotes"], hi: ["प्रमोशन", "पदोन्नति", "प्रमोट"], ja: ["プロモーション"], zh: ["升变"], es: ["Coronación", "Promoción", "Coronar", "Promocion", "Coron", "Corón"], uz: ["aylan"] },   // (v0.7.9) 레슨의 "승격"을 원문 발음 "프로모션"으로 바꾸며 동사형도 허용
  // ── 전술 ──
  { id: "fork", ko: "포크", en: ["Fork"], hi: ["फ़ोर्क", "फोर्क"], ja: ["フォーク"], zh: ["捉双", "双重攻击"], es: ["Horquilla"], uz: ["vilka"] },
  { id: "pin", ko: "(?<![가-힣])핀(?![가-힣]*[란트])", en: ["Pin"], hi: ["पिन"], ja: ["ピン"], zh: ["牵制"], es: ["Clavada"], uz: ["bogʻla"] },
  { id: "skewer", ko: "스큐어", en: ["Skewer"], hi: ["स्क्यूअर", "स्क्यूर"], ja: ["スキュアー", "スキューア"], zh: ["串击", "穿击"], es: ["Ensartada", "Enfilada"], uz: ["shampur"] },
  { id: "discovered", ko: "디스커버드", en: ["Discovered"], hi: ["डिस्कवर्ड"], ja: ["ディスカバード"], zh: ["闪击"], es: ["Descubiert"], uz: ["ochiq"] },
  { id: "sacrifice", ko: "희생", en: ["Sacrific"], hi: ["बलिदान", "कुर्बान", "क़ुर्बान"], ja: ["サクリファイス", "犠牲", "駒を捨て"], zh: ["弃子", "弃"], es: ["Sacrific"], uz: ["qurbon"] },
  { id: "gambit", ko: "갬빗", en: ["Gambit"], hi: ["गैम्बिट", "गैंबिट"], ja: ["ギャンビット"], zh: ["弃兵"], es: ["Gambito"], uz: ["gambit"] },
  { id: "tactics", ko: "전술", en: ["Tactic"], hi: ["टैक्टिक", "युक्ति"], ja: ["戦術"], zh: ["战术"], es: ["Táctic"], uz: ["taktik"] },
  { id: "strategy", ko: "전략", en: ["Strateg"], hi: ["रणनीति"], ja: ["戦略"], zh: ["战略", "策略"], es: ["Estrategia", "estratég"], uz: ["strategi"] },
  // ── 단계·개념 ──
  { id: "opening", ko: "오프닝", en: ["Opening"], hi: ["ओपनिंग"], ja: ["オープニング"], zh: ["开局"], es: ["Apertura"], uz: ["debyut"] },
  { id: "middlegame", ko: "미들게임", en: ["Middlegame"], hi: ["मिडिलगेम", "मिडलगेम"], ja: ["ミドルゲーム"], zh: ["中局"], es: ["Medio juego", "Mediojuego"], uz: ["mittelshpil"] },
  { id: "endgame", ko: "엔드게임", en: ["Endgame"], hi: ["एंडगेम"], ja: ["エンドゲーム"], zh: ["残局"], es: ["Final", "Finales"], uz: ["endshpil"] },
  { id: "position", ko: "(?<!오)포지션",   /* (v0.7.8) 오포지션(opposition)은 다른 용어 */ en: ["Position"], hi: ["पोज़ीशन", "पोजीशन", "स्थिति"], ja: ["ポジション"], zh: ["局面"], es: ["Posición", "Posicion"], uz: ["pozitsiya", "pozitsion"] },
  { id: "rating", ko: "레이팅", en: ["Rating"], hi: ["रेटिंग"], ja: ["レーティング"], zh: ["等级分"], es: ["Rating", "Elo", "Puntuación"], uz: ["reyting"] },
  { id: "accuracy", ko: "정확도|^정확성$", en: ["Accuracy"], hi: ["सटीकता"], ja: ["精度", "正確度"], zh: ["准确率", "准确度"], es: ["Precisión"], uz: ["aniql"] },
  { id: "engine", ko: "엔진", en: ["Engine"], hi: ["इंजन"], ja: ["エンジン"], zh: ["引擎"], es: ["Motor"], uz: ["dvigatel"] },
  { id: "review", ko: "리뷰", en: ["Review"], hi: ["रिव्यू", "समीक्षा"], ja: ["レビュー"], zh: ["复盘"], es: ["Revisión", "Revision", "revisad", "revisa"], uz: ["sharh"] },
  { id: "puzzle", ko: "퍼즐", en: ["Puzzle"], hi: ["पहेली", "पहेलियाँ", "पहेलियों", "पज़ल", "पजल"], ja: ["パズル"], zh: ["谜题", "棋题", "解谜", "解题"], es: ["Puzle", "Problema", "Puzzle", "Ejercicio"], uz: ["masala"] },
  { id: "rematch", ko: "재대국", en: ["Rematch"], hi: ["रीमैच", "दोबारा"], ja: ["再戦"], zh: ["再战", "再来一局"], es: ["Revancha"], uz: ["revansh"] },
  // ── 시간 제어(영어 표기를 그대로 쓰는 것이 관례) ──
  { id: "bullet", ko: "불릿", en: ["Bullet"], hi: ["बुलेट", "Bullet"], ja: ["ブレット", "Bullet"], zh: ["超快棋", "子弹", "Bullet"], es: ["Bullet", "Bala"], uz: ["bullet"] },
  { id: "blitz", ko: "블리츠", en: ["Blitz"], hi: ["ब्लिट्ज़", "ब्लिट्ज", "Blitz"], ja: ["ブリッツ", "Blitz"], zh: ["闪电战", "Blitz"], es: ["Blitz"], uz: ["blits"] },
  { id: "rapid", ko: "래피드", en: ["Rapid"], hi: ["रैपिड", "Rapid"], ja: ["ラピッド", "Rapid"], zh: ["快棋", "Rapid"], es: ["Rápid", "Rapid"], uz: ["rapid"] },
];
export const LANG_CODES = ["en", "hi", "ja", "zh", "es", "uz"];
// 용어집이 오탐하는 경우만 적는다: { "원문 키": ["용어 id", …] } — 반드시 이유를 주석으로 남길 것.
export const GLOSSARY_EXEMPT = {
  // (v0.7.8 /about 버전 기록 다듬기) 재화 이름 'OC 나이트 코인'·체크 표시(✓) 등 고유 이름·기호라 기물·체스 용어 표기를 요구하지 않는 문구
  "내 퍼즐이 일일 퍼즐로 뽑히면 알림과 함께 OC 나이트 코인을 줍니다. 접속하지 않은 동안 뽑혔다면 다음 접속 때 '받기' 팝업이 뜹니다.": ["knight"],
  "OC 나이트 코인 아이콘을 바꿨습니다.": ["knight"], "OC 나이트 코인과 리뷰 티켓 아이콘을 키웠습니다.": ["knight"], "티어가 오르면 여정 지도에서 OC 나이트 코인 보너스를 줍니다.": ["knight"], "일일 퀘스트 4개의 보상을 경험치에서 OC 나이트 코인으로 바꿨습니다.": ["knight"],
  // (v0.8.4) 연속 출석 7일째 보상 안내: 재화 이름 OC 나이트 코인
  "업적을 달성하면 OC 나이트 코인을 받습니다. 새로 달성한 업적이 있으면 도감 탭 업적 버튼에 빨간 점이 뜹니다.": ["knight"], "업적 단계마다 OC 나이트 코인.": ["knight"], "업적을 달성하면 OC 나이트 코인을 받고, 일일 퍼즐은 한 줄로, 친구는 같은 길 위에서 보입니다.": ["knight"], "업적 단계를 하나씩 달성할 때마다 OC 나이트 코인을 받습니다. 새 업적이 생기면 도감 탭 업적 버튼에 빨간 점이 뜹니다.": ["knight"],   // (v0.8.5) 업적 보상 문구: OC 나이트 코인은 고유 화폐 이름
  "하루 첫 접속 때 연속 출석 애니메이션이 나옵니다. 출석 계단을 7일 오르면 OC 나이트 코인 100개를 받습니다.": ["knight"], "매일 출석하면 OC 나이트 코인을 받고, 분석 탭 성장 분석과 플레이 탭 배치가 새로워졌습니다.": ["knight"], "7일 출석마다 OC 나이트 코인 100개.": ["knight"], "7일째 칸에 OC 나이트 코인": ["knight"], "하루 첫 접속 때 출석 애니메이션이 열리고 계단을 한 칸 오릅니다. 7일째마다 OC 나이트 코인 100개를 받습니다.": ["knight"],
  // (v0.7.0 /about) 아래 세 문구의 "나이트"는 게임 모드 '나이트 레이스'·재화 'OC 나이트 코인'의 고유 이름이라 기물 용어 표기를 요구하지 않는다.
  "일반 대국부터 좌표 인지, 나이트 레이스, 무한 체크메이트, 백랭크 러시아워까지 다섯 가지 모드를 육각형 메뉴에서 바로 시작해요.": ["knight"], "매일 갱신되는 일일 퀘스트와 레슨 로드맵, 내 약점을 보여주는 성장 분석. 완료하면 OC 나이트 코인을 받아요.": ["knight"], "OC 나이트 코인 {0}개, {1}/{2} 완료": ["knight"], 
  "{0} OC 나이트 코인": ["knight"], "OC 나이트 코인": ["knight"], "OC 나이트 코인 {0}, {1}/5 완료": ["knight"], "보유 중인 OC 나이트 코인": ["knight"], "매일 갱신되는 일일 퀘스트와, 갈래를 따라 순서대로 열리는 메인 퀘스트 '레슨'을 완료하고 OC 나이트 코인 획득": ["knight"], // 재화 이름(OC Knight Coin)의 "나이트"는 기물이 아니라 브랜드 이름 — 번역에서 기물 표기를 쓰지 않는다
};

// 소문자로 시작해도 되는 영어·스페인어 문구: 문장 중간에 끼워 쓰는 조각, 이름·숫자 뒤에 붙는 문구. 새 문구가 대문자로 시작하지 않으면 check-i18n이 막는다 — 정말 조각일 때만 여기에 등록.
export const CASE_EXEMPT = [
  // ① 문장 중간·뒤에 끼워 쓰는 조각(다른 문구의 {n} 자리에 들어가거나 이어 붙음)
  "또는", "실시간 대결을", "대국을", "대국", "대표 이론 수", "유력한 수", " 달성", "실시간 대결", "대결", "전부터", "까지", "점", "개", "상대보다 먼저", "더 적은 수", "더 빨리", "목표에 더 가까운 쪽", "시간을 덜 쓴 쪽", "도달 횟수와 시간", "왕관 표시 룩", "희생", "방금 움직인 내 기물", "상대 기물이 지배하는 칸", "퍼즐 레이팅이 낮은 쪽", "점점 더 가파르게", "조화평균(harmonic mean)", "조화평균", "분석하고,", "성장하는", "체스.", "30초 타임어택", "옌센 부등식(Jensen's inequality)", "생각하고,",
  // ② 첫머리의 {n}이 숫자 같은 값이라 그 뒤 단어가 소문자인 문구
  "내가 만든 {0:이/가} 오늘의 퍼즐로 선정", "\"{0}\" 알 수 없는 이름. 미니게임: {1}.", "게임당 블런더 {0}회 ({1}판)", "같이 아는 친구 {0}명", "OC 나이트 코인 {0}, {1}/5 완료", "끝난 {0}",
];
