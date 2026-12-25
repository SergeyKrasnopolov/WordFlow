/* APKG import is an explicit preview -> commit flow, separate from the study sheet. */
(() => {
  let active = null;
  const labels = {
    word: ['Word', 'Слово'], definition: ['English definition', 'Определение на английском'], translation: ['Word translation', 'Перевод слова'], definitionTranslation: ['Definition translation', 'Перевод определения'],
    exampleTranslation:['Example translation','Перевод примера'],example2Translation:['Second example translation','Перевод второго примера'],
    transcription: ['Transcription', 'Транскрипция'], example: ['Example', 'Пример'], example2: ['Second example', 'Второй пример'], synonyms: ['Synonyms', 'Синонимы'], image: ['Image', 'Картинка'],
    wordAudio: ['Word audio', 'Озвучка слова'], definitionAudio: ['Definition audio', 'Озвучка определения'], exampleAudio: ['Example audio', 'Озвучка примера'], example2Audio: ['Second example audio', 'Озвучка второго примера']
  };
  const button = document.getElementById('importAnkiBtn');
  const labelButton = () => { button.textContent = tx('Import from Anki (.apkg)', 'Импорт из Anki (.apkg)'); };
  labelButton(); document.querySelectorAll('.langToggle').forEach(b => b.addEventListener('click', labelButton));
  document.addEventListener('wf:import-storage-error', () => toast(tx('Imported cards could not be restored. Reload or check browser storage.', 'Не удалось восстановить импортированные карточки. Перезагрузите страницу или проверьте хранилище браузера.')));
  function close(ctx) {
    if (ctx.busy) { ctx.controller.abort(); ctx.status.textContent = tx('Cancelling…', 'Отменяем…'); return; }
    ctx.controller?.abort(); ctx.pkg = null;
    ctx.dialog.close?.(); ctx.dialog.remove(); active = null; button.focus();
  }
  function showError(ctx, error) {
    const message = error.name === 'QuotaExceededError'
      ? tx('Not enough storage. Import fewer words or free device space.', 'Недостаточно места. Импортируйте меньше слов или освободите память устройства.')
      : error.name === 'AbortError' ? tx('Import cancelled. Cards were not added.', 'Импорт отменён. Карточки не добавлены.') : error.message;
    ctx.status.textContent = message; ctx.status.classList.add('import-error');
  }
  function choices(select, items, selected) {
    select.replaceChildren(); for (const [value, label] of items) select.add(new Option(label, value)); select.value = selected;
  }
  function options(ctx) {
    const mode=ctx.dialog.querySelector('#ankiMode').value;
    return {duplicateMode:mode,linkCards:mode==='separate'?null:W,matchDefinition:mode==='strict',model: ctx.dialog.querySelector('#ankiModel').value, deck: ctx.dialog.querySelector('#ankiDeck').value,
      limit: ctx.dialog.querySelector('#ankiLimit').value, splitSize: ctx.dialog.querySelector('#ankiSplitSize').value,
      mapping: Object.fromEntries(WFAnki.roles.map(role => [role, Number(ctx.dialog.querySelector('[data-anki-field="' + role + '"]').value)])) };
  }
  function updatePreview(ctx) {
    if (!ctx.pkg) return;
    ctx.synPlan=null;ctx.dialog.querySelector('#ankiSynPreview').replaceChildren();ctx.dialog.querySelector('#ankiSynApply').hidden=true;
    const opt = options(ctx), chosen = WFAnki.selection(ctx.pkg, opt, opt.linkCards?new Set():ctx.existing), samples = chosen.fresh.length ? chosen.fresh : chosen.candidates;
    const p = ctx.dialog.querySelector('#ankiPreview'); p.replaceChildren();
    for (const n of samples.slice(0, 3)) {
      const data = WFAnki.preview(n, opt.mapping), card = document.createElement('article'); card.className = 'import-preview-card';
      for (const [tag, value] of [['strong', data.word], ['small', data.transcription], ['p', data.definition], ['p', data.translation], ['p', data.definitionTranslation], ['p', data.synonyms.length ? tx('Synonyms: ', 'Синонимы: ') + data.synonyms.join(', ') : ''], ['em', data.example]]) {
        if (!value) continue; const el = document.createElement(tag); el.textContent = value; card.append(el);
      }
      p.append(card);
    }
    ctx.dialog.querySelector('#ankiMedia').disabled=!ctx.pkg.media.size;
    const hint=ctx.dialog.querySelector('#ankiMatchHint');
    hint.textContent={
      merge:tx('Keep the original picture and progress. Add new meanings and examples and link the card to this deck.','Сохраним картинку и прогресс. Добавим новые определения и примеры, а в колоде появится ссылка на карточку.'),
      restore:tx('Restore deck membership for existing cards only. No new cards, text, media or progress changes. Choose the original deck and its split size.','Восстановим принадлежность существующих карточек к колоде без новых карточек и изменения текста, медиа или прогресса. Выберите исходную колоду и размер блоков.'),
      skip:tx('Only new words will be imported. Matches will not be linked or changed.','Импортируем только новые слова. Совпадения пропустим без изменений и ссылок.'),
      separate:tx('Create separate cards unless the Anki ID already exists.','Создадим отдельные карточки, кроме записей с уже имеющимся ID.')
    }[opt.duplicateMode]||tx('Link matches and fill missing media without changing the text.','Свяжем совпадения и добавим недостающие медиа без изменения текста.');
    if(opt.linkCards){
      const {notes,added,linked,skipped,duplicates,conflicts}=WFAnki.linkPlan(ctx.pkg,opt,W,chosen);
      if(conflicts){
        const skip=opt.duplicateMode==='skip',restore=opt.duplicateMode==='restore',b=ctx.dialog.querySelector('#ankiCommit');
        const summary=restore?tx(`Matches: ${linked} · Skipped: ${skipped}`,`Совпадений: ${linked} · Пропущено: ${skipped}`):tx(`New ${added} · Duplicates ${duplicates}`,`Новых слов: ${added} · Дублей: ${duplicates}`);
        const extra=conflicts.length?tx(' · Ambiguous, skipped: ',' · Неоднозначные, пропустим: ')+conflicts.length+' ('+conflicts.slice(0,4).join(', ')+(conflicts.length>4?'…':'')+')':'';
        ctx.dialog.querySelector('#ankiCount').textContent=summary+extra;
        b.textContent=(restore?tx('Restore deck links','Восстановить связи колоды'):skip?tx('Import new words','Импортировать новые'):linked?tx('Import and merge','Импортировать и объединить'):tx('Import','Импортировать'))+' · '+notes.length;
        b.disabled=!notes.length;return;
      }
      ctx.dialog.querySelector('#ankiCount').textContent=tx(
        `New ${added} · Existing ${linked} · Skipped ${skipped} (check matches)`,
        `Новых ${added} · Уже есть ${linked} · Пропущено ${skipped} (проверьте совпадения)`);
      const b=ctx.dialog.querySelector('#ankiCommit');
      b.textContent=tx('Import and link','Импортировать и связать')+' · '+notes.length;b.disabled=!notes.length;
      return;
    }
    const n = opt.limit === 'all' ? chosen.fresh.length : Math.min(Number(opt.limit), chosen.fresh.length);
    ctx.dialog.querySelector('#ankiCount').textContent = tx(
      `${chosen.fresh.length} new words · ${chosen.duplicates} already imported · ${chosen.invalid} without a usable word · ${ctx.pkg.notes.length} total in file`,
      `Новых слов: ${chosen.fresh.length} · Уже импортировано: ${chosen.duplicates} · Без подходящего слова: ${chosen.invalid} · Всего в файле: ${ctx.pkg.notes.length}`);
    ctx.dialog.querySelector('#ankiCommit').textContent = tx(`Import ${n} words`, `Импортировать ${n} слов`);
    ctx.dialog.querySelector('#ankiCommit').disabled = n === 0;
  }
  function fields(ctx) {
    const model = ctx.pkg.models.find(m => m.id === ctx.dialog.querySelector('#ankiModel').value), guessed = WFAnki.guess(model.fields);
    const box = ctx.dialog.querySelector('#ankiFields'); box.replaceChildren();
    for (const role of WFAnki.roles) {
      const label = document.createElement('label'), select = document.createElement('select'); select.dataset.ankiField = role;
      label.append(document.createTextNode(tx(...labels[role]))); label.append(select); box.append(label);
      choices(select, [...(role === 'word' ? [] : [['-1', tx('Not included', 'Не переносить')]]), ...model.fields.map((f, i) => [String(i), f])], String(guessed[role]));
      select.onchange = () => updatePreview(ctx);
    }
    updatePreview(ctx);
  }
  async function inspect(ctx, file) {
    if (!file || ctx.busy) return;
    ctx.pkg = null; ctx.busy = true; ctx.controller = new AbortController(); ctx.status.classList.remove('import-error');
    ctx.dialog.querySelector('#ankiOptions').hidden = true; ctx.dialog.querySelector('#ankiFile').disabled = true;
    try {
      ctx.existing = new Set((await WFImports.readAll()).cards.map(c => c.id));
      ctx.pkg = await WFAnki.inspect(file, { signal: ctx.controller.signal, progress: step => {
        ctx.status.textContent = tx('Reading package… ', 'Читаем колоду… ') + ({ libraries: '1/3', archive: '2/3', cards: '3/3' }[step]);
      } });
      if (active !== ctx) return;
      ctx.dialog.querySelector('#ankiMode').value='merge';
      const pkg = ctx.pkg;
      if (!pkg.models.length || !pkg.notes.length) throw new Error(tx('There are no notes in this package.', 'В этой колоде нет записей.'));
      ctx.dialog.querySelector('#ankiPackage').textContent = `${pkg.filename} · ${pkg.notes.length} ${tx('words', 'слов')} (${pkg.cardCount} Anki ${tx('cards', 'карточек')})`;
      const counts = new Map(); for (const note of pkg.notes) counts.set(note.mid, (counts.get(note.mid) || 0) + 1);
      const models = pkg.models.filter(m => counts.has(m.id)).sort((a,b) => counts.get(b.id) - counts.get(a.id));
      choices(ctx.dialog.querySelector('#ankiModel'), models.map(m => [m.id, `${m.name} (${counts.get(m.id)})`]), models[0].id);
      const used = new Set(pkg.notes.flatMap(n => n.decks));
      choices(ctx.dialog.querySelector('#ankiDeck'), [['', tx('All decks', 'Все колоды')], ...pkg.decks.filter(d => used.has(d.id)).map(d => [d.id, d.name])], '');
      ctx.dialog.querySelector('#ankiOptions').hidden = false;
      fields(ctx); ctx.status.textContent = tx('Check the sample cards and field mapping before importing.', 'Проверьте примеры карточек и соответствие полей перед импортом.');
    } catch (error) { ctx.pkg = null; showError(ctx, error); }
    finally { ctx.busy = false; ctx.dialog.querySelector('#ankiFile').disabled = false; }
  }
  function previewSynonyms(ctx) {
    if(ctx.busy||!ctx.pkg)return;
    const plan=WFAnki.planSynonyms(ctx.pkg,options(ctx),W);ctx.synPlan=plan;
    const box=ctx.dialog.querySelector('#ankiSynPreview'),apply=ctx.dialog.querySelector('#ankiSynApply');box.replaceChildren();
    const p=document.createElement('p');p.className='mu';p.textContent=tx(
      'Cards to update: '+plan.updates.length+' · Already complete: '+plan.unchanged+' · Not found: '+plan.missing+' · Uncertain matches skipped: '+plan.ambiguous+' · No synonyms: '+plan.empty,
      'Обновится карточек: '+plan.updates.length+' · Уже заполнено: '+plan.unchanged+' · Не найдено: '+plan.missing+' · Неоднозначных пропущено: '+plan.ambiguous+' · Без синонимов: '+plan.empty);
    box.append(p);
    for(const entry of plan.updates.slice(0,5)){const line=document.createElement('p');line.className='mu';line.textContent=entry.word+' → '+entry.add.join(', ');box.append(line)}
    apply.hidden=!plan.updates.length;apply.textContent=tx('Apply synonyms ('+plan.updates.length+')','Перенести синонимы ('+plan.updates.length+')');
  }
  async function commitSynonyms(ctx) {
    if(ctx.busy||!ctx.pkg||!ctx.synPlan?.updates.length)return;
    const plan=ctx.synPlan;
    if(!confirm(tx('Add synonyms to '+plan.updates.length+' existing cards? Text, examples, progress and audio will stay unchanged.','Добавить синонимы в '+plan.updates.length+' существующих карточек? Текст, примеры, прогресс и аудио не изменятся.')))return;
    const controls=ctx.dialog.querySelectorAll('#ankiOptions select,#ankiOptions button,#ankiFile,#ankiClose');
    ctx.busy=true;controls.forEach(e=>e.disabled=true);ctx.status.classList.remove('import-error');
    ctx.status.textContent=tx('Saving synonyms…','Сохраняем синонимы…');
    let count=0,failed=0;
    try{
      const byId=new Map(W.map(w=>[w.id,w])),local=[],imported=[];
      for(const entry of plan.updates){
        const w=byId.get(entry.id);if(!w){failed++;continue}
        const syn=WFAnki.mergeSynonyms(w.syn,entry.add,w.en);
        const item={id:w.id,syn,w};
        if(w.ankiSource&&w.importBlock&&!Object.hasOwn(USERW,w.id))imported.push(item);else local.push(item);
      }
      if(imported.length){
        try{
          const saved=new Set(await WFImports.updateSynonyms(imported.map(({id,syn})=>({id,syn}))));
          for(const item of imported){if(saved.has(item.id)){item.w.syn=item.syn;count++}else failed++}
        }catch(e){failed+=imported.length}
      }
      if(local.length){
        const next={...USERW};
        for(const item of local){
          const copy=JSON.parse(JSON.stringify({...item.w,syn:item.syn},(k,v)=>k!=='image'&&typeof v==='string'&&v.startsWith('data:')?undefined:v));
          next[item.id]=copy;
        }
        if(storeJSON(UKEY,next)){USERW=next;for(const item of local){item.w.syn=item.syn;count++}}else failed+=local.length;
      }
      redrawCards();renderBlocks();renderHome();
      ctx.status.textContent=tx('Synonyms updated in '+count+' cards.','Синонимы обновлены в '+count+' карточках.')+(failed?tx(' Could not save: '+failed+'. Try again.',' Не удалось сохранить: '+failed+'. Повторите попытку.'):'');
      if(failed)ctx.status.classList.add('import-error');
    }catch(error){showError(ctx,error)}
    finally{ctx.busy=false;controls.forEach(e=>e.disabled=false);updatePreview(ctx);previewSynonyms(ctx)}
  }
  async function commit(ctx) {
    if (ctx.busy || !ctx.pkg) return;
    if(globalThis.WFCloud?.isBusy?.()){ctx.status.textContent=tx('Wait for sync','Дождитесь синхронизации');return}
    ctx.busy = true; ctx.controller = new AbortController(); ctx.status.classList.remove('import-error');
    const opt = options(ctx), controls = ctx.dialog.querySelectorAll('#ankiOptions select, #ankiOptions button, #ankiFile'); controls.forEach(el => el.disabled = true);
    ctx.status.textContent = tx('Saving cards and media…', 'Сохраняем карточки и медиа…');
    try {
      const estimate=progressEstimator();const result = await WFAnki.importSelected(ctx.pkg, opt, { signal: ctx.controller.signal, baseBlockCount: window.WF_IMPORT_BASE_BLOCKS,
        progress: (done, total) => { ctx.status.textContent = tx(`Saving ${done}/${total}`, `Сохраняем ${done}/${total}`)+etaText(estimate('anki',done,total))+' · '+progressPercent(done,total)+'%'; } });
      if(opt.linkCards){
        ctx.pkg=null;ctx.dialog.querySelector('#ankiOptions').hidden=true;
        ctx.status.textContent=tx('New · linked · skipped','Новых · связано · пропущено')+' — '+[result.cards.length,result.linked||0,result.skipped||0].join(' · ');
        setTimeout(()=>location.reload(),1900);return;
      }
      for (const b of result.blocks) { L.en.blockNames[b.index] = b.name; L.ru.blockNames[b.index] = b.name; }
      for (const w of result.cards) { if (!W.some(x => x.id === w.id)) W.push(w); SEL.add(w.block); }
      storeJSON('wf_blocks', [...SEL]);
      renderBlocks(); renderHome(); NAV.learn.restart(); NAV.review.restart();
      ctx.pkg = null; ctx.dialog.querySelector('#ankiOptions').hidden = true; ctx.dialog.querySelector('#ankiFile').value = '';
      ctx.status.textContent = tx(`Imported ${result.cards.length} words · 100%`, `Импортировано ${result.cards.length} слов · 100%`)
        + (result.warnings.length ? tx(` Missing or unsupported media files: ${result.warnings.length}.`, ` Отсутствующих или неподдерживаемых медиафайлов: ${result.warnings.length}.`) : '');
      const done = ctx.dialog.querySelector('#ankiDone'); done.hidden = false; done.onclick = () => { close(ctx); go('blocks'); };
    } catch (error) { showError(ctx, error); }
    finally { ctx.busy = false; controls.forEach(el => el.disabled = false); if (ctx.pkg) updatePreview(ctx); }
  }
  function open() {
    if (active) return;
    closeSheet(); WFSpeech.stop(); driveStop();
    const dialog = document.createElement('dialog'); dialog.id = 'ankiDialog'; dialog.className = 'import-dialog';
    dialog.innerHTML = `<div class="import-heading"><h2>${tx('Import from Anki', 'Импорт из Anki')}</h2><button type="button" class="pill" id="ankiClose">${tx('Close', 'Закрыть')}</button></div>
      <p class="mu">${tx('Check the file and choose how to handle duplicates before importing.','После проверки файла выберите, что делать с дублями. Изменения применятся при импорте.')}</p>
      <label class="import-file">${tx('Anki package (.apkg)', 'Файл Anki (.apkg)')}<input id="ankiFile" type="file" accept=".apkg"></label>
      <p id="ankiStatus" role="status" aria-live="polite"></p><p id="ankiPackage" class="mu"></p>
      <section id="ankiOptions" hidden><label>${tx('Note type', 'Тип записей')}<select id="ankiModel"></select></label>
      <label>${tx('Deck', 'Колода')}<select id="ankiDeck"></select></label>
      <p id="ankiCount" role="status"></p>
      <label>${tx('What should happen to duplicates?','Что делать с дублями?')}<select id="ankiMode">
        <option value="merge" selected>${tx('Merge and link','Объединить и связать')}</option>
        <option value="skip">${tx('Skip duplicates','Не копировать дубли')}</option>
        <option value="restore">${tx('Restore deck links only','Только восстановить связи колоды')}</option>
        <optgroup label="${tx('Other options','Другие варианты')}">
        <option value="strict">${tx('Link by ID or identical word and definition','Связать по ID или слову и определению')}</option>
        <option value="word">${tx('Link unique words even if meanings differ','Связать по слову даже при разных значениях')}</option>
        <option value="separate">${tx('Separate cards, skip identical IDs','Отдельные карточки, пропустить совпавшие ID')}</option>
      </optgroup></select></label>
      <p class="mu" id="ankiMatchHint"></p>
      <button type="button" class="btn g" id="ankiMedia">${tx('Import pictures and audio only','Импортировать только картинки и аудио')}</button>
      <p class="mu">${tx('Fills missing media in matching cards. Keeps text, progress and existing files.','Добавит недостающие файлы в совпавшие карточки. Текст, прогресс и имеющиеся файлы сохранятся.')}</p>
      <label>${tx('Notes to process', 'Сколько записей обработать')}<select id="ankiLimit"><option value="50">50</option><option value="100">100</option><option value="500">500</option><option value="all" selected>${tx('All remaining', 'Все оставшиеся')}</option></select></label>
      <label>${tx('Split imported deck into blocks', 'Разбивать импорт на блоки')}<select id="ankiSplitSize"><option value="100">100 ${tx('words per block', 'слов в блоке')}</option><option value="500">500 ${tx('words per block', 'слов в блоке')}</option><option value="all">${tx('Do not split', 'Не разбивать')}</option></select></label>
      <details><summary>${tx('Match Anki fields', 'Соответствие полей Anki')}</summary><div id="ankiFields"></div></details>
      <h3>${tx('Preview', 'Предпросмотр')}</h3><div id="ankiPreview"></div><button type="button" class="btn" id="ankiCommit"></button><button type="button" class="btn g" id="ankiSynPlan">${tx('Update synonyms in existing cards', 'Перенести синонимы в существующие карточки')}</button><p class="mu">${tx('Synonym transfer checks all note types in the selected deck. Ambiguous meanings are skipped. Existing synonyms are kept.', 'Перенос проверяет все типы записей выбранной колоды. Неоднозначные значения пропускаются. Существующие синонимы сохраняются.')}</p><div id="ankiSynPreview" aria-live="polite"></div><button type="button" class="btn" id="ankiSynApply" hidden></button></section>

      <button class="btn" id="ankiDone" hidden>${tx('Open blocks', 'Открыть блоки')}</button>`;
    const ctx = { dialog, status: dialog.querySelector('#ankiStatus'), busy: false, controller: new AbortController() }; active = ctx;
    document.body.append(dialog); dialog.showModal();
    dialog.querySelector('#ankiClose').onclick = () => close(ctx);
    dialog.addEventListener('cancel', e => { e.preventDefault(); close(ctx); });
    dialog.addEventListener('keydown', e => e.stopPropagation());
    dialog.querySelector('#ankiFile').onchange = e => { dialog.querySelector('#ankiDone').hidden = true; inspect(ctx, e.target.files[0]); };
    dialog.querySelector('#ankiModel').onchange = () => fields(ctx);
    let splitSize = '100'; try { splitSize = (globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_anki_split_size') || '100'; } catch (_) {}
    dialog.querySelector('#ankiSplitSize').value = ['100','500','all'].includes(splitSize) ? splitSize : '100';
    for (const id of ['ankiDeck', 'ankiLimit','ankiMode']) dialog.querySelector('#' + id).onchange = () => updatePreview(ctx);
    dialog.querySelector('#ankiSplitSize').onchange = () => { try { (globalThis.WFProfiles?.storage ?? localStorage).setItem('wf_anki_split_size', dialog.querySelector('#ankiSplitSize').value); } catch (_) {} updatePreview(ctx); };
    dialog.querySelector('#ankiMedia').onclick=async()=>{
      if(ctx.busy||!ctx.pkg)return;
      if(globalThis.WFCloud?.isBusy?.()){ctx.status.textContent=tx('Wait for sync','Дождитесь синхронизации');return}
      ctx.busy=true;ctx.controller=new AbortController();
      const controls=dialog.querySelectorAll('#ankiOptions select,#ankiOptions button,#ankiFile');
      controls.forEach(el=>el.disabled=true);
      ctx.status.classList.remove('import-error');ctx.status.textContent=tx('Matching cards…','Сопоставление карточек…');
      ctx.status.scrollIntoView?.({block:'center'});
      try{
        const result=await WFAnki.importSelected(ctx.pkg,{...options(ctx),limit:'all',mediaOnly:W},{
          signal:ctx.controller.signal,progress:(n,total)=>{ctx.status.textContent=tx('Media ','Медиа ')+n+'/'+total+' · '+Math.floor(100*n/total)+'%'}});
        ctx.status.textContent=tx('Cards updated · files added','Обновлено карточек · добавлено файлов')+' — '+result.count+' · '+result.files;
        if(result.count){dialog.querySelector('#ankiOptions').hidden=true;setTimeout(()=>location.reload(),1800)}
      }catch(e){showError(ctx,e)}
      finally{ctx.busy=false;controls.forEach(el=>el.disabled=false);updatePreview(ctx)}
    };
    dialog.querySelector('#ankiCommit').onclick = () => commit(ctx);
    dialog.querySelector('#ankiSynPlan').onclick = () => previewSynonyms(ctx);
    dialog.querySelector('#ankiSynApply').onclick = () => commitSynonyms(ctx);
  }
  button.onclick = open;
})();
