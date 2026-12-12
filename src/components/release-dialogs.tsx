import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Check, ChevronDown, CircleAlert, CloudUpload, GitCommitHorizontal, Play, RotateCcw, ShieldCheck, X } from 'lucide-react'
import { useWorkspace } from '../app/workspace'
import { defaultInput, environments, environmentLabel, faults, faultLabel, isActive, releaseInputSchema, strategies, strategyLabel } from '../engine/model'
import type { Release, ReleaseInput } from '../engine/model'
import { Badge, Empty, Env, Modal, Status, Timeline, duration, timeLabel } from './ui'

export function ReleaseForm({ initial, onClose }: { initial: Partial<ReleaseInput>; onClose: () => void }) {
  const { env, setEnv, navigate, setSelected, act } = useWorkspace()
  const [input, setInput] = useState({ ...defaultInput, environment: env, ...initial })
  const [canary, setCanary] = useState(defaultInput.canary.join(', '))
  const [error, setError] = useState('')
  const hint = useId()
  const edit = <K extends keyof ReleaseInput>(key: K, value: ReleaseInput[K]) => setInput(previous => ({ ...previous, [key]: value }))
  const number = (value: string) => value === '' ? NaN : Number(value)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const execute = submitter?.value === 'execute'
    const result = releaseInputSchema.safeParse({ ...input, canary: canary.split(',').map(value => number(value.trim())) })
    if (!result.success) { setError(result.error.issues[0]?.message ?? 'Check the release configuration.'); return }
    const release = act(engine => {
      if (execute && engine.session.releases.some(item => item.input.environment === result.data.environment && isActive(item))) {
        throw new Error('This environment already has an active release. Create a draft or wait for it to finish.')
      }
      if (execute && engine.session.environments[result.data.environment].observed.status !== 'Healthy') throw new Error('Recover the environment before starting a release.')
      const created = engine.create(result.data)
      if (execute) engine.start(created.id)
      return created
    })
    if (!release) return
    setEnv(release.input.environment)
    navigate('releases')
    onClose()
    setSelected(release.id)
  }

  return <Modal title="Create release" subtitle="Configure the artifact, target, and verification rules." close={onClose}>
    <form onSubmit={submit} className="release-form">
      <div className="form-grid">
        <label>Application<input value="sample-api" readOnly /></label>
        <label>Version<input value={input.version} onChange={event => edit('version', event.target.value)} required placeholder="1.4.0" maxLength={16} /></label>
        <label>Target environment<select value={input.environment} onChange={event => edit('environment', event.target.value as ReleaseInput['environment'])}>
          {environments.map(environment => <option key={environment} value={environment}>{environmentLabel[environment]}</option>)}
        </select></label>
        <label>Deployment strategy<select value={input.strategy} onChange={event => edit('strategy', event.target.value as ReleaseInput['strategy'])}>
          {strategies.map(strategy => <option key={strategy} value={strategy}>{strategyLabel[strategy]}</option>)}
        </select></label>
        <label>Replica count<input type="number" min="1" max="12" required value={Number.isNaN(input.replicas) ? '' : input.replicas} onChange={event => {
          const replicas = number(event.target.value)
          setInput(previous => ({ ...previous, replicas, unavailable: replicas > 0 ? Math.min(previous.unavailable, replicas - 1) : previous.unavailable }))
        }} /></label>
        <label>Fault scenario<select value={input.fault} onChange={event => edit('fault', event.target.value as ReleaseInput['fault'])}>
          {faults.map(fault => <option key={fault} value={fault}>{faultLabel[fault]}</option>)}
        </select></label>
      </div>
      <details className="form-details"><summary><ShieldCheck size={16} /> Health and rollout policy <ChevronDown size={15} /></summary>
        <div className="form-grid form-grid-three">
          <label>Max. error (%)<input type="number" min=".1" max="10" step=".1" required value={Number.isNaN(input.health.errorRate) ? '' : input.health.errorRate} onChange={event => edit('health', { ...input.health, errorRate: number(event.target.value) })} /></label>
          <label>Max. p95 (ms)<input type="number" min="50" max="2000" required value={Number.isNaN(input.health.latency) ? '' : input.health.latency} onChange={event => edit('health', { ...input.health, latency: number(event.target.value) })} /></label>
          <label>Min. availability (%)<input type="number" min="90" max="100" step=".1" required value={Number.isNaN(input.health.availability) ? '' : input.health.availability} onChange={event => edit('health', { ...input.health, availability: number(event.target.value) })} /></label>
          {input.strategy === 'rolling' && <>
            <label>Max. surge<input type="number" min="0" max="4" required value={Number.isNaN(input.surge) ? '' : input.surge} onChange={event => edit('surge', number(event.target.value))} /></label>
            <label>Max. unavailable<input type="number" min="0" max={Math.min(4, (input.replicas || 1) - 1)} required value={Number.isNaN(input.unavailable) ? '' : input.unavailable} onChange={event => edit('unavailable', number(event.target.value))} /></label>
          </>}
        </div>
        {input.strategy === 'canary' && <label>Canary traffic steps (%)<input required value={canary} maxLength={35} onChange={event => setCanary(event.target.value)} /></label>}
      </details>
      <label className="check-field"><input type="checkbox" checked={input.approval || input.environment === 'production'} disabled={input.environment === 'production'} aria-describedby={hint} onChange={event => edit('approval', event.target.checked)} /><span>Require approval before full traffic</span></label>
      <p className="field-hint" id={hint}>{input.environment === 'production' ? 'Production requires approval and a verified staging artifact with the same version.' : 'A pending approval pauses pipeline execution until reviewed.'}</p>
      <label>Release notes<textarea value={input.notes} onChange={event => edit('notes', event.target.value)} maxLength={240} rows={2} placeholder="Optional. Enter non-sensitive notes." /></label>
      {error && <p className="form-error" role="alert"><CircleAlert size={15} />{error}</p>}
      <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Cancel</button><button type="submit" className="button" value="draft">Create draft</button><button type="submit" className="button button-primary" value="execute"><Play size={15} /> Create & execute</button></div>
    </form>
  </Modal>
}

