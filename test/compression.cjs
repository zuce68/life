'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {convert,expand}=require('../plugins/life/life.js');
const shared=require('../plugins/life/shared.cjs');
const table=require('../plugins/life/v1.json');
test('classic browser scripts support Brief, Dense and Exact',()=>{
  const vm=require('node:vm');
  const ctx=vm.createContext({TextEncoder});
  for(const name of ['emoji','library','diff','exact','english','romance','dense-rules','dense','life'])
    vm.runInContext(fs.readFileSync(__dirname+'/../plugins/life/'+name+'.js','utf8'),ctx);
  assert.equal(vm.runInContext("LIFE.convert('Please give me a list of animals',{brief:true}).message",ctx),'List animals');
  assert.match(vm.runInContext("LIFE.convert('Do not modify any files',{dense:true}).message",ctx),/¬|No /u);
  ctx.example=example;
  assert.equal(vm.runInContext('LIFE.expand(LIFE.convert(example,{exact:true}).message)',ctx),example);
});
const example=fs.readFileSync(__dirname+'/reuse.txt','utf8').trimEnd();
test('exact dictionary includes the full legend and preserves line endings',()=>{
  for (const text of [example,example.replace(/\r?\n/g,'\r\n'),example+' @1','12 € × 日本語 🐈\n','\\λ\\\n']) {
    const packet=convert(text,{exact:true});
    assert.equal(expand(packet.message),text);
    assert.equal(packet.readable,text);
  }
  assert.ok(convert(example,{exact:true}).message.length<example.length);
  assert.throws(()=>expand('Expand @n literally:\n@1=hello\n\n@2'));
});
test('exact never sends raw selector blocks or truncates',()=>{
  for (const text of ['Review\nΔ: secret\n📦\nother','Review\nInclude: x\nData:\ny','Review\n≡ []']) {
    assert.throws(()=>convert(text,{exact:true}));
  }
  assert.throws(()=>convert(example,{exact:true,maxBytes:10}));
});
test('brief preserves numbers, exceptions and negations',()=>{
  const examples=[
    ['Could you please give me a list of 4 museums except A?','List 4 museums except A?'],
    ['Pourriez-vous résumer en 3 lignes sans citer Paul ?','Résumer en 3 lignes sans citer Paul'],
    ['¿Podrías comparar ambas sin cambiar el orden?','Comparar ambas sin cambiar el orden']
  ];
  for (const [s,t] of examples) assert.equal(convert(s,{brief:true}).message,t);
  for(const s of require('./prose.json')) assert.equal(convert(s,{brief:true}).readable,s);
});
test('brief leaves literals and ambiguous questions alone',()=>{
  for (const s of ['How do you feel?','For all intents and purposes','Do not change 3 to 5.',
    'Could you not explain this?','~~~\nPlease provide a list of examples\n~~~','"Give me a list of X"'])
    assert.equal(convert(s,{brief:true}).message,s);
});
test('shared v1 round trips arbitrary symbols, escapes and vocabulary',()=>{
  for (const text of [...Object.keys(table),...Object.values(table),...require('./prose.json'),
    '\\←\\\\∀ 🚲\r\nWhat is the answer?',Object.keys(table).join(''),example,'','What is 4 ≥ 3?'])
    assert.equal(shared.unpack(shared.pack(text)),text);
  assert.equal(shared.unpack(shared.pack('What is a tree?')),'What is a tree?');
});
test('a batch can be decoded using only its supplied legend',()=>{
  const rows=['What is the best example of the rule?', '← ∀ \\ ①',example];
  const packets=rows.map(shared.pack);
  assert.deepEqual(shared.restore({messages:packets,legend:shared.subset(packets)}),rows);
  assert.deepEqual(shared.restore({messages:rows}),rows);
  assert.throws(()=>shared.restore({messages:packets,legend:shared.subset(packets).split('\n')[0]+'\n{"←":"wrong"}'}));
  const map=JSON.parse(shared.subset(packets).split('\n')[1]);
  assert.ok(Object.keys(map).length<Object.keys(table).length);
  assert.deepEqual(packets.map(s=>s.replace(/\\([\s\S])|[\s\S]/gu,(c,e)=>e??map[c]??c)),rows);
});
