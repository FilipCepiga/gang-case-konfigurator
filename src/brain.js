/* Nauka z zakończonych konfiguracji i dobór układu. Bez zewnętrznego modelu, liczy się w przeglądarce. */
const Brain=(()=>{
const key=(a,b)=>a<b?a+"|"+b:b+"|"+a;
/* both = w ilu konfiguracjach oba wkłady były ułożone, tog = w ilu stały w jednym casie */
function learn(configs){
  const both={},tog={},pos={},typ={};let n=0;
  for(const c of configs){if(!c.done)continue;const cs=c.cases.filter(k=>k.items.length);if(!cs.length)continue;n++;
    const cnt={},T=new Set();
    for(const k of cs){const ids=k.items.map(i=>i.ins);
      ids.forEach((id,i)=>{cnt[id]=(cnt[id]||0)+1;(pos[id]??=[0,0]);pos[id][0]+=ids.length>1?i/(ids.length-1):.5;pos[id][1]++;(typ[id]??={});typ[id][k.type]=(typ[id][k.type]||0)+1;
        for(let j=0;j<i;j++)T.add(key(ids[j],id))})}
    const u=Object.keys(cnt);for(let i=0;i<u.length;i++)for(let j=i;j<u.length;j++)if(i!==j||cnt[u[i]]>1)both[key(u[i],u[j])]=(both[key(u[i],u[j])]||0)+1;
    for(const k of T)tog[k]=(tog[k]||0)+1}
  return {n,both,tog,pos,typ};
}
/* -1..1: czy te dwa wkłady zwykle jeżdżą razem; przy małej liczbie prób ostrożniej */
function pair(M,a,b){const k=key(a,b),n=M.both[k]||0;if(!n)return 0;const t=M.tog[k]||0;return (2*t-n)/(n+1)}
function rng(s){return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function solve({bins,items,M,seed=1,iters=40000}){
  const R=rng(seed),B=bins.length,N=items.length;
  const A=items.map(a=>items.map(b=>{let s=30*pair(M,a.ins,b.ins);if(a.group&&b.group)s+=a.group===b.group?10:-4;return s}));
  const pref=items.map(a=>bins.map(b=>{const t=M.typ[a.ins];if(!t)return 0;const n=Object.values(t).reduce((x,y)=>x+y,0);return 8*(t[b.type]||0)/(n+1)}));
  const cont=bins.map(()=>new Set()),at=Array(N).fill(-1);
  const ok=(b,add,rem)=>{let h=bins[b].baseH||0,k=bins[b].baseKg||0;for(const i of cont[b])if(i!==rem){h+=items[i].h;k+=items[i].kg}h+=items[add].h;k+=items[add].kg;return h<=bins[b].cap+.01&&(!bins[b].maxKg||k<=bins[b].maxKg)};
  const val=b=>{const a=[...cont[b]];if(!a.length)return 0;let s=0,h=0;for(let i=0;i<a.length;i++){h+=items[a[i]].h;s+=pref[a[i]][b];let q=0;for(let j=0;j<a.length;j++)if(j!==i)q+=A[a[i]][a[j]];s+=q/Math.max(1,a.length-1)}
    const f=h/bins[b].cap;return s-45+40*f*f};
  const miss=i=>-(400+items[i].h*2);
  const order=items.map((_,i)=>i).sort((a,b)=>items[b].h-items[a].h||R()-.5);
  for(const i of order){let best=-1,bv=-1e9;for(let b=0;b<B;b++)if(ok(b,i)){const o=val(b);cont[b].add(i);const v=val(b)-o;cont[b].delete(i);if(v>bv){bv=v;best=b}}if(best>=0){cont[best].add(i);at[i]=best}}
  let cur=cont.reduce((a,_,b)=>a+val(b),0)+at.reduce((a,b,i)=>a+(b<0?miss(i):0),0),top=cur,bestAt=at.slice();
  if(N&&B)for(let t=0;t<iters;t++){
    const T=30*Math.pow(.01,t/iters),i=R()*N|0,f=at[i];
    if(R()<.5){let b=(R()*(B+1)|0)-1;if(b===f)continue;if(b<0){if(R()<.9)continue}else if(!ok(b,i))continue;
      const o=(f>=0?val(f):miss(i))+(b>=0?val(b):0);if(f>=0)cont[f].delete(i);if(b>=0)cont[b].add(i);
      const d=(f>=0?val(f):0)+(b>=0?val(b):miss(i))-o;
      if(d>=0||R()<Math.exp(d/T)){at[i]=b;cur+=d}else{if(b>=0)cont[b].delete(i);if(f>=0)cont[f].add(i)}
    }else{const j=R()*N|0,h=at[j];if(i===j||f===h)continue;if(h>=0&&!ok(h,i,j)||f>=0&&!ok(f,j,i))continue;
      const o=(f>=0?val(f):miss(i))+(h>=0?val(h):miss(j));if(f>=0){cont[f].delete(i);cont[f].add(j)}if(h>=0){cont[h].delete(j);cont[h].add(i)}
      const d=(f>=0?val(f):miss(j))+(h>=0?val(h):miss(i))-o;
      if(d>=0||R()<Math.exp(d/T)){at[i]=h;at[j]=f;cur+=d}else{if(f>=0){cont[f].delete(j);cont[f].add(i)}if(h>=0){cont[h].delete(i);cont[h].add(j)}}}
    if(cur>top+1e-9){top=cur;bestAt=at.slice()}
  }
  return {at:bestAt,score:top};
}
/* kolejność od góry: najpierw to, czego się nauczył, inaczej cięższe na dole */
function order(list,M){
  const mx=Math.max(1,...list.map(i=>i.kg));
  const v=i=>{const p=M.pos[i.ins],d=i.kg/mx;return p?(p[0]*2+d)/(p[1]*2+1):d};
  return list.slice().sort((a,b)=>v(a)-v(b)||a.h-b.h);
}
return {learn,pair,solve,order,key};
})();
