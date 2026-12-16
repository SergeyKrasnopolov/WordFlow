const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {IDBFactory}=require('fake-indexeddb');
const source=fs.readFileSync(path.join(__dirname,'..','library-sync.js'),'utf8'),lib=require('../library-sync.js');
const word=(id,block=3,def='Definition')=>({id,block,en:id,stem:id,tr:'',ru:'слово',def,defRu:'',syn:['term'],ex:[['A ',id,' example.','Перевод','wfmedia:audio',id+':ex0']],image:'data:image/png;base64,abc',importAudio:{word:{text:id,src:'wfmedia:word'}},ankiSource:'deck.apkg',ankiDeckName:'Deck'});
const block=(index=3)=>({id:'deck-1',index,name:'Deck',custom:false});
const snap=(ws,bs)=>lib.snapshot(ws,bs,3);
const withRevision=(m,rev=1)=>new Map([...m].map(([k,v])=>[k,{...v,revision:rev++}]));
const k=lib.key('card','alpha');
const a=snap([word('alpha')],[block()]),b=snap([word('alpha',12)],[block(12)]);
assert(lib.equal(a.get(k).payload,b.get(k).payload),'Local numeric block indices never enter the wire format');
assert(!JSON.stringify([...a.values()]).includes('wfmedia:'));assert(!JSON.stringify([...a.values()]).includes('data:image'));
assert.equal(lib.compare(a,new Map(),new Map()).push.length,2);
const shared=snap([{...word('alpha'),extraBlocks:[4],mergedIds:['old-alpha']}],[block(),{id:'deck-2',index:4,name:'Second',custom:false}]);
const sharedRemote=snap([{...word('alpha',12),extraBlocks:[13],mergedIds:['old-alpha']}],[block(12),{id:'deck-2',index:13,name:'Second',custom:false}]);
assert(lib.equal(shared.get(k).payload,sharedRemote.get(k).payload));
assert.deepEqual(shared.get(k).payload.extraBlockIds,['deck-2']);
assert.deepEqual(shared.get(k).payload.mergedIds,['old-alpha']);
assert.deepEqual(lib.mergeCard(word('alpha'),shared.get(k),3).card.mergedIds,['old-alpha']);
const preDeleted=lib.snapshot([],[],3,['attempt']);assert.equal(lib.compare(preDeleted,new Map(),new Map()).push[0].payload,null);
assert.equal(lib.compare(b,new Map(),withRevision(a)).push.length,0);
const base=withRevision(a);
const changed=snap([word('alpha',3,'Edited')],[block()]);
assert.equal(lib.compare(changed,base,base).push.length,1);
assert.equal(lib.compare(a,base,withRevision(changed,3)).pull.length,1);
const other=snap([word('alpha',3,'Other edit')],[block()]);
assert.equal(lib.compare(other,base,withRevision(changed,3)).conflicts.length,1);
assert.equal(lib.compare(other,base,withRevision(changed,3),'cloud').pull.length,1);
assert.equal(lib.compare(other,base,withRevision(changed,3),'local').push.length,1);
assert.equal(lib.compare(other,base,withRevision(changed,3),lib.cardConflictSide).push.length,1);
assert.equal(lib.compare(other,new Map(),withRevision(changed,3),lib.cardConflictSide).pull.length,1);
const tombstone=new Map(base);tombstone.set(k,{...base.get(k),payload:null,revision:3});
assert.equal(lib.compare(a,base,tombstone).pull[0].payload,null);
assert.equal(lib.compare(a,new Map(),tombstone).conflicts.length,1);
assert.equal(lib.compare(snap([],[block()]),base,base).push[0].payload,null);
const old=word('alpha');const merged=lib.mergeCard(old,changed.get(k),17);
assert.equal(merged.card.block,17);assert.equal(merged.card.image,old.image);assert.equal(merged.card.ex[0][4],'wfmedia:audio');assert.deepEqual(merged.stale,['d:alpha']);
assert.equal(merged.card.importAudio.word.src,'wfmedia:word');
assert.throws(()=>lib.validate('block','__proto__',{name:'X',custom:true}));
assert.throws(()=>lib.validate('card','alpha',{...a.get(k).payload,ex:[['','','','','data:audio','alpha:ex0']]}));
// Two independent devices with real IndexedDB checkpoints and a revisioned simulated API.
const server=new Map();let seq=0,uploaded=0,downloaded=0;
async function request(url,opts={}){
 if(opts.method==='POST'){
  const changes=opts.body.p_changes;
  for(const row of changes){if((server.get(lib.key(row.kind,row.item_id))?.revision||0)!==row.expected)throw Error('Conflict')}
  return changes.map(row=>{const out={kind:row.kind,item_id:row.item_id,revision:++seq,payload:row.payload};server.set(lib.key(row.kind,row.item_id),out);uploaded++;return structuredClone(out)});
 }
 const cursor=Number(url.match(/revision=gt\.(\d+)/)[1]),rows=[...server.values()].filter(r=>r.revision>cursor).sort((a,b)=>a.revision-b.revision).slice(0,250);downloaded+=rows.length;return structuredClone(rows);
}
function device(initial){
 let rows=new Map(initial);const local=new Map(),storage={getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)};
 const ctx=vm.createContext({document:{},indexedDB:new IDBFactory(),localStorage:storage,WordFlowLibrarySnapshot:async()=>({rows:new Map(rows)}),WordFlowLibraryApply:async(_,changes)=>{for(const r of changes){const k=lib.key(r.kind,r.item_id);if(r.payload===null)rows.delete(k);else rows.set(k,r)}}});
 vm.runInContext(source,ctx);
 return {get rows(){return rows},set rows(v){rows=new Map(v)},sync:choice=>ctx.WFLibrarySync.run({account:'test-account',request,canApply:()=>true,choice}),reset:()=>ctx.WFLibrarySync.reset()};
}
(async()=>{
 const phone=device(a),pc=device(new Map());
 let r=await phone.sync();assert.equal(r.uploaded,2);assert.equal(uploaded,2);
 r=await phone.sync();assert.equal(r.uploaded,0);assert.equal(downloaded,0,'No echo download for acknowledged revisions');
 r=await pc.sync();assert.equal(r.downloaded,2);assert.equal(pc.rows.size,2);
 pc.rows=changed;await pc.sync();assert.equal(uploaded,3);
 r=await phone.sync();assert.equal(r.downloaded,1);assert.equal(phone.rows.get(k).payload.def,'Edited');
 phone.rows=other;pc.rows=snap([word('alpha',3,'Third edit')],[block()]);await pc.sync();
 r=await phone.sync();assert.equal(r.uploaded,1);assert.equal(phone.rows.get(k).payload.def,'Other edit');
 r=await pc.sync();assert.equal(r.downloaded,1);assert.equal(pc.rows.get(k).payload.def,'Other edit');
 const fresh=device(a);r=await fresh.sync();assert.equal(r.downloaded,1);assert.equal(fresh.rows.get(k).payload.def,'Other edit');
 phone.rows=snap([],[block()]);await phone.sync();r=await pc.sync();assert.equal(r.downloaded,1);assert(!pc.rows.has(k));const oldCount=uploaded;await pc.sync();assert.equal(uploaded,oldCount);
 await pc.reset();console.log('PASS: incremental library, stable block IDs, media exclusion, automatic card revision selection, two-device sync and tombstones');
})().catch(e=>{console.error(e);process.exitCode=1});
