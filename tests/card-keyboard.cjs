const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {JSDOM}=require('jsdom');const {indexedDB}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries(seed).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=indexedDB;
 w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q);const ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {w,$,ev,click:q=>$(q).click(),dom};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const seed={wf_progress:JSON.stringify({attempt:'learning'}),wf_audio_settings:JSON.stringify({autoplay:false})};
 const a=app(seed),w=a.w,$=a.$;const key=(name,mods={})=>{const target=w.document.activeElement;const e=new w.KeyboardEvent('keydown',{key:name,code:name===' '?'Space':name,bubbles:true,cancelable:true,...mods});target.dispatchEvent(e);return e.defaultPrevented};
 const active=()=>w.document.activeElement;
 a.click('[data-go="review"]');await wait(15);const root=$('#review .wc'),def=root.querySelector('.definition-play'),word=root.querySelector('.word-play'),examples=[...root.querySelectorAll('.example-play')],panel=root.querySelector('.own-example'),input=panel.querySelector('textarea'),answer=root.querySelector('.kbinput');
 answer.focus();assert(key('ArrowUp'));assert.equal(active(),def);assert(key('ArrowDown'));assert.equal(active(),answer,'unrevealed audio and own sentence are skipped');a.click('#review .showbtn');panel.open=true;input.focus();input.value='My draft';
 assert(key('ArrowUp'));assert.equal(active(),word);assert.equal(input.value,'My draft');assert(word.classList.contains('card-key-focus'));assert.equal(a.ev('WFSpeech.current()'),null,'arrows do not start playback');
 assert(key('ArrowUp'));assert.equal(active(),examples.at(-1));for(let i=examples.length-2;i>=0;i--){assert(key('ArrowUp'));assert.equal(active(),examples[i])}assert(key('ArrowUp'));assert.equal(active(),def);assert(key('ArrowUp'));assert.equal(active(),def,'top does not wrap');
 for(const el of [...examples,word]){assert(key('ArrowDown'));assert.equal(active(),el)}
 panel.open=false;assert(key('ArrowDown'));assert(panel.open);assert.equal(active(),input);assert.equal(input.value,'My draft');assert(!key('ArrowUp',{shiftKey:true}),'modified arrows still edit text');assert(key('ArrowUp'));assert.equal(active(),word);
 assert(key(' '));assert.equal(a.ev('WFSpeech.current()?.key'),word.dataset.playbackKey);assert(key(' '));assert.equal(a.ev('WFSpeech.current()'),null);
 assert(key('ArrowUp'));const selected=active();assert(key(' ',{ctrlKey:true}));assert.equal(a.ev('WFSpeech.current()?.key'),selected.dataset.playbackKey);a.ev('WFSpeech.stop()');
 a.ev('OWN_EXAMPLE_MODES.review=false;applyOwnExampleVisibility()');word.focus();assert(key('ArrowDown'));assert.equal(active(),word,'hidden My sentence is skipped');
 a.ev('openSettings()');$('#dailyGoalInput').focus();assert(!key('ArrowUp'),'settings keep native arrow behavior');a.ev('closeSheet()');
 a.click('[data-go="learn"]');const learn=$('#learn .wc'),lw=learn.querySelector('.word-play'),ld=learn.querySelector('.definition-play');lw.focus();assert(key('ArrowDown'));assert.equal(active(),ld);const memory=learn.querySelector('.learn-input');memory.value='a';memory.dispatchEvent(new w.Event('input',{bubbles:true}));memory.focus();assert(key('ArrowUp'));assert.equal(active(),ld,'practice skips hidden word and example audio');w.close();
 console.log('PASS: desktop card arrows follow visible visual order, preserve drafts, skip hidden answers, play selected audio and respect settings');
})().catch(e=>{console.error(e);process.exitCode=1});
