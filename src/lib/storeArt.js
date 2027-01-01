// (v0.9.3, 사용자 선택) 스토어와 앱 아이콘 그림. 2D 도형만 쓰고 색은 크림, 갈색, 금색뿐이다. build-store-assets.mjs가 PNG로 만들고, 소개 페이지(/about)도 같은 그림을 쓴다.
let id = 0;
// 100×100 칸에 그린 기물. 왼쪽 면 a가 밝고 오른쪽 면 b가 어둡다. h는 몸통을 늘리는 길이
const shapes={
 pawn:h=>`<circle cx="50" cy="35" r="15"/><path d="M36 51h28v5H36z"/><path d="M43 56h14L68 ${80+h}H32z"/>`,
 rook:h=>`<path d="M28 18h11v8h6v-8h10v8h6v-8h11v20l-7 7H35l-7-7z"/><path d="M38 45h24l5 ${35+h}H33z"/>`,
 bishop:h=>`<circle cx="50" cy="12" r="4"/><path d="M50 15C70 32 68 49 57 54H43C32 49 30 32 50 15z"/><path d="M37 54h26v5H37z"/><path d="M43 59h14l11 ${21+h}H32z"/>`,
 queen:h=>`<path d="M23 24 37 40 50 14 63 40 77 24 67 55H33z"/><circle cx="23" cy="22" r="4.5"/><circle cx="50" cy="12" r="4.5"/><circle cx="77" cy="22" r="4.5"/><path d="M36 55h28v5H36z"/><path d="M42 60h16l10 ${20+h}H32z"/>`,
 king:h=>`<path d="M47 4h6v6h6v6h-6v8h-6v-8h-6v-6h6z"/><path d="M50 22C62 22 74 26 74 36 74 45 68 50 65 55H35C32 50 26 45 26 36 26 26 38 22 50 22z"/><path d="M36 55h28v5H36z"/><path d="M42 60h16l10 ${20+h}H32z"/>`,
 knight:()=>`<path d="M33 80C33 65 47 60 49 47L34 53 25 44 44 25 45 13 55 22C75 26 80 50 68 80z"/>`};
export const piece=(t,x,y,k,a,b,h=0,base=true)=>{const s=shapes[t](h)+(base?`<path d="M28 ${80+h}h44v9H28z"/>`:'');const n='oc-art-'+id++;
 return `<g transform="translate(${x} ${y}) scale(${k})"><g fill="${a}">${s}</g><clipPath id="${n}"><rect x="50" y="-5" width="60" height="${120+h}"/></clipPath><g fill="${b}" clip-path="url(#${n})">${t==='knight'?`<path d="M55 22C75 26 80 50 68 80H50C64 62 66 40 55 22z"/><path d="M50 80h22v9H50z"/>`:s}</g>${t==='knight'?`<path d="M42 33l8 0-7 6z" fill="${b}"/>`:''}</g>`};
export const C={cr:'#F3E9D6',cr2:'#E6D5B4',tan:'#C9A877',br:'#7A4E2C',dk:'#2A1A0F',dk2:'#170D06',go:'#D9A441',go2:'#B47F28',rd:'#A6482B'};
/** 대표 이미지(1024×500): 체스판 칸을 포스터처럼 배치한 타일. 가운데 4×2칸은 로고 자리다. */
export function tiles(){let o='';const T=128,oy=-6;const rect=(c,r,f)=>`<rect x="${c*T}" y="${r*T+oy}" width="${T+.5}" height="${T+.5}" fill="${f}"/>`;
 const cell=(c,r,x)=>`<g class="oc-tile" style="--i:${c+r}">${x}</g>`;   // --i: 왼쪽 위부터 놓이는 순서(소개 페이지 모션)
 const P=(c,r,bg,t,a,b)=>cell(c,r,rect(c,r,bg)+piece(t,c*T+4,r*T+oy+4,1.2,a,b));const q=(c,r,bg,f,k)=>{const x=c*T,y=r*T+oy,a=[[x,y],[x+T,y],[x+T,y+T],[x,y+T]][k],b=[[x,y,x+T,y,x,y+T],[x+T,y,x+T,y+T,x,y],[x+T,y+T,x,y+T,x+T,y],[x,y+T,x,y,x+T,y+T]][k];return cell(c,r,rect(c,r,bg)+`<path d="M${b[0]} ${b[1]}L${b[2]} ${b[3]}A${T} ${T} 0 0 1 ${b[4]} ${b[5]}z" fill="${f}"/>`)};
 const chk=(c,r,a,b)=>cell(c,r,rect(c,r,a)+[0,1,2,3].flatMap(i=>[0,1,2,3].filter(j=>(i+j)%2).map(j=>`<rect x="${c*T+i*32}" y="${r*T+oy+j*32}" width="32" height="32" fill="${b}"/>`)).join(''));
 o+=q(0,0,C.cr2,C.br,0)+P(1,0,C.dk,'bishop',C.cr,C.tan)+P(2,0,C.cr,'pawn',C.br,C.dk)+q(3,0,C.br,C.go,1)+P(4,0,C.go,'queen',C.dk,C.dk2)+chk(5,0,C.cr,C.dk)+P(6,0,C.br,'rook',C.cr,C.cr2)+q(7,0,C.dk,C.cr2,2);
 o+=P(0,1,C.go,'rook',C.dk,C.dk2)+q(1,1,C.cr,C.tan,3)+q(6,1,C.cr2,C.go,0)+P(7,1,C.cr,'king',C.br,C.dk);
 o+=P(0,2,C.br,'king',C.cr,C.cr2)+chk(1,2,C.dk,C.go)+P(6,2,C.dk,'bishop',C.go,C.go2)+q(7,2,C.br,C.tan,1);
 o+=q(0,3,C.dk,C.cr2,1)+P(1,3,C.cr2,'queen',C.br,C.dk)+q(2,3,C.go,C.br,0)+P(3,3,C.dk,'pawn',C.go,C.go2)+q(4,3,C.cr,C.dk,3)+P(5,3,C.br,'rook',C.cr,C.cr2)+q(6,3,C.go,C.cr,2)+P(7,3,C.cr2,'pawn',C.br,C.dk);
 return o+`<rect x="256" y="122" width="512" height="256" fill="${C.cr}"/>`}
