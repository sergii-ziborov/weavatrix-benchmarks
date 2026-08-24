# Weavatrix Benchmarks

Reproducible Node.js and Bun benchmarks for every Weavatrix npm package,
against the JavaScript library a project would otherwise use.

One harness, one set of rules, one command. Read
[METHODOLOGY.md](METHODOLOGY.md) for the rules and [RESULTS.md](RESULTS.md) for
the measured snapshot.

| Package | Competitor | Question the suite answers |
| --- | --- | --- |
| [`weavatrix-scan`](https://www.npmjs.com/package/weavatrix-scan) | `fdir` | How fast is an ignore-aware repository walk that also returns file metadata? |
| [`weavatrix-parse`](https://www.npmjs.com/package/weavatrix-parse) | `typescript` 5.9.3 | How fast is extracting imports, declarations, and calls with exact positions? |
| [`weavatrix-graph`](https://www.npmjs.com/package/weavatrix-graph) | `graphology` | How fast is a directed traversal over a graph that carries provenance on every edge? |
| [`weavatrix-memory`](https://www.npmjs.com/package/weavatrix-memory) | `graphology` | How fast is compiling a bounded agent context out of bitemporal facts? |
| [`weavatrix-search`](https://www.npmjs.com/package/weavatrix-search) | `fdir` + `node:fs` | How fast is finding every matching line, cold and then repeatedly? |
| [`weavatrix-search-vector`](https://www.npmjs.com/package/weavatrix-search-vector) | exact brute force | How fast are nearest neighbours, and how much recall does the approximate path keep? |
| [`weavatrix-clone`](https://www.npmjs.com/package/weavatrix-clone) | `jscpd` | How many planted duplicate pairs does each detector find, and how long does it take? |

## Run it

By default the harness measures the **local working copies** of the engines, so
it can gate a release before anything is published. Clone the engine
repositories next to this one:

```console
git clone https://github.com/Weavatrix/weavatrix-scan
git clone https://github.com/Weavatrix/weavatrix-parse
git clone https://github.com/Weavatrix/weavatrix-graph
git clone https://github.com/Weavatrix/weavatrix-memory
git clone https://github.com/Weavatrix/weavatrix-search
git clone https://github.com/Weavatrix/weavatrix-search-vector
git clone https://github.com/Weavatrix/weavatrix-clone
git clone https://github.com/Weavatrix/weavatrix-benchmarks
```

Build each engine's binding once (`cd <repo>/node && npm ci && npm run build`),
then:

```console
cd weavatrix-benchmarks
npm ci
node run.mjs
bun run.mjs
node report.mjs
```

To measure the **published** packages instead of the working copies:

```console
npm install --no-save weavatrix-scan weavatrix-parse weavatrix-graph weavatrix-memory weavatrix-search weavatrix-search-vector weavatrix-clone
node run.mjs
```

The environment block in `RESULTS.md` records which version of each package was
actually loaded, so a registry run and a working-copy run are never confused.

## Options

| Flag | Default | Effect |
| --- | --- | --- |
| `--suite=a,b` | every suite | Runs a subset. Names: `scan`, `parse`, `graph`, `memory`, `search`, `search-vector`, `clone`. |
| `--scale=quick` | `full` | Smaller corpora, same contracts and same parity assertions. |
| `--rounds=N` | `7` (`3` when quick) | Measured rounds after two warm-ups. |
| `--stamp=YYYY-MM-DD` | today | The date written into the record. |

## Layout

```
harness/measure.mjs      the one timing implementation; warm-ups, alternation, median, parity
harness/environment.mjs  CPU, OS, runtime, and resolved package versions
harness/corpus.mjs       deterministic corpus generation, no Math.random
suites/*.mjs             one file per package: corpus, contract, competitor
run.mjs                  runs suites, writes results/<runtime>.json
report.mjs               renders results/*.json into RESULTS.md
```

Adding a package means adding one file to `suites/` that exports `meta` and
`run({ rounds, scale })` and returns rows built with `row()`. It cannot invent
its own timing rules, because it does not own the timer.

## License

MIT
