{
const COLS=["devices","casetypes","inserts","groups","configs","settings"];
const CATS={rf:"Radio (RF)",net:"Sieć",mix:"Miksery i stageboxy",amp:"Wzmacniacze",pwr:"Zasilanie",panel:"Panele",other:"Inne"};
/* people: ekipa prowadzona w CRM, tutaj tylko do wyboru. Nie jest częścią COLS, więc nie trafia do kopii ani plików. */
let S={...Object.fromEntries(COLS.map(c=>[c,[]])),people:[]},mode="wait",db=null,assets=null,dl=null;
let cur=null,side="front",sel=null,selCase=null,filt="",devq="",draft=null,dlgKind=null,drag=null,why={},seed=1,backPdf=false;
const undo=[];
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
const num=(v,d=0)=>{const n=parseFloat(String(v).replace(",","."));return Number.isFinite(n)?n:d};
const nul=v=>String(v).trim()===""?null:Math.max(0,num(v));
const f1=n=>(Math.round(n*10)/10).toLocaleString("pl-PL",{maximumFractionDigits:1});
const uid=()=>"x"+Math.random().toString(36).slice(2,10);
const copy=o=>JSON.parse(JSON.stringify(o));
const by=(c,id)=>S[c].find(x=>x.id===id);
const LOC=window.LOCAL||null;
/* net: zalogowany użytkownik wspólnej bazy albo null, gdy dane są tylko w tej przeglądarce */
let net=null,acc=null;
const can=c=>!net||net.role.can.includes(c),deny=()=>toast(`Konto ${net.role.name} może to tylko oglądać.`);
const col=v=>/^#[0-9a-f]{6}$/i.test(v)?v:"#777777";
const img=v=>/^(img\/[\w-]+\.jpg|\/_blob\/[\w-]+|data:image\/jpeg;base64,[A-Za-z0-9+/=]+)$/.test(v||"")?LOC?LOC.files[v]||(v.startsWith("data:")?v:""):v:"";
const pl=(n,a,b,c)=>n+" "+(n===1?a:n%10>1&&n%10<5&&(n%100<12||n%100>14)?b:c);
const set=()=>({uMm:45,foot:32,grid:42.4,shellKg:4,shellKgU:.6,showKg:true,est:true,...(S.settings[0]||{}),id:"main"});
const cfg=()=>by("configs",cur);
let tt;const toast=t=>{const e=$("#toast");e.textContent=t;e.style.display="block";clearTimeout(tt);tt=setTimeout(()=>e.style.display="none",3600)};

/* ---------- zapis ---------- */
const pend=new Map();let failed=false;
function put(c,o,keep,force){
  if(!force&&!can(c))return deny();
  if(!keep)o.mod=Date.now();
  const i=S[c].findIndex(x=>x.id===o.id);if(i<0)S[c].push(o);else S[c][i]=o;
  if(mode!=="db")return local();
  const k=c+"/"+o.id,p=pend.get(k)||{};p.op=()=>{const d=copy(o);delete d.id;return db.doc(k).set(d)};p.again=true;pend.set(k,p);clearTimeout(p.t);p.t=setTimeout(()=>flush(k),350);stat();
}
function drop(c,id){if(!can(c))return deny();S[c]=S[c].filter(x=>x.id!==id);if(mode!=="db")return local();
  const k=c+"/"+id,p=pend.get(k)||{};p.op=()=>db.doc(k).delete();p.del=true;p.again=true;pend.set(k,p);clearTimeout(p.t);p.t=setTimeout(()=>flush(k),0);stat()}
async function flush(k){const p=pend.get(k);if(!p||p.busy)return;p.busy=true;
  try{while(p.again){p.again=false;await p.op()}pend.delete(k);failed=false}
  catch(e){p.again=true;failed=true;p.t=setTimeout(()=>flush(k),6000)}
  finally{p.busy=false;stat()}}
function local(){try{localStorage.setItem("gang.v2",JSON.stringify(S))}catch(e){}stat()}
function stat(){const e=$("#status");e.classList.toggle("bad",failed);
  e.textContent=failed?"Nie udało się zapisać, próbuję ponownie…":mode==="wait"?"Wczytywanie…":mode==="db"?(pend.size?"Zapisuję…":net?"Zapisano we wspólnej bazie":LOC?"Zapisano na tym komputerze"+(stale()?". Zrób kopię danych":""):"Zapisano"):"Zapis tylko w tej przeglądarce"}

const lastCopy=()=>{try{return+localStorage.getItem("gang.copy")||0}catch(e){return 0}},stale=()=>Date.now()-lastCopy()>7*864e5;

/* ---------- dane eventu ---------- */
const EV=["place","from","to","person","notes"];
const dat=v=>/^\d{4}-\d\d-\d\d$/.test(v||"")?v.split("-").reverse().join("."):"";
const evTxt=c=>{const e=c.event||{},a=dat(e.from),b=dat(e.to);return[e.place,a&&b&&a!==b?a+" do "+b:a||b].filter(Boolean).join(", ")};
/* osoba spoza listy, wpisana wcześniej ręcznie, zostaje do czasu zmiany; bez listy pole działa jak dawniej */
const perInp=()=>{const v=draft.person||"",L=S.people.filter(p=>p.name).sort((a,b)=>a.name.localeCompare(b.name,"pl"));if(!L.length)return`<input id="d-person" name="person" value="${esc(v)}">`;
  return`<select id="d-person" name="person"><option value="">Nie wybrano</option>${v&&!L.some(p=>p.name===v)?`<option value="${esc(v)}" selected>${esc(v)} (spoza listy)</option>`:""}${L.map(p=>`<option value="${esc(p.name)}" ${p.name===v?"selected":""}>${esc(p.name)}</option>`).join("")}</select>`};
const evInp=()=>`<div class="g4"><label>Miejsce<input id="d-place" name="place" value="${esc(draft.place||"")}"></label><label>Osoba odpowiedzialna${perInp()}</label></div><div class="g4"><label>Od<input type="date" id="d-from" name="from" value="${esc(draft.from||"")}"></label><label>Do<input type="date" id="d-to" name="to" value="${esc(draft.to||"")}"></label></div><label>Czego potrzeba i inne uwagi<textarea id="d-notes" name="notes" rows="4">${esc(draft.notes||"")}</textarea></label>`;
const evOf=d=>Object.fromEntries(EV.map(k=>[k,String(d[k]||"").trim()]));
const evBox=c=>{const e=c.event||{},t=evTxt(c),any=EV.some(k=>e[k]);return any||can("event")?`<div class="ev"><h3>Event</h3>${t?`<p>${esc(t)}</p>`:""}${e.person?`<p>Odpowiada: ${esc(e.person)}</p>`:""}${e.notes?`<p class="pre">${esc(e.notes)}</p>`:""}${any?"":'<p class="hint">Nie ma jeszcze danych eventu.</p>'}<button data-ev>${any?"Edytuj dane eventu":"Uzupełnij dane eventu"}</button></div>`:""};

/* ---------- obliczenia ---------- */
const dev=id=>id?by("devices",id):null;
const dims=()=>{const{uMm,foot,grid}=set();return{uMm,foot,grid}};
const ctx=()=>({...dims(),dev,col:i=>col(by("groups",i.group)?.color)});
const H=i=>Draw.slotH(i,dims());
function insKg(i){
  if(i.kg!=null)return{kg:i.kg,miss:0};
  let kg=set().shellKg+set().shellKgU*i.u,miss=0;
  for(const r of[...(i.front||[]),...(i.back||[])]){if(!r.dev)continue;const d=dev(r.dev);if(!d||d.kg==null)miss++;else kg+=d.kg*(r.n||1)}
  return{kg,miss}}
const its=k=>k.items.map(x=>by("inserts",x.ins)).filter(Boolean);
const typ=k=>by("casetypes",k.type)||{id:k.type,name:"?",outH:900,inH:722,emptyKg:0};
const cname=k=>typ(k).name+" #"+k.num;
const maxU=mm=>{let u=0;while(u<20&&H({u:u+1})<=mm+.01)u++;return u};
/* 100% dopiero wtedy, gdy nie wejdzie już żaden wkład */
function cs(k){const t=typ(k),l=its(k),h=l.reduce((a,i)=>a+H(i),0);let kg=t.emptyKg||0,miss=t.emptyKg==null?1:0;for(const i of l){const w=insKg(i);kg+=w.kg;miss+=w.miss}
  const free=t.inH-h,u=maxU(free);
  return{h,pct:free<-.01?Math.round(h/t.inH*100):u?Math.min(99,Math.round(h/t.inH*100)):100,kg,miss,free,u,over:h>t.inH+.01,heavy:t.maxKg&&kg>t.maxKg,us:l.reduce((a,i)=>a+i.u,0)}}
const kgs=w=>(w.miss?"min. ":"")+f1(w.kg)+" kg";
const rowTxt=r=>{const d=dev(r.dev);return(r.n>1?r.n+"× ":"")+(d?d.name:"")+(r.text?(d?", ":"")+r.text:"")||"puste"};
const usedU=a=>(a||[]).reduce((s,r)=>s+(dev(r.dev)?.u||1),0);
function count(c){const n={};for(const x of[...c.tray,...c.cases.flatMap(k=>k.items)])n[x.ins]=(n[x.ins]||0)+1;return n}
function rent(c){const need={},n=count(c);for(const id in n){const i=by("inserts",id);if(i&&!i.rental)for(const r of[...(i.front||[]),...(i.back||[])])if(r.dev)need[r.dev]=(need[r.dev]||0)+n[id]*(r.n||1)}
  return Object.entries(need).map(([id,q])=>({d:dev(id),q})).filter(x=>x.d&&x.d.stock!=null&&x.q>x.d.stock).map(x=>({name:x.d.name,q:x.q-x.d.stock}))}
const rentIns=c=>Object.entries(count(c)).map(([id,q])=>({i:by("inserts",id),q})).filter(x=>x.i?.rental);
const model=skip=>Brain.learn(S.configs.filter(c=>c.id!==skip));

/* ---------- zmiany konfiguracji ---------- */
function edit(fn,silent){const c=cfg();if(!c)return;if(!can("configs"))return deny();undo.push(copy(c));if(undo.length>60)undo.shift();const n=copy(c);if(fn(n)===false){undo.pop();return}
  tidy(n);n.updated=Date.now();put("configs",n);if(!silent)render()}
function tidy(c){const ids=new Set(c.cases.map(k=>k.id)),seen=new Set();
  c.blocks=c.blocks.map(b=>({cols:b.cols.map(o=>({c:o.c.filter(i=>ids.has(i)&&!seen.has(i)&&seen.add(i))})).filter(o=>o.c.length)})).filter(b=>b.cols.length);
  for(const k of c.cases)if(!seen.has(k.id))c.blocks.push({cols:[{c:[k.id]}]})}
function take(c,id){let i=c.tray.findIndex(x=>x.id===id);if(i>=0)return c.tray.splice(i,1)[0];for(const k of c.cases){i=k.items.findIndex(x=>x.id===id);if(i>=0)return k.items.splice(i,1)[0]}}
function where(c,id){return c.cases.find(k=>k.items.some(x=>x.id===id))}
/* what: {ins} nowy wkład albo {id} już użyty; to: id case'a lub "tray" */
function move(what,to,idx){
  edit(c=>{const src=what.id&&where(c,what.id);if(src?.lock)return toast("Ten case jest zablokowany."),false;
    const oldI=src?src.items.findIndex(x=>x.id===what.id):-1,x=what.id?take(c,what.id):{id:uid(),ins:what.ins};if(!x)return false;
    if(to==="tray"){c.tray.push(x);return}
    const k=c.cases.find(k=>k.id===to),i=by("inserts",x.ins);if(!k||!i)return false;if(k.lock)return toast("Ten case jest zablokowany."),false;
    if(cs(k).free+.01<H(i))return toast(`„${i.name}” nie zmieści się w ${cname(k)}. Brakuje ${Math.ceil(H(i)-cs(k).free)} mm.`),false;
    let p=idx??0;if(src&&src.id===k.id&&oldI<p)p--;k.items.splice(p,0,x);sel=x.id});
}
function setCases(type,d){edit(c=>{const l=c.cases.filter(k=>k.type===type);
  if(d>0){let n=1;while(l.some(k=>k.num===n))n++;c.cases.push({id:uid(),type,num:n,lock:false,items:[]});c.cases.sort((a,b)=>S.casetypes.findIndex(t=>t.id===a.type)-S.casetypes.findIndex(t=>t.id===b.type)||a.num-b.num)}
  else{const k=l.filter(k=>!k.items.length).pop()||l.pop();if(!k)return false;if(k.lock)return toast("Ten case jest zablokowany."),false;c.tray.push(...k.items);c.cases=c.cases.filter(x=>x!==k)}})}
function stand(id,how,target){edit(c=>{if(id===target)return false;
  for(const b of c.blocks)for(const o of b.cols)o.c=o.c.filter(i=>i!==id);
  if(how==="free"||!target){c.blocks.push({cols:[{c:[id]}]});return}
  for(const b of c.blocks){const i=b.cols.findIndex(o=>o.c.includes(target));if(i<0)continue;
    if(how==="top")b.cols[i].c.splice(b.cols[i].c.indexOf(target)+1,0,id);else b.cols.splice(how==="left"?i:i+1,0,{c:[id]});return}})}
function configure(){
  const c=cfg();if(!c)return;const M=model(c.id),open=c.cases.filter(k=>!k.lock);
  const pool=[...c.tray,...open.flatMap(k=>k.items)].filter(x=>by("inserts",x.ins));
  if(!open.length)return toast("Dodaj case'y albo odblokuj któryś z nich.");if(!pool.length)return toast("Najpierw dodaj wkłady z listy po lewej.");
  const items=pool.map(x=>{const i=by("inserts",x.ins);return{id:x.id,ins:x.ins,h:H(i),kg:insKg(i).kg,group:i.group}});
  const bins=open.map(k=>{const t=typ(k);return{type:k.type,cap:t.inH,maxKg:t.maxKg||0,baseKg:t.emptyKg||0}});
  const r=Brain.solve({bins,items,M,seed:seed++});why={};
  edit(n=>{const get=id=>pool.find(x=>x.id===id);n.tray=items.filter((_,i)=>r.at[i]<0).map(i=>copy(get(i.id)));
    open.forEach((k,b)=>{const l=Brain.order(items.filter((_,i)=>r.at[i]===b),M),t=n.cases.find(x=>x.id===k.id);t.items=l.map(i=>copy(get(i.id)));why[k.id]=reason(l,M)})});
  const left=cfg().tray.length;sel=null;
  toast(left?`Nie zmieściło się: ${pl(left,"wkład","wkłady","wkładów")}. Dodaj case albo zmień zestaw.`:"Gotowa propozycja. Możesz ją poprawić ręcznie albo kliknąć jeszcze raz.");
}
function reason(l,M){const out=[],g={};for(const i of l)if(i.group)(g[i.group]??=[]).push(i);
  for(const k in g)if(g[k].length>1)out.push(`razem jako podgrupa ${by("groups",k)?.name||""}`);
  const ps=[];for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++){const k=Brain.key(l[i].ins,l[j].ins);if(M.tog[k])ps.push([M.tog[k],M.both[k],l[i].ins,l[j].ins])}
  ps.sort((a,b)=>b[0]/b[1]-a[0]/a[1]||b[0]-a[0]);if(ps[0])out.push(`${by("inserts",ps[0][2]).name} i ${by("inserts",ps[0][3]).name} stały razem w ${ps[0][0]} z ${pl(ps[0][1],"konfiguracji","konfiguracji","konfiguracji")}`);
  return out.join("; ")}

