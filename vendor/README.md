ts-fsrs 5.4.2, FSRS-6.0

Unmodified dist/index.umd.js from https://registry.npmjs.org/ts-fsrs/-/ts-fsrs-5.4.2.tgz
Upstream: https://github.com/open-spaced-repetition/ts-fsrs
License: ts-fsrs.LICENSE (MIT). Bundled locally; no CDN required.


APKG import dependencies (vendored, no CDN):
- JSZip 3.10.1: `jszip.min.js`, MIT license in `jszip.LICENSE`.
- sql.js 1.13.0: `sql-asm.js` is the memory-growth asm.js build, MIT license in `sql.js.LICENSE`; embedded SQLite is public domain.
They load only when an APKG is selected. The asm.js build also works in the single-file HTML export without fetching a WASM sibling.
