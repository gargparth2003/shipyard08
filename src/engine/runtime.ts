import { defaultInput, environments, faultLabel, isActive, MAX_EVENTS, MAX_RELEASES, releaseInputSchema, stages, workloadSchema } from './model'
import type { Environment, Event, Fault, Incident, Observed, Release, ReleaseInput, RolloutStep, Session, Stage, State, Workload } from './model'
import { fixtureHash, makeArtifact, registry, securityDecisions, validateDesired } from './policy'
import { evaluateHealth, rolloutPlan } from './strategies'

const transitions: Record<State, State[]> = {
  Draft: ['Validating', 'Cancelled'],
  Validating: ['Building', 'Failed', 'Cancelled'],
  Building: ['Testing', 'Failed', 'Cancelled'],
  Testing: ['Scanning', 'Failed', 'Cancelled'],
  Scanning: ['Deploying', 'Failed', 'Cancelled'],
  Deploying: ['Verifying', 'Awaiting approval', 'Rolling back', 'Failed', 'Cancelled'],
  Verifying: ['Awaiting approval', 'Promoting', 'Rolling back', 'Failed', 'Cancelled'],
  'Awaiting approval': ['Deploying', 'Promoting', 'Cancelled'],
  Promoting: ['Completed', 'Rolling back', 'Cancelled'],
  Completed: [],
  Failed: [],
  Cancelled: [],
  'Rolling back': ['Rolled back', 'Failed'],
  'Rolled back': [],
}

const stageStates: Partial<Record<Stage, State>> = {
  Build: 'Building', Test: 'Testing', Security: 'Scanning',
  Deploy: 'Deploying', Verify: 'Verifying', Promote: 'Promoting',
}
const stageInputs: Record<Stage, string> = {
  Source: 'Sample source manifest and commit', Validate: 'Release configuration and environment',
  Build: 'Validated source fixture', Test: 'Version contract and readiness route',
  Security: 'Synthetic workload manifest', Package: 'Approved version and source identity',
  Deploy: 'Immutable artifact and previous workload', Verify: 'Candidate samples and configured thresholds',
  Promote: 'Passed health checks and approval',
}
const stageOutput: Partial<Record<Stage, string>> = {
  Source: 'Sample source manifest loaded.', Validate: 'Release and environment policy validated.',
  Build: 'Synthetic build fixture generated.', Test: 'Version and readiness contract checks passed.',
  Security: 'Mandatory workload policies passed.', Package: 'Artifact identity pinned to the source commit.',
}
export type Drift = 'replicas' | 'image' | 'resources' | 'configuration'
const configurationFields = ['version', 'replicas', 'image', 'cpu', 'memory', 'config', 'strategy'] as const

function workloadFrom(observed: Observed): Workload {
  return Object.fromEntries(configurationFields.map(field => [field, observed[field]])) as Workload
}

function initialEnvironment(): Session['environments'][Environment] {
  const artifact = makeArtifact('1.2.0', '55ac710')
  const desired: Workload = {
    version: artifact.version, image: `${registry}/sample-api@${artifact.digest}`,
    replicas: 3, cpu: 200, memory: 128, strategy: 'rolling', config: 'standard',
  }
  return { desired, observed: { ...desired, ready: 3, live: 3, revision: 'baseline', slot: 'blue', status: 'Healthy' }, autoSync: false, history: [] }
}

export function emptySession(): Session {
  return { schema: 1, next: 1, releases: [], events: [], incidents: [], environments: {
    development: initialEnvironment(), staging: initialEnvironment(), production: initialEnvironment(),
  } }
}

export function differences(desired: Workload, observed: Observed) {
  return configurationFields.filter(field => desired[field] !== observed[field])
    .map(field => ({ field, desired: desired[field], observed: observed[field] }))
}

export function syncStatus(environment: Session['environments'][Environment]) {
  if (environment.observed.status === 'Progressing') return 'Progressing'
  if (environment.observed.status === 'Degraded') return 'Degraded'
  return differences(environment.desired, environment.observed).length ? 'Out of sync' : 'Synced'
}

export class Shipyard {
  constructor(readonly session: Session = emptySession(), private readonly now: () => number = Date.now) {}

  private id(prefix: string) { return `${prefix}-${String(this.session.next++).padStart(3, '0')}` }

