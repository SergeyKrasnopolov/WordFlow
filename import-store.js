/* Imported cards and media live in IndexedDB, never in localStorage as base64. */
const WFImports = (() => {
  let opening;
  // Imported IDs stay stable even when devices allocate different display indices.
  const blockIds=new Map();
  function indexBlocks(blocks){
    blockIds.clear();
    for(const b of blocks)blockIds.set(b.index,b.id);
  }
  const audio = new Map(), urls = new Map();
  const isMedia = value => typeof value === 'string' && value.startsWith('wfmedia:');
  function open() {
    if (!opening) opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(globalThis.WFProfiles?.dbName('wordflow-imports') ?? 'wordflow-imports', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('cards', { keyPath: 'id' });
        req.result.createObjectStore('blocks', { keyPath: 'id' });
        req.result.createObjectStore('media');
      };
      req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); opening = null; }; resolve(req.result); };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Close other WordFlow tabs and try again.'));
    }).catch(error => { opening = null; throw error; });
    return opening;
  }
  async function readAll() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['cards', 'blocks']), cards = tx.objectStore('cards').getAll(), blocks = tx.objectStore('blocks').getAll();
      tx.oncomplete = () => {indexBlocks(blocks.result);resolve({ cards: cards.result, blocks: blocks.result })};
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  async function mediaKeys(){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const req=db.transaction('media').objectStore('media').getAllKeys();
      req.onsuccess=()=>resolve(new Set(req.result));req.onerror=()=>reject(req.error);
    });
  }
  async function stage(entries) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('media', 'readwrite');
      for (const [key, blob] of entries) tx.objectStore('media').put(blob, key);
      tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  async function discard(prefix, keep = new Set()) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('media', 'readwrite'), req = tx.objectStore('media').getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      req.onsuccess = () => { for(const key of req.result)if(!keep.has(key))tx.objectStore("media").delete(key); };
      tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  // Deduplication and block number allocation share one transaction, including across tabs.
  async function commit(cards, blockNames, baseBlockCount) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['cards', 'blocks'], 'readwrite');
      const cr = tx.objectStore('cards').getAllKeys(), br = tx.objectStore('blocks').getAll();
      let ready = 0, added = [], blocks = [];
      const finish = () => {
        if (++ready !== 2) return;
        const existing = new Set(cr.result), known = new Map(br.result.map(b => [b.id, b]));
        let next = Math.max(baseBlockCount, ...br.result.map(b => b.index + 1));
        for (const card of cards) {
          if (existing.has(card.id)) continue;
          let block = known.get(card.importBlock);
          if (!block) {
            block = { id: card.importBlock, name: blockNames.get(card.importBlock), index: next++ };
            known.set(block.id, block); tx.objectStore('blocks').add(block);
          }
          const saved = { ...card, block: block.index };
          tx.objectStore('cards').add(saved); existing.add(card.id); added.push(saved);
        }
        blocks = [...known.values()];
      };
      cr.onsuccess = br.onsuccess = finish;
      tx.oncomplete = () => {indexBlocks(blocks);resolve({ cards: added, blocks })};
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  async function mediaURL(ref) {
    if (!isMedia(ref)) return ref;
    if (urls.has(ref)) { const cached = urls.get(ref); urls.delete(ref); urls.set(ref, cached); return cached; }
    const promise = (async () => {
      const db = await open();
      const blob = await new Promise((resolve, reject) => {
        const req = db.transaction('media').objectStore('media').get(ref);
        req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
      });
      if (!blob) throw new Error('Imported media is missing.');
      return URL.createObjectURL(blob);
    })();
    urls.set(ref, promise);
    if (urls.size > 256) { const [key, old] = urls.entries().next().value; urls.delete(key); old.then(url => URL.revokeObjectURL(url)).catch(() => {}); }
    try { return await promise; } catch (error) { urls.delete(ref); throw error; }
  }
  function register(cards) {
    for (const w of cards) {
      if (w.importAudio?.word) audio.set('w:' + w.id, w.importAudio.word);
      for(const [slot,clip] of Object.entries(w.importAudio||{}))if(slot.startsWith('sense:')){
        audio.set('d:'+w.id+':'+slot,clip);
        if(clip.text===w.def||clip.text===w.primaryAudioText)audio.set('d:'+w.id,clip);
      }
      if (w.importAudio?.definition && (!audio.has('d:'+w.id)||w.importAudio.definition.text===w.def||w.importAudio.definition.text===w.primaryAudioText)) audio.set('d:' + w.id, w.importAudio.definition);
      w.ex.forEach((x, i) => { if (isMedia(x[4]) || (Array.isArray(x[4])&&x[4].every(isMedia))) audio.set(x[5] || w.id + ':ex' + i, { text: x.slice(0, 3).join(''), src: x[4] }); });
    }
  }
  function mediaRefs(card) {
    return [card?.image, ...Object.values(card?.importAudio || {}).map(a => a?.src), ...(card?.ex || []).flatMap(x => x?.[4]||[])]
      .filter(isMedia);
  }
  function unregister(cards) {
    for (const w of cards || []) {
      for(const slot of Object.keys(w.importAudio||{}))if(slot.startsWith('sense:'))audio.delete('d:'+w.id+':'+slot);
      audio.delete('w:' + w.id); audio.delete('d:' + w.id);
      (w.ex || []).forEach((x, i) => audio.delete(x[5] || w.id + ':ex' + i));
    }
  }
  async function createBlock(name,baseBlockCount=3) {
    const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('blocks','readwrite'),st=tx.objectStore('blocks'),req=st.getAll();let block;
      req.onsuccess=()=>{const index=Math.max(baseBlockCount,...req.result.map(b=>b.index+1));block={id:'custom:'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)),index,name,custom:true};st.add(block)};tx.oncomplete=()=>{blockIds.set(block.index,block.id);resolve(block)};tx.onerror=tx.onabort=()=>reject(tx.error)})
  }
  const memberships=w=>[...new Set([w.block,...(w.linkedBlocks||[])])];
  function detach(w,removed,blocks){
    const keep=memberships(w).filter(i=>!removed.includes(i));
    if(!keep.length)return null;
    const out={...w,block:keep[0],linkedBlocks:keep.slice(1)};
    if(w.block!==out.block){
      const b=blocks.find(b=>b.index===out.block);
      if(!b)throw Error('Missing destination block');
      out.importBlock=b.id;
      out.ankiDeckName=b.name.startsWith('Anki · ')?b.name.slice(7).replace(/ · \d+–\d+$/,''):'';
      out.ankiPart=null;
    }
    return out;
  }
  async function setLinks(w,indices){
    const current=await readAll(),card=current.cards.find(c=>c.id===w.id);
    const linkedBlocks=[...new Set(indices)].filter(i=>i!==w.block);
    if(linkedBlocks.some(i=>!current.blocks.some(b=>b.index===i)))throw Error('Unknown block');
    const storage=globalThis.WFProfiles?.storage??localStorage;
    const old=storage.getItem('wf_user_words'),users=JSON.parse(old||'{}');
    const local=!card||Object.hasOwn(users,w.id);
    if(local)users[w.id]={...(users[w.id]||w),linkedBlocks};
    await applyLibrary(current,current.blocks,card?[{...card,linkedBlocks}]:[],[],
      ()=>{if(local)storage.setItem('wf_user_words',JSON.stringify(users))},
      ()=>{if(local){if(old===null)storage.removeItem('wf_user_words');else storage.setItem('wf_user_words',old)}},
      ()=>{if(storage.getItem('wf_user_words')!==old)throw Error('Library changed')});
    return linkedBlocks;
  }
  async function deleteCards(predicate,explicitBlocks=[],preserveEmpty=false) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['cards', 'blocks', 'media'], 'readwrite');
      const cardsStore = tx.objectStore('cards'), blocksStore = tx.objectStore('blocks'), mediaStore = tx.objectStore('media');
      const cardsReq = cardsStore.getAll(), blocksReq = blocksStore.getAll();
      const storage=globalThis.WFProfiles?.storage??localStorage;
      let old,extra=[],updated=false,error;
      const moved=new Map();
      let removed = [], removedBlocks = [], mediaToCheck = [], ready = 0;
      const finish = () => {
        if (++ready !== 2) return;
        const all = cardsReq.result, ids = new Set();
        try{
          old=storage.getItem('wf_user_words');
          const users=JSON.parse(old||'{}');
          const affected=w=>memberships(w).some(i=>explicitBlocks.includes(i));
          for(const w of all)if(affected(w)){
            const next=detach(w,explicitBlocks,blocksReq.result);
            if(next){Object.assign(w,next);cardsStore.put(w);moved.set(w.id,next)}
          }
          let dirty=false;
          for(const w of Object.values(users))if(affected(w)){
            const next=detach(w,explicitBlocks,blocksReq.result);
            if(next){users[w.id]=next;moved.set(w.id,next);dirty=true}
          }
          if(dirty){storage.setItem('wf_user_words',JSON.stringify(users));updated=true}
          removed = all.filter(w=>!moved.has(w.id)&&(predicate(w)||affected(w)));
          for(const w of removed)delete users[w.id];
          extra=Object.values(users).filter(w=>!predicate(w));
        }catch(e){error=e;tx.abort();return}
        for (const card of removed) { ids.add(card.id); mediaToCheck.push(...mediaRefs(card)); cardsStore.delete(card.id); }
        const remaining = all.filter(card => !ids.has(card.id));
        const usedBlocks = new Set([...remaining,...extra].flatMap(memberships));
        removedBlocks = blocksReq.result.filter(block => explicitBlocks.includes(block.index)||(!preserveEmpty&&!block.custom&&!usedBlocks.has(block.index)&&removed.some(card => card.block === block.index)));
        removedBlocks.forEach(block => blocksStore.delete(block.id));
        const usedMedia = new Set([...remaining,...extra].flatMap(mediaRefs));
        for (const ref of new Set(mediaToCheck)) if (!usedMedia.has(ref)) {
          mediaStore.delete(ref);
          const cached = urls.get(ref); urls.delete(ref);
          cached?.then?.(url => URL.revokeObjectURL(url)).catch?.(() => {});
        }
      };
      cardsReq.onsuccess = blocksReq.onsuccess = finish;
      tx.oncomplete = () => { for(const b of removedBlocks)blockIds.delete(b.index);unregister(removed); resolve({ cards: removed, blocks: removedBlocks, moved }); };
      tx.onerror=()=>{};
      tx.onabort=()=>{try{if(updated)storage.setItem('wf_user_words',old)}finally{reject(error||tx.error)}};
    });
  }
  function deleteWord(id) { return deleteCards(card => card.id === id); }
  function deleteBlock(index) { return deleteCards(card => card.block === index,[index]); }
  function deleteSelection(ids,indices=[]) { const keys=new Set(ids);return deleteCards(card=>keys.has(card.id),indices,true); }
  async function updateSynonyms(updates) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('cards','readwrite'),store=tx.objectStore('cards'),saved=[];
      for(const {id,syn} of updates){
        const req=store.get(id);
        req.onsuccess=()=>{if(!req.result)return;store.put({...req.result,syn:[...syn]});saved.push(id)};
      }
      tx.oncomplete=()=>resolve(saved);tx.onerror=tx.onabort=()=>reject(tx.error);
    });
  }
  async function updateTranslation(id, {kind,index,source,value,placeholder}) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('cards','readwrite'),store=tx.objectStore('cards'),req=store.get(id);
      let saved=false;
      req.onsuccess=()=>{
        const card=req.result;if(!card||typeof value!=='string'||!value.trim())return;
        if(kind==='word'){
          if(String(card.en||'').trim()!==source||String(card.ru||'').trim())return;
          card.ru=value;
        }else if(kind==='definition'){
          const defs=String(card.def||'').split(/\s+\|\|\s+/).map(s=>s.trim()).filter(Boolean);
          const ru=String(card.defRu||'').split('||').map(s=>s.trim()),i=index??0;
          if(defs[i]!==source||ru[i]&&(ru[i]!==placeholder||typeof definitionTranslation!=='function'||definitionTranslation(card,i)))return;
          card.defRu=defs.map((_,n)=>n===i?value:ru[n]||'').join(' || ').trim();
        }else if(kind==='example'){
          const row=card.ex?.[index];
          if(!row||row.slice(0,3).join('').trim()!==source||String(row[3]||'').trim())return;
          row[3]=value;
        }else return;
        store.put(card);saved=true;
      };
      tx.oncomplete=()=>resolve(saved);tx.onerror=tx.onabort=()=>reject(tx.error);
    });
  }
  // Apply a validated text-only plan in one IndexedDB transaction. Keep media blobs intact.
  async function applyLibrary(expected, nextBlocks, writes, deletes, commitLocal, rollbackLocal, checkLocal=()=>{}) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['cards','blocks'],'readwrite'),cs=tx.objectStore('cards'),bs=tx.objectStore('blocks'),cr=cs.getAll(),br=bs.getAll();
      let count=0,localWritten=false,error;
      const finish=()=>{
        if(++count!==2)return;
        try{
          if(JSON.stringify(cr.result)!==JSON.stringify(expected.cards)||JSON.stringify(br.result)!==JSON.stringify(expected.blocks))throw Error('Local library changed; retry sync');
          for(const b of br.result)if(!nextBlocks.some(x=>x.id===b.id))bs.delete(b.id);
          for(const b of nextBlocks)if(!br.result.some(x=>x.id===b.id&&JSON.stringify(x)===JSON.stringify(b)))bs.put(b);
          for(const id of deletes)cs.delete(id);
          for(const w of writes)cs.put(w);
          checkLocal();localWritten=true;commitLocal();
        }catch(e){error=e;tx.abort()}
      };
      cr.onsuccess=br.onsuccess=finish;
      tx.oncomplete=resolve;
      tx.onabort=()=>{if(localWritten)try{rollbackLocal()}catch(_){}reject(error||tx.error||Error('Library transaction aborted'))};
      tx.onerror=()=>{};
    });
  }
  function audioFor(key, text) { const a = audio.get(key) || (key.startsWith('d:') && key.includes(':sense:') && audio.get(key.slice(0,key.lastIndexOf(':sense:'))));
    return a && a.text === text ? a.src : undefined; }
  function observeImages() {
    const load = root => {
      const images = [...(root.matches?.('img[data-import-image]') ? [root] : []), ...(root.querySelectorAll?.('img[data-import-image]') || [])];
      for (const img of images) {
        const ref = img.dataset.importImage; if (img.dataset.loadingMedia === ref) continue;
        img.dataset.loadingMedia = ref;
        mediaURL(ref).then(url => { if (img.isConnected && img.dataset.importImage === ref) img.src = url; }).catch(() => { img.alt = 'Image unavailable'; });
      }
    };
    load(document);
    new MutationObserver(changes => { for (const change of changes) for (const node of change.addedNodes) if (node.nodeType === 1) load(node); }).observe(document.body, { childList: true, subtree: true });
  }
  const changed=fn=>async(...args)=>{const result=await fn(...args);globalThis.WFCloud?.libraryChanged?.();return result};
  return { blockIds, readAll, setLinks:changed(setLinks), mediaKeys, stage, discard, commit:changed(commit), createBlock:changed(createBlock), isMedia, mediaURL, register, unregister, deleteWord:changed(deleteWord), deleteBlock:changed(deleteBlock), deleteSelection:changed(deleteSelection), updateSynonyms:changed(updateSynonyms), updateTranslation:changed(updateTranslation), applyLibrary, audioFor, observeImages };
})();
