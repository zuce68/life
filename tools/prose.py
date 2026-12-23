"""Run after stats.py with the same two arguments. Uses no external service."""
from stats import root, split, load, count, Path, json, subprocess, sys
import re

def run(inputs, mode):
    program = """const {convert,expand}=require('./plugins/life/life.js');
    const inputs=JSON.parse(require('fs').readFileSync(0,'utf8'));
    const mode=process.argv[1];
    process.stdout.write(JSON.stringify(inputs.map(s=>{
      const r=convert(s,{[mode]:true});
      if(r.readable!==s.replace(/\\r\\n/g,'\\n') && mode!=='exact') throw Error('Readback mismatch');
      if(mode==='exact' && expand(r.message)!==s) throw Error('Round trip failed');
      return r.message;
    })));"""
    out=json.loads(subprocess.check_output(['node','-e',program,mode],cwd=root,input=json.dumps(inputs).encode()))
    before=list(map(count,inputs))
    after=list(map(count,out))
    anchors=r"(?i)\d+(?:[.,:]\d+)*|\b(?:no|never|not|without|only|except|unless|must|cannot|sans|ne|aucune|sin|nunca)\b"
    return dict(n=len(inputs),before=sum(before),after=sum(after),
                smaller=sum(a<b for a,b in zip(after,before)),larger=sum(a>b for a,b in zip(after,before)),
                anchor_changes=None if mode=='exact' else sum(re.findall(anchors,x.lower())!=re.findall(anchors,y.lower()) for x,y in zip(inputs,out)))

daily=[json.loads(line)['instruction'] for line in Path(sys.argv[2]).read_text(encoding='utf8').splitlines()]
valid=lambda s: split(s)=='test' and s.strip() and len(s.encode())<=2048
data={'dolly':[s for s in daily if valid(s)],
      'dolly_after_5000':[s for s in daily[5000:] if valid(s)],
      'volt':[s for part,s in load(Path(sys.argv[1])) if part=='test'],
      'authored':json.loads((root/'test/prose.json').read_text(encoding='utf8'))}
results={k:{m:run(v,m) for m in ['default','brief']} for k,v in data.items()}
results['reuse']=run([(root/'test/reuse.txt').read_text(encoding='utf8').rstrip()],'exact')
(root/'prose.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf8')
print(json.dumps(results))
