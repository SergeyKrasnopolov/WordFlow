/* Restore imported words before study queues are constructed. */
window.WFLoadScript = function(path) {
  const promises = window.WFLoadScript.promises ||= new Map();
  if (!promises.has(path)) promises.set(path, new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let failure=null;
    const capture=event=>{const filename=String(event.filename||'');if(filename.endsWith('/'+path)||filename.endsWith('/'+path+'?'+new URL(script.src||document.baseURI,document.baseURI).searchParams.toString())||window.WF_BUNDLED_SCRIPTS?.[path])failure=event.error||new Error(event.message||'Script initialization failed')};
    const finish=()=>{window.removeEventListener('error',capture);if(failure)reject(failure);else resolve()};
    window.addEventListener('error',capture);
    if (window.WF_BUNDLED_SCRIPTS?.[path]) {
      script.textContent = window.WF_BUNDLED_SCRIPTS[path]; document.body.append(script); finish();
    } else {
      script.src = path; script.onload = finish; script.onerror = () => { window.removeEventListener('error',capture); promises.delete(path); script.remove(); reject(new Error('Could not load ' + path)); };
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
    await window.WFBackup?.recoverPending?.();
  } catch (e) {
    const notice=document.createElement('aside');notice.className='wf-update-banner';notice.setAttribute('role','alert');
    const ru=document.documentElement.lang==='ru';notice.textContent=ru?'Восстановление данных не завершено. Освободите место и перезагрузите страницу без очистки данных.':'Data recovery incomplete. Free storage and reload without clearing site data.';const retry=document.createElement('button');retry.type='button';retry.className='pill';retry.textContent=ru?'Повторить':'Retry';retry.onclick=()=>location.reload();notice.append(retry);document.getElementById('app')?.prepend(notice);console.error('WordFlow restore recovery:',e);return;
  }
  try {
    const restored = await WFImports.readAll();
    for (const b of restored.blocks) { L.en.blockNames[b.index] = b.name; L.ru.blockNames[b.index] = b.name; }
    W.push(...restored.cards); WFImports.register(restored.cards);
    WFImports.observeImages();
  } catch (e) { error = e; }
  try {
    await WFLoadScript('app.js');
    if(typeof window.WordFlowCanExit!=='function'||typeof document.getElementById('settingsBtn')?.onclick!=='function')throw new Error('Settings failed to initialize');
    await WFLoadScript('anki-import.js');
    await WFLoadScript('import-ui.js');
    window.WFNavigation?.install(window,document);
    await WFLoadScript('library-sync.js');
    await WFLoadScript('cloud-sync.js');
    window.WFAppReady=true;window.dispatchEvent(new Event('wf:app-ready'));
    if (error) document.dispatchEvent(new CustomEvent('wf:import-storage-error'));
  } catch (e) {
    console.error('WordFlow startup:',e);
    const notice=document.createElement('aside');notice.className='wf-update-banner';notice.setAttribute('role','alert');
    const message=document.createElement('p'),reload=document.createElement('button');const ru=document.documentElement.lang==='ru';message.textContent=(ru?'Не удалось запустить WordSkill. Перезагрузите страницу без очистки данных.':'WordSkill failed to start. Reload without clearing site data.')+' '+String(e.message||e).slice(0,160);reload.type='button';reload.className='pill';reload.textContent=ru?'Перезагрузить':'Reload';reload.onclick=()=>location.reload();notice.append(message,reload);document.getElementById('app')?.prepend(notice);
  }
})();
