const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');const {indexedDB}=require('fake-indexeddb');
const root=path.join(__dirname,'..');const study=require('../study.js');

// Counting occurrences of a word in any of its forms (whole words only).
const attempt={en:'to attempt',stem:'attempt'};
assert.equal(study.countWord('He attempted to attempt it. Attempting is hard; attempts fail.',attempt),4);
assert.equal(study.countWord('She is unreliable.',{en:'reliable',stem:'reliable'}),0);
assert.equal(study.countWord('persuaded, persuading, persuade',{en:'to persuade',stem:'persuade'}),3);
assert.equal(study.countWord('',attempt),0);

function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries(seed).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=indexedDB;
 w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q);return {w,$,click:q=>$(q).click(),dom};
}
const state=a=>{const s=a.$('#learn .ex-text');return {text:s.textContent,hidden:s.querySelector('.rt').textContent,cls:s.querySelector('.blur').className,
 before:s.firstChild.textContent,all:s.innerHTML}};

// Default: only the root is hidden, the ending and the first letter's visibility follow the settings.
let a=app();a.click('[data-go="learn"]');
let s=state(a);assert.equal(s.hidden,'attempt');assert.match(s.text,/attempting to contact her/);
assert.match(s.cls,/m-blur/);

// Switch: hide the ending too.
a.click('#learn .card-edit');a.click('#menuEditCard');a.click('#cardSettings');a.click('#menuSettings');a.click('#settingsMask');
assert.equal(a.w.document.querySelectorAll('.mopt').length,4);
a.click('.swrow[data-k="suffix"]');
s=state(a);assert.equal(s.hidden,'attempting');assert.equal(a.$('.swrow[data-k="suffix"]').getAttribute('aria-checked'),'true');
// Switch: keep the first letter visible.
a.click('.swrow[data-k="first"]');
s=state(a);assert.equal(s.hidden,'ttempting');assert.match(s.before,/They're a$/);
assert.deepEqual(JSON.parse(a.w.localStorage.getItem('wf_hide')),{suffix:true,first:false});
// Style: blanks use the length of what is hidden.
a.click('.mopt[data-m="blank"]');
assert.equal(a.$('#learn .ex-text .mt').dataset.b,'_________');assert.equal(a.w.localStorage.getItem('wf_mask'),'blank');
a.click('#sCancel');

// The preference survives a reload; the revealed card still shows the whole word.
const b=app({wf_mask:'blank',wf_hide:JSON.stringify({suffix:false,first:false})});b.click('[data-go="learn"]');
s=state(b);assert.equal(s.hidden,'ttempt');assert.match(s.cls,/m-blank/);assert.match(s.before,/a$/);
// Old stored style "first" becomes blanks with the first letter shown.
const c=app({wf_mask:'first'});c.click('[data-go="learn"]');
s=state(c);assert.match(s.cls,/m-blank/);assert.equal(s.hidden,'ttempt');

// Writing mode: the number next to a used word is how many times it occurs in the text.
const d=app({wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'})});
d.click('[data-go="free"]');d.click('#writeNew');
const ta=d.$('#writeText');ta.value='I attempted to maintain it, then attempt again, attempting more.';ta.dispatchEvent(new d.w.Event('input'));
const counts=Object.fromEntries([...d.$('#writeUsed').innerHTML.matchAll(/([a-z]+)<span class="cnt"[^>]*>(\d+)</g)].map(m=>[m[1],m[2]]));
assert.deepEqual(counts,{attempt:'3',maintain:'1'});
// Imported definitions hide every whole-word occurrence while preserving other words.
const ctx=a.dom.getInternalVMContext();
const html=vm.runInContext("HIDE.first=true;definitionHTML({stem:'cat',en:'cat',def:'Cat: a cat, not a category.'})",ctx);
const node=a.w.document.createElement('div');node.innerHTML=html;
assert.equal(node.querySelectorAll('.blur').length,2);assert.match(node.textContent,/category/);
assert.equal(node.querySelector('.rt').textContent,'Cat');
for(const x of [a,b,c,d])x.dom.window.close();
console.log('PASS: occurrence counts, root-only masking, ending/first-letter switches, persistence and migration, writing counter');


