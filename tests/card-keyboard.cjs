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
 assert(key(' '));assert.equal(a.ev('WFSpeech.current()?.key'),word.dataset.playbackKey);assert(!root.querySelector('.card-key-focus'));assert.equal(active(),w.document.body);
 assert(key(' '));assert.equal(a.ev('WFSpeech.current()?.key'),def.dataset.playbackKey,'plain Space advances from the last selected audio');
 assert(key('ArrowDown'));assert.equal(active(),examples[0],'navigation starts relative to playback cursor');assert(key(' ',{ctrlKey:true}));assert.equal(a.ev('WFSpeech.current()?.key'),examples[0].dataset.playbackKey);assert(!root.querySelector('.card-key-focus'));
 assert(key('ArrowUp'));assert.equal(active(),def);assert(key('Escape'));assert(!root.querySelector('.card-key-focus'));assert.equal(a.ev('WFSpeech.current()?.key'),examples[0].dataset.playbackKey);
 assert(key('ArrowDown'));const selected=active();let recorded=null;const rec=[...root.querySelectorAll('[data-recording-key]')].find(el=>el.dataset.recordingKey===selected.dataset.playbackKey).querySelector('.vrec');rec.toggleRecording=()=>{recorded=selected.dataset.playbackKey};assert(key(' ',{shiftKey:true}));assert.equal(recorded,selected.dataset.playbackKey);assert(!root.querySelector('.card-key-focus'));assert.equal(a.ev("document.querySelector('#review .wc').studyAudio.cursorKey()"),recorded);a.ev('WFSpeech.stop()');
 a.ev('OWN_EXAMPLE_MODES.review=false;applyOwnExampleVisibility()');word.focus();assert(key('ArrowDown'));assert.equal(active(),word,'hidden My sentence is skipped');
 a.ev('openSettings()');$('#dailyGoalInput').focus();assert(!key('ArrowUp'),'settings keep native arrow behavior');a.ev('closeSheet()');
 a.click('[data-go="learn"]');const learn=$('#learn .wc'),lw=learn.querySelector('.word-play'),ld=learn.querySelector('.definition-play');const memory=learn.querySelector('.learn-input');
 const order=[lw,ld,...learn.querySelectorAll('.example-play'),memory];
 lw.focus();
 for(const target of order.slice(1)){assert(key('ArrowDown'));assert.equal(active(),target)}
 for(const target of order.slice(0,-1).reverse()){assert(key('ArrowUp'));assert.equal(active(),target)}
 memory.value='a';memory.dispatchEvent(new w.Event('input',{bubbles:true}));memory.focus();assert(key('ArrowUp'));assert.equal(active(),ld,'practice skips hidden word and example audio');w.close();
 const daily=app({wf_daily_goal:'1',wf_audio_settings:JSON.stringify({autoplay:false})});daily.ev("DAILY={date:dailyDate(),ids:['attempt'],extra:0};storeJSON('wf_daily_learn',DAILY)");daily.click('[data-go="learn"]');daily.ev('NAV.learn.redraw()');const dp=daily.$('.daily-done');assert(dp);const dk=k=>{const e=new daily.w.KeyboardEvent('keydown',{key:k,code:k,bubbles:true,cancelable:true});daily.w.document.activeElement.dispatchEvent(e);return e.defaultPrevented};const amount=daily.$('#dailyAmount');assert.equal(amount.value,'5');daily.click('#dailyPlus');assert.equal(amount.value,'6');assert.match(daily.$('#dailyMore').textContent,/6/);daily.click('#dailyLess');assert.equal(amount.value,'5');amount.value='1';amount.dispatchEvent(new daily.w.Event('input'));assert(daily.$('#dailyLess').disabled);daily.click('#dailyPlus');assert.equal(amount.value,'2');amount.value='100';amount.dispatchEvent(new daily.w.Event('input'));assert(daily.$('#dailyPlus').disabled);daily.click('#dailyLess');assert.equal(amount.value,'99');amount.value='0';amount.dispatchEvent(new daily.w.Event('input'));assert(daily.$('#dailyMore').disabled);amount.value='12';amount.dispatchEvent(new daily.w.Event('input'));assert(!daily.$('#dailyMore').disabled);assert.match(daily.$('#dailyMore').textContent,/12/);assert(dk('ArrowDown'));assert.equal(daily.w.document.activeElement.id,'dailyMore');assert(dk('ArrowDown'));assert.equal(daily.w.document.activeElement.id,'dailyReview');assert(dk('ArrowUp'));assert.equal(daily.w.document.activeElement.id,'dailyMore');assert(dk('Enter'));assert.equal(daily.ev('dailyLimit()'),13);assert(!daily.$('.daily-done'));daily.w.close();
 console.log('PASS: desktop card arrows follow visible visual order, preserve drafts, skip hidden answers, play selected audio and respect settings');
})().catch(e=>{console.error(e);process.exit(1)});
