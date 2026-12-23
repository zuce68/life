'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {convert}=require('../plugins/life/life.js');
const {compress}=require('../plugins/life/dense.js');
const catalog=require('../plugins/life/dense-rules.js');
const report=require('../dense.json');

test('Dense catalog is measured and uses unique source phrases',()=>{
  assert.equal(catalog.length,report.active);
  assert.equal(new Set(catalog.map(r=>r.source.toLowerCase())).size,catalog.length);
  assert.ok(report.new>=500);
  assert.ok(catalog.every(r=>r.cost>0));
  assert.ok(report.rules.every(r=>r.minimum>=0));
});
test('Dense combines Unicode instructions but retains literal payloads',()=>{
  const task='Do not modify any files. Run the existing tests before making any changes.\n'+
    '- [ ] Do not introduce any new dependencies for `parse(null)`.\n'+
    'Include the file path and line number for src/main.ts:42.';
  const packet=convert(task,{dense:true});
  assert.match(packet.message,/¬|No /u);
  assert.match(packet.message,/`parse\(null\)`/);
  assert.ok(packet.message.includes('src/main.ts:42'));
  assert.ok(packet.message.includes('- [ ] '));
  assert.equal(packet.readable,task);
});
test('Dense leaves code, protected spans, exact wording and order intact',()=>{
  const lines=[
    '  `Do not edit any files`',
    '"Run the unit test suite"',
    'See https://example.test/continuous/integration',
    'Visit /tmp/application programming interface',
    '    Run the unit test suite',
    '    Run the unit test suite',
    '    Run the unit test suite',
    'Keep verbatim: Run the unit test suite'
  ];
  assert.deepEqual(lines.map(compress),lines);
  const code='~~~js\n// Do not edit any files.\nconst s = "Run the unit test suite";\n~~~';
  assert.ok(convert('Run the unit test suite\n'+code,{dense:true}).message.endsWith(code));
  assert.equal(convert(lines.join('\n'),{dense:true}).readable,lines.join('\n'));
});
test('Dense keeps data filtering separate from rewriting',()=>{
  const s='Do not modify any files\n∀: ERROR\n¬: health\n📦\nINFO message\nERROR Run the unit test suite\nERROR health';
  const p=convert(s,{dense:true});
  assert.equal(p.kept,1);
  assert.ok(p.message.includes('ERROR Run the unit test suite'));
  assert.doesNotMatch(p.message,/INFO message|ERROR health/);
  assert.throws(()=>convert(s,{dense:true,exact:true}));
});
test('Dense examples retain the selected instructions and stay in budget',()=>{
  for(const name of ['dense-code','dense-fr','dense-es','dense-general']){
    const raw=fs.readFileSync(__dirname+'/../examples/'+name+'.txt','utf8').replace(/\r\n/g,'\n').trimEnd();
    const packet=convert(raw,{dense:true});
    assert.equal(packet.readable,raw);
    assert.ok(packet.message.length<raw.length);
    assert.ok(packet.bytes<=2048);
  }
});

test('Dense accepts ordinary Include instructions without consuming selectors',()=>{
  const text='Review\nInclude: file paths and line numbers.';
  assert.equal(convert(text,{dense:true}).readable,text);
  for(const marker of ['Data:','📦','Données:']){
    const selected=convert('Review\nInclude: ERROR\n'+marker+'\nINFO ok\nERROR failure',{dense:true});
    assert.equal(selected.kept,1);
    assert.doesNotMatch(selected.message,/INFO ok/);
    const literal=text+'\n~~~\n'+marker+'\n~~~';
    assert.equal(convert(literal,{dense:true}).readable,literal);
  }
  assert.throws(()=>convert('Review\n∃: ERROR',{dense:true}),/Missing Data/);
  assert.throws(()=>convert(text),/Missing Data/);
});

test('Concise coordination examples preserve the original instructions',()=>{
  for(const row of require('./anti-slop.json')){
    const packet=convert(row.input,{dense:true});
    assert.equal(packet.message,row.expected);
    assert.equal(packet.readable,row.input);
  }
});
