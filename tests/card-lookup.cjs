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
 let recordings=0;mic.toggleRecording=()=>recordings++;
 async function hold(){
  btn.dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true}));
  await wait(480);
  btn.dispatchEvent(new w.MouseEvent('pointerup',{bubbles:true}));btn.click();
 }
 await hold();assert(!$('#ovl').classList.contains('on'));assert.equal(recordings,0);
 ev("WFSpeech.configure({showRecordButtons:false});applyRecordingVisibility()");
 await hold();assert.equal(recordings,1);
 assert(!btn.dispatchEvent(new w.Event('selectstart',{bubbles:true,cancelable:true})));
 assert(!btn.querySelector('.pick-word'));assert(!row.querySelector('.study-tokens button'));
 click('#learn .trex');click('#learn .ex-tr .edit-inline-translation');
 const word=k=>[...row.querySelectorAll('.study-tokens button')].find(x=>x.textContent===k);
 word('maintain').click();click('#learn .study-selected button');
 assert(ev("NEXT.includes(W.find(v=>v.stem==='maintain').id)"));assert(row.isConnected);
 assert.equal(ev('NAV.learn.remaining()[1].stem'),'maintain');
 word('balance').click();click('#learn .study-selected button');
 assert.equal($('#nEn').value,'balance');assert(!$('#nTr'));assert(!$('.add-more').open);
 assert.equal($('#aSent').value,'They attempt to maintain balance.');
 $('#nRu').value='равновесие';click('#sSave');
 assert.equal(ev("WFReading.origin(W.find(x=>x.stem==='balance'),0)"),'h');
 assert.equal(ev("W.find(x=>x.stem==='balance').tr"),'');
 const current=ev('NAV.learn.cur()'),image='data:image/webp;base64,AAAA';
 const fake=new w.File(['png'],'photo.png',{type:'image/png'});
 Object.defineProperty(w.navigator,'clipboard',{value:{read:async()=>[{types:['image/png'],getType:async()=>fake}]}});
 w.fake=fake;w.encoded=image;
 ev("readCardImage=async file=>{if(file!==fake)throw Error('wrong file');return encoded}");
 click('#learn .study-image-button');click('#studyPaste');await wait(15);
 assert.equal($('.study-image-preview img').src,image);click('#sCancel');assert.notEqual(current.image,image);
 const e=new w.Event('paste',{cancelable:true,bubbles:true});e.clipboardData={files:[fake]};
 w.document.dispatchEvent(e);await wait(15);
 assert(e.defaultPrevented);assert.equal($('.study-image-preview img').src,image);
 click('#sSave');assert.equal(current.image,image);assert.equal($('#learn .wc > .art img').src,image);
 click('#learn .study-image-button');click('#studyRemove');click('#sSave');
 assert.equal(current.image,'');assert(!$('#learn .wc > .art'));
 dom.window.close();console.log('PASS: recording, editor lookup, queue, create, clipboard, cancel and image removal');
})().catch(e=>{console.error(e);process.exit(1)});
