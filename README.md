# WordSkill (formerly WordFlow)

The existing repository, website URL, Android application ID, storage keys, and backup formats remain unchanged for compatibility with existing installations.

# English Learning App — UI Prototype

## License

**Proprietary software — all rights reserved.** WordSkill is publicly
viewable, but is not open-source software. Official releases may be used for
personal noncommercial learning under the
[WordSkill Proprietary Personal Use License](LICENSE).
Independent copying, modifying, building, redistributing and commercial use
of protected project code are not authorized, subject to mandatory legal
exceptions and GitHub's public-repository permissions.

Third-party components retain their own licenses; see
[Third-party notices](THIRD_PARTY_NOTICES.md).
Commercial and other permissions require separate written authorization.

**Лицензия:** официальной версией WordSkill можно пользоваться в личных
некоммерческих целях. Самостоятельное копирование исходного кода,
его изменение, сборка, распространение и коммерческое использование
не разрешены, кроме предусмотренных законом исключений и прав,
предоставляемых правилами GitHub. Лицензии сторонних компонентов сохраняются.

Static HTML/CSS/JS prototype of the learning-flow UI for a personal
English-learning app. Scheduling uses FSRS-6 through vendored `ts-fsrs@5.4.2`. No runtime build step. Serve this folder over HTTPS (or localhost for
development) so browser storage and microphone APIs have a stable origin.

## Audio
All built-in words, definitions, examples, stories and practice prompts have locally
generated neural MP3 audio. Custom text uses the browser voice when no matching clip
exists. `tools/build_single.py` inlines scripts, illustrations and audio into a portable HTML preview.

## Files
- `index.html` — markup only
- `style.css` — all styling
- `data.js` — word list and EN/RU interface strings (load this before `app.js`)
- `study.js` — FSRS scheduling adapter and writing word matching
- `storage.js` — IndexedDB recording storage
- `app.js` — screen navigation, card/voice/swipe and writing logic

## Screens
- **Home** — due count, mode tiles and progress, all computed from your
  real swipes/ratings (stored in `localStorage`; "Reset progress" clears it)
- **Blocks** — search over all words (English, Russian, synonyms; tap a result
  for its info, or add the word if it is not found) and the word blocks with their real progress; the ▾ on a block lists its words (tap one for its info); tap to select one or
  several (at least one stays selected), Learn/Review/Drive mode use the
  words of the selected blocks
- **Learn / Review** — the flashcard flow (see below). The pencil beside the star
  opens the card editor directly (the ⋮ menu at the top right holds the settings, see
  “The ⋮ menu” below). The editor covers the illustration, word, transcription, definition, translation, block,
  synonyms, examples and their recordings. Hidden word offers: a style (blur, solid bar, blanks,
  dots) plus two switches — also hide the ending (-ed, -ing) and hide the first
  letter. By default only the root is hidden, the ending stays visible.
- **Practice** — three modes:
  - *Drive mode* — the app reads a word's definition aloud, listens for
    the spoken answer, and retries up to 3 times before moving on. Say **I don’t know**
    or **pass** while listening to display the word/translation, hear the answer,
    then continue immediately without using the remaining guesses. This does not mark the word as known.
  - *Short stories* — three short stories built from the studied words;
    swipe or use ‹ › to flip. Studied words are underlined; tap one to see
    its definition in a panel at the bottom of the card (the translation is
    behind an arrow, like on the cards)

  - *Write a story* — up to 6 familiar words from the selected blocks, alternating
    older and recent words. Three suggestions stay visible; completed words move
    to the used list, with a small number next to each word showing how many
    times it occurs in your text. Draft and saved stories persist locally. Word matching is
    not an AI grammar/meaning evaluation; irregular forms can be listed in a
    word’s `forms` array.

## Card flow
- **Learn** is the first look: the new word is shown at once (word, examples,
  audio). "I already know it" (swipe left) defers the next review for six months;
  "Start learning" (swipe right) sends it to Review as *learning*. These same two
  actions remain available when returning to a card marked as familiar. **Review**
  is the recall exercise below; successful learning graduates a card into ongoing review
- Definition is shown with a listen button; the Russian translation and
  each example's translation are hidden behind a toggle arrow
- Type the English word (3 attempts) or dictate it via the mic. For verbs both
  "attempt" and "to attempt" are accepted. A near-synonym
  (`syn` in `data.js`, e.g. "try" for "attempt") is answered with "Close: that is a
  synonym, we need a different word, it starts with …" and costs no attempt;
  Drive mode does the same Press
  "Help" to turn on live letter-by-letter feedback (green/red per
  letter) until you check or give up
- In **Learn**, swipe (or arrow keys on desktop) left = already know it, right =
  start learning; in **Review**, left = know it, right = repeat sooner. Enter checks the typed guess. The U-turn arrow in the
  top bar (left of the RU toggle) goes back to the previous card
