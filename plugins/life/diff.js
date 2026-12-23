'use strict';

// Extract review excerpts for the browser and Node. Never apply them as patches.
const LIFE_DIFF = (() => {
  const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: .*)?$/;
  const metadata = /^(?:index [\da-f]+\.\.[\da-f]+(?: [0-7]{6})?|(?:old|new|new file|deleted file) mode [0-7]{6}|(?:dis)?similarity index \d+%|(?:rename|copy) (?:from|to) .+)$/;

  function select(text, terms) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('Provide a unified diff.');
    if (new TextEncoder().encode(text).length > 4 * 1024 * 1024)
      throw new Error('Diff exceeds 4 MiB. Filter at the source.');
    if (/\0|^(?:GIT binary patch|Binary files .+ differ)/m.test(text))
      throw new Error('Binary diffs are unsupported.');
    if (!Array.isArray(terms) || !terms.length || terms.length > 16 ||
        [...terms].some(t => typeof t !== 'string' || !t.trim() || t.length > 128 || /[\r\n\0]/.test(t)))
      throw new Error('Provide 1–16 non-empty, single-line literal terms of up to 128 characters each.');

    const matches = line => terms.some(term => line.includes(term));
    const lines = text.replace(/\r?\n$/, '').split('\n');
    let i = 0, filesOmitted = 0, hunksOmitted = 0;
    const output = [];
    const current = () => (lines[i] ?? '').replace(/\r$/, '');
    const invalid = () => { throw new Error('Malformed or unsupported unified diff at line ' + (i+1) + '.'); };
    function path(prefix) {
      const line = current();
      const name = line.slice(4).split('\t', 1)[0];
      if (!line.startsWith(prefix) || !name.trim()) invalid();
      i++;
      return name;
    }

    while (i < lines.length) {
      if (/^diff --git \S.* \S/.test(current())) {
        i++;
        while (metadata.test(current())) i++;
      }
      const header = i;
      const before = path('--- ');
      const after = path('+++ ');
      const keepFile = matches(before) || matches(after);
      let kept = false, oldEnd = 0, newEnd = 0;
      do {
        const start = i;
        const range = hunk.exec(current());
        if (!range) invalid();
        const [, oldAt, oldCount = '1', newAt, newCount = '1'] = range;
        let oldLeft = Number(oldCount), newLeft = Number(newCount);
        // A zero-length range starts immediately after the numbered line.
        const oldStart = Number(oldAt) - (oldLeft ? 1 : 0);
        const newStart = Number(newAt) - (newLeft ? 1 : 0);
        if (oldStart < oldEnd || newStart < newEnd) invalid();
        oldEnd = oldStart + oldLeft;
        newEnd = newStart + newLeft;
        if (!Number.isSafeInteger(oldEnd) || !Number.isSafeInteger(newEnd)) invalid();
        if ((before === '/dev/null' && oldEnd) || (after === '/dev/null' && newEnd)) invalid();
        let keep = keepFile || matches(current()), changed = false;
        i++;
        // Consume declared counts so code beginning with --- or +++ stays code.
        while (oldLeft || newLeft) {
          const line = current();
          const sign = line[0];
          if (sign !== ' ' && sign !== '-' && sign !== '+') invalid();
          if (sign !== '+') oldLeft--;
          if (sign !== '-') newLeft--;
          if (oldLeft < 0 || newLeft < 0) invalid();
          changed ||= sign !== ' ';
          keep ||= matches(line);
          i++;
          if (current() === '\\ No newline at end of file') {
            if ((sign !== '+' && oldLeft) || (sign !== '-' && newLeft)) invalid();
            i++;
          }
        }
        if (!changed) invalid();
        if (keep) {
          if (!kept) output.push(lines[header], lines[header+1]);
          output.push(lines.slice(start, i).join('\n'));
          kept = true;
        } else hunksOmitted++;
      } while (current().startsWith('@@'));
      if (!kept) filesOmitted++;
    }
    if (!output.length) throw new Error('No matching diff hunks.');
    const count = (n, name) => n + ' ' + name + (n === 1 ? '' : 's');
    const summary = '[omitted ' + count(filesOmitted, 'file') + ', ' + count(hunksOmitted, 'hunk') + ']';
    return summary + '\n' + output.join('\n').replace(/\r$/, '');
  }
  return {select};
})();

if (typeof module !== 'undefined') module.exports = LIFE_DIFF;
