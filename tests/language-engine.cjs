const assert=require('node:assert/strict');
const {clean,chunks,models}=require('../language-engine.js');
assert.deepEqual(clean(null),{speech:'browser',grammar:'rules'});
assert.deepEqual(clean({speech:'base',grammar:'grammar'}),{speech:'base',grammar:'grammar'});
assert.deepEqual(clean({speech:'unknown',grammar:'unknown'}),clean(null));
assert.equal(Object.keys(models).length,3);
for(const s of ['I like English.','  Hello.  How are you?  ','This is a sentence. '.repeat(60),'x'.repeat(650),'A long paragraph\n'+('test '.repeat(200))]){
 const parts=chunks(s);assert.equal(parts.join(''),s);assert(parts.every(p=>p.length<=300));
}
assert.throws(()=>chunks(''));assert.throws(()=>chunks('x'.repeat(12001)));
console.log('PASS: engine defaults, model choices, long-text segment boundaries and preservation');
