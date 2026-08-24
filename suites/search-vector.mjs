import { createRequire } from 'node:module'
import { measureOne, measurePair, requireEqual, row } from '../harness/measure.mjs'
import { lcg } from '../harness/corpus.mjs'

const require = createRequire(import.meta.url)
const { VectorIndex } = require('weavatrix-search-vector')

export const meta = {
  name: 'weavatrix-search-vector',
  competitor: 'exact brute force in JavaScript',
  question: 'How fast are nearest neighbours, and how much recall does the approximate path actually keep?',
  competitorNote:
    'Recall is measured, not assumed: the JavaScript baseline computes the exact answer, the exact Weavatrix path must return the identical key list before anything is timed, and every approximate row reports its overlap with that answer.',
}

function normalize(vector) {
  let squared = 0
  for (let index = 0; index < vector.length; index += 1) squared += vector[index] * vector[index]
  const scale = 1 / Math.sqrt(squared)
  const unit = new Float32Array(vector.length)
  for (let index = 0; index < vector.length; index += 1) unit[index] = vector[index] * scale
  return unit
}

async function corpusRun({ rounds, corpus, count, dimensions, queries, neighbours, clusters }) {
  const random = lcg()
  const centroids = Array.from({ length: clusters }, () =>
    Float32Array.from({ length: dimensions }, () => random() * 2 - 1))
  const sample = (index) => corpus === 'uniform'
    ? Float32Array.from({ length: dimensions }, () => random() * 2 - 1)
    : Float32Array.from(centroids[index % clusters], (value) => value + (random() * 2 - 1) * 0.35)

  const vectors = new Float32Array(count * dimensions)
  for (let index = 0; index < count; index += 1) vectors.set(sample(index), index * dimensions)
  const keys = Float64Array.from({ length: count }, (_, index) => index + 1)
  const queryVectors = Array.from({ length: queries }, (_, index) => normalize(sample(index * 7)))

  const unit = new Float32Array(count * dimensions)
  for (let index = 0; index < count; index += 1) {
    unit.set(normalize(vectors.subarray(index * dimensions, (index + 1) * dimensions)), index * dimensions)
  }

  const bruteForce = () => queryVectors.map((query) => {
    const best = []
    for (let index = 0; index < count; index += 1) {
      let dot = 0
      const offset = index * dimensions
      for (let axis = 0; axis < dimensions; axis += 1) dot += unit[offset + axis] * query[axis]
      const distance = 1 - dot
      if (best.length < neighbours || distance < best[best.length - 1].distance) {
        best.push({ key: index + 1, distance })
        best.sort((left, right) => left.distance - right.distance || left.key - right.key)
        if (best.length > neighbours) best.pop()
      }
    }
    return best.map((hit) => hit.key)
  })

  const index = VectorIndex.build({ keys, vectors }, { dimensions, metric: 'cosine' })
  const tuned = { expansion: 128, routingProbes: 8 }
  const exact = () => queryVectors.map((query) => index.search(query, neighbours, { exact: true }).map((hit) => hit.key))
  const approximate = () => queryVectors.map((query) => index.search(query, neighbours).map((hit) => hit.key))
  const widened = () => queryVectors.map((query) => index.search(query, neighbours, tuned).map((hit) => hit.key))
  const batched = () => index.searchBatch(queryVectors, neighbours).map((hits) => hits.map((hit) => hit.key))

  const truth = bruteForce()
  requireEqual(`${corpus} exact top-K`, exact(), truth)
  requireEqual(`${corpus} batch equals single-query`, batched(), approximate())

  const recallOf = (answers) => {
    let hits = 0
    for (let query = 0; query < truth.length; query += 1) {
      const expected = new Set(truth[query])
      for (const key of answers[query]) if (expected.has(key)) hits += 1
    }
    return Number((hits / (truth.length * neighbours)).toFixed(4))
  }

  const [exactMs, baselineMs] = await measurePair(exact, bruteForce, rounds)
  const [approximateMs, repeatBaselineMs] = await measurePair(approximate, bruteForce, rounds)
  const widenedMs = await measureOne(widened, rounds)
  const batchMs = await measureOne(batched, rounds)

  return {
    corpus,
    rows: [
      row({
        contract: `${corpus}: exact top-K`,
        parity: 'identical key list',
        weavatrixMs: exactMs,
        competitorMs: baselineMs,
        extra: { recall: 1 },
      }),
      row({
        contract: `${corpus}: approximate top-K, default policy`,
        parity: 'measured against the exact answer',
        weavatrixMs: approximateMs,
        competitorMs: repeatBaselineMs,
        extra: { recall: recallOf(approximate()) },
      }),
      row({
        contract: `${corpus}: approximate top-K, expansion 128 and 8 routing probes`,
        parity: 'measured against the exact answer',
        weavatrixMs: widenedMs,
        competitorMs: repeatBaselineMs,
        extra: { recall: recallOf(widened()) },
      }),
      row({
        contract: `${corpus}: approximate top-K through the parallel batch API`,
        parity: 'measured against the exact answer',
        weavatrixMs: batchMs,
        competitorMs: repeatBaselineMs,
        extra: { recall: recallOf(batched()) },
      }),
    ],
    estimatedMemoryBytes: index.estimatedMemoryBytes,
  }
}

const NOTES = {
  clustered: 'The clustered corpus stands in for real embeddings, which cluster.',
  uniform:
    'Uniform random vectors in this many dimensions are close to mutually orthogonal, which is the worst case for any graph index; this corpus exists so the default policy\'s recall is not mistaken for a universal number.',
}

export async function run({ rounds, scale, variant = 'clustered' }) {
  const shape = scale === 'quick'
    ? { count: 5_000, dimensions: 64, queries: 20, neighbours: 10, clusters: 100 }
    : { count: 20_000, dimensions: 64, queries: 50, neighbours: 10, clusters: 200 }

  const measured = await corpusRun({ rounds, corpus: variant, ...shape })

  return {
    ...meta,
    name: `${meta.name} (${variant})`,
    corpus: { ...shape, corpus: variant },
    rows: measured.rows,
    notes: [NOTES[variant]],
  }
}
