# Project Overview

## What API Mock Builder is

API Mock Builder is a **frontend-only visual API studio** that runs entirely in
the browser. You describe a mock endpoint, drag JSON fields into a response
tree, and immediately get a working URL on your own origin:

```text
GET /api/users  →  200 OK · application/json · 240 ms
```

No server process, no database, no account. A Service Worker installed by the
app answers matching `fetch` calls while you develop. When you are done, export
the workspace as JSON, as an OpenAPI 3 document, or as a standalone Express
server.

The project is a single-page React + TypeScript application built with Vite. It
is not a hosted mock API service and it does not proxy traffic to a backend.

## The problem

Frontend work is frequently blocked by APIs that do not exist yet:

- The contract is still being negotiated, so real responses are unstable.
- A staging API needs credentials, a VPN, or seeded data.
- Reproducing an empty state, a slow response, or a 500 requires changing server
  code.
- Simple tools such as a static JSON file cannot express nested arrays, random
  values, path parameters, or status codes.
- Hosted mock services add accounts, network latency, quotas, and a dependency
  on someone else's uptime.

Developers end up hand-editing fixture files, adding ad-hoc dev servers, or
hard-coding `setTimeout` in components. That is slow and the fixtures drift.

## The vision

Make a mock API a **visual, disposable object** that a developer can create in
under a minute and delete without ceremony:

1. Describe the route.
2. Drag the shape of the response.
3. Call it from the app you are building.
4. Export the contract when the mock is no longer needed.

The tool should feel like an API workbench, not a form: a palette, a sortable
response tree, a live JSON pane, a request console, and a workspace that
survives a reload.

## Objectives

| Objective | How the implementation meets it |
| --- | --- |
| Zero configuration | Static SPA; `npm run dev` is enough. |
| Local-first | Endpoints live in IndexedDB; nothing is uploaded. |
| Same-origin realism | Service Worker answers real `fetch` calls, so app code uses normal URLs. |
| Visual data modelling | dnd-kit palette and recursive sortable tree with nested objects/arrays. |
| Realistic data | Faker-backed random fields (names, emails, UUIDs, dates, images). |
| Contract awareness | Path parameters (`/api/users/:id`), status codes, delays, `{{param}}` interpolation. |
| Debuggability | Built-in tester with status, headers, body, duration, and a 50-entry log. |
| Portability | JSON workspace export/import, OpenAPI 3.0.3, and Express server export. |
| Premium presentation | Documentation, diagrams, screenshots, brand assets, and tests. |

## Who it is for

- **Frontend engineers** building against an API that is late or incomplete.
- **Full-stack developers** who want to freeze a contract before implementation.
- **Designers and QA** who need deterministic states (empty, slow, error).
- **Educators and students** demonstrating request/response cycles without a
  backend.
- **Technical writers** producing realistic payload examples for docs.

## Product principles

1. **The browser is the server.** Every feature must work with static hosting.
2. **Immediate feedback.** Editing a field updates the JSON preview instantly.
3. **Visible state.** The tree, the JSON, and the route definition are always on
   screen together.
4. **Reversible actions.** Duplicate before experimenting; export before a
   destructive change.
5. **No silent magic.** Generated code and intercepted behaviour are documented
   and inspectable.

## Core capabilities

### Visual endpoint design

Each endpoint has a name, an HTTP method (`GET`, `POST`, `PUT`, `DELETE`), a path,
a status code, a delay in milliseconds, and an enabled flag. Endpoints can be
created from scratch, duplicated, deleted, or seeded from templates (Users,
Products, Blog Posts, Todos).

### Drag-and-drop response tree

`@dnd-kit/core` drives the palette and the canvas. Fields can be dragged from
the palette, reordered, nested inside objects, collected into arrays, and edited
inline. Arrays expose a repeat count (1–50).

### JSON generation

`generateJson()` walks the tree and returns a `Record<string, unknown>`:

- Fixed values parse into numbers, booleans, `null`, or strings.
- Random values come from Faker.
- Objects recurse into children.
- Arrays repeat either a single child (array of primitives/objects) or multiple
  children (array of objects).
- Literal `{{param}}` tokens survive generation and are resolved by the worker.

### Interception

`registerServiceWorker()` installs `public/sw.js` with the app base as its scope
(`/` at the origin root, `/my-app/` for a sub-path deployment). Every enabled
endpoint is serialised with a generated response body and posted to the worker.
The worker matches method + path, prefers static routes over parameterised ones,
applies the delay and status, interpolates parameters, and returns JSON. All
other requests are untouched.

### Testing and logging

The tester panel sends a real `fetch` to the selected endpoint and displays the
status, elapsed time, headers, and pretty-printed body. Successful calls are
appended to the request log (newest first, capped at 50, memory only).

### Export

| Format | Purpose |
| --- | --- |
| `mock-api.json` | Full workspace backup and re-import. |
| `openapi.yaml` | Contract-first documentation, merged per path. |
| `server.js` | Portable Express reimplementation for teams without the app. |

## Non-goals

- A production API gateway or reverse proxy.
- Authentication, authorization, or multi-user collaboration.
- A persistent cloud workspace.
- Arbitrary JavaScript response scripting (`eval`, custom handlers).
- Intercepting cross-origin requests.
- Replacing a contract testing suite or a full OpenAPI designer.

## Constraints and trade-offs

| Constraint | Consequence |
| --- | --- |
| Service Workers require a secure context | Use HTTPS or `localhost`. |
| Worker scope is limited to its directory | `sw.js` must be served from the origin root (or the app base). |
| Endpoints must be posted to the worker | State lives in the page; a full reload re-syncs it. |
| Browser storage can be cleared | Export JSON as a backup. |
| No backend | Random values are generated in the page, not per request on a server. |
| DAST tools cannot see the mock routes | The worker exists only inside a controlling browser session. |

## Success criteria for v1.0

- A new developer can install, run, build, and test the project using only the
  README.
- The production build serves a working Service Worker at the app origin.
- A dragged field appears in the tree, in the preview, and in the intercepted
  response.
- Nested fields survive reordering and reload.
- A request to `/api/users/:id` returns the configured body with `{{id}}`
  interpolated.
- `npm test`, `npm run lint`, `npm run build`, and `npm run verify` pass.

## Glossary

| Term | Meaning |
| --- | --- |
| **Workspace** | The array of endpoints stored in IndexedDB. |
| **Endpoint** | A method + path + response configuration. |
| **Field** | A node in the response tree (primitive, object, or array). |
| **Mode** | `fixed` (literal) or `random` (Faker). |
| **Interception** | A Service Worker answering a fetch instead of the network. |
| **Sync** | Posting the enabled endpoint snapshot to the worker. |

## Related documents

- [System architecture](./SYSTEM_ARCHITECTURE.md)
- [Technical architecture](./TECHNICAL_ARCHITECTURE.md)
- [API mocking](./API_MOCKING.md)
- [Deployment](./DEPLOYMENT.md)