- Once revealed: listen to the word/each example (bundled audio, with browser TTS fallback) or record
  your own voice and switch playback between "original" and "my
  recording"

## Your own words
**Add word** (Blocks screen: the button, or the *+ Add “…”* offered by the
search when nothing is found) creates a card: word,
transcription, translation, definition, synonyms, block (default *My words*) and a
first example. The word is found in the sentence in any form (attempt → attempted,
persuade → persuading) and gets hidden like in the built-in cards; for an irregular
form wrap it in `*stars*`. The Russian equivalent in the example translation is
bolded automatically when it can be found, otherwise select it and press **B**
(or type `*stars*`). Edited cards, added examples and added words are kept in
`localStorage` (`wf_user_words`).

## Interface language & theme
EN/RU and light/dark toggles live in the top bar of every screen
(Home, Learn, Review, Practice), stored in `localStorage`.

## Status
Local-first frontend only: no server, accounts or cross-device sync yet.
Progress, favorites, edited cards/examples, writing drafts/stories and preferences
use localStorage; audio blobs use IndexedDB, keyed by stable word ID and example
index. Audio success is reported after the database transaction completes.
Browser data clearing or changing the site origin can remove/separate these data.
Do not treat browser storage as a cloud backup. Microphone capture and audio
quality still require a real-device check.

## Stack
Vanilla HTML/CSS/JS, Web Speech API (TTS + STT), MediaRecorder for
voice capture, and the bundled ts-fsrs scheduler. No runtime install or build step.


## Review scheduling and migration
FSRS-6 is supplied by the unmodified UMD build of `ts-fsrs@5.4.2` in `vendor/`,
with its MIT license. It runs locally, with 90% requested retention, default FSRS
weights, short-term learning steps 1m/10m, relearning 10m, and fuzz disabled.
Parameters are not yet trained on each user's history. Actual rating logs are
saved atomically alongside each card for a future optimizer and sync.

Learn's Got it applies the initial Good answer; Show again applies Again.
Review buttons map to Easy/Good/Hard/Again. Reopening an earlier Review card hides the answer. A new rating replaces the previous session rating using the pre-review FSRS state, without adding a second answer. If the original rating predates the correction feature or the progress changed elsewhere, it is retained rather than overwritten. Words remain scheduled beyond six successes. The progress
indicator counts cards that have graduated into the Review state, not permanently mastered words.

Legacy aggregates are backed up in `wf_progress_before_fsrs`, then migrated once.
Stored last/due dates are retained; formerly completed stage-6 words get a date
30 days after their last answer. Without past answer logs, memory stability is
initialized conservatively from the old stage and difficulty to 5; no historical
ratings are fabricated. This bootstrap is an estimate, refined by new answers.

Opening a story translation is neutral. Explicit **I did not remember** records
Again, including before the due date. Reset still requires confirmation and leaves
favorites, cards, recordings and stories intact. Displayed dates use the device's
local calendar: Today/Tomorrow/date, with no hours or minutes. Due checks retain
precise timestamps so short-term learning remains functional.

## My words
The existing third block is now a favorite collection. The star in a card or word
information panel toggles membership by ID without copying a card or its progress.
A union of selected blocks contains each word once. Existing custom words from
the third block are initially starred; newly created words assigned there are
starred automatically. Removing a star never deletes the underlying word; search
still finds it. Current built-in block membership remains unchanged.

## Tests
`npm install` then `npm test` (Node.js 22+). Dev dependencies only; serving the app
requires no npm packages. Tests use jsdom and fake-indexeddb for migration,
scheduling, no duplicates, reset confirmation, persistence and storage failures.
No live microphone or production deployment is exercised by these tests.

### Desktop controls and starter illustrations

The starter set contains 10 words with bundled, original SVG illustrations (no image CDN).
Left/right arrows use the same animated card action as a swipe; Shift + Left returns to
an earlier card without changing its progress. Text fields retain normal cursor navigation.
The star and pencil occupy a separate row within the card, above the illustration.
The progress row at the top edge (with safe-area padding) ends with the previous-card arrow
and the ⋮ menu button. Language and theme live in the ⋮ tray, in Settings and in the Home header.
Swipe labels are anchored within the visible reading area. Reduced-motion preferences are respected.

### Bundled neural audio

All built-in words, definitions, examples, story narration and drive-mode prompts use
bundled MP3 recordings generated locally with Piper `en_US-ljspeech-high` (US English).
Playback uses natural speed, a single channel, and cancellation when navigating/stopping.
Edited/custom text that has no exact matching recording falls back to the browser's
English voice. Voice quality for that fallback depends on the browser/device.
Personal microphone recordings remain local and are never replaced by generated speech.

