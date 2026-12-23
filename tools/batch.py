"""Cost-aware local batch transport. Requires tools/requirements.txt."""
from stats import json, root, sys, count, subprocess
from collections import Counter
import re

def compact(obj):
    return json.dumps(obj,ensure_ascii=False,separators=(',',':'))

def choose(messages):
    if not isinstance(messages,list) or not all(isinstance(s,str) for s in messages):
        raise ValueError('Expected an array of strings')
    raw=compact(dict(messages=messages))
    encoded=subprocess.check_output(['node','plugins/life/shared.cjs','batch'],cwd=root,
        input=compact(messages).encode()).decode()
    packet=json.loads(encoded)
    intro,table=packet['legend'].split('\n',1)
    vocab=json.loads(table)
    # Keep only aliases likely to repay their own dictionary entry in this batch.
    symbols=Counter(''.join(packet['messages']))
    scores={k:symbols[k]*(count(v)-count(k))-count(compact({k:v}))+1 for k,v in vocab.items()}
    candidates=[raw,encoded]
    for threshold in (0,2,6):
        kept={k:v for k,v in vocab.items() if scores[k]>threshold}
        if not kept: continue
        def partial(m):
            c=m.group()
            return c if c in kept else vocab.get(c,c)
        converted=[re.sub(r'\\[\s\S]|[\s\S]',partial,s) for s in packet['messages']]
        def decode(m):
            c=m.group()
            return c[1:] if c.startswith('\\') else kept.get(c,c)
        if any(re.sub(r'\\[\s\S]|[\s\S]',decode,s)!=x for s,x in zip(converted,messages)):
            raise ValueError('Round trip failed')
        candidates.append(compact(dict(legend=intro+'\n'+compact(kept),messages=converted)))
    return raw,min(candidates,key=count)

if __name__=='__main__':
    raw,best=choose(json.load(sys.stdin.buffer))
    print(f'o200k_base {count(raw)} -> {count(best)}',file=sys.stderr)
    sys.stdout.buffer.write(best.encode())
