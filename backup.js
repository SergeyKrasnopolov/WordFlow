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
      request.onblocked = () => reject(new Error('Close other WordFlow tabs and try again.'));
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
    const filename = 'WordFlow-backup-' + (globalThis.WFProfiles?.id === 'default' || !globalThis.WFProfiles ? '' : 'profile-') + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const cap = window.Capacitor, plugins = cap?.Plugins;
    if (cap?.isNativePlatform?.() && plugins?.Filesystem && plugins?.Share) {
      const base64 = bytesToBase64(bytes);
      const saved = await plugins.Filesystem.writeFile({ path: filename, directory: 'CACHE', data: base64 });
      await plugins.Share.share({ title: 'WordFlow backup', text: 'WordFlow backup', url: saved.uri, dialogTitle: 'Save WordFlow backup' });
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
      throw new Error('This is not a supported WordFlow backup.');
    for (const spec of DATABASES) {
      const db = data.databases.find(item => item.name === spec.name);
      if (!db || !db.stores || spec.stores.some(name => !Array.isArray(db.stores[name])))
        throw new Error('The backup is incomplete: ' + spec.name);
    }
    return data;
  }
  async function writeStore(db, name, rows) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, 'readwrite'), store = tx.objectStore(name);
      store.clear();
      for (const [key, value] of rows) {
        const k = decode(key), v = decode(value);
        if (store.keyPath == null) store.put(v, k); else store.put(v);
      }
      tx.oncomplete = resolve;
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  async function importBackup(file) {
    const data = validate(JSON.parse(await file.text()));
    // Decode every value before replacing current data, so malformed backups fail safely.
    for (const spec of DATABASES) {
      const dbData = data.databases.find(item => item.name === spec.name);
      for (const name of spec.stores) for (const row of dbData.stores[name]) { decode(row[0]); decode(row[1]); }
    }
    for (const spec of DATABASES) {
      const db = await openDatabase(spec);
      try {
        const source = data.databases.find(item => item.name === spec.name);
        for (const name of spec.stores) await writeStore(db, name, source.stores[name]);
      } finally { db.close(); }
    }
    profileStorage.clear();
    for (const [key, value] of Object.entries(data.localStorage)) if (key.startsWith('wf_')) profileStorage.setItem(key, value);
    return { createdAt: data.createdAt, keys: Object.keys(data.localStorage).length };
  }
  window.WFBackup = { exportBackup, importBackup };
})();