/* ---------- widok: konfiguracja ---------- */
function match(i,q){if(!q)return true;const g=by("groups",i.group)?.name||"",t=[i.name,i.full,g,i.u+"u",i.rental?"rental wypożyczone":"nasze",i.rentNote,...(i.front||[]).map(rowTxt),...(i.back||[]).map(rowTxt)].join(" ").toLowerCase();return q.toLowerCase().split(/\s+/).every(w=>/^\d+u$/.test(w)?i.u+"u"===w:t.includes(w))}
const gdot=i=>`style="--g:${col(by("groups",i.group)?.color)}"`;
function rPick(){
  const c=cfg(),n=c?count(c):{},q=$("#q").value.trim();
  const ch=[["","Wszystkie"],...[...new Set(S.inserts.map(i=>i.u))].sort((a,b)=>a-b).map(u=>["u"+u,u+"U"]),...S.groups.map(g=>["g"+g.id,g.name]),["own","Nasze"],["rent","Z rentalu"]];
  $("#chips").innerHTML=ch.map(([k,t])=>`<button data-f="${esc(k)}" class="${filt===k?"on":""}">${esc(t)}</button>`).join("");
  const l=S.inserts.filter(i=>match(i,q)&&(!filt||filt==="u"+i.u||filt===(i.rental?"rent":"own")||filt==="g"+i.group)).sort((a,b)=>a.name.localeCompare(b.name,"pl",{numeric:true}));
  $("#pick").innerHTML=l.map(i=>`<div class="li" draggable="true" data-ins="${esc(i.id)}" ${gdot(i)}><i></i><div><b>${esc(i.name)}</b><small>${i.u}U, ${esc(i.full||"")}</small><small class="${(n[i.id]||0)>i.qty?"warn":""}">${i.rental?"z rentalu, ":""}użyte ${n[i.id]||0} z ${i.qty}</small></div><button class="i" data-add="${esc(i.id)}" aria-label="Dodaj ${esc(i.name)}" ${c?"":"disabled"}>+</button></div>`).join("")||`<p class="hint">${S.inserts.length?"Nic nie pasuje do wyszukiwania.":"Nie ma jeszcze wkładów. Dodaj je w widoku Wkłady."}</p>`;
}
function rBar(){const o=S.configs.slice().sort((a,b)=>(b.updated||0)-(a.updated||0));$("#cfgSel").innerHTML=o.map(c=>`<option value="${esc(c.id)}" ${c.id===cur?"selected":""}>${esc(c.name)}${c.done?" (zakończona)":""}</option>`).join("")||"<option>brak</option>";
  if(document.activeElement!==$("#cfgName"))$("#cfgName").value=cfg()?.name||"";$("#cfgName").disabled=!cfg()||!can("configs");$("#cfgDup").disabled=$("#cfgSave").disabled=$("#cfgDel").disabled=!cfg()}
