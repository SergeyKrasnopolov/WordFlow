/* Private reading tools. Only selected cards enter the ordinary library sync. */
window.WFReading=(()=>{
 const pref='wf_reading_preferences',storage=()=>window.WFProfiles?.storage||localStorage;
 let prefs={};
 try{prefs=JSON.parse(storage().getItem(pref))||{}}catch{}
 function applyVisibility(){
  document.documentElement.classList.toggle('hide-example-source',prefs.showSource===false);
  document.documentElement.classList.toggle('hide-example-star',prefs.showStar===false);
 }
 applyVisibility();
 const save=next=>{if(!storeJSON(pref,next))return false;prefs=next;applyVisibility();return true};
 const hash=s=>{let h=2166136261,j=5381;for(const c of s){h=Math.imul(h^c.codePointAt(0),16777619);j=Math.imul(j,33)^c.codePointAt(0)}return (h>>>0).toString(36)+'_'+(j>>>0).toString(36)};
 const title=s=>/harry[ ._-]+potter/i.test(s)?'Harry Potter':/the[ ._-]+office\b/i.test(s)?'The Office':s;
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
  return m;
 }
 const mark=(w,i)=>prefs.tags?.[exampleKey(w,i)]||{};
 const origin=(w,i)=>mark(w,i).source||source(w,i);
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
  function toggle(label,enabled){
   const row=document.createElement('label'),check=document.createElement('input');
   check.type='checkbox';check.checked=enabled;row.append(check,label);box.append(row);return check;
  }
  const showSource=toggle(tx('Show example source','Показывать источник примера'),prefs.showSource!==false);
  const showStar=toggle(tx('Show sentence star','Показывать звёздочку у предложения'),prefs.showStar!==false);
  const limit=field(box,tx('Initially show','Показывать сразу'),[['2','2'],['1','1'],['0',tx('All','Все')]],String(prefs.limit??2));
  const help=document.createElement('small');help.textContent=tx('Up to three per source for Harry Potter and The Office. Favorites first. Clear all sources to hide examples.','Harry Potter и The Office — до трёх примеров из каждого источника. Приоритет у избранных. Снимите все отметки, чтобы скрыть примеры.');box.append(help);
  button(box,tx('Save','Сохранить'),()=>{
   const ids=checks.filter(x=>x.checked).map(x=>x.value);
   const next={...prefs,showSource:showSource.checked,showStar:showStar.checked,sources:ids.length===checks.length?null:ids,limit:+limit.value};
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
    let label=row.querySelector('.wf-source');
    if(!label){
     label=document.createElement('button');label.className='wf-source';label.type='button';
     label.onclick=()=>settings({w,i});row.querySelector('.exhead').after(label);
    }
    const id=origin(w,i);
    label.textContent=(id==='base'?tx('No source','Без метки'):names.get(id)||tx('Example','Пример'))+' ›';
    label.title=tx('Change source or meaning','Изменить источник или значение');
   });
   more.hidden=!limit||matches.length<=limit;
   more.textContent=expanded?tx('Collapse','Свернуть'):tx('More','Ещё')+' · '+Math.max(0,matches.length-limit);
   more.onclick=()=>render(!expanded);
  };
  root.refreshSources=()=>paint(root,w,page);render(false);
 }
 const bad=()=>new Error(tx('Check the file format and size.','Проверьте формат и размер файла.'));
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
 const token=/[a-z]+(?:'[a-z]+)*/gi;
 function analyze(raw,cards){
  const words=new Map(),parts=[],dictionary=new Map(),known=new Set();
  for(const w of cards){
   const key=(w.stem||w.en).toLowerCase().replace(/^to /,'');
   dictionary.set(key,w);if(learned(w))known.add(key);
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
  const ranked=[...words.values()].sort((a,b)=>b.count-a.count);
  for(const x of ranked){offset+=x.count;x.cover=100*offset/total}
  return {ranked,total,covered,parts:parts.filter(p=>p.n)};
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
 function matches(raw,cards){
  const norm=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const index=new Map(),found=[];
  for(const w of cards)for(const [i,x] of (w.ex||[]).entries()){
   const key=exampleKey(w,i);
   if(!key.includes(':merged:')||origin(w,i)!=='base'||mark(w,i).source)continue;
   const phrase=norm(x.slice(0,3).join('')),words=phrase.split(' ');
   if(words.length<5)continue;
   const prefix=words.slice(0,5).join(' ');
   if(!index.has(prefix))index.set(prefix,[]);
   index.get(prefix).push([key,phrase]);
  }
  if(!index.size)return found;
  for(const line of raw.split(/\n+/)){
   const words=norm(line).split(' ');
   for(let i=0;i+5<=words.length;i++){
    const a=index.get(words.slice(i,i+5).join(' '));if(!a)continue;
    for(const [key,phrase] of a)if(words.slice(i,i+phrase.split(' ').length).join(' ')===phrase)found.push(key);
   }
  }
  return [...new Set(found)];
 }
 function open(){
  const d=dialog(tx('Book or subtitles','Книга или субтитры')),box=d.querySelector('section');
  box.innerHTML='<p>FB2 · EPUB · SRT · VTT · TXT<br><small>'+tx('Select one book or several subtitle files.','Выберите книгу или несколько файлов субтитров.')+'</small></p><input type="file" multiple accept=".fb2,.epub,.srt,.vtt,.txt"><p role="status"></p><div></div>';
  const input=box.querySelector('input'),out=box.querySelector('[role=status]'),body=box.lastChild;
  input.onchange=async()=>{
   const file=input.files[0];if(!file)return;
   input.disabled=true;body.replaceChildren();out.textContent=tx('Reading…','Чтение…');
   try{
    const files=Array.from(input.files).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
    if(files.length>1&&files.some(f=>!/[.](srt|vtt)$/i.test(f.name)))throw bad();
    if(files.length>150||files.reduce((n,f)=>n+f.size,0)>32*1024*1024)throw bad();
    const chunks=[];
    for(const f of files){chunks.push(await extract(f));if(!d.isConnected)return}
    const raw=chunks.join('\n'),data=analyze(raw,W),{ranked,total,covered,parts}=data;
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
 // A file stays in memory. Only individually saved passages enter the profile.
 let book=null,bookPage=0,savedOnly=false;
 function books(){
  const box=$('#bookCard');if(!box)return;
  box.replaceChildren();
  const el=(parent,tag,text,cls='')=>{
   const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n;
  };
  const top=el(box,'div','','book-top');
  el(top,'h2',tx('Books','Книги'));
  const file=el(box,'input','');file.type='file';file.accept='.fb2,.epub,.txt';file.hidden=true;
  const choose=button(top,tx('Open book','Открыть книгу'),()=>file.click());choose.className='pill';
  const notice=el(box,'p',tx('FB2, EPUB or TXT. Only saved passages stay after reload.','FB2, EPUB или TXT. После перезагрузки останутся только сохранённые отрывки.'),'mu');
  file.onchange=async()=>{
   const f=file.files[0];if(!f)return;
   choose.disabled=true;notice.textContent=tx('Reading…','Чтение…');
   try{
    const raw=await extract(f);if(!box.contains(file))return;
    const data=analyze(raw,W);
    book={name:f.name.replace(/\.[^.]+$/,'').replace(/[<>]/g,'').slice(0,100),parts:data.parts.map(p=>p.text)};
    savedOnly=false;bookPage=0;books();
   }catch(e){notice.textContent=e.message;choose.disabled=false;file.value=''}
  };
  const saved=personalStoryRows().filter(x=>x.readingTitle||x.kind==='reading');
  const savedTexts=new Set(saved.map(x=>x.text.trim()));
  if(book){
   const tabs=el(box,'div','','book-top');
   el(tabs,'b',savedOnly?tx('Saved','Сохранённые'):book.name);
   const change=button(tabs,savedOnly?tx('Open book','К книге'):tx('Saved','Сохранённые')+' · '+saved.length,()=>{savedOnly=!savedOnly;bookPage=0;books()});
   change.className='pill';
  }
  const reading=book&&!savedOnly;
  const n=reading?book.parts.length:saved.length;
  if(!n){el(box,'p',tx('Open a book to see passages and your coverage.','Откройте книгу, чтобы увидеть отрывки и процент знакомых слов.'));return}
  const known=new Set(W.filter(learned).map(w=>(w.stem||w.en).toLowerCase().replace(/^to /,'')));
  el(box,'p',tx('Share of words marked learned, including repeats. Exact forms only.','Доля выученных слов с учётом повторов. Считаем точные словоформы.'),'mu');
  const size=10,last=Math.ceil(n/size)-1;bookPage=Math.min(last,bookPage);
  if(last){
   const nav=el(box,'div','','book-top');
   const prev=button(nav,'‹',()=>{bookPage--;books()});prev.className='pill';prev.disabled=!bookPage;
   const page=el(nav,'select','');page.setAttribute('aria-label',tx('Passages','Отрывки'));
   for(let j=0;j<=last;j++)page.add(new Option((j*size+1)+'–'+Math.min(n,(j+1)*size)+' / '+n,String(j),false,j===bookPage));
   page.onchange=()=>{bookPage=+page.value;books()};
   const next=button(nav,'›',()=>{bookPage++;books()});next.className='pill';next.disabled=bookPage===last;
  }
  for(let i=bookPage*size;i<Math.min(n,(bookPage+1)*size);i++){
   const text=reading?book.parts[i]:saved[i].text;
   const name=reading?book.name+' · '+(i+1):saved[i].readingTitle||tx('Passage','Отрывок');
   const words=(text.toLowerCase().replace(/[’‘]/g,"'").match(token)||[]).filter(x=>x.length<=60&&(x.length>1||x==='a'||x==='i'));
   const hits=words.filter(x=>known.has(x)).length,pct=words.length?100*hits/words.length:0;
   const row=el(box,'details','','book-item'),summary=el(row,'summary',''),line=el(summary,'div','','book-top');
   el(line,'strong',name);el(line,'b',pct.toFixed(1)+'%','book-score');
   const meter=el(summary,'progress','');meter.max=100;meter.value=pct;meter.setAttribute('aria-label',name);
   el(summary,'small',hits+' / '+words.length+' · '+text.slice(0,88)+(text.length>88?'…':''),'mu');
   el(row,'article',text);
   const saveBtn=button(row,tx('Save passage','Сохранить отрывок'),()=>{
    if(!appendPersonalStory(text,[],'reading','',name)){saveBtn.textContent=tx('Could not save','Не удалось сохранить');return}
    savedTexts.add(text);saveBtn.disabled=true;saveBtn.textContent=tx('Saved','Сохранено');
    const link=personalStoryRows().find(x=>x.text.trim()===text.trim());if(link)listen(link);
   });
   function listen(item){
    button(row,tx('Open in Stories · listen','Открыть в историях · слушать'),()=>{
     storyFilter='mine';storyQuery='';storyMatch='all';storyLastId='mine-'+item.id;
     showTab('stories');$('#practiceBack').textContent=tx('← Books','← Книги');$('#practiceBack').dataset.books='1';$('main').scrollTop=0;
    });
   }
   if(savedTexts.has(text.trim())){saveBtn.remove();listen(reading?saved.find(x=>x.text.trim()===text.trim()):saved[i])}
  }
 }
 return {books,settings,matches,visible,paint,open,prepare,analyze,extract,sourceCode,origin};
})();
