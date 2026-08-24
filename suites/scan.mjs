import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fdir } from 'fdir'
import { measurePair, requireEqual, row } from '../harness/measure.mjs'
import { directoryBytes, removeRoot, temporaryRoot } from '../harness/corpus.mjs'

const require = createRequire(import.meta.url)
const { scanRepositorySync } = require('weavatrix-scan')

export const meta = {
  name: 'weavatrix-scan',
  competitor: 'fdir',
  question: 'How fast is an ignore-aware repository walk that also returns file metadata?',
}

export async function run({ rounds, scale }) {
  const files = scale === 'quick' ? 4_000 : 20_000
  const root = temporaryRoot('scan')
  try {
    const directories = Math.ceil(files / 200)
    for (let directory = 0; directory < directories; directory += 1) {
      const target = path.join(root, `d${directory}`)
      fs.mkdirSync(target)
      const count = Math.min(200, files - directory * 200)
      for (let index = 0; index < count; index += 1) {
        fs.writeFileSync(path.join(target, `f${index}.txt`), 'x')
      }
    }

    const weavatrixPaths = () => scanRepositorySync(root, { metadataOnly: true, selectedFilesOnly: true })
      .files.map((file) => file.relative)
    const fdirPaths = () => new fdir()
      .withRelativePaths()
      .crawl(root)
      .sync()
      .map((file) => file.replaceAll('\\', '/'))
      .sort()
    const weavatrixMeta = () => scanRepositorySync(root, { metadataOnly: true, selectedFilesOnly: true })
      .files.map((file) => ({ relative: file.relative, bytes: file.bytes }))
    const fdirMeta = () => fdirPaths()
      .map((relative) => ({ relative, bytes: fs.statSync(path.join(root, relative)).size }))

    requireEqual('sorted relative paths', weavatrixPaths(), fdirPaths())
    requireEqual('paths and byte sizes', weavatrixMeta(), fdirMeta())

    const [pathsMs, fdirPathsMs] = await measurePair(weavatrixPaths, fdirPaths, rounds)
    const [metaMs, fdirMetaMs] = await measurePair(weavatrixMeta, fdirMeta, rounds)

    return {
      ...meta,
      corpus: { files, bytes: directoryBytes(root) },
      rows: [
        row({
          contract: 'sorted relative paths',
          parity: 'identical path array',
          weavatrixMs: pathsMs,
          competitorMs: fdirPathsMs,
          note: 'the narrow-walker row: fdir returns raw paths while Weavatrix still performs its scanner metadata work, so the two land close together and the ordering flips between runs',
        }),
        row({
          contract: 'sorted relative paths plus byte sizes',
          parity: 'identical {relative, bytes} array',
          weavatrixMs: metaMs,
          competitorMs: fdirMetaMs,
          note: 'the equal consumer-facing contract; fdir needs one statSync per path',
        }),
      ],
    }
  } finally {
    removeRoot(root)
  }
}