function rCfg(){
  const c=cfg();rPick();
  if(!c){$("#steps").innerHTML="";$("#tray").innerHTML=mode==="wait"?"Wczytywanie…":`<div>Nie ma jeszcze konfiguracji. Kliknij „Nowa konfiguracja” i wybierz case'y.</div>`;$("#tools").innerHTML=$("#cases").innerHTML=$("#floor").innerHTML=$("#place").innerHTML=$("#info").innerHTML="";return}
  $("#steps").innerHTML=S.casetypes.map(t=>{const n=c.cases.filter(k=>k.type===t.id).length;return`<div class="step"><b>${esc(t.name)}</b><button class="i" data-cs="${esc(t.id)}:-1" aria-label="Mniej case'ów ${esc(t.name)}" ${n?"":"disabled"}>−</button><output class="${n>t.qty?"warn":""}">${n}</output><button class="i" data-cs="${esc(t.id)}:1" aria-label="Więcej case'ów ${esc(t.name)}">+</button><small>z ${t.qty}</small></div>`}).join("")||`<p class="hint">Najpierw dodaj typy case'ów w widoku Case'y.</p>`;
  $("#tray").classList.toggle("none",!c.tray.length);$("#tray").innerHTML=c.tray.length?`<small>Do ułożenia:</small>`+c.tray.map(x=>{const i=by("inserts",x.ins);return i?`<div class="tk${sel===x.id?" on":""}" draggable="true" data-it="${x.id}"><span class="dot" ${gdot(i)}></span><b>${esc(i.name)}</b><small>${i.u}U</small><button class="i q" data-rm="${x.id}" aria-label="Usuń ${esc(i.name)}">✕</button></div>`:""}).join(""):`<small>${can("configs")?"Wszystkie wkłady są ułożone. Dodaj kolejne przyciskiem + albo przeciągnij je z listy.":"Nie ma wkładów czekających na ułożenie."}</small>`;
  $("#tools").innerHTML=`<button class="pri" data-t="go"><svg class="ic" aria-hidden="true"><use href="#i-go"/></svg>Konfiguruj</button><button data-t="undo" ${undo.length?"":"disabled"}><svg class="ic" aria-hidden="true"><use href="#i-undo"/></svg>Cofnij</button><div class="seg"><button data-t="front" class="${side==="front"?"on":""}">Przód</button><button data-t="back" class="${side==="back"?"on":""}">Tył</button></div><button class="q" data-t="clear">Wyjmij wszystko</button>`;
  const X=ctx(),selIns=sel&&[...c.tray,...c.cases.flatMap(k=>k.items)].find(x=>x.id===sel),sk=sel&&where(c,sel);
  $("#cases").innerHTML=c.cases.map(k=>{const t=typ(k),z=cs(k),l=its(k),g=new Draw.G(),pos=Draw.box(g,Draw.SCREEN,t,l,X,0,0,side),v=k.items.filter(x=>by("inserts",x.ins));
    return`<div class="cb" data-case="${k.id}"><div class="hd"><h3>${esc(cname(k))}</h3><span class="pc ${z.over||z.heavy?"warn":""}">${z.pct}%</span><button class="q" data-lock="${k.id}" aria-pressed="${k.lock}" title="Zablokowany case nie zmienia się przy „Konfiguruj”">${k.lock?"Odblokuj":"Zablokuj"}</button></div>
    <div class="draw" data-drop="${k.id}"${v.length?"":" data-empty"}>${Draw.svg(g,Draw.CW,Draw.boxH(t),cname(k)+": "+(l.map(i=>i.name).join(", ")||"pusty"))}${v.map((x,n)=>{const i=l[n];return`<div class="hit${sel===x.id?" on":""}" draggable="${!k.lock}" data-it="${x.id}" tabindex="0" role="button" style="top:${pos[n].y/Draw.boxH(t)*100}%;height:${pos[n].h/Draw.boxH(t)*100}%"><div><b>${esc(i.name)}</b><small>${i.u}U${x.note?", "+esc(x.note):set().showKg?", "+kgs(insKg(i)):""}</small></div></div>`}).join("")}<div class="ins"></div></div>
    <div class="ft">${z.over?`<small class="warn">Za wysokie o ${Math.ceil(-z.free)} mm</small>`:z.u?`<button class="fitb" data-fit="${k.id}" aria-expanded="false" aria-controls="fit">Co się jeszcze zmieści?<svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg></button>`:"<small>Nie ma już miejsca na wkład</small>"}${set().showKg?`<small>Razem ${kgs(z)}</small>`:""}</div>${why[k.id]?`<small>Dlaczego: ${esc(why[k.id])}</small>`:""}
    ${selIns&&sk?.id===k.id&&!k.lock?`<div class="act"><button data-mv="-1">Wyżej</button><button data-mv="1">Niżej</button><button data-mv="tray">Wyjmij</button><button data-rm="${sel}">Usuń</button><input id="itNote" aria-label="Co jest w środku" placeholder="Co jest w środku, np. 8× ME-1" value="${esc(selIns.note||"")}"></div>`:""}</div>`}).join("")||`<div class="empty">${can("configs")?"Wybierz liczbę case'ów powyżej.":"Nikt jeszcze nie ułożył tu case'ów."}</div>`;
  rFloor(c,X);rInfo(c);rFit();
}
function rFloor(c,X){
  const m=id=>{const k=c.cases.find(k=>k.id===id);if(!k)return"";const g=new Draw.G();Draw.box(g,Draw.SCREEN,typ(k),its(k),X,0,0,side);return`<div class="mini" draggable="true" data-stand="${id}">${Draw.svg(g,Draw.CW,Draw.boxH(typ(k)),cname(k))}<span>${esc(cname(k))}</span></div>`};
  $("#floor").innerHTML=c.blocks.map(b=>`<div class="blk">${b.cols.map(o=>`<div class="col">${o.c.map(m).join("")}</div>`).join("")}</div>`).join("");
  if(!c.cases.some(k=>k.id===selCase))selCase=c.cases[0]?.id;
  const o=(s,skip)=>c.cases.filter(k=>k.id!==skip).map(k=>`<option value="${k.id}" ${k.id===s?"selected":""}>${esc(cname(k))}</option>`).join("");
  $("#place").innerHTML=c.cases.length>1?`<select id="stA" aria-label="Case do przestawienia">${o(selCase)}</select><select id="stH" aria-label="Sposób ustawienia"><option value="top">postaw na</option><option value="right">dołącz z prawej do</option><option value="left">dołącz z lewej do</option><option value="free">ustaw osobno</option></select><select id="stB" aria-label="Case docelowy">${o(null,selCase)}</select><button id="stGo">Ustaw</button>`:"";
}
function rInfo(c){
  const z=c.cases.map(k=>[k,cs(k)]),n=count(c),R=rent(c),RI=rentIns(c),w=[];
  for(const[k,s]of z){if(s.over)w.push(`${cname(k)}: wkłady są za wysokie o ${Math.ceil(-s.free)} mm`);if(s.heavy)w.push(`${cname(k)}: ${f1(s.kg)} kg, ponad limit ${typ(k).maxKg} kg`)}
  for(const t of S.casetypes){const q=c.cases.filter(k=>k.type===t.id).length;if(q>t.qty)w.push(`Case'y ${t.name}: potrzeba ${q}, macie ${t.qty}`)}
  for(const id in n){const i=by("inserts",id);if(i&&n[id]>i.qty)w.push(`Wkład ${i.name}: potrzeba ${n[id]}, macie ${i.qty}`)}
  const kg=z.reduce((a,[,s])=>a+s.kg,0),miss=z.reduce((a,[,s])=>a+s.miss,0);
  $("#info").innerHTML=evBox(c)+`<h2>Info</h2><div class="nums"><div><span class="big">${c.cases.length}</span><small>case'ów</small></div><div><span class="big">${Object.values(n).reduce((a,b)=>a+b,0)}</span><small>wkładów</small></div></div>
  ${z.map(([k,s])=>`<div class="row"><b>${esc(cname(k))}</b><span class="pc ${s.over?"warn":""}">${s.pct}%</span><div class="meter ${s.over||s.heavy?"bad":""}"><i style="width:${Math.min(100,s.pct)}%"></i></div></div>`).join("")}
  ${set().showKg?`<p style="margin-top:12px"><span class="big">${miss?"min. ":""}${f1(kg)} kg</span><small>waga całości${miss?`, bez ${pl(miss,"pozycji","pozycji","pozycji")} o nieznanej wadze`:""}</small></p>`:""}
  ${set().showKg&&(S.casetypes.some(t=>t.est)||set().est)?`<p style="margin-top:10px"><span class="est">waga orientacyjna</span> <small>Wagi pustych case'ów i obudów wkładów są przyjęte. <a href="#casey" style="color:inherit">Popraw je</a>.</small></p>`:""}
  ${w.length?`<ul class="warns warn">${w.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}
  ${RI.length?`<h3 style="margin-top:16px">Wkłady z rentalu</h3><ul class="warns">${RI.map(x=>`<li>${x.q}× ${esc(x.i.name)}${x.i.rentNote?` <small>${esc(x.i.rentNote)}</small>`:""}</li>`).join("")}</ul>`:""}
  ${R.length?`<h3 style="margin-top:16px">Brakuje w magazynie</h3><ul class="warns">${R.map(x=>`<li>${x.q}× ${esc(x.name)}</li>`).join("")}</ul>`:""}
  <div class="act"><button data-done class="${c.done?"":"pri"}" style="width:100%">${c.done?"Otwórz ponownie":"Zakończ i ucz się z tego"}</button><a href="#wydruk" style="color:inherit;padding:8px 0">Przejdź do PDF</a></div>`;
}

/* ---------- co się jeszcze zmieści ---------- */
let fit=null,fitT;
/* wolne wkłady, które wejdą do case'a: najpierw czekające na ułożenie, potem z listy */
function fits(k){const c=cfg(),n=count(c),free=cs(k).free+.01;
  return S.inserts.map(i=>{const wait=c.tray.filter(x=>x.ins===i.id);return{i,wait,left:Math.max(0,i.qty-(n[i.id]||0))}}).filter(x=>H(x.i)<=free&&x.wait.length+x.left)
    .sort((a,b)=>b.i.u-a.i.u||b.wait.length-a.wait.length||a.i.name.localeCompare(b.i.name,"pl",{numeric:true}))}
/* wszystkie zestawy wysokości, które wejdą razem i na które są wolne wkłady */
function combos(l,mm){const n={};for(const x of l)n[x.i.u]=(n[x.i.u]||0)+x.wait.length+x.left;
  const us=Object.keys(n).map(Number).sort((a,b)=>a-b),out=[],go=(j,left,a)=>{if(a.length)out.push(a);for(let q=j;q<us.length;q++){const u=us[q],h=H({u});if(h<=left+.01&&a.filter(x=>x===u).length<n[u])go(q,left-h,[...a,u])}};
  go(0,mm,[]);const sum=a=>a.reduce((x,y)=>x+y,0);return out.sort((a,b)=>sum(b)-sum(a)||a.length-b.length||b[b.length-1]-a[a.length-1])}
const comboTxt=a=>[...new Set(a)].map(u=>{const q=a.filter(x=>x===u).length;return q>2?`${q}× ${u}U`:Array(q).fill(u+"U").join(" + ")}).join(" + ");
function rFit(){
  const e=$("#fit"),k=fit&&cfg()?.cases.find(k=>k.id===fit.id),b=k&&$(`[data-fit="${k.id}"]`);
  if(!b){fit=null;e.hidden=true;return}
  const l=fits(k),all=combos(l,cs(k).free),ok=can("configs")&&!k.lock,y=e.scrollTop,foc=e.contains(document.activeElement)&&document.activeElement.dataset;
  if(fit.combo&&!all.some(a=>a.join()===fit.combo))fit.combo="";
  const us=fit.combo&&fit.combo.split(",").map(Number),show=l.filter(x=>!us||us.includes(x.i.u)),few=fit.all||all.length<11?all:all.slice(0,9);
  e.innerHTML=l.length?`<h3>Razem wejdzie</h3><div class="combos">${few.map(a=>`<button data-combo="${a}" aria-pressed="${fit.combo===a.join()}">${comboTxt(a)}</button>`).join("")}${few.length<all.length?`<button class="q" data-more>Pokaż wszystkie (${all.length})</button>`:""}</div>
  <h3>Wolne wkłady${us?" do "+comboTxt(us):""}</h3>${[...new Set(show.map(x=>x.i.u))].map(u=>`<div class="fu">${u}U</div>`+show.filter(x=>x.i.u===u).map(({i,wait,left})=>`<div class="li" ${gdot(i)}><i></i><div><b>${esc(i.name)}</b><small>${[wait.length&&(wait.length>1?wait.length+" czekają na ułożenie":"czeka na ułożenie"),left&&"wolne "+left,i.rental&&"z rentalu"].filter(Boolean).join(", ")}</small></div>${ok?`<button class="i" data-put="${esc(i.id)}" aria-label="Włóż ${esc(i.name)} do ${esc(cname(k))}">+</button>`:""}</div>`).join("")).join("")}${k.lock&&can("configs")?`<p class="hint">Ten case jest zablokowany. Odblokuj go, żeby dołożyć wkład.</p>`:""}`
  :`<p class="hint">Jest miejsce na wkład do ${cs(k).u}U, ale żaden pasujący nie jest wolny.</p>`;
  e.setAttribute("aria-label","Co się jeszcze zmieści w "+cname(k));e.hidden=false;b.setAttribute("aria-expanded","true");
  if(foc){const f=foc.put?[...e.querySelectorAll("[data-put]")].find(x=>x.dataset.put===foc.put):foc.combo?[...e.querySelectorAll("[data-combo]")].find(x=>x.dataset.combo===foc.combo):null;(f||e.querySelector("button"))?.focus({preventScroll:true})}
  placeFit();e.scrollTop=y;
}
function placeFit(){const e=$("#fit"),b=fit&&$(`[data-fit="${fit.id}"]`);if(!b)return;const r=b.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return shutFit();
  const w=Math.min(360,innerWidth-24),dn=innerHeight-r.bottom-18,up=r.top-18,low=dn>=340||dn>=up;
  e.style.width=w+"px";e.style.left=Math.max(12,Math.min(r.left,innerWidth-w-12))+"px";e.style.maxHeight=Math.min(480,low?dn:up)+"px";e.style.top=low?r.bottom+6+"px":"auto";e.style.bottom=low?"auto":innerHeight-r.top+6+"px"}
function openFit(id,pin){clearTimeout(fitT);if(fit?.id===id){fit.pin=pin||fit.pin;return}const o=fit&&$(`[data-fit="${fit.id}"]`);o?.setAttribute("aria-expanded","false");fit={id,pin,combo:"",all:false};$("#fit").scrollTop=0;rFit()}
function shutFit(back){clearTimeout(fitT);if(!fit)return;const b=$(`[data-fit="${fit.id}"]`);b?.setAttribute("aria-expanded","false");fit=null;$("#fit").hidden=true;if(back)b?.focus()}

/* ---------- widok: wkłady ---------- */
function insSvg(i,s){const g=new Draw.G(),X=ctx();Draw.insert(g,Draw.SCREEN,i,{...X,color:X.col(i)},8,0,s);return Draw.svg(g,552,Draw.insH(i,X),i.name+(s==="back"?" tył":" przód"))}
function rIns(){
  $("#v-wklady").innerHTML=`<div class="top"><h2>Wkłady</h2><span class="hint">${pl(S.inserts.length,"rodzaj","rodzaje","rodzajów")}, ${pl(S.inserts.reduce((a,i)=>a+i.qty,0),"sztuka","sztuki","sztuk")}</span><button class="pri" data-ei="">Nowy wkład</button></div>
  ${[["Nasze wkłady",0],["Wkłady z rentalu",1]].map(([t,q])=>{const L=S.inserts.filter(i=>!!i.rental===!!q);return`<h2 class="${q?"mt":""}" style="margin-bottom:12px">${t} <small>${pl(L.reduce((a,i)=>a+i.qty,0),"sztuka","sztuki","sztuk")}</small></h2><div class="cards">${L.sort((a,b)=>(a.group||"").localeCompare(b.group||"")||a.name.localeCompare(b.name,"pl",{numeric:true})).map(i=>{const g=by("groups",i.group),w=insKg(i);return`<article class="card"><div class="hd"><h3>${esc(i.name)}</h3><small>${esc(i.full||"")}</small></div>${insSvg(i,"front")}${(i.back||[]).length?insSvg(i,"back"):""}
  <div><b>${i.u}U</b>, ${i.qty} szt., ${kgs(w)}${w.miss?" <small>(brak wagi części sprzętu)</small>":""}${g?`<br><span class="dot" ${gdot(i)}></span>${esc(g.name)}`:""}</div>
  <div class="two"><div><small>Przód</small><ul>${(i.front||[]).map(r=>`<li>${esc(rowTxt(r))}</li>`).join("")||"<li>nieopisany</li>"}</ul></div><div><small>Tył</small><ul>${(i.back||[]).map(r=>`<li>${esc(rowTxt(r))}</li>`).join("")||"<li>nieopisany</li>"}</ul></div></div>
  ${img(i.photo)?`<img src="${img(i.photo)}" alt="Zdjęcie wkładu ${esc(i.name)}" loading="lazy">`:""}${i.rental?`<div><span class="est">z rentalu</span> <small>${esc(i.rentNote||"")}</small></div>`:""}${i.note?`<small>${esc(i.note)}</small>`:""}<div class="act"><button data-ei="${esc(i.id)}">Edytuj</button></div></article>`}).join("")||`<div class="empty">${q?"Nie macie teraz wkładów z rentalu.":"Dodaj pierwszy wkład i opisz, co jest w nim z przodu i z tyłu."}</div>`}</div>`}).join("")}`;
}
/* ---------- widok: case'y ---------- */
function rCases(){const s=set();
  $("#v-casey").innerHTML=`<div class="top"><h2>Case'y</h2><button class="pri" data-ec="">Nowy typ case'a</button></div>
  <div class="cards">${S.casetypes.map(t=>{const g=new Draw.G();Draw.box(g,Draw.SCREEN,t,[],ctx());const u=maxU(t.inH);return`<article class="card"><h3>${esc(t.name)} </h3><div style="width:55%">${Draw.svg(g,Draw.CW,Draw.boxH(t),"Case "+t.name)}</div><p>Macie ${t.qty} szt. Nazwa jest umowna. Wnętrze ma ${f1(t.inH)} mm.<br>Pusty waży ${t.emptyKg==null?"nie podano":f1(t.emptyKg)+" kg"}${t.est?' <span class="est">do sprawdzenia</span>':""}${t.maxKg?`, limit ${t.maxKg} kg`:""}.<br><small>Największy pojedynczy wkład: ${u}U</small></p><div class="act"><button data-ec="${esc(t.id)}">Edytuj</button></div></article>`}).join("")}
  <article class="card"><h3>Wysokość wkładu</h3><p>Liczymy tak jak konfigurator Gäng-Case. Wkład z nóżkami ma ${f1(s.uMm)} mm na każde U i ${f1(s.foot)} mm dodatkowo. W casie zajmuje miejsce zaokrąglone w górę do szyn, które są co ${f1(s.grid)} mm.</p><div class="scroll"><table><thead><tr><th>Wkład</th><th class="n">Z nóżkami</th><th class="n">Zajmuje</th></tr></thead><tbody>${[1,2,3,4,5,10].map(u=>`<tr><td>${u}U</td><td class="n">${f1(Draw.insH({u},s))} mm</td><td class="n">${f1(H({u}))} mm</td></tr>`).join("")}</tbody></table></div><p>Waga obudowy: ${f1(s.shellKg)} kg + ${f1(s.shellKgU)} kg na każde U.${s.est?' <span class="est">do sprawdzenia</span>':""}</p><p>Waga w raporcie: ${s.showKg?"tak":"nie"}.</p><div class="act"><button data-es>Edytuj</button></div></article></div>`}
/* ---------- widok: sprzęt ---------- */
function rDev(){
  const q=devq.toLowerCase(),l=S.devices.filter(d=>!q||(d.name+" "+(CATS[d.cat]||"")+" "+(d.desc||"")).toLowerCase().includes(q)).sort((a,b)=>Object.keys(CATS).indexOf(a.cat)-Object.keys(CATS).indexOf(b.cat)||a.name.localeCompare(b.name,"pl")),todo=S.devices.filter(d=>d.u==null||d.kg==null).length;
  $("#v-sprzet").innerHTML=`<div class="top"><h2>Sprzęt rackowy</h2>${todo?`<span class="hint">${pl(todo,"pozycja","pozycje","pozycji")} do uzupełnienia z magazynierem</span>`:""}<div class="act" style="margin:0"><button data-mag>Wczytaj magazyn z Excela</button><button class="pri" data-ed="">Nowe urządzenie</button></div><input type="file" id="magF" accept=".xlsx,.csv" hidden></div><input id="devq" type="search" style="max-width:360px;margin-bottom:12px" placeholder="Szukaj sprzętu" aria-label="Szukaj sprzętu" value="${esc(devq)}">
  <div class="scroll"><table><thead><tr><th>Urządzenie</th><th class="n">U</th><th class="n">Waga</th><th class="n">Magazyn</th><th>Skąd dane</th><th></th></tr></thead><tbody>${l.map(d=>`<tr><td><b>${esc(d.name)}</b><br><small>${esc(d.desc||"")}</small></td><td class="n">${d.u==null?'<span class="warn">brak</span>':d.u+(d.w===.5?" (½ szer.)":"")}</td><td class="n">${d.kg==null?'<span class="warn">brak</span>':d.kg.toLocaleString("pl-PL")+" kg"}</td><td class="n">${d.stock==null?"nie liczymy":d.stock}</td><td><small>${esc(d.src||"brak źródła")}</small>${d.est?'<br><span class="est">sprawdź</span>':""}</td><td><button data-ed="${esc(d.id)}">Edytuj</button></td></tr>`).join("")}</tbody></table></div>`}
/* ---------- widok: nauka ---------- */
function rLearn(){const M=model(),ps=Object.entries(M.both).map(([k,n])=>{const[a,b]=k.split("|");return{a:by("inserts",a),b:by("inserts",b),n,t:M.tog[k]||0}}).filter(x=>x.a&&x.b).sort((x,y)=>y.t/y.n*Math.min(3,y.n)-x.t/x.n*Math.min(3,x.n)).slice(0,14);
  $("#v-nauka").innerHTML=`<div class="top"><h2>Nauka</h2></div><div class="g2"><div class="pane"><div class="top"><h2>Podgrupy</h2><button data-eg="">Nowa podgrupa</button></div><p class="hint">„Konfiguruj” stara się trzymać wkłady z jednej podgrupy w tym samym casie.</p>${S.groups.map(g=>`<div class="row sep"><div><span class="dot" style="--g:${col(g.color)}"></span><b>${esc(g.name)}</b><br><small>${S.inserts.filter(i=>i.group===g.id).map(i=>esc(i.name)).join(", ")||"pusta"}</small></div><button data-eg="${esc(g.id)}">Edytuj</button></div>`).join("")}</div>
  <div class="pane"><h2>Konfiguracje do nauki</h2><p class="hint" style="margin:6px 0 10px">Program uczy się z zakończonych konfiguracji. Zaznacz te, które się sprawdziły.</p>${S.configs.map(c=>`<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" data-learn="${esc(c.id)}" ${c.done?"checked":""}><span>${esc(c.name)} <small>${pl(c.cases.filter(k=>k.items.length).length,"ułożony case","ułożone case'y","ułożonych case'ów")}</small></span></label>`).join("")||'<p class="hint">Brak konfiguracji.</p>'}</div></div>
  <div class="pane" style="margin-top:20px"><h2>Co zwykle jeździ razem</h2>${ps.length?`<div class="bars">${ps.map(x=>`<div class="row"><span>${x.a===x.b?`2× ${esc(x.a.name)}`:`${esc(x.a.name)} i ${esc(x.b.name)}`}</span><span class="pc">${x.t} z ${x.n}</span><div class="meter"><i style="width:${x.t/x.n*100}%"></i></div></div>`).join("")}</div><p class="hint">Liczba konfiguracji, w których oba wkłady stały w tym samym casie, z tych, w których oba były ułożone.</p>`:`<p class="hint">Jeszcze nic. Zakończ pierwszą konfigurację, a pojawią się tu pary wkładów.</p>`}</div>`}

/* ---------- PDF ---------- */
function pages(parts){
  const c=cfg(),out=[],P=Draw.PRINT,X=ctx(),K=set().showKg,d=new Date().toLocaleDateString("pl-PL");let g,y;
  const all=c.cases.map(k=>({k,s:cs(k)})),kg=all.reduce((a,x)=>a+x.s.kg,0),miss=all.some(x=>x.s.miss);
  const page=t=>{g=new Draw.G();out.push(g);g.r(0,0,210,297,"#ffffff");g.t(c.name,14,20,8.5,"#111111",{b:"C",max:140});g.t(t+(evTxt(c)?", "+evTxt(c):""),14,27,4.2,"#444444",{max:135});g.i("img/logo.png",196-31.2,10,31.2,12);g.t(d,196,27,4,"#444444",{a:"end"});g.l(14,31,196,31,"#e30613",.8);y=40};
  if(parts!=="draw"){
    page("Lista wkładów");
    const e=c.event||{},wrap=t=>{const o=[];for(const p of t.split("\n")){let l="";for(const w of p.split(/\s+/)){if(l&&Draw.width(l+" "+w,4,"R")>180){o.push(l);l=w}else l=l?l+" "+w:w}if(l)o.push(l)}return o};
    const el=[...(e.person?["Odpowiada: "+e.person]:[]),...wrap(e.notes||"")];
    for(const l of el){if(y>280)page("Lista wkładów, ciąg dalszy");g.t(l,14,y,4,"#111111",{max:182});y+=5.6}if(el.length)y+=4;
    g.t(`${pl(c.cases.length,"case","case'y","case'ów")}, ${pl(all.reduce((a,x)=>a+x.k.items.length,0),"wkład","wkłady","wkładów")}${K?`, razem ${miss?"min. ":""}${f1(kg)} kg`:""}`,14,y,4.6,"#111111",{b:"B"});y+=9;
    for(const{k,s}of all){const l=its(k),need=12+Math.max(1,l.length)*10;if(y+need>284)page("Lista wkładów, ciąg dalszy");
      g.r(14,y-5.5,182,8,"#e6e6e6");g.t(cname(k),17,y,5.6,"#111111",{b:"C"});g.t(s.pct+"%",72,y,5,"#111111",{b:"B",a:"end"});if(K)g.t(kgs(s),193,y,4.2,"#111111",{b:"B",a:"end"});y+=8;
      if(!l.length){g.t("pusty",17,y,4,"#555555");y+=8}
      const vi=k.items.filter(x=>by("inserts",x.ins));l.forEach((i,n)=>{g.t(n+1+".",17,y,4.3,"#111111");g.t(i.name,25,y,4.3,"#111111",{b:"B",max:110});g.t(i.u+"U",150,y,4.3,"#111111",{b:"B",a:"end"});if(K)g.t(kgs(insKg(i)),193,y,4,"#111111",{a:"end"});g.t((i.rental?"Rental. ":"")+(vi[n].note?"W środku: "+vi[n].note+". ":"")+(i.front||[]).map(rowTxt).join(", "),25,y+4,3.1,"#555555",{max:165});y+=10});y+=5}
    if(c.tray.length){if(y+20+c.tray.length*6>284)page("Lista wkładów, ciąg dalszy");g.t("Nieułożone wkłady",14,y,5.6,"#111111",{b:"C"});y+=7;for(const x of c.tray){const i=by("inserts",x.ins);if(i){g.t(`${i.name}, ${i.u}U`,17,y,4.3,"#111111");y+=6}}}
    const RI=rentIns(c);if(RI.length){if(y+16+RI.length*6>284)page("Lista wkładów, ciąg dalszy");g.t("Wkłady z rentalu",14,y,5.6,"#111111",{b:"C"});y+=7;for(const x of RI){g.t(`${x.q}× ${x.i.name}${x.i.rentNote?", "+x.i.rentNote:""}`,17,y,4.3,"#111111",{max:175});y+=6}y+=5}
    const R=rent(c);if(R.length){if(y+16+R.length*6>284)page("Lista wkładów, ciąg dalszy");g.t("Brakuje w magazynie",14,y,5.6,"#111111",{b:"C"});y+=7;for(const x of R){g.t(`${x.q}× ${x.name}`,17,y,4.3,"#111111");y+=6}}
  }
  if(parts!=="list"){
    for(const sd of backPdf?["front","back"]:["front"]){
      const t="Układ graficzny, "+(sd==="front"?"przód":"tył"),k=.078,cw=Draw.CW*k;page(t);let x=14,rowH=0;
      for(const{k:q,s}of all){const T=typ(q),h=Draw.boxH(T)*k;if(x>150){x=14;y+=rowH+8;rowH=0}if(x===14&&y+h+8>288)page(t+", ciąg dalszy");
        const l=its(q),b=new Draw.G(),pos=Draw.box(b,P,T,l,X,0,0,sd);g.t(cname(q),x,y,5.6,"#111111",{b:"C"});g.t(`${s.pct}%${K?", "+kgs(s):""}`,x+Draw.width(cname(q),5.6,"C")+3,y,3.8,"#111111");g.add(b,x,y+3,k);
        l.forEach((i,n)=>{const m=y+3+(pos[n].y+pos[n].h/2)*k;g.l(x+cw,m,x+cw+2.5,m,"#777777",.2);g.t(`${n+1}. ${i.name}`,x+cw+3.5,m-.1,3.5,"#111111",{b:"B",max:38});g.t(i.u+"U"+(q.items.filter(x=>by("inserts",x.ins))[n].note?", "+q.items.filter(x=>by("inserts",x.ins))[n].note:i.full?", "+i.full:""),x+cw+3.5,m+2.8,2.6,"#444444",{max:38})});
        rowH=Math.max(rowH,h+3);x+=92}
      }
    page("Połączone moduły");const k=.058,gap=9;let row=[],rw=0;
    const flush=()=>{if(!row.length)return;const hh=Math.max(...row.map(b=>Math.max(...b.cols.map(o=>o.c.reduce((a,id)=>a+Draw.boxH(typ(c.cases.find(q=>q.id===id))),0)))))*k;if(y+hh>288)page("Połączone moduły, ciąg dalszy");let x=14;
      for(const b of row){for(const o of b.cols){let by0=y+hh;for(const id of o.c){const q=c.cases.find(q=>q.id===id),T=typ(q),e=new Draw.G();by0-=Draw.boxH(T)*k;Draw.box(e,P,T,its(q),X);g.add(e,x,by0,k);const lw=Draw.width(cname(q),4,"B")+3,cx=x+Draw.CW*k/2,cy=by0+Draw.boxH(T)*k/2;g.r(cx-lw/2,cy-3,lw,6,"#ffffff",1,"#111111",.25);g.t(cname(q),cx,cy+1.4,4,"#111111",{b:"B",a:"middle"})}x+=Draw.CW*k}x+=gap}
      g.l(14,y+hh+.4,196,y+hh+.4,"#111111",.6);y+=hh+16;row=[];rw=0};
    for(const b0 of c.blocks)for(let i=0;i<b0.cols.length;i+=5){const b={cols:b0.cols.slice(i,i+5)},w=b.cols.length*Draw.CW*k;if(rw+w>182.5)flush();row.push(b);rw+=w+gap}flush();
  }
  out.forEach((g,i)=>g.t(`Strona ${i+1} z ${out.length}`,196,293,3,"#555555",{a:"end"}));return out;
}
let fonts=null,logo=null;
async function b64(u){if(LOC)return LOC.files[u].split(",")[1];const r=await fetch(u);if(!r.ok)throw new Error("Nie wczytano kroju pisma");const a=new Uint8Array(await r.arrayBuffer());let s="";for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)}
async function makePdf(parts){
  fonts??=await Promise.all([["Inter-Regular","Inter",400],["Inter-SemiBold","Inter",600],["InterDisplay-Bold","InterDisplay",700]].map(async([f,n,w])=>[f+".ttf",n,w,await b64("fonts/"+f+".ttf")]));
  logo??="data:image/png;base64,"+await b64("img/logo.png");
  const doc=new jspdf.jsPDF({unit:"mm",format:"a4",compress:true});for(const[f,n,w,d]of fonts){doc.addFileToVFS(f,d);doc.addFont(f,n,"normal",w)}
  doc.setProperties({title:cfg().name});pages(parts).forEach((g,i)=>{if(i)doc.addPage();Draw.pdf(doc,g,()=>logo)});return doc}
const slug=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ł/g,"l").replace(/Ł/g,"L").replace(/[^\w]+/g,"-").replace(/^-|-$/g,"")||"projekt";
async function save(name,blob){if(!dl)return toast("Pobieranie nie działa w tym widoku.");try{await dl.save({filename:name,data:blob});return true}catch(e){toast("Plik nie został zapisany.")}}
function rPrint(){const c=cfg(),e=$("#v-wydruk");if(!c){e.innerHTML='<div class="empty">Najpierw utwórz konfigurację.</div>';return}
  e.innerHTML=`<div class="top"><h2>Wydruk</h2></div><div class="act"><button class="pri" data-pdf="all">Pobierz cały PDF</button><button data-pdf="list">Tylko lista</button><button data-pdf="draw">Tylko rysunki</button></div><label style="display:flex;gap:8px;align-items:center;margin-top:12px;min-height:44px"><input type="checkbox" id="backPdf" ${backPdf?"checked":""}> Dodaj rysunki case'ów z tyłu</label><p class="hint">Projekt zapisuje się sam i czeka na liście u góry. Żeby ktoś mógł go dalej edytować na swoim komputerze, użyj u góry przycisku „Zapisz plik”.</p><div class="pages">${pages("all").map((g,i)=>`<div>${Draw.svg(g,210,297,"Strona "+(i+1),u=>LOC?LOC.files[u]:u)}</div>`).join("")}</div>`}

/* ---------- import magazynu ---------- */
const norm=t=>String(t??"").toLowerCase().replace(/\s+/g," ").trim();
const RACK=["wzmacniacze","rack","rozdzielnie","case"],CMAP={wzmacniacze:"amp",rack:"mix",rozdzielnie:"pwr",case:"rf"};
function plan(rows){
  const hi=rows.findIndex(r=>r.some(c=>norm(c)==="sprzęt")&&r.some(c=>norm(c)==="na stanie"));if(hi<0)throw new Error("Nie widzę w pliku kolumn „Sprzęt” i „Na stanie”.");
  const h=rows[hi].map(norm),a=h.indexOf("sprzęt"),b=h.indexOf("na stanie"),k=h.indexOf("kategoria"),M=new Map();
  for(const r of rows.slice(hi+1)){const n=norm(r[a]);if(!n||String(r[b]??"").trim()===""||!Number.isFinite(+r[b]))continue;const o=M.get(n);if(o)o.q+=+r[b];else M.set(n,{name:String(r[a]).replace(/\s+/g," ").trim(),q:+r[b],cat:norm(r[k])})}
  if(!M.size)throw new Error("W pliku nie ma pozycji z ilościami.");
  const upd=[],gone=[],used=new Set();let same=0;
  for(const d of S.devices){const n=norm(d.mag);if(!n)continue;const o=M.get(n);if(!o){gone.push(d);continue}used.add(n);const v=Math.floor(o.q/(d.per||1));v===d.stock?same++:upd.push({id:d.id,name:d.name,old:d.stock,v,q:o.q,per:d.per||1})}
  return{total:M.size,upd,same,gone:gone.map(d=>d.name),neu:[...M].filter(([n,o])=>!used.has(n)&&RACK.includes(o.cat)).map(([,o])=>({...o,on:false}))}}
async function importMag(f){try{draft=plan(await Sheet.read(f));dlgKind="mag";back=$("[data-mag]");rDlg()}catch(e){toast(/[ąęłśżźćńó„]|plik/i.test(e.message||"")?e.message:"Nie udało się odczytać pliku. Zapisz go jako .xlsx albo .csv.")}}

/* ---------- wszystkie dane w pliku ---------- */
const NAMES={devices:"Sprzęt",casetypes:"Case'y",inserts:"Wkłady",groups:"Podgrupy",configs:"Projekty",settings:"Ustawienia"};
const day=t=>new Date(t).toLocaleString("pl-PL",{day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"});
function rData(){const c=lastCopy();
  $("#v-dane").innerHTML=`<div class="top"><h2>Dane</h2></div><div class="g2"><div class="pane"><h3>Kopia i przenoszenie</h3><p style="margin:8px 0">Jeden plik zawiera wszystko: projekty, wkłady, case'y, sprzęt i podgrupy. Służy jako kopia zapasowa i do przeniesienia danych na drugi komputer.</p><div class="act"><button class="pri" data-exp>Zapisz dane do pliku</button><button data-imp>Wczytaj dane z pliku</button><input type="file" id="datF" accept=".json,application/json" hidden></div>${LOC&&!net?`<p class="hint" style="margin-top:10px">${c?"Ostatnia kopia: "+day(c)+".":"Nie ma jeszcze żadnej kopii z tego komputera."}</p>`:""}</div>
  <div class="pane"><h3>Jak działa wczytywanie</h3><p style="margin:8px 0">Dane z pliku łączą się z tymi, które już tu są. Jeśli coś zmieniono w obu miejscach, zostaje nowsza wersja. Przed zapisem zobaczysz listę zmian.</p>${net?`<p>Dane są we wspólnej bazie i widzą je wszyscy zalogowani. Zmiany innych osób pojawiają się same, zwykle w ciągu pół minuty. Jeśli dwie osoby zmienią naraz układ tego samego projektu, zostaje wersja zapisana później.</p>`:LOC?`<p>Dane są zapisane na tym komputerze, w przeglądarce, w której otwierasz aplikację. Otwieraj ją zawsze w tej samej. Wyczyszczenie danych przeglądarki usunie też projekty, dlatego rób kopię.</p>`:""}</div></div>`}
async function inline(l){let bad=0;for(const i of l)if(/^\/_blob\//.test(i.photo||""))try{const m=await createImageBitmap(await(await fetch(i.photo)).blob()),s=Math.min(1,800/Math.max(m.width,m.height)),c=document.createElement("canvas");c.width=m.width*s;c.height=m.height*s;c.getContext("2d").drawImage(m,0,0,c.width,c.height);i.photo=c.toDataURL("image/jpeg",.72)}catch(e){bad++;i.photo=""}return bad}
async function exportAll(){const data={};for(const c of COLS)data[c]=copy(S[c]);
  /* zdjęcia dodane w wersji internetowej wkładamy do pliku, żeby działały na innym komputerze */
  const bad=await inline(data.inserts);
  const n=new Date(),z=x=>String(x).padStart(2,"0");
  if(!await save(`Gang-Case-dane-${n.getFullYear()}-${z(n.getMonth()+1)}-${z(n.getDate())}.json`,new Blob([JSON.stringify({app:"gang-case-dane",v:1,when:Date.now(),data,gone:db?.gone?await db.gone():{}})],{type:"application/json"})))return;
  if(LOC&&!net){try{localStorage.setItem("gang.copy",Date.now())}catch(e){}render()}if(bad)toast(`Plik zapisany, ale bez ${pl(bad,"zdjęcia","zdjęć","zdjęć")}.`)}
const okId=v=>typeof v==="string"&&/^[\w-]{1,64}$/.test(v),str=v=>String(v??"").slice(0,4000),nn=v=>v==null||v===""||!Number.isFinite(+v)?null:+v;
/* plik mógł być zmieniony ręcznie, więc bierzemy tylko znane pola i właściwe typy */
function clean(c,o){if(!o||!okId(o.id))return null;const T=(...k)=>Object.fromEntries(k.map(x=>[x,str(o[x])])),b={id:o.id,mod:nn(o.mod)||0};
  const rows=a=>(Array.isArray(a)?a:[]).map(r=>({dev:okId(r?.dev)?r.dev:"",n:Math.max(1,Math.round(+r?.n||1)),text:str(r?.text)}));
  if(c==="devices")return{...b,...T("name","cat","face","src","desc","mag"),u:nn(o.u),kg:nn(o.kg),stock:nn(o.stock),w:+o.w===.5?.5:1,est:!!o.est,per:Math.max(1,Math.round(+o.per||1))};
  if(c==="inserts")return{...b,...T("name","full","group","note","rentNote"),photo:/^data:/.test(o.photo||"")?String(o.photo):str(o.photo),u:Math.max(1,Math.min(20,Math.round(+o.u||1))),qty:Math.max(0,Math.round(+o.qty||0)),kg:nn(o.kg),rental:!!o.rental,front:rows(o.front),back:rows(o.back)};
  if(c==="casetypes")return+o.outH>0&&+o.inH>0?{...b,...T("name"),outH:+o.outH,inH:+o.inH,qty:Math.max(0,Math.round(+o.qty||0)),emptyKg:nn(o.emptyKg),maxKg:nn(o.maxKg),est:!!o.est}:null;
  if(c==="groups")return{...b,...T("name"),color:col(o.color)};
  if(c==="settings")return{...b,uMm:nn(o.uMm)||45,foot:nn(o.foot)??32,grid:nn(o.grid)||42.4,shellKg:nn(o.shellKg)??4,shellKgU:nn(o.shellKgU)??.6,showKg:!!o.showKg,est:!!o.est};
  if(!Array.isArray(o.cases)||!Array.isArray(o.tray))return null;
  const it=a=>(Array.isArray(a)?a:[]).filter(x=>okId(x?.id)&&okId(x.ins)).map(x=>({id:x.id,ins:x.ins,...(x.note?{note:str(x.note)}:{})}));
  return{...b,...T("name"),done:!!o.done,...(o.event&&typeof o.event==="object"?{event:Object.fromEntries(EV.map(k=>[k,str(o.event[k])]))}:{}),updated:nn(o.updated)||0,tray:it(o.tray),cases:o.cases.filter(k=>okId(k?.id)&&okId(k.type)).map(k=>({id:k.id,type:k.type,num:Math.round(+k.num||1),lock:!!k.lock,items:it(k.items)})),blocks:(Array.isArray(o.blocks)?o.blocks:[]).map(q=>({cols:(Array.isArray(q?.cols)?q.cols:[]).map(x=>({c:(Array.isArray(x?.c)?x.c:[]).filter(okId)}))}))}}
const same=(c,a,b)=>{const f=o=>{const x=clean(c,o);delete x.mod;delete x.updated;return JSON.stringify(x)};return f(a)===f(b)};
/* Plik projektu .gangcase: projekt i opisy wszystkiego, co w nim użyte, żeby otworzył się na komputerze z inną biblioteką. */
const PART=["devices","groups","casetypes","inserts"];
async function saveProj(){const c=cfg();if(!c)return;const n=count(c),I=S.inserts.filter(i=>n[i.id]),D=new Set(I.flatMap(i=>[...(i.front||[]),...(i.back||[])].map(r=>r.dev))),X=copy({inserts:I,devices:S.devices.filter(x=>D.has(x.id)),groups:S.groups.filter(g=>I.some(i=>i.group===g.id)),casetypes:S.casetypes.filter(t=>c.cases.some(k=>k.type===t.id))}),bad=await inline(X.inserts);
  /* wersja internetowa może zapisać tylko znane rozszerzenia, stąd końcówka .json */
  if(await save(slug(c.name)+(LOC?".gangcase":".gangcase.json"),new Blob([JSON.stringify({app:"gang-case",v:3,when:Date.now(),config:c,...X})],{type:"application/json"})))toast(bad?`Plik zapisany, ale bez ${pl(bad,"zdjęcia","zdjęć","zdjęć")}.`:"Plik projektu zapisany. Możesz go wysłać dalej.")}
async function readFile(f){if(!can("configs"))return deny();let j;try{j=JSON.parse(await f.text())}catch(e){return toast("To nie jest plik projektu z tej aplikacji.")}
  if(j?.app==="gang-case-dane")return readData(f);
  const c=j?.app==="gang-case"&&clean("configs",j.config);if(!c)return toast("To nie jest plik projektu z tej aplikacji.");
  const d={c,when:nn(j.when),old:by("configs",c.id)?copy(by("configs",c.id)):null,how:"new",add:[],upd:[],kept:[]};
  for(const k of PART)for(const r of Array.isArray(j[k])?j[k]:[]){const o=clean(k,r);if(!o)continue;const l=by(k,o.id);if(!l)d.add.push([k,o]);else if(!same(k,l,o))(o.mod>(l.mod||0)?d.upd:d.kept).push([k,o])}
  const has=(k,id)=>by(k,id)||d.add.some(x=>x[0]===k&&x[1].id===id);
  if(c.cases.some(k=>!has("casetypes",k.type))||[...c.tray,...c.cases.flatMap(k=>k.items)].some(x=>!has("inserts",x.ins)))return toast("Plik jest niepełny, brakuje w nim opisu wkładów albo case'ów.");
  if(d.old)d.how=same("configs",d.old,c)?"same":c.updated>=(d.old.updated||0)?"over":"copy";
  draft=d;dlgKind="proj";back=$("#cfgOpen");rDlg()}
function openProj(d){for(const[k,o]of d.add)put(k,o,true,true);for(const[k,o]of d.upd)if(can(k))put(k,o,true);let c=d.c;
  if(d.how==="copy"){const m={},n=v=>m[v]??=uid(),it=a=>a.map(x=>({...x,id:n(x.id)}));c={...c,id:uid(),name:c.name+" (z pliku)",done:false,updated:Date.now(),tray:it(c.tray),cases:c.cases.map(k=>({...k,id:n(k.id),items:it(k.items)})),blocks:c.blocks.map(b=>({cols:b.cols.map(o=>({c:o.c.map(n)}))}))}}
  undo.length=0;why={};sel=null;cur=c.id;if(d.how!=="same"){if(d.how==="over"&&d.old)undo.push(d.old);tidy(c);put("configs",c,d.how!=="copy")}
  try{localStorage.setItem("gang.cur",cur)}catch(e){}location.hash="konfiguracja";toast(`Otwarty projekt: ${c.name}.`)}
async function readData(f){if(!can("devices"))return deny();try{const j=JSON.parse(await f.text());if(j.app==="gang-case")return readFile(f);if(j.app!=="gang-case-dane"||!j.data)throw 0;
    const mine=db?.gone?await db.gone():{},d={when:nn(j.when),add:[],upd:[],del:[],kept:[],cut:[],same:0};
    for(const c of COLS)for(const r of Array.isArray(j.data[c])?j.data[c]:[]){const o=clean(c,r);if(!o)continue;const l=by(c,o.id);
      if(!l)(mine[c+"/"+o.id]||0)>o.mod?d.cut.push([c,o]):d.add.push([c,o]);else if(same(c,l,o))d.same++;else(o.mod>(l.mod||0)?d.upd:d.kept).push([c,o])}
    for(const k in j.gone||{}){const[c,id]=k.split("/"),l=COLS.includes(c)&&by(c,id);if(l&&+j.gone[k]>(l.mod||0))d.del.push([c,l])}
    draft=d;dlgKind="dat";back=$("[data-imp]");rDlg()}catch(e){toast("To nie jest plik z danymi tej aplikacji.")}}

/* ---------- okna edycji ---------- */
const DEF={ins:()=>({id:uid(),name:"",full:"",u:3,qty:1,group:S.groups[0]?.id||"",front:[{dev:"",n:1,text:""}],back:[],photo:"",note:"",kg:null,rental:false,rentNote:""}),ct:()=>({id:uid(),name:"",outH:900,inH:722,qty:1,emptyKg:null,maxKg:null,est:false}),dev:()=>({id:uid(),name:"",cat:"other",u:1,kg:null,w:1,stock:1,face:"",src:"",desc:"",est:false,mag:"",per:1}),grp:()=>({id:uid(),name:"",color:"#7a6bd1"}),set,cfg:()=>({name:"",place:"",from:"",to:"",person:"",notes:"",n:Object.fromEntries(S.casetypes.map(t=>[t.id,0]))})};
const COL={ins:"inserts",ct:"casetypes",dev:"devices",grp:"groups"};
let back=null;
function open(kind,id){back=document.activeElement;dlgKind=kind;draft=id?copy(by(COL[kind],id)):DEF[kind]();draft._new=!id;rDlg();$("#dlg [name]")?.focus()}
function close(){draft=null;$("#dlg").classList.remove("on");$("#dlg").innerHTML="";back?.focus?.()}
const inp=(k,l,t="text",x="")=>`<label>${l}<input id="d-${k}" name="${k}" ${t==="num"?'inputmode="decimal"':""} value="${esc(draft[k]??"")}" ${x}></label>`;
function rDlg(){const d=draft,opt=(v,t,s)=>`<option value="${esc(v)}" ${v===s?"selected":""}>${esc(t)}</option>`;let t="",h="";
  if(dlgKind==="ins"){t=d._new?"Nowy wkład":"Wkład "+d.name;
    const dl2=S.devices.slice().sort((a,b)=>a.name.localeCompare(b.name,"pl")),part=(s,l)=>{const u=usedU(d[s]);return`<div><h3>${l} <small class="${u>d.u?"warn":""}">${u} z ${d.u}U</small></h3><p class="hint" style="margin:2px 0 8px">Od góry do dołu.</p>${d[s].map((r,i)=>`<div class="pr"><select data-r="${s}:${i}" data-k="dev" aria-label="Urządzenie">${opt("","Własny opis",r.dev)}${dl2.map(x=>opt(x.id,x.name+(x.u?` (${x.u}U)`:""),r.dev)).join("")}</select><input data-r="${s}:${i}" data-k="n" inputmode="numeric" aria-label="Ilość obok siebie" value="${r.n||1}"><input data-r="${s}:${i}" data-k="text" placeholder="Dopisek" aria-label="Dopisek" value="${esc(r.text||"")}"><button type="button" class="i q" data-dr="${s}:${i}" aria-label="Usuń pozycję">✕</button></div>`).join("")}<button type="button" data-ar="${s}">Dodaj pozycję</button></div>`};
    h=`<div class="g4">${inp("name","Własna nazwa","","required")}${inp("full","Zawartość w skrócie")}</div><div class="g4">${inp("u","Wysokość (U)","num")}${inp("qty","Ile macie sztuk","num")}<label>Podgrupa<select id="d-group" name="group">${opt("","brak",d.group||"")}${S.groups.map(g=>opt(g.id,g.name,d.group)).join("")}</select></label>${inp("kg","Waga (puste: policz)","num")}</div><div id="prev">${insSvg(d,"front")}</div><label class="ck"><input type="checkbox" id="d-rental" name="rental" ${d.rental?"checked":""}> Wkład z rentalu (nie liczy się do naszego magazynu)</label>${d.rental?inp("rentNote","Od kogo i do kiedy"):""}${part("front","Przód")}${part("back","Tył")}${inp("note","Uwagi")}${assets||LOC?`<label>Zdjęcie<input type="file" id="photo" accept="image/*"></label>`:""}${img(d.photo)?`<img src="${img(d.photo)}" alt="" style="max-height:120px;justify-self:start;max-width:100%">`:""}`}
  if(dlgKind==="ct"){t=d._new?"Nowy typ case'a":"Case "+d.name;h=`<div class="g4">${inp("name","Nazwa","","required")}${inp("qty","Ile macie sztuk","num")}${inp("outH","Wysokość z nazwy (mm)","num")}${inp("inH","Wnętrze (mm)","num")}${inp("emptyKg","Pusty (kg)","num")}${inp("maxKg","Limit wagi (kg)","num")}</div><label class="ck"><input type="checkbox" id="d-est" name="est" ${d.est?"checked":""}> Waga do sprawdzenia</label>`}
  if(dlgKind==="set"){t="Wysokość i waga wkładu";h=`<div class="g4">${inp("uMm","Wysokość jednego U (mm)","num")}${inp("foot","Obudowa i nóżki (mm)","num")}${inp("grid","Szyny co (mm)","num")}${inp("shellKg","Waga obudowy (kg)","num")}${inp("shellKgU","Dodatkowo na każde U (kg)","num")}</div><label class="ck"><input type="checkbox" id="d-showKg" name="showKg" ${d.showKg?"checked":""}> Pokazuj wagę w konfiguratorze i raporcie</label><label class="ck"><input type="checkbox" id="d-est" name="est" ${d.est?"checked":""}> Waga do sprawdzenia</label>`}
  if(dlgKind==="dev"){t=d._new?"Nowe urządzenie":d.name;h=`${inp("name","Nazwa","","required")}<div class="g4"><label>Kategoria<select id="d-cat" name="cat">${Object.entries(CATS).map(([k,v])=>opt(k,v,d.cat)).join("")}</select></label>${inp("u","Wysokość (U)","num")}${inp("kg","Waga (kg)","num")}${inp("stock","Sztuk w magazynie","num")}<label>Szerokość<select id="d-w" name="w">${opt("1","pełna 19\"",String(d.w))}${opt("0.5","pół racka",String(d.w))}</select></label></div>${inp("desc","Opis")}${inp("src","Skąd dane")}<div class="g4">${inp("mag","Nazwa w pliku magazynu")}${inp("per","Ile sztuk z pliku to jedno urządzenie","num")}</div><label class="ck"><input type="checkbox" id="d-est" name="est" ${d.est?"checked":""}> Do sprawdzenia</label>`}
  if(dlgKind==="grp"){t=d._new?"Nowa podgrupa":"Podgrupa "+d.name;h=`<div class="g4">${inp("name","Nazwa","","required")}<label>Kolor<input type="color" id="d-color" name="color" value="${col(d.color)}"></label></div>${S.inserts.map(i=>`<label class="ck"><input type="checkbox" data-m="${esc(i.id)}" ${(d.m?d.m.includes(i.id):i.group===d.id)?"checked":""}> ${esc(i.name)}</label>`).join("")}`}
  if(dlgKind==="cfg"){t=can("configs")?"Nowa konfiguracja":"Nowy event";h=`${inp("name","Nazwa, na przykład miejsce i artysta","","required")}${evInp()}<div class="g4"${can("configs")?"":" hidden"}>${S.casetypes.map(c=>`<label>Case'y ${esc(c.name)} (macie ${c.qty})<input data-n="${esc(c.id)}" id="n-${esc(c.id)}" inputmode="numeric" value="${d.n[c.id]||0}"></label>`).join("")}</div>`}
  if(dlgKind==="ev"){t="Dane eventu";h=`${inp("name","Nazwa, na przykład miejsce i artysta","","required")}${evInp()}`}
  if(dlgKind==="mag"){t="Import magazynu";h=`<p>W pliku jest ${pl(d.total,"pozycja","pozycje","pozycji")}. Bez zmian zostaje ${pl(d.same,"urządzenie","urządzenia","urządzeń")} rackowych.</p>
    <h3>Zmiany ilości</h3>${d.upd.length?`<table><thead><tr><th>Urządzenie</th><th class="n">Było</th><th class="n">Będzie</th></tr></thead><tbody>${d.upd.map(x=>`<tr><td>${esc(x.name)}${x.per>1?`<br><small>${x.q} w pliku, ${x.per} to jedno urządzenie</small>`:""}</td><td class="n">${x.old??"brak"}</td><td class="n"><b>${x.v}</b></td></tr>`).join("")}</tbody></table>`:'<p class="hint">Ilości w aplikacji zgadzają się z plikiem.</p>'}
    ${d.gone.length?`<h3>Nie ma ich w pliku</h3><p class="hint">Ich ilości zostają bez zmian: ${d.gone.map(esc).join(", ")}.</p>`:""}
    ${d.neu.length?`<h3>Nowe pozycje rackowe</h3><p class="hint">Zaznacz te, które chcesz dodać do sprzętu. Wysokość U i wagę uzupełnisz potem.</p>${d.neu.map((x,i)=>`<label class="ck"><input type="checkbox" data-neu="${i}" ${x.on?"checked":""}> ${esc(x.name)} <small>${x.q} szt.</small></label>`).join("")}`:""}`}
  if(dlgKind==="proj"){t=d.c.name||"Projekt";const l=(a,q)=>a.length?`<li>${q} ${a.map(x=>esc(x[1].name)).join(", ")}</li>`:"",r=(v,a,b)=>`<label class="ck"><input type="radio" name="how" value="${v}" ${d.how===v?"checked":""}> <span>${a}<br><small>${b}</small></span></label>`;
    h=`<p>${pl(d.c.cases.length,"case","case'y","case'ów")}, ${pl(Object.values(count(d.c)).reduce((a,b)=>a+b,0),"wkład","wkłady","wkładów")}.${d.when?" Plik z "+day(d.when)+".":""}</p>
    ${d.how==="same"?"<p>Masz już dokładnie tę wersję projektu.</p>":d.old?`<h3>Masz już ten projekt</h3><p class="hint">Twoja wersja: ${day(d.old.updated||0)}. Wersja z pliku: ${day(d.c.updated||0)}.</p>${d.c.updated<(d.old.updated||0)?'<p class="warn">Twoja wersja jest nowsza niż ta w pliku.</p>':""}${r("over","Zastąp moją wersję wersją z pliku","Do poprzedniej wrócisz przyciskiem „Cofnij”, dopóki nie zamkniesz aplikacji.")}${r("copy","Dodaj obok jako osobny projekt","Zostaną obie wersje.")}`:""}
    ${d.add.length+d.upd.length+d.kept.length?`<h3>Opisy wkładów, sprzętu i case'ów</h3><ul class="warns">${l(d.add,"Dojdą do biblioteki:")}${l(d.upd,"Zmienią się na nowsze z pliku:")}${l(d.kept,"Różnią się od pliku, zostaje Twoja wersja:")}</ul>`:""}`}
  if(dlgKind==="dat"){t="Wczytanie danych";const l=(a,q,z)=>a.length?`<h3>${q}</h3>${z?`<p class="hint">${z}</p>`:""}<ul class="warns">${COLS.map(c=>[c,a.filter(x=>x[0]===c)]).filter(x=>x[1].length).map(([c,v])=>`<li>${NAMES[c]}: ${v.map(x=>esc(x[1].name||"wysokość i waga wkładu")).join(", ")}</li>`).join("")}</ul>`:"";
    h=`<p>${d.when?"Plik z "+day(d.when)+". ":""}Takich samych pozycji: ${d.same}.</p>${d.add.length+d.upd.length+d.del.length?"":"<p>W pliku nie ma nic nowszego niż tutaj.</p>"}${l(d.add,"Dojdą")}${l(d.upd,"Zmienią się na wersję z pliku","W pliku są nowsze.")}${l(d.del,"Zostaną usunięte","Na drugim komputerze zostały skasowane.")}${l(d.kept,"Zostają bez zmian","Wersja na tym komputerze jest nowsza albo tak samo stara.")}${l(d.cut,"Nie wrócą","Zostały skasowane na tym komputerze.")}`}
  $("#dlg").innerHTML=`<form class="f"><h2 id="dlgT">${esc(t)}</h2>${h}<div class="act"><button class="pri">${dlgKind==="cfg"?"Utwórz":dlgKind==="mag"||dlgKind==="dat"?"Zastosuj":dlgKind==="proj"?"Otwórz projekt":"Zapisz"}</button><button type="button" data-x>Anuluj</button>${COL[dlgKind]&&!d._new?`<button type="button" class="q" data-del style="margin-left:auto">Usuń</button>`:""}</div></form>`;$("#dlg").classList.add("on");
}
const NUL=["emptyKg","maxKg","stock"],keep=()=>S.inserts.filter(i=>i.group===draft.id).map(i=>i.id);
$("#dlg").addEventListener("input",e=>{const t=e.target,k=t.dataset.k,d=draft;if(!d)return;
  if(t.dataset.r){const[s,i]=t.dataset.r.split(":");d[s][i][k]=k==="n"?Math.max(1,Math.round(num(t.value,1))):t.value;if(k==="dev"){const x=dev(t.value);d[s][i].n=x?.w===.5?2:1;rDlg();$(`[data-r="${s}:${i}"][data-k=dev]`).focus()}else $("#prev").innerHTML=insSvg(d,"front")}
  else if(t.dataset.neu)d.neu[t.dataset.neu].on=t.checked;
  else if(t.dataset.n)d.n[t.dataset.n]=Math.max(0,Math.min(30,Math.round(num(t.value))));
  else if(t.dataset.m){d.m??=keep();d.m=t.checked?[...d.m,t.dataset.m]:d.m.filter(x=>x!==t.dataset.m)}
  else if(t.name){d[t.name]=t.type==="checkbox"?t.checked:t.value;if(t.name==="rental"){rDlg();$("#d-rental").focus()}else if(dlgKind==="ins"&&t.name==="u"){const v=copy(d);v.u=Math.max(1,Math.min(20,Math.round(num(d.u,1))));$("#prev").innerHTML=insSvg(v,"front")}}});
$("#dlg").addEventListener("change",async e=>{if(e.target.id!=="photo")return;const f=e.target.files[0];if(!f||!(assets||LOC))return;toast("Dodaję zdjęcie…");
  try{const m=await createImageBitmap(f),s=Math.min(1,(LOC?800:1200)/Math.max(m.width,m.height)),c=document.createElement("canvas");c.width=m.width*s;c.height=m.height*s;c.getContext("2d").drawImage(m,0,0,c.width,c.height);const ph=LOC?c.toDataURL("image/jpeg",.72):"/_blob/"+(await assets.upload(await new Promise(r=>c.toBlob(r,"image/jpeg",.82)))).id;if(draft){draft.photo=ph;rDlg();toast("Zdjęcie dodane.")}}catch(x){toast("Nie udało się dodać zdjęcia. Spróbuj z plikiem JPG lub PNG.")}});
$("#dlg").addEventListener("click",e=>{const b=e.target.closest("button"),d=draft;if(e.target.id==="dlg"||b?.hasAttribute("data-x"))return close();if(!b)return;
  if(b.dataset.ar){d[b.dataset.ar].push({dev:"",n:1,text:""});rDlg()}
  else if(b.dataset.dr){const[s,i]=b.dataset.dr.split(":");d[s].splice(i,1);rDlg()}
  else if(b.hasAttribute("data-del")){const u=dlgKind==="ins"?S.configs.filter(c=>count(c)[d.id]).map(c=>c.name):dlgKind==="ct"?S.configs.filter(c=>c.cases.some(k=>k.type===d.id)).map(c=>c.name):dlgKind==="dev"?S.inserts.filter(i=>[...(i.front||[]),...(i.back||[])].some(r=>r.dev===d.id)).map(i=>i.name):[];
    if(u.length)return toast("Nie można usunąć, używają tego: "+u.join(", "));if(!b.dataset.ok){b.dataset.ok=1;b.textContent="Na pewno usunąć?";return}
    if(dlgKind==="grp")for(const i of S.inserts.filter(i=>i.group===d.id))put("inserts",{...i,group:""});drop(COL[dlgKind],d.id);close();render()}});
$("#dlg").addEventListener("submit",e=>{e.preventDefault();const d=draft,k=dlgKind;delete d._new;if("name"in d&&k!=="set"){d.name=d.name.trim();if(!d.name)return toast("Podaj nazwę.")}
  if((k==="cfg"||k==="ev")&&d.from&&d.to&&d.to<d.from)return toast("Data „Do” jest wcześniejsza niż „Od”.");
  if(k==="ev"){const o=cfg();if(o)put("configs",{...copy(o),name:d.name,event:evOf(d),updated:Date.now()},false,can("event"))}
  if(k==="cfg"){const c={id:uid(),name:d.name,event:evOf(d),done:false,updated:Date.now(),tray:[],cases:[],blocks:[]};for(const t of S.casetypes)for(let n=1;n<=(d.n[t.id]||0);n++)c.cases.push({id:uid(),type:t.id,num:n,lock:false,items:[]});tidy(c);cur=c.id;undo.length=0;why={};put("configs",c,false,can("event"));location.hash="konfiguracja"}
  if(k==="ins"){d.u=Math.max(1,Math.min(20,Math.round(num(d.u,1))));d.qty=Math.max(0,Math.round(num(d.qty)));d.kg=nul(d.kg??"");for(const s of["front","back"]){d[s]=d[s].filter(r=>r.dev||r.text);if(usedU(d[s])>d.u)return toast(`${s==="front"?"Przód":"Tył"} ma więcej niż ${d.u}U.`)}put("inserts",d)}
  if(k==="ct"){d.outH=Math.max(100,num(d.outH,900));d.inH=num(d.inH);if(d.inH<=0||d.inH>d.outH)return toast("Podaj wnętrze mniejsze niż wysokość z nazwy.");d.qty=Math.round(num(d.qty));for(const x of["emptyKg","maxKg"])d[x]=nul(d[x]??"");put("casetypes",d)}
  if(k==="set"){for(const x of["uMm","foot","grid","shellKg","shellKgU"])d[x]=Math.max(0,num(d[x]));if(d.uMm<10||d.grid<1)return toast("Wysokość U i odstęp szyn muszą być większe od zera.");delete d.shell;put("settings",d)}
  if(k==="dev"){d.u=nul(d.u??"");if(d.u!=null)d.u=Math.max(1,Math.round(d.u));d.kg=nul(d.kg??"");d.stock=nul(d.stock??"");d.w=num(d.w,1);d.per=Math.max(1,Math.round(num(d.per,1)));d.mag=(d.mag||"").trim();put("devices",d)}
  if(k==="proj")openProj(d);
  if(k==="dat"){for(const[c,o]of[...d.add,...d.upd]){if(c==="configs"){const m=o.mod;tidy(o);o.mod=m}put(c,o,true)}for(const[c,o]of d.del)drop(c,o.id);undo.length=0;why={};toast("Dane wczytane.")}
  if(k==="mag"){for(const x of d.upd){const o=by("devices",x.id);if(o)put("devices",{...o,stock:x.v})}const l=d.neu.filter(x=>x.on);for(const x of l)put("devices",{id:uid(),name:x.name,cat:CMAP[x.cat]||"other",u:null,kg:null,w:1,stock:x.q,face:"",src:"magazyn",desc:"Dodane z pliku magazynu.",est:true,mag:x.name,per:1});toast(`Zmienione ilości: ${d.upd.length}, dodane urządzenia: ${l.length}.`)}
  if(k==="grp"){const m=d.m||keep();delete d.m;put("groups",d);for(const i of S.inserts){const y=m.includes(i.id);if(y&&i.group!==d.id)put("inserts",{...i,group:d.id});else if(!y&&i.group===d.id)put("inserts",{...i,group:""})}}
  close();render()});

/* ---------- zdarzenia ---------- */
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(draft)close();else shutFit(true)}if((e.key==="Enter"||e.key===" ")&&e.target.classList?.contains("hit")){e.preventDefault();e.target.click()}
  if(e.key==="z"&&(e.ctrlKey||e.metaKey)&&!e.target.closest("input,textarea,select")&&!draft){e.preventDefault();doUndo()}});
function doUndo(){if(!can("configs"))return deny();const p=undo.pop();if(!p)return;const now=by("configs",p.id);if(now?.event)p.event=now.event;cur=p.id;why={};p.updated=Date.now();put("configs",p);render()}
$("#q").addEventListener("input",rPick);
$("#chips").addEventListener("click",e=>{const b=e.target.closest("[data-f]");if(b){filt=filt===b.dataset.f?"":b.dataset.f;rPick()}});
$("#pick").addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(b){const y=$("#pick").scrollTop;move({ins:b.dataset.add},"tray");$("#pick").scrollTop=y}});
$("#cfgSel").addEventListener("change",e=>{cur=e.target.value;undo.length=0;why={};sel=null;try{localStorage.setItem("gang.cur",cur)}catch(x){}render()});
$("#cfgName").addEventListener("change",e=>{const v=e.target.value.trim();if(v)edit(c=>{c.name=v});else render()});
$("#cfgNew").addEventListener("click",()=>open("cfg"));
$("#info").addEventListener("click",e=>{if(e.target.closest("[data-ev]")&&cfg()){back=null;draft={name:cfg().name,...evOf(cfg().event||{})};dlgKind="ev";rDlg();$("#d-place").focus()}});
$("#cfgDup").addEventListener("click",()=>{const c=copy(cfg());c.id=uid();c.name+=" (kopia)";c.done=false;c.updated=Date.now();cur=c.id;undo.length=0;put("configs",c);render()});
$("#cfgSave").addEventListener("click",saveProj);
$("#cfgOpen").addEventListener("click",()=>$("#projF").click());
$("#projF").addEventListener("change",async e=>{const f=e.target.files[0];if(f)await readFile(f);e.target.value=""});
/* plik można też upuścić w dowolnym miejscu okna */
addEventListener("dragover",e=>{if(!drag&&[...e.dataTransfer?.types||[]].includes("Files"))e.preventDefault()});
addEventListener("drop",e=>{const f=e.dataTransfer?.files?.[0];if(!drag&&f){e.preventDefault();if(!draft)readFile(f)}});
$("#cfgDel").addEventListener("click",e=>{const b=e.currentTarget;if(!b.dataset.ok){b.dataset.ok=1;b.lastElementChild.textContent="Na pewno?";setTimeout(()=>{delete b.dataset.ok;b.lastElementChild.textContent="Usuń"},3000);return}
  delete b.dataset.ok;b.textContent="Usuń";drop("configs",cur);undo.length=0;cur=S.configs[0]?.id||null;render()});
$("#v-konfiguracja").addEventListener("click",e=>{const t=e.target,b=t.closest("button");
  if(b){const d=b.dataset;
    if(d.fit){if(fit?.id===d.fit&&fit.pin)return shutFit();openFit(d.fit,true);if(!e.detail)$("#fit button")?.focus();return}
    if(d.cs){const[id,n]=d.cs.split(":");return setCases(id,+n)}
    if(d.rm)return edit(c=>{if(where(c,d.rm)?.lock)return false;take(c,d.rm);if(sel===d.rm)sel=null});
    if(d.lock)return edit(c=>{const k=c.cases.find(k=>k.id===d.lock);k.lock=!k.lock});
    if(d.mv==="tray")return move({id:sel},"tray");
    if(d.mv)return edit(c=>{const k=where(c,sel),i=k.items.findIndex(x=>x.id===sel),j=i+ +d.mv;if(j<0||j>=k.items.length)return false;k.items.splice(j,0,k.items.splice(i,1)[0])});
    if(d.t==="go")return configure();if(d.t==="undo")return doUndo();if(d.t==="front"||d.t==="back"){side=d.t;return rCfg()}
    if(d.t==="clear"){why={};return edit(c=>{for(const k of c.cases)if(!k.lock){c.tray.push(...k.items);k.items=[]}})}
    if("done"in d){const was=cfg().done;edit(c=>{c.done=!c.done});return toast(was?"Konfiguracja jest znowu otwarta.":"Zapisane. Program bierze ten układ pod uwagę przy następnych.")}
    if(b.id==="stGo")return stand($("#stA").value,$("#stH").value,$("#stB").value);
    return}
  const it=t.closest("[data-it]");if(it){const id=it.dataset.it;
    if(sel&&sel!==id&&cfg().tray.some(x=>x.id===sel)&&t.closest("[data-drop]")){const c=where(cfg(),id);return move({id:sel},c.id,c.items.findIndex(x=>x.id===id))}
    sel=sel===id?null:id;return rCfg()}
  const dr=t.closest("[data-drop]");if(dr&&sel)move({id:sel},dr.dataset.drop,0);
});
$("#cases").addEventListener("change",e=>{if(e.target.id!=="itNote")return;const v=e.target.value.trim(),id=sel;edit(c=>{const x=where(c,id)?.items.find(x=>x.id===id);if(!x)return false;x.note=v})});
$("#place").addEventListener("change",e=>{if(e.target.id==="stA"){selCase=e.target.value;const h=$("#stH").value;rFloor(cfg(),ctx());$("#stH").value=h}$("#stB").disabled=$("#stH").value==="free"});
/* lista „Co się jeszcze zmieści?”: mysz otwiera ją po najechaniu, dotyk i klawiatura po naciśnięciu */
document.addEventListener("pointerover",e=>{if(e.pointerType!=="mouse"||drag)return;const b=e.target.closest?.("[data-fit]");
  if(b){clearTimeout(fitT);if(!fit?.pin&&fit?.id!==b.dataset.fit)fitT=setTimeout(()=>openFit(b.dataset.fit),120)}
  else if(e.target.closest?.("#fit"))clearTimeout(fitT);
  else{clearTimeout(fitT);if(fit&&!fit.pin)fitT=setTimeout(shutFit,250)}});
document.addEventListener("click",e=>{if(fit&&e.target.isConnected&&!e.target.closest("[data-fit],#fit"))shutFit()});
$("#fit").addEventListener("click",e=>{const b=e.target.closest("button");if(!b||!fit)return;const d=b.dataset;
  if("more"in d){fit.all=true;return rFit()}
  if("combo"in d){fit.combo=fit.combo===d.combo?"":d.combo;return rFit()}
  if(d.put){const w=cfg().tray.find(x=>x.ins===d.put);fit.combo="";move(w?{id:w.id}:{ins:d.put},fit.id)}});
addEventListener("scroll",placeFit,{passive:true});addEventListener("resize",placeFit);
/* przeciąganie */
const cfgEl=$("#v-konfiguracja");
cfgEl.addEventListener("dragstart",e=>{const n=e.target.closest?.("[data-ins]"),i=e.target.closest?.("[data-it]"),s=e.target.closest?.("[data-stand]");
  shutFit();drag=n?{ins:n.dataset.ins}:i?{id:i.dataset.it}:s?{stand:s.dataset.stand}:null;if(drag){e.dataTransfer.setData("text/plain","x");e.dataTransfer.effectAllowed="move"}});
const clr=()=>{$$(".over").forEach(x=>x.classList.remove("over"));$$(".ins").forEach(x=>x.style.display="none");$$("[data-z]").forEach(x=>delete x.dataset.z)};
document.addEventListener("dragend",()=>{drag=null;clr()});
function spot(e,el){const k=cfg().cases.find(k=>k.id===el.dataset.drop),r=el.getBoundingClientRect(),y=(e.clientY-r.top)/r.height,hs=[...el.querySelectorAll(".hit")];let i=0;for(const h of hs){const q=h.getBoundingClientRect();if(e.clientY>q.top+q.height/2)i++}
  const at=i<hs.length?hs[i].offsetTop:hs.length?hs[i-1].offsetTop+hs[i-1].offsetHeight:el.clientHeight*(1-18/Draw.boxH(typ(k)));return{i,at}}
function zone(e,m){const r=m.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;return y<.4?"top":x<.5?"left":"right"}
cfgEl.addEventListener("dragover",e=>{if(!drag)return;clr();
  if(drag.stand){const f=e.target.closest("#floor");if(!f)return;e.preventDefault();const m=e.target.closest(".mini");if(m&&m.dataset.stand!==drag.stand)m.dataset.z=zone(e,m);else if(!m)f.classList.add("over");return}
  const d=e.target.closest("[data-drop]"),t=e.target.closest("#tray");if(d){e.preventDefault();d.classList.add("over");const l=d.querySelector(".ins");l.style.display="block";l.style.top=spot(e,d).at+"px"}else if(t){e.preventDefault();t.classList.add("over")}});
cfgEl.addEventListener("drop",e=>{if(!drag)return;const w=drag;drag=null;e.preventDefault();clr();
  if(w.stand){if(!e.target.closest("#floor"))return;const m=e.target.closest(".mini");if(m&&m.dataset.stand===w.stand)return;return m?stand(w.stand,zone(e,m),m.dataset.stand):stand(w.stand,"free")}
  const d=e.target.closest("[data-drop]");if(d)move(w,d.dataset.drop,spot(e,d).i);else if(e.target.closest("#tray"))move(w,"tray")});
$("main").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;const d=b.dataset;
  for(const[a,k]of[["ei","ins"],["ec","ct"],["ed","dev"],["eg","grp"]])if(a in d)return open(k,d[a]||null);
  if("es"in d)return open("set");
  if(d.pdf){b.disabled=true;try{const doc=await makePdf(d.pdf);await save(slug(cfg().name)+(d.pdf==="list"?"-lista":d.pdf==="draw"?"-rysunki":"")+".pdf",doc.output("blob"))}catch(x){toast("Nie udało się przygotować PDF. Spróbuj ponownie.")}b.disabled=false}
  if("exp"in d)exportAll();
  if("imp"in d)$("#datF").click();
  if("mag"in d)$("#magF").click();
});
$("main").addEventListener("input",e=>{if(e.target.id==="devq"){devq=e.target.value;const p=e.target.selectionStart;rDev();const n=$("#devq");n.focus();n.setSelectionRange(p,p)}});
$("main").addEventListener("change",async e=>{const t=e.target;if(t.id==="magF"&&t.files[0]){await importMag(t.files[0]);t.value=""}if(t.id==="datF"&&t.files[0]){await readData(t.files[0]);t.value=""}if(t.id==="backPdf"){backPdf=t.checked;rPrint()}
  if(t.dataset.learn){const c=copy(by("configs",t.dataset.learn));c.done=t.checked;put("configs",c);render()}
});

/* ---------- motyw ---------- */
const mark=()=>$$("#theme button").forEach(b=>b.setAttribute("aria-pressed",(document.documentElement.dataset.mode||"auto")===b.dataset.m));
$("#theme").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const m=b.dataset.m,r=document.documentElement;if(m==="auto")delete r.dataset.mode;else r.dataset.mode=m;try{localStorage.setItem("gang.theme",m)}catch(x){}mark()});mark();

