import { expect, it } from 'vitest'
import { defaultInput, isActive, MAX_BYTES } from '../../src/engine/model'
import { evaluateManifest, makeArtifact, registry } from '../../src/engine/policy'
import { seedSession, Shipyard } from '../../src/engine/runtime'
import { parseSession } from '../../src/engine/storage'

it('blocks security policy bypass even after retry and skips deployment', () => {
  const engine = new Shipyard()
  let release = engine.create({ ...defaultInput, fault: 'security', approval: true })
  for (let attempt = 1; attempt <= 3; attempt++) {
    engine.start(release.id)
    for (let count = 0; count < 40 && isActive(release); count++) engine.tick(release.id)
    expect(release.state).toBe('Failed')
    expect(release.stages[6].status).toBe('Skipped')
    expect(release.stages[6].output).toContain('Disable privileged execution')
    expect(() => engine.approve(release.id, true)).toThrow()
    if (attempt < 3) release = engine.retry(release.id)
  }
  expect(() => engine.retry(release.id)).toThrow('Retry is unavailable')
})

it('denies external registries and unsafe Kubernetes manifest attributes', () => {
  const valid = {
    image: `${registry}/sample-api@${makeArtifact('1.2.0', 'acff995').digest}`, cpu: 100, memory: 64, privileged: false,
    nonRoot: true, readiness: true, liveness: true, inlineSecrets: false, criticalFindings: 0,
  }
  expect(evaluateManifest(valid).every(decision => decision.verdict === 'Allow')).toBe(true)
  const denied = evaluateManifest({ ...valid, image: 'other.test/sample-api:latest', privileged: true, cpu: 0, nonRoot: false, readiness: false, liveness: false, inlineSecrets: true, criticalFindings: 1 })
  expect(denied.filter(decision => decision.verdict === 'Deny')).toHaveLength(9)
})

it('rejects oversized, malformed, unknown, and duplicate imported data', () => {
  expect(() => parseSession('x'.repeat(MAX_BYTES + 1))).toThrow('2 MB')
  expect(() => parseSession('{ broken')).toThrow('invalid JSON')
  expect(() => parseSession('{"__proto__":{"enabled":true}}')).toThrow('Invalid Shipyard session')
  const session = seedSession()
  session.releases.push(session.releases[0])
  expect(() => parseSession(JSON.stringify(session))).toThrow('Duplicate')
})

it('prevents production auto-sync and blocks unapproved GitOps artifact changes', () => {
  const engine = new Shipyard()
  const desired = engine.session.environments.production.desired
  expect(() => engine.setAutoSync('production', true)).toThrow('manual synchronization')
  expect(() => engine.editDesired('production', { ...desired, image: 'https://other.test' })).toThrow('Artifact')
  expect(() => engine.editDesired('production', { ...desired, replicas: 1000 })).toThrow()
  expect(engine.session.environments.production.desired).toEqual(desired)
})

it('validates release input and excludes credential-like release notes', () => {
  const engine = new Shipyard()
  expect(() => engine.create({ ...defaultInput, notes: 'password=demonstration' })).toThrow('non-sensitive')
  expect(() => engine.create({ ...defaultInput, version: '../bad' })).toThrow('version')
  expect(() => engine.create({ ...defaultInput, canary: [50, 25, 100] })).toThrow('must increase')
})

it('rejects malformed active-stage cursors and injected production auto-sync', () => {
  const engine = new Shipyard()
  const release = engine.create(defaultInput)
  engine.start(release.id)
  release.cursor = 9
  expect(() => parseSession(JSON.stringify(engine.session))).toThrow('active stage cursor')
  release.cursor = 0
  engine.session.environments.production.autoSync = true
  expect(() => parseSession(JSON.stringify(engine.session))).toThrow('Production auto-sync')
})
