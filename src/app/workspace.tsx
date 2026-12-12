import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { defaultInput, isActive } from '../engine/model'
import type { Environment, ReleaseInput, Session } from '../engine/model'
import { seedSession, Shipyard } from '../engine/runtime'
import { loadSession, parseSession, saveSession } from '../engine/storage'

export type Page = 'overview' | 'releases' | 'infrastructure' | 'operations' | 'pipelines'
export const routes: Record<Page, string> = { overview: '/', releases: '/releases', infrastructure: '/infrastructure', operations: '/operations', pipelines: '/pipelines' }
function currentPage(): Page {
  return (Object.keys(routes) as Page[]).find(key => routes[key] === location.pathname) ?? 'overview'
}

type Workspace = {
  session: Session
  page: Page
  tab: string
  env: Environment
  selected: string | null
  form: Partial<ReleaseInput> | null
  notice: { message: string; error: boolean } | null
  navigate: (page: Page, tab?: string) => void
  setEnv: (env: Environment) => void
  setSelected: (id: string | null) => void
  setForm: (input: Partial<ReleaseInput> | null) => void
  notify: (message: string, error?: boolean) => void
  clearNotice: () => void
  act: <T>(action: (engine: Shipyard) => T) => T | undefined
  run: (input: Partial<ReleaseInput>) => void
  reset: () => void
  importSession: (raw: string) => boolean
}
const Context = createContext<Workspace | null>(null)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [loaded] = useState(loadSession)
  const engine = useRef(new Shipyard(loaded.session))
  const [session, setSession] = useState(() => structuredClone(loaded.session))
  const [page, setPage] = useState(currentPage)
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('tab') ?? '')
  const [env, setEnv] = useState<Environment>('development')
  const [selected, setSelected] = useState<string | null>(null)
  const [form, setForm] = useState<Partial<ReleaseInput> | null>(null)
  const [notice, setNotice] = useState<Workspace['notice']>(loaded.warning ? { message: loaded.warning, error: true } : null)
  const storageWarned = useRef(false)

  const notify = (message: string, error = false) => setNotice({ message, error })
  const clearNotice = () => setNotice(null)
  const publish = () => {
    const snapshot = structuredClone(engine.current.session)
    setSession(snapshot)
    try {
      saveSession(snapshot)
    } catch {
      if (!storageWarned.current) {
        storageWarned.current = true
        notify('Browser storage is unavailable. Export your session to keep a copy.', true)
      }
    }
  }
  const publishRef = useRef(publish)
  publishRef.current = publish

  useEffect(() => {
    const pop = () => {
      setPage(currentPage())
      setTab(new URLSearchParams(location.search).get('tab') ?? '')
      setSelected(null)
    }
    window.addEventListener('popstate', pop)
    const timer = window.setInterval(() => {
      const active = engine.current.session.releases.filter(release => isActive(release) && release.state !== 'Awaiting approval')
      if (!active.length) return
      for (const release of active) engine.current.tick(release.id)
      publishRef.current()
    }, 150)
    publishRef.current()
    return () => {
      window.removeEventListener('popstate', pop)
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!notice || notice.error) return
    const timer = window.setTimeout(() => setNotice(null), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  function act<T>(action: (runtime: Shipyard) => T): T | undefined {
    try {
      const value = action(engine.current)
      publish()
      return value
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The action could not be completed.', true)
    }
  }

  function navigate(next: Page, nextTab = '') {
    const target = routes[next] + (nextTab ? `?tab=${encodeURIComponent(nextTab)}` : '')
    if (location.pathname + location.search !== target) window.history.pushState({}, '', target)
    if (page !== next) {
      window.scrollTo(0, 0)
      setSelected(null)
    }
    setPage(next)
    setTab(nextTab)
  }

  function run(input: Partial<ReleaseInput>) {
    const id = act(runtime => {
      const environment = input.environment ?? env
      if (runtime.session.releases.some(release => release.input.environment === environment && isActive(release))) throw new Error('Finish or cancel the active release in this environment first.')
      if (runtime.session.environments[environment].observed.status !== 'Healthy') throw new Error('Recover the environment before starting a scenario.')
      const release = runtime.create({ ...defaultInput, ...input, environment })
      runtime.start(release.id)
      return release.id
    })
    if (!id) return
    if (input.environment) setEnv(input.environment)
    navigate('releases')
    setSelected(id)
  }

  function replace(next: Session) {
    engine.current = new Shipyard(next)
    setSelected(null)
    setForm(null)
    publish()
  }

  return <Context.Provider value={{
    session, page, tab, env, selected, form, notice, navigate, setEnv, setSelected, setForm, notify, clearNotice, act, run,
    reset: () => { replace(seedSession()); notify('Sample workspace restored.') },
    importSession: raw => {
      try {
        replace(parseSession(raw))
        notify('Session imported.')
        return true
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Import failed.', true)
        return false
      }
    },
  }}>{children}</Context.Provider>
}

export function useWorkspace() {
  const state = useContext(Context)
  if (!state) throw new Error('Missing workspace provider.')
  return state
}
