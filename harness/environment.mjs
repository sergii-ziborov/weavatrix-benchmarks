// Captures everything a reader needs to judge whether a number is comparable
// to one measured somewhere else.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

export const PACKAGES = [
  'weavatrix-scan',
  'weavatrix-parse',
  'weavatrix-graph',
  'weavatrix-memory',
  'weavatrix-search',
  'weavatrix-search-vector',
  'weavatrix-clone',
]

export const COMPETITORS = ['fdir', 'graphology', 'typescript', 'jscpd']

function versionOf(name) {
  try {
    const entry = require.resolve(name)
    let directory = path.dirname(entry)
    for (let depth = 0; depth < 8; depth += 1) {
      const manifest = path.join(directory, 'package.json')
      if (fs.existsSync(manifest)) {
        const parsed = JSON.parse(fs.readFileSync(manifest, 'utf8').replace(/^﻿/, ''))
        if (parsed.name === name) return parsed.version
      }
      const parent = path.dirname(directory)
      if (parent === directory) break
      directory = parent
    }
    return 'unknown'
  } catch {
    return 'absent'
  }
}

export function runtime() {
  return process.versions.bun ? `bun ${process.versions.bun}` : `node ${process.version.slice(1)}`
}

export function environment(stamp) {
  const cpus = os.cpus()
  return {
    measuredAt: stamp,
    runtime: runtime(),
    platform: `${process.platform} ${process.arch}`,
    osRelease: os.release(),
    cpu: cpus[0]?.model?.trim() ?? 'unknown',
    logicalCores: cpus.length,
    totalMemoryBytes: os.totalmem(),
    packages: Object.fromEntries(PACKAGES.map((name) => [name, versionOf(name)])),
    competitors: Object.fromEntries(COMPETITORS.map((name) => [name, versionOf(name)])),
  }
}
