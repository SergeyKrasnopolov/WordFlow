const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { JSDOM } = require('jsdom'), { IDBFactory, IDBKeyRange } = require('fake-indexeddb');
const JSZip = require('../vendor/jszip.min.js'), initSqlJs = require('../vendor/sql-asm.js');
const root = path.join(__dirname, '..');
function context(idb = new IDBFactory()) {
  const dom = new JSDOM('<body></body>', { runScripts: 'outside-only', url: 'https://wordflow.test' }), w = dom.window;
  Object.assign(w, { JSZip, initSqlJs, indexedDB: idb, IDBKeyRange, Blob, TextDecoder, TextEncoder, File, structuredClone });
  w.URL.createObjectURL = () => 'blob:media-' + Math.random(); w.URL.revokeObjectURL = () => {};
  for (const file of ['import-store.js', 'anki-import.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), dom.getInternalVMContext());
  return { dom, w, idb, api: w.eval('WFAnki'), store: w.eval('WFImports') };
}
async function fixture() {
  const SQL = await initSqlJs(), db = new SQL.Database();
  db.run('CREATE TABLE col (models text, decks text); CREATE TABLE notes (id integer, guid text, mid integer, flds text); CREATE TABLE cards (nid integer, did integer);');
  const names = ['Word', 'Definition', 'Image', 'Example', 'Word Audio', 'Definition Audio', 'Example Audio', 'Synonyms'];
  db.run('INSERT INTO col VALUES (?,?)', [JSON.stringify({ 1: { id: 1, name: 'Vocabulary', flds: names.map((name, ord) => ({ name, ord })) } }), JSON.stringify({ 1: { id: 1, name: 'My <b>deck</b>' } })]);
  for (const [id, word] of [[1, 'blood'], [2, 'afraid']]) {
    db.run('INSERT INTO notes VALUES (?,?,?,?)', [id, 'guid-' + id, 1, [word, '<b>' + word + '</b> definition <script>window.hacked=1</script>', '<img src="pic.png" onerror="window.hacked=2">', 'I know ' + word + '.', '[sound:word.mp3]', '[sound:def.mp3]', '[sound:ex.mp3][sound:reply.mp3]', '<b>alternative</b>; related term<br>alternative, ' + word].join('\x1f')]);
    db.run('INSERT INTO cards VALUES (?,1),(?,1)', [id, id]);
  }
  const zip = new JSZip(); zip.file('collection.anki21', db.export()); zip.file('collection.anki2', 'dummy'); db.close();
  zip.file('media', JSON.stringify({ 0: 'pic.png', 1: 'word.mp3', 2: 'def.mp3', 3: 'ex.mp3', 4:'reply.mp3' }));
  zip.file('0', Uint8Array.from([137,80,78,71])); for (let i = 1; i < 5; i++) zip.file(String(i), 'clip-' + i);
  return new File([await zip.generateAsync({ type: 'uint8array' })], 'sample.apkg');
}
async function mediaCount(a) {
  return new Promise((resolve, reject) => {
    const req = a.idb.open('wordflow-imports', 1);
    req.onsuccess = () => { const db = req.result, q = db.transaction('media').objectStore('media').count(); q.onsuccess = () => { resolve(q.result); db.close(); }; };
    req.onerror = () => reject(req.error);
  });
}
(async () => {
  const a = context(), file = await fixture(), pkg = await a.api.inspect(file), mapping = a.api.guess(pkg.models[0].fields);
  assert.equal(pkg.notes.length, 2); assert.equal(pkg.cardCount, 4); assert.equal(mapping.word, 0); assert.equal(mapping.definitionAudio, 5); assert.equal(mapping.synonyms, 7); assert.equal(a.api.guess(['English','IMG','Audio']).image,1);
  const opt = { model: '1', deck: '', mapping, limit: 1 };
  assert.equal(a.api.preview(pkg.notes[0], mapping).definition, 'blood definition'); assert(!a.w.hacked);
  assert(!a.api.plain('&lt;img src=x onerror=alert(1)&gt;').includes('<'));
  let result = await a.api.importSelected(pkg, opt, { baseBlockCount: 6 });
  assert.equal(result.cards.length, 1); assert.equal(result.cards[0].block, 6); assert.equal(result.blocks[0].name, 'Anki · My deck');
  const card = result.cards[0]; assert.match(card.image, /^wfmedia:/); assert.match(card.importAudio.word.src, /^wfmedia:/);
  assert.equal(card.ex[0][4].length,2);assert(card.ex[0][4].every(ref=>ref.startsWith('wfmedia:'))); assert.equal(card.ex[0].slice(0,3).join(''), 'I know blood.'); assert.deepEqual(Array.from(card.syn), ['alternative','related term']);
  assert.equal(await mediaCount(a), 5); assert.match(await a.store.mediaURL(card.image), /^blob:/);
  assert.equal(a.store.audioFor('d:' + card.id, card.def), card.importAudio.definition.src);
  assert.equal(a.store.audioFor('d:' + card.id, 'changed definition'), undefined);
  const reloaded = context(a.idb), restored = await reloaded.store.readAll();
  assert.equal(restored.cards.length, 1); assert.equal(restored.cards[0].id, card.id); assert.deepEqual(Array.from(restored.cards[0].syn), ['alternative','related term']);assert.equal(restored.cards[0].ex[0][4].length,2); assert.match(await reloaded.store.mediaURL(card.image), /^blob:/);
  const repair=context(), dest=JSON.parse(JSON.stringify(card));
  dest.id='merged';dest.def='Edited definition';dest.image='';dest.importAudio={};dest.ex[0][4]=null;
  await repair.store.commit([dest],new Map([[dest.importBlock,'Existing']]),6);
  const run=async()=>repair.api.importSelected(pkg,{...opt,limit:'all',mediaOnly:(await repair.store.readAll()).cards});
  assert.equal((await run()).files,4);
  assert.equal((await run()).files,0);
  const repaired=(await repair.store.readAll()).cards;
  assert.equal(repaired.length,1);assert.equal(repaired[0].def,dest.def);assert(!repaired[0].importAudio.definition);
  assert(repaired[0].image);assert(repaired[0].importAudio.word);assert.equal(repaired[0].ex[0][4].length,2);
  // Default UI merge, preserving the original profile and media across reimport.
  {
  const m=context(), mergeOpt={...opt,limit:'all',duplicateMode:'merge',mapping:{...mapping,definitionTranslation:8,exampleTranslation:9}};
  const runMerge=async(p,mode='merge')=>m.api.importSelected(p,{...mergeOpt,duplicateMode:mode,linkCards:(await m.store.readAll()).cards},{baseBlockCount:3});
  const main=(await runMerge(pkg)).cards[0];
  const donor={...pkg,decks:[{...pkg.decks[0],name:'New deck'}],notes:[{...pkg.notes[0],id:'donor',fields:[...pkg.notes[0].fields]}]};
  const f=donor.notes[0].fields;
  f[0]='Blood';f[1]='family relation';f[2]='<img src="new.png">';f[3]='They are related by blood.';f[8]='родство';f[9]='Они кровные родственники.';
  const plan=m.api.linkPlan(donor,mergeOpt,[main]);
  assert.equal(plan.duplicates,1);assert.equal(plan.added,0);
  assert.equal(m.api.linkPlan(donor,mergeOpt,[main,{...main,id:'conflict'}]).conflicts.length,1);
  const skipped=await runMerge(donor,'skip');assert.equal(skipped.skipped,1);
  assert.equal((await m.store.readAll()).blocks.length,1);
  const progress=JSON.stringify({[main.id]:{seen:true}});m.w.localStorage.setItem('wf_progress',progress);
  const merged=await runMerge(donor);assert.equal(merged.linked,1);assert.equal(merged.cards.length,0);assert.equal(merged.warnings.length,0);
  const getMain=async()=> (await m.store.readAll()).cards.find(w=>w.id===main.id);
  const combined=await getMain();
  assert.equal(combined.def,main.def+' || family relation');assert.equal(combined.defRu,'|| родство');
  assert.equal(combined.primaryAudioText,main.def);assert.equal(combined.image,main.image);
  assert.equal(combined.ex.length,2);assert.equal(combined.ex[1][3],f[9]);assert.equal(combined.ex[1][4].length,2);
  assert.equal(combined.ex[0][5],main.ex[0][5]);assert.notEqual(combined.ex[1][5],combined.ex[0][5]);
  assert.equal(combined.linkedBlocks.length,1);assert.equal(m.w.localStorage.getItem('wf_progress'),progress);
  const beforeCount=await mediaCount(m);
  await runMerge(donor);assert.deepEqual(await getMain(),combined);assert.equal(await mediaCount(m),beforeCount);
  await m.store.deleteBlock(main.block);const moved=await getMain();
  assert.equal(moved.block,combined.linkedBlocks[0]);assert.equal(moved.image,main.image);assert.equal(moved.def,combined.def);
  assert((await m.store.mediaKeys()).has(main.image));assert((await m.store.mediaKeys()).has(moved.ex[1][4][0]));
  const batch=context(),together={...pkg,notes:[pkg.notes[0],donor.notes[0]]};
  const inside=await batch.api.importSelected(together,{...mergeOpt,linkCards:[]},{baseBlockCount:3});
  assert.equal(inside.duplicates,1);assert.equal(inside.cards.length,1);assert.equal(inside.cards[0].ex.length,2);
  const local=context(),user={id:'local',en:'blood',stem:'blood',block:0,def:'my text',ex:[],image:'old.png'};
  local.w.localStorage.setItem('wf_user_words',JSON.stringify({local:user}));
  await local.api.importSelected(donor,{...mergeOpt,linkCards:[user]},{baseBlockCount:3});
  const updated=JSON.parse(local.w.localStorage.getItem('wf_user_words')).local;
  assert.equal(updated.def,'my text || family relation');assert.equal(updated.image,user.image);assert.equal(updated.linkedBlocks.length,1);
  console.log('PASS: merge and skip, per-sense translations, media retention, local cards, same-file matches and deck promotion');
  }
  {
    const ui=context(),win=ui.w,q=id=>win.document.getElementById(id);
    win.document.body.innerHTML='<button id="importAnkiBtn"></button>';
    win.HTMLDialogElement.prototype.showModal=function(){this.open=true};
    Object.assign(win,{W:[card],tx:(_,ru)=>ru,closeSheet(){},WFSpeech:{stop(){}},driveStop(){}});
    vm.runInContext(fs.readFileSync(path.join(root,'import-ui.js'),'utf8'),ui.dom.getInternalVMContext());
    q('importAnkiBtn').click();
    q('ankiFile').onchange({target:{files:[file]}});
    for(let i=0;i<200&&q('ankiFile').disabled;i++)await new Promise(r=>setTimeout(r,10));
    assert.equal(q('ankiOptions').hidden,false,q('ankiStatus').textContent);
    assert.equal(q('ankiMode').value,'merge');assert.match(q('ankiCount').textContent,/Новых слов: 1 · Дублей: 1/);
    assert.match(q('ankiCommit').textContent,/объединить · 2/);
    q('ankiMode').value='skip';q('ankiMode').onchange();assert.match(q('ankiCommit').textContent,/новые · 1/);
    assert.equal((await ui.store.readAll()).cards.length,0);win.close();
  }
  const links=context(),opts={...opt,limit:'all',matchDefinition:true};
  const linkImport=async(p)=>links.api.importSelected(p,{...opts,linkCards:(await links.store.readAll()).cards},{baseBlockCount:3});
  const first=await linkImport(pkg);
  assert.equal(first.cards.length,2);
  const original=first.cards[0],primary=original.block;
  const second={...pkg,decks:[{...pkg.decks[0],name:'Another deck'}],notes:[{...pkg.notes[0],id:'anki-another'}]};
  const linked=await linkImport(second);
  assert.equal(linked.cards.length,0);assert.equal(linked.linked,1);
  const shared=(await links.store.readAll()).cards.find(w=>w.id===original.id);
  assert.equal(shared.linkedBlocks.length,1);assert.equal(shared.image,original.image);
  assert.equal((await linkImport(second)).linked,1);
  assert.equal((await links.store.readAll()).cards.length,2);
  const deleted=await links.store.deleteBlock(primary);
  assert.equal(deleted.cards.length,1);
  const survivor=(await links.store.readAll()).cards[0];
  assert.equal(survivor.id,original.id);assert.equal(survivor.block,shared.linkedBlocks[0]);
  assert.equal(survivor.image,original.image);assert((await links.store.mediaKeys()).has(original.image));
  await links.store.discard(original.image.slice(0,original.image.lastIndexOf(':')+1));
  assert.equal((await links.store.mediaKeys()).size,0);
  const restoredLinks=await linkImport(pkg);
  assert.equal(restoredLinks.cards.length,1);assert.equal(restoredLinks.linked,1);
  const fixed=(await links.store.readAll()).cards.find(c=>c.id===original.id);
  assert.equal(fixed.linkedBlocks.length,1);
  assert((await links.store.mediaKeys()).has(fixed.image));assert((await links.store.mediaKeys()).has(fixed.importAudio.word.src));
  await links.store.deleteBlock(fixed.linkedBlocks[0]);
  assert.equal((await links.store.readAll()).cards[0].linkedBlocks.length,0);
  const diff={...second,notes:[{...second.notes[0],fields:['blood','different definition']}]};
  assert.equal(links.api.linkPlan(diff,opts,[survivor]).skipped,1);
  assert.equal(links.api.linkPlan(diff,{...opts,matchDefinition:false},[survivor]).linked,1);
  console.log('PASS: shared cards, deletion, promotion, reimport and missing media');
  // Updating synonyms never imports new cards and preserves their media.
  const source={...pkg,notes:pkg.notes.map(n=>({...n,fields:n.fields.map((v,i)=>i===mapping.synonyms?'fresh term; alternative':v)}))};
  const plan=a.api.planSynonyms(source,opt,[card]);
  assert.equal(plan.updates.length,1);assert.equal(plan.missing,1);assert.deepEqual(Array.from(plan.updates[0].add),['fresh term']);
  const before=JSON.parse(JSON.stringify(card));
  assert.deepEqual(Array.from(await a.store.updateSynonyms(plan.updates)),[card.id]);
  const after=(await a.store.readAll()).cards[0];assert.deepEqual(Array.from(after.syn),['alternative','related term','fresh term']);assert.equal(after.id,before.id);assert.equal(after.def,before.def);assert.deepEqual(JSON.parse(JSON.stringify(after.ex)),before.ex);assert.deepEqual(JSON.parse(JSON.stringify(after.importAudio)),before.importAudio);assert.equal(await mediaCount(a),5);
  const changedGuid={...source,notes:[{...source.notes[0],id:'different-guid'}]};
  const sameMeaning={...card,id:'local-card',syn:[]},differentMeaning={...card,id:'different-sense',def:'another sense entirely',ex:[],syn:[]};
  const matched=a.api.planSynonyms(changedGuid,opt,[sameMeaning,differentMeaning]);assert.equal(matched.updates.length,1);assert.equal(matched.updates[0].id,'local-card');
  assert.equal(a.api.planSynonyms(changedGuid,opt,[sameMeaning,{...sameMeaning,id:'second-copy'}]).ambiguous,1);
  assert.equal(a.api.planSynonyms(changedGuid,opt,[differentMeaning]).updates.length,0);
  result = await a.api.importSelected(pkg, { ...opt, limit: 'all' }, { baseBlockCount: 6 });
  assert.equal(result.cards.length, 1); assert.equal(result.duplicates, 1); assert.equal(result.cards[0].block, 6);
  result = await a.api.importSelected(pkg, { ...opt, limit: 'all' }, { baseBlockCount: 6 });
  assert.equal(result.cards.length, 0); assert.equal(result.duplicates, 2);
  assert.equal((await a.store.readAll()).cards.length, 2);
  const split = context(), splitPkg = await split.api.inspect(file), splitMapping = split.api.guess(splitPkg.models[0].fields);
  const splitResult = await split.api.importSelected(splitPkg, { model: '1', deck: '', mapping: splitMapping, limit: 'all', splitSize: '1' }, { baseBlockCount: 6 });
  assert.equal(splitResult.blocks.length, 2); assert.equal(splitResult.cards[0].block, 6); assert.equal(splitResult.cards[1].block, 7);
  assert.deepEqual(Array.from(splitResult.blocks, b => b.name), ['Anki · My deck · 1–1', 'Anki · My deck · 2–2']);
  const removedWord = await split.store.deleteWord(splitResult.cards[0].id);
  assert.equal(removedWord.cards.length, 1); assert.equal(removedWord.blocks.length, 1);
  assert.equal((await split.store.readAll()).cards.length, 1);
  const remainingBlock = (await split.store.readAll()).cards[0].block;
  const custom=await split.store.createBlock('Custom collection',3);assert.equal(custom.custom,true);assert((await split.store.readAll()).blocks.some(b=>b.id===custom.id));await split.store.deleteBlock(custom.index);assert(!(await split.store.readAll()).blocks.some(b=>b.id===custom.id));
  const removedBlock = await split.store.deleteBlock(remainingBlock);
  assert.equal(removedBlock.cards.length, 1); assert.equal((await split.store.readAll()).cards.length, 0);
  const cancel = context(), controller = new AbortController();
  await assert.rejects(cancel.api.importSelected(pkg, { ...opt, limit: 'all' }, { baseBlockCount: 6, signal: controller.signal, progress: () => controller.abort() }), /cancelled/);
  assert.equal((await cancel.store.readAll()).cards.length, 0); assert.equal(await mediaCount(cancel), 0);
  const quota = context(); quota.w.eval('WFImports.stage = async () => { throw new DOMException("Full", "QuotaExceededError"); }');
  await assert.rejects(quota.api.importSelected(pkg, opt, { baseBlockCount: 6 }), /Full/);
  assert.equal((await quota.store.readAll()).cards.length, 0);
  const modern = new JSZip(); modern.file('collection.anki21b', 'compressed'); modern.file('collection.anki2', 'dummy');
  await assert.rejects(a.api.inspect(new File([await modern.generateAsync({ type: 'uint8array' })], 'new.apkg')), /older Anki/);
  await assert.rejects(a.api.inspect(new File(['bad'], 'broken.apkg')));
  if (process.env.APKG_FIXTURES_DIR) {
    for (const [filename, expected] of [['4000_Essential_English_Words_all_books_en-en_M4R4M.apkg', 3599], ['2000_Core_English_Words.apkg', 230]]) {
      const f = new File([fs.readFileSync(path.join(process.env.APKG_FIXTURES_DIR, filename))], filename);
      const c = context(), pack = await c.api.inspect(f), m = c.api.guess(pack.models[0].fields);
      assert.equal(pack.notes.length, expected); assert(m.wordAudio >= 0 && m.definitionAudio >= 0 && m.exampleAudio >= 0);
      const selected = c.api.selection(pack, { model: pack.models[0].id, mapping: m }); assert.equal(selected.fresh.length, expected);
      for (const n of pack.notes) { const p = c.api.preview(n, m); assert(p.word && p.definition && p.example); }
      const imported = await c.api.importSelected(pack, { model: pack.models[0].id, mapping: m, limit: 100 }, { baseBlockCount: 6 });
      assert.equal(imported.cards.length, 100); assert.equal(imported.warnings.length, 0);
      assert(imported.cards.every(w => w.image && w.importAudio.word && w.importAudio.definition && w.ex[0][4]));
      assert.equal((await c.store.readAll()).cards.length, 100);
      console.log('PASS real APKG:', filename, expected, 'notes; 100 cards with images and three audio tracks imported');
      c.dom.window.close();
    }
  }
  [a, reloaded, cancel, quota, split].forEach(c => c.dom.window.close());
  console.log('PASS: APKG schemas, note deduplication, field mapping, media persistence, splitting, deletion, reload, cancellation, quota failure and unsupported format errors');
})().catch(error => { console.error(error); process.exitCode = 1; });
