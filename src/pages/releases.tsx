import { GitCompareArrows, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useWorkspace } from '../app/workspace'
import { environments, environmentLabel, states, strategies, strategyLabel } from '../engine/model'
import { Badge, Env, Heading, Modal, Panel, Status } from '../components/ui'
import { ReleaseTable } from '../components/release-table'

export default function Releases() {
  const { session, setForm } = useWorkspace()
  const [query, setQuery] = useState('')
  const [environment, setEnvironment] = useState('')
  const [status, setStatus] = useState('')
  const [strategy, setStrategy] = useState('')
  const [compare, setCompare] = useState(false)
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const releases = session.releases.filter(release => {
    const input = release.input
    return (!query || [input.version, release.id, input.application, release.commit].some(value => value.toLowerCase().includes(query.trim().toLowerCase()))) &&
      (!environment || input.environment === environment) && (!status || release.state === status) && (!strategy || input.strategy === strategy)
  })
  const a = session.releases.find(release => release.id === first) ?? session.releases[0]
  const b = session.releases.find(release => release.id === second) ?? session.releases[1]
  return <>
    <Heading title="Releases" description="Create, inspect, and promote versioned application artifacts.">
      <button className="button" onClick={() => setCompare(true)} disabled={session.releases.length < 2}><GitCompareArrows size={16} /> Compare</button>
      <button className="button button-primary" onClick={() => setForm({})}><Plus size={16} /> Create release</button>
    </Heading>
    <Panel title="Release history" description="Browser simulation · Includes seeded sample runs" action={<Badge>{releases.length} {releases.length === 1 ? 'release' : 'releases'}</Badge>}>
      <div className="filter-bar">
        <label className="search-field"><Search size={16} /><input aria-label="Search releases" placeholder="Search version, release, or commit" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <select aria-label="Filter by environment" value={environment} onChange={event => setEnvironment(event.target.value)}><option value="">All environments</option>{environments.map(item => <option key={item} value={item}>{environmentLabel[item]}</option>)}</select>
        <select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{states.map(item => <option key={item}>{item}</option>)}</select>
        <select aria-label="Filter by strategy" value={strategy} onChange={event => setStrategy(event.target.value)}><option value="">All strategies</option>{strategies.map(item => <option key={item} value={item}>{strategyLabel[item]}</option>)}</select>
      </div>
      <ReleaseTable releases={releases} />
    </Panel>
    {compare && a && b && <Modal title="Compare releases" subtitle="Inspect artifact identity, strategy, and run outcomes." close={() => setCompare(false)}>
      <div className="form-grid comparison">
        {[{ label: 'First release', release: a, setter: setFirst }, { label: 'Second release', release: b, setter: setSecond }].map(({ label, release, setter }) =>
          <section key={label}><label>{label}<select value={release.id} onChange={event => setter(event.target.value)}>{session.releases.map(item => <option key={item.id} value={item.id}>{item.id.toUpperCase()} · v{item.input.version}</option>)}</select></label>
            <dl className="key-values"><dt>Status</dt><dd><Status value={release.state} /></dd><dt>Environment</dt><dd><Env env={release.input.environment} /></dd>
              <dt>Strategy</dt><dd>{strategyLabel[release.input.strategy]}</dd><dt>Replicas</dt><dd>{release.input.replicas}</dd><dt>Commit</dt><dd><code>{release.commit}</code></dd>
              <dt>Digest</dt><dd><code className="wrap-code">{release.artifact?.digest ?? 'Pending'}</code></dd></dl>
          </section>)}
      </div>
      {a.artifact && b.artifact && <p className="dialog-copy">{a.artifact.digest === b.artifact.digest ? 'These releases use the same simulated artifact.' : 'These releases use different simulated artifacts.'}</p>}
    </Modal>}
  </>
}