/* ---------- logowanie ---------- */
const gate=$("#gate");
function rGate(first,msg){
  gate.innerHTML=`<form class="f"><div>${$$(".brand img").map(i=>i.outerHTML).join("")}</div><h1>Gang Case Konfigurator</h1>
  <label>Konto<select id="gId">${Cloud.ROLES.map(r=>`<option value="${r.id}">${r.name}</option>`).join("")}</select></label>
  <label>Hasło<input id="gPass" type="password" autocomplete="current-password" required></label>
  <label class="ck"><input type="checkbox" id="gKeep"> Nie wylogowuj na tym komputerze</label>
  <p class="warn" id="gMsg" role="alert">${esc(msg||"")}</p><button class="pri" id="gGo">Zaloguj</button></form>`;gate.classList.add("on");
  return new Promise(ok=>{
    gate.firstElementChild.onsubmit=async e=>{e.preventDefault();const b=$("#gGo");b.disabled=true;b.textContent="Loguję…";$("#gMsg").textContent="";
      try{const r=await Cloud.login(first,$("#gId").value,$("#gPass").value,$("#gKeep").checked);gate.classList.remove("on");ok(r)}
      catch(x){$("#gMsg").textContent=x.message;b.disabled=false;b.textContent="Zaloguj"}}})}
