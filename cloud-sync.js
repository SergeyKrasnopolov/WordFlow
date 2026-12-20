/* WordFlow progress sync v1. Only explicitly listed learning keys are uploaded.
   Supabase Auth + RLS protect each account. No service credentials in the client. */
(function(root){
 'use strict';
 const URL_BASE='https://plsjlyxyxmcgoqpdcicp.supabase.co';
 const PUBLIC_KEY='sb_publishable__hkqrdhUEPU0fkqWrWmFFw_hh0Odhk3';
 const KEYS=['wf_progress','wf_next','wf_favorites','wf_session_learn','wf_session_review','wf_last_study','wf_daily_learn','wf_daily_goal','wf_hide_learned','wf_blocks','wf_sentence_favorites'];
 function snapshot(storage){return Object.fromEntries(KEYS.map(k=>[k,storage.getItem(k)]))}
 // Typed answers, hint visibility, and other temporary UI state stay local.
 function meaningful(payload,ignoreSelection=!!root.WFLibrarySync?.enabled()){const out={...payload};if(out.wf_sentence_favorites==null)delete out.wf_sentence_favorites;if(ignoreSelection)delete out.wf_blocks;for(const k of ['wf_session_learn','wf_session_review']){if(typeof out[k]!=='string')continue;try{const v=JSON.parse(out[k]);if(v&&typeof v==='object'&&!Array.isArray(v)){delete v.ui;out[k]=JSON.stringify(v)}}catch(_){}}return out}
 function fingerprint(payload){return JSON.stringify(meaningful(payload))}
 function shortState({signedIn,online,busy,conflict,message,dirty}){
  if(!signedIn)return message==='error'?'error':'local';
  if(!online)return 'offline';
  if(busy)return 'busy';
  if(message==='error')return 'error';
  if(message==='first')return 'first';
  if(conflict||message==='choice')return 'choice';
  if(message==='waiting')return 'waiting';
  if(dirty||message!=='ok')return 'pending';
  return 'ok';
 }
 function normalized(payload){
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('Invalid cloud progress');
  const out={};for(const k of KEYS){const v=k==='wf_sentence_favorites'?(payload[k]??null):payload[k];if(v!==null&&typeof v!=='string')throw Error('Invalid progress field');if(v!==null)JSON.parse(v);out[k]=v}
  if(JSON.stringify(out).length>4500000)throw Error('Progress exceeds sync size limit');
  return out;
 }
 function plan(localHash,remoteHash,base,remoteRevision){
  if(remoteRevision===null)return base?'conflict':'first-upload';
  if(localHash===remoteHash)return 'equal';
  if(!base)return 'first-choice';
  if(remoteRevision===base.revision&&remoteHash===base.hash)return 'upload';
  if(localHash===base.hash)return 'download';
  return 'conflict';
 }
 function apply(storage,payload){
  const next=normalized(payload),before=snapshot(storage);
  try{for(const k of KEYS){if(k==='wf_blocks'&&root.WFLibrarySync?.enabled())continue;if(next[k]===null)storage.removeItem(k);else storage.setItem(k,next[k])}}
  catch(e){for(const k of KEYS){try{if(before[k]===null)storage.removeItem(k);else storage.setItem(k,before[k])}catch(_){}}throw e}
 }
 if(typeof module!=='undefined')module.exports={KEYS,snapshot,normalized,plan,apply,shortState,meaningful,fingerprint};
 if(typeof document==='undefined')return;
 const panel=document.getElementById('wfSyncPanel'),el=document.getElementById('wfCloud');if(!panel||!el)return;
 const q=s=>el.querySelector(s),email=q('[name=email]'),password=q('[name=password]'),login=q('[data-cloud-login]'),signup=q('[data-cloud-signup]'),logout=q('[data-cloud-logout]'),now=panel.querySelector('[data-cloud-sync]'),up=q('[data-cloud-upload]'),down=q('[data-cloud-download]'),status=q('[data-cloud-status]'),summaryState=q('.wf-sync-state'),account=q('[data-cloud-account]'),authForm=q('.wf-cloud-auth'),controls=q('.wf-cloud-controls');
 const local=root.WFProfiles?.storage??root.localStorage,raw=root.localStorage,profile=root.WFProfiles?.id||'default',prefix='wordflow.cloud.v1.'+profile+'.';
 const tr=(en,ru)=>document.documentElement.lang==='ru'?ru:en;
 function read(k){try{return JSON.parse(raw.getItem(prefix+k)||'null')}catch(_){return null}}
 function write(k,v){if(v===null)raw.removeItem(prefix+k);else raw.setItem(prefix+k,JSON.stringify(v))}
 let session=read('session'),binding=read('binding'),busy=false,conflict=false,reloading=false,lastError='',message='',lastSynced=read('lastSync'),verifiedSnapshot=null,remoteVersion=undefined,decision=null;
 let observed=fingerprint(snapshot(local)),timer=null,queued=false,lastCheck=0,backgrounded=false,retryDelay=30000;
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
    if(account!==owner)continue;
    const blob=await WFAudio.get(key),text=recordingText(index,key);
    if(blob&&text&&validVoice(blob.type)&&blob.size>0&&blob.size<=4194304&&key.length<=8192){
     const body={id,clip_key:key,mime:blob.type,audio:await encodeVoice(blob),text_hash:await hash(text)};
     if(!valid()||!(read('voiceQueue')||[]).some(r=>r.id===id))continue;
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
  const first=conflict&&remoteVersion===null;
  now.textContent=busy?tr('↻ Wait','↻ Ждём'):first?tr('↑ Upload','↑ Загрузить'):tr('↻ Sync','↻ Sync');
  now.title=first?tr('Upload this device’s progress','Загрузить прогресс этого устройства'):tr('Sync now','Синхронизировать сейчас');now.setAttribute('aria-label',now.title);
  up.textContent=first?tr('↑ Upload progress from this device','↑ Загрузить прогресс этого устройства'):decision==='local'?tr('Confirm upload','Подтвердить загрузку'):tr('Use this device','Использовать данные этого устройства');
  down.textContent=decision==='cloud'?tr('Confirm download','Подтвердить загрузку из облака'):tr('Use cloud version','Использовать данные облака');
  authForm.hidden=!!session;controls.hidden=!session;up.hidden=!conflict;down.hidden=!conflict||first;
  up.classList.toggle('wf-sync-primary',first||decision==='local');down.classList.toggle('wf-sync-primary',decision==='cloud');
  account.textContent=session?.user?.email||binding?.email||'';
  for(const b of [login,signup,logout,now,up,down])b.disabled=busy||reloading;
  const lines={offline:tr('Offline · changes stay on this device','Офлайн · изменения остаются на устройстве'),busy:tr('Synchronizing…','Синхронизация…'),ok:tr('Progress synced','Прогресс сохранён')+(lastSynced?' · '+new Date(lastSynced).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):''),choice:tr('Choose which version to use. No data has been replaced.','Выберите, какую версию использовать. Данные не заменены.'),first:tr('Cloud is empty. Tap Upload to save your current progress. Nothing on this device will be erased.','Облако пустое. Нажмите «Загрузить», чтобы сохранить текущий прогресс. Данные устройства не удаляются.'),waiting:tr('Cloud has newer progress. Return to Home to apply it.','В облаке новый прогресс. Вернитесь на главный экран.'),confirm:tr('Confirm your email, then sign in here.','Подтвердите почту, затем войдите здесь.'),signedout:tr('Local progress is kept on this device.','Локальный прогресс остаётся на устройстве.'),error:lastError};
  status.textContent=lines[message]||tr('Sign in on both devices to sync learning progress.','Войдите на обоих устройствах для синхронизации прогресса.');
  if(decision==='local')status.textContent=tr('Tap Confirm upload to replace the cloud copy. The local progress stays unchanged.','Нажмите «Подтвердить загрузку», чтобы заменить облачную копию. Локальный прогресс останется.');
  if(decision==='cloud')status.textContent=tr('Tap Confirm download to use the cloud copy. A recovery snapshot is kept before replacing local progress.','Нажмите «Подтвердить загрузку из облака». Перед заменой локального прогресса сохраняется резервный снимок.');
  status.dataset.state=message;
  const state=shortState({signedIn:!!session,online:navigator.onLine,busy,conflict,message,dirty:verifiedSnapshot!==fingerprint(snapshot(local))});
  const labels={local:tr('○ Local','○ Локально'),offline:tr('○ Offline','○ Офлайн'),busy:tr('↻ Syncing','↻ Синхр.'),first:tr('↑ First upload','↑ Первая загрузка'),choice:tr('! Choose version','! Выбор версии'),error:tr('! Sync error','! Ошибка'),waiting:tr('↓ Cloud update','↓ Из облака'),pending:tr('● Sync needed','● Нужна синхр.'),ok:tr('✓ Progress synced','✓ Прогресс сохранён')};
  const combined=libraryConflict?'choice':libraryBusy?'busy':state;summaryState.dataset.syncState=combined;summaryState.textContent=libraryConflict?tr('! Conflicts: ','! Конфликты: ')+libraryConflict.conflicts.length:libraryBusy?tr('↻ Syncing','↻ Синхр.'):labels[state];
  if(message==='ok'&&state==='pending'){status.textContent=tr('Local progress has changed. Sync pending.','Локальный прогресс изменился. Ожидается синхронизация.');status.dataset.state='pending'}
 }

 function drawLibrary(){
  const section=q('[data-library-controls]');if(!section)return;
  const api=root.WFLibrarySync,enabled=!!api?.enabled();
  section.hidden=!session||!api;if(!api)return;
  q('[data-library-label]').textContent=tr('Sync cards and decks','Синхронизация карточек и колод');
  q('[data-library-hint]').hidden=true;
  const toggle=q('[data-library-enable]');toggle.checked=enabled;toggle.disabled=busy||reloading||!session;
  q('[data-library-now]').textContent=tr('Sync library','Синхронизировать библиотеку');q('[data-library-now]').hidden=!enabled||!!libraryConflict;q('[data-library-now]').disabled=busy||reloading||!navigator.onLine;
  q('[data-library-local]').textContent=tr('Keep device','С устройства');q('[data-library-cloud]').textContent=tr('Keep cloud','Из облака');
  for(const name of ['local','cloud']){const b=q('[data-library-'+name+']');b.hidden=!enabled||!libraryConflict;b.disabled=busy||reloading}
  const preview=q('[data-library-conflicts]');if(preview){preview.hidden=true;preview.replaceChildren?.()}
  const out=q('[data-library-status]'),saved=read('librarySyncSummary'),current=saved?.account===session?.user?.id?saved:null;
  out.dataset.state=libraryConflict?'choice':libraryBusy?'busy':libraryMessage.startsWith(tr('Library sync failed: ','Ошибка синхронизации библиотеки: '))?'error':enabled&&current&&!libraryWanted?'ok':'';
  out.textContent=!enabled?'':libraryConflict?tr('Conflicts: ','Конфликты: ')+libraryConflict.conflicts.length:libraryBusy?tr('Syncing','Синхронизация')+(libraryTotal===null?'…':' · '+libraryDone+'/'+libraryTotal+(libraryDone>0&&libraryDone<libraryTotal&&Date.now()-libraryStarted>1500?' · ~'+Math.ceil((Date.now()-libraryStarted)/1000*(libraryTotal-libraryDone)/libraryDone)+tr(' s',' с'):'')+' · '+(libraryTotal?Math.min(libraryDone>=libraryTotal?100:99,Math.floor(libraryDone/libraryTotal*100)):100)+'%'):!navigator.onLine?tr('Offline','Офлайн'):out.dataset.state==='error'?tr('Sync failed · retry','Ошибка · повторить'):libraryMessage===tr('Return to Home to sync safely.','Вернитесь на главный экран для безопасной синхронизации.')?tr('Sync on Home','Синхронизация на Home'):current?tr(libraryWanted?'Last sync':'Synced',libraryWanted?'Последняя синхронизация':'Синхронизировано')+' · '+current.count+' · '+new Date(current.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):tr('Not synced yet','Не синхронизировано');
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
 root.addEventListener('wf:sync-idle',()=>{if(libraryWanted&&!libraryBusy&&!libraryConflict&&libraryMessage.indexOf('failed')<0&&libraryMessage.indexOf('Ошибка')<0&&home())scheduleLibrary()});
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
  if(!Array.isArray(rows)||rows.length!==1)throw Error(tr('Cloud changed during sync. Retry to compare versions.','Облако изменилось во время синхронизации. Повторите сравнение.'));
  return rows[0].revision;
 }
 function mark(revision,digest,payload,meaningfulHash){verifiedSnapshot=fingerprint(payload);write('base',{revision,hash:digest,meaningfulHash});retryDelay=30000;lastSynced=new Date().toISOString();write('lastSync',lastSynced);conflict=false;decision=null;report('ok')}
 async function pull(row,before,digest,meaningfulHash){
  if(!home()){report('waiting');return}
  if(await hash(snapshot(local))!==before){conflict=true;report('choice');return}
  // No hidden overwrites. Keep a recoverable local snapshot before applying cloud progress.
  write('previousLocal',{savedAt:new Date().toISOString(),payload:snapshot(local)});
  // Suppress stale app session writes during reload.
  if(typeof root.WordFlowPrepareCloudReload!=='function')throw Error('App not ready');
  root.WordFlowPrepareCloudReload(true);
  try{apply(local,row.payload);mark(row.revision,digest,row.payload,meaningfulHash);reloading=true;draw();root.location.reload()}
  catch(e){root.WordFlowPrepareCloudReload(false);throw e}
 }
 async function sync(choice){
  if(busy||reloading||!session)return;
  if(!navigator.onLine){report('offline');return}
  if(choice&&!home()){report('error',tr('Close settings and return to Home before choosing a version.','Закройте настройки и вернитесь на главную для выбора версии.'));return}
  clearTimeout(timer);timer=null;queued=false;lastCheck=Date.now();
  const expected=remoteVersion;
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
   await relay(access);meter?.update(1,4);const row=await remote(access);meter?.update(2,4);const payload=normalized(snapshot(local)),localHash=await hash(payload),remoteHash=row?await hash(row.payload):null,base=read('base');
   const localMeaningful=await hash(meaningful(payload)),remoteMeaningful=row?await hash(meaningful(row.payload)):null;
   let baseMeaningful=base?.meaningfulHash;
   if(baseMeaningful&&root.WFLibrarySync?.enabled()){
    if(baseMeaningful===await hash(meaningful(payload,false)))baseMeaningful=localMeaningful;
    else if(row&&baseMeaningful===await hash(meaningful(row.payload,false)))baseMeaningful=remoteMeaningful;
   }
   const action=row&&localMeaningful===remoteMeaningful?'equal':baseMeaningful?plan(localMeaningful,remoteMeaningful,{revision:base.revision,hash:baseMeaningful},row?.revision??null):plan(localHash,remoteHash,base,row?.revision??null);
   meter?.update(3,4);remoteVersion=row?row.revision+':'+remoteHash:null;
   if(choice&&expected!==remoteVersion){decision=null;conflict=true;report(row?'choice':'first');return}
   if(choice==='local'){
    // First upload is an explicit click, never an overwrite. Existing cloud copies require inline confirmation.
    if(row&&decision!=='local'){conflict=true;decision='local';report('choice');return}
    if(await hash(snapshot(local))!==localHash)throw Error(tr('Local progress changed. Retry.','Локальный прогресс изменился. Повторите.'));
    if(row)write('previousCloud',{savedAt:new Date().toISOString(),payload:row.payload});
    mark(await push(access,payload,row?.revision??null),localHash,payload,localMeaningful);return;
   }
   if(choice==='cloud'){
    if(!row){decision=null;conflict=true;report('first');return}
    if(decision!=='cloud'){conflict=true;decision='cloud';report('choice');return}
    await pull(row,localHash,remoteHash,remoteMeaningful);return;
   }
   if(action==='equal'){mark(row.revision,remoteHash,row.payload,remoteMeaningful);return}
   if(action==='upload'){mark(await push(access,payload,row.revision),localHash,payload,localMeaningful);return}
   if(action==='download'){await pull(row,localHash,remoteHash,remoteMeaningful);return}
   conflict=true;decision=null;report(row?'choice':'first');
  }catch(e){decision=null;report('error',tr('Sync failed: ','Синхронизация не выполнена: ')+String(e.message).slice(0,180))}
  finally{meter?.end(message==='ok');busy=false;draw();root.dispatchEvent(new Event('wf:sync-idle'));
   const dirty=verifiedSnapshot!==fingerprint(snapshot(local));
   if(!conflict&&!reloading&&session&&dirty&&(queued||verifiedSnapshot!==null)&&message!=='waiting'){
    const delay=message==='error'?retryDelay:900;if(message==='error')retryDelay=Math.min(retryDelay*2,300000);schedule(delay);
   }
  }
 }
 login.onclick=()=>authenticate(false);signup.onclick=()=>authenticate(true);authForm.onsubmit=e=>{e.preventDefault();authenticate(false)};
 logout.onclick=async()=>{if(busy)return;busy=true;draw();try{if(session&&navigator.onLine)await request('/auth/v1/logout?scope=local',{method:'POST',token:await token()})}catch(_){}finally{session=null;write('session',null);conflict=false;decision=null;remoteVersion=undefined;libraryConflict=null;libraryMessage='';clearTimeout(libraryTimer);libraryWanted=true;busy=false;report('signedout')}};
 now.onclick=async()=>{if(session&&root.WFLibrarySync?.enabled()&&home()&&!busy&&!libraryConflict){await syncLibrary();if(reloading)return}if(!session||conflict||message==='error'){el.open=true;if(!session)email.focus()}if(session){if(conflict&&remoteVersion===null)sync('local');else if(!conflict||message==='error')sync()}};
 up.onclick=()=>sync('local');down.onclick=()=>sync('cloud');
 root.WFCloud={sync,render:draw,isBusy:()=>busy||reloading,libraryChanged:()=>{if(root.WFLibrarySync?.enabled())scheduleLibrary()}};
 // No polling while idle. Only substantive changes or a genuine return to the app trigger I/O.
 function dirty(){return verifiedSnapshot!==fingerprint(snapshot(local))}
 function schedule(delay=900){
  clearTimeout(timer);timer=null;
  if(!session||conflict||reloading||!navigator.onLine||!dirty())return;
  if(busy){queued=true;return}
  timer=setTimeout(()=>{timer=null;if(session&&!conflict&&dirty())sync()},delay);
 }
 function resume(force=false){
  if(!session||conflict||reloading||!navigator.onLine)return;
  if(busy)return;
  if(force||message==='waiting'||dirty()||Date.now()-lastCheck>=60000)sync();
 }
 root.addEventListener('online',()=>{draw();resume(true);scheduleLibrary()});root.addEventListener('offline',()=>{clearTimeout(timer);timer=null;if(session)report('offline')});
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){backgrounded=true;if(session&&!conflict&&dirty()&&!busy&&navigator.onLine)sync()}
  else{const wasHidden=backgrounded;backgrounded=false;resume(wasHidden);if(wasHidden||Date.now()-libraryLastCheck>=60000)scheduleLibrary()}
 });
 root.addEventListener('focus',()=>{if(!document.hidden){resume(false);if(Date.now()-libraryLastCheck>=60000)scheduleLibrary()}});
 root.addEventListener('wf:home',()=>{draw();if(message==='waiting')resume(true);else if(dirty())schedule();if(libraryWanted||Date.now()-libraryLastCheck>=60000)scheduleLibrary()});
 root.WFCloud.changed=key=>{
  if(['wf_user_words','wf_deleted_words'].includes(key))root.WFCloud.libraryChanged();
  if(key&&!KEYS.includes(key))return;
  const next=fingerprint(snapshot(local));
  if(next===observed)return;
  observed=next;draw();schedule();
 };
 draw();if(session){sync();scheduleLibrary()}
})(typeof globalThis!=='undefined'?globalThis:this);
