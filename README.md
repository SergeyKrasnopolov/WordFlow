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
- **Learn / Review** — the flashcard flow (see below)
- **Free hand** — pick a word, write and record your own example sentence

## Card flow
- Definition is shown; the Russian translation and each example's
  translation are hidden behind a toggle arrow
- Type the English word (3 attempts) or dictate it via the mic; live
  feedback shows an incomplete guess, and "Help" briefly underlines the
  wrong suffix in red
- Swipe (or arrow keys on desktop) left = don't know / repeat soon,
  right = know it; Enter checks the typed guess
- Once revealed: listen to the word/each example (browser TTS) or record
  your own voice and switch playback between "original" and "my
  recording"

## Interface language
EN/RU toggle in the top bar (defaults to English), stored in
`localStorage`.

## Status
Front-end prototype only — no backend, no persistence beyond the
current browser session (recordings and saved examples are lost on
reload). Meant to validate the interaction design before wiring it into
the Django app.

## Stack
Vanilla HTML/CSS/JS, Web Speech API (TTS + STT), MediaRecorder for
voice capture. No dependencies, no build step.
