import { z } from 'zod'

export const environments = ['development', 'staging', 'production'] as const
export const strategies = ['rolling', 'canary', 'blue-green'] as const
export const faults = ['healthy', 'deployment', 'readiness', 'errors', 'latency', 'crash', 'image-pull', 'pressure', 'security', 'rollback'] as const
export const stages = ['Source', 'Validate', 'Build', 'Test', 'Security', 'Package', 'Deploy', 'Verify', 'Promote'] as const
export const states = ['Draft', 'Validating', 'Building', 'Testing', 'Scanning', 'Awaiting approval', 'Deploying', 'Verifying', 'Promoting', 'Completed', 'Failed', 'Cancelled', 'Rolling back', 'Rolled back'] as const

export type Environment = typeof environments[number]
export type Strategy = typeof strategies[number]
export type Fault = typeof faults[number]
export type Stage = typeof stages[number]
export type State = typeof states[number]
export const MAX_RELEASES = 100
export const MAX_EVENTS = 800
export const MAX_BYTES = 2_000_000

const boundedText = (max: number) => z.string().max(max)
const safeNote = boundedText(240).refine(value => !/private key|(?:ghp_|github_pat_|sk_live_|AKIA)[a-z0-9_]+|(?:token|password|secret)\s*[:=]/i.test(value), 'Use non-sensitive release notes')
const integer = (min: number, max: number) => z.number().int().min(min).max(max)
const timestamp = integer(0, 8640000000000000)
const id = z.string().regex(/^[a-z0-9-]{1,40}$/)
const version = z.string().regex(/^v?(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/, 'Enter a version such as 1.4.0')
const digest = z.string().regex(/^sha256:[a-f0-9]{64}$/)
const commit = z.string().regex(/^[a-f0-9]{7,40}$/)
export const healthSchema = z.strictObject({
  errorRate: z.number().min(0.1).max(10),
  latency: integer(50, 2000),
  availability: z.number().min(90).max(100),
})
export const workloadSchema = z.strictObject({
  version, image: boundedText(180), replicas: integer(1, 12), cpu: integer(25, 1000),
  memory: integer(32, 1024), config: z.enum(['standard', 'debug']), strategy: z.enum(strategies),
})
export const releaseInputSchema = z.strictObject({
  application: z.literal('sample-api'), version, environment: z.enum(environments),
  strategy: z.enum(strategies), replicas: integer(1, 12), health: healthSchema,
  approval: z.boolean(), fault: z.enum(faults), notes: safeNote,
  surge: integer(0, 4), unavailable: integer(0, 4),
  canary: z.array(integer(1, 100)).min(2).max(8),
}).refine(input => input.surge + input.unavailable > 0, 'Rolling update requires surge or unavailable replicas')
  .refine(input => input.unavailable < input.replicas, 'At least one replica must remain available')
  .refine(input => input.canary.at(-1) === 100 && input.canary.every((value, index) => index === 0 || value > input.canary[index - 1]), 'Canary steps must increase and end at 100')

export const observedSchema = workloadSchema.extend({
  ready: integer(0, 12), live: integer(0, 12), revision: id,
  slot: z.enum(['blue', 'green']), status: z.enum(['Healthy', 'Progressing', 'Degraded']),
})
const artifactSchema = z.strictObject({ id, digest, commit, version, registry: z.literal('registry.shipyard.test') })
const decisionSchema = z.strictObject({
  rule: boundedText(80), verdict: z.enum(['Allow', 'Deny', 'Require approval']),
  reason: boundedText(180), remediation: boundedText(180),
})
const stageSchema = z.strictObject({
  name: z.enum(stages), status: z.enum(['Pending', 'Running', 'Passed', 'Failed', 'Skipped', 'Cancelled']),
  started: timestamp.optional(), duration: z.number().nonnegative().optional(),
  input: boundedText(200), output: boundedText(240), dependsOn: z.enum(stages).nullable(),
})
const stepSchema = z.strictObject({
  old: integer(0, 16), candidate: integer(0, 16), ready: integer(0, 24),
  traffic: integer(0, 100), label: boundedText(120),
})
const sampleSchema = z.strictObject({
  at: timestamp, requests: integer(1, 10000), errors: integer(0, 10000),
  errorRate: z.number().min(0).max(100), latency: integer(0, 10000), availability: z.number().min(0).max(100),
  ready: integer(0, 24), cpu: integer(0, 100), memory: integer(0, 100), traffic: integer(0, 100),
  passed: z.boolean(), checks: z.array(boundedText(140)).max(8), failures: z.array(boundedText(140)).max(8),
})
const releaseSchema = z.strictObject({
  id, runId: id, input: releaseInputSchema, state: z.enum(states), created: timestamp,
  started: timestamp.optional(), ended: timestamp.optional(), commit, artifact: artifactSchema.optional(),
  source: id.optional(), attempt: integer(1, 3), validated: z.boolean(), sample: z.boolean(),
  approved: z.boolean(), previous: observedSchema.optional(), cursor: integer(0, 9),
  progression: z.array(stepSchema).max(36), telemetry: z.array(sampleSchema).max(36),
  decisions: z.array(decisionSchema).max(20), stages: z.array(stageSchema).length(stages.length),
  message: boundedText(240), recoveryStarted: timestamp.optional(), recoveredIn: z.number().nonnegative().optional(),
})
const eventSchema = z.strictObject({
  id, release: id.optional(), pipeline: id.optional(), environment: z.enum(environments), at: timestamp,
  kind: z.enum(['release', 'pipeline', 'rollout', 'policy', 'health', 'incident', 'gitops']),
  stage: z.enum(stages).optional(), status: boundedText(48), message: boundedText(240), duration: z.number().nonnegative().optional(),
})
const incidentSchema = z.strictObject({
  id, release: id.optional(), environment: z.enum(environments), title: boundedText(120),
  category: z.enum(['release', 'drift']).default('release'),
  severity: z.enum(['SEV-2', 'SEV-3']), status: z.enum(['Open', 'Acknowledged', 'Resolved']),
  detected: timestamp, resolved: timestamp.optional(), duration: z.number().nonnegative().optional(),
  action: boundedText(180),
})
const environmentSchema = z.strictObject({
  desired: workloadSchema, observed: observedSchema, previous: observedSchema.optional(),
  activeRelease: id.optional(), autoSync: z.boolean(), history: z.array(id).max(MAX_RELEASES),
})

export const sessionSchema = z.strictObject({
  schema: z.literal(1), next: integer(1, 99999999), releases: z.array(releaseSchema).max(MAX_RELEASES),
  events: z.array(eventSchema).max(MAX_EVENTS), incidents: z.array(incidentSchema).max(MAX_RELEASES),
  environments: z.strictObject({ development: environmentSchema, staging: environmentSchema, production: environmentSchema }),
}).superRefine((session, ctx) => {
  const ids = new Set<string>()
  const issues = (message: string) => ctx.addIssue({ code: 'custom', message })
  for (const record of [...session.releases, ...session.events, ...session.incidents]) {
    const serial = Number(record.id.split('-').at(-1))
    if (ids.has(record.id) || !Number.isInteger(serial) || serial < 1 || serial >= session.next) issues('Duplicate or invalid record identifier')
    ids.add(record.id)
  }
  const locked = new Set<Environment>()
  for (const release of session.releases) {
    if (release.stages.some((stage, index) => stage.name !== stages[index] || stage.dependsOn !== (stages[index - 1] ?? null))) issues('Invalid stage ordering')
    if (release.artifact && (release.artifact.version !== release.input.version || release.artifact.commit !== release.commit)) issues('Artifact identity mismatch')
    if (release.source && !session.releases.some(source => source.id === release.source && source.state === 'Completed' &&
      source.artifact?.digest === release.artifact?.digest && source.input.environment === environments[environments.indexOf(release.input.environment) - 1])) issues('Invalid promotion source')
    if (isActive(release)) {
      if (locked.has(release.input.environment)) issues('Multiple active releases for one environment')
      locked.add(release.input.environment)
    }
    if (release.state === 'Completed' && (!release.artifact || release.stages.some(stage => stage.status !== 'Passed') ||
      release.decisions.some(decision => decision.verdict === 'Deny') ||
      ((release.input.approval || release.input.environment === 'production') && !release.approved))) issues('Completed release is missing mandatory gates')
    if (isActive(release)) {
      if (release.started === undefined || release.ended !== undefined) issues('Invalid active release timestamps')
      const stage = release.stages[release.cursor]
      if (!stage || !['Pending', 'Running'].includes(stage.status) ||
        release.stages.slice(0, release.cursor).some(item => item.status !== 'Passed') ||
        release.stages.slice(release.cursor + 1).some(item => item.status !== 'Pending')) issues('Invalid active stage cursor')
      const allowedStates: State[][] = [
        ['Validating'], ['Validating'], ['Validating', 'Building'], ['Building', 'Testing'], ['Testing', 'Scanning'],
        ['Scanning'], ['Scanning', 'Deploying', 'Awaiting approval', 'Rolling back'],
        ['Deploying', 'Verifying', 'Rolling back'], ['Verifying', 'Awaiting approval', 'Promoting'],
      ]
      if (!allowedStates[release.cursor]?.includes(release.state)) issues('Release state disagrees with its active stage')
      if (release.input.environment === 'production' && !release.source) issues('Missing staging verification')
      if (release.cursor > 4 && (release.input.fault === 'security' || release.decisions.length === 0 ||
        release.decisions.some(decision => decision.verdict === 'Deny'))) issues('Mandatory security prerequisite failed')
      if (release.state === 'Promoting' && (release.input.approval || release.input.environment === 'production') && !release.approved) issues('Missing release approval')
    }
    if (['Deploying', 'Verifying', 'Awaiting approval', 'Promoting', 'Rolling back'].includes(release.state) &&
      (!release.previous || !release.artifact || release.stages.slice(0, 6).some(stage => stage.status !== 'Passed'))) issues('Active deployment is missing prerequisites')
  }
  for (const environment of environments) {
    const record = session.environments[environment]
    if (environment === 'production' && record.autoSync) issues('Production auto-sync is disabled')
    if (record.observed.ready > record.observed.replicas || record.observed.live > record.observed.replicas) issues('Impossible replica counts')
    if (record.activeRelease && !session.releases.some(release => release.id === record.activeRelease && release.input.environment === environment)) issues('Unknown active release')
  }
  for (const incident of session.incidents) {
    if ((incident.category === 'release' || incident.release) && !session.releases.some(release => release.id === incident.release && release.input.environment === incident.environment)) issues('Unknown incident release')
  }
})

export type ReleaseInput = z.infer<typeof releaseInputSchema>
export type Workload = z.infer<typeof workloadSchema>
export type Observed = z.infer<typeof observedSchema>
export type Artifact = z.infer<typeof artifactSchema>
export type Decision = z.infer<typeof decisionSchema>
export type RolloutStep = z.infer<typeof stepSchema>
export type HealthSample = z.infer<typeof sampleSchema>
export type Release = z.infer<typeof releaseSchema>
export type Event = z.infer<typeof eventSchema>
export type Incident = z.infer<typeof incidentSchema>
export type Session = z.infer<typeof sessionSchema>

export function isActive(release: Release) {
  return release.state !== 'Draft' && !['Completed', 'Failed', 'Cancelled', 'Rolled back'].includes(release.state)
}

export const defaultInput: ReleaseInput = {
  application: 'sample-api', version: '1.4.0', environment: 'development', strategy: 'rolling', replicas: 3,
  health: { errorRate: 2, latency: 500, availability: 99 }, approval: false, fault: 'healthy',
  notes: '', surge: 1, unavailable: 0, canary: [5, 10, 25, 50, 100],
}

export const strategyLabel: Record<Strategy, string> = { rolling: 'Rolling update', canary: 'Canary', 'blue-green': 'Blue-green' }
export const environmentLabel: Record<Environment, string> = { development: 'Development', staging: 'Staging', production: 'Production' }
export const faultLabel: Record<Fault, string> = {
  healthy: 'Healthy release', deployment: 'Failed deployment', readiness: 'Failed readiness probe',
  errors: 'Elevated error rate', latency: 'Elevated latency', crash: 'Unavailable workload',
  'image-pull': 'Image pull failure', pressure: 'Resource pressure', security: 'Security gate rejection', rollback: 'Rollback failure',
}
