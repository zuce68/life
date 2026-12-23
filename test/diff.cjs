'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {select} = require('../plugins/life/diff.js');

const git = 'diff --git a/lib/a.ts b/lib/a.ts\nindex abc1234..def5678 100644\n';
const paths = '--- a/lib/a.ts\n+++ b/lib/a.ts';
const first = '@@ -1,3 +1,3 @@ function entrée()\n // context\n-\told  \n+\tnew  \n }';
const second = '@@ -30 +30 @@\n-hello\n+world';
const other = '--- /dev/null\n+++ b/other file\n@@ -0,0 +1,2 @@\n+早上好\n+🚲';
const patch = git + [paths, first, second, other, ''].join('\n');

test('one literal match anywhere in a hunk retains the whole hunk verbatim', () => {
  for (const term of ['entrée()', '// context', '-\told', 'new  ']) {
    assert.equal(select(patch, [term]), ['[omitted 1 file, 2 hunks]', paths, first].join('\n'));
  }
});

test('OR over case-sensitive terms and both paths preserves source order', () => {
  for (const path of ['a/lib/a.ts', 'b/lib/a.ts']) {
    assert.equal(select(patch, ['🚲', path, 'hello']),
      ['[omitted 0 files, 0 hunks]', paths, first, second, other].join('\n'));
  }
  assert.equal(select(patch, ['other file', 'OLD', 'world']),
    ['[omitted 0 files, 1 hunk]', paths, second, other].join('\n'));
  for (const term of ['OLD', '.*', 'abc1234', 'oldnew', 'helloworld']) {
    assert.throws(() => select(patch, [term]), /No matching/);
  }
});

test('plain diff paths exclude timestamps, and CRLF, markers and header-like code survive', () => {
  const raw = ['--- old\t2026-01-01', '+++ new\t2026-01-02', '@@ -1 +1 @@',
    '--- value', '\\ No newline at end of file', '+++ value', '\\ No newline at end of file'].join('\r\n');
  assert.equal(select(raw + '\r\n', ['+++ value']), '[omitted 0 files, 0 hunks]\n' + raw);
  assert.throws(() => select(raw, ['2026']), /No matching/);
});

test('creation and deletion support omitted singleton counts and zero ranges', () => {
  const deleted = '--- a/file\n+++ /dev/null\n@@ -1 +0,0 @@\n-gone';
  const input = 'diff --git a/file b/file\ndeleted file mode 100644\n' + deleted + '\n' + other;
  assert.equal(select(input, ['gone']), '[omitted 1 file, 1 hunk]\n' + deleted);
  assert.equal(select(input, ['早上好']), '[omitted 1 file, 1 hunk]\n' + other);
});

test('invalid input, binary data and empty terms are rejected', () => {
  for (const input of ['', null, {}, 'x'.repeat(4 * 1024 * 1024 + 1)]) {
    assert.throws(() => select(input, ['x']), /unified diff|4 MiB/);
  }
  for (const input of ['GIT binary patch\nliteral 5', 'Binary files a/foo and b/foo differ', '+\0']) {
    assert.throws(() => select(patch + input, ['hello']), /Binary/);
  }
  for (const terms of [[], null, 'x', [0], [' '], ['old\n+new'], ['x'.repeat(129)], Array(17).fill('old')]) {
    assert.throws(() => select(patch, terms), /literal terms/);
  }
});

test('the entire diff must validate, including omitted hunks or files', () => {
  const prefix = [paths, first, ''].join('\n');
  for (const tail of ['unrelated', 'diff --cc example', '--- src', '--- \n+++ dest', paths,
    '@@@ -1 -1 +1 @@@', '@@ -1 +1 @@\n-a\n+b', '@@ -4 +4 @@\n context',
    '@@ -4 +4 @@\n-a', '@@ -4 +4 @@\n-a\n-b\n+c', '@@ -4 +4 @@\nempty',
    '@@ -4,2 +4 @@\n-a\n\\ No newline at end of file\n-b\n+c',
    '--- /dev/null\n+++ b/file\n@@ -1 +1 @@\n-x\n+y',
    '@@ -99999999999999999 +4 @@\n-a\n+b', '@@ -4 +4 @@\n-a\n+b\n+extra']) {
    assert.throws(() => select(prefix + tail, ['old']), /Malformed or unsupported/);
  }
});

test('the same classic script works without Node globals', () => {
  const source = fs.readFileSync(require.resolve('../plugins/life/diff.js'), 'utf8');
  const browser = vm.runInNewContext(source + '\nLIFE_DIFF', {TextEncoder});
  assert.equal(browser.select(patch, ['world']), select(patch, ['world']));
});
