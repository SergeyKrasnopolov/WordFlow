const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom');const {indexedDB}=require('fake-indexeddb');
const root=path.join(__dirname,'..');const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function app(){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 w.localStorage.setItem('wf_audio_settings',JSON.stringify({autoplay:false,pauseMs:0}));
 const players=[];w.Audio=class{constructor(){players.push(this)}play(){return Promise.resolve()}pause(){this.paused=true}};
 w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=indexedDB;
 w.URL.createObjectURL=()=> 'blob:mine';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 let requests=0,stopped=0,recorders=[];
 Object.defineProperty(w.navigator,'mediaDevices',{value:{getUserMedia:async()=>{requests++;const track=new w.EventTarget();Object.assign(track,{kind:'audio',readyState:'live',enabled:true,stop(){this.readyState='ended';stopped++}});return {getTracks:()=>[track]}}}});
 w.MediaRecorder=class{constructor(){this.state='inactive';this.mimeType='audio/webm';recorders.push(this)}start(){this.state='recording'}stop(){this.state='inactive';this.ondataavailable?.({data:new w.Blob(['voice'])});this.onstop?.()}};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const ev=code=>vm.runInContext(code,dom.getInternalVMContext()),$=s=>w.document.querySelector(s);
 const tap=(el,x=25)=>{el.getBoundingClientRect=()=>({left:0,width:200});el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail:1,clientX:x}))};
 const pointer=(el,type,x=25)=>el.dispatchEvent(new w.MouseEvent(type,{bubbles:true,button:0,clientX:x,clientY:10}));
 $('[data-go="learn"]').click();
 return {dom,w,$,ev,tap,pointer,players,recorders,get requests(){return requests},get stopped(){return stopped}};
}
(async()=>{
 const a=app();await wait(10);const definition=a.$('#learn .definition-play'),key=a.ev("'d:'+NAV.learn.cur().id");
 a.ev(`REC[${JSON.stringify(key)}]='blob:mine'`);
 a.tap(definition,25);assert(definition.classList.contains('playing-original'));assert(!a.players.at(-1).src.startsWith('blob:'));
 a.tap(definition,175);assert(!definition.classList.contains('playing-original'));assert(definition.classList.contains('playing-mine'));assert.equal(a.players.at(-1).src,'blob:mine');
 a.players.at(-1).onended();assert(!definition.classList.contains('playing-mine'));
 a.ev(`delete REC[${JSON.stringify(key)}]`);a.tap(definition,175);assert(definition.classList.contains('playing-original'));a.tap(definition,25);
 a.ev(`REC[${JSON.stringify(key)}]='blob:mine';WFSpeech.configure({myVoice:true})`);a.tap(definition,25);assert(!a.players.at(-1).src.startsWith('blob:'));a.tap(definition);a.tap(definition,175);assert.equal(a.players.at(-1).src,'blob:mine');a.tap(definition,175);
 const ex=a.$('#learn .example-play'),exKey=ex.dataset.playbackKey;a.ev(`REC[${JSON.stringify(exKey)}]='blob:example';WFSpeech.configure({myVoice:false})`);a.tap(ex,175);assert.equal(a.players.at(-1).src,'blob:example');assert(ex.classList.contains('playing-mine'));a.tap(ex,175);
 const rec=a.$('#learn .defaudio .vrec');a.pointer(rec,'pointerdown');await wait(100);a.pointer(rec,'pointerup');assert.equal(a.requests,0);a.tap(rec);await wait(10);assert.equal(a.requests,1);assert(rec.classList.contains('on'));a.tap(rec);await wait(10);assert(!rec.classList.contains('on'));
 a.pointer(rec,'pointerdown');await wait(480);assert(rec.classList.contains('on'));assert(definition.classList.contains('recording-text'));a.pointer(rec,'pointerup');a.tap(rec);assert(rec.classList.contains('on'));a.tap(rec);await wait(30);assert(!rec.classList.contains('on'));assert.equal(a.stopped,0);
 a.ev('openAudioSettings()');const setting=a.$('#showRecordButtons');setting.checked=false;setting.dispatchEvent(new a.w.Event('input'));assert.equal(a.w.document.documentElement.dataset.recordButtons,'hide');assert.equal(a.ev('WFSpeech.settings().showRecordButtons'),false);a.$('#audioClose').click();
 a.pointer(definition,'pointerdown');await wait(480);assert(definition.classList.contains('recording-text'));a.pointer(definition,'pointerup');a.tap(definition);a.tap(definition);await wait(30);assert(!definition.classList.contains('recording-text'));assert.equal(a.requests,1);
 a.pointer(rec,'pointerdown');a.pointer(rec,'pointermove',60);await wait(480);assert(!rec.classList.contains('on'));
 a.tap(definition);assert(a.ev('WFSpeech.current()'));a.$('[data-go="home"]').click();assert.equal(a.ev('WFSpeech.current()'),null);
 // Automatic playback never uses a personal recording if preference is off.
 const fallback=a.ev(`(()=>{const play=WFSpeech.play;let last;WFSpeech.play=(text,opts)=>last=opts;REC['custom-only']='blob:only';WFSpeech.configure({myVoice:false});playFor('custom-only','Unbundled word');const first=last.src;playFor('custom-only','Unbundled word',undefined,{source:'original'});const original=last.src;WFSpeech.configure({myVoice:true});playFor('no-mine','Unbundled sentence','original.mp3');const missing=last.src;WFSpeech.play=play;return {first,original,missing}})()`);
 assert.equal(fallback.first,undefined);assert.equal(fallback.original,undefined);assert.equal(fallback.missing,'original.mp3');
 // Irregular verb notes must not suppress a personal definition recording.
 const irregular=a.ev(`(()=>{const key='d:met',text='Past simple (V2) of meet. To come together with someone.';REC[key]='blob:met';const play=WFSpeech.play;let last;WFSpeech.play=(text,opts)=>last={text,...opts};WFSpeech.configure({myVoice:false});playFor(key,text);const off=last;playFor(key,text,undefined,{source:'mine'});const right=last;WFSpeech.configure({myVoice:true});playFor(key,text);const on=last;playFor(key,text,undefined,{source:'original'});const left=last;WFSpeech.play=play;return {off,right,on,left}})()`);
 assert.equal(irregular.off.recording,false);assert.equal(irregular.off.src,undefined);assert.equal(irregular.right.src,'blob:met');assert.equal(irregular.right.recording,true);assert.equal(irregular.on.src,'blob:met');assert.equal(irregular.left.recording,false);assert.equal(irregular.left.skipOriginal,true);assert.equal(irregular.left.text,'To come together with someone.');
 a.w.dispatchEvent(new a.w.Event('pagehide'));assert(a.stopped>0);
 a.dom.window.close();console.log('PASS: split playback, priority, fallback, stop/highlights, hold recording, hidden buttons, scroll cancellation and navigation');
})().catch(e=>{console.error(e);process.exitCode=1});


