/* Audio blobs are committed before the UI reports a successful save. */
const WFAudio=(function(){
 let dbPromise;
 function open(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open(globalThis.WFProfiles?.dbName('wordflow-audio') ?? 'wordflow-audio',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('recordings');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(new Error('Storage blocked'));
 });return dbPromise}
 async function put(key,blob){const db=await open();return new Promise((resolve,reject)=>{
  const tx=db.transaction('recordings','readwrite');tx.objectStore('recordings').put(blob,key);
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 })}
 // Reading the old take and replacing it in one transaction avoids a race
 // with imported or synced audio. The old blob is only retained in memory.
 async function replace(key,blob){const db=await open();return new Promise((resolve,reject)=>{
  const tx=db.transaction('recordings','readwrite'),store=tx.objectStore('recordings'),req=store.get(key);let previous;
  req.onsuccess=()=>{previous=req.result;store.put(blob,key)};
  tx.oncomplete=()=>resolve(previous);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 })}
 async function get(key){const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('recordings','readonly').objectStore('recordings').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
 async function all({activeOnly=false}={}){const db=await open();return new Promise((resolve,reject)=>{
  const out=[],tx=db.transaction('recordings','readonly'),req=tx.objectStore('recordings').openCursor();
  req.onsuccess=()=>{const c=req.result;if(!c)return;
   if(activeOnly&&String(c.key).startsWith('archive:library:')){
    // The next character after ":" is ";" in IndexedDB string ordering.
    c.continue('archive:library;');return;
   }
   out.push([c.key,c.value]);c.continue()};
  tx.oncomplete=()=>resolve(out);tx.onerror=()=>reject(tx.error);
 })}
 async function remove(keys){const db=await open();return new Promise((resolve,reject)=>{
  const tx=db.transaction('recordings','readwrite'),store=tx.objectStore('recordings');keys.forEach(key=>store.delete(key));
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 })}
 async function putMany(entries,removeKeys=[]){const db=await open();return new Promise((resolve,reject)=>{
  const tx=db.transaction('recordings','readwrite'),store=tx.objectStore('recordings');removeKeys.forEach(key=>store.delete(key));entries.forEach(([key,blob])=>store.put(blob,key));
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 })}
 async function addMissing(entries){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('recordings','readwrite'),store=tx.objectStore('recordings'),saved=[];
   for(const [key,blob] of entries){
    const req=store.getKey(key);
    req.onsuccess=()=>{if(req.result===undefined){store.add(blob,key);saved.push([key,blob])}}
   }
   tx.oncomplete=()=>resolve(saved);tx.onabort=()=>reject(tx.error)
  })
 }
 return {put,replace,get,all,remove,putMany,addMissing};
})();

