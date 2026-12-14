# State Management

## Why Zustand

The workspace is a deeply nested tree edited from many components. Zustand was
chosen because it:

- avoids provider nesting and context re-render cascades;
- allows actions to be called outside React (tests, effects);
- exposes a plain `getState()` for debugging and synchronous reads;
- keeps the entire domain store in one auditable file (`src/store/mockStore.ts`).

## Store shape

```ts
interface MockStore {
  endpoints: MockEndpoint[]
  activeId: string | null
  logs: RequestLog[]
  hydrated: boolean

  hydrate: () => Promise<void>
  addEndpoint: () => void
  duplicateEndpoint: (id: string) => void
  deleteEndpoint: (id: string) => void
  updateEndpoint: (id: string, patch: Partial<MockEndpoint>) => void
  setActive: (id: string) => void
  addField: (type: FieldType, parentId?: string) => void
  updateField: (id: string, patch: Partial<MockField>) => void
  deleteField: (id: string) => void
  moveField: (activeId: string, overId: string) => void
  addLog: (log: RequestLog) => void
  importEndpoints: (endpoints: MockEndpoint[]) => void
}
```

| Slice | Persisted? | Notes |
| --- | --- | --- |
| `endpoints` | ✅ IndexedDB | Full tree + configuration. |
| `activeId` | ❌ | First endpoint is selected after hydration. |
| `logs` | ❌ | In-memory, newest first, capped at 50. |
| `hydrated` | ❌ | Set after the IndexedDB load resolves. |

## Action reference

| Action | Effect | Persists | Selects |
| --- | --- | --- | --- |
| `hydrate()` | Loads the workspace; falls back to a default Users endpoint. | ✅ | first endpoint |
| `addEndpoint()` | Appends “New Endpoint” (`/api/new`, no fields). | ✅ | new endpoint |
| `duplicateEndpoint(id)` | Deep clone (`structuredClone`), new id, name + “ Copy”. | ✅ | copy |
| `deleteEndpoint(id)` | Removes; selects the first remaining endpoint. | ✅ | first remaining |
| `updateEndpoint(id, patch)` | Shallow merge of endpoint fields. | ✅ | — |
| `setActive(id)` | Switches the edited endpoint. | ❌ | — |
| `addField(type, parentId?)` | Adds at root or inside a container. | ✅ | — |
| `updateField(id, patch)` | Rebuilds the path to the field. | ✅ | — |
| `deleteField(id)` | Removes at any depth. | ✅ | — |
| `moveField(activeId, overId)` | Detaches and reinserts before target. | ✅ | — |
| `addLog(log)` | Prepends, slices to 50. | ❌ | — |
| `importEndpoints(list)` | Replaces the workspace. | ✅ | first item |

## State update workflow

```mermaid
flowchart TD
  Event["User event"] --> Action["store action"]
  Action --> Read["get() current state"]
  Read --> Transform["immutable transform<br/>map / filter / recurse"]
  Transform --> Set["set({ endpoints })"]
  Set --> Persist["void saveEndpoints(endpoints)"]
  Set --> Render["subscribed components re-render"]
  Render --> Sync["App effect re-syncs worker"]
```

Persistence is fire-and-forget (`void saveEndpoints`). A failed write is logged
by the browser as an unhandled rejection but does not roll back UI state. This
keeps editing responsive; export JSON for durability.

## Immutable tree helpers

All field operations are pure functions at module scope:

```ts
function updateFields(fields, id, patch): MockField[]
function removeField(fields, id): MockField[]
function findField(fields, id): MockField | undefined
function insertField(fields, parentId, field): MockField[]
function detachField(fields, id): { fields, detached? }
function insertBefore(fields, targetId, field): { fields, inserted }
```

`updateFields`, `removeField`, and `insertField` rebuild every ancestor object
with spread syntax. Untouched subtrees keep their identity, which lets React
skip unnecessary work.

### Reordering algebra

```ts
// moveField(activeId, overId)
const { fields: withoutSource, detached } = detachField(active.fields, activeId)
const { fields: moved, inserted } = insertBefore(withoutSource, overId, detached)
updateEndpoint(active.id, { fields: inserted ? moved : [...withoutSource, detached] })
```

- The source is removed first so indexes are correct.
- The target is searched **after** removal, preventing a no-op splice.
- `insertBefore` recurses into children, so the target's parent is preserved.
- If the target disappeared (for example, it was a descendant of the source),
  the field is appended at the root rather than lost.

## Selector strategy

Components subscribe to the smallest slice they need:

```ts
const activeId = useMockStore((state) => state.activeId)
const endpoint = useMockStore((state) =>
  state.endpoints.find((item) => item.id === activeId))
const addField = useMockStore((state) => state.addField)
```

Notes:

- `find` returns a new reference only when the endpoint object changes; Zustand
  uses `Object.is` by default.
- Actions are stable references and never cause re-renders.
- Avoid selecting the whole store (`useMockStore((s) => s)`) in frequently
  updated components like `Canvas`.

## Hydration sequence

```mermaid
sequenceDiagram
  participant App
  participant Store
  participant DB as IndexedDB
  participant Worker

  App->>Store: hydrate()
  Store->>DB: loadEndpoints()
  alt records found
    DB-->>Store: endpoints (ordered)
  else empty or error
    Store->>Store: [defaultEndpoint()]
  end
  Store-->>App: endpoints + activeId + hydrated
  App->>Worker: syncEndpoints(endpoints)
```

Until hydration completes, `endpoints` is `[]`; the canvas shows its empty
state for a moment. The default endpoint is `GET /api/users` with a
`message` field.

## Logs

```ts
addLog: (log) => set({ logs: [log, ...get().logs].slice(0, 50) })
```

Logs are intentionally ephemeral. They are written by `TesterPanel` after a
successful fetch and never persisted, so a reload starts clean. The worker does
not report requests; only the in-app tester adds entries.

## Import behaviour

`importEndpoints` replaces the workspace wholesale and selects the first
endpoint. It does **not** merge. This makes import a restore operation and keeps
IDs and ordering predictable. The import validator runs before the action.

## Testing the store

`tests/integration/mockStore.test.ts` seeds state with `useMockStore.setState`
and calls actions directly:

```ts
useMockStore.setState({ endpoints: [endpoint], activeId: 'endpoint-1' })
useMockStore.getState().moveField('id-child', 'id-sibling')
expect(useMockStore.getState().endpoints[0].fields[0].children)
  .toHaveLength(2)
```

Because tests run with `fake-indexeddb/auto`, the persistence side effects work
without a browser.

## Resetting state during development

```js
// DevTools console
indexedDB.deleteDatabase('api-mock-builder')
localStorage.removeItem('amb-theme')
location.reload()
```

Or use the app: delete endpoints individually, or import an empty array
(`[]`) via the Export menu. Importing `[]` results in an empty workspace with no
active endpoint; the canvas shows its empty state.

## Extending the store

1. Add the action signature to `MockStore`.
2. Implement it using the existing tree helpers.
3. Persist only when endpoint data changes.
4. Add a test in `tests/integration/mockStore.test.ts`.
5. Document the action in this file and in `API_DOCUMENTATION.md`.

## Related documents

- [Technical architecture](./TECHNICAL_ARCHITECTURE.md)
- [Database design](./DATABASE_DESIGN.md)
- [API documentation](./API_DOCUMENTATION.md)
- [Drag and drop](./DRAG_AND_DROP.md)
