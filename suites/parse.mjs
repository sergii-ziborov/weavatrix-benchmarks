import { createRequire } from 'node:module'
import ts from 'typescript'
import { measurePair, requireEqual, row } from '../harness/measure.mjs'

const require = createRequire(import.meta.url)
const { extract } = require('weavatrix-parse')

export const meta = {
  name: 'weavatrix-parse',
  competitor: `typescript ${ts.version}`,
  question: 'How fast is extracting imports, function declarations, and calls with exact positions?',
  competitorNote:
    'TypeScript 7 removed the JavaScript compiler API from the npm package, so 5.9.3 is the last released build that can run this contract in process.',
}

function fixture(functions) {
  return ["import { helper } from './helper'", ...Array.from({ length: functions }, (_, index) =>
    `export function fn${index}(value: number) { return helper(value + ${index}) }`), ''].join('\n')
}

function order(facts) {
  return facts.sort((left, right) =>
    left.line - right.line || left.kind.localeCompare(right.kind) || left.name.localeCompare(right.name))
}

function weavatrixFacts(source) {
  const facts = extract(source, 'typescript')
  const extracted = []
  for (const item of facts.imports) {
    extracted.push({ kind: 'import', name: item.specifier, line: item.span.line })
  }
  for (const item of facts.declarations) {
    if (item.kind === 'function') extracted.push({ kind: 'function', name: item.name, line: item.span.line })
  }
  for (const item of facts.references) {
    if (item.kind === 'call') extracted.push({ kind: 'call', name: item.name, line: item.span.line })
  }
  return order(extracted)
}

function typescriptFacts(source) {
  const file = ts.createSourceFile('fixture.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const extracted = []
  const lineOf = (node) => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      extracted.push({ kind: 'import', name: node.moduleSpecifier.text, line: lineOf(node) })
    } else if (ts.isFunctionDeclaration(node) && node.name) {
      extracted.push({ kind: 'function', name: node.name.text, line: lineOf(node) })
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      extracted.push({ kind: 'call', name: node.expression.text, line: lineOf(node.expression) })
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return order(extracted)
}

export async function run({ rounds, scale }) {
  const sizes = scale === 'quick' ? [50, 500] : [50, 500, 12_000]
  const rows = []
  for (const functions of sizes) {
    const source = fixture(functions)
    const facts = weavatrixFacts(source)
    requireEqual(`${functions} functions`, facts, typescriptFacts(source))
    const [weavatrixMs, typescriptMs] = await measurePair(
      () => weavatrixFacts(source),
      () => typescriptFacts(source),
      rounds,
    )
    rows.push(row({
      contract: `${Buffer.byteLength(source).toLocaleString('en-US')} source bytes, ${facts.length.toLocaleString('en-US')} facts`,
      parity: 'identical {kind, name, line} array',
      weavatrixMs,
      competitorMs: typescriptMs,
      extra: { sourceBytes: Buffer.byteLength(source), facts: facts.length },
    }))
  }
  rows.at(-1).note =
    'the margin narrows on one enormous file because the measured time stops being parsing and becomes the JSON boundary'
  return { ...meta, corpus: { sizes }, rows }
}
