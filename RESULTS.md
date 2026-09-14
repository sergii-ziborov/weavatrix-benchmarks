# Results

Every number below was produced by `node run.mjs` and `bun run.mjs` in this
repository and copied out of `results/*.json` unchanged. Read
[METHODOLOGY.md](METHODOLOGY.md) before comparing any of it to a number
measured elsewhere.

## node 24.15.0

| Property | Value |
| --- | --- |
| Measured | 2026-08-24 |
| Platform | win32 x64, 10.0.26200 |
| CPU | Intel(R) Core(TM) Ultra 7 255U (14 logical cores) |
| Memory | 47.5 GiB |
| Scale | full, 7 measured rounds after 2 warm-ups |
| Independent runs | 3 per suite, each in a fresh process |
| weavatrix-scan | 0.5.3 |
| weavatrix-parse | 0.3.4 |
| weavatrix-graph | 0.6.4 |
| weavatrix-memory | 0.3.3 |
| weavatrix-search | 0.3.2 |
| weavatrix-search-vector | 0.3.2 |
| weavatrix-clone | 0.1.5 |
| fdir (competitor) | 6.5.0 |
| graphology (competitor) | 0.26.0 |
| typescript (competitor) | 5.9.3 |
| jscpd (competitor) | 4.3.0 |

### weavatrix-scan vs fdir

How fast is an ignore-aware walk for sorted paths, and for paths plus file metadata?

Re-measured 2026-09-14 on this machine with weavatrix-scan 0.5.3 `scanPaths`.

Corpus: `{"files":20000,"bytes":20000}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| sorted relative paths | 22.473 ms | 29.382 ms | Weavatrix 1.33x faster (1.31x–1.50x) |
| sorted relative paths plus byte sizes | 46.590 ms | 380.108 ms | Weavatrix 8.25x faster (7.92x–8.32x) |

- **sorted relative paths** — scanPaths returns sorted relative paths from native code without encoding a portable report
- **sorted relative paths plus byte sizes** — the equal consumer-facing contract; fdir needs one statSync per path

### weavatrix-parse vs typescript 5.9.3

How fast is extracting imports, function declarations, and calls with exact positions?

TypeScript 7 removed the JavaScript compiler API from the npm package, so 5.9.3 is the last released build that can run this contract in process.

Corpus: `{"sizes":[50,500,12000]}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| 3,314 source bytes, 101 facts | 0.501 ms | 1.582 ms | Weavatrix 3.13x faster (2.68x–4.77x) |
| 33,814 source bytes, 1,001 facts | 2.939 ms | 3.503 ms | Weavatrix 1.16x faster (1.16x–1.26x) |
| 841,814 source bytes, 24,001 facts | 66.511 ms | 68.522 ms | Weavatrix 1.03x faster (1.00x–1.07x) |

- **841,814 source bytes, 24,001 facts** — the margin narrows on one enormous file because the measured time stops being parsing and becomes the JSON boundary

### weavatrix-graph vs graphology

How fast is a directed traversal over a code graph that carries provenance on every edge?

Corpus: `{"nodes":50000,"edges":149991}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| materialized directed BFS node ids | 7.464 ms | 22.072 ms | Weavatrix 2.98x faster (2.91x–3.14x) |

- **materialized directed BFS node ids** — graphology stores a plain topology; the Weavatrix graph also retains typed provenance per edge

### weavatrix-memory vs graphology

How fast is compiling a bounded agent context out of bitemporal, evidence-carrying facts?

Corpus: `{"nodes":10000,"facts":9999}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| depth-2 neighborhood node ids on a directed chain | 0.064 ms | 0.003 ms | competitor 20.00x faster |

- **depth-2 neighborhood node ids on a directed chain** — graphology measures the overlapping topology query only; Weavatrix also filters temporal validity, enforces a token budget, and materializes the bundle with provenance. A depth-2 walk on a chain reaches five nodes, so the competitor median sits at timer resolution: read this row as "graphology wins the topology-only query", not as a calibrated multiple

### weavatrix-search vs fdir + node:fs

How fast is finding every matching line in a repository, cold and then repeatedly?

