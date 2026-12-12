import { expect, it } from 'vitest'
import { defaultInput } from '../../src/engine/model'
import { Shipyard } from '../../src/engine/runtime'
import { evaluateHealth, rollingPlan } from '../../src/engine/strategies'

it('bounds rolling availability and capacity across supported replica counts', () => {
  for (let previous = 1; previous <= 12; previous++) {
    for (let desired = 1; desired <= 12; desired++) {
      for (const [surge, unavailable] of [[1, 0], [4, 0], [2, 2], [0, 1]]) {
        if (unavailable >= desired) continue
        const plan = rollingPlan(previous, desired, surge, unavailable)
        expect(plan.at(-1)).toMatchObject({ old: 0, candidate: desired, ready: desired })
        for (const step of plan) {
          expect(step.ready).toBeGreaterThanOrEqual(Math.max(1, Math.min(previous, desired) - unavailable))
          expect(step.old + step.candidate).toBeLessThanOrEqual(Math.max(previous, desired) + surge)
        }
      }
    }
  }
})

it('checks configured latency, error rate, availability, readiness, and pressure', () => {
  const engine = new Shipyard()
  const step = { old: 3, candidate: 3, ready: 6, traffic: 25, label: '' }
  const healthy = engine.create(defaultInput)
  const latency = engine.create({ ...defaultInput, fault: 'latency' })
  const readiness = engine.create({ ...defaultInput, fault: 'readiness' })
  const pressure = engine.create({ ...defaultInput, fault: 'pressure' })
  expect(evaluateHealth(healthy, step, 0).passed).toBe(true)
  expect(evaluateHealth(latency, step, 0).failures).toContain('p95 latency 2400 ms (maximum 500 ms)')
  expect(evaluateHealth(readiness, step, 0).failures).toHaveLength(2)
  expect(evaluateHealth(pressure, step, 0).cpu).toBe(98)
  expect(evaluateHealth(pressure, step, 0).passed).toBe(false)
})
