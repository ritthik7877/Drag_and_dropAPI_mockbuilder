# Express Export

The **Express** button downloads `server.js`, a standalone CommonJS server that
replays every endpoint in the workspace. It exists so a mock contract can leave
the browser: run it in CI, share it with a teammate, or host it on a small
server.

> This is an **exported artifact**, not part of the application runtime. API
> Mock Builder itself never starts a server.

## Generated file

```js
const express = require('express')

const app = express()
app.use(express.json())

// GET /api/users — Users
app.get("/api/users", (_req, res) => {
  setTimeout(() => res.status(200).json({"users":[{"id":"…","name":"…"}]}), 250)
})

// POST /api/users — Create user
app.post("/api/users", (_req, res) => {
  setTimeout(() => res.status(201).json({"message":"User created successfully"}), 320)
})

app.use((_req, res) => res.status(404).json({ error: "Mock endpoint not found" }))

const port = process.env.PORT || 3000
app.listen(port, () => console.log(`Mock server running on http://localhost:${port}`))
```

## Running it

```bash
mkdir mock-server && cd mock-server
npm init -y
npm install express
# copy server.js here
node server.js
```

Or with a one-liner after exporting:

```bash
npm install express
PORT=4000 node server.js
```

Windows PowerShell:

```powershell
$env:PORT=4000; node server.js
```

Test it:

```bash
curl http://localhost:3000/api/users
curl -X POST http://localhost:3000/api/users
curl -i http://localhost:3000/api/missing   # 404 JSON
```

## What the generator emits

```ts
export function exportExpressServer(endpoints: MockEndpoint[]): string {
  const routes = endpoints.map((endpoint) => {
    const body = JSON.stringify(generateJson(endpoint.fields))
    return [
      `// ${endpoint.method} ${endpoint.path} — ${endpoint.name}`,
      `app.${endpoint.method.toLowerCase()}(${JSON.stringify(endpoint.path)}, (_req, res) => {`,
      `  setTimeout(() => res.status(${endpoint.statusCode}).json(${body}), ${endpoint.delayMs})`,
      `})`,
    ].join('\n')
  })
  // header + routes + 404 + listen
}
```

Key properties:

- One `app.<method>(path, handler)` per endpoint.
- The response body is generated **once**, when you export. It is a literal JSON
  object in the file, not a Faker call at request time.
- The delay is a `setTimeout` wrapper around `res.status().json()`.
- A catch-all 404 returns `{ "error": "Mock endpoint not found" }`.
- Port comes from `process.env.PORT`, default `3000`.

## Behaviour comparison

| Behaviour | In-app worker | Exported Express |
| --- | --- | --- |
| Random fields vary per request | ❌ (per sync) | ❌ (frozen at export) |
| `{{param}}` interpolation | ✅ | ❌ (literal token) |
| Path parameters usable | ✅ | ✅ Express route params, but the handler ignores them |
| 204/304 without body | ✅ | ❌ `res.json()` still sends a body; Express may strip it |
| Delay | ✅ up to 30 s | ✅ `setTimeout` (no clamp) |
| Enabled flag | respected | **all** endpoints are exported, enabled or not |
| Request body | ignored | ignored (`express.json()` parses but does not use it) |
| CORS | same-origin only | none configured |
| Status validation | `Response` rejects invalid codes | Express warns or fails at send time |

Export is a snapshot, not a runtime mirror. Re-export after changing the
workspace.

## Extending the generated server

### CORS for local frontends

```js
const cors = require('cors')
app.use(cors())
```

or manually:

```js
app.use((_req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*')
  res.set('Access-Control-Allow-Headers', 'Content-Type')
  res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
  if (_req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})
```

### Request-aware responses

Because the handler receives `req`, you can turn a static mock into a small
dynamic one:

```js
app.get('/api/users/:id', (req, res) => {
  setTimeout(() => res.status(200).json({
    id: req.params.id,
    name: 'Ritthik R B',
    role: 'Developer',
  }), 180)
})
```

### Random values per request

Add Faker to the exported project:

```bash
npm install @faker-js/faker
```

```js
const { faker } = require('@faker-js/faker')

app.get('/api/users', (_req, res) => {
  res.json({
    users: Array.from({ length: 4 }, () => ({
      id: faker.string.uuid(),
      name: faker.person.fullName(),
      email: faker.internet.email(),
    })),
  })
})
```

### 204 responses

Generated code for a `204` endpoint still calls `.json(body)`. Express will
send no body for 204 but may warn. Replace it with:

```js
app.delete('/api/users/:id', (_req, res) => {
  setTimeout(() => res.status(204).end(), 0)
})
```

### No-delay endpoints

A delay of `0` still schedules a macrotask. For high-throughput tests, emit
`res.status(...).json(...)` directly when `delayMs === 0`.

## CORS, hosting, and production

- The generated server has no authentication. Do not expose it publicly.
- Bind to localhost by default (`app.listen(port)` binds all interfaces; pass
  `'127.0.0.1'` if needed).
- For a Docker image, copy `server.js` and run `node server.js` with
  `NODE_ENV=production`.
- For a team-shared mock, put it behind the same reverse proxy as staging and
  document that responses are static.

## Security review of exported code

The body is embedded with `JSON.stringify`, so quotes and newlines are escaped
and cannot break out of the file. Endpoint names appear only in comments; a name
containing a newline could inject a line into the generated source. Treat
downloaded artifacts as code: review them before running, and never run a
`server.js` from an untrusted workspace file.

## Tests

`tests/integration/exporters.test.ts` asserts that the generator:

- requires `express`;
- emits each method and path;
- includes the status code and generated body;
- uses a 204-safe status call for delete endpoints;
- includes a `404` catch-all;
- is deterministic for identical input.

## Related documents

- [OpenAPI integration](./OPENAPI_INTEGRATION.md)
- [Import/export](./IMPORT_EXPORT.md)
- [JSON generation](./JSON_GENERATION.md)
- [Deployment](./DEPLOYMENT.md)
