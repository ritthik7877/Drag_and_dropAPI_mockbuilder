# API Mocking

API Mock Builder turns endpoint definitions into real same-origin HTTP
responses. This document explains exactly what the worker matches, what it
returns, and where the boundaries are.

## Endpoint model

```ts
interface MockEndpoint {
  id: string          // UUID, also the IndexedDB key
  name: string        // shown in the worker's X-Mock-Endpoint header
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: string        // '/api/users' or '/api/users/:id'
  statusCode: number  // default 200
  delayMs: number     // artificial latency, default 0
  enabled: boolean    // only enabled endpoints are synced
  fields: MockField[] // response tree
}
```

Templates create `GET` endpoints for `/api/users`, `/api/products`,
`/api/posts`, and `/api/todos`, with a single array field and a short delay.

## Endpoint creation workflow

```mermaid
flowchart TD
  Add["+ in EndpointList"] --> New["defaultEndpoint() with name 'New Endpoint', path '/api/new', no fields"]
  New --> Configure["EndpointForm: name, method, path, status, delay, enabled"]
  Configure --> Tree["Canvas: drag fields"]
  Tree --> Sync["App effect: syncEndpoints()"]
  Sync --> Worker["Worker registry updated"]
  Worker --> Call["fetch(path, { method })"]
```

A new endpoint is immediately active. It is enabled by default, so the next
sync makes it interceptable even before fields exist (an empty object `{}` is a
valid response).

## Method matching

The worker compares strings exactly:

```js
endpoint.method !== event.request.method  // skip candidate
```

Consequences:

- `GET /api/users` and `POST /api/users` can coexist; the first endpoint in the
  registry with the matching method wins unless path specificity differs.
- `HEAD` is **not** treated as `GET`. A `HEAD` request will pass through.
- `PATCH` and `OPTIONS` are not supported by the UI; imported endpoints with
  those methods are rejected by the import validator.

### Method matching flow

```mermaid
flowchart LR
  Req["event.request.method"] --> Loop["for each enabled endpoint"]
  Loop --> Match{"method === request.method?"}
  Match -- no --> Loop
  Match -- yes --> Path["matchPath(endpoint.path, url.pathname)"]
  Path -->|null| Loop
  Path -->|params| Candidate["push { endpoint, params, score }"]
  Candidate --> Loop
  Loop --> Done["sort by score desc, pick first"]
```

## Dynamic path parameters

A path segment that starts with `:` is a parameter. Every other segment must
match literally, and the segment count must be equal.

```text
Pattern:  /api/users/:id/posts/:postId
Request:  /api/users/42/posts/hello%20world
Params:   { id: '42', postId: 'hello world' }
```

Parameters are decoded with `decodeURIComponent`. Invalid encodings will throw
inside the worker's match loop; keep URLs well-formed.

### Parameter matching flow

```mermaid
flowchart TD
  Split["split pattern and pathname on '/'"] --> Count{"same segment count?"}
  Count -- no --> Null["return null"]
  Count -- yes --> Each["for each segment"]
  Each --> Param{"starts with ':'?"}
  Param -- yes --> Store["params[name] = decodeURIComponent(actual)"]
  Param -- no --> Equal{"pattern === actual?"}
  Equal -- no --> Null
  Equal -- yes --> Next["next segment"]
  Store --> Next
  Next --> Result["return params object"]
```

## Route priority

When multiple endpoints match, the worker scores each path by the number of
**static** segments and picks the highest score:

```text
GET /api/users/me       → score 3  (static: api, users, me)
GET /api/users/:id      → score 2  (static: api, users)
GET /api/:resource/:id  → score 1  (static: api)
```

A request to `/api/users/me` therefore returns the static route, independent of
creation order. Ties keep the first endpoint in the registry (creation order),
which is the order shown in the sidebar.

## Response status and delay

```mermaid
flowchart TD
  Match["Matched endpoint"] --> Delay["delay = clamp(Number(delayMs) || 0, 0, 30000)"]
  Delay --> Wait{"delay > 0?"}
  Wait -- yes --> Timer["await setTimeout(delay)"]
  Wait -- no --> Body["interpolate(responseBody, params)"]
  Timer --> Body
  Body --> NoBody{"status 204 / 205 / 304?"}
  NoBody -- yes --> Empty["new Response(null, { status, headers })"]
  NoBody -- no --> Json["new Response(JSON.stringify(body), { status, headers })"]
```

