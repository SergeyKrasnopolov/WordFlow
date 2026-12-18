const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
(async()=>{
 const a=app({wf_progress:JSON.stringify({attempt:'learning'})});const originalTranslation=a.ev('W[0].ru');a.click('[data-go="review"]');const progress=a.w.localStorage.getItem('wf_progress');
 a.$('#review .kbinput').value='att';a.$('#review .kbinput').dispatchEvent(new a.w.Event('input'));
 a.click('#review .card-edit');a.click('#menuEditCard');assert.equal(a.$('#eEn').value,'to attempt');assert.equal(a.$$('.editor-example').length,2);assert.equal(a.$('#eRu').value,originalTranslation);assert(a.$('#eDefRu'));assert(a.$('#eEn').placeholder);assert(a.$('#review .trword').nextElementSibling.matches('.word-play'));assert(a.$('#review .trdef').nextElementSibling.matches('.definition-play'));
 // Delete needs an explicit confirmation, and Cancel abandons all card edits.
 a.click('[data-delete-example="0"]');assert(!a.$('[data-example-row="0"] .editor-delete-confirm').hidden);
 a.click('[data-cancel-delete="0"]');assert.equal(a.$$('.editor-example').length,2);
 a.$('#eDef').value='A draft definition';a.click('[data-delete-example="0"]');a.click('[data-confirm-delete="0"]');assert.equal(a.$$('.editor-example').length,1);
 a.click('#cardSettings');a.click('#menuAudio');a.click('#settingsBack');a.click('#menuSettings');a.click('[data-l="ru"]');a.click('#settingsBack');a.click('#menuEditCard');
 assert.equal(a.$('#eDef').value,'A draft definition');assert.equal(a.$$('.editor-example').length,1);assert.match(a.$('#eSent0').value,/She attempted/);
 a.click('#sCancel');assert.equal(a.ev('W[0].ex.length'),2);assert.notEqual(a.ev('W[0].def'),'A draft definition');assert.equal(a.w.localStorage.getItem('wf_user_words'),null);assert.equal(a.$('#review .kbinput').value,'att');assert.equal(a.w.localStorage.getItem('wf_progress'),progress);
 // Removing the first example must keep the second example's own recording, even after reload.
 await a.ev('WFAudio.put("attempt:ex0",new Blob(["first"]));');await a.ev('WFAudio.put("attempt:ex1",new Blob(["second"]));');a.ev('REC["attempt:ex0"]="blob:first";REC["attempt:ex1"]="blob:second"');
 a.click('#review .card-edit');a.click('#menuEditCard');a.click('[data-delete-example="0"]');a.click('[data-confirm-delete="0"]');
 a.click('#addCardExample');a.$('#eSent1').value='I will attempt it tomorrow.';a.$('#eSentTr1').value='Я попробую это завтра.';
 a.$('#eDef').value='to try to do something tomorrow';a.$('#eEn').value='attempt';a.$('#eTr').value='[attempt]';assert.equal(a.$('#eRu').value,originalTranslation);a.$('#eRu').value='пытаться';a.$('#eSyn').value='try, test';a.$('#eBlock').value='1';a.click('#sSave');await wait(30);
 assert.equal(a.$('#ovl').classList.contains('on'),false);assert.equal(a.ev('W[0].ex.length'),2);assert.equal(a.ev('exampleKey(W[0],0)'),'attempt:ex1');assert.equal(a.ev('REC[exampleKey(W[0],0)]'),'blob:second');assert.equal(a.ev('REC["attempt:ex0"]'),undefined);
 assert.deepEqual([...await a.ev('WFAudio.all()')].map(x=>x[0]),['attempt:ex1']);assert.equal(a.w.localStorage.getItem('wf_progress'),progress);
 const b=app(a.snapshot(),a.db);await wait(30);b.click('[data-go="review"]');b.click('#review .showbtn');assert.equal(b.$('#review .example-play').dataset.playbackKey,'attempt:ex1');assert.equal(b.$('#review .example-play').dataset.mine,'1');assert.equal(b.ev('W[0].def'),'to try to do something tomorrow');assert.equal(b.ev('W[0].en'),'attempt');assert.equal(b.ev('W[0].ru'),'пытаться');assert.equal(b.ev('W[0].tr'),'[attempt]');assert.equal(b.ev('W[0].block'),1);assert.equal(b.ev('W[0].syn.join(",")'),'try,test');
 // An edited sentence cannot reuse the old recording, and invalid input must not save.
 b.click('#review .card-edit');b.click('#menuEditCard');b.$('#eSent0').value='She will attempt the task again.';b.$('#eSent1').value='A sentence without the word.';b.click('#sSave');assert(b.$('#ovl').classList.contains('on'));assert(b.$('#sErr').textContent);assert.match(b.ev('W[0].ex[0].slice(0,3).join("")'),/She attempted/);
 b.$('#eSent1').value='I will attempt it tomorrow.';b.click('#sSave');await wait(30);assert.equal(b.ev('exampleKey(W[0],0)'),'attempt:ex1');assert.equal(b.ev('REC[exampleKey(W[0],0)]'),undefined);assert.equal((await b.ev('WFAudio.all()')).length,0);
 // Image removal and restoration persist, and an unsaved removal is harmless.
 b.click('#review .card-edit');b.click('#menuEditCard');assert(b.$('#editorImage #changeCardImage[aria-label] svg'));assert(!b.$('.editor-image-actions #changeCardImage'));let imageChooserClicks=0,searchCalls=[];b.w.fetch=async url=>{searchCalls.push(String(url));return {ok:true,json:async()=>({query:{pages:{}}})}};b.$('#cardImageFile').click=()=>{imageChooserClicks++};assert(!b.$('#searchCardImage'));b.click('#changeCardImage');assert(!b.$('#editorImageSearch').hidden);assert.equal(imageChooserClicks,0);assert.equal(b.$('#editorImageQuery').value,'person climbing rock');assert.equal(searchCalls.length,1);b.click('#editorImageGallery');assert.equal(imageChooserClicks,1);b.click('#editorImageClose');assert(b.$('#editorImageSearch').hidden);b.click('#editorImage .art img');assert(!b.$('#editorImageSearch').hidden);assert(b.w.WordFlowHandleBack());assert(b.$('#editorImageSearch').hidden);await wait(5);b.click('#removeCardImage');assert(b.$('.editor-image-empty'));assert(b.$('#editorImage #changeCardImage'));b.click('#sCancel');assert(b.$('#review .art img'));
 b.click('#review .card-edit');b.click('#menuEditCard');b.click('#removeCardImage');b.click('#sSave');assert.equal(b.$('#review .art'),null);
 const c=app(b.snapshot());c.click('[data-go="review"]');assert.equal(c.$('#review .art'),null);c.click('#review .card-edit');c.click('#menuEditCard');c.click('#resetCardImage');c.click('#sSave');assert(c.$('#review .art img'));
 // A storage failure must retain both the original card and the saved override.
 const oldDef=c.ev('W[0].def'),saved=c.w.localStorage.getItem('wf_user_words');c.click('#review .card-edit');c.click('#menuEditCard');c.$('#eDef').value='A change that cannot be saved';
 c.w.Storage.prototype.setItem=()=>{throw new Error('quota')};c.click('#sSave');assert(c.$('#ovl').classList.contains('on'));assert.equal(c.ev('W[0].def'),oldDef);assert.equal(c.w.localStorage.getItem('wf_user_words'),saved);assert.equal(c.ev('USERW.attempt.def'),oldDef);
 // Missing translation actions appear only inside the disclosure and persist without resetting recall.
 const tr=app();tr.click('[data-go="learn"]');tr.ev("W[0].ru='';W[0].ex[0][3]='';NAV.learn.redraw()");tr.w.confirm=()=>true;tr.w.translateMock=async()=> 'Проверочный перевод';tr.ev('requestTranslation=translateMock');
 const inputBefore=tr.$('#learn .learn-input');inputBefore.value='att';tr.click('#learn .trword');const wordPanel=tr.$('#learn .word-translation');assert(wordPanel.classList.contains('show'));assert(wordPanel.querySelector('[data-generate-card-translation]'));assert(!tr.$('#learn .def-translation [data-generate-card-translation]'),'Existing built-in translation is preserved');
 await wordPanel.onclick({target:wordPanel.querySelector('button')});assert.equal(wordPanel.textContent,'Проверочный перевод');assert(wordPanel.querySelector('.edit-word-translation'));
 const editRu=()=>tr.click('#learn .edit-word-translation');
 editRu();assert.equal(wordPanel.querySelector('textarea').value,'Проверочный перевод');
 wordPanel.querySelector('textarea').value='отмена';tr.click('#learn [data-cancel-ru]');assert.equal(wordPanel.textContent,'Проверочный перевод');
 editRu();wordPanel.querySelector('textarea').value='пытаться, пробовать';tr.click('#learn [data-save-ru]');
 assert.equal(wordPanel.textContent,'пытаться, пробовать');assert.equal(tr.ev('USERW[W[0].id].ru'),'пытаться, пробовать');assert.equal(inputBefore.value,'att');
 tr.click('#learn .ex[data-idx="0"] .trex');const exPanel=tr.$('#learn .ex[data-idx="0"] .ex-tr');await exPanel.onclick({target:exPanel.querySelector('button')});assert.equal(exPanel.textContent,'Проверочный перевод');assert.equal(tr.ev('W[0].ex[0][3]'),'Проверочный перевод');assert.equal(JSON.parse(tr.w.localStorage.getItem('wf_user_words')).attempt.ru,'пытаться, пробовать');tr.w.close();
 // Correct-answer feedback and retry survive navigation/reload without changing FSRS.
 for(const mode of ['learn','review']){
  const r=app(mode==='review'?{wf_progress:JSON.stringify({attempt:'learning'})}:{});r.click('[data-go="'+mode+'"]');
  const progressBefore=r.w.localStorage.getItem('wf_progress'),field=mode==='learn'?'.learn-input':'.kbinput',check=mode==='learn'?'.learn-check':'.kbcheck';
  const input=r.$('#'+mode+' '+field);input.value='attempt';input.dispatchEvent(new r.w.Event('input'));r.click('#'+mode+' '+check);
  assert(r.$('#'+mode+' .wc').classList.contains('answered-correctly'));assert.equal(r.$('#'+mode+' .recall-result').hidden,false);assert.equal(r.$('#'+mode+' .recall-answer').textContent,'attempt');assert(input.disabled);
  r.ev('NAV.'+mode+'.save()');const restored=app(r.snapshot());restored.click('[data-go="'+mode+'"]');assert(!restored.$('#'+mode+' .recall-result').hidden);assert(restored.$('#'+mode+' '+field).disabled);
  restored.click('#'+mode+' .try-again');assert(restored.$('#'+mode+' .recall-result').hidden);assert.equal(restored.$('#'+mode+' '+field).value,'');assert(!restored.$('#'+mode+' '+field).disabled);assert.equal(restored.w.document.activeElement,restored.$('#'+mode+' '+field));
  // Retry before delayed reveal cancels that reveal rather than exposing the answer.
  r.click('#'+mode+' .try-again');await wait(400);assert(!r.$('#'+mode+' .wc').classList.contains('answered-correctly'));if(mode==='review')assert(!r.$('#review .wc').classList.contains('open'));else assert(r.$('#learn .wc').classList.contains('practicing'));
  const again=r.$('#'+mode+' '+field);again.value='attempt';again.dispatchEvent(new r.w.Event('input'));r.click('#'+mode+' '+check);assert(!r.$('#'+mode+' .recall-result').hidden);assert.equal(r.w.localStorage.getItem('wf_progress'),progressBefore);assert.equal(restored.w.localStorage.getItem('wf_progress'),progressBefore);
  r.w.close();restored.w.close();
 }
 for(const x of [a,b,c])x.w.close();
 console.log('PASS: draft/settings return, confirmed deletion, cancel, all-field persistence, audio identity after deletion/reload, image reset, quota failure, correct-answer persistence and retry');
})().catch(e=>{console.error(e);process.exitCode=1});
