const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const {JSDOM}=require('jsdom');const {indexedDB}=require('fake-indexeddb');
const root=path.join(__dirname,'..');const study=require('../study.js');
assert(study.containsWord('He persuaded her.',{en:'to persuade',stem:'persuade'}));
assert(!study.containsWord('She is unreliable.',{en:'reliable',stem:'reliable'}));
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 Object.entries(seed).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=indexedDB;w.confirm=()=>true;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','practice-stories.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','grammar.js','app.js'])require('node:vm').runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q);return {dom,w,$,click:q=>$(q).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
(async()=>{
 const a=app({wf_progress:JSON.stringify({attempt:'known',maintain:'learning'})});
 assert.equal(a.$('#nReview').textContent,'2');assert(a.w.localStorage.getItem('wf_progress_before_fsrs'));
 a.click('[data-go="review"]');a.click('#review .favorite');
 assert.deepEqual(JSON.parse(a.w.localStorage.getItem('wf_favorites')),['attempt']);
 a.click('[data-go="blocks"]');a.click('[data-pick="0"]');a.click('[data-pick="1"]');
 assert.equal(a.$('#nReview').textContent,'1'); // My words only
 a.click('[data-pick="0"]');assert.equal(a.$('#nReview').textContent,'2'); // no duplicates
 a.$('#wfCloud').open=true;a.click('#resetBtn');a.click('#sCancel');assert.equal(a.$('#nReview').textContent,'2');
 a.click('[data-go="review"]');
 a.click('#review .card-edit');a.click('#menuEditCard');a.$('#eDef').value='A locally edited definition';a.click('#sSave');
 assert.match(a.w.localStorage.getItem('wf_user_words'),/locally edited/);
 a.click('[data-go="free"]');a.click('#writeNew');
 const ta=a.$('#writeText');ta.value='I attempted to maintain a conversation.';ta.dispatchEvent(new a.w.Event('input'));
 assert.equal(a.$('#writeFinish').disabled,false); // only 2 familiar words
 const draft=a.snapshot();
 const b=app(draft);assert.equal(b.$('#writeText').value,ta.value);b.click('[data-go="review"]');assert.match(b.$('#review .def').textContent,/locally edited/);
 b.click('[data-go="free"]');b.click('#writeFinish');assert.equal(JSON.parse(b.w.localStorage.getItem('wf_stories')).length,1);b.click('#stSettings');b.$('#stFilter').value='mine';b.$('#stFilter').dispatchEvent(new b.w.Event('change'));assert.match(b.$('#stText').textContent,/attempted to maintain/);assert(!b.$('#stListen').disabled);b.$('#stFilter').value='generated';b.$('#stFilter').dispatchEvent(new b.w.Event('change'));b.click('#sCancel');
 require('node:vm').runInContext("PROG.persuade=WFStudy.read('learning');renderStory()",b.dom.getInternalVMContext());b.$('#stText .sw').click();const before=b.w.localStorage.getItem('wf_progress');b.$('#wpanel .wtr').click();assert.equal(b.w.localStorage.getItem('wf_progress'),before);
 b.click('.story-forgot');assert.equal(JSON.parse(b.w.localStorage.getItem('wf_progress')).attempt.history.at(-1).rating,1);
 await require('node:vm').runInContext('WFAudio.put("w:attempt",new Blob(["test"],{type:"audio/webm"}))',b.dom.getInternalVMContext());
 const c=app(b.snapshot());await new Promise(r=>setTimeout(r,30));assert.equal(c.$('#cnt').textContent,'1');
 c.$('#wfCloud').open=true;c.click('#resetBtn');c.click('#confirmReset');assert.equal(c.$('#nReview').textContent,'0');assert.equal(c.$('#cnt').textContent,'1');assert(c.w.localStorage.getItem('wf_user_words'));assert(c.w.localStorage.getItem('wf_favorites'));assert(c.w.localStorage.getItem('wf_stories'));
 // Disabled storage must not report successful updates.
 const d=app();d.w.Storage.prototype.setItem=()=>{throw new Error('quota')};d.click('[data-go="learn"]');d.click('#learn .favorite');assert.equal(d.$('#learn .favorite').getAttribute('aria-pressed'),'false');
 // UI: 10 illustrated words, keyboard animation, no duplicate ratings, back shortcut and persisted chrome.
 const u=app();const evaluate=code=>require('node:vm').runInContext(code,u.dom.getInternalVMContext());
 assert.equal(evaluate('W.length'),10);assert.equal(evaluate('Object.keys(WORD_ART).length'),10);
 for(const src of evaluate('Object.values(WORD_ART)'))assert(fs.existsSync(path.join(root,src)));
 u.click('[data-go="learn"]');assert(u.$('#learn .art img'));
 assert(u.$('#learn .word-playall'));assert(u.$('#learn .trword'));assert(u.$('#learn .word-title .word-label .trword'));assert(u.$('#learn .word-title .word-actions > .word-playall:last-child'));assert(u.$('#learn .word-title .word-actions .rbox'));assert(u.$('#learn .trdef'));assert(u.$('#learn .def-translation'));
 assert.match(u.$('#learn .card-meta').textContent,/New/);
 const firstCard=evaluate("cardHTML(W.find(w=>w.id==='attempt'),'learn')");assert(firstCard.includes('I already know it'));assert(firstCard.includes('Start learning'));
 assert(!u.$('#learn .study-title')||u.w.getComputedStyle(u.$('#learn .study-title')).display==='none');
 assert(u.$('#learn .art').compareDocumentPosition(u.$('#learn .wordblock')) & 4);
 assert(u.$('#learn .wordblock').compareDocumentPosition(u.$('#learn .defrow')) & 4);
 assert.equal(u.$('#learn .top'),null);assert.equal(u.$('#review .top'),null);assert(u.$('#home .langToggle'));
 u.click('#learn .card-edit');u.click('#menuAudio');u.$('#kokoroVoice').value='af_heart';u.$('#kokoroVoice').dispatchEvent(new u.w.Event('input'));u.click('#audioClose');u.click('#menuEditCard');u.click('#sCancel');assert.equal(JSON.parse(u.w.localStorage.getItem('wf_audio_settings')).kokoroVoice,'af_heart');
 const key=(key,extra={})=>u.w.document.dispatchEvent(new u.w.KeyboardEvent('keydown',{key,bubbles:true,...extra}));
 key('ArrowLeft');assert(u.$('#learn .wc').classList.contains('leaving'));
 key('ArrowLeft');await new Promise(r=>setTimeout(r,430));assert.equal(evaluate('NAV.learn.cur().id'),'maintain');
 const saved=u.w.localStorage.getItem('wf_progress');key('ArrowLeft',{shiftKey:true});assert.equal(evaluate('NAV.learn.cur().id'),'attempt');assert.equal(u.w.localStorage.getItem('wf_progress'),saved);
 assert.equal(u.$('.settingsFold'),null);assert.equal(u.$('#hideHomeControls'),null);
 const v=app({...u.snapshot(),wf_hide_home_controls:'true',wf_chrome_closed:'true'});assert(v.$('#home .langToggle'));assert(v.$('#home .themeToggle'));assert(!v.$('#home').classList.contains('hide-home-controls'));
 // Drive commands reveal and speak the answer once without grading or spending guesses.
 let recognizer,spoken=[],nextAudio;v.w.SpeechRecognition=class{constructor(){recognizer=this}start(){}abort(){this.onend?.()}};
 const ctx=v.dom.getInternalVMContext();v.w.captureSpeech=(text,options)=>{spoken.push(text);nextAudio=options.onend};
 require('node:vm').runInContext('WFSpeech.play=captureSpeech',ctx);
 require('node:vm').runInContext("PROG.maintain=WFStudy.read('learning');PROG.persuade=WFStudy.read('learning');storeJSON('wf_drive_session',{ids:['attempt','maintain','persuade'],k:0})",ctx);v.click('[data-go="free"]');v.click('#drvBtn');assert.equal(spoken.at(-1),'Next word.');nextAudio();nextAudio();
 const progressBefore=v.w.localStorage.getItem('wf_progress');const firstRecognizer=recognizer;
 firstRecognizer.onresult({results:[[{transcript:"I don’t know."}]]});
 assert.equal(spoken.at(-1),'attempt');assert.match(v.$('#ddef').textContent,/to attempt/);assert.equal(v.w.localStorage.getItem('wf_progress'),progressBefore);
 const n=spoken.length;firstRecognizer.onresult({results:[[{transcript:'pass'}]]});assert.equal(spoken.length,n);
 nextAudio();nextAudio();nextAudio();nextAudio();nextAudio();recognizer.onresult({results:[[{transcript:'PASS!'}]]});assert.equal(spoken.at(-1),'maintain');
 assert.equal(require('node:vm').runInContext('isDrivePass("compass")',ctx),false);
 assert.equal(require('node:vm').runInContext('isDrivePass("I do not know")',ctx),true);assert.equal(require('node:vm').runInContext('driveMatches("The word is look after", "look after")',ctx),true);assert.equal(require('node:vm').runInContext('driveMatches("look at", "look after")',ctx),false);
 nextAudio();nextAudio();nextAudio();nextAudio();nextAudio();recognizer.onresult({results:[[{transcript:'persuade'}]]});assert.equal(spoken.at(-1),'Correct!');nextAudio();assert.equal(spoken.at(-1),'persuade');nextAudio();assert.equal(spoken.at(-1),'For example.');nextAudio();assert.equal(spoken.at(-1),require('node:vm').runInContext("drv.cardChoice.example.text",ctx));
 v.click('#drvBtn');const stopped=spoken.length;recognizer.onresult({results:[[{transcript:'pass'}]]});assert.equal(spoken.length,stopped);

 // Preferences, priority entry, keyboard continuation and personal voice fallback.
 const z=app();const ze=code=>require('node:vm').runInContext(code,z.dom.getInternalVMContext());
 z.click('[data-go="learn"]');assert(z.$('#learn .word-heading .rbox .vplay'));assert.match(z.$('#lprev').title,/Shift/);
 z.click('#learn .card-edit');z.click('#menuSettings');assert.equal(z.$('#sheet [data-hints]'),null);z.click('#settingsDone');z.click('#menuEditCard');z.click('#sCancel');assert.equal(z.w.document.documentElement.dataset.hints,'all');
 z.click('#learn .card-edit');z.click('#menuAudio');assert.equal(z.$('#audioSpeed'),null);assert.equal(z.w.document.querySelectorAll('[data-speed]').length,6);z.click('[data-speed="2"]');z.click('#audioMine');z.click('#audioClose');z.click('#menuEditCard');z.click('#sCancel');assert.equal(ze('WFSpeech.settings().speed'),2);assert.equal(ze('WFSpeech.settings().myVoice'),true);
 let chosen;z.w.capture=(text,options)=>chosen={text,...options};ze('WFSpeech.play=capture;REC["w:attempt"]="blob:own";REC["w:attempt:c"]="orig";playFor("w:attempt","attempt")');assert.equal(chosen.src,'blob:own');assert.equal(chosen.recording,true);ze('playFor("w:maintain","maintain")');assert.equal(chosen.recording,false);
 z.click('[data-go="blocks"]');z.click('[data-exp="0"]');assert.equal(z.$('#blocksTitle').textContent,ze('t("blockNames")[0]'));assert(z.$('[data-vocab-word="maintain"]'));z.click('[data-vocab-word="maintain"]');assert(z.$('#wiStudy'));assert(z.$('#wiEdit'));z.click('#sCancel');z.click('#vocabBack');assert.equal(ze('VOCAB_BLOCK'),null);z.click('[data-exp="0"]');const prog=z.w.localStorage.getItem('wf_progress');z.click('[data-next="maintain"]');assert.equal(z.$('.scr.on').id,'blocks');assert.equal(ze('status(W[1])'),'next');z.click('[data-w="maintain"]');assert.equal(z.$('.scr.on').id,'learn');assert.equal(ze('NAV.learn.cur().id'),'maintain');assert.equal(z.w.localStorage.getItem('wf_progress'),prog);
 const k=app({wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'})});k.w.matchMedia=()=>({matches:true});k.click('[data-go="review"]');await new Promise(r=>setTimeout(r,10));assert.equal(k.w.document.activeElement,k.$('#review .kbinput'));
 k.$('#review .defplay').focus();k.w.document.dispatchEvent(new k.w.KeyboardEvent('keydown',{key:'a',bubbles:true}));assert.equal(k.$('#review .kbinput').value,'a');assert.equal(k.w.document.activeElement,k.$('#review .kbinput'));
 k.click('#review .showbtn');k.$('#review .nx').click();await new Promise(r=>setTimeout(r,30));k.$('#review .kbinput').focus();k.w.document.dispatchEvent(new k.w.KeyboardEvent('keydown',{key:'ArrowLeft',shiftKey:true,bubbles:true}));assert.equal(require('node:vm').runInContext('NAV.review.cur().id',k.dom.getInternalVMContext()),'attempt');
 const fresh=app();fresh.click('[data-go="learn"]');require('node:vm').runInContext("setStatus(W[0],'learn')",fresh.dom.getInternalVMContext());fresh.click('[data-go="free"]');assert.match(fresh.$('#writeWords').textContent,/attempt/);assert.match(fresh.$('#writeAvailable').textContent,/1/);fresh.$('#writeText').value='My draft';fresh.$('#writeText').dispatchEvent(new fresh.w.Event('input'));fresh.click('[data-go="home"]');fresh.click('[data-go="free"]');assert.equal(fresh.$('#writeText').value,'My draft');
 const aud=app();const ae=code=>require('node:vm').runInContext(code,aud.dom.getInternalVMContext());let lines=[],endAudio;
 aud.w.captureAudio=(text,options)=>{lines.push(text);endAudio=options.onend};ae('WFSpeech.play=captureAudio');
 const press=(key,code,extra={})=>aud.w.document.dispatchEvent(new aud.w.KeyboardEvent('keydown',{key,code,bubbles:true,cancelable:true,...extra}));
 aud.click('[data-go="learn"]');await new Promise(r=>setTimeout(r,5));assert.equal(lines.at(-1),'attempt');
 press(' ','Space');assert.equal(lines.at(-1),ae('W[0].def'));press(' ','Space');assert.equal(lines.at(-1),ae("W[0].ex[0].slice(0,3).join('')"));press(' ','Space');assert.equal(lines.at(-1),ae("W[0].ex[1].slice(0,3).join('')"));press(' ','Space');assert.equal(lines.at(-1),'attempt');press(' ','Space',{ctrlKey:true});assert.equal(lines.at(-1),'attempt');
 ae('WFSpeech.configure({learnDefinition:true,playAllPauseMs:0})');aud.click('[data-go="learn"]');await new Promise(r=>setTimeout(r,5));assert.equal(lines.at(-1),'attempt');endAudio();await new Promise(r=>setTimeout(r,20));assert.equal(lines.at(-1),ae('W[0].def'));   // the parts of a sequence are separated by the Play all pause (0.6 s by default)
 let trackStopped=0,micTrack;Object.defineProperty(aud.w.navigator,'mediaDevices',{value:{getUserMedia:async()=>{micTrack=new aud.w.EventTarget();Object.assign(micTrack,{kind:'audio',readyState:'live',enabled:true,stop(){this.readyState='ended';trackStopped++}});return {getTracks:()=>[micTrack]}}}});
 aud.w.MediaRecorder=class{constructor(){this.state='inactive';this.mimeType='audio/webm'}start(){this.state='recording'}stop(){this.state='inactive';this.ondataavailable?.({data:new aud.w.Blob(['voice'])});this.onstop?.()}};
 press(' ','Space',{shiftKey:true});await new Promise(r=>setTimeout(r,5));assert(aud.$('#learn .defaudio .vrec').classList.contains('on'));press(' ','Space',{shiftKey:true});await new Promise(r=>setTimeout(r,20));assert.equal(ae('!!REC["d:attempt"]'),true);assert.equal(micTrack.enabled,false);assert.equal(trackStopped,0);
 ae("setStatus(W[0],'learn');PROG.attempt.card.due=new Date(Date.now()-1000).toISOString()");aud.click('[data-go="review"]');await new Promise(r=>setTimeout(r,5));assert.equal(lines.at(-1),ae('W[0].def'));aud.w.document.activeElement.blur();press(' ','Space');assert.equal(lines.at(-1),ae('W[0].def'));press('!','Digit1',{shiftKey:true});assert.equal(ae('PROG.attempt.history.length'),0);
 aud.click('#review .showbtn');assert.equal(lines.at(-1),'attempt');press(' ','Space');assert.equal(lines.at(-1),ae('W[0].def'));press('@','Digit2',{shiftKey:true});await new Promise(r=>setTimeout(r,430));assert.equal(ae('PROG.attempt.history.at(-1).rating'),3);
 // Continue audio does not restart a playing clip or replay completed parts.
 {
 const cont=app({wf_audio_settings:JSON.stringify({autoplayLevel:'off',playAllPauseMs:0})}),ce=code=>require('node:vm').runInContext(code,cont.dom.getInternalVMContext());
 const heard=[];let clip=null,doneClip=null;cont.w.mockPlay=(text,opt)=>{heard.push(text);clip={key:opt.key,recording:!!opt.recording};doneClip=()=>{clip=null;opt.onend?.()}};cont.w.mockCurrent=()=>clip;cont.w.mockStop=()=>{clip=null};
 ce('WFSpeech.play=mockPlay;WFSpeech.current=mockCurrent;WFSpeech.stop=mockStop');
 cont.click('[data-go="learn"]');await new Promise(r=>setTimeout(r,10));assert.match(cont.$('#learn .playall').textContent,/Continue audio/);
 cont.click('#learn .definition-play');assert.equal(heard.length,1);cont.click('#learn .playall');assert.equal(heard.length,1);doneClip();await new Promise(r=>setTimeout(r,15));assert.equal(heard.at(-1),ce("W[0].ex[0].slice(0,3).join('')"));doneClip();await new Promise(r=>setTimeout(r,15));assert.equal(heard.at(-1),ce("W[0].ex[1].slice(0,3).join('')"));doneClip();assert.match(cont.$('#learn .playall').textContent,/Replay audio/);
 cont.click('#learn .definition-play');doneClip();const countBefore=heard.length;cont.click('#learn .playall');assert.equal(heard.length,countBefore+1);assert.equal(heard.at(-1),ce("W[0].ex[0].slice(0,3).join('')"));cont.click('#learn .playall');assert.equal(clip,null);
 const ownPanel=cont.$('#learn .own-example');assert(cont.$('#learn .learn-entry').compareDocumentPosition(ownPanel)&4);assert(!ownPanel.open&&ownPanel.hidden);cont.$('#learn .learn-input').value='attempt';cont.click('#learn .learn-check');assert(!ownPanel.hidden);
 cont.click('[data-go="home"]');cont.click('#settingsBtn');let pref=cont.$('#ownExampleVisibility');pref.value='expanded';pref.dispatchEvent(new cont.w.Event('change'));assert(ownPanel.open);pref.value='hidden';pref.dispatchEvent(new cont.w.Event('change'));assert(ownPanel.hidden);assert.equal(JSON.parse(cont.w.localStorage.getItem('wf_own_example_visibility')),'hidden');pref.value='collapsed';pref.dispatchEvent(new cont.w.Event('change'));assert(!ownPanel.open&&!ownPanel.hidden);cont.click('#settingsDone');cont.dom.window.close();
 }
 // Focus follows a successful recall only when the personal example is expanded.
 {
  for(const mode of ['learn','review']){
   for(const visibility of ['expanded','collapsed','hidden']){
    const seed={wf_own_example_visibility:JSON.stringify(visibility),wf_audio_settings:JSON.stringify({autoplayLevel:'off'})};
    if(mode==='review')seed.wf_progress=JSON.stringify({attempt:'learning'});
    const focusApp=app(seed),root=()=>focusApp.$('#'+mode+' .wc');
    focusApp.click('[data-go="'+mode+'"]');
    const input=root().querySelector(mode==='learn'?'.learn-input':'.kbinput'),check=root().querySelector(mode==='learn'?'.learn-check':'.kbcheck'),own=root().querySelector('.own-example'),example=own.querySelector('.own-example-text');
    input.focus();input.value='wrong';input.dispatchEvent(new focusApp.w.Event('input',{bubbles:true}));check.click();assert.notEqual(focusApp.w.document.activeElement,example);
    input.value='attempt';input.dispatchEvent(new focusApp.w.Event('input',{bubbles:true}));check.click();
    if(visibility==='expanded'){assert(own.open);assert.equal(focusApp.w.document.activeElement,example)}
    else{await new Promise(r=>setTimeout(r,370));assert.notEqual(focusApp.w.document.activeElement,example);focusApp.w.document.dispatchEvent(new focusApp.w.KeyboardEvent('keydown',{key:' ',code:'Space',altKey:true,bubbles:true,cancelable:true}));if(visibility==='collapsed'){assert(own.open);assert.equal(focusApp.w.document.activeElement,example)}else{assert(own.hidden);assert.notEqual(focusApp.w.document.activeElement,example)}}
    focusApp.dom.window.close();
   }
  }
  const shown=app({wf_own_example_visibility:'"expanded"',wf_progress:JSON.stringify({attempt:'learning'})});shown.click('[data-go="review"]');shown.click('#review .showbtn');assert.notEqual(shown.w.document.activeElement,shown.$('#review .own-example-text'));shown.dom.window.close();
 }
 const mem=app();const me=code=>require('node:vm').runInContext(code,mem.dom.getInternalVMContext());mem.click('[data-go="learn"]');const untouched=mem.w.localStorage.getItem('wf_progress');
 const heardCorrect=[];mem.w.heardCorrect=heardCorrect;me('WFSpeech.configure({autoplayLevel:"off"});WFSpeech.play=(text)=>heardCorrect.push(text)');
 const memory=mem.$('#learn .learn-input');memory.value='atte';memory.dispatchEvent(new mem.w.Event('input'));assert(mem.$('#learn .wc').classList.contains('practicing'));mem.click('#learn .learn-check');assert(mem.$('#learn .wc').classList.contains('practicing'));assert(mem.$('#learn .own-example').hidden);assert.equal(mem.w.localStorage.getItem('wf_progress'),untouched);
 memory.value='attempt';memory.dispatchEvent(new mem.w.Event('input'));memory.dispatchEvent(new mem.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));assert(!mem.$('#learn .wc').classList.contains('practicing'));assert.deepEqual(heardCorrect,[],'Off is silent after correct Learn recall');assert(!mem.$('#learn .own-example').hidden);assert.equal(mem.w.localStorage.getItem('wf_progress'),untouched);
 mem.$('#learn .nx.g').click();await new Promise(r=>setTimeout(r,430));assert.equal(me('PROG.attempt.history.length'),0);assert.equal(mem.$('#learn .learn-input').value,'');
 memory.value='a';memory.dispatchEvent(new mem.w.Event('input'));memory.dispatchEvent(new mem.w.KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,bubbles:true}));
 const currentMemory=mem.$('#learn .learn-input');currentMemory.value='ma';currentMemory.dispatchEvent(new mem.w.Event('input'));currentMemory.dispatchEvent(new mem.w.KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,bubbles:true}));assert.equal(currentMemory.value,'ma');assert.match(mem.$('#learn .learn-hint').textContent,/mai/);assert(mem.$('#learn .wc').classList.contains('practicing'));currentMemory.value='';currentMemory.dispatchEvent(new mem.w.Event('input'));assert(!mem.$('#learn .wc').classList.contains('practicing'));assert.equal(me('PROG.attempt.history.length'),0);
 const nextApp=app();const ne=code=>require('node:vm').runInContext(code,nextApp.dom.getInternalVMContext());nextApp.click('[data-go="blocks"]');nextApp.click('[data-exp="0"]');nextApp.click('[data-next="maintain"]');assert.equal(ne('status(W[1])'),'next');assert.equal(ne('state(W[1]).seen'),false);nextApp.click('[data-next="maintain"]');assert.equal(ne('status(W[1])'),'new');nextApp.click('[data-next="maintain"]');nextApp.click('[data-w="maintain"]');assert.equal(ne('NAV.learn.cur().id'),'maintain');nextApp.$('#learn .nx.g').click();await new Promise(r=>setTimeout(r,430));assert(!JSON.parse(nextApp.w.localStorage.getItem('wf_next')).includes('maintain'));assert.equal(ne('status(W[1])'),'learning');
 const soundReview=app({wf_progress:JSON.stringify({attempt:'learning'}),wf_audio_settings:JSON.stringify({autoplay:false})});const reviewSounds=[];soundReview.w.reviewSounds=reviewSounds;
 const sre=code=>require('node:vm').runInContext(code,soundReview.dom.getInternalVMContext());
 sre('WFSpeech.configure({autoplayLevel:"off"});WFSpeech.play=(text)=>reviewSounds.push(text)');
 soundReview.click('[data-go="review"]');await new Promise(r=>setTimeout(r,10));assert.equal(reviewSounds.length,0);
 soundReview.$('#review .kbinput').value='attempt';soundReview.click('#review .kbcheck');await new Promise(r=>setTimeout(r,400));assert.deepEqual(reviewSounds,[],'Off is silent after correct Review recall');soundReview.click('#review .word-play');assert.deepEqual(reviewSounds,['attempt'],'Manual audio remains available in Off');soundReview.dom.window.close();
 // Correct recall respects the Learn autoplay level, while Show word does not unlock My example in Learn.
 for(const mode of ['learn','review']){
  const test=app({wf_progress:JSON.stringify({attempt:'learning'}),wf_audio_settings:JSON.stringify({autoplayLevel:'all',playAllPauseMs:0})}),heard=[];let endClip;
  test.w.captureClip=(text,opt)=>{heard.push(text);endClip=opt.onend};test.dom.getInternalVMContext();const ev=s=>require('node:vm').runInContext(s,test.dom.getInternalVMContext());ev('WFSpeech.play=captureClip');test.click('[data-go="'+mode+'"]');await new Promise(r=>setTimeout(r,20));
  const root=test.$('#'+mode+' .wc'),input=root.querySelector(mode==='learn'?'.learn-input':'.kbinput'),word=ev('NAV.'+mode+'.cur().stem');
  if(mode==='learn'){assert(root.querySelector('.own-example').hidden);input.value='wrong';input.dispatchEvent(new test.w.Event('input'));test.click('#learn .learn-show');assert(root.querySelector('.own-example').hidden)}
  heard.length=0;input.value=word;input.dispatchEvent(new test.w.Event('input'));test.click('#'+mode+(mode==='learn'?' .learn-check':' .kbcheck'));await new Promise(r=>setTimeout(r,400));assert.deepEqual(heard,[word]);endClip?.();await new Promise(r=>setTimeout(r,20));assert.deepEqual(heard,mode==='learn'?[word,ev('NAV.learn.cur().def')]:[word]);assert(!root.querySelector('.own-example').hidden);test.click('#'+mode+' .try-again');if(mode==='learn')assert(root.querySelector('.own-example').hidden);test.dom.window.close();
 }
 const filtered=app({wf_blocks:'[0]',wf_next:'["reliable"]'}),fe=code=>require('node:vm').runInContext(code,filtered.dom.getInternalVMContext());assert(!fe("queueFor('learn').some(w=>w.id==='reliable')"),'priority words outside selected blocks must not leak into Learn');
 const addNext=app({wf_blocks:'[0]',wf_next:'[]'}),addNextEval=code=>require('node:vm').runInContext(code,addNext.dom.getInternalVMContext());addNext.click('[data-go="blocks"]');addNext.$('#bSearch').value='reliable';addNext.$('#bSearch').dispatchEvent(new addNext.w.Event('input'));assert(addNext.$('.search-hit [data-next="reliable"]'));addNext.click('.search-hit [data-next="reliable"]');assert(addNextEval('SEL.has(1)'));assert(addNextEval("queueFor('learn').some(w=>w.id==='reliable')"));addNext.$('#bSearch').value='';addNext.$('#bSearch').dispatchEvent(new addNext.w.Event('input'));addNext.click('[data-pick="1"]');addNext.click('[data-go="learn"]');assert.notEqual(addNextEval('NAV.learn.cur()?.id'),'reliable');
 const revisit=app(),re=code=>require('node:vm').runInContext(code,revisit.dom.getInternalVMContext());revisit.click('[data-go="learn"]');revisit.click('#learn .nx');await new Promise(r=>setTimeout(r,430));revisit.click('#lprev');assert.equal(revisit.$('#learn .nx').textContent.replace(/\s+/g,' ').trim(),'I already know it');assert.equal(revisit.$('#learn .nx.g').textContent,'Start learning');revisit.click('#learn .nx.g');assert.equal(revisit.$('#learn .stampR').style.opacity,'1');assert.equal(revisit.$('#learn .stampR').textContent,'Start learning');assert.notEqual(revisit.$('#learn .stampL').style.opacity,'1');await new Promise(r=>setTimeout(r,430));assert.equal(re('PROG.attempt.deferredUntil'),undefined);assert.equal(re('PROG.attempt.history.length'),0);assert.equal(re('PROG.attempt.card.reps'),0);assert(re('WFStudy.isDue(PROG.attempt)'));
 // Review back is a fresh recall; replacing a grade uses the pre-review FSRS state.
 {
 const fresh=app({wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'}),wf_audio_settings:JSON.stringify({autoplayLevel:'off'})});
 const e=code=>require('node:vm').runInContext(code,fresh.dom.getInternalVMContext());
 fresh.click('[data-go="review"]');const id=e('NAV.review.cur().id');
 const before=JSON.parse(JSON.stringify(e('PROG[NAV.review.cur().id]')));
 fresh.click('#review .showbtn');fresh.click('#review [data-grade="easy"]');await new Promise(r=>setTimeout(r,430));
 const first=JSON.parse(fresh.w.localStorage.getItem('wf_progress'))[id];
 fresh.click('#rprev');assert.equal(e('NAV.review.cur().id'),id);assert(!fresh.$('#review .wc').classList.contains('open'));assert.equal(fresh.$('#review .kbinput').value,'');
 assert.equal(JSON.parse(fresh.w.localStorage.getItem('wf_progress'))[id].history.length,first.history.length);
 const seed=fresh.snapshot();fresh.dom.window.close();const resumed=app(seed);
 resumed.click('[data-go="review"]');assert(!resumed.$('#review .wc').classList.contains('open'));
 resumed.click('#review .showbtn');resumed.click('#review [data-grade="forgot"]');await new Promise(r=>setTimeout(r,430));
 const changed=JSON.parse(resumed.w.localStorage.getItem('wf_progress'))[id];
 assert.equal(changed.history.length,first.history.length);assert.equal(changed.card.reps,first.card.reps);assert.equal(changed.history.at(-1).rating,1);
 const expected=study.rate(before,'forgot',changed.last,{source:'review'});assert.equal(changed.due,expected.due);assert.equal(changed.card.stability,expected.card.stability);
 resumed.dom.window.close();
 }
 // Separate dictation preserves typed text, doesn't save an audio file, and cancels on departure.
 {
 const dct=app({wf_audio_settings:JSON.stringify({autoplayLevel:'off'})}),de=code=>require('node:vm').runInContext(code,dct.dom.getInternalVMContext());
 let recognizer;dct.w.SpeechRecognition=class{constructor(){recognizer=this}start(){}stop(){this.onend?.()}abort(){this.onend?.()}};
 dct.click('[data-go="learn"]');const panel=dct.$('#learn .own-example');assert(panel.hidden);dct.$('#learn .learn-input').value='attempt';dct.click('#learn .learn-check');assert(!panel.hidden);panel.open=true;
 const input=dct.$('#learn .own-example-text');input.value='I think';input.setSelectionRange(7,7);
 const mic=dct.$('#learn .own-example-dictate');assert(mic);assert(mic.querySelector('svg[stroke="currentColor"]'));assert.equal(mic.querySelector('.own-example-dictate-label').textContent,'Dictate');assert.equal(input.style.resize,'none');assert(!dct.$('#learn .own-example-audio'));assert(!dct.$('#learn .own-example-translation-toggle'));mic.click();assert.equal(recognizer.lang,'en-US');assert.equal(mic.querySelector('.own-example-dictate-label').textContent,'Stop');
 recognizer.onresult({results:[[{transcript:'we should attempt it'}]]});assert.equal(input.value,'I think we should attempt it');mic.click();assert.equal(mic.getAttribute('aria-pressed'),'false');assert.equal(mic.querySelector('.own-example-dictate-label').textContent,'Dictate');assert(!dct.$('#learn .own-example-play'));
 const row=dct.$('#learn .card-synonyms');assert(row);assert.match(row.textContent,/Synonyms:/);
 assert.equal(dct.$('#learn .learn-input').getAttribute('spellcheck'),'false');
 dct.click('#settingsBtn');let hints=dct.$('#keyboardHintsToggle');hints.checked=true;hints.dispatchEvent(new dct.w.Event('change'));assert.equal(input.getAttribute('spellcheck'),'true');assert.equal(input.getAttribute('autocorrect'),'on');assert.equal(JSON.parse(dct.w.localStorage.getItem('wf_keyboard_hints')),true);hints.checked=false;hints.dispatchEvent(new dct.w.Event('change'));assert.equal(input.getAttribute('spellcheck'),'false');dct.click('#settingsDone');
 panel.open=true;mic.click();const oldRecognition=recognizer;dct.click('[data-go="home"]');oldRecognition.onresult({results:[[{transcript:'stale result'}]]});assert.notEqual(input.value,'stale result');dct.dom.window.close();
 }
 const own=app({wf_own_examples:JSON.stringify({attempt:{text:'legacy draft',recordedText:'legacy draft'}})}),oe=code=>require('node:vm').runInContext(code,own.dom.getInternalVMContext());own.click('[data-go="learn"]');
 const ownKey=(el,key,extra={})=>el.dispatchEvent(new own.w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...extra}));
 ownKey(own.w.document.body,'m',{code:'KeyM',altKey:true});assert(own.$('#learn .own-example').hidden);assert(!own.$('#learn .own-example').open);own.$('#learn .learn-input').value='attempt';own.click('#learn .learn-check');ownKey(own.w.document.body,'m',{code:'KeyM',altKey:true});assert(own.$('#learn .own-example').open);assert.equal(own.w.document.activeElement,own.$('#learn .own-example-text'));
 // Example field: horizontal arrows perform card actions; Ctrl+arrows remain text editing.
 {
 const arrowApp=app({wf_own_example_visibility:'"expanded"'}),ae=code=>require('node:vm').runInContext(code,arrowApp.dom.getInternalVMContext());
 arrowApp.click('[data-go="learn"]');arrowApp.$('#learn .learn-input').value='attempt';arrowApp.click('#learn .learn-check');
 const input=arrowApp.$('#learn .own-example-text');assert.equal(arrowApp.w.document.activeElement,input);
 ae("window.arrowCalls=[];NAV.learn.left=()=>arrowCalls.push('left');NAV.learn.right=()=>arrowCalls.push('right')");
 const key=(name,extra={})=>{const e=new arrowApp.w.KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true,...extra});input.dispatchEvent(e);return e.defaultPrevented};
 assert(key('ArrowLeft'));assert(key('ArrowRight'));assert(!key('ArrowLeft',{ctrlKey:true}));assert(!key('ArrowUp'));assert.deepEqual(Array.from(ae('arrowCalls')),['left','right']);
 input.value='Unsaved text';arrowApp.w.confirm=()=>false;assert(key('ArrowRight'));assert.equal(ae('arrowCalls.length'),2);arrowApp.w.confirm=()=>true;assert(key('ArrowRight'));assert.equal(ae('arrowCalls.length'),3);
 arrowApp.dom.window.close();
 }
 const ex=()=>own.$('#learn .own-example-text'),state=()=>own.$('#learn .own-example-input-row').dataset.checkState,wait=ms=>new Promise(r=>setTimeout(r,ms));
 assert.equal(ex().value,'');assert(!own.$('.own-example-save'));assert(own.$('#learn .own-example-input-row .own-example-check'));assert(!own.$('#learn .own-example-input-row .own-example-record'));assert(!own.$('#learn .own-example-audio'));assert(!own.$('#learn .own-example-translation-toggle'));assert(!own.$('#learn .own-example-actions .own-example-check'));assert(own.$('#learn .own-example-actions .own-example-add'));assert(own.$('#learn .own-example-actions .own-example-clear'));own.$('.own-example').open=true;assert.equal(state(),'unchecked');
 ex().value='I should to attempt it.';ex().dispatchEvent(new own.w.Event('input'));ownKey(ex(),'Enter');await wait(5);assert.equal(state(),'issues');assert(own.$('#learn .own-example-diff del'));ownKey(ex(),'Enter');await wait(5);assert.equal(ex().value,'I should attempt it.');assert.equal(state(),'ok');assert.match(own.$('#learn .own-example-check-state').textContent,/Basic check/);assert.equal(own.$('#learn .own-example-status').textContent,'');ex().value='I should to attempt it.';ex().dispatchEvent(new own.w.Event('input'));assert.equal(state(),'unchecked');ownKey(ex(),'Enter');await wait(5);assert.equal(state(),'issues');ownKey(ex(),'Enter');await wait(5);assert.equal(state(),'ok');assert(!own.$('#learn .own-example-story'));assert.equal(own.w.localStorage.getItem('wf_stories'),null);
 ex().value='I attempted to solve the problem.';ex().dispatchEvent(new own.w.Event('input'));assert.equal(state(),'unchecked');
 own.click('[data-go="home"]');own.click('[data-go="learn"]');assert.equal(ex().value,'');assert.equal(state(),'unchecked');
 own.w.SpeechRecognition=class{start(){this.onresult?.({results:[[{transcript:'I attempted to solve the problem.'}]]})}stop(){this.onend?.()}abort(){this.onend?.()}};own.click('#learn .own-example-dictate');await wait(5);assert.equal(ex().value,'I attempted to solve the problem.');own.click('#learn .own-example-dictate');await wait(5);
 const count=oe('W[0].ex.length');ownKey(ex(),'Enter',{ctrlKey:true});await wait(50);assert.equal(oe('W[0].ex.length'),count+1);const addedKey=oe('exampleKey(W[0],W[0].ex.length-1)');assert(!(await oe('WFAudio.get('+JSON.stringify(addedKey)+')')));assert.equal(oe('W[0].ex.at(-1)[3]'),'');assert.equal(ex().value,'');assert.equal(state(),'unchecked');
 const savedOwn=JSON.parse(own.w.localStorage.getItem('wf_user_words'));assert.equal(savedOwn.attempt.ex.at(-1).slice(0,3).join(''),'I attempted to solve the problem.');own.w.dispatchEvent(new own.w.Event('pagehide'));
 const deleteBlockApp=app(),de=code=>require('node:vm').runInContext(code,deleteBlockApp.dom.getInternalVMContext());const imported=await de(`WFImports.commit([{id:'anki-delete-test',en:'test',stem:'test',ru:'тест',def:'a test',tr:'',ex:[],image:'',importBlock:'anki-delete-block',importAudio:{},ankiSource:'test.apkg'}],new Map([['anki-delete-block','Anki · Test']]),3)`);deleteBlockApp.w.testImportedCards=imported.cards;de("W.push(...window.testImportedCards);WFImports.register(window.testImportedCards)");de("L.en.blockNames[3]='Anki · Test';L.ru.blockNames[3]='Anki · Test';SEL.add(3);renderBlocks()");deleteBlockApp.click('[data-go="blocks"]');deleteBlockApp.click('[data-exp="3"]');deleteBlockApp.click('[data-delete-block="3"]');await new Promise(r=>setTimeout(r,40));assert.equal(de("W.some(w=>w.id==='anki-delete-test')"),false);assert.equal(de("L.en.blockNames[3]"),'');assert.equal((await de('WFImports.readAll()')).cards.length,0);
 const bulk=app({wf_interface_complexity:'"advanced"'}),be=code=>require('node:vm').runInContext(code,bulk.dom.getInternalVMContext());
 const bulkEnter=q=>bulk.$(q).dispatchEvent(new bulk.w.KeyboardEvent('keydown',{key:'Enter',shiftKey:true,bubbles:true,cancelable:true}));
 bulk.click('[data-go="blocks"]');bulkEnter('[data-exp="2"]');assert(bulk.$('#vocabBulkDelete').hidden);assert(bulk.$('[data-bulk-key="2"]').disabled);
 const importedBulk=await be(`WFImports.commit(['bulk-a','bulk-b','bulk-keep'].map(id=>({id,en:id,stem:id,ru:'тест',def:'test',tr:'',ex:[],image:'',importBlock:id+'-block',importAudio:{},ankiSource:'bulk.apkg'})),new Map([['bulk-a-block','Bulk A'],['bulk-b-block','Bulk B'],['bulk-keep-block','Keep']]),3)`);
 const categories=importedBulk.blocks;bulk.w.testCategories=categories;bulk.w.testBulkCards=importedBulk.cards;be("W.push(...window.testBulkCards);WFImports.register(window.testBulkCards);for(const b of window.testCategories){L.en.blockNames[b.index]=b.name;L.ru.blockNames[b.index]=b.name}FAV.add('bulk-a');renderBlocks()");
 const [one,two,keep]=categories;bulk.click('[data-bulk-key="'+one.index+'"]');bulk.click('[data-bulk-key="'+two.index+'"]');assert.equal(bulk.$('#blocksTitle').textContent,'Selected: 2');assert(!bulk.$('#vocabBulkDelete').hidden);
 bulk.w.confirm=()=>false;await bulk.$('#vocabBulkDelete').onclick();assert.equal(be('VOCAB_SELECTED.size'),2);assert((await be('WFImports.readAll()')).blocks.some(b=>b.index===one.index));
 bulk.w.confirm=()=>true;await bulk.$('#vocabBulkDelete').onclick();const remaining=(await be('WFImports.readAll()')).blocks;assert(!remaining.some(b=>b.index===one.index||b.index===two.index));assert(remaining.some(b=>b.index===keep.index));assert(bulk.$('#vocabBulkDelete').hidden);assert(!be("W.some(w=>w.id==='bulk-a'||w.id==='bulk-b')"));assert(be("W.some(w=>w.id==='bulk-keep')"));assert(!be("FAV.has('bulk-a')"));assert((await be('WFImports.readAll()')).cards.some(w=>w.id==='bulk-keep'));
 bulk.$('#bSearch').value='attempt';bulk.$('#bSearch').dispatchEvent(new bulk.w.Event('input'));bulkEnter('#bResults [data-w="attempt"]');bulk.$('#bSearch').value='maintain';bulk.$('#bSearch').dispatchEvent(new bulk.w.Event('input'));bulk.click('[data-bulk-key="maintain"]');assert.equal(be('VOCAB_SELECTED.size'),2);await bulk.$('#vocabBulkDelete').onclick();assert(!be("W.some(w=>['attempt','maintain'].includes(w.id))"));assert(be("W.some(w=>w.id==='reliable')"));assert.deepEqual(JSON.parse(bulk.w.localStorage.getItem('wf_deleted_words')).sort(),['attempt','maintain']);
 bulk.$('#bSearch').value='';bulk.$('#bSearch').dispatchEvent(new bulk.w.Event('input'));bulk.click('[data-exp="'+keep.index+'"]');bulkEnter('[data-vocab-word="bulk-keep"]');await bulk.$('#vocabBulkDelete').onclick();assert(!be("W.some(w=>w.id==='bulk-keep')"));assert((await be('WFImports.readAll()')).blocks.some(b=>b.index===keep.index));assert.equal(be('VOCAB_BLOCK'),keep.index);bulk.dom.window.close();
 // Parent study checkbox mirrors its children and a swipe reveals Delete without deleting.
 const swipe=app(),se=code=>require('node:vm').runInContext(code,swipe.dom.getInternalVMContext());
 const swipeData=await se(`WFImports.commit(['swipe-one','swipe-two'].map(id=>({id,en:id,stem:id,ru:'',def:'test definition',tr:'',syn:[],ex:[],image:'',importBlock:id+'-block',importAudio:{},ankiSource:'swipe.apkg',ankiDeckName:'Swipe deck::'+id})),new Map([['swipe-one-block','Anki · Swipe deck::First'],['swipe-two-block','Anki · Swipe deck::Second']]),3)`);
 swipe.w.swipeData=swipeData;se("W.push(...window.swipeData.cards);WFImports.register(window.swipeData.cards);for(const b of window.swipeData.blocks){L.en.blockNames[b.index]=b.name;L.ru.blockNames[b.index]=b.name}renderBlocks()");
 const ids=swipeData.cards.map(w=>w.block),selector='[data-study-group="'+ids.join(',')+'"]';
 swipe.click('[data-go="blocks"]');assert.equal(swipe.$(selector).getAttribute('aria-pressed'),'false');swipe.click(selector);
 assert.equal(swipe.$(selector).getAttribute('aria-pressed'),'true');assert(ids.every(i=>JSON.parse(swipe.w.localStorage.getItem('wf_blocks')).includes(i)));
 swipe.click('[data-pick="'+ids[0]+'"]');assert.equal(swipe.$(selector).getAttribute('aria-pressed'),'mixed');swipe.click(selector);assert.equal(swipe.$(selector).getAttribute('aria-pressed'),'true');swipe.click(selector);assert.equal(swipe.$(selector).getAttribute('aria-pressed'),'false');
 const action=swipe.$('[data-swipe-kind="group"][data-swipe-key="'+ids.join(',')+'"]'),row=action.closest('.vocab-swipe');
 function pointer(target,type,x,y){const e=new swipe.w.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y});Object.defineProperty(e,'pointerId',{value:1});target.dispatchEvent(e)}
 pointer(row.querySelector('.vocab-swipe-content'),'pointerdown',160,40);pointer(swipe.w.document,'pointermove',65,42);pointer(swipe.w.document,'pointerup',65,42);
 assert(row.classList.contains('is-open'));assert(se("W.some(w=>w.id==='swipe-one')"));swipe.w.confirm=()=>false;action.click();assert(se("W.some(w=>w.id==='swipe-one')"));
 se('vocabSwipeClickUntil=0');pointer(row.querySelector('.vocab-swipe-content'),'pointerdown',160,40);pointer(swipe.w.document,'pointermove',65,42);pointer(swipe.w.document,'pointerup',65,42);swipe.w.confirm=()=>true;action.click();await new Promise(r=>setTimeout(r,60));
 assert(!se("W.some(w=>w.id==='swipe-one'||w.id==='swipe-two')"));assert(!(await se('WFImports.readAll()')).blocks.some(b=>ids.includes(b.index)));swipe.dom.window.close();
 const empty=app({wf_blocks:'[]'});assert.equal(require('node:vm').runInContext('SEL.size',empty.dom.getInternalVMContext()),0);empty.dom.window.close();

 ne("let p=WFStudy.rate(null,'learn');for(let j=0;j<6;j++)p=WFStudy.rate(p,'good',p.due);PROG.attempt=p");assert.equal(ne('status(W[0])'),'known');assert.equal(ne('WFStudy.successCount(PROG.attempt)'),6);
 const hot=app();const he=code=>require('node:vm').runInContext(code,hot.dom.getInternalVMContext());const hk=(key,code,extra={})=>hot.w.document.dispatchEvent(new hot.w.KeyboardEvent('keydown',{key,code,bubbles:true,cancelable:true,...extra}));hk('1','Digit1',{altKey:true});assert.equal(hot.$('.scr.on').id,'learn');hk(' ','Space',{altKey:true});assert.equal(hot.$('.scr.on').id,'learn');hk(' ','Space',{altKey:true,shiftKey:true});assert.equal(hot.$('.scr.on').id,'review');hk('3','Digit3',{altKey:true});assert.equal(hot.$('.scr.on').id,'free');hk('?','Slash',{shiftKey:true});assert(hot.$('#shortcutDone'));hot.click('#shortcutDone');
 he("setStatus(W[0],'learn');PROG.attempt.card.due=new Date(Date.now()-1000).toISOString()");hk('2','Digit2',{altKey:true});const answer=hot.$('#review .kbinput');answer.focus();answer.dispatchEvent(new hot.w.KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,bubbles:true}));assert.equal(answer.value,'');assert.match(hot.$('#review .helphint').textContent,/a/);assert.match(hot.$('#review .attempts').textContent,/3/);
 const choices=app({wf_progress:JSON.stringify({attempt:'learning'})});const ce=code=>require('node:vm').runInContext(code,choices.dom.getInternalVMContext());choices.click('[data-go="review"]');assert.equal(choices.$('#review .wc').dataset.answer,'type');choices.click('[data-answer="choice"]');assert.equal(choices.w.document.querySelectorAll('#review .answer-choice').length,6);assert.equal(ce('studyInput()'),null);const buttons=[...choices.w.document.querySelectorAll('#review .answer-choice')];assert.equal(new Set(buttons.map(b=>b.textContent.replace(/^\d/,''))).size,6);const wrong=buttons.find(b=>!b.textContent.includes('attempt'));wrong.click();assert(wrong.disabled);assert.match(choices.$('#review .attempts').textContent,/2/);choices.click('[data-answer="choice"]');choices.click('[data-answer="choice"]');assert.match(choices.$('#review .attempts').textContent,/2/);const beforeChoices=choices.w.localStorage.getItem('wf_progress');const correct=buttons.find(b=>b.textContent.includes('attempt'));const num=buttons.indexOf(correct)+1;choices.w.document.dispatchEvent(new choices.w.KeyboardEvent('keydown',{key:String(num),code:'Digit'+num,bubbles:true}));await new Promise(r=>setTimeout(r,400));assert(choices.$('#review .wc').classList.contains('open'));assert.equal(choices.w.localStorage.getItem('wf_progress'),beforeChoices);const resumed=app(choices.snapshot());resumed.click('[data-go="review"]');assert.equal(resumed.$('#review .wc').dataset.answer,'choice');
 aud.w.dispatchEvent(new aud.w.Event('pagehide'));assert(trackStopped>0);
 for(const x of [a,b,c,d,u,v,z,k,fresh,aud,mem,nextApp,filtered,addNext,revisit,own,deleteBlockApp,hot,choices,resumed])x.dom.window.close();
 // Supplied story groups: exact Anki IDs for V2/V3, threshold and own text.
 const storyApp=app(),st=code=>require('node:vm').runInContext(code,storyApp.dom.getInternalVMContext());
 assert.equal(st('WFStoryGroups.reduce((n,g)=>n+g.stories.length,0)'),26);assert.equal(st("WFStoryGroups.filter(g=>g.deck.startsWith('WordFlow')).reduce((n,g)=>n+g.words.length,0)"),200);
 st("const g=WFStoryGroups.find(g=>g.guids);for(let i=0;i<g.words.length;i++){const id='anki-'+Array.from(g.guids[i]).map(c=>c.codePointAt(0).toString(16)).join('-');W.push({id,en:g.words[i],stem:g.words[i],block:0,def:'example',ex:[],syn:[],ankiDeckName:g.deck});if(i<19)PROG[id]=WFStudy.read('learning')}");
 st("storyFilter='generated';renderStory();stI=storyList.findIndex(s=>s.group===g.deck);renderStory()");
 assert(storyApp.$('#stListen').disabled);assert.match(storyApp.$('#storyCoverage').textContent,/19 \/ 20/);
 st("PROG[storyGroupCards(g)[19].id]=WFStudy.read('learning');renderStory()");assert(!storyApp.$('#stListen').disabled);
 assert.equal(storyApp.$('#stDots').children.length,0);assert(storyApp.$('#stDots').hidden);assert(storyApp.$('#stText [data-story-sentence]'));assert(!storyApp.$('#stGenerateAll'));storyApp.click('#stSettings');assert(storyApp.$('#stGenerateAll'));assert(storyApp.$('#stPick'));storyApp.click('#sCancel');
 storyApp.click('#stCorrect');assert(storyApp.$('#stCorrectText'));storyApp.$('#stCorrectText').value='I should to attempt it.';await storyApp.$('#stCheck').onclick();assert(!storyApp.$('#stApplyCorrection').hidden);storyApp.click('#stApplyCorrection');assert.equal(storyApp.$('#stCorrectText').value,'I should attempt it.');storyApp.click('#sCancel');
 storyApp.dom.window.close();
 console.log('PASS: FSRS migration, favorites/dedup, reset cancel/confirm, card persistence, draft/archive, story recall, audio reload, quota errors');
})().catch(e=>{console.error(e);process.exitCode=1});



