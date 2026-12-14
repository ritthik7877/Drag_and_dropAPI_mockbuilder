# Database Design

API Mock Builder has exactly one persistent data store: an IndexedDB database
named `api-mock-builder`. There are no server tables, migrations service, or
ORM. This document describes the schema, the write pattern, ordering, failure
handling, and how to inspect or reset the data.

## Why IndexedDB

| Requirement | IndexedDB | `localStorage` |
| --- | --- | --- |
| Structured object storage | ✅ native | ❌ strings only |
| Asynchronous access | ✅ | ❌ blocks the main thread |
| Capacity | Hundreds of MB (quota-based) | ~5 MB |
| Transactional writes | ✅ | ❌ |
| Works with `File`/`Blob` | ✅ | ❌ |

The workspace is an array of nested objects. Serialising it into a single
`localStorage` string on every keystroke would block the UI and risk quota
errors. IndexedDB stores each endpoint as a record and writes in a transaction.

`localStorage` is used only for the theme (`amb-theme`) because it must be read
synchronously before the first paint.

## Database schema

```text
database: api-mock-builder
└── object store: endpoints
    ├── keyPath: "id"           (string UUID, not auto-increment)
    ├── indexes: none
    └── records: PersistedEndpoint
```

```ts
const DB_NAME = 'api-mock-builder'
const STORE_NAME = 'endpoints'
const DB_VERSION = 1

type PersistedEndpoint = MockEndpoint & { _order?: number }
```

### Record shape

```json
{
  "id": "0f8fad5b-d9cb-469f-a165-70867728950e",
  "name": "Users",
  "method": "GET",
  "path": "/api/users",
  "statusCode": 200,
  "delayMs": 240,
  "enabled": true,
  "fields": [
    {
      "id": "6f1c…",
      "key": "users",
      "type": "array",
      "mode": "fixed",
      "fixedValue": "",
      "repeatCount": 4,
      "children": []
    }
  ],
  "_order": 0
}
```

`_order` is persistence metadata, not part of the domain model. It is stripped
by `loadEndpoints()` before the store sees the record.

## Ordering strategy

IndexedDB's `getAll()` returns records in ascending primary-key order. Because
primary keys are random UUIDs, that order is effectively arbitrary — the sidebar
would shuffle on every reload.

`saveEndpoints()` writes the array index into `_order`, and `loadEndpoints()`
sorts by `_order` after reading:

```ts
export async function loadEndpoints(): Promise<MockEndpoint[]> {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll()
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const records = [...(request.result as PersistedEndpoint[])]
          .sort((a, b) => (a._order ?? 0) - (b._order ?? 0))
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
```

Records written by an older build (without `_order`) sort as `0` and stay
stable relative to each other.

### Why not an array index or auto-increment?

- Auto-increment keys would require `keyPath` to change, invalidating existing
  UUID-keyed records.
- An index on a separate order column adds complexity without solving deletes
  or reorders.
- A single `_order` field is enough because the whole snapshot is rewritten on
  every change.

## Write pattern: snapshot replacement

There are no incremental updates. Every mutation results in a full workspace
write:

```ts
export async function saveEndpoints(endpoints: MockEndpoint[]): Promise<void> {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      store.clear()
      endpoints.forEach((endpoint, index) =>
        store.put({ ...endpoint, _order: index } satisfies PersistedEndpoint))
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
```

```mermaid
flowchart LR
  Action["store action"] --> Snapshot["endpoints array"]
  Snapshot --> Open["indexedDB.open('api-mock-builder', 1)"]
  Open --> Tx["transaction('endpoints', 'readwrite')"]
  Tx --> Clear["store.clear()"]
  Clear --> Put["put(each endpoint + _order)"]
  Put --> Commit["tx.oncomplete"]
  Commit --> Close["db.close()"]
```

Properties of this design:

- **Atomic.** `clear` and every `put` share one transaction; a failure aborts
  the whole write, leaving the previous snapshot intact.
- **Simple.** No diffing, no orphan cleanup, no deleted-record bookkeeping.
- **Ordered.** The array order is the sidebar order.
- **Idempotent.** Writing the same snapshot twice produces the same records.

The trade-off is O(n) writes per edit. A workspace with 20 endpoints and a few
hundred fields is a few hundred kilobytes — negligible for IndexedDB. If the
workspace grows into megabytes, debounce saves or split the store per endpoint.

## Read/write lifecycle

```mermaid
sequenceDiagram
  participant App
  participant Store
  participant DB as IndexedDB
  participant IDB as endpoints store

  App->>Store: hydrate()
  Store->>DB: loadEndpoints()
  DB->>IDB: open v1
  IDB-->>DB: getAll()
  DB-->>Store: sorted, cleaned endpoints
  Store-->>App: state + hydrated
  App->>Store: user edits
  Store->>DB: saveEndpoints(snapshot)
  DB->>IDB: clear + put(n)
  IDB-->>DB: complete
```

