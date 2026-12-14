/**
 * API Mock Builder - interception Service Worker.
 *
 * The page owns endpoint state (Zustand + IndexedDB) and posts a serialised
 * snapshot to this worker with `SYNC_ENDPOINTS`. Only same-origin requests that
 * match an enabled endpoint's method and path are answered; everything else is
 * left untouched for the network.
 */
let endpoints = []

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== 'SYNC_ENDPOINTS' || !Array.isArray(data.endpoints)) return
  endpoints = data.endpoints
})

/**
 * Matches a pathname against an endpoint pattern such as `/api/users/:id`.
 * Returns the extracted parameters, or `null` when the path does not match.
 */
function matchPath(pattern, actual) {
  const patternParts = pattern.split('/').filter(Boolean)
  const actualParts = actual.split('/').filter(Boolean)
  if (patternParts.length !== actualParts.length) return null
  const params = {}
  for (let i = 0; i < patternParts.length; i += 1) {
    if (patternParts[i].startsWith(':')) params[patternParts[i].slice(1)] = decodeURIComponent(actualParts[i])
    else if (patternParts[i] !== actualParts[i]) return null
  }
  return params
}

/** Static segments win over parameterised ones when several routes match. */
function matchScore(pattern) {
  return pattern.split('/').filter(Boolean).filter((part) => !part.startsWith(':')).length
}

/** Replaces `{{param}}` tokens in strings anywhere inside the response body. */
function interpolate(value, params) {
  if (typeof value === 'string') {
    return value.replace(/\{\{(\w+)\}\}/g, (_, key) => (params[key] === undefined ? '' : params[key]))
  }
  if (Array.isArray(value)) return value.map((item) => interpolate(item, params))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, interpolate(item, params)]))
  }
  return value
}

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url)
  if (requestUrl.origin !== self.location.origin) return

  const candidates = []
  for (const endpoint of endpoints) {
    if (endpoint.method !== event.request.method) continue
    const params = matchPath(endpoint.path, requestUrl.pathname)
    if (params) candidates.push({ endpoint, params, score: matchScore(endpoint.path) })
  }
  if (!candidates.length) return

  candidates.sort((a, b) => b.score - a.score)
  const { endpoint, params } = candidates[0]
  const delay = Math.min(30000, Math.max(0, Number(endpoint.delayMs) || 0))

  event.respondWith((async () => {
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay))
    const body = interpolate(endpoint.responseBody, params)
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Mock-Endpoint': endpoint.name,
      'X-Mock-Delay': String(delay),
    }
    // 204/205/304 responses must not carry a body.
    if (endpoint.statusCode === 204 || endpoint.statusCode === 205 || endpoint.statusCode === 304) {
      return new Response(null, { status: endpoint.statusCode, headers })
    }
    return new Response(JSON.stringify(body), { status: endpoint.statusCode, headers })
  })())
})
