const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const readBlob=(blob,w)=>typeof blob.text==='function'?blob.text():new Promise((resolve,reject)=>{const reader=new w.FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsText(blob)});
function open(factory,name,stores){return new Promise((resolve,reject)=>{const q=factory.open(name,1);q.onupgradeneeded=()=>stores.forEach(s=>q.result.createObjectStore(s,s==='cards'||s==='blocks'?{keyPath:'id'}:undefined));q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
function write(db,name,fn){return new Promise((resolve,reject)=>{const tx=db.transaction(name,'readwrite');fn(tx.objectStore(name));tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error)})}
function read(db,name,key){return new Promise((resolve,reject)=>{const q=db.transaction(name).objectStore(name).get(key);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
(async()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window,idb=new IDBFactory();w.indexedDB=idb;
 w.Capacitor={isNativePlatform:()=>true,Plugins:{Filesystem:{writeFile:async({data})=>{w.__backup=data;return{uri:'file:///backup.json'}}},Share:{share:async()=>{w.__shared=true}}}};
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backup.js'),'utf8'),dom.getInternalVMContext());
 w.localStorage.setItem('wf_progress','{"attempt":{"seen":true}}');w.localStorage.setItem('wf_audio_settings','{"speed":1.25}');
 const audio=await open(idb,'wordflow-audio',['recordings']);await write(audio,'recordings',s=>s.put(new Blob(['personal voice'],{type:'audio/webm'}),'d:attempt'));audio.close();
 const imports=await open(idb,'wordflow-imports',['cards','blocks','media']);
 await write(imports,'cards',s=>s.put({id:'anki-1',en:'hello',block:0}));await write(imports,'blocks',s=>s.put({id:'deck-1',name:'Deck',index:0}));await write(imports,'media',s=>s.put(new Blob(['image-data'],{type:'image/png'}),'wfmedia:img1'));imports.close();
 await w.WFBackup.exportBackup();assert(w.__shared);const json=Buffer.from(w.__backup,'base64').toString('utf8'),data=JSON.parse(json);
 assert.equal(data.format,'WordFlowBackup');assert(data.localStorage.wf_progress);assert.equal(data.databases[0].stores.recordings[0][1].__wfType,'Blob');
 w.localStorage.clear();w.localStorage.setItem('wf_progress','{}');
 const a2=await open(idb,'wordflow-audio',['recordings']);await write(a2,'recordings',s=>s.clear());a2.close();
 const i2=await open(idb,'wordflow-imports',['cards','blocks','media']);for(const name of ['cards','blocks','media'])await write(i2,name,s=>s.clear());i2.close();
 await w.WFBackup.importBackup(new Blob([json],{type:'application/json'}));
 assert.equal(w.localStorage.getItem('wf_progress'),'{"attempt":{"seen":true}}');assert(w.localStorage.getItem('wf_audio_settings'));
 const ar=await open(idb,'wordflow-audio',['recordings']);const voice=await read(ar,'recordings','d:attempt');assert(voice);ar.close();
 const ir=await open(idb,'wordflow-imports',['cards','blocks','media']);assert.equal((await read(ir,'cards','anki-1')).en,'hello');assert.equal((await read(ir,'blocks','deck-1')).name,'Deck');const restoredImage=await read(ir,'media','wfmedia:img1');assert(restoredImage);ir.close();
 await assert.rejects(()=>w.WFBackup.importBackup(new Blob(['{}'])),/supported WordSkill backup/);
 // Reject invalid keys before touching current data.
 const bad=JSON.parse(json);bad.databases.find(d=>d.name==='wordflow-imports').stores.cards[0][1].id='other-id';
 await assert.rejects(()=>w.WFBackup.importBackup(new Blob([JSON.stringify(bad)])),/Invalid card or block ID/);
 assert.equal(w.localStorage.getItem('wf_progress'),'{"attempt":{"seen":true}}');
 // A failure in local storage after both databases have been written must roll back.
 const changed=JSON.parse(json);changed.localStorage.wf_progress='{"changed":true}';changed.databases.find(d=>d.name==='wordflow-imports').stores.cards[0][1].en='changed';
 const setItem=w.Storage.prototype.setItem;let failOnce=true;w.Storage.prototype.setItem=function(k,v){if(failOnce&&k==='wf_progress'&&v==='{"changed":true}'){failOnce=false;throw Error('simulated quota')}return setItem.call(this,k,v)};
 try{await assert.rejects(()=>w.WFBackup.importBackup(new Blob([JSON.stringify(changed)])),/original data restored/)}finally{w.Storage.prototype.setItem=setItem}
 assert.equal(w.localStorage.getItem('wf_progress'),'{"attempt":{"seen":true}}');
 const check=await open(idb,'wordflow-imports',['cards','blocks','media']);assert.equal((await read(check,'cards','anki-1')).en,'hello');check.close();
 // Emulate termination after a journal was committed, then verify recovery on next launch.
 const journal=await open(idb,'wordflow-restore-journal',['state']);
 await write(journal,'state',st=>st.put({localStorage:{wf_progress:'{"recovered":true}'},databases:[{name:'wordflow-audio',stores:{recordings:[]}},{name:'wordflow-imports',stores:{cards:[['anki-1',{id:'anki-1',en:'recovered',block:0}]],blocks:[],media:[]}}]},'pending'));journal.close();
 assert.equal(await w.WFBackup.recoverPending(),true);assert.equal(await w.WFBackup.recoverPending(),false);
 assert.equal(w.localStorage.getItem('wf_progress'),'{"recovered":true}');
 const recovered=await open(idb,'wordflow-imports',['cards','blocks','media']);assert.equal((await read(recovered,'cards','anki-1')).en,'recovered');recovered.close();
 console.log('PASS: rollback after failed storage write and interrupted restore recovery');

 Object.assign(w,{Blob,TextEncoder,TextDecoder,WFKokoro:require('../kokoro-local.js')});
 Object.defineProperty(w.crypto,'subtle',{value:crypto.subtle});
 const voiceKey=w.WFKokoro.cacheKey('Hello.','am_michael');
 const cache=await open(idb,'wordflow-kokoro-cache-v1',['audio']);
 await write(cache,'audio',st=>{
   st.put({blob:new Blob(['Hello audio'],{type:'audio/webm'})},voiceKey);
   st.put({blob:new Blob(['unrelated'],{type:'audio/webm'})},w.WFKokoro.cacheKey('Other.','af_heart'));
 });
 w.localStorage.setItem('wf_stories','[{"text":"Hello."}]');
 const fullAudio=await open(idb,'wordflow-audio',['recordings']);
 await write(fullAudio,'recordings',st=>st.put(new Blob(['mine'],{type:'audio/ogg'}),'story-1'));
 const fullImports=await open(idb,'wordflow-imports',['cards','blocks','media']);
 await write(fullImports,'media',st=>st.put(new Blob([new Uint8Array(4200000)],{type:'image/png'}),'wfmedia:photo'));
 const pack=await w.WFBackup.buildFull(new Set(['Hello.']));
 w.localStorage.clear();w.indexedDB=new IDBFactory();
 const broken=new Uint8Array(await pack.arrayBuffer());broken[broken.length-1]^=1;
 await assert.rejects(w.WFBackup.importFull(new Blob([broken])),/checksum/);
 assert.equal(w.localStorage.length,0);
 assert.equal(await w.WFBackup.importFull(pack),1);
 assert.equal(w.localStorage.wf_progress,'{"recovered":true}');
 assert.equal(JSON.parse(w.localStorage.wf_stories)[0].text,'Hello.');
 const dst=await open(w.indexedDB,'wordflow-kokoro-cache-v1',['audio']);
 assert.equal(await (await read(dst,'audio',voiceKey)).blob.text(),'Hello audio');
 assert.equal(await (await read(await open(w.indexedDB,'wordflow-audio',['recordings']),'recordings','story-1')).text(),'mine');
 assert.equal((await read(await open(w.indexedDB,'wordflow-imports',['cards','blocks','media']),'media','wfmedia:photo')).size,4200000);
 console.log('PASS: full profile, story voice, personal recording, picture, cache scope and checksum');
 dom.window.close();console.log('PASS: WordFlow backup exports/restores localStorage, personal audio, imported cards, blocks and media; rejects invalid files');
})().catch(e=>{console.error(e);process.exitCode=1});