Connections are opened per operation and closed in `finally`. The database
handle is never cached, so an upgrade or a `deleteDatabase()` from DevTools is
not blocked by a lingering connection.

## Failure handling

| Failure | Origin | Result | Recovery |
| --- | --- | --- | --- |
| `indexedDB` undefined | Very old browser / hardened environment | `hydrate` catch → default endpoint; saves reject | Session-only usage; export JSON |
| Private mode storage disabled | Browser policy | Same as above | Export before closing |
| Quota exceeded | Large workspace | Write rejects; UI state still updates | Delete endpoints, export, clear site data |
| Transaction aborted | Tab closed mid-write | Previous snapshot remains | Reload |
| Blocked upgrade | Another tab holds an old connection | `open` waits | Close other tabs and reload |

The store's `persist()` uses `void saveEndpoints(...)`, so a rejected write is
not awaited by the UI. In development you may see an unhandled rejection in the
console; the workspace is still usable in memory.

## Inspecting the database

### Chrome / Edge

1. DevTools → **Application** → **Storage** → **IndexedDB**.
2. Expand `api-mock-builder` → `endpoints`.
3. Click a record to inspect its nested `fields`.
4. Use the refresh icon after a change.

### Console helpers

```js
// List endpoint names and order
await new Promise((resolve, reject) => {
  const request = indexedDB.open('api-mock-builder', 1)
  request.onerror = () => reject(request.error)
  request.onsuccess = () => {
    const db = request.result
    const all = db.transaction('endpoints').objectStore('endpoints').getAll()
    all.onsuccess = () => {
      console.table(all.result.map(({ _order, name, method, path }) => ({ _order, name, method, path })))
      db.close()
      resolve()
    }
  }
})
```

```js
// Delete the database (does not remove the Service Worker)
indexedDB.deleteDatabase('api-mock-builder')
```

```js
// Full reset: endpoints, theme, and worker
indexedDB.deleteDatabase('api-mock-builder')
localStorage.removeItem('amb-theme')
const registrations = await navigator.serviceWorker.getRegistrations()
await Promise.all(registrations.map((registration) => registration.unregister()))
location.reload()
```

## Versioning and migrations

`DB_VERSION` is `1`. The upgrade handler is defensive:

```ts
request.onupgradeneeded = () => {
  if (!request.result.objectStoreNames.contains(STORE_NAME)) {
    request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
  }
}
```

To add a schema change:

1. Increment `DB_VERSION`.
2. In `onupgradeneeded`, branch on `request.oldVersion` and migrate records with
   a cursor inside the version-change transaction.
3. Keep `loadEndpoints()` tolerant of missing optional fields so a partially
   migrated database still loads.
4. Add a `tests/persistence` case that seeds the old shape and asserts the new
   one.
5. Document the change in `CHANGELOG.md`.

Because persisted records are plain JSON structures, the most common migration
is filling a default:

```ts
request.onsuccess = () => {
  const db = request.result
  const tx = request.transaction!
  const store = tx.objectStore(STORE_NAME)
  const cursor = store.openCursor()
  cursor.onsuccess = () => {
    const entry = cursor.result
    if (!entry) return
    const record = entry.value
    if (record._order === undefined) {
      record._order = 0
      entry.update(record)
    }
    entry.continue()
  }
}
```

## What is *not* in IndexedDB

| Data | Storage | Reason |
| --- | --- | --- |
| Active endpoint | Zustand memory | A UI selection, not workspace content. |
| Request logs | Zustand memory | Ephemeral debugging data; capped at 50. |
| Theme | `localStorage` (`amb-theme`) | Must apply before paint. |
| Worker endpoint registry | Worker memory | Re-synced from the page on load. |
| Exports | User's filesystem | Never uploaded. |

## Capacity planning

| Workspace | Approximate size |
| --- | --- |
| Default endpoint | ~0.5 KB |
| 10 endpoints, 50 fields | ~50–150 KB |
| 50 endpoints, 20 fields with Faker values | ~1–3 MB |

Browser quotas are typically at least 10% of free disk per origin. Arrays are
not expanded in storage: a `repeatCount` of 50 is one integer, not 50 records.
Generated response bodies are not persisted either — they exist only in the
worker registry after a sync.

## Related documents

- [Data persistence](./DATA_PERSISTENCE.md)
- [State management](./STATE_MANAGEMENT.md)
- [Import/export](./IMPORT_EXPORT.md)
- [Troubleshooting](./TROUBLESHOOTING.md)
