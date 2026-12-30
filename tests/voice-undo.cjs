const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{pretendToBeVisual:true,runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Blob=Blob;w.TextEncoder=TextEncoder;w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 let urls=0;w.URL.createObjectURL=()=>`blob:test-${++urls}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','reading.js','app.js','anki-import.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}



(async()=>{
 const a=app({wf_progress:JSON.stringify({attempt:'learning'})}),{w,ev,$,click}=a;
 let take='new audio';
 const track={kind:'audio',readyState:'live',enabled:false,addEventListener(){},stop(){this.readyState='ended'}};
 Object.defineProperty(w.navigator,'mediaDevices',{value:{getUserMedia:async()=>({getTracks:()=>[track],getAudioTracks:()=>[track]})}});
 w.MediaRecorder=class{
  static isTypeSupported(){return true}
  constructor(){this.state='inactive';this.mimeType='audio/webm'}
  start(){this.state='recording'}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob([take],{type:this.mimeType})});this.onstop()}
 };
 const events=[];w.addEventListener('wf:voice-save',e=>events.push(e.detail));
 const turn=async()=>{await wait(35);await ev('voiceWrite');await wait(15)};
 const record=async(sel,text)=>{take=text;click(sel);await wait(25);assert($(sel).classList.contains('on'));click(sel);await turn();assert($('.recording-undo button'))};
 const read=async key=>{const blob=await ev('WFAudio.get('+JSON.stringify(key)+')');return blob?await blob.text():null};
 const undo=async()=>{click('.recording-undo button');await turn();assert(!$('.recording-undo'))};
 await turn();click('[data-go="review"]');click('#review .showbtn');
 const word='#review .rbox .vrec',def='#review .defaudio .vrec',ex='#review .ex[data-idx="0"] .vrec';
 const key=ev('NAV.review.cur().id'),wordKey='w:'+key,defKey=ev('definitionParts(NAV.review.cur())[0].key'),exKey=ev('exampleKey(NAV.review.cur(),0)');
 await ev('WFAudio.putMany([['+JSON.stringify(wordKey)+',new Blob(["previous audio"])],["kokoro:'+wordKey+'",new Blob(["generated audio"]) ]])');
 await record(word,'new audio');assert.equal(await read(wordKey),'new audio');assert(w.WFVoiceUndoPending(wordKey));assert.equal(events.length,0);
 await undo();assert.equal(await read(wordKey),'previous audio');assert(ev('!!REC['+JSON.stringify(wordKey)+']'));assert.equal(await read('kokoro:'+wordKey),'generated audio');assert.equal(events.length,0);assert(!w.WFVoiceUndoPending(wordKey));
 // First personal take: undo removes only the personal blob and its playback indicator.
 await record(def,'first definition');assert.equal(await read(defKey),'first definition');await undo();assert.equal(await read(defKey),null);assert(!ev('Object.hasOwn(REC,'+JSON.stringify(defKey)+')'));
 // Continue to another card: commit without waiting six seconds.
 await record(ex,'example audio');click('#review [data-grade="good"]');await turn();assert(!$('.recording-undo'));assert.equal(await read(exKey),'example audio');assert.deepEqual(events,[exKey]);
 click('[data-go="learn"]');const learnDef='#learn .defaudio .vrec',learnKey=ev('definitionParts(NAV.learn.cur())[0].key');
 await record(learnDef,'learn audio');assert(!events.includes(learnKey));await wait(6100);assert(!$('.recording-undo'));assert.equal(await read(learnKey),'learn audio');assert(events.includes(learnKey));
 // Leaving the section commits immediately, including when undo is not clicked.
 await record(learnDef,'final audio');click('[data-go="home"]');assert(!$('.recording-undo'));assert.equal(await read(learnKey),'final audio');
 // Stories use the same Undo flow, including the previous dictated text.
 click('[data-go="free"]');ev("showTab('stories');storyList[stI]={...storyList[stI],kind:'mine'};paintStoryControls()");
 const storyKey=ev("storyRecordKey(storyTarget())");
 ev("storyDrafts.set("+JSON.stringify(storyKey)+",'previous transcript')");
 await record('#stRecord','story audio');assert.equal(await read(storyKey),'story audio');await undo();assert.equal(await read(storyKey),null);assert.equal(ev('storyDrafts.get('+JSON.stringify(storyKey)+')'),'previous transcript');
 // If the app is backgrounded, it retains the new take.
 click('[data-go="learn"]');await record(learnDef,'background audio');
 Object.defineProperty(w.document,'hidden',{value:true,configurable:true});w.document.dispatchEvent(new w.Event('visibilitychange'));assert(!$('.recording-undo'));assert.equal(await read(learnKey),'background audio');
 a.w.close();console.log('PASS: personal recording Undo, previous and empty audio, original audio, expiry, navigation, background and deferred cloud relay');process.exit()
})().catch(e=>{console.error(e);process.exit(1)});
