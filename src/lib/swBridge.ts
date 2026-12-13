import type { MockEndpoint } from '../types'
import { generateJson } from './generateJson'

export async function registerServiceWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  await navigator.serviceWorker.register('/sw.js')
}

export async function syncEndpoints(endpoints: MockEndpoint[]): Promise<void> {
  const enabled = endpoints.filter((endpoint) => endpoint.enabled).map((endpoint) => ({
    ...endpoint,
    responseBody: generateJson(endpoint.fields),
  }))
  const registration = await navigator.serviceWorker.ready
  registration.active?.postMessage({ type: 'SYNC_ENDPOINTS', endpoints: enabled })
}

export function requestEndpoint(endpoint: MockEndpoint): Promise<Response> {
  return fetch(endpoint.path, {
    method: endpoint.method,
    headers: { 'X-API-Mock-Builder': '1' },
  })
}
