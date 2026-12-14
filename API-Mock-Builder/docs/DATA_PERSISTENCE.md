# Data Persistence

This document answers one question precisely: **what survives what?**

API Mock Builder is local-first. Nothing is sent to a server. Persistence is
split across four places with different lifetimes.

## Persistence matrix

| Data | Where | Survives reload | Survives browser restart | Survives cache clear | Synced anywhere |
| --- | --- | --- | --- | --- | --- |
| Endpoints (configuration + field tree) | IndexedDB `api-mock-builder` | ✅ | ✅ | ❌ | ❌ |
| Active endpoint selection | Zustand memory | ❌ | ❌ | ❌ | ❌ |
| Request logs | Zustand memory | ❌ | ❌ | ❌ | ❌ |
| Theme | `localStorage` `amb-theme` | ✅ | ✅ | ❌ | ❌ |
| Worker endpoint registry | Worker memory | Re-synced | Re-synced | ❌ | ❌ |
| Generated response bodies | Worker memory | Regenerated on sync | ❌ | ❌ | ❌ |
| Exports | Filesystem | ✅ | ✅ | ✅ | Only if you share the file |

## Startup sequence

```mermaid
sequenceDiagram
  participant B as Browser
  participant App
  participant IDB as IndexedDB
  participant LS as localStorage
  participant SW as Service Worker

  B->>App: load index.html + JS
  App->>LS: getItem('amb-theme')
  LS-->>App: 'light' | 'dark' | null
  App->>App: set data-theme before paint
  App->>IDB: loadEndpoints()
  alt records found
    IDB-->>App: sorted endpoints
  else empty or failure
    App->>App: default Users endpoint
  end
  App->>SW: register('/sw.js')
  App->>SW: syncEndpoints(enabled)
  App->>App: render workspace
```

The theme is applied first to avoid a flash of the wrong palette. Endpoints and
the worker sync follow asynchronously; the UI renders an empty canvas for a
moment on a cold load.

## Endpoint persistence

Every store action that changes endpoint data calls `saveEndpoints()`. Saves are
fire-and-forget, so the UI does not wait:

```ts
function persist(endpoints: MockEndpoint[]): void {
  void saveEndpoints(endpoints)
}
```

Implications:

- A change is durable once the IndexedDB transaction commits (typically within
  milliseconds).
- Closing the tab immediately after a change can drop the last write if the
  transaction has not committed. IndexedDB commits are fast; this is rare.
- A failed write does not roll back the visible state. Export JSON if a write
  fails (for example, quota exceeded).

### What is stored

The complete workspace: every endpoint, every field, every child, plus the
`_order` index used to restore sidebar order. See
[Database design](./DATABASE_DESIGN.md).

### What is not stored

- The active endpoint — after reload the first endpoint is selected.
- Request logs.
- Generated Faker values — regenerated on every save/sync.
- Cursor position, scroll position, or panel state.

## Theme persistence

```ts
function initialTheme(): Theme {
  try {
    const stored = localStorage.getItem('amb-theme')
    return stored === 'light' || stored === 'dark' ? stored : 'dark'
  } catch {
    return 'dark'
  }
}
```

The theme is written in an effect whenever it changes. `try/catch` handles
private-mode storage errors. The attribute applied to `<html>` is
`data-theme="light" | "dark"`, and CSS variables switch the palette.

## Request logs

`addLog` keeps the newest 50 entries in memory:

```ts
addLog: (log) => set({ logs: [log, ...get().logs].slice(0, 50) })
```

They are intentionally ephemeral: logs are debugging output, not workspace
content, and persisting them would grow storage without bound. Reloading clears
them.

## Service Worker state

The worker holds only the last `SYNC_ENDPOINTS` payload. It does not read
IndexedDB. On a cold load:

1. The page hydrates endpoints.
2. The `syncEndpoints` effect posts the enabled snapshot.
3. The worker replaces its registry.

This means a worker restart (browser idle termination, update) loses the
registry until a controlled page posts it again. In practice the page is
reloaded or re-rendered and re-syncs. A second tab with the app open also syncs
its own snapshot — the last sync wins for the whole origin.

## Backup and restore

### Backup

Use **JSON** in the export menu, or `JSON.stringify(endpoints)` yourself. The
file contains everything needed to restore the workspace:

```bash
mock-api.json
```

Commit it to a fixtures folder if you want the mock contract versioned. Do not
commit generated `server.js` or `openapi.yaml` blindly; review them first.

### Restore

Use **Import** and select a `mock-api.json` file. Import replaces the workspace
atomically after validation. Invalid files are rejected with an inline error and
leave the current workspace untouched.

### Moving between browsers

Export JSON from the source browser and import it in the destination. There is
no account or sync. The Service Worker must be registered in the destination
origin separately (open the app there).

## Clearing data

| Goal | Action |
| --- | --- |
| Remove endpoints only | DevTools → Application → IndexedDB → delete `api-mock-builder`; reload. |
| Reset theme | `localStorage.removeItem('amb-theme')`; reload. |
| Stop interception | Disable every endpoint or unregister the worker. |
| Full reset | Clear site data for the origin. |

```js
// Full reset in DevTools console
indexedDB.deleteDatabase('api-mock-builder')
localStorage.removeItem('amb-theme')
const registrations = await navigator.serviceWorker.getRegistrations()
await Promise.all(registrations.map((registration) => registration.unregister()))
location.reload()
```

Clearing site data also unregisters the worker and removes the cache. The app
falls back to a default Users endpoint on the next load.

## Multi-tab behaviour

Each tab has its own Zustand state and writes the full workspace to the same
IndexedDB database. There is no cross-tab synchronisation:

- Tab A’s save overwrites Tab B’s data if both are edited.
- The worker registry is shared; the most recent `SYNC_ENDPOINTS` wins.
- Logs are per tab.

Use one tab per workspace. If you need to compare two workspaces, export one and
import it in a second browser profile.

## Persistence and the Service Worker

A request can only be intercepted while a page with the worker active has synced
the registry. Closing every app tab may leave the worker controlled but with a
stale registry (until the browser terminates it). To stop mocked responses,
disable the endpoints before closing or unregister the worker.

## Testing persistence

`tests/persistence/db.test.ts` runs in a Node environment with
`fake-indexeddb`:

```ts
beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
})
```

It covers:

- empty database → `[]`;
- round-trip equality;
- `_order` stripping;
- order preservation across saves;
- replacement rather than append;
- nested field survival.

Run it with `npx vitest run tests/persistence`.

## Related documents

- [Database design](./DATABASE_DESIGN.md)
- [Import/export](./IMPORT_EXPORT.md)
- [State management](./STATE_MANAGEMENT.md)
- [Troubleshooting](./TROUBLESHOOTING.md)
