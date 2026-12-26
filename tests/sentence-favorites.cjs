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
 const a=app();a.click('[data-go="learn"]');
 const star='#learn .ex .sentence-star';
 a.click('#learn .trex');a.click(star);
 assert.equal(a.$(star).getAttribute('aria-pressed'),'true');
 assert.equal(a.w.localStorage.getItem('wf_favorites'),null);
 const key=a.$(star).dataset.sentenceStar;
 assert.deepEqual(JSON.parse(a.w.localStorage.wf_sentence_favorites),[key]);
 const b=app(a.snapshot());a.dom.window.close();
 b.click('[data-go="learn"]');assert.equal(b.$(star).getAttribute('aria-pressed'),'true');
 await b.ev("commitQuickExample(W[0],exampleKey(W[0],0),W[0].ex[0],{changed:true,split:['One more ','attempt','.'],translation:'Ещё одна попытка.'})");
 b.click('[data-go="blocks"]');b.click('#sentenceFavorites > summary');await wait(30);
 assert.equal(b.$$('.saved-sentence').length,1);assert(b.$('.saved-sentence').textContent.includes('One more attempt.'));
 assert(b.$('.saved-sentence').textContent.includes('Ещё одна попытка.'));
 b.ev('WFSpeech.play=(t,o)=>window.lastAudio=[t,o.key]');b.click('.saved-sentence .round');
 assert.equal(b.w.lastAudio[1],key);
 b.ev("reviewSentences([{x:['First sentence.','','','Первое предложение.']},{x:['Second sentence.','','','Второе предложение.']},{x:['No translation.','','','']}])");
 assert.equal(b.$('.sentence-cue').textContent,'First sentence.');assert(b.$('#lineAnswer').hidden);assert(!b.$('#lineGot').hidden);
 b.click('#lineReveal');assert.equal(b.$('#lineAnswer p').textContent,'Первое предложение.');
 b.click('#lineRUFirst');assert.equal(b.$('.sentence-cue').textContent,'Первое предложение.');assert(b.$('#lineAnswer').hidden);assert(b.$('#lineListen').hidden);
 b.click('#lineReveal');assert.equal(b.$('#lineAnswer p').textContent,'First sentence.');assert(!b.$('#lineListen').hidden);
 b.click('#lineGot');assert.equal(b.$('.sentence-cue').textContent,'Второе предложение.');assert(b.$('#lineAnswer').hidden);
 b.click('#lineAgain');assert.equal(b.$('.sentence-cue').textContent,'No translation.');b.click('#lineGot');assert.equal(b.$('.sentence-cue').textContent,'Второе предложение.');
 b.click('#lineENFirst');assert.equal(b.$('.sentence-cue').textContent,'Second sentence.');b.click('#lineGot');assert(b.$('#lineDone'));b.click('#lineDone');
 // The list remains in Blocks; Practice contains cards and the separate Drive.
 assert(!b.$('#lineReview'));
 b.click('[data-go="free"]');b.click('[data-tab="sentences"]');assert(!b.$('#sentenceCard').hidden);assert(!b.$('#mySentenceReview').disabled);
 const heard=[];let finish; b.w.capture=(t,o)=>{heard.push([t,o.lang||'en-US']);finish=o.onend};b.ev('WFSpeech.play=capture');
 b.$('#sentenceDriveDelay').value='1';b.click('#sentenceDriveStart');
 assert.deepEqual(heard,[['Ещё одна попытка.','ru-RU']]);assert(b.$('#sdAnswer').hidden);finish();await wait(1150);
 assert.deepEqual(heard,[['Ещё одна попытка.','ru-RU'],['One more attempt.','en-US']]);assert(!b.$('#sdAnswer').hidden);
 b.click('#sdStop');b.$('#sentenceDriveMode').value='ru';b.click('#sentenceDriveStart');assert(b.$('#sdAnswer').hidden);b.click('#sdShow');assert(!b.$('#sdAnswer').hidden);assert.equal(heard.at(-1)[1],'ru-RU');
 b.click('[data-go="blocks"]');assert.equal(b.ev('sentenceDrive'),null);
 b.click('#sentenceFavorites > summary');if(!b.$('#sentenceFavorites').open)b.click('#sentenceFavorites > summary');await wait(20);
 b.click('.saved-sentence .pill');assert.equal(b.$('#sheet .sentence-star').getAttribute('aria-pressed'),'true');
 b.click('#sheet .sentence-star');assert.equal(b.$$('.saved-sentence').length,0);
 assert.equal(b.$(star).getAttribute('aria-pressed'),'false');assert.equal(b.ev('W[0].ex[0][1]'),'attempt');
 const sync=require('../cloud-sync.js'),old=sync.snapshot(b.w.localStorage);delete old.wf_sentence_favorites;
 assert.equal(sync.normalized(old).wf_sentence_favorites,null);
 assert.equal(sync.fingerprint(old),sync.fingerprint(sync.normalized(old)));
 b.dom.window.close();console.log('PASS: sentence favorite, reload, edit, translation, playback, removal, legacy sync');process.exit()
})().catch(e=>{console.error(e);process.exit(1)})