  private event(environment: Environment, kind: Event['kind'], status: string, message: string, release?: Release, stage?: Stage, duration?: number) {
    this.session.events.push({
      id: this.id('evt'), at: this.now(), environment, kind, status, message,
      release: release?.id, pipeline: release?.runId, stage, duration,
    })
    if (this.session.events.length > MAX_EVENTS) this.session.events.shift()
  }

  private move(release: Release, state: State, message: string) {
    if (!transitions[release.state].includes(state)) throw new Error(`Cannot move from ${release.state} to ${state}.`)
    release.state = state
    release.message = message
    this.event(release.input.environment, 'release', state, message, release)
  }

  get(id: string): Release {
    const release = this.session.releases.find(release => release.id === id)
    if (!release) throw new Error('Release was not found.')
    return release
  }

  private unlocked(environment: Environment) {
    if (this.session.releases.some(release => release.input.environment === environment && isActive(release))) {
      throw new Error('Finish or cancel the active release in this environment first.')
    }
  }

  private promotionSource(input: ReleaseInput) {
    return this.session.releases.find(release => release.input.environment === 'staging' &&
      release.input.version === input.version && release.state === 'Completed' && release.artifact)
  }

  create(input: ReleaseInput, options: { source?: Release; attempt?: number; sample?: boolean } = {}) {
    if (this.session.releases.length >= MAX_RELEASES) throw new Error('Session release limit reached. Export and reset the workspace.')
    const parsed = releaseInputSchema.parse(input)
    const source = options.source ?? (parsed.environment === 'production' ? this.promotionSource(parsed) : undefined)
    if (parsed.environment === 'production' && !source) throw new Error('Production requires a completed staging release of the same version.')
    if (source && (this.get(source.id) !== source || source.state !== 'Completed' || source.artifact?.version !== parsed.version ||
      source.input.environment !== environments[environments.indexOf(parsed.environment) - 1])) {
      throw new Error('Promotion requires a completed release from the preceding environment.')
    }
    const id = this.id('rel')
    const release: Release = {
      id, runId: `run-${id.slice(4)}`, input: parsed, state: 'Draft', created: this.now(),
      commit: source?.commit ?? fixtureHash(parsed.version).slice(0, 7), artifact: source?.artifact && { ...source.artifact },
      source: source?.id, attempt: options.attempt ?? 1, sample: options.sample ?? false, validated: false, approved: false, cursor: 0,
      progression: [], telemetry: [], decisions: [], message: 'Release created.',
      stages: stages.map((name, index) => ({ name, dependsOn: stages[index - 1] ?? null, status: 'Pending', input: stageInputs[name], output: '' })),
    }
    this.session.releases.unshift(release)
    this.event(parsed.environment, 'release', 'Draft', release.message, release)
    return release
  }

  validate(id: string) {
    const release = this.get(id)
    if (release.state !== 'Draft') throw new Error('Only drafts can be validated.')
    releaseInputSchema.parse(release.input)
    release.validated = true
    release.message = 'Configuration validated. Execution can start.'
    this.event(release.input.environment, 'release', 'Validated', release.message, release)
  }

  start(id: string) {
    const release = this.get(id)
    if (isActive(release)) return
    if (release.state !== 'Draft') throw new Error('Only drafts can be executed. Create a retry for a finished run.')
    this.unlocked(release.input.environment)
    const observed = this.session.environments[release.input.environment].observed
    if (observed.status !== 'Healthy') throw new Error('Recover or reconcile this environment before starting another release.')
    if (release.input.environment === 'production' && !release.source) throw new Error('A verified staging artifact is required.')
    this.validate(id)
    release.previous = { ...observed }
    release.started = this.now()
    this.move(release, 'Validating', 'Pipeline execution started.')
  }

  cancel(id: string) {
    const release = this.get(id)
    if (release.state === 'Cancelled') return
    if (!transitions[release.state].includes('Cancelled')) throw new Error('This release cannot be cancelled.')
    this.restore(release)
    this.finish(release, 'Cancelled', 'Release cancelled. Previous traffic routing retained.')
  }

  approve(id: string, accept: boolean) {
    const release = this.get(id)
    if (release.state !== 'Awaiting approval') throw new Error('This release is not awaiting approval.')
    if (!accept) {
      this.restore(release)
      this.finish(release, 'Cancelled', 'Approval rejected. Candidate discarded and previous traffic retained.')
      return
    }
    release.approved = true
    this.event(release.input.environment, 'policy', 'Approved', 'Operator approved candidate promotion.', release)
    const needsRollout = release.input.strategy === 'rolling' && release.stages[6].status === 'Running'
    this.move(release, needsRollout ? 'Deploying' : 'Promoting', 'Approval recorded.')
  }

