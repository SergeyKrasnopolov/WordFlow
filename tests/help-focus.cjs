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
// Automatic check hints and optional live feedback work for first Learn
// encounters and Review, without changing progress until a rating is made.
for(const mode of ['learn','review']){
 const {dom,w,ev}=app(),doc=w.document,$=q=>doc.querySelector(q);
 $('[data-go="'+mode+'"]').click();
 const card=$('#'+mode+' .wc'),input=card.querySelector(mode==='learn'?'.learn-input':'.kbinput'),field=input.closest('.kbfield'),hint=card.querySelector(mode==='learn'?'.learn-hint':'.helphint'),check=card.querySelector(mode==='learn'?'.learn-check':'.kbcheck'),help=card.querySelector(mode==='learn'?'.learn-help':'.helpbtn');
 const word=ev('NAV.'+mode+'.cur().stem'),progress=ev('JSON.stringify(PROG)');
 const type=value=>{input.value=value;input.dispatchEvent(new w.Event('input',{bubbles:true}))};
 assert(ev('VISUAL_ANSWER'));type(word.slice(0,1));assert(field.classList.contains('short'));
 type(word);assert(field.classList.contains('ok'));
 type(word[0]+'#');assert(field.classList.contains('bad'));assert.equal(hint.style.opacity,'0');
 check.click();assert.equal(hint.style.opacity,'1');assert(hint.innerHTML.includes('var(--ok)'));assert(hint.innerHTML.includes('var(--bad)'));assert.equal(ev('JSON.stringify(PROG)'),progress);
 type(word.slice(0,2));assert.equal(hint.style.opacity,'1');assert(hint.innerHTML.includes('var(--ok)'));
 if(mode==='learn'){help.click();const first=hint.textContent;help.click();assert.notEqual(hint.textContent,first,'repeated Help still reveals more letters')}
 ev('openSettings()');const toggle=$('#visualAnswerFeedback');assert(toggle.checked);toggle.checked=false;toggle.dispatchEvent(new w.Event('change',{bubbles:true}));ev('finishSettings()');
 type(word[0]+'#');assert(!field.classList.contains('bad'));assert.equal(hint.style.opacity,'0');
 check.click();assert(field.classList.contains('bad'));assert.equal(hint.style.opacity,'1');assert(hint.innerHTML.includes('var(--bad)'));
 type(word.slice(0,1));assert(!field.classList.contains('short'));assert.equal(hint.style.opacity,'0');help.click();assert.equal(hint.style.opacity,'1');
 assert.equal(w.localStorage.getItem('wf_visual_answer_feedback'),'false');assert.equal(ev('JSON.stringify(PROG)'),progress);
 dom.window.close();
}
for(const mode of ['learn','review']){
 const {dom,w,ev}=app(),doc=w.document,$=q=>doc.querySelector(q);
 try{
  ev("for(const w of W){w.stem='go out';w.en='to go out'}");
  $('[data-go="'+mode+'"]').click();
  const card=$('#'+mode+' .wc'),learn=mode==='learn',input=card.querySelector(learn?'.learn-input':'.kbinput'),help=card.querySelector(learn?'.learn-help':'.helpbtn'),hint=card.querySelector(learn?'.learn-hint':'.helphint');
  const type=value=>{input.focus();input.value=value;input.dispatchEvent(new w.Event('input',{bubbles:true}))};
  const attempts=card.querySelector('.attempts').textContent;
  type('go ');help.click();assert.equal(input.value,'go ');assert(hint.textContent.startsWith('go␣o'));
  type('go xtt');help.click();assert.equal(input.value,'go xtt');help.click();assert.equal(input.value,'go ott');assert.equal(input.selectionStart,4);
  type('go xut');help.click();assert.equal(input.value,'go xut');help.click();assert.equal(input.value,'go out');
  ev('openSettings()');const select=$('#helpMode');assert.equal(select.value,'hint');select.value='insert';select.dispatchEvent(new w.Event('change',{bubbles:true}));ev('finishSettings()');
  assert.equal(JSON.parse(w.localStorage.wf_help_mode),'insert');
  type('go');help.click();assert.equal(input.value,'go ');help.click();assert.equal(input.value,'go o');assert.equal(doc.activeElement,input);
  type('to go xut');help.click();assert.equal(input.value,'to go out');help.click();assert.equal(input.value,'to go out');
  type('goout');help.click();assert.equal(input.value,'go out');
  assert.equal(card.querySelector('.attempts').textContent,attempts);assert(!input.disabled);
 }finally{dom.window.close()}
}
console.log('PASS: Learn and Review Help preserve focused input, caret, hint and attempts without reopening an inactive keyboard');process.exit()
