const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{pretendToBeVisual:true,runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.TextEncoder=TextEncoder;w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','reading.js','app.js','anki-import.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const css=w.document.createElement('style');css.textContent=fs.readFileSync(path.join(root,'style.css'),'utf8');w.document.head.append(css);
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}



(async()=>{
 const a=app({wf_progress:JSON.stringify({attempt:'learning'}),wf_audio_settings:JSON.stringify({autoplayLevel:'off',reviewRevealLevel:'off'})}),{w,ev,$,click}=a;
 ev("W[0].def='First meaning || Second meaning || Third meaning';W[0].tr='[test]';W[0].defRu='Первое || Второе || Третье';NAV.review.startWith(W[0])");
 click('[data-go="review"]');click('#review .showbtn');
 const card=$('#review .wc'),compact=card.querySelector('.transcription-compact'),after=card.querySelector('.transcription-after'),display=el=>w.getComputedStyle(el).display;
 assert(card.querySelector('.defrow').compareDocumentPosition(card.querySelector('.wordblock')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
 assert.equal(compact.parentElement.querySelector('.word-play'),compact.previousElementSibling);
 assert.equal(display(compact),'block');assert.equal(display(after),'none');
 ev('openAudioSettings()');
 assert(!$('#transcriptionInTranslation').checked);$('#transcriptionInTranslation').checked=true;$('#transcriptionInTranslation').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.equal(w.localStorage.wf_transcription_in_translation,'1');assert.equal(display(compact),'none');assert.equal(display(after),'none');
 ev('finishSettings()');click('#review .trword');assert.equal(display(after),'block');
 click('#review .trword');assert.equal(display(after),'none');
 ev('openAudioSettings()');$('#showTranscription').checked=false;$('#showTranscription').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert($('#transcriptionInTranslation').disabled);assert.equal(display(compact),'none');assert.equal(display(after),'none');ev('finishSettings()');
 const prev=card.querySelector('[data-def-prev]'),next=card.querySelector('[data-def-next]');assert(prev.disabled);assert(!next.disabled);assert(next.querySelector('svg'));
 // Browsing another sense keeps the in-flight clip and its completion callback.
 const calls=[],finishers=[];let clip=null;w.testWhenFinished=(expected,callback)=>{if(expected!==clip)return false;finishers.push(callback);return true};w.testPlay=(text,opt)=>{clip={key:opt.key,recording:false,phase:'playing'};calls.push({text,opt})};w.testCurrent=()=>clip;let stops=0;w.testStop=()=>{stops++;clip=null};
 ev("WFSpeech.play=testPlay;WFSpeech.current=testCurrent;WFSpeech.stop=testStop;WFSpeech.progress=()=>.4;WFSpeech.whenFinished=testWhenFinished");
 card.querySelector('.definition-play').click();const first=clip;assert(first);
 next.click();assert.equal(clip,first);assert.equal(stops,0);assert(!prev.disabled);assert(!next.disabled);
 next.click();assert.equal(clip,first);assert(next.disabled);prev.click();prev.click();assert(prev.disabled);assert.equal(clip,first);assert(card.querySelector('.definition-play').classList.contains('playing-original'));
 assert.equal(calls.length,1);next.click();assert.equal(clip,first);
 clip=null;calls[0].opt.onend();for(const callback of finishers.splice(0))callback();
 assert.equal(calls.length,2);assert.equal(calls[1].text,'Second meaning');assert.equal(stops,0);clip=null;calls[1].opt.onend();
 next.click();assert.equal(calls.at(-1).text,'Third meaning');clip=null;calls.at(-1).opt.onend();

 // A delayed mobile ghost click, including a zero-detail touch click, cannot
 // open Practice even if opening or closing the translation changes layout.
 const nav=$('#nav [data-go="free"]'),arrow=card.querySelector('.trdef');
 const fire=(el,type,detail=0,touch=true)=>{const event=new w.MouseEvent(type,{bubbles:true,cancelable:true,button:0,detail});if(touch)Object.defineProperty(event,'pointerType',{value:'touch'});el.dispatchEvent(event);return event};
 const clock=w.Date.now;let shift=0;w.Date.now=()=>clock()+shift;
 for(let i=0;i<2;i++){fire(arrow,'pointerdown');fire(arrow,'pointerup');arrow.click();fire(nav,'pointerdown');fire(nav,'pointerup');assert(fire(nav,'click',0).defaultPrevented);shift+=5000;assert(fire(nav,'click',0).defaultPrevented);assert(fire(nav,'click',1,false).defaultPrevented);assert($('#review.on'))}
 for(const selector of ['.trword','.trdef','.trex']){
  const toggle=card.querySelector(selector);
  for(let i=0;i<2;i++){
   fire(toggle,'pointerdown');fire(toggle,'pointerup');toggle.click();
   assert(fire(nav,'click',0,false).defaultPrevented);
   assert(fire($('#home [data-go="free"]'),'click',0,false).defaultPrevented);
   assert($('#review.on'));shift+=1000;
  }
 }
 fire(nav,'pointerdown');fire(nav,'pointercancel');assert(fire(nav,'click',0).defaultPrevented);assert($('#review.on'));
 fire(nav,'pointerdown');fire(nav,'pointerup');assert(!fire(nav,'click',0).defaultPrevented);assert($('#free.on'));
 w.Date.now=clock;
 click('[data-go="home"]');const cont=$('#continueBtn');assert(!cont.hidden);assert.equal(cont.nextElementSibling.id,'progressHeading');
 assert.equal(cont.dataset.go,'review');assert(!$('#silentModeToggle').matches('[aria-pressed=true]'));
 const homeTheme=$('#home .themeToggle'),themeLabel=homeTheme.getAttribute('aria-label');
 assert.equal(homeTheme.textContent,'Theme');assert(homeTheme.closest('.home-header'));assert.equal($('#home .topbtns').children.length,4);assert.equal($('#silentModeToggle').parentElement.className,'home-modes-heading');
 assert.equal($('#tileLearn').textContent,$('#nav [data-go=learn]').textContent.trim());for(const [tile,nav] of [['tileReview','review'],['tileBlocks','blocks'],['tileFree','free']])assert.equal($('#'+tile).textContent,$('#nav [data-go='+nav+']').textContent.trim());
 homeTheme.click();assert.equal(homeTheme.textContent,'Theme');assert.notEqual(homeTheme.getAttribute('aria-label'),themeLabel);
 homeTheme.click();assert.equal(homeTheme.getAttribute('aria-label'),themeLabel);
 click('#home .langToggle');assert.equal(homeTheme.textContent,'Тема');assert.notEqual(homeTheme.getAttribute('aria-label'),themeLabel);
 click('#home .langToggle');assert.equal(homeTheme.getAttribute('aria-label'),themeLabel);
 click('#silentModeToggle');assert($('#silentModeToggle').matches('[aria-pressed=true]'));assert(ev('SILENT_MODE'));
 const before=calls.length;cont.click();assert($('#review.on'));assert.equal(calls.length,before);
 const currentCard=$('#review .wc'),selected=currentCard.querySelector('.definition-play'),back=currentCard.querySelector('[data-def-prev]');
 (back.disabled?currentCard.querySelector('[data-def-next]'):back).click();assert.equal(calls.length,before);
 selected.click();assert.equal(calls.length,before+1,'manual listening is available in silent mode');
 click('[data-go="home"]');ev('openSettings()');assert($('#showStars'));assert(!$('#showWordStar'));assert(!$('#showDefinitionStar'));assert(!$('#showStar'));
 $('#showStars').checked=false;$('#showStars').dispatchEvent(new w.Event('change',{bubbles:true}));for(const cls of ['hide-word-star','hide-definition-star','hide-example-star'])assert(w.document.documentElement.classList.contains(cls));
 $('#showStars').checked=true;$('#showStars').dispatchEvent(new w.Event('change',{bubbles:true}));for(const cls of ['hide-word-star','hide-definition-star','hide-example-star'])assert(!w.document.documentElement.classList.contains(cls));ev('finishSettings()');
 click('#silentModeToggle');assert(!ev('SILENT_MODE'));
 click('[data-go="learn"]');assert(!$('#learn .definition-pages'),'single definition has no pager');
 assert.equal(display($('#learn #lsteps')),'none');assert.equal($('#learn #ldaily').hidden,false);assert.notEqual(display($('#review #rsteps')),'none');
 assert($('#learn .wordblock').compareDocumentPosition($('#learn .defrow')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
 for(const row of a.$$('#learn .ex'))assert($('#learn .wordblock').compareDocumentPosition(row) & w.Node.DOCUMENT_POSITION_FOLLOWING);
 a.w.close();console.log('PASS: compact and translation-only pronunciation, live preference, slim meaning pager, uninterrupted audio and touch navigation guard');process.exit()
})().catch(e=>{console.error(e);process.exit(1)});
