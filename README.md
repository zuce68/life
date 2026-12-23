![LIFE · Fewer tokens between agents](assets/life.svg)

<div align="center">

**[Install](#install) · [Try it](#try-it) · [How it works](#how-it-works) · [Benchmarks](#benchmarks) · [Translation](#translation) · [Stars](#stars)**

`Codex plugin` · `Node.js 20+` · `Multilingual` · `Local` · `v0.5.0`

</div>

# Send the task. Skip the noise.

LIFE reduces input tokens before one agent hands work to another. It filters evidence, folds repeated lines and shortens familiar instructions. The Node plugin runs locally without an API key, a model call or a runtime tokenizer.

| 108 → 44 tokens | 2,104 Dense rules | 3,972 Unicode entries |
| :--- | :--- | :--- |
| [Filtered example](examples/demo.txt) | [Measured rule catalog](dense.json) | [Emoji vocabulary](plugins/life/emoji.js) |

**[Live coding session](BENCHMARK.md#live-coding-session)** · In one two-agent task, LIFE cut prepared message tokens by 77.7%. The team used 45.7% more tokens overall and 14.3% fewer uncached input tokens. Both fixes passed the same 79 checks. Both teams also wrote failing tests.

## Try it

### Dense Unicode in 0.5

LIFE adds 896 eligible source phrases that were absent from the previous prefix
catalog. The new mode uses measured Unicode and technical shorthand for code
review, Git, debugging, tests, APIs, databases, CI, deployment, refactoring and
cross-language instructions. It also retains compatible previous rules.

```text
Identify the underlying root cause of failures in `parseDate`.
Do not modify any files.
Do not introduce any new dependencies.
Run the existing tests before making any changes.
Include the file path and line number for each finding.
Return your answer in JSON format only.
```

```sh
node plugins/life/life.js --dense < examples/dense-code.txt
```

The compact message uses `¬` for prohibitions, `∀` for all, `Δ` for changes,
`∅` for none, arrows for direction and familiar mathematical comparisons.
Paths, code, identifiers, quoted literals, numbers and fenced code remain
protected. The original task is available from the readable journal view.

![Dense token counts](assets/dense.svg)

| Code-oriented evaluation | Original | Classic | Dense |
| :--- | ---: | ---: | ---: |
| 12 existing coding requests | 328 | 293 | 287 |
| 24 authored multilingual coding requests | 618 | 611 | 524 |
| English handoff example | 53 | 39 | 34 |
| French handoff example | 47 | 46 | 33 |
| Spanish handoff example | 44 | 44 | 32 |

Dense is the default for agent handoffs through the 0.5 hook. Use
`LIFE_DENSE=0` for the Classic hook or `--dense` to select Dense on the CLI.
`LIFE_UNIVERSAL=1`, `LIFE_BRIEF=1` and `LIFE_EXACT=1` select their respective
modes. Configure only one mode at a time.

The local optional Python selector compares actual token counts between Dense
and structure-only candidates with identical selected evidence.

```sh
python -m pip install -r tools/requirements.txt
python tools/dense.py --choose < examples/dense-code.txt
```

The rule catalog is built with o200k_base cost probes. The Node hook needs no
runtime tokenizer. Dense uses heuristic prose substitutions. It cannot certify
semantic equivalence across all inputs. For exact text, use Exact mode. See
[benchmark details](BENCHMARK.md#dense-unicode) for public-corpus results.

```sh
git clone https://github.com/zuce68/life.git
cd life
node --test test/life.test.cjs
node plugins/life/life.js < examples/demo.txt
```

On PowerShell 7, use `Get-Content -Raw -Encoding utf8 examples/demo.txt | node plugins/life/life.js` for the last command.

**Open [index.html](index.html) from your local copy** to try 22 examples, adjust the byte budget and explore the rules offline.

### General prompts in 0.4

**10.28% fewer input tokens on a single batch of 3,031 Dolly requests**, including JSON and a shared legend. Splitting the same data into groups of 250 saved 2.91%. Groups of 50 saved nothing. [Measurements and limitations](BENCHMARK.md#general-prompts) · [Batch results](shared.json)

| Mode | Use it for | Trade-off |
|---|---|---|
| Classic | Independent handoffs | No shared dictionary required |
| `--brief` | Verbose English, French and Spanish requests | Heuristic rewriting can change nuance |
| `--exact` | Repeated passages in plain text | Expands to the exact input. Rejects selectors |
| Shared v1 | Large batches sent to a compatible peer | Both sides must understand the legend |

```sh
echo 'Could you please give me a list of 4 museums except A?' | node plugins/life/life.js --brief
node plugins/life/life.js --exact < test/reuse.txt | node plugins/life/life.js --expand
```

Set either `LIFE_BRIEF=1` or `LIFE_EXACT=1` for the hook. Exact mode checks the complete text including line endings, uses a byte heuristic and refuses over-budget results. It does not interpret data filters. The [offline demo](index.html) includes both modes.

#### Shared v1

The separate batch tool reads a JSON array of task strings. Keep unrelated users and permissions separate. The optional Python selector needs [tiktoken](tools/requirements.txt) and a cached o200k_base encoding for offline use. It compares complete envelopes locally and keeps the original messages when compression would cost more.

```sh
python -m pip install -r tools/requirements.txt
python tools/batch.py < test/prose.json > batch.json
node plugins/life/shared.cjs restore < batch.json
```

For a preconfigured peer, `node plugins/life/shared.cjs legend` prints the frozen key. Use `pack` and `unpack` on individual UTF-8 streams with this same version. Both are local and tokenizer-free. The shared codebook is separate from the hook and from LIFE filter notation. Never send these symbols to a fresh agent without the matching legend. Expanding everything before model input eliminates the token savings. Decoding correctness does not guarantee that a model can follow the compressed requests directly.

### Selecting evidence

LIFE can now select whole Git hunks, show numbered excerpts around a failure and project JSON fields before an agent reads the input. It also recognizes instructions inside numbered lists and Markdown checklists.

```sh
git diff --no-color | node plugins/life/life.js --report "Review expiry" "Δ: expiresAt"
node plugins/life/life.js "Trace failure" "∃: AssertionError" "±: 2" < test.log
node plugins/life/life.js --max-bytes 900 "Review bounds" "§: 1,6-8" < src/clamp.js
node plugins/life/life.js "Find failures" '⊂: ["job","status"]' "∀: failed" < jobs.jsonl
```

These POSIX shell examples read local files or standard input. Pass each directive as a separate argument after the task. The first example prints a review excerpt and reports counts to stderr. The [examples directory](examples) contains ready-to-run equivalents with embedded data.

### One handoff, two useful lines

The parent wants to diagnose a failed login. The tool returns 12 log lines. LIFE keeps two distinct errors that match the filters.

```text
🎯 explain why login failed.
🔒 Do not edit auth.ts.
📤 One cause and one test.
📎 "ERROR auth 401 token expired"
📎 "ERROR auth clock skew 72s"
```

<details>
<summary>See the original 108 tokens, including the filters</summary>

```text
Your task is to explain why login failed.
Mandatory constraints: Do not edit auth.ts.
Expected output: One cause and one test.
Require: auth
Include: ERROR
Exclude: health
Data:
INFO  cache ready
DEBUG auth health OK
INFO  worker started
INFO  auth login start
ERROR auth 401 token expired
DEBUG retry scheduled
ERROR auth 401 token expired
ERROR billing 503
INFO  worker stopped
ERROR auth health 503
INFO  cache cleanup
ERROR auth clock skew 72s
```

</details>

## Install

Use Node.js 20+ on your PATH and a Codex client with [local plugin hooks](https://developers.openai.com/plugins/build/plugins). Review the [hook](plugins/life/hooks/gate.cjs) and [local storage](#translation) before enabling.

```sh
codex plugin marketplace add zuce68/life
codex plugin add life@life-tools
```

Start a new session. Open `/hooks` and review both LIFE hooks. Codex skips untrusted hooks. LIFE does not grant permission to delegate.

## How it works

**Before the first model call**, pipe UTF-8 output through LIFE at the source. For example, `npm test 2>&1 | node plugins/life/life.js --universal "🔎" "∃: ERROR"`. The producer still generates the raw data locally.

**Before a handoff**, the [PreToolUse hook](https://developers.openai.com/codex/hooks/) processes text messages for `spawn_agent`, `send_input`, `send_message` and `followup_task`. New agents start without inherited turns. Existing agents keep their previous context. Include everything essential to the task. A hook cannot refund tokens already used by the parent.

**Inside the message**, use one selector per line and put `📦` on a separate line before the data. Basic line selection uses case-insensitive, NFC-normalized substring matches and keeps the first copy of each matching line. Use numbered context when frequency matters.

| Notation | Meaning |
|---|---|
| `∀: auth` | Require every specified term. |
| `∃: ERROR` | Match at least one alternative. |
| `¬: health` | Exclude any line containing this term. |
| [`Δ: expiresAt`](examples/diff.txt) | Select whole unified diff hunks by case-sensitive literal OR matches in a path, hunk header or content. Review only. Omitted counts appear at the top. |
| [`±: 2`](examples/window.txt) | Keep up to two lines on either side of each match. Radius 0–10. Overlaps merge. Excluded lines stay out. |
| [`§: 1,6-8`](examples/lines.txt) | Select up to 16 one-based line ranges. May combine with a radius and exclusions. |
| [`⊂: ["job","status"]`](examples/records.txt) | Select 1–32 top-level scalar fields from each JSON Lines record. Optional term filters see only selected values. Repeats and row order survive. |
| `×5` | Five consecutive copies of one line. This is a count, never an instruction to act five times. |
| `≡` | Pack a single-line JSON array of records into one header row followed by value rows. |

Use diff mode alone. Binary, malformed and unsupported diffs fail. JSON mode requires keys present on each record and canonical JSON values. LIFE rejects values that cannot round-trip exactly, including lossy numbers. Filters do not remove secrets inside the fields or hunks you choose.

**Budget.** Lower the default with `--max-bytes N` or `LIFE_MAX_BYTES=N` for the hook (1–2,048). Oversized messages fail without partial output. Use `--report` for JSON counts on stderr, including input and output bytes, rewrites and selected data lines. CLI input counts include task and selector headers. Standard output contains just the compact message.

### Across languages

```text
🔎
∀: 503
¬: /health
📦
東京 503 /api
서울 200 /api
القاهرة 503 /health
თბილისი 503 /api
東京 503 /api
मुंबई 200 /api
```

LIFE keeps `東京 503 /api` and `თბილისი 503 /api`. No translation or language detector is needed.

Set `LIFE_UNIVERSAL=1` in the Codex environment or pass `--universal` to the CLI to use only structural operations. This works on Unicode text in any language. Dense adds measured phrase substitutions and covers many developer tasks in English, French, Spanish and German. The existing Classic catalog also covers logic expressions across 13 languages. The emoji index uses English and French names.

The hook denies unsupported attachments, empty selections and messages over 2,048 UTF-8 bytes after compaction. This is a byte ceiling, not an exact token budget. Scope the task more narrowly if a request is denied. Fence code and literal excerpts to keep their contents out of the rewriting rules. LIFE cannot detect every secret, misleading instruction or change of meaning.

## Benchmarks

![Token counts for six examples](assets/measure.svg)

| Evaluation set | Messages | Input tokens | Compact tokens | Reduction |
|---|---:|---:|---:|---:|
| VoltAgent subagent instructions | 145 | 1,802 | 1,748 | **3.00%** |
| Dolly general instructions | 3,031 | 46,172 | 45,201 | **2.10%** |
| [In-house development requests](test/requests.json) | 24 | 551 | 480 | **12.89%** |
| [Filtered log example](examples/demo.txt) | 1 | 108 | 44 | **59.26%** |

The 24 in-house prompts helped tune the rules. They illustrate coverage rather than predict typical savings. Selecting relevant data gave the strongest gains here. Short prompts have little room to shrink. For example, `cat` costs one token and 🐈 costs two with `o200k_base`.

These counts cover the compact message body only. They exclude system instructions, tool calls, ticket resolution, responses and inherited history. Session costs and downstream task quality remain unmeasured.

[Reproduce the benchmark](BENCHMARK.md) · [Raw measurements](stats.json) · [Examples](examples) · [Tests](test) · [Contribute](CONTRIBUTING.md)

## Translation

Ask Codex to **“Show this session’s LIFE messages as symbols”** or **“Translate the LIFE handoffs into my language.”**

| Mode | What the next agent receives |
|---|---|
| Economy · default | The compact, readable task. The journal provides a symbol-only view. |
| Symbols · experimental · `LIFE_SYMBOLS=1` | Each intercepted outbound text message becomes a pictogram preview plus a Unicode ticket. The recipient needs the same local journal and LIFE skill to resolve it. This extra lookup can increase total token use. |

A symbol preview alone cannot encode every detail. Translation retrieves the selected instructions in their original language. Codex can then translate them on request. Excluded data stays excluded.

**Privacy.** LIFE saves filtered handoff attempts and available final subagent replies in plain text under `$CODEX_HOME/life/messages` or `~/.codex/life/messages` until manually removed. Replies can contain sensitive data. The journal excludes private reasoning. Hooks depend on host support and cannot enforce rules on tools that bypass them.

```sh
node plugins/life/book.cjs history SESSION_ID
node plugins/life/book.cjs translate-all SESSION_ID
codex plugin remove life@life-tools
```

## Stars

[![GitHub star history for zuce68/life](https://api.star-history.com/svg?repos=zuce68/life&type=Date)](https://www.star-history.com/#zuce68/life&Date)

## Credits

Created by [zuce68](https://github.com/zuce68). [Unicode and CLDR](plugins/life/LICENSE-Unicode.txt) provide the emoji and localized names. See [data sources and attribution](BENCHMARK.md).

<details>
<summary>∀ a ∈ AI_AGENTS</summary>

[Where LIFE began](https://github.com/zuce68/life/blob/c2619101bbfe3b1304ea916bbe6b219e6573c8af/README.md)

</details>

`token-savings` · `prompt-compression` · `input-tokens` · `context-engineering` · `multi-agent` · `multilingual`
