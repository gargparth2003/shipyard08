import { MAX_BYTES, sessionSchema } from './model'
import type { Session } from './model'
import { seedSession } from './runtime'

const storageKey = 'shipyard08:session:1'

export function parseSession(raw: string): Session {
  if (new TextEncoder().encode(raw).length > MAX_BYTES) throw new Error('Session file exceeds the 2 MB limit.')
  let value: unknown
  try { value = JSON.parse(raw) } catch { throw new Error('The session file contains invalid JSON.') }
  const result = sessionSchema.safeParse(value)
  if (!result.success) throw new Error(`Invalid Shipyard session. ${result.error.issues[0]?.message ?? ''}`)
  return result.data
}

export function loadSession(): { session: Session; warning?: string } {
  try {
    const raw = sessionStorage.getItem(storageKey)
    return { session: raw ? parseSession(raw) : seedSession() }
  } catch {
    return { session: seedSession(), warning: 'Saved session could not be loaded. The sample workspace was restored.' }
  }
}

export function saveSession(session: Session) {
  sessionStorage.setItem(storageKey, JSON.stringify(session))
}

const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined

export function metrics(session: Session) {
  const finished = session.releases.filter(release => release.ended !== undefined && release.started !== undefined &&
    ['Completed', 'Failed', 'Rolled back'].includes(release.state))
  const completed = finished.filter(release => release.state === 'Completed')
  const failed = finished.filter(release => release.state === 'Failed')
  const rolledBack = finished.filter(release => release.state === 'Rolled back')
  const manual = session.events.filter(event => event.status === 'Manual rollback')
  const deploymentAttempts = finished.filter(release => release.stages[6].started !== undefined)
  const failedChanges = new Set([...deploymentAttempts.filter(release => release.state !== 'Completed').map(release => release.id), ...manual.map(event => event.release)])
  const days = Math.max(1, ((Math.max(...completed.map(release => release.ended ?? 0)) - Math.min(...completed.map(release => release.ended ?? 0))) / 86400000))
  return {
    total: session.releases.length, finished: finished.length, completed: completed.length, failed: failed.length,
    rollbacks: rolledBack.length + manual.length, completionRate: finished.length ? completed.length / finished.length : undefined,
    duration: average(finished.map(release => (release.ended ?? 0) - (release.started ?? 0))),
    frequency: completed.length ? completed.length / days : undefined,
    lead: average(completed.map(release => (release.ended ?? 0) - release.created)),
    failureRate: deploymentAttempts.length ? failedChanges.size / deploymentAttempts.length : undefined,
    recovery: average(finished.flatMap(release => release.recoveredIn ?? [])),
    deploymentAttempts: deploymentAttempts.length,
    healthFailures: session.releases.flatMap(release => release.telemetry).filter(sample => !sample.passed).length,
  }
}
