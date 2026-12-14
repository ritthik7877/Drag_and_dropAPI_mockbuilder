# Service Worker Architecture

The interceptor lives in `public/sw.js` and is served unchanged by Vite at the
app base (the origin root by default). It is intentionally framework-free: plain
JavaScript, no imports, no build step.

## Registration and scope

```ts
// src/lib/swBridge.ts
export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null
  try {
    const base = import.meta.env.BASE_URL || '/'
    const swUrl = import.meta.env.VITE_SW_URL || `${base}sw.js`
    return await navigator.serviceWorker.register(swUrl, { scope: base })
  } catch (error) {
    console.error('Service Worker registration failed', error)
    return null
  }
}
```

- The registration follows Vite's `base`, so `/` and `/my-app/` deployments both
  work without code changes.
- A worker at the app base controls that subtree. Registering at `/sw.js` with
  `scope: '/'` controls the whole origin.
- Service Workers require a secure context. `http://localhost` is treated as
  secure; a plain-HTTP remote host is not.
- `VITE_SW_URL` overrides the derived URL when the worker must live elsewhere.
  Scope and URL must stay compatible, or registration throws.

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Parsed: register('/sw.js')
  Parsed --> Installing: install event
  Installing --> Installed: skipWaiting()
  Installed --> Activating: activate event
  Activating --> Activated: clients.claim()
  Activated --> Running: controls pages
  Running --> Redundant: new version installed
  Redundant --> [*]
```

`self.skipWaiting()` in `install` and `self.clients.claim()` in `activate`
make the worker available without requiring the user to close every tab. The
trade-off is that an updated worker can take control mid-session; since this
worker holds only an in-memory registry that is re-synced by the page, the app
recovers on the next store change.

## Message protocol

The page owns state. The worker owns interception. They communicate with one
message:

```ts
// page → worker
registration.active?.postMessage({
  type: 'SYNC_ENDPOINTS',
  endpoints: [
    {
      id, name, method, path, statusCode, delayMs, enabled,
      responseBody: { /* generated JSON */ }
    }
  ]
})
```

```js
// public/sw.js
self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== 'SYNC_ENDPOINTS' || !Array.isArray(data.endpoints)) return
  endpoints = data.endpoints
})
```

Notes:

- The payload replaces the entire registry, it does not merge.
- Only enabled endpoints are sent. Disabling removes a route.
- `responseBody` is generated **once per sync**, not per request. Random fields
  therefore stay stable between syncs; use the preview's re-roll button or edit
  a field to generate new values.
- Malformed messages are ignored, leaving the previous registry intact.
- There is no acknowledgement. If a sync fails, the next store change retries.

### Sync flow

```mermaid
sequenceDiagram
  participant S as Store
  participant B as swBridge
  participant G as generateJson
  participant R as Registration
  participant W as Worker

  S->>B: syncEndpoints(endpoints)
  B->>B: filter(enabled)
  loop each enabled endpoint
    B->>G: generateJson(fields)
    G-->>B: responseBody
  end
  B->>R: await navigator.serviceWorker.ready
  R-->>B: registration
  B->>W: postMessage({ type, endpoints })
  W->>W: endpoints = payload
```

`syncEndpoints` awaits `navigator.serviceWorker.ready`, so it is safe to call
before activation; the message is sent once an active worker exists. If the
worker never activates, the promise remains pending — the app treats syncing as
fire-and-forget and does not block the UI.
## Fetch interception

```mermaid
flowchart TD
  Fetch["fetch event"] --> URL["new URL(request.url)"]
  URL --> Origin{"same origin?"}
  Origin -- no --> Pass["return (no respondWith)"]
  Origin -- yes --> Scan["scan endpoints"]
  Scan --> Method{"method matches?"}
  Method -- no --> Scan
  Method -- yes --> Path["matchPath(pattern, pathname)"]
  Path -->|null| Scan
  Path -->|params| Add["candidates.push({ endpoint, params, score })"]
  Add --> Scan
  Scan --> Any{"candidates.length"}
  Any -- no --> Pass
  Any -- yes --> Sort["sort by static score desc"]
  Sort --> Respond["respondWith(async () => …)"]
  Respond --> Delay["await delayMs"]
  Delay --> Body["interpolate(responseBody, params)"]
  Body --> Empty{"204/205/304?"}
  Empty -- yes --> Null["Response(null)"]
  Empty -- no --> JSON["Response(JSON.stringify(body))"]
