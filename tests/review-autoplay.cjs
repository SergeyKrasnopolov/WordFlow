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
 // A suspended clip is distinct from a deliberate pause. Keep one audio
 // element across real recorded clips, and restore the same example on Back.
 {
  const a=app({wf_progress:JSON.stringify({attempt:{...require('../study.js').deferKnown()},maintain:require('../study.js').deferKnown()}),wf_drive_prefs:JSON.stringify({order:'known'})});
  const hidden=v=>{Object.defineProperty(a.w.document,'hidden',{value:v,configurable:true});a.w.document.dispatchEvent(new a.w.Event('visibilitychange'))};
  hidden(false);a.ev("go('free');showTab('drive');driveStart()");
  const player=a.ev('driveMedia.player'),first=a.$('#drvSentence').textContent;
  assert(first);assert.equal(a.ev('WFSpeech.transport()'),player);
  assert.equal(a.$('#drvTranslation').textContent,a.ev('drv.words[0].ex[drv.cardChoice.example.index][3]'));
  let plays=0;player.play=()=>{plays++;player.paused=false;return Promise.resolve()};
  hidden(true);player.paused=true;hidden(false);assert.equal(plays,1);
  a.click('#drvPause');hidden(true);hidden(false);assert.equal(plays,1);assert(a.ev('drv.paused'));
  a.click('#drvPause');assert(!a.ev('drv.paused'));
  a.click('#drvReplay');assert.equal(a.ev('WFSpeech.current().text'),first);
  const old=player.onended;
  a.click('#drvNext');assert.equal(a.ev('drv.k'),1);assert(a.$('#drvNext').disabled);
  assert.equal(a.ev('WFSpeech.transport()'),player);
  old();assert.equal(a.ev('drv.k'),1);
  a.click('#drvPrev');assert.equal(a.$('#drvSentence').textContent,first);
  const panel=a.$('#drvTranscript');
  panel.onpointerdown({button:0,pointerId:7,clientX:140,clientY:14});
  panel.onpointerup({pointerId:7,clientX:52,clientY:16});assert.equal(a.ev('drv.k'),1);
  hidden(true);a.ev('WFSpeech.stop()');hidden(false);assert(a.ev('WFSpeech.current()'));
  a.w.dispatchEvent(new a.w.Event('pagehide'));a.w.dispatchEvent(new a.w.Event('pageshow'));
  assert(!a.ev('drv.paused'));a.click('#drvPause');
  a.w.dispatchEvent(new a.w.Event('pagehide'));a.w.dispatchEvent(new a.w.Event('pageshow'));
  assert(a.ev('drv.paused'));a.ev('driveStop()');
 }
 // Prefer ready audio, pass explicit sources to the player, and warm the same choices we will use.
 {
  const a=app({wf_audio_settings:JSON.stringify({engine:'kokoro',pauseMs:0})});
  a.ev(`
   globalThis.__generated=[];globalThis.__cache=new Set(['Ready definition']);
   globalThis.WFKokoro={ready:()=>true,cacheKnown:()=>true,isBusy:()=>false,eligible:()=>true,
    hasCached:t=>__cache.has(t),get:async t=>{__generated.push(t);__cache.add(t);return new Blob(['ok'])}};
   globalThis.__item={id:'drive-test',stem:'alpha',en:'alpha',def:'No audio || Ready definition',
    ex:[['','No clip','.'],['','Recorded sentence','.','','ready.mp3']]};
   drivePrefs.order='smart';drivePrefs.mode='timer';
  `);
  assert.equal(a.ev('driveChoice(__item,()=>0).definition.text'),'Ready definition');
  assert.equal(a.ev('driveChoice(__item,()=>0).example.src'),'ready.mp3');
  a.ev('globalThis.WFReading={visible:(w,i)=>i===0}');
  assert.equal(a.ev('driveChoice(__item,()=>0).example.index'),0);
  a.ev(`
   delete window.WFReading;
   drv.on=true;drv.words=[__item,...Array.from({length:14},(_,i)=>({id:'future'+i,def:'Meaning '+i,stem:'future'+i,ex:[['','Example '+i,'.']]}))];
   prepareDriveAhead()
  `);
  for(let n=0;n<60&&!a.ev("__generated.includes('Example 0.')");n++)await wait(50);
  assert(a.ev("__generated.includes('Meaning 0')&&__generated.includes('Example 0.')"));
  assert(!a.ev("__generated.includes('Ready definition')||__generated.includes('Recorded sentence.')"));
  assert.equal(a.ev('drivePlans.size'),11);
  assert(a.ev("drivePlans.get('future0')===drivePlan(drv.words[1])"));
  a.ev('cancelDriveAhead(true);drv.on=false');
  const count=a.ev('__generated.length');await wait(190);assert.equal(a.ev('__generated.length'),count);
  a.ev("WFKokoro.get=()=>new Promise(()=>{});document.querySelector('#drvBox').style.display='block';WFSpeech.play('Uncached test')");
  assert(a.$('#audioGenerationNotice').hidden);
  a.ev("document.querySelector('#drvBox').style.display='none';WFSpeech.play('Uncached test')");
  assert(!a.$('#audioGenerationNotice').hidden);a.ev('WFSpeech.stop()');
 }
 // Drive uses the same controls for headset events and the in-app player.
 {
  const a=app({wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'}),wf_drive_prefs:JSON.stringify({mode:'voice',delay:45})});
  const actions={},session={setActionHandler(k,v){actions[k]=v}};
  Object.defineProperty(a.w.navigator,'mediaSession',{value:session});
  a.w.MediaMetadata=class{constructor(data){Object.assign(this,data)}};
  a.ev("go('free');showTab('drive');globalThis.__finish=null;WFSpeech.play=(t,o)=>__finish=o.onend");
  const hidden=v=>{Object.defineProperty(a.w.document,'hidden',{value:v,configurable:true});a.w.document.dispatchEvent(new a.w.Event('visibilitychange'))};
  hidden(false);a.click('#drvBtn');
  assert.equal(session.playbackState,'playing');assert.match(session.metadata.artist,/1 \/ 2/);
  a.ev('globalThis.__pauses=0;WFSpeech.pause=()=>++__pauses;WFSpeech.resume=()=>true');
  actions.pause();actions.pause();assert.equal(a.ev('__pauses'),1);
  assert.match(a.$('#drvPause').textContent,/Resume/);
  actions.play();assert.equal(session.playbackState,'playing');
  a.ev('__finish();__finish()');assert.equal(a.ev('drv.phase'),'listen');
  const mic=a.ev('drv.rec');hidden(true);
  assert(!a.ev('drv.rec'));assert.equal(a.ev('drv.phase'),'wait');assert(!a.ev('drv.paused'));
  mic.onend();assert.equal(a.ev('drv.phase'),'wait');
  actions.pause();actions.pause();assert(a.ev('drv.paused'));assert.equal(a.ev('drv.timer'),null);
  assert.equal(session.playbackState,'paused');actions.play();actions.play();
  assert(!a.ev('drv.paused'));assert.equal(a.ev('drv.phase'),'wait');
  a.ev('driveWaitAudio.audio.onended()');assert.equal(a.ev('drv.phase'),'speaking');
  assert.equal(a.w.localStorage.getItem('wf_drive_difficulty'),null);
  actions.nexttrack();assert.match(session.metadata.artist,/2 \/ 2/);
  a.ev('__finish();__finish()');assert.equal(a.ev('drv.phase'),'wait');
  actions.pause();hidden(false);actions.previoustrack();assert(a.ev('drv.paused'));
  assert.equal(a.ev('drv.k'),0);actions.play();a.ev('__finish();__finish()');
  assert.equal(a.ev('drv.phase'),'listen');
  const stale=actions.play;actions.stop();stale();assert(!a.ev('drv.on'));
  assert.equal(session.metadata,null);assert.equal(session.playbackState,'none');
  assert(Object.values(actions).every(v=>v===null));assert.equal(a.ev('driveMedia'),null);
 }
 // A stale local session may predate a deferral on this or another device.
 {
  const study=require('../study.js'),known=study.deferKnown(null),seed={
   wf_progress:JSON.stringify({attempt:known,maintain:study.introduce()}),
   wf_session_review:JSON.stringify({ids:['attempt','maintain'],i:0,highWater:0,ui:{open:true,input:'old draft'}})
  };
  const a=app(seed);a.ev("go('review')");
  assert.equal(a.ev('NAV.review.cur().id'),'maintain');
  assert(!a.$('#review .wc.open'),'do not apply stale answer to next word');
  assert.equal(a.ev('PROG.attempt.deferredUntil'),known.deferredUntil);
  assert.deepEqual(JSON.parse(a.w.localStorage.wf_session_review).ids,['maintain']);
  const b=app({...seed,wf_session_review:JSON.stringify({ids:['attempt'],i:0,source:'manual'})});
  b.ev("go('review')");assert.equal(b.ev('NAV.review.cur().id'),'attempt');
  assert(new Set([...b.w.document.querySelectorAll('#review .nx small')].map(n=>n.textContent)).size>1);
 }
 {
  const a=app({wf_daily_goal:'1'});a.ev("go('learn')");const id=a.ev('NAV.learn.cur().id');
  a.click('#learn [data-grade=familiar]');await wait(360);
  assert(JSON.parse(a.w.localStorage.wf_progress)[id].deferredUntil>Date.now());
  a.click('#lprev');a.click('#learn [data-grade=again]');await wait(360);
  const first=JSON.parse(a.w.localStorage.wf_progress)[id];
  assert(!first.deferredUntil&&!first.knownCount&&first.learnPending);
  assert.equal(first.history.length,0);assert.equal(first.card.reps,0);
  assert.equal(a.ev('NAV.learn.cur().id'),id);
  assert.equal(a.ev("queueFor('review').length"),0);
  assert(!a.$('#learn .wc.open'));assert(!a.$('#learn .learn-entry'));
  a.ev('NAV.learn.right()');assert(!a.$('#learn .wc.leaving'));
  a.$('#learn .kbinput').value=a.ev('NAV.learn.cur().stem');a.click('#learn .kbcheck');await wait(420);
  assert(a.$('#learn .wc.open'));assert.equal(a.$('#learn [data-grade=learn]').textContent,'I got it');
  assert.equal(a.$('#learn [data-grade=again]').textContent,'Show again');
  assert.equal(a.$('#learn .stampL').textContent,'I got it');
  assert.equal(a.$('#learn .stampR').textContent,'Show again');
  a.click('#learn [data-grade=again]');await wait(360);
  assert.deepEqual(JSON.parse(a.w.localStorage.wf_progress)[id].history.map(x=>x.rating),[2]);
  const b=app({...a.w.localStorage});b.ev("go('learn')");
  assert.equal(b.ev('NAV.learn.cur().id'),id);assert(!b.$('#learn .wc.open'));
  for(const action of ['again','learn']){
   b.click('#learn .showbtn');b.click('#learn [data-grade='+action+']');await wait(360);
  }
  const done=JSON.parse(b.w.localStorage.wf_progress)[id];
  assert.deepEqual(done.history.map(x=>x.rating),[2,3]);assert(!done.learnPending);
  assert(b.$('#learn .daily-done'));assert.equal(b.ev('dailyCount()'),1);
  b.click('#lprev');b.click('#learn .showbtn');b.click('#learn [data-grade=again]');await wait(360);
  assert.deepEqual(JSON.parse(b.w.localStorage.wf_progress)[id].history.map(x=>x.rating),[2]);
 }
 {
  const study=require('../study.js'),known=study.deferKnown(null,Date.now()-200*86400000);
  const a=app({wf_progress:JSON.stringify({attempt:known,maintain:study.introduce()})});
  a.ev("go('review')");a.click('#review .showbtn');
  assert.match(a.$('#review .review-defer').textContent,/Retire card/);
  assert(!a.$('#review .review-known').open);
  a.click('#review .review-known summary');assert(a.$('#review .review-known').open);
  assert.equal(a.ev('NAV.review.cur().id'),'attempt');
  a.click('#review .review-defer');await wait(360);
  assert(a.ev('learned(W.find(w=>w.id==="attempt"))'));
  assert(!a.ev("queueFor('review').some(w=>w.id==='attempt')"));
  a.click('#rprev');a.click('#review .showbtn');a.click('#review [data-grade=good]');await wait(360);
  assert(!a.ev('PROG.attempt.masteredAt'));assert.equal(a.ev('PROG.attempt.history.length'),1);
 }
 {
  const a=app({wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'})});
  a.ev("go('review');go('home');deferWord(NAV.review.cur());go('review')");
  assert.equal(a.ev('NAV.review.cur().id'),'maintain');
 }
 // Defer is not a fifth FSRS grade. Back can replace it with a real grade.
 {
  const a=app({wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'}),wf_next:'["attempt"]'});
  a.ev("go('review')");a.click('#review .showbtn');
  const label=a.$('#review [data-grade=good] small').textContent;
  assert.equal(a.w.document.querySelectorAll('#review .nx').length,4);
  assert(!a.$('#review .review-known').open);
  a.click('#review .review-known summary');assert(a.$('#review .review-known').open);
  assert.equal(a.ev('NAV.review.cur().id'),'attempt');
  a.click('#review .review-defer');await wait(360);
  const deferred=JSON.parse(a.w.localStorage.wf_progress).attempt;
  assert.equal(deferred.history.length,0);assert(deferred.deferredUntil>Date.now()+170*86400000);
  assert.equal(a.ev('NAV.review.cur().id'),'maintain');
  assert.equal(a.w.localStorage.wf_next,'[]');
  a.click('#rprev');a.click('#review .showbtn');
  assert.equal(a.$('#review [data-grade=good] small').textContent,label);
  a.click('#review [data-grade=good]');await wait(360);
  const restored=JSON.parse(a.w.localStorage.wf_progress).attempt;
  assert(!restored.deferredUntil);assert.equal(restored.history.length,1);
 }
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
 {
  const a=await enter('random'),root=a.$('#review .wc');
  assert.equal(current(a),root.querySelector('.word-play').dataset.playbackKey);
  a.players.at(-1).onended();await wait(20);
  assert(Array.from(root.querySelectorAll('.example-play'),el=>el.dataset.playbackKey).includes(current(a)));
  a.players.at(-1).onended();await wait(20);assert.equal(current(a),undefined);assert.equal(clips(a).length,2)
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
  a.ev("WFSpeech.stop();globalThis.__separate=[];globalThis.__ended=null;WFSpeech.play=(text,opt)=>{__separate.push([text,opt.key]);__ended=opt.onend}");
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