  retry(id: string) {
    const release = this.get(id)
    if (!['Failed', 'Cancelled', 'Rolled back'].includes(release.state) || release.attempt >= 3) throw new Error('Retry is unavailable for this release.')
    return this.create(release.input, { source: release.source ? this.get(release.source) : undefined, attempt: release.attempt + 1 })
  }

  promote(id: string, strategy?: ReleaseInput['strategy']) {
    const release = this.get(id)
    const environment = environments[environments.indexOf(release.input.environment) + 1]
    if (!environment) throw new Error('This release is already targeting production.')
    return this.create({ ...release.input, environment, strategy: strategy ?? release.input.strategy, fault: 'healthy' }, { source: release })
  }

  private stage(release: Release, stage: Release['stages'][number], status: typeof stage.status, output: string) {
    stage.status = status
    stage.output = output
    if (status === 'Running') stage.started = this.now()
    if (stage.started !== undefined && status !== 'Running') stage.duration = this.now() - stage.started
    this.event(release.input.environment, 'pipeline', status, output, release, stage.name, stage.duration)
  }

  private finish(release: Release, state: State, message: string) {
    this.move(release, state, message)
    release.ended = this.now()
    for (const stage of release.stages) {
      if (stage.status === 'Pending') this.stage(release, stage, state === 'Cancelled' ? 'Cancelled' : 'Skipped', message)
      if (stage.status === 'Running') this.stage(release, stage, state === 'Cancelled' ? 'Cancelled' : 'Failed', message)
    }
  }

  private incident(release: Release, title: string, severity: Incident['severity'], action: string) {
    const existing = this.session.incidents.find(item => item.category === 'release' && item.release === release.id && item.status !== 'Resolved')
    if (existing) return existing
    if (this.session.incidents.length >= MAX_RELEASES) {
      const oldest = this.session.incidents.findIndex(item => item.status === 'Resolved')
      this.session.incidents.splice(Math.max(0, oldest), 1)
    }
    const incident: Incident = {
      id: this.id('inc'), release: release.id, environment: release.input.environment, title, severity, category: 'release',
      status: 'Open', detected: this.now(), action,
    }
    this.session.incidents.push(incident)
    this.event(incident.environment, 'incident', 'Detected', `${title} · ${action}`, release)
    return incident
  }

  private resolve(release: Release) {
    for (const incident of this.session.incidents.filter(item => item.category === 'release' && item.release === release.id && item.status !== 'Resolved')) {
      incident.status = 'Resolved'
      incident.resolved = this.now()
      incident.duration = incident.resolved - incident.detected
      this.event(incident.environment, 'incident', 'Resolved', 'Recovery verified and incident resolved.', release, undefined, incident.duration)
    }
  }

  acknowledge(id: string) {
    const incident = this.session.incidents.find(item => item.id === id)
    if (!incident || incident.status !== 'Open') throw new Error('Only open incidents can be acknowledged.')
    incident.status = 'Acknowledged'
    this.event(incident.environment, 'incident', 'Acknowledged', 'Incident acknowledged by operator.', incident.release ? this.get(incident.release) : undefined)
  }

  recover(id: string) {
    const incident = this.session.incidents.find(item => item.id === id)
    if (!incident || incident.status === 'Resolved') throw new Error('No active incident to recover.')
    const release = incident.release ? this.get(incident.release) : undefined
    this.unlocked(incident.environment)
    if (incident.category === 'drift') {
      this.reconcile(incident.environment)
      incident.status = 'Resolved'
      incident.resolved = this.now()
      incident.duration = incident.resolved - incident.detected
      this.event(incident.environment, 'incident', 'Resolved', 'Configuration drift reconciled and verified.', release, undefined, incident.duration)
      return
    }
    if (!release) throw new Error('Incident has no associated release.')
    const environment = this.session.environments[incident.environment]
    if (release.input.fault === 'rollback') {
      if (environment.observed.status !== 'Degraded' || !release.previous) throw new Error('The original recovery snapshot is no longer eligible.')
      this.restore(release)
    }
    if (environment.observed.status !== 'Healthy' || environment.observed.ready !== environment.observed.replicas) {
      throw new Error('Workload recovery could not be verified.')
    }
    release.recoveredIn = this.now() - incident.detected
    this.event(incident.environment, 'incident', 'Recovery verified', 'Previous workload is healthy.', release, undefined, release.recoveredIn)
    this.resolve(release)
  }

