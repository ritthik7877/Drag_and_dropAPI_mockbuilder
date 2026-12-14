import { Copy, Plus, Trash2 } from 'lucide-react'
import { useMockStore } from '../store/mockStore'

export function EndpointList() {
  const endpoints = useMockStore((state) => state.endpoints)
  const activeId = useMockStore((state) => state.activeId)
  const setActive = useMockStore((state) => state.setActive)
  const addEndpoint = useMockStore((state) => state.addEndpoint)
  const duplicateEndpoint = useMockStore((state) => state.duplicateEndpoint)
  const deleteEndpoint = useMockStore((state) => state.deleteEndpoint)

  return (
    <aside className="panel endpoint-list">
      <div className="section-heading">
        <h2>Endpoints</h2>
        <button type="button" className="icon-button" onClick={addEndpoint} aria-label="Add endpoint"><Plus size={18} /></button>
      </div>
      <div className="endpoint-items">
        {endpoints.map((endpoint) => (
          <div key={endpoint.id} className={`endpoint-item ${endpoint.id === activeId ? 'active' : ''}`}>
            <button type="button" className="endpoint-select" onClick={() => setActive(endpoint.id)}>
              <span className={`method method-${endpoint.method.toLowerCase()}`}>{endpoint.method}</span>
              <span className="endpoint-copy"><strong>{endpoint.name}</strong><small>{endpoint.path}</small></span>
            </button>
            <span className="endpoint-actions">
              <button type="button" aria-label={`Duplicate ${endpoint.name}`} onClick={() => duplicateEndpoint(endpoint.id)}><Copy size={14} /></button>
              <button type="button" aria-label={`Delete ${endpoint.name}`} onClick={() => deleteEndpoint(endpoint.id)}><Trash2 size={14} /></button>
            </span>
          </div>
        ))}
        {!endpoints.length && <p>No endpoints yet. Add one to start mocking.</p>}
      </div>
    </aside>
  )
}
