# Contributing to LIFE

Start with a short, non-sensitive example. Describe what must survive conversion and record the token cost before and after with the same encoding.

For a new prefix, add a tab-separated row under `tools/themes`. Put the compact form first, then one or more exact source expressions. Any language is welcome. Keep number formats, units, conditions and negations intact. Avoid rules that rely on guessing what a symbol means.

Add a positive example and a counterexample. [Regenerate the measurements](BENCHMARK.md) and run `node --test test/life.test.cjs`. For hook changes, test rejected inputs and routing metadata too.

For Dense prose, add equivalent expressions to `tools/dense`. Use the same
TSV format. The `phrases.tsv` file is reserved for substitutions valid within
sentences. Other files define sentence or command prefixes. A terminal period,
question mark or exclamation mark defines a whole-sentence rule. Run
`python tools/dense.py --build` with the offline tokenizer before testing.
Check the full benchmarks with the pinned datasets before publishing.
