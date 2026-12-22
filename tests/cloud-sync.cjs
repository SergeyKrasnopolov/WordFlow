const assert=require('node:assert/strict');
const {KEYS,snapshot,normalized,mergeProgress,apply}=require('../cloud-sync.js');
const study=require('../study.js');
const empty=Object.fromEntries(KEYS.map(k=>[k,null]));
const frame=(progress,next=[],favorites=[],daily=null)=>({...empty,wf_progress:JSON.stringify(progress),wf_next:JSON.stringify(next),wf_favorites:JSON.stringify(favorites),wf_daily_learn:daily&&JSON.stringify(daily)});
const day=(ids,extra=0)=>({date:'2026-12-20',ids,extra});
const time=Date.parse('2026-12-19T10:00:00Z');
const rate=(s,k,t)=>study.rate(s,k,time+t,{source:'manual'});
const first=rate(null,'good',0),phone=rate(first,'hard',60000),pc=rate(first,'good',120000);
const common=frame({x:first,reset:first},['x','y'],['a','b'],day(['x']));
const local=frame({x:phone,y:first},['y','z'],['a','c'],day(['x','y'],5));
const remote=frame({x:pc,z:first,reset:first},['x','y','k'],['a','b','d'],day(['x','z']));
const merged=mergeProgress(local,remote,common);
const cards=JSON.parse(merged.wf_progress);
assert.deepEqual(Object.keys(cards).sort(),['x','y','z']);
assert.deepEqual(cards.x.history.map(x=>x.rating),[3,2,3]);
assert.equal(study.successCount(cards.x),2);
assert.deepEqual(cards.x.card,pc.card);
assert.deepEqual(JSON.parse(merged.wf_daily_learn),day(['x','z','y'],5));
assert.deepEqual(JSON.parse(merged.wf_favorites),['a','d','c']);
assert.deepEqual(JSON.parse(merged.wf_next),['y','k','z']);
assert.deepEqual(mergeProgress(merged,merged,common),merged);
assert.deepEqual(mergeProgress(empty,merged,merged),merged);
assert.deepEqual(JSON.parse(mergeProgress(local,remote).wf_progress),{...cards,reset:first});
const corrected=rate(null,'hard',0);
const edit=mergeProgress(frame({x:corrected}),frame({x:pc}),frame({x:first}));
assert.deepEqual(JSON.parse(edit.wf_progress).x.history.map(x=>x.rating),[2,3]);
assert.equal(JSON.parse(mergeProgress(frame({x:study.deferKnown(first,time+300000)}),remote,common).wf_progress).x.deferredUntil,study.deferKnown(first,time+300000).deferredUntil);
assert.deepEqual(mergeProgress(frame({}),frame({x:first}),frame({x:first})).wf_progress,'{}');
assert.deepEqual(mergeProgress(frame({}),frame({x:pc}),frame({x:first})).wf_progress,JSON.stringify({x:pc}));
assert.throws(()=>normalized({...empty,wf_progress:'[]'}));
const m=new Map([['wf_progress','{"a":1}'],['wf_user_words','{"private":1}'],['wf_theme','"dark"']]);
const s={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
const data=snapshot(s);assert(!('wf_user_words'in data));assert.equal(data.wf_progress,'{"a":1}');assert.equal(Object.keys(data).length,KEYS.length);
apply(s,{...data,wf_progress:'{"a":2}'});assert.equal(s.getItem('wf_progress'),'{"a":2}');assert.equal(s.getItem('wf_user_words'),'{"private":1}');
assert.throws(()=>normalized({...data,wf_progress:'not JSON'}));assert.throws(()=>normalized({...data,wf_progress:{}}));
console.log('PASS: automatic progress merge, payload allowlist, local progress application');

const {shortState}=require('../cloud-sync.js');
const synced={signedIn:true,online:true,busy:false,conflict:false,message:'ok',dirty:false};
assert.equal(shortState(synced),'ok');
assert.equal(shortState({...synced,dirty:true}),'pending');
assert.equal(shortState({...synced,online:false}),'offline');
assert.equal(shortState({...synced,busy:true}),'busy');

assert.equal(shortState({...synced,message:'waiting'}),'waiting');
assert.equal(shortState({...synced,message:'error'}),'error');
assert.equal(shortState({...synced,signedIn:false}),'local');
console.log('PASS: collapsed progress sync status');


assert.equal(shortState({...synced,conflict:true,message:'error'}),'error');

// Run the real UI code against a simulated Data API. First upload must not
// depend on confirm(), nor expose a download button when no cloud row exists.
(async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),{webcrypto}=require('node:crypto');
 const nodes=new Map();
 function node(k){if(!nodes.has(k))nodes.set(k,{hidden:false,disabled:false,textContent:'',value:'',dataset:{},classList:{toggle(){}},setAttribute(){},focus(){},after(){},querySelector:node});return nodes.get(k)}
 const el=node('wfCloud'),panel=node('wfSyncPanel'),storage=new Map();
 const raw={get length(){return storage.size},key:i=>[...storage.keys()][i],getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
 raw.setItem('wf_progress','{"example":1}');
 raw.setItem('wordflow.cloud.v1.default.session',JSON.stringify({access_token:'test',refresh_token:'test',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'test',email:'test@example.invalid'}}));
 let race=false,atHome=true,row=null,posts=0,patches=0,gets=0,reloads=0,polls=0;
 const ctx={indexedDB:new (require('fake-indexeddb').IDBFactory)(),document:{createElement:node,getElementById:node,documentElement:{lang:'en'},hidden:false,querySelector:k=>k==='.scr.on'?{id:atHome?'home':'review'}:null,addEventListener(){}},localStorage:raw,navigator:{onLine:true},crypto:webcrypto,TextEncoder,AbortController,setTimeout,clearTimeout,setInterval(){polls++},addEventListener(){},dispatchEvent(){},Event:class{},location:{reload(){reloads++}},WordFlowPrepareCloudReload(){},confirm(){throw Error('Native confirm must not be used')},fetch:async(url,options)=>{
  if(options.method==='POST'){posts++;const p=JSON.parse(options.body);row={revision:p.revision,payload:p.payload}}
  else if(options.method==='PATCH'){patches++;
   if(race){race=false;row={revision:row.revision+1,payload:{...row.payload,wf_progress:'{"example":3,"pc":1}'}};return {ok:true,json:async()=>[]}}
   assert(url.includes('revision=eq.'+row.revision));const p=JSON.parse(options.body);row={revision:p.revision,payload:p.payload}}
  else gets++;
  return {ok:true,json:async()=>row?[row]:[]}
 }};
 vm.runInNewContext(fs.readFileSync(require.resolve('../cloud-sync.js'),'utf8'),ctx);
 const wait=async()=>{for(let i=0;i<100&&ctx.WFCloud.isBusy();i++)await new Promise(r=>setTimeout(r,5));assert(!ctx.WFCloud.isBusy(),'sync finished')};
 await wait();assert(!nodes.has('[data-cloud-download]'));assert(!nodes.has('[data-cloud-upload]'));assert.equal(posts,1);assert.equal(row.payload.wf_progress,'{"example":1}');assert.equal(raw.getItem('wf_progress'),'{"example":1}');assert.equal(node('.wf-sync-state').dataset.syncState,'ok');assert.equal(reloads,0);
 const before=gets;
 assert.equal(polls,0,'no periodic cloud polling');
 ctx.WFCloud.changed('wf_progress');await new Promise(r=>setTimeout(r,1100));assert.equal(gets,before,'unchanged data makes no request');
 raw.setItem('wf_progress','{"example":2}');ctx.WFCloud.changed('wf_progress');
 raw.setItem('wf_progress','{"example":3}');ctx.WFCloud.changed('wf_progress');
 await new Promise(r=>setTimeout(r,1100));await wait();assert.equal(gets,before+1);assert.equal(patches,1);assert.equal(row.payload.wf_progress,'{"example":3}');
 const after=gets;ctx.WFCloud.changed('wf_progress');await new Promise(r=>setTimeout(r,1100));assert.equal(gets,after,'no repeated sync while idle');
 raw.setItem('wf_session_learn','{"i":4}');raw.setItem('wf_daily_goal','25');
 raw.setItem('wf_progress','{"example":3,"phone":1}');
 race=true;atHome=false;await ctx.WFCloud.sync();
 assert.equal(reloads,0);assert.equal(node('.wf-sync-state').dataset.syncState,'waiting');
 assert.deepEqual(JSON.parse(row.payload.wf_progress),{example:3,pc:1,phone:1});
 assert.equal(row.payload.wf_session_learn,null);
 atHome=true;await ctx.WFCloud.sync();
 assert.equal(reloads,1);
 const readState=key=>new Promise((resolve,reject)=>{
  const db=ctx.indexedDB.open('wordflow-progress-merge-v1');
  db.onsuccess=()=>{const req=db.result.transaction('snapshots').objectStore('snapshots').get(['default','test',key]);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)};
 });
 assert.equal((await readState('common')).revision,row.revision);
 assert.equal(JSON.parse((await readState('recovery')).local.wf_progress).phone,1);
 assert.equal(raw.getItem('wf_progress'),row.payload.wf_progress);
 assert.equal(raw.getItem('wf_session_learn'),'{"i":4}');assert.equal(raw.getItem('wf_daily_goal'),'25');
 console.log('PASS: automatic first upload, batching, compare-and-swap retry, deferred apply, local sessions');
})().catch(e=>{console.error(e);process.exitCode=1});

