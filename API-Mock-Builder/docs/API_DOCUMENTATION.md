# Module & Worker API Reference

This is the reference for the internal TypeScript modules and the page ↔ worker
message contract. It documents the signatures that exist in `src/`, not a
public HTTP API (mock routes are defined by you at runtime).

## Domain types (`src/types.ts`)

```ts
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'
export type FieldMode = 'fixed' | 'random'
export type FieldType =
  | 'string' | 'number' | 'boolean' | 'null' | 'date' | 'email'
  | 'name' | 'uuid' | 'image' | 'object' | 'array'

export interface MockField {
  id: string
  key: string
  type: FieldType
  mode: FieldMode
  fixedValue: string
  repeatCount: number
  children: MockField[]
}

export interface MockEndpoint {
  id: string
  name: string
  method: HttpMethod
  path: string
  statusCode: number
  delayMs: number
  enabled: boolean
  fields: MockField[]
}

export interface RequestLog {
  id: string
  method: HttpMethod
  path: string
  status: number
  durationMs: number
  timestamp: string
}

export const FIELD_TYPES: FieldType[]
```

`FIELD_TYPES` is the runtime list used by the palette and by the import
validator. A type added to the union but not to the array is rejected on import
and cannot be dragged from the palette.

## `src/lib/generateJson.ts`

### `generateJson(fields)`

```ts
function generateJson(fields: MockField[]): Record<string, unknown>
```

Converts a field tree into a JSON-serialisable object.

| Parameter | Type | Description |
| --- | --- | --- |
| `fields` | `MockField[]` | Root fields of the endpoint. |

Returns `{}` for an empty array. Object and array fields recurse. Fixed values
are parsed by type; random values come from Faker. `{{param}}` tokens are left
untouched for the Service Worker.

```ts
generateJson([{ id: '1', key: 'message', type: 'string', mode: 'fixed', fixedValue: 'Hello', repeatCount: 3, children: [] }])
// → { message: 'Hello' }
```

This function is imported by `JsonPreview`, `swBridge`, `exporters`, and the
tests. It is the single source of response bodies.

## `src/store/mockStore.ts`

### `createField(type, key?)`

```ts
function createField(type: FieldType, key = 'field'): MockField
```

Creates a field with a fresh UUID, `mode: 'fixed'`, a type-appropriate default
fixed value (`'true'` for boolean, `'0'` for number, `''` otherwise), and
`repeatCount: 3`.

### `useMockStore`

A Zustand hook and store instance. Read with a selector, mutate through
actions:

```ts
const endpoints = useMockStore((state) => state.endpoints)
const addField = useMockStore((state) => state.addField)
```

#### State

| Key | Type | Initial | Description |
| --- | --- | --- | --- |
| `endpoints` | `MockEndpoint[]` | `[]` | Workspace; hydrated from IndexedDB. |
| `activeId` | `string \| null` | `null` | Endpoint being edited. |
| `logs` | `RequestLog[]` | `[]` | Newest-first, max 50. |
| `hydrated` | `boolean` | `false` | True after the first load attempt. |

#### Actions

| Signature | Returns | Persists | Description |
| --- | --- | --- | --- |
| `hydrate()` | `Promise<void>` | ✅ | Loads endpoints; uses a default Users endpoint when empty or on error. |
| `addEndpoint()` | `void` | ✅ | Appends `GET /api/new` named “New Endpoint” and activates it. |
| `duplicateEndpoint(id)` | `void` | ✅ | Deep clone with a new id and “ Copy” suffix. |
| `deleteEndpoint(id)` | `void` | ✅ | Removes the endpoint and activates the first remaining one. |
| `updateEndpoint(id, patch)` | `void` | ✅ | Shallow merge. Used for fields and configuration. |
| `setActive(id)` | `void` | ❌ | Changes the edited endpoint. |
| `addField(type, parentId?)` | `void` | ✅ | Appends at root or to a container’s `children`. |
| `updateField(id, patch)` | `void` | ✅ | Rebuilds the path to the field. |
| `deleteField(id)` | `void` | ✅ | Removes at any depth. |
| `moveField(activeId, overId)` | `void` | ✅ | Detach + insert-before, preserving the target’s parent. |
| `addLog(log)` | `void` | ❌ | Prepends and slices to 50. |
| `importEndpoints(endpoints)` | `void` | ✅ | Replaces the workspace and activates the first endpoint. |

`updateField`, `deleteField`, `moveField`, and `addField(type, parentId)` apply
to the **active** endpoint. Calling them with no active endpoint is a no-op.

## `src/lib/db.ts`

### `loadEndpoints()`

```ts
function loadEndpoints(): Promise<MockEndpoint[]>
```

Opens `api-mock-builder` v1, reads every record from `endpoints`, sorts by
`_order` (missing values treated as `0`), deletes `_order`, and closes the
database. Rejects if IndexedDB is unavailable or the read fails.

### `saveEndpoints(endpoints)`

```ts
function saveEndpoints(endpoints: MockEndpoint[]): Promise<void>
```

Atomically replaces the store contents with `endpoints`, writing `_order` from
the array index. Resolves on transaction completion; rejects on error or abort.

## `src/lib/swBridge.ts`

### `registerServiceWorker()`

```ts
function registerServiceWorker(): Promise<ServiceWorkerRegistration | null>
```

