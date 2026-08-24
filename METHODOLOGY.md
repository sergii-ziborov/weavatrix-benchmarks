# Methodology

Every suite in this repository obeys the same rules. They exist so a number
here cannot flatter Weavatrix by accident.

## 1. Equal output before equal time

No row is timed until both sides have produced the same result. `requireEqual`
compares the two outputs and throws before any measurement happens, so a
benchmark that stopped being a fair comparison fails loudly instead of
reporting a fast wrong answer.

Two suites cannot use exact output parity, and both say so in their own row:

- **weavatrix-clone vs jscpd** — the two engines emit different report shapes.
  The shared contract is *planted ground truth*: the corpus is generated with a
  known set of duplicate file pairs, and each tool is scored on how many of
  those pairs it reported, plus how many pairs it reported that were never
  planted.
- **weavatrix-search-vector approximate rows** — an approximate index is
  allowed to miss neighbours. The exact answer is computed by the JavaScript
  baseline, the exact Weavatrix path must reproduce it identically first, and
  every approximate row reports its measured overlap with that answer as
  `recall`.

## 2. Timing

- Two warm-up rounds are run and discarded.
- Seven rounds are measured (`--rounds=` changes this).
- Execution order alternates every round, so neither side always runs first on
  a colder cache.
- The reported value is the **median**, never the mean and never the minimum.
- Everything comes from `performance.now()` inside the same process.

## 3. Corpora

Generated corpora use a 32-bit linear congruential generator seeded with a
constant. `Math.random` is never called, so the same corpus is produced on
every machine, every runtime, and every run. Corpus shape is recorded next to
the numbers.

## 4. What is deliberately not claimed

- **These are not cross-machine numbers.** CPU, memory bandwidth, filesystem,
  antivirus, and JavaScript engine version all move them. The environment
  block in [RESULTS.md](RESULTS.md) exists so you can tell whether your run is
  comparable.
- **These are not the Rust benchmarks.** Each engine's own repository
  benchmarks the Rust core without the Node-API boundary. The numbers here
  include JSON encoding, the N-API call, and JavaScript-side decoding, because
  that is what an npm consumer actually pays.
- **`weavatrix-search` is not compared to ripgrep.** ripgrep is not an npm
  library. The competitor is what a Node or Bun project would otherwise write:
  `fdir` plus `fs.readFileSync` plus a per-line test.
- **`weavatrix-memory` is not compared to a memory system.** No zero-network
  npm package returns the same bitemporal, evidence-carrying, token-budgeted
  bundle. Graphology measures only the overlapping topology query, so it wins
  that row, and the row says so.
- **A losing row stays in.** `weavatrix-scan` loses the paths-only row to
  `fdir`, and `weavatrix-memory` loses its row to graphology. Both are
  published here rather than dropped.

## 5. Competitor selection

| Suite | Competitor | Why it is the fair one |
| --- | --- | --- |
| weavatrix-scan | `fdir` | The fastest widely used Node directory crawler. |
| weavatrix-parse | `typescript` 5.9.3 | The reference parser for the language being parsed. TypeScript 7 removed the JavaScript compiler API from its npm package, so 5.9.3 is the last release that can run this contract in process. |
| weavatrix-graph | `graphology` | The standard JavaScript graph library. |
| weavatrix-memory | `graphology` | Nothing equivalent exists; used as a topology-only floor. |
| weavatrix-search | `fdir` + `node:fs` | The idiomatic hand-written repository search. |
| weavatrix-search-vector | exact brute force | The honest floor: what a project without an index writes, and the only way to measure recall. |
| weavatrix-clone | `jscpd` | The established JavaScript copy-paste detector. |

## 6. Reproducing a published number

```console
git clone https://github.com/Weavatrix/weavatrix-benchmarks
cd weavatrix-benchmarks
npm ci
node run.mjs --stamp=$(date +%F)
bun run.mjs --stamp=$(date +%F)
node report.mjs
```

`results/node.json` and `results/bun.json` are the raw records; `RESULTS.md` is
rendered from them by `report.mjs` and contains no hand-written numbers.
