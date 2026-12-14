import { useMockStore } from '../store/mockStore'
import type { HttpMethod } from '../types'

const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'DELETE']

export function EndpointForm() {
  const activeId = useMockStore((state) => state.activeId)
  const endpoint = useMockStore((state) => state.endpoints.find((item) => item.id === activeId))
  const updateEndpoint = useMockStore((state) => state.updateEndpoint)
  if (!endpoint) return null

  return (
    <section className="endpoint-form" aria-label="Endpoint configuration">
      <label>Name<input value={endpoint.name} maxLength={80} onChange={(event) => updateEndpoint(endpoint.id, { name: event.target.value })} /></label>
      <label>Method<select value={endpoint.method} onChange={(event) => updateEndpoint(endpoint.id, { method: event.target.value as HttpMethod })}>
        {METHODS.map((method) => <option key={method}>{method}</option>)}
      </select></label>
      <label>Path<input value={endpoint.path} spellCheck={false} placeholder="/api/resource/:id" onChange={(event) => updateEndpoint(endpoint.id, { path: event.target.value })} /></label>
      <label>Status<input type="number" min="100" max="599" value={endpoint.statusCode} onChange={(event) => updateEndpoint(endpoint.id, { statusCode: Number(event.target.value) })} /></label>
      <label>Delay ms<input type="number" min="0" max="30000" step="50" value={endpoint.delayMs} onChange={(event) => updateEndpoint(endpoint.id, { delayMs: Number(event.target.value) })} /></label>
      <label className="toggle">Enabled<input type="checkbox" checked={endpoint.enabled} onChange={(event) => updateEndpoint(endpoint.id, { enabled: event.target.checked })} /></label>
    </section>
  )
}
