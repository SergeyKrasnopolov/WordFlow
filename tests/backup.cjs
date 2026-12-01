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
 const ar=await open(idb,'wordflow-audio',['recordings']);const voice=await read(ar,'recordings','d:attempt');assert(voice);assert.equal(voice.type,'audio/webm');ar.close();
 const ir=await open(idb,'wordflow-imports',['cards','blocks','media']);assert.equal((await read(ir,'cards','anki-1')).en,'hello');assert.equal((await read(ir,'blocks','deck-1')).name,'Deck');const restoredImage=await read(ir,'media','wfmedia:img1');assert(restoredImage);assert.equal(restoredImage.type,'image/png');ir.close();
 await assert.rejects(()=>w.WFBackup.importBackup(new Blob(['{}'])),/supported WordFlow backup/);
 dom.window.close();console.log('PASS: WordFlow backup exports/restores localStorage, personal audio, imported cards, blocks and media; rejects invalid files');
})().catch(e=>{console.error(e);process.exitCode=1});