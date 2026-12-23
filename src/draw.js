/* Rysunki w milimetrach. Ten sam opis kształtów trafia na ekran (SVG) i do PDF. */
const Draw=(()=>{
const U=44.45,CW=600,SW=536,PW=482;
const FONT={R:["Inter",400],B:["Inter",600],C:["Inter Display",700]};
const SCREEN={case:"#1c1d20",edge:"~alu",inn:"~inn",shell:"~shell",hi:"#5a5e66",panel:"~panel",ear:"~ear",line:"#666b74",ink:"#f2f2f4",dim:"#b4b7bd",met:"#d3d6da",scr:"~scr",dark:"#08090a"};
/* przejścia tonalne na ekranie; w PDF są płaskie kolory z PRINT */
const TONE={alu:["#c3c7cd","#878c95","#b4b8bf"],inn:["#17181b","#26282c"],shell:["#4a4d54","#2c2e33"],panel:["#26282d","#17191c"],ear:["#50545c","#383b41"],scr:["#3f7fbf","#1c3f66"]};
let gid=0;
const PRINT={case:"#ffffff",edge:"#111111",inn:"#ffffff",shell:"#d5d5d5",hi:"#8a8a8a",panel:"#f3f3f3",ear:"#c4c4c4",line:"#8a8a8a",ink:"#111111",dim:"#444444",met:"#ffffff",scr:"#c9d6e2",dark:"#9a9a9a"};
const cv=document.createElement("canvas").getContext("2d");
function width(s,size,f){cv.font=`${FONT[f][1]} 100px "${FONT[f][0]}",sans-serif`;return cv.measureText(s).width*size/100}
function cut(s,size,f,max){s=String(s??"");if(!max||width(s,size,f)<=max)return s;while(s.length>1&&width(s+"…",size,f)>max)s=s.slice(0,-1);return s.trimEnd()+"…"}
class G{
  constructor(){this.o=[]}
  r(x,y,w,h,f,rad=0,st=null,sw=0){this.o.push({k:"r",x,y,w,h,f,rad,st,sw});return this}
  c(x,y,r,f,st=null,sw=0){this.o.push({k:"c",x,y,r,f,st,sw});return this}
  l(x,y,x2,y2,st,sw=1){this.o.push({k:"l",x,y,x2,y2,st,sw});return this}
  t(s,x,y,size,f,{b="R",a="start",max=0}={}){this.o.push({k:"t",s:cut(s,size,b,max),x,y,size,f,b,a});return this}
  i(u,x,y,w,h){this.o.push({k:"i",u,x,y,w,h});return this}
  add(g,dx,dy,k=1){for(const e of g.o){const n={...e,x:e.x*k+dx,y:e.y*k+dy};
    if(e.k==="l"){n.x2=e.x2*k+dx;n.y2=e.y2*k+dy}for(const p of["w","h","rad","r","sw","size"])if(e[p])n[p]=e[p]*k;this.o.push(n)}return this}
}
const xe=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";"),n2=v=>Math.round(v*100)/100;
function svg(g,w,h,label="",src=u=>u){
  const id="t"+(++gid)+"-",used=new Set(),pt=v=>v?.[0]==="~"?(used.add(v.slice(1)),`url(#${id+v.slice(1)})`):v;
  const body=g.o.map(e=>{
    const s=e.st?` stroke="${xe(pt(e.st))}" stroke-width="${n2(e.sw)}"`:"",f=` fill="${xe(pt(e.f)||"none")}"`;
    if(e.k==="i")return `<image x="${n2(e.x)}" y="${n2(e.y)}" width="${n2(e.w)}" height="${n2(e.h)}" href="${xe(src(e.u))}"/>`;
    if(e.k==="r")return `<rect x="${n2(e.x)}" y="${n2(e.y)}" width="${n2(e.w)}" height="${n2(e.h)}"${e.rad?` rx="${n2(e.rad)}"`:""}${f}${s}/>`;
    if(e.k==="c")return `<circle cx="${n2(e.x)}" cy="${n2(e.y)}" r="${n2(e.r)}"${f}${s}/>`;
    if(e.k==="l")return `<path d="M${n2(e.x)} ${n2(e.y)}L${n2(e.x2)} ${n2(e.y2)}"${s} fill="none"/>`;
    return `<text x="${n2(e.x)}" y="${n2(e.y)}" font-size="${n2(e.size)}" font-family="${FONT[e.b][0]}, sans-serif" font-weight="${FONT[e.b][1]}" text-anchor="${e.a}"${f}>${xe(e.s)}</text>`}).join("");
  const defs=[...used].map(k=>`<linearGradient id="${id+k}" x1="0" y1="0" x2="0" y2="1">${TONE[k].map((c,i,a)=>`<stop offset="${i/(a.length-1)}" stop-color="${c}"/>`).join("")}</linearGradient>`).join("");
  return `<svg viewBox="0 0 ${n2(w)} ${n2(h)}" role="img" aria-label="${xe(label)}"><defs>${defs}</defs>${body}</svg>`;
}
function pdf(doc,g,src){
  for(const e of g.o){
    if(e.k==="i"){doc.addImage(src(e.u),"PNG",e.x,e.y,e.w,e.h,"logo","FAST");continue}
    if(e.k==="t"){const[f,w]=FONT[e.b];doc.setFont(f.replace(" ",""),"normal",w);doc.setFontSize(e.size*72/25.4);doc.setTextColor(e.f);doc.text(e.s,e.x,e.y,{align:e.a==="middle"?"center":e.a==="end"?"right":"left"});continue}
    if(e.st){doc.setDrawColor(e.st);doc.setLineWidth(e.sw)}if(e.f)doc.setFillColor(e.f);
    const m=e.f&&e.st?"FD":e.f?"F":"S";
    if(e.k==="r")e.rad?doc.roundedRect(e.x,e.y,e.w,e.h,Math.min(e.rad,e.w/2,e.h/2),Math.min(e.rad,e.w/2,e.h/2),m):doc.rect(e.x,e.y,e.w,e.h,m);
    else if(e.k==="c")doc.circle(e.x,e.y,e.r,m);else doc.line(e.x,e.y,e.x2,e.y2)}
}
/* ---- fronty urządzeń ---- */
const xlr=(g,P,x,y,r=11)=>{g.c(x,y,r,P.dark,P.line,2);for(const[a,b]of[[-.38,-.1],[.38,-.1],[0,.42]])g.c(x+a*r,y+b*r,r*.14,P.met)};
const eth=(g,P,x,y,r=12)=>{g.c(x,y,r,P.dark,P.met,2.4);g.r(x-r*.45,y-r*.4,r*.9,r*.8,P.line)};
const knob=(g,P,x,y,r)=>g.c(x,y,r,P.ear,P.line,2).l(x,y,x,y-r*.8,P.ink,2);
const vents=(g,P,x,y,w,h,s=9)=>{for(let i=x;i<x+w-3;i+=s)g.r(i,y,s*.5,h,P.dark)};
const F={
  ad4q(g,P,x,y,w,h){knob(g,P,x+24,y+15,7);g.c(x+24,y+32,6,P.dark,P.met,2);
    for(let i=0;i<4;i++){const a=x+52+i*50;g.r(a,y+8,14,12,P.ear).r(a,y+24,14,12,P.ear);for(let j=0;j<7;j++){const q=j<2?"#e0b22e":"#4fae5a";g.r(a+20,y+7+j*4.4,7,2.6,q).r(a+31,y+7+j*4.4,7,2.6,q)}}
    g.r(x+258,y+6,96,h-12,P.scr,2);for(let i=0;i<6;i++)g.r(x+364+(i%2)*16,y+7+(i>>1)*11,11,6,P.ear);knob(g,P,x+w-34,y+h/2,14)},
  split(g,P,x,y,w,h){g.r(x+14,y+12,26,h-24,P.ear);g.c(x+56,y+h/2,3,"#4fae5a");g.t("ANTENNA DISTRIBUTION",x+90,y+h/2+5,14,P.dim);for(let i=0;i<4;i++)g.c(x+w-110+i*26,y+h/2,8,P.dark,P.met,2.4)},
  charger(g,P,x,y,w,h){g.r(x+6,y+5,58,h-10,P.scr,2);for(let i=0;i<4;i++){const a=x+72+i*93;g.r(a,y+4,88,h-8,P.ear,2,P.line,1.5);g.r(a+14,y+13,28,6,P.dark).r(a+48,y+13,28,6,P.dark);g.c(a+80,y+30,2.4,"#4fae5a")}},
  half(g,P,x,y,w,h){g.r(x+2,y+3,w-4,h-6,P.ear,2,P.line,1.5);g.c(x+18,y+h/2,6,P.dark,P.met,2);g.r(x+42,y+9,w*.38,h-18,P.scr,2);knob(g,P,x+w*.68,y+h/2,9);g.r(x+w*.8,y+11,10,6,P.met).r(x+w*.8,y+26,10,6,P.met);g.c(x+w-14,y+h/2,3,"#d8442f")},
  spectera(g,P,x,y,w,h){g.c(x+24,y+h/2,6,P.dark,P.met,2);for(let i=0;i<6;i++)g.r(x+60,y+7+i*5.4,180,2.6,P.dark);g.r(x+262,y+6,100,h-12,P.scr,2);knob(g,P,x+w-54,y+h/2,12)},
  screen(g,P,x,y,w,h){g.c(x+26,y+h*.68,6,P.dark,P.met,2);vents(g,P,x+60,y+7,86,h-14);g.r(x+154,y+6,186,h-12,P.scr,2);for(let i=0;i<6;i++)g.r(x+354+(i%2)*16,y+7+(i>>1)*11,11,6,P.ear);knob(g,P,x+w-34,y+h/2,14)},
  luminex(g,P,x,y,w,h){g.r(x,y+1,w,h-2,P===PRINT?"#dfe5ee":"#1d2b40");g.r(x+12,y+10,24,24,P.dark,2);g.t("LUMINEX",x+56,y+28,16,P.ink,{b:"C"});for(let i=0;i<16;i++)g.r(x+218+(i%8)*8,y+16+(i>>3)*9,4,4,"#4fae5a");for(let i=0;i<4;i++)eth(g,P,x+w-116+i*29,y+h/2,12)},
  dm64(g,P,x,y,w,h){const R=8,s=h*.62/R;for(let j=0;j<R;j++){for(let i=0;i<12;i++)xlr(g,P,x+24+i*34+(i>7?22:0),y+16+s*j+s*.3,12)}
    const b=y+h*.68;g.r(x+8,b,170,h*.085,P.met,2,P.line,1.5);eth(g,P,x+56,b+h*.042,11);eth(g,P,x+130,b+h*.042,11);g.r(x+8,b+h*.1,170,h*.085,"#d8232f",2);for(let i=0;i<3;i++)eth(g,P,x+40+i*52,b+h*.142,11);g.r(x+8,b+h*.2,170,h*.085,P.ear,2,P.line,1.5);
    g.t("ALLEN&HEATH",x+194,b+18,20,P.ink,{b:"C"});g.r(x+232,b+28,60,28,P.met,3);eth(g,P,x+248,b+42,11);eth(g,P,x+276,b+42,11);for(let i=0;i<4;i++)eth(g,P,x+w-130+i*32,b+42,11);g.r(x+194,b+h*.19,w-206,h*.1,P.ear,2,P.line,1.5)},
  dm0(g,P,x,y,w,h){for(let i=0;i<3;i++){const c=i===0;g.r(x+8,y+12+i*52,176,46,c?P.met:P.ear,2,P.line,1.5);if(c){eth(g,P,x+56,y+35,12);eth(g,P,x+136,y+35,12)}}
    g.t("dLIVE DM0",x+200,y+30,22,P.ink,{b:"C"});g.t("ALLEN&HEATH",x+200,y+50,17,P.dim,{b:"C"});g.r(x+300,y+12,72,54,P.ear);g.r(x+390,y+14,40,50,P.ear,2,P.line,1.5);g.r(x+216,y+h-56,66,40,P.met,3);eth(g,P,x+233,y+h-36,12);eth(g,P,x+265,y+h-36,12);for(let i=0;i<5;i++)eth(g,P,x+306+i*30,y+h-36,12)},
  dx012(g,P,x,y,w,h){for(let i=0;i<12;i++)xlr(g,P,x+24+i*27+(i>7?12:0),y+h/2,11.5);eth(g,P,x+w-72,y+h/2,12);eth(g,P,x+w-40,y+h/2,12)},
  dx(g,P,x,y,w,h){for(let j=0;j<3;j++)for(let i=0;i<8;i++)xlr(g,P,x+30+i*38,y+h*(.2+j*.3),12);eth(g,P,x+w-70,y+h*.3,13);eth(g,P,x+w-34,y+h*.3,13)},
  amp(g,P,x,y,w,h){vents(g,P,x+10,y+6,w*.34,h-12,10);vents(g,P,x+w*.64,y+6,w*.34,h-12,10);for(let i=0;i<4;i++)g.c(x+w*.44+i*18,y+h/2,3.4,"#4fae5a")},
  x8(g,P,x,y,w,h){vents(g,P,x+12,y+4,w-24,14,11);g.r(x+2,y+22,w-4,h-30,P.ear,28,P.line,1.5);for(let i=0;i<9;i++)g.c(x+w/2-92+i*23,y+h/2+7,i===4?11:8,P.met);g.c(x+44,y+h/2+7,6,P.met);g.c(x+w-44,y+h/2+7,6,P.met)},
  botex(g,P,x,y,w,h){const m=y+h/2;for(let i=0;i<3;i++)g.c(x+44,m-26+i*26,6,"#d8232f");g.r(x+72,m-38,82,76,P.ear,3,P.line,1.5);g.r(x+90,m-24,46,34,"#23539c");for(let i=0;i<6;i++){const a=x+196+i*39;g.r(a,m-34,36,50,P.met,1,P.line,1);g.r(a,m-2,36,18,"#2f7fd8");g.r(a+4,m-12,10,12,P===PRINT?"#fff":"#eee")}},
  vent(g,P,x,y,w,h){for(let i=0;i<14;i++)for(let j=0;j<2;j++)g.r(x+18+i*30,y+h/2-11+j*13,20,7,P.dark,3)},
  patch(g,P,x,y,w,h,d){const rows=Math.max(1,Math.round(h/U));for(let j=0;j<rows;j++)for(let i=0;i<12;i++)xlr(g,P,x+36+i*34,y+h*(j+.5)/rows,12)},
  blank(){},
  drawer(g,P,x,y,w,h){g.r(x+6,y+5,w-12,h-10,P.ear,3,P.line,1.5);g.r(x+w/2-62,y+h/2-11,124,22,P.dark,8,P.met,2);g.c(x+w-34,y+h/2,8,P.met).r(x+w-35.5,y+h/2-4,3,8,P.dark)},
  gen(g,P,x,y,w,h,d){g.t(d.name,x+14,y+h/2+7,20,P.ink,{b:"B",max:w-90});g.c(x+w-24,y+h/2,4,"#4fae5a")}
};
/* panel urządzenia (z uchwytami rack) */
function device(g,P,d,n,x,y,text){
  const h=(d?.u||1)*U,ix=x+16,iw=PW-32;
  g.r(x,y+1,PW,h-2,P.panel,1,P.line,1.2);g.r(x,y+1,16,h-2,P.ear).r(x+PW-16,y+1,16,h-2,P.ear);
  for(const a of[x+8,x+PW-8]){g.c(a,y+11,3,P.dark);if(h>40)g.c(a,y+h-11,3,P.dark)}
  if(!d){g.t(text||"puste",ix+14,y+h/2+7,20,P.dim,{max:iw-28});return h}
  const f=F[d.face]||F.gen;
  if(d.w===.5){for(let i=0;i<Math.min(2,Math.max(1,n));i++)f(g,P,ix+i*iw/2,y,iw/2,h,d)}else f(g,P,ix,y,iw,h,d);
  return h;
}
/* wkład: drewniana obudowa + panele; zwraca wysokość */
function insert(g,P,ins,ctx,x,y,side="front"){
  const H=insH(ins,ctx),s=(H-ins.u*U)/2,w=SW;
  g.r(x,y+1,w,H-2,P.shell,3,P.hi,1.2);
  const hx=14;for(const a of[x-6,x+w-hx-2])g.r(a,y+2,hx+8,H-4,P.shell,8,P.hi,1.2);
  const px=x+(w-PW)/2;g.r(px,y+s,PW,ins.u*U,P.inn);
  if(ctx.color)g.r(x-2,y+10,6,H-20,ctx.color,3);
  let yy=y+s;const rows=ins[side]||[],lim=y+s+ins.u*U+.5;
  if(!rows.length){g.t(side==="back"?"tył nieopisany":"zawartość nieopisana",px+PW/2,y+H/2+7,20,P.dim,{a:"middle"})}
  for(const r of rows){const d=ctx.dev(r.dev),h=(d?.u||1)*U;if(yy+h>lim)break;yy+=device(g,P,d,r.n||1,px,yy,r.text)}
  return H;
}
/* Tak liczy konfigurator Vario-Rack na gaeng-case.de: wysokość z nóżkami to 45 mm na U + 32 mm,
   a w casie wkład zajmuje pełne szczeble co 42,4 mm. Liczymy w dziesiątych milimetra, tak jak tam. */
const insH=(ins,z)=>ins.u*z.uMm+z.foot;
const slotH=(ins,z)=>{const g=Math.round(z.grid*10)||1;return Math.ceil(Math.round(insH(ins,z)*10)/g)*g/10};
const boxH=t=>t.inH+36;
/* case; wkłady stoją na dnie, lista od góry. Zwraca pozycje wkładów. */
function box(g,P,type,items,ctx,x=0,y=0,side="front"){
  const H=boxH(type),m=18,iw=SW+16,ix=(CW-iw)/2;
  if(P===SCREEN){g.r(x,y,CW,H,P.edge,16);g.r(x+7,y+7,CW-14,H-14,P.case,10);for(const a of[x+13,x+CW-13])for(const b of[y+13,y+H-13])g.c(a,b,3,P.met)}
  else g.r(x+1,y+1,CW-2,H-2,P.case,6,P.edge,3);g.r(x+ix-4,y+m,iw+8,type.inH,P.inn,2,P===SCREEN?"#0c0d0e":P.edge,2);
  for(let i=y+m+type.inH-ctx.grid;i>y+m+8;i-=ctx.grid){g.c(x+ix+1,i,2.2,P.line);g.c(x+ix+iw-1,i,2.2,P.line)}
  const tot=items.reduce((a,i)=>a+slotH(i,ctx),0);let yy=y+m+type.inH-tot;const pos=[];
  for(const it of items){const h=slotH(it,ctx);insert(g,P,it,{...ctx,color:ctx.col(it)},x+(CW-SW)/2,yy+h-insH(it,ctx),side);pos.push({y:yy-y,h});yy+=h}
  return pos;
}
return {U,CW,SW,G,svg,pdf,insert,insH,slotH,boxH,box,width,cut,SCREEN,PRINT};
})();
