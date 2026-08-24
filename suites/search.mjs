import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fdir } from 'fdir'
import { measurePair, requireEqual, row } from '../harness/measure.mjs'
import { directoryBytes, removeRoot, temporaryRoot } from '../harness/corpus.mjs'

const require = createRequire(import.meta.url)
const { searchSync, buildIndexSync } = require('weavatrix-search')

export const meta = {
  name: 'weavatrix-search',
  competitor: 'fdir + node:fs',
  question: 'How fast is finding every matching line in a repository, cold and then repeatedly?',
  competitorNote:
    'This is not a comparison against ripgrep. ripgrep is not an npm library; the row measures what a Node or Bun consumer would otherwise write.',
}

export async function run({ rounds, scale }) {
  const files = scale === 'quick' ? 400 : 2_000
  const lines = 200
  const needle = 'weavatrixNeedle'
  const root = temporaryRoot('search')
  try {
    const directories = Math.ceil(files / 100)
    for (let directory = 0; directory < directories; directory += 1) {
      const target = path.join(root, `pkg${directory}`)
      fs.mkdirSync(target)
      const count = Math.min(100, files - directory * 100)
      for (let index = 0; index < count; index += 1) {
        const body = Array.from({ length: lines }, (_, line) =>
          line === 7 && index % 25 === 0
            ? `export const value${line} = ${needle}(${index})`
            : `export const value${line} = compute(${index}, ${line})`)
        fs.writeFileSync(path.join(target, `module${index}.ts`), `${body.join('\n')}\n`)
      }
    }

    const order = (matches) => matches.sort((left, right) =>
      left.path.localeCompare(right.path) || left.lineNumber - right.lineNumber)
    const shape = (found) => ({ path: found.path, lineNumber: found.lineNumber, line: found.line })

    const weavatrix = () => order(searchSync(root, needle).matches.map(shape))
    const baseline = () => {
      const crawled = new fdir().withRelativePaths().crawl(root).sync()
      const matches = []
      for (const relative of crawled) {
        const normalized = relative.replaceAll('\\', '/')
        const split = fs.readFileSync(path.join(root, relative), 'utf8').split('\n')
        for (let index = 0; index < split.length; index += 1) {
          if (split[index].includes(needle)) {
            matches.push({ path: normalized, lineNumber: index + 1, line: split[index] })
          }
        }
      }
      return order(matches)
    }

    const expected = weavatrix()
    requireEqual('cold repository search', expected, baseline())
    if (expected.length === 0) throw new Error('benchmark corpus produced no matches')

    const index = buildIndexSync(root)
    const indexed = () => order(index.searchSync(needle).matches.map(shape))
    requireEqual('indexed repeat query', indexed(), expected)

    const [coldMs, coldBaselineMs] = await measurePair(weavatrix, baseline, rounds)
    const [indexedMs, repeatBaselineMs] = await measurePair(indexed, baseline, rounds)

    return {
      ...meta,
      corpus: { files, lines, bytes: directoryBytes(root), matches: expected.length },
      rows: [
        row({
          contract: 'cold repository search',
          parity: 'identical sorted {path, lineNumber, line} list',
          weavatrixMs: coldMs,
          competitorMs: coldBaselineMs,
          note: 'Weavatrix also applies ignore rules, binary detection, and encoding handling that the baseline skips',
        }),
        row({
          contract: 'repeat query over an unchanged corpus through a persistent index',
          parity: 'identical sorted {path, lineNumber, line} list',
          weavatrixMs: indexedMs,
          competitorMs: repeatBaselineMs,
          note: 'the case an editor or agent actually hits; the baseline re-reads the whole corpus every time',
        }),
      ],
    }
  } finally {
    removeRoot(root)
  }
}
