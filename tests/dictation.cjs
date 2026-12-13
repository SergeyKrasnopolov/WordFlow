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
 w.SpeechRecognition=class{constructor(){recognizers.push(this)}start(){this.started=true;this.onstart?.()}stop(){this.stopped=true}abort(){this.aborted=true}};
 const ctx=dom.getInternalVMContext();
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js']){
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
  if(file==='data.js'&&prep)vm.runInContext(prep,ctx);
 }
 const $=s=>w.document.querySelector(s),ev=c=>vm.runInContext(c,ctx);
 open.push(dom);return {dom,w,$,ev,players,recognizers,click:s=>$(s).click()};
}
const result=(rec,text,isFinal=false)=>{const a=[{transcript:text}];a.isFinal=isFinal;rec.onresult({resultIndex:0,results:[a]})};
(async()=>{
 const progress={wf_progress:JSON.stringify({attempt:'learning'})};
 const a=app(progress);a.click('[data-go="review"]');await wait(10);
 const mic=a.$('#review .mic');mic.click();const first=a.recognizers[0];mic.click();assert(first.stopped,'second tap stops existing recognizer');assert.equal(a.recognizers.length,1);result(first,'attempt',true);assert.equal(a.$('#review .kbinput').value,'attempt');assert(!mic.classList.contains('on'));
 const b=app(progress);b.click('[data-go="review"]');b.click('#review .showbtn');const box=b.$('#review .own-example');box.hidden=false;box.open=true;await wait(10);
 const button=box.querySelector('.own-example-dictate'),input=box.querySelector('textarea'),status=box.querySelector('.own-example-status');b.ev('DICTATION_LIMITS.browserStop=20');
 button.click();let r=b.recognizers.at(-1);result(r,'I like');assert.equal(input.value,'I like');result(r,'I like English');assert.equal(input.value,'I like English');button.click();assert(r.stopped);assert.equal(button.getAttribute('aria-busy'),'true');await wait(50);assert(!button.classList.contains('on'));assert(r.aborted);assert.equal(input.value,'I like English');assert.match(status.textContent,/timed out/);
 input.value='';input.setSelectionRange(0,0);button.click();let next=b.recognizers.at(-1);result(r,'stale',true);assert.equal(input.value,'');result(next,'A new sentence',true);next.onend();assert.equal(input.value,'A new sentence');assert(!button.classList.contains('on'));
 button.click();next=b.recognizers.at(-1);button.click();button.click();assert(next.aborted);assert(!button.classList.contains('on'));
 const c=app(progress);c.click('[data-go="review"]');await wait(10);c.ev('DICTATION_LIMITS.browserStop=20');const m=c.$('#review .mic');m.click();m.click();await wait(50);assert(!m.classList.contains('on'));assert(c.recognizers[0].aborted);m.click();assert.equal(c.recognizers.length,2);
 console.log('PASS: dictation interim text, stop/cancel, missing onend timeout, stale results and retry');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const d of open)d.window.close()});
