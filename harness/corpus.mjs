// Deterministic corpus generation shared by the filesystem suites.
//
// No `Math.random`: a 32-bit LCG keeps every generated corpus byte-identical
// across runs, machines, and runtimes.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function lcg(seed = 0x2545_f491) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state / 4_294_967_296
  }
}

export function temporaryRoot(name) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `weavatrix-bench-${name}-`))
}

export function removeRoot(root) {
  fs.rmSync(root, { recursive: true, force: true })
}

export function directoryBytes(root) {
  let total = 0
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const target = path.join(root, entry.name)
    if (entry.isDirectory()) {
      total += directoryBytes(target)
    } else if (entry.isFile()) {
      total += fs.statSync(target).size
    }
  }
  return total
}

/** `fast-glob`, which jscpd uses, only accepts POSIX separators. */
export function globPath(target) {
  return target.split(path.sep).join('/')
}
