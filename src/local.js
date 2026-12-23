/* Wersja lokalna: baza w przeglądarce tego komputera (IndexedDB). Ma te same metody co baza w wersji internetowej. */
const Local=(()=>{
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function db(seed){
  const D=await new Promise((ok,no)=>{const r=indexedDB.open("gang-case",1);r.onupgradeneeded=()=>{r.result.createObjectStore("docs");r.result.createObjectStore("gone");r.result.createObjectStore("meta")};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const write=(st,f)=>new Promise((ok,no)=>{const t=D.transaction(st,"readwrite",{durability:"strict"});f(...st.map(s=>t.objectStore(s)));t.oncomplete=()=>ok();t.onabort=t.onerror=()=>no(t.error)});
  /* dane startowe trafiają do bazy tylko raz, przy pierwszym uruchomieniu */
  if(!await req(D.transaction("meta").objectStore("meta").get("seeded")))await write(["docs","meta"],(d,m)=>{for(const k in seed)d.put(seed[k],k);m.put(Date.now(),"seeded")});
  const L=[];
  const all=async s=>{const t=D.transaction(s).objectStore(s),[k,v]=await Promise.all([req(t.getAllKeys()),req(t.getAll())]);return k.map((x,i)=>[x,v[i]])};
  const fire=async c=>{const a=await all("docs");for(const[n,f]of L)if(!c||n===c)f({metadata:{fromCache:false},docs:a.filter(([k])=>k.startsWith(n+"/")).map(([k,v])=>({id:k.slice(n.length+1),data:()=>v}))})};
  /* druga karta z tą samą aplikacją mogła coś zmienić */
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)fire().catch(()=>{})});
  navigator.storage?.persist?.().catch(()=>{});
  return{doc:k=>({set:v=>write(["docs","gone"],(d,g)=>{d.put(v,k);g.delete(k)}),delete:()=>write(["docs","gone"],(d,g)=>{d.delete(k);g.put(Date.now(),k)})}),
    collection:c=>({limit:()=>({onSnapshot:(f,bad)=>{L.push([c,f]);fire(c).catch(bad)}})}),gone:async()=>Object.fromEntries(await all("gone"))};
}
const downloads={save:async({filename,data})=>{const a=document.createElement("a");a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}};
return{db,downloads};
})();
