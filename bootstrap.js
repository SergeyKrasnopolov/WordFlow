/* Restore imported words before study queues are constructed. */
window.WFLoadScript = function(path) {
  const promises = window.WFLoadScript.promises ||= new Map();
  if (!promises.has(path)) promises.set(path, new Promise((resolve, reject) => {
    const script = document.createElement('script');
    if (window.WF_BUNDLED_SCRIPTS?.[path]) {
      script.textContent = window.WF_BUNDLED_SCRIPTS[path]; document.body.append(script); resolve();
    } else {
      script.src = path; script.onload = resolve; script.onerror = () => { promises.delete(path); script.remove(); reject(new Error('Could not load ' + path)); };
      document.body.append(script);
    }
  }));
  return promises.get(path);
};
window.WF_IMPORT_BASE_BLOCKS = L.en.blockNames.length;
window.WF_LIBRARY_BUILTINS = new Map(W.map(w=>[w.id,w]));
(async () => {
  let error;
  try {
    const restored = await WFImports.readAll();
    for (const b of restored.blocks) { L.en.blockNames[b.index] = b.name; L.ru.blockNames[b.index] = b.name; }
    W.push(...restored.cards); WFImports.register(restored.cards);
    WFImports.observeImages();
  } catch (e) { error = e; }
  try {
    await WFLoadScript('app.js');
    await WFLoadScript('anki-import.js');
    await WFLoadScript('import-ui.js');
    window.WFNavigation?.install(window,document);
    await WFLoadScript('library-sync.js');
    await WFLoadScript('cloud-sync.js');
    window.WFAppReady=true;window.dispatchEvent(new Event('wf:app-ready'));
    if (error) document.dispatchEvent(new CustomEvent('wf:import-storage-error'));
  } catch (e) {
    const message = document.createElement('p'); message.textContent = 'WordFlow could not finish loading. Please reload. ' + e.message; document.body.append(message);
  }
})();
