# System Architecture

## Overview

API Mock Builder is a static single-page application with four cooperating
runtimes inside one browser tab:

1. **React UI** — endpoint configuration, palette, response tree, preview,
   tester, export menu.
2. **Zustand store** — the single source of truth for endpoints, the active
   endpoint, and request logs.
3. **Browser storage** — IndexedDB for the workspace, `localStorage` for the
   theme.
4. **Service Worker** — a same-origin interceptor that answers matching
   requests with generated JSON.

There is no application server. The only backend in the repository is the
**exported** Express file, which is generated on demand and never runs as part
of the app.

## High-level architecture

```mermaid
flowchart TB
  subgraph Client["Browser tab"]
    subgraph React["React 19 UI"]
      Shell["App shell"]
      Form["EndpointForm"]
      List["EndpointList"]
      Palette["Palette"]
      Canvas["Canvas + FieldNode"]
      Preview["JsonPreview"]
      Tester["TesterPanel"]
      Export["ExportMenu"]
    end

    Store["Zustand store<br/>mockStore.ts"]
    Gen["generateJson.ts"]
    Bridge["swBridge.ts"]
    DB["db.ts"]
    IDB[("IndexedDB<br/>api-mock-builder")]
    LS[("localStorage<br/>amb-theme")]

    Shell --> Form & List & Palette & Canvas & Preview & Tester & Export
    Form & List & Canvas & Export --> Store
    Preview & Bridge --> Gen
    Store --> DB --> IDB
    Shell --> LS
    Store --> Bridge
  end

  subgraph Worker["Service Worker — public/sw.js"]
    Registry["Endpoint registry"]
    Match["matchPath + matchScore"]
    Respond["interpolate + Response"]
  end

  Bridge -- "SYNC_ENDPOINTS" --> Registry
  Tester -- "fetch(endpoint.path)" --> Match
  Match --> Respond --> Tester
  Match -. "no match" .-> Network[("Network")]
  Bridge -. "warm response body" .-> Registry
```

## Runtime boundaries

| Boundary | What crosses it | Mechanism |
| --- | --- | --- |
| React → store | Actions and selectors | Zustand hooks |
| Store → IndexedDB | Full endpoint snapshots | `saveEndpoints()` |
| Store → worker | Enabled endpoints + response bodies | `postMessage` |
| Page → worker | `fetch()` requests | Fetch interception |
| App → user | Downloads | Blob + anchor |
| App → user | Imported file | `<input type="file">` |

The worker never reads IndexedDB. It only knows the last snapshot posted by a
page. This keeps the worker stateless across restarts and avoids duplicating
serialisation logic.

## Component composition

```mermaid
flowchart TB
  App["App"]
  App --> Topbar["Topbar<br/>templates · export · theme · save"]
  App --> Form["EndpointForm"]
  App --> Workspace["Workspace grid"]
  Workspace --> List["EndpointList"]
  Workspace --> Palette["Palette"]
  Workspace --> Canvas["Canvas"]
  Workspace --> Preview["JsonPreview"]
  App --> Bottom["Bottom grid"]
  Bottom --> Tester["TesterPanel"]
  Bottom --> Log["Request log"]
  App --> Footer["Footer"]
  Canvas --> Dnd["DndContext"]
  Dnd --> Sortable["SortableContext"]
  Sortable --> Node["FieldNode (recursive)"]
  Node --> Sortable
```

`FieldNode` renders itself recursively. Every object/array container wraps its
children in its own `SortableContext`, which is what allows nested sorting to be
measured by dnd-kit.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant UI as React UI
  participant S as Zustand
  participant IDB as IndexedDB
  participant G as generateJson
  participant W as Service Worker
  participant N as Network

  U->>UI: drag / edit / toggle endpoint
  UI->>S: action (addField, updateEndpoint…)
  S->>IDB: saveEndpoints(endpoints)
  S-->>UI: new state
  UI->>G: generateJson(active.fields)
  G-->>UI: JSON preview
  S->>G: generateJson(enabled fields)
  S->>W: postMessage(SYNC_ENDPOINTS)
  U->>UI: Send in tester
  UI->>W: fetch(endpoint.path, method)
  alt method + path match
    W-->>UI: Response(status, JSON)
  else no match
    W->>N: passthrough
    N-->>UI: network response
  end
