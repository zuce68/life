'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const {convert}=require('../plugins/life/life.js');
const {gate}=require('../plugins/life/hooks/gate.cjs');
const sample=name=>fs.readFileSync(path.join(root,'examples',name+'.txt'),'utf8').trimEnd();
const run=(input,...args)=>spawnSync(process.execPath,['plugins/life/life.js',...args],{cwd:root,input,encoding:'utf8'});

test('overlapping windows merge in source order without excluded lines',()=>{
  const text='🔎\n±: 2\n∃: error\n¬: key\n📦\nkey1\nERROR\nkey2\nerror\nkey3\nlast\nignore';
  const p=convert(text,{universal:true});
  assert.equal(p.message,'🔎\n2│ERROR\n4│error\n6│last');
  assert.equal(p.kept,3);
  assert.doesNotMatch(JSON.stringify(p),/key|ignore/);
});
test('one-based ranges preserve blank lines and source indentation',()=>{
  const source='🔎\n§: 4,1-2,2-3\n📦\n  a\n\n  a\n  b\n';
  assert.equal(convert(source).message,'🔎\n1│  a\n2│\n3│  a\n4│  b');
  assert.equal(convert('X\n§: 2\n±: 1\n📦\na\nb\nc\nd').kept,3);
});
test('no full-source fallback for invalid selectors',()=>{
  for (const directive of ['§: 0','§: 1-3','§: 2-1','§: 2,','§: 1\n∃: X','±: 1','±: 11\n∃: a','Δ: a\n¬: b','§: 1\n¬: a','±: 0\n∃: z','Δ: x','⊂: ["a"]\n§: 2']){
    assert.throws(()=>convert('Review\n'+directive+'\n📦\na\nb'),undefined,directive);
  }
});
test('a diff handoff preserves file names, context and both sides of each change',()=>{
  const r=convert(sample('diff'));
  assert.match(r.message,/omitted 1 file, 2 hunks/);
  assert.match(r.message,/--- a\/cache.js\n\+\+\+ b\/cache.js/);
  assert.match(r.message,/-  return item.expiresAt < now;\n\+  return item.expiresAt <= now;/);
  assert.doesNotMatch(JSON.stringify(r),/docs.md|version: 2/);
  assert.equal(convert(r.message).message,r.message);
  assert.throws(()=>convert(sample('diff'),{maxBytes:48}));
});
test('a JSONL projection retains order, scalar types, repeated records and no other keys',()=>{
  const s='X\n⊂: ["status","job"]\n∃: fail\n📦\n';
  const row='{"job":null,"status":"failed","extra":{"secret":"not for agent"}}';
  const r=convert(s+row+'\n'+row+'\n{"job":false,"status":0,"extra":"failed"}');
  assert.equal(r.message,'X\n≡[["status","job"],["failed",null],["failed",null]]');
  assert.equal(r.kept,2);
  assert.doesNotMatch(JSON.stringify(r),/secret|extra|false/);
  assert.equal(convert('X\n⊂: ["__proto__"]\n📦\n{"__proto__":42}').kept,1);
});
test('projection rejects missing, duplicate, nested and imprecise data',()=>{
  for(const record of ['{}','{"x":4,"x":5}','{"x":{}}','{"x":[]}','{"x":9007199254740993}','[1]','not-json'])
    assert.throws(()=>convert('X\n⊂: ["x"]\n📦\n'+record));
  for (const fields of ['[]','["x","x"]','[null]','x']) assert.throws(()=>convert('X\n⊂: '+fields+'\n📦\n{"x":1}'));
});
test('checklists, nested lists and ordinary sentences preserve scope',()=>{
  const input='1. Please do not modify any files.\n  - [x] Expected output: `a.b`\n- [ ] Do not edit any files.';
  const r=convert(input);
  assert.equal(r.message,'1. No file edits.\n  - [x] 📤 `a.b`\n- [ ] No file edits.');
  assert.equal(r.rewrites,3);
  assert.equal(r.readable,input);
  assert.equal(convert(input,{universal:true}).message,input);
});
test('code blocks, quotes, and unfamiliar phrases remain literal',()=>{
  const input='~~~\n§: 3\nΔ: foo\n⊂: ["abc"]\n±: 3\n~~~\n> Do not edit any files.\n    Do not edit any files.\nPlease keep my exact wording everywhere.';
  assert.equal(convert(input).message,input);
});
test('CLI reports counts separately without raw data',()=>{
  const p=run('safe\nsecret\n','--report','--max-bytes','24','X','§: 1');
  assert.equal(p.status,0);
  assert.equal(p.stdout,'X\n1│safe');
  const metrics=JSON.parse(p.stderr);
  assert.equal(metrics.bytes,Buffer.byteLength(p.stdout));
  assert.equal(metrics.maxBytes,24);
  assert.doesNotMatch(p.stderr,/safe|secret/);
});
test('a denied CLI request prints no partial data',()=>{
  for(const args of [['--max-bytes','0'],['--max-bytes','1'],['--max-bytes','2049'],['--max-bytes'],['--typo']]){
    const p=run('sensitive',...args);
    assert.equal(p.status,2);
    assert.equal(p.stdout,'');
    assert.doesNotMatch(p.stderr,/sensitive/);
  }
});
test('hook budget is enforced before journal writes',t=>{
  const original=process.env.LIFE_MAX_BYTES;
  t.after(()=>{if(original===undefined)delete process.env.LIFE_MAX_BYTES;else process.env.LIFE_MAX_BYTES=original});
  process.env.LIFE_MAX_BYTES='7';
  let calls=0;
  const result=gate({hook_event_name:'PreToolUse',tool_name:'spawn_agent',tool_input:{message:'🐈🐈'}},()=>{calls++});
  assert.equal(result.hookSpecificOutput.permissionDecision,'deny');
  assert.equal(calls,0);
});
test('all full requests retain the source in the readable journal view',()=>{
  for (const input of require('./requests.json')) assert.equal(convert(input).readable,input);
});
