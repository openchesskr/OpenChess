// (v0.9.4) 마스터 카드에 실을 대국을 사람이 고른 것. 나머지는 build-share-masters.mjs가 자료에서 고른다.
//  db: 마스터 대국 DB(data/master-games.json)에서 [상대 성, 날짜 앞부분, 수(쪽) 수]로 찾는다. san: DB에 없는 명국은 기보를 적는다(빌드할 때 규칙대로 두어지는지, 정말 이겼는지 확인한다).
export const PICKED = {
  "adolf-anderssen": { db: ["Kieseritzky", "1851", 45] },   // 불멸의 대국
  "magnus-carlsen": { db: ["Karjakin", "2016.11.30", 99] },   // 세계 챔피언전 마지막 수 Qh6+
  "viswanathan-anand": { db: ["Aronian", "2013.01.15", 46] },
  "nigel-short": { db: ["Timman", "1991", 67] },   // 왕이 걸어 올라간 대국
  "anatoly-karpov": { db: ["Topalov", "1994", 77] },
  "vladimir-kramnik": { db: ["Kasparov", "2000.10.24", 49] },
  "vassily-ivanchuk": { db: ["Shirov", "1996", 69] },
  "wei-yi": { db: ["Bruzon", "2015.07.03", 71] },
  "judit-polgar": { db: ["Berkes", "2003.04.18", 47] },
  "fabiano-caruana": { db: ["Topalov", "2014.09.02", 61] },
  "dommaraju-gukesh": { db: ["Ding", "2024.11.27", 74] },
  "ian-nepomniachtchi": { db: ["Ding", "2023.04.18", 74] },
  "hou-yifan": { db: ["Caruana", "2017.08.24", 92] },
  "paul-morphy": { opp: "Duke Karl", year: 1858, color: "w", san: "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#" },   // 오페라 대국
  "robert-james-fischer": { opp: "Donald Byrne", year: 1956, color: "b", san: "Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6 Qb4 Ra4 Qxb6 Nxd1 h3 Rxa2 Kh2 Nxf2 Re1 Rxe1 Qd8+ Bf8 Nxe1 Bd5 Nf3 Ne4 Qb8 b5 h4 h5 Ne5 Kg7 Kg1 Bc5+ Kf1 Ng3+ Ke1 Bb4+ Kd1 Bb3+ Kc1 Ne2+ Kb1 Nc3+ Kc1 Rc2#" },   // 세기의 대국
  "louis-de-labourdonnais": { opp: "McDonnell", year: 1834, color: "b", resigned: true, san: "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nxc6 bxc6 Bc4 Nf6 Bg5 Be7 Qe2 d5 Bxf6 Bxf6 Bb3 O-O O-O a5 exd5 cxd5 Rd1 d4 c4 Qb6 Bc2 Bb7 Nd2 Rae8 Ne4 Bd8 c5 Qc6 f3 Be7 Rac1 f5 Qc4+ Kh8 Ba4 Qh6 Bxe8 fxe4 c6 exf3 Rc2 Qe3+ Kh1 Bc8 Bd7 f2 Rf1 d3 Rc3 Bxd7 cxd7 e4 Qc8 Bd8 Qc4 Qe1 Rc1 d2 Qc5 Rg8 Rd1 e3 Qc3 Qxd1 Rxd1 e2" },   // 폰 셋이 나란히 두 번째 줄까지 간 대국(상대 기권)
  "carlos-torre-repetto": { opp: "Lasker", year: 1925, color: "w", resigned: true, san: "d4 Nf6 Nf3 e6 Bg5 c5 e3 cxd4 exd4 Be7 Nbd2 d6 c3 Nbd7 Bd3 b6 Nc4 Bb7 Qe2 Qc7 O-O O-O Rfe1 Rfe8 Rad1 Nf8 Bc1 Nd5 Ng5 b5 Na3 b4 cxb4 Nxb4 Qh5 Bxg5 Bxg5 Nxd3 Rxd3 Qa5 b4 Qf5 Rg3 h6 Nc4 Qd5 Ne3 Qb5 Bf6" },   // 풍차 대국: 퀸을 내주고 풍차가 시작되는 수까지
  "hans-jack-berliner": { opp: "Estrin", year: 1965, color: "b", resigned: true, san: "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 b5 Bf1 Nd4 c3 Nxd5 Ne4 Qh4 Ng3 Bg4 f3 e4 cxd4 Bd6 Bxb5+ Kd8 O-O exf3 Rxf3 Rb8 Be2 Bxf3 Bxf3 Qxd4+ Kh1 Bxg3 hxg3 Rb6 d3 Ne3 Bxe3 Qxe3 Bg4 h5 Bh3 g5 Nd2 g4 Nc4 Qxg3" },   // 우편 세계 선수권 대국(1965년 시작)의 승부처까지
  "richard-reti": { opp: "Tartakower", year: 1910, color: "w", san: "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#" },
};
// 세계 챔피언. n: 몇 대(통일된 타이틀), fide: 타이틀이 나뉘었던 때의 FIDE 챔피언, women: 여자 세계 챔피언. 연도와 대수는 src/data/worldChampions.js에서 확인한다.
export const TITLES = {
  "wilhelm-steinitz": 1, "emanuel-lasker": 2, "jose-raul-capablanca": 3, "alexander-alekhine": 4, "max-euwe": 5, "mikhail-botvinnik": 6, "vasily-smyslov": 7, "mikhail-tal": 8, "tigran-petrosian": 9, "boris-spassky": 10,
  "robert-james-fischer": 11, "anatoly-karpov": 12, "garry-kasparov": 13, "vladimir-kramnik": 14, "viswanathan-anand": 15, "magnus-carlsen": 16, "ding-liren": 17, "dommaraju-gukesh": 18, "javokhir-sindarov": 19,
  "alexander-khalifman": "fide", "ruslan-ponomariov": "fide", "rustam-kasimdzhanov": "fide", "veselin-topalov": "fide",
  "nona-gaprindashvili": "women", "maia-chiburdanidze": "women", "xie-jun": "women", "zsuzsa-polgar": "women", "zhu-chen": "women", "antoaneta-stefanova": "women", "xu-yuhua": "women", "alexandra-kosteniuk": "women", "hou-yifan": "women", "anna-ushenina": "women", "mariya-muzychuk": "women",
};
