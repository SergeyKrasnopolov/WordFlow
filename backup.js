/* Full local backup: app settings/progress plus personal and imported media. */
(() => {
  const VERSION = 1;
  const profileStorage = globalThis.WFProfiles?.storage ?? localStorage;
  const DATABASES = [
    { name: 'wordflow-audio', version: 1, stores: ['recordings'] },
    { name: 'wordflow-imports', version: 1, stores: ['cards', 'blocks', 'media'] }
  ];
  const bytesToBase64 = bytes => {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    return btoa(binary);
  };
  const base64ToBytes = value => {
    const binary = atob(value), bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  };
  function isBlob(value) {
    return !!value && (value instanceof window.Blob ||
      Object.prototype.toString.call(value) === '[object Blob]' ||
      (typeof value.arrayBuffer === 'function' && typeof value.type === 'string' && typeof value.size === 'number'));
  }
  async function blobBytes(value) {
    if (typeof value.arrayBuffer === 'function') return new Uint8Array(await value.arrayBuffer());
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result));
      reader.onerror = () => reject(reader.error || new Error('Unable to read backup media.'));
      reader.readAsArrayBuffer(value);
    });
  }
  async function encode(value) {
    if (isBlob(value))
      return { __wfType: 'Blob', type: value.type || '', data: bytesToBase64(await blobBytes(value)) };
    if (value instanceof ArrayBuffer)
      return { __wfType: 'ArrayBuffer', data: bytesToBase64(new Uint8Array(value)) };
    if (ArrayBuffer.isView(value))
      return { __wfType: 'TypedArray', name: value.constructor.name, data: bytesToBase64(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)) };
    if (Array.isArray(value)) return Promise.all(value.map(encode));
    if (value && typeof value === 'object') {
      const out = {};
      for (const [key, item] of Object.entries(value)) out[key] = await encode(item);
      return out;
    }
    return value;
  }
  function decode(value) {
    if (Array.isArray(value)) return value.map(decode);
    if (value && typeof value === 'object') {
      if (value.__wfType === 'Blob') return new Blob([base64ToBytes(value.data)], { type: value.type || 'application/octet-stream' });
      if (value.__wfType === 'ArrayBuffer') return base64ToBytes(value.data).buffer;
      if (value.__wfType === 'TypedArray') {
        const bytes = base64ToBytes(value.data), C = globalThis[value.name];
        return typeof C === 'function' ? new C(bytes.buffer) : bytes;
      }
      const out = {};
      for (const [key, item] of Object.entries(value)) out[key] = decode(item);
      return out;
    }
    return value;
  }
  function openDatabase(spec) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(spec.shared?spec.name:globalThis.WFProfiles?.dbName(spec.name) ?? spec.name, spec.version);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const store of spec.stores) if (!db.objectStoreNames.contains(store))
          db.createObjectStore(store, store === 'cards' || store === 'blocks' ? { keyPath: 'id' } : undefined);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Close other WordSkill tabs and try again.'));
    });
  }
  async function readStore(db, name) {
    return new Promise((resolve, reject) => {
      const tx=db.transaction(name,'readonly'),store=tx.objectStore(name);
      const keys=store.getAllKeys(),values=store.getAll();
      tx.oncomplete=()=>resolve(keys.result.map((key,i)=>[key,values.result[i]]));
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  async function collect(progress) {
    let completed=0;const total=DATABASES.reduce((a,d)=>a+d.stores.length,0);
    const localStorageData = {};
    for (let i = 0; i < profileStorage.length; i++) {
      const key = profileStorage.key(i);
      if (key?.startsWith('wf_')) localStorageData[key] = profileStorage.getItem(key);
    }
    const databases = [];
    for (const spec of DATABASES) {
      const db = await openDatabase(spec);
      const stores = {};
      try {
        for (const name of spec.stores) {
          const rows = await readStore(db, name);
          let n=0;
          stores[name] = await Promise.all(rows.map(async ([key,value])=>{
            const row=[await encode(key),await encode(value)];
            if(++n%50===0)progress?.(completed+n/rows.length,total);
            return row;
          }));
          progress?.(++completed,total);
        }
      } finally { db.close(); }
      databases.push({ name: spec.name, version: spec.version, stores });
    }
    return { format: 'WordFlowBackup', version: VERSION, createdAt: new Date().toISOString(), localStorage: localStorageData, databases };
  }
  async function exportBackup(progress) {
    const payload = await collect(progress);
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const filename = 'WordSkill-backup-' + (globalThis.WFProfiles?.id === 'default' || !globalThis.WFProfiles ? '' : 'profile-') + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const cap = window.Capacitor, plugins = cap?.Plugins;
    if (cap?.isNativePlatform?.() && plugins?.Filesystem && plugins?.Share) {
      const base64 = bytesToBase64(bytes);
      const saved = await plugins.Filesystem.writeFile({ path: filename, directory: 'CACHE', data: base64 });
      await plugins.Share.share({ title: 'WordSkill backup', text: 'WordSkill backup', url: saved.uri, dialogTitle: 'Save WordSkill backup' });
      return;
    }
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = filename; link.style.display = 'none';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function validate(data) {
    if (!data || data.format !== 'WordFlowBackup' || data.version !== VERSION ||
        !data.localStorage || typeof data.localStorage !== 'object' || !Array.isArray(data.databases))
      throw new Error('This is not a supported WordSkill backup.');
    for (const spec of DATABASES) {
      const db = data.databases.find(item => item.name === spec.name);
      if (!db || !db.stores || spec.stores.some(name => !Array.isArray(db.stores[name])))
        throw new Error('The backup is incomplete: ' + spec.name);
    }
    return data;
  }
  // A durable pre-import snapshot survives a crash or a failed write.
  // Stored as structured clones, not base64, to avoid duplicating large media strings.
  const JOURNAL={name:'wordflow-restore-journal',version:1,stores:['state']};
  async function journal(write,value){
    const db=await openDatabase(JOURNAL);
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction('state',write?'readwrite':'readonly'),store=tx.objectStore('state');
      let result;const r=write?(value===null?store.delete('pending'):store.put(value,'pending')):store.get('pending');
      r.onsuccess=()=>{result=r.result};tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Restore journal failed'));
    })}finally{db.close()}
  }
  function localSnapshot(){const data={};for(let i=0;i<profileStorage.length;i++){const key=profileStorage.key(i);if(key?.startsWith('wf_'))data[key]=profileStorage.getItem(key)}return data}
  function writeLocal(data){for(const key of Object.keys(localSnapshot()))profileStorage.removeItem(key);for(const [key,value] of Object.entries(data))if(key.startsWith('wf_'))profileStorage.setItem(key,value)}
  async function snapshot(progress){
    let done=0;const total=DATABASES.reduce((n,db)=>n+db.stores.length,0);
    const databases=[];for(const spec of DATABASES){const db=await openDatabase(spec),stores={};try{for(const name of spec.stores){stores[name]=await readStore(db,name);progress?.(++done,total,'read')}}finally{db.close()}databases.push({name:spec.name,stores})}
    return {localStorage:localSnapshot(),databases};
  }
  async function writeDatabase(db,spec,stores){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(spec.stores,'readwrite');
      tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('Restore transaction failed'));
      try{for(const name of spec.stores){const store=tx.objectStore(name);store.clear();for(const [key,value] of stores[name]){if(store.keyPath==null)store.put(value,key);else store.put(value)}}}catch(e){try{tx.abort()}catch(_){}reject(e)}
    });
  }
  async function apply(data){
    for(const spec of DATABASES){const db=await openDatabase(spec);try{await writeDatabase(db,spec,data.databases.find(item=>item.name===spec.name).stores)}finally{db.close()}}
    writeLocal(data.localStorage);
  }
  async function recoverUnlocked(){const pending=await journal(false);if(!pending)return false;await apply(pending);await journal(true,null);return true}
  let busy=false;
  async function exclusive(fn){
    if(busy)throw Error('Backup operation already running');
    busy=true;try{const locks=globalThis.navigator?.locks;return await (locks?locks.request('wordflow-backup-'+(globalThis.WFProfiles?.id||'default'),fn):fn())}finally{busy=false}
  }
  function recoverPending(){return exclusive(recoverUnlocked)}
  async function importBackup(file){return exclusive(async()=>{
    await recoverUnlocked();
    const data=validate(JSON.parse(await file.text()));
    const next={localStorage:{},databases:[]};
    for(const [key,value] of Object.entries(data.localStorage)){if(!key.startsWith('wf_'))continue;if(typeof value!=='string')throw Error('Invalid settings in backup');next.localStorage[key]=value}
    // Decode and validate the entire incoming backup before writing anything.
    for(const spec of DATABASES){const source=data.databases.find(item=>item.name===spec.name),stores={};for(const name of spec.stores)stores[name]=source.stores[name].map(row=>{
      if(!Array.isArray(row)||row.length!==2)throw Error('Invalid backup row');
      const key=decode(row[0]),value=decode(row[1]);if(key===undefined||value===undefined)throw Error('Invalid backup entry');
      if((name==='cards'||name==='blocks')&&(!value||typeof value.id!=='string'||value.id!==key))throw Error('Invalid card or block ID');return [key,value]
    });next.databases.push({name:spec.name,stores})}
    const previous=await snapshot();await journal(true,previous);
    try{await apply(next);await journal(true,null)}
    catch(error){try{await recoverUnlocked()}catch(rollback){throw Error('Restore interrupted. Recovery required; reload without clearing data. '+String(rollback.message||rollback))}throw Error('Restore failed; original data restored. '+String(error.message||error))}
    return {createdAt:data.createdAt,keys:Object.keys(next.localStorage).length};
  })}
  // WFPROF01: header, SHA-256 table, then UTF-8 metadata and raw media in table order.
  const CACHE={name:'wordflow-kokoro-cache-v1',version:1,stores:['audio'],shared:true};
  const CHUNK=4*1024*1024, MAGIC='WFPROF01', MAX_META=192*1024*1024;
  async function checksums(payload,progress,expected){
    if(!globalThis.crypto?.subtle)throw Error('SHA-256 unavailable');
    const n=Math.ceil(payload.size/CHUNK),table=new Uint8Array(n*32);
    let next=0,done=0;
    async function worker(){
      while(next<n){
        const i=next++,bytes=await payload.slice(i*CHUNK,(i+1)*CHUNK).arrayBuffer();
        const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        if(expected&&hash.some((v,j)=>v!==expected[i*32+j]))throw Error('Backup checksum mismatch');
        table.set(hash,i*32);progress(++done,n);
      }
    }
    await Promise.all(Array.from({length:Math.min(n,4,globalThis.WFKokoro?.hardwareLimit?.()||1)},worker));
    return table;
  }
  async function buildFull(texts,progress=()=>{}){
    const data=await snapshot(progress),parts=[],cache=await openDatabase(CACHE);
    delete data.localStorage.wf_language_model_files_v1;
    // Carry the current preferences to a new device unless it has its own saved preset.
    const mode=globalThis.WFDeviceSettings?.mode;
    if(mode){
      const prefix='wf_device_'+mode+'_';
      for(const [key,value] of Object.entries(data.localStorage)){
        if(key.startsWith(prefix))data.localStorage['wf_'+key.slice(prefix.length)]=value;
      }
    }
    function pack(blob){
      if(!isBlob(blob))throw Error('Invalid stored media');
      parts.push(blob);return [blob.size,blob.type];
    }
    try{
      for(const db of data.databases)for(const name of ['recordings','media']){
        if(db.stores[name])db.stores[name]=db.stores[name].map(([key,b])=>[key,...pack(b)]);
      }
      data.audio=[];
      for(const [key,row] of await readStore(cache,'audio')){
        if(!globalThis.WFKokoro.validKey(key))continue;
        if(texts&&!texts.has(JSON.parse(key)[2]))continue;
        data.audio.push([key,...pack(row.blob)]);
      }
    }finally{cache.close()}
    data.createdAt=new Date().toISOString();
    const meta=new TextEncoder().encode(JSON.stringify(data));
    if(meta.length>MAX_META)throw Error('Backup metadata too large');
    const payload=new Blob([meta,...parts]),header=new Uint8Array(20);
    header.set(new TextEncoder().encode(MAGIC));
    const view=new DataView(header.buffer);
    view.setUint32(8,meta.length,true);view.setFloat64(12,payload.size,true);
    progress(0,Math.ceil(payload.size/CHUNK));
    const table=await checksums(payload,progress);
    return new Blob([header,table,payload],{type:'application/octet-stream'});
  }
  async function readFull(file,progress){
    const bad=()=>{throw Error('Invalid or incomplete WordSkill package')};
    const h=new Uint8Array(await file.slice(0,20).arrayBuffer());
    if(h.length!==20||new TextDecoder().decode(h.subarray(0,8))!==MAGIC)bad();
    const view=new DataView(h.buffer),length=view.getUint32(8,true),size=view.getFloat64(12,true);
    const start=20+32*Math.ceil(size/CHUNK);
    if(!Number.isSafeInteger(size)||!length||length>MAX_META||length>size||file.size!==start+size)bad();
    await checksums(file.slice(start),progress,new Uint8Array(await file.slice(20,start).arrayBuffer()));
    const data=JSON.parse(await file.slice(start,start+length).text());
    let pos=start+length;
    function unpack(rows,generated=false){
      const seen=new Set();
      return rows.map(([key,n,type])=>{
        if(typeof key!=='string'||seen.has(key)||!Number.isSafeInteger(n)||n<0||pos+n>file.size||typeof type!=='string')bad();
        if(generated&&(!WFKokoro.validKey(key)||!type.startsWith('audio/')||!n))bad();
        seen.add(key);
        const blob=file.slice(pos,pos+n,type);pos+=n;
        return [key,generated?{blob,size:n,pinned:true,at:Date.now()}:blob];
      });
    }
    if(!Array.isArray(data.databases)||data.databases.length!==DATABASES.length||!Array.isArray(data.audio)||!data.localStorage||Array.isArray(data.localStorage)||typeof data.localStorage!=='object')bad();
    for(const [key,value] of Object.entries(data.localStorage))if(!key.startsWith('wf_')||typeof value!=='string')bad();
    // Cloud linkage belongs to the destination device.
    for(const key of Object.keys(data.localStorage))if(key.startsWith('wf_library_sync_'))delete data.localStorage[key];
    const models=profileStorage.getItem('wf_language_model_files_v1');
    if(models!==null)data.localStorage.wf_language_model_files_v1=models;
    DATABASES.forEach((spec,i)=>{
      const db=data.databases[i];
      if(db?.name!==spec.name)bad();
      for(const name of spec.stores){
        const rows=db.stores[name];if(!Array.isArray(rows))bad();
        if(name==='media'||name==='recordings')db.stores[name]=unpack(rows);
        else{
          const seen=new Set();
          for(const [key,obj] of rows){
            if(typeof key!=='string'||obj?.id!==key||seen.has(key))bad();
            seen.add(key);
          }
        }
      }
    });
    data.audio=unpack(data.audio,true);
    if(pos!==file.size)bad();
    return data;
  }
  async function importFull(file,progress=()=>{}){
    return exclusive(async()=>{
      await recoverUnlocked();
      const data=await readFull(file,progress),previous=await snapshot();
      const cache=await openDatabase(CACHE);
      try{
        await journal(true,previous);
        try{
          await apply(data);
          // Keep unrelated profiles' cache rows. One atomic transaction for incoming voices.
          await new Promise((resolve,reject)=>{
            const tx=cache.transaction('audio','readwrite'),store=tx.objectStore('audio');
            tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Kokoro restore failed'));
            try{for(const [key,row] of data.audio)store.put(row,key)}catch(e){tx.abort();reject(e)}
          });
          await journal(true,null);
        }catch(e){await recoverUnlocked();throw e}
      }finally{cache.close()}
      return data.audio.length;
    });
  }
  async function exportFull(texts,progress){
    return exclusive(async()=>{
      const file=await buildFull(texts,progress),path='WordSkill-'+new Date().toISOString().replace(/[:.]/g,'-')+'.wfpack';
      const cap=window.Capacitor,plugins=cap?.Plugins;
      if(cap?.isNativePlatform?.()&&plugins?.Filesystem&&plugins.Share){
        let uri;
        for(let i=0;i<file.size;i+=786432){
          const data=bytesToBase64(await blobBytes(file.slice(i,i+786432))),opts={path,directory:'CACHE',data};
          if(!i)uri=(await plugins.Filesystem.writeFile(opts)).uri;
          else await plugins.Filesystem.appendFile(opts);
          progress?.(Math.min(file.size,i+786432),file.size,'write');
        }
        await plugins.Share.share({title:path,url:uri});
      }else{
        const url=URL.createObjectURL(file),link=document.createElement('a');
        link.href=url;link.download=path;document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),120000);
      }
    });
  }
  window.WFBackup = { buildFull, exportFull, importFull, exportBackup, importBackup, recoverPending, isBusy:()=>busy };
})();
// Shared status strip. A percentage refers to the labelled stage of the operation.
window.WFTaskMeter=function(label,anchor,background=false){
 const el=document.createElement('div'),line=document.createElement('div'),bar=document.createElement('progress');
 el.className='wf-task-meter';line.setAttribute('role','status');bar.max=100;bar.setAttribute('aria-label',label);
 el.append(line,bar);
 const ru=document.documentElement.lang==='ru';
 let started=Date.now(),stage='',last=0,ended=false;
 function attach(){
  if(ended)return;
  // Background activity belongs to the profile, even when it is closed.
  // Never move it into the floating tray above a study card.
  if(background){if(anchor?.isConnected)anchor.after(el);return}
  if(anchor?.isConnected&&anchor.getClientRects().length){anchor.after(el)}
  else{
   let tray=document.getElementById('wfTaskTray');
   if(!tray){tray=document.createElement('div');tray.id='wfTaskTray';document.body.append(tray)}
   tray.append(el);
  }
 }
 function update(done,total,name=''){
  if(ended)return;
  if(name!==stage||done<last){stage=name;started=Date.now()}
  last=done;
  const pct=total>0?Math.min(done===total?100:99,Math.floor(done*100/total)):0;
  if(total>0)bar.value=pct;else bar.removeAttribute('value');
  const elapsed=Date.now()-started;
  const ms=done>0&&total>done&&elapsed>350?elapsed*(total-done)/done:0;
  const left=window.WFTaskMeter.timeLeft(ms/1000,ru);
  line.textContent=[label,name,total>0?pct+'%':'',left].filter(Boolean).join(' · ');
 }
 update(0,0);
 const timer=setTimeout(attach,background?900:0);
 return {update,end(ok=true){
  clearTimeout(timer);
  if(ok)update(1,1);
  ended=true;
  if(ok)setTimeout(()=>el.remove(),1100);else el.remove();
 }};
};

window.WFTaskMeter.timeLeft=function(seconds,ru){
 if(!Number.isFinite(seconds)||seconds<=0)return '';
 const sec=Math.ceil(seconds),minutes=Math.floor(sec/60),hours=Math.floor(minutes/60);
 const parts=[];
 if(hours)parts.push(hours+(ru?' ч':' h'));
 if(minutes%60)parts.push(minutes%60+(ru?' мин':' min'));
 if(!hours&&sec%60)parts.push(sec%60+(ru?' с':' s'));
 return ru?'Осталось ≈ '+parts.join(' '):'≈ '+parts.join(' ')+' left';
};