This is not a comparison against ripgrep. ripgrep is not an npm library; the row measures what a Node or Bun consumer would otherwise write.

Corpus: `{"files":2000,"lines":200,"bytes":15920400,"matches":80}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| cold repository search | 108.643 ms | 510.148 ms | Weavatrix 4.66x faster (4.59x–4.82x) |
| repeat query over an unchanged corpus through a persistent index | 1.782 ms | 459.653 ms | Weavatrix 253.77x faster (245.15x–290.81x) |

- **cold repository search** — Weavatrix also applies ignore rules, binary detection, and encoding handling that the baseline skips
- **repeat query over an unchanged corpus through a persistent index** — the case an editor or agent actually hits; the baseline re-reads the whole corpus every time

### weavatrix-search-vector (clustered) vs exact brute force in JavaScript

How fast are nearest neighbours, and how much recall does the approximate path actually keep?

Recall is measured, not assumed: the JavaScript baseline computes the exact answer, the exact Weavatrix path must return the identical key list before anything is timed, and every approximate row reports its overlap with that answer.

Corpus: `{"count":20000,"dimensions":64,"queries":50,"neighbours":10,"clusters":200,"corpus":"clustered"}`

| Contract | Weavatrix | Competitor | Recall | Result |
| --- | ---: | ---: | ---: | ---: |
| clustered: exact top-K | 9.387 ms | 79.107 ms | 1.000 | Weavatrix 8.43x faster (8.43x–8.58x) |
| clustered: approximate top-K, default policy | 1.959 ms | 81.242 ms | 1.000 | Weavatrix 41.64x faster (38.83x–47.76x) |
| clustered: approximate top-K, expansion 128 and 8 routing probes | 4.517 ms | 81.242 ms | 1.000 | Weavatrix 17.99x faster (13.54x–21.05x) |
| clustered: approximate top-K through the parallel batch API | 1.393 ms | 81.242 ms | 1.000 | Weavatrix 58.45x faster (54.61x–59.99x) |

- The clustered corpus stands in for real embeddings, which cluster.

### weavatrix-search-vector (uniform) vs exact brute force in JavaScript

How fast are nearest neighbours, and how much recall does the approximate path actually keep?

Recall is measured, not assumed: the JavaScript baseline computes the exact answer, the exact Weavatrix path must return the identical key list before anything is timed, and every approximate row reports its overlap with that answer.

Corpus: `{"count":20000,"dimensions":64,"queries":50,"neighbours":10,"clusters":200,"corpus":"uniform"}`

| Contract | Weavatrix | Competitor | Recall | Result |
| --- | ---: | ---: | ---: | ---: |
| uniform: exact top-K | 8.479 ms | 79.682 ms | 1.000 | Weavatrix 9.40x faster (9.06x–10.22x) |
| uniform: approximate top-K, default policy | 3.334 ms | 76.135 ms | 0.644 | Weavatrix 22.51x faster (19.06x–26.12x) |
| uniform: approximate top-K, expansion 128 and 8 routing probes | 9.159 ms | 76.135 ms | 0.960 | Weavatrix 8.70x faster (7.18x–9.62x) |
| uniform: approximate top-K through the parallel batch API | 1.681 ms | 76.135 ms | 0.644 | Weavatrix 44.91x faster (36.60x–45.29x) |

- Uniform random vectors in this many dimensions are close to mutually orthogonal, which is the worst case for any graph index; this corpus exists so the default policy's recall is not mistaken for a universal number.

### weavatrix-clone vs jscpd

How many planted duplicate pairs does each detector find, and how long does it take?

The two engines do not emit identical reports, so the shared contract is planted ground truth: for how many duplicate file pairs did each tool report a clone covering both files. jscpd matches token sequences literally, so renamed duplicates are a capability gap, not a tuning difference.

Corpus: `{"files":720,"bytes":467184,"plantedExactPairs":60,"plantedRenamedPairs":60,"minTokens":50}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| planted duplicate pairs found over the whole corpus | 72.673 ms | 2247.768 ms | Weavatrix 30.70x faster (30.64x–30.93x) |

