const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Blob=Blob;w.File=File;w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
function file(a,slot,data='sound',type='audio/wav',name='voice.wav'){
 a.w.__testFile=new a.w.File([data],name,{type});
 a.ev('try{stageEditorAudio(CARD_EDITOR,'+JSON.stringify(slot)+',readEditorAudio(__testFile))}catch(e){}');
}
(async()=>{
 const removeTest=app();removeTest.click('[data-go="learn"]');
 removeTest.ev('saveUser({...W[0],removedOriginalAudio:["w:attempt"]});W[0].removedOriginalAudio=["w:attempt"]');
 removeTest.click('#learn .card-edit');removeTest.click('#menuEditCard');const restoreSelector='[data-editor-restore-original="word"]';
 assert(!removeTest.$(restoreSelector).disabled);removeTest.click(restoreSelector);assert(!removeTest.ev('CARD_EDITOR.removedOriginalAudio.has("w:attempt")'));assert(removeTest.ev('originalAudioRemoved("w:attempt")'));
 removeTest.click('#sCancel');assert(removeTest.ev('originalAudioRemoved("w:attempt")'));
 removeTest.click('#learn .card-edit');removeTest.click('#menuEditCard');removeTest.click(restoreSelector);removeTest.click('#sSave');await wait(30);assert(!removeTest.ev('originalAudioRemoved("w:attempt")'));
 const restored=app(removeTest.snapshot(),removeTest.db);await wait(20);restored.click('[data-go="learn"]');assert(!restored.ev('originalAudioRemoved("w:attempt")'));removeTest.w.close();restored.w.close();
 const a=app();a.click('[data-go="learn"]');const menu=()=>a.click('#learn .card-edit');
 menu();assert(a.$('#menuEditCard'),'the pencil opens the card menu');
 assert(a.$('#sheet').classList.contains('card-popover'));assert.equal(a.$('#sheet').parentElement,a.$('#learn .wc'));assert(!a.$('#ovl').classList.contains('on'));
 a.click('#learn .card-edit');assert.equal(a.$('#sheet').parentElement,a.$('#ovl'));assert.equal(a.$('#learn .card-edit').getAttribute('aria-expanded'),'false');
 menu();a.w.document.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'a',bubbles:true}));assert.equal(a.$('#learn .learn-input').value,'');
 a.w.document.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(a.$('#sheet').parentElement,a.$('#ovl'));
 menu();a.click('#learn .definition-play');assert.equal(a.$('#sheet').parentElement,a.$('#ovl'));
 menu();a.ev('NAV.learn.redraw()');assert.equal(a.$('#sheet').parentElement,a.$('#ovl'));menu();

 assert.deepEqual(a.$$('#sheet .srow').map(b=>b.id),['menuEditCard','menuHiddenWord','menuAudio','menuMicrophone','menuSettings']);
 assert.equal(a.$('#cardEditorForm'),null);a.click('#menuAudio');assert(a.$('#kokoroVoice'));a.click('#settingsBack');assert(a.$('#menuEditCard'));
 a.click('#menuHiddenWord');assert(a.$('.mask-preview'));a.click('#settingsReturn');assert(a.$('#menuEditCard'));
 a.click('#menuMicrophone');assert(a.$('#micMode'));a.click('#settingsBack');assert(a.$('#menuEditCard'));a.click('#menuSettings');assert(!a.$('#settingsAudio'));assert(!a.$('#settingsMask'));assert(!a.$('#settingsMicrophone'));a.click('#settingsBack');assert(a.$('#menuEditCard'));
 a.click('#menuEditCard');assert.equal(a.$$('#sheet [data-editor-kokoro]').length,4);assert.equal(a.$$('#sheet [data-editor-restore-original]').length,4);assert.equal(a.$$('#sheet [data-editor-record],[data-editor-upload],[data-editor-listen],[data-editor-remove-personal]').length,0);assert.equal(a.$('[data-editor-kokoro="word"]').textContent,'Generate audio');
 file(a,'word');assert(a.ev('CARD_EDITOR.audio.has("word")'));assert.equal((await a.ev('WFAudio.all()')).length,0);a.click('#sCancel');assert.equal(a.ev('REC["w:attempt"]'),undefined);assert.equal((await a.ev('WFAudio.all()')).length,0);
 a.click('#learn .card-edit');a.click('#menuEditCard');a.$('#eDef').value='A definition with uploaded and recorded audio';a.$('#eSent0').value='I will attempt the task tomorrow.';file(a,'word','word');file(a,'attempt:ex0','sentence');

 file(a,'definition','recorded');assert.equal(a.ev('CARD_EDITOR.audio.get("definition").blob.size'),8);
 a.$('#eDef').value='A definition with uploaded and recorded audio';a.$('#eSent0').value='I will attempt the task tomorrow.';
 a.click('#cardSettings');a.click('#menuAudio');a.click('#settingsBack');a.click('#menuEditCard');assert.equal(a.$('#eDef').value,'A definition with uploaded and recorded audio');assert.equal(a.ev('CARD_EDITOR.audio.size'),3);
 a.click('#addCardExample');a.$('#eSent2').value='We attempt it together.';const slot=a.ev('CARD_EDITOR.examples[2].key');file(a,slot,'new example');
 a.click('#sSave');await wait(30);assert.equal(a.$('#ovl').classList.contains('on'),false);const key=a.ev('exampleKey(W[0],0)');assert.equal(key,'attempt:ex0');
 const stored=[...await a.ev('WFAudio.all()')];assert.equal(stored.length,4);assert.equal(await stored.find(x=>x[0]===key)[1].text(),'sentence');assert.equal(await stored.find(x=>x[0]==='d:attempt')[1].text(),'recorded');
 const b=app(a.snapshot(),a.db);await wait(30);b.click('[data-go="learn"]');assert(b.ev('!!REC["w:attempt"]&&!!REC["d:attempt"]&&!!REC[exampleKey(W[0],0)]'));
 // Invalid upload is rejected; a failed audio transaction keeps the old card and recording.
 b.click('#learn .card-edit');b.click('#menuEditCard');file(b,'word','invalid','text/plain','bad.txt');assert.equal(b.ev('CARD_EDITOR.audio.size'),0);
 file(b,'word','replacement');const original=b.ev('W[0].def'),saved=b.w.localStorage.getItem('wf_user_words');b.$('#eDef').value='A change that must roll back';b.ev('const saveAudioBatch=WFAudio.putMany;WFAudio.putMany=async()=>{throw new Error("disk") }');
 b.click('#sSave');await wait(20);assert(b.$('#ovl').classList.contains('on'));assert.equal(b.ev('W[0].def'),original);assert.equal(b.w.localStorage.getItem('wf_user_words'),saved);assert(!b.$('#sSave').disabled);assert(b.$('#sErr').textContent);assert.equal(await (await b.ev('WFAudio.all()')).find(x=>x[0]==='w:attempt')[1].text(),'word');
 b.ev('WFAudio.putMany=saveAudioBatch');b.click('#sSave');await wait(20);assert.equal(await (await b.ev('WFAudio.all()')).find(x=>x[0]==='w:attempt')[1].text(),'replacement');
 // Generated A/B original is linked to the edited text; an older personal recording is detached.
 b.click('#learn .card-edit');b.click('#menuEditCard');
 const dialogSlot=b.ev('CARD_EDITOR.examples[0].key');
 b.$('#eSent0').value='A: I will attempt it.\nB: I will help.';
 const wav=await b.ev("editorKokoroBlob({generate:async(text,{voice})=>({audio:new Float32Array(voice==='af_heart'?[.5,.25]:[-.5,-.25]),sampling_rate:8000})},'A: I will attempt it. B: I will help.','dialogue')");
 const view=new DataView(await wav.arrayBuffer());assert.equal(wav.type,'audio/wav');assert.equal(view.getUint32(40,true),4008);assert(view.getInt16(44,true)>0);assert(view.getInt16(44+2*2002,true)<0);
 b.w.__generated=wav;b.ev("stageEditorAudio(CARD_EDITOR,CARD_EDITOR.examples[0].key,__generated,true)");
 b.click('#sSave');await wait(30);
 assert.equal(b.ev('exampleKey(W[0],0)'),dialogSlot);
 assert(await b.ev('WFAudio.get(generatedKey(exampleKey(W[0],0)))'));
 assert.equal(await b.ev('WFAudio.get(exampleKey(W[0],0))'),undefined);
 const c=app(b.snapshot(),b.db);await wait(30);c.click('[data-go="learn"]');
 assert(c.ev("!!REC[generatedKey(exampleKey(W[0],0))]"));
 assert(c.ev("playbackSource(exampleKey(W[0],0),W[0].ex[0].slice(0,3).join(''),null,'original').preferSrc"));
 assert(!c.ev("playbackSource(exampleKey(W[0],0),W[0].ex[0].slice(0,3).join(''),null,'mine').recording"));
 c.click('#learn .card-edit');c.click('#menuEditCard');c.$('#eSent0').value='A: I will attempt it tomorrow.\nB: I will help.';assert.equal(c.ev('editorAudioURL(CARD_EDITOR,CARD_EDITOR.examples[0].key)'),null);c.click('#sSave');await wait(30);
 assert.equal(c.ev('exampleKey(W[0],0)'),dialogSlot);assert.equal(await c.ev('WFAudio.get(generatedKey(exampleKey(W[0],0)))'),undefined);assert.equal(await c.ev('WFAudio.get(exampleKey(W[0],0))'),undefined);assert(c.ev('originalAudioRemoved(exampleKey(W[0],0))'));
 // A replacement generated after the edit and a new recording remain independent.
 c.click('#learn .card-edit');c.click('#menuEditCard');c.w.__generated=wav;c.ev('stageEditorAudio(CARD_EDITOR,CARD_EDITOR.examples[0].key,__generated,true)');c.click('#sSave');await wait(30);c.click('#learn .card-edit');c.click('#menuEditCard');file(c,dialogSlot,'new personal recording');c.click('#sSave');await wait(30);
 // The compact editor cannot restore an original for edited text that has no matching source.
 c.click('#learn .card-edit');c.click('#menuEditCard');assert(c.$('[data-editor-restore-original="'+dialogSlot+'"]').disabled);c.click('#sCancel');
 assert(await c.ev('WFAudio.get(generatedKey(exampleKey(W[0],0)))'));assert(await c.ev('WFAudio.get(exampleKey(W[0],0))'));
 // Manual generation can be reverted to the matching bundled original without deleting personal audio.
 c.click('#learn .card-edit');c.click('#menuEditCard');c.w.__generated=wav;c.ev('stageEditorAudio(CARD_EDITOR,"word",__generated,true)');c.click('#sSave');await wait(30);
 c.click('#learn .card-edit');c.click('#menuEditCard');assert(!c.$('[data-editor-restore-original="word"]').disabled);c.click('[data-editor-restore-original="word"]');c.click('#sSave');await wait(30);
 assert.equal(await c.ev('WFAudio.get(generatedKey("w:attempt"))'),undefined);assert(await c.ev('WFAudio.get("w:attempt")'));
 c.w.dispatchEvent(new c.w.Event('pagehide'));c.w.close();
 for(const x of [a,b]){x.w.dispatchEvent(new x.w.Event('pagehide'));x.w.close()}
 console.log('PASS: compact card editor, safe original restoration, stale audio detachment, independent recordings, cancellation and rollback');
})().catch(e=>{console.error(e);process.exitCode=1});
