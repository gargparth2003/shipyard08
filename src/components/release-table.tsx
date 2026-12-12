import { ArrowUpRight, GitCommitHorizontal } from 'lucide-react'
import type { Release } from '../engine/model'
import { strategyLabel } from '../engine/model'
import { Empty, Env, Status, duration, timeLabel } from './ui'
import { useWorkspace } from '../app/workspace'

export function ReleaseTable({ releases, compact = false }: { releases: Release[]; compact?: boolean }) {
  const { setSelected } = useWorkspace()
  if (!releases.length) return <Empty title="No matching releases" text="Change the filters or create a release to start." />
  return <div className="table-scroll" tabIndex={0} role="region" aria-label="Release history">
    <table className="data-table"><thead><tr><th>Release</th><th>Environment</th><th>Strategy</th><th>Status</th>{!compact && <><th>Duration</th><th>Created</th></>}<th><span className="sr-only">Details</span></th></tr></thead>
      <tbody>{releases.map(release => <tr key={release.id}>
        <td><button className="release-name" type="button" onClick={() => setSelected(release.id)}><span className="table-mark"><GitCommitHorizontal size={16} /></span><span><strong>v{release.input.version.replace(/^v/, '')}</strong><small>{release.id.toUpperCase()}</small></span></button></td>
        <td><Env env={release.input.environment} /></td><td>{strategyLabel[release.input.strategy]}</td><td><Status value={release.state} /></td>
        {!compact && <><td className="mono">{duration(release.ended === undefined || release.started === undefined ? undefined : release.ended - release.started)}</td><td>{timeLabel(release.created)}</td></>}
        <td><button className="icon-button" type="button" aria-label={`Inspect ${release.id}`} onClick={() => setSelected(release.id)}><ArrowUpRight size={15} /></button></td>
      </tr>)}</tbody></table>
  </div>
}
