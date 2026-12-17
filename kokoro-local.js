/* Shared, device-local Kokoro cache. No cloud API or personal recording writes. */
(function(root){
 const VOICES=['am_michael','af_heart'],MODEL='kokoro-82m-v1.0-q8',READY='wordflow.kokoro.ready.v1';
 const MAX_BYTES=256*1024*1024,PACK_LIMIT=1024*1024*1024,MANIFEST_LIMIT=16*1024*1024,PACK_MAGIC='WFAUDIO1';
 const alternateVoice=next=>next==='am_michael'?'am_michael':'af_heart';
 function voiceFor(text,voice){
  if(voice==='story:am_michael'||voice==='story:af_heart')return voice.slice(6);
  return /^\s*A\s*:[\s\S]+?\s+B\s*:/i.test(text)?'dialogue':voice==='alternate'?'alternate':VOICES.includes(voice)?voice:VOICES[0]}
 function cacheKey(text,voice){return JSON.stringify([MODEL,voiceFor(text,voice),String(text).trim()])}
 function cacheInventory(urls){
  const has=re=>urls.some(url=>re.test(url));
  const model=has(/\/onnx\/model_quantized\.onnx(?:[?#]|$)/i);
  const michael=has(/\/am_michael\.bin(?:[?#]|$)/i),heart=has(/\/af_heart\.bin(?:[?#]|$)/i);
  return {model,michael,heart,complete:model&&michael&&heart};
 }
 function eligible(text){return typeof text==='string'&&text.trim().length>0&&text.length<=1500&&/[A-Za-z]/.test(text)&&!/[\u0400-\u04ff]/.test(text)}
 function cacheKeys(text,voice){
  if(String(voice).startsWith('story:'))return [cacheKey(text,voice)];
  const first=voiceFor(text,voice);
  return (first==='dialogue'?['dialogue']:[first,...['alternate',...VOICES].filter(v=>v!==first)]).map(v=>cacheKey(text,v));
 }
 function audioTextSet(texts){return new Set((texts||[]).filter(eligible).map(t=>t.trim()))}
 function keyInTexts(key,texts){try{const a=JSON.parse(key);return validKey(key)&&texts.has(a[2])}catch(_){return false}}
 function filterAudioRows(rows,texts){if(texts==null)return rows;const wanted=audioTextSet(texts);return rows.filter(([key])=>keyInTexts(key,wanted))}
 function validKey(key){
  try{const a=JSON.parse(key);return Array.isArray(a)&&a.length===3&&a[0]===MODEL&&['alternate','dialogue',...VOICES].includes(a[1])&&eligible(a[2])&&(cacheKey(a[2],a[1])===key||(VOICES.includes(a[1])&&cacheKey(a[2],"story:"+a[1])===key))}catch(_){return false}
 }
 function validType(type){return /^audio\/(?:wav|wave|x-wav|webm(?:;codecs=opus)?)$/i.test(type)}
 async function checkAudio(blob){
  if(!blob?.size||blob.size>20*1024*1024||!validType(blob.type))return false;
  return validHeader(blob,new Uint8Array(await blob.slice(0,12).arrayBuffer()));
 }
 function validHeader(blob,h){
  return blob.type.includes('webm')?h[0]===0x1a&&h[1]===0x45&&h[2]===0xdf&&h[3]===0xa3:
   h.length>=12&&String.fromCharCode(...h.slice(0,4))==='RIFF'&&String.fromCharCode(...h.slice(8,12))==='WAVE';
 }
 async function audioDigest(blob){const subtle=globalThis.crypto?.subtle;if(!subtle)return null;const digest=await subtle.digest('SHA-256',ArrayBuffer.isView(blob)?blob:await blob.arrayBuffer());return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')}
 async function makePack(rows,onProgress=()=>{}){
  const seen=new Set(),items=[],blobs=[];let total=0;
  for(const [key,row] of rows){const blob=row?.blob;if(!validKey(key)||seen.has(key)||!await checkAudio(blob))throw Error('Invalid cached audio');seen.add(key);total+=blob.size;if(total>PACK_LIMIT)throw Error('Audio package exceeds 1 GiB');const sha256=await audioDigest(blob);items.push({key,size:blob.size,type:blob.type,...(sha256?{sha256}:{})});blobs.push(blob);if(items.length%32===0||items.length===rows.length)onProgress({stage:'exporting',done:items.length,total:rows.length})}
  if(!items.length)throw Error('No generated audio to export');
  const manifest=new TextEncoder().encode(JSON.stringify({version:1,items}));
  if(manifest.length>MANIFEST_LIMIT||total+manifest.length+12>PACK_LIMIT)throw Error('Audio package exceeds 1 GiB');
  const header=new Uint8Array(12);header.set(new TextEncoder().encode(PACK_MAGIC));new DataView(header.buffer).setUint32(8,manifest.length,true);
  return new Blob([header,manifest,...blobs],{type:'application/octet-stream'})
 }
 async function parsePack(file,onProgress=()=>{}){
  if(!file||file.size<13||file.size>PACK_LIMIT)throw Error('Invalid audio package size');
  const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
  if(new TextDecoder().decode(header.slice(0,8))!==PACK_MAGIC)throw Error('Not a WordSkill audio package');
  const length=new DataView(header.buffer).getUint32(8,true);if(!length||length>MANIFEST_LIMIT||12+length>file.size)throw Error('Invalid package manifest');
  const m=JSON.parse(await file.slice(12,12+length).text());if(m?.version!==1||!Array.isArray(m.items)||!m.items.length||m.items.length>100000)throw Error('Unsupported audio package');
  const seen=new Set(),rows=[];let offset=12+length;
  for(const item of m.items){if(!item||!validKey(item.key)||seen.has(item.key)||!Number.isSafeInteger(item.size)||item.size<=0||item.size>20*1024*1024||!validType(item.type)||offset+item.size>file.size)throw Error('Invalid package entry');
   const blob=file.slice(offset,offset+item.size,item.type);
   seen.add(item.key);rows.push([item.key,{blob,size:item.size,at:Date.now(),pinned:true}]);offset+=item.size;
  }
  if(offset!==file.size)throw Error('Unexpected package data');
  // One sequential read per group. WebCrypto schedules independent hashes on native workers.
  offset=12+length;
  const parallel=hardwareLimit();
  for(let i=0;i<rows.length;){
   const start=offset,group=[];
   while(i<rows.length&&group.length<256&&offset-start<4*1024*1024){
    group.push({item:m.items[i],blob:rows[i][1].blob,pos:offset-start});offset+=m.items[i++].size;
   }
   const bytes=new Uint8Array(await file.slice(start,offset).arrayBuffer());
   await runParallel(group,parallel,async({item,blob,pos})=>{
    const data=bytes.subarray(pos,pos+item.size);
    if(!validHeader(blob,data))throw Error('Invalid audio data');
    if(item.sha256===undefined)return;
    if(typeof item.sha256!=='string'||!/^[a-f0-9]{64}$/.test(item.sha256))throw Error('Invalid audio checksum');
    const digest=await audioDigest(data);
    if(!digest)throw Error('Checksum verification unavailable');
    if(digest!==item.sha256)throw Error('Audio checksum mismatch');
   });
   onProgress({stage:'validating',done:i,total:rows.length,parallel});
  }
  return rows
 }
 function parallelLimit(value){return [1,2,3,4,6,8,12,16].includes(Number(value))?Number(value):2}
 function laneCount(value){return Math.max(1,Math.min(16,Math.floor(Number(value)||1)))}
 async function runParallel(items,limit,work,stopped=()=>false){
  let cursor=0,error=null;
  await Promise.all(Array.from({length:Math.min(items.length,laneCount(limit))},(_,lane)=>(async()=>{
   while(!error&&!stopped()&&cursor<items.length){const item=items[cursor++];try{await work(item,lane)}catch(e){if(!error)error=e}}
  })()));
  if(error)throw error;
 }
 // Auto mode tests real synthesis throughput, with a conservative device-dependent cap.
 function autoParallelCap(cores,memory,desktop=false){
  const n=Math.max(1,Math.floor(Number(cores)||2)),m=Number(memory)||0;
  if(!desktop)return n<=2||(m>0&&m<=2)?1:n<=4||m<=4?2:n>=8&&m>=8?4:3;
  const ramCap=m>0?(m<=2?1:m<=4?4:m<8?6:16):8;
  return Math.min(n,ramCap,16);
 }
 function hardwareLimit(){const nav=root.navigator||{},actual=root.WFDeviceSettings?.detected||(/Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent||'')?'phone':'desktop');return autoParallelCap(nav.hardwareConcurrency,nav.deviceMemory,actual==='desktop')}
 function allowedParallel(value){const max=hardwareLimit(),requested=value==='auto'?max:parallelLimit(value);return Math.max(1,Math.min(max,requested))}
 function batchConcurrency(request,max,desktop){const auto=request==='auto';return {auto,start:auto?Math.min(max,desktop?4:2):max}}
 function createAutoTuner(cap,start=1){
  cap=laneCount(cap);start=Math.min(cap,laneCount(start));const steps=[...new Set([1,2,3,4,6,8,12,16].filter(n=>n<cap).concat(cap,start))].sort((a,b)=>a-b);let best=start,bestRate=0,next=start,testing=start<cap,warm=true,slow=0;
  return {get limit(){return next},sample(characters,seconds){
   if(!(characters>0&&seconds>0))return next;
   const rate=characters/seconds;if(warm){warm=false;return next}
   if(testing){if(!bestRate||rate>bestRate*1.1){best=next;bestRate=rate;if(next<cap)next=steps[steps.indexOf(next)+1];else testing=false}else{next=best;testing=false}}
   else{if(bestRate&&rate<bestRate*.6){if(++slow>=2&&next>1){next=steps[Math.max(0,steps.indexOf(next)-1)];best=next;bestRate=0;slow=0}}else{slow=0;bestRate=bestRate?bestRate*.7+rate*.3:rate}}
   return next
  },reduce(){next=best=1;bestRate=0;testing=false;warm=false;slow=0;return next}};
 }
 // Count a card only when every required clip has been confirmed in storage.
 function createCardProgress(requirements){
  const cards=requirements.map(items=>({remaining:new Set(items),created:false})),byText=new Map();
  let done=0,created=0;for(const card of cards){if(!card.remaining.size)done++;for(const text of card.remaining){if(!byText.has(text))byText.set(text,[]);byText.get(text).push(card)}}
  return {complete(text,isNew=false){const affected=byText.get(text)||[];byText.delete(text);for(const card of affected){card.remaining.delete(text);card.created||=isNew;if(!card.remaining.size){done++;if(card.created)created++}}},snapshot:()=>({cardsTotal:cards.length,cardsDone:done,cardsCreated:created})};
 }
 if(typeof module!=='undefined')module.exports={voiceFor,cacheKey,cacheKeys,eligible,filterAudioRows,keyInTexts,audioTextSet,MAX_BYTES,cacheInventory,alternateVoice,makePack,parsePack,validKey,parallelLimit,runParallel,createCardProgress,autoParallelCap,createAutoTuner,allowedParallel,batchConcurrency};
 if(typeof document==='undefined')return;
 let worker=null,dbPromise=null,idle=null,pending=null,tail=Promise.resolve(),count=0,seq=0,stage='idle',detail='',prepareTask=null,failedAt=0,inventory=null,percent=null,phase='',installEpoch=0,startedAt=0,batch=null,transfer=false;
 const inflight=new Map(),listeners=new Set();let cachedKeys=new Set(),cacheKnown=false;
 const ready=()=>{try{return localStorage.getItem(READY)==='1'&&inventory?.complete===true}catch(_){return false}};
 async function verify(){try{const urls=[];for(const name of await caches.keys()){if(!/transformers|kokoro/i.test(name))continue;const c=await caches.open(name);for(const r of await c.keys())urls.push(r.url)}inventory=cacheInventory(urls)}catch(_){inventory=null}for(const fn of listeners)try{fn()}catch(_){}return inventory}
 const report=(next,info='',progress=null,step='')=>{stage=next;detail=info;percent=Number.isFinite(progress)?Math.max(0,Math.min(100,progress)):null;phase=step;for(const fn of listeners)try{fn()}catch(_){}};
 function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open('wordflow-kokoro-cache-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('audio');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Cache blocked'));
 }).catch(e=>{dbPromise=null;throw e});return dbPromise}
 async function lookup(key){try{const d=await db();return await new Promise((resolve,reject)=>{const r=d.transaction('audio').objectStore('audio').get(key);r.onsuccess=()=>resolve(r.result?.blob||null);r.onerror=()=>reject(r.error)})}catch(_){return null}}
 async function refreshKeys(){try{const d=await db();const keys=await new Promise((resolve,reject)=>{const r=d.transaction('audio').objectStore('audio').getAllKeys();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});cachedKeys=new Set(keys);cacheKnown=true;notify()}catch(_){cacheKnown=false}return cacheKnown}
 function hasCached(text,voice){return eligible(text)&&cacheKeys(text,voice).some(k=>cachedKeys.has(k))}
 async function getCached(text,voice){if(!eligible(text))return null;const item=await find(text,voice);return item?.blob||null}
 async function find(text,voice){for(const key of cacheKeys(text,voice)){const blob=await lookup(key);if(blob)return {key,blob}}return null}
 async function pin(key){const d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('audio','readwrite'),st=tx.objectStore('audio'),r=st.get(key);r.onsuccess=()=>{if(r.result&&!r.result.pinned)st.put({...r.result,pinned:true},key)};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
 async function save(key,blob,pinned=false){try{
  const d=await db(),evicted=[];await new Promise((resolve,reject)=>{
   const tx=d.transaction('audio','readwrite'),st=tx.objectStore('audio'),rows=[];
   const put=()=>st.put({blob,size:blob.size,at:Date.now(),pinned},key);
   if(pinned)put();else{const cursor=st.openCursor();cursor.onsuccess=()=>{const c=cursor.result;if(c){if(c.key===key&&c.value.pinned)pinned=true;else if(c.key!==key&&!c.value.pinned)rows.push({key:c.key,size:c.value.size||c.value.blob?.size||0,at:c.value.at||0});c.continue();return}
    if(!pinned){let total=blob.size+rows.reduce((n,x)=>n+x.size,0);rows.sort((a,b)=>a.at-b.at);for(const x of rows){if(total<=MAX_BYTES)break;st.delete(x.key);evicted.push(x.key);total-=x.size}}put()
   }}tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)
  });for(const k of evicted)cachedKeys.delete(k);cachedKeys.add(key);return true
 }catch(_){return false}}
 function release(){clearTimeout(idle);if(pending)return;if(worker){worker.terminate();worker=null}}
 function job(message){
  clearTimeout(idle);
  return new Promise((resolve,reject)=>{
   try{
    if(!worker){worker=new Worker(new URL('kokoro-worker.js',document.baseURI),{type:'module'});
     worker.onmessage=({data})=>{if(!pending||data.id!==pending.id)return;if(data.type==='progress'){report(data.stage,data.detail||'',data.percent,data.phase||'');return}
      const p=pending;pending=null;clearTimeout(p.timer);idle=setTimeout(release,120000);
      if(data.type==='result')p.resolve(data.blob);else p.reject(Error(data.message||'Kokoro unavailable'));
     };
     worker.onerror=()=>{const p=pending;pending=null;if(p){clearTimeout(p.timer);p.reject(Error('Kokoro worker failed'))}release()};
    }
    const id=++seq;const timer=setTimeout(()=>{const p=pending;pending=null;release();p?.reject(Error('Kokoro timed out'))},message.type==='prepare'?240000:120000);
    pending={id,resolve,reject,timer,type:message.type};worker.postMessage({...message,id})
   }catch(e){if(pending){clearTimeout(pending.timer);pending=null}release();reject(e)}
  })
 }
 // Extra workers are scoped to a manually started batch and reused until it ends.
 function batchLane(){
  let w=null,p=null;
  const close=()=>{if(w){w.terminate();w=null}if(p){const old=p;p=null;clearTimeout(old.timer);old.reject(Error('Audio worker stopped'))}};
  const run=message=>new Promise((resolve,reject)=>{
   if(p){reject(Error('Audio worker busy'));return}
   try{
    if(!w){w=new Worker(new URL('kokoro-worker.js',document.baseURI),{type:'module'});
     w.onmessage=({data})=>{if(!p||data.id!==p.id||data.type==='progress')return;const old=p;p=null;clearTimeout(old.timer);if(data.type==='result')old.resolve(data.blob);else old.reject(Error(data.message||'Kokoro unavailable'))};
     w.onerror=()=>{const old=p;p=null;if(old){clearTimeout(old.timer);old.reject(Error('Parallel audio worker failed'))}close()};
    }
    const id=++seq,timer=setTimeout(()=>{const old=p;p=null;close();old?.reject(Error('Parallel audio worker timed out'))},120000);
    p={id,timer,resolve,reject};w.postMessage({...message,id})
   }catch(e){if(p){clearTimeout(p.timer);p=null}close();reject(e)}
  });
  return {run,close};
 }
 function enqueue(fn){if(count>=4)return Promise.reject(Error('Kokoro is busy'));count++;const task=tail.then(fn);tail=task.catch(()=>{}).finally(()=>count--);return task}
 function prepare(){
  if(prepareTask)return prepareTask;
  const epoch=++installEpoch;startedAt=Date.now();report('loading','',null,'queued');
  prepareTask=enqueue(async()=>{
   if(epoch!==installEpoch)throw Error('Cancelled');
   try{
    // Ask for persistent storage at the start; denial is not fatal.
    try{navigator.storage?.persist?.().catch(()=>{})}catch(_){}
    await job({type:'prepare'});if(epoch!==installEpoch)throw Error('Cancelled');
    const files=await verify();if(epoch!==installEpoch)throw Error('Cancelled');
    if(!files?.complete)throw Error('Model or voice files not found in persistent cache');
    try{localStorage.setItem(READY,'1')}catch(_){throw Error('Unable to save installation state')}
    failedAt=0;report('ready','',100,'complete');return true;
   }catch(e){if(epoch===installEpoch){failedAt=Date.now();report('error',e.message)}throw e}
  }).finally(()=>{prepareTask=null;for(const fn of listeners)try{fn()}catch(_){}});return prepareTask
 }
 function cancelPrepare(){
  if(!prepareTask)return;installEpoch++;if(pending?.type==='prepare'){const p=pending;pending=null;clearTimeout(p.timer);release();p.reject(Error('Cancelled'))}report('cancelled'); 
 }
 const NEXT='wordflow.kokoro.nextVoice.v1';
 function nextVoice(){try{return alternateVoice(localStorage.getItem(NEXT))}catch(_){return 'af_heart'}}
 function advance(voice){try{localStorage.setItem(NEXT,voice==='af_heart'?'am_michael':'af_heart')}catch(_){}}
 async function get(text,voice='am_michael',valid=()=>true,pinned=false,lane=null){
  text=String(text).trim();if(!eligible(text))throw Error('Unsupported text');const key=cacheKey(text,voice),chosen=voiceFor(text,voice);
  if(transfer)throw Error('Another audio operation is active');
  const old=await find(text,voice);if(old){if(pinned)await pin(old.key);return old.blob}
  if(inflight.has(key)){const blob=await inflight.get(key);if(pinned){const found=await find(text,voice);if(!found)throw Error('Audio cache write failed');await pin(found.key)}return blob}
  if(prepareTask)await prepareTask;else if(!ready()&&inventory===null)await verify();
  if(transfer)throw Error('Another audio operation is active');
  if(inflight.has(key)){const blob=await inflight.get(key);if(pinned){const found=await find(text,voice);if(!found)throw Error('Audio cache write failed');await pin(found.key)}return blob}
  if(!ready()||(!batch?.running&&Date.now()-failedAt<15000))throw Error('Download or retry Kokoro in Audio settings');
  const execute=async()=>{
   if(!valid())throw Error('Playback cancelled');
   const existing=await find(text,voice);if(existing){if(pinned)await pin(existing.key);return existing.blob}
   const actual=chosen==='alternate'?nextVoice():chosen;
   if(chosen==='alternate')advance(actual);
   report('generating');
   try{
    const blob=await (lane?lane.run:job)({type:'generate',text,voice:actual,opusAllowed:!!document.createElement('audio').canPlayType('audio/webm; codecs="opus"')});if(!blob?.size)throw Error('Empty audio');
    const saved=await save(key,blob,pinned);if(!saved&&pinned)throw Error('Audio cache write failed — check available storage');report(saved?'ready':'uncached');return blob
   }catch(e){failedAt=Date.now();report('error',e.message);throw e}
  };const promise=(lane?Promise.resolve().then(execute):enqueue(execute)).finally(()=>inflight.delete(key));inflight.set(key,promise);return promise
 }
 function notify(){for(const fn of listeners)try{fn()}catch(_){}}
 async function generateMissing(texts,voice,parallel=1,cardRequirements=null,scopeKey=null){
  if(batch?.running||transfer||prepareTask)throw Error('Another audio operation is active');
  const list=[...new Set(texts.filter(eligible).map(t=>t.trim()))],max=allowedParallel(parallel),policy=batchConcurrency(parallel,max,(root.WFDeviceSettings?.detected||'desktop')==='desktop'),auto=policy.auto,tuner=auto?createAutoTuner(max,policy.start):null,limit=Math.min(list.length,policy.start),lanes=new Map(),active=new Map(),completed=new Set();
  const tracker=Array.isArray(cardRequirements)?createCardProgress(cardRequirements):null;
  batch={running:true,cancel:false,total:list.length,done:0,created:0,reused:0,error:'',current:'',parallel:limit,requested:parallel,max,auto,scopeKey,active:0,started:Date.now(),finished:0,...tracker?.snapshot()};notify();
  const update=()=>{batch.active=active.size;batch.current=[...active.values()].join(' · ');notify()};
  const work=async(text,index)=>{
   active.set(index,text);update();
   try{let created=false;const existing=await find(text,voice);if(existing){await pin(existing.key);batch.reused++}else{
     if(batch.cancel||batch.error)return;
     // Keep the first worker on the normal queue; extra lanes have independent sessions.
     if(index&&!lanes.has(index))lanes.set(index,batchLane());
     await get(text,voice,()=>true,true,lanes.get(index)||null);batch.created++;created=true;
    }batch.done++;completed.add(text);if(tracker){tracker.complete(text,created);Object.assign(batch,tracker.snapshot())}return created?text.length:0;
   }catch(e){if(!batch.cancel)batch.error=String(e.message||e);throw e}
   finally{active.delete(index);update()}
  };
  try{if(!auto){let n=max;while(!batch.cancel){batch.parallel=Math.min(n,list.length-completed.size);notify();try{await runParallel(list.filter(t=>!completed.has(t)),n,work,()=>batch.cancel||!!batch.error);break}catch(e){if(batch.cancel)break;if(n<=1||!/worker failed|worker timed out|out of memory|allocation failed/i.test(String(e.message||e)))throw e;n=Math.max(1,Math.floor(n/2));for(const lane of lanes.values())lane.close();lanes.clear();failedAt=0;batch.error='';notify()}}}else{
   let cursor=0,retried=false;while(cursor<list.length&&!batch.cancel){
    const n=tuner.limit;batch.parallel=Math.min(n,list.length-cursor);for(const [i,lane] of lanes)if(i>=n){lane.close();lanes.delete(i)}
    const group=list.slice(cursor,cursor+Math.max(4,n*3)).filter(t=>!completed.has(t)),started=Date.now();let chars=0;
    try{await runParallel(group,n,async(t,i)=>{chars+=(await work(t,i))||0},()=>batch.cancel||!!batch.error)}catch(e){
     if(batch.cancel)break;
     // Only retry inference-worker failures at lower concurrency; do not hide disk or model errors.
     if(n>1&&!retried&&/worker failed|worker timed out|out of memory|allocation failed/i.test(String(e.message||e))){retried=true;tuner.reduce();for(const lane of lanes.values())lane.close();lanes.clear();failedAt=0;batch.error='';notify();continue}throw e
    }
    cursor+=Math.max(4,n*3);if(!batch.cancel)tuner.sample(chars,Math.max(.001,(Date.now()-started)/1000));notify()
   }
  }}
  catch(e){if(!batch.cancel)batch.error=String(e.message||e);throw e}
  finally{for(const lane of lanes.values())lane.close();batch.running=false;batch.current='';batch.active=0;batch.finished=Date.now();notify()}
  return {...batch}
 }
 function cancelBatch(){if(batch?.running){batch.cancel=true;notify()}}
 async function rows(){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('audio'),r=tx.objectStore('audio').openCursor(),out=[];r.onsuccess=()=>{const c=r.result;if(c){out.push([c.key,c.value]);c.continue()}};tx.oncomplete=()=>resolve(out);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
 function hasAnyCached(texts){return [...audioTextSet(texts)].some(t=>hasCached(t,'alternate'))}
 async function deleteAudio(texts){
  if(transfer||batch?.running||prepareTask||inflight.size||pending)throw Error('Another audio operation is active');
  const wanted=audioTextSet(texts);if(!wanted.size)return 0;transfer=true;notify();
  try{const d=await db(),removed=[];await new Promise((resolve,reject)=>{const tx=d.transaction('audio','readwrite'),st=tx.objectStore('audio'),r=st.openKeyCursor();
   r.onsuccess=()=>{const c=r.result;if(!c)return;if(keyInTexts(c.key,wanted)){st.delete(c.key);removed.push(c.key)}c.continue()};tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('Audio deletion failed'));
  });for(const key of removed)cachedKeys.delete(key);await refreshKeys();return removed.length}finally{transfer=false;notify()}
 }
 async function exportPack(onProgress=()=>{},texts=null){
  if(transfer||batch?.running||prepareTask||inflight.size||pending)throw Error('Another audio operation is active');transfer=true;notify();
  try{return await makePack(filterAudioRows(await rows(),texts),onProgress)}finally{transfer=false;notify()}
 }
 async function importPack(file,onProgress=()=>{},replaceExisting=false){
  if(transfer||batch?.running||prepareTask||inflight.size||pending)throw Error('Another audio operation is active');transfer=true;notify();
  try{const entries=await parsePack(file,onProgress),d=await db();let added=0,done=0,replaced=0;
   // Validate all contents first. Commit bounded additive chunks, safe to retry the same file.
   for(let i=0;i<entries.length;i+=128){const chunk=entries.slice(i,i+128);let inserted=0,updated=0;
    await new Promise((resolve,reject)=>{const tx=d.transaction('audio','readwrite'),st=tx.objectStore('audio');
     for(const [key,row] of chunk){const r=st.get(key);r.onsuccess=()=>{if(!r.result){st.add(row,key);inserted++}else if(replaceExisting){st.put(row,key);updated++}else if(!r.result.pinned)st.put({...r.result,pinned:true},key)}}
     tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('Audio storage write failed'))
    });added+=inserted;replaced+=updated;done+=chunk.length;for(const [key] of chunk)cachedKeys.add(key);onProgress({stage:'importing',done,total:entries.length,added})
   }await refreshKeys();return {added,replaced,total:entries.length}
  }finally{transfer=false;notify()}
 }
 async function size(){try{const d=await db();return await new Promise((resolve,reject)=>{let n=0;const r=d.transaction('audio').objectStore('audio').openCursor();r.onsuccess=()=>{const c=r.result;if(c){n+=c.value.size||0;c.continue()}else resolve(n)};r.onerror=()=>reject(r.error)})}catch(_){return 0}}
 root.WFKokoro={validKey,hardwareLimit,allowedParallel,ready,prepare,cancelPrepare,verify,get,getCached,hasCached,refreshKeys,cacheKnown:()=>cacheKnown,size,eligible,voiceFor,generateMissing,cancelBatch,exportPack,importPack,deleteAudio,hasAnyCached,isBusy:()=>!!inflight.size||!!pending||!!prepareTask||!!batch?.running||transfer,status:()=>({stage,detail,phase,percent,inventory,installing:!!prepareTask,batch:batch?{...batch}:null,transfer,startedAt,elapsed:startedAt?Math.floor((Date.now()-startedAt)/1000):0,ready:ready()}),subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)}};
 verify();refreshKeys();
 root.addEventListener('pagehide',()=>{if(!pending)release()});
 root.document?.addEventListener('visibilitychange',()=>{if(root.document.hidden&&!pending&&!batch?.running&&!prepareTask&&!transfer)release()});
})(typeof globalThis!=='undefined'?globalThis:this);
