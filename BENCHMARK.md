# Reproducing the LIFE benchmark

Use Node.js 20+, Python 3.10+ and a dedicated Python environment. Only the offline benchmark needs a tokenizer.

## Data sources

- [VoltAgent, revision bb1ae62](https://github.com/VoltAgent/awesome-claude-code-subagents/tree/bb1ae62123a2025aa66124393cca74157f5e15ac), [MIT license](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/LICENSE). We extracted 658 numbered instructions under “When invoked” and values from “query” fields. These are templates, not production conversations.
- [Databricks Dolly 15k](https://huggingface.co/datasets/databricks/databricks-dolly-15k), Databricks, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The script uses the instruction field of 15,011 records. No full dataset is included. The JSONL SHA-256 is `2df9083338b4abd6bceb5635764dab5d833b393b55759dffb0959b6fcbf794ec`.
- [Emoji 18.0](https://www.unicode.org/Public/18.0.0/emoji/emoji-test.txt) and [CLDR](https://github.com/unicode-org/cldr/tree/a08ef0b1fb92a1347b63ebeebc4e12f26ab1cdb4), [Unicode License v3](plugins/life/LICENSE-Unicode.txt). We include fully qualified emoji and components. Display support depends on the platform.

## Run from the repository root

```sh
python -m pip install -r tools/requirements.txt
git clone https://github.com/VoltAgent/awesome-claude-code-subagents.git .cache/agents
git -C .cache/agents checkout bb1ae62123a2025aa66124393cca74157f5e15ac
curl -L https://huggingface.co/datasets/databricks/databricks-dolly-15k/resolve/main/databricks-dolly-15k.jsonl -o .cache/dolly.jsonl
python tools/emoji.py .cache .cache/dolly.jsonl
python tools/stats.py .cache/agents .cache/dolly.jsonl
node tools/demo.cjs
node --test test/life.test.cjs
```

The scripts refresh the vocabulary, rules, report and offline demo. The first run downloads the o200k_base vocabulary. Counting runs locally.

## Method

1. Hold out records where SHA-256 modulo 5 equals zero. The split key is the relative template file path for VoltAgent and instruction text for Dolly. Two held-out Dolly records fall outside the nonempty 2,048-byte input scope.
2. Count recurring trigrams and candidate occurrences in 12,491 calibration examples. The [core rules](tools/labels.tsv) and [extension tables](tools/themes) are curated. Each candidate must reduce the isolated token count. Prefix probes test actual matches plus five controlled suffixes, with additional tests for full-width colons. Plain ASCII prefixes without a trailing period or colon require three observations. Internal rules require at least five matches and a positive total gain.
3. The extension rules expand coverage on structured requests. They had zero exact hits in this calibration split. Tests with constructed prompts cannot establish real-world frequency. See the per-rule counts in [stats.json](stats.json). The 750 controlled trials are reported separately from the external evaluation.
4. Each emoji row records the glyph, French and English names, group, three isolated token costs and English label frequency over one to five words in Dolly’s calibration split. A name can be ambiguous. Token costs depend on context.
5. The JavaScript converter processes every evaluation message. Reduction equals `100 × (1 − total after / total before)`. 54 of 145 VoltAgent instructions and 402 of 3,031 Dolly instructions became shorter. The remainder cost the same. The 13 demonstration files are illustrative. Their counts exclude final line breaks.

The public datasets informed candidate design before splitting. This is an internal evaluation, not independent validation. We have not measured answer quality, total cost or semantic fidelity on live sessions. The default converter can mix compact English labels with the source language. Use structural mode when wording must stay unchanged.

To calibrate locally, supply a third argument to `tools/stats.py` with a JSONL file containing a string field named `message`. Only candidate counts appear under `local`. Keep the source and sensitive aggregate results private.
