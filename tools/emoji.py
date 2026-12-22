"""Rebuild the bilingual emoji vocabulary with training frequencies and token costs."""
from pathlib import Path
from collections import Counter
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from stats import root, count, split

urls = {
    "emoji-test.txt": "https://www.unicode.org/Public/18.0.0/emoji/emoji-test.txt",
    "LICENSE-Unicode.txt": "https://www.unicode.org/license.txt",
    "annotations-fr.xml": "https://raw.githubusercontent.com/unicode-org/cldr/a08ef0b1fb92a1347b63ebeebc4e12f26ab1cdb4/common/annotations/fr.xml",
    "annotations-en.xml": "https://raw.githubusercontent.com/unicode-org/cldr/a08ef0b1fb92a1347b63ebeebc4e12f26ab1cdb4/common/annotations/en.xml",
    "annotationsDerived-fr.xml": "https://raw.githubusercontent.com/unicode-org/cldr/a08ef0b1fb92a1347b63ebeebc4e12f26ab1cdb4/common/annotationsDerived/fr.xml",
    "annotationsDerived-en.xml": "https://raw.githubusercontent.com/unicode-org/cldr/a08ef0b1fb92a1347b63ebeebc4e12f26ab1cdb4/common/annotationsDerived/en.xml"
}

def build(cache, dolly):
    cache.mkdir(parents=True, exist_ok=True)
    for name,url in urls.items():
        if not (cache/name).exists():
            urllib.request.urlretrieve(url, cache/name)
    vocab = {}
    for lang in ('fr','en'):
        for file in ('annotations','annotationsDerived'):
            tree = ET.parse(cache/f'{file}-{lang}.xml')
            for item in tree.findall('.//annotation[@type="tts"]'):
                if item.text and item.text != '↑↑↑':
                    vocab[item.get('cp').replace('\ufe0f',''),lang] = item.text
    rows = []
    for line in (cache/'emoji-test.txt').read_text(encoding='utf8').splitlines():
        if line.startswith('# group: '):
            group = line[9:]
        if not re.search(r'; (fully-qualified|component)\s+#',line):
            continue
        icon,version,name = line.split(' # ',1)[1].split(' ',2)
        key = icon.replace('\ufe0f','')
        rows.append([icon, vocab.get((key,'fr'),''), vocab.get((key,'en'),name), group])
    # Exact English label occurrences in the training split, up to 5 words.
    freq = Counter()
    for line in dolly.read_text(encoding='utf8').splitlines():
        text = json.loads(line)['instruction']
        if split(text) != 'train':
            continue
        words = re.findall(r"[\w'-]+", text.lower())
        for n in range(1,6):
            freq.update(' '.join(words[i:i+n]) for i in range(len(words)-n+1))
    for row in rows:
        icon,fr,en,_ = row
        row.extend([count(icon), count(fr), count(en), freq[en.lower()]])
    path = root/'plugins/life'
    (path/'LICENSE-Unicode.txt').write_bytes((cache/'LICENSE-Unicode.txt').read_bytes())
    payload = ',\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in rows)
    (path/'emoji.js').write_text("// Unicode 18.0, see LICENSE-Unicode.txt\nconst EMOJI = [\n"+
        payload+"\n];\nif (typeof module !== 'undefined') module.exports = EMOJI;\n",encoding='utf8')
    print(len(rows), 'entries;',sum(not r[1] for r in rows),'missing FR',len(set(r[0] for r in rows)))

if __name__ == '__main__':
    build(Path(sys.argv[1]),Path(sys.argv[2]))
