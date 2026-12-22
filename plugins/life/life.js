'use strict';

// Shared by the browser, the stdin filter and the Codex hook. No model or tokenizer.
const LIFE = (() => {
  const size = text => new TextEncoder().encode(text).length;
  const limit = 2048;
  const library = typeof require === 'function' ? require('./library.js') : LIFE_LIBRARY;
  const emoji = typeof require === 'function' ? require('./emoji.js') : EMOJI;
  const prefix = Object.entries(library.prefix).sort(([a],[b]) => b.length-a.length);
  const domains = [
    [/^(?:git |🚫 force push)/i, '🌿'], [/^(?:ci |pipeline|deployment)/i,'⚙️'],
    [/^(?:test |run .*tests|flaky tests|failed tests)/i, '🧪'],
    [/^(?:never log|🚫|no overwrites|draft only)/i,'🚫'],
    [/^(?:sheet:|range:|pivot |sort |keep formulas)/i,'📊'],
    [/^(?:departure date|return date|travelers|stops ≤)/i,'🧳'],
    [/^(?:prep time|cook time|servings)/i,'🍳'], [/^oven temp/i,'🌡️'],
    [/^(?:p9[59] |latency|throughput|cpu |ram )/i,'📈'],
    [/^(?:bcc:|cc:|attach:|to:)/i,'✉️'], [/^(?:agenda:|next meeting:|deadline:)/i,'📅']
  ];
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
    for (const line of text.slice(0,4096).split('\n')) {
      const domain = domains.find(([pattern])=>pattern.test(line));
      if (domain) found.add(domain[1]);
      if (found.size >= 5) break;
    }
    const words = key(text.slice(0,4096)).match(/\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*|[\p{L}\p{M}’'-]+|[^\s]/gu) || [];
    for (let i=0; i<words.length && found.size<10; i++) {
      if (/^[∀∃≤≥≠∈⇔⇒↩∄∉⊆⊊∪∩∅∑∏√∛∧∨¬⊕∞∇∫≈↑↓ℕℤℝℚℂΣσμπ±≡×]$/iu.test(words[i])) found.add(words[i]);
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
      if (src.endsWith('：') && line.startsWith(src)) return dst+' '+line.slice(src.length);
    }
    if (!/[`"'<>]/.test(line)) {
      for (const [src,dst] of Object.entries(library.inline)) {
        line = line.replace(' '+src+' ', ' '+dst+' ');
      }
    }
    return line;
  }

  // Language-independent. Only fold consecutive identical complete lines.
  function fold(lines, literal, original) {
    const output = [];
    for (let i=0; i<lines.length;) {
      const line = lines[i];
      let end = i+1;
      if (!literal.has(i) && line.trim() && !line.startsWith('×')) {
        while (end<lines.length && !literal.has(end) && original[end]===original[i]) end++;
      }
      const count = end-i;
      if (count>=3 && size(line)*(count-1)>=24) output.push('×'+count+' '+line);
      else for (let j=i;j<end;j++) output.push(line);
      i=end;
    }
    return output.join('\n');
  }

  // Explicit matrix notation. Reject lossy number coercion, duplicate keys,
  // heterogeneous columns and nested records instead of guessing at a schema.
  function matrix(source) {
    let rows;
    try { rows = JSON.parse(source); } catch { fail('≡ requires a JSON array.'); }
    const minified = source.replace(/"(?:[^"\\]|\\.)*"|\s+/gu, m => m[0]==='"' ? m : '');
    if (!Array.isArray(rows) || rows.length<2 || JSON.stringify(rows)!==minified)
      fail('≡ requires at least two lossless JSON rows.');
    const keys = Object.keys(rows[0] ?? {});
    if (!keys.length || rows.some(r=>!r || typeof r!=='object' || Array.isArray(r) ||
        JSON.stringify(Object.keys(r))!==JSON.stringify(keys) ||
        Object.values(r).some(v=>v!==null && typeof v==='object')))
      fail('≡ requires scalar values and matching ordered columns.');
    const value = '≡'+JSON.stringify([keys,...rows.map(r=>Object.values(r))]);
    return size(value)<size(minified) ? value : minified;
  }

  function convert(input, {universal=false}={}) {
    if (typeof input !== 'string' || !input.trim()) fail('Provide a non-empty text message.');
    if (size(input) > 4 * 1024 * 1024) fail('Input exceeds 4 MiB. Filter at the source.');
    const lines = input.split(/\r?\n/);
    const filters = {all: [], any: [], none: []};
    const prompt = [], readable = [], literal = new Set();
    let data = null, fence = null;
    for (const [i, line] of lines.entries()) {
      // Preserve fenced code, including apparent LIFE directives inside it.
      if (fence) {
        literal.add(prompt.length);
        prompt.push(line); readable.push(line);
        if (line.trim() === fence) fence = null;
        continue;
      }
      const code = line.match(/^\s*(`{3,}|~{3,})/);
      if (code) {
        fence = code[1];
        literal.add(prompt.length);
        prompt.push(line); readable.push(line);
        continue;
      }
      if (line.trimEnd()==='📦' || (!universal && /^(?:données|data)\s*:\s*$/iu.test(line))) {
        data = lines.slice(i + 1);
        break;
      }
      if (line.startsWith('≡ ')) {
        readable.push(line);
        prompt.push(matrix(line.slice(2)));
        continue;
      }
      const field = line.match(/^([^:：\n]{1,24}?)\s*[:：]\s*(.*)$/u);
      const name = field && key(field[1]);
      if (rules.has(name) && (!universal || ['∀','∃','¬'].includes(name))) {
        const term = key(field[2].trim());
        if (!term || term.length > 128) fail('Empty filter or term longer than 128 characters.');
        filters[rules.get(name)].push(term);
      } else {
        readable.push(line);
        prompt.push(universal ? line : compact(line));
      }
    }
    if (!prompt.join('').trim()) fail('Missing task.');
    const {all, any, none} = filters;
    if (all.length + any.length + none.length > 16) fail('Maximum 16 filters.');
    if (data === null && (all.length || any.length || none.length)) fail('Missing Data: block.');
    let message = fold(prompt, literal, readable);
    let kept = 0;
    if (data !== null) {
      if (!all.length && !any.length) fail('Add Include: or Require: before Data:');
      const seen = new Set();
      for (const row of data) {
        const value = key(row);
        const has = term => value.includes(term);
        if (!all.every(has) || (any.length && !any.some(has)) || none.some(has) || seen.has(row)) continue;
        seen.add(row);
        message += '\n📎 ' + JSON.stringify(row);
        readable.push('Selected fact: ' + JSON.stringify(row));
        if (size(message) > limit) break;
      }
      kept = seen.size;
      if (!kept) fail('No matching facts. Check the selection.');
    }
    if (size(message) > limit) fail('Over 2048 bytes. Narrow the task and retain all constraints.');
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
      const universal = headers[0] === '--universal';
      if (universal) headers.shift();
      const prompt = headers.length ? [...headers, '📦', input].join('\n') : input;
      process.stdout.write(LIFE.convert(prompt,{universal}).message);
    } catch (error) {
      console.error('LIFE:', error.message);
      process.exitCode = 2;
    }
  }
}
