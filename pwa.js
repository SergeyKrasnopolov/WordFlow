/* Web-only install and update controls. Native Android keeps its existing lifecycle. */
(() => {
  if (location.protocol !== 'https:' || location.hostname === 'localhost' || window.Capacitor?.isNativePlatform?.() || !('serviceWorker' in navigator)) return;
  const home = document.getElementById('home');
  if (!home) return;
  const box = document.createElement('div'); box.className = 'wf-pwa-actions'; box.hidden = true;
  const status = document.createElement('span'); status.setAttribute('role','status');
  const install = document.createElement('button'); install.type='button'; install.className='pill'; install.hidden=true;
  const update = document.createElement('button'); update.type='button'; update.className='pill'; update.hidden=true;
  const refresh=document.createElement('button');refresh.type='button';refresh.className='pill wf-update-check';
  box.append(status,install,update,refresh); home.insertBefore(box,home.querySelector('.hero'));
  const ru=()=>document.documentElement.lang==='ru' || (document.querySelector('.langToggle')?.textContent||'').trim()==='EN';
  const tr=(en,rus)=>ru()?rus:en;
  let promptEvent=null, reg=null, reloading=false, requested=false, message='';
  function draw(){
    refresh.textContent=tr('Check for updates','Проверить обновления');
    install.textContent=tr('Install WordFlow','Установить WordFlow');
    update.textContent=tr('Update now','Обновить');
    status.textContent=message==='ready'?tr('New version available. Finish your current work before updating.','Доступна новая версия. Завершите текущую работу перед обновлением.'):message==='ios'?tr('Install via Share → Add to Home Screen','Установка: Поделиться → На экран «Домой»'):message==='checking'?tr('Checking for updates…','Проверяем обновления…'):message==='current'?tr('No waiting update found','Новых обновлений не найдено'):message==='offline'?tr('Offline mode is ready','Офлайн-режим готов'):message==='error'?tr('Offline setup failed; online mode still works','Офлайн-режим недоступен; онлайн-версия работает'):'';
    box.hidden=false;
  }
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;install.hidden=false;draw()});
  window.addEventListener('appinstalled',()=>{promptEvent=null;install.hidden=true;draw()});
  const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  if (!standalone && /iPad|iPhone|iPod/.test(navigator.userAgent)){message='ios';draw()}
  document.addEventListener('click',event=>{if(event.target.closest('.langToggle'))queueMicrotask(draw)});
  install.onclick=async()=>{if(!promptEvent)return;const e=promptEvent;promptEvent=null;install.hidden=true;draw();try{await e.prompt();await e.userChoice;if(navigator.storage?.persist)await navigator.storage.persist()}catch(_){}};
  function showUpdate(){if(!reg?.waiting)return false;message='ready';update.hidden=false;draw();return true}
  async function checkUpdates(manual=false){if(!reg||!navigator.onLine)return;if(showUpdate())return;if(manual){message='checking';draw()}try{await reg.update();if(!showUpdate()&&manual&&!reg.installing){message='current';draw()}}catch(_){if(manual){message='error';draw()}}}
  refresh.onclick=()=>checkUpdates(true);draw();
  update.onclick=()=>{if(reg?.waiting){requested=true;update.disabled=true;reg.waiting.postMessage({type:'WF_ACTIVATE'})}};
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(requested&&!reloading){reloading=true;location.reload()}else{update.hidden=true;message='';draw()}});
  (async()=>{try{
    reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
    showUpdate();
    reg.addEventListener('updatefound',()=>{const worker=reg.installing;if(worker)worker.addEventListener('statechange',()=>{if(worker.state==='installed'){if(navigator.serviceWorker.controller){showUpdate();setTimeout(showUpdate,250)}else if(!message){message='offline';draw()}}})});
    if(navigator.serviceWorker.controller&&!reg.waiting&&!message){message='offline';draw()}
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkUpdates()});
    window.addEventListener('online',()=>checkUpdates());window.addEventListener('pageshow',()=>checkUpdates());checkUpdates();
  }catch(error){console.warn('WordFlow PWA:',error);message='error';draw()}})();
})();
