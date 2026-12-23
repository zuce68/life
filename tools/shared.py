"""Learn and measure a shared vocabulary, using training rows only."""
from stats import root, split, load, count, Path, json, subprocess, sys, enc, re
from collections import defaultdict

def learn(train):
    candidates=defaultdict(list)
    for i,s in enumerate(train):
        words=list(re.finditer(r"[A-Za-z0-9][A-Za-z0-9'.,:?-]*",s))
        for j,w in enumerate(words):
            for end in words[j+1:j+10]:
                a,b=w.start(),end.end()
                if b-a>100: break
                if a and s[a-1]==' ': a-=1
                phrase=s[a:b]
                if re.fullmatch(r"[A-Za-z '.,:?-]+",phrase):
                    candidates[phrase].append((i,a,b))
    chars=[chr(n) for n in range(0x2190,0x2c00) if count(chr(n))==1]
    chars+=[chr(n) for n in range(0x4e00,0x5200) if count(chr(n))==1]
    vocab={}
    used=[set() for _ in train]
    pool={p:rows for p,rows in candidates.items() if len(rows)>=6}
    weights={p:count(p)-1 for p in pool}
    for symbol in chars[:128]:
        choice=max(pool,key=lambda p:weights[p]*len(pool[p]))
        if weights[choice]*len(pool[choice])<8: break
        vocab[symbol]=choice
        for i,a,b in pool.pop(choice): used[i].update(range(a,b))
        pool={p:[(i,a,b) for i,a,b in rows if not any(j in used[i] for j in range(a,b))]
              for p,rows in pool.items() if len(rows)>=4}
        if not pool: break
    return vocab

def main():
    daily=[json.loads(line)['instruction'] for line in Path(sys.argv[2]).read_text(encoding='utf8').splitlines()]
    agents=list(load(Path(sys.argv[1])))
    train=[x for x in daily if split(x)=='train']+[s for part,s in agents if part=='train']
    table=learn(train)
    folder=root/'plugins/life'
    (folder/'v1.json').write_text(json.dumps(table,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    data={'dolly':[x for x in daily if split(x)=='test' and x.strip() and len(x.encode())<=2048],
          'volt':[s for part,s in agents if part=='test']}
    results={'entries':len(table),'encoding':enc.name}
    for name,texts in data.items():
        program="""const c=require('./plugins/life/shared.cjs');
        const inputs=JSON.parse(require('fs').readFileSync(0,'utf8'));
        const outputs=inputs.map(x=>c.pack(x));
        if(outputs.some((x,i)=>c.unpack(x)!==inputs[i])) throw Error('Mismatch');
        process.stdout.write(JSON.stringify([c.legend,outputs,c.subset(outputs)]));"""
        legend,out,subset=json.loads(subprocess.check_output(['node','-e',program],cwd=root,input=json.dumps(texts).encode()))
        results['legend']=count(legend)
        a,b=list(map(count,texts)),list(map(count,out))
        results[name]=dict(n=len(a),before=sum(a),after=sum(b),with_legend=sum(b)+count(legend),with_subset=sum(b)+count(subset),
            shorter=sum(x>y for x,y in zip(a,b)),longer=sum(x<y for x,y in zip(a,b)),restored=len(out))
    from batch import choose
    for name,texts in data.items():
        batches={}
        for n in (50,250,len(texts)):
            if n>len(texts): continue
            pairs=[choose(texts[i:i+n]) for i in range(0,len(texts),n)]
            batches[n]=dict(original=sum(count(x) for x,y in pairs),selected=sum(count(y) for x,y in pairs),
                            compressed=sum(x!=y for x,y in pairs),total=len(pairs))
        results[name]['batches']=batches
    print(results)
    (root/'shared.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf8')

if __name__=='__main__': main()
