import { Activity, BookOpen, Moon, Save, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Canvas } from './components/Canvas'
import { EndpointForm } from './components/EndpointForm'
import { EndpointList } from './components/EndpointList'
import { ExportMenu } from './components/ExportMenu'
import { JsonPreview } from './components/JsonPreview'
import { Palette } from './components/Palette'
import { TesterPanel } from './components/TesterPanel'
import { registerServiceWorker, syncEndpoints } from './lib/swBridge'
import { createField, useMockStore } from './store/mockStore'
import type { MockEndpoint } from './types'

const templates: Record<string, () => MockEndpoint> = {
  Users: () => ({ id: crypto.randomUUID(), name: 'Users', method: 'GET', path: '/api/users', statusCode: 200, delayMs: 250, enabled: true, fields: [createField('array', 'users')] }),
  Products: () => ({ id: crypto.randomUUID(), name: 'Products', method: 'GET', path: '/api/products', statusCode: 200, delayMs: 300, enabled: true, fields: [createField('array', 'products')] }),
  'Blog Posts': () => ({ id: crypto.randomUUID(), name: 'Blog Posts', method: 'GET', path: '/api/posts', statusCode: 200, delayMs: 200, enabled: true, fields: [createField('array', 'posts')] }),
  Todos: () => ({ id: crypto.randomUUID(), name: 'Todos', method: 'GET', path: '/api/todos', statusCode: 200, delayMs: 150, enabled: true, fields: [createField('array', 'todos')] }),
}

const DOCS_URL = 'https://github.com/ritthik7877/Drag_and_dropAPI_mockbuilder/blob/main/API-Mock-Builder/docs/README.md'
const REPO_URL = 'https://github.com/ritthik7877/Drag_and_dropAPI_mockbuilder'
const APP_NAME = import.meta.env.VITE_APP_NAME || 'API Mock Builder'

type Theme = 'light' | 'dark'
type InterceptorStatus = 'checking' | 'active' | 'offline'

function initialTheme(): Theme {
  try {
    const stored = localStorage.getItem('amb-theme')
    return stored === 'light' || stored === 'dark' ? stored : 'dark'
  } catch {
    return 'dark'
  }
}

function App() {
  const hydrate = useMockStore((state) => state.hydrate)
  const endpoints = useMockStore((state) => state.endpoints)
  const logs = useMockStore((state) => state.logs)
  const importEndpoints = useMockStore((state) => state.importEndpoints)
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const [template, setTemplate] = useState('')
  const [interceptor, setInterceptor] = useState<InterceptorStatus>('checking')

  useEffect(() => { void hydrate() }, [hydrate])

  useEffect(() => {
    let cancelled = false
    void registerServiceWorker().then(async (registration) => {
      if (!registration) {
        if (!cancelled) setInterceptor('offline')
        return
      }
      try {
        await navigator.serviceWorker.ready
        if (!cancelled) setInterceptor('active')
      } catch {
        if (!cancelled) setInterceptor('offline')
      }
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => { void syncEndpoints(endpoints) }, [endpoints])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('amb-theme', theme) } catch { /* storage can be unavailable in private mode */ }
  }, [theme])

  useEffect(() => {
    const save = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void navigator.storage?.persist?.()
      }
    }
    window.addEventListener('keydown', save)
    return () => window.removeEventListener('keydown', save)
  }, [])

  const applyTemplate = (name: string) => {
    const factory = templates[name]
    setTemplate('')
    if (factory) importEndpoints([...endpoints, factory()])
  }

  const persist = () => { void navigator.storage?.persist?.() }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <span className="logo-mark">M</span>
          <strong>{APP_NAME}</strong>
          <span className={`interceptor interceptor-${interceptor}`} title="Service Worker interception status">
            <Activity size={12} /> {interceptor === 'active' ? 'Interceptor live' : interceptor === 'offline' ? 'Interceptor offline' : 'Connecting…'}
          </span>
        </div>
        <div className="top-actions">
          <select aria-label="Template" value={template} onChange={(event) => applyTemplate(event.target.value)}>
            <option value="" disabled>Templates</option>
            {Object.keys(templates).map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <ExportMenu />
          <button type="button" className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button type="button" className="primary" onClick={persist}><Save size={15} /> Save</button>
        </div>
      </header>
      <EndpointForm />
      <div className="workspace">
        <EndpointList /><Palette /><Canvas /><JsonPreview />
      </div>
      <div className="bottom-grid">
        <TesterPanel />
        <section className="panel log-panel">
          <h2>Request log <span className="count-chip">{logs.length}</span></h2>
          <div className="log-list">
            {logs.map((log) => <div key={log.id}><span className={`method method-${log.method.toLowerCase()}`}>{log.method}</span><code>{log.path}</code><strong>{log.status}</strong><small>{log.durationMs} ms</small></div>)}
            {!logs.length && <p>Sent requests appear here.</p>}
          </div>
        </section>
      </div>
      <footer className="app-footer">
        <span>API Mock Builder v1.0 · Frontend-only API mocking</span>
        <span className="footer-links">
          <a href={DOCS_URL} target="_blank" rel="noreferrer"><BookOpen size={13} /> Documentation</a>
          <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer">MIT License</a>
          <a href="https://github.com/ritthik7877" target="_blank" rel="noreferrer">© 2026 Ritthik R B</a>
        </span>
      </footer>
    </div>
  )
}

export default App