export function PipelineStages({ release, selected, setSelected }: { release: Release; selected: number; setSelected: (index: number) => void }) {
  const step = release.stages[selected]
  return <div className="pipeline-view">
    <div className="pipeline-steps" role="group" aria-label="Pipeline stages">{release.stages.map((stage, index) =>
      <button className={`pipeline-step ${index === selected ? 'pipeline-selected' : ''}`} type="button" key={stage.name} aria-pressed={index === selected} onClick={() => setSelected(index)}>
        <span className={`stage-number stage-${stage.status.toLowerCase()}`}>{stage.status === 'Passed' ? <Check size={13} /> : stage.status === 'Failed' ? <X size={13} /> : index + 1}</span><strong>{stage.name}</strong>
        <small>{stage.status}</small>
      </button>)}</div>
    <div className="stage-detail"><div className="split-heading"><strong>{step.name} stage</strong><Status value={step.status} /></div>
      <dl className="key-values"><dt>Input</dt><dd>{step.input}</dd><dt>Dependency</dt><dd>{step.dependsOn ?? 'None'}</dd><dt>Output</dt><dd>{step.output || 'Waiting for execution'}</dd><dt>Measured duration</dt><dd>{duration(step.duration)}</dd></dl>
    </div>
  </div>
}

export function PolicyResults({ release }: { release: Release }) {
  return release.decisions.length ? <ul className="policy-list">{release.decisions.map(decision => <li key={decision.rule}><div><strong>{decision.rule}</strong>
    <p>{decision.reason} {decision.verdict === 'Deny' && decision.remediation}</p></div><Status value={decision.verdict} /></li>)}</ul>
    : <Empty title="Policy has not run" text="Start a release to evaluate its synthetic workload manifest." />
}

