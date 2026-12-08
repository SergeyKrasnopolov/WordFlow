/* Web/PWA updates. Only activate automatically at a safe Home screen. */
(function(root){
  function canAutoUpdate({enabled,ready,home,busy,visible,online,waiting,reloading}){
    return !!(enabled&&ready&&home&&!busy&&visible&&online&&waiting&&!reloading);
  }
  if(typeof module!=='undefined')module.exports={canAutoUpdate};
  if(typeof document==='undefined')return;
  const section=document.getElementById('wfUpdateSection'),box=document.getElementById('wfUpdateControls'),badge=document.querySelector('.wf-sync-update');
  if(!section||!box)return;
  const tr=(en,ru)=>document.documentElement.lang==='ru'?ru:en;
  const native=root.Capacitor?.isNativePlatform?.()===true;
  if(native||location.protocol!=='https:'||location.hostname==='localhost'||!('serviceWorker' in navigator)){
    const render=()=>{section.querySelector('[data-update-heading]').textContent=tr('App updates','Обновления приложения');box.querySelector('[data-update-native]').textContent=native?tr('APK updates require installing a new APK.','Для обновления APK установите новую версию.'):tr('Web updates are unavailable in this browser.','Веб-обновления недоступны в этом браузере.')};
    root.WFPWA={render};render();return;
  }
  const AUTO_KEY='wordflow.pwa.autoUpdate.v1';
  let auto=true;try{auto=localStorage.getItem(AUTO_KEY)!=='0'}catch(_){}
  box.className='wf-pwa-actions';box.replaceChildren();
  const status=document.createElement('span');status.setAttribute('role','status');
  const install=document.createElement('button');install.type='button';install.className='pill';install.hidden=true;
  const update=document.createElement('button');update.type='button';update.className='pill';update.hidden=true;
  const refresh=document.createElement('button');refresh.type='button';refresh.className='pill wf-update-check';
  const setting=document.createElement('label');setting.className='wf-auto-update';
  const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=auto;
  const autoLabel=document.createElement('span');setting.append(toggle,autoLabel);
  const buttons=document.createElement('div');buttons.className='wf-cloud-buttons';buttons.append(install,update,refresh);
  box.append(setting,status,buttons);
  let promptEvent=null,reg=null,reloading=false,requested=false,message='',checking=false,externalChange=false;
  function safeHome(){return !!(root.WFAppReady&&root.WordFlowCanExit?.()===true&&!root.WFCloud?.isBusy?.()&&!root.WFKokoro?.isBusy?.()&&!document.hidden)}
  function draw(){
    section.querySelector('[data-update-heading]').textContent=tr('App updates','Обновления приложения');
    autoLabel.textContent=tr('Auto-update on Home','Автообновление на главной');
    refresh.textContent=tr('Check for updates','Проверить обновления');
    install.textContent=tr('Install WordFlow','Установить WordFlow');
    update.textContent=tr('Update now','Обновить');
    const waiting=!!reg?.waiting;
    update.hidden=!waiting&&!externalChange;update.disabled=reloading||requested||!safeHome();refresh.disabled=checking||reloading||!reg;
    badge.hidden=!waiting&&!externalChange;badge.textContent=tr('↑ Update','↑ Обновление');
    status.textContent=message==='ready'?tr(auto?'Update ready · applies on Home':'Update ready · tap Update now',auto?'Обновление готово · применится на главной':'Обновление готово · нажмите «Обновить»'):message==='ios'?tr('Install via Share → Add to Home Screen','Установка: Поделиться → На экран «Домой»'):message==='checking'?tr('Checking for updates…','Проверяем обновления…'):message==='current'?tr('App is up to date','Приложение актуально'):message==='offline'?tr('Offline mode is ready','Офлайн-режим готов'):message==='error'?tr('Update check unavailable','Не удалось проверить обновление'):message==='applying'?tr('Applying update…','Применяем обновление…'):'';
  }
  function reload(){if(reloading)return;reloading=true;location.reload()}
  function activate(){
    if(!safeHome()||reloading||requested)return;
    if(externalChange){reload();return}
    if(!reg?.waiting)return;
    requested=true;message='applying';draw();reg.waiting.postMessage({type:'WF_ACTIVATE'});
  }
  function maybeApply(){
    if(externalChange&&auto&&safeHome()){reload();return}
    if(canAutoUpdate({enabled:auto,ready:root.WFAppReady,home:safeHome(),busy:root.WFCloud?.isBusy?.(),visible:!document.hidden,online:navigator.onLine,waiting:!!reg?.waiting,reloading:reloading||requested}))activate();
  }
  function showUpdate(){if(!reg?.waiting)return false;message='ready';draw();maybeApply();return true}
  async function checkUpdates(manual=false){
    if(!reg||!navigator.onLine||checking||reloading||requested)return;
    if(showUpdate())return;
    checking=true;if(manual)message='checking';draw();
    try{await reg.update();if(!showUpdate()&&manual&&!reg.installing)message='current'}catch(_){if(manual)message='error'}
    finally{checking=false;draw()}
  }
  toggle.onchange=()=>{auto=toggle.checked;try{localStorage.setItem(AUTO_KEY,auto?'1':'0')}catch(_){}draw();if(auto){maybeApply();checkUpdates()}};
  refresh.onclick=()=>checkUpdates(true);update.onclick=activate;
  root.WFPWA={render:draw};
  root.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;install.hidden=false;draw()});
  root.addEventListener('appinstalled',()=>{promptEvent=null;install.hidden=true;draw()});
  const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  if(!standalone&&/iPad|iPhone|iPod/.test(navigator.userAgent))message='ios';
  install.onclick=async()=>{if(!promptEvent)return;const e=promptEvent;promptEvent=null;install.hidden=true;draw();try{await e.prompt();await e.userChoice;if(navigator.storage?.persist)await navigator.storage.persist()}catch(_){}};
  let hadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(requested){reload();return}
    if(hadController){externalChange=true;message='ready';draw();maybeApply()}
    else{hadController=true;message='offline';draw()}
  });
  const reconsider=()=>{draw();maybeApply()};
  root.addEventListener('wf:app-ready',reconsider);root.addEventListener('wf:sync-idle',reconsider);
  root.addEventListener('wf:home',()=>{reconsider();checkUpdates()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){reconsider();checkUpdates()}});
  root.addEventListener('online',()=>checkUpdates());root.addEventListener('pageshow',()=>checkUpdates());
  // Also catch closing a settings/import overlay while staying on Home.
  setInterval(()=>{if(!document.hidden&&(reg?.waiting||externalChange))reconsider()},2000);
  setInterval(()=>{if(auto&&!document.hidden)checkUpdates()},60000);
  draw();
  (async()=>{try{
    reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
    reg.addEventListener('updatefound',()=>{const worker=reg.installing;if(worker)worker.addEventListener('statechange',()=>{if(worker.state==='installed'){if(navigator.serviceWorker.controller){showUpdate();setTimeout(showUpdate,250)}else if(!message){message='offline';draw()}}})});
    if(!showUpdate()&&navigator.serviceWorker.controller&&!message)message='offline';
    draw();checkUpdates();
  }catch(error){console.warn('WordFlow PWA:',error);message='error';draw()}})();
})(typeof globalThis!=='undefined'?globalThis:this);