Returns `null` when the browser lacks `navigator.serviceWorker` or registration
throws. The URL is `VITE_SW_URL` when set, otherwise `${BASE_URL}sw.js`, with
the app base as the scope, so root and sub-path deployments both work.

### `syncEndpoints(endpoints)`

```ts
function syncEndpoints(endpoints: MockEndpoint[]): Promise<void>
```

Filters `enabled` endpoints, attaches `responseBody: generateJson(fields)` to
each, waits for `navigator.serviceWorker.ready`, and posts `SYNC_ENDPOINTS` to
`registration.active ?? waiting ?? installing`. Resolves after posting, not
after the worker acknowledges (there is no acknowledgement). Never rejects on a
missing worker because it is only called from an effect; if `ready` never
resolves, the promise stays pending.

### `requestEndpoint(endpoint)`

```ts
function requestEndpoint(endpoint: MockEndpoint): Promise<Response>
```

Calls `fetch(endpoint.path, { method: endpoint.method, headers: { 'X-API-Mock-Builder': '1' } })`.
The header is informational; the worker does not require it. Used by
`TesterPanel`.

## `src/lib/exporters.ts`

### `downloadFile(name, content, type)`

```ts
function downloadFile(name: string, content: string, type: string): void
```

Creates a Blob, a temporary anchor with `download`, clicks it, removes it, and
revokes the object URL after one second.

### `exportOpenApi(endpoints)`

```ts
function exportOpenApi(endpoints: MockEndpoint[]): string
```

Returns an OpenAPI 3.0.3 YAML document. Endpoints sharing a path are merged into
one path item. Response examples are generated with `generateJson` at export
time. See [OpenAPI integration](./OPENAPI_INTEGRATION.md).

### `exportExpressServer(endpoints)`

```ts
function exportExpressServer(endpoints: MockEndpoint[]): string
```

Returns a CommonJS Express server that replays each endpoint with its status
and delay. See [Express export](./EXPRESS_EXPORT.md).

### `importMockFile(file)`

```ts
function importMockFile(file: File): Promise<MockEndpoint[]>
```

Reads the file, parses JSON, validates the endpoint array, and resolves with it.
Rejections:

| Condition | Message |
| --- | --- |
| Invalid JSON | `That file is not valid JSON` |
| Not an array / bad endpoint or field | `Invalid mock file: expected an array of endpoint definitions` |

Validation requires: `id`, `name`, `path` strings; `method` in
`GET|POST|PUT|DELETE`; numeric `statusCode` and `delayMs`; boolean `enabled`;
`fields` array where every field has `id`, `key`, `type` in `FIELD_TYPES`, and a
`children` array. Nested fields are **not** recursively validated beyond the
top-level check of each field.

## Service Worker contract (`public/sw.js`)

The worker has no exports. It exposes two event handlers and accepts one
message type.

### `message` — `SYNC_ENDPOINTS`

Page → worker:

```ts
{
  type: 'SYNC_ENDPOINTS'
  endpoints: Array<{
    id: string
    name: string
    method: 'GET' | 'POST' | 'PUT' | 'DELETE'
    path: string
    statusCode: number
    delayMs: number
    enabled: boolean
    responseBody: unknown   // generated JSON, already interpolatable
  }>
}
```

Behaviour:

- If `data.type !== 'SYNC_ENDPOINTS'` or `endpoints` is not an array, the
  message is ignored and the previous registry stays.
- The payload replaces the registry; it is not merged.
- No response message is sent.

### `fetch`

- Ignores cross-origin requests (no `respondWith`).
- Matches `method` exactly.
- Matches `path` with `matchPath` (equal segment count, `:param` wildcards,
  `decodeURIComponent`).
- Scores candidates by static segment count and picks the highest.
- Applies `delayMs` clamped to `0..30000`.
- Resolves `{{param}}` recursively in `responseBody`.
- Returns `Response(null)` for `204`, `205`, `304`; JSON otherwise.
- Passes unmatched requests to the network.

Response headers:

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json; charset=utf-8` |
| `Cache-Control` | `no-store` |
| `X-Mock-Endpoint` | Endpoint `name` |
| `X-Mock-Delay` | Applied delay in ms |

## URL scheme summary

| Route | Handler | Purpose |
| --- | --- | --- |
| `/` | Vite/static host | React app. |
| `/assets/*` | Static host | Fingerprinted JS/CSS. |
| `/sw.js` | Static host | Service Worker script (must not be rewritten). |
| `/manifest.webmanifest` | Static host | PWA metadata. |
| `/icons/*`, `/images/*` | Static host | Brand assets. |
| `<your endpoint.path>` | Service Worker | Mock response when enabled and matched. |

## Error message catalogue

| Message | Source | Meaning |
| --- | --- | --- |
| `That file is not valid JSON` | `importMockFile` | `JSON.parse` threw. |
| `Invalid mock file: expected an array of endpoint definitions` | `importMockFile` | Shape validation failed. |
| `Failed to load endpoints from IndexedDB` | `hydrate` (console) | Load threw; default workspace used. |
| `Service Worker registration failed` | `registerServiceWorker` (console) | Registration rejected. |
| `Request failed` | `TesterPanel` | Fetch threw or returned a network error. |

## Related documents

- [Technical architecture](./TECHNICAL_ARCHITECTURE.md)
- [State management](./STATE_MANAGEMENT.md)
- [Service Worker](./SERVICE_WORKER.md)
- [JSON generation](./JSON_GENERATION.md)
