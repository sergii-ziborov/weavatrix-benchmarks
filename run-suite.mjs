// Runs exactly one suite and prints its record as JSON on stdout.
//
// `run.mjs` spawns this once per suite. Suites therefore never share a heap:
// measuring jscpd in a process that had already built a 50,000-node graph and
// a 20,000-vector index made it roughly twice as slow, which would have shown
// up as a Weavatrix win that the engine had not earned.

const option = (name, fallback) => {
  const found = process.argv.find((argument) => argument.startsWith(`--${name}=`))
  return found === undefined ? fallback : found.slice(name.length + 3)
}

const suite = option('suite')
if (!suite) {
  process.stderr.write('usage: run-suite.mjs --suite=<name> [--rounds=N] [--scale=quick]\n')
  process.exit(2)
}

const scale = option('scale', 'full')
const rounds = Number(option('rounds', scale === 'quick' ? 3 : 7))
const variant = option('variant')

try {
  const module = await import(`./suites/${suite}.mjs`)
  const result = await module.run({ rounds, scale, ...(variant ? { variant } : {}) })
  process.stdout.write(`\n<<<RESULT>>>${JSON.stringify(result)}<<<END>>>\n`)
} catch (error) {
  process.stdout.write(`\n<<<ERROR>>>${JSON.stringify({ message: error?.message ?? String(error) })}<<<END>>>\n`)
  process.exit(1)
}
