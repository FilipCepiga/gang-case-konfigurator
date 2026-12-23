/* Wspólna baza w prywatnym repozytorium GitHub i logowanie.
   Klucz do repozytorium nie leży w kodzie: w logowanie.json jest zaszyfrowany osobno hasłem każdego konta. */
const Cloud=(()=>{
const REPO="FilipCepiga/gang-case-dane",API="https://api.github.com/repos/",FILE="dane.json",ITER=600000;
const ALL=["devices","casetypes","inserts","groups","configs","settings"];
/* "event" to nazwa i dane eventu w projekcie, "configs" to cały projekt razem z układem i nauką */
const FULL=[...ALL,"event"];
const ROLES=[
  {id:"admin",name:"Admin",can:FULL,does:"wszystko i hasła"},
  {id:"prezes",name:"Prezes",can:FULL,does:"wszystko oprócz haseł"},
  {id:"magazynier",name:"Magazynier",can:FULL,does:"układy, nauka, wkłady, case'y i sprzęt"},
  {id:"event",name:"Event Manager",can:["event"],does:"nowe eventy i ich dane, podgląd, pliki i PDF"},
  {id:"pracownik",name:"Pracownik",can:[],does:"podgląd, pliki i PDF"}];
const enc=new TextEncoder,dec=new TextDecoder;
const b64=a=>{let s="";for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)};
const un64=s=>Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
class Err extends Error{constructor(s,m){super(m);this.status=s}}

/* ---------- hasła ---------- */
async function key(pass,salt,iter){const k=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt,iterations:iter},k,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])}
async function lock(id,pass,token){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(id)},await key(pass,salt,ITER),enc.encode(token));
  return{id,iter:ITER,salt:b64(salt),iv:b64(iv),ct:b64(new Uint8Array(ct))}}
async function unlock(a,pass){try{return dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:un64(a.iv),additionalData:enc.encode(a.id)},await key(pass,un64(a.salt),a.iter),un64(a.ct)))}catch(e){return null}}
function password(){const A="abcdefghjkmnpqrstuvwxyz23456789";let s="";while(s.length<12){const b=crypto.getRandomValues(new Uint8Array(1))[0];if(b<248)s+=A[b%31]}return s.match(/.{4}/g).join("-")}

/* ---------- GitHub ---------- */
async function call(token,path,o={}){let r;
  try{r=await fetch(API+REPO+path,{cache:"no-store",...o,headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+token,...o.headers}})}catch(e){throw new Err(0,"Brak połączenia z internetem.")}
  if(r.ok||r.status===304)return r;
  throw new Err(r.status,r.status===401?"Klucz do bazy wygasł albo został cofnięty. Admin musi ustawić nowy.":r.status===404?"Nie widzę wspólnej bazy.":"GitHub nie przyjął zapisu ("+r.status+").")}
async function readFile(token,path,etag){const r=await call(token,"/contents/"+path,{headers:etag?{"If-None-Match":etag}:{}});if(r.status===304)return null;
  const j=await r.json();let c=j.content;if(!c&&j.size)c=(await(await call(token,"/git/blobs/"+j.sha)).json()).content;return{sha:j.sha,etag:r.headers.get("etag"),bytes:un64(c||"")}}
async function writeFile(token,path,bytes,message,sha){return(await(await call(token,"/contents/"+path,{method:"PUT",body:JSON.stringify({message,content:b64(bytes),...(sha?{sha}:{})})})).json()).content.sha}
/* przyjmujemy tylko klucz ograniczony do repozytorium z danymi */
async function check(token){if(!/^github_pat_\w+$/.test(token))throw new Err(0,"To nie wygląda na klucz typu fine-grained. Powinien zaczynać się od github_pat_.");
  const j=await(await call(token,"")).json();if(!j.private)throw new Err(0,"Repozytorium z danymi musi być prywatne.");
  const r=await fetch("https://api.github.com/user/repos?visibility=private&per_page=100",{cache:"no-store",headers:{Authorization:"Bearer "+token}}).catch(()=>null);
  if(r?.ok&&(await r.json()).some(x=>x.full_name.toLowerCase()!==REPO.toLowerCase()))throw new Err(0,"Ten klucz widzi też inne Twoje prywatne repozytoria. Utwórz nowy i wybierz tylko gang-case-dane.");
  await readFile(token,FILE)}

