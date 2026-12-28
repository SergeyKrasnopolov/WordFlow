const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const {JSDOM}=require('jsdom');const {indexedDB}=require('fake-indexeddb');
const root=path.join(__dirname,'..');const study=require('../study.js');
assert(study.containsWord('He persuaded her.',{en:'to persuade',stem:'persuade'}));
assert(!study.containsWord('She is unreliable.',{en:'reliable',stem:'reliable'}));
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 Object.entries(seed).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=indexedDB;w.confirm=()=>true;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','practice-stories.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','grammar.js','app.js'])require('node:vm').runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q);return {dom,w,$,click:q=>$(q).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
(async()=>{
 // Show and exhausted attempts both allow practising the same card again, without a rating.
 {
  const x=app({wf_progress:JSON.stringify({attempt:'learning'}),wf_audio_settings:JSON.stringify({autoplayLevel:'off'})});
  const ev=code=>require('node:vm').runInContext(code,x.dom.getInternalVMContext());
  x.click('[data-go="review"]');const root=x.$('#review .wc'),input=root.querySelector('.kbinput'),retry=root.querySelector('.try-again');
  const progress=ev('JSON.stringify(PROG)');x.click('#review .showbtn');
  assert(!retry.closest('.recall-result').hidden);assert(root.querySelector('.recall-success').hidden);
  retry.click();assert(!root.classList.contains('open'));assert(!input.disabled);
  for(let i=0;i<3;i++){input.value='wrong';x.click('#review .kbcheck')}
  assert(!retry.closest('.recall-result').hidden);retry.click();await new Promise(r=>setTimeout(r,550));
  assert(!root.classList.contains('open'));assert(!input.disabled);assert.equal(input.value,'');assert.equal(ev('JSON.stringify(PROG)'),progress);x.dom.window.close();
 }
 // Enter checks the answer once, plays the selected audio, and never rates the card.
 // Ctrl+Z uses the previous-card action without stealing normal text undo.
 for(const mode of ['learn','review']){
  const x=app({wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'}),wf_audio_settings:JSON.stringify({autoplayLevel:'def',reviewRevealLevel:'def',playAllPauseMs:0,wordGapMs:0})});
  const ev=code=>require('node:vm').runInContext(code,x.dom.getInternalVMContext());
  const key=(name,mods={})=>{const e=new x.w.KeyboardEvent('keydown',{key:name,code:name==='z'?'KeyZ':name,bubbles:true,cancelable:true,...mods});x.w.document.activeElement.dispatchEvent(e);return e.defaultPrevented};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));const heard=[];let endClip;
  x.w.captureClip=(text,opt)=>{heard.push(text);endClip=opt.onend};
  ev('WFSpeech.play=captureClip;OWN_EXAMPLE_VIS="expanded";OWN_EXAMPLE_MODES.learn=true;OWN_EXAMPLE_MODES.review=true');
  x.click('[data-go="'+mode+'"]');await wait(25);
  const scr='#'+mode,id=ev('NAV.'+mode+'.cur().id'),word=ev('NAV.'+mode+'.cur().stem'),def=ev('NAV.'+mode+'.cur().def'),progress=ev('JSON.stringify(PROG)');
  const selector=scr+(mode==='learn'?' .learn-input':' .kbinput'),input=x.$(selector);
  input.value='wrong';input.dispatchEvent(new x.w.Event('input',{bubbles:true}));input.focus();assert(key('Enter'));assert.equal(ev('NAV.'+mode+'.cur().id'),id);assert(!input.disabled);
  input.value=word;input.dispatchEvent(new x.w.Event('input',{bubbles:true}));heard.length=0;assert(key('Enter'));assert(input.disabled);assert.equal(ev('NAV.'+mode+'.cur().id'),id);assert.equal(ev('JSON.stringify(PROG)'),progress);
  await wait(400);assert.deepEqual(heard,[word]);endClip?.();await wait(60);assert.deepEqual(heard,[word,def]);
  const own=x.$(scr+' .own-example textarea');own.focus();assert(!key('z',{ctrlKey:true}),'My sentence keeps native undo');own.blur();
  key('Enter');key('Enter',{repeat:true});await wait(430);assert.equal(ev('NAV.'+mode+'.cur().id'),id);assert.equal(ev('JSON.stringify(PROG)'),progress);
  x.click(scr+(mode==='learn'?' .nx.g':' [data-grade="good"]'));await wait(450);assert.notEqual(ev('NAV.'+mode+'.cur().id'),id);
  const graded=ev('JSON.stringify(PROG)');x.$(selector).focus();assert(key('z',{ctrlKey:true}));assert.equal(ev('NAV.'+mode+'.cur().id'),id);assert.equal(ev('JSON.stringify(PROG)'),graded);
  x.dom.window.close();
 }
 // Inflection-aware hiding does not modify the source example.
 const family=(en,stem)=>({en,stem});
 for(const [base,form] of [['frustrate','frustrating'],['go','went'],['write','written'],['study','studies'],['stop','stopped'],['child','children'],['take off','took off']])assert(study.containsWord(form,family('to '+base,base)),base+' / '+form);
 for(const [base,other] of [['cat','catch'],['reliable','unreliable'],['go','goed'],['found','find']])assert(!study.containsWord(other,family(base,base)));
 {
  const x=app({wf_progress:JSON.stringify({attempt:'learning',maintain:study.learnStep(null,'again')}),wf_audio_settings:JSON.stringify({autoplayLevel:'off',reviewRevealLevel:'off'})});
  const ev=code=>require('node:vm').runInContext(code,x.dom.getInternalVMContext());
  assert.equal(ev("findSentenceWord('attempted',W[0]).id"),'attempt');
  assert.match(ev("exampleHTML(['This is frustrating.','','',''],0,{en:'to frustrate',stem:'frustrate'})"),/study-target.*frustrat/);
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  for(const mode of ['review','learn']){
   x.click('[data-go="'+mode+'"]');const id=ev('NAV.'+mode+'.cur().id'),progress=ev('JSON.stringify(PROG)');
   const pencil=()=>x.$('#'+mode+' .card-edit'),checkEditor=()=>{
    assert.equal(pencil().dataset.editCard,mode);pencil().click();
    assert(x.$('#'+mode+' .wc > #sheet.card-popover'),'menu belongs to active screen');
    x.click('#menuEditCard');assert(x.$('#ovl.on #cardEditorForm'),'editor opens');
    assert.equal(ev('CARD_EDITOR.scr'),mode);assert.equal(ev('CARD_EDITOR.word.id'),id);
   };
   if(mode==='learn')assert(ev('NAV.learn.capture().recall'),'this is a repeated new Learn card');
   checkEditor();x.$('#eRu').value='Проверочный перевод '+mode;await ev('saveCardEditor()');
   assert.equal(ev('NAV.'+mode+'.cur().ru'),'Проверочный перевод '+mode);
   assert.equal(ev('JSON.stringify(PROG)'),progress);assert.equal(ev('NAV.'+mode+'.cur().id'),id);
   assert(!x.$('#'+mode+' .wc.open'),'editing does not reveal the answer');
   const answer=x.$('#'+mode+' .kbinput');answer.value=ev('NAV.'+mode+'.cur().stem');x.click('#'+mode+' .kbcheck');await wait(400);
   assert(x.$('#'+mode+' .wc.open'),'correct recall opened');
   checkEditor();x.click('#sCancel');assert(x.$('#'+mode+' .wc.open'),'editor cancel preserves checked answer');
   const clock=x.w.Date.now,baseTime=clock();let shift=0;x.w.Date.now=()=>baseTime+shift;
   x.click('[data-go="free"]');shift+=299999;x.click('[data-go="'+mode+'"]');assert(x.$('#'+mode+' .wc.open'),'return just under five minutes keeps correct answer');
   x.click('[data-go="free"]');shift+=300000;x.click('[data-go="'+mode+'"]');assert(!x.$('#'+mode+' .wc.open'));assert.equal(ev('NAV.'+mode+'.cur().id'),id);assert.equal(ev('JSON.stringify(PROG)'),progress);
   x.$('#'+mode+' .kbinput').value=ev('NAV.'+mode+'.cur().stem');x.click('#'+mode+' .kbcheck');await wait(400);
   const visible=hidden=>{Object.defineProperty(x.w.document,'hidden',{value:hidden,configurable:true});x.w.document.dispatchEvent(new x.w.Event('visibilitychange'))};
   visible(true);shift+=299999;visible(false);assert(x.$('#'+mode+' .wc.open'),'background return just under five minutes keeps correct answer');
   visible(true);shift+=150000;visible(true);shift+=150000;visible(false);
   assert(!x.$('#'+mode+' .wc.open'));assert.equal(ev('JSON.stringify(PROG)'),progress);
   x.w.Date.now=clock;
  }
  x.dom.window.close();
 }
 {
  const x=app({wf_audio_settings:JSON.stringify({autoplayLevel:'off'})}),ev=code=>require('node:vm').runInContext(code,x.dom.getInternalVMContext());
  x.click('[data-go="learn"]');const input=x.$('#learn .learn-input');input.value=ev('NAV.learn.cur().stem');input.dispatchEvent(new x.w.Event('input'));x.click('#learn .learn-check');
  const clock=x.w.Date.now;let shift=0;x.w.Date.now=()=>clock()+shift;x.click('[data-go="free"]');shift+=600000;x.click('[data-go="learn"]');assert(x.$('#learn .wc.open'),'new Learn card stays visible even after ten minutes');x.w.Date.now=clock;
  ev("go('free');showTab('drive');drv.on=true;drv.words=[W[0]];drv.k=0;drivePrefs.mode='timer';drivePrefs.delay=4;driveWait()");
  assert.match(x.$('#dstat').textContent,/4 s/);await new Promise(r=>setTimeout(r,1150));assert.match(x.$('#dstat').textContent,/3 s/);
  ev('driveSetPaused(true)');const paused=x.$('#dstat').textContent;await new Promise(r=>setTimeout(r,1100));assert.equal(x.$('#dstat').textContent,paused);assert.match(paused,/3 s/);
  ev('driveSetPaused(false)');await new Promise(r=>setTimeout(r,1050));assert.match(x.$('#dstat').textContent,/2 s/);ev('driveStop()');assert.equal(ev('driveTick'),null);x.dom.window.close();
 }
 console.log('PASS: recall, keyboard, inflection masking/lookup, reset on return, and live Drive countdown');process.exit()
})().catch(e=>{console.error(e);process.exit(1)})
