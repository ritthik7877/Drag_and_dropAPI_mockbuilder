# Technical Architecture

## Stack

| Layer | Technology | Version (source of truth: `package.json`) |
| --- | --- | --- |
| UI runtime | React + React DOM | `^19.3.1` |
| Language | TypeScript | `~7.0.2` |
| Build | Vite + `@vitejs/plugin-react` | `^8.4.0` / `^6.3.0` |
| Styling | Hand-written CSS + Tailwind Vite plugin | `^4.3.5` |
| State | Zustand | `^5.1.0` |
| Drag and drop | dnd-kit core / sortable / utilities | `^6.3.1` / `^10.0.0` / `^3.2.2` |
| Fake data | Faker | `^10.6.0` |
| Icons | Lucide React | `^1.91.0` |
| Lint | oxlint | `^1.94.0` |
| Tests | Vitest, Testing Library, jsdom, fake-indexeddb | see lockfile |
| Screenshots | puppeteer-core with an installed Chrome/Edge | `^26.1.0` |

## Module responsibilities

### Entry and shell

| File | Responsibility |
| --- | --- |
| `index.html` | Document metadata, Open Graph tags, manifest, root element. |
| `src/main.tsx` | Creates the React root in `StrictMode`; imports global CSS. |
| `src/App.tsx` | Layout, theme persistence, templates, worker registration, endpoint sync, logs. |

`App` owns three effects that matter:

```ts
useEffect(() => { void hydrate() }, [hydrate])
useEffect(() => { /* register worker, await ready, set status */ }, [])
useEffect(() => { void syncEndpoints(endpoints) }, [endpoints])
```

The third effect re-posts the registry whenever any endpoint changes, including
the enabled flag. That is the only synchronisation path between page and worker.

### Components

| Component | Inputs (store) | Actions used | Notes |
| --- | --- | --- | --- |
| `EndpointForm` | active endpoint | `updateEndpoint` | Numeric constraints on status/delay. |
| `EndpointList` | endpoints, activeId | `setActive`, `addEndpoint`, `duplicateEndpoint`, `deleteEndpoint` | Row is a button plus sibling action buttons (valid HTML). |
| `Palette` | — | `addField` | `useDraggable` with `data.type`; double-click adds at root. |
| `Canvas` | active endpoint | `addField`, `moveField` | Hosts `DndContext`; canvas is a droppable with id `canvas-drop`. |
| `FieldNode` | single field | `updateField`, `deleteField`, `addField` | Recursive; each container owns a nested `SortableContext`. |
| `JsonPreview` | active endpoint | — | `generateJson` + token highlight; copy and re-roll. |
| `TesterPanel` | endpoints, activeId | `addLog` | `fetch` through the worker; keyboard shortcut. |
| `ExportMenu` | endpoints | `importEndpoints` | Blob downloads; validated import with inline error. |

### Library layer

| File | Exports | Pure? |
| --- | --- | --- |
| `src/lib/generateJson.ts` | `generateJson(fields)` | Yes (Faker is stochastic) |
| `src/lib/db.ts` | `loadEndpoints()`, `saveEndpoints()` | No (IndexedDB) |
| `src/lib/swBridge.ts` | `registerServiceWorker()`, `syncEndpoints()`, `requestEndpoint()` | No (browser APIs) |
| `src/lib/exporters.ts` | `downloadFile()`, `exportOpenApi()`, `exportExpressServer()`, `importMockFile()` | Mostly yes |

### Store

`src/store/mockStore.ts` exports:

- `createField(type, key?)` — factory shared by the palette, templates, and
  default workspace.
- `useMockStore` — the Zustand hook with state and actions.

See [State Management](./STATE_MANAGEMENT.md) for the full action table.

## Domain model

```ts
type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'
type FieldType =
  | 'string' | 'number' | 'boolean' | 'null' | 'date' | 'email'
  | 'name' | 'uuid' | 'image' | 'object' | 'array'
type FieldMode = 'fixed' | 'random'

interface MockField {
  id: string
  key: string
  type: FieldType
  mode: FieldMode
  fixedValue: string
  repeatCount: number
  children: MockField[]
}

interface MockEndpoint {
  id: string
  name: string
  method: HttpMethod
  path: string
  statusCode: number
  delayMs: number
  enabled: boolean
  fields: MockField[]
}

interface RequestLog {
  id: string
  method: HttpMethod
  path: string
  status: number
  durationMs: number
  timestamp: string
}
```

**Tree invariant:** `children` is always present (empty for primitives),
`repeatCount` is clamped when generating (1–50), and `id` is a UUID unique
within the workspace. The store treats the tree as immutable and rebuilds the
path to a changed node.

## Algorithms

### Field tree update

