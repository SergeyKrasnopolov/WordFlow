/* The Pages build injects a unique release ID and the complete static asset list. */
const CACHE = 'wordflow-pwa-' + '__WF_RELEASE__';
const FILES = __WF_ASSETS__;
const ROOT = self.registration.scope;
const urls = FILES.map(path=>new URL(path,ROOT).href);
const allowed = new Set(urls);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('wordflow-pwa-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{if(event.data?.type==='WF_ACTIVATE')self.skipWaiting()});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const target=new URL(request.url);
  // Cache only pinned public inference-runtime files, never user requests or personal data.
  if(target.origin==='https://cdn.jsdelivr.net'&&(target.pathname.startsWith('/npm/@huggingface/transformers@3.8.1')||target.pathname.startsWith('/npm/onnxruntime-web@'))){
    event.respondWith((async()=>{const cache=await caches.open('wf-grammar-runtime-v1');const hit=await cache.match(request);if(hit)return hit;const response=await fetch(request);if(response.ok)try{await cache.put(request,response.clone())}catch(_){}return response})());return;
  }
  if(!request.url.startsWith(ROOT))return;
  if(request.mode==='navigate'){
    event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(new URL('index.html',ROOT).href)||fetch(request)})());
  }else if(allowed.has(request.url)){
    event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(request)||fetch(request)})());
  }
});
