const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{pretendToBeVisual:true,runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false,playAllPauseMs:0,pauseMs:0}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','reading.js','app.js','anki-import.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
(async()=>{
 const {dom,w,ev,click,$,$$}=app();
 click('[data-go="learn"]');
 ev("window.events=[];WFSpeech.play=(t,opt)=>{events.push(opt.key);window.finish=opt.onend};WFSpeech.stop=()=>events.push('stop');document.querySelector('#learn .wc').studyAudio.continueAudio()");
 const input=$('#learn .learn-input');
 const type=t=>{input.value=t;input.dispatchEvent(new w.Event('input',{bubbles:true}))};
 const first=w.events.length;assert(first>0);type('a');type('at');click('#learn .learn-help');assert.equal(w.events.length,first);
 w.finish();await wait(400);assert(w.events.length>first);assert(!w.events.includes('stop'));
 w.finish();await wait(400);assert(w.events.length>first+1);assert(!w.events.includes('stop'));
 click('#learn .learn-check');assert.equal(w.events.at(-1),'stop');
 click('[data-go="free"]');click('[data-tab="books"]');assert(!$('#bookCard').hidden);
 const file=$('#bookCard input');
 const book=process.argv[2]?new File([fs.readFileSync(process.argv[2])],'book.fb2'):new File(['Attempt attempt sample today. '.repeat(510)],'Sample.txt');
 Object.defineProperty(file,'files',{value:[book]});
 ev('WFStudy.successCount=()=>6');
 await file.onchange();
 assert.equal($$('.book-item').length,10);
 if(!process.argv[2])assert.equal($('.book-score').textContent,'50.0%');
 click('.book-item summary');click('.book-item .btn');assert.equal(ev('personalStoryRows().length'),1);
 click('.book-item .btn:last-child');assert.equal(ev('PTAB'),'stories');assert.equal(ev('storyList[stI].kind'),'mine');
 click('#practiceBack');assert.equal(ev('PTAB'),'books');click('#bookCard .book-top:nth-of-type(2) .pill');assert.equal($$('.book-item').length,1);
 click('#practiceBack');assert.equal(ev('PTAB'),null);dom.window.close();console.log('PASS: typing, playback queue, book pagination, coverage, saving and returning from Stories');process.exit()
})().catch(e=>{console.error(e);process.exit(1)})
