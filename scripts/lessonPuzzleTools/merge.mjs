// (v0.9.0) 모은 후보를 합쳐 src/data/lessonPuzzleBank.json을 만든다. README.md 참고.
import {readFileSync as R,writeFileSync as W,readdirSync} from "node:fs"; import {Chess} from "chess.js";
const RO=new URL("../../",import.meta.url).href,WORK=process.env.PUZZLE_WORK+"/",files=readdirSync(WORK); const {allLessons}=await import(RO+"src/lib/lessons/curriculum.js"); const {lessonPositionKeys,positionKey,puzzleHitsLesson}=await import(RO+"src/lib/lessonPuzzles.js");
const c={};for(const f of [...files.filter(x=>/^bk\d/.test(x)),...files.filter(x=>/^bkx/.test(x))])Object.assign(c,JSON.parse(R(WORK+f)));
const g={};for(const f of files.filter(x=>/^gen_/.test(x)))for(const [k,v] of Object.entries(JSON.parse(R(WORK+f))))g[k]=[...(g[k]||[]),...v].slice(0,8);
g.r_castle=(g.r_castle||[]).slice(0,4);
// 캐슬링: 실전 문제는 첫 수(캐슬링)만
const cas=[];for(const l of R(process.env.PUZZLE_DB,"utf8").split("\n")){const f=l.split(",");if(!/castling/.test(f[7]||""))continue;const u=x=>({from:x.slice(0,2),to:x.slice(2,4),promotion:x[4]});const k=new Chess(f[1]);const m=f[2].split(" ");const p=k.move(u(m[0]));const fen=k.fen();const a=k.move(u(m[1]));if(a.san.startsWith("O-O"))cas.push({r:+f[3],id:f[0],row:[fen,a.san,"r",null,[f[1],p.san]]})}
c.r_castle=[cas.sort((a,b)=>a.r-b.r)]; 
const N=8,bank={},ids=new Set(),seen=new Set(),stat=[];
const used=new Set();for(const l of allLessons())for(const k of lessonPositionKeys(l))used.add(k);
for(const l of allLessons()){if(l.id==="b_board")continue;const keys=lessonPositionKeys(l),out=[];const lists=[...(c[l.id]||[]).map(a=>[...a].sort((x,y)=>x.r-y.r)),(g[l.id]||[]).map(row=>({r:300,id:null,row}))].filter(a=>a.length);
 // 갈래마다 난이도가 고르게 퍼지도록 띄엄띄엄 뽑는다
 const q=lists.map(a=>{const s=Math.max(1,a.length/ (N/lists.length+1));const o=[];for(let i=0;i<a.length;i+=s)o.push(a[Math.floor(i)]);for(const x of a)if(!o.includes(x))o.push(x);return o});
 while(out.length<N&&q.some(a=>a.length))for(const a of q){let x;while((x=a.shift())){let row=[...x.row];if(l.id==="r_enpassant")row[1]=row[1].split(" ")[0];const pk=positionKey(row[0]);if((x.id&&ids.has(x.id))||seen.has(pk)||used.has(pk)||puzzleHitsLesson({fen:row[0],sol:row[1].split(" ")},keys))continue;if(x.id)ids.add(x.id);seen.add(pk);out.push({r:x.r,row});break}if(out.length>=N)break}
 out.sort((a,b)=>a.r-b.r);bank[l.id]=out.map(x=>x.row[2]==="r"?[...x.row,x.r]:x.row);stat.push([l.id,out.length,out.at(-1)?.r])}
const json="{\n"+Object.entries(bank).map(([k,v])=>JSON.stringify(k)+":"+JSON.stringify(v)).join(",\n")+"\n}\n";W(new URL(RO+"src/data/lessonPuzzleBank.json"),json);
console.log(stat.filter(s=>s[1]<8).map(s=>s.join(":")).join(" "),"총",Object.values(bank).flat().length,Math.round(json.length/1024)+"KB");
const mx={};stat.forEach(s=>{const l=allLessons().find(x=>x.id===s[0]);mx[l.stage]=Math.max(mx[l.stage]||0,s[2])});console.log(mx);
