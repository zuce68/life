const {test} = require('node:test');
const assert = require('node:assert/strict');
const {convert} = require('../plugins/life/life.js');
const {prefix,inline} = require('../plugins/life/library.js');
const stats = require('../stats.json');

for (const topic of ['dev','office','everyday','coding','general']) {
  for (const [i,{input,keep}] of require('./'+topic+'.json').entries()) {
    test(topic+' preserves constraints '+(i+1),()=>{
      const packet=convert(input);
      assert.ok(packet.message.includes(keep),packet.message);
      assert.equal(packet.readable,input);
    });
  }
}
test('every activated prefix keeps an arbitrary literal suffix',()=>{
  const suffix=' !≠ -42.031 مосква 漢字 🐕 e\u0301 ./src/a.b';
  for(const [src,dst] of Object.entries(prefix)){
    const packet=convert(src+suffix);
    assert.equal(packet.message,dst+suffix,src);
    assert.equal(packet.readable,src+suffix);
  }
  assert.equal(Object.keys(prefix).length+Object.keys(inline).length,stats.active);
  for(const rule of stats.rules.filter(r=>r.active)) assert.ok(rule.tokens>rule.converted);
});
test('universal mode preserves all scripts and collapses only exact repeats',()=>{
  for (const text of ['तेज़ जाँच','비밀번호를 변경하지 마세요','لا تعدّل الملف','日本語の文章','אין למחוק','ข้อมูลภาษาไทย','მონაცემები','écriture','🎨🐈🐕','Aucune action.']) {
    const input=Array(4).fill(text).join('\n');
    const packet=convert(input,{universal:true});
    assert.equal(packet.message,'×4 '+text);
    assert.equal(packet.readable,input);
  }
  for(const text of ['Do not modify any files.','数据不变','Goal: x','e\u0301 ≠ é','A\na\nA','~~~\n123456789012\n123456789012\n123456789012\n~~~'])
    assert.equal(convert(text,{universal:true}).message,text);
});
test('language-neutral filters preserve original Unicode and exclude negatives',()=>{
  const r=convert('検証\n∀：職員\n∃: صالح\n¬: 不可\n📦\n職員 صالح\n職員 صالح 不可\nصالح',{universal:true});
  assert.equal(r.kept,1);
  assert.match(r.message,/職員 صالح/);
  assert.doesNotMatch(r.message,/不可/);
});
test('matrix replays exact keys, nulls, strings and numeric values',()=>{
  const a=[{都市:'दिली',時間_ms:0,ok:true},{都市:'مدينة',時間_ms:12.3,ok:null}];
  const r=convert('≡ '+JSON.stringify(a));
  assert.ok(r.message.startsWith('≡'));
  const [cols,...rows]=JSON.parse(r.message.slice(1));
  assert.deepEqual(rows.map(row=>Object.fromEntries(cols.map((c,i)=>[c,row[i]]))),a);
  for (const data of ['[{"x":1},{"z":2}]','[{"x":9007199254740993},{"x":2}]','[{"x":1,"x":2},{"x":2}]','[{},{}]'])
    assert.throws(()=>convert('≡ '+data));
});
test('operator matching works without a space after the full-width colon',()=>{
  assert.equal(convert('小于或等于：12').message,'≤ 12');
  assert.equal(convert('أكبر من أو يساوي: 7').message,'≥ 7');
});
