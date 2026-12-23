'use strict';

// Shared by the browser, the stdin filter and the Codex hook. No model or tokenizer.
const LIFE = (() => {
  const size = text => new TextEncoder().encode(text).length;
  const limit = 2048;
  const library = typeof require === 'function' ? require('./library.js') : LIFE_LIBRARY;
  const emoji = typeof require === 'function' ? require('./emoji.js') : EMOJI;
  // Only test prefixes sharing the first character. Longest match wins.
  const prefix = new Map();
  for (const [src,dst] of Object.entries(library.prefix).sort(([a],[b])=>b.length-a.length)) {
    const first = src[0].toLowerCase();
    if (!prefix.has(first)) prefix.set(first,[]);
    prefix.get(first).push([src,dst]);
  }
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

  const exactCodec = typeof require==='function' ? require('./exact.js') : LifeExact;
  const en = typeof require==='function' ? require('./english.js') : english;
  const latin = typeof require==='function' ? require('./romance.js') : romance;
  const denseCodec = typeof require==='function' ? require('./dense.js') : LIFE_DENSE;

  function shorten(line) {
    if (/^(?: {4}|\t)|\x60|https?:|[<>"“”]|\b(?:verbatim|literally|exact wording|mot pour mot|literalmente)\b/iu.test(line)) return line;
    const mark = line.match(/^ {0,3}(?:(?:[-*+]|\d{1,9}[.)]) +(?:\[[ xX]\] +)?)?/)[0];
    const body = line.slice(mark.length);
    if (!/^\p{L}|^¿/u.test(body)) return line;
    const task = body.replace(/^(?:(?:could|can|would) you (?:please )?|(?:please )?i(?: would like|'d like| want) you to |please )(?=(?:explain|list|provide|give|summarize|describe|compare|classify|tell|identify|outline|suggest|recommend|write|translate|extract|show|calculate|create|name|generate|analyze|rank|draft|find) )/i,'');
    const local=latin(task);
    const short=local===task ? en(task) : local;
    if (short!==body) return mark+short;
    if (/^(?:For all intents and purposes|How do you|What are the)\b/i.test(body)) return line;
    return compact(line);
  }

  function compact(line) {
    // Keep quotes, code, Markdown markers and checklist state out of the match.
    const mark = line.match(/^ {0,3}(?:(?:[-*+]|\d{1,9}[.)]) +(?:\[[ xX]\] +)?)?/)[0];
    const body = line.slice(mark.length);
    if (!body || /^[\s>`'"]/.test(body)) return line;
    const polite = body.replace(/^please +(?=[a-z])/i,'');
    for (const command of (polite===body ? [body] : [body,polite])) {
      for (const [src,dst] of prefix.get(command[0].toLowerCase()) || []) {
        if (!command.startsWith(src) &&
            !(src[0]!==src[0].toLowerCase() && command.startsWith(src[0].toLowerCase()+src.slice(1)))) continue;
        const suffix = command.slice(src.length);
        if (!suffix || suffix.startsWith(' ')) return mark+dst+suffix;
        if (src.endsWith('：')) return mark+dst+' '+suffix;
        if (/^[.?!]$/u.test(suffix) && !/[.:?!]$/.test(src)) return mark+dst+suffix;
      }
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
  function parseRecord(source) {
    let rows;
    try { rows = JSON.parse(source); } catch { fail('Invalid JSON input.'); }
    const minified = source.replace(/"(?:[^"\\]|\\.)*"|\s+/gu, m => m[0]==='"' ? m : '');
    if (JSON.stringify(rows)!==minified) fail('Use canonical JSON to prevent loss of precision or duplicate keys.');
    return rows;
  }
  function matrix(source) {
    const rows = parseRecord(source);
    if (!Array.isArray(rows) || rows.length<2) fail('≡ requires at least two lossless JSON rows.');
    const keys = Object.keys(rows[0] ?? {});
    if (!keys.length || rows.some(r=>!r || typeof r!=='object' || Array.isArray(r) ||
        JSON.stringify(Object.keys(r))!==JSON.stringify(keys) ||
        Object.values(r).some(v=>v!==null && typeof v==='object')))
      fail('≡ requires scalar values and matching ordered columns.');
    const value = '≡'+JSON.stringify([keys,...rows.map(r=>Object.values(r))]);
    const minified=JSON.stringify(rows);
    return size(value)<size(minified) ? value : minified;
  }

  function isDataMarker(line, universal) {
    return line.trimEnd()==='📦' || (!universal && /^(?:données|data)\s*:\s*$/iu.test(line));
  }

  function hasDataMarker(lines, universal) {
    let fence = null;
    for (const line of lines) {
      if (fence) {
        if (line.trim() === fence) fence = null;
        continue;
      }
      const code = line.match(/^\s*(`{3,}|~{3,})/);
      if (code) {
        fence = code[1];
        continue;
      }
      if (isDataMarker(line, universal)) return true;
    }
    return false;
  }

  function convert(input, {universal=false, brief=false, exact=false, dense=false, maxBytes=limit}={}) {
    if (!Number.isInteger(maxBytes) || maxBytes<1 || maxBytes>limit)
      fail('Budget must be an integer from 1 to 2048 bytes.');
    if (typeof input !== 'string' || !input.trim()) fail('Provide a non-empty text message.');
    if (size(input) > 4 * 1024 * 1024) fail('Input exceeds 4 MiB. Filter at the source.');
    if ([universal,brief,exact,dense].filter(Boolean).length>1)
      fail('Choose a single compression mode.');
    if (exact) {
      if (brief || universal || /^(?:📦|≡ |(?:[∀∃¬Δ±§⊂]|data|données|include|exclude|require|inclure|exclure|exiger)\s*[:：])/imu.test(input))
        fail('Exact mode accepts plain text only. Do not mix with filters or other modes.');
      const message=exactCodec.pack(input);
      if (size(message)>maxBytes) fail('Exact message exceeds the budget.');
      return {message,readable:input,kept:0,rows:0,bytes:size(message),inputBytes:size(input),maxBytes,rewrites:0};
    }
    const lines = input.split(/\r?\n/);
    const denseWithoutData = dense && !hasDataMarker(lines, universal);
    const filters = {all: [], any: [], none: [], diff: []};
    let radius = null, ranges = null, columns = null;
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
      if (isDataMarker(line, universal)) {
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
      const termText = field?.[2].trim();
      if (field?.[1]==='Δ') {
        if (!termText || termText.length>128) fail('Provide a short literal diff term.');
        filters.diff.push(termText);
      } else if (name==='⊂') {
        if (columns) fail('Use a single JSON field selection.');
        columns=parseRecord(termText);
        if (!Array.isArray(columns) || !columns.length || columns.length>32 ||
            columns.some(k=>typeof k!=='string' || !k) || new Set(columns).size!==columns.length)
          fail('Select 1–32 distinct JSON field names.');
      } else if (name==='±') {
        if (radius!==null || !/^(?:[0-9]|10)$/.test(termText)) fail('Set one context radius from 0 to 10.');
        radius=Number(termText);
      } else if (name==='§') {
        if (ranges!==null) fail('Use a single line selection.');
        ranges=termText.split(',').map(part=>{
          const m=part.trim().match(/^([1-9]\d{0,6})(?:-([1-9]\d{0,6}))?$/);
          if (!m || +m[2]<+m[1]) fail('Expected one-based line numbers or ascending ranges.');
          return [+m[1],+(m[2]||m[1])];
        });
        if (ranges.length>16) fail('Maximum 16 ranges.');
      } else if (rules.has(name) && (!universal || ['∀','∃','¬'].includes(name)) &&
          !(denseWithoutData && name === 'include')) {
        const term = key(field[2].trim());
        if (!term || term.length > 128) fail('Empty filter or term longer than 128 characters.');
        filters[rules.get(name)].push(term);
      } else {
        readable.push(line);
        if (dense && /^(?: {4}|\t)/u.test(line)) literal.add(prompt.length);
        prompt.push(universal ? line : dense ? denseCodec.compress(line) : brief ? shorten(line) : compact(line));
      }
    }
    if (!prompt.join('').trim()) fail('Missing task.');
    const {all, any, none, diff} = filters;
    const terms = all.length + any.length + none.length;
    if (terms + diff.length > 16) fail('Maximum 16 filters.');
    if (data === null && (terms || diff.length || radius!==null || ranges || columns)) fail('Missing Data: block.');
    if (columns && (ranges || radius!==null || diff.length)) fail('Keep JSON projection separate from line and diff selection.');
    if (diff.length && (terms || radius!==null || ranges)) fail('Do not mix diff and line filters.');
    if (ranges && (all.length || any.length)) fail('Choose either line ranges or positive terms.');
    let message = fold(prompt, literal, readable);
    let kept = 0;
    if (data?.at(-1)==='') data.pop(); // A final newline does not create another line.
    if (columns) {
      const selected=[columns];
      let total=size(JSON.stringify(columns));
      for (const row of data) {
        if (!row.trim()) continue;
        const record=parseRecord(row);
        if (!record || typeof record!=='object' || Array.isArray(record))
          fail('Expected one JSON object per line.');
        const values=columns.map(k=>{
          if (!Object.hasOwn(record,k) || (record[k]!==null && typeof record[k]==='object'))
            fail('Each selected field must exist and contain a scalar.');
          return record[k];
        });
        const encoded=JSON.stringify(values);
        const normalized=key(encoded);
        const includes=t=>normalized.includes(t);
        if (none.some(includes) || !all.every(includes) || (any.length && !any.some(includes))) continue;
        selected.push(values);
        total+=size(encoded)+1;
        if (total>maxBytes) fail('Selected JSON exceeds the budget. Choose fewer fields or records.');
        readable.push(JSON.stringify(Object.fromEntries(columns.map((name,i)=>[name,values[i]]))));
      }
      if (selected.length===1) fail('No matching records.');
      kept=selected.length-1;
      message+='\n≡'+JSON.stringify(selected);
    } else if (diff.length) {
      const picker = typeof require==='function' ? require('./diff.js') : LIFE_DIFF;
      const selected = picker.select(data.join('\n'),diff);
      // Quote the selected patch as a literal, even if it includes nested fences.
      let width=3;
      for (const m of selected.matchAll(/^[ \t]*(~+)/gm)) width=Math.max(width,m[1].length+1);
      const border = '~'.repeat(width);
      const block = border+'diff\n'+selected+'\n'+border;
      message += '\n'+block;
      readable.push(block);
      kept = selected.split('\n').length-1;
    } else if (data && (ranges || radius!==null)) {
      if (!ranges && !all.length && !any.length) fail('Context needs a positive term or line range.');
      if (ranges?.some(([,end])=>end>data.length)) fail('Line range exceeds the source.');
      const mask = new Uint8Array(data.length);
      for (let i=0; i<data.length; i++) {
        const value = key(data[i]);
        const has = term => value.includes(term);
        if (none.some(has)) { mask[i]=2; continue; }
        const match = ranges ? ranges.some(([a,b])=>i>=a-1 && i<b)
          : all.every(has) && (!any.length || any.some(has));
        if (!match) continue;
        const r = radius ?? 0;
        for (let j=Math.max(i-r,0);j<=Math.min(i+r,data.length-1);j++) {
          if (!mask[j]) mask[j]=1;
        }
      }
      for (let i=0;i<mask.length;i++) if (mask[i]===1) {
        const excerpt = (i+1)+'│'+data[i];
        message+='\n'+excerpt;
        readable.push(excerpt);
        kept++;
        if (size(message)>maxBytes) break;
      }
      if (!kept) fail('No matching lines.');
    } else if (data !== null) {
      if (!all.length && !any.length) fail('Add Include: or Require: before Data:');
      const seen = new Set();
      for (const row of data) {
        const value = key(row);
        const has = term => value.includes(term);
        if (!all.every(has) || (any.length && !any.some(has)) || none.some(has) || seen.has(row)) continue;
        seen.add(row);
        message += '\n📎 ' + JSON.stringify(row);
        readable.push('Selected fact: ' + JSON.stringify(row));
        if (size(message) > maxBytes) break;
      }
      kept = seen.size;
      if (!kept) fail('No matching facts. Check the selection.');
    }
    if (size(message) > maxBytes) fail('Over '+maxBytes+' bytes. Narrow the task and retain all constraints.');
    return {message, readable:readable.join('\n'), kept, rows: data?.length ?? 0,
      bytes:size(message), inputBytes:size(input), maxBytes,
      rewrites:prompt.filter((line,i)=>line!==readable[i]).length};
  }
  return {convert, expand:exactCodec.expand, limit, symbols, emoji};
})();

if (typeof module !== 'undefined') {
  module.exports = LIFE;
  if (require.main === module) {
    try {
      const headers = process.argv.slice(2);
      let universal=false, brief=false, exact=false, dense=false, expand=false, report=false, maxBytes=LIFE.limit;
      while (headers[0]?.startsWith('--')) {
        const flag = headers.shift();
        if (flag==='--') break;
        if (flag==='--help') {
          console.log('life.js [--universal|--brief|--dense|--exact|--expand] [--report] [--max-bytes N] [task selector ...]\nRead UTF-8 stdin. Selectors: ∀: required, ∃: any, ¬: exclude, ±: radius, §: 1,3-5, Δ: diff term, ⊂: ["field"].');
          process.exit(0);
        }
        if (flag==='--brief') brief=true;
        else if (flag==='--dense') dense=true;
        else if (flag==='--exact') exact=true;
        else if (flag==='--expand') expand=true;
        else if (flag==='--universal') universal=true;
        else if (flag==='--report') report=true;
        else if (flag==='--max-bytes') maxBytes=Number(headers.shift());
        else throw new Error('Unsupported option. Use --help.');
      }
      const input = require('node:fs').readFileSync(0,'utf8');
      if (expand) {
        if (headers.length || exact || brief || dense || universal || report) throw Error('Use --expand alone.');
        process.stdout.write(LIFE.expand(input));
      } else {
        const prompt = headers.length ? [...headers, '📦', input].join('\n') : input;
        const {message, readable, ...metrics} = LIFE.convert(prompt,{universal,brief,exact,dense,maxBytes});
        if (report) console.error(JSON.stringify(metrics));
        process.stdout.write(message);
      }
    } catch (error) {
      console.error('LIFE:', error.message);
      process.exitCode = 2;
    }
  }
}
