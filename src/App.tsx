import { Moon, Save, Sun } from 'lucide-react'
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

function App() {
  const hydrate = useMockStore((state) => state.hydrate)
  const endpoints = useMockStore((state) => state.endpoints)
  const logs = useMockStore((state) => state.logs)
  const importEndpoints = useMockStore((state) => state.importEndpoints)
  const [theme, setTheme] = useState<'light' | 'dark'>('dark')

  useEffect(() => { void hydrate() }, [hydrate])
  useEffect(() => {
    void registerServiceWorker().then(() => syncEndpoints(endpoints))
  }, [endpoints])
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => {
    const save = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void navigator.storage.persist()
      }
    }
    window.addEventListener('keydown', save)
    return () => window.removeEventListener('keydown', save)
  }, [])

  const applyTemplate = (name: string) => {
    const factory = templates[name]
    if (factory) importEndpoints([...endpoints, factory()])
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div><span className="logo-mark">M</span><strong>API Mock Builder</strong></div>
        <div className="top-actions">
          <select aria-label="Template" defaultValue="" onChange={(event) => applyTemplate(event.target.value)}>
            <option value="" disabled>Templates</option>
            {Object.keys(templates).map((name) => <option key={name}>{name}</option>)}
          </select>
          <ExportMenu />
          <button type="button" className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button type="button" className="primary" onClick={() => void navigator.storage.persist()}><Save size={15} /> Save</button>
        </div>
      </header>
      <EndpointForm />
      <div className="workspace">
        <EndpointList /><Palette /><Canvas /><JsonPreview />
      </div>
      <div className="bottom-grid">
        <TesterPanel />
        <section className="panel log-panel">
          <h2>Request log</h2>
          <div className="log-list">
            {logs.map((log) => <div key={log.id}><span className={`method method-${log.method.toLowerCase()}`}>{log.method}</span><code>{log.path}</code><strong>{log.status}</strong><small>{log.durationMs} ms</small></div>)}
            {!logs.length && <p>Sent requests appear here.</p>}
          </div>
        </section>
      </div>
    </div>
  )
}

export default App
