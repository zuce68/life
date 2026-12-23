"""Build the LIFE dictionary and evaluate the actual JS converter offline."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tiktoken

root = Path(__file__).resolve().parents[1]
enc = tiktoken.get_encoding('o200k_base')
def count(s):
    return len(enc.encode_ordinary(s))

def split(name):
    return 'test' if int(hashlib.sha256(name.encode()).hexdigest(), 16) % 5 == 0 else 'train'

def load(folder):
    for p in sorted(folder.glob('categories/*/*.md')):
        if p.name == 'README.md':
            continue
        s = p.read_text(encoding='utf8')
        part = split(p.relative_to(folder).as_posix())
        for q in re.findall(r'"query":\s*"([^"]+)', s):
            yield part, q
        for group in re.findall(r'(?im)^When invoked:\s*((?:\d+\. [^\n]+\n?)+)', s):
            for line in group.splitlines():
                yield part, re.sub(r'^\d+\. ', '', line)

def measure(texts):
    program = """const {convert}=require('./plugins/life/life.js');
    const inputs=JSON.parse(require('fs').readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(inputs.map(x=>convert(x).message)));"""
    out = subprocess.check_output(['node', '-e', program], cwd=root,
                                  input=json.dumps(texts).encode())
    before = list(map(count, texts))
    after = list(map(count, json.loads(out)))
    return dict(n=len(before), before=sum(before), after=sum(after),
                smaller=sum(b>a for b,a in zip(before, after)),
                larger=sum(b<a for b,a in zip(before, after)))

def main():
    dataset = list(load(Path(sys.argv[1])))
    daily = [json.loads(l)['instruction'] for l in Path(sys.argv[2]).read_text(encoding='utf8').splitlines()]
    everyday = [x for x in daily if split(x)=='test']
    train = [s for s in daily if split(s)=='train'] + [s for part,s in dataset if part == 'train']
    test = [s for part,s in dataset if part == 'test']
    assert train and test, 'Supply a checkout of the reference corpus'
    labels = []
    themes = {}
    sources = [root/'tools/labels.tsv', *sorted((root/'tools/themes').glob('*.tsv'))]
    for source in sources:
        for line in source.read_text(encoding='utf8').splitlines():
            target, *phrases = line.split('\t')
            if not target or not phrases:
                raise ValueError(f'Invalid row in {source.name}: {line}')
            for src in phrases:
                if not src or src in themes or src.strip() != src:
                    raise ValueError(f'Duplicate or invalid prefix in {source.name}: {src}')
                themes[src] = source.stem
                labels.append((src,target))
    # Keep any user-provided sample private. Only aggregate candidate counts leave memory.
    extra = []
    if len(sys.argv) > 3:
        extra = [json.loads(s)['message'] for s in Path(sys.argv[3]).read_text(encoding='utf8').splitlines()]
    stats = []
    rules = {}
    for src, dst in labels:
        def hits(samples):
            return [x for x in samples if x == src or x.startswith(src+' ')]
        real = hits(train)
        local = hits(extra)
        # Controlled probes measure tokenizer cost, never counted as observations.
        probes = [src+' '+s for s in ('API', 'src/main.ts', '42', 'étape 2', 'résultat attendu')]
        trials = real + local + probes
        delta = [count(s)-count(dst+s[len(src):]) for s in trials]
        if src.endswith('：'):
            delta.extend(count(src+s)-count(dst+' '+s) for s in ('10','東京','한글','条件'))
        eligible = (themes[src] in {'coding','general','requests'} or len(real)+len(local) >= 3
                    or src.endswith((':', '.')) or not dst.isascii() or not src.isascii())
        active = eligible and min(delta) >= 0 and sum(delta) > 0 and count(src) > count(dst)
        if active:
            rules[src] = dst
        stats.append(dict(source=src, life=dst, theme=themes[src], train=len(real), local=len(local),
                          tokens=count(src), converted=count(dst), active=active))
    # Recurrent internal phrases from the same training set. Match prose only.
    inline = {}
    for src,dst in [('context needed:', 'ctx?'), ('context required:', 'ctx?'),
                    ('performance requirements', 'perf requirements'),
                    ('best practices', 'best practices'), ('and deployment', '& deployment')]:
        matches = [s for s in train if ' '+src+' ' in s]
        delta = sum(count(s)-count(s.replace(' '+src+' ', ' '+dst+' ')) for s in matches)
        active = len(matches) >= 5 and delta > 0 and count(src)>count(dst)
        if active:
            inline[src] = dst
        stats.append(dict(source=src,life=dst,theme='labels',train=len(matches),local=0,
                          tokens=count(src),converted=count(dst),active=active))
    table = json.dumps(dict(prefix=rules, inline=inline),ensure_ascii=False,indent=2)
    (root/'plugins/life/library.js').write_text(
        "// Generated by tools/stats.py\nconst LIFE_LIBRARY = "+table+
        ";\nif (typeof module !== 'undefined') module.exports = LIFE_LIBRARY;\n", encoding='utf8')
    freq = Counter(' '.join(t.split()[i:i+3]) for t in train for i in range(len(t.split())-2))
    controlled = ['Task: Audit.\n'+s+' '+test[i%len(test)] for i,(s,_) in enumerate(labels)]
    examples = {f.stem:f.read_text(encoding='utf8').rstrip() for f in sorted((root/'examples').glob('*.txt'))}
    program = """const {convert,symbols}=require('./plugins/life/life.js');
    const inputs=JSON.parse(require('fs').readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(inputs.map(x=>{const r=convert(x);
        return [r.message,symbols(r.message)]})));"""
    output = json.loads(subprocess.check_output(['node','-e',program],cwd=root,
        input=json.dumps(list(examples.values())).encode()))
    measurements = {}
    for (name,src),(shortened,icons) in zip(examples.items(),output):
        measurements[name] = dict(before=count(src),after=count(shortened),compact=shortened,
                                  preview=icons,preview_tokens=count(icons))
    demo = examples['demo']
    short = [s for s in everyday if len(s.encode())<=2048 and s.strip()]
    by_theme = {}
    for theme in sorted(set(themes.values())):
        rows = [r for r in stats if r['theme']==theme]
        by_theme[theme] = dict(candidates=len(rows), active=sum(r['active'] for r in rows),
                               observed=sum(r['train']>0 for r in rows))
    tasks = json.loads((root/'test/requests.json').read_text(encoding='utf8'))
    report = dict(requests=dict(coding=measure(tasks[:12]),general=measure(tasks[12:])),
                  themes=by_theme, examples=measurements,daily=measure(short), daily_excluded=len(everyday)-len(short), agent_total=len(dataset), daily_total=len(daily), encoding=enc.name, training=len(train), held_out=measure(test),
                  controlled=measure(controlled), demo=measure([demo]),
                  active=len(rules)+len(inline), candidates=len(stats),
                  top_trigrams=freq.most_common(15), rules=stats)
    (root/'stats.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(json.dumps({k:v for k,v in report.items() if k not in ('rules','top_trigrams','examples')}))

if __name__ == '__main__':
    main()
