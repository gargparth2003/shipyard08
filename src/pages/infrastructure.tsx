import { useState } from 'react'
import { ArrowDown, ArrowRight, Box, Cloud, FileCode2, GitBranch, Layers3, Network, RefreshCw, Server, SlidersHorizontal, WandSparkles } from 'lucide-react'
import { useWorkspace } from '../app/workspace'
import { environmentLabel, strategyLabel } from '../engine/model'
import type { Workload } from '../engine/model'
import { differences, syncStatus } from '../engine/runtime'
import type { Drift } from '../engine/runtime'
import { Badge, Empty, External, Heading, IconTile, Modal, Panel, Status, Timeline } from '../components/ui'

const repo = 'https://github.com/gargparth2003/shipyard08'
const providerCards = [
  { title: 'Amazon Web Services', short: 'AWS', slug: 'aws', tone: 'amber', nodes: ['VPC', 'ALB / ECS', 'ECR', 'CloudWatch'], detail: 'Internal load balancer and private ECS tasks with scoped execution IAM.' },
  { title: 'Microsoft Azure', short: 'Azure', slug: 'azure', tone: 'blue', nodes: ['VNet', 'Container Apps', 'ACR', 'Azure Monitor'], detail: 'Managed container ingress, image pulls via managed identity, and Key Vault references.' },
  { title: 'Google Cloud', short: 'GCP', slug: 'gcp', tone: 'green', nodes: ['VPC', 'Cloud Run', 'Artifact Registry', 'Cloud Logging'], detail: 'Cloud Run with a dedicated service identity and scoped secret access.' },
]
const driftChoices: Record<Drift, string> = { replicas: 'Replica count', image: 'Image version', resources: 'Resource limits', configuration: 'Unauthorized configuration' }