const {fingerprint}=require('../cloud-sync.js');
const queue={ids:['a','b'],i:0,highWater:0,source:'review',ui:{answer:'a'}};
const f1={...data,wf_session_learn:JSON.stringify(queue)};
assert.equal(fingerprint(f1),fingerprint({...f1,wf_session_learn:JSON.stringify({...queue,ui:{answer:'abcd',shown:true}})}));
assert.equal(fingerprint(f1),fingerprint({...f1,wf_session_learn:JSON.stringify({...queue,i:1})}));
assert.notEqual(fingerprint(f1),fingerprint({...f1,wf_progress:'{"a":2}'}));
console.log('PASS: transient UI does not dirty progress; only shared data changes do');

// Different import order, deferred library download and concurrent offline edits.
{
 const storage=()=>{
  const values=new Map();
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 };
 const phone=storage(),pc=storage(),phoneIds=new Map([[0,'builtin:0'],[3,'office'],[4,'potter']]),pcIds=new Map([[0,'builtin:0'],[4,'office'],[3,'potter']]);
 phone.setItem('wf_blocks','[0,3]');
 const shared=snapshot(phone,phoneIds);
 assert.equal(shared.wf_blocks,'["builtin:0","office"]');
 apply(pc,shared,pcIds);assert.equal(pc.getItem('wf_blocks'),'[0,4]');
 pc.setItem('wf_blocks','[4]');phone.setItem('wf_blocks','[0,3,4]');
 const both=mergeProgress(snapshot(pc,pcIds),snapshot(phone,phoneIds),shared);
 assert.equal(both.wf_blocks,'["office","potter"]');
 apply(pc,both,new Map([[0,'builtin:0'],[3,'potter']]));
 assert.equal(pc.getItem('wf_blocks'),'[3]');
 assert.equal(pc.getItem('wf_pending_block_ids'),'["office"]');
 assert.equal(snapshot(pc,new Map([[0,'builtin:0'],[3,'potter']])).wf_blocks,both.wf_blocks);
 apply(pc,both,pcIds);assert.equal(pc.getItem('wf_pending_block_ids'),null);
 assert.equal(normalized({...shared,wf_blocks:'[0,3]'}).wf_blocks,null);
 apply(pc,{...shared,wf_blocks:'[]'},pcIds);assert.equal(pc.getItem('wf_blocks'),'[]');
 console.log('PASS: selected blocks follow IDs across devices, including pending and deselected blocks');
}
