'use strict';
// Separate protocol for peers with the same frozen legend.
const vocab=require('./v1.json');
const reverse=new Map(Object.entries(vocab).map(([k,v])=>[v,k]));
const words=new RegExp('(?:'+[...reverse.keys()].sort((a,b)=>b.length-a.length)
  .map(s=>(s.startsWith(' ')?'':'^')+s.replace(/[.?]/g,'\\$&')).join('|')+')(?![A-Za-z0-9])','gm');
const intro='LIFE v1. Replace each key with its exact value. Backslash escapes the next character. Decode once before answering.\n';
const legend=intro+JSON.stringify(vocab);
function subset(packets) {
  const keys=new Set(packets.join(''));
  return intro+JSON.stringify(Object.fromEntries(Object.entries(vocab).filter(([k])=>keys.has(k))));
}
function unpack(s,table=vocab) {
  return s.replace(/\\([\s\S])|[\s\S]/gu,(c,escaped)=>escaped??table[c]??c);
}
function restore(packet) {
  if (!Array.isArray(packet.messages)||packet.messages.some(m=>typeof m!=='string')) throw Error('Bad messages');
  if (!Object.hasOwn(packet,'legend')) return packet.messages;
  if (!packet.legend.startsWith(intro)) throw Error('Bad LIFE version');
  const table=JSON.parse(packet.legend.slice(intro.length));
  if (!table || typeof table!=='object' || Object.entries(table).some(([k,v])=>!Object.hasOwn(vocab,k)||vocab[k]!==v))
    throw Error('Invalid LIFE dictionary');
  return packet.messages.map(s=>unpack(s,table));
}
function pack(s) {
  const clean=s.replace(/[\s\S]/gu,c=>c==='\\'||Object.hasOwn(vocab,c)?'\\'+c:c);
  const out=clean.replace(words,w=>reverse.get(w));
  if(unpack(out)!==s) throw Error('Cannot encode without loss.');
  return out;
}
module.exports={pack,unpack,legend,subset,restore};
if(require.main===module){
  const mode=process.argv[2];
  if(mode==='legend') process.stdout.write(legend);
  else if(mode==='pack'||mode==='unpack') process.stdout.write(module.exports[mode](require('node:fs').readFileSync(0,'utf8')));
  else if(mode==='batch') {
    const messages=JSON.parse(require('node:fs').readFileSync(0,'utf8')).map(pack);
    process.stdout.write(JSON.stringify({legend:subset(messages),messages}));
  }
  else if(mode==='restore') process.stdout.write(JSON.stringify(restore(JSON.parse(require('node:fs').readFileSync(0,'utf8')))));
  else {console.error('shared.cjs legend | pack | unpack | batch | restore');process.exitCode=2;}
}
