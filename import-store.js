/* Imported cards and media live in IndexedDB, never in localStorage as base64. */
const WFImports = (() => {
  let opening;
  const audio = new Map(), urls = new Map();
  const isMedia = value => typeof value === 'string' && value.startsWith('wfmedia:');
  function open() {
    if (!opening) opening = new Promise((resolve, reject) => {
      const req = indexedDB.open('wordflow-imports', 1);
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
      tx.oncomplete = () => resolve({ cards: cards.result, blocks: blocks.result });
      tx.onerror = tx.onabort = () => reject(tx.error);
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
      const tx = db.transaction('media', 'readwrite'), req = tx.objectStore('media').openCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      req.onsuccess = () => { const c = req.result; if (c) { if (!keep.has(c.key)) c.delete(); c.continue(); } };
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
      tx.oncomplete = () => resolve({ cards: added, blocks });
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
      if (w.importAudio?.definition) audio.set('d:' + w.id, w.importAudio.definition);
      w.ex.forEach((x, i) => { if (isMedia(x[4])) audio.set(x[5] || w.id + ':ex' + i, { text: x.slice(0, 3).join(''), src: x[4] }); });
    }
  }
  function audioFor(key, text) { const a = audio.get(key); return a && a.text === text ? a.src : undefined; }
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
  return { readAll, stage, discard, commit, isMedia, mediaURL, register, audioFor, observeImages };
})();
