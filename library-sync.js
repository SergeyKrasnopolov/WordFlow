/* Private incremental text sync. No media or account secrets are stored here. */
(function(root){
'use strict';
const key=(kind,id)=>kind+':'+id;
const canonical=x=>x===null?'null':Array.isArray(x)?'['+x.map(canonical).join(',')+']':typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
const equal=(a,b)=>canonical(a??null)===canonical(b??null);
const strings=['en','stem','tr','ru','def','defRu','ankiSource','ankiDeckName'];
const validId=id=>typeof id==='string'&&id.length>0&&id.length<=512&&!['__proto__','constructor','prototype'].includes(id)&&/^[a-zA-Z0-9:_-]+$/.test(id);
function cardText(w,blockId){
 const p={blockId};
 if(w.linkedBlockIds!==undefined){
  if(!Array.isArray(w.linkedBlockIds)||w.linkedBlockIds.some(id=>!validId(id)||id.startsWith('builtin:')))throw Error('Invalid linked block');
  const links=[...new Set(w.linkedBlockIds)].filter(id=>id!==blockId).sort();
  if(links.length)p.linkedBlockIds=links;
 }
 for(const k of strings)p[k]=k==='ankiSource'?(w[k]?'anki':''):String(w[k]??'');
 p.syn=(w.syn||[]).map(String);
 p.ex=(w.ex||[]).map((x,i)=>[...Array.from({length:4},(_,j)=>String(x[j]??'')),null,String(x[5]||w.id+':ex'+i)]);
 // The source is independent of the order of examples and their audio.
 if(w.exampleSources){
  const tags=p.ex.map(x=>[x[5],w.exampleSources[x[5]]]).filter(([,v])=>v==='h'||v==='o');
  if(tags.length)p.exampleSources=Object.fromEntries(tags);
 }
 p.ankiPart=w.ankiPart&&Number.isFinite(Number(w.ankiPart.start))&&Number.isFinite(Number(w.ankiPart.end))?{start:Number(w.ankiPart.start),end:Number(w.ankiPart.end)}:null;
 return p;
}
function validate(kind,id,p){
 if(!validId(id)||!['card','block'].includes(kind))throw Error('Invalid library identity');
 if(p===null)return null;
 if(!p||typeof p!=='object'||Array.isArray(p)||JSON.stringify(p).length>60000)throw Error('Invalid library payload');
 if(kind==='block'){
  if(typeof p.name!=='string'||!p.name.trim()||p.name.length>1000||typeof p.custom!=='boolean')throw Error('Invalid block');
  return {name:p.name,custom:p.custom};
 }
 if(!validId(p.blockId)||strings.some(k=>typeof p[k]!=='string')||!p.stem||!Array.isArray(p.syn)||p.syn.some(x=>typeof x!=='string')||!Array.isArray(p.ex)||p.ex.some(x=>!Array.isArray(x)||x.length!==6||x.slice(0,4).some(v=>typeof v!=='string')||x[4]!==null||!validId(x[5])))throw Error('Invalid card');
 return cardText({id,...p},p.blockId);
}
function snapshot(words,blocks,baseCount,deleted=[]){
 const m=new Map(),ids=new Map(Array.from({length:baseCount},(_,i)=>[i,'builtin:'+i]));
 for(const b of blocks){ids.set(b.index,b.id);m.set(key('block',b.id),{kind:'block',item_id:b.id,payload:validate('block',b.id,{name:b.name,custom:!!b.custom})})}
 for(const w of words){const id=ids.get(w.block);if(!id)throw Error('Card belongs to an unknown block');m.set(key('card',w.id),{kind:'card',item_id:w.id,payload:validate('card',w.id,cardText({...w,linkedBlockIds:(w.linkedBlocks||[]).map(i=>ids.get(i))},id))})}
 for(const id of deleted)if(!m.has(key('card',id)))m.set(key('card',id),{kind:'card',item_id:id,payload:validate('card',id,null)});
 return m;
}
function compare(local,base,remote,choice){
 const push=[],pull=[],conflicts=[];
 for(const k of new Set([...local.keys(),...base.keys(),...remote.keys()])){
  const l=local.get(k),b=base.get(k),r=remote.get(k),v=l?.payload??null,old=b?.payload??null,next=r?.payload??null;
  if(l&&l.payload===null&&!b&&!r){push.push({kind:l.kind,item_id:l.item_id,payload:null,expected:0});continue}
  if(equal(v,next))continue;
  const localChanged=!equal(v,old),remoteChanged=!equal(next,old)||(!b&&!!r);
  const conflict=(!b&&l&&r)||!!b&&localChanged&&remoteChanged;
  const row=l||r||b;
  // Card policy: a changed local card with an acknowledged baseline is the
  // next revision. Without a baseline prefer the existing cloud card rather
  // than letting a newly connected device overwrite it with an old import.
  // Block conflicts still require a decision because deletion can orphan cards.
  const side=typeof choice==='function'?choice({row,l,b,r,localChanged,remoteChanged}):choice;
  if(conflict&&!side){conflicts.push({kind:row.kind,item_id:row.item_id,local:v,cloud:next});continue}
  if((conflict&&side==='local')||(!conflict&&localChanged&&!remoteChanged))push.push({kind:row.kind,item_id:row.item_id,payload:v,expected:r?.revision??0});
  else if((conflict&&side==='cloud')||(!conflict&&remoteChanged))pull.push({kind:row.kind,item_id:row.item_id,payload:next});
 }
 return {push,pull,conflicts};
}
function cardConflictSide({row,b}){return row.kind==='card'?(b?'local':'cloud'):undefined}
function mergeCard(old,row,index,indexFor){
 const p=row.payload,w={...(old||{}),...p,id:row.item_id,block:index};
 if(!p.exampleSources)delete w.exampleSources;
 delete w.blockId;
 delete w.linkedBlockIds;
 w.linkedBlocks=(p.linkedBlockIds||[]).map(id=>indexFor(id));
 if(w.linkedBlocks.some(i=>!Number.isSafeInteger(i)||i<0))throw Error('Missing linked block');
 if(p.blockId.startsWith('builtin:'))delete w.importBlock;else w.importBlock=p.blockId;
 if(!p.ankiSource)delete w.ankiSource;else w.ankiSource=old?.ankiSource||'anki';
 if(!p.ankiDeckName)delete w.ankiDeckName;
 const audio={...(old?.importAudio||{})},stale=[],removed=new Set(old?.removedOriginalAudio||[]);
 for(const [field,slot] of [['stem','word'],['def','definition']])if(old&&String(old[field]??'')!==p[field]){delete audio[slot];const k=(slot==='word'?'w:':'d:')+w.id;stale.push(k);removed.add(k)}
 if(old&&old.stem!==p.stem){delete w.image;delete w.imageCredit}
 w.importAudio=audio;
 const previous=new Map((old?.ex||[]).map((x,i)=>[x[5]||w.id+':ex'+i,x]));
 w.ex=p.ex.map(x=>{const before=previous.get(x[5]);previous.delete(x[5]);if(before&&before.slice(0,3).join('')===x.slice(0,3).join(''))return [...x.slice(0,4),before[4]||null,x[5]];if(before){stale.push(x[5]);removed.add(x[5])}return x.slice()});
 for(const k of previous.keys())stale.push(k);
 w.removedOriginalAudio=[...removed];return {card:w,stale};
}
if(typeof module!=='undefined')module.exports={key,canonical,equal,cardText,validate,snapshot,compare,cardConflictSide,mergeCard};
if(typeof document==='undefined')return;
let dbPromise;
const storage=root.WFProfiles?.storage??root.localStorage;
const enabled=()=>storage.getItem('wf_library_sync_enabled')==='1';
function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open(root.WFProfiles?.dbName('wordflow-library-sync')??'wordflow-library-sync',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close other tabs'))});return dbPromise}
async function state(account,value){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('state',value===undefined?'readonly':'readwrite'),st=tx.objectStore('state'),r=value===undefined?st.get(account):st.put(value,account);tx.oncomplete=()=>resolve(r.result);tx.onabort=tx.onerror=()=>reject(tx.error)})}
async function reset(){storage.removeItem('wf_library_sync_enabled');storage.setItem('wf_library_sync_reset_pending','1');const d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('state','readwrite');tx.objectStore('state').clear();tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error)});storage.removeItem('wf_library_sync_reset_pending')}
function mapRows(rows){const m=new Map();for(const r of rows){if(!Number.isSafeInteger(r.revision)||r.revision<1)throw Error('Invalid library revision');m.set(key(r.kind,r.item_id),{kind:r.kind,item_id:r.item_id,revision:r.revision,payload:validate(r.kind,r.item_id,r.payload)})}return m}
function sig(m){return canonical([...m].sort((a,b)=>a[0].localeCompare(b[0])))}
async function run({account,request,choice,canApply,onProgress=()=>{}}){
 const saved=await state(account)||{cursor:0,rows:[]},base=mapRows(saved.rows),remote=new Map(base),initial=await root.WordFlowLibrarySnapshot(),local=initial.rows;
 let cursor=saved.cursor||0;
 for(let page=0;;page++){
  if(page>=1000)throw Error('Library page limit');
  const rows=await request('/rest/v1/wordflow_library_v1?select=kind,item_id,revision,payload&revision=gt.'+cursor+'&order=revision.asc&limit=250');
  if(!Array.isArray(rows))throw Error('Invalid library response');
  for(const r of rows){if(!Number.isSafeInteger(r.revision)||r.revision<=cursor)throw Error('Invalid library cursor');cursor=r.revision;for(const [k,v] of mapRows([r]))remote.set(k,v)}
  if(rows.length<250)break;
 }
 let plan=compare(local,base,remote,cardConflictSide);
 if(plan.conflicts.length){const signature=canonical(plan.conflicts);if(!choice||choice.signature!==signature)return {conflicts:plan.conflicts,signature};plan=compare(local,base,remote,ctx=>cardConflictSide(ctx)||choice.side)}
 if(!canApply()||sig((await root.WordFlowLibrarySnapshot()).rows)!==sig(local))return {waiting:true};
 // Reject orphaned cards before any upload, including a locally added card in a remotely deleted block.
 const final=new Map(local);for(const r of plan.pull){const k=key(r.kind,r.item_id);if(r.payload===null)final.delete(k);else final.set(k,r)}
 for(const r of final.values())if(r.kind==='card'&&r.payload!==null&&!r.payload.blockId.startsWith('builtin:')&&!final.has(key('block',r.payload.blockId)))throw Error('A changed block still has local cards. Move those cards before synchronizing.');
 for(const r of final.values())if(r.kind==='card'&&r.payload?.linkedBlockIds?.some(id=>!final.has(key('block',id))))throw Error('Missing linked block');
 // Upload only individual changes in bounded batches. Do not advance the pull cursor to push responses.
 const batch=[],committed=new Map();let bytes=0,uploaded=0,safeCursor=cursor;onProgress({uploaded,total:plan.push.length,downloads:plan.pull.length});
 const flush=async()=>{if(!batch.length)return;const rows=await request('/rest/v1/rpc/wordflow_library_push_v1',{method:'POST',body:{p_changes:batch.slice()}});if(!Array.isArray(rows)||rows.length!==batch.length)throw Error('Incomplete library upload');for(const [k,r] of mapRows(rows)){remote.set(k,r);committed.set(k,r);if(r.revision===safeCursor+1)safeCursor=r.revision}uploaded+=batch.length;batch.length=0;bytes=0;onProgress({uploaded,total:plan.push.length,downloads:plan.pull.length})};
 const keepOwnWrites=async()=>{if(committed.size)await state(account,{cursor:saved.cursor||0,rows:[...new Map([...base,...committed]).values()]})};
 try{
  for(const r of plan.push){const n=JSON.stringify(r).length*3;if(batch.length>=100||bytes+n>500000)await flush();batch.push(r);bytes+=n}await flush();
  if(plan.pull.length){
   if(!canApply()||sig((await root.WordFlowLibrarySnapshot()).rows)!==sig(local)){await keepOwnWrites();return {waiting:true}}
   await root.WordFlowLibraryApply(initial,plan.pull);
   onProgress({uploaded,total:plan.push.length,downloads:plan.pull.length,applied:plan.pull.length});
  }
 }catch(e){try{await keepOwnWrites()}catch(_){}throw e}
 try{if(safeCursor!==saved.cursor||plan.push.length||plan.pull.length)await state(account,{cursor:safeCursor,rows:[...remote.values()]})}catch(e){if(plan.pull.length)return {reload:true,checkpointError:String(e.message||e)};throw e}
 return {uploaded:plan.push.length,downloaded:plan.pull.length,reload:plan.pull.length>0};
}
const lockedRun=opts=>root.navigator?.locks?.request?root.navigator.locks.request('wordflow-library-'+(root.WFProfiles?.id||'default'),{ifAvailable:true},lock=>lock?run(opts):{waiting:true}):run(opts);
root.WFLibrarySync={enabled,reset,run:lockedRun,snapshot,mergeCard,key,canonical};
})(typeof globalThis!=='undefined'?globalThis:this);
