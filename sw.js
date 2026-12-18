/* The Pages build injects a unique release ID and the complete static asset list. */
const CACHE = 'wordflow-pwa-' + '__WF_RELEASE__';
const FILES = __WF_ASSETS__;
const ROOT = self.registration.scope;
const urls = FILES.map(path=>new URL(path,ROOT).href);
const allowed = new Set(urls);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const pages=clients.filter(c=>c.url.startsWith(ROOT));
    const notify=done=>pages.forEach(c=>c.postMessage({type:'WF_UPDATE_PROGRESS',done,total:urls.length}));
    notify(0);
    // Keep the new cache isolated until every batch succeeds.
    try{
      for(let i=0;i<urls.length;i+=8){
        const batch=urls.slice(i,i+8);
        await cache.addAll(batch.map(url=>new Request(url,{cache:'reload'})));
        notify(i+batch.length);
      }
    }catch(error){await caches.delete(CACHE);throw error}
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('wordflow-pwa-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{if(event.data?.type==='WF_ACTIVATE')event.waitUntil(self.skipWaiting());else if(event.data?.type==='WF_RELEASE')event.source?.postMessage({type:'WF_RELEASE',release:'__WF_RELEASE__'})});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  // Public immutable runtime assets only. Separate cache survives WordFlow updates.
  const u=new URL(request.url);
  const runtime=u.origin==='https://cdn.jsdelivr.net'&&/^\/npm\/(?:kokoro-js@1\.2\.1|webm-muxer@5\.1\.4|@huggingface\/transformers@[\d.]+|onnxruntime-web@[\w.+-]+|phonemizer@[\d.]+|@huggingface\/jinja@[\d.]+|@types\/dom-webcodecs@[\d.]+)(?:\/|$)/.test(u.pathname);
  const voice=u.origin==='https://huggingface.co'&&/^\/onnx-community\/Kokoro-82M-v1\.0-ONNX\/resolve\/[^/]+\/voices\/(?:am_michael|af_heart)\.bin$/.test(u.pathname);
  if((runtime||voice)&&!request.headers.has('range')&&!request.headers.has('authorization')){
   event.respondWith((async()=>{const c=await caches.open('wordflow-kokoro-runtime-v1');const hit=await c.match(request);if(hit)return hit;const response=await fetch(request);if(response.ok)try{await c.put(request,response.clone())}catch(_){}return response})());return
  }
  if(!request.url.startsWith(ROOT))return;
  if(request.mode==='navigate'){
    event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(new URL('index.html',ROOT).href)||fetch(request)})());
  }else if(allowed.has(request.url)){
    event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(request)||fetch(request)})());
  }
});
