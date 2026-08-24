// Renders results/*.json into RESULTS.md. Never invents a number: every cell
// comes from a recorded run.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const directory = path.join(here, 'results')
const ORDER = ['node.json', 'bun.json']
const records = fs.existsSync(directory)
  ? fs.readdirSync(directory).filter((file) => file.endsWith('.json'))
    .sort((left, right) => (ORDER.indexOf(left) + 1 || 99) - (ORDER.indexOf(right) + 1 || 99) || left.localeCompare(right))
    .map((file) => JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')))
  : []

if (records.length === 0) {
  console.error('no results found; run `npm run bench` first')
  process.exit(2)
}

const ms = (value) => (value === null || value === undefined ? '—' : `${value.toFixed(3)} ms`)
const ratio = (value) => (value === null || value === undefined ? '—' : `${value.toFixed(2)}x`)
const recall = (value) => (value === undefined ? '—' : value.toFixed(3))

const lines = []
lines.push('# Results', '')
lines.push(
  'Every number below was produced by `node run.mjs` and `bun run.mjs` in this',
  'repository and copied out of `results/*.json` unchanged. Read',
  '[METHODOLOGY.md](METHODOLOGY.md) before comparing any of it to a number',
  'measured elsewhere.',
  '',
)

for (const record of records) {
  const environment = record.environment
  lines.push(`## ${environment.runtime}`, '')
  lines.push('| Property | Value |', '| --- | --- |')
  lines.push(`| Measured | ${environment.measuredAt} |`)
  lines.push(`| Platform | ${environment.platform}, ${environment.osRelease} |`)
  lines.push(`| CPU | ${environment.cpu} (${environment.logicalCores} logical cores) |`)
  lines.push(`| Memory | ${(environment.totalMemoryBytes / 1024 ** 3).toFixed(1)} GiB |`)
  lines.push(`| Scale | ${record.scale}, ${record.rounds} measured rounds after 2 warm-ups |`)
  lines.push(`| Independent runs | ${record.repeat ?? 1} per suite, each in a fresh process |`)
  for (const [name, version] of Object.entries(environment.packages)) {
    lines.push(`| ${name} | ${version} |`)
  }
  for (const [name, version] of Object.entries(environment.competitors)) {
    lines.push(`| ${name} (competitor) | ${version} |`)
  }
  lines.push('')

  for (const suite of record.suites) {
    lines.push(`### ${suite.name} vs ${suite.competitor}`, '')
    lines.push(`${suite.question}`, '')
    if (suite.competitorNote) lines.push(suite.competitorNote, '')
    lines.push(`Corpus: \`${JSON.stringify(suite.corpus)}\``, '')
    const hasRecall = suite.rows.some((entry) => entry.recall !== undefined)
    lines.push(
      hasRecall
        ? '| Contract | Weavatrix | Competitor | Recall | Result |'
        : '| Contract | Weavatrix | Competitor | Result |',
      hasRecall ? '| --- | ---: | ---: | ---: | ---: |' : '| --- | ---: | ---: | ---: |',
    )
    for (const entry of suite.rows) {
      const spread = entry.ratioMin === undefined || entry.ratioMin === entry.ratioMax
        ? ''
        : entry.ratio >= 1
          ? ` (${ratio(entry.ratioMin)}–${ratio(entry.ratioMax)})`
          : ` (${ratio(1 / entry.ratioMax)}–${ratio(1 / entry.ratioMin)})`
      const verdict = entry.ratio === null
        ? '—'
        : entry.ratio >= 1
          ? `Weavatrix ${ratio(entry.ratio)} faster${spread}`
          : `competitor ${ratio(1 / entry.ratio)} faster${spread}`
      lines.push(hasRecall
        ? `| ${entry.contract} | ${ms(entry.weavatrixMs)} | ${ms(entry.competitorMs)} | ${recall(entry.recall)} | ${verdict} |`
        : `| ${entry.contract} | ${ms(entry.weavatrixMs)} | ${ms(entry.competitorMs)} | ${verdict} |`)
    }
    lines.push('')
    for (const entry of suite.rows) {
      if (entry.note) lines.push(`- **${entry.contract}** — ${entry.note}`)
      if (entry.weavatrix && entry.jscpd) {
        lines.push(`- Weavatrix recall: exact ${recall(entry.weavatrix.exactRecall)}, renamed ${recall(entry.weavatrix.renamedRecall)}, unplanted pairs ${entry.weavatrix.unplantedFilePairs}`)
        lines.push(`- Competitor recall: exact ${recall(entry.jscpd.exactRecall)}, renamed ${recall(entry.jscpd.renamedRecall)}, unplanted pairs ${entry.jscpd.unplantedFilePairs}`)
      }
    }
    for (const note of suite.notes ?? []) lines.push(`- ${note}`)
    lines.push('')
  }

  if (record.failures.length > 0) {
    lines.push('### Failures', '')
    for (const failure of record.failures) lines.push(`- \`${failure.suite}\`: ${failure.message}`)
    lines.push('')
  }
}

fs.writeFileSync(path.join(here, 'RESULTS.md'), `${lines.join('\n')}\n`)
process.stderr.write('wrote RESULTS.md\n')
