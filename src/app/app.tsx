import { lazy, Suspense, useEffect, useState } from 'react'
import { Activity, ArrowUpRight, Box, ChevronDown, ChevronRight, CircleHelp, Database, Download, GitBranch, Github, LayoutDashboard, Menu, PanelLeftClose, PanelLeftOpen, RotateCcw, Upload, Workflow } from 'lucide-react'
import { routes, useWorkspace } from './workspace'
import type { Page } from './workspace'
import Overview from '../pages/overview'
import { ReleaseDetail, ReleaseForm } from '../components/release-dialogs'
import { Badge, External, Modal, Notice } from '../components/ui'
import { environments, environmentLabel, MAX_BYTES } from '../engine/model'
import type { Environment } from '../engine/model'

const Releases = lazy(() => import('../pages/releases'))
const Infrastructure = lazy(() => import('../pages/infrastructure'))
const Operations = lazy(() => import('../pages/operations'))
const Pipelines = lazy(() => import('../pages/pipelines'))

const pages = {
  overview: { label: 'Overview', icon: LayoutDashboard, Component: Overview },
  releases: { label: 'Releases', icon: Box, Component: Releases },
  infrastructure: { label: 'Infrastructure', icon: Database, Component: Infrastructure },
  operations: { label: 'Operations', icon: Activity, Component: Operations },
  pipelines: { label: 'Pipelines', icon: Workflow, Component: Pipelines },
}
const github = 'https://github.com/gargparth2003/shipyard08'
const portfolio = 'https://parthgarg.vercel.app'

function Brand() {
  return <span className="brand"><img src="/shipyard.svg" alt="" width="35" height="35" /><span><strong>Shipyard <i>/</i> <b>08</b></strong><small>RELEASE ENGINEERING</small></span></span>
}

