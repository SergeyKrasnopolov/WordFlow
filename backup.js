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
      const request = indexedDB.open(globalThis.WFProfiles?.dbName(spec.name) ?? spec.name, spec.version);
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
      const out = [], tx = db.transaction(name, 'readonly'), request = tx.objectStore(name).openCursor();
      request.onsuccess = () => { const cursor = request.result; if (cursor) { out.push([cursor.key, cursor.value]); cursor.continue(); } };
      tx.oncomplete = () => resolve(out);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  async function collect() {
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
          stores[name] = await Promise.all(rows.map(async ([key, value]) => [await encode(key), await encode(value)]));
        }
      } finally { db.close(); }
      databases.push({ name: spec.name, version: spec.version, stores });
    }
    return { format: 'WordFlowBackup', version: VERSION, createdAt: new Date().toISOString(), localStorage: localStorageData, databases };
  }
  async function exportBackup() {
    const payload = await collect();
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
  async function snapshot(){
    const databases=[];for(const spec of DATABASES){const db=await openDatabase(spec),stores={};try{for(const name of spec.stores)stores[name]=await readStore(db,name)}finally{db.close()}databases.push({name:spec.name,stores})}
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
  window.WFBackup = { exportBackup, importBackup, recoverPending, isBusy:()=>busy };
})();