async function enter(){
  /* plik na komputer ma własne dane i działa bez logowania, strona wpuszcza tylko po zalogowaniu */
  if(LOC.seed)return;
  gate.innerHTML='<p class="hint">Wczytywanie…</p>';gate.classList.add("on");acc=await Cloud.accounts();
  if(!acc){if(location.hash==="#konta"){gate.innerHTML='<div class="f" id="gSet"></div>';rAcc($("#gSet"))}
    else{gate.innerHTML='<form class="f"><h1>Nie udało się wczytać logowania</h1><p>Sprawdź połączenie z internetem i spróbuj ponownie.</p><button class="pri">Spróbuj ponownie</button></form>';gate.firstElementChild.onsubmit=e=>{e.preventDefault();location.reload()}}
    return new Promise(()=>{})}
  let msg="";try{net=await Cloud.resume();if(net){gate.classList.remove("on");return}}catch(e){msg=e.message;if(e.status===401)Cloud.forget()}
  net=await rGate(acc,msg)}
document.addEventListener("click",e=>{if(e.target.id!=="out")return;if(net?.db.waiting())return toast("Zapisuję jeszcze zmiany. Spróbuj za chwilę.");Cloud.forget();location.reload()});
/* Konta: ten sam ekran przy pierwszym uruchomieniu i później dla Admina */
let made=null;
function rAcc(box=$("#v-konta")){
  const first=!net;box.innerHTML=`<div class="top"><h2>${first?"Pierwsze uruchomienie":"Konta i hasła"}</h2></div><form class="pane f" id="accF">
  <p>${first?"Wklej klucz do prywatnego repozytorium z danymi. Klucz zostanie zaszyfrowany hasłami kont i nikt nie zobaczy go na stronie.":"Zaznacz konta, które mają dostać nowe hasło. Klucz wklej tylko wtedy, gdy stary wygasł albo chcesz odciąć komuś dostęp. Wtedy wszystkie konta dostają nowe hasła."}</p>
  <label>Klucz GitHub (github_pat_…)<input id="aTok" type="password" autocomplete="off" ${first?"required":""}></label>
  <div class="scroll"><table><thead><tr>${first?"":"<th>Zmień</th>"}<th>Konto</th><th>Nowe hasło</th></tr></thead><tbody>${Cloud.ROLES.map(r=>`<tr>${first?"":`<td style="text-align:left"><input type="checkbox" data-ch="${r.id}" aria-label="Zmień hasło: ${r.name}"></td>`}<td style="text-align:left"><b>${r.name}</b><br><small>${r.does}</small></td><td><input data-pw="${r.id}" aria-label="Hasło: ${r.name}" value="${Cloud.password()}" autocomplete="off" spellcheck="false" minlength="12" required></td></tr>`).join("")}</tbody></table></div>
  <p class="hint">Własne hasło musi mieć co najmniej 12 znaków, bo zaszyfrowany plik logowania jest publiczny.</p>
  <p class="warn" id="aMsg" role="alert"></p><div class="act"><button class="pri">Zapisz hasła</button></div></form>`;
  box.querySelector("#aTok").addEventListener("input",e=>box.querySelectorAll("[data-ch]").forEach(c=>{if(e.target.value)c.checked=true;c.disabled=!!e.target.value}));
  box.querySelector("form").addEventListener("submit",async e=>{e.preventDefault();const tok=box.querySelector("#aTok").value.trim(),m=box.querySelector("#aMsg"),b=box.querySelector(".pri");
    const rows=Cloud.ROLES.filter(r=>first||tok||box.querySelector(`[data-ch="${r.id}"]`).checked).map(r=>({id:r.id,name:r.name,pass:box.querySelector(`[data-pw="${r.id}"]`).value.trim()}));
    if(!rows.length)return m.textContent="Zaznacz przynajmniej jedno konto.";if(rows.some(r=>r.pass.length<12))return m.textContent="Każde hasło musi mieć co najmniej 12 znaków.";
    b.disabled=true;b.textContent="Zapisuję…";m.textContent="";
    try{made=await Cloud.setup(tok||net.token,rows,tok?null:acc);const t=rows.map(r=>r.name+": "+r.pass).join("\n");
      box.innerHTML=`<div class="top"><h2>Hasła są gotowe</h2></div><div class="pane f"><p><b>Zapisz je teraz.</b> Po zamknięciu tego ekranu nie da się ich odczytać, można tylko ustawić nowe.</p><pre class="pass">${esc(t)}</pre><div class="act"><button class="pri" id="aCopy" type="button">Kopiuj hasła</button></div>
      <h3>Został jeden krok</h3><p>Nowe hasła zaczną działać, gdy plik logowanie.json trafi na stronę. Napisz do Claude „gotowe” albo zrób to sam: pobierz plik i <a href="https://github.com/FilipCepiga/gang-case-konfigurator/upload/main" target="_blank" rel="noopener" style="color:inherit">wgraj go do repozytorium strony</a>.</p><div class="act"><button id="aFile" type="button">Pobierz logowanie.json</button></div></div>`;
      box.querySelector("#aCopy").onclick=async()=>{try{await navigator.clipboard.writeText(t);toast("Hasła skopiowane.")}catch(x){toast("Zaznacz hasła i skopiuj je ręcznie.")}};
      box.querySelector("#aFile").onclick=()=>Local.downloads.save({filename:"logowanie.json",data:new Blob([made],{type:"application/json"})});
    }catch(x){m.textContent=x.message||"Nie udało się zapisać haseł.";b.disabled=false;b.textContent="Zapisz hasła"}})}