- Status codes are passed through unchanged. The UI allows 100–599.
- Delays are capped at 30 seconds inside the worker.
- `204`, `205`, and `304` must not include a body; the worker returns `null`.
- The delay applies before the body is generated, so `performance.now()` in the
  tester includes waiting time.

## Response headers

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json; charset=utf-8` |
| `Cache-Control` | `no-store` |
| `X-Mock-Endpoint` | Endpoint name |
| `X-Mock-Delay` | Applied delay in milliseconds |

These headers make it obvious in DevTools that a response came from the mock
worker rather than the network.

## Response interpolation

Any string in the response body (at any depth, including array items) can
reference a path parameter:

```json
{
  "id": "{{id}}",
  "profile": { "owner": "{{id}}" },
  "links": ["/api/users/{{id}}/posts"]
}
```

Rules:

- The token syntax is `{{name}}` where `name` is `\w+`.
- Unknown parameters become an empty string.
- Numbers and booleans are generated as JSON numbers/booleans and are not
  interpolated.
- Interpolation happens in the worker, so the same field tree can serve
  `/api/users/1` and `/api/users/2` with different IDs.
- `{{id}}` is **not** URL-encoded when inserted; encode it yourself if the value
  is used inside a URL segment.

## Request interception lifecycle

```mermaid
sequenceDiagram
  participant App as Application code
  participant SW as Service Worker
  participant Reg as Endpoint registry
  participant Net as Network

  App->>SW: fetch('/api/users/42')
  SW->>SW: new URL(request.url)
  SW->>SW: origin === self.location.origin?
  SW->>Reg: scan enabled endpoints
  Reg-->>SW: candidates with params + score
  alt best candidate found
    SW->>SW: await delay
    SW->>SW: interpolate(responseBody, params)
    SW-->>App: 200 application/json
  else no match
    SW->>Net: original request
    Net-->>App: network response
  end
```

Important: **the worker only sees requests that it controls.** A page loaded
before the worker activates may issue requests that bypass it until the worker
calls `clients.claim()` or the page reloads. The app's status pill waits for
`navigator.serviceWorker.ready`, but a very early request can still escape.

## Examples

### Users list

```text
GET /api/users
```

```json
{
  "users": [
    {
      "id": "7b1d…",
      "name": "Aarav Sharma",
      "email": "aarav@example.com",
      "role": "Developer",
      "active": true,
      "joined": "2024-09-12T08:21:00.000Z"
    }
  ]
}
```

### User detail with interpolation

Endpoint: `GET /api/users/:id`, field `id` fixed to `{{id}}`.

```text
GET /api/users/42
```

```json
{
  "id": "42",
  "name": "Ritthik R B",
  "role": "Developer",
  "status": "online"
}
```

### Created resource

```text
POST /api/users → 201
```

```json
{
  "message": "User created successfully",
  "id": "f0c2…"
}
```

## Disabling an endpoint

Toggling `Enabled` removes the endpoint from the next snapshot. Until the next
sync completes, the worker may still answer with the previous registry. The
sync runs in an effect immediately after the store update, so the window is a
few milliseconds.

## Clearing the registry

Deleting every endpoint or disabling them all posts an empty array. Requests
then pass through to the network. There is no explicit “stop interception”
button; disabling all endpoints is the equivalent.

## Testing the mock from outside the UI

With the app open in a tab:

```js
// DevTools console (same origin)
await fetch('/api/users').then((r) => r.json())
await fetch('/api/users/42').then((r) => r.json())
await fetch('/api/users', { method: 'POST' }).then((r) => r.json())
```

Because the worker is scoped to `/`, any same-origin page in the same browser
profile can call these routes while the worker is active.

## Common pitfalls

| Symptom | Cause | Fix |
| --- | --- | --- |
| 404 from the Vite preview server | Worker not controlling the page | Reload once; check the status pill. |
| 200 but stale body | Registry not re-synced | Edit and re-sync; disable/enable the endpoint. |
| `HEAD` returns network response | Only exact methods match | Use `GET` in tests. |
| `POST` intercepted but body ignored | Mock has no request-body logic | Use fixed/random response fields or `{{param}}` path values. |
| Two similar routes return the unexpected one | Specificity score | Make static segments explicit or disable one endpoint. |

## Related documents

- [Service Worker](./SERVICE_WORKER.md)
- [JSON generation](./JSON_GENERATION.md)
- [Import/export](./IMPORT_EXPORT.md)
- [Troubleshooting](./TROUBLESHOOTING.md)
