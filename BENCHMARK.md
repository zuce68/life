# Reproducing the LIFE benchmark

Use Node.js 20+, Python 3.10+ and a dedicated Python environment. The offline benchmark and optional cost-aware batch selector use a tokenizer.

## Live coding session

**The two prepared messages shrank by 77.7%. The LIFE team used 45.7% more tokens across the session.** This is one paired run on [LIFE 0.5.0](https://github.com/zuce68/life/tree/834ad4cad8ecaca2677b97b3198d634e47877924). The difference depends on how the agents coordinated and which inputs hit the cache.

| Metric | Baseline | LIFE | Change |
| --- | ---: | ---: | ---: |
| Prepared messages, estimated with `o200k_base` | 3,141 | 702 | −77.7% |
| Input reported by Codex | 144,191 | 214,624 | +48.8% |
| Cached portion of input | 97,949 | 175,013 | +78.7% |
| Uncached input | 46,242 | 39,611 | −14.3% |
| Output | 4,887 | 2,549 | −47.8% |
| **Total input + output** | **149,078** | **217,173** | **+45.7%** |

[Download the six per-thread counters](benchmarks/include-session.csv). Each thread contributes its final cumulative usage once. Input includes cached tokens. Output includes reasoning tokens. The prepared message estimates are shown separately and never added to usage. These counts do not establish a price difference.

### What the agents did

Dense rejected `Review\nInclude: file paths and line numbers.` as a filter missing its data block. Each coordinator asked one agent for a fix and one for an independent review. The requested fix had to preserve real selectors, Classic mode and literal markers inside code fences.

Both teams used Codex CLI 0.167.0 with GPT-6.2 Sol at low reasoning effort. Each worker started with `fork_turns=none`. The two coordinators received the same source excerpt and task requirements. The baseline included the full test log in each assignment. A local runner passed those assignments through the installed LIFE gate before starting the LIFE coordinator. Dense rewrote instructions and three explicit filters kept the reproduction results. The prepared implementation message went from 1,576 to 357 tokens and the review message from 1,565 to 345. This tests advance filtering, with automatic hooks disabled in both sessions. It does not isolate the effect of Unicode substitutions.

The LIFE coordinator called `wait_agent` four times versus once. Its implementation agent sent three intermediate messages versus one. Each additional turn can process prior context again. The coordinator used 37,729 more tokens and the implementation agent used 31,615 more. The reviewer saved 1,249. A follow-up experiment should compare repeated runs with one final reply per worker and the same coordination schedule.

### Did the fixes work?

A separate Node.js runner applied each proposal to a separate copy of the source. Both passed all 72 existing tests and seven independent checks covering ordinary prose, real and fenced markers, invalid selectors and Classic behavior. The agents' new tests passed 4 of 5 on the baseline and 4 of 6 with LIFE. The failing tests supplied a selector without a task, so the parser raised `Missing task.` before reaching the intended assertion. Neither generated patch was merged.

### Accounting boundary

The paired run used 366,251 tokens across six threads. Two setup attempts consumed another 249,141 tokens. The first pair could not run the local command (101,414 tokens). In the second pair only one coordinator launched workers (147,727 tokens). These unequal attempts are excluded from the comparison. All benchmark runs together used **615,392 tokens**, excluding the surrounding chat, analysis of the results and publication.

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
2. Count recurring trigrams and exact candidate occurrences in 12,491 calibration examples. The [core rules](tools/labels.tsv) and [extension tables](tools/themes) are curated. Each candidate must reduce its isolated token count. Prefix probes test actual matches plus five controlled suffixes, with extra tests for full-width colons. Plain ASCII prefixes without a trailing period or colon need three observations unless they come from the curated coding, general or requests tables. Internal rules require at least five matches and a positive total gain.
3. The new tables target specific instructions. Only one of their 490 candidate prefixes had a direct hit on the calibration split. The 1,240 controlled trials and 24 in-house prompts are separate from the public evaluations. See the per-rule counts in [stats.json](stats.json). Raw frequency counts do not include case variants or Markdown list handling.
4. Each emoji row records the glyph, French and English names, group, three isolated token costs and English label frequency over one to five words in Dolly’s calibration split. A name can be ambiguous. Token costs depend on context.
5. The JavaScript converter processes every evaluation message. Reduction equals `100 × (1 − total after / total before)`. 54 of 145 VoltAgent instructions and 409 of 3,031 Dolly instructions became shorter. The remainder cost the same. The 18 demonstration files are illustrative. Their counts exclude final line breaks.

## Development checks

[The full prompts](test/requests.json) include 12 coding tasks followed by 12 general tasks. We used them when selecting rules. These results describe that set only.

| Input set | Original | [0.2.0](https://github.com/zuce68/life/tree/ded58515fd8cffec88155fb8334031ccf572cdd0) | 0.3.0 | Reduction from original |
|---|---:|---:|---:|---:|
| Coding | 328 | 323 | 293 | 10.67% |
| General | 223 | 209 | 187 | 16.14% |
| Combined | 551 | 532 | 480 | 12.89% |

Eighteen prompts got shorter and six stayed at their original token count. The tests also check that the readable version restores all 24 original prompts. This check covers those prompts without data filters. Filtered input cannot restore excluded lines.

The public datasets informed candidate design before splitting. This is an internal evaluation, not independent validation. We have not measured answer quality, total cost or semantic fidelity on live sessions. The default converter can mix compact English labels with the source language. Use structural mode when wording must stay unchanged.

To calibrate locally, supply a third argument to `tools/stats.py` with a JSONL file containing a string field named `message`. Only candidate counts appear under `local`. Keep the source and sensitive aggregate results private.

## General prompts

Run the following with the same dependencies and pinned inputs as above. The shared script rebuilds v1, so use a disposable checkout. A changed dictionary requires a new protocol version.

```sh
python tools/prose.py .cache/agents .cache/dolly.jsonl
python tools/shared.py .cache/agents .cache/dolly.jsonl
```

[Shared results](shared.json) use 128 single-token Unicode keys. We rank recurring English word sequences on the training partition by estimated savings and mark occupied spans. Keys may include leading spaces in their expansion. Escape literal keys and backslashes. Decode once. The test partitions informed the choice of strategy, so this is an internal comparison.

| Input | Original bodies | Shared bodies | With full legend once | Exact software round trips |
|---|---:|---:|---:|---:|
| Dolly | 46,172 | 40,361 | 41,165 | 3,031/3,031 |
| VoltAgent | 1,802 | 1,662 | 2,466 | 145/145 |

A full legend costs 804 tokens. At the Dolly mean saving of 1.92 tokens per message, a one-time legend takes about 420 messages to pay for itself. Repeated context billing changes this calculation.

### Complete batches

Each pair compares a compact JSON object containing the original message array with the selected JSON object, including its legend when used. We preserve dataset order and count each batch separately, including the final partial batch. The selector tries the used keys and three subsets based on estimated savings. It keeps the cheapest actual o200k_base encoding, including the raw option.

| Corpus | Maximum group size | Original | Selected | Saved |
|---|---:|---:|---:|---:|
| Dolly | 50 | 49,092 | 49,092 | 0% |
| Dolly | 250 | 48,894 | 47,469 | 2.91% |
| Dolly | 3,031 | 48,846 | 43,827 | 10.28% |
| VoltAgent | 145 | 1,924 | 1,839 | 4.42% |

These are payload costs. No agent response, tool call, history or task quality is measured. A single batch is appropriate only where the requests can safely share a context. Software restoration checks exact text. A language model may still interpret symbols incorrectly.

### Independent messages

[Prose results](prose.json) show 46,172 → 44,891 tokens with Brief on Dolly (2.77%, three messages grew), and 1,802 → 1,748 on VoltAgent (3.00%). English rule development used the first 5,000 Dolly rows. On test rows outside that range the result was 30,239 → 29,412. The [18 authored examples](test/prose.json) went from 228 to 187. Matching selected numbers and negative words is a regression check only. Brief is not lossless.

The [repetition example](test/reuse.txt) went from 87 to 56 tokens including the local dictionary, ignoring its trailing newline. Exact mode verifies restoration before returning a compressed message. It can leave non-repetitive text untouched.

## Dense Unicode

Run after the classic catalog has been generated. The same pinned public inputs
and split are used.

```sh
python tools/stats.py .cache/agents .cache/dolly.jsonl
python tools/dense.py .cache/agents .cache/dolly.jsonl
```

The [source catalogs](tools/dense) and [measured rules](dense.json) include
896 new eligible source phrases and 2,104 total Dense rules. A rule is eligible
when the standalone cost decreases and no controlled context probe grows.
Probes include punctuation, list marks, code-like suffixes and initial case
variants. They are synthetic measurements. The matcher protects literal spans,
selects nonoverlapping rules to maximize estimated savings and retains the
selected original text in the readable journal view. Runtime tokenization is
optional with `tools/dense.py --choose`.

| Test group | Messages | Raw input | Classic | Dense | Dense saved |
| :--- | ---: | ---: | ---: | ---: | ---: |
| VoltAgent | 145 | 1,802 | 1,748 | 1,747 | 3.05% |
| Dolly general | 3,031 | 46,172 | 45,201 | 45,325 | 1.83% |
| Existing coding requests | 12 | 328 | 293 | 287 | 12.50% |
| Authored multilingual coding requests | 24 | 618 | 611 | 524 | 15.21% |

The 24 coding requests are an internal development set used to check new rules.
The [four Dense examples](examples) demonstrate selected workloads. All
reported groups had zero messages with increased token count in Dense mode.
The general-purpose Dolly result is lower than Classic. The public sets do
not measure downstream accuracy, live agent behavior or session-wide costs.
Dense is heuristic. Code, quoted literals, identifiers and selected evidence
are protected by the matcher; semantic equivalence requires judgment. The
optional measured selector chooses the smaller of Dense and structural
messages only when their readable input and evidence counts match.
