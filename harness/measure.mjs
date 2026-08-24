// The one timing implementation every suite uses.
//
// Rules, applied identically everywhere:
//   * both sides must return an equal result before either is timed;
//   * two warm-up rounds are discarded;
//   * execution order alternates each round, so neither side always runs on a
//     colder cache;
//   * the reported number is the median of the measured rounds, never the mean
//     and never the minimum.

import { performance } from 'node:perf_hooks'

export const WARMUP_ROUNDS = 2

export function median(samples) {
  const sorted = [...samples].sort((left, right) => left - right)
  return Number(sorted[Math.floor(sorted.length / 2)].toFixed(3))
}

export function time(operation) {
  const start = performance.now()
  operation()
  return performance.now() - start
}

export async function timeAsync(operation) {
  const start = performance.now()
  await operation()
  return performance.now() - start
}

/** Runs both sides `rounds` times in alternating order and returns medians. */
export async function measurePair(left, right, rounds) {
  const leftSamples = []
  const rightSamples = []
  for (let round = 0; round < rounds + WARMUP_ROUNDS; round += 1) {
    let leftElapsed
    let rightElapsed
    if (round % 2 === 0) {
      leftElapsed = await timeAsync(left)
      rightElapsed = await timeAsync(right)
    } else {
      rightElapsed = await timeAsync(right)
      leftElapsed = await timeAsync(left)
    }
    if (round >= WARMUP_ROUNDS) {
      leftSamples.push(leftElapsed)
      rightSamples.push(rightElapsed)
    }
  }
  return [median(leftSamples), median(rightSamples)]
}

/** Times one side alone, for rows with no comparable competitor. */
export async function measureOne(operation, rounds) {
  const samples = []
  for (let round = 0; round < rounds + WARMUP_ROUNDS; round += 1) {
    const elapsed = await timeAsync(operation)
    if (round >= WARMUP_ROUNDS) samples.push(elapsed)
  }
  return median(samples)
}

export function requireEqual(label, actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`parity failure in "${label}"`)
  }
}

/**
 * One comparison row.
 *
 * `parity` states what both sides had to agree on before timing; `note`
 * records anything the ratio alone would misrepresent.
 */
export function row({ contract, parity, weavatrixMs, competitorMs, note, extra }) {
  return {
    contract,
    parity,
    weavatrixMs,
    competitorMs,
    ratio: competitorMs === null ? null : Number((competitorMs / weavatrixMs).toFixed(2)),
    ...(note ? { note } : {}),
    ...(extra ?? {}),
  }
}
