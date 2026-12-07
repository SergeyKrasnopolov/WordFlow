const assert=require('node:assert/strict');
const {diff}=require('../grammar.js');
for(const [a,b] of [
 ['I am considering to move to Norway because I can get better salary.','I am considering moving to Norway because I can get a better salary.'],
 ['I like it.','I like it.'],['She go to school','She goes to school.'],['I have a  cat.','I have a cat.'],['','Hello'],['Hello',''],['I don’t know.','I do not know.'],['<test>','Test.']
]){
 const parts=diff(a,b);
 assert.equal(parts.filter(p=>p.kind!=='insert').map(p=>p.text).join(''),a);
 assert.equal(parts.filter(p=>p.kind!=='delete').map(p=>p.text).join(''),b);
 if(a!==b)assert(parts.some(p=>p.kind!=='same'));
}
console.log('Grammar diff reconstruction tests passed.');
