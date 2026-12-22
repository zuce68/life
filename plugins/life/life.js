'use strict';

// Shared by the browser, the stdin filter and the Codex hook. No model or tokenizer.
const LIFE = (() => {
  const size = text => new TextEncoder().encode(text).length;
  const limit = 2048;
  const library = typeof require === 'function' ? require('./library.js') : LIFE_LIBRARY;
  const emoji = typeof require === 'function' ? require('./emoji.js') : EMOJI;
  const prefix = Object.entries(library.prefix).sort(([a],[b]) => b.length-a.length);
  const names = new Map();
  for (const [icon, fr, en] of [...emoji].sort((a,b) => a[7]-b[7])) {
    names.set(fr.toLowerCase(),icon);
    names.set(en.toLowerCase(),icon);
    names.set(icon.toLowerCase(),icon);
  }
  for (const [word, icon] of Object.entries({
    peinture:'🎨', peindre:'🎨', painting:'🎨', paint:'🎨', animaux:'🐾', animals:'🐾',
    'ask cm':'🔎', 'no file edits':'🔒', 'json only':'📤', 'il existe':'∃',
    chats:'🐈', chiens:'🐕', cats:'🐈', dogs:'🐕', réparer:'🛠️', analyse:'🔎',
    expliquer:'💡', connexion:'🔗', error:'⚠️', erreur:'⚠️', test:'🧪', tests:'🧪'
  })) names.set(word,icon);
  const rules = new Map([
    ['exiger', 'all'], ['require', 'all'], ['∀', 'all'],
    ['inclure', 'any'], ['include', 'any'], ['∃', 'any'],
    ['exclure', 'none'], ['exclude', 'none'], ['¬', 'none']
  ]);
  const key = text => text.normalize('NFC').toLowerCase();
  const fail = message => { throw new Error(message); };

  // A pictogram is a preview, never the source of truth for a literal.
  function symbols(text) {
    if (names.has(key(text))) return names.get(key(text));
    const found = new Set();
    const words = key(text.slice(0,4096)).match(/[\p{L}\p{M}’'-]+|[^\s]/gu) || [];
    for (let i=0; i<words.length && found.size<10; i++) {
      if (/^[∀∃≤≥≠∈⇔⇒↩]$/u.test(words[i])) found.add(words[i]);
      for (let n=Math.min(8,words.length-i); n>0; n--) {
        const name = words.slice(i,i+n).join(' ');
        const glyph = names.get(name);
        if (!glyph || (/^[\p{L}]{1,2}$/u.test(name))) continue;
        found.add(glyph);
        i += n-1;
        break;
      }
    }
    return [...found].join('') || '💬';
  }

  function compact(line) {
    for (const [src,dst] of prefix) {
      if (line === src || line.startsWith(src+' ')) return dst + line.slice(src.length);
    }
    if (!/[`"'<>]/.test(line)) {
      for (const [src,dst] of Object.entries(library.inline)) {
        line = line.replace(' '+src+' ', ' '+dst+' ');
      }
    }
    return line;
  }

  function convert(input) {
    if (typeof input !== 'string' || !input.trim()) fail('Message texte requis.');
    if (size(input) > 4 * 1024 * 1024) fail('Source > 4 Mio. Filtrer en amont.');
    const lines = input.split(/\r?\n/);
    const filters = {all: [], any: [], none: []};
    const prompt = [], readable = [], facts = new Set();
    let data = null, fence = null;
    for (const [i, line] of lines.entries()) {
      // Preserve fenced code, including apparent LIFE directives inside it.
      if (fence) {
        prompt.push(line); readable.push(line);
        if (line.trim() === fence) fence = null;
        continue;
      }
      const code = line.match(/^\s*(`{3,}|~{3,})/);
      if (code) {
        fence = code[1];
        prompt.push(line); readable.push(line);
        continue;
      }
      if (/^(?:(?:données|data)\s*:|📦)\s*$/iu.test(line)) {
        data = lines.slice(i + 1);
        break;
      }
      const field = line.match(/^([^:\n]{1,24}?)\s*:\s*(.*)$/u);
      const name = field && key(field[1]);
      if (rules.has(name)) {
        const term = key(field[2].trim());
        if (!term || term.length > 128) fail('Critère vide ou trop long.');
        filters[rules.get(name)].push(term);
      } else {
        if (['context','contexte','fait','fact'].includes(name)) {
          if (facts.has(line)) continue;
          facts.add(line);
        }
        readable.push(line);
        prompt.push(compact(line));
      }
    }
    if (!prompt.join('').trim()) fail('Objectif manquant.');
    const {all, any, none} = filters;
    if (all.length + any.length + none.length > 16) fail('Maximum 16 critères.');
    if (data === null && (all.length || any.length || none.length)) fail('Bloc Données: manquant.');
    let message = prompt.join('\n');
    let kept = 0;
    if (data !== null) {
      if (!all.length && !any.length) fail('Préciser Inclure: ou Exiger: avant Données:');
      const seen = new Set();
      for (const row of data) {
        const value = key(row);
        const has = term => value.includes(term);
        if (!all.every(has) || (any.length && !any.some(has)) || none.some(has) || seen.has(row)) continue;
        seen.add(row);
        message += '\n📎 ' + JSON.stringify(row);
        readable.push('Donnée retenue : ' + JSON.stringify(row));
        if (size(message) > limit) break;
      }
      kept = seen.size;
      if (!kept) fail('Aucun fait retenu. Vérifier les critères.');
    }
    if (size(message) > limit) fail('Plus de 2048 octets. Cibler davantage sans retirer de contrainte.');
    return {message, readable:readable.join('\n'), kept, rows: data?.length ?? 0, bytes: size(message)};
  }
  return {convert, limit, symbols, emoji};
})();

if (typeof module !== 'undefined') {
  module.exports = LIFE;
  if (require.main === module) {
    try {
      const input = require('node:fs').readFileSync(0, 'utf8');
      const headers = process.argv.slice(2);
      const prompt = headers.length ? [...headers, 'Données:', input].join('\n') : input;
      process.stdout.write(LIFE.convert(prompt).message);
    } catch (error) {
      console.error('LIFE:', error.message);
      process.exitCode = 2;
    }
  }
}