export default function Infrastructure() {
  const { env, session, tab, navigate, act, notify } = useWorkspace()
  const [drift, setDrift] = useState<Drift>('replicas')
  const [editor, setEditor] = useState<Workload | null>(null)
  const [preview, setPreview] = useState(false)
  const [pod, setPod] = useState<number | null>(null)
  const [object, setObject] = useState<{ title: string; type: string; detail: string } | null>(null)
  const current = ['gitops', 'cloud'].includes(tab) ? tab : 'workloads'
  const record = session.environments[env]
  const { observed, desired } = record
  const diff = differences(desired, observed)
  const syncEvents = session.events.filter(event => event.environment === env && event.kind === 'gitops')
  const workloadEvents = session.events.filter(event => event.environment === env && ['rollout', 'health'].includes(event.kind))
  return <>
    <Heading title="Infrastructure" description="Inspect simulated workloads, compare desired state, and review cloud references.">
      <Badge tone="blue" dot>{environmentLabel[env]} workspace</Badge>
    </Heading>
    <div className="tabs" aria-label="Infrastructure views">
      {[{ id: 'workloads', name: 'Workloads', icon: Layers3 }, { id: 'gitops', name: 'GitOps', icon: GitBranch }, { id: 'cloud', name: 'Cloud architecture', icon: Cloud }].map(({ id, name, icon: Icon }) =>
        <button key={id} aria-pressed={current === id} onClick={() => navigate('infrastructure', id === 'workloads' ? '' : id)}><Icon size={16} />{name}</button>)}
    </div>
    {current === 'workloads' && <>
      <div className="two-columns">
        <Panel title="Workload topology" description={`sim-${env} namespace · sample-api`} action={<Status value={observed.status} />}>
          <div className="topology">
            <button className="topology-node" onClick={() => setObject({ title: 'sample-api', type: 'Service', detail: `Routes requests to ready pods in sim-${env}. Active slot: ${observed.slot}.` })}><IconTile><Network size={18} /></IconTile><span><small>SERVICE</small><strong>sample-api</strong></span></button>
            <ArrowDown className="topology-arrow" size={17} />
            <button className="topology-node" onClick={() => setObject({ title: 'sample-api', type: 'Deployment', detail: `Targets ${desired.replicas} replicas and uses the ${strategyLabel[observed.strategy].toLowerCase()} strategy.` })}><IconTile tone="violet"><Layers3 size={18} /></IconTile><span><small>DEPLOYMENT</small><strong>sample-api</strong></span></button>
            <ArrowDown className="topology-arrow" size={17} />
            <button className="topology-node" onClick={() => setObject({ title: observed.revision, type: 'ReplicaSet', detail: `Revision ${observed.revision} owns ${observed.replicas} pods with ${observed.ready} currently ready.` })}><IconTile tone="violet"><Server size={18} /></IconTile><span><small>REPLICASET</small><strong>{observed.revision}</strong></span></button>
            <ArrowDown className="topology-arrow" size={17} />
            <div className="topology-pods">{Array.from({ length: observed.replicas }, (_, index) => <button key={index} onClick={() => setPod(index)}>
              <Box size={17} /><span>Pod {index + 1}</span><span className={`pod-dot ${index < observed.ready ? 'ready' : ''}`} /></button>)}</div>
          </div>
        </Panel>
        <Panel title="Active revision" description="Observed workload and expected capacity">
          <dl className="key-values panel-values">
            <dt>Namespace</dt><dd><code>sim-{env}</code></dd><dt>Application</dt><dd><code>sample-api</code></dd><dt>Version</dt><dd><code>v{observed.version.replace(/^v/, '')}</code></dd>
            <dt>Revision</dt><dd><code>{observed.revision}</code></dd><dt>Desired / ready / live</dt><dd>{desired.replicas} / {observed.ready} / {observed.live}</dd>
            <dt>Requests</dt><dd>25 mCPU · 32 MiB</dd><dt>CPU limit</dt><dd>{observed.cpu} mCPU</dd><dt>Memory limit</dt><dd>{observed.memory} MiB</dd>
            <dt>Active slot</dt><dd>{observed.slot}</dd><dt>Strategy</dt><dd>{strategyLabel[observed.strategy]}</dd><dt>Container image</dt><dd><code className="wrap-code">{observed.image}</code></dd>
          </dl>
        </Panel>
      </div>
      <Panel title="Workload events" description="Recent rollout and readiness decisions"><Timeline events={workloadEvents} limit={10} /></Panel>
    </>}
    {current === 'gitops' && <>
      <Panel title="Desired vs. observed" description="Compare fields and preview changes before applying them." action={<Status value={syncStatus(record)} />}>
        <div className="gitops-actions">
          <div className="inline-actions"><label className="sr-only" htmlFor="drift-type">Drift type</label><select id="drift-type" value={drift} onChange={event => setDrift(event.target.value as Drift)}>{Object.entries(driftChoices).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
            <button className="button" onClick={() => act(engine => engine.drift(env, drift))}><WandSparkles size={16} /> Simulate drift</button></div>
          <div className="inline-actions"><button className="button" onClick={() => setEditor({ ...desired })}><SlidersHorizontal size={16} /> Edit desired state</button>
            <button className="button button-primary" disabled={!diff.length} title={!diff.length ? 'No configuration differences to synchronize.' : undefined} onClick={() => setPreview(true)}><RefreshCw size={15} /> Preview sync</button></div>
        </div>
        <div className="table-scroll" role="region" aria-label="Desired and observed configuration" tabIndex={0}><table className="data-table diff-table">
          <thead><tr><th>Field</th><th>Desired</th><th>Observed</th><th>Comparison</th></tr></thead>
          <tbody>{(['version', 'replicas', 'image', 'cpu', 'memory', 'config', 'strategy'] as const).map(field => <tr key={field} className={desired[field] !== observed[field] ? 'diff-row' : ''}>
            <th scope="row">{field}</th><td><code className="wrap-code">{desired[field]}</code></td><td><code className="wrap-code">{observed[field]}</code></td>
            <td>{desired[field] === observed[field] ? <span className="dim">Match</span> : <Badge tone="amber" dot>Drift</Badge>}</td></tr>)}</tbody>
        </table></div>
        <div className="panel-footer"><label className="check-field"><input type="checkbox" checked={record.autoSync} disabled={env === 'production'} onChange={event => act(engine => engine.setAutoSync(env, event.target.checked))} /> Auto-sync permitted changes</label>
          <span className="dim">{env === 'production' ? 'Production requires manual sync.' : 'Automatic sync is scoped to this simulated environment.'}</span></div>
      </Panel>
      <Panel title="Reconciliation history" description={`${environmentLabel[env]} · Local session`}><Timeline events={syncEvents} limit={15} /></Panel>
    </>}
    {current === 'cloud' && <>
      <div className="reference-banner"><FileCode2 size={18} /><div><strong>Reference architectures</strong><p>Terraform configurations illustrate three provider designs. Cloud resources are undeployed.</p></div></div>
      <div className="cloud-grid">{providerCards.map(provider => <Panel title={provider.title} description={provider.detail} key={provider.slug} action={<Badge tone={provider.tone}>{provider.short}</Badge>}>
        <div className="cloud-nodes">{provider.nodes.map((node, index) => <div key={node}>{index > 0 && <ArrowRight size={14} />}<span>{node}</span></div>)}</div>
        <div className="panel-footer"><External href={`${repo}/tree/main/infra/${provider.slug}`}>Terraform configuration</External><Badge>Terraform validated</Badge></div>
      </Panel>)}</div>
      <Panel title="Local infrastructure" description="Run the real sample app in an isolated Docker or k3d lab."><div className="panel-footer"><External href={`${repo}/blob/main/docs/LOCAL_KUBERNETES_LAB.md`}>Lab instructions</External><External href={`${repo}/tree/main/infra/helm/sample-api`}>Helm chart</External></div></Panel>
    </>}
    {pod !== null && <Modal title={`sample-api pod ${pod + 1}`} subtitle="Simulated container" close={() => setPod(null)}>
      <dl className="key-values"><dt>Revision</dt><dd>{observed.revision}</dd><dt>Readiness</dt><dd><Status value={pod < observed.ready ? 'Healthy' : 'Degraded'} /></dd><dt>Liveness</dt><dd>{pod < observed.live ? 'Alive' : 'Unavailable'}</dd><dt>Image</dt><dd><code className="wrap-code">{observed.image}</code></dd><dt>CPU / memory</dt><dd>{observed.cpu} mCPU / {observed.memory} MiB</dd></dl>
      <Timeline events={workloadEvents} limit={4} />
    </Modal>}
    {object && <Modal title={object.title} subtitle={`Simulated ${object.type}`} close={() => setObject(null)}><p className="dialog-copy">{object.detail}</p></Modal>}
    {editor && <Modal title="Edit desired state" subtitle="Artifact changes go through Releases." close={() => setEditor(null)}>
      <form onSubmit={event => { event.preventDefault(); if (act(engine => { engine.editDesired(env, editor); return true })) setEditor(null) }}>
        <div className="form-grid form-grid-three">
          <label>Replicas<input type="number" min={1} max={12} value={editor.replicas || ''} required onChange={event => setEditor({ ...editor, replicas: Number(event.target.value) })} /></label>
          <label>CPU (mCPU)<input type="number" min={25} max={1000} value={editor.cpu || ''} required onChange={event => setEditor({ ...editor, cpu: Number(event.target.value) })} /></label>
          <label>Memory (MiB)<input type="number" min={32} max={1024} value={editor.memory || ''} required onChange={event => setEditor({ ...editor, memory: Number(event.target.value) })} /></label>
        </div>
        <div className="dialog-actions"><button type="submit" className="button button-primary">Save desired state</button></div>
      </form>
    </Modal>}
    {preview && <Modal title="Reconciliation preview" subtitle={environmentLabel[env]} close={() => setPreview(false)}>
      {diff.length ? <ul className="policy-list">{diff.map(change => <li key={change.field}><div><strong>{change.field}</strong><p className="wrap-code">{change.observed} → {change.desired}</p></div></li>)}</ul> : <Empty title="Workload is synced" text="There are no changes to apply." />}
      <div className="dialog-actions"><button className="button" onClick={() => setPreview(false)}>Cancel</button><button className="button button-primary" disabled={!diff.length} onClick={() => {
        const updated = act(engine => engine.reconcile(env))
        if (updated !== undefined) { setPreview(false); notify(`${updated} configuration fields synchronized.`) }
      }}><RefreshCw size={15} /> Synchronize</button></div>
    </Modal>}
  </>
}
