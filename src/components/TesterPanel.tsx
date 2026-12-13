import { Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { requestEndpoint } from '../lib/swBridge'
import { useMockStore } from '../store/mockStore'

export function TesterPanel() {
  const endpoints = useMockStore((state) => state.endpoints)
  const activeId = useMockStore((state) => state.activeId)
  const addLog = useMockStore((state) => state.addLog)
  const [selectedId, setSelectedId] = useState(activeId ?? '')
  const [result, setResult] = useState('')
  const [status, setStatus] = useState('')
  const [duration, setDuration] = useState(0)
  const [headers, setHeaders] = useState('')

  const send = async () => {
    const endpoint = endpoints.find((item) => item.id === selectedId)
    if (!endpoint) return
    const started = performance.now()
    try {
      const response = await requestEndpoint(endpoint)
      const text = await response.text()
      const elapsed = Math.round(performance.now() - started)
      setStatus(`${response.status} ${response.statusText}`)
      setDuration(elapsed)
      setResult(text)
      setHeaders([...response.headers.entries()].map(([key, value]) => `${key}: ${value}`).join('\n'))
      addLog({ id: crypto.randomUUID(), method: endpoint.method, path: endpoint.path, status: response.status, durationMs: elapsed, timestamp: new Date().toISOString() })
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'Request failed')
    }
  }

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key === 'Enter') {
        event.preventDefault()
        void send()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })

  return (
    <section className="panel tester">
      <div className="section-heading"><h2>Request tester</h2><span className="shortcut">Ctrl + Enter</span></div>
      <div className="tester-controls">
        <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
          {endpoints.map((endpoint) => <option key={endpoint.id} value={endpoint.id}>{endpoint.method} {endpoint.path}</option>)}
        </select>
        <button type="button" className="primary" onClick={() => void send()}><Send size={15} /> Send</button>
      </div>
      <div className="response-meta"><span>{status}</span><span>{duration} ms</span></div>
      <pre className="tester-body headers">{headers || 'Response headers appear here.'}</pre>
      <pre className="tester-body">{result || 'Response body will appear here.'}</pre>
    </section>
  )
}
