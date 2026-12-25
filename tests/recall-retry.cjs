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
 console.log('PASS: retry, Enter checks without rating, configured audio, Ctrl+Z returns to previous card in Learn and Review');process.exit()
})().catch(e=>{console.error(e);process.exit(1)})
