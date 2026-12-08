/* APKG import is an explicit preview -> commit flow, separate from the study sheet. */
(() => {
  let active = null;
  const labels = {
    word: ['Word', 'Слово'], definition: ['English definition', 'Определение на английском'], translation: ['Word translation', 'Перевод слова'], definitionTranslation: ['Definition translation', 'Перевод определения'],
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
    return { model: ctx.dialog.querySelector('#ankiModel').value, deck: ctx.dialog.querySelector('#ankiDeck').value,
      limit: ctx.dialog.querySelector('#ankiLimit').value, splitSize: ctx.dialog.querySelector('#ankiSplitSize').value,
      mapping: Object.fromEntries(WFAnki.roles.map(role => [role, Number(ctx.dialog.querySelector('[data-anki-field="' + role + '"]').value)])) };
  }
  function updatePreview(ctx) {
    if (!ctx.pkg) return;
    const opt = options(ctx), chosen = WFAnki.selection(ctx.pkg, opt, ctx.existing), samples = chosen.fresh.length ? chosen.fresh : chosen.candidates;
    const p = ctx.dialog.querySelector('#ankiPreview'); p.replaceChildren();
    for (const n of samples.slice(0, 3)) {
      const data = WFAnki.preview(n, opt.mapping), card = document.createElement('article'); card.className = 'import-preview-card';
      for (const [tag, value] of [['strong', data.word], ['small', data.transcription], ['p', data.definition], ['p', data.translation], ['p', data.definitionTranslation], ['p', data.synonyms.length ? tx('Synonyms: ', 'Синонимы: ') + data.synonyms.join(', ') : ''], ['em', data.example]]) {
        if (!value) continue; const el = document.createElement(tag); el.textContent = value; card.append(el);
      }
      p.append(card);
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
  async function commit(ctx) {
    if (ctx.busy || !ctx.pkg) return;
    ctx.busy = true; ctx.controller = new AbortController(); ctx.status.classList.remove('import-error');
    const opt = options(ctx), controls = ctx.dialog.querySelectorAll('#ankiOptions select, #ankiCommit, #ankiFile'); controls.forEach(el => el.disabled = true);
    ctx.status.textContent = tx('Saving cards and media…', 'Сохраняем карточки и медиа…');
    try {
      const result = await WFAnki.importSelected(ctx.pkg, opt, { signal: ctx.controller.signal, baseBlockCount: window.WF_IMPORT_BASE_BLOCKS,
        progress: (done, total) => { ctx.status.textContent = tx(`Saving ${done} / ${total}…`, `Сохраняем ${done} / ${total}…`); } });
      for (const b of result.blocks) { L.en.blockNames[b.index] = b.name; L.ru.blockNames[b.index] = b.name; }
      for (const w of result.cards) { if (!W.some(x => x.id === w.id)) W.push(w); SEL.add(w.block); }
      storeJSON('wf_blocks', [...SEL]);
      renderBlocks(); renderHome(); NAV.learn.restart(); NAV.review.restart();
      ctx.pkg = null; ctx.dialog.querySelector('#ankiOptions').hidden = true; ctx.dialog.querySelector('#ankiFile').value = '';
      ctx.status.textContent = tx(`Imported ${result.cards.length} words. Images and audio are saved on this device.`, `Импортировано ${result.cards.length} слов. Картинки и аудио сохранены на этом устройстве.`)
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
      <p class="mu">${tx('Bring your words, pictures and recorded audio. Your existing cards and progress stay as they are.', 'Перенесите слова, картинки и готовую озвучку. Существующие карточки и прогресс сохранятся.')}</p>
      <label class="import-file">${tx('Anki package (.apkg)', 'Файл Anki (.apkg)')}<input id="ankiFile" type="file" accept=".apkg"></label>
      <p id="ankiStatus" role="status" aria-live="polite"></p><p id="ankiPackage" class="mu"></p>
      <section id="ankiOptions" hidden><label>${tx('Note type', 'Тип записей')}<select id="ankiModel"></select></label>
      <label>${tx('Deck', 'Колода')}<select id="ankiDeck"></select></label>
      <label>${tx('Words to add', 'Сколько слов добавить')}<select id="ankiLimit"><option value="50">50</option><option value="100">100</option><option value="500">500</option><option value="all" selected>${tx('All remaining', 'Все оставшиеся')}</option></select></label>
      <label>${tx('Split imported deck into blocks', 'Разбивать импорт на блоки')}<select id="ankiSplitSize"><option value="100">100 ${tx('words per block', 'слов в блоке')}</option><option value="500">500 ${tx('words per block', 'слов в блоке')}</option><option value="all">${tx('Do not split', 'Не разбивать')}</option></select></label>
      <p id="ankiCount" class="mu"></p><details><summary>${tx('Match Anki fields', 'Соответствие полей Anki')}</summary><div id="ankiFields"></div></details>
      <h3>${tx('Preview', 'Предпросмотр')}</h3><div id="ankiPreview"></div><button type="button" class="btn" id="ankiCommit"></button></section>
      <p class="mu import-note">${tx('Cards are stored in this browser on this device; they do not sync to other devices. Study scheduling starts fresh in WordFlow. Re-importing the same notes skips duplicates.', 'Карточки хранятся в этом браузере на этом устройстве; на другие устройства они не синхронизируются. Расписание повторений начинается заново в WordFlow. При повторном импорте те же записи пропускаются.')}</p>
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
    for (const id of ['ankiDeck', 'ankiLimit']) dialog.querySelector('#' + id).onchange = () => updatePreview(ctx);
    dialog.querySelector('#ankiSplitSize').onchange = () => { try { (globalThis.WFProfiles?.storage ?? localStorage).setItem('wf_anki_split_size', dialog.querySelector('#ankiSplitSize').value); } catch (_) {} updatePreview(ctx); };
    dialog.querySelector('#ankiCommit').onclick = () => commit(ctx);
  }
  button.onclick = open;
})();
