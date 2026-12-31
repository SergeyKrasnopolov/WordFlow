const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 Object.entries(seed).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=new IDBFactory();w.confirm=()=>true;
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','cefr-data.js','placement.js','practice-stories.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','grammar.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const css=w.document.createElement('style');css.textContent=fs.readFileSync(path.join(root,'style.css'),'utf8');w.document.head.append(css);
 const $=q=>w.document.querySelector(q),ev=x=>vm.runInContext(x,dom.getInternalVMContext());
 return {dom,w,$,ev,click:q=>$(q).click()};
}
(async()=>{
 const a=app({wf_interface_complexity:'"advanced"'}),{$,ev,w}=a;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const fire=(el,type,x=60,y=80)=>{const e=new w.MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:x,clientY:y});Object.defineProperty(e,'pointerId',{value:1});el.dispatchEvent(e)};
 const tap=el=>{fire(el,'pointerdown');fire(el,'pointerup');el.click()};
 const hold=async el=>{fire(el,'pointerdown');await sleep(550);fire(w.document,'pointerup')};
 const pos=(el,next)=>Boolean(el.compareDocumentPosition(next)&w.Node.DOCUMENT_POSITION_FOLLOWING);
 a.click('[data-go="blocks"]');
 assert(!$('#wfLevelHome'));assert(!$('#blocksSub'));assert($('#vocabBulkToggle').hidden);
 assert(pos($('#bSearch'),$('#vocabAddCategory')));assert(pos($('#createBlockBtn'),$('#blist')));
 ev("L.en.blockNames[3]='Custom';L.ru.blockNames[3]='Custom';L.en.blockNames[4]='Anki · Group::One';L.ru.blockNames[4]='Anki · Group::One';L.en.blockNames[5]='Anki · Group::Two';L.ru.blockNames[5]='Anki · Group::Two';renderBlocks()");
 // Familiar words count after the very first Already know and do not need six reviews.
 assert.equal(ev("vocabularyProgressLabel(0,100)"),'0%');
 assert.equal(ev("vocabularyProgressLabel(1,500)"),'<1%');
 assert.equal(ev("vocabularyProgressLabel(499,500)"),'99%');
 assert.equal(ev("vocabularyProgressLabel(500,500)"),'100%');
 ev("window.testWords=W.slice(0,4);testWords.forEach(w=>{w.linkedBlocks=[3,4];delete PROG[w.id]});renderBlocks()");
 const progress=i=>$('[data-exp="'+i+'"] .vocab-percent').textContent;
 assert.equal(progress(3),'0%');assert.equal(progress(4),'0%');
 ev("deferWord(testWords[0])");
 assert.equal(ev("learned(testWords[0])"),false);assert.equal(progress(3),'25%');assert.equal(progress(4),'25%');
 ev("PROG[testWords[1].id]=WFStudy.learnStep(null,'again');renderBlocks()");
 assert.equal(progress(3),'25%');
 ev("PROG[testWords[2].id]=WFStudy.deferKnown(WFStudy.deferKnown(null));renderBlocks()");
 assert.equal(progress(3),'50%');assert.equal(progress(4),'50%');
 ev("deferWord(testWords[0])");assert.equal(progress(3),'50%');
 ev("testWords.forEach(w=>{delete w.linkedBlocks;delete PROG[w.id]});renderBlocks()");
 assert(pos($('#sentenceFavorites'),$('#wfLevelBlocks')));assert(pos($('#wfLevelBlocks'),$('.vocab-group-label')));
 const before=ev('JSON.stringify([...SEL])');
 const cat=()=> $('[data-exp="3"]');
 fire(cat(),'pointerdown');fire(cat(),'pointermove',60,105);await sleep(550);fire(cat(),'pointerup');assert.equal(ev('VOCAB_BULK'),null);
 tap(cat());assert.equal(ev('VOCAB_BLOCK'),3);assert($('#vocabAddCategory').hidden);assert(!$('#createBlockBtn').hidden);assert(!$('#wfLevelBlocks'));
 a.click('#vocabBack');
 await hold(cat());assert.equal(ev('VOCAB_BULK'),'blocks');assert.equal(ev('VOCAB_SELECTED.has("3")'),true);assert(!$('#vocabBulkToggle').hidden);assert(!$('#vocabBulkDelete').hidden);assert.equal(ev('JSON.stringify([...SEL])'),before);
 // The long press must not propagate into the newly created selection row.
 $('[data-bulk-key="3"]').click();assert(ev('VOCAB_SELECTED.has("3")'));tap($('[data-bulk-key="3"]'));assert(!ev('VOCAB_SELECTED.has("3")'));
 tap($('#vocabBulkToggle'));assert($('#vocabBulkToggle').hidden);
 await hold($('.vocab-deck>summary'));assert.equal(ev('VOCAB_SELECTED.size'),2);assert(ev('VOCAB_SELECTED.has("4")&&VOCAB_SELECTED.has("5")'));tap($('#vocabBulkToggle'));
 $('#bSearch').value='attempt';$('#bSearch').dispatchEvent(new w.Event('input'));await hold($('#bResults [data-w="attempt"]'));assert.equal(ev('VOCAB_BULK'),'words');assert(ev('VOCAB_SELECTED.has("attempt")'));tap($('#vocabBulkToggle'));
 $('#bSearch').value='';$('#bSearch').dispatchEvent(new w.Event('input'));
 const row=cat();fire(row,'pointerdown',100,80);fire(row,'pointermove',20,80);fire(row,'pointerup',20,80);assert(row.closest('.vocab-swipe').classList.contains('is-open'));assert.equal(ev('VOCAB_BULK'),null);
 a.dom.window.close();console.log('PASS: compact Blocks layout, level shortcut, long press, short tap, scroll and swipe');process.exit();
})().catch(e=>{console.error(e);process.exit(1)});