  private restore(release: Release) {
    if (release.previous) this.session.environments[release.input.environment].observed = { ...release.previous }
  }

  rollback(id: string) {
    const release = this.get(id)
    const environment = this.session.environments[release.input.environment]
    this.unlocked(release.input.environment)
    if (release.state !== 'Completed' || environment.activeRelease !== id || !environment.previous || environment.previous.status !== 'Healthy') throw new Error('Only the active release with a healthy predecessor can be rolled back.')
    const current = environment.observed
    const previous = environment.previous
    environment.observed = { ...previous }
    environment.desired = workloadFrom(previous)
    environment.previous = undefined
    environment.activeRelease = this.session.releases.find(item => item.id === previous.revision && item.state === 'Completed')?.id
    this.event(release.input.environment, 'rollout', 'Manual rollback', `Restored ${previous.version} from ${current.version}.`, release)
  }

  private observe(release: Release, step: RolloutStep) {
    const sample = evaluateHealth(release, step, this.now())
    release.telemetry.push(sample)
    this.event(release.input.environment, 'health', sample.passed ? 'Passed' : 'Failed',
      sample.passed ? `Candidate passed health checks at ${step.traffic}% traffic.` : sample.failures.join(' · '), release)
    return sample.passed
  }

  private rejectCandidate(release: Release, message: string) {
    release.recoveryStarted = this.now()
    this.incident(release, faultLabel[release.input.fault] === 'Healthy release' ? 'Candidate health gate failed' : faultLabel[release.input.fault],
      'SEV-2', 'Restore and verify the previous workload.')
    this.move(release, 'Rolling back', message)
  }

  private apply(release: Release) {
    const environment = this.session.environments[release.input.environment]
    const input = release.input
    const artifact = release.artifact
    if (!artifact || !release.previous || (this.needsApproval(release) && !release.approved)) throw new Error('Promotion prerequisites changed.')
    const desired: Workload = {
      version: artifact.version, image: `${registry}/sample-api@${artifact.digest}`, replicas: input.replicas,
      cpu: 200, memory: 128, strategy: input.strategy, config: 'standard',
    }
    const slot = input.strategy === 'blue-green' ? (release.previous.slot === 'blue' ? 'green' : 'blue') : release.previous.slot
    environment.previous = release.previous
    environment.desired = desired
    environment.observed = { ...desired, ready: input.replicas, live: input.replicas, revision: release.id, status: 'Healthy', slot }
    environment.activeRelease = release.id
    environment.history.unshift(release.id)
    const step = { old: 0, candidate: input.replicas, ready: input.replicas, traffic: 100, label: `Candidate serving all traffic in the ${slot} slot` }
    release.progression.push(step)
    this.event(input.environment, 'rollout', 'Traffic switched', step.label, release, 'Promote')
  }

  private needsApproval(release: Release) {
    return release.input.approval || release.input.environment === 'production'
  }

