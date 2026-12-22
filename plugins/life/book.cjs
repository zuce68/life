'use strict';

// The journal records only selected messages. No raw event, environment or transcript.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {symbols} = require('./life.js');

function folder() {
  const home = process.env.CODEX_HOME || path.join(require('node:os').homedir(), '.codex');
  return path.join(home, 'life', 'messages');
}
function idOf(ticket) {
  const tail = /⟦([\u2800-\u28ff]{12})⟧$/u.exec(ticket);
  if (!tail) throw new Error('Référence LIFE invalide.');
  return Buffer.from([...tail[1]].map(c=>c.codePointAt(0)-0x2800)).toString('hex');
}
function save(session, action, target, packet) {
  if (!session) throw new Error('Session manquante.');
  const id = crypto.randomBytes(12);
  const trail = Array.from(id, b=>String.fromCodePoint(0x2800+b)).join('');
  const ticket = symbols(packet.message) + '⟦' + trail + '⟧';
  const row = {session, date:new Date().toISOString(), action, target, ticket,
    compact:packet.message, readable:packet.readable};
  fs.mkdirSync(folder(), {recursive:true, mode:0o700});
  fs.writeFileSync(path.join(folder(),id.toString('hex')+'.json'), JSON.stringify(row),
    {flag:'wx', mode:0o600});
  return process.env.LIFE_SYMBOLS === '1' ? ticket : packet.message;
}
function read(ticket) {
  return JSON.parse(fs.readFileSync(path.join(folder(),idOf(ticket)+'.json'),'utf8'));
}
function history(session) {
  if (!session) throw new Error('Indiquer la session Codex.');
  if (!fs.existsSync(folder())) return [];
  return fs.readdirSync(folder()).filter(f=>/^[a-f0-9]{24}\.json$/.test(f))
    .flatMap(file=>{
      try {
        const row = JSON.parse(fs.readFileSync(path.join(folder(),file),'utf8'));
        return row.session === session ? [row] : [];
      } catch { return []; } // A concurrent writer may still be finishing a record.
    }).sort((a,b)=>a.date.localeCompare(b.date));
}
module.exports = {save, read, history};
if (require.main === module) {
  const [op,key] = process.argv.slice(2);
  try {
    if (op === 'read' || op === 'translate') {
      console.log(read(key)[op === 'read' ? 'compact' : 'readable']);
    } else if (op === 'history' || op === 'translate-all') {
      for (const r of history(key || process.env.CODEX_THREAD_ID)) {
        console.log(op === 'history' ? r.ticket : JSON.stringify({
          date:r.date, action:r.action, target:r.target, message:r.readable
        }));
      }
    } else throw new Error('history | translate-all [session] | read | translate <ticket>');
  } catch (error) {
    console.error(error.code ? 'Journal LIFE indisponible.' : error.message);
    process.exitCode = 2;
  }
}
