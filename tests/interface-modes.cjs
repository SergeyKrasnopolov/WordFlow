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
{
 const a=app(),mode=()=>a.w.document.documentElement.dataset.interfaceMode;
 const show=q=>a.w.getComputedStyle(a.$(q)).display!=='none';
 assert.equal(mode(),'basic');
 a.ev('openSettings()');
 assert(show('#settingsAudio'));assert(!show('#settingsMicrophone'));assert(!show('#settingsLanguageTools'));
 assert(!show('#nav [data-go="free"]'));assert(show('#nav [data-go="learn"]'));
 const before=a.ev('JSON.stringify({PROG,W,OWN_EXAMPLE_MODES,SEL:[...SEL],audio:WFSpeech.settings()})');
 a.click('[data-interface-choice="standard"]');
 assert.equal(mode(),'standard');assert(show('#nav [data-go="free"]'));assert(show('#settingsMicrophone'));assert(!show('#settingsLanguageTools'));
 a.click('[data-interface-choice="advanced"]');assert.equal(mode(),'advanced');assert(show('#settingsLanguageTools'));
 assert.equal(a.ev('JSON.stringify({PROG,W,OWN_EXAMPLE_MODES,SEL:[...SEL],audio:WFSpeech.settings()})'),before);
 a.click('[data-interface-choice="basic"]');a.click('#settingsAudio');
 assert(a.$('#kokoroBatch').classList.contains('ui-advanced'));
 assert.equal(a.w.localStorage.getItem('wf_interface_complexity'),'"basic"');
 a.dom.window.close();
}
{
 const a=app({wf_audio_settings:JSON.stringify({autoplayLevel:'off'}),wf_progress:JSON.stringify({attempt:'learning'})});
 assert.equal(a.w.document.documentElement.dataset.interfaceMode,'advanced');
 a.ev('openSettings()');a.click('[data-interface-choice="standard"]');
 const b=app({wf_interface_complexity:a.w.localStorage.getItem('wf_interface_complexity')});
 assert.equal(b.w.document.documentElement.dataset.interfaceMode,'standard');
 a.dom.window.close();b.dom.window.close();
}
console.log('PASS: interface tiers, existing-user default, saved preference, visible controls and unchanged learning data');process.exit()