```mermaid
flowchart TD
  Start["updateField(id, patch)"] --> Map["updateFields(fields, id, patch)"]
  Map --> Match{"field.id === id?"}
  Match -- yes --> Merge["{ ...field, ...patch }"]
  Match -- no --> Recurse["{ ...field, children: updateFields(children) }"]
  Merge --> Done["new tree"]
  Recurse --> Done
```

### Field removal / detachment

`removeField` filters at every level and rebuilds ancestors. `detachField`
returns both the pruned tree and the removed node so `moveField` can reinsert it
at the target's parent instead of the root:

```ts
const { fields: withoutSource, detached } = detachField(active.fields, activeId)
const { fields: moved, inserted } = insertBefore(withoutSource, overId, detached)
```

### Drag resolution

```mermaid
flowchart TD
  End["onDragEnd(event)"] --> Type{"active.data.type set?"}
  Type -- "yes (palette item)" --> Over{"event.over?"}
  Over -- yes --> Parent["parentId = over.id === 'canvas-drop' ? undefined : over.id"]
  Parent --> Add["addField(type, parentId)"]
  Type -- "no (existing field)" --> Diff{"active.id !== over.id?"}
  Diff -- yes --> Move["moveField(active.id, over.id)"]
  Diff -- no --> Noop["no-op"]
  Over -- no --> Noop
```

### Route matching

`public/sw.js` matches segments, extracts `:params`, and scores static
specificity. See [API Mocking](./API_MOCKING.md).

## TypeScript configuration

```text
tsconfig.json        solution file, references app + node
tsconfig.app.json    DOM + ES2023, bundler resolution, react-jsx, noEmit
tsconfig.node.json   Node types for vite.config.ts
```

Notable compiler flags: `strict` defaults from the template (no explicit
`strict: false`), `noUnusedLocals`, `noUnusedParameters`,
`verbatimModuleSyntax`, `erasableSyntaxOnly`, `noFallthroughCasesInSwitch`.
`tsc -b` is part of `npm run build`, so type errors block production builds.

Tests are transpiled by Vitest and are not part of `tsc -b`; they still use the
same domain types imported from `src/types.ts`.

## Build pipeline

```mermaid
flowchart LR
  Src["src/**/*.ts(x)"] --> TS["tsc -b<br/>type check"]
  Src --> Vite["vite build"]
  Public["public/**"] --> Copy["copy to dist/"]
  TS --> Vite
  Vite --> Dist["dist/"]
  Copy --> Dist
  Dist --> Files["index.html<br/>assets/*.js · *.css<br/>sw.js · manifest.webmanifest<br/>favicon.svg · icons · images"]
```

Vite fingerprints JS/CSS assets. Files in `public/` keep their names, which is
required for `sw.js` and `manifest.webmanifest`. The app derives the worker URL
and scope from `import.meta.env.BASE_URL`, and HTML/manifest asset links are
relative, so the same build works at `/` or under a sub-path configured with
Vite's `base`.

## Browser APIs used

| API | Used by | Fallback |
| --- | --- | --- |
| `crypto.randomUUID()` | IDs | None; supported in secure contexts and modern browsers |
| `indexedDB` | persistence | Default endpoint if open fails |
| `navigator.serviceWorker` | interception | Status pill shows offline; exports still work |
| `navigator.clipboard` | JSON copy | Silent failure (icon does not flip to check) |
| `navigator.storage.persist()` | Save button / Ctrl+S | Optional chaining |
| `localStorage` | theme | `try/catch`, defaults to dark |
| `performance.now()` | tester timing | — |
| `URL.createObjectURL` | downloads | — |
| `Intl`/Date | faker dates | — |

## Dependency rationale

- **No router.** The app is a single workspace; view state is the active
  endpoint, not a URL.
- **No UI kit.** CSS custom properties keep the bundle small and the visual
  identity consistent.
- **No form library.** Endpoint configuration is six fields; controlled inputs
  are simpler.
- **No test runner beyond Vitest.** It shares Vite's transform pipeline and can
  run both DOM and Node tests.
- **No code generator for the worker.** `public/sw.js` is intentionally
  framework-free and readable.

## Extending the architecture

| Goal | Touch points |
| --- | --- |
| Add a field type | `types.ts`, `generateJson.ts`, `Palette.tsx`, tests, docs |
| Add `PATCH` | `HttpMethod`, `EndpointForm` method list, import validator, tests |
| Add response headers | `MockEndpoint`, `EndpointForm`, sync payload, `sw.js`, export docs |
| Add a new export | `exporters.ts`, `ExportMenu.tsx`, tests, docs |
| Add a database version | `db.ts` upgrade handler + migration test |

## Related documents

- [System architecture](./SYSTEM_ARCHITECTURE.md)
- [State management](./STATE_MANAGEMENT.md)
- [JSON generation](./JSON_GENERATION.md)
- [Service Worker](./SERVICE_WORKER.md)
- [Testing](./TESTING.md)
