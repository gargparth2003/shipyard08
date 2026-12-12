import { X, ArrowUpRight, CircleCheck, CircleAlert, Info, Box, Play, Clock3 } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { environmentLabel } from '../engine/model'
import type { Environment, Event } from '../engine/model'
import { useWorkspace } from '../app/workspace'

export function Badge({ children, tone = 'neutral', dot = false }: { children: ReactNode; tone?: string; dot?: boolean }) {
  return <span className={`badge badge-${tone}`}>{dot && <span className="status-dot" />}{children}</span>
}

export function Status({ value }: { value: string }) {
  const tone = ['Completed', 'Healthy', 'Passed', 'Synced', 'Resolved', 'Approved'].includes(value) ? 'green'
    : ['Failed', 'Degraded', 'Deny', 'Open'].includes(value) ? 'red'
      : ['Rolled back', 'Rolling back', 'Out of sync', 'Awaiting approval', 'Acknowledged', 'Require approval'].includes(value) ? 'amber'
        : ['Cancelled', 'Draft', 'Pending', 'Skipped', 'Unknown'].includes(value) ? 'neutral' : 'blue'
  return <Badge tone={tone} dot>{value}</Badge>
}

export function Env({ env }: { env: Environment }) {
  return <span className={`environment-label env-${env}`}><span className="env-dot" />{environmentLabel[env]}</span>
}

export function Heading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{children && <div className="heading-actions">{children}</div>}</div>
}

export function Panel({ title, description, children, action, className = '' }: { title: string; description?: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-heading"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>{children}</section>
}

export function Empty({ title, text }: { title: string; text: string }) {
  return <div className="empty"><Box size={22} aria-hidden="true" /><strong>{title}</strong><p>{text}</p></div>
}

export function Modal({ title, subtitle, children, close, drawer = false }: { title: string; subtitle?: string; children: ReactNode; close: () => void; drawer?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const { notice, clearNotice } = useWorkspace()
  useEffect(() => {
    const node = dialog.current
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    node?.showModal()
    return () => {
      node?.close()
      before?.focus()
    }
  }, [])
  return <dialog ref={dialog} className={drawer ? 'dialog drawer' : 'dialog'} aria-labelledby={heading} onCancel={event => { event.preventDefault(); close() }}
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="dialog-frame">
      <header className="dialog-header"><div><h2 id={heading}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button type="button" className="icon-button" aria-label="Close dialog" onClick={close}><X size={19} /></button></header>
      <div className="dialog-body">{notice?.error && <div className="inline-notice"><Notice {...notice} close={clearNotice} /></div>}{children}</div>
    </div>
  </dialog>
}

export function duration(ms: number | undefined) {
  if (ms === undefined) return '—'
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.max(0, Math.round(ms))} ms`
}

export function timeLabel(at: number) {
  if (!Number.isFinite(at) || at < 0 || at > 8640000000000000) return '—'
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
}

export function IconTile({ children, tone = 'blue' }: { children: ReactNode; tone?: string }) {
  return <span className={`icon-tile tone-${tone}`}>{children}</span>
}

export function Timeline({ events, limit = 20 }: { events: Event[]; limit?: number }) {
  return events.length ? <ol className="timeline">{events.slice(-limit).reverse().map(event => <li key={event.id}>
    <span className={`timeline-icon ${event.status === 'Failed' || event.status === 'Deny' ? 'negative' : ''}`}>
      {event.status === 'Passed' || event.status === 'Resolved' ? <CircleCheck size={15} /> : event.status === 'Failed' ? <CircleAlert size={15} /> : <Clock3 size={15} />}
    </span><div><strong>{event.stage ? `${event.stage} · ` : ''}{event.status}</strong><p>{event.message}</p></div>
    <time dateTime={new Date(Math.min(event.at, 8640000000000000)).toISOString()}>{timeLabel(event.at)}</time>
  </li>)}</ol> : <Empty title="No events yet" text="Execution and operation events will appear here." />
}

export function Notice({ message, error, close }: { message: string; error: boolean; close: () => void }) {
  return <div className={`notice ${error ? 'notice-error' : ''}`} role={error ? 'alert' : 'status'}>
    {error ? <CircleAlert size={16} /> : <Info size={16} />}<span>{message}</span>
    <button className="icon-button" type="button" aria-label="Dismiss message" onClick={close}><X size={16} /></button>
  </div>
}

export function External({ href, children }: { href: string; children: ReactNode }) {
  return <a className="inline-link" href={href} target="_blank" rel="noreferrer">{children}<ArrowUpRight size={14} aria-hidden="true" /></a>
}

export function RunButton({ children = 'Execute release', onClick }: { children?: ReactNode; onClick: () => void }) {
  return <button className="button button-primary" onClick={onClick}><Play size={15} />{children}</button>
}