export function ReleaseDetail({ release, close }: { release: Release; close: () => void }) {
  const { session, act, setSelected, notify } = useWorkspace()
  const [tab, setTab] = useState('Execution')
  const [step, setStep] = useState(0)
  const [confirmation, setConfirmation] = useState<'approve' | 'reject' | 'rollback' | null>(null)
  const environment = session.environments[release.input.environment]
  const current = release.progression.at(-1)
  const sample = release.telemetry.at(-1)
  const restored = release.state === 'Rolled back' || release.state === 'Cancelled'
  const traffic = restored ? 0 : current?.traffic ?? 0
  const otherActive = session.releases.some(item => item.id !== release.id && item.input.environment === release.input.environment && isActive(item))
  const canRollBack = release.state === 'Completed' && environment.activeRelease === release.id && environment.previous && !otherActive
  const title = `Release v${release.input.version.replace(/^v/, '')}`
  const events = session.events.filter(event => event.release === release.id)
  function confirm() {
    if (act(engine => {
      if (confirmation === 'rollback') engine.rollback(release.id)
      else engine.approve(release.id, confirmation === 'approve')
      return true
    })) setConfirmation(null)
  }
  return <>
    <Modal title={title} subtitle={`${release.id.toUpperCase()} · ${release.input.application}`} close={close} drawer>
      <div className="release-detail">
        <div className="detail-snapshot"><div className="detail-status"><Env env={release.input.environment} /><Badge tone="neutral">{strategyLabel[release.input.strategy]}</Badge><Status value={release.state} /></div>
          <p aria-live="polite">{release.message}</p>
          <div className="detail-meta"><span><GitCommitHorizontal size={15} /> <code>{release.commit}</code></span><span>{timeLabel(release.created)}</span><span>Attempt {release.attempt}/3</span>{release.sample && <Badge>Sample run</Badge>}</div>
        </div>
        <div className="inline-actions">
          {release.state === 'Draft' && <>
            <button className="button" disabled={release.validated} onClick={() => act(engine => engine.validate(release.id))}>{release.validated ? 'Validated' : 'Validate'}</button>
            <button className="button button-primary" disabled={otherActive} title={otherActive ? 'Another release is running in this environment.' : undefined} onClick={() => act(engine => engine.start(release.id))}><Play size={15} /> Execute release</button>
          </>}
          {(release.state === 'Draft' || (isActive(release) && !['Awaiting approval', 'Rolling back'].includes(release.state))) && <button className="button" onClick={() => act(engine => engine.cancel(release.id))}>Cancel release</button>}
          {release.state === 'Awaiting approval' && <>
            <button className="button button-primary" onClick={() => setConfirmation('approve')}><Check size={16} /> Approve promotion</button>
            <button className="button button-danger" onClick={() => setConfirmation('reject')}>Reject approval</button>
          </>}
          {release.state === 'Completed' && release.input.environment !== 'production' && <button className="button" onClick={() => {
            const next = act(engine => engine.promote(release.id))
            if (next) { setSelected(next.id); notify('Promotion draft created with the same artifact.') }
          }}><CloudUpload size={15} /> Promote artifact</button>}
          {canRollBack && <button className="button" onClick={() => setConfirmation('rollback')}><RotateCcw size={15} /> Roll back</button>}
          {['Failed', 'Cancelled', 'Rolled back'].includes(release.state) && release.attempt < 3 && <button className="button" onClick={() => {
            const next = act(engine => engine.retry(release.id))
            if (next) setSelected(next.id)
          }}><RotateCcw size={15} /> Create retry</button>}
        </div>
        <div className="tabs compact-tabs" aria-label="Release details">{['Execution', 'Policies', 'Events'].map(label =>
          <button key={label} type="button" aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>)}</div>
        {tab === 'Execution' && <>
          <PipelineStages release={release} selected={step} setSelected={setStep} />
          <section className="detail-section">
            <h3>Workload progression</h3>
            {current ? <>
              <div className="rollout-summary"><div><span>Previous replicas</span><strong>{restored ? release.previous?.ready ?? current.old : current.old}</strong></div><div><span>Candidate replicas</span><strong>{restored ? 0 : current.candidate}</strong></div><div><span>Candidate traffic</span><strong>{traffic}%</strong></div></div>
              <div className="traffic-bar" aria-hidden="true"><span style={{ width: `${traffic}%` }} /></div>
              <ol className="rollout-list">{release.progression.slice().reverse().map((item, index) => <li key={index}><small>{item.traffic}%</small>{item.label}<span>{item.ready} ready</span></li>)}</ol>
            </> : <p>Rollout steps appear after the pipeline passes its prerequisite stages.</p>}
          </section>
          <section className="detail-section"><h3>Candidate health</h3>
            {sample ? <><div className="split-heading"><p>Synthetic observation · {sample.requests} requests · {release.telemetry.length} samples</p><Status value={sample.passed ? 'Passed' : 'Failed'} /></div>
              <ul className="health-checks">{sample.checks.map(check => <li key={check}>{sample.failures.includes(check) ? <X size={14} className="red-text" /> : <Check size={14} className="green-text" />}{check}</li>)}</ul></> : <p>Candidate samples are evaluated during deployment.</p>}
          </section>
          {release.artifact && <section className="detail-section"><h3>Simulated artifact</h3><p><code className="wrap-code">{release.artifact.digest}</code></p>{release.source && <p>Promoted from {release.source.toUpperCase()}</p>}</section>}
          {release.input.notes && <section className="detail-section"><h3>Release notes</h3><p>{release.input.notes}</p></section>}
        </>}
        {tab === 'Policies' && <PolicyResults release={release} />}
        {tab === 'Events' && <Timeline events={events} limit={60} />}
      </div>
    </Modal>
    {confirmation && <Modal title={confirmation === 'approve' ? 'Approve promotion' : confirmation === 'reject' ? 'Reject approval' : 'Roll back active release'} close={() => setConfirmation(null)}>
      <p className="dialog-copy">{confirmation === 'approve' ? 'Allow the verified candidate to serve full traffic in this simulated environment.' : confirmation === 'reject' ? 'Discard the candidate and retain the previous revision.' : `Restore v${environment.previous?.version} in ${environmentLabel[release.input.environment]}.`}</p>
      <div className="dialog-actions"><button className="button" onClick={() => setConfirmation(null)}>Go back</button><button className={`button ${confirmation === 'approve' ? 'button-primary' : 'button-danger'}`} onClick={confirm}>
        {confirmation === 'approve' ? 'Confirm approval' : confirmation === 'reject' ? 'Confirm rejection' : 'Confirm rollback'}<ArrowRight size={15} /></button></div>
    </Modal>}
  </>
}
