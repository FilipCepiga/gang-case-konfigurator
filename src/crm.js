/* Baza i logowanie z CRM. Ta wersja działa pod adresem /gang/ w CRM: sesja jest w ciasteczku, więc nie ma tu żadnego klucza ani hasła.
   Metody są takie same jak w cloud.js i local.js. Zwykła strona tego pliku nie zawiera. */
const Crm=(()=>{
const ALL=["devices","casetypes","inserts","groups","configs","settings"],SET=["cases","tray","blocks"];
const Q=new URLSearchParams(location.search),EVT=/^[\w-]{1,64}$/.test(Q.get("realizacja")||"")?Q.get("realizacja"):null,KEY=/^configs\/[\w-]{1,64}$/.test(Q.get("projekt")||"")?Q.get("projekt"):null;
const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:1)):x);
function changed(a,b){const c=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!["mod","updated"].includes(k)&&canon(a[k])!==canon(b[k]));return c.some(k=>SET.includes(k))?[...new Set([...c,...SET])]:c}
function apply(doc,v,chg){const r={...doc};for(const k of[...chg,"mod","updated"])if(k in v)r[k]=v[k];else delete r[k];return r}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
class Err extends Error{constructor(m,code,status){super(m);this.code=code;this.status=status}}
async function rpc(op,input,write,key){let r;
  try{r=write?await fetch("/api/rpc/"+op,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","x-fd":"1","Idempotency-Key":key},body:JSON.stringify(input)}):await fetch("/api/rpc/"+op+"?i="+encodeURIComponent(JSON.stringify(input||{})),{credentials:"same-origin",cache:"no-store"})}
  catch(e){throw new Err("Brak połączenia z siecią.","SIEC",0)}
  const j=await r.json().catch(()=>null);if(r.ok)return j;const e=j?.error||{};
  if(["SESJA","MFA","MFA_USTAW"].includes(e.code)){location.href="/logowanie?dalej="+encodeURIComponent(location.pathname+location.search);await new Promise(()=>{})}
  throw new Err(e.message||"Serwer nie odpowiada.",e.code||(r.status>=500?"SIEC":"SERWER"),r.status)}
/* pasek z wiadomością, która nie może zniknąć sama */
function note(id,html){let e=document.getElementById(id);if(!html){e?.remove();return}if(!e){e=document.createElement("div");e.id=id;e.className="crmnote";e.setAttribute("role","alert");document.querySelector("main").before(e)}e.innerHTML=html}
const OFF="Brak sieci. Widzisz dane sprzed utraty połączenia, a zmiany czekają na wysłanie.";

async function open(redraw){
  const first=await rpc("gang.docs"),J="gang.crm.kolejka."+first.user,L=[],st=new Map(),ops=new Map();
  let docs={},gone=first.gone,hold=()=>false,off=false,need=null,needKey=null,timer=null;
  const take=d=>{docs=Object.fromEntries(d.docs.map(x=>[x.key,{rev:x.revision,data:x.data,event:x.eventId}]));gone=d.gone};take(first);
  const journal=()=>{try{const a=[...ops].map(([k,o])=>[k,{v:o.v,del:o.del,base:o.base,baseData:o.baseData,key:o.key}]);a.length?localStorage.setItem(J,JSON.stringify(a)):localStorage.removeItem(J)}catch(e){}};
  const net=on=>{if(off===!on)return;off=!on;note("crm-off",off?esc(OFF):"");redraw();if(on){pull();retry()}};
  function emit(){for(const[k,d]of Object.entries(docs))if(!ops.has(k)&&!hold(k))st.set(k,{view:d.data,rev:d.rev,data:d.data});
    for(const[n,f]of L)f({metadata:{fromCache:false},docs:Object.entries(docs).filter(([k])=>k.startsWith(n+"/")).map(([k,d])=>({id:k.slice(n.length+1),data:()=>ops.get(k)?.v||d.data}))})}
  async function pull(){try{const d=await rpc("gang.docs");net(true);take(d);emit();needs(true)}catch(e){if(e.code==="SIEC")net(false)}}
  async function needs(force){const k=needKey;if(!k||!docs[k]?.event){if(need){need=null;redraw()}return}if(!force&&need?.key===k)return;
    try{const r=await rpc("gang.needs",{key:k});if(k===needKey){const n=r&&{...r,key:k};if(canon(n)!==canon(need)){need=n;redraw()}}}catch(e){}}
  async function send(k,o){
    try{
      const r=o.del?await rpc("gang.delete",{key:k},true,o.key):await rpc("gang.put",{key:k,data:o.v,base:o.base,...(o.baseData?{baseData:o.baseData}:{})},true,o.key);net(true);
      if(ops.get(k)===o)ops.delete(k);journal();
      if(o.del){delete docs[k];st.delete(k)}
      else{docs[k]={...docs[k],rev:r.revision,data:r.data};
        /* przy konflikcie zostaje stara podstawa: kolejny zapis tego samego układu też trafi do rozstrzygnięcia zamiast nadpisać cudzą pracę */
        if(r.conflict)note("crm-conf",`<span><b>${esc(o.v.name||"Dokument")}</b> zmieniła w tym samym czasie inna osoba. Twoja wersja jest bezpieczna w CRM, a tu widać bieżącą.</span> <a href="/gang-powiazania?tab=konflikty">Rozstrzygnij konflikt</a>`);
        else st.set(k,{view:o.view||o.v,rev:r.revision,data:r.data});
        if(canon(r.data)!==canon(o.view||o.v))setTimeout(emit,0)}
      setTimeout(()=>needs(true),0);
    }catch(e){if(e.code==="SIEC"){net(false);throw e}
      /* serwer odmówił: nie ponawiamy w kółko, wracamy do jego wersji i mówimy dlaczego */
      if(ops.get(k)===o)ops.delete(k);journal();note("crm-err",`<span>Serwer nie przyjął zmiany: ${esc(e.message)}</span> <button type="button">Rozumiem</button>`);setTimeout(pull,0)}}
  const id=()=>crypto.randomUUID?.()||[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,"0")).join("");
  const queue=(k,o)=>{ops.set(k,o);journal();return send(k,o)};
  const put=(k,v)=>{const s=st.get(k),same=!s||canon(s.view)===canon(s.data);return queue(k,{v:same?v:apply(s.data,v,changed(s.view,v)),view:v,base:s?s.rev:null,baseData:s?.data,key:id()})};
  async function retry(){for(const[k,o]of[...ops])if(!hold(k))try{await send(k,o)}catch(e){return}}
  /* zmiany zapisane w przeglądarce przed zamknięciem karty; serwer sprawdza je od nowa od ich dawnej rewizji */
  try{for(const[k,o]of JSON.parse(localStorage.getItem(J))||[])ops.set(k,o)}catch(e){}
  if(ops.size)setTimeout(retry,0);
  const soon=()=>{clearTimeout(timer);timer=setTimeout(pull,350)},es=new EventSource("/api/stream");let was=false;
  es.addEventListener("gotowe",()=>{if(was)soon();was=true;net(true)});es.addEventListener("zmiana",e=>{if(e.data==="*"||e.data==="gang"||e.data==="magazyn"||e.data==="skrzynie"||e.data.startsWith("realizacj"))soon()});es.addEventListener("koniec",()=>location.reload());
  addEventListener("offline",()=>net(false));addEventListener("online",soon);
  addEventListener("beforeunload",e=>{if(ops.size)e.preventDefault()});
  document.addEventListener("click",e=>{if(e.target.closest("#crm-err button"))note("crm-err","")});
  const can=[...(first.canWrite?["configs","event"]:[]),...(first.canLibrary?ALL.filter(c=>c!=="configs"):[])];
  const linked=c=>docs["configs/"+c]?.event;
  return{off:()=>off,role:{id:"crm",name:first.user,can},
    cur:KEY&&docs[KEY]?KEY.slice(8):EVT?Object.keys(docs).find(k=>docs[k].event===EVT)?.slice(8)||null:null,
    home:()=>{const e=need?.event?.id||EVT;return`<a class="btn" href="${e?"/realizacje/"+encodeURIComponent(e)+"?tab=gangcase":"/gang-case"}">Wróć do CRM</a>`},
    /* dane eventu i liczniki obok układu; projekt bez realizacji zachowuje zwykłe pole */
    box:c=>{needKey="configs/"+c;setTimeout(needs,0);if(!linked(c))return null;const n=need?.key===needKey?need:null;if(!n)return'<div class="ev"><h3>Realizacja</h3><p class="hint">Wczytywanie…</p></div>';
      const d=x=>new Date(x).toLocaleString("pl-PL",{timeZone:"Europe/Warsaw",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
      return`<div class="ev crm"><h3>${esc(n.event.name)}</h3><p>${esc(n.event.number)}, ${d(n.event.startsAt)} do ${d(n.event.endsAt)}</p>${n.live?"":'<p class="warn">Realizacja nie jest potwierdzona, więc plan jeszcze niczego nie rezerwuje.</p>'}
      ${n.lines.length?`<div class="scroll"><table><thead><tr><th>Sprzęt</th><th title="Na liście realizacji">Lista</th><th title="Rozłożone w układzie">Plan</th><th title="Fizycznie w skrzyniach">Skrzynie</th></tr></thead><tbody>${n.lines.map(l=>`<tr class="${l.planned>l.required?"over":l.planned<l.required?"less":"ok"}"><td>${esc(l.name.trim())}${l.planned>l.required?`<small>ponad listę: ${l.planned-l.required}</small>`:l.planned<l.required?`<small>do rozłożenia: ${l.required-l.planned}</small>`:""}</td><td>${l.required}</td><td>${l.planned}</td><td>${l.packed}</td></tr>`).join("")}</tbody></table></div>`:'<p class="hint">Lista sprzętu jest pusta. Zatwierdź powiązania urządzeń albo dodaj sprzęt w realizacji.</p>'}</div>`},
    db:{hold:f=>{hold=f},doc:k=>({set:v=>put(k,v),delete:()=>queue(k,{del:true,key:id()})}),
      collection:c=>({limit:()=>({onSnapshot:(f,bad)=>{L.push([c,f]);if(L.length===ALL.length+1)/* +1: ekipa */try{emit()}catch(e){bad(e)}}})}),gone:async()=>gone,waiting:()=>ops.size}}
}
return{open};
})();