- Weavatrix recall: exact 1.000, renamed 1.000, unplanted pairs 0
- Competitor recall: exact 1.000, renamed 0.000, unplanted pairs 0

## bun 1.3.14

| Property | Value |
| --- | --- |
| Measured | 2026-08-24 |
| Platform | win32 x64, 10.0.26200 |
| CPU | Intel(R) Core(TM) Ultra 7 255U (14 logical cores) |
| Memory | 47.5 GiB |
| Scale | full, 7 measured rounds after 2 warm-ups |
| Independent runs | 3 per suite, each in a fresh process |
| weavatrix-scan | 0.5.3 |
| weavatrix-parse | 0.3.4 |
| weavatrix-graph | 0.6.4 |
| weavatrix-memory | 0.3.3 |
| weavatrix-search | 0.3.2 |
| weavatrix-search-vector | 0.3.2 |
| weavatrix-clone | 0.1.5 |
| fdir (competitor) | 6.5.0 |
| graphology (competitor) | 0.26.0 |
| typescript (competitor) | 5.9.3 |
| jscpd (competitor) | 4.3.0 |

### weavatrix-scan vs fdir

How fast is an ignore-aware walk for sorted paths, and for paths plus file metadata?

Re-measured 2026-09-14 on this machine with weavatrix-scan 0.5.3 `scanPaths`.

Corpus: `{"files":20000,"bytes":20000}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| sorted relative paths | 19.928 ms | 30.582 ms | Weavatrix 1.53x faster (1.52x–1.74x) |
| sorted relative paths plus byte sizes | 48.320 ms | 664.136 ms | Weavatrix 12.20x faster (11.80x–13.74x) |

- **sorted relative paths** — scanPaths returns sorted relative paths from native code without encoding a portable report
- **sorted relative paths plus byte sizes** — the equal consumer-facing contract; fdir needs one statSync per path

### weavatrix-parse vs typescript 5.9.3

How fast is extracting imports, function declarations, and calls with exact positions?

TypeScript 7 removed the JavaScript compiler API from the npm package, so 5.9.3 is the last released build that can run this contract in process.

Corpus: `{"sizes":[50,500,12000]}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| 3,314 source bytes, 101 facts | 0.269 ms | 1.386 ms | Weavatrix 4.29x faster (4.20x–5.15x) |
| 33,814 source bytes, 1,001 facts | 2.827 ms | 4.405 ms | Weavatrix 1.59x faster (1.56x–1.60x) |
| 841,814 source bytes, 24,001 facts | 60.766 ms | 77.281 ms | Weavatrix 1.27x faster (1.24x–1.29x) |

- **841,814 source bytes, 24,001 facts** — the margin narrows on one enormous file because the measured time stops being parsing and becomes the JSON boundary

### weavatrix-graph vs graphology

How fast is a directed traversal over a code graph that carries provenance on every edge?

Corpus: `{"nodes":50000,"edges":149991}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| materialized directed BFS node ids | 4.907 ms | 14.602 ms | Weavatrix 2.98x faster (2.82x–3.20x) |

- **materialized directed BFS node ids** — graphology stores a plain topology; the Weavatrix graph also retains typed provenance per edge

### weavatrix-memory vs graphology

How fast is compiling a bounded agent context out of bitemporal, evidence-carrying facts?

Corpus: `{"nodes":10000,"facts":9999}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| depth-2 neighborhood node ids on a directed chain | 0.066 ms | 0.007 ms | competitor 9.09x faster (7.69x–10.00x) |

- **depth-2 neighborhood node ids on a directed chain** — graphology measures the overlapping topology query only; Weavatrix also filters temporal validity, enforces a token budget, and materializes the bundle with provenance. A depth-2 walk on a chain reaches five nodes, so the competitor median sits at timer resolution: read this row as "graphology wins the topology-only query", not as a calibrated multiple

### weavatrix-search vs fdir + node:fs

How fast is finding every matching line in a repository, cold and then repeatedly?

This is not a comparison against ripgrep. ripgrep is not an npm library; the row measures what a Node or Bun consumer would otherwise write.

