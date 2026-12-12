import { describe, expect, it } from 'vitest'
import { defaultInput, isActive, sessionSchema } from '../../src/engine/model'
import type { Release, ReleaseInput } from '../../src/engine/model'
import { differences, emptySession, seedSession, Shipyard, syncStatus } from '../../src/engine/runtime'
import { metrics, parseSession } from '../../src/engine/storage'

function fixture() {
  let clock = 1_000_000
  const engine = new Shipyard(emptySession(), () => (clock += 10))
  const run = (input: Partial<ReleaseInput> = {}) => {
    const release = engine.create({ ...defaultInput, ...input })
    engine.start(release.id)
    settle(release)
    return release
  }
  const settle = (release: Release) => {
    for (let count = 0; count < 80 && isActive(release) && release.state !== 'Awaiting approval'; count++) engine.tick(release.id)
  }
  return { engine, run, settle }
}

describe('release lifecycle', () => {
  it('rolls a healthy artifact through every stage in dependency order', () => {
    const { engine, run } = fixture()
    const release = run()
    expect(release.state).toBe('Completed')
    expect(release.stages.every(stage => stage.status === 'Passed' && stage.duration! > 0)).toBe(true)
    expect(release.progression.at(-1)).toMatchObject({ candidate: 3, old: 0, traffic: 100 })
    expect(engine.session.environments.development.observed).toMatchObject({ revision: release.id, ready: 3 })
    expect(engine.session.events.every(event => event.release === release.id && event.pipeline === release.runId)).toBe(true)
    expect(() => engine.start(release.id)).toThrow('Only drafts')
  })

  it('requires staging, reuses artifacts across promotions, and holds old blue traffic', () => {
    const { engine, run, settle } = fixture()
    expect(() => engine.create({ ...defaultInput, environment: 'production' })).toThrow('staging')
    const development = run()
    const staging = engine.promote(development.id)
    engine.start(staging.id)
    settle(staging)
    const production = engine.promote(staging.id, 'blue-green')
    engine.start(production.id)
    settle(production)
    expect(production.state).toBe('Awaiting approval')
    expect(production.progression.at(-1)?.traffic).toBe(0)
    expect(engine.session.environments.production.observed).toMatchObject({ version: '1.2.0', slot: 'blue' })
    engine.approve(production.id, true)
    settle(production)
    expect(production.state).toBe('Completed')
    expect(production.artifact).toEqual(development.artifact)
    expect(engine.session.environments.production.observed).toMatchObject({ version: defaultInput.version, slot: 'green' })
    engine.rollback(production.id)
    expect(engine.session.environments.production.observed.slot).toBe('blue')
    expect(() => engine.rollback(production.id)).toThrow('active release')
  })

  it('allows approval rejection and cancels pending downstream stages', () => {
    const { engine, run } = fixture()
    const release = run({ strategy: 'blue-green', approval: true })
    engine.approve(release.id, false)
    expect(release.state).toBe('Cancelled')
    expect(release.stages.at(-1)?.status).toBe('Cancelled')
    expect(engine.session.environments.development.observed.version).toBe('1.2.0')
    expect(() => engine.approve(release.id, true)).toThrow('not awaiting approval')
  })

  it('holds rolling traffic before a required approval', () => {
    const { engine, run, settle } = fixture()
    const release = run({ approval: true })
    expect(release.state).toBe('Awaiting approval')
    expect(release.progression).toHaveLength(0)
    engine.approve(release.id, true)
    settle(release)
    expect(release.state).toBe('Completed')
  })

  it('restores the prior workload after a failed canary at 10% traffic', () => {
    const { engine, run } = fixture()
    const previous = { ...engine.session.environments.development.observed }
    const release = run({ strategy: 'canary', fault: 'errors' })
    expect(release.state).toBe('Rolled back')
    expect(release.telemetry.map(sample => [sample.traffic, sample.passed])).toEqual([[5, true], [10, false]])
    expect(engine.session.environments.development.observed).toEqual(previous)
    expect(engine.session.incidents[0]).toMatchObject({ status: 'Resolved', release: release.id })
    expect(release.recoveredIn).toBeGreaterThan(0)
  })

  it('holds original state after cancelling an active run and bounds retries', () => {
    const { engine, settle } = fixture()
    const first = engine.create(defaultInput)
    engine.start(first.id)
    engine.tick(first.id)
    engine.cancel(first.id)
    expect(engine.tick(first.id)).toBe(false)
    expect(first.stages[0].status).toBe('Cancelled')
    const second = engine.retry(first.id)
    engine.cancel(second.id)
    const third = engine.retry(second.id)
    engine.start(third.id)
    settle(third)
    expect(third.state).toBe('Completed')
    expect(second.id).not.toBe(first.id)
    expect(() => engine.retry(third.id)).toThrow()
  })

  it('serializes environment operations while allowing independent environments', () => {
    const { engine } = fixture()
    const first = engine.create(defaultInput)
    const duplicate = engine.create({ ...defaultInput, version: '1.4.1' })
    const staging = engine.create({ ...defaultInput, environment: 'staging' })
    engine.start(first.id)
    expect(() => engine.start(duplicate.id)).toThrow('active release')
    expect(() => engine.reconcile('development')).toThrow('active release')
    expect(() => engine.start(staging.id)).not.toThrow()
  })

  it('recovers a failed rollback through explicit operator verification', () => {
    const { engine, run } = fixture()
    const release = run({ strategy: 'canary', fault: 'rollback' })
    expect(release.state).toBe('Failed')
    expect(engine.session.environments.development.observed.status).toBe('Degraded')
    const incident = engine.session.incidents[0]
    engine.acknowledge(incident.id)
    expect(incident.status).toBe('Acknowledged')
    engine.recover(incident.id)
    expect(incident.status).toBe('Resolved')
    expect(engine.session.environments.development.observed).toMatchObject({ status: 'Healthy', version: '1.2.0' })
  })

  it('resumes a validated active release safely after session round-trip', () => {
    const { engine } = fixture()
    const release = engine.create(defaultInput)
    engine.start(release.id)
    for (let count = 0; count < 14; count++) engine.tick(release.id)
    const first = parseSession(JSON.stringify(engine.session))
    const restored = new Shipyard(first, () => 2_000_000)
    for (let count = 0; count < 60 && isActive(restored.get(release.id)); count++) restored.tick(release.id)
    expect(restored.get(release.id).state).toBe('Completed')
    expect(sessionSchema.safeParse(restored.session).success).toBe(true)
  })
})