/* które pola zmienił użytkownik; układ, stół i moduły zawsze idą razem */
const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:1)):x);
const SET=["cases","tray","blocks"];
function changed(a,b){const c=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>canon(a[k])!==canon(b[k]));return c.some(k=>SET.includes(k))?[...new Set([...c,...SET])]:c}
function merge(doc,o){if(!doc||!o.chg)return o.v;const r={...doc};for(const k of o.chg)if(k in o.v)r[k]=o.v[k];else delete r[k];return r}

/* ---------- baza ---------- */
async function db(token,who){
  const J="gang.kolejka."+who.id,L=[],old=new Set(),pics=new Map(),paths=new Map(),seen=new Map(),base=new Map(),raw=new Map();let hold=()=>false;
  let docs={},gone={},sha=null,etag=null,ops=new Map(),waiters=[],timer=null,busy=false,last=0,pause=0;
  try{for(const[k,v]of JSON.parse(localStorage.getItem(J))||[])ops.set(k,v)}catch(e){}
  const journal=()=>{try{ops.size?localStorage.setItem(J,JSON.stringify([...ops])):localStorage.removeItem(J)}catch(e){}};
  /* zdjęcia leżą jako osobne pliki, w pamięci aplikacji są wczytane */
  const photo=async p=>{if(!pics.has(p)){const f=await readFile(token,p),u="data:image/jpeg;base64,"+b64(f.bytes);pics.set(p,u);paths.set(u,p)}return pics.get(p)};
  const file=v=>{const m=/^(?:foto|img)\/([\w-]+\.jpg)$/.exec(v.photo||"");return m&&"foto/"+m[1]};
  /* najpierw dane, zdjęcia dochodzą chwilę później */
  async function show(){emit();const need=[...new Set(Object.values(docs).map(file).filter(p=>p&&!pics.has(p)))];if(need.length&&(await Promise.all(need.map(p=>photo(p).catch(()=>0)))).some(Boolean))emit()}
  function emit(){const a=Object.entries(docs).map(([k,v])=>{const p=file(v);const w=p&&pics.has(p)?{...v,photo:pics.get(p)}:v;if(!ops.has(k)&&!hold(k))seen.set(k,w);return[k,w]});
    for(const[n,f]of L)f({metadata:{fromCache:false},docs:a.filter(([k])=>k.startsWith(n+"/")).map(([k,v])=>({id:k.slice(n.length+1),data:()=>v}))})}
  async function pull(force){const f=await readFile(token,FILE,force?null:etag);if(!f)return false;etag=f.etag;
    /* tuż po zapisie GitHub potrafi jeszcze oddać poprzednią wersję */
    if(f.sha===sha||!force&&old.has(f.sha))return false;
    const j=JSON.parse(dec.decode(f.bytes));if(j.app!=="gang-case-baza")throw new Err(0,"Plik wspólnej bazy jest uszkodzony.");if(sha)old.add(sha);docs=j.docs;gone=j.gone||{};sha=f.sha;return true}
  async function push(){if(busy||!ops.size)return;clearTimeout(timer);timer=null;busy=true;const mine=[...ops],W=waiters;waiters=[];
    try{
      for(const[,o]of mine)if(o.v&&/^data:image\/jpeg;base64,/.test(o.v.photo||"")){const u=o.v.photo;if(!paths.has(u)){const p="foto/"+crypto.randomUUID()+".jpg";await writeFile(token,p,un64(u.split(",")[1]),who.name+": zdjęcie");pics.set(p,u);paths.set(u,p)}o.v={...o.v,photo:paths.get(u)}}
      let merged=false;
      for(let n=0;;n++){
        const d={...docs},g={...gone},t=[];
        for(const[k,o]of mine){if(o.v){d[k]=merge(d[k],o);delete g[k];t.push(o.v.name||"ustawienia")}else{t.push("usunięcie: "+(d[k]?.name||k));delete d[k];g[k]=o.t}}
        try{const s=await writeFile(token,FILE,enc.encode(JSON.stringify({app:"gang-case-baza",v:1,docs:d,gone:g},null,1)),who.name+": "+[...new Set(t)].join(", ").slice(0,150),sha);
          old.add(sha);sha=s;docs=d;gone=g;etag=null;break}
        /* ktoś zapisał w międzyczasie: bierzemy jego wersję i dokładamy swoje zmiany */
        catch(e){if(![409,422].includes(e.status)||n>5)throw e;await wait(300+Math.random()*900*n);merged=await pull(true)||merged}}
      for(const[k,o]of mine)if(ops.get(k)===o){ops.delete(k);base.delete(k);if(o.v)seen.set(k,raw.get(k)||o.v);else seen.delete(k);raw.delete(k)}journal();last=Date.now();W.forEach(w=>w[0]());if(merged){await wait(0);await show()}
    }catch(e){pause=Date.now()+([403,429].includes(e.status)?60000:6000);W.forEach(w=>w[1](e))}
    finally{busy=false;if(ops.size&&!timer)plan()}}
  /* zapis najwyżej co 8 sekund, żeby nie przekroczyć limitów GitHuba */
  function plan(){if(!timer)timer=setTimeout(()=>{timer=null;push()},Math.max(1200,last+8000-Date.now(),pause-Date.now()))}
  const op=(k,o)=>new Promise((ok,no)=>{ops.set(k,o);journal();waiters.push([ok,no]);plan()});
  const poll=async()=>{if(document.hidden||busy)return;try{if(await pull()&&!busy)await show()}catch(e){}};
  await pull(true);
  setInterval(poll,20000);document.addEventListener("visibilitychange",()=>{if(document.hidden)push();else poll()});
  addEventListener("beforeunload",e=>{if(ops.size){push();e.preventDefault()}});
  /* zmiany niezapisane przed zamknięciem karty, o ile nikt nie zapisał nowszych */
  for(const[k,o]of ops)if((docs[k]?.mod||0)>(o.v?.mod||o.t||0))ops.delete(k);
  journal();if(ops.size){for(const[k,o]of ops)if(o.v)docs[k]=merge(docs[k],o);else delete docs[k];plan()}
  const put=(k,v)=>{if(!base.has(k))base.set(k,seen.get(k));const b=base.get(k);raw.set(k,v);return op(k,b?{v,chg:changed(b,v)}:{v})};
  return{hold:f=>{hold=f},doc:k=>({set:v=>put(k,v),delete:()=>op(k,{t:Date.now()})}),collection:c=>({limit:()=>({onSnapshot:(f,bad)=>{L.push([c,f]);if(L.length===ALL.length+1)/* +1: ekipa */show().catch(bad)}})}),gone:async()=>gone,waiting:()=>ops.size};
}

