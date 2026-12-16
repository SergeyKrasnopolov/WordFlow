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
(async()=>{
 // Definition metadata remains visible, but playback and Kokoro use only the sense text.
 const labels=app();
 const cleaned=raw=>labels.ev('spokenDefinition('+JSON.stringify(raw)+')');
 assert.equal(cleaned('(noun) A place to live.'),'A place to live.');
 assert.equal(cleaned('[verb] To move quickly.'),'To move quickly.');
 assert.equal(cleaned('adjective: Very cold.'),'Very cold.');
 assert.equal(cleaned('(adverb) Quietly. || (noun) A quiet place.'),'Quietly. A quiet place.'); 
 assert.equal(cleaned('A noun is a word.'),'A noun is a word.');
 assert.equal(cleaned('Past participle (V3) of go. Used after have, has, or had. To move somewhere.'),'To move somewhere.');
 assert(labels.ev('displayDefinition("(noun) A place to live.")').includes('definition-form-note'));
 const duplicate=labels.ev('duplicateCardReport([{id:"a",en:"to Walk",block:0},{id:"b",en:"walk",block:1},{id:"c",en:"walked",block:0}])');
 assert.equal(duplicate.duplicateWords,1);assert.equal(duplicate.extraCards,1);assert.equal(duplicate.total,3);
 assert(labels.ev('cardSourceHTML({block:0})').includes('Basic verbs'));
 const merged=labels.ev(`mergeLibraryPlan([{id:'ng',block:4,en:'walk',def:'(verb) Move on foot.',ankiDeckName:'NGSL',ex:[['I ','walk',' home.','','wfmedia:1','ng:ex0']]},{id:'ee',block:3,en:'to walk',def:'To travel on foot.',ankiDeckName:'4000 Essential English Words::1.Book',ex:[['We ','walk',' together.','','wfmedia:2','ee:ex0']]},{id:'v2',block:4,en:'walk',def:'(V2) of walk.'},{id:'v3',block:4,en:'walk',def:'(V3) of walk.'}],null,[])`);
 assert.equal(merged.length,1);assert.equal(merged[0].main.id,'ee');assert.equal(merged[0].next.extraBlocks[0],4);assert.equal(merged[0].next.ex.length,2);assert.equal(merged[0].next.ex[1][4],'wfmedia:1');assert.equal(merged[0].next.mergedIds[0],'ng');

 const seed=(level,finish=false)=>({wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'}),wf_own_example_visibility:JSON.stringify('expanded'),wf_audio_settings:JSON.stringify({autoplayLevel:'off',reviewRevealLevel:level,finishReviewClip:finish,pauseMs:0,playAllPauseMs:0})});
 const enter=async(level,finish=false)=>{const a=app(seed(level,finish));a.click('[data-go="review"]');await wait(15);a.ev('globalThis.__clips=[];WFSpeech.subscribe(c=>{if(c)__clips.push(c.key)})');a.$('#review .kbinput').value=a.ev('NAV.review.cur().stem');a.click('#review .kbcheck');await wait(15);return a};
 const clips=a=>Array.from(a.ev('__clips'));const current=a=>a.ev('WFSpeech.current()?.key');
 for(const [level,kind] of [['word',null],['def','definition'],['first','example'],['off',null]]){
  const a=await enter(level);const root=a.$('#review .wc'),word=root.querySelector('.word-play').dataset.playbackKey;
  if(level==='off'){assert.equal(current(a),undefined);continue}
  assert.equal(current(a),word);const input=root.querySelector('.own-example-text');input.value='My sentence';input.dispatchEvent(new a.w.Event('input',{bubbles:true}));assert.equal(current(a),word,'typing does not stop audio');
  a.players.at(-1).onended();await wait(20);const expected=kind==='definition'?root.querySelector('.definition-play').dataset.playbackKey:kind==='example'?root.querySelector('.example-play').dataset.playbackKey:undefined;
  assert.equal(current(a),expected);assert.deepEqual(clips(a),expected?[word,expected]:[word]);if(expected){a.players.at(-1).onended();await wait(20);assert.equal(current(a),undefined)}
 }
 for(const level of ['examples','all']){
  const a=await enter(level);const root=a.$('#review .wc'),word=root.querySelector('.word-play').dataset.playbackKey;
  const expected=[word,...(level==='all'?[root.querySelector('.definition-play').dataset.playbackKey]:[]),...Array.from(root.querySelectorAll('.example-play'),el=>el.dataset.playbackKey)];
  for(const key of expected){assert.equal(current(a),key,level+' sequence');a.players.at(-1).onended();await wait(20)}
  assert.equal(current(a),undefined);assert.deepEqual(clips(a),expected);
 }
 for(const finish of [false,true]){
  const a=await enter('first',finish);const old=current(a);
  a.ev("WFSpeech.configure({autoplayLevel:'word'})"); // configure stops; replay the same reveal with the saved Review choice
  a.ev("document.querySelector('#review .wc').studyAudio.startRevealed(true)");const clip=a.players.at(-1),done=clip.onended;
  a.click('#review .nx[data-grade="good"]');await wait(450);
  assert.notEqual(a.ev('NAV.review.cur().id'),'attempt');
  if(finish){assert.equal(current(a),old,'only current old clip carries over');done();await wait(20);assert.equal(current(a),'d:'+a.ev('NAV.review.cur().id'),'next card starts after old clip');assert(!clips(a).some(k=>k===a.ev("exampleKey(W.find(w=>w.id==='attempt'),0)")))}
  else{assert.equal(current(a),'d:'+a.ev('NAV.review.cur().id'));done();await wait(20);assert.equal(current(a),'d:'+a.ev('NAV.review.cur().id'),'old callback cannot start queued example')}
 }
 {
  const a=app(seed('all'));a.ev("W.find(w=>w.id==='attempt').def='A first meaning || A second meaning || A third meaning';NAV.review.startWith(W.find(w=>w.id==='attempt'))");a.click('[data-go="review"]');await wait(15);
  const root=a.$('#review .wc'),area=root.querySelector('.definition-play');
  const keys=Array.from(a.ev("definitionParts(NAV.review.cur()).map(p=>p.key)"));assert.equal(new Set(keys).size,3);
  assert(area.querySelector('.aline'));assert.equal(area.dataset.playbackKey,keys[0]);assert.match(area.textContent,/first meaning/);
  root.querySelector('[data-def-next]').click();assert(area.querySelector('.aline'));assert.equal(area.dataset.playbackKey,keys[1]);assert.equal(root.querySelector('.defaudio').dataset.recordingKey,keys[1]);assert.match(area.textContent,/second meaning/);
  a.ev("globalThis.__separate=[];globalThis.__ended=null;WFSpeech.play=(text,opt)=>{__separate.push([text,opt.key]);__ended=opt.onend}");
  area.click();assert.equal(a.ev('__separate.at(-1)[1]'),keys[1]);assert.equal(a.ev('__separate.at(-1)[0]'),'A second meaning');
  root.querySelector('[data-def-next]').click();assert(area.querySelector('.aline'));assert.equal(area.dataset.playbackKey,keys[2]);assert.equal(root.querySelector('.defaudio').dataset.recordingKey,keys[2]);assert(root.querySelector('[data-def-next]').disabled);
  root.querySelector('[data-def-prev]').click();assert.equal(area.dataset.playbackKey,keys[1]);assert(area.querySelector('.aline'));
  a.ev('__separate=[]');a.$('#review .kbinput').value='attempt';a.click('#review .kbcheck');await wait(20);
  const expected=[root.querySelector('.word-play').dataset.playbackKey,...keys,...Array.from(root.querySelectorAll('.example-play'),el=>el.dataset.playbackKey)];
  for(const key of expected){assert.equal(a.ev('__separate.at(-1)[1]'),key);if(keys.includes(key)){assert.equal(area.dataset.playbackKey,key);assert(area.querySelector('.aline'))}a.ev('__ended()');await wait(20)}
  assert.deepEqual(Array.from(a.ev('__separate.map(x=>x[1])')),expected);
 }
 {
  const a=app(seed('off'));a.click('[data-go="review"]');await wait(15);
  a.click('#review .showbtn');const root=a.$('#review .wc'),id=a.ev('NAV.review.cur().id');
  const before=JSON.parse(a.w.localStorage.getItem('wf_progress'))[id];
  const preview=root.querySelector('[data-grade="good"] small').textContent;
  a.click('#review [data-grade="good"]');await wait(330);
  const first=JSON.parse(a.w.localStorage.getItem('wf_progress'))[id];
  a.click('#rprev');assert(!a.$('#review .wc').classList.contains('open'));assert.equal(JSON.parse(a.w.localStorage.getItem('wf_progress'))[id].card.reps,first.card.reps);
  a.click('#review .showbtn');assert.equal(a.$('#review [data-grade="good"] small').textContent,preview);
  a.click('#review [data-grade="good"]');await wait(330);
  const corrected=JSON.parse(a.w.localStorage.getItem('wf_progress'))[id];
  assert.deepEqual(corrected,first);assert.equal(corrected.history.length,before.history.length+1);
 }
 {
  const a=app(seed('off'));a.click('[data-go="review"]');await wait(15);
  const root=a.$('#review .wc'),toggle=root.querySelector('.choosebtn'),input=root.querySelector('.kbinput'),grid=root.querySelector('.answer-choices'),field=root.querySelector('.kbfield');
  assert.equal(toggle.textContent.trim(),'Choose');assert(grid.hidden);assert(!field.hidden);
  input.value='partial';input.dispatchEvent(new a.w.Event('input'));toggle.click();assert.equal(toggle.textContent.trim(),'Type');assert.equal(toggle.getAttribute('aria-label'),'Type');assert.equal(toggle.getAttribute('aria-pressed'),'true');assert(!grid.hidden);assert.equal(grid.querySelectorAll('button').length,6);assert(field.hidden);
  toggle.click();assert.equal(toggle.textContent.trim(),'Choose');assert(grid.hidden);assert(!field.hidden);assert.equal(input.value,'partial');assert.equal(a.w.document.activeElement,input);assert.equal(toggle.getAttribute('aria-pressed'),'false');
 }
 {
  const a=app({wf_audio_settings:JSON.stringify({autoplayLevel:'wordex',playAllPauseMs:0})});a.click('[data-go="learn"]');await wait(15);
  a.ev("globalThis.__clips=[];globalThis.__ended=null;WFSpeech.play=(text,opt)=>{__clips.push(opt.key);__ended=opt.onend}");const root=a.$('#learn .wc');root.querySelector('.learn-input').value=a.ev('NAV.learn.cur().stem');root.querySelector('.learn-check').click();assert.equal(a.ev('__clips[0]'),root.querySelector('.word-play').dataset.playbackKey);a.ev('__ended()');await wait(25);assert.equal(a.ev('__clips[1]'),root.querySelector('.example-play').dataset.playbackKey);
 }
 {
  const progress=Object.fromEntries(['attempt','maintain','persuade','reliable','discover','improve','prepare','notice','share','curious'].map(id=>[id,'learning']));
  const a=app({wf_progress:JSON.stringify(progress),wf_audio_settings:JSON.stringify({autoplayLevel:'off'}),wf_drive_prefs:JSON.stringify({mode:'timer',delay:60,order:'shuffle'}),wf_drive_session:JSON.stringify({ids:['attempt','maintain','curious'],k:1})});
  a.click('[data-go="free"]');a.ev("globalThis.__clips=[];globalThis.__ended=null;WFSpeech.play=(text,opt)=>{__clips.push(text);__ended=opt.onend}");a.click('[data-tab="drive"]');assert.match(a.$('#drvBtn').textContent,/Continue/);a.click('#drvBtn');assert.equal(a.ev('drv.words[drv.k].id'),'maintain');assert(a.ev("(()=>{const w={id:'test',def:'First meaning || Second meaning',ex:[['A ','word','.'],['B ','word','.']]};const x=driveChoice(w,()=>.99);return x.definition.text==='Second meaning'&&x.example.index===1})()"));assert.equal(a.ev('__clips[0]'),'Next word.');a.ev('__ended()');a.ev('__ended()');assert.equal(a.ev('drv.phase'),'wait');a.click('#drvDelayMinus');assert.equal(a.ev('drivePrefs.delay'),59);a.click('#drvDelayPlus');assert.equal(a.ev('drivePrefs.delay'),60);a.click('#drvPause');assert(a.ev('drv.paused'));a.click('#drvPause');assert(!a.ev('drv.paused'));a.ev('driveNext()');assert.equal(a.ev('drv.words[drv.k].id'),'curious');a.click('#drvBtn');a.click('#drvBtn');assert.equal(a.ev('drv.words[drv.k].id'),'curious');a.click('#drvBtn');
  a.click('#practiceBack');a.click('[data-tab="stories"]');const first=a.ev('storyList[stI].id');a.click('#stMarkRead');assert(a.ev('storyRead.has(storyList[stI].id)'));a.click('#stNext');const second=a.ev('storyList[stI].id');assert.notEqual(first,second);a.click('#practiceBack');a.click('[data-tab="stories"]');assert.equal(a.ev('storyList[stI].id'),second);
  a.click('#practiceBack');a.click('[data-tab="write"]');let initial=JSON.parse(a.w.localStorage.getItem('wf_story_draft')).ids;assert.equal(initial.length,6);a.click('#writeNew');let next=JSON.parse(a.w.localStorage.getItem('wf_story_draft')).ids;assert(next.some(id=>!initial.includes(id)));const diff=a.$('#writeDifficulty');diff.value='hard';diff.dispatchEvent(new a.w.Event('change'));assert.equal(JSON.parse(a.w.localStorage.getItem('wf_write_difficulty')),'hard');
  assert.equal(a.ev("cardImage({id:'boat-import',stem:'boat',def:'a vessel for travelling on water',image:''})"),'images/boat.svg');assert.equal(a.ev("cardImage({id:'boat-import',stem:'boat',def:'a vessel for travelling on water',image:'custom.png'})"),'custom.png');assert.equal(a.ev("cardImage({id:'boat-import',stem:'boat',def:'a vessel for travelling on water',image:'',noSuggestedArt:true})"),'');
 }
 {
  const a=app({wf_stories:JSON.stringify([{id:1,text:'I read a book. I liked it.',ids:[]},{id:2,text:'We went home.',ids:[]}]),wf_audio_settings:JSON.stringify({autoplayLevel:'off'})});a.click('[data-go="free"]');a.click('[data-tab="write"]');a.ev("globalThis.__texts=[];globalThis.WFKokoro={ready:()=>true,isBusy:()=>false,eligible:()=>true,hasCached:()=>false,hasAnyCached:()=>false,subscribe:()=>()=>{},generateMissing:async(t)=>{__texts=t},status:()=>({})}");a.ev("document.dispatchEvent(new Event('wf:practice'))");a.click('#writeAudioAll');await wait(20);assert(a.ev('__texts.includes("I read a book. I liked it.")'));assert(a.ev('__texts.includes("We went home.")'));assert.equal(a.ev('storyEngine()'),'kokoro');assert(!a.$('#writeAudioAll').disabled);
  a.ev("globalThis.__deleted=[];WFKokoro.hasAnyCached=()=>true;WFKokoro.deleteAudio=async texts=>{__deleted=texts;return texts.length};window.confirm=()=>true;document.dispatchEvent(new Event('wf:practice'))");const before=a.w.localStorage.getItem('wf_stories');const button=[...a.w.document.querySelectorAll('[data-write-transfer]')].find(b=>b.textContent==='Delete audio'&&b.dataset.writeTransfer==='1');assert(button&&!button.disabled);button.click();await wait(20);assert(a.ev('__deleted.includes(\"I read a book. I liked it.\")'));assert(!a.ev('__deleted.includes(\"We went home.\")'));assert.equal(a.w.localStorage.getItem('wf_stories'),before);
 }
 const a=app(seed('first'));a.ev('openAudioSettings()');const sel=a.$('[data-review-reveal-select]');assert.equal(sel.value,'first');sel.value='def';sel.dispatchEvent(new a.w.Event('change'));assert.equal(a.ev('WFSpeech.settings().reviewRevealLevel'),'def');assert(!a.$('#finishReviewClip').checked);a.$('#finishReviewClip').click();assert.equal(a.ev('WFSpeech.settings().finishReviewClip'),true);
 console.log('PASS: independent Review reveal audio, typing, stop or finish current clip, old queue cancellation, next-card playback and settings');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const d of open)d.window.close()});
