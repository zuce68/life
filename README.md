# LIFE

LIFE is a local Codex plugin that reduces the amount of text sent between agents. It filters logs and source excerpts, shortens instructions with measured Unicode and phrase substitutions, and starts new agents without inherited conversation history.

Requires Node.js 20+. Everything runs locally.

![LIFE token measurements](assets/measure.svg)

## Install

```sh
codex plugin marketplace add zuce68/life
codex plugin add life@life-tools
```

Open a new Codex session and review the LIFE hooks with `/hooks`.

## Try it

```sh
git clone https://github.com/zuce68/life.git
cd life
node plugins/life/life.js < examples/demo.txt
```

The example filters a login log containing 12 lines. The agent receives this instead of the full log:

```text
🎯 explain why login failed.
🔒 Do not edit auth.ts.
📤 One cause and one test.
📎 "ERROR auth 401 token expired"
📎 "ERROR auth clock skew 72s"
```

108 → 44 tokens (−59.3%).

Run `node plugins/life/life.js --dense < examples/dense-code.txt` for instruction compression. On PowerShell 7, pipe the file using `Get-Content -Raw -Encoding utf8 examples/demo.txt | node plugins/life/life.js`.

[Offline demo](index.html) · [Examples](examples) · [Rule catalog](dense.json)

## Fun mode

Say `LIFE Fun on` (or invoke `$life-fun`) to switch the conversation to emoji and Unicode art. Say `LIFE Fun off` to return to normal replies.

Ask for a car driving across the screen:

```
🏁────────🚗
🏁─────🚗───
🏁──🚗──────
🏁🚗────────
```

Ask for a cat watching a fish:

```
🐈 👀
╭──────╮
│ 🐟 🫧 │
╰──────╯
```

Fun builds replies from a [generic composition grammar](plugins/life/skills/life-fun/references/composition.md) using subjects, actions, relationships, states, quantities and constraints. It supports visual stories, dialogue, puzzles, maps, diagrams, games, math, ASCII art and frame-by-frame movement. It uses model instructions for creative replies. It is independent of the compression hook and has no token-saving target.

[Visual examples](plugins/life/skills/life-fun/references/visual.md) · [Conversation examples](plugins/life/skills/life-fun/references/dialogue.md)

## How it works

The hook filters handoffs before they reach a worker. For large inputs, pipe the source output through LIFE before the parent model reads it.

The skill asks workers to return one concise final result, reuse context where useful and send only new information on follow-ups. This reduces unnecessary coordination. Essential constraints, uncertainty and test failures must survive compression.

LIFE uses 2,158 measured Dense rules. It protects code, identifiers, quoted literals and numbers. Structural filtering works with Unicode text in any language.

### Select the evidence

```sh
git diff --no-color | node plugins/life/life.js "Review expiry" "Δ: expiresAt"
node plugins/life/life.js "Find errors" "∃: ERROR" "±: 2" < test.log
node plugins/life/life.js "Review bounds" "§: 1,6-8" < src/clamp.js
node plugins/life/life.js "Find failures" '⊂: ["job","status"]' "∀: failed" < jobs.jsonl
```

| Selector | Action |
| --- | --- |
| `∀: term` | Require every specified term |
| `∃: term` | Match at least one alternative |
| `¬: term` | Exclude matching lines |
| `Δ: term` | Keep matching diff hunks |
| `±: 2` | Include two lines of context |
| `§: 1,6-8` | Select numbered lines |
| `⊂: ["job","status"]` | Select JSON Lines fields |

For inline data, put each selector on its own line followed by `📦` on a separate line. Diff excerpts are for review. Check omitted context before using the results.

### Modes

| Mode | Purpose |
| --- | --- |
| Dense (default hook) | Short instructions and standard Unicode symbols |
| Classic (default CLI) | Prefix compression and structural filtering |
| `--universal` | Structural filtering without language-specific rewriting |
| `--brief` | Heuristic prose shortening |
| `--exact` | Reversible encoding of repeated text |
| Shared v1 | Batch compression using a shared dictionary |

Use `--dense` on the CLI or `LIFE_DENSE=0` for Classic in the hook. Other hook options include `LIFE_UNIVERSAL=1`, `LIFE_BRIEF=1` and `LIFE_EXACT=1`. Select one mode at a time.

The default message ceiling is 2,048 UTF-8 bytes. Use `--max-bytes` or `LIFE_MAX_BYTES` to lower it. Use `--report` for byte and selection counts. Dense and Brief use heuristic substitutions. Fence literal text and use Exact when wording must match.

## Benchmarks

Counts use o200k_base and cover message bodies unless specified.

| Test | Original | Compact | Reduction |
| --- | ---: | ---: | ---: |
| 145 VoltAgent instructions (Classic) | 1,802 | 1,748 | 3.0% |
| 3,031 Dolly requests (Classic) | 46,172 | 45,201 | 2.1% |
| 24 authored multilingual coding requests (Dense) | 618 | 524 | 15.2% |
| 5 authored concise coordination examples (Dense) | 125 | 77 | 38.4% |
| Filtered login log | 108 | 44 | 59.3% |

![Dense token counts](assets/dense.svg)

The authored examples were used to develop the rules. Real savings depend on the input. Some emoji cost more tokens than ordinary words.

### Live coding test

One coordinator and two workers fixed the same parser bug using GPT-6.2 Sol (low reasoning). Both fixes passed 79 common checks. Both teams also wrote failing tests.

| Metric | Baseline | LIFE |
| --- | ---: | ---: |
| Prepared messages (estimated) | 3,141 | 702 |
| Uncached input | 46,242 | 39,611 |
| Output | 4,887 | 2,549 |
| Total input + output | 149,078 | 217,173 |

LIFE saved 77.7% on prepared messages and 14.3% on uncached input. Total token use increased by 45.7% in this run. The LIFE team made five additional coordination calls. Version 0.6 adds guidance to reduce these exchanges. A new live comparison is still needed.

[Full methodology and limitations](BENCHMARK.md) · [Session counters](benchmarks/include-session.csv) · [Tests](test)

## Translation

Ask Codex to show the session's LIFE messages as symbols or translate them into your language.

```sh
node plugins/life/book.cjs history SESSION_ID
node plugins/life/book.cjs translate-all SESSION_ID
```

By default, agents receive compact readable text. Setting `LIFE_SYMBOLS=1` sends a symbolic ticket that must be resolved from the local journal. This can add token cost.

The journal contains selected handoff attempts and available final replies in plain text under `$CODEX_HOME/life/messages` (or `~/.codex/life/messages`). It can contain sensitive data. Filter sensitive content at the source. Files remain until removed.

## Stars

[![GitHub star history](https://api.star-history.com/svg?repos=zuce68/life&type=Date)](https://www.star-history.com/#zuce68/life&Date)

## Contributing

Run `node --test test/life.test.cjs`. See [CONTRIBUTING.md](CONTRIBUTING.md) to add measured rules and regression cases.

Created by [zuce68](https://github.com/zuce68). Emoji data from [Unicode and CLDR](plugins/life/LICENSE-Unicode.txt).

<details>
<summary>∀ a ∈ AI_AGENTS</summary>

[Where LIFE began](https://github.com/zuce68/life/blob/c2619101bbfe3b1304ea916bbe6b219e6573c8af/README.md)

</details>

`token-savings` · `prompt-compression` · `context-engineering` · `multi-agent` · `multilingual`
