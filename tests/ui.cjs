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
 {
  const x=app({wf_progress:JSON.stringify({attempt:'learning'})}),{$,ev,click,w}=x;
  click('[data-go="review"]');click('#review .showbtn');
  const box=$('#review .own-example'),field=box.querySelector('textarea');box.open=true;field.focus();field.value='I';
  const key=mods=>field.dispatchEvent(new w.KeyboardEvent('keydown',{key:' ',code:'Space',cancelable:true,bubbles:true,...mods}));
  ev('window.calls=[];speak=value=>calls.push(value);document.querySelector("#review .wc").studyAudio.continueAudio=()=>calls.push("continue")');
  assert(key({}));assert(!key({shiftKey:true}));assert(!key({ctrlKey:true}));
  assert.equal(ev('calls.join(",")'),'I,continue');assert.equal(w.document.activeElement,field);
  ev('translationConsentOK=()=>true;requestTranslation=async()=>"Мой перевод"');
  click('#review [data-add-definition]');
  $('#review .inline-definition-form textarea').value='An attempt';
  click('#review [data-translate-def]');await wait(5);
  assert.equal($('#review .inline-definition-form textarea[lang=ru]').value,'Мой перевод');
  click('#review [data-cancel-def]');click('#review .sentence-star');
  click('[data-go="blocks"]');$('#sentenceFavorites').open=true;await wait(30);
  click('#lineAdd');$('#lineEN').value='I like tea.';click('#lineTranslate');await wait(5);
  assert.equal($('#lineRU').value,'Мой перевод');click('#lineSave');
  assert.equal(w.document.querySelectorAll('.saved-sentence').length,2);
  click('#lineReview');assert($('#lineAnswer').hidden);click('#lineReveal');assert($('#lineAnswer').textContent.includes('I like tea.'));
  const beforeReview=w.localStorage.wf_progress;
  click('#lineAgain');click('#lineReveal');assert(!$('#lineAnswer').textContent.includes('I like tea.'));
  click('#lineGot');click('#lineReveal');click('#lineGot');click('#lineDone');
  assert.equal(w.localStorage.wf_progress,beforeReview);
  x.dom.window.close();
  const y=app();
  y.ev("OWN_EXAMPLE_MODES.learn=false;OWN_EXAMPLE_MODES.review=true;PROG.attempt=WFStudy.learnStep(null,'again',Date.now());NAV.learn.restart();go('learn')");
  assert(y.$('#learn .showbtn'));y.click('#learn .showbtn');y.ev('applyOwnExampleVisibility()');
  assert(y.$('#learn .own-example').hidden);y.dom.window.close();
 }
 // A capitalized display label must use the same lookup key as playback.
 const named=app();
 named.ev(`Object.assign(W[0],{en:'Decker',stem:'decker'});
  window.WFImports={audioFor:(key,text)=>text==='decker'?'blob:original':null,isMedia:()=>false};
  WFSpeech.configure({autoplay:false})`);
 named.click('[data-go="learn"]');
 const label=named.$('#learn .word-play');
 assert(label.textContent.startsWith('Decker'));
 assert.equal(label.audioPart.text,'decker');
 assert.equal(label.dataset.original,'1');
 named.ev('WFImports.audioFor=()=>null;refreshLines()');assert.equal(label.dataset.original,'0');
 named.ev("window.WFKokoro={hasCached:text=>text==='decker'};refreshLines()");
 assert.equal(label.dataset.original,'1');assert.equal(label.dataset.mine,'0');
 named.dom.window.close();
 // One metadata line on the card, no swipe hint row.
 const a=app();a.click('[data-go="learn"]');
 assert.equal(a.w.document.querySelectorAll('#learn .tags').length,0);
 assert.equal(a.$('#learn .schedule'),null);assert.equal(a.$('#learn .recall-count'),null);assert.equal(a.$('#learn .hint'),null);

 assert.equal(a.w.document.querySelectorAll('#learn .nx').length,2);   // the visible choices stay
 const tools=a.$('#learn .card-tools');assert(tools.nextElementSibling.classList.contains('art')||tools.nextElementSibling.classList.contains('wordblock'));

 assert(!tools.querySelector('[data-favorite]'));
 assert(a.$('#learn .study-track #ldaily').parentElement.nextElementSibling.id==='lprev');
 const favorite=a.$('#learn .word-label .word-play + [data-favorite]');
 for(const pressed of ['true','false']){
  favorite.click();assert.equal(favorite.getAttribute('aria-pressed'),pressed);
  assert(favorite.querySelector('svg'));
 }
 // Review: swipe left = Good, swipe right = Hard (never Forgot).
 const seed={wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'})};
 const blocks=app(seed);
 blocks.ev("SEL=new Set([0]);W[0].block=0;W[0].linkedBlocks=[1];toggleStudyBlocks([0])");
 assert.equal(blocks.ev("queueFor('review').length"),2);
 assert.equal(blocks.ev("queueFor('learn').length"),0);
 assert.equal(blocks.$('#nReview').textContent,'2');
 blocks.ev('openSettings()');
 assert(!blocks.$('#reviewSelectedOnly').checked);
 blocks.click('#reviewSelectedOnly');
 assert.equal(blocks.ev("queueFor('review').length"),0);
 assert.equal(blocks.$('#nReview').textContent,'0');
 assert.equal(blocks.w.localStorage.wf_review_selected_only,'true');
 blocks.ev("toggleStudyBlocks([1])");
 assert(blocks.ev("queueFor('review').includes(W[0])"));
 assert.equal(blocks.ev('state(W[0]).seen'),true);
 blocks.click('#reviewSelectedOnly');assert.equal(blocks.ev("queueFor('review').length"),2);
 blocks.dom.window.close();
 const saved={...seed,wf_blocks:'[]',wf_session_review:JSON.stringify({ids:['maintain'],i:0,ui:{input:'draft'}})};
 const resumedReview=app(saved);resumedReview.ev("go('review')");
 assert.equal(resumedReview.ev("NAV.review.remaining().map(w=>w.id).join(',')"),'maintain,attempt');
 assert.equal(resumedReview.$('#review .kbinput').value,'draft');resumedReview.dom.window.close();
 const limited=app({...saved,wf_review_selected_only:'true'});
 limited.ev("go('review')");assert.equal(limited.ev('NAV.review.remaining().length'),0);
 assert.equal(limited.ev('counts().nRev'),0);limited.dom.window.close();
 const left=app(seed);left.click('[data-go="review"]');
 assert.equal(left.$('#review .stampL').textContent,'Good');assert.equal(left.$('#review .stampR').textContent,'Hard');
 assert.equal(left.$('#review .hint'),null);assert.equal(left.w.document.querySelectorAll('#review .four .nx').length,4);
 const first=left.ev('NAV.review.cur().id'),before=left.ev(`PROG['${first}'].history.length`);
 left.ev('NAV.review.left()');left.ev('NAV.review.right()');await wait(450);assert.equal(left.ev('NAV.review.cur().id'),first);assert.equal(left.ev(`PROG['${first}'].history.length`),before);assert(!left.$('#review .wc').classList.contains('leaving'));
 const hint=left.$('#review .card-synonyms');assert(hint&&!hint.classList.contains('hid'),'Synonyms visible before recall');
 const card=left.$('#review .wc');for(const type of ['pointerdown','pointermove','pointerup'])card.dispatchEvent(new left.w.MouseEvent(type,{bubbles:true,clientX:type==='pointerdown'?200:30,clientY:100}));await wait(450);assert.equal(left.ev('NAV.review.cur().id'),first);
 left.$('#review .kbinput').value=left.ev('NAV.review.cur().stem');left.click('#review .kbcheck');left.ev('NAV.review.left()');assert(!card.classList.contains('leaving'));await wait(400);assert(card.classList.contains('open'));left.ev('NAV.review.left()');await wait(450);
 assert.equal(left.ev(`PROG['${first}'].history.at(-1).rating`),3);
 const right=app(seed);right.click('[data-go="review"]');
 const id=right.ev('NAV.review.cur().id');right.ev('NAV.review.right()');await wait(450);assert.equal(right.ev('NAV.review.cur().id'),id);right.click('#review .showbtn');right.ev('NAV.review.right()');await wait(450);
 assert.equal(right.ev(`PROG['${id}'].history.at(-1).rating`),2);
 // Learn keeps the same first-look actions even after a card was marked familiar.
 const l=app();l.click('[data-go="learn"]');assert.equal(l.$('#learn .stampL').textContent,'I already know');assert.equal(l.$('#learn .stampR').textContent,'Start learning');assert(l.$('#learn .stampR').classList.contains('positive'));assert(!right.$('#review .stampR').classList.contains('positive'));assert(l.$('#learn .own-example-dictate svg'));assert.equal(l.$('#learn .own-example-dictate-label').textContent,'Dictate');

 const word=l.ev('NAV.learn.cur().id');
 for(const [grade,count] of [['again',1],['again',1],['familiar',0],['familiar',0],['again',1]]){
  assert.equal(l.ev('NAV.learn.cur().id'),word);
  assert.equal(l.$('#learn [data-grade=familiar]').textContent,'I already know');
  assert.equal(l.$('#learn [data-grade=again]').textContent,'Start learning');
  l.click('#learn [data-grade='+grade+']');await wait(450);
  assert.equal(l.ev('dailyCount()'),count);
  assert.equal(!!JSON.parse(l.w.localStorage.getItem('wf_progress'))[word].deferredUntil,grade==='familiar');
  l.click('#lprev');
 }
 // Native details toggles must not be captured by card swipes (especially on Android).
 for(const [x,screen] of [[a,'learn'],[app(seed),'review']]){
  if(screen==='review'){x.click('[data-go="review"]');x.click('#review .showbtn');assert(!x.$('#review .own-example').hidden,'Review visible by default');x.ev("OWN_EXAMPLE_MODES.review=false;applyOwnExampleVisibility()");assert(x.$('#review .own-example').hidden);x.ev("OWN_EXAMPLE_MODES.review=true;applyOwnExampleVisibility()")}else {assert(x.$('#learn .own-example').hidden);x.$('#learn .learn-input').value=x.ev('NAV.learn.cur().stem');x.click('#learn .learn-check');assert(x.$('#learn .own-example').hidden);x.ev("OWN_EXAMPLE_MODES.learn=true;applyOwnExampleVisibility()");assert(!x.$('#learn .own-example').hidden)}
  const root=x.$('#'+screen+' .wc'),panel=root.querySelector('.own-example'),summary=panel.querySelector('summary'),input=panel.querySelector('textarea');let captures=0;root.setPointerCapture=()=>captures++;
  const tap=target=>{for(const type of ['pointerdown','pointerup'])target.dispatchEvent(new x.w.MouseEvent(type,{bubbles:true,clientX:100,clientY:100,button:0}));target.click()};
  assert.equal(panel.open,false);tap(summary);assert(panel.open,'Own example opens by tapping its header');input.value='My unfinished sentence';assert(!panel.querySelector('.own-example-translation-toggle'));assert(!panel.querySelector('.own-example-audio'));
  tap(summary);assert(!panel.open);tap(summary);assert(panel.open);assert.equal(input.value,'My unfinished sentence','Collapsing keeps the draft');assert.equal(captures,0,'Details interactions must not initiate card swipes');
  root.dispatchEvent(new x.w.MouseEvent('pointerdown',{bubbles:true,clientX:100,clientY:100,button:0}));root.dispatchEvent(new x.w.MouseEvent('pointerup',{bubbles:true,clientX:100,clientY:100,button:0}));assert.equal(captures,1,'Ordinary card swipes remain available');
  if(screen==='review')x.dom.window.close();
 }

 // Practice: one mode at a time, the choice is remembered.
 const p=app();p.click('[data-go="free"]');
 const vis=()=>['#drvCard','#stCard','#writeCard'].map(s=>!p.$(s).hidden).join();
 assert.equal(vis(),'false,false,false');assert.equal(p.$('#pTabs').hidden,false);
 p.click('#pTabs [data-tab="stories"]');assert.equal(vis(),'false,true,false');assert.equal(p.$('#pTabs').hidden,true);p.click('#practiceBack');
 p.click('#pTabs [data-tab="write"]');assert.equal(vis(),'false,false,true');
 const q=app({wf_practice_tab:'write'});assert.equal(['#drvCard','#stCard','#writeCard'].map(s=>!q.$(s).hidden).join(),'false,false,false');
 assert(!q.$('#pTabs').hidden);
 assert.equal(q.$('#drvDesc').textContent.length<70,true);
 // Autoplay off still allows manual audio; reset is only inside Profile.
 const quiet=app({wf_audio_settings:JSON.stringify({autoplay:false})});let played=[];quiet.w.capture=t=>played.push(t);quiet.ev('WFSpeech.play=capture');quiet.click('[data-go="learn"]');await wait(10);assert.equal(played.length,0);quiet.click('#learn .example-play');assert.equal(played.length,1);assert(quiet.$('#learn .ex-audio .vplay').hidden);assert(quiet.$('#wfCloud #resetBtn'));quiet.click('[data-go="home"]');quiet.$('#wfCloud').open=true;quiet.click('#resetBtn');assert(quiet.$('#confirmReset'));quiet.click('#sCancel');
 // Preserve card, entered answer, attempts and reveal across navigation and reload.
 const sess=app(seed);sess.click('[data-go="review"]');sess.$('#review .kbinput').value='wrong';sess.click('#review .kbcheck');sess.click('[data-go="home"]');assert(!sess.$('#continueBtn').hidden);sess.click('#continueBtn');assert.equal(sess.$('#review .kbinput').value,'wrong');assert.equal(sess.$('#review .attempts').textContent,'Attempts: 2');sess.ev('NAV.review.save()');
 const snapshot=Object.fromEntries(Array.from({length:sess.w.localStorage.length},(_,i)=>{const k=sess.w.localStorage.key(i);return[k,sess.w.localStorage.getItem(k)]}));const restored=app(snapshot);restored.click('#continueBtn');assert.equal(restored.$('#review .kbinput').value,'wrong');assert.equal(restored.$('#review .attempts').textContent,'Attempts: 2');assert.equal(restored.ev('NAV.review.cur().id'),sess.ev('NAV.review.cur().id'));
 restored.click('#review .showbtn');restored.ev('NAV.review.save()');const ratingBefore=restored.ev('PROG.attempt.history.length');restored.click('[data-go="home"]');restored.click('#continueBtn');assert(restored.$('#review .wc').classList.contains('open'));assert.equal(restored.ev('PROG.attempt.history.length'),ratingBefore);
 // Stories count unique learning words and enforce the threshold before exposing text/audio.
 const stories=app();assert(stories.$('#stListen').disabled);
 stories.click('#storyCoverage .coverage-help');
 assert.match(stories.$('#sheet').textContent,/target words/);
 stories.click('#sheet .btn');
 assert(!stories.$('#stText .sw'));stories.ev("PROG.attempt=WFStudy.read('learning');PROG.maintain=WFStudy.read('learning');renderStory()");assert(stories.$('#stListen').disabled);stories.ev("PROG.persuade=WFStudy.read('learning');renderStory()");assert(!stories.$('#stListen').disabled);assert(stories.$('#stText .sw'));
 // Back through nested settings, practice modes, and screen navigation; only Home permits exit.
 const backApp=app({wf_audio_settings:JSON.stringify({autoplay:false})});
 const back=()=>backApp.w.WordFlowHandleBack();
 assert.equal(backApp.w.WordFlowCanExit(),true);
 backApp.click('#settingsBtn');backApp.click('#settingsAudio');assert.equal(back(),true);assert(backApp.$('#settingsDone'));assert.equal(back(),true);assert(!backApp.$('#ovl').classList.contains('on'));assert.equal(back(),false);
 backApp.$('#wfCloud').open=true;backApp.click('#resetBtn');assert.equal(back(),true);assert(backApp.$('#wfCloud').open);back();
 backApp.click('[data-go="free"]');backApp.click('#pTabs [data-tab="drive"]');backApp.click('#audioSettingsBtn');assert.equal(back(),true);assert(!backApp.$('#ovl').classList.contains('on'));assert.equal(back(),true);assert(!backApp.$('#pTabs').hidden);assert.equal(back(),true);assert.equal(backApp.$('.scr.on').id,'home');
 backApp.click('[data-go="blocks"]');backApp.click('#nav [data-go="learn"]');backApp.click('#learn .card-edit');assert.equal(back(),true);assert(!backApp.$('#ovl').classList.contains('on'));assert.equal(back(),true);assert.equal(backApp.$('.scr.on').id,'home');assert.equal(backApp.w.WordFlowCanExit(),true);assert.equal(back(),false);
 // All navigation modes persist; the collapsed handle always restores navigation.
 assert.equal(backApp.$('#nav').dataset.style,'compact');assert(backApp.$('#nav .nav-handle').hidden);
 backApp.click('#settingsBtn');let style=backApp.$('#navStyle');style.value='normal';style.dispatchEvent(new backApp.w.Event('change'));assert.equal(backApp.$('#nav').dataset.style,'normal');
 style.value='collapsed';style.dispatchEvent(new backApp.w.Event('change'));assert(backApp.$('#nav .nav-items').hidden);assert(!backApp.$('#nav .nav-handle').hidden);assert.equal(JSON.parse(backApp.w.localStorage.getItem('wf_navigation_style')),'collapsed');backApp.click('#settingsDone');
 backApp.click('#nav .nav-handle');assert(!backApp.$('#nav .nav-items').hidden);backApp.click('#nav [data-go="learn"]');assert(backApp.$('#nav .nav-items').hidden);assert.equal(backApp.$('.scr.on').id,'learn');assert(back());assert.equal(backApp.$('.scr.on').id,'home');assert(!back());
 const folded=app({wf_navigation_style:JSON.stringify('collapsed')});assert(folded.$('#nav .nav-items').hidden);folded.click('#nav .nav-handle');assert(!folded.$('#nav .nav-items').hidden);folded.dom.window.close();
 backApp.dom.window.close();
 for(const x of [quiet,sess,restored,stories])x.dom.window.close();
 for(const x of [a,left,right,l,p,q])x.dom.window.close();
 console.log('PASS: compact header, swipe Good/Hard, Practice entry cards');
})().catch(e=>{console.error(e);process.exitCode=1});

