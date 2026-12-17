/* Local APKG reader. Anki templates/scripts are never executed. */
const WFAnki = (() => {
  const MB = 1024 * 1024;
  const roles = ['word', 'definition', 'translation', 'definitionTranslation', 'transcription', 'example', 'example2', 'synonyms', 'image', 'wordAudio', 'definitionAudio', 'exampleAudio', 'example2Audio'];
  const aliases = {
    word: ['word', 'expression', 'vocabulary', 'front', 'english', 'слово'],
    definition: ['definition', 'meaning', 'englishdefinition', 'back', 'определение'],
    translation: ['translation', 'russian', 'ru', 'перевод'],
    definitionTranslation: ['definitiontranslation', 'meaningtranslation', 'definitionru', 'meaningru', 'переводопределения'],
    transcription: ['transcription', 'phonetic', 'ipa', 'pronunciation', 'транскрипция'],
    example: ['example', 'sentence', 'example1', 'examplesentence', 'пример'],
    example2: ['example2', 'sentence2'], synonyms: ['synonyms', 'synonym', 'syn', 'синонимы'], image: ['image', 'picture', 'photo', 'img', 'изображение'],
    wordAudio: ['wordaudio', 'sound', 'audio', 'pronunciationaudio'],
    definitionAudio: ['definitionaudio', 'soundmeaning', 'meaningaudio'],
    exampleAudio: ['exampleaudio', 'soundexample', 'sentenceaudio'], example2Audio: ['example2audio', 'sentence2audio']
  };
  const normalize = text => String(text).toLowerCase().replace(/[\s_\-]/g, '');
  const abort = signal => { if (signal?.aborted) throw new DOMException('Import cancelled', 'AbortError'); };
  const pause = () => new Promise(resolve => setTimeout(resolve, 0));
  function fragment(html) { const t = document.createElement('template'); t.innerHTML = String(html || ''); return t.content; }
  function plain(html) {
    const root = fragment(String(html || '').replace(/\[sound:[^\]]*\]/gi, '').replace(/{{c\d+::(.*?)(?:::[\s\S]*?)?}}/g, '$1'));
    root.querySelectorAll('script,style,iframe,object,embed').forEach(n => n.remove());
    root.querySelectorAll('br').forEach(n => n.replaceWith(document.createTextNode(' ')));
    root.querySelectorAll('div,p,li').forEach(n => n.append(document.createTextNode(' ')));
    // Existing WordFlow card rendering uses HTML; keep imported text strictly text-only.
    return (root.textContent || '').replace(/[<>\u0000]/g, '').replace(/\s+/g, ' ').trim();
  }
  const identity = value => Array.from(String(value)).map(c => c.codePointAt(0).toString(16)).join('-');
  function synonymValues(html, word) {
    const raw = String(html || '').replace(/<br\s*\/?\s*>/gi, ',').replace(/<\/(?:div|p|li)>/gi, ',').replace(/\r?\n/g, ',');
    const head = word.toLowerCase().replace(/^to\s+/i, '').trim(), seen = new Set();
    return plain(raw).split(/[,;|]/).map(s => s.trim()).filter(s => {
      const key = s.toLowerCase();
      if (!key || key === head || seen.has(key)) return false;
      seen.add(key); return true;
    }).slice(0, 30);
  }
  function guess(fields) {
    const names = fields.map(normalize), map = {};
    for (const role of roles) map[role] = aliases[role].reduce((found, alias) => found >= 0 ? found : names.indexOf(alias), -1);
    if (map.word < 0) map.word = 0;
    return map;
  }
  function sounds(html) {
    const raw=String(html||''),names=Array.from(raw.matchAll(/\[sound:([^\]]+)\]/gi),m=>m[1]);
    if(names.length)return names;
    return Array.from(fragment(raw).querySelectorAll('audio[src],audio:not([src]) > source[src]'),n=>n.getAttribute('src')).filter(Boolean);
  }
  function sound(html){return sounds(html)[0]||'';}
  function picture(html) { return fragment(html).querySelector('img')?.getAttribute('src') || ''; }
  function splitExample(text, word) {
    const needle = word.replace(/^to\s+/i, ''), pos = text.toLowerCase().indexOf(needle.toLowerCase());
    return pos >= 0 ? [text.slice(0, pos), text.slice(pos, pos + needle.length), text.slice(pos + needle.length)] : [text, '', ''];
  }
  async function readEntry(entry, cap) {
    if (!entry || entry.dir) throw new Error('Missing file in APKG.');
    if (entry._data?.uncompressedSize > cap) throw new Error('An archive entry exceeds the supported size.');
    const bytes = await entry.async('uint8array');
    if (bytes.length > cap) throw new Error('An archive entry exceeds the supported size.');
    return bytes;
  }
  async function dependencies() {
    if (typeof JSZip === 'undefined') await WFLoadScript('vendor/jszip.min.js');
    if (typeof initSqlJs === 'undefined') await WFLoadScript('vendor/sql-asm.js');
    return initSqlJs();
  }
  async function inspect(file, { signal, progress = () => {} } = {}) {
    if (!/\.apkg$/i.test(file.name)) throw new Error('Choose an Anki .apkg file.');
    if (!file.size || file.size > 400 * MB) throw new Error('Choose an APKG smaller than 400 MB.');
    progress('libraries'); const SQL = await dependencies(); abort(signal);
    progress('archive'); const zip = await JSZip.loadAsync(await file.arrayBuffer()); abort(signal);
    if (zip.file('collection.anki21b')) throw new Error('This is a newer compressed Anki format. Export again from Anki with “Support older Anki versions” enabled.');
    const entry = zip.file('collection.anki21') || zip.file('collection.anki2');
    if (!entry) throw new Error('This archive contains no Anki collection.');
    progress('cards'); const bytes = await readEntry(entry, 64 * MB); abort(signal);
    let db, notes, models, decks, cardCount;
    try {
      db = new SQL.Database(bytes);
      const col = db.exec('SELECT models, decks FROM col LIMIT 1')[0]?.values[0];
      if (!col) throw new Error('Anki collection metadata is missing.');
      const rawModels = JSON.parse(col[0]), rawDecks = JSON.parse(col[1]);
      models = Object.values(rawModels).map(m => ({ id: String(m.id), name: plain(m.name), fields: [...m.flds].sort((a, b) => a.ord - b.ord).map(f => String(f.name)), type: m.type }));
      decks = Object.values(rawDecks).map(d => ({ id: String(d.id), name: plain(d.name) }));
      const count = db.exec('SELECT count(*) FROM notes')[0]?.values[0][0];
      if (count > 50000) throw new Error('This collection is too large. Export a smaller deck (up to 50,000 notes).');
      const cards = db.exec('SELECT nid, did FROM cards ORDER BY nid, did')[0]?.values || [];
      cardCount = cards.length;
      const noteDecks = new Map();
      for (const [nid, did] of cards) { const list = noteDecks.get(String(nid)) || new Set(); list.add(String(did)); noteDecks.set(String(nid), list); }
      notes = (db.exec('SELECT id, guid, mid, flds FROM notes ORDER BY id')[0]?.values || []).map(([id, guid, mid, flds]) => ({
        id: 'anki-' + identity(guid || mid + ':' + id), mid: String(mid), fields: String(flds).split('\u001f'), decks: [...(noteDecks.get(String(id)) || [])]
      })).filter(n => n.decks.length);
    } catch (error) {
      throw new Error('Could not read the Anki collection: ' + error.message);
    } finally { db?.close(); }
    abort(signal);
    const media = new Map();
    if (zip.file('media')) {
      let parsed;
      try { parsed = JSON.parse(new TextDecoder().decode(await readEntry(zip.file('media'), 16 * MB))); }
      catch (error) { throw new Error('The APKG media index could not be read. ' + error.message); }
      for (const [entry, name] of Object.entries(parsed)) if (typeof name === 'string' && zip.file(entry)) media.set(name, entry);
    }
    return { zip, media, models, decks, notes, cardCount, filename: file.name };
  }
  function selection(pkg, { model, deck = '', mapping }, existing = new Set()) {
    const candidates = pkg.notes.filter(n => n.mid === model && (!deck || n.decks.includes(deck)));
    const valid = candidates.filter(n => plain(n.fields[mapping.word]).length > 0 && plain(n.fields[mapping.word]).length <= 120);
    const fresh = valid.filter(n => !existing.has(n.id));
    return { candidates, fresh, duplicates: valid.length - fresh.length, invalid: candidates.length - valid.length };
  }
  function preview(note, mapping) {
    const get = key => mapping[key] >= 0 ? note.fields[mapping[key]] || '' : '';
    return { word: plain(get('word')), definition: plain(get('definition')), transcription: plain(get('transcription')), translation: plain(get('translation')), definitionTranslation: plain(get('definitionTranslation')), example: plain(get('example')), synonyms: synonymValues(get('synonyms'), plain(get('word'))) };
  }

  // Synonym-only transfer: exact Anki identity first, then an unambiguous
  // word plus a shared definition/example. Never infer a sense from spelling alone.
  const senseText = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g,' ').trim().replace(/[.!?]+$/,'');
  const headword = value => senseText(value).replace(/^to\s+/,'');
  function mergeSynonyms(existing, incoming, word) {
    const seen = new Set([headword(word)]), result = [];
    for (const raw of [...(Array.isArray(existing)?existing:[]),...(Array.isArray(incoming)?incoming:[])]) {
      const term=String(raw||'').trim(),key=headword(term);
      if(!key||seen.has(key))continue;seen.add(key);result.push(term);
    }
    return result;
  }
  function planSynonyms(pkg, options, cards) {
    const byId=new Map(),byWord=new Map(),models=new Map(pkg.models.map(m=>[m.id,m]));
    const evidence = values => new Set(values.map(senseText).filter(t=>t.length>=8));
    for(const card of cards){
      byId.set(card.id,card);
      const key=headword(card.en||card.stem);if(!key)continue;
      if(!byWord.has(key))byWord.set(key,[]);
      byWord.get(key).push({card,text:evidence([card.def,...(card.ex||[]).map(x=>x.slice(0,3).join(''))])});
    }
    const maps=new Map(pkg.models.map(m=>[m.id,m.id===options.model?options.mapping:guess(m.fields)]));
    const stats={withSynonyms:0,matched:0,unchanged:0,missing:0,ambiguous:0,empty:0},proposals=new Map();
    for(const note of pkg.notes){
      if(options.deck&&!note.decks.includes(options.deck))continue;
      if(!models.has(note.mid))continue;
      const mapping=maps.get(note.mid);if(!(mapping.synonyms>=0)){stats.empty++;continue}
      const data=preview(note,mapping),key=headword(data.word);if(!key||!data.synonyms.length){stats.empty++;continue}
      stats.withSynonyms++;
      const exact=byId.get(note.id);
      if(exact&&headword(exact.en||exact.stem)!==key){stats.ambiguous++;continue}
      let match=exact;
      if(!match){
        const sameWord=byWord.get(key)||[];
        if(!sameWord.length){stats.missing++;continue}
        const second=mapping.example2>=0?plain(note.fields[mapping.example2]||''):'';
        const sourceText=evidence([data.definition,data.example,second]);
        const candidates=sameWord.filter(item=>[...sourceText].some(t=>item.text.has(t)));
        if(candidates.length!==1){stats.ambiguous++;continue}
        match=candidates[0].card;
      }
      stats.matched++;
      const list=proposals.get(match.id)||{id:match.id,word:match.en,add:[],existing:match.syn||[]};
      list.add=mergeSynonyms(list.add,data.synonyms,match.en);proposals.set(match.id,list);
    }
    const updates=[];
    for(const proposal of proposals.values()){
      const old=Array.isArray(proposal.existing)?proposal.existing:[],syn=mergeSynonyms(old,proposal.add,proposal.word);
      const oldKeys=new Set(old.map(headword)),add=syn.filter(term=>!oldKeys.has(headword(term)));
      if(!add.length){stats.unchanged++;continue}
      updates.push({id:proposal.id,word:proposal.word,add,syn});
    }
    return {updates,...stats};
  }
  const mediaTypes = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', webm: 'audio/webm', flac: 'audio/flac' };
  const normalized = value => String(value||'').trim().replace(/\s+/g,' ').toLowerCase();
  function uniqueIndex(items,key){
    const map=new Map();
    for(const item of items){const k=key(item);if(k)map.set(k,map.has(k)?null:item)}
    return map;
  }
  // An ID match still needs the same word. After a merge, only accept one-to-one matches.
  function mediaTargets(notes,mapping,cards){
    const stem=n=>normalized(plain(n.fields[mapping.word])).replace(/^to /,'');
    const source=uniqueIndex(notes,stem),target=uniqueIndex(cards,w=>normalized(w.stem));
    const ids=new Map(cards.map(w=>[w.id,w])),matches=new Map();
    for(const note of notes){
      const k=stem(note),w=ids.get(note.id)||(source.get(k)&&target.get(k));
      if(w&&normalized(w.stem)===k)matches.set(note.id,w);
    }
    return matches;
  }
  function linkPlan(pkg,opt,cards){
    const picked=selection(pkg,opt);
    const byId=new Map(cards.map(w=>[w.id,w]));
    const targets=mediaTargets(picked.fresh,opt.mapping,cards);
    const words=new Set(cards.map(w=>normalized(w.stem)));
    const notes=[];let linked=0,skipped=0;
    for(const n of picked.fresh){
      const k=normalized(plain(n.fields[opt.mapping.word])).replace(/^to /,'');
      const target=targets.get(n.id);
      if(!target&&(byId.has(n.id)||words.has(k))){skipped++;continue}
      if(target){
        if(!byId.has(n.id)&&opt.matchDefinition){
          const d=normalized(plain(n.fields[opt.mapping.definition]));
          if(!d||d!==normalized(target.def)){skipped++;continue}
        }
        linked++;
      }
      notes.push(n);
      if(opt.limit!=='all'&&notes.length>=Number(opt.limit))break;
    }
    return {notes,targets,linked,skipped,added:notes.length-linked};
  }
  async function restoreMedia(current,targets,saved,keys,links=null){
    const storage=globalThis.WFProfiles?.storage??localStorage;
    const was=storage.getItem('wf_user_words'),users=JSON.parse(was||'{}');
    const base=new Map(current.cards.map(w=>[w.id,JSON.parse(JSON.stringify(w))])),writes=[],used=new Set();
    const missing=src=>!src||[].concat(src).some(x=>WFImports.isMedia(x)&&!keys.has(x));
    const blocks=current.blocks.slice(),byId=new Map(blocks.map(b=>[b.id,b])),added=[];
    let nextIndex=Math.max(links?.baseBlockCount||0,...blocks.map(b=>b.index+1));
    function blockFor(id){
      if(!byId.has(id)){
        const block={id,index:nextIndex++,name:links.blockNames.get(id)};
        blocks.push(block);byId.set(id,block);
      }
      return byId.get(id);
    }
    const deckName=name=>name?.replace(/ · \d+–\d+$/,'');
    const names=new Map(blocks.map(b=>[b.index,deckName(b.name)]));
    function destination(target,id){
      if(target){
        const name=deckName(links.blockNames.get(id));
        const present=[target.block,...(target.linkedBlocks||[])].find(i=>names.get(i)===name);
        if(present!==undefined)return present;
      }
      return blockFor(id).index;
    }
    let count=0,edited=false,linked=0;
    for(const incoming of saved){
      const target=targets.get(incoming.id);
      const indices=links?[incoming.importBlock,...(incoming.otherDecks||[])].map(id=>destination(target,id)):[];
      delete incoming.otherDecks;
      if(!target){
        if(!links)throw Error('Missing media target');
        incoming.block=indices[0];incoming.linkedBlocks=indices.slice(1);
        added.push(incoming);writes.push(incoming);
        for(const ref of [incoming.image,...Object.values(incoming.importAudio).map(x=>x.src),...incoming.ex.flatMap(x=>x[4]||[])])if(ref)used.add(ref);
        continue;
      }
      const id=target.id;
      if(links)linked++;
      let changed=false;
      const patch=w=>{
        if(!w||normalized(w.stem)!==normalized(incoming.stem))return;
        for(const i of indices){
          if(w.block!==i&&!w.linkedBlocks?.includes(i)){
            w.linkedBlocks=[...(w.linkedBlocks||[]),i];changed=true;
          }
        }
        const keep=src=>{changed=true;for(const ref of [].concat(src))used.add(ref);return src};
        if(incoming.image&&missing(w.image))w.image=keep(incoming.image);
        for(const [slot,field] of [['word','stem'],['definition','def']]){
          const a=incoming.importAudio[slot];
          if(a&&normalized(a.text)===normalized(w[field])&&missing(w.importAudio?.[slot]?.src)){
            w.importAudio??={};w.importAudio[slot]={text:w[field],src:keep(a.src)};
          }
        }
        for(const ex of w.ex||[]){
          if(!missing(ex[4]))continue;
          const found=incoming.ex.find(x=>x[4]&&normalized(x.slice(0,3).join(''))===normalized(ex.slice(0,3).join('')));
          if(found)ex[4]=keep(found[4]);
        }
      };
      const card=base.get(id);
      patch(card);
      if(card&&changed)writes.push(card);
      if(Object.hasOwn(users,id)){patch(users[id]);if(changed)edited=true}
      else if(!card){
        const copy=JSON.parse(JSON.stringify(target));
        patch(copy);
        if(changed){users[id]=copy;edited=true}
      }
      if(changed)count++;
    }
    const next=edited?JSON.stringify(users):was;
    if(count||added.length)await WFImports.applyLibrary(current,blocks,writes,[],
      ()=>{if(edited)storage.setItem('wf_user_words',next)},
      ()=>{if(edited){if(was===null)storage.removeItem('wf_user_words');else storage.setItem('wf_user_words',was)}},
      ()=>{if(storage.getItem('wf_user_words')!==was)throw Error('Cards changed. Retry import.')});
    return {count,used,blocks,added,linked};
  }
  async function importSelected(pkg, options, { signal, progress = () => {}, baseBlockCount = 0 } = {}) {
    const current = await WFImports.readAll();
    const picked = selection(pkg, options, new Set(options.mediaOnly?[]:current.cards.map(c => c.id)));
    let targets,keys,plan;
    if(options.linkCards&&!options.mediaOnly){
      plan=linkPlan(pkg,options,options.linkCards);
      targets=plan.targets;keys=await WFImports.mediaKeys();
      picked.fresh=plan.notes;
    }
    if(options.mediaOnly){
      keys=await WFImports.mediaKeys();
      targets=mediaTargets(picked.fresh,options.mapping,options.mediaOnly);
      picked.fresh=picked.fresh.filter(n=>targets.has(n.id));
      if(!picked.fresh.length)return {count:0,files:0};
    }
    const count = options.limit === 'all' ? picked.fresh.length : Number(options.limit);
    if (!Number.isInteger(count) || count < 0 || (count === 0 && options.limit !== 'all')) throw new Error('Choose how many words to import.');
    const notes = picked.fresh.slice(0, count), saved = [], blockNames = new Map(), warnings = new Set();
    const splitSize = options.splitSize == null || options.splitSize === 'all' ? Infinity : Math.max(1, Number(options.splitSize) || 100);
    const candidatePosition = new Map(picked.candidates.map((note, index) => [note.id, index]));
    if (!notes.length) return { cards: [], blocks: current.blocks, duplicates: picked.duplicates, warnings: [] };
    const batch = 'wfmedia:' + (crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)) + ':';
    const refs = new Map(); let entries = [], totalBytes = 0, committed = false;
    async function mediaRef(name, kind) {
      if (!name) return undefined;
      if (refs.has(name)) return refs.get(name);
      let actual = name;
      if (!pkg.media.has(actual)) { try { actual = decodeURIComponent(name); } catch (_) {} }
      const entry = pkg.media.get(actual), type = mediaTypes[actual.split('.').pop().toLowerCase()];
      if (!entry || !type?.startsWith(kind + '/')) { warnings.add(name); return undefined; }
      abort(signal);
      const bytes = await readEntry(pkg.zip.file(entry), 20 * MB);
      totalBytes += bytes.length;
      if (totalBytes > 350 * MB) throw new Error('Import fewer words at once (media exceeds 350 MB).');
      const ref = batch + refs.size;
      refs.set(name, ref); entries.push([ref, new Blob([bytes], { type })]);
      if (entries.length >= 16) { await WFImports.stage(entries); entries = []; await pause(); }
      return ref;
    }
    try {
      for (const [i, note] of notes.entries()) {
        abort(signal);
        const get = key => options.mapping[key] >= 0 ? note.fields[options.mapping[key]] || '' : '';
        const p = preview(note, options.mapping), stem = p.word.replace(/^to\s+/i, '').toLowerCase();
        if (!stem) continue;
        const deckId = options.deck || note.decks[0], deckName = pkg.decks.find(d => d.id === deckId)?.name || pkg.filename.replace(/\.apkg$/i, '');
        const chunk = Number.isFinite(splitSize) ? Math.floor((candidatePosition.get(note.id) || 0) / splitSize) : 0;
        const blockId = 'anki-deck-' + identity(deckName) + (Number.isFinite(splitSize) ? '-part-' + chunk : '');
        const start = Number.isFinite(splitSize) ? chunk * splitSize + 1 : 1;
        const end = Number.isFinite(splitSize) ? Math.min((chunk + 1) * splitSize, picked.candidates.length) : picked.candidates.length;
        blockNames.set(blockId, Number.isFinite(splitSize) ? `Anki · ${deckName} · ${start}–${end}` : 'Anki · ' + deckName);
        const otherDecks=[];
        if(plan&&!options.deck)for(const did of note.decks.slice(1)){
          const name=pkg.decks.find(d=>d.id===did)?.name;if(!name)continue;
          const bid='anki-deck-'+identity(name)+(Number.isFinite(splitSize)?'-part-'+chunk:'');
          if(bid===blockId||otherDecks.includes(bid))continue;
          blockNames.set(bid,Number.isFinite(splitSize)?'Anki · '+name+' · '+start+'–'+end:'Anki · '+name);
          otherDecks.push(bid);
        }
        const w = { ...(otherDecks.length?{otherDecks}:{}),id: note.id, en: p.word, stem, def: p.definition, defRu: p.definitionTranslation, tr: p.transcription, ru: p.translation, syn: p.synonyms, ex: [], importBlock: blockId, importAudio: {}, ankiSource: pkg.filename, ankiDeckName: deckName, ankiPart: Number.isFinite(splitSize) ? {start,end} : null };
        w.image = await mediaRef(picture(get('image') || get('word')), 'image') || '';
        const wordAudio = await mediaRef(sound(get('wordAudio') || get('word')), 'audio');
        const defAudio = await mediaRef(sound(get('definitionAudio') || get('definition')), 'audio');
        if (wordAudio) w.importAudio.word = { src: wordAudio, text: stem };
        if (defAudio) w.importAudio.definition = { src: defAudio, text: w.def };
        for (const key of ['example', 'example2']) {
          const sentence = plain(get(key)); if (!sentence) continue;
          const names=sounds(get(key+'Audio'));if(!names.length)names.push(...sounds(get(key)));
          const refs=[];for(const name of names){const ref=await mediaRef(name,'audio');if(ref)refs.push(ref)}
          // Keep the entire sequence, including both dialogue turns.
          const src=refs.length>1?refs:refs[0]||null;
          w.ex.push([...splitExample(sentence, stem), '', src, w.id + ':anki:' + key]);
        }
        saved.push(w); progress(i + 1, notes.length);
        if (i % 10 === 0) await pause();
      }
      abort(signal); if (entries.length) await WFImports.stage(entries);
      abort(signal);
      if(plan){
        const result=await restoreMedia(current,targets,saved,keys,{blockNames,baseBlockCount});
        committed=true;
        if(result.used.size!==refs.size)await WFImports.discard(batch,result.used).catch(()=>{});
        globalThis.WFCloud?.libraryChanged?.();
        return {cards:result.added,blocks:result.blocks,linked:result.linked,skipped:plan.skipped,warnings:[...warnings]};
      }
      if(options.mediaOnly){
        const {count,used}=await restoreMedia(current,targets,saved,keys);
        committed=true;
        if(used.size!==refs.size)await WFImports.discard(batch,used).catch(()=>{});
        return {count,files:used.size};
      }
      const result = await WFImports.commit(saved, blockNames, baseBlockCount); committed = true;
      if (result.cards.length < saved.length) {
        const used = new Set(result.cards.flatMap(w => [w.image, ...Object.values(w.importAudio).map(a => a.src), ...w.ex.flatMap(x => x[4]||[])]).filter(Boolean));
        await WFImports.discard(batch, used).catch(() => {});
      }
      WFImports.register(result.cards);
      return { ...result, duplicates: picked.duplicates + saved.length - result.cards.length, invalid: picked.invalid, warnings: [...warnings] };
    } finally {
      if (!committed) await WFImports.discard(batch).catch(() => {});
    }
  }
  return { inspect, guess, linkPlan, roles, plain, selection, preview, importSelected, planSynonyms, mergeSynonyms };
})();