Regenerate with `pip install piper-tts==1.8.0 lameenc==1.8.4` and
`PIPER_MODEL=/path/to/en_US-ljspeech-high.onnx python tools/gen_audio.py`.
Place the matching `.onnx.json` beside the model. ONNX telemetry is disabled before import.
The model is a build dependency, not downloaded by the website. Audio source/model details:
https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/ljspeech/high
The model card identifies the LJ Speech dataset as public domain:
https://keithito.com/LJ-Speech-Dataset/
These are synthesized clips, not recordings made by a hired narrator. Naturalness still
needs listening feedback on actual phones and desktop browsers.


### Study controls and voice preferences
Learn presents the larger illustration, word, then definition. The card editor follows
this reading order. Its Menu action preserves unsaved card edits while opening
Hidden word, Audio or full Settings. Home and Practice retain their controls.
Audio settings are also available on the Drive card. The existing voice stays the
default; a bundled male voice, speed (0.5–2×) and silent lead-in (0–600 ms,
default 300 ms) are available. A lead-in can help output devices wake up but cannot
guarantee elimination of device-specific Bluetooth clipping. Personal recordings
retain their own source. Edited/custom text falls back to browser TTS, whose male
voice availability depends on the device.
Drive mode plays “Correct!”, the word, “For example.” and its first example before
continuing. “I don't know” and “pass” still reveal the answer and move on.
The additional male clips use Piper en_US-john-medium (LibriVox dataset, public
domain per its model card):
https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/john/medium/MODEL_CARD
Generate with PIPER_VOICE=en_US-john-medium and its matching PIPER_MODEL.
Both sets are synthetic speech, generated locally; existing female clips are preserved.

### Study ergonomics
Word recording sits immediately after the word. Definition and example recording
buttons remain beside the text, centered vertically, including multi-line sentences.
The definition's translation arrow sits to its left. Desktop
Review focuses the answer field and redirects typed characters from audio buttons;
Shift+Left returns to the previous card even from the answer field.
Audio speed presets: 0.5, 0.75, 1.0, 1.25, 1.5, 2.0. My voice prefers a saved
recording for the word/example, including Drive's correct-answer sequence, falling
back to the selected original/male voice when absent. Playback source follows Audio settings or the left/right text tap zones. Blocks word details offer Study next for new/learning words; it
opens that card first without resetting its FSRS state or changing block selection.


### Keyboard study and interval updates
- Learn automatically plays the word. Audio settings can also read its definition.
- Review automatically plays only the definition before reveal; afterward the full
  word → definition → examples cycle is available. Space advances, Ctrl+Space
  repeats and Shift+Space toggles recording for the current fragment. Tooltips
  show these shortcuts. Plain Space remains text when editing; Escape leaves the
  answer field for playback controls. Shift+Left returns to the previous card.
- Review ratings are ordered Easy/Good/Hard/Forgot; Shift+1/2/3/4 uses the same order after reveal.
- Changing cards stops audio and cancels unfinished microphone capture.
- Learn's optional memory input masks the word, transcription and target words in
  examples. Enter checks, Show word reveals. This drill never changes FSRS; only
  the card's explicit rating records one event.
- Both answer fields have a blue check arrow inside them. Help and Show word are
  compact buttons on the same row, with Show word on the right. In Learn, Show word
  appears when the word is hidden for the memory drill and disappears when revealed.
  Review's button shows Choose during typing and Type while the six options are shown.
  Tapping Type returns to the answer field and focuses it, including on touch devices.
- Explicit Study next reviews may grade early. Ordinary queue/history navigation
  still prevents duplicate grades. Relative labels show minutes/hours within the
  current calendar day, tomorrow/day after tomorrow, days, then fractional months
  (30.4375-day approximation) and years. Actual FSRS due timestamps are unchanged
  by display rounding.
- Empty Practice writing tasks populate on entry using familiar words from selected
  blocks. Existing drafts are preserved, with an eligible-word count shown.

### Text playback and hold-to-record

Words, definitions and revealed examples are playable by tapping their text. Definitions
and examples use the left half for the selected original voice and the right half for a
personal recording, falling back to the original if missing. With My voice enabled,
both halves prefer the personal recording. Original playback highlights blue and personal
playback purple; tapping the same text again stops the current playback. Completion,
errors, changing screens and starting a recording clear the playback highlight.

Recording buttons sit on the right and are 28 px. Hold a button or its text for 450 ms to
start recording; tap again to stop and save. Moving the pointer cancels a pending hold,
so scrolling does not start recording. Audio settings can hide all card recording buttons;
text holds and Shift+Space still work. Text gets a red inset border during recording,
including with buttons hidden. Navigating away cancels unfinished microphone capture.

### Microphone access

The first explicit recording requests the microphone. Further word, definition and
example recordings reuse that stream within the visible page, including across cards.
Between recordings its audio tracks are disabled (silence); no recorder is running.
Concurrent starts share one pending request. A cancelled request cannot start recording
after its permission dialog eventually resolves.

