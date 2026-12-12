import { writeFileSync } from 'node:fs'
import { arch, cpus, platform, release as osRelease } from 'node:os'
import { performance } from 'node:perf_hooks'
import { defaultInput, isActive } from '../src/engine/model'
import type { ReleaseInput } from '../src/engine/model'
import { Shipyard, emptySession } from '../src/engine/runtime'
import { evaluateHealth } from '../src/engine/strategies'

const round = (value: number) => Number(value.toFixed(4))
function statistics(samples: number[]) {
  const ordered = samples.slice().sort((left, right) => left - right)
  if (!ordered.length) return null
  return {
    sampleSize: samples.length,
    meanMs: round(samples.reduce((sum, item) => sum + item, 0) / samples.length),
    p95Ms: round(ordered[Math.ceil(ordered.length * 0.95) - 1]),
  }
}
function run(sampleSize: number) {
  const timings = { lifecycle: [] as number[], pipelineTick: [] as number[], health: [] as number[], reconcile: [] as number[], rollback: [] as number[] }
  const outcomes: Record<string, number> = {}
  const heapStart = process.memoryUsage().heapUsed
  const peak = [heapStart]
  const wall = performance.now()
  let policyRejections = 0
  for (let index = 0; index < sampleSize; index++) {
    const engine = new Shipyard(emptySession())
    const scenario: Partial<ReleaseInput> = index % 10 === 0 ? { fault: 'security' }
      : index % 5 === 0 ? { fault: 'errors', strategy: 'canary' }
        : { strategy: index % 2 ? 'rolling' : 'blue-green' }
    const start = performance.now()
    const release = engine.create({ ...defaultInput, ...scenario })
    engine.start(release.id)
    for (let step = 0; step < 80 && isActive(release); step++) {
      const before = performance.now()
      const rollback = release.state === 'Rolling back'
      engine.tick(release.id)
      const elapsed = performance.now() - before
      timings.pipelineTick.push(elapsed)
      if (rollback) timings.rollback.push(elapsed)
    }
    timings.lifecycle.push(performance.now() - start)
    outcomes[release.state] = (outcomes[release.state] ?? 0) + 1
    policyRejections += Number(release.decisions.some(decision => decision.verdict === 'Deny'))
    let before = performance.now()
    evaluateHealth(release, { old: 3, candidate: 3, ready: 6, traffic: 25, label: 'benchmark' }, 0)
    timings.health.push(performance.now() - before)
    engine.drift('development', 'replicas')
    before = performance.now()
    engine.reconcile('development')
    timings.reconcile.push(performance.now() - before)
    peak.push(process.memoryUsage().heapUsed)
  }
  return {
    sampleSize, wallMs: round(performance.now() - wall), outcomes,
    completionRate: (outcomes.Completed ?? 0) / sampleSize, policyRejections,
    heapStartBytes: heapStart, peakObservedHeapBytes: Math.max(...peak),
    timings: Object.fromEntries(Object.entries(timings).map(([key, values]) => [key, statistics(values)])),
  }
}
run(10)
const report = {
  collectedAt: new Date().toISOString(),
  machine: { platform: platform(), arch: arch(), os: osRelease(), cpu: cpus()[0]?.model, node: process.version },
  scope: 'Unpaced single-process engine calls with independent sessions. No browser or infrastructure workload.',
  runs: [10, 100, 500].map(run),
}
writeFileSync('docs/benchmarks/engine.json', JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report, null, 2))
