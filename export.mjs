// Writes each engine repository's node/benchmark/RESULTS.md from the recorded
// runs in results/. No package documents a hand-typed number.
//
//   node export.mjs             write every package that has a sibling checkout
//   node export.mjs --dry-run   print what would be written

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const dryRun = process.argv.includes('--dry-run')

const REPOSITORIES = {
  'weavatrix-scan': 'weavatrix-scan',
  'weavatrix-parse': 'weavatrix-parse',
  'weavatrix-graph': 'weavatrix-graph',
  'weavatrix-memory': 'weavatrix-memory',
  'weavatrix-search': 'weavatrix-search',
  'weavatrix-search-vector': 'weavatrix-search-vector',
  'weavatrix-clone': 'weavatrix-clone',
}

const directory = path.join(here, 'results')
const ORDER = ['node.json', 'bun.json']
const records = fs.readdirSync(directory)
  .filter((file) => file.endsWith('.json'))
  .sort((left, right) => (ORDER.indexOf(left) + 1 || 99) - (ORDER.indexOf(right) + 1 || 99))
  .map((file) => JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')))

if (records.length === 0) {
  console.error('no results found; run `node run.mjs` and `bun run.mjs` first')
  process.exit(2)
}

const baseName = (name) => name.replace(/ \(.*\)$/, '')
const ms = (value) => `${value.toFixed(3)} ms`
const ratio = (value) => `${value.toFixed(2)}x`
const recall = (value) => (value === undefined ? '—' : value.toFixed(3))
const verdict = (entry) => {
  const side = entry.ratio >= 1
    ? `Weavatrix ${ratio(entry.ratio)}`
    : `competitor ${ratio(1 / entry.ratio)}`
  if (entry.ratioMin === undefined || entry.ratioMin === entry.ratioMax) return `${side} faster`
  const low = entry.ratio >= 1 ? entry.ratioMin : 1 / entry.ratioMax
  const high = entry.ratio >= 1 ? entry.ratioMax : 1 / entry.ratioMin
  return `${side} faster (${ratio(low)}–${ratio(high)})`
}

for (const [packageName, repository] of Object.entries(REPOSITORIES)) {
  const target = path.join(here, '..', repository, 'node', 'benchmark', 'RESULTS.md')
  if (!fs.existsSync(path.dirname(target))) {
    console.error(`skipping ${packageName}: ${path.dirname(target)} is not checked out`)
    continue
  }

  const first = records[0]
  const environment = first.environment
  const described = records.flatMap((record) => record.suites)
    .find((suite) => baseName(suite.name) === packageName)
  if (!described) {
    console.error(`skipping ${packageName}: no recorded suite`)
    continue
  }

  const lines = []
  lines.push('# Node.js and Bun benchmark snapshot', '')
  lines.push(
    'This file is generated. Every number below was produced by the',
    '[weavatrix-benchmarks](https://github.com/Weavatrix/weavatrix-benchmarks)',
    'harness and copied out of its recorded run; none of it is typed by hand.',
    'That repository states the rules every suite obeys, including what each',
    'row had to prove equal before it was allowed to be timed.',
    '',
  )
  lines.push(`**Question.** ${described.question}`, '')
  lines.push(`**Competitor.** \`${described.competitor}\``, '')
  lines.push('| Property | Value |', '| --- | --- |')
  lines.push(`| Measured | ${environment.measuredAt} |`)
  lines.push(`| Platform | ${environment.platform}, ${environment.osRelease} |`)
  lines.push(`| CPU | ${environment.cpu} (${environment.logicalCores} logical cores) |`)
  lines.push(`| Memory | ${(environment.totalMemoryBytes / 1024 ** 3).toFixed(1)} GiB |`)
  lines.push(`| Rounds | ${first.rounds} measured, after 2 warm-ups, alternating order, median reported |`)
  lines.push(`| Independent runs | ${first.repeat ?? 1} per suite, each in a fresh process; the table shows the median and the spread |`)
  lines.push(`| Package | ${packageName} ${environment.packages[packageName]} |`)
  lines.push('')

  const notes = new Set()

  for (const record of records) {
    const suites = record.suites.filter((suite) => baseName(suite.name) === packageName)
    if (suites.length === 0) continue
    for (const suite of suites) {
      for (const note of suite.notes ?? []) notes.add(note)
      if (suite.competitorNote) notes.add(suite.competitorNote)
      for (const entry of suite.rows) if (entry.note) notes.add(`**${entry.contract}** — ${entry.note}`)
    }

    const hasRecall = suites.some((suite) => suite.rows.some((entry) => entry.recall !== undefined))
    lines.push(`## ${record.environment.runtime}`, '')
    lines.push(`Corpus: \`${JSON.stringify(suites.map((suite) => suite.corpus))}\``, '')
    lines.push(
      hasRecall
        ? '| Contract | Parity | Weavatrix | Competitor | Recall | Result |'
        : '| Contract | Parity | Weavatrix | Competitor | Result |',
      hasRecall ? '| --- | --- | ---: | ---: | ---: | ---: |' : '| --- | --- | ---: | ---: | ---: |',
    )
    for (const suite of suites) {
      for (const entry of suite.rows) {
        lines.push(hasRecall
          ? `| ${entry.contract} | ${entry.parity} | ${ms(entry.weavatrixMs)} | ${ms(entry.competitorMs)} | ${recall(entry.recall)} | ${verdict(entry)} |`
          : `| ${entry.contract} | ${entry.parity} | ${ms(entry.weavatrixMs)} | ${ms(entry.competitorMs)} | ${verdict(entry)} |`)
        if (entry.weavatrix && entry.jscpd) {
          notes.add(`Weavatrix recall on the planted pairs: exact ${recall(entry.weavatrix.exactRecall)}, renamed ${recall(entry.weavatrix.renamedRecall)}, pairs reported that were never planted: ${entry.weavatrix.unplantedFilePairs}.`)
          notes.add(`Competitor recall on the planted pairs: exact ${recall(entry.jscpd.exactRecall)}, renamed ${recall(entry.jscpd.renamedRecall)}, pairs reported that were never planted: ${entry.jscpd.unplantedFilePairs}.`)
        }
      }
    }
    lines.push('')
  }

  if (notes.size > 0) {
    lines.push('## Reading these rows', '')
    for (const note of notes) lines.push(`- ${note}`)
    lines.push('')
  }
  lines.push('## Reproduce', '')
  lines.push('```console')
  lines.push('git clone https://github.com/Weavatrix/weavatrix-benchmarks')
  lines.push('cd weavatrix-benchmarks && npm ci')
  lines.push(`node run.mjs --suite=${packageName.replace('weavatrix-', '')}`)
  lines.push(`bun run.mjs --suite=${packageName.replace('weavatrix-', '')}`)
  lines.push('node export.mjs')
  lines.push('```', '')
  lines.push(
    'CPU, memory bandwidth, filesystem, antivirus, and JavaScript engine',
    'version all move these timings. Treat them as a reproducible snapshot of',
    'the environment above, not as a universal result.',
  )

  const body = `${lines.join('\n')}\n`
  if (dryRun) {
    console.log(`--- ${path.relative(here, target)} (${body.length} bytes)`)
  } else {
    fs.writeFileSync(target, body)
    console.log(`wrote ${path.relative(here, target)}`)
  }
}
