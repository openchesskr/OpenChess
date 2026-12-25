// (v0.9.0) 기물 움직임·캐슬링·기본 메이트 레슨의 연습 포지션 만들기 — node generate.mjs <레슨 id…>. README.md 참고.
import {Chess} from "chess.js"; import {createNodeEngine} from "../lib/nodeEngine.mjs"; import {writeFileSync as W} from "node:fs";
const e=createNodeEngine({bin:new URL("../../node_modules/stockfish18/bin/stockfish-18-lite-single.js",import.meta.url).pathname});
const only=process.argv.slice(2); let seed=1;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff};
const ri=n=>Math.floor(rnd()*n),pick=a=>a[ri(a.length)];
const SQ=[];for(const f of "abcdefgh")for(let r=1;r<9;r++)SQ.push(f+r);
const near=(a,b)=>Math.max(Math.abs(a.charCodeAt(0)-b.charCodeAt(0)),Math.abs(a[1]-b[1]));
function make(list,cas="-"){const u=new Set(),c=new Chess("8/8/8/8/8/8/8/8 w - - 0 1",{skipValidation:true});
 for(const [p,fix] of list){let s,t=0;do{s=fix?(Array.isArray(fix)?pick(fix):fix):pick(SQ);if(++t>50)return null}while(u.has(s)||(p.toLowerCase()==="p"&&/[18]/.test(s[1])));u.add(s);c.put({type:p.toLowerCase(),color:p===p.toLowerCase()?"b":"w"},s)}
 const fen=c.fen().split(" ")[0]+" w "+cas+" - 0 1";let g;try{g=new Chess(fen)}catch{return null}
 const wk=g.findPiece({type:"k",color:"w"})[0],bk=g.findPiece({type:"k",color:"b"})[0];if(near(wk,bk)<2||g.isAttacked(bk,"w"))return null;return g}