/* ---------- sesja ---------- */
const SES="gang.sesja",stores=()=>[sessionStorage,localStorage];
const role=id=>ROLES.find(r=>r.id===id);
async function accounts(){if(!/^https?:$/.test(location.protocol))return null;try{const r=await fetch("logowanie.json",{cache:"no-store"});return r.ok?await r.json():null}catch(e){return null}}
function saved(){for(const s of stores())try{const j=JSON.parse(s.getItem(SES));if(j?.token&&role(j.id))return j}catch(e){}return null}
function forget(){for(const s of stores())try{s.removeItem(SES)}catch(e){}}
async function login(acc,id,pass,keep){const a=acc.konta.find(x=>x.id===id),token=a&&await unlock(a,pass.trim());if(!token)throw new Err(0,"Złe hasło.");
  const d=await db(token,role(id));forget();try{(keep?localStorage:sessionStorage).setItem(SES,JSON.stringify({id,token}))}catch(e){}return{role:role(id),db:d,token}}
async function resume(){const j=saved();if(!j)return null;return{role:role(j.id),db:await db(j.token,role(j.id)),token:j.token}}
/* rows: [{id,pass}] konta z nowym hasłem; pozostałe wpisy zostają */
async function setup(token,rows,acc){await check(token);const K=[];for(const r of ROLES){const n=rows.find(x=>x.id===r.id),o=acc?.konta.find(x=>x.id===r.id);if(n)K.push(await lock(r.id,n.pass,token));else if(o)K.push(o)}
  const out={app:"gang-case-logowanie",v:1,konta:K},bytes=enc.encode(JSON.stringify(out,null,1)+"\n");let s=null;try{s=(await readFile(token,"logowanie.json")).sha}catch(e){if(e.status!==404)throw e}
  await writeFile(token,"logowanie.json",bytes,"Admin: nowe hasła",s);return bytes}
return{ROLES,REPO,accounts,login,resume,forget,setup,password};
})();