/** 앱 아이콘의 나이트. 좌표는 512×512 로고와 같고, 차지하는 자리는 KNIGHT_BOX다. mono면 테마 아이콘용 흰색 한 가지(면마다 농도만 다름). */
export const KNIGHT_BOX = { x: 126, y: 32, w: 259, h: 448 };
/** 앱 시작 화면에서 나이트 높이 / 288dp. 네이티브 시작 화면(PNG)과 이어지는 웹 로딩 화면(appBoot)이 같은 크기로 보이게 한 값을 쓴다. */
export const SPLASH_FRAC = 0.56;
const pl=(p,f)=>`<polygon points="${p}" fill="${f}" stroke="${f}" stroke-width=".8"/>`;
export const KNIGHT = pl('209,32 249,69 209,95','#5A3A24')+pl('209,95 249,69 317,133 254,197 207,199 178,238 153,238 126,206 197,103','#5A3A24')+pl('126,206 160,180 190,217 178,238 153,238','#2F1C10')+pl('254,197 317,133 343,276 254,366 180,366 153,326 196,258','#38210F')+pl('249,69 324,88 355,127 378,178 385,238 382,293 332,366 343,276 317,133','#170D06')+pl('343,276 332,366 254,366',C.go)+pl('199,125 231,125 194,152',C.go)+pl('166,372 256,372 256,392 166,392','#5A3A24')+pl('256,372 346,372 346,392 256,392','#170D06')+pl('172,398 256,398 256,480 134,480 142,424','#38210F')+pl('256,398 340,398 370,424 377,480 256,480','#170D06');
const TONE = { "#5A3A24": 0.78, "#38210F": 0.62, "#2F1C10": 0.5, "#170D06": 0.45, [C.go]: 1 };
export const KNIGHT_MONO = KNIGHT.replace(/ stroke.*?(?=\/>)/g, "").replace(/fill="(#\w+)"/g, (_, f) => `fill="#fff" fill-opacity="${TONE[f]}"`);
/** 앱의 로딩 화면(index.html #boot). 네이티브 시작 화면에서 색과 그림이 바뀌지 않고 이어지게 한다. scripts/build-app.mjs가 앱 빌드에만 넣고 웹은 그대로다. */
export function appBoot(html) {
  const b = KNIGHT_BOX, h = Math.round(288 * SPLASH_FRAC);
  const css = `#boot{background:${C.cr}!important;color:${C.dk}!important}#boot i{position:absolute;top:calc(50% + ${h / 2 + 32}px);border-color:rgba(42,26,15,.18)!important;border-top-color:${C.go2}!important}`;
  return html.replace("</style>", css + "</style>")   // #boot 규칙이 있는 첫 <style> 끝. vite가 뒤에 태그를 더 넣으므로 </head>와 붙어 있지 않다
    .replace('<img src="/OpenChessLogo.webp" alt="OpenChess">', `<svg role="img" aria-label="OpenChess" width="${Math.round(h * b.w / b.h)}" height="${h}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">${KNIGHT}</svg>`);
}
