const assert=require('node:assert/strict');
const {KEYS,snapshot,normalized,plan,apply}=require('../cloud-sync.js');
assert.equal(plan('a',null,null,null),'first-upload');
assert.equal(plan('a','b',null,1),'first-choice');
assert.equal(plan('a','a',null,1),'equal');
assert.equal(plan('new','old',{revision:1,hash:'old'},1),'upload');
assert.equal(plan('old','new',{revision:1,hash:'old'},2),'download');
assert.equal(plan('local','remote',{revision:1,hash:'old'},2),'conflict');
assert.equal(plan('a',null,{revision:1,hash:'a'},null),'conflict');
const m=new Map([['wf_progress','{"a":1}'],['wf_user_words','{"private":1}'],['wf_theme','"dark"']]);
const s={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
const data=snapshot(s);assert(!('wf_user_words'in data));assert.equal(data.wf_progress,'{"a":1}');assert.equal(Object.keys(data).length,KEYS.length);
apply(s,{...data,wf_progress:'{"a":2}'});assert.equal(s.getItem('wf_progress'),'{"a":2}');assert.equal(s.getItem('wf_user_words'),'{"private":1}');
assert.throws(()=>normalized({...data,wf_progress:'not JSON'}));assert.throws(()=>normalized({...data,wf_progress:{}}));
console.log('PASS: sync conflict policy, payload allowlist, local progress application');

const {shortState}=require('../cloud-sync.js');
const synced={signedIn:true,online:true,busy:false,conflict:false,message:'ok',dirty:false};
assert.equal(shortState(synced),'ok');
assert.equal(shortState({...synced,dirty:true}),'pending');
assert.equal(shortState({...synced,online:false}),'offline');
assert.equal(shortState({...synced,busy:true}),'busy');
assert.equal(shortState({...synced,conflict:true}),'choice');
assert.equal(shortState({...synced,message:'waiting'}),'waiting');
assert.equal(shortState({...synced,message:'error'}),'error');
assert.equal(shortState({...synced,signedIn:false}),'local');
console.log('PASS: collapsed progress sync status');

assert.equal(shortState({...synced,conflict:true,message:'first'}),'first');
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
 let row=null,posts=0,patches=0,gets=0,reloads=0,polls=0;
 const ctx={document:{createElement:node,getElementById:node,documentElement:{lang:'en'},hidden:false,querySelector:k=>k==='.scr.on'?{id:'home'}:null,addEventListener(){}},localStorage:raw,navigator:{onLine:true},crypto:webcrypto,TextEncoder,AbortController,setTimeout,clearTimeout,setInterval(){polls++},addEventListener(){},dispatchEvent(){},Event:class{},location:{reload(){reloads++}},WordFlowPrepareCloudReload(){},confirm(){throw Error('Native confirm must not be used')},fetch:async(url,options)=>{
  if(options.method==='POST'){posts++;const p=JSON.parse(options.body);row={revision:p.revision,payload:p.payload}}
  else if(options.method==='PATCH'){patches++;const p=JSON.parse(options.body);row={revision:p.revision,payload:p.payload}}
  else gets++;
  return {ok:true,json:async()=>row?[row]:[]}
 }};
 vm.runInNewContext(fs.readFileSync(require.resolve('../cloud-sync.js'),'utf8'),ctx);
 const wait=async()=>{for(let i=0;i<100&&ctx.WFCloud.isBusy();i++)await new Promise(r=>setTimeout(r,5));assert(!ctx.WFCloud.isBusy(),'sync finished')};
 await wait();assert.equal(node('.wf-sync-state').dataset.syncState,'first');assert.equal(node('[data-cloud-download]').hidden,true);assert.equal(node('[data-cloud-upload]').disabled,false);assert.equal(posts,0);
 node('[data-cloud-sync]').onclick();await wait();assert.equal(posts,1);assert.equal(row.payload.wf_progress,'{"example":1}');assert.equal(raw.getItem('wf_progress'),'{"example":1}');assert.equal(node('.wf-sync-state').dataset.syncState,'ok');assert.equal(reloads,0);
 const before=gets;
 assert.equal(polls,0,'no periodic cloud polling');
 ctx.WFCloud.changed('wf_progress');await new Promise(r=>setTimeout(r,1100));assert.equal(gets,before,'unchanged data makes no request');
 raw.setItem('wf_progress','{"example":2}');ctx.WFCloud.changed('wf_progress');
 raw.setItem('wf_progress','{"example":3}');ctx.WFCloud.changed('wf_progress');
 await new Promise(r=>setTimeout(r,1100));await wait();assert.equal(gets,before+1);assert.equal(patches,1);assert.equal(row.payload.wf_progress,'{"example":3}');
 const after=gets;ctx.WFCloud.changed('wf_progress');await new Promise(r=>setTimeout(r,1100));assert.equal(gets,after,'no repeated sync while idle');
 console.log('PASS: first-upload UI, batched changes, no polling or unchanged requests');
})().catch(e=>{console.error(e);process.exitCode=1});

const {fingerprint}=require('../cloud-sync.js');
const queue={ids:['a','b'],i:0,highWater:0,source:'review',ui:{answer:'a'}};
const f1={...data,wf_session_learn:JSON.stringify(queue)};
assert.equal(fingerprint(f1),fingerprint({...f1,wf_session_learn:JSON.stringify({...queue,ui:{answer:'abcd',shown:true}})}));
assert.notEqual(fingerprint(f1),fingerprint({...f1,wf_session_learn:JSON.stringify({...queue,i:1})}));
assert.notEqual(fingerprint(f1),fingerprint({...f1,wf_progress:'{"a":2}'}));
console.log('PASS: transient UI does not dirty progress; queue and rating changes do');
