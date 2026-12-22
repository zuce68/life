# Contributing to LIFE

Start with a short, non-sensitive example. Describe what must survive conversion and record the token cost before and after with the same encoding.

For a new prefix, add a tab-separated row under `tools/themes`. Put the compact form first, then one or more exact source expressions. Any language is welcome. Keep number formats, units, conditions and negations intact. Avoid rules that rely on guessing what a symbol means.

Add a positive example and a counterexample. [Regenerate the measurements](BENCHMARK.md) and run `node --test test/life.test.cjs`. For hook changes, test rejected inputs and routing metadata too.