/* ---------- start ---------- */
const VIEWS={konfiguracja:rCfg,wklady:rIns,casey:rCases,sprzet:rDev,nauka:rLearn,wydruk:rPrint,dane:rData,konta:rAcc};
function render(){if(!cfg())cur=S.configs.slice().sort((a,b)=>(b.updated||0)-(a.updated||0))[0]?.id||null;const h=location.hash.slice(1),v=VIEWS[h]&&(h!=="konta"||net?.role.id==="admin")?h:"konfiguracja";rBar();$("#bar").hidden=v!=="konfiguracja"&&v!=="wydruk";VIEWS[v]();
  $$("main>section").forEach(s=>s.classList.toggle("on",s.id==="v-"+v));$$("#nav a").forEach(a=>{const y=a.hash==="#"+v;a.classList.toggle("on",y);y?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current")});stat()}
addEventListener("hashchange",()=>{shutFit();render();scrollTo(0,0)});
function useLocal(){if(mode==="db")return;mode="local";try{const j=JSON.parse(localStorage.getItem("gang.v2"));if(j?.configs)S={...S,...j}}catch(e){}render()}
function start(d){
  document.documentElement.classList.toggle("nolib",!can("devices"));document.documentElement.classList.toggle("noproj",!can("configs"));document.documentElement.classList.toggle("noev",!can("event"));if(!can("configs")){$("#cfgNew span").textContent="Nowy event";$("#picker h2").textContent="Wkłady"}net?.db.hold(k=>pend.has(k));
  if(net){$("#who").innerHTML=`${esc(net.role.name)} <button class="q" id="out">Wyloguj</button>`;$("#navK").hidden=net.role.id!=="admin"}
  if(d?.cur)cur=d.cur;else try{cur=localStorage.getItem("gang.cur")}catch(e){}
  if(d?.draft){draft=d.draft;dlgKind=d.kind}
  render();Promise.all(['400 16px "Inter"','600 16px "Inter"','700 16px "Inter Display"'].map(f=>document.fonts.load(f))).then(()=>{if(!draft&&!drag)render()}).catch(()=>{});
  const use=n=>LOC?(n==="db"?net?Promise.resolve(net.db):Local.db(LOC.seed):n==="downloads"?Promise.resolve(Local.downloads):Promise.resolve(null)):window.claude?.use?window.claude.use(n).catch(()=>null):Promise.resolve(null);
  use("assets").then(a=>assets=a);use("downloads").then(x=>dl=x);
  const got={},timer=setTimeout(()=>{if(mode==="wait"){$("#status").textContent="Baza nie odpowiada, czekam dalej…";$("#status").classList.add("bad")}},10000);
  use("db").catch(()=>null).then(x=>{if(!x&&LOC){clearTimeout(timer);$("#status").textContent="Ta przeglądarka nie pozwala zapisać danych. Otwórz aplikację w Chrome albo Edge.";$("#status").classList.add("bad");return}if(!x){clearTimeout(timer);return useLocal()}db=x;
    db.collection("people").limit(1000).onSnapshot(q=>{S.people=q.docs.map(o=>({...copy(o.data()),id:o.id}))},()=>{});
    for(const c of COLS)db.collection(c).limit(1000).onSnapshot(q=>{if(!got[c]&&q.metadata?.fromCache&&!q.docs.length)return;
      const l=q.docs.map(o=>({...copy(o.data()),id:o.id})).filter(o=>!pend.has(c+"/"+o.id));for(const o of S[c])if(pend.has(c+"/"+o.id))l.push(o);
      got[c]=true;S[c]=l.sort((a,b)=>c==="casetypes"?b.outH-a.outH:a.id<b.id?-1:1);
      if(COLS.every(k=>got[k])){clearTimeout(timer);mode="db";if(draft&&!$("#dlg").classList.contains("on"))rDlg();if(!drag&&!["devq","q"].includes(document.activeElement?.id))render();else stat()}
    },()=>{clearTimeout(timer);$("#status").textContent="Nie udało się wczytać danych. Odśwież stronę.";$("#status").classList.add("bad")})});
}
window.claude?.hot?.snapshot?.(()=>({cur,draft,kind:dlgKind}));
if(window.claude?.hot?.ready)window.claude.hot.ready(start);else if(LOC&&typeof Cloud!=="undefined")enter().then(()=>start());else start(window.claude?.hot?.data);
window.__pdf=makePdf;
}
