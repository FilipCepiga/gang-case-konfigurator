/* Mały czytnik .xlsx i .csv: zwraca wiersze pierwszego arkusza jako tablice tekstów. */
const Sheet=(()=>{
async function inflate(b){const s=new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"));const r=s.getReader(),out=[];let n=0;for(;;){const{done,value}=await r.read();if(done)break;n+=value.length;if(n>6e7)throw new Error("Plik jest za duży");out.push(value)}return new Blob(out).text()}
async function unzip(buf){
  const v=new DataView(buf),u=new Uint8Array(buf);let e=buf.byteLength-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error("To nie jest plik xlsx");
  const files={};let p=v.getUint32(e+16,true);
  for(let i=0,n=v.getUint16(e+10,true);i<n;i++){const m=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),lo=v.getUint32(p+42,true),name=new TextDecoder().decode(u.subarray(p+46,p+46+nl));
    const st=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true);files[name.replace(/^\//,"")]=()=>{const d=u.slice(st,st+cs);return m===0?Promise.resolve(new TextDecoder().decode(d)):inflate(d)};
    p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true)}
  return files}
const xml=t=>new DOMParser().parseFromString(t,"application/xml"),tags=(n,t)=>[...n.getElementsByTagNameNS("*",t)];
async function xlsx(buf){
  const f=await unzip(buf),sst=f["xl/sharedStrings.xml"]?tags(xml(await f["xl/sharedStrings.xml"]()),"si").map(s=>tags(s,"t").filter(t=>t.parentNode.localName!=="rPh").map(t=>t.textContent).join("")):[];
  let path="xl/worksheets/sheet1.xml";
  try{const id=tags(xml(await f["xl/workbook.xml"]()),"sheet")[0].getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id"),t=tags(xml(await f["xl/_rels/workbook.xml.rels"]()),"Relationship").find(r=>r.getAttribute("Id")===id).getAttribute("Target");path=t.startsWith("/")?t.slice(1):"xl/"+t}catch(e){}
  if(!f[path])throw new Error("Brak arkusza w pliku");
  return tags(xml(await f[path]()),"row").map(r=>{const o=[];let i=0;for(const c of tags(r,"c")){const m=/^[A-Z]+/.exec(c.getAttribute("r")||"");if(m)i=[...m[0]].reduce((a,x)=>a*26+x.charCodeAt(0)-64,0)-1;
    const t=c.getAttribute("t"),v=tags(c,"v")[0]?.textContent??"";if(i<500)o[i]=t==="s"?sst[+v]??"":t==="inlineStr"?tags(c,"t").map(x=>x.textContent).join(""):v;i++}return Array.from(o,x=>x??"")});
}
function csv(t){const d=(t.split("\n")[0].match(/;/g)||[]).length?";":t.split("\n")[0].includes("\t")?"\t":",",R=[[""]];let q=false;
  for(let i=0;i<t.length;i++){const c=t[i],r=R[R.length-1];if(q){if(c==='"'){if(t[i+1]==='"'){r[r.length-1]+='"';i++}else q=false}else r[r.length-1]+=c}else if(c==='"')q=true;else if(c===d)r.push("");else if(c==="\n")R.push([""]);else if(c!=="\r")r[r.length-1]+=c}return R}
async function read(file){const b=await file.arrayBuffer(),h=new Uint8Array(b,0,Math.min(2,b.byteLength));return h[0]===80&&h[1]===75?xlsx(b):csv(new TextDecoder().decode(b).replace(/^\ufeff/,""))}
return{read}})();
