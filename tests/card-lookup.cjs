const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {JSDOM}=require('jsdom');const {indexedDB}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries(seed).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=indexedDB;
 w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','practice-stories.js','reading.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q);const ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {w,$,ev,click:q=>$(q).click(),dom};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const {w,$,ev,click,dom}=app();
 ev("W[0].ex=[['They ','attempt',' to maintain balance.','Они пытаются сохранять равновесие.',null,'wftext:h:sample']];WFSpeech.configure({showRecordButtons:true,autoplay:false})");
 click('[data-go="learn"]');
 const row=$('#learn .ex'),btn=row.querySelector('.example-play'),mic=row.querySelector('.vrec');
 const word=k=>[...btn.querySelectorAll('.pick-word')].find(x=>x.textContent===k);
 let recordings=0;mic.toggleRecording=()=>recordings++;
 async function hold(el){
  el.dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true}));
  await wait(480);
  el.dispatchEvent(new w.MouseEvent('pointerup',{bubbles:true}));el.click();
 }
 await hold(word('maintain'));assert($('#wiStudy'));assert.equal(recordings,0);click('#sCancel');
 await hold(word('balance'));assert.equal($('#nEn').value,'balance');assert(!$('#nTr'));assert(!$('.add-more').open);
 assert($('#nDefRu').closest('details'));assert($('#aTr').closest('details'));
 assert.equal($('#aSent').value,'They attempt to maintain balance.');
 assert.equal(recordings,0);click('#sCancel');
 ev("WFSpeech.configure({showRecordButtons:false});applyRecordingVisibility()");
 await hold(word('balance'));assert.equal(recordings,1);assert(!$('#ovl').classList.contains('on'));
 ev("WFSpeech.configure({showRecordButtons:true});applyRecordingVisibility()");
 await hold(word('balance'));$('#nRu').value='равновесие';click('#sSave');
 assert.equal(ev("WFReading.origin(W.find(x=>x.stem==='balance'),0)"),'h');
 assert.equal(ev("W.find(x=>x.stem==='balance').tr"),'');
 dom.window.close();console.log('PASS: example hold, recording, word form and source');
})().catch(e=>{console.error(e);process.exit(1)});