```

## Request lifecycle

```mermaid
stateDiagram-v2
  [*] --> Requested: fetch() from page
  Requested --> OriginCheck: worker fetch handler
  OriginCheck --> Network: cross-origin
  OriginCheck --> CandidateScan: same-origin
  CandidateScan --> Network: no endpoint matches
  CandidateScan --> Winner: best match by static specificity
  Winner --> Delay: await delayMs
  Delay --> Interpolate: {{param}} substitution
  Interpolate --> NoBody: status 204/205/304
  Interpolate --> JsonBody: other status
  NoBody --> [*]: Response(null)
  JsonBody --> [*]: Response(JSON)
  Network --> [*]: passthrough
```

## Deployment architecture

```mermaid
flowchart LR
  Repo["GitHub repository<br/>README.md + API-Mock-Builder/"] --> CI["CI: install · lint · test · build"]
  CI --> Artifact["dist/<br/>index.html · assets/ · sw.js · manifest"]
  Artifact --> Host["Static host<br/>GitHub Pages · Netlify · Vercel · Cloudflare Pages"]
  Host --> Browser["Browser"]
  Browser --> SW["Service Worker<br/>scope /"]
  SW --> Mock["Mock responses"]
  Browser --> IDB[("IndexedDB")]
```

Requirements for any host:

- Serve over HTTPS (or `localhost`).
- Serve `sw.js` from the deployment root with `application/javascript`.
- Do not rewrite unknown paths to `index.html` **before** serving `sw.js`; the
  worker must be reachable at its scope URL.
- Keep `base` and `VITE_SW_URL` aligned if the app is not at `/`.

## Key architectural decisions

### Why a Service Worker instead of a dev-server middleware?

A Vite plugin would only work during `npm run dev`, would not ship with the
static build, and would require a Node process. A Service Worker works in
`dev`, `preview`, and any static production host, and it exercises the same
`fetch` path application code uses.

### Why Zustand instead of React context?

The response tree is deeply nested and edited frequently. Zustand gives
fine-grained selectors, actions outside the React tree, and no provider nesting.
The store is intentionally small (one file) so transitions are easy to audit.

### Why IndexedDB instead of `localStorage`?

`localStorage` is synchronous, string-only, and limited to ~5 MB. IndexedDB
handles structured objects, larger snapshots, and asynchronous writes. Theme is
the only `localStorage` value because it must be applied before paint.

### Why dnd-kit?

dnd-kit provides accessible drag handles, sortable transforms, overlay support,
and nested contexts without HTML5 drag-and-drop's poor touch behaviour. The
palette uses `useDraggable`; the canvas uses `useDroppable` and
`useSortable`.

### Why is the response body generated in the page?

Faker and the field-tree logic already run in the page for the live preview.
Generating once per sync keeps the worker tiny and guarantees the preview, the
tester, the export, and the intercepted response agree.

## Failure modes

| Failure | Behaviour | Recovery |
| --- | --- | --- |
| IndexedDB unavailable | `hydrate` logs and uses a default endpoint | Private-mode or storage errors still let you work for the session |
| Worker unsupported | Top bar shows “Interceptor offline” | Use exports or a supported browser |
| Registration fails | Registration is caught; app continues | Check HTTPS, scope, and `sw.js` path |
| Worker asleep after update | New worker claims clients on activate | Reload once |
| Malformed import | Inline error, workspace unchanged | Fix the JSON or re-export |
| Quota exceeded | Save rejects; UI remains usable | Export and clear old workspaces |

## Related documents

- [Technical architecture](./TECHNICAL_ARCHITECTURE.md)
- [Service Worker](./SERVICE_WORKER.md)
- [State management](./STATE_MANAGEMENT.md)
- [Database design](./DATABASE_DESIGN.md)
