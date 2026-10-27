const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const open=[];
function app(seed={},{prep}={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false,pauseMs:0,playAllPauseMs:0}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 const players=[];w.Audio=class{constructor(){players.push(this)}play(){return Promise.resolve()}pause(){}};
 w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.SpeechSynthesisUtterance=class{};w.indexedDB=new IDBFactory();
 w.URL.createObjectURL=()=>'blob:t';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 const recognizers=[];
 w.SpeechRecognition=class{constructor(){recognizers.push(this)}start(){this.started=true}stop(){this.onend?.()}};
 const ctx=dom.getInternalVMContext();
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js']){
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
  if(file==='data.js'&&prep)vm.runInContext(prep,ctx);
 }
 const $=s=>w.document.querySelector(s),ev=c=>vm.runInContext(c,ctx);
 open.push(dom);return {dom,w,$,ev,players,recognizers,click:s=>$(s).click()};
}
const heard=(rec,...alts)=>rec.onresult({results:[alts.map(transcript=>({transcript}))]});
(async()=>{
 const progress={wf_progress:JSON.stringify({attempt:'learning'})};

 // 1. Review dictation: works while "Choose" is active, auto-checks, prefers the variant that matches the word
 let a=app({...progress,wf_answer_mode:'choice'});a.click('[data-go="review"]');await wait(10);
 assert.equal(a.$('#review .wc').dataset.answer,'choice');
 const mic=a.$('#review .mic');mic.click();
 assert.equal(a.$('#review .wc').dataset.answer,'type','dictation leaves Choose mode');
 assert(mic.classList.contains('on'));assert.equal(a.recognizers.length,1);
 heard(a.recognizers[0],'a tempt','Attempt');
 assert.equal(a.$('#review .kbinput').value,'attempt');
 assert(!a.$('#review .recall-result').hidden,'a correct dictated answer is checked at once');
 assert(a.$('#review .kbinput').disabled);
 // second press while listening stops it
 a=app(progress);a.click('[data-go="review"]');await wait(10);
 const mic2=a.$('#review .mic');mic2.click();mic2.click();assert(!mic2.classList.contains('on'));
 // a wrong dictated answer costs an attempt, nothing else changes
 mic2.click();heard(a.recognizers.at(-1),'banana');
 assert.equal(a.$('#review .kbinput').value,'banana');assert(a.$('#review .recall-result').hidden);
 assert.match(a.$('#review .attempts').textContent,/2/);
 // dictation stops card playback first
 a=app({...progress,wf_audio_settings:JSON.stringify({autoplay:false,pauseMs:0})});a.click('[data-go="review"]');await wait(10);
 a.ev('NAV.review.cur&&0');a.$('#review .definition-play').click();
 a.$('#review .mic').click();assert.equal(a.ev('WFSpeech.current()'),null);

 // 2. "Don't read a definition that contains the word" (Review autoplay only)
 const prep="W[0].def='to attempt something difficult';";
 const auto=skip=>JSON.stringify({autoplay:true,pauseMs:0,skipDefinitionWithWord:skip});
 a=app({...progress,wf_audio_settings:auto(false)},{prep});a.click('[data-go="review"]');await wait(20);
 assert(a.ev('WFSpeech.current()'),'setting off: the definition is read as before');
 a=app({...progress,wf_audio_settings:auto(true)},{prep});a.click('[data-go="review"]');await wait(20);
 assert.equal(a.ev('WFSpeech.current()'),null,'setting on: a definition containing the word is not read');
 a=app({...progress,wf_audio_settings:auto(true)});a.click('[data-go="review"]');await wait(20);
 assert(a.ev('WFSpeech.current()'),'setting on: a definition without the word is still read');
 // the setting is persisted from the Audio screen and so is the Play all pause
 a.ev('openAudioSettings()');const sw=a.$('#skipDefinitionWithWord');assert(sw.checked);sw.checked=false;sw.dispatchEvent(new a.w.Event('input'));
 assert.equal(a.ev('WFSpeech.settings().skipDefinitionWithWord'),false);
 a.$('[data-gap="1500"]').click();assert.equal(a.ev('WFSpeech.settings().playAllPauseMs'),1500);
 assert.equal(JSON.parse(a.w.localStorage.getItem('wf_audio_settings')).playAllPauseMs,1500);

 // 3. Play all: the word, the definition, then each example, in order; a second press stops it
 a=app();a.click('[data-go="learn"]');await wait(10);
 const keys=a.ev("(()=>{const w=NAV.learn.cur();return ['w:'+w.id,'d:'+w.id,...w.ex.map((_,i)=>exampleKey(w,i))]})()");
 const btn=a.$('#learn .playall');assert(btn);btn.click();assert(btn.getAttribute('aria-pressed')==='true');
 for(const key of keys){assert.equal(a.ev('WFSpeech.current()?.key'),key);a.players.at(-1).onended();await wait(15)}
 assert.equal(a.ev('WFSpeech.current()'),null);assert.equal(btn.getAttribute('aria-pressed'),'false');
 btn.click();assert(a.ev('WFSpeech.current()'));btn.click();assert.equal(a.ev('WFSpeech.current()'),null);assert.equal(btn.getAttribute('aria-pressed'),'false');
 // tapping other text cancels the chain instead of letting it continue
 btn.click();a.$('#learn .example-play').click();a.players.at(-1).onended();await wait(30);
 assert.equal(a.ev('WFSpeech.current()'),null);
 // not available before the answer in Review (the examples would give the word away)
 a=app(progress);a.click('[data-go="review"]');await wait(10);
 a.$('#review .playall').click();assert.equal(a.players.length,0);assert.equal(a.ev('WFSpeech.current()'),null);
 a.click('#review .showbtn');a.$('#review .playall').click();assert(a.ev('WFSpeech.current()'),'after the reveal Play all works in Review');

 console.log('PASS: Review dictation (also from Choose), attempts, skip-definition setting, Play all order/stop/cancel, persisted pause');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const d of open)d.window.close()});
