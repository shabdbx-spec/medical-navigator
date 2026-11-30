const DB='medicalNavigatorVault', STORE='vault', KEY='main';
let db, cryptoKey=null, vault={symptoms:[],labs:[],documents:[],chat:[]};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const today=()=>new Date().toISOString().slice(0,10);
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>{db=r.result;resolve(db)};r.onerror=()=>reject(r.error)})}
function tx(mode='readonly'){return db.transaction(STORE,mode).objectStore(STORE)}
const getVault=()=>new Promise((res,rej)=>{const r=tx().get(KEY);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const putVault=v=>new Promise((res,rej)=>{const r=tx('readwrite').put(v,KEY);r.onsuccess=()=>res();r.onerror=()=>rej(r.error)});
const enc=s=>new TextEncoder().encode(s), dec=b=>new TextDecoder().decode(b);
function b64(buf){const bytes=new Uint8Array(buf);let binary='';const chunk=0x8000;for(let i=0;i<bytes.length;i+=chunk)binary+=String.fromCharCode(...bytes.subarray(i,i+chunk));return btoa(binary)}
function un64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function derive(password,salt){const material=await crypto.subtle.importKey('raw',enc(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function seal(obj,key=cryptoKey){const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc(JSON.stringify(obj)));return {iv:b64(iv),data:b64(data)}}
async function openSealed(blob,key=cryptoKey){const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(blob.iv)},key,un64(blob.data));return JSON.parse(dec(plain))}
async function save(){const blob=await seal(vault);await putVault(blob);renderAll()}
function toast(s){const t=$('#toast');t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2400)}
function escapeHTML(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function fmt(d){if(!d)return 'Ohne Datum';const [y,m,day]=d.split('-');return `${day}.${m}.${y}`}
function emptyHTML(msg){return `<div class="empty">${msg}</div>`}

let pendingExtraction=null;

let pendingImage=null;
function guessImageCategory(name,text=''){
 const s=(name+' '+text).toLowerCase();
 if(/mrt|magnet|ct\b|computed|röntgen|radiolog|dicom/.test(s))return 'MRT / CT / Röntgen';
 if(/ultraschall|sonograph|sono\b/.test(s))return 'Ultraschall';
 if(/genetik|variant|g\.|c\.|p\.|clinvar|g6pd|hba1/.test(s))return 'Genetik / Molekulargenetik';
 if(/labor|blutbild|hämoglobin|haemoglobin|ferritin|leukozyt|thrombozyt|crp|tsh|wert|referenz/.test(s))return 'Laborbefund (Foto)';
 if(/arztbrief|diagnose|anamnese|befund|beurteilung|therapie/.test(s))return 'Arztbrief / medizinischer Text';
 if(/medikament|tablette|mg\b|wirkstoff|packung/.test(s))return 'Medikament / Verpackung';
 return 'Sonstiges medizinisches Bild';
}
function setImageOcrStatus(s,warn=false){const el=$('#imageOcrStatus');el.textContent=s;el.classList.remove('hidden','warn');if(warn)el.classList.add('warn')}
async function prepareOcrImage(file){
 // Browserseitige Vorverarbeitung: vergrößern und Graustufen/kontrastreicher machen.
 // Das Original bleibt unverändert im verschlüsselten Dokumentenarchiv.
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(3,Math.max(1.5,2400/Math.max(bitmap.width,bitmap.height)));
 const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
 const image=ctx.getImageData(0,0,canvas.width,canvas.height),d=image.data;
 // Mild adaptive-like contrast; no hard threshold so faint decimal commas remain visible.
 for(let i=0;i<d.length;i+=4){const y=.299*d[i]+.587*d[i+1]+.114*d[i+2];const v=Math.max(0,Math.min(255,(y-118)*1.28+128));d[i]=d[i+1]=d[i+2]=v;}
 ctx.putImageData(image,0,0);
 return await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
}
async function ocrImage(file){
 if(!window.Tesseract)throw new Error('OCR-Bibliothek konnte nicht geladen werden. Internetverbindung prüfen und Seite neu laden.');
 setImageOcrStatus('Bild wird für die Texterkennung aufbereitet …');
 const prepared=await prepareOcrImage(file);
 const logger=m=>{if(m.status==='recognizing text')setImageOcrStatus('Texterkennung läuft: '+Math.round((m.progress||0)*100)+' %')};
 // Zwei Segmentierungsarten helfen bei Tabellen und mehrspaltigen Laborzetteln.
 const passes=[];
 for(const mode of ['4','6','11']){
  const result=await Tesseract.recognize(prepared,'deu+eng',{logger,tessedit_pageseg_mode:mode,preserve_interword_spaces:'1'});
  passes.push(result.data.text||'');
 }
 const score=text=>{const candidates=extractLabCandidates(text);const important=['TSH','fT3','fT4','Hämoglobin','MCV','MCH','Leukozyten','CRP','Glukose'];return candidates.length*3+important.filter(n=>candidates.some(c=>c.name===n)).length*5+Math.min(20,text.split(/\r?\n/).filter(x=>x.trim()).length*.15)};
 return passes.sort((a,b)=>score(b)-score(a))[0]||'';
}
function showImageReview(file,doc){
 pendingImage={file,doc,objectUrl:URL.createObjectURL(file),ocrText:'',category:guessImageCategory(file.name)};
 $('#imagePreview').innerHTML=`<img src="${pendingImage.objectUrl}" alt="Vorschau des hochgeladenen Bildes"><p class="tiny muted">${escapeHTML(file.name)} · ${formatBytes(file.size)}</p>`;
 $('#imageCategory').value=pendingImage.category;
 $('#imageDate').value=today();$('#imageLocation').value='';$('#imageNotes').value='';
 $('#imageOcrText').value='';$('#imageOcrTextWrap').classList.add('hidden');
 $('#imageReview').classList.remove('hidden');
}

function setExtractStatus(message,isWarn=false){const el=$('#extractStatus');if(!el)return;el.textContent=message;el.classList.remove('hidden','warn');if(isWarn)el.classList.add('warn')}
function parseGermanDate(text){const m=text.match(/\b(\d{1,2})[.\/](\d{1,2})[.\/](20\d{2})\b/);return m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:''}
function normalizeNumber(s){return String(s||'').trim().replace(/\s/g,'').replace(',','.')}

const LAB_ALIASES=[
 ['Troponin T',['troponin t','troponin-t','hs-troponin']],
 ['Bilirubin gesamt',['bilirubin gesamt','gesamtbilirubin','bilirubin total']],
 ['Erythrozyten-Verteilungsbreite',['ery verteilungsbreit','erythrozytenverteilungsbreite','ery verteilungsbreit','rdw']],
 ['Normoblasten absolut',['normoblasten abs','normoblasten absolut']],
 ['Normoblasten %',['normoblasten%','normoblasten %']],
 ['Neutrophile absolut',['masch. neutrophile a','neutrophile absolut','neutrophile abs']],
 ['Lymphozyten absolut',['masch. lymphozyt ab','lymphozyten absolut','lymphozyten abs']],
 ['Eosinophile absolut',['masch. eosinophile','eosinophile absolut','eosinophile abs']],
 ['Basophile absolut',['masch. basophile g','basophile absolut','basophile abs']],
 ['Monozyten absolut',['masch. monozyten ab','monozyten absolut','monozyten abs']],
 ['Segmentkernige',['masch. segmentker','segmentkernige','segmentkernige granulocyten']],
 ['Lymphozyten %',['masch. lymphozyt %','lymphozyten %','lymphozyten']],
 ['Eosinophile %',['masch. eosinophile','eosinophile %','eosinophile']],
 ['Basophile %',['masch. basophile g','basophile %','basophile']],
 ['Monozyten %',['masch. monozyten %','monozyten %','monozyten']],
 ['Freies T3',['freies t3','ft3']], ['Freies T4',['freies t4','ft4']],
 ['GOT/AST',['got/ast','got ast','gotiast','gotia st','gotias t','got/ast','got ast','ast','asat']], ['GPT/ALT',['gpt/alt','gpt alt','gptialt','gptia lt','gpt/alt','gpt alt','alt',' alat']],
 ['GGT',['ggt','gamma-gt','gamma gt']], ['LDH',['ldh']],
 ['Lipase',['lipase']], ['eGFR',['egfr','gfr']], ['Harnstoff',['harnstoff','urea']],
 ['Kreatinin',['kreatinin','creatinine']], ['Calcium',['calcium','kalzium']],
 ['Kalium',['kalium','potassium']], ['Natrium',['natrium','sodium']],
 ['CRP',['crp','c-reaktives protein']], ['CK',['ck','creatinkinase','kreatinkinase']],
 ['Glucose',['glucose','glukose','blutzucker']], ['TSH',['tsh','thyreotropin']],
 ['Leukozyten',['leukozyten','leukozyt','wbc']], ['Erythrozyten',['erythrozyten','erythrozyt','enythrozyten','erythrozyten','rbc']],
 ['Hämoglobin',['hämoglobin','haemoglobin','hb']], ['Hämatokrit',['hämatokrit','haematokrit','hamatokrit','hamatokrit','hkt']],
 ['MCHC',['mchc']], ['MCH',['mch']], ['MCV',['mcv']], ['Thrombozyten',['thrombozyten','thrombozyt','thrombozyten','thrombozyten','plt']],
 ['Quick',['quick','thromboplastinzeit']], ['INR',['inr']],
 ['Vitamin B12',['vitamin b12','cobalamin']], ['Folat',['folat','folsäure','folsaeure']],
 ['Vitamin D',['25-oh-vitamin d','25-oh-vitamin','vitamin d']], ['Albumin',['albumin']],
 ['Gesamteiweiß',['gesamteiweiß','gesamteiwess','gesamtprotein']]
];
function cleanOcrLine(s){
 return String(s||'').replace(/[|¦]/g,' ').replace(/[•·]/g,' ').replace(/[.…]{2,}/g,' ').replace(/\s+/g,' ').trim();
}
function findAnalyte(line){
 const low=line.toLocaleLowerCase('de');
 // Prefer the longest matching alias so, for example, MCHC is not read as MCH.
 const choices=[];
 for(const [canonical,aliases] of LAB_ALIASES){
  for(const alias of aliases){
   const escaped=alias.trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s*');
   const re=new RegExp('(^|[^a-z0-9])('+escaped+')(?=$|[^a-z0-9])','i');
   const m=re.exec(low);if(m)choices.push({canonical,index:m.index+m[1].length,length:m[2].length,alias});
  }
 }
 choices.sort((a,b)=>b.length-a.length||a.index-b.index);
 return choices[0]||null;
}
function extractLabCandidates(text){
 const out=[],seen=new Set();
 let currentPage=null;
 const lines=String(text||'').split(/\r?\n/).map(raw=>{const pm=raw.match(/^\s*\[Seite\s+(\d+)\]\s*$/i);if(pm){currentPage=Number(pm[1]);return '';}return {text:cleanOcrLine(raw),page:currentPage};}).filter(x=>x&&x.text);
 const num='(?:<=|>=|<|>|≤|≥)?\\s*-?\\d{1,5}(?:[.,]\\d+)?';
 const rangeRe=new RegExp('('+num+')\\s*(?:-|–|—|bis)\\s*('+num+')','i');
 for(const line of lines){
  const raw=line.text;
  const found=findAnalyte(raw);if(!found)continue;
  let tail=raw.slice(found.index+found.length);
  // Remove the laboratory's internal parameter code (e.g. M01_604), never treat it as a result.
  tail=tail.replace(/^\s*M\s*[O0]?1\s*[_ .-]?\s*\d{1,4}/i,' ');
  tail=tail.replace(/^\s*[|¦]+\s*/,' ');
  tail=tail.replace(/^[\s:;=._-]+/,' ').replace(/[|¦]/g,' ');
  // Some OCR engines attach a stray vertical bar to the first digit.
  tail=tail.replace(/^\s*[|¦]+\s*/,' ');
  const vm=new RegExp('^\\s*('+num+')','i').exec(tail);if(!vm)continue;
  const value=vm[1].replace(/\s/g,'').replace(/,/g,'.');
  const rest=tail.slice(vm[0].length);
  const rm=rangeRe.exec(rest);let refMin='',refMax='',refText='';
  if(rm){refMin=rm[1].replace(/,/g,'.').replace(/\s/g,'');refMax=rm[2].replace(/,/g,'.').replace(/\s/g,'');refText=rm[0].trim();}
  else {const sr=rest.match(/(?:<=|>=|<|>|≤|≥)\s*\d{1,5}(?:[.,]\d+)?/);if(sr)refText=sr[0].trim();}
  // Unit is usually the first token after the value; tolerate OCR spacing and common lab units.
  const unitMatch=rest.match(/^\s*([a-zA-Zµμ%/³^]+(?:\s*\w+)?)/);
  const unit=unitMatch?unitMatch[1].trim().replace(/[|¦]/g,''):'';
  const flag=(rest.match(/(?:^|\s)(HH|LL|H|L)(?:\s|$)/i)||[])[1]||'';
  const numeric=Number(value.replace(/[<> =≤≥]/g,''));
  if(!Number.isFinite(numeric)||value.length>16)continue;
  const hasUnit=!!unit&&!/^M0?1/i.test(unit),hasReference=!!refText;
  const confidence=hasUnit&&hasReference?'high':(hasUnit||hasReference)?'medium':'low';
  const key=(found.canonical+'|'+value+'|'+unit+'|'+refText+'|'+(line.page||'')).toLowerCase();if(seen.has(key))continue;seen.add(key);
  out.push({name:found.canonical,value,unit,refMin,refMax,refText,selected:false,confidence,flag,raw,page:line.page});
 }
 return out.slice(0,250);
}

async function loadPdf(file){
 if(!window.pdfjsLib)throw new Error('PDF-Auswertung konnte nicht geladen werden. Internetverbindung prüfen und Seite neu laden.');
 pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
 return await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
}
async function readPdfTextPages(pdf){
 const pages=[];
 for(let n=1;n<=pdf.numPages;n++){
  const page=await pdf.getPage(n),content=await page.getTextContent();let lines=[],line='';
  for(const item of content.items){if(item.str)line+=item.str+' ';if(item.hasEOL){if(line.trim())lines.push(line.trim());line=''}}
  if(line.trim())lines.push(line.trim());
  pages.push(lines.join('\n'));
 }
 return pages;
}
function ocrTextScore(text){
 const t=String(text||'').trim();if(!t)return 0;
 const words=(t.match(/[A-Za-zÄÖÜäöüß]{2,}/g)||[]).length;
 const digits=(t.match(/\d/g)||[]).length;
 const candidates=extractLabCandidates(t).length;
 const replacement=(t.match(/[�□]/g)||[]).length;
 return Math.min(t.length,5000)*.012+words*.7+digits*.35+candidates*5-replacement*8;
}
async function recognizePdfPage(page,n,total){
 const viewport=page.getViewport({scale:2.15});
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 await page.render({canvasContext:canvas.getContext('2d',{willReadFrequently:true}),viewport}).promise;
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Seite '+n+' konnte nicht gerendert werden.')),'image/png'));
 const passes=[];
 for(const mode of ['6','4','11']){
  setExtractStatus(`OCR: Seite ${n}/${total} · Erkennungsdurchlauf ${passes.length+1}/3 …`);
  const result=await Tesseract.recognize(blob,'deu+eng',{tessedit_pageseg_mode:mode,preserve_interword_spaces:'1',user_defined_dpi:'300'});
  passes.push({text:result.data.text||'',mode,score:ocrTextScore(result.data.text||'')});
 }
 canvas.width=canvas.height=1;
 passes.sort((a,b)=>b.score-a.score);
 return passes[0];
}
async function readPdfSmart(file){
 if(!window.Tesseract)throw new Error('OCR-Bibliothek konnte nicht geladen werden. Internetverbindung prüfen und Seite neu laden.');
 setExtractStatus('PDF wird seitenweise analysiert …');
 const pdf=await loadPdf(file),textPages=await readPdfTextPages(pdf),chosen=[],pageStats=[];
 for(let n=1;n<=pdf.numPages;n++){
  const text=textPages[n-1]||'',textScore=ocrTextScore(text);
  // Auch eine vorhandene Textebene wird geprüft: Scan-PDFs können eine leere oder defekte Textebene enthalten.
  const page=await pdf.getPage(n),ocr=await recognizePdfPage(page,n,pdf.numPages);
  const useOcr=ocr.score>Math.max(3,textScore*1.12)||text.length<35;
  const best=useOcr?ocr.text:text;
  chosen.push(`[Seite ${n}]\n${best}`);
  pageStats.push({page:n,method:useOcr?`OCR PSM ${ocr.mode}`:'PDF-Textebene',textChars:text.length,ocrScore:Math.round(ocr.score)});
 }
 const combined=chosen.join('\n\n');
 return {text:combined,method:'Seitenweise Hybrid-OCR',pageCount:pdf.numPages,processedPages:pageStats.length,pageStats};
}
function renderExtractionReview(){
 const box=$('#extractionReview'),list=$('#candidateList');if(!pendingExtraction){box.classList.add('hidden');return}
 box.classList.remove('hidden');$('#candidateCount').textContent=pendingExtraction.candidates.length;$('#reviewDate').value=pendingExtraction.date||'';
 list.innerHTML=pendingExtraction.candidates.length?pendingExtraction.candidates.map((c,i)=>`
 <article class="entry candidate">
  <label class="checkline"><input type="checkbox" data-candidate-check="${i}" ${c.selected?'checked':''}> <strong>Übernehmen</strong></label>
  <div class="two"><label>Parameter<input data-candidate="${i}" data-field="name" value="${escapeHTML(c.name)}"></label><label>Messwert<input data-candidate="${i}" data-field="value" value="${escapeHTML(c.value)}"></label></div>
  <div class="three"><label>Einheit<input data-candidate="${i}" data-field="unit" value="${escapeHTML(c.unit)}"></label><label>Referenz von<input data-candidate="${i}" data-field="refMin" value="${escapeHTML(c.refMin)}"></label><label>Referenz bis<input data-candidate="${i}" data-field="refMax" value="${escapeHTML(c.refMax)}"></label></div>
  <p class="tiny muted">${c.confidence==='high'?'Hohe technische Erkennungssicherheit':c.confidence==='medium'?'Unsicher – nicht automatisch als gesichert verwenden':'Niedrige Sicherheit – nicht automatisch übernehmen'}${c.flag?' · Labor-Markierung: '+escapeHTML(c.flag):''} · Originalzeile: ${escapeHTML(c.raw)}</p>
 </article>`).join(''):emptyHTML('Keine plausiblen Laborzeilen erkannt. Das Dokument bleibt gespeichert; Werte können manuell erfasst werden.');
}

function renderSymptoms(){const arr=[...vault.symptoms].sort((a,b)=>b.date.localeCompare(a.date));$('#symptomCount').textContent=arr.length;$('#symptomList').innerHTML=arr.length?arr.map(x=>`<article class="entry"><div class="entry-top"><div><h4>${escapeHTML(x.name)}</h4><div class="meta">Beginn ${fmt(x.date)}${x.ongoing?' · besteht weiterhin':x.endDate?' · bis '+fmt(x.endDate):''}${x.pattern?' · '+escapeHTML(({continuous:'durchgehend',daily_fluctuating:'täglich schwankend',episodic:'episodisch',single:'einmalig'})[x.pattern]||x.pattern):''}${x.location?' · '+escapeHTML(x.location):''}</div></div><span class="severity">${x.severity==null?'—':x.severity+'/10'}</span></div>${x.notes?`<p>${escapeHTML(x.notes)}</p>`:''}<div class="entry-actions"><button class="small-btn" data-delete="symptoms" data-id="${x.id}">Eintrag löschen</button></div></article>`).join(''):emptyHTML('Noch keine Symptome dokumentiert.')}

function numericValue(v){const n=Number(String(v??'').replace(',','.'));return Number.isFinite(n)?n:null}
function renderLabs(){
 const arr=[...vault.labs].sort((a,b)=>b.date.localeCompare(a.date));
 $('#labCount').textContent=arr.length;
 const groups={};
 arr.forEach(x=>{const k=(x.name||'').trim().toLowerCase();(groups[k]??=[]).push(x)});
 const trendRows=Object.values(groups).filter(g=>g.length>1).map(g=>g.sort((a,b)=>a.date.localeCompare(b.date))).filter(g=>g[g.length-1].unit===g[g.length-2].unit);
 $('#labTrendSummary').innerHTML=trendRows.length?'<strong>Vergleichbare Messreihen:</strong> '+trendRows.map(g=>`${escapeHTML(g[g.length-1].name)}: ${escapeHTML(g[g.length-2].value)} → ${escapeHTML(g[g.length-1].value)} ${escapeHTML(g[g.length-1].unit)}`).join(' · '):'Noch keine Messreihe mit mindestens zwei vergleichbaren Werten. Bitte Datum, Einheit und Parameter kontrollieren.';
 $('#labList').innerHTML=arr.length?arr.map(x=>{
  const same=groups[(x.name||'').trim().toLowerCase()].filter(y=>y.id!==x.id&&y.date<x.date&&String(y.unit||'').trim().toLowerCase()===String(x.unit||'').trim().toLowerCase()).sort((a,b)=>b.date.localeCompare(a.date));
  const prev=same[0],v=numericValue(x.value),pv=prev?numericValue(prev.value):null;
  const delta=(prev&&v!==null&&pv!==null)?` · ${v>pv?'↑':v<pv?'↓':'→'} ${Math.abs(v-pv).toFixed(2)} gegenüber ${fmt(prev.date)}`:'';
  const low=numericValue(x.refMin),high=numericValue(x.refMax);
  const out=(v!==null&&((low!==null&&v<low)||(high!==null&&v>high)));
  return `<article class="entry"><div class="entry-top"><div><h4>${escapeHTML(x.name)}</h4><div class="meta">${fmt(x.date)}${x.source?' · '+escapeHTML(x.source):''}${x.sourcePage?' · S. '+escapeHTML(x.sourcePage):''}</div></div><strong>${escapeHTML(x.value)} ${escapeHTML(x.unit)}</strong></div>
  <p>Referenz: ${x.refMin||x.refMax?`${escapeHTML(x.refMin||'—')} bis ${escapeHTML(x.refMax||'—')} ${escapeHTML(x.unit)}`:'nicht angegeben'} ${out?'<span class="lab-flag">Außerhalb des angegebenen Referenzbereichs</span>':''}</p>
  ${prev?`<p class="trend-note">Vorheriger Wert: ${escapeHTML(prev.value)} ${escapeHTML(prev.unit)} (${fmt(prev.date)})${delta}</p>`:'<p class="trend-note">Noch kein vergleichbarer früherer Messwert.</p>'}
  ${x.notes?`<p>${escapeHTML(x.notes)}</p>`:''}<div class="entry-actions"><button class="small-btn" data-delete="labs" data-id="${x.id}">Eintrag löschen</button></div></article>`;
 }).join(''):emptyHTML('Noch keine Laborwerte erfasst.');
}

function renderDocs(){const arr=[...vault.documents].sort((a,b)=>b.date.localeCompare(a.date));$('#docCount').textContent=arr.length;$('#documentList').innerHTML=arr.length?arr.map(x=>`<article class="entry"><div class="entry-top"><div><h4>▤ ${escapeHTML(x.name)}</h4><div class="meta">${fmt(x.date)} · ${escapeHTML(x.type)} · ${formatBytes(x.size)}${x.extractionStatus?' · '+escapeHTML(x.extractionStatus):''}${x.pageCount?` · ${x.processedPages||0}/${x.pageCount} Seiten`:''}${x.location?' · '+escapeHTML(x.location):''}</div></div></div><div class="entry-actions"><button class="small-btn" data-reprocess="${x.id}">Erneut auslesen</button><button class="small-btn" data-download="${x.id}">Datei öffnen / exportieren</button>${(x.ocrText||x.extractedText)?`<button class="small-btn" data-showtext="${x.id}">Erkannten Text ansehen</button>`:'' }<button class="small-btn danger" data-delete="documents" data-id="${x.id}">Löschen</button></div></article>`).join(''):emptyHTML('Noch keine Dokumente hochgeladen.')}
function formatBytes(n){if(n<1024)return n+' B';return (n/1024).toFixed(1)+' KB'}
function renderInvestigations(){vault.investigations ||= [];const labels={no_evidence:'Kein Hinweis in dieser Untersuchung',excluded:'Ärztlich hinreichend ausgeschlossen',less_likely:'Eher unwahrscheinlich',partial:'Teilweise geprüft',open:'Weiterhin offen'};const el=$('#investigationList');if(!el)return;el.innerHTML=vault.investigations.length?[...vault.investigations].sort((a,b)=>b.date.localeCompare(a.date)).map(x=>`<article class="entry"><div class="entry-top"><div><h4>${escapeHTML(x.test)}</h4><div class="meta">${fmt(x.date)} · ${escapeHTML(labels[x.status]||x.status)}</div></div></div>${x.conditions?`<p><strong>Fragestellung:</strong> ${escapeHTML(x.conditions)}</p>`:''}${x.result?`<p>${escapeHTML(x.result)}</p>`:''}<div class="entry-actions"><button class="small-btn" data-delete="investigations" data-id="${x.id}">Eintrag löschen</button></div></article>`).join(''):emptyHTML('Noch keine Untersuchungen dokumentiert.');}
function renderTimeline(){const items=[...vault.symptoms.map(x=>({...x,kind:'Symptom',title:x.name,detail:`Stärke ${x.severity}/10${x.notes?' · '+x.notes:''}`})),...vault.labs.map(x=>({...x,kind:'Laborwert',title:x.name,detail:`${x.value} ${x.unit}${x.source?' · '+x.source:''}`})),...vault.documents.map(x=>({...x,kind:'Dokument',title:x.name,detail:x.type})),...(vault.investigations||[]).map(x=>({...x,kind:'Untersuchung',title:x.test,detail:x.result||x.conditions||''}))].sort((a,b)=>b.date.localeCompare(a.date));$('#timelineList').innerHTML=items.length?items.map(x=>`<article class="timeline-item"><div class="date">${fmt(x.date)} · ${x.kind}</div><h4>${escapeHTML(x.title)}</h4><p>${escapeHTML(x.detail||'')}</p></article>`).join(''):emptyHTML('Die Zeitachse füllt sich, sobald du Symptome, Laborwerte oder Dokumente ergänzt.')}
function renderDifferential(){
 const labs=vault.labs||[],symptoms=vault.symptoms||[];
 const find=(names)=>labs.filter(x=>names.includes(String(x.name||'').trim().toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date))[0];
 const num=x=>x?numericValue(x.value):null;
 const tsh=find(['tsh']),ft3=find(['ft3','freies t3','freet3']),ft4=find(['ft4','freies t4','freet4']),mcv=find(['mcv']),mch=find(['mch']),ferritin=find(['ferritin']),hb=find(['hämoglobin','haemoglobin','hb']),glucose=find(['glukose','glucose']);
 const results=[],questions=[];
 const add=(title,level,why,limits,next)=>results.push({title,level,why,limits,next});
 if(tsh&&num(tsh)!==null&&num(tsh)<0.1&&((ft3&&num(ft3)>4.4)||(ft4&&num(ft4)>1.7))){
  add('Thyreotoxikose / manifeste Schilddrüsenüberfunktion','Labor-Konstellation erkannt',`TSH ${tsh.value} ${tsh.unit||''}${ft3?`; fT3 ${ft3.value} ${ft3.unit||''}`:''}${ft4?`; fT4 ${ft4.value} ${ft4.unit||''}`:''}. Diese Konstellation ist mit einer Schilddrüsenüberfunktion vereinbar.`, 'Die Laborwerte unterscheiden nicht zwischen Morbus Basedow, Thyreoiditis (z. B. postpartal) und anderen Ursachen. Symptome und klinischer Kontext fehlen möglicherweise.', 'TRAK, TPO-AK/Tg-AK, Verlaufskontrolle und je nach ärztlicher Einschätzung Sonografie/Szintigrafie.');
 } else if(tsh||ft3||ft4){questions.push('Schilddrüsenwerte sind teilweise vorhanden, aber die Kombination reicht nicht für eine belastbare Mustererkennung. TSH, fT3 und fT4 mit Datum und Einheiten ergänzen.');}
 if(mcv&&num(mcv)!==null&&num(mcv)<80){
  const detail=`MCV ${mcv.value} ${mcv.unit||''}${mch?`; MCH ${mch.value} ${mch.unit||''}`:''}${hb?`; Hämoglobin ${hb.value} ${hb.unit||''}`:''}${ferritin?`; Ferritin ${ferritin.value} ${ferritin.unit||''}`:''}.`;
  add('Mikrozytäre Erythrozyten-Konstellation','Labor-Konstellation erkannt',detail,'Mögliche Erklärungen sind Eisenmangel und Thalassämie-Trägerstatus. Ohne vollständiges Blutbild, Ferritin/Transferrinsättigung und gegebenenfalls Hämoglobindiagnostik ist keine Unterscheidung möglich.','Ferritin, Transferrinsättigung, CRP, Retikulozyten und bei begründetem Verdacht Hb-Elektrophorese/HPLC ärztlich besprechen.');
 }
 if(glucose&&num(glucose)!==null&&num(glucose)>=126){add('Erhöhte Glukose','Einzelwert auffällig',`Glukose ${glucose.value} ${glucose.unit||''}.`,'Ohne Information, ob nüchtern gemessen wurde, ist der Einzelwert nicht diagnostisch.','Nüchtern-Glukose und HbA1c ärztlich kontrollieren.');}
 const symptomText=symptoms.map(x=>`${x.name} ${x.notes||''}`).join(' ').toLowerCase();
 if(/herzrasen|zittern|wärmeintoleranz|schwitzen|gewichtsverlust/.test(symptomText)&&!results.some(x=>x.title.includes('Schilddrüsen'))){questions.push('Dokumentierte Beschwerden wie Herzrasen, Zittern oder Wärmeintoleranz können viele Ursachen haben. Schilddrüsenwerte ergänzen bzw. Verlauf prüfen.');}
 $('#ddxDataSummary').innerHTML=`<div class="status-row"><span>Dokumentierte Symptome</span><b>${symptoms.length}</b></div><div class="status-row"><span>Gespeicherte Laborwerte</span><b>${labs.length}</b></div><div class="status-row"><span>Dokumente (Originale nicht an KI übertragen)</span><b>${(vault.documents||[]).length}</b></div><div class="status-row"><span>Durchgeführte Untersuchungen</span><b>${(vault.investigations||[]).length}</b></div>`;
 $('#ddxResults').innerHTML=results.length?results.map(r=>`<article class="entry"><div class="meta">${r.level}</div><h4>${escapeHTML(r.title)}</h4><p><strong>Was dafür spricht:</strong> ${escapeHTML(r.why)}</p><p><strong>Was offen bleibt:</strong> ${escapeHTML(r.limits)}</p><p><strong>Mögliche nächste Abklärung:</strong> ${escapeHTML(r.next)}</p></article>`).join(''):'<div class="empty">Aus den gespeicherten Laborwerten lässt sich derzeit kein unterstütztes Muster ableiten. Das bedeutet nicht, dass keine Erkrankung vorliegt. Bitte Werte mit Namen, Datum, Einheit und Referenzbereich erfassen.</div>';
 if(!questions.length)questions.push('Für eine individuelle Differenzialdiagnose fehlen je nach Fragestellung weitere Angaben: Verlauf und zeitliche Zuordnung der Symptome, vollständige Laborwerte, Untersuchungsbefunde und aktuelle Medikamente.');
 $('#ddxQuestions').innerHTML=questions.map(q=>`<div class="notice">${escapeHTML(q)}</div>`).join('');
 $('#ddxClinicianNotes').value=vault.ddxClinicianNotes||'';
}


// Render only a small, safe Markdown subset; all text is HTML-escaped first.
function renderAiMarkdown(value){
 const lines=String(value||'').replace(/\r/g,'').split('\n');let html='',inList=false;
 const close=()=>{if(inList){html+='</ul>';inList=false}};
 for(const raw of lines){const line=raw.trim();if(!line){close();continue}
  const h=line.match(/^(#{1,3})\s+(.+)$/);
  if(h){close();const level=h[1].length;html+=`<h${level+2}>${escapeHTML(h[2])}</h${level+2}>`;continue}
  const li=line.match(/^[-*•]\s+(.+)$/);
  if(li){if(!inList){html+='<ul>';inList=true}html+=`<li>${escapeHTML(li[1])}</li>`;continue}
  close();const numbered=line.match(/^\d+[.)]\s+(.+)$/);
  if(numbered)html+=`<p><strong>${escapeHTML(line.split(/\s+/)[0])}</strong> ${escapeHTML(numbered[1])}</p>`;
  else html+=`<p>${escapeHTML(line).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')}</p>`;
 }
 close();return html;
}
// Cloudflare Workers AI: explicit one-shot transmission of selected structured data only.
function aiConfigLoad(){
 try{const c=JSON.parse(localStorage.getItem('mn_ai_config')||'{}');$('#aiEndpoint').value=c.endpoint||'';$('#aiToken').value=c.token||'';}catch{}
}
function aiPayload(){
 const labs=(vault.labs||[]).map(x=>({parameter:x.name,value:x.value,unit:x.unit||'',date:x.date||'',reference_min:x.refMin||'',reference_max:x.refMax||'',reference_text:x.refText||'',source:x.source||'',ocr_confidence:x.ocrConfidence||'',notes:x.notes||''}));
 const symptoms=(vault.symptoms||[]).map(x=>({symptom:x.name||'',start_date:x.date||'',end_date:x.endDate||'',ongoing:!!x.ongoing,pattern:x.pattern||'single',severity:x.severity,location:x.location||'',notes:x.notes||''}));
 const investigations=(vault.investigations||[]).map(x=>({test:x.test,date:x.date,result:x.result||'',conditions:x.conditions||'',status:x.status||'open'}));
 return {language:'de',labs,symptoms,investigations,clinician_notes:vault.ddxClinicianNotes||''};
}
function aiPreview(){
 const d=aiPayload();
 $('#aiPayloadPreview').textContent=`Übertragen werden: ${d.labs.length} Laborwerte, ${d.symptoms.length} Symptome, ${(d.investigations||[]).length} Untersuchungen und ${d.clinician_notes?'ärztliche Notizen':''}. Keine Originalbilder, PDFs, Namen oder Dokumentdateien.`;
}
aiConfigLoad();
$('#aiEndpoint').addEventListener('change',()=>{localStorage.setItem('mn_ai_config',JSON.stringify({endpoint:$('#aiEndpoint').value.trim(),token:$('#aiToken').value}));});
$('#aiToken').addEventListener('change',()=>{localStorage.setItem('mn_ai_config',JSON.stringify({endpoint:$('#aiEndpoint').value.trim(),token:$('#aiToken').value}));});
$('#runAiAnalysis').addEventListener('click',async()=>{
 const endpoint=$('#aiEndpoint').value.trim().replace(/\/+$/,'');
 const token=$('#aiToken').value.trim();
 if(!endpoint||!/^https:\/\/[^ ]+/.test(endpoint)){toast('Bitte eine gültige HTTPS-Worker-URL eintragen.');return}
 if(!token){toast('Bitte dein Cloudflare-Zugangstoken eintragen.');return}
 if(!$('#aiConsent').checked){toast('Bitte die Datenübertragung ausdrücklich bestätigen.');return}
 const payload=aiPayload();
 if(!payload.labs.length&&!payload.symptoms.length&&!payload.clinician_notes){toast('Es sind noch keine Daten für die Analyse gespeichert.');return}
 if(payload.labs.length>500||payload.symptoms.length>300){toast('Zu viele Einträge. Bitte Zeitraum bzw. Auswahl eingrenzen.');return}
 localStorage.setItem('mn_ai_config',JSON.stringify({endpoint,token}));
 $('#aiStatus').textContent='Analyse läuft. Die ausgewählten Daten werden jetzt übertragen …';
 $('#runAiAnalysis').disabled=true;$('#aiResults').innerHTML='';
 try{
  const res=await fetch(endpoint+'/analyze',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(payload)});
  const data=await res.json();
  if(!res.ok)throw new Error(data.error||`HTTP ${res.status}`);
  $('#aiResults').innerHTML=`<article class="entry"><div class="meta">KI-Auswertung · ${escapeHTML(data.model||'Cloudflare Workers AI')}</div><div class="aiMarkdown">${renderAiMarkdown(data.analysis||'Keine Analyse zurückgegeben.')}</div><p class="muted">${escapeHTML(data.disclaimer||'KI-generierte Orientierung, keine ärztliche Diagnose.')}</p></article>`;
  $('#aiStatus').textContent='Analyse abgeschlossen. Bitte kritisch prüfen; sie ist keine Diagnose.';
 }catch(err){$('#aiStatus').textContent='Fehler bei der KI-Anfrage: '+err.message;}
 finally{$('#runAiAnalysis').disabled=false;$('#aiConsent').checked=false;aiPreview();}
});
$('#refreshDdx').addEventListener('click',()=>{renderDifferential();aiPreview();toast('Auswertung aktualisiert.');});

function renderAll(){renderChat();$('#statSymptoms').textContent=vault.symptoms.length;$('#statLabs').textContent=vault.labs.length;$('#statDocs').textContent=vault.documents.length;renderSymptoms();renderLabs();renderDocs();renderInvestigations();renderTimeline();renderDifferential();if($('#aiPayloadPreview'))aiPreview();const recent=[...vault.symptoms.map(x=>({...x,kind:'Symptom',title:x.name})),...vault.labs.map(x=>({...x,kind:'Laborwert',title:x.name})),...vault.documents.map(x=>({...x,kind:'Dokument',title:x.name}))].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);$('#recentList').className=recent.length?'stack':'stack empty';$('#recentList').innerHTML=recent.length?recent.map(x=>`<article class="entry"><div class="meta">${fmt(x.date)} · ${x.kind}</div><h4>${escapeHTML(x.title)}</h4></article>`).join(''):'Noch keine Einträge. Beginne mit einem Symptom oder Befund.'}
function showView(name){$$('.view').forEach(v=>v.classList.toggle('active',v.id==='view-'+name));$$('.tab').forEach(t=>t.classList.toggle('active',t.dataset.view===name));window.scrollTo(0,0)}
function renderChat(){const box=$('#chatMessages');if(!box)return;const items=vault.chat||[];if(!items.length){box.innerHTML=`<div class="chat-bubble assistant"><span class="chat-avatar">✚</span><div><strong>Medical Navigator</strong><p>Hallo! Was ist seit deinem letzten Eintrag neu? Du kannst Symptome, Veränderungen, neue Laborbefunde oder Untersuchungen beschreiben.</p><small>Deine Eingaben bleiben zunächst lokal in deinem verschlüsselten Datentresor.</small></div></div>`;return}box.innerHTML=items.map(m=>`<div class="chat-bubble ${m.role==='user'?'user':'assistant'}">${m.role==='assistant'?'<span class="chat-avatar">✚</span>':''}<div>${m.role==='assistant'?'<strong>Medical Navigator</strong>':''}<p>${escapeHTML(m.text)}</p>${m.note?`<small>${escapeHTML(m.note)}</small>`:''}</div></div>`).join('');box.scrollTop=box.scrollHeight}
function parseDurationDate(text){const t=text.toLowerCase();let d=new Date();let m=t.match(/seit\s+(\d+)\s+(tag(?:en)?|woche(?:n)?|monat(?:en)?|jahr(?:en)?)/);if(m){const n=Number(m[1]),unit=m[2];if(unit.startsWith('tag'))d.setDate(d.getDate()-n);else if(unit.startsWith('woch'))d.setDate(d.getDate()-7*n);else if(unit.startsWith('monat'))d.setMonth(d.getMonth()-n);else d.setFullYear(d.getFullYear()-n);return d.toISOString().slice(0,10)}if(/seit gestern/.test(t)){d.setDate(d.getDate()-1);return d.toISOString().slice(0,10)}if(/seit heute/.test(t))return today();return today()}
function parseSymptomFromChat(text){const t=text.trim();const match=t.match(/(?:seit\s+(?:\d+\s+(?:tag(?:en)?|woche(?:n)?|monat(?:en)?|jahr(?:en)?)|gestern|heute)\s+)?(?:habe ich\s+|ich habe\s+|leide unter\s+|symptom:\s*)?(.+?)(?:[,.;]|\s+(?:mit\s+|stärke\s+|intensität\s+))?$/i);if(!match)return null;let name=match[1].trim().replace(/^(?:seit\s+\d+\s+\w+\s+)?/i,'').replace(/^(?:habe ich|ich habe|leide unter)\s+/i,'').trim();if(name.length<4||name.length>90)return null;const known=/kopfschmerz|schwindel|übelkeit|uebelkeit|herzrasen|atemnot|husten|bauchschmerz|rückenschmerz|rueckenschmerz|müdigkeit|muedigkeit|taubheit|kribbeln|sehstörung|sehstoerung|druckgefühl|druckgefuehl|nackenschmerz|durchfall|verstopfung|juckreiz|brennen/i;if(!known.test(name)&&!/^neues symptom:/i.test(t)&&!/^symptom:/i.test(t))return null;name=name.replace(/^neues symptom:\s*/i,'').replace(/^symptom:\s*/i,'').replace(/^habe ich\s+/i,'').replace(/^ich habe\s+/i,'').replace(/^leide unter\s+/i,'').trim();const severityMatch=t.match(/(?:stärke|intensität)\s*(\d{1,2})\s*(?:\/\s*10)?/i)||t.match(/(\d{1,2})\s*\/\s*10/);const severity=severityMatch?Math.min(10,Number(severityMatch[1])):null;const date=parseDurationDate(t);return {name,date,ongoing:!/(einmalig|nur kurz|ist vorbei|abgeklungen)/i.test(t),pattern:/schubweise|episodisch/.test(t)?'episodic':/täglich|jeden tag|schwankend/.test(t)?'daily_fluctuating':'continuous',severity,notes:t,location:''}}
async function submitChat(text){const raw=text.trim();if(!raw)return;vault.chat ||= [];vault.chat.push({id:crypto.randomUUID(),role:'user',text:raw,date:today()});const symptom=parseSymptomFromChat(raw);let reply='Danke, ich habe deine Nachricht im medizinischen Chatverlauf gespeichert. Ich habe daraus noch keinen strukturierten Datensatz erstellt. Du kannst Laborbefunde über „Dokumente“ hochladen und Untersuchungen im entsprechenden Bereich erfassen.';if(symptom){const duplicate=(vault.symptoms||[]).find(x=>x.name.toLowerCase()===symptom.name.toLowerCase()&&x.ongoing);if(duplicate){reply=`Ich vermute, dass „${symptom.name}“ bereits als Dauersymptom gespeichert ist. Ich habe keinen zweiten Eintrag angelegt. Deine neue Nachricht bleibt im Chatverlauf.`}else{vault.symptoms.push({id:crypto.randomUUID(),...symptom});reply=`Ich habe „${symptom.name}“ als ${symptom.ongoing?'aktuell bestehendes Symptom':'Symptom'} in deinen Verlauf übernommen. Beginn: ${fmt(symptom.date)}${symptom.severity===null?' · Stärke noch nicht angegeben':` · Stärke ${symptom.severity}/10`}. Bitte prüfe den erkannten Namen und Beginn im Bereich „Symptome“; bei relativen Angaben wie „vor zwei Wochen“ wird das Datum aus dem heutigen Datum berechnet.`}}vault.chat.push({id:crypto.randomUUID(),role:'assistant',text:reply,date:today()});await save();renderChat();}
$('#chatForm')?.addEventListener('submit',async e=>{e.preventDefault();const input=$('#chatInput');const text=input.value;input.value='';await submitChat(text)});
$$('[data-chat-fill]').forEach(b=>b.addEventListener('click',()=>{$('#chatInput').value=b.dataset.chatFill;$('#chatInput').focus()}));
function setupDefaults(){$('#symptomForm [name=date]').value=today();$('#labForm [name=date]').value=today()}
async function setupOrUnlock(){await openDB();const existing=await getVault();const lock=$('#lockScreen'),app=$('#app');if(existing){$('#lockIntro').textContent='Gib dein Passwort ein, um deinen lokalen Datentresor zu öffnen.';$('#passwordLabel').textContent='Passwort';$('#passwordInput').autocomplete='current-password';$('#unlockBtn').textContent='Datentresor öffnen';}$('#unlockBtn').onclick=async()=>{const p=$('#passwordInput').value;if(p.length<10){$('#lockError').textContent='Bitte mindestens 10 Zeichen verwenden.';return}try{if(existing){const meta=await getMeta();cryptoKey=await derive(p,un64(meta.salt));vault=await openSealed(existing); vault.investigations ||= []; vault.chat ||= []; }else{const salt=crypto.getRandomValues(new Uint8Array(16));cryptoKey=await derive(p,salt);await putMeta({salt:b64(salt)});vault={symptoms:[],labs:[],documents:[],investigations:[],chat:[]};await save()}lock.classList.add('hidden');app.classList.remove('hidden');$('#passwordInput').value='';setupDefaults();renderAll();showView('chat')}catch(e){$('#lockError').textContent='Passwort falsch oder Datensatz beschädigt. Bitte erneut versuchen.'}}}
function putMeta(meta){return new Promise((res,rej)=>{const r=tx('readwrite').put(meta,'meta');r.onsuccess=()=>res();r.onerror=()=>rej(r.error)})}
function getMeta(){return new Promise((res,rej)=>{const r=tx().get('meta');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
$('#refreshDdx').addEventListener('click',()=>{renderDifferential();toast('Auswertung aktualisiert.');});
$('#saveDdxNotes').addEventListener('click',async()=>{vault.ddxClinicianNotes=$('#ddxClinicianNotes').value.trim();await save();toast('Notiz verschlüsselt gespeichert.');});

$('#symptomForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);vault.symptoms.push({id:crypto.randomUUID(),name:f.get('name').trim(),date:f.get('date'),endDate:f.get('endDate')||'',ongoing:f.get('ongoing')==='on',pattern:f.get('pattern')||'single',severity:Number(f.get('severity')),location:f.get('location').trim(),notes:f.get('notes').trim()});await save();e.target.reset();setupDefaults();$('#severityOutput').textContent='5/10';toast('Symptom verschlüsselt gespeichert.')});
$('#investigationForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);vault.investigations ||= [];vault.investigations.push({id:crypto.randomUUID(),test:String(f.get('test')).trim(),date:f.get('date'),result:String(f.get('result')||'').trim(),conditions:String(f.get('conditions')||'').trim(),status:f.get('status')});await save();e.target.reset();$('#investigationForm [name=date]').value=today();toast('Untersuchung verschlüsselt gespeichert.');});
$('#symptomForm [name=severity]').addEventListener('input',e=>$('#severityOutput').textContent=e.target.value+'/10');
$('#labForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);vault.labs.push({id:crypto.randomUUID(),name:f.get('name').trim(),value:f.get('value').trim().replace(',','.'),unit:f.get('unit').trim(),date:f.get('date'),refMin:f.get('refMin').trim(),refMax:f.get('refMax').trim(),source:f.get('source').trim(),notes:f.get('notes').trim()});await save();e.target.reset();setupDefaults();toast('Laborwert verschlüsselt gespeichert.')});
$('#fileInput').addEventListener('change',async e=>{
 const files=[...e.target.files];if(!files.length)return;
 if(files.filter(f=>f.type.startsWith('image/')).length>1){toast('Bitte Bilder einzeln hochladen, damit jedes Bild separat geprüft und zugeordnet werden kann.');e.target.value='';return}
 for(const file of files){
  if(file.size>15*1024*1024){toast(file.name+' ist größer als 15 MB und wurde übersprungen.');continue}
  const isImage=file.type.startsWith('image/');
  if(isImage){
   const data=await file.arrayBuffer(),doc={id:crypto.randomUUID(),name:file.name,size:file.size,type:$('#docType').value==='Automatisch erkennen'?'Medizinisches Bild':$('#docType').value,date:today(),mime:file.type||'application/octet-stream',data:b64(data),kind:'image',extractionStatus:'Bildprüfung ausstehend'};
   showImageReview(file,doc);
   try{
    setImageOcrStatus('Bild wird lokal auf lesbaren Text geprüft. Das kann etwas dauern.');
    const text=await ocrImage(file);pendingImage.ocrText=text;$('#imageOcrText').value=text;
    if(text.trim()){ $('#imageOcrTextWrap').classList.remove('hidden');const detected=extractLabCandidates(text);setImageOcrStatus(detected.length?`Texterkennung abgeschlossen. ${detected.length} mögliche Laborwerte gefunden; nach dem Speichern kannst du sie prüfen.`:'Texterkennung abgeschlossen. Kein eindeutiger Laborwert erkannt. Bitte Text kontrollieren.');pendingImage.labCandidates=detected; }
    else setImageOcrStatus('Kein gut lesbarer Text erkannt. Bei Haut-, Ultraschall- und radiologischen Bildern ist das erwartbar.',true);
    const guessed=guessImageCategory(file.name,text);
    if($('#docType').value==='Automatisch erkennen')$('#imageCategory').value=guessed;
   }catch(err){setImageOcrStatus('Texterkennung nicht verfügbar: '+err.message+'. Du kannst das Bild trotzdem manuell einordnen und speichern.',true)}
  }else if(file.type==='application/pdf'||file.name.toLowerCase().endsWith('.pdf')){
   const data=await file.arrayBuffer(),doc={id:crypto.randomUUID(),name:file.name,size:file.size,type:$('#docType').value==='Automatisch erkennen'?'PDF-Dokument':$('#docType').value,date:today(),mime:file.type||'application/pdf',data:b64(data),extractionStatus:'nicht ausgewertet'};
   setExtractStatus('PDF wird lokal im Browser gelesen: '+file.name);
   try{
    const pdfRead=await readPdfSmart(file),text=pdfRead.text,candidates=extractLabCandidates(text);doc.extractedText=text.slice(0,1500000);doc.extractionMethod=pdfRead.method;doc.pageCount=pdfRead.pageCount;doc.processedPages=pdfRead.processedPages;doc.pageStats=pdfRead.pageStats;
    const high=candidates.filter(c=>c.confidence==='high'),uncertain=candidates.filter(c=>c.confidence!=='high');const docDate=parseGermanDate(text)||doc.date;
    doc.ocrCandidateCount=candidates.length;doc.ocrUncertainCount=uncertain.length;doc.extractionStatus=`${pdfRead.method}: ${high.length} Werte mit hoher technischer Sicherheit übernommen; ${uncertain.length} unsichere Vorschläge zurückgehalten`;
    vault.documents.push(doc);for(const c of high){vault.labs.push({id:crypto.randomUUID(),name:c.name,value:normalizeNumber(c.value),unit:c.unit||'',date:docDate,refMin:c.refMin||'',refMax:c.refMax||'',refText:c.refText||'',source:file.name,sourceDocumentId:doc.id,sourcePage:c.page||'',ocrConfidence:'high',ocrFlag:c.flag||'',notes:'Automatisch aus PDF-OCR übernommen; nicht unabhängig medizinisch validiert.'});}await save();
    setExtractStatus(candidates.length?`${pdfRead.method}: ${pdfRead.processedPages}/${pdfRead.pageCount} Seiten verarbeitet; ${high.length} Werte mit hoher technischer Sicherheit übernommen; ${uncertain.length} unsichere Vorschläge zurückgehalten.`:`PDF gespeichert; ${pdfRead.processedPages}/${pdfRead.pageCount} Seiten verarbeitet, aber keine ausreichend sicheren Laborzeilen erkannt.`,!candidates.length||uncertain.length>0);
   }catch(err){vault.documents.push(doc);await save();setExtractStatus('PDF gespeichert, aber nicht ausgelesen: '+err.message,true)}
  }else{
   const data=await file.arrayBuffer();vault.documents.push({id:crypto.randomUUID(),name:file.name,size:file.size,type:$('#docType').value==='Automatisch erkennen'?'Sonstiges':$('#docType').value,date:today(),mime:file.type||'application/octet-stream',data:b64(data),extractionStatus:'Datei archiviert'});await save();toast(file.name+' archiviert.');
  }
 }
 e.target.value='';
});


$('#saveImageReview').addEventListener('click',async()=>{
 if(!pendingImage)return;
 const category=$('#imageCategory').value,date=$('#imageDate').value;
 if(!date){toast('Bitte Datum prüfen oder eintragen.');return}
 const d=pendingImage.doc;d.type=category;d.date=date;d.location=$('#imageLocation').value.trim();d.notes=$('#imageNotes').value.trim();d.ocrText=$('#imageOcrText').value.trim();d.extractionStatus=d.ocrText?'Bild archiviert · Text erkannt (ungeprüft)':'Bild archiviert · kein Text erkannt';
 d.imageMeta={category,location:d.location,notes:d.notes};
 vault.documents.push(d);
 const candidates=pendingImage.labCandidates||[];
 const reviewName=d.name;
 const reviewDate=d.date;
 const high=candidates.filter(c=>c.confidence==='high');
 const uncertain=candidates.filter(c=>c.confidence!=='high');
 d.ocrCandidateCount=candidates.length; d.ocrUncertainCount=uncertain.length;
 for(const c of high){vault.labs.push({id:crypto.randomUUID(),name:c.name,value:normalizeNumber(c.value),unit:c.unit||'',date:reviewDate,refMin:c.refMin||'',refMax:c.refMax||'',refText:c.refText||'',source:reviewName,sourceDocumentId:d.id,ocrConfidence:'high',ocrFlag:c.flag||'',notes:'Automatisch aus OCR übernommen; nicht unabhängig medizinisch validiert.'});}
 d.extractionStatus=`OCR: ${high.length} Werte mit hoher technischer Sicherheit übernommen; ${uncertain.length} unsichere Vorschläge nicht als Laborwerte übernommen`; 
 URL.revokeObjectURL(pendingImage.objectUrl);pendingImage=null;$('#imageReview').classList.add('hidden');await save();
 if(candidates.length){setExtractStatus(`${high.length} Werte mit hoher technischer OCR-Sicherheit strukturiert übernommen; ${uncertain.length} unsichere Vorschläge bleiben beim Dokument und werden nicht medizinisch interpretiert.`,uncertain.length>0);}
 toast('Bild und Angaben verschlüsselt gespeichert.');
});
$('#cancelImageReview').addEventListener('click',()=>{if(pendingImage?.objectUrl)URL.revokeObjectURL(pendingImage.objectUrl);pendingImage=null;$('#imageReview').classList.add('hidden');toast('Bildprüfung verworfen; nichts gespeichert.')});

$('#candidateList').addEventListener('input',e=>{const i=Number(e.target.dataset.candidate),field=e.target.dataset.field;if(field&&pendingExtraction?.candidates[i])pendingExtraction.candidates[i][field]=e.target.value});
$('#candidateList').addEventListener('change',e=>{if(e.target.matches('[data-candidate-check]')){const i=Number(e.target.dataset.candidateCheck);if(pendingExtraction?.candidates[i])pendingExtraction.candidates[i].selected=e.target.checked}});
$('#confirmExtract').addEventListener('click',async()=>{
 if(!pendingExtraction)return;const date=$('#reviewDate').value;if(!date){toast('Bitte Befunddatum prüfen und eintragen.');return}
 const chosen=pendingExtraction.candidates.filter(c=>c.selected&&c.name.trim()&&c.value.trim());if(!chosen.length){toast('Bitte mindestens einen Wert markieren.');return}
 for(const c of chosen)vault.labs.push({id:crypto.randomUUID(),name:c.name.trim(),value:normalizeNumber(c.value),unit:c.unit.trim(),date,refMin:c.refMin.trim(),refMax:c.refMax.trim(),source:pendingExtraction.documentName,sourceDocumentId:pendingExtraction.documentId||null,notes:`OCR-Vorschlag (${c.confidence||'unbekannt'} Sicherheit). Automatisch übernommen; bei Unsicherheit nicht als gesicherter Befund interpretieren.`,ocrConfidence:c.confidence||'unknown',ocrFlag:c.flag||''});
 pendingExtraction=null;await save();renderExtractionReview();toast(chosen.length+' geprüfte Werte übernommen.');
});
$('#discardExtract').addEventListener('click',()=>{pendingExtraction=null;renderExtractionReview();toast('Vorschläge verworfen. Das Originaldokument bleibt gespeichert.')});

document.addEventListener('click',async e=>{const rp=e.target.closest('[data-reprocess]');if(rp){const d=vault.documents.find(x=>x.id===rp.dataset.reprocess);if(!d||!d.data){toast('Dateiinhalt fehlt im Archiv.');return}try{rp.disabled=true;rp.textContent='Lese aus …';const blob=new Blob([un64(d.data)],{type:d.mime||'application/octet-stream'});let text='';if((d.mime||'').startsWith('image/')||d.kind==='image'){text=await ocrImage(blob);d.ocrText=text;}else if((d.mime||'').includes('pdf')||d.name.toLowerCase().endsWith('.pdf')){const pdfRead=await readPdfSmart(blob);text=pdfRead.text;d.extractionMethod=pdfRead.method;d.extractedText=text.slice(0,1500000);d.pageCount=pdfRead.pageCount;d.processedPages=pdfRead.processedPages;d.pageStats=pdfRead.pageStats;}else{toast('Erneutes Auslesen ist derzeit für Bilder und PDFs verfügbar.');return}const candidates=extractLabCandidates(text);d.extractionStatus=text.trim()?`Erneut ausgelesen (${d.extractionMethod||'PDF'}) · ${d.processedPages?`${d.processedPages}/${d.pageCount} Seiten · `:''}${candidates.length} mögliche Laborwerte (ungeprüft)`:'Kein lesbarer Text erkannt';await save();renderDocs();if(candidates.length){const date=parseGermanDate(text)||d.date;const high=candidates.filter(c=>c.confidence==='high');const uncertain=candidates.filter(c=>c.confidence!=='high');d.ocrCandidateCount=candidates.length;d.ocrUncertainCount=uncertain.length;for(const c of high){vault.labs.push({id:crypto.randomUUID(),name:c.name,value:normalizeNumber(c.value),unit:c.unit||'',date,refMin:c.refMin||'',refMax:c.refMax||'',refText:c.refText||'',source:d.name,sourceDocumentId:d.id,sourcePage:c.page||'',ocrConfidence:'high',ocrFlag:c.flag||'',notes:'Automatisch aus OCR übernommen; nicht unabhängig medizinisch validiert.'});}d.extractionStatus=`Erneut ausgelesen: ${d.processedPages||'—'}/${d.pageCount||'—'} Seiten; ${high.length} technisch sichere Werte übernommen; ${uncertain.length} unsichere Vorschläge zurückgehalten`;await save();setExtractStatus(`${high.length} Werte mit hoher technischer OCR-Sicherheit übernommen; ${uncertain.length} unsichere Vorschläge nicht als Laborwerte übernommen.`,uncertain.length>0);}else setExtractStatus('Auslesen abgeschlossen, aber keine sicheren Laborwerte erkannt. Der erkannte Text bleibt beim Dokument gespeichert.',true);toast('Befund erneut ausgelesen.');}catch(err){toast('Auslesen fehlgeschlagen: '+err.message)}finally{if(rp.isConnected){rp.disabled=false;rp.textContent='Erneut auslesen'}}return}const del=e.target.closest('[data-delete]');if(del){if(!confirm('Diesen Eintrag wirklich löschen?'))return;vault[del.dataset.delete]=vault[del.dataset.delete].filter(x=>x.id!==del.dataset.id);await save();toast('Eintrag gelöscht.')}const st=e.target.closest('[data-showtext]');if(st){const d=vault.documents.find(x=>x.id===st.dataset.showtext);if(d)alert(d.ocrText||d.extractedText||'Kein Text vorhanden.')}const dl=e.target.closest('[data-download]');if(dl){const d=vault.documents.find(x=>x.id===dl.dataset.download);if(!d)return;const bytes=un64(d.data);const url=URL.createObjectURL(new Blob([bytes],{type:d.mime}));const a=document.createElement('a');a.href=url;a.download=d.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}});
$$('.tab').forEach(t=>t.addEventListener('click',()=>showView(t.dataset.view)));
$('#lockBtn').addEventListener('click',()=>{cryptoKey=null;vault={symptoms:[],labs:[],documents:[]};$('#app').classList.add('hidden');$('#lockScreen').classList.remove('hidden');$('#lockIntro').textContent='Gib dein Passwort ein, um deinen lokalen Datentresor zu öffnen.';$('#passwordLabel').textContent='Passwort';$('#unlockBtn').textContent='Datentresor öffnen';$('#passwordInput').autocomplete='current-password'});
$('#exportBtn').addEventListener('click',async()=>{const blob=await seal(vault);const meta=await getMeta();const backup={format:'medical-navigator-encrypted-backup',version:1,salt:meta.salt,iv:blob.iv,data:blob.data,createdAt:new Date().toISOString()};const url=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='medical-navigator-backup.mnbackup';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);toast('Verschlüsseltes Backup erstellt.')});
$('#backupInput').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{const backup=JSON.parse(await f.text());if(backup.format!=='medical-navigator-encrypted-backup')throw Error('format');const p=prompt('Passwort des Backups eingeben:');if(!p)return;const key=await derive(p,un64(backup.salt));const restored=await openSealed({iv:backup.iv,data:backup.data},key);if(!confirm('Backup importieren? Die aktuell gespeicherten Daten werden ersetzt.'))return;cryptoKey=key;vault=restored;await putMeta({salt:backup.salt});await save();toast('Backup wiederhergestellt.')}catch(err){alert('Backup konnte nicht geöffnet werden. Prüfe Datei und Passwort.')}e.target.value=''});
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
setupOrUnlock().catch(e=>{$('#lockError').textContent='Lokaler Speicher konnte nicht geöffnet werden. Bitte Safari neu starten.'});