const v=x=>x.mate!=null?(x.mate>0?20000-x.mate:-20000-x.mate):x.cp;
async function uniq(g,want,gap=200,depth=12){const r=await e.evaluateMulti(g.fen(),depth,2,150);if(!r.length||r[0].uci!==want)return false;return r.length<2||v(r[0])-v(r[1])>=gap&&!(v(r[1])>15000)}
const flip=fen=>{const p=fen.split(" ");return p[0].split("/").reverse().join("/").replace(/[a-z]/gi,c=>c===c.toLowerCase()?c.toUpperCase():c.toLowerCase())+" "+(p[1]==="w"?"b":"w")+" "+(p[2]==="-"?"-":p[2].replace(/[a-z]/gi,c=>c===c.toLowerCase()?c.toUpperCase():c.toLowerCase()).split("").sort().join(""))+" - 0 1"};
const nd=["n","b","p","p","r","n"];
const TH={
 cap:(me,n,def)=>async()=>{const g=make([["K"],["k"],...me.map(x=>[x]),...Array.from({length:n},()=>[pick(nd)])]);if(!g||g.inCheck())return;const m=g.moves({verbose:true}).filter(x=>x.captured);const T=me[0].toLowerCase();
   if(m.some(x=>x.piece!==T)||m.length!==(def?2:1))return;const free=m.filter(x=>!g.attackers(x.to,"b").length);if(free.length!==1||(def&&m.length-free.length!==1))return;if(T!=="p"&&free[0].captured==="p"&&n<3)return;
   if(T==="p"&&!g.board().flat().some(x=>x&&x.color==="w"&&x.type==="p"&&(g.get(x.square[0]+(+x.square[1]+1))||{}).color==="b"))return;
   const w=free[0].from+free[0].to;if(free[0].promotion||!await uniq(g,w))return;return[g.fen(),free[0].san]},
 pawn:async()=>{const f=ri(8),r=2+ri(4),s="abcdefgh"[f]+r,up="abcdefgh"[f]+(r+1),d=[f-1,f+1].filter(x=>x>=0&&x<8);const g=make([["P",s],["P"],["K"],["k"],[pick("nbrp"),up],[pick("nbr"),"abcdefgh"[pick(d)]+(r+1)],[pick("nbp")]]);if(!g||g.inCheck())return;const m=g.moves({verbose:true}).filter(x=>x.captured);if(m.length!==1||m[0].piece!=="p"||m[0].promotion||g.attackers(m[0].to,"b").length)return;if(!await uniq(g,m[0].from+m[0].to))return;return[g.fen(),m[0].san]},
 king:async()=>{const k=pick(SQ);const ad=SQ.filter(s=>near(s,k)===1);const g=make([["K",k],["k"],[pick("nbp"),ad],[pick("nbr"),ad],[pick("pnb")],["P"]]);if(!g||g.inCheck())return;const m=g.moves({verbose:true}).filter(x=>x.captured);if(m.length!==1||m[0].piece!=="k")return;if(!ad.some(s=>s!==m[0].to&&(g.get(s)||{}).color==="b"&&g.isAttacked(s,"b")))return;if(!await uniq(g,m[0].from+m[0].to,150))return;return[g.fen(),m[0].san]},
 check:async()=>{const g=make([["K"],["k"],[pick("RBNQ")],["P"],["P"],[pick("rbnq")],[pick("bnr")],["p"],["p"]]);if(!g||!g.inCheck())return;const all=g.moves({verbose:true}),m=all.filter(x=>x.captured);if(m.length!==1||all.length<4||m[0].promotion)return;const k=g.findPiece({type:"k",color:"w"})[0];if(!g.attackers(k,"b").includes(m[0].to))return;if(!await uniq(g,m[0].from+m[0].to))return;return[g.fen(),m[0].san]},
 castle:async()=>{const L=rnd()<.5;const f=L?"d":"f";const t=L?["b2"]:["g2","h2"];const g=make([["K","e1"],["R",L?"a1":"h1"],["k",[f+"8",f+"7",f+"6",f+"5"]],["r",t],["P",["a3","a4","b3","c4","g4","h4","f4"]],["P",["e4","e3","g3","c3"]],["p",["a7","b7","c6","g6","h7"]],["p",["e6","g7","h6","a6"]]],L?"Q":"K");if(!g||g.inCheck())return;const w=L?"e1c1":"e1g1";const san=L?"O-O-O+":"O-O+";if(!g.moves().includes(san))return;if(!await uniq(g,w,150))return;
   const c=new Chess(g.fen());c.move(san);const r=await e.evaluateMulti(c.fen(),12,1,150);if(!r.length)return;const a=c.move({from:r[0].uci.slice(0,2),to:r[0].uci.slice(2,4)});const q=await e.evaluateMulti(c.fen(),12,2,150);const b=c.move({from:q[0].uci.slice(0,2),to:q[0].uci.slice(2,4),promotion:q[0].uci[4]});if(!b.captured||b.piece!=="k"||q.length>1&&v(q[0])-v(q[1])<150)return;return[g.fen(),[san,a.san,b.san].join(" ")]},
 draw:async()=>{const g=make([["K"],["k"],...(rnd()<.6?[[pick("BN")]]:[]),["p",SQ.filter(s=>+s[1]<=4)],...(rnd()<.35?[[pick("nb")]]:[])]);if(!g||g.inCheck())return;const m=g.moves({verbose:true}).filter(x=>x.captured==="p");if(m.length!==1)return;const c=new Chess(g.fen());c.move(m[0]);if(!c.isInsufficientMaterial())return;const r=await e.evaluateMulti(g.fen(),16,2,200);if(r.length<2||r[0].uci!==m[0].from+m[0].to||v(r[1])>-350)return;return[g.fen(),m[0].san]},
 stale1:async()=>{const g=make([["K"],["k",SQ.filter(s=>/[ah18]/.test(s))],["Q"],...(rnd()<.5?[["P"]]:[]),...(rnd()<.3?[["p"]]:[])]);if(!g||g.inCheck())return;let mt=null,st=0;for(const m of g.moves()){const c=new Chess(g.fen());c.move(m);if(c.isCheckmate())mt=mt||m;else if(c.isStalemate())st++}if(!mt||st<1)return;return[g.fen(),mt]},
 mate:(me,n,extra=[])=>async()=>{const g=make([["K"],["k"],...me.map(x=>[x]),...extra]);if(!g||g.inCheck())return;const bk=g.findPiece({type:"k",color:"b"})[0];if(!/[ah18]/.test(bk))return;const m1=c=>c.moves().find(m=>m.includes("#"));const one=m1(g);if(n===1)return one?[g.fen(),one]:undefined;if(one)return;
   const ok=[];for(const m of g.moves()){const c=new Chess(g.fen());c.move(m);const rs=c.moves();if(!rs.length)continue;let a=null,all=true;for(const r of rs){const d=new Chess(c.fen());d.move(r);const x=m1(d);if(!x){all=false;break}a=a||[r,x]}if(all)ok.push([m,...a]);if(ok.length>1)return}if(ok.length!==1)return;return[g.fen(),ok[0].join(" ")]}
};
const JOB={b_rook:[[TH.cap(["R"],3)]],b_bishop:[[TH.cap(["B"],3)]],b_queen:[[TH.cap(["Q"],3,true)]],b_knight:[[TH.cap(["N"],3)]],b_pawn:[[TH.pawn]],b_king:[[TH.king]],r_check:[[TH.check]],r_castle:[[TH.castle]],r_draws:[[TH.draw]],r_stalemate:[[TH.stale1]],z_stalemate:[[TH.stale1]],m_queen:[[TH.mate(["Q"],2),5]],m_ladder:[[TH.mate(["R","R"],2),4],[TH.mate(["Q","R"],1),2]],e_rookmate:[[TH.mate(["R"],2),4]]};
const out={};const seen=new Set();
for(const k of only){out[k]=[];seed=k.split("").reduce((a,c)=>a*31+c.charCodeAt(0)&0x7fffffff,7+(+process.env.SD||0));
 for(const [f,want=8] of JOB[k]){let n=0;const t0=Date.now();while(n<want&&Date.now()-t0<18000){const r=await f();if(!r)continue;const key=r[0].split(" ")[0];if(seen.has(key))continue;
   // 비슷한 모양 반복 방지: 같은 정답 칸은 한 번만
   const tag=k+(k==="r_castle"?key.split("/").at(-2)+key.split("/")[0]:"")+r[1].split(" ")[0].replace(/[+#x]/g,"");if(seen.has(tag))continue;seen.add(tag);seen.add(key);n++;
   let [fen,sans]=r;if(n%2===0){fen=flip(fen);sans=sans.replace(/([a-h])([1-8])/g,(_,a,b)=>a+(9-b)).replace(/([RNQB])([1-8])(?=x?[a-h])/g,(_,a,b)=>a+(9-b));}
   const c=new Chess(fen);sans.split(" ").forEach(s=>c.move(s));out[k].push([fen,sans,"b"])}}
 console.log(k,out[k].length,out[k].slice(0,3).map(x=>x[0].split(" ").slice(0,2).join(" ")+" "+x[1]).join(" | "))}
W(process.env.PUZZLE_WORK+"/gen_"+only[0]+(process.env.SD||"")+".json",JSON.stringify(out));process.exit(0);
