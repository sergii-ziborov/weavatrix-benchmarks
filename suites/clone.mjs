import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { measurePair, row } from '../harness/measure.mjs'
import { directoryBytes, globPath, removeRoot, temporaryRoot } from '../harness/corpus.mjs'

const require = createRequire(import.meta.url)
const { detectRepositorySync } = require('weavatrix-clone')
// jscpd's ESM build imports `colors/safe` without an extension, which Node's
// ESM resolver rejects. Its CommonJS entry point is unaffected.
const { detectClones } = require('jscpd')

export const meta = {
  name: 'weavatrix-clone',
  competitor: 'jscpd',
  question: 'How many planted duplicate pairs does each detector find, and how long does it take?',
  competitorNote:
    'The two engines do not emit identical reports, so the shared contract is planted ground truth: for how many duplicate file pairs did each tool report a clone covering both files. jscpd matches token sequences literally, so renamed duplicates are a capability gap, not a tuning difference.',
}

function unit(seed, names) {
  return [
    `export function ${names.fn}(source) {`,
    `  const ${names.a} = source.map((entry) => entry.value * ${seed})`,
    `  const ${names.b} = ${names.a}.filter((value) => value > ${seed % 7})`,
    ...Array.from({ length: 10 }, (_, line) => `  const ${names.c}${line} = combine(${names.b}, ${line}, ${seed})`),
    `  const ${names.d} = ${names.c}0 + ${names.c}1 + ${names.c}2`,
    `  if (${names.d} > ${seed * 13}) { throw new Error("${seed}") }`,
    `  return { ${names.a}, ${names.b}, ${names.d} }`,
    '}',
    '',
  ].join('\n')
}

const plain = (suffix) => ({ fn: `run${suffix}`, a: 'mapped', b: 'kept', c: 'step', d: 'total' })
const renamed = (suffix) => ({ fn: `execute${suffix}`, a: 'projected', b: 'retained', c: 'phase', d: 'aggregate' })

export async function run({ rounds, scale }) {
  const pairs = scale === 'quick' ? 20 : 60
  const fillers = scale === 'quick' ? 120 : 480
  const minTokens = 50
  const root = temporaryRoot('clone')
  // jscpd's output directory must live outside the scanned corpus. Leaving it
  // inside makes jscpd re-crawl its own growing output on every later round,
  // which inflates its time and our ratio.
  const jscpdOutput = temporaryRoot('clone-jscpd-output')
  try {
    const truth = { exact: [], renamed: [] }
    for (let index = 0; index < pairs; index += 1) {
      const seed = index + 2
      fs.writeFileSync(path.join(root, `exact${index}_a.ts`), unit(seed, plain(index)))
      fs.writeFileSync(path.join(root, `exact${index}_b.ts`), unit(seed, plain(index)))
      truth.exact.push([`exact${index}_a.ts`, `exact${index}_b.ts`])
    }
    for (let index = 0; index < pairs; index += 1) {
      const seed = index + 2 + pairs
      fs.writeFileSync(path.join(root, `renamed${index}_a.ts`), unit(seed, plain(index)))
      fs.writeFileSync(path.join(root, `renamed${index}_b.ts`), unit(seed, renamed(index)))
      truth.renamed.push([`renamed${index}_a.ts`, `renamed${index}_b.ts`])
    }
    for (let index = 0; index < fillers; index += 1) {
      fs.writeFileSync(path.join(root, `unique${index}.ts`), unit(index + 2 + pairs * 2, plain(`Unique${index}`)))
    }

    const key = (left, right) => [left, right].sort().join('|')
    const planted = new Set([...truth.exact, ...truth.renamed].map(([left, right]) => key(left, right)))
    const score = (reported) => {
      const found = new Set(reported)
      const measure = (list) => list.filter(([left, right]) => found.has(key(left, right))).length
      return {
        exactRecall: Number((measure(truth.exact) / truth.exact.length).toFixed(4)),
        renamedRecall: Number((measure(truth.renamed) / truth.renamed.length).toFixed(4)),
        unplantedFilePairs: [...found].filter((entry) => !planted.has(entry)).length,
      }
    }

    const weavatrix = () => detectRepositorySync(root, { minTokens, repository: { extensions: ['ts'] } })
      .pairs.map((pair) => key(path.basename(pair.left.path), path.basename(pair.right.path)))
    const jscpd = async () => (await detectClones({
      path: [globPath(root)],
      silent: true,
      gitignore: false,
      reporters: [],
      minTokens,
      minLines: 5,
      output: jscpdOutput,
    })).map((clone) => key(path.basename(clone.duplicationA.sourceId), path.basename(clone.duplicationB.sourceId)))

    const weavatrixScore = score(weavatrix())
    const jscpdScore = score(await jscpd())
    const [weavatrixMs, jscpdMs] = await measurePair(weavatrix, jscpd, rounds)

    return {
      ...meta,
      corpus: {
        files: pairs * 4 + fillers,
        bytes: directoryBytes(root),
        plantedExactPairs: pairs,
        plantedRenamedPairs: pairs,
        minTokens,
      },
      rows: [
        row({
          contract: 'planted duplicate pairs found over the whole corpus',
          parity: 'planted ground truth',
          weavatrixMs,
          competitorMs: jscpdMs,
          extra: { weavatrix: weavatrixScore, jscpd: jscpdScore },
        }),
      ],
    }
  } finally {
    removeRoot(root)
    removeRoot(jscpdOutput)
  }
}