Backgrounding or leaving the page, revoking permission, or the device ending its track
cancels unfinished capture and releases the stream. Returning does not activate the
microphone automatically; the next recording acquires it on demand. Completed recordings
still save when another recording starts before their final data event arrives.

Permission persistence belongs to the browser, not localStorage. For Android Chrome,
open the production HTTPS URL in Chrome and choose **Allow while visiting the site**
(the choice applies to future visits too), rather than **Allow this time**. You can also
use the icon beside the address → Permissions → Microphone. A different hostname,
browser or private browsing session has its own permission context. Voice dictation
uses the browser's separate SpeechRecognition service and its permission behavior.
See [Chrome site permissions](https://support.google.com/chrome/answer/114662?co=GENIE.Platform%3DAndroid)
and [getUserMedia privacy requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia#user_privacy).

### Settings and the line under sentences
- The previous-card arrow sits at the right end of the progress row in Learn and Review.
  The pencil immediately to the right of the favorite star opens the card editor, with the
  picture → word → definition → examples order.
  Add example sits below the examples. Each existing example has a trash button with
  inline Cancel/Delete confirmation. Changes apply only on Save; Cancel leaves the
  original card intact. The illustration can be uploaded, removed or restored to its
  built-in version. Uploaded images are resized to at most 960 px and saved locally.
  Audio and Hidden word opened from the card menu return to that menu. Full Settings
  has its own Audio, Hidden word and Keyboard shortcuts sections with back navigation.
  Returning to Edit card restores the draft. Interface hints have been removed.
- Audio shows all six speed presets in one row and all four pause presets in another.
  Preferences still apply immediately and remain local. The existing sentence line modes
  are available under Audio.
- Hidden word displays the current card's definition and a live example above its mask
  choices. Mask, ending and first-letter changes update that preview immediately.
- Keyboard shortcuts are grouped by answer, playback and navigation, with keycaps and
  the same Easy/Good/Hard/Forgot order as the card. Continue learning is larger and placed
  at the bottom of Home.
- A two-tone **line under the definition and every example** shows what the text can play:
  left = the original voice, right = your own recording (dashed until you have one; hold the text
  to record). While a clip plays the matching half fills up like a progress bar
  (`WFSpeech.progress()`; speech synthesis shows a moving stripe instead). *Settings → Audio →
  Line under sentences* has three levels: **With labels** (the line and the captions *Original* /
  *hold to record* · *My recording*), **Line only**, **Off**. Stored as `wf_line`.



Example recordings keep their identity when an earlier example is deleted. Legacy
index-based keys are retained for unchanged examples; added or rewritten sentences
receive distinct keys. Removed/rewritten examples release their recordings after a
successful card save. Progress and the active study session are preserved.

After a correct typed/selected answer, Learn and Review show a green checked result
and a Try again action. Help and the check arrow are hidden. Try again clears the
answer, conceals the word and returns keyboard focus on the same card without grading
or advancing it. The completed result is included in the saved local study session.

The card editor includes Record/Stop, Upload audio and Listen controls for the word,
definition and each example. Uploads accept audio files up to 20 MB. New audio stays in
the editor draft, survives menu/settings navigation and is committed to IndexedDB on
Save; Cancel releases it without replacing saved recordings. Edited/new example audio
uses the final stable example key. A failed audio transaction leaves the draft open
and restores the previous saved card. Microphone recording uses the shared visible-visit
permission/stream controller, including cancellation on backgrounding or closing.

The approved compact study card places its illustration edge to edge, with the favorite
and pencil actions on a contrasting translucent surface over the image. Cards without
an illustration retain a separate action row. The pencil opens the card editor; the
editor's “‹ Menu” pill still leads to the older card menu (Edit card, Hidden word, Audio,
Settings), which closes on a second press, an outside click, Escape, navigation or a redraw.
Example containers fit the visible English text without reserving room for a hidden
translation. Reduced caption spacing makes them shorter; opening the translation arrow
expands its container naturally.


## Импорт своих колод Anki (.apkg)

Откройте **Блоки → Импорт из Anki (.apkg)** и выберите файл на устройстве.
Проверьте предпросмотр, выберите колоду и количество слов (50, 100, 500 или
«Все оставшиеся»), затем нажмите **Импортировать**. Отдельная настройка задаёт
размер подблоков: 100 слов, 500 слов или без разделения. Если поля определились
неверно, раскройте «Соответствие полей Anki» и укажите слово, определение,
перевод слова, перевод определения, примеры, картинку и аудио вручную.
Для пакетов с несколькими типами записей импортируйте каждый тип отдельно.

Слова появляются в блоках `Anki · название колоды · 1–100` (границы зависят от
настройки разделения). Переносятся встроенные
картинки и озвучка слова, определения и примеров. Для импортированных карточек
используется оригинальная озвучка из колоды; если её нет, работает обычный TTS.
Одна запись Anki становится одним словом WordSkill, даже если в Anki у неё две
карточки для разных направлений изучения. Повторный импорт пропускает уже
добавленные записи: можно постепенно добавлять остальные слова из того же файла.
Существующие карточки, правки и прогресс не перезаписываются. История повторений
Anki не переносится — обучение новых слов начинается в WordSkill.

У импортированных блоков и отдельных слов есть удаление из списка «Блоки»;
при удалении последнего слова пустой импортированный блок также удаляется.

Данные сохраняются в IndexedDB **только в этом браузере на этом устройстве**,
без отправки колоды на сервер и без синхронизации. Очистка данных сайта удалит
импортированные слова и медиа. Храните исходные `.apkg` для повторного импорта.
При нехватке места попробуйте меньшую порцию; отменённый или неудачный импорт
не добавляет частичный набор карточек.

Поддержаны пакеты с `collection.anki2` и `collection.anki21`, включая вложенные
колоды. Для нового формата `collection.anki21b` экспортируйте пакет из Anki
с опцией **Support older Anki versions**. Ограничения: файл до 400 МБ,
50 000 записей, отдельный медиафайл до 20 МБ и до 350 МБ медиа за один импорт.
Шаблоны карточек и скрипты Anki не выполняются, внешние картинки не скачиваются.
Импорт работает и в обычной версии, и в HTML, созданном `tools/build_single.py`.

Проверены `2000_Core_English_Words.apkg` (230 слов / 460 карточек Anki) и
`4000_Essential_English_Words_all_books_en-en_M4R4M.apkg` (3599 слов).
Сами колоды в репозиторий не включены.

Регрессионные проверки импортера включены в `npm test`. Чтобы дополнительно
проверить эти реальные пакеты, положите их в отдельную папку и запустите:

```sh
APKG_FIXTURES_DIR=/path/to/decks node tests/anki.cjs
```

## Обновление Android APK

Сборка запускается автоматически при push в `main` после успешных тестов, либо вручную: **Android APK → Run workflow**.
Скачайте артефакт `WordFlow-update-apk` и установите `WordFlow-update.apk`
поверх установленного приложения — удалять WordSkill перед обновлением не нужно.
В сборке сохраняются `applicationId` (`com.sergeykras.wordflow`), HTTPS-origin
Capacitor и один и тот же debug-keystore из GitHub Actions cache; `versionCode`
увеличивается с номером запуска workflow. Это позволяет Android распознать APK
как обновление и оставить локальные данные приложения на месте при сохранении ключа подписи. Кэш GitHub может быть очищен; для долгосрочного стабильного ключа рекомендуется защищённое хранилище signing key.

Важно: APK обновляется поверх установленного только при совпадении подписи.
Если на телефоне осталась версия, подписанная другим временным ключом из старой
сборки, Android отклонит обновление. Не удаляйте приложение ради проверки —
сначала сохраните резервную копию WordSkill.


## Карточки из списка блоков

- **+ Next / ✓ Next** справа от слова добавляет его в приоритет изучения или
  отменяет выбор. Статус виден в списке и на полной карточке; выбор сам по себе
  не меняет историю повторений.
- Нажатие на слово (в блоке или результатах поиска) открывает полную карточку.
  **Got it** отправляет новое слово в Review по обычному расписанию.
- Карандаш на иллюстрации блока позволяет загрузить свою картинку или вернуть
  стандартную. Прозрачность сохраняется; изображения уменьшаются до 256 px
  и сохраняются на этом устройстве.
- Слово в определении скрывается тем же способом, что и в примерах, пока
  ответ скрыт. Это работает и для ранее импортированных карточек Anki,
  без изменения исходного текста и без повторного импорта.
- Автоматическое воспроизведение использует свою запись при включённом
  предпочтении, а также если оригинального аудио нет. Если своей записи нет,
  используется оригинал (либо синтез речи, когда аудиофайла нет).
  Левая половина предложения всегда выбирает оригинал, правая — свою запись
  с переходом к оригиналу при её отсутствии. Переключение половины меняет
  источник сразу; повторное нажатие на тот же источник останавливает звук.

### The ⋮ menu, autoplay levels, Play all and Review dictation
- **The ⋮ menu** (top right of the Learn and Review progress row). Pressing it slides a quick
  tray with **Theme** and the language switch (RU / EN) over the previous-card arrow and
  opens a dropdown below with four blocks that expand one at a time: **Audio** (autoplay level,
  skip definition containing the word, pause between parts, voice, speed, pause before playback,
  prefer my recording, record buttons, line under sentences), **Hidden word** (live preview, style,
  also hide the ending, hide the first letter), **Appearance** (theme, language) and
  **Shortcuts**. Changes apply at once: the cards are redrawn without closing the menu and no
  autoplay starts while it is open. A second press on ⋮, Escape, an outside click, navigation and
  the pencil close it. The Settings screen (Home ⚙) and the Audio / Hidden word / Shortcuts
  sheets keep working as before. The pencil opens the card editor only.
- **Autoplay levels** (*Audio → Autoplay*): Off · Word · Word → definition · Word → definition →
  1st example · Everything. The parts are read one after another with the pause set in *Pause
  between parts* (300 / 600 / 1000 / 1500 ms, default 600 ms). In Learn the level starts with the
  card; in Review the word is hidden, so before the answer only the definition is read (unless
  “skip definition that contains the word” is on) and after the answer (typed, chosen or *Show
  word*) the chosen level starts with the word. Older saved settings are mapped automatically:
  `autoplay:false` → Off, `autoplay` + `learnDefinition` → Word → definition, `autoplay` → Word.
- **Play all** (`▶ Play all` under the card status) reads the word, the definition and then every
  example with the same pause. Press again to stop; tapping any text, changing the card or opening
  a menu also stops it. It is available in Learn and in Review after the answer is revealed; before
  the reveal it is hidden, because the examples would be read with the hidden word.
- **Review: don't read a definition that contains the word** (*Audio*, off by default) skips the
  Review autoplay of the definition when it contains the studied word (same whole-word matching as
  the definition mask). Tapping the definition still plays it.
- **Enter rates Good** in Review once the word is shown (like Shift+2); before that Enter still
  checks the typed answer. It is ignored while a button or the ⋮ menu has the focus (so Enter keeps
  activating that control) and for held-down keys.
- **Voice answer in Review.** The microphone next to Help dictates the answer and checks it at
  once. If *Choose* is active it switches back to typing first. Playback is stopped before listening
  so the speaker is not picked up; of the recognised variants the one that matches the word (or a
  listed synonym) is used. A second press while listening stops it. Learn keeps the old behaviour
  (the text is only put into the field).
- Stored in `wf_audio_settings` as `autoplayLevel` (plus the derived `autoplay` / `learnDefinition`),
  `skipDefinitionWithWord` and `playAllPauseMs`; the mask settings keep their `wf_mask` / `wf_hide` keys.

## WordSkill Web (PWA)

Website: https://sergeykrasnopolov.github.io/WordFlow/

One-time setup: in repository Settings → Pages → Build and deployment, choose **GitHub Actions**. The WordFlow Web workflow publishes main automatically, independent of the Android APK workflow. The site uses HTTPS, an install manifest, and a versioned offline cache. Open the page once online to cache the bundled media and app; imported Anki files and personal recordings remain in the browser's local IndexedDB. New releases show an Update now control rather than interrupting a study session. On iOS use Safari → Share → Add to Home Screen. On desktop use the browser's install option.

APK and web storage are separate. Export a full WordSkill backup on the old device and import it in the new browser before studying. There is no automatic cloud sync; restoring a backup replaces the destination's local data. Browser data can be cleared or evicted, so keep periodic backups. Speech synthesis and microphone support depend on the browser and installed voices; external font loading may fall back to the system font offline.

## Fast offline grammar suggestions in My example

Check now uses a small built-in JavaScript rule engine instead of the downloadable T5 model. It runs locally, needs no network, API key, model download or worker. It detects a limited set of frequent errors: pronoun/verb agreement, forms after modals, some perfect tense forms, verb patterns, articles, common prepositions and quantifiers, capitalization and spacing. It does not understand meaning, cover all grammar, or reliably check arbitrary spelling. Review suggestions before accepting. No changes does not mean the sentence is correct. Check/Correct, highlighted differences, optional translation, personal audio and Add to card are unchanged. Existing study data is not migrated or cleared. Kokoro speech generation is separate and unchanged.

## Local profiles

Use the profile selector on Home to create, rename or switch between up to 20 local profiles. Existing installations keep their current data in Main profile without copying or migration. New profiles start with the built-in words and separate progress, imported decks, personal audio, drafts and settings. Model downloads are shared by the browser cache; profiles are not authenticated accounts or security boundaries. Backups export and restore only the active profile in the existing portable backup format. To transfer data to another device, create/select the destination profile and restore its backup. Profile switching reloads the app. No cloud synchronization or profile deletion is provided yet.

## Back navigation

Native Android and browser/PWA use the same internal back policy. Close import dialogs, nested settings and card menus first, then practice subpages, block searches, expanded sections and previous screens. Only the Home screen with no overlay allows Android to exit. Browser history guards are active only inside the app; the browser controls leaving/closing the root. Home also includes a clearly labeled profile selector and web update check. Do not clear site data to update: that removes local study progress.

## Durable dialogue audio

An example retains its stable recording key when its text, punctuation, formatting or translation changes. Existing sound is retained until explicit deletion or replacement; check whether it still matches edited text. Kokoro original audio is stored under a separate IndexedDB key from personal recordings and preferred on the original side. The A/B generator writes one WAV containing both turns and a short pause. Save the card to commit staged audio; closing the editor with unsaved generated audio asks for confirmation. Backups include the generated clips. Already deleted audio may require a previous backup.

## Complete dialogues and clearer image search

New Anki imports keep every example sound in order, not just the first sound tag. Older imported A/B examples with a single audio reference are read turn by turn with system TTS unless replaced by a saved original or personal recording; their old imported file is retained. Browser voices depend on the device. Image search opens with the current word, requests up to 50 Commons results per page, supports continuation, includes CC BY and CC BY-SA with attribution, and prefers high-resolution images. New replacements are encoded at up to 1440 px, WebP quality .92. Existing low-resolution imported images keep their native size rather than being enlarged; their source resolution cannot be recovered from the thumbnail alone.

## My example: fresh exercises and voice input

Each card visit starts with an empty example draft. The microphone records audio and attempts English speech recognition concurrently; tap again to stop or re-record. Browser speech recognition may use an online service or be unavailable (especially in some Android WebViews); in that case audio recording still works and text can be entered manually. The check icon shows unchecked, suggested corrections (Fix), or checked with no common errors found. Editing text resets the check. The check is limited and does not guarantee correctness. Add to card saves the example and copies its current recording into a durable unique example slot, then clears the draft. Existing examples remain. Unsubmitted drafts are discarded on leaving or revisiting the card; older saved drafts are not restored into the field. No separate Save draft button.

## Cloud progress sync (phase 1)

Before using Cloud sync, run `supabase/001_progress.sql` in the project's SQL Editor. Enable email/password Auth and set the Site URL to https://sergeykrasnopolov.github.io/WordFlow/ (allow that redirect). Create a WordSkill account from the Home Cloud sync panel, confirm email, sign in, and choose Use this device on the device containing your existing progress. On the second device sign in with the same account and choose Use cloud version. Each local profile binds to only one account. Signing out leaves local data; profiles are not security boundaries on a shared device. Only learning progress, FSRS history, session queues, favorites, selected blocks and daily goal are synced in this phase. Import identical decks in the same order on both devices for imported words; user-created cards, images and audio do not sync yet. A remote version is applied on Home and reloads the app. Offline work remains local. Conflicting changes require an explicit choice; previous snapshots are retained in local storage (wordflow.cloud.v1.<profile>.previousLocal / previousCloud). No automatic merge yet. Do not clear browser data. Authentication and real cross-device sync need live testing after schema setup.

## Correct answer pronunciation and desktop My example

A successful submitted word answer plays the word in Learn and Review, even when ordinary card autoplay is off. Review uses the existing reveal sequence if autoplay is enabled (no duplicate pronunciation). No audio is triggered simply by typing a partial answer or restoring a saved result. On a revealed card, Alt+M opens the personal example editor. Enter checks/applies corrections, Shift+Enter inserts a newline, Ctrl+Enter adds the example, Shift+Space starts/stops dictation, Ctrl+Space reads the written sentence, and Escape collapses the editor. Read sentence and My recording are separate actions. Desktop keeps the cleared example field focused after adding an example; mobile keeps its compact controls. Existing check statuses and persistent card audio are unchanged.

## Compact Sync panel

Home has one collapsible Sync panel for profile selection, cloud account and app updates. The collapsed row shows progress sync status (not media sync) and a manual Sync button. New local learning changes show pending until the server confirms the exact snapshot. Auto-update for the web app is enabled by default and can be disabled per browser/device. A downloaded update activates at Home with no modal and no active cloud sync, then reloads the app. It does not intentionally interrupt Learn/Review. Manual update is also available. Android APK installation remains separate. Current profile storage keys, cloud schema and backup formats are unchanged.

### First cloud upload

When the account has no remote progress, Sync displays First upload and offers Upload, not a cloud download. A single explicit upload click saves local progress without replacing it. Existing divergent cloud copies use inline two-step confirmation instead of browser confirm dialogs; the remote revision/hash is checked again before applying the choice. Automatic background checks pause while a choice is required. No cloud data or storage schema changes are needed.

## Local Kokoro speech engine

Audio settings → Speech engine → Kokoro → Download model. The opt-in model preparation warms Michael and Heart. Select one voice for normal text; A/B dialogues always use Heart and Michael. The engine is Q8 WASM in a dedicated worker and releases it after 60 seconds of inactivity. Generated originals are cached locally by exact text and voice, in a shared IndexedDB cache bounded to approximately 256 MiB, independent of user recordings and profile backups. WebCodecs Opus 48 kbps is attempted where WebM playback is supported; otherwise WAV is retained. The model/runtime use browser caching and a separate PWA runtime cache, with best-effort persistent storage. Caches may be evicted and offline generation depends on browser/runtime availability; original/system speech is the fallback. Existing personal recordings retain priority when requested. No changes to Supabase or cloud synchronization. Native APK runtime caching and real-device offline synthesis need testing. Third-party components: Kokoro (Apache-2.0) https://github.com/hexgrad/kokoro, model https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX, Transformers.js https://github.com/huggingface/transformers.js, phonemizer/eSpeak NG https://github.com/xenova/phonemizer.js and https://github.com/espeak-ng/espeak-ng, WebM muxer https://github.com/Vanilagy/webm-muxer. No batch generation or look-ahead prefetch in this release.

### Event-driven progress sync

No recurring cloud polling. Startup, returning from background, reconnect and manual Sync check remote progress. Substantive changes (ratings, queue position, favorites, blocks, goals) are batched for 900 ms and synced without blocking study. Identical writes and temporary session UI changes do not trigger sync. Failed dirty uploads retry with exponential delay from 30 seconds to 5 minutes, subject to connectivity. The existing revision conflict policy and database schema remain unchanged; a semantic comparison ignores only session UI. Open the other device or press Sync to fetch remote changes while the app stays open. No media sync.

### Explicit local audio installation

Audio settings always show Offline audio generation, separate from the engine switch. Download reports runtime/model/initialization/voice test stages, real model-file percentage when available, elapsed time, and cancel/retry. The installed marker requires successful test synthesis of Michael and Heart plus actual cached Q8 model and both voice files; the cache inventory is checked on opening the app/settings. It is not a guarantee of completely offline runtime availability (browser cache eviction and CDN runtime dependencies still need device testing). Kokoro playback falls back after 10 seconds if generation is slow, while completed jobs may still populate the local cache. Global Kokoro Voice uses Male/Female labels; editor generation uses that voice, and A/B uses both automatically. Newly manually generated clips remain in the separate local cache, rather than copying into profile recording backups. Earlier explicitly saved clips and personal recordings are retained. Automatic app updates wait for active local generation/installation to finish. No Supabase changes.

### Audio priority

Kokoro automatically generates only for text without a saved recording or bundled clip. Existing Anki media, personal recordings, earlier generated clips and bundled audio are retained; personal preference and explicit original selection remain respected. Manual Generate audio in the card editor is still available. Autoplay options are compact and expanded quick-settings sections have a bottom Collapse button.

### Audio packs and batch generation

Audio settings: select Male, Female or Male/Female (alternates female then male for newly generated non-dialogue text; existing cached clips are reused, dialogues use both). Pause labels are seconds; stored milliseconds are unchanged. Generate missing audio scans all or selected blocks and skips bundled/imported/personal/previously generated clips. Text and voice cache keys deduplicate results; batch and imported results are pinned, so the 256 MiB automatic eviction limit does not remove them. Stop generation after the current clip; reopening and running again reuses saved clips. Export audio pack saves an audio-only .wfaudio binary file (up to 1 GiB); manually transfer to another device, import additively without overwriting existing clips, and select Kokoro. Cached audio plays without the model; new synthesis requires the model. Packs exclude progress, cards, account, personal recordings and imported Anki audio. Large batches need sufficient device storage, time and a foreground tab. No cloud API changes.

### Clear fallback voice settings

Autoplay is a dropdown in both settings views. One Male/Female/Mixed voice setting applies only to missing audio, for either Kokoro or system speech. Existing original/imported recordings are independent of this preference; original bundled clips take priority over alternate bundled clips. System voice gender is best effort, depending on available voices. Existing Kokoro voice selection is preserved. No block or progress changes.

### Remove original audio

Card editor Remove original/Restore original toggles whether each word, definition or example uses its original imported or bundled audio. Changes apply on Save, persist in the card overlay, and leave the underlying media file and personal recording intact. This is a reversible detachment, not physical file deletion, because the media can be shared. Missing-audio generation respects the exclusion. Autoplay uses a native dropdown in both settings menus.

### Explicit Kokoro playback and generation state

Kokoro playback no longer falls back to system TTS after 10 seconds or on a model error. It displays generation status, awaits the worker, and plays the generated clip; stop cancels playback. The worker's timeout remains. Editor generation and batch generation offer initial installation when required, use the same normalized spoken text as playback, and show cached status. Batch coverage is based on actual local cached keys. Existing audio is preserved. No cloud changes.

### Vocabulary navigation

Vocabulary shows My words, imported/custom collections, and an expandable starter-vocabulary archive. Tap a category to enter its dedicated list, sort/search within it, open a detailed word view, play audio, edit, or start learning. Separate Study toggles retain existing Learn/Review inclusion. Custom category metadata uses the existing local imports database. The archive is a presentation change only; previously selected starter categories remain selected. Category reset affects shared words and requires confirmation. Import deck still creates its own categories. No cloud migration or deletion of starter words. Multi-select/copy between collections is not implemented.

Unreadable original media can fall back to Kokoro when selected (without removing the original). Cache-only editor previews are tied to the exact generated text. New category navigation and custom empty category creation/removal have regression checks.
