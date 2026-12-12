import type { Artifact, Decision, Release, Workload } from './model'

export const registry = 'registry.shipyard.test'

// A stable fixture identity. This deliberately does not authenticate real artifacts.
export function fixtureHash(value: string) {
  let hash = 2166136261
  for (const character of value) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  return Array.from({ length: 8 }, (_, index) => {
    hash = Math.imul(hash ^ (hash >>> 13) ^ index, 1597334677)
    return (hash >>> 0).toString(16).padStart(8, '0')
  }).join('')
}

export function makeArtifact(version: string, commit: string): Artifact {
  return { id: `sample-api-${version.replaceAll('.', '-')}`, version, commit, registry, digest: `sha256:${fixtureHash(`sample-api:${version}:${commit}`)}` }
}

type Manifest = {
  image: string
  cpu: number
  memory: number
  privileged: boolean
  nonRoot: boolean
  readiness: boolean
  liveness: boolean
  inlineSecrets: boolean
  criticalFindings: number
}

export function evaluateManifest(manifest: Manifest): Decision[] {
  const rules: [string, boolean, string][] = [
    ['Approved registry', manifest.image.startsWith(`${registry}/sample-api@`), `Use ${registry}/sample-api.`],
    ['Immutable image', /@sha256:[a-f0-9]{64}$/.test(manifest.image), 'Use an image digest.'],
    ['Resource limits', manifest.cpu >= 25 && manifest.cpu <= 1000 && manifest.memory >= 32 && manifest.memory <= 1024, 'Set CPU and memory limits inside the supported range.'],
    ['Unprivileged container', !manifest.privileged, 'Disable privileged execution.'],
    ['Non-root runtime', manifest.nonRoot, 'Set a non-root user.'],
    ['Readiness probe', manifest.readiness, 'Add a readiness endpoint.'],
    ['Liveness probe', manifest.liveness, 'Add a liveness endpoint.'],
    ['Secret handling', !manifest.inlineSecrets, 'Remove credentials from the manifest.'],
    ['Critical findings', manifest.criticalFindings === 0, 'Replace the failing synthetic scan fixture.'],
  ]
  return rules.map(([rule, passed, remediation]) => ({
    rule, verdict: passed ? 'Allow' : 'Deny',
    reason: passed ? 'Synthetic workload meets policy.' : 'Synthetic workload fails a mandatory rule.',
    remediation: passed ? '' : remediation,
  }))
}

export function securityDecisions(release: Release): Decision[] {
  const artifact = makeArtifact(release.input.version, release.commit)
  return [...evaluateManifest({
    image: `${registry}/sample-api@${artifact.digest}`, cpu: 200, memory: 128,
    privileged: release.input.fault === 'security', nonRoot: true, readiness: true, liveness: true,
    inlineSecrets: false, criticalFindings: Number(release.input.fault === 'security'),
  }), {
    rule: 'Deployment approval',
    verdict: release.input.approval || release.input.environment === 'production' ? 'Require approval' : 'Allow',
    reason: 'Approval is evaluated before sending full traffic to the candidate.',
    remediation: 'Review candidate health and approve or reject.',
  }]
}

export function validateDesired(workload: Workload, current: Workload) {
  if (workload.version !== current.version || workload.image !== current.image || workload.strategy !== current.strategy) {
    throw new Error('Artifact and strategy changes require a release.')
  }
  if (workload.config !== 'standard') throw new Error('Only standard runtime configuration is permitted.')
  const denied = evaluateManifest({
    ...workload, privileged: false, nonRoot: true, readiness: true, liveness: true, inlineSecrets: false, criticalFindings: 0,
  }).find(decision => decision.verdict === 'Deny')
  if (denied) throw new Error(denied.remediation)
}