describe('reconciliation and metrics', () => {
  it('shows field-level drift and restores allowed desired state', () => {
    const { engine } = fixture()
    const record = engine.session.environments.development
    engine.drift('development', 'image')
    engine.drift('development', 'replicas')
    expect(differences(record.desired, record.observed).map(item => item.field)).toEqual(['version', 'replicas', 'image'])
    expect(syncStatus(record)).toBe('Out of sync')
    expect(engine.reconcile('development')).toBe(3)
    expect(syncStatus(record)).toBe('Synced')
    engine.setAutoSync('development', true)
    engine.drift('development', 'configuration')
    expect(syncStatus(record)).toBe('Synced')
  })

  it('derives seeded metrics from verified engine transitions', () => {
    const session = seedSession()
    expect(parseSession(JSON.stringify(session)).releases).toHaveLength(6)
    expect(metrics(session)).toMatchObject({ completed: 4, failed: 1, rollbacks: 1, healthFailures: 1, deploymentAttempts: 5, failureRate: 0.2 })
    expect(metrics(emptySession()).completionRate).toBeUndefined()
  })
})

it('records and resolves configuration drift as an operator incident', () => {
  const { engine } = fixture()
  const incident = engine.driftIncident('development')
  expect(incident.status).toBe('Open')
  expect(syncStatus(engine.session.environments.development)).toBe('Out of sync')
  engine.acknowledge(incident.id)
  engine.recover(incident.id)
  expect(incident.status).toBe('Resolved')
  expect(incident.duration).toBeGreaterThan(0)
  expect(syncStatus(engine.session.environments.development)).toBe('Synced')
})
