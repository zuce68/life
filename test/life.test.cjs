'use strict';
require('./coverage.cjs');
require('./compression.cjs');
require('./dense.cjs');
require('./diff.cjs');
require('./selection.cjs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname,'..');
const plugin = path.join(root,'plugins/life');
const {convert, symbols, emoji} = require('../plugins/life/life.js');
const {gate} = require('../plugins/life/hooks/gate.cjs');
const book = require('../plugins/life/book.cjs');
const report = require('../stats.json');
const fixture = name => fs.readFileSync(path.join(root,'examples',name+'.txt'),'utf8').trimEnd();
const event = (message, params={}, name='spawn_agent') => ({
  session_id:'test', hook_event_name:'PreToolUse', tool_name:name, tool_input:{message,...params}
});
const run = e => gate(e, (_s,_a,_t,p)=>p.message).hookSpecificOutput;

test('all published examples match the converter',()=>{
  for (const [name,r] of Object.entries(report.examples)) {
    const actual = convert(fixture(name));
    assert.equal(actual.message,r.compact);
    assert.equal(symbols(actual.message),r.preview);
  }
});
test('select before delegation and remove exact duplicates',()=>{
  const result = convert(fixture('demo'));
  assert.equal(result.kept,2);
  assert.match(result.message,/401/);
  assert.match(result.readable,/72s/);
  assert.doesNotMatch(JSON.stringify(result),/billing|health|cleanup/);
});
test('French, accents, case, and exclusion',()=>{
  const r = convert('Trier\n∀: été\n∃: Lyon\n¬: fermé\n📦\nÉTÉ Lyon\nété Lyon fermé\nété Lille');
  assert.match(r.message,/ÉTÉ Lyon/);
  assert.equal(r.kept,1);
});
test('never truncate a constraint or return an empty match',()=>{
  for (const s of ['', 'a'.repeat(2049), '🐈'.repeat(513), 'Lire\nDonnées:\nx',
     'Lire\nInclure: y\nDonnées:\nx','Lire\nInclure: x']) {
    assert.equal(run(event(s)).permissionDecision,'deny');
  }
  assert.equal(convert('🐈'.repeat(512)).bytes,2048);
});
test('fenced code, numbers, negations and filenames survive',()=>{
  const code = ['~~~js','Objectif de la mission: x','Données:', '~~~'].join('\n');
  const result = convert('Ne pas supprimer app.ts:123\n'+code);
  assert.equal(result.message,'Ne pas supprimer app.ts:123\n'+code);
});
test('no inherited thread on v1 or v2',()=>{
  assert.equal(run(event('A',{fork_context:true})).updatedInput.fork_context,false);
  const a = run(event('A',{task_name:'alpha',fork_turns:'all'})).updatedInput;
  assert.equal(a.fork_turns,'none');
  assert.equal(a.task_name,'alpha');
  assert.equal(run(event('A',{task_name:'beta'})).updatedInput.fork_turns,'none');
});
test('follow-ups use LIFE and preserve routing',()=>{
  for (const name of ['send_input','send_message','followup_task','collaboration.spawn_agent']) {
    const a=run(event('Pour tout x',{target:'a'},name)).updatedInput;
    assert.equal(a.target,'a');
    assert.equal(a.message,'∀ x');
  }
});
test('unsupported inputs blocked, unrelated tools untouched',()=>{
  assert.equal(run(event('t',{items:[]})).permissionDecision,'deny');
  assert.equal(run(event('t',{attachment:'foo'})).permissionDecision,'deny');
  assert.deepEqual(gate(event('t',{},'Bash')),{});
});
test('all Unicode entries reachable, no Latin text in preview',()=>{
  assert.equal(new Set(emoji.map(r=>r[0])).size,3972);
  for (const [icon,fr,en] of emoji) {
    assert.ok(fr && en);
    assert.equal(symbols(icon),icon);
  }
  assert.equal(symbols('Peindre un chat et un chien'),'🎨🐈🐕');
  assert.equal(symbols('palette de peinture'),'🎨');
  assert.equal(symbols('chien'),'🐕');
});
test('the installed command can filter, store and translate a ticket',t=>{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'life-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const env = {...process.env,CODEX_HOME:dir,PLUGIN_ROOT:plugin,LIFE_SYMBOLS:'1'};
  const command = require('../plugins/life/hooks/hooks.json').hooks.PreToolUse[0].hooks[0].command;
  function hook(input) {
    const p = spawnSync(process.execPath,['-e',command.slice(9,-1)],{input:JSON.stringify(input),env,encoding:'utf8'});
    assert.equal(p.status,0,p.stderr);
    return JSON.parse(p.stdout);
  }
  const ticket = hook(event(fixture('demo'))).hookSpecificOutput.updatedInput.message;
  assert.doesNotMatch(ticket,/\p{L}/u);
  const cli = (...args) => spawnSync(process.execPath,[path.join(plugin,'book.cjs'),...args],{env,encoding:'utf8'}).stdout;
  assert.equal(cli('read',ticket).trimEnd(),convert(fixture('demo'),{dense:true}).message);
  assert.match(cli('translate',ticket),/Your task is to/);
  assert.doesNotMatch(cli('translate',ticket),/health/);
  assert.equal(cli('history','other'),'');
  assert.deepEqual(hook({hook_event_name:'SubagentStop',session_id:'test',agent_id:'a',last_assistant_message:'Terminé.'}),{});
  assert.match(cli('translate-all','test'),/Terminé/);
  assert.throws(()=>book.read('../secret'));
});
test('journal errors prevent delivery',()=>{
  const out=gate(event('X'),()=>{throw new Error('test')});
  assert.equal(out.hookSpecificOutput.permissionDecision,'deny');
});
test('default hook sends Dense prose directly',t=>{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'life-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const p = spawnSync(process.execPath,['-e',"require('./plugins/life/hooks/gate.cjs').main()"],
    {env:{...process.env,CODEX_HOME:dir,LIFE_SYMBOLS:'0'},cwd:root,input:JSON.stringify(event(fixture('painting'))),encoding:'utf8'});
  assert.equal(JSON.parse(p.stdout).hookSpecificOutput.updatedInput.message,convert(fixture('painting'),{dense:true}).message);
});

test('Fun mode provides wordless examples and linked references',()=>{
  const directory=path.join(plugin,'skills','life-fun');
  const skill=fs.readFileSync(path.join(directory,'SKILL.md'),'utf8');
  assert.match(skill,/^name: life-fun$/m);
  assert.match(skill,/LIFE Fun on/);
  assert.match(skill,/LIFE Fun off/);
  assert.match(skill,/current conversation/);
  const links=[...skill.matchAll(/\[([^\]]+)\]\((references\/[^)]+)\)/g)];
  assert.equal(links.length,3);
  let examples=0;
  for(const [, , reference] of links){
    const text=fs.readFileSync(path.join(directory,reference),'utf8').replace(/\r\n/g,'\n');
    const blocks=[...text.matchAll(/^```text\n([\s\S]*?)^```$/gm)].map(m=>m[1]);
    const cells=text.split('\n').filter(line=>line.startsWith('| ')&&!line.includes('Intent |')&&!line.includes('Situation |')&&!line.includes('Relationship |')).map(line=>line.split('|').at(-2).trim());
    for(const value of [...blocks,...cells]){
      assert.ok(value.trim());
      assert.doesNotMatch(value,/\p{L}/u);
      assert.match(value,/[\p{S}\p{P}\p{N}]/u);
      examples++;
    }
  }
  assert.ok(examples>=90, 'Expected a broad set of visual and conversational examples');
});
