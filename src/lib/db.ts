import type { MockEndpoint } from '../types'

const DB_NAME = 'api-mock-builder'
const STORE_NAME = 'endpoints'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

export async function loadEndpoints(): Promise<MockEndpoint[]> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME).objectStore(STORE_NAME).getAll()
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result as MockEndpoint[])
  })
}

export async function saveEndpoints(endpoints: MockEndpoint[]): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    const store = tx.objectStore(STORE_NAME)
    store.clear()
    endpoints.forEach((endpoint) => store.put(endpoint))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}
