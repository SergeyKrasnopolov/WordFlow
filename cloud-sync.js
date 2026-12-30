/* WordFlow progress sync v1. Only explicitly listed learning keys are uploaded.
   Supabase Auth + RLS protect each account. No service credentials in the client. */
(function(root){
 'use strict';
 const URL_BASE='https://plsjlyxyxmcgoqpdcicp.supabase.co';
 const PUBLIC_KEY='sb_publishable__hkqrdhUEPU0fkqWrWmFFw_hh0Odhk3';
 const KEYS=['wf_progress','wf_next','wf_favorites','wf_session_learn','wf_session_review','wf_last_study','wf_daily_learn','wf_daily_goal','wf_hide_learned','wf_blocks','wf_sentence_favorites','wf_definition_favorites'];
 // Only IDs travel between devices. The app and legacy backups keep numeric indices.
 function blockMap(){
  const ids=new Map(Array.from({length:root.WF_IMPORT_BASE_BLOCKS||3},(_,i)=>[i,'builtin:'+i]));
  if(typeof WFImports!=='undefined')for(const [i,id] of WFImports.blockIds||[])ids.set(i,id);
  return ids;
 }
 function localValue(storage,k,ids){
  const value=storage.getItem(k);
  if(k!=='wf_blocks'||value===null)return value;
  let indices,pending;
  try{
   indices=JSON.parse(value);
   pending=JSON.parse(storage.getItem('wf_pending_block_ids')||'[]');
  }catch{return null}
  if(!Array.isArray(indices)||!Array.isArray(pending))return null;
  const lookup=ids||blockMap(),selected=new Set(pending);
  for(const i of indices)if(lookup.has(i))selected.add(lookup.get(i));
  return JSON.stringify([...selected].sort());
 }
 function snapshot(storage,ids){return Object.fromEntries(KEYS.map(k=>[k,localValue(storage,k,ids)]))}
 // Only study results and explicit lists travel between devices. The old
 // envelope still accepts session/settings fields for older clients.
 const SHARED=['wf_progress','wf_next','wf_favorites','wf_sentence_favorites','wf_definition_favorites','wf_daily_learn','wf_blocks'];
 const meaningful=p=>Object.fromEntries(SHARED.map(k=>[k,p[k]??null]));
 const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
 const unique=(a,b)=>[...new Set([...a,...b])];
 function readField(p,k,fallback){
  if(p?.[k]==null)return fallback;
  const v=JSON.parse(p[k]);
  if(!v||typeof v!=='object'||Array.isArray(v)!==Array.isArray(fallback))throw Error('Invalid '+k);
  return v;
 }
 function mergeList(a,b,base){
  const old=new Set(base),left=new Set(a),right=new Set(b);
  // A deletion only applies to entries we have actually synchronized before.
  return unique(b,a).filter(id=>!old.has(id)||(left.has(id)&&right.has(id)));
 }
 function reviewKey(log){
  // A corrected grade retains the original review timestamp.
  return log?.review?JSON.stringify([log.review,log.source||'review']):JSON.stringify(log);
 }
 function events(s){
  if(s?.history!=null&&!Array.isArray(s.history))throw Error('Invalid review history');
  return new Map((s?.history||[]).map(x=>[reviewKey(x),x]));
 }
 function lastAction(s){
  return Math.max(Number(s?.last)||0,Number(s?.introducedAt)||0,Date.parse(s?.card?.last_review)||0,Date.parse(s?.history?.at(-1)?.review)||0);
 }
 function mergeWord(a,b,base){
  if(same(a,b)||same(a,base))return b;
  if(same(b,base))return a;
  if(a==null||b==null)return a??b;
  // Retain the latest actual scheduler state, including intentional deferrals.
  // Never synthesize a grade by replaying the other device's answers.
  const newer=lastAction(a)>lastAction(b)?a:b;
  if(!a.history&&!b.history)return newer;
  const l=events(a),r=events(b),old=events(base);
  const history=unique(r.keys(),l.keys()).map(key=>{
   const x=l.get(key),y=r.get(key);
   if(!x||!y)return x||y;
   if(same(y,old.get(key)))return x;
   if(same(x,old.get(key)))return y;
   return newer===a?x:y;
  }).sort((x,y)=>(Date.parse(x.review)||0)-(Date.parse(y.review)||0));
  return {...newer,history};
 }
 function mergeProgress(local,cloud,base=null){
  const result={...cloud};
  for(const k of SHARED){
   // Missing storage (e.g. a fresh browser) is not an explicit reset.
   // WordSkill saves intentional resets as {} or [].
   if(local[k]==null||local[k]===cloud[k])continue;
   if(cloud[k]==null){result[k]=local[k];continue}
   if(base&&local[k]===base[k])continue;
   if(base&&cloud[k]===base[k]){result[k]=local[k];continue}
   if(k==='wf_progress'){
    const a=readField(local,k,{}),b=readField(cloud,k,{}),old=readField(base,k,{});
    const get=(obj,id)=>Object.hasOwn(obj,id)?obj[id]:undefined;
    const merged=Object.create(null);
    for(const id of unique(Object.keys(b),Object.keys(a))){
     const value=mergeWord(get(a,id),get(b,id),get(old,id));
     if(value!=null)merged[id]=value;
    }
    result[k]=JSON.stringify(merged);
   }else if(k==='wf_daily_learn'){
    const a=readField(local,k,{}),b=readField(cloud,k,{}),old=readField(base,k,{});
    if(!a.date||a.date<b.date)continue;
    if(!b.date||a.date>b.date){result[k]=local[k];continue}
    const ids=mergeList(a.ids,b.ids,old.date===a.date?old.ids:[]);
    result[k]=JSON.stringify({date:a.date,ids,extra:Math.max(a.extra||0,b.extra||0)});
   }else{
    const values=mergeList(readField(local,k,[]),readField(cloud,k,[]),readField(base,k,[]));
    result[k]=JSON.stringify(k==='wf_blocks'?values.sort():values);
   }
  }
  return normalized(result);
 }
 function localDigest(){return JSON.stringify(Object.fromEntries(SHARED.map(k=>[k,localValue(local,k)??null])))}
 function fingerprint(payload){return JSON.stringify(meaningful(payload))}
 function shortState({signedIn,online,busy,message,dirty}){
  if(!signedIn)return message==='error'?'error':'local';
  if(!online)return 'offline';
  if(busy)return 'busy';
  if(message==='error')return 'error';
  if(message==='waiting')return 'waiting';
  if(dirty||message!=='ok')return 'pending';
  return 'ok';
 }
 function normalized(payload){
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('Invalid cloud progress');
  const out={};for(const k of KEYS){const v=['wf_sentence_favorites','wf_definition_favorites'].includes(k)?(payload[k]??null):payload[k];if(v!==null&&typeof v!=='string')throw Error('Invalid progress field');if(v!==null)JSON.parse(v);out[k]=v}
  for(const k of SHARED){
   if(out[k]==null)continue;
   const obj=readField(out,k,k==='wf_progress'||k==='wf_daily_learn'?{}:[]);
   if(k==='wf_blocks'){
    // A numeric list from an old client belongs to that device only.
    if(obj.length&&obj.every(Number.isSafeInteger)){out[k]=null;continue}
    if(obj.some(id=>typeof id!=='string'||!id||id.length>512))throw Error('Invalid block selection');
    out[k]=JSON.stringify([...new Set(obj)].sort());
   }
   if(k==='wf_daily_learn'&&(typeof obj.date!=='string'||!Array.isArray(obj.ids)||!Number.isInteger(obj.extra)))throw Error('Invalid daily progress');
  }
  if(JSON.stringify(out).length>4500000)throw Error('Progress exceeds sync size limit');
  return out;
 }
 function apply(storage,payload,ids=blockMap()){
  const next=normalized(payload),keys=[...SHARED,'wf_pending_block_ids'];
  const before=Object.fromEntries(keys.map(k=>[k,storage.getItem(k)]));
  if(next.wf_blocks!==null){
   const wanted=new Set(JSON.parse(next.wf_blocks)),indices=[];
   for(const [i,id] of ids)if(wanted.delete(id))indices.push(i);
   next.wf_blocks=JSON.stringify(indices);
   next.wf_pending_block_ids=wanted.size?JSON.stringify([...wanted]):null;
  }else{
   next.wf_blocks=before.wf_blocks;next.wf_pending_block_ids=before.wf_pending_block_ids;
  }
  const writeKey=(k,v)=>v===null?storage.removeItem(k):storage.setItem(k,v);
  try{for(const k of keys)if(next[k]!==before[k])writeKey(k,next[k])}
  catch(e){for(const k of keys){try{writeKey(k,before[k])}catch(_){}}throw e}
 }
 if(typeof module!=='undefined')module.exports={KEYS,snapshot,normalized,mergeProgress,apply,shortState,meaningful,fingerprint};
 if(typeof document==='undefined')return;
 const panel=document.getElementById('wfSyncPanel'),el=document.getElementById('wfCloud');if(!panel||!el)return;
 const q=s=>el.querySelector(s),email=q('[name=email]'),password=q('[name=password]'),login=q('[data-cloud-login]'),signup=q('[data-cloud-signup]'),logout=q('[data-cloud-logout]'),now=panel.querySelector('[data-cloud-sync]'),status=q('[data-cloud-status]'),summaryState=q('.wf-sync-state'),account=q('[data-cloud-account]'),authForm=q('.wf-cloud-auth'),controls=q('.wf-cloud-controls');
 const local=root.WFProfiles?.storage??root.localStorage,raw=root.localStorage,profile=root.WFProfiles?.id||'default',prefix='wordflow.cloud.v1.'+profile+'.';
 const tr=(en,ru)=>document.documentElement.lang==='ru'?ru:en;
 function read(k){try{return JSON.parse(raw.getItem(prefix+k)||'null')}catch(_){return null}}
 function write(k,v){if(v===null)raw.removeItem(prefix+k);else raw.setItem(prefix+k,JSON.stringify(v))}
 let session=read('session'),binding=read('binding'),busy=false,reloading=false,lastError='',message='',lastSynced=read('lastSync'),verifiedSnapshot=null;
 let observed=localDigest(),timer=null,queued=false,lastCheck=0,backgrounded=false,retryDelay=30000;
 const home=()=>document.querySelector('.scr.on')?.id==='home'&&!document.querySelector('#ovl.on,dialog[open],#sheet.card-popover');
 let libraryTimer=null,libraryWanted=true,libraryConflict=null,libraryMessage='',libraryLastCheck=0,libraryBusy=false,libraryDone=0,libraryTotal=null,libraryStarted=0;
 const hash=async p=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(p)))),b=>b.toString(16).padStart(2,'0')).join('');
 // This queue is device- and account-local. Only explicit microphone saves enqueue.
 const voicePanel=document.createElement('section');
 voicePanel.innerHTML='<label class="srow"><span></span><input type="checkbox" class="swi"></label><small class="mu"></small><p class="mu" role="status"></p>';
 controls.after(voicePanel);
 const toggle=voicePanel.querySelector('input'),vstatus=voicePanel.querySelector('p');
 const enabled=()=>!!session&&read('voiceOpt')===session.user.id;
 let voiceTimer=null;
 function drawVoice(){
  voicePanel.hidden=!session;
  toggle.checked=enabled();toggle.disabled=busy||reloading;
  voicePanel.querySelector('span').textContent=tr('Transfer my recordings','Перенос моих записей');
  voicePanel.querySelector('small').textContent=tr('New takes up to 4 MB, 7 days in the cloud. Enable on both devices. Only fills missing clips.','Новые записи до 4 МБ хранятся в облаке 7 дней. Включите на обоих устройствах. Только недостающие записи.');
  if(!session)vstatus.textContent=''
 }
 toggle.onchange=()=>{
  if(!session)return;
  write('voiceOpt',toggle.checked?session.user.id:null);
  vstatus.textContent='';
  if(toggle.checked)sync();else write('voiceQueue',null)
 };
 function kick(){
  clearTimeout(voiceTimer);
  voiceTimer=setTimeout(()=>{if(!enabled()||!navigator.onLine||reloading)return;if(busy){kick();return}sync()},1800)
 }
 root.addEventListener('wf:voice-save',e=>{
  if(!enabled())return;
  try{
   const key=e.detail,queue=(read('voiceQueue')||[]).filter(r=>r.key!==key);
   queue.push({key,id:crypto.randomUUID(),account:session.user.id});
   write('voiceQueue',queue);kick()
  }catch{vstatus.textContent=tr('Saved locally only','Сохранено только на устройстве')}
 });
 function encodeVoice(blob){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob)
  })
 }
 async function relay(access){
  if(!enabled())return;
  const account=session.user.id,route='/rest/v1/wordflow_voice_relay',seenKey='voiceSeen.'+account;
  const valid=()=>enabled()&&session.user.id===account&&!reloading;
  let sent=0,received=0,skipped=0;
  try{
   const index=recordingIndex(),seen=read(seenKey)||{};
   for(const id in seen)if(Date.now()-seen[id]>8*86400000)delete seen[id];
   for(const {key,id,account:owner} of read('voiceQueue')||[]){
    if(!valid())return;
    if(account!==owner||root.WFVoiceUndoPending?.(key))continue;
    const blob=await WFAudio.get(key),text=recordingText(index,key);
    if(blob&&text&&validVoice(blob.type)&&blob.size>0&&blob.size<=4194304&&key.length<=8192){
     const body={id,clip_key:key,mime:blob.type,audio:await encodeVoice(blob),text_hash:await hash(text)};
     if(!valid()||root.WFVoiceUndoPending?.(key)||!(read('voiceQueue')||[]).some(r=>r.id===id))continue;
     try{await request(route,{method:'POST',token:access,body})}catch(e){if(e.code!=='23505')throw e}
     seen[id]=Date.now();sent++
    }else skipped++;
    write('voiceQueue',(read('voiceQueue')||[]).filter(r=>r.id!==id))
   }
   for(let offset=0;valid();offset+=100){
    const rows=await request(route+'?select=id,clip_key,text_hash&order=created_at.desc,id.desc&limit=100&offset='+offset,{token:access});
    for(const {id,clip_key:key,text_hash} of rows){
     if(!valid())return;
     if(seen[id])continue;
     const text=recordingText(index,key);
     if(!text||await hash(text)!==text_hash)continue;
     if(await WFAudio.get(key)){seen[id]=Date.now();continue}
     const [row]=await request(route+'?select=audio,mime&id=eq.'+encodeURIComponent(id),{token:access});
     if(!valid())return;
     if(!row||!validVoice(row.mime))continue;
     const bytes=Uint8Array.from(atob(row.audio),c=>c.charCodeAt(0));
     received+=await mergeVoices([[key,new Blob([bytes],{type:row.mime}),text]]);
     seen[id]=Date.now()
    }
    write(seenKey,seen);
    if(rows.length<100)break
   }
   vstatus.textContent=tr('Recordings','Записи')+' ↑ '+sent+' · ↓ '+received+(skipped?tr(' · local only: ',' · только на устройстве: ')+skipped:'')
  }catch{vstatus.textContent=tr('Recording transfer incomplete. Retry sync.','Перенос записей не завершён. Повторите синхронизацию.')}
 }

 function draw(){
  drawVoice();
  drawLibrary();
  q('.wf-sync-title').textContent=tr('Sync','Синхронизация');
  email.placeholder=tr('Email','Электронная почта');password.placeholder=tr('Password (8+ characters)','Пароль (от 8 символов)');
  login.textContent=tr('Sign in','Войти');signup.textContent=tr('Create account','Создать аккаунт');logout.textContent=tr('Sign out','Выйти');
  now.textContent=busy?tr('↻ Wait','↻ Ждём'):tr('↻ Sync','↻ Синхр.');
  now.title=tr('Merge progress','Объединить прогресс');now.setAttribute('aria-label',now.title);
  authForm.hidden=!!session;controls.hidden=!session;
  account.textContent=session?.user?.email||binding?.email||'';
  for(const b of [login,signup,logout,now])b.disabled=busy||reloading;
  const lines={offline:tr('Offline · changes stay on this device','Офлайн · изменения остаются на устройстве'),busy:tr('Synchronizing…','Синхронизация…'),ok:tr('Progress synced','Прогресс сохранён')+(lastSynced?' · '+new Date(lastSynced).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):''),waiting:tr('Return to Home to apply merged progress.','Вернитесь на главный экран, чтобы применить объединённый прогресс.'),confirm:tr('Confirm your email, then sign in here.','Подтвердите почту, затем войдите здесь.'),signedout:tr('Local progress is kept on this device.','Локальный прогресс остаётся на устройстве.'),error:lastError};
  status.textContent=lines[message]||tr('Sign in on both devices to sync learning progress.','Войдите на обоих устройствах для синхронизации прогресса.');
  status.dataset.state=message;
  const state=shortState({signedIn:!!session,online:navigator.onLine,busy,message,dirty:verifiedSnapshot!==localDigest()});
  const labels={local:tr('○ Local','○ Локально'),offline:tr('○ Offline','○ Офлайн'),busy:tr('↻ Syncing','↻ Синхр.'),error:tr('! Sync error','! Ошибка'),waiting:tr('↓ Cloud update','↓ Из облака'),pending:tr('● Sync needed','● Нужна синхр.'),ok:tr('✓ Progress synced','✓ Прогресс сохранён')};
  const combined=libraryConflict?'choice':libraryBusy?'busy':state;summaryState.dataset.syncState=combined;summaryState.textContent=libraryConflict?tr('! Conflicts: ','! Конфликты: ')+libraryConflict.conflicts.length:libraryBusy?tr('↻ Syncing','↻ Синхр.'):labels[state];
  if(message==='ok'&&state==='pending'){status.textContent=tr('Local progress has changed. Sync pending.','Локальный прогресс изменился. Ожидается синхронизация.');status.dataset.state='pending'}
 }

 function drawLibrary(){
  const section=q('[data-library-controls]');if(!section)return;
  const api=root.WFLibrarySync,enabled=!!api?.enabled();
  section.hidden=!session||!api;if(!api)return;
  q('[data-library-label]').textContent=tr('Sync blocks and cards','Синхронизация блоков и карточек');
  const hint=q('[data-library-hint]');hint.hidden=false;
  hint.textContent=tr('Block selections sync with progress. Enable this on both devices to transfer blocks and card text.','Выбор блоков синхронизируется с прогрессом. Для переноса блоков и текста карточек включите эту опцию на обоих устройствах.');
  const toggle=q('[data-library-enable]');toggle.checked=enabled;toggle.disabled=busy||reloading||!session;
  q('[data-library-now]').textContent=tr('Sync library','Синхронизировать библиотеку');q('[data-library-now]').hidden=!enabled||!!libraryConflict;q('[data-library-now]').disabled=busy||reloading||!navigator.onLine;
  q('[data-library-local]').textContent=tr('Keep device','С устройства');q('[data-library-cloud]').textContent=tr('Keep cloud','Из облака');
  for(const name of ['local','cloud']){const b=q('[data-library-'+name+']');b.hidden=!enabled||!libraryConflict;b.disabled=busy||reloading}
  const preview=q('[data-library-conflicts]');if(preview){preview.hidden=true;preview.replaceChildren?.()}
  const out=q('[data-library-status]'),saved=read('librarySyncSummary'),current=saved?.account===session?.user?.id?saved:null;
  out.dataset.state=libraryConflict?'choice':libraryBusy?'busy':libraryMessage.startsWith(tr('Library sync failed: ','Ошибка синхронизации библиотеки: '))?'error':enabled&&current&&!libraryWanted?'ok':'';
  const elapsed=Date.now()-libraryStarted;
  const left=libraryBusy&&libraryDone>0&&libraryDone<libraryTotal&&elapsed>1500
   ?root.WFTaskMeter?.timeLeft?.(elapsed/1000*(libraryTotal-libraryDone)/libraryDone,document.documentElement.lang==='ru'):'';
  out.textContent=!enabled?'':libraryConflict?tr('Conflicts: ','Конфликты: ')+libraryConflict.conflicts.length:libraryBusy?tr('Syncing','Синхронизация')+(libraryTotal===null?'…':' · '+libraryDone+'/'+libraryTotal+(left?' · '+left:'')+' · '+(libraryTotal?Math.min(libraryDone>=libraryTotal?100:99,Math.floor(libraryDone/libraryTotal*100)):100)+'%'):!navigator.onLine?tr('Offline','Офлайн'):out.dataset.state==='error'?tr('Sync failed · retry','Ошибка · повторить'):libraryMessage===tr('Return to Home to sync safely.','Вернитесь на главный экран для безопасной синхронизации.')?tr('Sync on Home','Синхронизация на Home'):current?tr(libraryWanted?'Last sync':'Synced',libraryWanted?'Последняя синхронизация':'Синхронизировано')+' · '+current.count+' · '+new Date(current.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):tr('Not synced yet','Не синхронизировано');
  out.title=libraryConflict?tr('Choose which version to keep. Only conflicting items are affected.','Выберите версию. Только конфликтующие записи.'):out.dataset.state==='error'?libraryMessage:current?tr('Last successful library sync','Последняя успешная синхронизация библиотеки'):'';
  out.hidden=!enabled;
  summaryState.title=libraryConflict?tr('Library conflicts require a choice','Конфликты библиотеки требуют выбора'):'';

 }
 function scheduleLibrary(){
  libraryWanted=true;clearTimeout(libraryTimer);libraryTimer=null;
  if(!session||!root.WFLibrarySync?.enabled()||busy||reloading||!navigator.onLine||!home()||libraryConflict)return;
  libraryTimer=setTimeout(()=>{libraryTimer=null;syncLibrary()},1200);
 }
 async function syncLibrary(choice){
  if(!session||!root.WFLibrarySync?.enabled()||reloading||!navigator.onLine)return;
  if(busy||!home()){libraryWanted=true;libraryMessage=tr('Return to Home to sync safely.','Вернитесь на главный экран для безопасной синхронизации.');drawLibrary();return}
  if(libraryConflict&&!choice){drawLibrary();return}
  clearTimeout(libraryTimer);libraryTimer=null;libraryWanted=false;libraryBusy=true;busy=true;libraryLastCheck=Date.now();
  const meter=root.WFTaskMeter?.(tr('Library sync','Синхронизация библиотеки'),q('[data-library-status]'),true);
  let synced=false;
  libraryDone=0;libraryTotal=null;libraryStarted=Date.now();libraryMessage=tr('Comparing text library…','Сравнение текстовой библиотеки…');draw();
  try{
   const access=await token(),accountId=session.user.id;await relay(access);
   const result=await root.WFLibrarySync.run({account:accountId,request:(path,opts={})=>request(path,{...opts,token:access}),choice,canApply:()=>home()&&!reloading&&session?.user?.id===accountId&&root.WFLibrarySync.enabled(),onProgress:p=>{libraryDone=p.uploaded+(p.applied||0);libraryTotal=p.total+p.downloads;meter?.update(libraryDone,libraryTotal);drawLibrary()}});
   if(result.conflicts){libraryConflict=result;libraryMessage=tr('Conflicting changes: ','Конфликтующих изменений: ')+result.conflicts.length+' · '+tr('Nothing overwritten. Choose only for these items.','Ничего не заменено. Выбор касается только этих записей.');return}
   libraryConflict=null;
   if(result.waiting){libraryWanted=true;libraryMessage=tr('Local changes detected; return to Home or tap Sync library.','Обнаружены локальные изменения; вернитесь на главную или нажмите синхронизацию.');return}
   synced=!result.checkpointError;if(result.checkpointError){libraryMessage=tr('Library sync failed: ','Ошибка синхронизации библиотеки: ')+result.checkpointError}else{const count=(result.uploaded||0)+(result.downloaded||0);write('librarySyncSummary',{account:accountId,at:new Date().toISOString(),count});libraryMessage=tr('Synced','Синхронизировано')}
   if(result.reload){root.WordFlowPrepareCloudReload?.(true);reloading=true;draw();root.location.reload()}
  }catch(e){libraryMessage=tr('Library sync failed: ','Ошибка синхронизации библиотеки: ')+String(e.message).slice(0,200);libraryConflict=null}
  finally{meter?.end(synced);busy=libraryBusy=false;draw();root.dispatchEvent(new Event('wf:sync-idle'))}
 }
 const libraryToggle=q('[data-library-enable]');
 if(libraryToggle)libraryToggle.onchange=async()=>{
  if(!root.WFLibrarySync||busy||!session){drawLibrary();return}
  if(libraryToggle.checked){
   if(!root.confirm(tr('Enable text library sync? The last successfully synchronized card edit wins. Audio and images stay on each device.','Включить синхронизацию текста? Сохраняется последняя успешно синхронизированная правка карточки. Аудио и картинки остаются на устройстве.'))){drawLibrary();return}
   try{if(local.getItem('wf_library_sync_reset_pending'))await root.WFLibrarySync.reset();local.setItem('wf_library_sync_enabled','1')}catch(e){libraryMessage=tr('Could not initialize library sync','Не удалось подготовить синхронизацию');draw();return}libraryConflict=null;libraryMessage='';scheduleLibrary();
  }else{local.removeItem('wf_library_sync_enabled');clearTimeout(libraryTimer);libraryConflict=null;libraryWanted=false}
  draw();
 };
 if(q('[data-library-now]'))q('[data-library-now]').onclick=()=>{if(libraryConflict){libraryConflict=null}syncLibrary()};
 for(const side of ['local','cloud']){const b=q('[data-library-'+side+']');if(b)b.onclick=()=>{if(!libraryConflict)return;if(root.confirm(tr('Resolve all '+libraryConflict.conflicts.length+' conflicting items using '+side+' text? Other items will still merge.','Разрешить все '+libraryConflict.conflicts.length+' конфликтующих записей в пользу '+(side==='local'?'устройства':'облака')+'? Остальные записи объединятся.')))syncLibrary({side,signature:libraryConflict.signature})}}
 root.addEventListener('wf:sync-idle',()=>{if(queued&&!busy&&!reloading&&message!=='waiting')schedule();if(libraryWanted&&!libraryBusy&&!libraryConflict&&libraryMessage.indexOf('failed')<0&&libraryMessage.indexOf('Ошибка')<0&&home())scheduleLibrary()});
 function report(m,error=''){message=m;lastError=error;draw()}
 async function request(path,{method='GET',body,token,headers={}}={}){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch(URL_BASE+path,{method,signal:controller.signal,cache:'no-store',headers:{apikey:PUBLIC_KEY,...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
   const data=await response.json().catch(()=>null);
   if(!response.ok){const e=new Error(data?.msg||data?.message||data?.error_description||('HTTP '+response.status));e.status=response.status;e.code=data?.code;throw e}
   return data;
  }finally{clearTimeout(timer)}
 }
 function setSession(data){
  if(!data?.access_token||!data?.refresh_token||!data?.user?.id)throw Error('Incomplete login response');
  if(binding&&binding.id!==data.user.id)throw Error(tr('This local profile belongs to another account. Create a separate local profile.','Этот локальный профиль связан с другим аккаунтом. Создайте отдельный профиль.'));
  // Avoid attaching two local profiles to the same remote progress.
  for(let i=0;i<raw.length;i++){const k=raw.key(i);if(k!==prefix+'binding'&&k?.startsWith('wordflow.cloud.v1.')&&k.endsWith('.binding')){try{if(JSON.parse(raw.getItem(k))?.id===data.user.id)throw Error('ACCOUNT_ALREADY_LINKED')}catch(e){if(e.message==='ACCOUNT_ALREADY_LINKED')throw Error(tr('Account already linked to another local profile.','Аккаунт уже связан с другим локальным профилем.'))}}}
  const next={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Number(data.expires_at)||Math.floor(Date.now()/1000)+(Number(data.expires_in)||3600),user:{id:data.user.id,email:data.user.email||email.value.trim()}};
  binding={id:next.user.id,email:next.user.email};write('binding',binding);write('session',next);session=next;
 }
 async function token(){
  if(!session)throw Error('Sign in required');
  if(session.expires_at>Date.now()/1000+60)return session.access_token;
  try{const data=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}});setSession({...data,user:data.user||session.user});return session.access_token}
  catch(e){if(e.status===400||e.status===401){session=null;write('session',null)}throw e}
 }
 async function authenticate(create){
  if(busy||session)return;const address=email.value.trim(),secret=password.value;password.value='';
  if(!address||secret.length<8){report('error',tr('Enter email and a password of at least 8 characters.','Введите почту и пароль от 8 символов.'));return}
  if(binding&&binding.email&&binding.email.toLowerCase()!==address.toLowerCase()){report('error',tr('Use the account linked to this profile.','Войдите в аккаунт, связанный с этим профилем.'));return}
  busy=true;report('busy');
  try{
   const data=await request(create?'/auth/v1/signup?redirect_to='+encodeURIComponent('https://sergeykrasnopolov.github.io/WordFlow/'):'/auth/v1/token?grant_type=password',{method:'POST',body:{email:address,password:secret}});
   if(!data?.access_token){report('confirm');return}
   setSession(data);report('signedout');
  }catch(e){report('error',String(e.message).slice(0,180))}
  finally{busy=false;draw()}
  if(session){sync();scheduleLibrary()}
 }
 async function remote(tokenValue){
  const rows=await request('/rest/v1/wordflow_progress_v1?select=revision,payload,updated_at&user_id=eq.'+encodeURIComponent(session.user.id),{token:tokenValue});
  if(!Array.isArray(rows)||rows.length>1)throw Error('Invalid cloud response');
  if(!rows.length)return null;
  const row=rows[0];if(!Number.isSafeInteger(row.revision)||row.revision<1)throw Error('Invalid cloud revision');
  row.payload=normalized(row.payload);return row;
 }
 async function push(access,payload,revision){
  const body={payload,revision:revision===null?1:revision+1,updated_at:new Date().toISOString()};
  const path='/rest/v1/wordflow_progress_v1';
  const rows=await request(revision===null?path:path+'?user_id=eq.'+encodeURIComponent(session.user.id)+'&revision=eq.'+revision,{method:revision===null?'POST':'PATCH',token:access,headers:{Prefer:'return=representation'},body:revision===null?{...body,user_id:session.user.id}:body});
  if(Array.isArray(rows)&&!rows.length)throw Object.assign(Error('Revision changed'),{retryRevision:true});
  if(!Array.isArray(rows)||rows.length!==1||rows[0].revision!==body.revision)throw Error('Invalid sync revision');
  return rows[0].revision;
 }
 // Keep one last common version and a recovery snapshot per profile/account.
 // Large histories should not consume the limited localStorage quota.
 let dbPromise;
 async function checkpoint(account,store,value){
  if(!root.indexedDB){
   const key=store+'.'+account;
   if(value===undefined)return read(key);
   write(key,value);return;
  }
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   const open=root.indexedDB.open('wordflow-progress-merge-v1',1);
   open.onupgradeneeded=()=>open.result.createObjectStore('snapshots');
   open.onsuccess=()=>resolve(open.result);
   open.onerror=()=>reject(open.error);
  }).catch(e=>{dbPromise=null;throw e});
  const db=await dbPromise;
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('snapshots',value===undefined?'readonly':'readwrite');
   const table=tx.objectStore('snapshots'),key=[profile,account,store];
   const req=value===undefined?table.get(key):table.put(value,key);
   tx.oncomplete=()=>resolve(req.result);
   tx.onabort=()=>reject(tx.error||Error('Cannot save sync state'));
  });
 }
 async function reconcile(account,access,meter){
  const saved=await checkpoint(account,'common');
  for(let attempt=0;attempt<4;attempt++){
   const row=await remote(access);meter?.update(2,4);
   const payload=normalized(snapshot(local)),before=fingerprint(payload);
   const cloud=row?.payload||Object.fromEntries(KEYS.map(k=>[k,null]));
   let base=row&&saved&&row.revision>=saved.revision?saved.payload:null;
   // Migrate old acknowledged versions when one copy still matches exactly.
   if(row&&!saved){
    const legacy=read('base');
    if(legacy?.hash){
     if(legacy.revision===row.revision&&legacy.hash===await hash(cloud))base=cloud;
     else if(legacy.hash===await hash(payload))base=payload;
    }
   }
   const merged=mergeProgress(payload,cloud,base);
   const digest=fingerprint(merged),incoming=before!==digest;
   const outgoing=!row||fingerprint(cloud)!==digest;
   if(incoming||row&&outgoing){
    await checkpoint(account,'recovery',{at:Date.now(),local:meaningful(payload),cloud:meaningful(cloud)});
   }
   if(before!==localDigest())continue;
   let revision=row?.revision;
   if(outgoing){
    try{revision=await push(access,merged,revision??null)}
    catch(e){if(e.retryRevision||e.code==='23505')continue;throw e}
   }
   meter?.update(3,4);
   // A concurrent answer must be included before updating the baseline.
   if(before!==localDigest())continue;
   if(incoming){
    if(!home()){report('waiting');return}
    if(typeof root.WordFlowPrepareCloudReload!=='function')throw Error('App not ready');
    root.WordFlowPrepareCloudReload(true);
    try{apply(local,merged)}catch(e){root.WordFlowPrepareCloudReload(false);throw e}
    reloading=true;
   }
   try{
    if(!saved||saved.revision!==revision||fingerprint(saved.payload)!==digest){
     await checkpoint(account,'common',{revision,payload:meaningful(merged)});
    }
    verifiedSnapshot=digest;observed=localDigest();retryDelay=30000;
    lastSynced=new Date().toISOString();write('lastSync',lastSynced);report('ok');
   }finally{
    if(incoming)root.location.reload();
   }
   return;
  }
  throw Error(tr('Progress is still changing. Retrying shortly.','Прогресс меняется. Скоро повторим синхронизацию.'));
 }
 async function sync(){
  if(busy||reloading||!session)return;
  if(!navigator.onLine){report('offline');return}
  clearTimeout(timer);timer=null;queued=false;lastCheck=Date.now();

  const meter=root.WFTaskMeter?.(tr('Progress sync','Синхронизация прогресса'),status,true);
  meter?.update(0,4);
  busy=true;report('busy');
  try{
   const access=await token();
   const account=session.user.id;
   root.WFReading?.receiveShelf?.(account,
    ()=>request('/rest/v1/wordflow_reading_v1?select=title,passages&user_id=eq.'+encodeURIComponent(account),{token:access}),
    ()=>session?.user.id===account&&!reloading
   ).catch(e=>console.warn('Reading delivery will retry',e.message));
   await relay(access);meter?.update(1,4);
   await reconcile(account,access,meter);
  }catch(e){report('error',tr('Sync failed: ','Синхронизация не выполнена: ')+String(e.message).slice(0,180))}
  finally{meter?.end(message==='ok');busy=false;draw();root.dispatchEvent(new Event('wf:sync-idle'));
   const dirty=verifiedSnapshot!==localDigest();
   if(!reloading&&session&&message!=='waiting'&&(dirty||queued||message==='error')){
    const delay=message==='error'?retryDelay:900;if(message==='error')retryDelay=Math.min(retryDelay*2,300000);schedule(delay);
   }
  }
 }
 login.onclick=()=>authenticate(false);signup.onclick=()=>authenticate(true);authForm.onsubmit=e=>{e.preventDefault();authenticate(false)};
 logout.onclick=async()=>{if(busy)return;busy=true;draw();try{if(session&&navigator.onLine)await request('/auth/v1/logout?scope=local',{method:'POST',token:await token()})}catch(_){}finally{session=null;write('session',null);verifiedSnapshot=null;libraryConflict=null;libraryMessage='';clearTimeout(libraryTimer);libraryWanted=true;busy=false;report('signedout')}};
 now.onclick=async()=>{if(session&&root.WFLibrarySync?.enabled()&&home()&&!busy&&!libraryConflict){await syncLibrary();if(reloading)return}if(!session||message==='error'){el.open=true;if(!session)email.focus()}if(session)await sync()};
 root.WFCloud={sync,render:draw,isBusy:()=>busy||reloading,libraryChanged:()=>{if(root.WFLibrarySync?.enabled())scheduleLibrary()}};
 // No polling while idle. Only substantive changes or a genuine return to the app trigger I/O.
 function dirty(){return verifiedSnapshot!==localDigest()}
 function schedule(delay=900){
  clearTimeout(timer);timer=null;
  if(!session||reloading||!navigator.onLine||(!dirty()&&message!=='error'))return;
  if(busy){queued=true;return}
  timer=setTimeout(()=>{timer=null;if(session&&(dirty()||message==='error'))sync()},delay);
 }
 function resume(force=false){
  if(!session||reloading||!navigator.onLine)return;
  if(busy)return;
  if(force||message==='waiting'||dirty()||Date.now()-lastCheck>=60000)sync();
 }
 root.addEventListener('online',()=>{draw();resume(true);scheduleLibrary()});root.addEventListener('offline',()=>{clearTimeout(timer);timer=null;if(session)report('offline')});
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){backgrounded=true;if(session&&dirty()&&!busy&&navigator.onLine)sync()}
  else{const wasHidden=backgrounded;backgrounded=false;resume(wasHidden);if(wasHidden||Date.now()-libraryLastCheck>=60000)scheduleLibrary()}
 });
 root.addEventListener('focus',()=>{if(!document.hidden){resume(false);if(Date.now()-libraryLastCheck>=60000)scheduleLibrary()}});
 root.addEventListener('wf:home',()=>{draw();if(message==='waiting')resume(true);else if(dirty())schedule();if(libraryWanted||Date.now()-libraryLastCheck>=60000)scheduleLibrary()});
 root.WFCloud.changed=key=>{
  if(['wf_user_words','wf_deleted_words'].includes(key))root.WFCloud.libraryChanged();
  if(key&&!SHARED.includes(key))return;
  const next=localDigest();
  if(next===observed)return;
  observed=next;draw();schedule();
 };
 draw();if(session){sync();scheduleLibrary()}
})(typeof globalThis!=='undefined'?globalThis:this);