  tick(id: string) {
    const release = this.get(id)
    if (!isActive(release) || release.state === 'Awaiting approval') return false
    const { input, previous } = release
    const environment = this.session.environments[input.environment]
    if (release.state === 'Rolling back') {
      if (input.fault === 'rollback') {
        environment.observed.status = 'Degraded'
        environment.observed.ready = 0
        this.finish(release, 'Failed', 'Synthetic rollback failed. Operator recovery is required.')
        return true
      }
      this.restore(release)
      release.recoveredIn = this.now() - (release.recoveryStarted ?? this.now())
      this.event(input.environment, 'rollout', 'Rollback verified', `Restored ${environment.observed.version} with ${environment.observed.ready} ready replicas.`, release, undefined, release.recoveredIn)
      this.finish(release, 'Rolled back', 'Previous revision restored and verified.')
      this.resolve(release)
      return true
    }
    const stage = release.stages[release.cursor]
    if (stage.status === 'Pending') {
      const state = stageStates[stage.name]
      if (state && state !== release.state) this.move(release, state, `${stage.name} stage entered.`)
      this.stage(release, stage, 'Running', stage.input)
      return true
    }
    let output = stageOutput[stage.name]
    if (stage.name === 'Source') output = `Loaded ${input.application} source fixture at ${release.commit}.`
    if (stage.name === 'Validate') {
      releaseInputSchema.parse(input)
      output = `Validated ${input.replicas} replicas and policy for ${input.environment}.`
    }
    if (stage.name === 'Build') output = release.artifact
      ? `Reused the artifact from ${release.source}; no rebuild.`
      : `Evaluated the synthetic build fixture for ${makeArtifact(input.version, release.commit).id}.`
    if (stage.name === 'Test') {
      const fixture = makeArtifact(input.version, release.commit)
      if (release.artifact && release.artifact.digest !== fixture.digest) {
        this.finish(release, 'Failed', 'Artifact identity check failed.')
        return true
      }
      output = `Version ${fixture.version} and immutable artifact contract passed.`
    }
    if (stage.name === 'Security') {
      release.decisions = securityDecisions(release)
      for (const decision of release.decisions) this.event(input.environment, 'policy', decision.verdict, `${decision.rule}: ${decision.reason}`, release, stage.name)
      const denied = release.decisions.find(decision => decision.verdict === 'Deny')
      if (denied) {
        this.incident(release, 'Security gate rejection', 'SEV-3', 'Review policy findings and acknowledge the prevented deployment.')
        this.finish(release, 'Failed', `${denied.rule}. ${denied.remediation}`)
        return true
      }
    }
    if (stage.name === 'Package') {
      release.artifact ??= makeArtifact(input.version, release.commit)
      output = `Pinned ${release.artifact.digest}.`
    }
    if (stage.name === 'Deploy' && previous) {
      const plan = rolloutPlan(release, previous)
      if (input.strategy === 'rolling' && this.needsApproval(release) && !release.approved) {
        if (!this.observe(release, { old: previous.ready, candidate: input.replicas, ready: input.replicas, traffic: 0, label: 'Isolated candidate preflight' })) {
          this.rejectCandidate(release, 'Isolated candidate preflight failed.')
          return true
        }
        this.move(release, 'Awaiting approval', 'Candidate preflight passed. Approve before rolling traffic.')
        return true
      }
      const step = plan[release.progression.length]
      if (step) {
        environment.observed.status = 'Progressing'
        const accepted = input.fault !== 'deployment' && (step.candidate === 0 || this.observe(release, step))
        if (!accepted) {
          this.event(input.environment, 'rollout', 'Candidate rejected', `Stopped at ${step.traffic}% candidate traffic.`, release, stage.name)
          this.rejectCandidate(release, 'Candidate failed during rollout. Restoring previous revision.')
          return true
        }
        release.progression.push(step)
        this.event(input.environment, 'rollout', 'Progressing', step.label, release, stage.name)
        return true
      }
    }
    if (stage.name === 'Verify') {
      const candidate = { old: previous?.ready ?? 0, candidate: input.replicas, ready: input.replicas, traffic: 100, label: 'Projected full-traffic fixture' }
      if (!this.observe(release, candidate)) {
        this.rejectCandidate(release, 'Full-traffic health gate failed.')
        return true
      }
    }
    if (stage.name === 'Promote') this.apply(release)
    this.stage(release, stage, 'Passed', output ?? (stage.name === 'Promote' ? 'Candidate is now active.' : `${stage.name} passed.`))
    release.cursor++
    if (stage.name === 'Verify' && this.needsApproval(release) && !release.approved) {
      this.move(release, 'Awaiting approval', 'Candidate passed verification. Traffic switch requires approval.')
    }
    if (stage.name === 'Promote') this.finish(release, 'Completed', 'Release completed and workload verified.')
    return true
  }

  editDesired(name: Environment, input: Workload) {
    this.unlocked(name)
    const environment = this.session.environments[name]
    const desired = workloadSchema.parse(input)
    validateDesired(desired, environment.desired)
    environment.desired = desired
    this.event(name, 'gitops', 'Desired state updated', 'Operator updated the desired workload configuration.')
    if (environment.autoSync) this.reconcile(name)
  }

  drift(name: Environment, fault: Drift) {
    this.unlocked(name)
    const environment = this.session.environments[name]
    if (fault === 'replicas') {
      environment.observed.replicas = environment.desired.replicas === 1 ? 2 : environment.desired.replicas - 1
      environment.observed.ready = environment.observed.replicas
      environment.observed.live = environment.observed.replicas
    }
    if (fault === 'image') {
      environment.observed.version = '0.9.1'
      environment.observed.image = `${registry}/sample-api@${makeArtifact('0.9.1', 'abcdef0').digest}`
    }
    if (fault === 'resources') environment.observed.memory = environment.desired.memory === 64 ? 96 : 64
    if (fault === 'configuration') environment.observed.config = 'debug'
    this.event(name, 'gitops', 'Drift detected', `Observed ${fault} changed outside desired state.`)
    if (environment.autoSync) this.reconcile(name)
  }

