'use strict';

// Optional, readable Unicode prose substitutions. Every match is made against
// the original line so a replacement can never trigger another replacement.
const LIFE_DENSE = (() => {
  const imported = typeof require === 'function' && typeof module !== 'undefined'
    ? require('./dense-rules.js') : LIFE_DENSE_RULES;
  const rules = Array.isArray(imported) ? imported : imported.rules;
  const root = {next: new Map(), rules: []};
  const lexical = /[\p{L}\p{M}\p{N}_'’\-\u2010\u2011]/u;
  const letter = /[\p{L}\p{M}]/u;
  const uppercase = /\p{Lu}/u;
  const white = /\s/u;
  const terminal = /^[.!?…]$/u;

  function initialVariants(source) {
    const first = String.fromCodePoint(source.codePointAt(0));
    const tail = source.slice(first.length);
    return new Set([source, first.toLowerCase() + tail, first.toUpperCase() + tail]);
  }

  for (const [order, rule] of rules.entries()) {
    const {source, target, position} = rule;
    if (typeof source !== 'string' || typeof target !== 'string' ||
        !source || !target || source === target || source.trim() !== source ||
        /[\r\n]/u.test(source + target) ||
        !['prefix', 'whole', 'phrase'].includes(position)) continue;
    for (const variant of initialVariants(source)) {
      let node = root;
      for (let i = 0; i < variant.length; i++) {
        const char = variant[i];
        if (!node.next.has(char)) node.next.set(char, {next: new Map(), rules: []});
        node = node.next.get(char);
      }
      node.rules.push({target, position, order, cost: Number.isFinite(rule.cost) ? rule.cost : 0});
    }
  }

  function nextChar(line, index) {
    return index < line.length ? String.fromCodePoint(line.codePointAt(index)) : '';
  }

  function previousChar(line, index) {
    if (!index) return '';
    const last = line.charCodeAt(index - 1);
    return last >= 0xDC00 && last <= 0xDFFF && index > 1
      ? line.slice(index - 2, index) : line[index - 1];
  }

  function escaped(line, index) {
    let start = index;
    while (start && line[start - 1] === '\\') start--;
    return (index - start) % 2 !== 0;
  }

  function internalApostrophe(line, index) {
    return /['’]/u.test(line[index]) && letter.test(previousChar(line, index)) &&
      letter.test(nextChar(line, index + 1));
  }

  function quoteEnd(line, start, close, escapedDelimiter) {
    for (let i = start + 1; i < line.length; i++) {
      if (line[i] === close && escaped(line, i) === escapedDelimiter &&
          !internalApostrophe(line, i)) return i + 1;
    }
    return line.length;
  }

  function codeEnd(line, start) {
    let end = start;
    while (line[end] === '`') end++;
    const width = end - start;
    for (let i = end; i < line.length; i++) {
      if (line[i] !== '`') continue;
      let stop = i;
      while (line[stop] === '`') stop++;
      if (stop - i === width) return stop;
      i = stop - 1;
    }
    return line.length;
  }

  function linkEnd(line, start) {
    const open = line[start];
    const close = open === '(' ? ')' : ']';
    let depth = 1;
    for (let i = start + 1; i < line.length; i++) {
      if (line[i] === open && !escaped(line, i)) depth++;
      if (line[i] === close && !escaped(line, i) && --depth === 0) return i + 1;
    }
    return line.length;
  }

  // Protect literals including incomplete quote or code spans. Paths, URLs,
  // identifiers and numbers are protected as complete whitespace-delimited tokens.
  function protection(line) {
    const blocked = new Uint8Array(line.length);
    const quotes = new Map([
      ['"', '"'], ["'", "'"], ['“', '”'], ['‘', '’'], ['«', '»'], ['‹', '›'],
      ['„', '“'], ['‚', '‘'], ['「', '」'], ['『', '』']
    ]);
    const brackets = [];
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (!(char === '`' || char === '[' || char === ']' || char === '<' || quotes.has(char))) continue;
      let end = i;
      if (char === '`') end = codeEnd(line, i);
      else if (char === '[' && !escaped(line, i)) brackets.push(i);
      else if (char === ']' && brackets.length && !escaped(line, i)) {
        const start = brackets.pop();
        // Markdown links include nested labels and parentheses in a URL.
        if (line[i + 1] === '(' || line[i + 1] === '[') {
          end = linkEnd(line, i + 1);
          blocked.fill(1, start, end);
        }
      } else if (char === '<' && /[\p{L}/!?]/u.test(nextChar(line, i + 1))) {
        const close = line.indexOf('>', i + 1);
        end = close < 0 ? line.length : close + 1;
      } else if (quotes.has(char) && !internalApostrophe(line, i)) {
        // A trailing apostrophe can be a plural possessive in ordinary prose.
        if (char !== "'" || !letter.test(previousChar(line, i))) {
          end = quoteEnd(line, i, quotes.get(char), escaped(line, i));
        }
      }
      if (end > i) {
        blocked.fill(1, i, end);
        i = end - 1;
      }
    }
    for (const token of line.matchAll(/\S+/gu)) {
      const value = token[0];
      if (/[\p{N}_@\\]/u.test(value) || /\S\/\S|^\/\S|\S\/$/u.test(value) ||
          /[\p{L}\p{N}][.][\p{L}\p{N}]/u.test(value) ||
          /(?:https?:|ftp:|file:|mailto:|ssh:|tel:|urn:|www\.)/iu.test(value) ||
          /\p{Ll}\p{Lu}/u.test(value)) {
        blocked.fill(1, token.index, token.index + value.length);
      }
    }
    for (const whitespace of line.matchAll(/\s{2,}|[^\S ]/gu)) {
      blocked.fill(1, whitespace.index, whitespace.index + whitespace[0].length);
    }
    return blocked;
  }

  function sentenceStart(line, index, blocked) {
    if (!uppercase.test(nextChar(line, index))) return false;
    let end = index - 1;
    while (end >= 0 && white.test(line[end])) end--;
    if (end === index - 1 || end < 1 || blocked[end] || !/[.?!]/u.test(line[end])) return false;
    if (line[end] !== '.') return true;
    // Avoid initials, dotted identifiers, numbers and common abbreviations.
    let start = end - 1;
    while (start >= 0 && letter.test(line[start])) start--;
    const word = line.slice(start + 1, end);
    return word.length > 1 && (start < 0 || !/[.\p{N}]/u.test(line[start])) &&
      !/^(?:mr|mrs|ms|dr|prof|etc|vs|e\.g|i\.e|ex|cf|st|sr|jr)$/iu.test(word);
  }

  function matches(line) {
    if (typeof line !== 'string' || !line || /[\r\n]/u.test(line) ||
        /^(?: {4}|\t|\s*```|\s*~~~|\s*>)/u.test(line) ||
        /\b(?:verbatim|literally|exact wording|mot pour mot|literalmente)\b/iu.test(line)) return [];
    const mark = /^ {0,3}(?:(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)?/u.exec(line)[0];
    const body = line.slice(mark.length);
    if (!body || /^[\s>`]/u.test(body) ||
        /^(?:📦|≡(?:\s|$)|(?:[∀∃¬Δ±§⊂]|data|données|include|exclude|require|inclure|exclure|exiger)\s*[:：])/iu.test(body)) return [];
    const bodyEnd = line.trimEnd().length;
    const blocked = protection(line);
    const found = [];
    for (let start = mark.length; start < bodyEnd; start++) {
      if (blocked[start] || lexical.test(previousChar(line, start))) continue;
      let node = root;
      for (let end = start; end < bodyEnd && !blocked[end]; end++) {
        node = node.next.get(line[end]);
        if (!node) break;
        if (!node.rules.length) continue;
        const stop = end + 1;
        const following = nextChar(line, stop);
        // A source ending in punctuation (e.g. "Output:") may touch its
        // payload, but a word may never match inside another word or ID.
        if (lexical.test(previousChar(line, stop)) && lexical.test(following)) continue;
        for (const rule of node.rules) {
          const atStart = start === mark.length || sentenceStart(line, start, blocked);
          const atEnd = stop === bodyEnd || terminal.test(line.slice(stop, bodyEnd)) ||
            (terminal.test(previousChar(line,stop)) && white.test(following));
          if (rule.position === 'whole' && (!atStart || !atEnd)) continue;
          if (rule.position === 'prefix' && !atStart) continue;
          if (line.slice(start, stop) !== rule.target) found.push({...rule, start, stop});
        }
      }
    }
    return found;
  }

  function select(line, found) {
    // Weighted interval scheduling: maximize measured rule savings across
    // disjoint spans instead of always selecting the longest phrase.
    const sorted=[...found].sort((a,b)=>a.stop-b.stop || a.start-b.start || a.order-b.order);
    const best=[{cost:0,chars:0}];
    const take=[];
    const previous=[];
    for (let i=0;i<sorted.length;i++) {
      const match=sorted[i];
      let lo=0,hi=i;
      while (lo<hi) {
        const mid=Math.floor((lo+hi)/2);
        if (sorted[mid].stop<=match.start) lo=mid+1; else hi=mid;
      }
      previous[i]=lo;
      const score={cost:best[lo].cost+match.cost,
        chars:best[lo].chars+match.stop-match.start-match.target.length};
      const prior=best[i];
      take[i]=score.cost>prior.cost || (score.cost===prior.cost && score.chars>prior.chars);
      best.push(take[i]?score:prior);
    }
    const result=[];
    for(let i=sorted.length;i>0;) {
      if (take[i-1]) {result.push(sorted[i-1]);i=previous[i-1];}
      else i--;
    }
    return result.reverse();
  }

  function replace(line, found) {
    let result = '';
    let offset = 0;
    for (const match of found) {
      result += line.slice(offset, match.start) + match.target;
      offset = match.stop;
    }
    return result + line.slice(offset);
  }

  function compress(line) {
    const found = matches(line);
    return found.length ? replace(line, select(line, found)) : line;
  }

  function candidates(line) {
    const found = matches(line);
    if (!found.length) return [line];
    const selected = select(line, found);
    const distinct = new Set([line, replace(line, selected)]);
    const spans = new Set(selected.map(match => `${match.start}:${match.stop}`));
    // Bound candidate materialization for long prose. Typical benchmark lines
    // include individual alternatives for the same non-overlapping spans.
    for (const match of found) {
      if (distinct.size >= 64) break;
      if (spans.has(`${match.start}:${match.stop}`)) distinct.add(replace(line, [match]));
    }
    return [...distinct];
  }

  return {compress, candidates};
})();

if (typeof module !== 'undefined') module.exports = LIFE_DENSE;
else globalThis.LIFE_DENSE = LIFE_DENSE;