Corpus: `{"files":2000,"lines":200,"bytes":15920400,"matches":80}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| cold repository search | 114.175 ms | 535.544 ms | Weavatrix 4.75x faster (4.02x–5.00x) |
| repeat query over an unchanged corpus through a persistent index | 2.093 ms | 487.818 ms | Weavatrix 233.07x faster (220.53x–300.95x) |

- **cold repository search** — Weavatrix also applies ignore rules, binary detection, and encoding handling that the baseline skips
- **repeat query over an unchanged corpus through a persistent index** — the case an editor or agent actually hits; the baseline re-reads the whole corpus every time

### weavatrix-search-vector (clustered) vs exact brute force in JavaScript

How fast are nearest neighbours, and how much recall does the approximate path actually keep?

Recall is measured, not assumed: the JavaScript baseline computes the exact answer, the exact Weavatrix path must return the identical key list before anything is timed, and every approximate row reports its overlap with that answer.

Corpus: `{"count":20000,"dimensions":64,"queries":50,"neighbours":10,"clusters":200,"corpus":"clustered"}`

| Contract | Weavatrix | Competitor | Recall | Result |
| --- | ---: | ---: | ---: | ---: |
| clustered: exact top-K | 8.370 ms | 69.729 ms | 1.000 | Weavatrix 8.33x faster (8.02x–8.65x) |
| clustered: approximate top-K, default policy | 1.850 ms | 67.518 ms | 1.000 | Weavatrix 37.19x faster (36.50x–38.10x) |
| clustered: approximate top-K, expansion 128 and 8 routing probes | 3.319 ms | 67.518 ms | 1.000 | Weavatrix 20.04x faster (13.60x–20.34x) |
| clustered: approximate top-K through the parallel batch API | 1.332 ms | 67.518 ms | 1.000 | Weavatrix 49.99x faster (49.90x–54.44x) |

- The clustered corpus stands in for real embeddings, which cluster.

### weavatrix-search-vector (uniform) vs exact brute force in JavaScript

How fast are nearest neighbours, and how much recall does the approximate path actually keep?

Recall is measured, not assumed: the JavaScript baseline computes the exact answer, the exact Weavatrix path must return the identical key list before anything is timed, and every approximate row reports its overlap with that answer.

Corpus: `{"count":20000,"dimensions":64,"queries":50,"neighbours":10,"clusters":200,"corpus":"uniform"}`

| Contract | Weavatrix | Competitor | Recall | Result |
| --- | ---: | ---: | ---: | ---: |
| uniform: exact top-K | 8.896 ms | 66.464 ms | 1.000 | Weavatrix 7.33x faster (7.12x–7.70x) |
| uniform: approximate top-K, default policy | 3.373 ms | 61.806 ms | 0.644 | Weavatrix 18.95x faster (18.12x–24.04x) |
| uniform: approximate top-K, expansion 128 and 8 routing probes | 8.204 ms | 61.806 ms | 0.960 | Weavatrix 7.51x faster (6.69x–9.04x) |
| uniform: approximate top-K through the parallel batch API | 1.613 ms | 61.806 ms | 0.644 | Weavatrix 39.86x faster (37.89x–40.96x) |

- Uniform random vectors in this many dimensions are close to mutually orthogonal, which is the worst case for any graph index; this corpus exists so the default policy's recall is not mistaken for a universal number.

### weavatrix-clone vs jscpd

How many planted duplicate pairs does each detector find, and how long does it take?

The two engines do not emit identical reports, so the shared contract is planted ground truth: for how many duplicate file pairs did each tool report a clone covering both files. jscpd matches token sequences literally, so renamed duplicates are a capability gap, not a tuning difference.

Corpus: `{"files":720,"bytes":467184,"plantedExactPairs":60,"plantedRenamedPairs":60,"minTokens":50}`

| Contract | Weavatrix | Competitor | Result |
| --- | ---: | ---: | ---: |
| planted duplicate pairs found over the whole corpus | 70.229 ms | 1236.213 ms | Weavatrix 17.88x faster (17.60x–18.08x) |

- Weavatrix recall: exact 1.000, renamed 1.000, unplanted pairs 0
- Competitor recall: exact 1.000, renamed 0.000, unplanted pairs 0

