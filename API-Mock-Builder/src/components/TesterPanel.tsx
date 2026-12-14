import { Send } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { requestEndpoint } from '../lib/swBridge'
import { useMockStore } from '../store/mockStore'

function formatBody(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

export function TesterPanel() {
  const endpoints = useMockStore((state) => state.endpoints)
  const activeId = useMockStore((state) => state.activeId)
  const addLog = useMockStore((state) => state.addLog)
  const [selectedId, setSelectedId] = useState(activeId ?? '')
  const [trackedActiveId, setTrackedActiveId] = useState(activeId)
  const [result, setResult] = useState('')
  const [status, setStatus] = useState('')
  const [duration, setDuration] = useState(0)
  const [headers, setHeaders] = useState('')

  // Follow the endpoint being edited, without an extra effect render pass.
  if (activeId !== trackedActiveId) {
    setTrackedActiveId(activeId)
    if (activeId) setSelectedId(activeId)
  }

  const selected = endpoints.some((endpoint) => endpoint.id === selectedId)
    ? selectedId
    : (endpoints[0]?.id ?? '')

  const send = useCallback(async () => {
    const endpoint = endpoints.find((item) => item.id === selected)
    if (!endpoint) return
    const started = performance.now()
    try {
      const response = await requestEndpoint(endpoint)
      const text = await response.text()
      const elapsed = Math.round(performance.now() - started)
      setStatus(`${response.status} ${response.statusText}`)
      setDuration(elapsed)
      setResult(formatBody(text))
      setHeaders([...response.headers.entries()].map(([key, value]) => `${key}: ${value}`).join('\n'))
      addLog({ id: crypto.randomUUID(), method: endpoint.method, path: endpoint.path, status: response.status, durationMs: elapsed, timestamp: new Date().toISOString() })
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'Request failed')
      setStatus('Request failed')
      setDuration(Math.round(performance.now() - started))
    }
  }, [addLog, endpoints, selected])

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key === 'Enter') {
        event.preventDefault()
        void send()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [send])

  return (
    <section className="panel tester">
      <div className="section-heading"><h2>Request tester</h2><span className="shortcut">Ctrl + Enter</span></div>
      <div className="tester-controls">
        <select aria-label="Endpoint to test" value={selected} onChange={(event) => setSelectedId(event.target.value)}>
          {endpoints.map((endpoint) => <option key={endpoint.id} value={endpoint.id}>{endpoint.method} {endpoint.path}</option>)}
        </select>
        <button type="button" className="primary" onClick={() => void send()}><Send size={15} /> Send</button>
      </div>
      <div className="response-meta"><span>{status || 'No request sent'}</span><span>{duration} ms</span></div>
      <pre className="tester-body headers">{headers || 'Response headers appear here.'}</pre>
      <pre className="tester-body">{result || 'Response body will appear here.'}</pre>
    </section>
  )
}
