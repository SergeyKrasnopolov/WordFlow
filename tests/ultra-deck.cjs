const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const study=require('../study.js'),cefr=require('../cefr-data.js');
const root=path.join(__dirname,'../decks/ultra'),manifest=require('../decks/ultra/manifest.json');
const headwords=new Set(),ids=new Set(),exampleTexts=new Set();
let total=0,senses=0,examples=0;
for(const batch of manifest.batches){
 const cards=JSON.parse(fs.readFileSync(path.join(root,batch.file),'utf8'));assert.equal(cards.length,batch.cards);
 let bs=0,be=0;
 for(const c of cards){
  assert(c.id.startsWith('ultra:'));assert(!ids.has(c.id));ids.add(c.id);
  const h=c.headword.trim().toLowerCase();assert.equal(h,c.headword);assert(!headwords.has(h));headwords.add(h);
  assert(manifest.levels.includes(c.cefr));assert.equal(c.cefr,batch.cardLevel);
  const ref=cefr[h];if(ref)assert.equal(c.cefr,manifest.levels[ref[0]],h);
  assert(c.senses.length>0);
  assert(c.senses.some(s=>s.cefr===c.cefr),'each card must have a sense at its starting level');
  for(const s of c.senses){
   assert(!ids.has(s.id));ids.add(s.id);assert(s.id.startsWith(c.id+':'));
   assert(manifest.levels.includes(s.cefr));
   for(const f of ['translationRu','definitionEn','definitionRu','pos'])assert(s[f]?.trim(),c.headword+' '+f);
   const word={en:['v','aux'].includes(s.pos)?'to '+h:h,stem:h};
   assert(!study.containsWord(s.definitionEn,word),'definition gives away target: '+h);
   assert.equal(s.examples.length,2);
   for(const ex of s.examples){
    assert(ex.en.trim()&&ex.ru.trim(),h);
    assert(study.containsWord(ex.en,word),'target missing in example: '+ex.en);
    // Repeated identical sentences across different words are allowed only after editorial review.
    assert(!exampleTexts.has(ex.en.toLowerCase()),'duplicate example: '+ex.en);exampleTexts.add(ex.en.toLowerCase());
   }
   bs++;be+=2;
  }
 }
 assert.equal(bs,batch.senses);assert.equal(be,batch.examples);
 total+=cards.length;senses+=bs;examples+=be;
}
assert(total<=manifest.targetHeadwordsAndExpressions);
console.log('PASS: Ultra draft '+total+' unique cards, '+senses+' senses, '+examples+' original bilingual example slots; CEFR headword reference, no target leakage');