  driftIncident(name: Environment) {
    const environment = this.session.environments[name]
    if (environment.autoSync) throw new Error('Turn off auto-sync to observe a manual drift recovery.')
    if (this.session.incidents.some(item => item.category === 'drift' && item.environment === name && item.status !== 'Resolved')) {
      throw new Error('A configuration incident is already active in this environment.')
    }
    if (this.session.incidents.length >= MAX_RELEASES) throw new Error('Session incident limit reached.')
    this.drift(name, 'configuration')
    const release = environment.activeRelease ? this.get(environment.activeRelease) : undefined
    const incident: Incident = {
      id: this.id('inc'), category: 'drift', release: release?.id, environment: name, title: 'Configuration drift',
      severity: 'SEV-3', status: 'Open', detected: this.now(), action: 'Reconcile the observed configuration with approved desired state.',
    }
    this.session.incidents.push(incident)
    this.event(name, 'incident', 'Detected', 'Unauthorized runtime configuration change observed.', release)
    return incident
  }

  setAutoSync(name: Environment, enabled: boolean) {
    if (enabled && name === 'production') throw new Error('Production requires manual synchronization.')
    this.unlocked(name)
    this.session.environments[name].autoSync = enabled
    this.event(name, 'gitops', enabled ? 'Auto-sync enabled' : 'Auto-sync disabled', 'Operator updated reconciliation mode.')
    if (enabled) this.reconcile(name)
  }

  reconcile(name: Environment) {
    this.unlocked(name)
    const environment = this.session.environments[name]
    if (environment.observed.status !== 'Healthy') throw new Error('Recover the degraded workload before synchronizing configuration.')
    const desired = environment.desired
    validateDesired(desired, desired)
    const diff = differences(desired, environment.observed)
    if (diff.length === 0) return 0
    const start = this.now()
    environment.observed = { ...environment.observed, ...desired, ready: desired.replicas, live: desired.replicas }
    this.event(name, 'gitops', 'Synced', `Reconciled ${diff.map(change => change.field).join(', ')}.`, undefined, undefined, this.now() - start)
    return diff.length
  }
}

export const scenarios: { id: string; title: string; description: string; strategy: ReleaseInput['strategy']; fault: Fault; environment: Environment; version: string }[] = [
  { id: 'rolling', title: 'Healthy rolling release', description: 'Replace replicas in bounded batches.', strategy: 'rolling', fault: 'healthy', environment: 'development', version: '1.4.0' },
  { id: 'canary', title: 'Canary rollback', description: 'Catch elevated errors before promotion.', strategy: 'canary', fault: 'errors', environment: 'staging', version: '1.4.1' },
  { id: 'blue-green', title: 'Blue-green promotion', description: 'Verify the candidate before switching traffic.', strategy: 'blue-green', fault: 'healthy', environment: 'production', version: '1.3.0' },
  { id: 'security', title: 'Security gate rejection', description: 'Block a noncompliant workload.', strategy: 'rolling', fault: 'security', environment: 'development', version: '1.4.2' },
]

export function seedSession(): Session {
  const base = Date.now() - 86400000
  let time = base
  const engine = new Shipyard(emptySession(), () => time)
  const fixtures: Partial<ReleaseInput>[] = [
    { version: '1.3.0', environment: 'development', strategy: 'rolling' },
    { version: '1.3.0', environment: 'staging', strategy: 'rolling' },
    { version: '1.3.0', environment: 'production', strategy: 'blue-green', replicas: 4 },
    { version: '1.3.1', environment: 'staging', strategy: 'canary', fault: 'errors' },
    { version: '1.3.2', environment: 'development', fault: 'security' },
    { version: '1.3.3', environment: 'development', strategy: 'rolling' },
  ]
  for (const [index, fixture] of fixtures.entries()) {
    time = base + index * 7200000
    const release = engine.create({ ...defaultInput, ...fixture }, { sample: true })
    engine.start(release.id)
    for (let step = 0; step < 80 && isActive(release); step++) {
      time += 125
      if (release.state === 'Awaiting approval') engine.approve(release.id, true)
      engine.tick(release.id)
    }
  }
  return engine.session
}