```

Key implementation details:

```js
if (event.request.method !== endpoint.method) continue
const params = matchPath(endpoint.path, requestUrl.pathname)
if (params) candidates.push({ endpoint, params, score: matchScore(endpoint.path) })
```

`matchPath` returns `null` for a mismatch or a params object for a match. An
empty object is truthy, so `/api/health` (no params) still matches.

### Path matching

```js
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
```

Trailing slashes are ignored because empty segments are filtered. Query strings
are not part of `pathname` and never affect matching. A request to
`/api/users?page=2` still matches `/api/users`.

### Static route priority

`matchScore` counts non-parameter segments. Candidate lists are sorted
descending, so `/api/users/me` beats `/api/users/:id` regardless of insertion
order. Equal scores preserve registry order.

### Interpolation

```js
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
```

It recurses through arrays and objects. Unknown params become `''`. Values are
not HTML-escaped because they are JSON, not HTML.

### Response headers

| Header | Purpose |
| --- | --- |
| `Content-Type: application/json; charset=utf-8` | Parse as JSON without guessing. |
| `Cache-Control: no-store` | Prevent stale mock responses in the HTTP cache. |
| `X-Mock-Endpoint` | Identify the endpoint in DevTools. |
| `X-Mock-Delay` | Show the applied artificial delay. |

`204`, `205`, and `304` are constructed with `new Response(null, …)` because the
Fetch spec forbids a body for those statuses.

## Passthrough behaviour

If no endpoint matches, the worker does **not** call `respondWith`. The request
continues to the network exactly as if no worker existed. This is essential: the
worker must not break the app's own assets, HMR, or third-party requests.

Cross-origin URLs are ignored before scanning. The app never proxies or modifies
requests to other origins.

## Debugging

### Chrome / Edge DevTools

1. **Application → Service Workers** — confirm `sw.js` is activated and running.
2. Check **Update on reload** while developing the worker itself.
3. **Network** — mocked requests show `(ServiceWorker)` in the Size column and
   carry `X-Mock-Endpoint`.
4. **Application → Storage** — inspect `api-mock-builder` IndexedDB.
5. `chrome://serviceworker-internals` shows registrations across profiles.

### Console checks

```js
navigator.serviceWorker.controller            // null ⇒ page not controlled yet
await navigator.serviceWorker.ready           // resolves when active
(await navigator.serviceWorker.getRegistrations()).map(r => r.scope)
```

### Force an update

```js
const registrations = await navigator.serviceWorker.getRegistrations()
await Promise.all(registrations.map((registration) => registration.update()))
```

If a new worker is waiting, closing all controlled tabs (or using DevTools →
Update on reload) completes the switch.

### Common issues

| Symptom | Cause | Fix |
| --- | --- | --- |
| Requests return the host's 404 | Worker not controlling the page | Reload; check `controller`; ensure HTTPS/localhost. |
| Old response after editing | Registry not re-synced | Make another edit; disable/enable the endpoint. |
| `sw.js` 404 in production | SPA rewrite catches `/sw.js` | Exclude `sw.js` from rewrites or host it at the root. |
| Random values never change | Body generated per sync | Re-roll in preview or edit a field. |
| Interception works in dev, not prod | App deployed under a sub-path | Align `base`, `VITE_SW_URL`, and the file location. |
| `Response` constructor error | Body supplied for 204/304 | The worker already handles this; check custom edits. |

## Security notes

- The worker can only intercept same-origin requests.
- It does not read IndexedDB, cookies, or credentials.
- It does not forward request bodies or headers anywhere.
- The endpoint snapshot lives in worker memory and disappears when the worker is
  terminated.
- A malicious same-origin script could post a different registry; treat the
  origin as the trust boundary.

See [Security](./SECURITY.md) for the full threat model.

## Related documents

- [API mocking](./API_MOCKING.md)
- [State management](./STATE_MANAGEMENT.md)
- [Deployment](./DEPLOYMENT.md)
- [Troubleshooting](./TROUBLESHOOTING.md)
