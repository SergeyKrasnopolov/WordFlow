const assert=require('node:assert/strict');
const {canAutoUpdate,createUpdateOffer,autoNoticeReady}=require('../pwa.js');
const safe={enabled:true,ready:true,home:true,busy:false,visible:true,online:true,waiting:true,reloading:false};
assert.equal(canAutoUpdate(safe),true);
for(const key of ['enabled','ready','home','visible','online','waiting'])assert.equal(canAutoUpdate({...safe,[key]:false}),false,key);
for(const key of ['busy','reloading'])assert.equal(canAutoUpdate({...safe,[key]:true}),false,key);
console.log('PASS: auto-update only at safe Home');

const offer=createUpdateOffer(),first={},second={};
assert.equal(offer.visible,false);
offer.observe(first);assert.equal(offer.visible,true);
offer.skip();assert.equal(offer.visible,false);
offer.observe(first);assert.equal(offer.visible,false,'Same release stays dismissed in this visit');
offer.observe(second);assert.equal(offer.visible,true,'New release is offered after skip');
offer.accept();assert.equal(offer.accepted,true);
offer.skip();assert.equal(offer.accepted,false,'Skip cancels a queued manual update');
offer.clear();assert.equal(offer.visible,true);
offer.accept();offer.observe(null);assert.equal(offer.accepted,false);
const relaunched=createUpdateOffer();relaunched.observe(first);assert.equal(relaunched.visible,true);
console.log('PASS: update offer, session skip, newer release, deferred acceptance');

assert.equal(autoNoticeReady({auto:true,visible:true,elapsed:3999}),false);
assert.equal(autoNoticeReady({auto:true,visible:true,elapsed:4000}),true);
assert.equal(autoNoticeReady({auto:true,visible:false,elapsed:5000}),false);
assert.equal(autoNoticeReady({auto:false,visible:true,elapsed:5000}),false);
console.log('PASS: auto-update notice grace period and dismissed release');

const fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const source=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
async function fixture(ready){
 const dom=new JSDOM(source('index.html'),{url:'https://example.test/WordFlow/',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document,$=s=>d.querySelector(s),sw=new w.EventTarget(),reg=new w.EventTarget();
 let busy=false,activations=0,reloads=0;
 const worker=Object.assign(new w.EventTarget(),{state:ready?'installed':'installing',postMessage(msg){if(msg.type==='WF_ACTIVATE')activations++}});
 reg.waiting=ready?worker:null;reg.installing=null;reg.update=async()=>{};
 sw.controller={};sw.register=async()=>reg;
 Object.defineProperty(w.navigator,'serviceWorker',{value:sw});
 w.matchMedia=()=>({matches:false});w.WFAppReady=true;w.WFCloud={isBusy:()=>busy};
 w.WordFlowCanExit=()=>$('#home').classList.contains('on')&&!$('#wfCloud').open;
 w.localStorage.setItem('wordflow.pwa.autoUpdate.v1','0');
 w.fakeReload=()=>reloads++;
 w.fetch=async()=>({ok:false});
 w.eval(source('backup.js').slice(source('backup.js').indexOf('window.WFTaskMeter=')));
 w.eval(source('pwa.js').replace('location.reload()','fakeReload()'));
 await tick();
 const fire=(target,type)=>target.dispatchEvent(new w.Event(type));
 async function screen(id){d.querySelectorAll('.scr').forEach(el=>el.classList.toggle('on',el.id===id));if(id==='home')fire(w,'wf:home');await tick()}
 return {w,$,sw,reg,worker,fire,screen,setBusy:b=>busy=b,activations:()=>activations,reloads:()=>reloads,
  banner:$('#wfUpdateBanner'),action:$('.wf-update-banner-primary'),profile:$('.wf-update-check')};
}
(async()=>{
 const a=await fixture(true);
 try{
  assert(!a.banner.hidden);assert(a.$('#home').contains(a.banner));
  for(const id of ['learn','review','free']){await a.screen(id);assert(a.banner.hidden)}
  const group=a.$('#wfSyncSection'),heading=group.querySelector('summary');
  assert(!group.open && heading.querySelector('.wf-sync-state'));
  for(const selector of ['[data-cloud-sync]', '.wf-cloud-auth', '.wf-cloud-controls', '[data-cloud-status]', '[data-library-controls]'])
    assert(group.querySelector('.wf-sync-account '+selector),selector);
  for(const selector of ['#wfUpdateSection','#wfProfiles','.wf-profile-data'])
    assert(a.$(selector) && !group.contains(a.$(selector)));
  heading.click();assert(group.open);assert(a.$('#wfUpdateDetails').hidden);
  heading.click();assert(!group.open);
  const updates=a.$('.wf-update-options');
  updates.click();assert(!a.$('#wfUpdateDetails').hidden && !group.open);
  assert.equal(updates.getAttribute('aria-expanded'),'true');
  updates.click();assert(a.$('#wfUpdateDetails').hidden);
  assert.equal(updates.getAttribute('aria-expanded'),'false');
  const left=a.w.WFTaskMeter.timeLeft;
  assert.equal(left(134.7,true),'Осталось ≈ 2 мин 15 с');
  assert.equal(left(3660,false),'≈ 1 h 1 min left');
  assert.equal(left(0.1,true),'Осталось ≈ 1 с');
  for(const n of [0,null,NaN,Infinity,-1])assert.equal(left(n,true),'');
  const sync=a.w.WFTaskMeter('Sync',a.$('[data-cloud-status]'),true);
  sync.update(0,2);await new Promise(r=>setTimeout(r,950));
  sync.update(1,2);assert.match(a.$('#wfCloud .wf-task-meter').textContent,/left/);
  assert(!a.$('#wfTaskTray'));assert(a.$('#wfCloud .wf-task-meter'));sync.end();
  await a.screen('home');a.setBusy(true);a.action.click();
  assert(a.profile.disabled&&a.action.disabled);a.profile.click();assert.equal(a.activations(),0);
  assert.match(a.banner.textContent,/after sync/);
  let saves=0;a.w.WordFlowSaveForUpdate=()=>{saves++;return true};
  await a.screen('learn');
  a.setBusy(false);a.fire(a.w,'wf:sync-idle');assert.equal(a.activations(),1);
  a.profile.click();a.action.click();assert.equal(a.activations(),1);
  await a.screen('learn');a.reg.waiting=null;a.sw.controller=a.worker;a.fire(a.sw,'controllerchange');
  assert.equal(a.reloads(),1);assert.equal(saves,1);assert(a.profile.disabled);
  await a.screen('home');assert.equal(a.reloads(),1);
 }finally{a.w.close()}
 const b=await fixture(false);
 try{
  b.reg.update=async()=>{b.reg.installing=b.worker;b.fire(b.reg,'updatefound')};
  b.$('#wfCloud').open=true;b.profile.click();await tick();
  assert(b.profile.disabled);assert.match(b.profile.textContent,/Downloading/);
  b.reg.installing=null;b.reg.waiting=b.worker;b.worker.state='installed';b.fire(b.worker,'statechange');
  assert.equal(b.activations(),1);assert(b.profile.disabled);
 }finally{b.w.close()}
 const failed=await fixture(true);
 try{
  failed.w.WordFlowSaveForUpdate=()=>false;
  failed.action.click();failed.reg.waiting=null;failed.sw.controller=failed.worker;failed.fire(failed.sw,'controllerchange');
  assert.equal(failed.reloads(),0);assert(!failed.profile.disabled);
  failed.w.WordFlowSaveForUpdate=()=>true;failed.profile.click();assert.equal(failed.reloads(),1);
 }finally{failed.w.close()}
 const c=await fixture(false);
 try{
  c.reg.installing=c.worker;c.fire(c.reg,'updatefound');assert(c.profile.disabled);
  c.worker.state='redundant';c.reg.installing=null;c.fire(c.worker,'statechange');
  assert(!c.profile.disabled,'failed download releases the button');
 }finally{c.w.close()}
 console.log('PASS: silent background sync, Home-only notice, one activation, manual lesson save, reload and retry');
})().catch(err=>{console.error(err);process.exitCode=1});
