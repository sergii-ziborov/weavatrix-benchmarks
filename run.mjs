// Runs every suite on the current runtime and writes a reproducible record.
//
//   node run.mjs                      every suite, full scale
//   node run.mjs --suite=parse,clone  a subset
//   node run.mjs --scale=quick        smaller corpora, same contracts
//   node run.mjs --rounds=9           more measured rounds
//   node run.mjs --stamp=2026-08-24   the date written into the record
//   bun run.mjs                       the same suites on Bun
//
// Each suite runs in its own child process, so no suite inherits another
// suite's heap. See run-suite.mjs for why that matters.

import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { environment, runtime } from './harness/environment.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
// A suite with several variants runs each one in its own process too: two
// corpora sharing a heap made the second one's JavaScript baseline look
// roughly twice as slow as the first.
const SUITES = {
  scan: [null],
  parse: [null],
  graph: [null],
  memory: [null],
  search: [null],
  'search-vector': ['clustered', 'uniform'],
  clone: [null],
}
const ORDER = Object.keys(SUITES)

function option(name, fallback) {
  const found = process.argv.find((argument) => argument.startsWith(`--${name}=`))
  return found === undefined ? fallback : found.slice(name.length + 3)
}

const scale = option('scale', 'full')
const rounds = Number(option('rounds', scale === 'quick' ? 3 : 7))
const repeat = Math.max(1, Number(option('repeat', 3)))
const stamp = option('stamp', new Date().toISOString().slice(0, 10))
const selected = option('suite', ORDER.join(',')).split(',').map((name) => name.trim()).filter(Boolean)

for (const name of selected) {
  if (!ORDER.includes(name)) {
    console.error(`unknown suite "${name}"; known suites: ${ORDER.join(', ')}`)
    process.exit(2)
  }
}

function extract(output, marker) {
  const start = output.indexOf(`<<<${marker}>>>`)
  if (start === -1) return null
  const end = output.indexOf('<<<END>>>', start)
  if (end === -1) return null
  return JSON.parse(output.slice(start + marker.length + 6, end))
}

const record = { environment: environment(stamp), scale, rounds, repeat, suites: [], failures: [] }

const median = (values) => {
  const sorted = [...values].sort((left, right) => left - right)
  return Number(sorted[Math.floor(sorted.length / 2)].toFixed(3))
}

/**
 * Folds independent runs of one suite into a single record.
 *
 * A laptop under real load moves a ratio by a factor of two between runs, so
 * every row keeps the spread it was measured over: quoting one run's ratio as
 * a fact is how a benchmark stops being reproducible.
 */
function fold(runs) {
  const first = runs[0]
  return {
    ...first,
    runs: runs.length,
    rows: first.rows.map((template, index) => {
      const samples = runs.map((run) => run.rows[index])
      const ratios = samples.map((sample) => sample.ratio).filter((value) => value !== null)
      return {
        ...template,
        weavatrixMs: median(samples.map((sample) => sample.weavatrixMs)),
        competitorMs: median(samples.map((sample) => sample.competitorMs)),
        ratio: ratios.length === 0 ? null : median(ratios),
        ratioMin: ratios.length === 0 ? null : Math.min(...ratios),
        ratioMax: ratios.length === 0 ? null : Math.max(...ratios),
        samples: samples.map((sample) => ({ weavatrixMs: sample.weavatrixMs, competitorMs: sample.competitorMs })),
      }
    }),
  }
}

for (const name of ORDER.filter((entry) => selected.includes(entry))) {
  for (const variant of SUITES[name]) {
    const label = variant ? `${name}:${variant}` : name
    const runs = []
    let failed = false
    for (let attempt = 1; attempt <= repeat && !failed; attempt += 1) {
      process.stderr.write(`running ${label} (${attempt}/${repeat})\n`)
      const child = spawnSync(
        process.execPath,
        [
          path.join(here, 'run-suite.mjs'),
          `--suite=${name}`,
          `--rounds=${rounds}`,
          `--scale=${scale}`,
          ...(variant ? [`--variant=${variant}`] : []),
        ],
        { cwd: here, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
      )
      const output = `${child.stdout ?? ''}`
      const result = extract(output, 'RESULT')
      if (result) {
        runs.push(result)
        continue
      }
      const failure = extract(output, 'ERROR')
      const message = failure?.message ?? `${child.stderr ?? ''}`.trim().split('\n').at(-1) ?? 'no output'
      record.failures.push({ suite: label, message })
      process.stderr.write(`  failed: ${message}\n`)
      failed = true
    }
    if (runs.length > 0 && !failed) record.suites.push(fold(runs))
  }
}

fs.mkdirSync(path.join(here, 'results'), { recursive: true })
const target = path.join(here, 'results', `${runtime().split(' ')[0]}.json`)
fs.writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`)
process.stderr.write(`wrote ${path.relative(here, target)}\n`)
if (record.failures.length > 0) process.exit(1)
