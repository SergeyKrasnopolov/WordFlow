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
 console.log('PASS: retry after Show and exhaustion without progress changes');process.exit()
})().catch(e=>{console.error(e);process.exit(1)})
