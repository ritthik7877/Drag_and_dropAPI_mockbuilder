let endpoints = []

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SYNC_ENDPOINTS') endpoints = event.data.endpoints
})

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

function interpolate(value, params) {
  if (typeof value === 'string') return value.replace(/\{\{(\w+)\}\}/g, (_, key) => params[key] ?? '')
  if (Array.isArray(value)) return value.map((item) => interpolate(item, params))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, interpolate(item, params)]))
  }
  return value
}

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url)
  if (requestUrl.origin !== self.location.origin) return
  const endpoint = endpoints.find((item) => item.method === event.request.method
    && matchPath(item.path, requestUrl.pathname) !== null)
  if (!endpoint) return
  const params = matchPath(endpoint.path, requestUrl.pathname) ?? {}
  event.respondWith((async () => {
    await new Promise((resolve) => setTimeout(resolve, endpoint.delayMs))
    const body = interpolate(endpoint.responseBody, params)
    return new Response(JSON.stringify(body), {
      status: endpoint.statusCode,
      headers: { 'Content-Type': 'application/json', 'X-Mock-Endpoint': endpoint.name },
    })
  })())
})
