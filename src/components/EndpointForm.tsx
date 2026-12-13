import { useMockStore } from '../store/mockStore'
import type { HttpMethod } from '../types'

export function EndpointForm() {
  const activeId = useMockStore((state) => state.activeId)
  const endpoint = useMockStore((state) => state.endpoints.find((item) => item.id === activeId))
  const updateEndpoint = useMockStore((state) => state.updateEndpoint)
  if (!endpoint) return null

  return (
    <section className="endpoint-form">
      <label>Name<input value={endpoint.name} onChange={(event) => updateEndpoint(endpoint.id, { name: event.target.value })} /></label>
      <label>Method<select value={endpoint.method} onChange={(event) => updateEndpoint(endpoint.id, { method: event.target.value as HttpMethod })}>
        <option>GET</option><option>POST</option><option>PUT</option><option>DELETE</option>
      </select></label>
      <label>Path<input value={endpoint.path} onChange={(event) => updateEndpoint(endpoint.id, { path: event.target.value })} /></label>
      <label>Status<input type="number" value={endpoint.statusCode} onChange={(event) => updateEndpoint(endpoint.id, { statusCode: Number(event.target.value) })} /></label>
      <label>Delay ms<input type="number" min="0" value={endpoint.delayMs} onChange={(event) => updateEndpoint(endpoint.id, { delayMs: Number(event.target.value) })} /></label>
      <label className="toggle">Enabled<input type="checkbox" checked={endpoint.enabled} onChange={(event) => updateEndpoint(endpoint.id, { enabled: event.target.checked })} /></label>
    </section>
  )
}
