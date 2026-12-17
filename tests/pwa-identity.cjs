const assert = require('node:assert/strict');
const fs = require('node:fs');
const manifest = JSON.parse(fs.readFileSync(require('node:path').join(__dirname, '..', 'manifest.webmanifest'), 'utf8'));
const root = 'https://sergeykrasnopolov.github.io/WordFlow/';
const url = root + 'manifest.webmanifest';
const start = new URL(manifest.start_url, url);
assert.equal(start.href, root);
assert.equal(new URL(manifest.scope, url).href, root);
// Manifest id resolves against the origin, even when hosted below a repository path.
assert.equal(new URL(manifest.id, start.origin).href, root);
assert(manifest.icons.every(icon => new URL(icon.src, url).href.startsWith(root)));
console.log('PASS: dedicated WordFlow installation, scope and icons');
