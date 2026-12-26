const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
function app(){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 w.localStorage.setItem('wf_progress',JSON.stringify({attempt:'learning',maintain:'learning'}));
 w.localStorage.setItem('wf_audio_settings',JSON.stringify({autoplayLevel:'off',reviewRevealLevel:'off'}));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=new IDBFactory();w.confirm=()=>true;
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','practice-stories.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','grammar.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 return {dom,w,ev:code=>vm.runInContext(code,dom.getInternalVMContext())};
}
for(const mode of ['learn','review']){
 const {dom,w,ev}=app(),doc=w.document;
 doc.querySelector('[data-go="'+mode+'"]').click();
 const card=doc.querySelector('#'+mode+' .wc'),input=card.querySelector(mode==='learn'?'.learn-input':'.kbinput'),help=card.querySelector(mode==='learn'?'.learn-help':'.helpbtn'),hint=card.querySelector(mode==='learn'?'.learn-hint':'.helphint');
 const word=ev('NAV.'+mode+'.cur().stem'),progress=ev('JSON.stringify(PROG)'),attempts=card.querySelector('.attempts').textContent;
 input.value=word.slice(0,2);input.dispatchEvent(new w.Event('input',{bubbles:true}));input.focus();input.setSelectionRange(1,1);
 let scrolled=0;hint.scrollIntoView=()=>scrolled++;
 function press(type){const event=new w.MouseEvent(type,{bubbles:true,cancelable:true,button:0,detail:1});help.dispatchEvent(event);return event}
 assert(press('pointerdown').defaultPrevented,'pointer tap must not move focus');
 assert(press('mousedown').defaultPrevented,'fallback mouse tap must not move focus');
 press('click');
 assert.equal(doc.activeElement,input);assert.equal(input.value,word.slice(0,2));assert.equal(input.selectionStart,1);
 assert(hint.textContent.length);assert.equal(hint.style.opacity,'1');assert.equal(scrolled,1);
 assert.equal(card.querySelector('.attempts').textContent,attempts);assert.equal(ev('JSON.stringify(PROG)'),progress);
 // Browser-specific fallback if a tap nevertheless moves focus to the button.
 press('pointerdown');help.focus();press('click');assert.equal(doc.activeElement,input);
 // Help without an active input must not open the keyboard unexpectedly.
 input.blur();assert(!press('pointerdown').defaultPrevented);help.focus();press('click');assert.notEqual(doc.activeElement,input);
 // Voice / choice mode and keyboard activation should not force focus.
 if(mode==='review'){card.querySelector('.choosebtn').click();help.focus();press('click');assert.notEqual(doc.activeElement,input);assert.equal(card.dataset.answer,'choice')}
 dom.window.close();
}
console.log('PASS: Learn and Review Help preserve focused input, caret, hint and attempts without reopening an inactive keyboard');process.exit()
