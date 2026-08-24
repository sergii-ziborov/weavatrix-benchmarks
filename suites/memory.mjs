import { createRequire } from 'node:module'
import Graphology from 'graphology'
import { measurePair, requireEqual, row } from '../harness/measure.mjs'

const require = createRequire(import.meta.url)
const { Memory } = require('weavatrix-memory')

export const meta = {
  name: 'weavatrix-memory',
  competitor: 'graphology',
  question: 'How fast is compiling a bounded agent context out of bitemporal, evidence-carrying facts?',
}

export async function run({ rounds, scale }) {
  const count = scale === 'quick' ? 2_000 : 10_000
  const nodes = Array.from({ length: count }, (_, index) => ({
    id: `node:${index}`,
    kind: 'symbol',
    label: `Symbol ${index}`,
  }))
  const facts = []
  for (let index = 0; index < count - 1; index += 1) {
    facts.push({
      id: `fact:${index}`,
      source: `node:${index}`,
      relation: 'depends_on',
      target: `node:${index + 1}`,
      validFrom: 1,
      recordedAt: 1,
      agentId: 'agent:bench',
      sessionId: 'session:bench',
      evidence: [{ kind: 'benchmark', source: 'fixture' }],
    })
  }

  const memory = new Memory({ nodes, facts, knownAt: 1 })
  const graph = new Graphology({ type: 'directed' })
  for (const node of nodes) graph.addNode(node.id)
  for (const fact of facts) graph.addDirectedEdgeWithKey(fact.id, fact.source, fact.target)

  const seed = `node:${Math.floor(count / 2)}`
  const graphologyDepth2 = () => {
    const seen = new Set([seed])
    let frontier = [seed]
    for (let depth = 0; depth < 2; depth += 1) {
      const next = []
      for (const id of frontier) {
        graph.forEachNeighbor(id, (other) => {
          if (!seen.has(other)) {
            seen.add(other)
            next.push(other)
          }
        })
      }
      frontier = next
    }
    return [...seen].sort()
  }
  const weavatrixDepth2 = () => memory
    .compileContext({ seeds: [seed], validAt: 1, knownAt: 1, tokenBudget: 100_000, maxDepth: 2 })
    .view.nodes.map((node) => node.id)
    .sort()

  requireEqual('depth-2 neighborhood', weavatrixDepth2(), graphologyDepth2())
  const [weavatrixMs, graphologyMs] = await measurePair(weavatrixDepth2, graphologyDepth2, rounds)

  return {
    ...meta,
    corpus: { nodes: count, facts: facts.length },
    rows: [
      row({
        contract: 'depth-2 neighborhood node ids on a directed chain',
        parity: 'identical sorted node ids',
        weavatrixMs,
        competitorMs: graphologyMs,
        note: 'graphology measures the overlapping topology query only; Weavatrix also filters temporal validity, enforces a token budget, and materializes the bundle with provenance. A depth-2 walk on a chain reaches five nodes, so the competitor median sits at timer resolution: read this row as "graphology wins the topology-only query", not as a calibrated multiple',
      }),
    ],
  }
}
