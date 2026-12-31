const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{pretendToBeVisual:true,runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','reading.js','app.js','anki-import.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}

(async()=>{
 const a=app({wf_interface_complexity:'"advanced"',wf_progress:JSON.stringify({attempt:'learning'})});
 const {ev,$,w}=a;
 ev("W[0].def+=' || an effort made to achieve something';NAV.review.startWith(W[0])");
 a.click('[data-go="review"]');
 const star=()=>$('#review .definition-star'),key=()=>star().dataset.definitionStar;
 assert(!star().hidden);const one=key();star().click();assert.equal(star().getAttribute('aria-pressed'),'true');
 a.click('#review [data-def-next]');const two=key();assert.notEqual(two,one);assert.equal(star().getAttribute('aria-pressed'),'false');star().click();
 assert.deepEqual(JSON.parse(w.localStorage.wf_definition_favorites),[one,two]);
 a.click('#review [data-def-prev]');assert.equal(star().getAttribute('aria-pressed'),'true');star().click();
 assert.deepEqual(JSON.parse(w.localStorage.wf_definition_favorites),[two]);
 assert.equal(w.localStorage.getItem('wf_favorites'),null);assert.equal(w.localStorage.getItem('wf_sentence_favorites'),null);
 a.click('[data-go="blocks"]');const panel=$('#definitionFavorites');$('#textFavorites').open=true;a.click('[data-favorite-tab="definitions"]');panel.refresh();assert.equal(panel.querySelector('summary span').textContent,'1');assert(panel.textContent.includes('an effort made'));assert.equal($('#textFavorites > summary span').textContent,'1');assert($('#sentenceFavorites').hidden);a.click('[data-favorite-tab="sentences"]');assert(panel.hidden);assert(!$('#sentenceFavorites').hidden);a.click('[data-favorite-tab="definitions"]');assert(!panel.hidden);
 ev("openWordInfo(W[0])");assert.equal(a.$$('#sheet .definition-star').length,2);assert.equal(a.$$('#sheet .definition-star')[1].getAttribute('aria-pressed'),'true');a.click('#sCancel');
 // A changed definition retains its star, not the page index or the audio key.
 ev("const testRows=editorSenses(W[0]);testRows[1].text='an effort to achieve a goal';migrateDefinitionFavorites(W[0],testRows);packEditorSenses({draft:W[0],senses:testRows});saveUser(W[0]);renderBlocks()");
 const newKey=ev("definitionFavoriteKey(W[0],'an effort to achieve a goal')");
 assert.deepEqual(JSON.parse(w.localStorage.wf_definition_favorites),[newKey]);
 const b=app(a.snapshot());b.click('[data-go="review"]');b.click('#review [data-def-next]');assert.equal(b.$('#review .definition-star').getAttribute('aria-pressed'),'true');
 b.click('[data-go="blocks"]');b.$('#textFavorites').open=true;b.click('[data-favorite-tab="definitions"]');b.$('#definitionFavorites').refresh();b.$('#definitionFavorites .definition-star').click();
 assert.deepEqual(JSON.parse(b.w.localStorage.wf_definition_favorites),[]);
 const cloud=require('../cloud-sync.js'),older=Object.fromEntries(cloud.KEYS.filter(k=>k!=='wf_definition_favorites').map(k=>[k,null]));
 assert.equal(cloud.normalized(older).wf_definition_favorites,null);
 assert.equal(cloud.mergeProgress({...older,wf_definition_favorites:JSON.stringify([newKey])},older).wf_definition_favorites,JSON.stringify([newKey]));
 a.w.close();b.w.close();console.log('PASS: independent definition favorites, meanings, editing, reload, list and cloud compatibility');process.exit()
})().catch(e=>{console.error(e);process.exit(1)});
