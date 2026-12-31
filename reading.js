/* Private reading tools. Only selected cards enter the ordinary library sync. */
// The same parser runs in a dedicated worker and in browsers without worker support.
(()=>{
 const worker=typeof window==='undefined';
 const bad=()=>new Error(worker?'Invalid file':tx('Check the file format and size.','Проверьте формат и размер файла.'));
 const hash=s=>{let h=2166136261,j=5381;for(const c of s){h=Math.imul(h^c.codePointAt(0),16777619);j=Math.imul(j,33)^c.codePointAt(0)}return (h>>>0).toString(36)+'_'+(j>>>0).toString(36)};
 const token=/[a-z]+(?:'[a-z]+)*/gi;
 function parseText(raw,cards,partsOnly=false){
  const words=new Map(),parts=[],dictionary=new Set(),known=new Set();
  for(const [key,mastered] of cards){
   dictionary.add(key);if(mastered)known.add(key);
  }
  let total=0,covered=0,part,offset=0;
  if(raw.length>4000000)throw bad();
  for(const line of raw.replace(/[’‘]/g,"'").replace(/[<>\0]/g,' ').split(/\n+|(?<=[.!?])\s+/)){
   const s=line.trim().replace(/\s+/g,' ');if(!s)continue;
   for(let pos=0;pos<s.length;){
    const last=pos+480,end=last>=s.length?s.length:Math.max(pos+1,s.lastIndexOf(' ',last)>pos?s.lastIndexOf(' ',last):last);
    const sentence=s.slice(pos,end).trim();pos=end;
    if(!part||part.text.length+sentence.length>1100){part={text:'',n:0,hits:0};parts.push(part)}
    part.text+=(part.text?' ':'')+sentence;
    const matches=Array.from(sentence.matchAll(token));
    for(const m of matches){
     const key=m[0].toLowerCase();if(key.length>60||key.length===1&&!['a','i'].includes(key))continue;
     if(++total>450000||words.size>60000)throw bad();
     part.n++;if(known.has(key)){covered++;part.hits++}
     if(partsOnly){words.set(key,true);continue}
     let item=words.get(key);if(!item){item={key,count:0,examples:[],exists:dictionary.has(key)};words.set(key,item)}
     item.count++;
     const score=Math.abs(matches.length-8)+(!/[.!?]$/.test(sentence)?4:0)+(matches.length<3?10:0);
     if(item.examples.some(x=>x.text===sentence)||item.examples.length===2&&item.examples[1].score<=score)continue;
     item.examples.push({text:sentence,score,parts:[sentence.slice(0,m.index),m[0],sentence.slice(m.index+m[0].length)]});
     item.examples.sort((a,b)=>a.score-b.score);item.examples.length=Math.min(2,item.examples.length);
    }
   }
  }
  if(!total)throw bad();
  if(partsOnly)return {parts:parts.filter(p=>p.n)};
  const ranked=[...words.values()].sort((a,b)=>b.count-a.count);
  for(const x of ranked){offset+=x.count;x.cover=100*offset/total}
  return {ranked,total,covered,parts:parts.filter(p=>p.n)};
 }
 function makeBook(name,sections){
  if(typeof name!=='string'||!name.trim()||!Array.isArray(sections)||!sections.length||sections.length>150)throw bad();
  name=name.trim().slice(0,100);
  const parts=[];
  for(const section of sections){
   if(typeof section.text!=='string')throw bad();
   const a=parseText(section.text,[],true).parts;
   for(let i=0;i<a.length;i+=2){
    const text=a.slice(i,i+2).map(p=>p.text).join(' ');
    parts.push({text,label:String(section.label||'').slice(0,100)});
   }
  }
  return {id:hash(name.toLowerCase()),name,parts};
 }

 const compute=job=>job.kind==='book'?makeBook(job.name,job.sections):parseText(job.raw,job.cards);
 if(worker){
  self.onmessage=({data})=>{
   try{self.postMessage({result:compute(data)})}catch{self.postMessage({invalid:true})}
  };
  return;
 }
 const sourceURL=document.currentScript?.src||'reading.js';
 async function processText(job,size){
  if(size<50000||typeof Worker==='undefined')return compute(job);
  let task,reply;
  try{
   reply=await new Promise((resolve,reject)=>{
    task=new Worker(sourceURL);
    task.onerror=task.onmessageerror=reject;
    task.onmessage=e=>resolve(e.data);
    task.postMessage(job);
   });
  }catch{return compute(job)}
  finally{task?.terminate()}
  if(reply.invalid)throw bad();
  return reply.result;
 }
 function buildBook(name,sections){
  if(!Array.isArray(sections)||sections.length>150)throw bad();
  return processText({kind:'book',name,sections},sections.reduce((n,x)=>n+(x?.text?.length||0),0));
 }
 const lexicon=cards=>cards.map(w=>[(w.stem||w.en).toLowerCase().replace(/^to /,''),learned(w)]);
 const analyze=(raw,cards)=>parseText(raw,lexicon(cards));
window.WFReading=(()=>{
 const pref='wf_reading_preferences',storage=()=>window.WFProfiles?.storage||localStorage;
 let prefs={};
 try{prefs=JSON.parse(storage().getItem(pref))||{}}catch{}
 const starKeys=['showWordStar','showDefinitionStar','showStar'],starClasses=['hide-word-star','hide-definition-star','hide-example-star'];
 const starsVisible=()=>typeof prefs.showStars==='boolean'?prefs.showStars:starKeys.some(key=>prefs[key]!==false);
 const visibilityOptions=[
  ['showStars','Show stars on cards','Показывать звёздочки на карточках'],
  ['showCardSource','Word source','Источник слова'],
  ['showSource','Example sources','Источники предложений']
 ];
 function interfaceControls(anchor){
  for(const [key,en,ru] of visibilityOptions){
   const row=document.createElement('label'),text=document.createElement('span'),input=document.createElement('input');
   row.className='srow';text.textContent=tx(en,ru);
   input.id=key;input.type='checkbox';input.className='swi';input.checked=key==='showStars'?starsVisible():prefs[key]!==false;
   input.onchange=()=>{const next={...prefs,[key]:input.checked};if(key==='showStars')for(const old of starKeys)next[old]=input.checked;if(!save(next))input.checked=key==='showStars'?starsVisible():prefs[key]!==false};
   row.append(text,input);anchor.before(row);
  }
 }
 function applyVisibility(){
  for(const cls of starClasses)document.documentElement.classList.toggle(cls,!starsVisible());
  for(const [key,cls] of [['showCardSource','hide-card-source'],['showSource','hide-example-source']])document.documentElement.classList.toggle(cls,prefs[key]===false);
 }
 applyVisibility();
 const save=next=>{if(!storeJSON(pref,next))return false;prefs=next;applyVisibility();return true};
 const title=s=>/harry[ ._-]+potter/i.test(s)?'Harry Potter':/the[ ._-]+office(?=[^a-z]|$)/i.test(s)?'The Office':s;
 const sourceCode=s=>{const t=title(s);return t==='Harry Potter'?'h':t==='The Office'?'o':hash(t)};
 function source(w,i){
  const k=exampleKey(w,i),match=/^wftext:([ho]):|:wfsource:([\w-]+)$/.exec(k);
  if(match)return match[1]||match[2];
  const legacy=w.exampleSources?.[k];
  if(legacy==='h'||legacy==='o')return legacy;
  if(k.includes(':anki:')&&w.ankiDeckName)return ({'Harry Potter':'h','The Office':'o'})[title(w.ankiDeckName)]||'base';
  return 'base';
 }
 function options(){
  const m=new Map([['base',tx('Other / unknown','Другие и без метки')],['h','Harry Potter'],['o','The Office']]);
  for(const [id,t] of Object.entries(prefs.names||{}))m.set(id,t);
  for(const name of L.en.blockNames){
   const t=name?.match(/^Anki · 📖 (.+?)::/u)?.[1];
   if(t)m.set(sourceCode(t),title(t));
  }
  for(const [code,name] of localTitles)if(!m.has(code))m.set(code,name);
  return m;
 }
 const mark=(w,i)=>prefs.tags?.[exampleKey(w,i)]||{};
 let inferred=new Map(),localTitles=new Map();
 const origin=(w,i)=>{
  const src=mark(w,i).source||source(w,i);
  return src==='base'&&!mark(w,i).source&&inferred.size?inferred.get(exampleKey(w,i))||src:src;
 };
 // Select by source without changing positions or the keys used by recordings.
 function visible(w,i,page){
  const src=origin(w,i);
  if(prefs.sources&&!prefs.sources.includes(src))return false;
  const defs=definitionPages(w);
  const eligible=j=>{
   const sense=mark(w,j).sense;
   return page==null||!sense||!defs.includes(sense)||defs[page]===sense;
  };
  if(!eligible(i))return false;
  if((src!=='h'&&src!=='o')||w.ex.length<=3)return true;
  const favorite=j=>typeof sentenceFavorites!=='undefined'&&sentenceFavorites.has(exampleKey(w,j));
  const starred=favorite(i);
  let before=0;
  for(let j=0;j<w.ex.length;j++){
   if(j===i||origin(w,j)!==src||!eligible(j))continue;
   const other=favorite(j);
   if((other&&!starred)||(other===starred&&j<i))if(++before===3)return false;
  }
  return true;
 }
 function dialog(heading){
  const d=document.createElement('dialog');d.className='wf-reader';
  d.innerHTML='<header><strong></strong><button type="button" class="pill">×</button></header><section></section>';
  d.querySelector('strong').textContent=heading;d.querySelector('button').onclick=()=>d.close();
  d.addEventListener('cancel',e=>{if(!d.querySelector('header button').disabled){e.preventDefault();d.close()}});d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();return d;
 }
 function field(parent,label,values,current){
  const el=document.createElement('label'),select=document.createElement('select');
  el.textContent=label;for(const [v,t] of values)select.add(new Option(t,v,false,v===current));
  el.append(select);parent.append(el);return select;
 }
 function button(el,text,fn){
  const b=document.createElement('button');b.type='button';b.className='btn g';b.textContent=text;b.onclick=fn;el.append(b);return b;
 }
 function settings(card){
  const d=dialog(tx('Study examples','Примеры в карточках')),box=d.querySelector('section'),names=options();
  let meaning,src;
  if(card){
   const {w,i}=card;
   const p=document.createElement('p');p.textContent=w.ex[i].slice(0,3).join('');box.append(p);
   src=field(box,tx('Source','Источник'),names,origin(w,i));
   const pages=definitionPages(w);
   if(pages.length>1)meaning=field(box,tx('Show with','Показывать со значением'),[['',tx('All meanings','Все значения')],...pages.map((t,j)=>[t,(j+1)+' · '+t])],mark(w,i).sense);
  }
  const filters=document.createElement('fieldset');
  filters.innerHTML='<legend>'+tx('Sources for all cards','Источники для всех карточек')+'</legend>';box.append(filters);
  const checks=[];
  for(const [id,t] of names){
   const label=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=!prefs.sources||prefs.sources.includes(id);c.value=id;checks.push(c);label.append(c,t);filters.append(label);
  }
  const limit=field(box,tx('Initially show','Показывать сразу'),[['2','2'],['1','1'],['0',tx('All','Все')]],String(prefs.limit??2));
  const help=document.createElement('small');help.textContent=tx('Up to three per source for Harry Potter and The Office. Favorites first. Clear all sources to hide examples.','Harry Potter и The Office — до трёх примеров из каждого источника. Приоритет у избранных. Снимите все отметки, чтобы скрыть примеры.');box.append(help);
  button(box,tx('Save','Сохранить'),()=>{
   const ids=checks.filter(x=>x.checked).map(x=>x.value);
   const next={...prefs,sources:ids.length===checks.length?null:ids,limit:+limit.value};
   if(card)next.tags={...prefs.tags,[exampleKey(card.w,card.i)]:{source:src.value,sense:meaning?.value||''}};
   if(!save(next))return;
   d.close();WFSpeech.stop();document.querySelectorAll('.wc').forEach(el=>{el.studyAudio?.cancelQueue();el.refreshSources?.()});
  });
 }
 function paint(root,w,page){
  const rows=[...root.querySelectorAll('.ex[data-idx]')];if(!rows.length)return;
  const names=options(),matches=rows.filter((row,i)=>visible(w,i,page));
  let more=root.querySelector('.wf-more');
  if(!more){more=document.createElement('button');more.className='pill wf-more';more.type='button';rows.at(-1).after(more)}
  const render=expanded=>{
   const limit=prefs.limit??2;
   rows.forEach((row,i)=>{
    const at=matches.indexOf(row);
    row.hidden=at<0||(!expanded&&!!limit&&at>=limit);
    const id=origin(w,i),name=id==='base'?'':names.get(id)?.trim();
    let label=row.querySelector('.wf-source');
    const editor=row.querySelector('.example-quick-editor');
    let assign=editor?.querySelector('.wf-assign-source');
    if(!name||/^(?:no (?:re)?source|без метки|нет источника)$/i.test(name)){
     label?.remove();
     if(editor&&!assign){
      assign=document.createElement('button');assign.className='pill wf-assign-source';assign.type='button';
      assign.onclick=()=>settings({w,i});editor.append(assign);
     }
     if(assign)assign.textContent=tx('Set source','Указать источник');
     return;
    }
    assign?.remove();
    if(!label){
     label=document.createElement('button');label.className='wf-source';label.type='button';
     label.onclick=()=>settings({w,i});
     const footer=row.querySelector('.sentence-footer');
     if(footer)footer.append(label);else row.querySelector('.exhead').after(label);
    }
    label.textContent=name+' ›';
    label.title=tx('Change source or meaning','Изменить источник или значение');
   });
   more.hidden=!limit||matches.length<=limit;
   more.textContent=expanded?tx('Collapse','Свернуть'):tx('More','Ещё')+' · '+Math.max(0,matches.length-limit);
   more.onclick=()=>render(!expanded);
  };
  root.refreshSources=()=>paint(root,w,page);render(false);
 }

 function xml(s){
  if(/<!ENTITY/i.test(s))throw bad();
  const doc=new DOMParser().parseFromString(s,'application/xml');
  if(doc.querySelector('parsererror'))throw bad();return doc;
 }
 const nodes=(doc,tag)=>Array.from(doc.getElementsByTagNameNS('*',tag));
 async function extract(file){
  if(file.size>32*1024*1024)throw bad();
  const ext=file.name.split('.').pop().toLowerCase();
  if(ext==='epub'){
   if(!window.JSZip)await WFLoadScript('vendor/jszip.min.js');
   const zip=await JSZip.loadAsync(await file.arrayBuffer());let left=12*1024*1024;
   async function read(path){
    const e=zip.file(path);if(!e||!Number.isFinite(e._data?.uncompressedSize)||(left-=e._data.uncompressedSize)<0)throw bad();
    return xml((await e.async('string')).replace(/&nbsp;/g,' '));
   }
   const opf=nodes(await read('META-INF/container.xml'),'rootfile')[0]?.getAttribute('full-path');
   if(!opf)throw bad();
   const doc=await read(opf),paths=new Map(nodes(doc,'item').map(n=>[n.id,n.getAttribute('href')]));
   const out=[],seen=new Set();
   for(const node of nodes(doc,'itemref')){
    const href=paths.get(node.getAttribute('idref'));if(!href||node.getAttribute('linear')==='no')continue;
    const url=new URL(href,new URL(opf,'https://reader.invalid/'));
    if(url.origin!=='https://reader.invalid'||seen.has(url.pathname))continue;
    seen.add(url.pathname);const x=await read(decodeURIComponent(url.pathname.slice(1)));
    nodes(x,'p').forEach(p=>out.push(p.textContent));
   }
   return out.join('\n');
  }
  if(file.size>12*1024*1024)throw bad();
  const text=(await file.text()).replace(/\r/g,'');
  if(ext==='fb2')return nodes(xml(text),'body').filter(b=>!b.getAttribute('name')).flatMap(b=>nodes(b,'p').filter(p=>!p.closest('title')).map(p=>p.textContent)).join('\n');
  if(['srt','vtt'].includes(ext))return text.split(/\n\s*\n/).map(c=>{
   const a=c.split('\n'),i=a.findIndex(s=>s.includes('-->'));
   return i<0?'':a.slice(i+1).join(' ').replace(/<[^>]*>|\[[^\]]*\]|\{\\[^}]*\}/g,'').replace(/^[- ]+/,'');
  }).join('\n');
  if(ext!=='txt')throw bad();return text;
 }
 function prepare(data,name,n,mode,cards){
  const notes=[],decks=[],code=sourceCode(name),end=Math.min(n,data.ranked.length);
  for(let i=0;i<end;i++){
   const item=data.ranked[i],id=Math.floor(i/500)+1,last=Math.min(id*500,end);
   if(i%500===0)decks.push({id,name:'📖 '+name+'::'+String(id).padStart(2,'0')+' · '+(i+1)+'–'+last+' · '+data.ranked[last-1].cover.toFixed(1)+'%'});
   notes.push({mid:1,id:'book-'+hash(name)+'-'+hash(item.key),decks:[id],fields:[item.key,...item.examples.map(x=>esc(x.text))],reading:{code,parts:item.examples.map(x=>x.parts)}});
  }
  const pkg={filename:name,notes,decks,media:new Map()},opt={model:1,mapping:WFAnki.guess(['Word','Example','Example2']),limit:'all',splitSize:'all',linkCards:cards,duplicateMode:mode};
  return {pkg,opt};
 }
 // Recover legacy merged clips only on exact phrase matches in a user-selected file.
 const norm=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 function phraseIndex(cards){
  const index=new Map();
  for(const w of cards)for(const [i,x] of (w.ex||[]).entries()){
   const key=exampleKey(w,i);
   if(source(w,i)!=='base'||mark(w,i).source)continue;
   const phrase=norm(x.slice(0,3).join('')),words=phrase.split(' ');
   if(words.length<4&&!(words.length>=2&&/\b(?:potter|dumbledore|hogwarts|hagrid|hermione|voldemort|dwight|schrute|dunder|mifflin|beesly|halpert)\b/.test(phrase)))continue;
   const prefix=words.slice(0,2).join(' ');
   if(!index.has(prefix))index.set(prefix,[]);
   index.get(prefix).push([key,phrase,words.length]);
  }
  return index;
 }
 function matches(raw,cards,index=phraseIndex(cards)){
  const found=[];
  if(!index.size)return found;
  for(const line of [raw]){
   const words=norm(line).split(' ');
   for(let i=0;i+2<=words.length;i++){
    const a=index.get(words[i]+' '+words[i+1]);if(!a)continue;
    for(const [key,phrase,length] of a)if(words.slice(i,i+length).join(' ')===phrase)found.push(key);
   }
  }
  return [...new Set(found)];
 }
 // Public prototype only. Replace the beta grant with verified entitlements before sales.
 const betaPremium=true;
 const bookNotice=()=>betaPremium
  ?tx('Book import · Premium is free during beta.','Импорт книг · Premium бесплатно на время беты.')
  :tx('Book import requires Premium.','Для импорта книг нужен Premium.');
 function checkBookAccess(files){
  if(!betaPremium&&files.some(f=>!/[.](srt|vtt)$/i.test(f.name)))throw new Error(bookNotice());
 }
 function open(){
  const d=dialog(tx('Book or subtitles','Книга или субтитры')),box=d.querySelector('section');
  box.innerHTML='<p>'+bookNotice()+'<br>FB2 · EPUB · SRT · VTT · TXT<br><small>'+tx('Select one book or several subtitle files.','Выберите книгу или несколько файлов субтитров.')+'</small></p><input type="file" multiple accept=".fb2,.epub,.srt,.vtt,.txt"><p role="status"></p><div></div>';
  const input=box.querySelector('input'),out=box.querySelector('[role=status]'),body=box.lastChild;
  input.onchange=async()=>{
   const file=input.files[0];if(!file)return;
   input.disabled=true;body.replaceChildren();out.textContent=tx('Reading…','Чтение…');
   try{
    const files=Array.from(input.files).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
    if(files.length>1&&files.some(f=>!/[.](srt|vtt)$/i.test(f.name)))throw bad();
    checkBookAccess(files);
    if(files.length>150||files.reduce((n,f)=>n+f.size,0)>32*1024*1024)throw bad();
    const chunks=[];
    for(const f of files){chunks.push(await extract(f));if(!d.isConnected)return}
    const raw=chunks.join('\n'),data=await processText({kind:'analysis',raw,cards:lexicon(W)},raw.length),{ranked,total,covered,parts}=data;
    if(!d.isConnected)return;
    out.textContent=tx('Word forms','Словоформы')+' · '+ranked.length+' / '+total+' · '+tx('Learned coverage','Покрытие выученными')+' '+(100*covered/total).toFixed(1)+'%';
    const name=document.createElement('input');name.maxLength=68;name.value=file.name.replace(/\.[^.]+$/,'').replace(/[:<>]/g,' ').trim().slice(0,68);
    if(files.length>1)name.value=title(name.value.replace(/[._]/g,' '));
    name.setAttribute('aria-label',tx('Deck name','Название колоды'));body.append(name);
    const size=field(body,tx('Top by frequency','По частотности'),[...new Set([500,1000,2000,4500,Math.min(10000,ranked.length)].filter(x=>x<=ranked.length))].map(x=>[String(x),String(x)]),'500');
    const mode=field(body,tx('Duplicates','Дубли'),[['merge',tx('Merge and link','Объединить и связать')],['skip',tx('Skip','Пропустить')]],'merge');
    const summary=document.createElement('p'),sample=document.createElement('small');body.append(summary,sample);
    const preview=()=>{
     const a=ranked.slice(0,+size.value),dup=a.filter(x=>x.exists).length;
     summary.textContent=tx('New','Новых')+' '+(a.length-dup)+' · '+tx('Existing','Уже есть')+' '+dup+' · '+tx('Coverage','Покрытие')+' '+a.at(-1).cover.toFixed(1)+'%';
     sample.textContent=a.slice(0,10).map(x=>x.key+' ×'+x.count).join(' · ');
    };size.onchange=mode.onchange=preview;preview();
    const help=document.createElement('p');help.textContent=tx('New cards start with examples only. Cards and examples can sync. The source file stays here.','Новые слова будут с примерами, без определений. Карточки и примеры могут синхронизироваться. Исходный файл остаётся на устройстве.');body.append(help);
    const found=matches(raw,W);
    if(found.length){
     const markOld=button(body,tx('Label matching old examples','Подписать старые примеры из файла')+' · '+found.length,()=>{
      const label=name.value.trim();if(!label)return;
      const tags={...prefs.tags},source=sourceCode(label);
      for(const id of found)tags[id]={...tags[id],source};
      if(save({...prefs,tags,names:{...prefs.names,[source]:title(label)}})){markOld.textContent=tx('Labeled','Подписано');markOld.disabled=true}
     });
    }
    const commit=button(body,tx('Create deck','Создать колоду'),async()=>{
     const label=name.value.replace(/[:<>\x00-\x1f]/g,' ').trim();if(!label){name.focus();return}
     const {pkg,opt}=prepare(data,label,+size.value,mode.value,W);
     const controls=d.querySelectorAll('button,input,select');controls.forEach(b=>b.disabled=true);d.oncancel=e=>e.preventDefault();
     try{
      await putBooks([await buildBook(label,chunks.map((text,i)=>({text,label:files.length>1?files[i].name:""})))]);
      const r=await WFAnki.importSelected(pkg,opt,{baseBlockCount:window.WF_IMPORT_BASE_BLOCKS,progress:(a,b)=>commit.textContent=Math.floor(100*a/b)+'%'});
      commit.textContent=tx('Added / linked / skipped','Новых / связано / пропущено')+' · '+[r.cards.length,r.linked||0,r.skipped||0].join(' / ');
      setTimeout(()=>location.reload(),1800);
     }catch(e){controls.forEach(b=>b.disabled=false);d.oncancel=null;commit.textContent=tx('Retry','Повторить');out.textContent=e.message}
    });commit.className='btn';
    const detail=document.createElement('details');detail.innerHTML='<summary>'+tx('Read passages','Читать отрывки')+'</summary><p></p><article></article>';body.append(detail);
    let at=0;
    function page(){
     const p=parts[at];detail.querySelector('p').textContent=(at+1)+' / '+parts.length+' · '+tx('Learned','Выучено')+' '+(100*p.hits/p.n).toFixed(1)+'%';detail.querySelector('article').textContent=p.text;
     prev.disabled=!at;next.disabled=at===parts.length-1;
    }
    const prev=button(detail,'‹',()=>{at--;page()}),next=button(detail,'›',()=>{at++;page()});
    prev.style.width=next.style.width='48%';page();
    button(detail,tx('Save to Books and Stories','В книги и истории'),()=>{if(appendPersonalStory(parts[at].text,[],'reading','',name.value.replace(/[<>]/g,'').trim()+' · '+(at+1)))detail.querySelector('p').textContent=tx('Saved','Сохранено')});
   }catch(e){out.textContent=e.message}finally{input.disabled=false}
  };
 }
 // Full texts stay in profile IndexedDB. Cloud delivery is inbound only.
 let selected=null,bookPage=0,rows=[],generation=0;
 function library(write,missingOnly=false){
  return new Promise((resolve,reject)=>{
   const key='wf-reading',open=indexedDB.open(window.WFProfiles?.dbName(key)||key,1);
   open.onupgradeneeded=()=>open.result.createObjectStore('books',{keyPath:'id'});
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result,t=db.transaction('books',write?'readwrite':'readonly'),store=t.objectStore('books');
    const req=write?write.forEach(b=>{
     if(!missingOnly){store.put(b);return}
     const check=store.getKey(b.id);
     check.onsuccess=()=>{if(check.result===undefined)store.add(b)};
    }):store.getAll();
    t.oncomplete=()=>resolve(req?.result);t.onabort=()=>reject(t.error);db.close();
   };
  });
 }
 // Import once per bound account and device. A deleted book keeps its tombstone.
 let pendingShelf=null,deliveredTo=null;
 async function receiveShelf(account,fetchRows,current){
  if(!account||deliveredTo===account)return;
  if(pendingShelf)return pendingShelf;
  pendingShelf=(async()=>{
   const saved=await library();
   const key='wf_reading_delivery_v1';
   if(storage().getItem(key)===account&&saved.length){deliveredTo=account;return}
   const incoming=await fetchRows();
   if(!current()||!Array.isArray(incoming)||!incoming.length)return;
   const groups=new Map(),suffix=' · WordSkill full';
   for(const row of incoming){
    if(typeof row.title!=='string'||!Array.isArray(row.passages))continue;
    const full=row.title.endsWith(suffix);
    const name=full?row.title.slice(0,-suffix.length):row.title;
    if(!groups.has(name))groups.set(name,{full:[],clips:[]});
    groups.get(name)[full?'full':'clips']=row.passages;
   }
   const list=[];
   for(const [name,{full,clips}] of groups){
    if(saved.some(b=>b.id===hash(name.toLowerCase())))continue;
    const items=new Map();
    for(const item of [...clips,...full]){
     if(!item||typeof item.text!=='string'||!item.text.trim())continue;
     items.set(item.label||items.size,item);
    }
    const parts=full.some(x=>x&&!x.label)?full:[...items.values()].sort((a,b)=>String(a.label).localeCompare(String(b.label),'en',{numeric:true}));
    if(parts.length)list.push(await buildBook(name,parts));
   }
   if(!current())return;
   if(list.length){
    await library(list,true);
    await restoreSources();
    if(typeof PTAB!=='undefined'&&PTAB==='books')await books();
   }
   if(list.length||saved.length){deliveredTo=account;storage().setItem(key,account)}
  })();
  try{await pendingShelf}finally{pendingShelf=null}
 }
 async function putBooks(list){
  if(!list.length||new Set(list.map(b=>b.id)).size!==list.length)throw bad();
  const old=await library();
  if(old.some(b=>!b.deleted&&list.some(x=>x.id===b.id))&&!confirm(tx('Replace matching titles?','Заменить совпадающие блоки?')))return false;
  await library(list);await restoreSources();return true;
 }
 async function restoreSources(){
  try{
   const books=(await library()).filter(b=>!b.deleted);
   const tags=new Map(),index=books.length?phraseIndex(W):null;
   for(const b of books){
    const code=sourceCode(b.name);
    for(const key of matches(b.parts.map(p=>p.text).join(' '),W,index)){
     tags.set(key,tags.has(key)&&tags.get(key)!==code?null:code);
    }
   }
   localTitles=new Map(books.map(b=>[sourceCode(b.name),b.name]));
   inferred=tags;
   document.querySelectorAll('.wc').forEach(el=>el.refreshSources?.());
  }catch(e){console.warn('Reading source index unavailable',e)}
 }
 function vocabulary(){
  const map=new Map();
  for(const w of W){
   const s=state(w);if(!s.seen)continue;
   const key=(w.stem||w.en).toLowerCase().replace(/^to /,'');
   const known=!!s.deferredUntil||learned(w);
   if(!map.has(key)||known)map.set(key,{known,id:w.id});
  }
  return map;
 }
 function tokens(text){return text.toLowerCase().replace(/[’‘]/g,"'").match(token)||[]}
 function stories(){return rows}
 function backToShelf(){
  if(!selected)return false;
  selected=null;bookPage=0;books();$('main').scrollTop=0;return true;
 }
 function backLabel(){return selected?tx('← Back to list','← К списку книг и сериалов'):tx('← Practice','← Практика')}

 async function books(){
  const box=$('#bookCard');if(!box)return;
  const run=++generation;
  if(PTAB==='books'){$('#practiceBack').textContent=backLabel();$('#practiceBack').classList.toggle('book-back',!!selected)}
  box.replaceChildren();
  const el=(parent,tag,text,cls='')=>{
   const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n;
  };
  const top=el(box,'div','','book-top');
  el(top,'h2',tx('Books, Films, TV shows','Книги, фильмы, сериалы'));
  const file=el(box,'input','');file.type='file';file.accept='.fb2,.epub,.txt,.srt,.vtt,.json';file.multiple=true;file.hidden=true;
  const choose=button(top,tx('+ Add','+ Добавить'),()=>file.click());choose.className='pill';
  const notice=el(box,'p',tx('FB2 · EPUB · TXT · SRT · VTT · WordSkill JSON. Saved on this device.','FB2 · EPUB · TXT · SRT · VTT · WordSkill JSON. Хранится на этом устройстве.'),'mu');
  notice.prepend(bookNotice()+' ');
  file.onchange=async()=>{
   const files=Array.from(file.files).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
   if(!files.length)return;
   choose.disabled=true;notice.textContent=tx('Reading…','Чтение…');
   try{
    checkBookAccess(files);
    if(files.length>150||files.reduce((n,f)=>n+f.size,0)>32*1024*1024)throw bad();
    const list=[];
    for(const f of files){
     if(/\.json$/i.test(f.name)){
      const pack=JSON.parse(await f.text());
      if(pack.wordskillReading!==1||!Array.isArray(pack.books)||pack.books.length>100)throw bad();
      for(const b of pack.books)list.push(await buildBook(b.name,b.sections));
     }else{
      const name=f.name.replace(/\.[^.]+$/,'');
      const series=/\.(srt|vtt)$/i.test(f.name);
      const group=series?name.replace(/[ ._-]*s\d+[ex]\d+.*$/i,'').replace(/[._]/g,' ').trim()||name:name;
      const b=await buildBook(group,[{text:await extract(f),label:series?name:''}]);
      const prev=list.find(x=>x.id===b.id);
      if(series&&prev)prev.parts.push(...b.parts);else list.push(b);
     }
    }
    if(await putBooks(list)){selected=null;bookPage=0;books()}else notice.textContent=bookNotice()
   }catch(e){notice.textContent=e.message}finally{choose.disabled=false;file.value=''}
  };
  let savedBooks=[];
  try{savedBooks=await library()}catch(e){notice.textContent=e.message}
  if(run!==generation)return;
  const saved=personalStoryRows().filter(x=>x.readingTitle||x.kind==='reading');
  const shelf=new Map([...options()].filter(([id,name])=>id!=='base'&&(!localTitles.has(id)||id==='h'||id==='o')).map(([code,name])=>[hash(name.toLowerCase()),{id:hash(name.toLowerCase()),code,name,parts:[]}]));
  for(const b of savedBooks)if(b.deleted)shelf.delete(b.id);else shelf.set(b.id,b);
  if(saved.length)shelf.set('saved',{id:'saved',name:tx('Saved','Сохранённые'),parts:saved.map(s=>({text:s.text,label:s.readingTitle}))});
  const book=shelf.get(selected);
  if(!book){
   selected=null;rows=[];if(PTAB==='books'){$('#practiceBack').textContent=backLabel();$('#practiceBack').classList.toggle('book-back',!!selected)}
   for(const b of shelf.values()){
    const line=el(box,'div','','book-top book-item');
    const open=button(line,b.name+' · '+(b.parts.length||tx('Card examples','Примеры карточек')),()=>{selected=b.id;bookPage=0;books();$('main').scrollTop=0});
    open.style.cssText='flex:1;min-width:0;white-space:normal;overflow-wrap:anywhere';
    if(b.id==='saved')continue;
    const remove=async()=>{
     if(!confirm(tx('Remove this block and its local passages? Cards and saved stories stay.','Удалить блок и его локальные отрывки? Карточки и сохранённые истории останутся.')+' '+b.name))return;
     try{await library([{id:b.id,deleted:true}]);await restoreSources();books()}catch(e){notice.textContent=e.message}
    };
    const del=button(line,'×',remove);del.className='pill';del.setAttribute('aria-label',tx('Remove ','Удалить ')+b.name);
    let start,swiped=false;
    line.style.touchAction='pan-y';
    line.addEventListener('click',e=>{if(swiped){e.preventDefault();e.stopPropagation()}},true);
    line.onpointerdown=e=>{swiped=false;start=[e.clientX,e.clientY]};
    line.onpointerup=e=>{
     if(start&&start[0]-e.clientX>70&&Math.abs(start[1]-e.clientY)<40){swiped=true;setTimeout(()=>swiped=false,450);remove()}
     start=null;
    };
    line.onpointercancel=()=>start=null;
   }
   return;
  }
  top.querySelector('h2').textContent=book.name;
  choose.hidden=true;notice.hidden=true;
  if(book.code){
   const examples=new Set();
   for(const w of W)for(const [i,x] of (w.ex||[]).entries())if(origin(w,i)===book.code)examples.add(x.slice(0,3).join('').trim());
   notice.hidden=false;notice.textContent=tx('Card examples only, in library order. Add the source for continuous passages.','Примеры из карточек в порядке словаря. Добавьте исходный файл для связных отрывков.');
   if(examples.size&&/[a-z]/i.test([...examples].join(' ')))book.parts=makeBook(book.name,[{text:[...examples].join('\n')}]).parts;
  }
  const byId=new Map(W.map(w=>[w.id,w])),vocab=vocabulary(),savedTexts=new Map(saved.map(s=>[s.text.trim(),s]));
  rows=book.parts.map(({text,label},i)=>({
   id:'passage-'+book.id+'-'+i+'-'+hash(text),kind:'passage',text,group:book.name,
   title:[book.name,label,i+1].filter(Boolean).join(' · '),
   ids:[...new Set(tokens(text).map(k=>vocab.get(k)?.id).filter(Boolean))]
  }));
  for(const row of rows)row.cards=row.ids.map(id=>byId.get(id));
  const n=rows.length;if(!n)return;
  el(box,'p',tx('Green · learned or known. Underlined · in Review. Exact word forms.','Зелёный · выучено или знакомо. Подчёркивание · в Review. Точные словоформы.'),'mu');
  const size=10,last=Math.ceil(n/size)-1;bookPage=Math.min(last,bookPage);
  if(last){
   const nav=el(box,'div','','book-pager');
   function turn(index){bookPage=index;books();$('main').scrollTop=0}
   const prev=button(nav,'‹',()=>turn(bookPage-1));prev.className='pill';prev.disabled=!bookPage;prev.setAttribute('aria-label',tx('Previous passages','Предыдущие отрывки'));
   const page=el(nav,'select','');page.setAttribute('aria-label',tx('Passages','Отрывки'));
   for(let j=0;j<=last;j++)page.add(new Option((j*size+1)+'–'+Math.min(n,(j+1)*size)+' / '+n,String(j),false,j===bookPage));
   page.onchange=()=>turn(+page.value);
   const next=button(nav,'›',()=>turn(bookPage+1));next.className='pill';next.disabled=bookPage===last;next.setAttribute('aria-label',tx('Next passages','Следующие отрывки'));
  }
  for(let i=bookPage*size;i<Math.min(n,(bookPage+1)*size);i++){
   const {text,title:name,ids,id}=rows[i],words=tokens(text);
   const hits=words.filter(k=>vocab.has(k)).length,pct=100*hits/Math.max(1,words.length);
   const row=el(box,'details','','book-item'),summary=el(row,'summary',''),line=el(summary,'div','','book-top');
   el(line,'strong',name);
   const badge=el(line,'span','','coverage-badge'),score=el(badge,'b',pct.toFixed(1)+'%','book-score');
   score.dataset.band=coverageBand(Number(pct.toFixed(1)))[1];
   coverageHelp(badge,hits,words.length);
   const meter=el(summary,'progress','');meter.max=100;meter.value=pct;meter.dataset.band=score.dataset.band;meter.setAttribute('aria-label',name);
   el(summary,'small',hits+' / '+words.length+' · '+text.slice(0,88)+'…','mu');
   button(row,tx('Listen in Stories','Слушать в историях'),()=>{
    storyFilter='passages';storyQuery='';storyMatch='all';storyLastId=id;
    showTab('stories');$('#practiceBack').textContent='‹ '+book.name;$('#practiceBack').dataset.books='1';$('main').scrollTop=0;
   });
   const article=el(row,'article','');let at=0;
   for(const m of text.matchAll(/[a-z]+(?:['’‘][a-z]+)*/gi)){
    const card=vocab.get(m[0].toLowerCase().replace(/[’‘]/g,"'"));if(!card)continue;
    article.append(text.slice(at,m.index));
    const span=el(article,'span',m[0]);span.style.cssText=card.known?'background:#34c78440;border-radius:4px':'text-decoration:underline 2px #6099ef';
    at=m.index+m[0].length;
   }
   article.append(text.slice(at));
   if(!savedTexts.has(text.trim())){
    const saveBtn=button(row,tx('Save passage','Сохранить отрывок'),()=>{
     if(!appendPersonalStory(text,ids,'reading','',name)){saveBtn.textContent=tx('Could not save','Не удалось сохранить');return}
     saveBtn.disabled=true;saveBtn.textContent=tx('Saved','Сохранено');
    });
   }
  }
 }
 return {interfaceControls,books,stories,backLabel,backToShelf,receiveShelf,restoreSources,settings,matches,visible,paint,open,prepare,analyze,extract,sourceCode,origin};
})();

})();
