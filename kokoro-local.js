/* Shared, device-local Kokoro cache. No cloud API or personal recording writes. */
(function(root){
 const VOICES=['am_michael','af_heart'],MODEL='kokoro-82m-v1.0-q8',READY='wordflow.kokoro.ready.v1';
 const MAX_BYTES=256*1024*1024;
 function voiceFor(text,voice){return /^\s*A\s*:[\s\S]+?\s+B\s*:/i.test(text)?'dialogue':VOICES.includes(voice)?voice:VOICES[0]}
 function cacheKey(text,voice){return JSON.stringify([MODEL,voiceFor(text,voice),String(text).trim()])}
 function cacheInventory(urls){
  const has=re=>urls.some(url=>re.test(url));
  const model=has(/\/onnx\/model_quantized\.onnx(?:[?#]|$)/i);
  const michael=has(/\/am_michael\.bin(?:[?#]|$)/i),heart=has(/\/af_heart\.bin(?:[?#]|$)/i);
  return {model,michael,heart,complete:model&&michael&&heart};
 }
 function eligible(text){return typeof text==='string'&&text.trim().length>0&&text.length<=1500&&/[A-Za-z]/.test(text)&&!/[\u0400-\u04ff]/.test(text)}
 if(typeof module!=='undefined')module.exports={voiceFor,cacheKey,eligible,MAX_BYTES,cacheInventory};
 if(typeof document==='undefined')return;
 let worker=null,dbPromise=null,idle=null,pending=null,tail=Promise.resolve(),count=0,seq=0,stage='idle',detail='',prepareTask=null,failedAt=0,inventory=null,percent=null,phase='',installEpoch=0,startedAt=0;
 const inflight=new Map(),listeners=new Set();
 const ready=()=>{try{return localStorage.getItem(READY)==='1'&&inventory?.complete===true}catch(_){return false}};
 async function verify(){try{const urls=[];for(const name of await caches.keys()){if(!/transformers|kokoro/i.test(name))continue;const c=await caches.open(name);for(const r of await c.keys())urls.push(r.url)}inventory=cacheInventory(urls)}catch(_){inventory=null}for(const fn of listeners)try{fn()}catch(_){}return inventory}
 const report=(next,info='',progress=null,step='')=>{stage=next;detail=info;percent=Number.isFinite(progress)?Math.max(0,Math.min(100,progress)):null;phase=step;for(const fn of listeners)try{fn()}catch(_){}};
 function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open('wordflow-kokoro-cache-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('audio');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Cache blocked'));
 }).catch(e=>{dbPromise=null;throw e});return dbPromise}
 async function lookup(key){try{const d=await db();return await new Promise((resolve,reject)=>{const r=d.transaction('audio').objectStore('audio').get(key);r.onsuccess=()=>resolve(r.result?.blob||null);r.onerror=()=>reject(r.error)})}catch(_){return null}}
 async function save(key,blob){try{
  const d=await db();await new Promise((resolve,reject)=>{
   const tx=d.transaction('audio','readwrite'),st=tx.objectStore('audio'),r=st.getAllKeys(),rows=[];
   r.onsuccess=()=>{const cursor=st.openCursor();cursor.onsuccess=()=>{const c=cursor.result;if(c){if(c.key!==key)rows.push({key:c.key,size:c.value.size||c.value.blob?.size||0,at:c.value.at||0});c.continue();return}
    let total=blob.size+rows.reduce((n,x)=>n+x.size,0);rows.sort((a,b)=>a.at-b.at);for(const x of rows){if(total<=MAX_BYTES)break;st.delete(x.key);total-=x.size}st.put({blob,size:blob.size,at:Date.now()},key)
   }};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)
  });return true
 }catch(_){return false}}
 function release(){clearTimeout(idle);if(pending)return;if(worker){worker.terminate();worker=null}}
 function job(message){
  clearTimeout(idle);
  return new Promise((resolve,reject)=>{
   try{
    if(!worker){worker=new Worker(new URL('kokoro-worker.js',document.baseURI),{type:'module'});
     worker.onmessage=({data})=>{if(!pending||data.id!==pending.id)return;if(data.type==='progress'){report(data.stage,data.detail||'',data.percent,data.phase||'');return}
      const p=pending;pending=null;clearTimeout(p.timer);idle=setTimeout(release,60000);
      if(data.type==='result')p.resolve(data.blob);else p.reject(Error(data.message||'Kokoro unavailable'));
     };
     worker.onerror=()=>{const p=pending;pending=null;if(p){clearTimeout(p.timer);p.reject(Error('Kokoro worker failed'))}release()};
    }
    const id=++seq;const timer=setTimeout(()=>{const p=pending;pending=null;release();p?.reject(Error('Kokoro timed out'))},message.type==='prepare'?240000:120000);
    pending={id,resolve,reject,timer,type:message.type};worker.postMessage({...message,id})
   }catch(e){if(pending){clearTimeout(pending.timer);pending=null}release();reject(e)}
  })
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
 async function get(text,voice='am_michael',valid=()=>true){
  text=String(text).trim();if(!eligible(text))throw Error('Unsupported text');const key=cacheKey(text,voice),chosen=voiceFor(text,voice);
  const old=await lookup(key);if(old)return old;
  if(inflight.has(key))return inflight.get(key);
  if(!ready()||Date.now()-failedAt<15000)throw Error('Download or retry Kokoro in Audio settings');
  const promise=enqueue(async()=>{
   if(!valid())throw Error('Playback cancelled');
   const existing=await lookup(key);if(existing)return existing;
   report('generating');
   try{const blob=await job({type:'generate',text,voice:chosen,opusAllowed:!!document.createElement('audio').canPlayType('audio/webm; codecs="opus"')});if(!blob?.size)throw Error('Empty audio');const saved=await save(key,blob);report(saved?'ready':'uncached');return blob}
   catch(e){failedAt=Date.now();report('error',e.message);throw e}
  }).finally(()=>inflight.delete(key));inflight.set(key,promise);return promise
 }
 async function size(){try{const d=await db();return await new Promise((resolve,reject)=>{let n=0;const r=d.transaction('audio').objectStore('audio').openCursor();r.onsuccess=()=>{const c=r.result;if(c){n+=c.value.size||0;c.continue()}else resolve(n)};r.onerror=()=>reject(r.error)})}catch(_){return 0}}
 root.WFKokoro={ready,prepare,cancelPrepare,verify,get,size,eligible,voiceFor,isBusy:()=>!!pending||!!prepareTask,status:()=>({stage,detail,phase,percent,inventory,installing:!!prepareTask,elapsed:startedAt?Math.floor((Date.now()-startedAt)/1000):0,ready:ready()}),subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)}};
 verify();
 root.addEventListener('pagehide',()=>{if(!pending)release()});
})(typeof globalThis!=='undefined'?globalThis:this);
