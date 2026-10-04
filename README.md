# English Learning App — UI Prototype

Static HTML/CSS/JS prototype of the learning-flow UI for a personal
English-learning app (planned backend: Django + PostgreSQL, SM-2 spaced
repetition). No build step — open `index.html` in a browser.

## Files
- `index.html` — markup only
- `style.css` — all styling
- `data.js` — word list and EN/RU interface strings (load this before `app.js`)
- `app.js` — screen navigation, card/voice/swipe logic

## Screens
- **Home** — due-for-review count, mode tiles, weekly progress
- **Blocks** — pick which word block to study
- **Learn / Review** — the flashcard flow (see below). Learn also has a
  **⋯ menu** to edit the current card's word/translation/definition or
  add another example sentence to it
- **Practice** — two hands-free-leaning modes:
  - *Drive mode* — the app reads a word's definition aloud, listens for
    the spoken answer, and retries up to 3 times before moving on
  - *Short stories* — locked until 50 words are learned (progress bar
    shown); generation itself is a stub for now (next stage)

## Card flow
- Definition is shown with a listen button; the Russian translation and
  each example's translation are hidden behind a toggle arrow
- Type the English word (3 attempts) or dictate it via the mic. Press
  "Help" to turn on live letter-by-letter feedback (green/red per
  letter) until you check or give up
- Swipe (or arrow keys on desktop) left = don't know / repeat soon,
  right = know it; Enter checks the typed guess
- Once revealed: listen to the word/each example (browser TTS) or record
  your own voice and switch playback between "original" and "my
  recording"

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
