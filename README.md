![LIFE · Fewer tokens between agents](assets/life.svg)

<div align="center">

**[Install](#install) · [Try it](#try-it) · [How it works](#how-it-works) · [Benchmarks](#benchmarks) · [Translation](#translation) · [Stars](#stars)**

`Codex plugin` · `Node.js 20+` · `Multilingual` · `Local` · `v0.2.0`

</div>

# Send the task. Skip the noise.

LIFE reduces input tokens before one agent hands work to another. It filters evidence, folds repeated lines and shortens familiar instructions. It runs locally without an API key, a model call or a runtime tokenizer.

| 108 → 44 tokens | 732 active rules | 3,972 Unicode entries |
| :--- | :--- | :--- |
| [Filtered example](examples/demo.txt) | [Costs and frequencies](stats.json) | [Emoji vocabulary](plugins/life/emoji.js) |

## Try it

```sh
git clone https://github.com/zuce68/life.git
cd life
node --test test/life.test.cjs
node plugins/life/life.js < examples/demo.txt
```

On PowerShell 7, use `Get-Content -Raw -Encoding utf8 examples/demo.txt | node plugins/life/life.js` for the last command.

**Open [index.html](index.html) from your local copy** to try 13 examples, inspect the rules and compare emoji costs offline.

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

**Inside the message**, use one selector per line and put `📦` on a separate line before the data. Selection uses case-insensitive, NFC-normalized substring matches. Output keeps the first copy of each matching line. Use the original data when frequency matters.

| Notation | Meaning |
|---|---|
| `∀: auth` | Require every specified term. |
| `∃: ERROR` | Match at least one alternative. |
| `¬: health` | Exclude any line containing this term. |
| `×5` | Five consecutive copies of one line. This is a count, never an instruction to act five times. |
| `≡` | Pack a single-line JSON array of records into one header row followed by value rows. |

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

Set `LIFE_UNIVERSAL=1` in the Codex environment or pass `--universal` to the CLI to use only structural operations. This works on Unicode text in any language. It does not interpret arbitrary natural language. The default adds exact phrase rules, including logic expressions across 13 languages. Unrecognized phrases pass through. The emoji index uses English and French names.

The hook denies unsupported attachments, empty selections and messages over 2,048 UTF-8 bytes after compaction. This is a byte ceiling, not an exact token budget. Scope the task more narrowly if a request is denied. Fence code and literal excerpts to keep their contents out of the rewriting rules. LIFE cannot detect every secret, misleading instruction or change of meaning.

## Benchmarks

![Token counts for six examples](assets/measure.svg)

| Evaluation set | Messages | Input tokens | Compact tokens | Reduction |
|---|---:|---:|---:|---:|
| VoltAgent subagent instructions | 145 | 1,802 | 1,748 | **3.00%** |
| Dolly general instructions | 3,031 | 46,172 | 45,218 | **2.07%** |
| [Filtered log example](examples/demo.txt) | 1 | 108 | 44 | **59.26%** |

The strongest gains here come from selecting relevant data. Short prompts have little room to shrink. For example, `cat` costs one token and 🐈 costs two with `o200k_base`.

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