export default function App() {
  const { page, navigate, env, setEnv, session, selected, setSelected, form, setForm, notice, clearNotice, notify, reset, importSession } = useWorkspace()
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [workspace, setWorkspace] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [importText, setImportText] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const active = selected ? session.releases.find(release => release.id === selected) : undefined
  const { Component, label } = pages[page]

  useEffect(() => { document.title = `${label} · Shipyard / 08` }, [label])

  function nav(close?: () => void) {
    return <nav className="sidebar-nav" aria-label="Main navigation">{(Object.keys(pages) as Page[]).map(key => {
      const { label, icon: Icon } = pages[key]
      return <a key={key} href={routes[key]} aria-label={label} title={collapsed ? label : undefined} aria-current={page === key ? 'page' : undefined}
        onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(key); close?.() } }}>
        <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{page === key && <ChevronRight className="nav-indicator" size={15} />}</a>
    })}</nav>
  }

  function exportSession() {
    const blob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'shipyard08-session.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    notify('Session exported.')
  }

  return <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
    <a href="#content" className="skip-link">Skip to main content</a>
    <aside className="sidebar">
      <button className="brand-button" aria-label={collapsed ? "Shipyard / 08 overview" : undefined} onClick={() => navigate('overview')}><Brand /></button>
      <div className="sidebar-content"><div className="nav-label">WORKSPACE</div>{nav()}</div>
      <div className="sidebar-bottom">
        <div className="sidebar-utility">
          <button type="button" onClick={() => setWorkspace(true)} title="Workspace data" aria-label="Workspace data"><CircleHelp size={17} /><span>Workspace data</span></button>
          <a href={github} target="_blank" rel="noreferrer" title="Source repository" aria-label="Source repository"><Github size={17} /><span>Source repository</span><ArrowUpRight className="external-icon" size={14} /></a>
        </div>
        <a className="developer-link" href={portfolio} target="_blank" rel="noreferrer" aria-label={collapsed ? "Parth Garg portfolio" : undefined}><img src="/pg.svg" width="34" height="34" alt="" /><span><strong>Parth Garg</strong><small>Project author</small></span><ArrowUpRight className="external-icon" size={14} /></a>
      </div>
    </aside>

    <div className="main-shell">
      <header className="topbar">
        <div className="breadcrumbs">
          <button type="button" className="icon-button desktop-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button type="button" className="icon-button mobile-toggle" aria-label="Open navigation" onClick={() => setMobile(true)}><Menu size={23} /></button>
          <span className="top-divider" /><span className="workspace-crumb">Workspace</span><ChevronRight size={14} className="breadcrumb-chevron" /><strong>{label}</strong>
        </div>
        <div className="topbar-actions">
          <Badge tone="blue" dot>Simulation mode</Badge>
          <label className="environment-select"><GitBranch size={15} /><span className="sr-only">Active environment</span>
            <select value={env} onChange={event => setEnv(event.target.value as Environment)}>{environments.map(environment => <option value={environment} key={environment}>{environmentLabel[environment]}</option>)}</select><ChevronDown size={14} /></label>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="main-content">
        <Suspense fallback={<p className="loading" role="status">Loading {label.toLowerCase()}…</p>}><Component key={page} /></Suspense>
        <footer className="footer"><span>Designed &amp; engineered by Parth Garg.</span><span>Browser simulation · Shipyard / 08</span></footer>
      </main>
    </div>

    {mobile && <Modal title="Workspace navigation" close={() => setMobile(false)} drawer>
      <div className="mobile-menu"><Brand />{nav(() => setMobile(false))}
        <button className="button" onClick={() => { setMobile(false); setWorkspace(true) }}><CircleHelp size={16} /> Workspace data</button>
        <External href={github}>Source repository</External></div>
    </Modal>}
    {workspace && <Modal title="Workspace data" subtitle="This tab stores non-sensitive release history and simulation state." close={() => { setWorkspace(false); setImportOpen(false); setConfirmReset(false); setImportText('') }}>
      <p className="dialog-copy">Shipyard / 08 is an independent platform engineering project exploring cloud-native software delivery, GitOps, secure deployments, and reliability engineering.</p>
      <div className="inline-actions workspace-actions">
        <button className="button" onClick={exportSession}><Download size={16} /> Export session</button>
        <button className="button" onClick={() => setImportOpen(!importOpen)} aria-expanded={importOpen}><Upload size={16} /> Import session</button>
        <button className="button" onClick={() => setConfirmReset(true)}><RotateCcw size={16} /> Reset demo</button>
      </div>
      {importOpen && <form className="release-form import-form" onSubmit={event => { event.preventDefault(); if (importSession(importText)) { setWorkspace(false); setImportOpen(false); setImportText('') } }}>
        <label>Session JSON<textarea value={importText} maxLength={MAX_BYTES} rows={4} onChange={event => setImportText(event.target.value)} required /></label>
        <label>Or select a session file<input type="file" accept=".json,application/json" onChange={async event => {
          const file = event.target.files?.[0]
          if (!file) return
          if (file.size > MAX_BYTES) { notify('Session file exceeds the 2 MB limit.', true); return }
          try { setImportText(await file.text()); clearNotice() } catch { notify('The selected file could not be read.', true) }
        }} /></label>
        <div className="dialog-actions"><button type="submit" className="button button-primary">Import and replace session</button></div>
      </form>}
      <div className="author-links"><External href="https://github.com/gargparth2003">Parth on GitHub</External><External href={portfolio}>Portfolio</External></div>
    </Modal>}
    {confirmReset && <Modal title="Reset the workspace?" close={() => setConfirmReset(false)}><p className="dialog-copy">This clears the current tab’s releases and restores the sample workspace. Export your session to keep the current history.</p>
      <div className="dialog-actions"><button type="button" className="button" onClick={() => setConfirmReset(false)}>Keep session</button><button type="button" className="button button-danger" onClick={() => { reset(); setConfirmReset(false); setWorkspace(false); setImportOpen(false); setImportText('') }}>Confirm reset</button></div>
    </Modal>}
    {active && <ReleaseDetail key={active.id} release={active} close={() => setSelected(null)} />}
    {form && <ReleaseForm initial={form} onClose={() => setForm(null)} />}
    {notice && <div className="toast"><Notice {...notice} close={clearNotice} /></div>}
  </div>
}
