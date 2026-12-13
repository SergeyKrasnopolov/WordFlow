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

const {fastCheck,check}=require('../grammar.js');
const cases=[
 ["He don't like it.","He doesn't like it."],
 ["They doesn't have a car.","They don't have a car."],
 ["She haven't finished.","She hasn't finished."],
 ["I hasn't finished.","I haven't finished."],
 ["I live in USA.","I live in the USA."],
 ["I should is ready.","I should be ready."],
 ["She doesn't has a car.","She doesn't have a car."],
 ["I live in the USA.","I live in the USA."],
 ["I suggest he go home.","I suggest he go home."],
 ["I should to learn English.","I should learn English."],

  [
    "i am considering to move to Norway because I can get better salary.",
    "I am considering moving to Norway because I can get a better salary."
  ],
  [
    "She go to school.",
    "She goes to school."
  ],
  [
    "He have a car.",
    "He has a car."
  ],
  [
    "They is ready.",
    "They are ready."
  ],
  [
    "I have finish the drawing.",
    "I have finished the drawing."
  ],
  [
    "I should to learn English.",
    "I should learn English."
  ],
  [
    "She can speaks English.",
    "She can speak English."
  ],
  [
    "I did went home.",
    "I did go home."
  ],
  [
    "I am agree with you.",
    "I agree with you."
  ],
  [
    "I enjoy to read books.",
    "I enjoy reading books."
  ],
  [
    "I need a umbrella.",
    "I need an umbrella."
  ],
  [
    "I have many information.",
    "I have much information."
  ],
  [
    "I listen music.",
    "I listen to music."
  ],
  [
    "I have a university degree.",
    "I have a university degree."
  ],
  [
    "I suggest he go home.",
    "I suggest he go home."
  ],
  [
    "He works in Germany.",
    "He works in Germany."
  ],
  [
    "I have to work.",
    "I have to work."
  ],
  [
    "I have work to do.",
    "I have work to do."
  ],
  [
    "I said \"he go\".",
    "I said \"he go\"."
  ],
  [
    "A: I go. B: He go.",
    "A: I go. B: He go."
  ],
  [
    "I like it.",
    "I like it."
  ],
  [
    "If I were you, I would stay.",
    "If I were you, I would stay."
  ]
];
(async()=>{for(const [input,expected] of cases){assert.equal(fastCheck(input),expected,input);assert.equal(await check(input),expected,input);assert.equal(fastCheck(expected),expected,'idempotence: '+expected)}assert.throws(()=>fastCheck('x'.repeat(301)));console.log('PASS: offline grammar rules, async interface, conservative no-op cases and idempotence')})().catch(error=>{console.error(error);process.exitCode=1});

const {explain}=require('../grammar.js');assert(explain('She go to school.','She goes to school.').some(x=>x.en.includes('he/she/it')));assert(explain('I should to learn English.','I should learn English.').some(x=>x.en.includes('modal')));assert.deepEqual(explain('She go.','She went.'),[]);console.log('PASS: verified grammar explanations only');
