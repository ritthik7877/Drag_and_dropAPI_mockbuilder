import type { MockEndpoint } from '../types'
import { generateJson } from './generateJson'

/**
 * Registers the interception Service Worker served from the app root.
 * Returns `null` on browsers without Service Worker support (or insecure contexts).
 */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  try {
    // BASE_URL ends with a slash, so this works at both / and /repo/.
    const base = import.meta.env.BASE_URL || '/'
    const swUrl = import.meta.env.VITE_SW_URL || `${base}sw.js`
    return await navigator.serviceWorker.register(swUrl, { scope: base })
  } catch (error) {
    console.error('Service Worker registration failed', error)
    return null
  }
}

/**
 * Serialises every enabled endpoint with a freshly generated response body and
 * hands it to the active Service Worker. Disabled endpoints are removed from the
 * worker registry, which restores normal network behaviour for their paths.
 */
export async function syncEndpoints(endpoints: MockEndpoint[]): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  const enabled = endpoints
    .filter((endpoint) => endpoint.enabled)
    .map((endpoint) => ({
      ...endpoint,
      responseBody: generateJson(endpoint.fields),
    }))

  const registration = await navigator.serviceWorker.ready
  const worker = registration.active ?? registration.waiting ?? registration.installing
  worker?.postMessage({ type: 'SYNC_ENDPOINTS', endpoints: enabled })
}

export function requestEndpoint(endpoint: MockEndpoint): Promise<Response> {
  return fetch(endpoint.path, {
    method: endpoint.method,
    headers: { 'X-API-Mock-Builder': '1' },
  })
}
