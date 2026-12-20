/* Single source of truth for public version and release notes. */
(function(root){
 const releases=[
  {version:'2.6.46',date:'2026-12-20',changes:[{en:'Return to the reading list with one tap. Hold a word in an example to study it when record buttons are visible. Add words with a simpler form.',ru:'К списку книг и сериалов можно вернуться одним нажатием. Когда виден микрофон, удерживайте слово в примере для изучения. Форма добавления слова стала проще.'}]},
  {version:'2.6.45',date:'2026-12-20',changes:[{en:'Private books and TV passages download automatically when you sign in. Existing local titles and deletions are respected.',ru:'Книги и отрывки сериалов из вашего профиля загружаются автоматически при входе. Локальные книги и отметки об удалении сохраняются.'}]},
  {version:'2.6.44',date:'2026-12-20',changes:[{en:'Listen to known words in Drive. Add books and shows, recover example sources, and practise speaking with 20 stories and 3–5 second pauses.',ru:'В Drive можно слушать знакомые слова. Добавляйте книги и сериалы, восстанавливайте источники примеров и тренируйте речь с 20 историями и паузами 3–5 секунд.'}]},
  {version:'2.6.43',date:'2026-12-20',changes:[{en:'See the version on Home and save examples before opening their translations. Translate missing examples and definitions on your device from Blocks.',ru:'Версия видна на главном экране. Примеры можно добавить в избранное до открытия перевода. В блоках доступен локальный перевод примеров и определений.'}]},
  {version:'2.6.42',date:'2026-12-20',changes:[{en:'Sync and Update are together at the top of your profile. Expand App updates for settings and release notes.',ru:'Синхронизация и обновление теперь рядом вверху профиля. Нажмите на название «Обновление», чтобы открыть настройки и список изменений.'}]},
  {version:'2.6.41',date:'2026-12-20',changes:[{en:'Paste photos in the card editor. The star now follows the example. Hide stars and source labels independently in Settings.',ru:'В редакторе карточки можно вставить фото из буфера. Звёздочка теперь в конце примера. Её и подпись источника можно скрыть по отдельности.'}]},
  {version:'2.6.40',date:'2026-12-20',changes:[{en:'Study up to three examples each from Harry Potter and The Office. Favorites take priority.',ru:'В карточке до трёх примеров из Harry Potter и до трёх из The Office. Приоритет у избранных.'}]},
  {version:'2.6.39',date:'2026-12-20',changes:[{en:'Reveal an example translation and tap the star to save it in Blocks → Favorite sentences.',ru:'Раскройте перевод примера и нажмите звёздочку. Сохранённые фразы появятся в разделе «Блоки → Избранные предложения».'}]},
  {version:'2.6.38',date:'2026-12-20',changes:[{en:'Find passages and learned vocabulary coverage in Practice → Books. Typing keeps current audio playing until you check.',ru:'В Практике появились Книги с покрытием каждого отрывка. При наборе ответа озвучка продолжается до проверки.'}]},
  {version:'2.6.37',date:'2026-12-20',changes:[{en:'Build vocabulary from books or subtitles in Blocks. Filter examples by source and assign them to meanings.',ru:'В подборках можно создавать колоды из книг и субтитров. Выбирайте источники примеров и привязывайте их к значениям.'}]},
  {version:'2.6.36',date:'2026-12-19',changes:[{en:'Review can play a random example after the word. Transfer personal recordings in Microphone settings or opt in to seven-day voice sync.',ru:'В Review можно слушать слово и случайный пример. В настройках микрофона доступен перенос записей файлом. В профиле можно включить передачу новых записей на 7 дней.'}]},
  {version:'2.6.35',date:'2026-12-18',changes:[{en:'Search Russian translations, edit examples and translations inline, and track export, update and sync progress.',ru:'Поиск по русским переводам, правка примеров и переводов в карточке, ход экспорта, обновления и синхронизации.'}]},
  {version:'2.6.34',date:'2026-12-18',changes:[{en:'Anki import counts duplicates and merges new meanings and examples by default. Keep the original picture and progress or skip duplicates.',ru:'Импорт Anki показывает число дублей. По умолчанию добавляет новые определения и примеры, сохраняя картинку и прогресс. Дубли можно пропустить.'}]},
  {version:'2.6.33',date:'2026-12-18',changes:[{en:'Switch between definitions and their translations. Add dictionary results without replacing existing meanings. Swipe directly on examples.',ru:'У каждого определения свой перевод. Добавляйте значения из словаря без замены прежних и листайте карточки свайпом по примерам.'}]},
  {version:'2.6.32',date:'2026-12-18',changes:[{en:'Edit the Russian word translation with the pencil on the card or in the card editor.',ru:'Редактируйте перевод слова карандашом на карточке или в настройках карточки.'}]},
  {version:'2.6.31',date:'2026-12-18',changes:[{en:'Study calendar, daily streak and charts on Home. Tap a day, bar or total to see the words.',ru:'Календарь занятий, серия дней и график на главном экране. Нажмите на день, столбец или итог, чтобы открыть список слов.'}]},
  {version:'2.6.30',date:'2026-12-18',changes:[{en:'Installed Kokoro prepares missing audio for the next ten cards on Home, in Learn, Review and card previews. Switch it off in Audio settings.',ru:'Установленный Kokoro готовит недостающую озвучку десяти ближайших карточек на главном экране, в учёбе, повторении и предпросмотре. Отключается в настройках аудио.'}]},
  {version:'2.6.29',date:'2026-12-17',changes:[{en:'Link cards across decks from the source badge or Anki import. Shared cards survive deck deletion. Import fills missing media.',ru:'Ссылки на одну карточку в разных колодах через значок на карточке или импорт Anki. При удалении колоды общие карточки остаются. Импорт добавляет недостающие медиа.'}]},
  {version:'2.6.28',date:'2026-12-17',changes:[{en:'Transfer a full profile with saved media, restore pictures and audio from Anki, check audio in parallel and use one narrator per story.',ru:'Перенос профиля со всеми сохранёнными медиа, восстановление картинок и аудио из Anki, параллельная проверка аудио и единый голос для каждой истории.'}]},
  {version:'2.6.27',date:'2026-12-16',changes:[{en:'Compact example actions under the expanded translation; edit and confirm saving or deleting directly in the card. Changed English text invalidates its old original and personal recordings.',ru:'Компактные действия под раскрытым переводом: редактирование, подтверждение сохранения и удаления прямо в карточке. При изменении английского текста прежняя оригинальная и личная озвучка удаляются.'}]},
  {version:'2.6.26',date:'2026-12-16',changes:[{en:'Optional example actions by swipe or buttons, direct editor access, and Drive screen wake lock and media-based response intervals.',ru:'Действия с примерами по свайпу или кнопками, переход к конкретному примеру в редакторе, удержание экрана и звуковые паузы Drive.'}]},
  {version:'2.6.25',date:'2026-12-15',changes:[{en:'Copy English text beside translation generation in study cards and the card editor.',ru:'Копирование английского текста рядом с генерацией перевода в карточках и редакторе.'}]},
  {version:'2.6.24',date:'2026-12-15',changes:[{en:'Show duplicate card choices and comparisons near Save; keep cards separately or copy meanings and examples without deleting originals. Invert keyboard suggestion toggle to match its Hide label.',ru:'Выбор при совпадении карточек рядом с сохранением, сравнение и копирование содержимого без удаления оригиналов. Переключатель скрытия подсказок клавиатуры.'}]},
  {version:'2.6.23',date:'2026-12-15',changes:[{en:'Respect personal recording preference and explicit left/right playback for irregular verb definitions; generate missing original audio even when a personal recording exists.',ru:'Исправлен выбор личной и оригинальной записи, в том числе у определений неправильных глаголов. Личная запись больше не препятствует генерации оригинальной озвучки.'}]},
  {version:'2.6.22',date:'2026-12-15',changes:[{en:'Drive delay step controls, randomized definitions and examples, spoken card separator, and Kokoro prompt generation and comparison.',ru:'Кнопки изменения паузы Drive, случайные определения и примеры, звуковое начало карточки и генерация и сравнение служебных фраз Kokoro.'}]},
  {version:'2.6.21',date:'2026-12-15',changes:[{en:'Fix story audio release validation and make story audio availability checks faster.',ru:'Исправлена проверка выпуска аудиопакетов историй, ускорена проверка наличия озвучки.'}]},
  {version:'2.6.20',date:'2026-12-15',changes:[{en:'Export story-only audio packs, export or delete an individual story’s generated audio, and optionally replace matching audio on import.',ru:'Отдельные аудиопакеты историй, экспорт и удаление озвучки одной истории, замена совпадающего аудио при импорте по выбору.'}]},
  {version:'2.6.19',date:'2026-12-15',changes:[{en:'Generate and listen to all saved Write stories directly with Kokoro, including offline audio cache and cancellation.',ru:'Озвучивание всех сохранённых историй Write через Kokoro: прослушивание, кеш и остановка генерации.'}]},
  {version:'2.6.18',date:'2026-12-15',changes:[{en:'Original illustrations for concrete vocabulary, improved practice difficulty tracking, and Legal links in the profile.',ru:'Собственные иллюстрации для предметных слов, точнее история сложности и ссылки на правовую информацию в профиле.'}]},
  {version:'2.6.17',date:'2026-12-15',changes:[{en:'Learn respects selected autoplay after recall. Drive saves its queue, offers timed answers, pause and personalized order. Stories resume by ID with read filters. Write offers difficulty and rotates suggested words.',ru:'Learn учитывает автоозвучку после ответа. Drive сохраняет очередь, добавлены таймер, пауза и персональный порядок. Stories запоминает историю, добавлены фильтры прочитанного. Write выбирает сложность и чередует слова.'}]},
  {version:'2.6.16',date:'2026-12-15',changes:[{en:'Choose 1–100 additional words when the daily goal is reached; default remains five.',ru:'Выбор от 1 до 100 дополнительных слов после дневной нормы; по умолчанию пять.'}]},
  {version:'2.6.15',date:'2026-12-15',changes:[{en:'Daily goal keyboard navigation; audio selection follows the playback cursor and clears after a one-shot play or record command.',ru:'Навигация стрелками после дневной нормы; выбор аудио от текущей позиции и снятие выделения после озвучки или записи.'}]},
  {version:'2.6.14',date:'2026-12-15',changes:[{en:'WordFlow is now WordSkill. Existing accounts, study progress, audio and backup compatibility are retained.',ru:'WordFlow теперь WordSkill. Аккаунты, учебный прогресс, аудио и совместимость резервных копий сохранены.'}]},
  {version:'2.6.13',date:'2026-12-15',changes:[{en:'Profile Data: Import on the left with a down arrow, Export on the right with an up arrow. Review switches Choose to Type and restores keyboard focus.',ru:'Профиль: импорт слева со стрелкой вниз, экспорт справа со стрелкой вверх. Review: Choose меняется на Type, при возврате фокус на клавиатуре.'}]},
  {version:'2.6.12',date:'2026-12-14',changes:[{en:'Smoother card swipes, lighter rotation and stable review intervals when replacing a rating at its original review time.',ru:'Плавнее свайпы и возврат карточек; стабильные интервалы при замене оценки на момент исходного повторения.'}]},
  {version:'2.6.11',date:'2026-12-14',changes:[{en:'Compact definition pages with independent original and personal audio per meaning; full playback and batch generation split meanings into separate clips.',ru:'Компактные страницы определений с отдельной оригинальной и личной озвучкой каждого значения; полная и пакетная озвучка разбиты на отдельные фрагменты.'}]},
  {version:'2.6.10',date:'2026-12-14',changes:[{en:'Review: previous cards hide the answer again; a new rating replaces the prior session rating without adding a review.',ru:'Review: при возврате ответ снова скрыт; новая оценка заменяет прежнюю в этой сессии, не добавляя повторение.'}]},
  {version:'2.6.9',date:'2026-12-14',changes:[{en:'Review: word and all examples, or all audio. Recommended language tools setup and Openverse image search. Swipe through separate definitions.',ru:'Review: слово и все примеры или полная озвучка. Установка рекомендуемых движков, поиск картинок Openverse и листание отдельных определений.'}]},
  {version:'2.6.8',date:'2026-12-14',changes:[{en:'Generate Kokoro audio for all stories or ready-to-read stories in Audio settings; cache full stories and individual sentences.',ru:'Генерация Kokoro для всех или доступных историй в настройках Audio; озвучка полного текста и отдельных предложений.'}]},
  {version:'2.6.7',date:'2026-12-14',changes:[{en:'Twenty verb stories, 80% reading unlock, story search and Next queue for unfamiliar words. Developer feedback in profile.',ru:'Двадцать историй с глаголами, открытие при 80%, поиск и очередь Next для новых слов. Обратная связь в профиле.'}]},
  {version:'2.6.6',date:'2026-12-14',changes:[
   {en:'Upstream project and model source links in Audio and Language engine settings.',ru:'Ссылки на первоисточники и используемые модели в настройках Audio и Language engine.'}
  ]},
  {version:'2.6.5',date:'2026-12-14',changes:[
   {en:'Review after-answer audio: word, word and definition, or word and first example; independent of Learning autoplay.',ru:'Review после ответа: слово, слово и определение или слово и первый пример; независимо от Learning.'},
   {en:'Optional completion of the current Review audio on card change; the old queue is always cancelled.',ru:'Опционально доигрывать текущий фрагмент Review при смене карточки; старая очередь отменяется.'}
  ]},
  {version:'2.6.4',date:'2026-12-14',changes:[
   {en:'Desktop: Up / Down navigates visible card elements; Space plays the selected audio, Ctrl+Space repeats and Shift+Space records.',ru:'Компьютер: ↑ / ↓ перемещают по элементам карточки; пробел озвучивает выбранный фрагмент, Ctrl+Space повторяет, Shift+Space записывает.'}
  ]},
  {version:'2.6.3',date:'2026-12-14',changes:[
   {en:'Separate My sentence switches for Learning (off by default) and Review (on by default).',ru:'Отдельные переключатели «Моё предложение» для Learning (по умолчанию выключено) и Review (включено).'},
   {en:'More reliable dictation, cancellation and recovery from stalled speech recognition.',ru:'Стабильнее диктовка, отмена и восстановление после зависания распознавания.'}
  ]},
  {version:'2.6.2',date:'2026-12-13',changes:[
   {en:'Estimated remaining time and percentages for model downloads, audio generation, audio packs, imports, translation and library sync.',ru:'Оставшееся время и проценты загрузки моделей, генерации, аудиопакетов, импорта, перевода и синхронизации.'},
   {en:'Compact Audio layout and progress tied to the selected cards.',ru:'Компактный Audio и прогресс, привязанный к выбранным карточкам.'}
  ]},
  {version:'2.6.1',date:'2026-12-13',changes:[
   {en:'Manual audio generation starts at the selected hardware-bounded task count; Auto starts with multiple workers.',ru:'Ручная генерация запускает выбранное число задач в пределах ресурсов; Auto начинает с нескольких задач.'},
   {en:'Highlighted audio selection lists whole decks without subblocks.',ru:'Выделенный выбор озвучки показывает целые колоды без подблоков.'}
  ]},
  {version:'2.6.0',date:'2026-12-13',changes:[
   {en:'Desktop Kokoro supports up to 16 tasks with adaptive hardware limits.',ru:'Kokoro на компьютере: до 16 задач с адаптивным ограничением по ресурсам.'},
   {en:'Separate computer and phone engine and interface settings; shared learning data.',ru:'Отдельные настройки компьютера и телефона, общие карточки и прогресс.'},
   {en:'Optional keyboard shortcut hints on desktop hover.',ru:'Подсказки горячих клавиш при наведении на компьютере.'}
  ]},
  {version:'2.5.0',date:'2026-12-13',changes:[
   {en:'Compact Audio and Language engine settings; progress in completed cards.',ru:'Компактные настройки озвучки и движков; прогресс в готовых карточках.'},
   {en:'Kokoro: automatic parallelism, priority for Review and the next 10 cards.',ru:'Kokoro: автоматический выбор нагрузки, приоритет Review и следующих 10 карточек.'},
   {en:'GEC-T5 Beta, grammar explanations and Undo fix.',ru:'GEC-T5 Beta, пояснения грамматики и отмена исправлений.'},
   {en:'Local text history, backup recovery and verified audio pack imports.',ru:'История текста, восстановление резервных копий и проверка аудиопакетов.'},
   {en:'Update retry and improved sync status.',ru:'Повторная попытка обновления и улучшенные статусы синхронизации.'}
  ]}
 ];
 function displayVersion(version){return /^\d+\.\d+\.0$/.test(version)?'v'+version.slice(0,-2):'v'+version}
 const current=releases[0],api={version:current.version,label:displayVersion(current.version),releases,displayVersion};
 if(typeof module!=='undefined')module.exports=api;
 root.WFReleaseInfo=api;
 const home=root.document?.getElementById?.('wfHomeVersion');
 if(home)home.textContent=api.label;
})(typeof globalThis!=='undefined'?globalThis:this);
