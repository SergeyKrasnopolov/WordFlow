/* Web/PWA updates. Only activate automatically at a safe Home screen. */
(function(root){
  function canAutoUpdate({enabled,ready,home,busy,visible,online,waiting,reloading}){
    return !!(enabled&&ready&&home&&!busy&&visible&&online&&waiting&&!reloading);
  }
  // A skip belongs to this offered worker, not to all future releases.
  function createUpdateOffer(){
    let current=null,skipped=null,accepted=null;
    return {
      observe(worker){if(current!==worker){current=worker;skipped=null;accepted=null}},
      skip(){skipped=current;accepted=null},
      accept(){if(current){skipped=null;accepted=current}},
      clear(){skipped=null;accepted=null},
      get visible(){return !!current&&skipped!==current},
      get accepted(){return !!current&&accepted===current}
    };
  }
  const AUTO_NOTICE_MS=4000;
  function autoNoticeReady({auto,visible,elapsed}){return !!(auto&&visible&&elapsed>=AUTO_NOTICE_MS)}
  if(typeof module!=='undefined')module.exports={canAutoUpdate,createUpdateOffer,autoNoticeReady};
  if(typeof document==='undefined')return;
  const section=document.getElementById('wfUpdateSection'),box=document.getElementById('wfUpdateControls'),badge=document.querySelector('.wf-sync-update');
  if(!section||!box)return;
  const tr=(en,ru)=>document.documentElement.lang==='ru'?ru:en;
  const release=document.querySelector('meta[name="wordflow-release"]')?.content;
  function renderRelease(){
    const info=root.WFReleaseInfo,version=document.getElementById('wfVersionLabel'),notes=document.getElementById('wfReleaseNotes'),entries=document.getElementById('wfReleaseEntries'),summary=document.getElementById('wfReleaseSummary'),build=document.getElementById('wfTechnicalBuild');
    if(!version||!notes||!entries||!summary||!build)return;
    version.textContent=info?.label||'';version.hidden=!info?.label;
    notes.hidden=!info?.releases?.length;summary.textContent=tr('What’s new','Что нового');
    const lang=document.documentElement.lang==='ru'?'ru':'en';
    if(entries.dataset.lang!==lang){entries.dataset.lang=lang;entries.replaceChildren();for(const item of info?.releases||[]){const title=document.createElement('div');title.className='wf-release-title';title.textContent=info.displayVersion(item.version)+' · '+item.date;const list=document.createElement('ul');for(const change of item.changes){const li=document.createElement('li');li.textContent=change[lang];list.append(li)}entries.append(title,list)}}
    build.hidden=!release;build.textContent=release?tr('Build','Сборка')+' '+release.slice(0,8):'';
  }
  const options=section.querySelector('.wf-update-options'),details=document.getElementById('wfUpdateDetails');
  options.onclick=()=>{details.hidden=!details.hidden;options.setAttribute('aria-expanded',String(!details.hidden))};
  const native=root.Capacitor?.isNativePlatform?.()===true;
  if(native||location.protocol!=='https:'||location.hostname==='localhost'||!('serviceWorker' in navigator)){
    const render=()=>{renderRelease();section.querySelector('[data-update-heading]').textContent=tr('App updates','Обновление');box.querySelector('[data-update-native]').textContent=native?tr('APK updates require installing a new APK.','Для обновления APK установите новую версию.'):tr('Web updates are unavailable in this browser.','Веб-обновления недоступны в этом браузере.')};
    root.WFPWA={render};render();return;
  }
  const AUTO_KEY='wordflow.pwa.autoUpdate.v1';
  let auto=true;try{auto=localStorage.getItem(AUTO_KEY)!=='0'}catch(_){}
  box.className='wf-pwa-actions';box.replaceChildren();
  const status=document.createElement('span');status.setAttribute('role','status');
  const install=document.createElement('button');install.type='button';install.className='pill';install.hidden=true;
  const update=document.createElement('button');update.type='button';update.className='pill';update.hidden=true;
  update.classList.add('wf-update-check');update.hidden=false;
  const setting=document.createElement('label');setting.className='wf-auto-update';
  const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=auto;
  const autoLabel=document.createElement('span');setting.append(toggle,autoLabel);
  box.append(setting);section.after(install);
  document.getElementById('wfUpdateAction').append(update);
  section.querySelector('.wf-update-state').append(status);
  const offer=createUpdateOffer();
  const banner=document.createElement('aside');banner.id='wfUpdateBanner';banner.className='wf-update-banner';banner.hidden=true;banner.setAttribute('aria-label',tr('App update','Обновление приложения'));
  const bannerTitle=document.createElement('strong');bannerTitle.setAttribute('role','status');
  const bannerDetail=document.createElement('p');bannerDetail.className='mu';
  const bannerActions=document.createElement('div');bannerActions.className='wf-update-banner-actions';
  const bannerUpdate=document.createElement('button');bannerUpdate.type='button';bannerUpdate.className='pill wf-update-banner-primary';
  const bannerSkip=document.createElement('button');bannerSkip.type='button';bannerSkip.className='pill';
  bannerActions.append(bannerUpdate,bannerSkip);banner.append(bannerTitle,bannerDetail,bannerActions);const homeScreen=document.getElementById('home');
  homeScreen.querySelector('.top').after(banner);
  let manualActivation=false;
  let promptEvent=null,reg=null,reloading=false,requested=false,message='',checking=false,externalChange=false,activationTimer=null,activationWorker=null,remoteRelease=null;
  const offeredWorker=()=>reg?.waiting||(externalChange?navigator.serviceWorker.controller:null);
  let observedWorker=null,offeredSince=null,manualWorker=null,watching=null;
  const downloading=()=>!!reg?.installing||!!watching;
  const onHome=()=>!!(homeScreen.classList.contains('on')&&root.WFAppReady&&root.WordFlowCanExit?.()===true&&!document.hidden);
  const locked=()=>checking||downloading()||offer.accepted||requested||reloading;
  const phase=()=>requested||reloading?tr('Applying…','Установка…'):offer.accepted?tr('Queued','Ожидает'):downloading()?tr('Downloading…','Загрузка…'):checking?tr('Checking…','Проверка…'):'';

  function observeOffer(){const worker=offeredWorker();if(worker!==observedWorker){observedWorker=worker;offeredSince=null}offer.observe(worker)}
  function drawBanner(){
    observeOffer();
    const show=onHome()&&(offer.visible||requested)&&!reloading;
    if(!show||checking||downloading())offeredSince=null;
    else if(offeredSince===null)offeredSince=Date.now();
    if(banner.hidden===show)banner.hidden=!show;
    banner.setAttribute('aria-label',tr('App update','Обновление приложения'));
    const title=requested?tr('Applying update…','Устанавливаем обновление…'):offer.accepted?tr('Update scheduled','Обновление запланировано'):tr('New update available','Доступна новая версия');
    const detail=requested?'':offer.accepted?waitingReason():auto?tr('Auto-update on Home','Автообновление на главной'):'';
    if(bannerTitle.textContent!==title)bannerTitle.textContent=title;
    if(bannerDetail.textContent!==detail)bannerDetail.textContent=detail;
    bannerUpdate.textContent=phase()||tr('Update app','Обновить приложение');
    bannerSkip.textContent=tr('Later','Позже');
    bannerUpdate.disabled=bannerSkip.disabled=locked();
  }
  function safeHome(){return !!(onHome()&&!root.WFCloud?.isBusy?.()&&!root.WFKokoro?.isBusy?.()&&!root.WFLanguageEngine?.status?.()?.busy&&!document.hidden)}
  function waitingReason(){
    if(!root.WFAppReady||document.hidden)return tr('Waiting for app to resume','Ждём возвращения в приложение');
    if(root.WFCloud?.isBusy?.())return tr('Updating automatically after sync','Обновимся автоматически после синхронизации');
    return root.WordFlowUpdateBlocker?.()||'';
  }
  function canApply(manual){return manual?!waitingReason():safeHome()}
  function draw(){
    observeOffer();renderRelease();
    section.querySelector('[data-update-heading]').textContent=tr('App updates','Обновление');
    autoLabel.textContent=tr('Auto-update on Home','Автообновление на главной');
    update.title=tr('Check for updates and apply','Проверить и установить обновление');
    install.textContent=tr('Install WordSkill','Установить WordSkill');
    update.textContent=phase()||tr('↑ Update','↑ Обновить');
    const waiting=!!reg?.waiting;
    update.classList.toggle('ready',waiting||externalChange);
    update.disabled=locked()||(!reg&&!externalChange);
    toggle.disabled=locked();
    update.setAttribute('aria-busy',String(locked()));
    drawBanner();
    badge.hidden=!waiting&&!externalChange;badge.textContent=tr('↑ Update','↑ Обновление');
    const brief=message==='offline'||!message;
    document.getElementById('wfVersionLabel').hidden=!root.WFReleaseInfo?.label;
    status.textContent=brief?'':message==='ready'?tr('Update available','Доступно обновление'):message==='ios'?tr('Install via Share → Add to Home Screen','Установка: Поделиться → На экран «Домой»'):message==='checking'?tr('Checking for updates…','Проверяем обновления…'):message==='current'?tr('✓ Latest version','✓ Последняя версия'):message==='error'?tr('Update check unavailable','Не удалось проверить обновление'):message==='applying'?tr('Applying update…','Применяем обновление…'):message==='saveFailed'?tr('Could not save lesson · retry','Не удалось сохранить урок · повторите'):message==='deferred'?waitingReason():message==='installing'?tr('Downloading update…','Загрузка обновления…'):message==='retry'?tr('Update not applied · retry or Ctrl+Shift+R on desktop','Обновление не применилось · повторите или Ctrl+Shift+R на ПК'):message==='outdated'?tr('New build published · retry or Ctrl+Shift+R on desktop','Есть новая сборка · повторите или Ctrl+Shift+R на ПК'):'';
  }
  let updateMeter=null;
  function endMeter(ok){updateMeter?.end(ok);updateMeter=null}
  navigator.serviceWorker?.addEventListener('message',e=>{
    if(e.data?.type!=='WF_UPDATE_PROGRESS'||!reg?.installing||e.source!==reg.installing)return;
    updateMeter??=root.WFTaskMeter?.(tr('App update','Обновление приложения'),status,true);
    updateMeter?.update(e.data.done,e.data.total,tr('Files','Файлы'));
  });
  function reload(){
    if(reloading)return;
    clearTimeout(activationTimer);
    if(!canApply(manualActivation)){
      // Activation may have completed after the learner left Home.
      externalChange=true;requested=false;observeOffer();if(manualActivation)offer.accept();message=manualActivation?'deferred':'ready';draw();return;
    }
    if(manualActivation&&root.WordFlowSaveForUpdate?.()===false){
      externalChange=true;requested=false;observeOffer();offer.skip();message='saveFailed';draw();return;
    }
    reloading=true;draw();location.reload();
  }
  function activate(manual=false){
    if(!canApply(manual)||reloading||requested||checking||downloading())return;
    manualActivation=manual;
    if(externalChange){reload();return}
    if(!reg?.waiting)return;
    requested=true;message='applying';activationWorker=reg.waiting;draw();
    clearTimeout(activationTimer);activationTimer=setTimeout(()=>{if(!requested||reloading)return;if(navigator.serviceWorker.controller===activationWorker){reload();return}requested=false;activationWorker=null;offer.skip();message='retry';draw()},20000);
    try{activationWorker.postMessage({type:'WF_ACTIVATE'})}catch(_){clearTimeout(activationTimer);requested=false;activationWorker=null;offer.skip();message='retry';draw()}
  }
  function maybeApply(){
    observeOffer();
    if(checking||downloading()||requested||reloading)return;
    if(offer.accepted){activate(true);return}
    const automatic=autoNoticeReady({auto,visible:offer.visible&&onHome()&&offeredSince!==null,elapsed:Date.now()-offeredSince});
    if(externalChange&&automatic&&safeHome()){activate();return}
    if(canAutoUpdate({enabled:automatic,ready:root.WFAppReady,home:safeHome(),busy:root.WFCloud?.isBusy?.(),visible:!document.hidden,online:navigator.onLine,waiting:!!reg?.waiting,reloading:reloading||requested}))activate();
  }

  function showUpdate(){
    if(!reg?.waiting)return false;
    if(requested||offer.accepted||reloading)return true;
    message='ready';
    if(manualWorker&&manualWorker===reg.waiting){manualWorker=null;acceptUpdate(true);return true}
    draw();maybeApply();return true
  }
  function watch(worker){
    if(!worker||watching===worker)return;
    watching=worker;message='installing';draw();
    const changed=()=>{
      if(watching!==worker)return;
      if(worker.state==='installing')return;
      watching=null;worker.removeEventListener('statechange',changed);
      const failed=worker.state==='redundant';
      endMeter(!failed);
      if(failed){if(manualWorker===worker)manualWorker=null;message='retry';draw();return}
      if(!navigator.serviceWorker.controller){message='offline';draw();return}
      if(!showUpdate()){
        // Some browsers expose registration.waiting one task later.
        watching=worker;
        setTimeout(()=>{
          if(watching!==worker)return;
          watching=null;
          if(!showUpdate()){manualWorker=null;message='';draw()}
        },250);
      }
    };
    worker.addEventListener('statechange',changed);changed();
  }
  async function checkUpdates(manual=false){
    if(!reg||!navigator.onLine||locked())return;
    if(reg.waiting){showUpdate();return}
    checking=true;if(manual){message='checking';updateMeter??=root.WFTaskMeter?.(tr('App update','Обновление приложения'),status,true);updateMeter?.update(0,2)}draw();
    try{
      if(manual){try{const response=await fetch('./release.json?check='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(8000)});if(response.ok){const info=await response.json();if(typeof info.release==='string')remoteRelease=info.release}}catch(_){}}
      if(manual)updateMeter?.update(1,2);await reg.update();
      if(reg.installing)watch(reg.installing);
      if(!showUpdate()&&!externalChange&&!requested){if(reg.installing)message='installing';else if(remoteRelease&&release&&remoteRelease!==release){message='outdated';const active=navigator.serviceWorker.controller;if(active){try{active.postMessage({type:'WF_RELEASE'})}catch(_){}}}else if(navigator.serviceWorker.controller)message='current'}
    }catch(_){if(manual)message='error'}
    finally{if(!downloading())endMeter(message!=='error');checking=false;draw();maybeApply()}
  }
  toggle.onchange=()=>{auto=toggle.checked;offer.clear();try{localStorage.setItem(AUTO_KEY,auto?'1':'0')}catch(_){}draw();if(auto){maybeApply();checkUpdates()}};
  function acceptUpdate(fromInstall=false){observeOffer();if(!offeredWorker()||requested||reloading||offer.accepted||(!fromInstall&&locked()))return;offer.accept();const menu=document.getElementById('wfCloud');if(menu)menu.open=false;message=waitingReason()?'deferred':'ready';draw();maybeApply()}
  update.onclick=async()=>{
    if(locked())return;
    if(offeredWorker()){acceptUpdate();return}
    if(!navigator.onLine){message='error';draw();return}
    await checkUpdates(true);
    if(requested||reloading)return;
    if(offeredWorker())acceptUpdate();
    else if(downloading())manualWorker=reg.installing||watching;
  };
  bannerUpdate.onclick=()=>acceptUpdate();
  bannerSkip.onclick=()=>{if(!locked()){offer.skip();draw()}};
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
  navigator.serviceWorker.addEventListener('message',event=>{if(event.source===navigator.serviceWorker.controller&&event.data?.type==='WF_RELEASE'&&release&&event.data.release&&event.data.release!==release){externalChange=true;message='ready';draw();maybeApply()}});
  const reconsider=()=>{if(requested&&activationWorker===navigator.serviceWorker.controller){reload();return}draw();maybeApply()};
  root.addEventListener('wf:app-ready',reconsider);root.addEventListener('wf:sync-idle',reconsider);root.addEventListener('wf:profile-closed',reconsider);
  root.addEventListener('wf:home',()=>{reconsider();checkUpdates()});
  document.addEventListener('visibilitychange',()=>{reconsider();if(!document.hidden)checkUpdates()});
  new MutationObserver(reconsider).observe(homeScreen,{attributes:true,attributeFilter:['class']});
  document.getElementById('wfCloud')?.addEventListener('toggle',reconsider);
  root.addEventListener('online',()=>checkUpdates());root.addEventListener('pageshow',()=>checkUpdates());
  // Also catch closing a settings/import overlay while staying on Home.
  setInterval(()=>{if(!document.hidden&&(reg?.waiting||externalChange||requested))reconsider()},2000);
  setInterval(()=>{if(!document.hidden)checkUpdates()},60000);
  draw();
  (async()=>{try{
    reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
    reg.addEventListener('updatefound',()=>watch(reg.installing));
    watch(reg.installing);
    if(!showUpdate()&&navigator.serviceWorker.controller&&!message)message='offline';
    draw();checkUpdates();
  }catch(error){console.warn('WordFlow PWA:',error);message='error';draw()}})();
})(typeof globalThis!=='undefined'?globalThis:this);
