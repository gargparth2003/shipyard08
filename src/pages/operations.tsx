import { useState } from 'react'
import { Activity, ArrowUpRight, CircleAlert, Clock3, RotateCcw, Search, Zap } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useWorkspace } from '../app/workspace'
import { environmentLabel, environments, faultLabel, faults } from '../engine/model'
import type { Environment, Fault } from '../engine/model'
import { metrics } from '../engine/storage'
import { Badge, Empty, Env, Heading, IconTile, Modal, Panel, Status, Timeline, duration, timeLabel } from '../components/ui'

const percent = (value: number | undefined) => value === undefined ? '—' : `${(value * 100).toFixed(0)}%`

export default function Operations() {
  const { session, env, setSelected, act, run, setEnv } = useWorkspace()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [eventFilter, setEventFilter] = useState('')
  const [incidentId, setIncidentId] = useState<string | null>(null)
  const [sim, setSim] = useState(false)
  const [fault, setFault] = useState<Fault | 'drift'>('rollback')
  const [target, setTarget] = useState<Environment>(env === 'production' ? 'staging' : env)
  const data = metrics(session)
  const incident = session.incidents.find(item => item.id === incidentId)
  const inspected = incident && session.releases.find(release => release.id === incident.release)
  const incidents = session.incidents.slice().reverse().filter(item => (!filter || item.status === filter) && (!query || `${item.id} ${item.title} ${item.environment}`.toLowerCase().includes(query.toLowerCase())))
  const runs = session.releases.filter(release => release.input.environment === env && release.telemetry.length).slice(0, 5).reverse()
  const points = runs.flatMap(release => release.telemetry.map(sample => ({ errorRate: sample.errorRate, latency: sample.latency, at: sample.at, release: release.id }))).slice(-32)
  const rollbacks = session.events.filter(event => ['Rollback verified', 'Manual rollback'].includes(event.status))
  const summary = [
    { label: 'Completion rate', value: percent(data.completionRate), detail: `${data.completed} of ${data.finished} finished runs`, icon: Activity, tone: 'green' },
    { label: 'Mean run duration', value: duration(data.duration), detail: 'Includes approval pauses', icon: Clock3, tone: 'blue' },
    { label: 'Health gate failures', value: data.healthFailures, detail: 'Failed synthetic health samples', icon: CircleAlert, tone: 'red' },
    { label: 'Rollbacks', value: data.rollbacks, detail: 'Automatic and manual', icon: RotateCcw, tone: 'amber' },
  ]
  return <>
    <Heading title="Operations" description="Review health signals, incident timelines, and recovery outcomes."><button className="button button-primary" onClick={() => setSim(true)}><Zap size={16} /> Simulate incident</button></Heading>
    <div className="stats-grid">{summary.map(({ label, value, detail, icon: Icon, tone }) => <div className="stat-card" key={label}><div className="stat-top"><span>{label}</span><IconTile tone={tone}><Icon size={17} /></IconTile></div><strong className="stat-value">{value}</strong><p>{detail}</p></div>)}</div>
    <div className="two-columns operations-grid">
      <Panel title="Candidate error rate" description={`${environmentLabel[env]} · Synthetic observations`} action={<Badge tone="blue">Error rate %</Badge>}>
        {points.length ? <div className="chart-wrap">
          <ResponsiveContainer width="100%" height={200}><LineChart data={points.map((point, index) => ({ ...point, index: index + 1 }))} margin={{ left: 0, right: 18, top: 12, bottom: 3 }} accessibilityLayer>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false} /><XAxis dataKey="index" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#475569' }} />
            <YAxis tickFormatter={value => `${value}%`} width={42} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#475569' }} />
            <Tooltip formatter={value => [`${value}%`, 'Error rate']} labelFormatter={index => `Sample ${index}`} />
            <Line type="linear" dataKey="errorRate" stroke="#315fd1" strokeWidth={2.5} dot={{ r: 3, fill: '#315fd1' }} isAnimationActive={false} />
          </LineChart></ResponsiveContainer>
          <p className="chart-caption">{points.length} observations · Latest p95 {points.at(-1)?.latency} ms</p>
        </div> : <Empty title="No health samples" text="Run a release in this environment to collect candidate measurements." />}
      </Panel>
      <Panel title="Delivery metrics" description="DORA-style measures for this browser session">
        <dl className="metric-list">{[
          { label: 'Deployment frequency', value: data.frequency === undefined ? '—' : `${data.frequency.toFixed(1)} / day`, desc: 'Completed releases per day of recorded activity' },
          { label: 'Change lead time', value: duration(data.lead), desc: 'Release creation to completed deployment' },
          { label: 'Change failure rate', value: percent(data.failureRate), desc: 'Failed or rolled-back changes after deployment began' },
          { label: 'Recovery time', value: duration(data.recovery), desc: 'Mean recorded rollout recovery duration' },
        ].map(item => <div key={item.label}><dt>{item.label}<small>{item.desc}</small></dt><dd>{item.value}</dd></div>)}</dl>
      </Panel>
    </div>
    <Panel title="Incidents" description="Acknowledgment and recovery history" action={<Badge>{incidents.length} records</Badge>}>
      <div className="filter-bar"><label className="search-field"><Search size={16} /><input aria-label="Search incidents" placeholder="Search incident or environment" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <select aria-label="Filter incidents by status" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All incident statuses</option>{['Open', 'Acknowledged', 'Resolved'].map(item => <option key={item}>{item}</option>)}</select></div>
      {incidents.length ? <div className="table-scroll" role="region" aria-label="Incidents" tabIndex={0}><table className="data-table">
        <thead><tr><th>Incident</th><th>Environment</th><th>Severity</th><th>Status</th><th>Recovery</th><th><span className="sr-only">Details</span></th></tr></thead>
        <tbody>{incidents.map(item => <tr key={item.id}><td><button className="release-name" onClick={() => setIncidentId(item.id)}><span><strong>{item.title}</strong><small>{item.id.toUpperCase()}</small></span></button></td>
          <td><Env env={item.environment} /></td><td><Badge tone={item.severity === 'SEV-2' ? 'amber' : 'neutral'}>{item.severity}</Badge></td><td><Status value={item.status} /></td><td>{duration(item.duration)}</td>
          <td><button className="icon-button" aria-label={`Inspect ${item.id}`} onClick={() => setIncidentId(item.id)}><ArrowUpRight size={15} /></button></td></tr>)}</tbody>
      </table></div> : <Empty title="No matching incidents" text="Change the filters or simulate an incident to inspect recovery." />}
    </Panel>
    <div className="two-columns">
      <Panel title="Operational events" description="Release, policy, health, and GitOps audit trail" action={<select aria-label="Filter operational events" value={eventFilter} onChange={event => setEventFilter(event.target.value)}><option value="">All events</option>{['release', 'policy', 'health', 'gitops', 'incident'].map(value => <option key={value}>{value}</option>)}</select>}>
        <Timeline events={session.events.filter(event => !eventFilter || event.kind === eventFilter)} limit={9} />
      </Panel>
      <Panel title="Rollback history" description="Restored revisions and verified recovery times"><Timeline events={rollbacks} limit={9} /></Panel>
    </div>
    {sim && <Modal title="Simulate incident" subtitle="Run controlled faults inside the browser session." close={() => setSim(false)} drawer>
      <div className="release-form">
        <label><span id="incident-scenario-label">Incident scenario</span><select aria-labelledby="incident-scenario-label" value={fault} onChange={event => setFault(event.target.value as Fault | 'drift')}>
          {faults.filter(value => value !== 'healthy').map(value => <option key={value} value={value}>{faultLabel[value]}</option>)}<option value="drift">Configuration drift</option>
        </select></label>
        <label>Target environment<select value={target} onChange={event => setTarget(event.target.value as Environment)}>{environments.filter(value => value !== 'production').map(value => <option key={value} value={value}>{environmentLabel[value]}</option>)}</select></label>
        <p className="dialog-copy">{fault === 'rollback' ? 'Observe a failed automatic rollback, then restore the previous workload from the incident timeline.' : 'Follow detection, policy checks, and recovery in the execution and incident timelines.'}</p>
        <div className="dialog-actions"><button className="button button-primary" onClick={() => {
          setSim(false)
          if (fault === 'drift') {
            const created = act(engine => engine.driftIncident(target))
            if (created) { setEnv(target); setIncidentId(created.id) }
          } else run({ version: '1.5.0', environment: target, strategy: fault === 'errors' || fault === 'rollback' ? 'canary' : 'rolling', fault })
        }}><Zap size={15} /> Run incident scenario</button></div>
      </div>
    </Modal>}
    {incident && <Modal title={incident.title} subtitle={`${incident.id.toUpperCase()} · ${timeLabel(incident.detected)}`} close={() => setIncidentId(null)} drawer>
      <div className="release-detail">
        <div className="detail-status"><Env env={incident.environment} /><Badge tone="amber">{incident.severity}</Badge><Status value={incident.status} /></div>
        <dl className="key-values"><dt>Recovery action</dt><dd>{incident.action}</dd><dt>Recovery time</dt><dd>{duration(incident.duration)}</dd><dt>Affected release</dt><dd>{incident.release?.toUpperCase() ?? 'Baseline workload'}</dd></dl>
        <div className="inline-actions">{incident.status === 'Open' && <button className="button" onClick={() => act(engine => engine.acknowledge(incident.id))}>Acknowledge</button>}
          {incident.status !== 'Resolved' && <button className="button button-primary" onClick={() => act(engine => engine.recover(incident.id))}>Verify recovery</button>}
          {inspected && <button className="button" onClick={() => { setIncidentId(null); setSelected(inspected.id) }}>Inspect release</button>}</div>
        <section className="detail-section"><h3>Incident timeline</h3><Timeline events={session.events.filter(event => incident.category === 'drift' ? event.environment === incident.environment && event.at >= incident.detected - 1000 && ['incident', 'gitops'].includes(event.kind) : event.release === incident.release && ['incident', 'rollout', 'health', 'release'].includes(event.kind))} limit={28} /></section>
      </div>
    </Modal>}
  </>
}
