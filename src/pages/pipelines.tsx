import { useEffect, useState } from 'react'
import { ArrowUpRight, CirclePlay, GitBranch, ShieldCheck, Workflow } from 'lucide-react'
import { useWorkspace } from '../app/workspace'
import { scenarios } from '../engine/runtime'
import { PipelineStages, PolicyResults } from '../components/release-dialogs'
import { Badge, Empty, External, Heading, Panel, Status } from '../components/ui'

type Evidence = { run: number | null; commit: string | null; verifiedAt: string | null; conclusion: string | null; url: string; checks: string[]; artifact?: number }
const actionsUrl = 'https://github.com/gargparth2003/shipyard08/actions'

export default function Pipelines() {
  const { session, run, setSelected } = useWorkspace()
  const [id, setId] = useState('')
  const [step, setStep] = useState(0)
  const [evidence, setEvidence] = useState<Evidence | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/ci-evidence.json', { signal: controller.signal }).then(response => response.ok ? response.json() : null)
      .then((record: Evidence | null) => {
        if (record && typeof record.run === 'number' && record.url === `${actionsUrl}/runs/${record.run}` && Array.isArray(record.checks)) setEvidence(record)
      }).catch(() => undefined)
    return () => controller.abort()
  }, [])
  const release = session.releases.find(item => item.id === id) ?? session.releases.find(item => item.started !== undefined)
  const { environment, version, strategy, fault } = scenarios[0]
  return <>
    <Heading title="Pipelines" description="Trace delivery stages and review verified repository automation.">
      <button className="button button-primary" onClick={() => run({ environment, version, strategy, fault })}><CirclePlay size={16} /> Run sample pipeline</button>
    </Heading>
    <Panel title="Interactive release pipeline" description="Stage outcomes are generated in this browser session." action={<Badge tone="blue" dot>Simulation</Badge>}>
      {release ? <>
        <div className="pipeline-toolbar"><label>Execution<select value={release.id} onChange={event => { setId(event.target.value); setStep(0) }}>
          {session.releases.filter(item => item.started !== undefined).map(item => <option value={item.id} key={item.id}>{item.runId.toUpperCase()} · v{item.input.version} · {item.state}</option>)}</select></label>
          <button className="button" onClick={() => setSelected(release.id)}>Inspect release <ArrowUpRight size={14} /></button></div>
        <div className="panel-content"><PipelineStages release={release} selected={step} setSelected={setStep} /></div>
      </> : <Empty title="No pipeline runs" text="Execute a release to inspect its stage results." />}
    </Panel>
    <Panel title="Verified engineering CI" description="Repository build, test, and security evidence" action={<External href={actionsUrl}>GitHub Actions</External>}>
      {evidence ? <div className="panel-content ci-run">
        <div className="split-heading"><External href={evidence.url}>Run {evidence.run}</External><Status value={evidence.conclusion === 'success' ? 'Passed' : 'Failed'} /></div>
        <p><GitBranch size={15} /> Commit <code>{evidence.commit?.slice(0, 12)}</code> · Verified {evidence.verifiedAt}</p>
        <ul>{evidence.checks.map(check => <li key={check}>{check}</li>)}</ul>
        {Number.isSafeInteger(evidence.artifact) && <p><External href={`${evidence.url}/artifacts/${evidence.artifact}`}>Build and test artifact</External></p>}
      </div> : <div className="ci-empty"><Workflow size={20} /><div><strong>Awaiting verified CI evidence</strong><p>Open GitHub Actions to review repository workflows and run history.</p></div></div>}
    </Panel>
    {release && <Panel title="Security gate decisions" description="Evaluated against the synthetic workload manifest" action={<ShieldCheck className="dim" size={19} />}><PolicyResults release={release} /></Panel>}
  </>
}
