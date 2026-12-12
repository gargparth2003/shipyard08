import { Activity, ArrowRight, ArrowUpRight, Box, Check, CircleCheck, CircleX, GitBranch, GitPullRequest, Layers3, Play, Plus, RotateCcw, Server, ShieldCheck, Split, Workflow } from 'lucide-react'
import { useWorkspace } from '../app/workspace'
import { environments, environmentLabel } from '../engine/model'
import { scenarios, syncStatus } from '../engine/runtime'
import { metrics } from '../engine/storage'
import { Badge, Empty, Heading, IconTile, Panel, Status, timeLabel } from '../components/ui'
import { ReleaseTable } from '../components/release-table'

export default function Overview() {
  const { session, setForm, navigate, setEnv, run } = useWorkspace()
  const numbers = metrics(session)
  const cards = [
    { label: 'Total releases', value: numbers.total, detail: 'Across all environments', icon: GitPullRequest, tone: 'blue' },
    { label: 'Successful deployments', value: numbers.completed, detail: numbers.completionRate === undefined ? 'No finished runs yet' : `${Math.round(numbers.completionRate * 100)}% of finished runs`, icon: CircleCheck, tone: 'green' },
    { label: 'Failed runs', value: numbers.failed, detail: 'Including blocked policy checks', icon: CircleX, tone: 'red' },
    { label: 'Rollbacks', value: numbers.rollbacks, detail: 'Automatic and operator-initiated', icon: RotateCcw, tone: 'amber' },
  ]
  return <>
    <Heading title="Overview" description="Manage releases, verify deployments, and recover from failures.">
      <button className="button button-primary" onClick={() => setForm({})}><Plus size={17} /> Create release</button>
    </Heading>

    <section className="hero" aria-label="Release delivery workflow">
      <div className="hero-content">
        <div className="hero-kicker"><span className="status-dot" /> RELEASE CONTROL PLANE</div>
        <h2>Build. Deploy.<br />Observe. Recover.</h2>
        <p>Follow a release from source to a healthy workload. Run a scenario to see the delivery controls in action.</p>
        <button className="button button-primary" onClick={() => run({ environment: 'development', strategy: 'rolling', fault: 'healthy' })}><Play size={15} /> Run a release <ArrowRight size={15} /></button>
      </div>
      <div className="hero-diagram">
        <div className="diagram-grid" aria-hidden="true" />
        <div className="diagram-track" aria-hidden="true" />
        {[{ label: 'Source', icon: GitBranch }, { label: 'Policy', icon: ShieldCheck }, { label: 'Deploy', icon: Layers3 }, { label: 'Verify', icon: Activity }].map(({ label, icon: Icon }, index) =>
          <div className={`diagram-node diagram-node-${index}`} key={label}><span><Icon size={24} strokeWidth={1.7} /></span><strong>{label}</strong></div>)}
        <div className="diagram-hint"><Check size={12} /> Health-gated delivery</div>
      </div>
    </section>

    <div className="stats-grid" aria-label="Release summary">{cards.map(({ label, value, detail, icon: Icon, tone }) => <section className="stat-card" key={label}>
      <div className="stat-top"><span>{label}</span><IconTile tone={tone}><Icon size={17} /></IconTile></div>
      <strong className="stat-value">{value}</strong><p>{detail}</p>
    </section>)}</div>

    <section className="environment-section">
      <div className="section-heading"><div><h2>Environments</h2><p>Active revisions and workload readiness</p></div><button className="text-button" onClick={() => navigate('infrastructure')}>View infrastructure <ArrowRight size={15} /></button></div>
      <div className="environment-grid">{environments.map((environment, index) => {
        const record = session.environments[environment]
        const { observed } = record
        const Icon = [Box, Layers3, Server][index]
        return <button className="environment-card" key={environment} onClick={() => { setEnv(environment); navigate('infrastructure') }}>
          <div className="environment-card-top"><IconTile tone={['blue', 'violet', 'green'][index]}><Icon size={19} /></IconTile><strong>{environmentLabel[environment]}</strong><ArrowUpRight size={16} className="card-arrow" /></div>
          <div className="environment-card-body"><code>v{observed.version.replace(/^v/, '')}</code><Status value={syncStatus(record) === 'Synced' ? observed.status : syncStatus(record)} /></div>
          <div className="replica-row"><span className="replica-bars" aria-hidden="true">{Array.from({ length: observed.replicas }, (_, replica) => <i key={replica} className={replica < observed.ready ? 'replica-ready' : ''} />)}</span><span>{observed.ready}/{observed.replicas} ready</span></div>
        </button>
      })}</div>
    </section>

    <div className="overview-bottom">
      <Panel title="Recent releases" description="Sample history and runs from this browser session" action={<button className="text-button" onClick={() => navigate('releases')}>All releases <ArrowRight size={15} /></button>}>
        <ReleaseTable releases={session.releases.slice(0, 4)} compact />
      </Panel>
      <Panel title="Run a scenario" description="Explore the delivery workflow" className="scenario-panel">
        <ul className="scenario-list">{scenarios.map(({ id, title, description, ...input }, index) => {
          const Icon = [Layers3, Split, GitBranch, ShieldCheck][index]
          return <li key={id}><button onClick={() => run(input)}><IconTile tone={['blue', 'amber', 'violet', 'green'][index]}><Icon size={16} /></IconTile><span><strong>{title}</strong><small>{description}</small></span><ArrowRight size={15} /></button></li>
        })}<li><button onClick={() => { setEnv('development'); navigate('infrastructure', 'gitops') }}><IconTile><Workflow size={16} /></IconTile><span><strong>Detect configuration drift</strong><small>Compare desired and observed state.</small></span><ArrowRight size={15} /></button></li></ul>
      </Panel>
    </div>

    <Panel title="Recent incidents" description="Detection and recovery from simulated runs" action={<button className="text-button" onClick={() => navigate('operations')}>Open operations <ArrowRight size={15} /></button>}>
      {session.incidents.length ? <ul className="incident-preview">{session.incidents.slice(-3).reverse().map(incident => <li key={incident.id}><Badge tone={incident.severity === 'SEV-2' ? 'amber' : 'neutral'}>{incident.severity}</Badge><strong>{incident.title}</strong><span>{timeLabel(incident.detected)}</span><Status value={incident.status} /></li>)}</ul> : <Empty title="No incidents recorded" text="A failing scenario will create an incident here." />}
    </Panel>
  </>
}
