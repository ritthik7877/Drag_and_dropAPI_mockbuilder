import type { MockEndpoint } from '../types'

const DB_NAME = 'api-mock-builder'
const STORE_NAME = 'endpoints'
const DB_VERSION = 1

/**
 * Persisted records carry an insertion index so the endpoint sidebar keeps its
 * order after a reload (IndexedDB returns records sorted by primary key, which
 * would otherwise shuffle UUID-keyed endpoints).
 */
type PersistedEndpoint = MockEndpoint & { _order?: number }

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

export async function loadEndpoints(): Promise<MockEndpoint[]> {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll()
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const records = [...(request.result as PersistedEndpoint[])].sort((a, b) => (a._order ?? 0) - (b._order ?? 0))
        resolve(records.map((record) => {
          const endpoint = { ...record }
          delete endpoint._order
          return endpoint
        }))
      }
    })
  } finally {
    db.close()
  }
}

export async function saveEndpoints(endpoints: MockEndpoint[]): Promise<void> {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      store.clear()
      endpoints.forEach((endpoint, index) => store.put({ ...endpoint, _order: index } satisfies PersistedEndpoint))
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
