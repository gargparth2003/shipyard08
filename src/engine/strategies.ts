import type { HealthSample, Observed, Release, RolloutStep } from './model'

export function rollingPlan(previous: number, desired: number, surge: number, unavailable: number): RolloutStep[] {
  const plan: RolloutStep[] = []
  let old = previous
  let candidate = 0
  const minimum = Math.max(1, Math.min(previous, desired) - unavailable)
  const capacity = Math.max(previous, desired) + surge
  while (old > 0 || candidate < desired) {
    const add = Math.min(desired - candidate, capacity - old - candidate, Math.max(1, surge))
    if (add > 0) {
      candidate += add
      plan.push({ old, candidate, ready: old + candidate, traffic: Math.round(100 * candidate / (old + candidate)), label: `Readiness verified for ${add} candidate replica${add > 1 ? 's' : ''}` })
    }
    const remove = Math.min(old, old + candidate - minimum, Math.max(1, surge, unavailable))
    if (remove > 0) {
      old -= remove
      plan.push({ old, candidate, ready: old + candidate, traffic: Math.round(100 * candidate / (old + candidate)), label: `Drained ${remove} previous replica${remove > 1 ? 's' : ''}` })
    }
    if (add <= 0 && remove <= 0) throw new Error('Rolling constraints prevent progress.')
  }
  return plan
}

export function rolloutPlan(release: Release, previous: Observed): RolloutStep[] {
  const { strategy, replicas, surge, unavailable, canary } = release.input
  if (strategy === 'rolling') return rollingPlan(previous.ready, replicas, surge, unavailable)
  const base = { old: previous.ready, candidate: replicas, ready: previous.ready + replicas }
  if (strategy === 'blue-green') return [{ ...base, traffic: 0, label: `Candidate ready in ${previous.slot === 'blue' ? 'green' : 'blue'} slot` }]
  return canary.filter(traffic => traffic < 100).map(traffic => ({ ...base, traffic, label: `Routing ${traffic}% of traffic to the candidate` }))
}

export function evaluateHealth(release: Release, step: RolloutStep, at: number): HealthSample {
  const { fault, health, replicas } = release.input
  const candidateUnavailable = ['readiness', 'crash', 'image-pull'].includes(fault)
  const errorRate = fault === 'errors' || fault === 'rollback' ? (step.traffic >= 10 ? 8 : 0.4) : 0.2
  const latency = fault === 'latency' ? 2400 : fault === 'pressure' ? 840 : 138 + step.traffic
  const availability = candidateUnavailable ? 94 : errorRate > 2 ? 97 : 100
  const ready = candidateUnavailable ? 0 : step.candidate
  const cpu = fault === 'pressure' ? 98 : 24 + Math.round(step.traffic / 5)
  const memory = fault === 'pressure' ? 96 : 36 + Math.round(step.traffic / 5)
  const checks: [boolean, string][] = [
    [errorRate <= health.errorRate, `Error rate ${errorRate}% (maximum ${health.errorRate}%)`],
    [latency <= health.latency, `p95 latency ${latency} ms (maximum ${health.latency} ms)`],
    [availability >= health.availability, `Availability ${availability}% (minimum ${health.availability}%)`],
    [ready >= Math.min(replicas, step.candidate), `Candidate readiness ${ready}/${step.candidate}`],
    [cpu < 95 && memory < 95, `Resource pressure CPU ${cpu}%, memory ${memory}%`],
  ]
  return {
    at, requests: 1000, errors: errorRate * 10, errorRate, latency, availability, ready, cpu, memory,
    traffic: step.traffic, passed: checks.every(([passed]) => passed),
    checks: checks.map(([, message]) => message), failures: checks.filter(([passed]) => !passed).map(([, message]) => message),
  }
}
