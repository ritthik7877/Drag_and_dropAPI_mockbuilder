# API Mock Builder — Documentation

Welcome to the technical documentation for **API Mock Builder**, a frontend-only
visual API studio. These documents describe the implementation that actually
ships in `src/` and `public/`, not an aspirational design.

> **New here?** Start with the [project overview](./PROJECT_OVERVIEW.md), then
> read the [system architecture](./SYSTEM_ARCHITECTURE.md). If you only want to
> run the app, the [inner README](../README.md#installation) has the commands.

## Documentation map

| Document | What it answers |
| --- | --- |
| [PROJECT_OVERVIEW](./PROJECT_OVERVIEW.md) | Why the project exists, who it is for, and what is in scope. |
| [SYSTEM_ARCHITECTURE](./SYSTEM_ARCHITECTURE.md) | How the React app, store, IndexedDB, and Service Worker fit together. |
| [TECHNICAL_ARCHITECTURE](./TECHNICAL_ARCHITECTURE.md) | File-by-file responsibilities, data model, and build pipeline. |
| [DRAG_AND_DROP](./DRAG_AND_DROP.md) | dnd-kit sensors, droppables, sorting, nesting, and known limits. |
| [API_MOCKING](./API_MOCKING.md) | Endpoint model, route matching, status, delay, headers, and priority. |
| [JSON_GENERATION](./JSON_GENERATION.md) | Field types, fixed/random modes, Faker, nesting, arrays, interpolation. |
| [SERVICE_WORKER](./SERVICE_WORKER.md) | Registration, lifecycle, sync protocol, interception, and debugging. |
| [STATE_MANAGEMENT](./STATE_MANAGEMENT.md) | Zustand store shape, immutable tree helpers, selectors, and side effects. |
| [DATABASE_DESIGN](./DATABASE_DESIGN.md) | IndexedDB schema, ordering, versioning, and failure handling. |
| [API_DOCUMENTATION](./API_DOCUMENTATION.md) | Internal module APIs and the worker message contract. |
| [DATA_PERSISTENCE](./DATA_PERSISTENCE.md) | What survives a reload, what does not, and how to reset it. |
| [IMPORT_EXPORT](./IMPORT_EXPORT.md) | JSON workspace schema, validation, round-trips, and file formats. |
| [OPENAPI_INTEGRATION](./OPENAPI_INTEGRATION.md) | OpenAPI 3.0.3 generation, path merging, and limitations. |
| [EXPRESS_EXPORT](./EXPRESS_EXPORT.md) | The generated Express server and how to run or extend it. |
| [TESTING](./TESTING.md) | Vitest layout, the Service Worker harness, and CI commands. |
| [SECURITY](./SECURITY.md) | Threat model, hardening, CSP, and responsible disclosure. |
| [DEPLOYMENT](./DEPLOYMENT.md) | Static hosting, base paths, Service Worker constraints, and CI. |
| [TROUBLESHOOTING](./TROUBLESHOOTING.md) | Symptom → cause → fix for the issues people actually hit. |

## Architecture at a glance

```mermaid
flowchart LR
  subgraph Browser["Browser tab — same origin"]
    UI["React UI<br/>components/"] --> Store["Zustand store<br/>store/mockStore.ts"]
    Store --> DB[("IndexedDB<br/>api-mock-builder/endpoints")]
    Store --> Gen["JSON generator<br/>lib/generateJson.ts"]
    Gen --> Preview["Live JSON preview"]
    Gen --> Bridge["SW bridge<br/>lib/swBridge.ts"]
    Bridge -- "postMessage(SYNC_ENDPOINTS)" --> SW["Service Worker<br/>public/sw.js"]
    Tester["Request tester"] -- "fetch(path)" --> SW
    SW -- "matched response" --> Tester
  end
  SW -. "unmatched request" .-> Network[("Network")]
  Exports["Exports<br/>JSON · OpenAPI · Express"] --> Store
```

## Source map

```text
src/
├── App.tsx                  shell, templates, theme, interceptor status
├── main.tsx                 React root
├── types.ts                 domain types + FIELD_TYPES
├── components/
│   ├── EndpointForm.tsx     method, path, status, delay, enabled
│   ├── EndpointList.tsx     create, select, duplicate, delete
│   ├── Palette.tsx          draggable field types
│   ├── Canvas.tsx           DndContext + sortable response tree
│   ├── FieldNode.tsx        recursive sortable field row
│   ├── JsonPreview.tsx      syntax-highlighted, copy, re-roll
│   ├── TesterPanel.tsx      send request, status, headers, body
│   └── ExportMenu.tsx       JSON/OpenAPI/Express download + import
├── lib/
│   ├── generateJson.ts      field tree → JSON value
│   ├── db.ts                IndexedDB load/save + ordering
│   ├── swBridge.ts          register worker, sync endpoints, request
│   └── exporters.ts         download, OpenAPI, Express, import validation
└── store/
    └── mockStore.ts         endpoints, activeId, logs, actions
public/
├── sw.js                    runtime interception
├── manifest.webmanifest     installable app metadata
└── icons/, images/          brand assets served from the origin
```

## Conventions used in these docs

- **"Endpoint"** means a mock route definition (`MockEndpoint`).
- **"Field"** means a node in the response tree (`MockField`).
- **"Interception"** means the Service Worker answering a `fetch` instead of the
  network.
- Diagrams use [Mermaid](https://mermaid.js.org/), supported by GitHub.
- Screenshots are real captures of the production build from
  `assets/screenshots/`.

## Quick commands

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # Vitest: unit, components, worker, persistence
npm run lint         # oxlint
npm run build        # tsc -b && vite build
npm run preview      # serve dist/
npm run verify       # structure + docs link check
```

## License

MIT © 2026 [Ritthik R B](https://github.com/ritthik7877). See
[`../LICENSE`](../LICENSE).
