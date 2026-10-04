# English Learning App — UI Prototype

Static HTML/CSS/JS prototype of the learning-flow UI for a personal
English-learning app (planned backend: Django + PostgreSQL, SM-2 spaced
repetition). No build step — open `index.html` in a browser.

## Audio
Some example sentences have natural recorded audio (`audio/*.mp3`, made with
the offline neural voice Piper via `tools/gen_audio.py`); the rest fall back
to the browser's speech synthesis, which now prefers the best installed
English voice. `tools/build_single.py` inlines everything (audio as data URIs)
into one HTML file for previews that cannot load sibling files.

## Files
- `index.html` — markup only
- `style.css` — all styling
- `data.js` — word list and EN/RU interface strings (load this before `app.js`)
- `app.js` — screen navigation, card/voice/swipe logic

## Screens
- **Home** — due count, mode tiles and progress, all computed from your
  real swipes/ratings (stored in `localStorage`; "Reset progress" clears it)
- **Blocks** — search over all words (English, Russian, synonyms; tap a result
  for its info, or add the word if it is not found) and the word blocks with their real progress; the ▾ on a block lists its words (tap one for its info); tap to select one or
  several (at least one stays selected), Learn/Review/Drive mode use the
  words of the selected blocks
- **Learn / Review** — the flashcard flow (see below). Both have a **⋯ menu**
  to edit the current card's word/translation/definition, add another
  example sentence to it, or pick how the hidden word looks (blur, solid bar,
  blanks, first letter + blanks, dots)
- **Practice** — two hands-free-leaning modes:
  - *Drive mode* — the app reads a word's definition aloud, listens for
    the spoken answer, and retries up to 3 times before moving on
  - *Short stories* — three short stories built from the studied words;
    swipe or use ‹ › to flip. Studied words are underlined; tap one to see
    its definition in a panel at the bottom of the card (the translation is
    behind an arrow, like on the cards)

## Card flow
- **Learn** is the first look: the new word is shown at once (word, examples,
  audio). "Got it" (swipe left) moves it to Review as *learning*, "Show again"
  (swipe right) puts it back at the end of the queue. **Review** is the recall
  exercise below; only a word recalled there becomes *known*
- Definition is shown with a listen button; the Russian translation and
  each example's translation are hidden behind a toggle arrow
- Type the English word (3 attempts) or dictate it via the mic. For verbs both
  "attempt" and "to attempt" are accepted. A near-synonym
  (`syn` in `data.js`, e.g. "try" for "attempt") is answered with "Close: that is a
  synonym, we need a different word, it starts with …" and costs no attempt;
  Drive mode does the same Press
  "Help" to turn on live letter-by-letter feedback (green/red per
  letter) until you check or give up
- Swipe (or arrow keys on desktop) left = know it, right = don't know /
  repeat soon; Enter checks the typed guess. The U-turn arrow in the
  top bar (left of the RU toggle) goes back to the previous card
- Once revealed: listen to the word/each example (browser TTS) or record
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
Front-end prototype only — no backend, no persistence beyond the
current browser session (recordings and saved examples are lost on
reload). Meant to validate the interaction design before wiring it into
the Django app.

## Stack
Vanilla HTML/CSS/JS, Web Speech API (TTS + STT), MediaRecorder for
voice capture. No dependencies, no build step.
