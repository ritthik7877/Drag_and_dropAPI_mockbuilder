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
          <button
            key={endpoint.id}
            type="button"
            className={`endpoint-item ${endpoint.id === activeId ? 'active' : ''}`}
            onClick={() => setActive(endpoint.id)}
          >
            <span className={`method method-${endpoint.method.toLowerCase()}`}>{endpoint.method}</span>
            <span className="endpoint-copy"><strong>{endpoint.name}</strong><small>{endpoint.path}</small></span>
            <span className="endpoint-actions" onClick={(event) => event.stopPropagation()}>
              <span role="button" tabIndex={0} aria-label="Duplicate endpoint" onClick={() => duplicateEndpoint(endpoint.id)}><Copy size={14} /></span>
              <span role="button" tabIndex={0} aria-label="Delete endpoint" onClick={() => deleteEndpoint(endpoint.id)}><Trash2 size={14} /></span>
            </span>
          </button>
        ))}
      </div>
    </aside>
  )
}
