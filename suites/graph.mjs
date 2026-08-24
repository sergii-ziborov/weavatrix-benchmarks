import { createRequire } from 'node:module'
import Graphology from 'graphology'
import { measurePair, requireEqual, row } from '../harness/measure.mjs'

const require = createRequire(import.meta.url)
const { Graph } = require('weavatrix-graph')

export const meta = {
  name: 'weavatrix-graph',
  competitor: 'graphology',
  question: 'How fast is a directed traversal over a code graph that carries provenance on every edge?',
}

export async function run({ rounds, scale }) {
  const size = scale === 'quick' ? 10_000 : 50_000
  const nodes = Array.from({ length: size }, (_, index) => ({
    id: `n${index}`,
    label: `n${index}`,
    kind: 'function',
  }))
  const edges = []
  for (let index = 0; index < size - 3; index += 1) {
    for (const offset of [1, 2, 3]) {
      edges.push({
        source: `n${index}`,
        target: `n${index + offset}`,
        kind: 'calls',
        provenance: { extractor: 'bench', evidence: 'parsed', confidence: 'exact' },
      })
    }
  }

  const weavatrix = new Graph({ nodes, edges })
  const competitor = new Graphology({ type: 'directed', multi: false, allowSelfLoops: true })
  for (const node of nodes) competitor.addNode(node.id)
  for (const edge of edges) competitor.mergeEdge(edge.source, edge.target)

  const graphologyBfs = (start) => {
    const queue = [start]
    const visited = new Set(queue)
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      for (const neighbor of competitor.outNeighbors(queue[cursor])) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor)
          queue.push(neighbor)
        }
      }
    }
    return queue
  }

  const weavatrixBfs = () => weavatrix.bfs('n0')
  requireEqual('materialized BFS order', weavatrixBfs(), graphologyBfs('n0'))

  const [bfsMs, graphologyMs] = await measurePair(weavatrixBfs, () => graphologyBfs('n0'), rounds)

  return {
    ...meta,
    corpus: { nodes: size, edges: edges.length },
    rows: [
      row({
        contract: 'materialized directed BFS node ids',
        parity: 'identical visit order',
        weavatrixMs: bfsMs,
        competitorMs: graphologyMs,
        note: 'graphology stores a plain topology; the Weavatrix graph also retains typed provenance per edge',
      }),
    ],
  }
}
