const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test/'}),w=dom.window;
w.Audio=class{play(){return Promise.resolve()}pause(){}};
w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=new IDBFactory();w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
try{
 for(const file of ['profiles.js','data.js','practice-stories.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext(),{filename:file});
 const $=s=>w.document.querySelector(s),click=s=>{assert($(s),s);$(s).click()};
 assert($('#wfProfileButton'),'profile icon present on clean installation');
 click('#settingsBtn');assert($('#settingsDone'),'Home settings opens on empty storage');assert($('#sentenceLine'),'Underline preference is in Interface');assert.equal($('#sentenceLine').value,'full');$('#sentenceLine').value='line';$('#sentenceLine').dispatchEvent(new w.Event('change',{bubbles:true}));assert.equal(w.document.documentElement.dataset.line,'line');assert.equal(w.WFProfiles.storage.getItem('wf_line'),'line');click('#settingsAudio');assert.equal($('#kokoroScope').value,'priority');assert([...$('#kokoroScope').options].some(o=>o.value==='category:0'));assert($('#kokoroPriorityWords'));assert($('#kokoroImportPack').compareDocumentPosition($('#kokoroExportPack'))&w.Node.DOCUMENT_POSITION_FOLLOWING);assert(!$('#sheet [data-line]'));assert(!$('#sentenceLine'));click('#settingsBack');assert.equal($('#sentenceLine').value,'line');assert($('#ovl').classList.contains('on'));assert(!$('#sheet #resetBtn'));assert(!$('#sheet #exportBackupBtn'));click('#settingsDone');
 assert($('#wfCloud #exportBackupBtn')&&$('#wfCloud #importBackupBtn')&&$('#wfCloud #resetBtn'));assert.equal(typeof $('#exportBackupBtn').onclick,'function');assert.equal(typeof $('#backupFileInput').onchange,'function');$('#wfCloud').open=true;click('#resetBtn');assert($('#confirmReset'));assert(!$('#wfCloud').open);click('#sCancel');assert($('#wfCloud').open);assert(!$('#ovl').classList.contains('on'));click('#resetBtn');assert.equal(w.WordFlowHandleBack(),true);assert($('#wfCloud').open);
 $('#wfCloud').open=true;assert.equal(w.WordFlowHandleBack(),true);assert.equal($('#wfCloud').open,false);
 click('[data-go="learn"]');click('#learn .card-edit');click('#menuSettings');assert($('#settingsDone'),'Card settings opens on empty storage');assert($('#ovl').classList.contains('on'));
 click('#settingsBack');click('#menuEditCard');assert($('#cardEditorForm'),'Pencil opens the card editor');assert($('#eDef').value.trim(),'Card definition available');assert($('#ovl').classList.contains('on'));
 console.log('PASS: clean storage, profile data, reset cancellation, Home settings, card settings and card editor');
}finally{w.close()}
